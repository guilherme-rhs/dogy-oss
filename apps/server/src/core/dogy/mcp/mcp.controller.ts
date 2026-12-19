import {
  All,
  Controller,
  Logger,
  OnModuleDestroy,
  Req,
  Res,
} from '@nestjs/common';
import {
  createMcpHandler,
  localhostAllowedHostnames,
  McpHttpHandler,
  validateHostHeader,
  validateOriginHeader,
} from '@modelcontextprotocol/server';
import { RedisService } from '@nestjs-labs/nestjs-ioredis';
import { FastifyReply, FastifyRequest } from 'fastify';
import { extractBearerTokenFromHeader } from '../../../common/helpers';
import { EnvironmentService } from '../../../integrations/environment/environment.service';
import {
  AccessTokenService,
  TokenAccess,
} from '../access-token/access-token.service';
import { isMcpEnabled } from './mcp-enabled';
import { McpToolsService } from './mcp-tools.service';

const BAD_TOKENS_PER_MINUTE = 20;
const CALLS_PER_MINUTE = 120;

/** MCP over Streamable HTTP, at /mcp. It has no session and no cookie. */
@Controller('mcp')
export class McpController implements OnModuleDestroy {
  private readonly logger = new Logger(McpController.name);
  private readonly hostnames: string[];
  private readonly handler: McpHttpHandler;

  constructor(
    private readonly tokens: AccessTokenService,
    private readonly tools: McpToolsService,
    private readonly redis: RedisService,
    environment: EnvironmentService,
  ) {
    this.hostnames = [
      ...localhostAllowedHostnames(),
      new URL(environment.getAppUrl()).hostname,
    ];
    this.handler = createMcpHandler(
      ({ authInfo }) =>
        this.tools.buildServer(authInfo.extra.access as TokenAccess),
      {
        responseMode: 'json',
        onerror: (err) => this.logger.warn(`MCP request failed: ${err.name}`),
      },
    );
  }

  onModuleDestroy() {
    return this.handler.close();
  }

  @All()
  async handle(@Req() req: FastifyRequest, @Res() reply: FastifyReply) {
    reply.header('Cache-Control', 'no-store');
    const refuse = (status: number, message: string) =>
      reply
        .status(status)
        .send({ jsonrpc: '2.0', id: null, error: { code: -32001, message } });

    // A page of another site must not reach this server through the browser.
    const { host, origin } = req.headers;
    if (
      !validateHostHeader(host, this.hostnames).ok ||
      (origin !== undefined && !validateOriginHeader(origin, this.hostnames).ok)
    ) {
      return refuse(403, 'Origem não permitida.');
    }

    if (!isMcpEnabled((req.raw as any).workspace)) {
      return refuse(
        403,
        'O MCP está desligado nesta Dogy. Um administrador liga em Configurações, Tokens de acesso.',
      );
    }

    const access = await this.tokens.authenticate(
      extractBearerTokenFromHeader(req),
      (req.raw as any).workspaceId,
    );
    if (!access) {
      if (await this.isOver('ip', req.ip, BAD_TOKENS_PER_MINUTE)) {
        return refuse(429, 'Muitas tentativas. Espere um minuto.');
      }
      reply.header('WWW-Authenticate', 'Bearer realm="Dogy"');
      return refuse(
        401,
        'Token ausente, inválido, vencido ou revogado. Crie um em Configurações, Tokens de acesso.',
      );
    }
    if (await this.isOver('token', access.tokenId, CALLS_PER_MINUTE)) {
      return refuse(
        429,
        'Este token passou do limite de chamadas. Espere um minuto.',
      );
    }

    const body = req.body as any;
    // Each call counts for the limit above, and no answer stays open.
    if (Array.isArray(body) || body?.method === 'subscriptions/listen') {
      return reply.status(400).send({
        jsonrpc: '2.0',
        id: body.id ?? null,
        error: { code: -32601, message: 'Mande uma chamada por vez.' },
      });
    }
    const refused = this.tools.refusedTool(body, access);
    if (refused) {
      await this.tokens.recordUse(access.tokenId, refused, 'recusado');
      return reply.send({
        jsonrpc: '2.0',
        id: body.id ?? null,
        result: {
          isError: true,
          content: [{ type: 'text', text: 'Este token é só de leitura.' }],
        },
      });
    }

    const headers = new Headers();
    for (const [name, value] of Object.entries(req.headers)) {
      // The token stops here: the tools get only what it allows.
      if (typeof value === 'string' && !/^(authorization|cookie)$/.test(name)) {
        headers.set(name, value);
      }
    }
    const response = await this.handler.fetch(
      new Request(`http://${host}/mcp`, { method: req.method, headers }),
      {
        parsedBody: body,
        authInfo: {
          token: '',
          clientId: access.tokenId,
          scopes: [],
          extra: { access },
        },
      },
    );
    response.headers.forEach((value, name) => reply.header(name, value));
    return reply.status(response.status).send(await response.text());
  }

  private async isOver(kind: string, key: string, max: number) {
    const minute = Math.floor(Date.now() / 60_000);
    const counter = `dogy:mcp:${kind}:${key}:${minute}`;
    const [[, count]] = await this.redis
      .getOrThrow()
      .multi()
      .incr(counter)
      .expire(counter, 120)
      .exec();
    return Number(count) > max;
  }
}
