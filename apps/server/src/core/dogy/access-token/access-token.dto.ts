import {
  ArrayMaxSize,
  ArrayNotEmpty,
  IsArray,
  IsBoolean,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
} from 'class-validator';

export class CreateAccessTokenDto {
  @IsString()
  @Matches(/\S/)
  @MaxLength(80)
  name: string;

  @IsBoolean()
  canWrite: boolean;

  /** Left out: every space of the user. */
  @IsOptional()
  @IsArray()
  @ArrayNotEmpty()
  @ArrayMaxSize(200)
  @IsUUID(undefined, { each: true })
  spaceIds?: string[];

  /** A token without an end date needs an explicit null. */
  @IsIn([30, 90, 365, null])
  expiresInDays: number | null;

  /** Asked again when the token can write or has no end date. */
  @IsOptional()
  @IsString()
  @MaxLength(1_000)
  password?: string;
}
