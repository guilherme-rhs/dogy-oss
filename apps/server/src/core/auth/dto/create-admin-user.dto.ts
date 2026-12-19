import {
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';
import { CreateUserDto } from './create-user.dto';
import { Transform, TransformFnParams } from 'class-transformer';
import { SUPPORTED_LOCALES } from '../../workspace/workspace.constants';
import { NoUrls } from '../../../common/validators/no-urls.validator';

export class CreateAdminUserDto extends CreateUserDto {
  @IsNotEmpty()
  @MinLength(1)
  @MaxLength(50)
  @NoUrls()
  @Transform(({ value }: TransformFnParams) => value?.trim())
  name: string;

  @IsOptional()
  @MinLength(1)
  @MaxLength(50)
  @IsString()
  @Transform(({ value }: TransformFnParams) => value?.trim())
  workspaceName: string;

  @IsString()
  @MaxLength(64)
  setupCode: string;

  @IsOptional()
  @IsIn(SUPPORTED_LOCALES)
  locale?: string;
}
