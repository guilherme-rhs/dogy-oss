import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Header,
  HttpCode,
  HttpException,
  HttpStatus,
  Post,
  Req,
  UnauthorizedException,
  UseInterceptors,
} from '@nestjs/common';
import { RedisService } from '@nestjs-labs/nestjs-ioredis';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { FastifyRequest } from 'fastify';
import { extractBearerTokenFromHeader } from '../../../common/helpers';
import { FileInterceptor } from '../../../common/interceptors/file.interceptor';
import {
  AccessTokenService,
  TokenAccess,
} from '../access-token/access-token.service';
import { BAD_TOKENS_PER_MINUTE, isOverLimit } from '../access-token/call-limit';
import { readAudioUpload } from '../audio-upload';
import { DogyService } from '../dogy.service';
import { ExtensionRecordingDto, ExtensionTaskDto } from './extension.dto';

const CALLS_PER_MINUTE = 60;

/**
 * What the browser extension can do with its token: say who it is, create a
 * task and deliver a recording. It reads no meeting, no speech and no page.
 */
@Controller('dogy/extension')
export class ExtensionController {
  constructor(
    private readonly tokens: AccessTokenService,
    private readonly dogy: DogyService,
    private readonly redis: RedisService,
  ) {}

  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  @Post('status')
  async status(@Req() req: FastifyRequest) {
    const { user, spaceIds } = await this.open(req);
    return {
      userName: user.name,
      spaces: await this.dogy.listEditableSpaces(user, spaceIds),
    };
  }

  @HttpCode(HttpStatus.OK)
  @Post('task')
  async createTask(@Body() dto: ExtensionTaskDto, @Req() req: FastifyRequest) {
    const access = await this.open(req);
    return this.run(access, 'criar_tarefa', dto.spaceId, async () => {
      const item = await this.dogy.createItem(
        {
          spaceId: dto.spaceId,
          title: dto.title,
          description: dto.description,
        },
        access.user,
      );
      return { id: item.id, number: item.number };
    });
  }

  /** The meeting and its audio in one call, so neither stays alone. */
  @HttpCode(HttpStatus.OK)
  @Post('recording')
  @UseInterceptors(FileInterceptor)
  async saveRecording(@Req() req: FastifyRequest) {
    // Before the file: a stranger must not make the server read 100 MB.
    const access = await this.open(req);
    const { data, mime, field } = await readAudioUpload(req);
    const dto = plainToInstance(ExtensionRecordingDto, {
      spaceId: field('spaceId'),
      title: field('title'),
      startsAt: field('startsAt'),
    });
    if ((await validate(dto)).length > 0) {
      throw new BadRequestException('Confira o título e o espaço.');
    }
    return this.run(access, 'guardar_gravacao', dto.spaceId, async () => {
      const { id } = await this.dogy.createMeeting(dto, access.user);
      try {
        await this.dogy.saveAudio(id, access.user, data, mime);
      } catch (err) {
        // The person tries again, and an empty meeting must not stay behind.
        await this.dogy.deleteMeeting(id, access.user).catch(() => undefined);
        throw err;
      }
      return { id };
    });
  }

  private async open(req: FastifyRequest): Promise<TokenAccess> {
    const access = await this.tokens.authenticate(
      extractBearerTokenFromHeader(req),
      (req.raw as any).workspaceId,
      'extensao',
    );
    const isOver = access
      ? await isOverLimit(this.redis, 'token', access.tokenId, CALLS_PER_MINUTE)
      : await isOverLimit(this.redis, 'ip', req.ip, BAD_TOKENS_PER_MINUTE);
    if (isOver) {
      throw new HttpException(
        'Muitas chamadas. Espere um minuto.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    if (!access) {
      throw new UnauthorizedException(
        'A ligação com o Dogy venceu ou foi revogada. Conecte de novo.',
      );
    }
    return access;
  }

  private async run<T>(
    { tokenId, spaceIds }: TokenAccess,
    action: string,
    spaceId: string,
    work: () => Promise<T>,
  ): Promise<T> {
    try {
      if (!spaceIds.includes(spaceId)) {
        throw new ForbiddenException('Este espaço está fora da ligação.');
      }
      const result = await work();
      await this.tokens.recordUse({ tokenId }, action, 'ok');
      return result;
    } catch (err) {
      const isRefused = err instanceof ForbiddenException;
      await this.tokens.recordUse(
        { tokenId },
        action,
        isRefused ? 'recusado' : 'erro',
      );
      throw err;
    }
  }
}
