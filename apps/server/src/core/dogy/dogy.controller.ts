import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  Res,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FastifyReply, FastifyRequest } from 'fastify';
import { User } from '@dogy/db/types/entity.types';
import { AuthUser } from '../../common/decorators/auth-user.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { FileInterceptor } from '../../common/interceptors/file.interceptor';
import { readAudioUpload } from './audio-upload';
import { DogyService } from './dogy.service';
import {
  CreateContextDto,
  CreateFeatureDto,
  CreateItemDto,
  CreateLinkDto,
  CreateMeetingDto,
  CreateProjectDto,
  EntityDto,
  IdDto,
  ImportTranscriptDto,
  MoveItemDto,
  OverviewActivityDto,
  PageIdDto,
  SavePageVersionDto,
  SearchItemsDto,
  SpaceFilterDto,
  TaskFromExcerptDto,
  UpdateItemDto,
  UpdateMeetingDto,
  UpdateProjectDto,
} from './dto/dogy.dto';

@UseGuards(JwtAuthGuard)
@Controller('dogy')
export class DogyController {
  constructor(private readonly dogy: DogyService) {}

  @HttpCode(HttpStatus.OK)
  @Post('overview/activity')
  overviewActivity(@Body() dto: OverviewActivityDto, @AuthUser() user: User) {
    return this.dogy.overviewActivity(user, dto);
  }

  @HttpCode(HttpStatus.OK)
  @Post('spaces/editable')
  editableSpaces(@AuthUser() user: User) {
    return this.dogy.myEditableSpaces(user);
  }

  @HttpCode(HttpStatus.OK)
  @Post('people')
  listPeople(@Body() dto: SpaceFilterDto, @AuthUser() user: User) {
    return this.dogy.listPeople(user, dto.spaceId);
  }

  @HttpCode(HttpStatus.OK)
  @Post('items')
  listItems(@Body() dto: SpaceFilterDto, @AuthUser() user: User) {
    return this.dogy.listItems(user, dto.spaceId);
  }

  @HttpCode(HttpStatus.OK)
  @Post('items/search')
  searchItems(@Body() dto: SearchItemsDto, @AuthUser() user: User) {
    return this.dogy.searchItems(dto, user);
  }

  @HttpCode(HttpStatus.OK)
  @Post('items/create')
  createItem(@Body() dto: CreateItemDto, @AuthUser() user: User) {
    return this.dogy.createItem(dto, user);
  }

  @HttpCode(HttpStatus.OK)
  @Post('items/update')
  updateItem(@Body() dto: UpdateItemDto, @AuthUser() user: User) {
    return this.dogy.updateItem(dto, user);
  }

  @HttpCode(HttpStatus.OK)
  @Post('items/agent-changes')
  agentChanges(@Body() dto: IdDto, @AuthUser() user: User) {
    return this.dogy.listAgentChanges(dto.id, user);
  }

  @HttpCode(HttpStatus.OK)
  @Post('items/undo-agent-change')
  undoAgentChange(@Body() dto: IdDto, @AuthUser() user: User) {
    return this.dogy.undoAgentChange(dto.id, user);
  }

  @HttpCode(HttpStatus.OK)
  @Post('items/move')
  moveItem(@Body() dto: MoveItemDto, @AuthUser() user: User) {
    return this.dogy.moveItem(dto, user);
  }

  @HttpCode(HttpStatus.OK)
  @Post('items/delete')
  deleteItem(@Body() dto: IdDto, @AuthUser() user: User) {
    return this.dogy.deleteItem(dto.id, user);
  }

  @HttpCode(HttpStatus.OK)
  @Post('projects')
  listProjects(@Body() dto: SpaceFilterDto, @AuthUser() user: User) {
    return this.dogy.listProjects(user, dto.spaceId);
  }

  @HttpCode(HttpStatus.OK)
  @Post('projects/create')
  createProject(@Body() dto: CreateProjectDto, @AuthUser() user: User) {
    return this.dogy.createProject(dto, user);
  }

  @HttpCode(HttpStatus.OK)
  @Post('projects/update')
  updateProject(@Body() dto: UpdateProjectDto, @AuthUser() user: User) {
    return this.dogy.updateProject(dto, user);
  }

  @HttpCode(HttpStatus.OK)
  @Post('projects/delete')
  deleteProject(@Body() dto: IdDto, @AuthUser() user: User) {
    return this.dogy.deleteProject(dto.id, user);
  }

  @HttpCode(HttpStatus.OK)
  @Post('projects/docs')
  projectDocs(@Body() dto: IdDto, @AuthUser() user: User) {
    return this.dogy.projectDocs(dto.id, user);
  }

  @HttpCode(HttpStatus.OK)
  @Post('projects/of-page')
  projectOfPage(@Body() dto: PageIdDto, @AuthUser() user: User) {
    return this.dogy.projectOfPage(dto.pageId, user);
  }

  @HttpCode(HttpStatus.OK)
  @Post('features/create')
  createFeature(@Body() dto: CreateFeatureDto, @AuthUser() user: User) {
    return this.dogy.createFeature(dto, user);
  }

