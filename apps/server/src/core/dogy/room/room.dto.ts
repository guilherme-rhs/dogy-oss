import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { RefType } from '@dogy/db/types/dogy.types';

export const REF_TYPES: RefType[] = ['task', 'doc', 'meeting'];
export const MAX_BODY = 4_000;
export const MAX_REFS = 5;
const MAX_FILES = 5;

export class RoomDto {
  @IsUUID()
  spaceId: string;
}

export class ToggleRoomDto extends RoomDto {
  @IsBoolean()
  enabled: boolean;
}

export class RoomMessagesDto extends RoomDto {
  /** Id of the oldest message on the screen. */
  @IsOptional()
  @IsUUID()
  before?: string;

  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(200)
  search?: string;
}

export class RefDto {
  @IsIn(REF_TYPES)
  type: RefType;

  @IsUUID()
  id: string;
}

export class SendMessageDto extends RoomDto {
  @IsString()
  @MaxLength(MAX_BODY)
  body: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_REFS)
  @ValidateNested({ each: true })
  @Type(() => RefDto)
  refs?: RefDto[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_FILES)
  @IsUUID(undefined, { each: true })
  fileIds?: string[];
}

export class DecideDto {
  @IsUUID()
  id: string;

  @IsIn(['aprovar', 'recusar', 'mudanca'])
  answer: 'aprovar' | 'recusar' | 'mudanca';

  @IsOptional()
  @IsString()
  @MaxLength(1_000)
  note?: string;
}
