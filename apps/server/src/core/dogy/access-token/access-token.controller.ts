import {
  Body,
  Controller,
  Header,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { FastifyRequest } from 'fastify';
import { User } from '@dogy/db/types/entity.types';
import { AuthUser } from '../../../common/decorators/auth-user.decorator';
import { RequireSessionAuth } from '../../../common/decorators/require-session-auth.decorator';
import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard';
import { IdDto } from '../dto/dogy.dto';
import { CreateAccessTokenDto } from './access-token.dto';
import { AccessTokenService } from './access-token.service';

/** Only a signed-in person manages tokens. A token opens nothing under /api. */
@RequireSessionAuth()
@UseGuards(JwtAuthGuard)
@Controller('dogy/access-tokens')
export class AccessTokenController {
  constructor(private readonly tokens: AccessTokenService) {}

  @HttpCode(HttpStatus.OK)
  @Post()
  list(@AuthUser() user: User) {
    return this.tokens.list(user);
  }

  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  @Post('create')
  create(
    @Body() dto: CreateAccessTokenDto,
    @AuthUser() user: User,
    @Req() req: FastifyRequest,
  ) {
    return this.tokens.create(dto, user, (req.raw as any).sessionId);
  }

  @HttpCode(HttpStatus.OK)
  @Post('revoke')
  revoke(@Body() dto: IdDto, @AuthUser() user: User) {
    return this.tokens.revoke(dto.id, user);
  }

  @HttpCode(HttpStatus.OK)
  @Post('uses')
  listUses(@Body() dto: IdDto, @AuthUser() user: User) {
    return this.tokens.listUses(dto.id, user);
  }
}
