import {
  Body,
  Controller,
  Header,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { FastifyRequest } from 'fastify';
import { User } from '@dogy/db/types/entity.types';
import { AuthUser } from '../../../common/decorators/auth-user.decorator';
import { RequireSessionAuth } from '../../../common/decorators/require-session-auth.decorator';
import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard';
import { IdDto } from '../dto/dogy.dto';
import { DogyService } from '../dogy.service';
import { isMcpEnabled } from '../mcp/mcp-enabled';
import {
  AgentPermissionsDto,
  AgentTokenDto,
  AgentWebhookDto,
  ApproveSignInDto,
  CreateAgentDto,
  SignInRequestDto,
  UpdateAgentDto,
} from './agents.dto';
import { AgentsService } from './agents.service';
import { OauthService } from './oauth.service';

const sessionOf = (req: FastifyRequest) => (req.raw as any).sessionId as string;

/** Only a signed-in person manages agents. An agent never reaches this. */
@RequireSessionAuth()
@UseGuards(JwtAuthGuard)
@Controller('dogy/agents')
export class AgentsController {
  constructor(
    private readonly agents: AgentsService,
    private readonly oauth: OauthService,
    private readonly dogy: DogyService,
  ) {}

  @HttpCode(HttpStatus.OK)
  @Post()
  async list(@AuthUser() user: User, @Req() req: FastifyRequest) {
    const [agents, spaces] = await Promise.all([
      this.agents.list(user),
      this.dogy.listMySpaces(user),
    ]);
    return {
      agents,
      spaces,
      mcpUrl: this.oauth.resource,
      isMcpEnabled: isMcpEnabled((req.raw as any).workspace),
      now: new Date(),
    };
  }

  /** One that Dogy runs needs no token. */
  @HttpCode(HttpStatus.OK)
  @Post('create-internal')
  async createInternal(
    @Body() dto: AgentPermissionsDto,
    @AuthUser() user: User,
    @Req() req: FastifyRequest,
  ) {
    const { id } = await this.agents.create(
      { ...dto, program: 'claude-code', runsIn: 'interno' },
      user,
      sessionOf(req),
    );
    return { id };
  }

  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  @Post('create-with-token')
  async createWithToken(
    @Body() dto: CreateAgentDto,
    @AuthUser() user: User,
    @Req() req: FastifyRequest,
  ) {
    const agent = await this.agents.create(dto, user, sessionOf(req));
    return this.agents.issueManualToken(agent);
  }

  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  @Post('new-token')
  newToken(
    @Body() dto: AgentTokenDto,
    @AuthUser() user: User,
    @Req() req: FastifyRequest,
  ) {
    return this.agents.createManualToken(
      dto.id,
      user,
      sessionOf(req),
      dto.password,
    );
  }

  @HttpCode(HttpStatus.OK)
  @Post('update')
  update(
    @Body() dto: UpdateAgentDto,
    @AuthUser() user: User,
    @Req() req: FastifyRequest,
  ) {
    return this.agents.update(dto, user, sessionOf(req));
  }

  @HttpCode(HttpStatus.OK)
  @Post('turn-off')
  turnOff(@Body() dto: IdDto, @AuthUser() user: User) {
    return this.agents.turnOff(dto.id, user);
  }

  @HttpCode(HttpStatus.OK)
  @Post('turn-on')
  turnOn(@Body() dto: IdDto, @AuthUser() user: User) {
    return this.agents.turnOn(dto.id, user);
  }

  @HttpCode(HttpStatus.OK)
  @Post('remove')
  remove(@Body() dto: IdDto, @AuthUser() user: User) {
    return this.agents.remove(dto.id, user);
  }

  @HttpCode(HttpStatus.OK)
  @Post('uses')
  uses(@Body() dto: IdDto, @AuthUser() user: User) {
    return this.agents.listUses(dto.id, user);
  }

  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  @Post('wake-key/create')
  createWakeKey(@Body() dto: IdDto, @AuthUser() user: User) {
    return this.agents.createWakeKey(dto.id, user);
  }

  @HttpCode(HttpStatus.OK)
  @Post('wake-key/remove')
  removeWakeKey(@Body() dto: IdDto, @AuthUser() user: User) {
    return this.agents.removeWakeKey(dto.id, user);
  }

  @HttpCode(HttpStatus.OK)
  @Post('webhook/save')
  saveWebhook(@Body() dto: AgentWebhookDto, @AuthUser() user: User) {
    return this.agents.saveWebhook(dto, user);
  }

  @HttpCode(HttpStatus.OK)
  @Post('webhook/remove')
  removeWebhook(@Body() dto: IdDto, @AuthUser() user: User) {
    return this.agents.removeWebhook(dto.id, user);
  }

  // The screen that the program opens in the browser.

  @HttpCode(HttpStatus.OK)
  @Post('sign-in/describe')
  describe(@Body() dto: SignInRequestDto, @AuthUser() user: User) {
    return this.oauth.describe(dto, user);
  }

  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  @Post('sign-in/approve')
  approve(
    @Body() dto: ApproveSignInDto,
    @AuthUser() user: User,
    @Req() req: FastifyRequest,
  ) {
    return this.oauth.approve(dto, user, sessionOf(req));
  }

  @HttpCode(HttpStatus.OK)
  @Post('sign-in/deny')
  deny(@Body() dto: SignInRequestDto) {
    return this.oauth.deny(dto);
  }
}
