import {
  IsBoolean,
  IsNotEmpty,
  IsOptional,
  IsString,
  MinLength,
} from 'class-validator';

export class ChangePasswordDto {
  @IsNotEmpty()
  @MinLength(8)
  @IsString()
  oldPassword: string;

  @IsNotEmpty()
  @MinLength(8)
  @IsString()
  newPassword: string;

  /** Left out: the personal access tokens are revoked too. */
  @IsOptional()
  @IsBoolean()
  revokeAccessTokens?: boolean;
}
