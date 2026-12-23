import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  Res,
} from '@nestjs/common';
import { RedisService } from '@nestjs-labs/nestjs-ioredis';
import { FastifyReply, FastifyRequest } from 'fastify';
import { isOverLimit } from '../access-token/call-limit';
import { isMcpEnabled } from '../mcp/mcp-enabled';
import { OauthError, OauthService } from './oauth.service';

const CALLS_PER_MINUTE = 60;

const escape = (text: string) =>
  text.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);

/** The addresses of the sign-in that programs look for. They need no login. */
@Controller()
export class OauthController {
  constructor(
    private readonly oauth: OauthService,
    private readonly redis: RedisService,
  ) {}

  @Get([
    '.well-known/oauth-protected-resource',
    '.well-known/oauth-protected-resource/mcp',
  ])
  resource(@Res() reply: FastifyReply) {
    return reply.send(this.oauth.resourceMetadata());
  }

  @Get([
    '.well-known/oauth-authorization-server',
    '.well-known/openid-configuration',
  ])
  server(@Res() reply: FastifyReply) {
    return reply.send(this.oauth.serverMetadata());
  }

  @Post('oauth/register')
  register(@Req() req: FastifyRequest, @Res() reply: FastifyReply) {
    return this.answer(req, reply, 'cadastro', async () => {
      reply.status(201);
      return this.oauth.register(req.body);
    });
  }

  @HttpCode(HttpStatus.OK)
  @Post('oauth/token')
  token(@Req() req: FastifyRequest, @Res() reply: FastifyReply) {
    return this.answer(req, reply, 'troca', () =>
      this.oauth.token(
        (req.body ?? {}) as object,
        (req.raw as any).workspaceId,
      ),
    );
  }

  /** Checks the request before the person sees anything. */
  @Get('oauth/authorize')
  authorize(@Req() req: FastifyRequest, @Res() reply: FastifyReply) {
    reply.header('Cache-Control', 'no-store');
    const query = (req.query ?? {}) as Record<string, unknown>;
    const text = (name: string) =>
      typeof query[name] === 'string' ? (query[name] as string) : undefined;
    try {
      if (!isMcpEnabled((req.raw as any).workspace)) {
        throw new OauthError(
          'invalid_request',
          'A conexão de agentes está desligada neste Dogy. Quem administra liga em Configurações, Agentes.',
        );
      }
      if (query.response_type !== 'code') {
        throw new OauthError(
          'unsupported_response_type',
          'O programa pediu um tipo de conexão que o Dogy não usa.',
        );
      }
      if (query.code_challenge_method !== 'S256') {
        throw new OauthError(
          'invalid_request',
          'O programa não mandou a proteção PKCE (S256).',
        );
      }
      const request = {
        clientId: text('client_id'),
        redirectUri: text('redirect_uri'),
        codeChallenge: text('code_challenge'),
        state: text('state'),
        resource: text('resource'),
      };
      this.oauth.checkRequest(request);
      const params = new URLSearchParams(
        Object.entries(request).filter(([, value]) => value !== undefined),
      );
      return reply.redirect(`/oauth/consent?${params}`, 302);
    } catch (err) {
      if (!(err instanceof OauthError)) throw err;
      return reply
        .status(400)
        .type('text/html; charset=utf-8')
        .send(
          `<!doctype html><html lang="pt-BR"><meta name="viewport" content="width=device-width"><title>Dogy</title><body style="font:16px/1.5 system-ui;max-width:32rem;margin:15vh auto;padding:0 1rem"><h1 style="font-size:1.4rem">Não deu para conectar</h1><p>${escape(err.message)}</p></body></html>`,
        );
    }
  }

  private async answer(
    req: FastifyRequest,
    reply: FastifyReply,
    kind: string,
    work: () => Promise<unknown>,
  ) {
    reply.header('Cache-Control', 'no-store');
    if (
      await isOverLimit(this.redis, `oauth-${kind}`, req.ip, CALLS_PER_MINUTE)
    ) {
      return reply.status(429).send({
        error: 'temporarily_unavailable',
        error_description: 'Too many calls. Wait a minute.',
      });
    }
    try {
      return reply.send(await work());
    } catch (err) {
      if (!(err instanceof OauthError)) throw err;
      return reply
        .status(err.code === 'invalid_client' ? 401 : 400)
        .send({ error: err.code, error_description: err.message });
    }
  }
}
