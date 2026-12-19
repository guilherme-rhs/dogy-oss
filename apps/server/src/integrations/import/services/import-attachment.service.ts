import { Injectable, Logger } from '@nestjs/common';
import { InjectKysely } from 'nestjs-kysely';
import { KyselyDB } from '@dogy/db/types/kysely.types';
import { StorageService } from '../../storage/storage.service';
import { createReadStream } from 'node:fs';
import { promises as fs } from 'fs';
import { getMimeType } from '../../../common/helpers';
import { FileTask } from '@dogy/db/types/entity.types';
import { AttachmentUpload } from '../utils/import-attachments';
import pLimit from 'p-limit';

@Injectable()
export class ImportAttachmentService {
  private readonly logger = new Logger(ImportAttachmentService.name);
  private readonly CONCURRENT_UPLOADS = 3;
  private readonly MAX_RETRIES = 2;
  private readonly RETRY_DELAY = 2000;

  constructor(
    private readonly storageService: StorageService,
    @InjectKysely() private readonly db: KyselyDB,
  ) {}

  async uploadAll(
    uploads: AttachmentUpload[],
    { pageId, fileTask }: { pageId: string; fileTask: FileTask },
  ): Promise<void> {
    if (uploads.length === 0) return;
    const limit = pLimit(this.CONCURRENT_UPLOADS);
    const uploadStats = {
      total: uploads.length,
      completed: 0,
      failed: 0,
      failedFiles: [] as string[],
    };

    try {
      await Promise.all(
        uploads.map((upload) =>
          limit(() =>
            this.uploadWithRetry({ ...upload, pageId, fileTask, uploadStats }),
          ),
        ),
      );
    } catch (err) {
      this.logger.error('Import attachment upload error', err);
    }

    this.logger.debug(
      `Upload completed: ${uploadStats.completed}/${uploadStats.total} successful, ${uploadStats.failed} failed`,
    );

    if (uploadStats.failed > 0) {
      this.logger.warn(
        `Failed to upload ${uploadStats.failed} files:`,
        uploadStats.failedFiles,
      );
    }
  }

  private async uploadWithRetry(
    opts: AttachmentUpload & {
      pageId: string;
      fileTask: FileTask;
      uploadStats: {
        total: number;
        completed: number;
        failed: number;
        failedFiles: string[];
      };
    },
  ): Promise<void> {
    const {
      abs,
      storageFilePath,
      attachmentId,
      fileNameWithExt,
      ext,
      pageId,
      fileTask,
      uploadStats,
    } = opts;

    let lastError: Error;

    for (let attempt = 1; attempt <= this.MAX_RETRIES; attempt++) {
      try {
        const fileStream = createReadStream(abs);
        await this.storageService.uploadStream(storageFilePath, fileStream, {
          recreateClient: true,
        });

        const stat = await fs.stat(abs);

        await this.db
          .insertInto('attachments')
          .values({
            id: attachmentId,
            filePath: storageFilePath,
            fileName: fileNameWithExt,
            diagramType: opts.diagramType,
            fileSize: stat.size,
            mimeType: getMimeType(fileNameWithExt),
            type: 'file',
            fileExt: ext,
            creatorId: fileTask.creatorId,
            workspaceId: fileTask.workspaceId,
            pageId,
            spaceId: fileTask.spaceId,
          })
          .execute();

        uploadStats.completed++;

        if (uploadStats.completed % 10 === 0) {
          this.logger.debug(
            `Upload progress: ${uploadStats.completed}/${uploadStats.total}`,
          );
        }

        return;
      } catch (error) {
        lastError = error as Error;
        this.logger.warn(
          `Upload attempt ${attempt}/${this.MAX_RETRIES} failed for ${fileNameWithExt}: ${error instanceof Error ? error.message : String(error)}`,
        );

        if (attempt < this.MAX_RETRIES) {
          await new Promise((resolve) =>
            setTimeout(resolve, this.RETRY_DELAY * attempt),
          );
        }
      }
    }

    uploadStats.failed++;
    uploadStats.failedFiles.push(fileNameWithExt);
    this.logger.error(
      `Failed to upload ${fileNameWithExt} after ${this.MAX_RETRIES} attempts:`,
      lastError,
    );
  }
}
