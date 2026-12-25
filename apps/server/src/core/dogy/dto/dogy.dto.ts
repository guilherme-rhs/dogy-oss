import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayNotEmpty,
  Equals,
  IsArray,
  IsBoolean,
  IsISO8601,
  IsIn,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { OmitType, PartialType } from '@nestjs/mapped-types';
import { SEARCH_QUERY_MAX_LENGTH } from '../../search/dto/search.dto';

const ITEM_TYPES = ['tarefa', 'historia', 'bug', 'ideia', 'melhoria'];
const ITEM_STATUSES = ['a_fazer', 'fazendo', 'revisao', 'feito'];
const ITEM_PRIORITIES = ['baixa', 'media', 'alta', 'urgente'];
const ENTITY_TYPES = ['doc', 'task', 'meeting', 'context'] as const;
export type EntityType = (typeof ENTITY_TYPES)[number];

/** The old "data planejada": refused, so that nobody thinks it was saved. */
const RefusedPlannedDate = () =>
  Equals(undefined, {
    message:
      'O campo plannedDate não existe mais, e nada foi salvo. Use startDate, o início planejado.',
  });

export class IdDto {
  @IsUUID()
  id: string;
}

export class SpaceFilterDto {
  @IsOptional()
  @IsUUID()
  spaceId?: string;
}

export class SearchItemsDto extends SpaceFilterDto {
  @IsString()
  @MaxLength(SEARCH_QUERY_MAX_LENGTH)
  query: string;

  @IsOptional()
  @IsBoolean()
  titleOnly?: boolean;

  /** Without a space, archived ones stay out unless this is set. */
  @IsOptional()
  @IsBoolean()
  includeArchived?: boolean;
}

export class OverviewActivityDto {
  @IsUUID()
  spaceId: string;

  @IsIn([7, 30, 90])
  days: number;

  @IsOptional()
  @IsUUID()
  projectId?: string;
}

export class CreateItemDto {
  @IsUUID()
  spaceId: string;

  @IsString()
  @Matches(/\S/)
  @MaxLength(300)
  title: string;

  @IsOptional()
  @IsString()
  @MaxLength(20000)
  description?: string | null;

  @ValidateIf((dto) => dto.type !== undefined)
  @IsIn(ITEM_TYPES)
  type?: string;

  @ValidateIf((dto) => dto.status !== undefined)
  @IsIn(ITEM_STATUSES)
  status?: string;

  @ValidateIf((dto) => dto.priority !== undefined)
  @IsIn(ITEM_PRIORITIES)
  priority?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  assigneeName?: string | null;

  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  @IsISO8601({ strict: true })
  dueDate?: string | null;

  /**
   * The day the work is planned to start. Never after the due date. With it, a
   * card to do is "Planejado"; without, "Não planejado".
   */
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  @IsISO8601({ strict: true })
  startDate?: string | null;

  @IsOptional()
  @IsUUID()
  projectId?: string | null;

  @IsOptional()
  @IsUUID()
  featureId?: string | null;

  @RefusedPlannedDate()
  plannedDate?: never;
}

// PartialType would let a null plannedDate pass, so it is declared again.
export class UpdateItemDto extends PartialType(
  OmitType(CreateItemDto, ['spaceId', 'plannedDate']),
) {
  @IsUUID()
  id: string;

  @RefusedPlannedDate()
  plannedDate?: never;
}

export class MoveItemDto {
  @IsUUID()
  id: string;

  @IsIn(ITEM_STATUSES)
  status: string;

  @IsNumber()
  position: number;

  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  @IsISO8601({ strict: true })
  startDate?: string | null;

  @RefusedPlannedDate()
  plannedDate?: never;
}

export class CreateProjectDto {
  @IsUUID()
  spaceId: string;

  /** Needed when no page is given; else the page's title is used. */
  @IsOptional()
  @IsString()
  @Matches(/\S/)
  @MaxLength(200)
  name?: string;

  /** A top-level page of the space to tie the project to. */
  @IsOptional()
  @IsUUID()
  pageId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  ownerName?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  summary?: string | null;
}

export class UpdateProjectDto {
  @IsUUID()
  id: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  ownerName?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  summary?: string | null;
}

export class CreateFeatureDto {
  @IsUUID()
  projectId: string;

