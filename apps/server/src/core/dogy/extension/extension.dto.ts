import { PickType } from '@nestjs/mapped-types';
import { CreateItemDto, CreateMeetingDto } from '../dto/dogy.dto';

/** Only these fields: the token of the extension sets nothing else. */
export class ExtensionTaskDto extends PickType(CreateItemDto, [
  'spaceId',
  'title',
  'description',
] as const) {}

export class ExtensionRecordingDto extends PickType(CreateMeetingDto, [
  'spaceId',
  'title',
  'startsAt',
] as const) {}
