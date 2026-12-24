import { Module } from '@nestjs/common';
import { PasswordLockService } from '../auth/services/password-lock.service';
import { CollaborationModule } from '../../collaboration/collaboration.module';
import { PageModule } from '../page/page.module';
import { SearchModule } from '../search/search.module';
import { ShareModule } from '../share/share.module';
import { AccessTokenController } from './access-token/access-token.controller';
import { AccessTokenService } from './access-token/access-token.service';
import { AgentsController } from './agents/agents.controller';
import { AgentsService } from './agents/agents.service';
import { OauthController } from './agents/oauth.controller';
import { OauthService } from './agents/oauth.service';
import { DogyController } from './dogy.controller';
import { DogyService } from './dogy.service';
import { EngineController } from './engine/engine.controller';
import { EngineService } from './engine/engine.service';
import { EngineSettingsService } from './engine/engine-settings.service';
import { ExtensionController } from './extension/extension.controller';
import { McpPagesService } from './mcp/mcp-pages.service';
import { McpToolsService } from './mcp/mcp-tools.service';
import { McpController } from './mcp/mcp.controller';
import { AgentWaitService } from './room/agent-wait.service';
import { AgentWebhookService } from './room/agent-webhook.service';
import { AgentWorkingService } from './room/agent-working.service';
import { DecisionsService } from './room/decisions.service';
import { RoomController } from './room/room.controller';
import { RoomService } from './room/room.service';
import { RoomToolsService } from './room/room-tools.service';
import { WakeController } from './room/wake.controller';
import { TranscriptionController } from './transcription/transcription.controller';
import { TranscriptionService } from './transcription/transcription.service';
import { TranscriptionSettingsService } from './transcription/transcription-settings.service';

@Module({
  imports: [CollaborationModule, PageModule, SearchModule, ShareModule],
  controllers: [
    DogyController,
    AccessTokenController,
    McpController,
    ExtensionController,
    TranscriptionController,
    AgentsController,
    OauthController,
    RoomController,
    WakeController,
    EngineController,
  ],
  providers: [
    DogyService,
    AccessTokenService,
    PasswordLockService,
    McpPagesService,
    McpToolsService,
    TranscriptionService,
    TranscriptionSettingsService,
    AgentsService,
    OauthService,
    RoomService,
    DecisionsService,
    AgentWaitService,
    AgentWebhookService,
    AgentWorkingService,
    RoomToolsService,
    EngineSettingsService,
    EngineService,
  ],
})
export class DogyModule {}
