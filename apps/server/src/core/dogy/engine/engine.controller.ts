import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  IsBoolean,
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import { User } from '@dogy/db/types/entity.types';
import { AuthUser } from '../../../common/decorators/auth-user.decorator';
import { RequireSessionAuth } from '../../../common/decorators/require-session-auth.decorator';
import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard';
import { IdDto } from '../dto/dogy.dto';
import { EngineService } from './engine.service';
import { EngineSettingsService } from './engine-settings.service';

class EngineStatusDto {
  /** Asks the program again, after the person signed in. */
  @IsOptional()
  @IsBoolean()
  again?: boolean;
}

class EngineSwitchDto {
  @IsBoolean()
  enabled: boolean;
}

const LOGIN_ACTIONS = [
  'conectar',
  'cancelar',
  'usar_pc',
  'desconectar',
] as const;

class EngineLoginDto {
  @IsIn(LOGIN_ACTIONS)
  action: (typeof LOGIN_ACTIONS)[number];
}

class EngineKeyDto {
  @IsString()
  @MaxLength(500)
  key: string;
}

/** Each person sees and changes only the engine of their own agents. */
@RequireSessionAuth()
@UseGuards(JwtAuthGuard)
@Controller('dogy/engine')
export class EngineController {
  constructor(
    private readonly engine: EngineService,
    private readonly settings: EngineSettingsService,
  ) {}

  @HttpCode(HttpStatus.OK)
  @Post()
  status(@Body() dto: EngineStatusDto, @AuthUser() user: User) {
    return this.settings.status(user, dto.again);
  }

  @HttpCode(HttpStatus.OK)
  @Post('switch')
  switch(@Body() dto: EngineSwitchDto, @AuthUser() user: User) {
    return this.engine.setEnabled(user, dto.enabled);
  }

  /** Opens the official login in the browser of the computer that runs Dogy. */
  @HttpCode(HttpStatus.OK)
  @Post('login')
  login(@Body() dto: EngineLoginDto, @AuthUser() user: User) {
    switch (dto.action) {
      case 'conectar':
        return this.settings.connect(user);
      case 'cancelar':
        return this.settings.cancelConnect(user);
      case 'usar_pc':
        return this.settings.useLogin(user, 'pc');
      case 'desconectar':
        return this.engine.disconnect(user);
    }
  }

  @HttpCode(HttpStatus.OK)
  @Post('key/save')
  saveKey(@Body() dto: EngineKeyDto, @AuthUser() user: User) {
    return this.settings.saveKey(user, dto.key);
  }

  @HttpCode(HttpStatus.OK)
  @Post('key/remove')
  removeKey(@AuthUser() user: User) {
    return this.settings.removeKey(user);
  }

  @HttpCode(HttpStatus.OK)
  @Post('runs')
  runs(@Body() dto: IdDto, @AuthUser() user: User) {
    return this.engine.runsOf(dto.id, user);
  }
}
