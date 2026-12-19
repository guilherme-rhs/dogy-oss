import { PartialType } from '@nestjs/mapped-types';
import { CreateWorkspaceDto } from './create-workspace.dto';
import {
  IsArray,
  IsBoolean,
  IsIn,
  IsOptional,
  IsString,
} from 'class-validator';
import { SUPPORTED_LOCALES } from '../workspace.constants';

export class UpdateWorkspaceDto extends PartialType(CreateWorkspaceDto) {
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  emailDomains: string[];

  @IsOptional()
  @IsBoolean()
  allowPublicSpaces: boolean;

  @IsOptional()
  @IsBoolean()
  publicSpacesDirectory: boolean;

  @IsOptional()
  @IsString()
  @IsIn(['read', 'edit'])
  defaultPageEditMode: string;

  @IsOptional()
  @IsString()
  @IsIn(SUPPORTED_LOCALES)
  defaultLocale: string;

  @IsOptional()
  @IsBoolean()
  allowMcp: boolean;

}
