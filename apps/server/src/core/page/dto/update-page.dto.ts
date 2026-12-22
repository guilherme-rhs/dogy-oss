import { PartialType } from '@nestjs/mapped-types';
import { CreatePageDto, ContentFormat } from './create-page.dto';
import {
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Matches,
  Min,
  ValidateIf,
} from 'class-validator';
import { Transform } from 'class-transformer';

export const PAGE_COLORS = [
  'red',
  'orange',
  'yellow',
  'green',
  'teal',
  'blue',
  'indigo',
  'purple',
  'pink',
  'gray',
] as const;
export type PageColor = (typeof PAGE_COLORS)[number] | `#${string}`;

export type ContentOperation = 'append' | 'prepend' | 'replace';

export class UpdatePageDto extends PartialType(CreatePageDto) {
  @IsString()
  pageId: string;

  @IsOptional()
  @IsString()
  @MaxLength(1024)
  coverPhoto?: string | null;

  @IsOptional()
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @Min(0)
  @Max(100)
  coverPosition?: number | null;

  // Dogy: an uploaded picture used as the icon of a top-level page.
  // Null removes it. Must be a cover-type upload of this same page.
  @IsOptional()
  @IsString()
  @MaxLength(1024)
  iconImage?: string | null;

  // Null goes back to the automatic color.
  @IsOptional()
  @Matches(
    new RegExp(`^(?:${PAGE_COLORS.join('|')}|#[0-9a-fA-F]{6})(?![\\s\\S])`),
    {
      message: 'color must be a palette color or #RRGGBB',
    },
  )
  color?: PageColor | null;

  @IsOptional()
  content?: string | object;

  @ValidateIf((o) => o.content !== undefined)
  @Transform(({ value }) => value?.toLowerCase())
  @IsIn(['append', 'prepend', 'replace'])
  operation?: ContentOperation;

  @ValidateIf((o) => o.content !== undefined)
  @Transform(({ value }) => value?.toLowerCase() ?? 'json')
  @IsIn(['json', 'markdown', 'html'])
  format?: ContentFormat = 'json';
}
