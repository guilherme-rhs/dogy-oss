import { Module } from '@nestjs/common';
import { PasswordLockService } from '../auth/services/password-lock.service';
import { CollaborationModule } from '../../collaboration/collaboration.module';
import { PageModule } from '../page/page.module';
import { SearchModule } from '../search/search.module';
import { AccessTokenController } from './access-token/access-token.controller';
import { AccessTokenService } from './access-token/access-token.service';
import { DogyController } from './dogy.controller';
import { DogyService } from './dogy.service';
import { ExtensionController } from './extension/extension.controller';
import { McpPagesService } from './mcp/mcp-pages.service';
import { McpToolsService } from './mcp/mcp-tools.service';
import { McpController } from './mcp/mcp.controller';
import { TranscriptionController } from './transcription/transcription.controller';
import { TranscriptionService } from './transcription/transcription.service';
import { TranscriptionSettingsService } from './transcription/transcription-settings.service';

@Module({
  imports: [CollaborationModule, PageModule, SearchModule],
  controllers: [
    DogyController,
    AccessTokenController,
    McpController,
    ExtensionController,
    TranscriptionController,
  ],
  providers: [
    DogyService,
    AccessTokenService,
    PasswordLockService,
    McpPagesService,
    McpToolsService,
    TranscriptionService,
    TranscriptionSettingsService,
  ],
})
export class DogyModule {}