  @IsString()
  @Matches(/\S/)
  @MaxLength(200)
  name: string;
}

export class CreateMeetingDto {
  @IsUUID()
  spaceId: string;

  @IsString()
  @Matches(/\S/)
  @MaxLength(300)
  title: string;

  @IsISO8601()
  startsAt: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  participants?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(50000)
  notes?: string | null;
}

export class UpdateMeetingDto extends PartialType(
  OmitType(CreateMeetingDto, ['spaceId']),
) {
  @IsUUID()
  id: string;

  @ValidateIf((dto) => dto.topics !== undefined)
  @IsArray()
  @ArrayMaxSize(50)
  @IsString({ each: true })
  @MaxLength(300, { each: true })
  topics?: string[];

  @ValidateIf((dto) => dto.demands !== undefined)
  @IsArray()
  @ArrayMaxSize(50)
  @IsString({ each: true })
  @MaxLength(500, { each: true })
  demands?: string[];
}

export class ImportTranscriptDto {
  @IsUUID()
  meetingId: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(900_000)
  content: string;
}

export class TaskFromExcerptDto extends OmitType(CreateItemDto, ['spaceId']) {
  @IsUUID()
  meetingId: string;

  @IsArray()
  @ArrayNotEmpty()
  @ArrayMaxSize(200)
  @IsUUID(undefined, { each: true })
  segmentIds: string[];
}

export class CreateContextDto {
  @IsUUID()
  spaceId: string;

  @IsString()
  @Matches(/\S/)
  @MaxLength(80)
  name: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string | null;
}

export class EntityDto {
  @IsIn(ENTITY_TYPES)
  type: EntityType;

  @IsUUID()
  id: string;
}

export class CreateLinkDto {
  @IsIn(ENTITY_TYPES)
  sourceType: EntityType;

  @IsUUID()
  sourceId: string;

  @IsIn(ENTITY_TYPES)
  targetType: EntityType;

  @IsUUID()
  targetId: string;
}

export class PageIdDto {
  @IsUUID()
  pageId: string;
}

export class SavePageVersionDto extends PageIdDto {
  @IsString()
  @MaxLength(100000)
  content: string;
}

export class DigestTaskDto {
  @IsString()
  @Matches(/\S/)
  @MaxLength(300)
  title: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  assigneeName?: string | null;
}

/** What the person reviewed: from here on, everybody in the space reads it. */
export class ConfirmDigestDto {
  @IsUUID()
  id: string;

  @IsString()
  @MaxLength(50000)
  notes: string;

  @IsArray()
  @ArrayMaxSize(50)
  @IsString({ each: true })
  @MaxLength(300, { each: true })
  topics: string[];

  @IsArray()
  @ArrayMaxSize(50)
  @IsString({ each: true })
  @MaxLength(500, { each: true })
  demands: string[];

  @IsArray()
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => DigestTaskDto)
  tasks: DigestTaskDto[];
}

export const TRANSCRIPTION_MODES = ['local', 'paga'] as const;
export type TranscriptionMode = (typeof TRANSCRIPTION_MODES)[number];

export class StartTranscriptionDto {
  @IsUUID()
  id: string;

  /** What the person saw on the screen. Another setting now is an error. */
  @IsIn(TRANSCRIPTION_MODES)
  mode: TranscriptionMode;

  /** The person agreed, for this meeting, that it leaves the machine. */
  @IsOptional()
  @IsBoolean()
  consentPaid?: boolean;
}

export class SaveTranscriptionSettingsDto {
  @IsIn(['pessoa', 'empresa'])
  scope: 'pessoa' | 'empresa';

  /** Null follows the company. */
  @ValidateIf((dto) => dto.mode !== null)
  @IsIn([...TRANSCRIPTION_MODES, 'desligada'])
  mode: TranscriptionMode | 'desligada' | null;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  model?: string | null;

  @IsOptional()
  @IsString()
  @Matches(/^[\x21-\x7e]{20,400}$/, {
    message: 'Esta chave não parece válida.',
  })
  key?: string;

  @IsOptional()
  @IsBoolean()
  removeKey?: boolean;
}

export class ModelDto {
  @IsString()
  @MaxLength(40)
  model: string;
}
