import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  Res,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FastifyReply } from 'fastify';
import { User } from '@dogy/db/types/entity.types';
import { AuthUser } from '../../../common/decorators/auth-user.decorator';
import { RequireSessionAuth } from '../../../common/decorators/require-session-auth.decorator';
import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard';
import { FileInterceptor } from '../../../common/interceptors/file.interceptor';
import { IdDto } from '../dto/dogy.dto';
import { DecisionsService } from './decisions.service';
import {
  DecideDto,
  RoomDto,
  RoomMessagesDto,
  SendMessageDto,
  ToggleRoomDto,
} from './room.dto';
import { RoomService } from './room.service';

const SHOWN_IMAGES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];

/** The room, for signed-in people. An agent gets to it through MCP only. */
@RequireSessionAuth()
@UseGuards(JwtAuthGuard)
@Controller('dogy/room')
export class RoomController {
  constructor(
    private readonly room: RoomService,
    private readonly decisions: DecisionsService,
  ) {}

  @HttpCode(HttpStatus.OK)
  @Post('list')
  list(@AuthUser() user: User) {
    return this.room.list(user);
  }

  @HttpCode(HttpStatus.OK)
  @Post('toggle')
  toggle(@Body() dto: ToggleRoomDto, @AuthUser() user: User) {
    return this.room.setEnabled(dto.spaceId, dto.enabled, user);
  }

  @HttpCode(HttpStatus.OK)
  @Post('members')
  members(@Body() dto: RoomDto, @AuthUser() user: User) {
    return this.room.members(user, dto.spaceId);
  }

  @HttpCode(HttpStatus.OK)
  @Post('messages')
  messages(@Body() dto: RoomMessagesDto, @AuthUser() user: User) {
    return this.room.messages(user, dto.spaceId, dto);
  }

  @HttpCode(HttpStatus.OK)
  @Post('read')
  read(@Body() dto: RoomDto, @AuthUser() user: User) {
    return this.room.markRead(user, dto.spaceId);
  }

  @HttpCode(HttpStatus.OK)
  @Post('send')
  send(@Body() dto: SendMessageDto, @AuthUser() user: User) {
    return this.room.send({ user }, dto.spaceId, dto);
  }

  @HttpCode(HttpStatus.OK)
  @Post('delete')
  remove(@Body() dto: IdDto, @AuthUser() user: User) {
    return this.room.remove(dto.id, user);
  }

  @HttpCode(HttpStatus.OK)
  @Post('decisions/waiting')
  waiting(@AuthUser() user: User) {
    return this.decisions.waiting(user);
  }

  @HttpCode(HttpStatus.OK)
  @Post('decisions/decide')
  decide(@Body() dto: DecideDto, @AuthUser() user: User) {
    return this.decisions.decide(dto, user);
  }

  @HttpCode(HttpStatus.OK)
  @Post(':spaceId/files')
  @UseInterceptors(FileInterceptor)
  upload(
    @Param('spaceId', ParseUUIDPipe) spaceId: string,
    @Req() req: any,
    @AuthUser() user: User,
  ) {
    return this.room.saveFile(req, spaceId, user);
  }

  @Get('files/:id')
  async file(
    @Param('id', ParseUUIDPipe) id: string,
    @AuthUser() user: User,
    @Res() res: FastifyReply,
  ) {
    const file = await this.room.findFile(id, user);
    const isImage = SHOWN_IMAGES.includes(file.mime);
    // Only an image opens in the page; anything else is a download.
    res.headers({
      'Content-Type': isImage ? file.mime : 'application/octet-stream',
      'Content-Disposition': `${isImage ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(file.name)}`,
      'Cache-Control': 'private, max-age=3600',
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'none'; sandbox",
    });
    return res.send(await this.room.readFile(file));
  }
}
