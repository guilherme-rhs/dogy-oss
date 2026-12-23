import {
  Controller,
  ForbiddenException,
  Get,
  Header,
  HttpException,
  Query,
  Req,
  Res,
  UnauthorizedException,
} from '@nestjs/common';
import { RedisService } from '@nestjs-labs/nestjs-ioredis';
import { FastifyReply, FastifyRequest } from 'fastify';
import { extractBearerTokenFromHeader } from '../../../common/helpers';
import { AccessTokenService } from '../access-token/access-token.service';
import { BAD_TOKENS_PER_MINUTE, isOverLimit } from '../access-token/call-limit';
import { isMcpEnabled } from '../mcp/mcp-enabled';
import { AgentWaitService, markOf } from './agent-wait.service';

const CALLS_PER_MINUTE = 30;

/**
 * For the optional plugin that wakes an agent. The key of this address only
 * tells how many calls and answers wait: it reads and writes nothing. `marca`
 * goes back as `visto`, so the same calls do not wake the agent twice.
 */
@Controller('dogy/wake')
export class WakeController {
  constructor(
    private readonly tokens: AccessTokenService,
    private readonly waits: AgentWaitService,
    private readonly redis: RedisService,
  ) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  async wait(
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
    @Query('segundos') seconds?: string,
    @Query('visto') known?: string,
  ) {
    const raw = req.raw as any;
    if (!isMcpEnabled(raw.workspace)) {
      throw new ForbiddenException('O MCP está desligado neste Dogy.');
    }
    const key = extractBearerTokenFromHeader(req);
    const check = () => this.tokens.accessByWakeKey(key, raw.workspaceId);
    const access = await check();
    if (!access) {
      if (await isOverLimit(this.redis, 'ip', req.ip, BAD_TOKENS_PER_MINUTE)) {
        throw new HttpException('Muitas tentativas. Espere um minuto.', 429);
      }
      throw new UnauthorizedException('Chave inválida ou removida.');
    }
    if (
      await isOverLimit(
        this.redis,
        'acordar',
        access.agent.id,
        CALLS_PER_MINUTE,
      )
    ) {
      throw new HttpException('Espere um minuto.', 429);
    }
    const found = await this.waits.wait(access, {
      seconds: Math.min(50, Math.max(0, Number(seconds) || 0)),
      isGone: () => reply.raw.destroyed,
      refresh: check,
      kind: 'acordar',
      known: String(known ?? ''),
    });
    return {
      chamados: found.messageIds.length,
      respostas: found.decisionIds.length,
      marca: markOf(found),
    };
  }
}
