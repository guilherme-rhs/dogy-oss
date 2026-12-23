import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  UseGuards,
} from '@nestjs/common';
import { User } from '@dogy/db/types/entity.types';
import { AuthUser } from '../../../common/decorators/auth-user.decorator';
import { RequireSessionAuth } from '../../../common/decorators/require-session-auth.decorator';
import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard';
import {
  ConfirmDigestDto,
  IdDto,
  ModelDto,
  SaveTranscriptionSettingsDto,
  StartTranscriptionDto,
} from '../dto/dogy.dto';
import { TranscriptionSettingsService } from './transcription-settings.service';
import { TranscriptionService } from './transcription.service';

/** Only a signed-in person sends audio away or changes the settings. */
@RequireSessionAuth()
@UseGuards(JwtAuthGuard)
@Controller('dogy/transcription')
export class TranscriptionController {
  constructor(
    private readonly transcription: TranscriptionService,
    private readonly settings: TranscriptionSettingsService,
  ) {}

  @HttpCode(HttpStatus.OK)
  @Post('settings')
  view(@AuthUser() user: User) {
    return this.settings.view(user);
  }

  @HttpCode(HttpStatus.OK)
  @Post('settings/save')
  save(@Body() dto: SaveTranscriptionSettingsDto, @AuthUser() user: User) {
    return this.settings.save(dto, user);
  }

  @HttpCode(HttpStatus.OK)
  @Post('models/download')
  download(@Body() dto: ModelDto, @AuthUser() user: User) {
    return this.settings.startDownload(dto.model, user);
  }

  /** What the meeting screen needs to offer the right button. */
  @HttpCode(HttpStatus.OK)
  @Post('effective')
  effective(@AuthUser() user: User) {
    return this.settings.effective(user);
  }

  @HttpCode(HttpStatus.OK)
  @Post('start')
  start(@Body() dto: StartTranscriptionDto, @AuthUser() user: User) {
    return this.transcription.start(dto, user);
  }

  @HttpCode(HttpStatus.OK)
  @Post('cancel')
  cancel(@Body() dto: IdDto, @AuthUser() user: User) {
    return this.transcription.cancel(dto.id, user);
  }

  @HttpCode(HttpStatus.OK)
  @Post('digest')
  suggest(@Body() dto: StartTranscriptionDto, @AuthUser() user: User) {
    return this.transcription.suggest(dto, user);
  }

  @HttpCode(HttpStatus.OK)
  @Post('digest/confirm')
  confirm(@Body() dto: ConfirmDigestDto, @AuthUser() user: User) {
    return this.transcription.confirm(dto, user);
  }

  @HttpCode(HttpStatus.OK)
  @Post('digest/discard')
  discard(@Body() dto: IdDto, @AuthUser() user: User) {
    return this.transcription.discard(dto.id, user);
  }
}