  @HttpCode(HttpStatus.OK)
  @Post('features/delete')
  deleteFeature(@Body() dto: IdDto, @AuthUser() user: User) {
    return this.dogy.deleteFeature(dto.id, user);
  }

  @HttpCode(HttpStatus.OK)
  @Post('meetings')
  listMeetings(@Body() dto: SpaceFilterDto, @AuthUser() user: User) {
    return this.dogy.listMeetings(user, dto.spaceId);
  }

  @HttpCode(HttpStatus.OK)
  @Post('meetings/info')
  getMeeting(@Body() dto: IdDto, @AuthUser() user: User) {
    return this.dogy.getMeeting(dto.id, user);
  }

  @HttpCode(HttpStatus.OK)
  @Post('meetings/create')
  createMeeting(@Body() dto: CreateMeetingDto, @AuthUser() user: User) {
    return this.dogy.createMeeting(dto, user);
  }

  @HttpCode(HttpStatus.OK)
  @Post('meetings/update')
  updateMeeting(@Body() dto: UpdateMeetingDto, @AuthUser() user: User) {
    return this.dogy.updateMeeting(dto, user);
  }

  @HttpCode(HttpStatus.OK)
  @Post('meetings/delete')
  deleteMeeting(@Body() dto: IdDto, @AuthUser() user: User) {
    return this.dogy.deleteMeeting(dto.id, user);
  }

  @HttpCode(HttpStatus.OK)
  @Post('meetings/:id/audio')
  @UseInterceptors(FileInterceptor)
  async uploadAudio(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: any,
    @AuthUser() user: User,
  ) {
    const { data, mime } = await readAudioUpload(req);
    return this.dogy.saveAudio(id, user, data, mime);
  }

  @Get('meetings/:id/audio')
  async getAudio(
    @Param('id', ParseUUIDPipe) id: string,
    @AuthUser() user: User,
    @Req() req: FastifyRequest,
    @Res() res: FastifyReply,
  ) {
    const { data, mime } = await this.dogy.readAudio(id, user);
    res.headers({
      'Content-Type': mime,
      'Accept-Ranges': 'bytes',
      'Cache-Control': 'private, no-cache',
      'X-Content-Type-Options': 'nosniff',
    });
    const range = req.headers.range?.match(/^bytes=(\d+)-(\d*)$/);
    if (!range) return res.send(data);

    const last = data.length - 1;
    const start = Number(range[1]);
    const end = range[2] ? Math.min(Number(range[2]), last) : last;
    if (start > end) {
      return res
        .status(416)
        .header('Content-Range', `bytes */${data.length}`)
        .send();
    }
    return res
      .status(206)
      .header('Content-Range', `bytes ${start}-${end}/${data.length}`)
      .send(data.subarray(start, end + 1));
  }

  @HttpCode(HttpStatus.OK)
  @Post('transcripts/import')
  importTranscript(@Body() dto: ImportTranscriptDto, @AuthUser() user: User) {
    return this.dogy.importTranscript(dto, user);
  }

  @HttpCode(HttpStatus.OK)
  @Post('transcripts/create-task')
  taskFromExcerpt(@Body() dto: TaskFromExcerptDto, @AuthUser() user: User) {
    return this.dogy.taskFromExcerpt(dto, user);
  }

  @HttpCode(HttpStatus.OK)
  @Post('contexts')
  listContexts(@Body() dto: SpaceFilterDto, @AuthUser() user: User) {
    return this.dogy.listContexts(user, dto.spaceId);
  }

  @HttpCode(HttpStatus.OK)
  @Post('contexts/create')
  createContext(@Body() dto: CreateContextDto, @AuthUser() user: User) {
    return this.dogy.createContext(dto, user);
  }

  @HttpCode(HttpStatus.OK)
  @Post('graph')
  graph(@Body() dto: SpaceFilterDto, @AuthUser() user: User) {
    return this.dogy.graph(user, dto.spaceId);
  }

  @HttpCode(HttpStatus.OK)
  @Post('links')
  listLinks(@Body() dto: EntityDto, @AuthUser() user: User) {
    return this.dogy.listLinks(dto.type, dto.id, user);
  }

  @HttpCode(HttpStatus.OK)
  @Post('links/create')
  createLink(@Body() dto: CreateLinkDto, @AuthUser() user: User) {
    return this.dogy.createLink(dto, user);
  }

  @HttpCode(HttpStatus.OK)
  @Post('links/delete')
  deleteLink(@Body() dto: IdDto, @AuthUser() user: User) {
    return this.dogy.deleteLink(dto.id, user);
  }

  @HttpCode(HttpStatus.OK)
  @Post('page-version')
  getPageVersion(@Body() dto: PageIdDto, @AuthUser() user: User) {
    return this.dogy.getPageVersion(dto.pageId, user);
  }

  @HttpCode(HttpStatus.OK)
  @Post('page-version/save')
  savePageVersion(@Body() dto: SavePageVersionDto, @AuthUser() user: User) {
    return this.dogy.savePageVersion(dto, user);
  }
}
