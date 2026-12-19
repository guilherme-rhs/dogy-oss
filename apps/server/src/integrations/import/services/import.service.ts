import {
  BadRequestException,
  HttpException,
  Injectable,
  Logger,
} from '@nestjs/common';
import { PageRepo } from '@dogy/db/repos/page/page.repo';
import { MultipartFile } from '@fastify/multipart';
import * as path from 'path';
import { InjectKysely } from 'nestjs-kysely';
import { KyselyDB } from '@dogy/db/types/kysely.types';
import {
  bufferMultipartFile,
  generateSlugId,
  sanitizeFileName,
  streamMultipartFile,
} from '../../../common/helpers';
import { generateJitteredKeyBetween } from 'fractional-indexing-jittered';
import { convertFile } from '../../../collaboration/document-conversion/document-conversion';
import {
  FileTaskStatus,
  FileTaskType,
  getFileTaskFolderPath,
} from '../utils/file.utils';
import { v7 as uuid7 } from 'uuid';
import { StorageService } from '../../storage/storage.service';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { QueueJob, QueueName } from '../../queue/constants';
import type { ImportedPage } from '../utils/import-page';
import { HtmlBlockRepo } from '@dogy/db/repos/html-block/html-block.repo';
import { InsertablePage } from '@dogy/db/types/entity.types';
import { executeTx } from '@dogy/db/utils';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { EventName } from '../../../common/events/event.contants';

@Injectable()
export class ImportService {
  private readonly logger = new Logger(ImportService.name);

  constructor(
    private readonly pageRepo: PageRepo,
    private readonly storageService: StorageService,
    @InjectKysely() private readonly db: KyselyDB,
    @InjectQueue(QueueName.FILE_TASK_QUEUE)
    private readonly fileTaskQueue: Queue,
    private readonly htmlBlockRepo: HtmlBlockRepo,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async importPage(
    filePromise: Promise<MultipartFile>,
    userId: string,
    spaceId: string,
    workspaceId: string,
  ) {
    const file = await filePromise;
    const fileBuffer = await bufferMultipartFile(file);
    const fileExtension = path.extname(file.filename).toLowerCase();
    const fileName = sanitizeFileName(
      path.basename(file.filename, fileExtension),
    );
    const fileContent = fileBuffer.toString();

    let page: ImportedPage;
    try {
      page = await convertFile(
        {
          kind: 'import-page',
          input: fileContent,
          page: {
            format: fileExtension === '.md' ? 'markdown' : 'html',
            spaceId,
          },
        },
        userId,
      );
    } catch (err) {
      if (err instanceof HttpException) throw err;
      const message = 'Error processing file content';
      this.logger.error(message, err);
      throw new BadRequestException(message);
    }

    const { content, htmlBlocks: blocks } = page;
    let createdPage = null;
    try {
      const insertablePage: InsertablePage = {
        slugId: generateSlugId(),
        title: page.title || fileName,
        content: content as any,
        textContent: page.textContent,
        ydoc: Buffer.from(page.ydoc, 'base64'),
        position: await this.getNewPagePosition(spaceId),
        spaceId,
        creatorId: userId,
        workspaceId,
        lastUpdatedById: userId,
      };

      if (blocks.length === 0) {
        createdPage = await this.pageRepo.insertPage(insertablePage);
      } else {
        // not insertPage: it emits PAGE_CREATED, which must wait for the commit
        createdPage = await executeTx(this.db, async (trx) => {
          const { id } = await trx
            .insertInto('pages')
            .values(insertablePage)
            .returning('id')
            .executeTakeFirstOrThrow();
          await this.htmlBlockRepo.insertMany(
            blocks.map((block) => ({
              id: block.id,
              workspaceId,
              pageId: id,
              content: block.content,
              creatorId: userId,
            })),
            trx,
          );
          return this.pageRepo.findById(id, { trx });
        });
        this.eventEmitter.emit(EventName.PAGE_CREATED, {
          pageIds: [createdPage.id],
          workspaceId,
        });
      }

      this.logger.debug(
        `Successfully imported "${page.title}${fileExtension}. ID: ${createdPage.id} - SlugId: ${createdPage.slugId}"`,
      );
    } catch (err) {
      const message = 'Failed to create imported page';
      this.logger.error(message, err);
      throw new BadRequestException(message);
    }

    return createdPage;
  }

  async getNewPagePosition(
    spaceId: string,
    parentPageId?: string,
  ): Promise<string> {
    let query = this.db
      .selectFrom('pages')
      .select(['id', 'position'])
      .where('spaceId', '=', spaceId)
      .orderBy('position', (ob) => ob.collate('C').desc())
      .limit(1);

    if (parentPageId) {
      query = query.where('parentPageId', '=', parentPageId);
    } else {
      query = query.where('parentPageId', 'is', null);
    }

    const lastPage = await query.executeTakeFirst();

    if (lastPage) {
      return generateJitteredKeyBetween(lastPage.position, null);
    } else {
      return generateJitteredKeyBetween(null, null);
    }
  }

  async importZip(
    filePromise: Promise<MultipartFile>,
    source: string,
    userId: string,
    spaceId: string,
    workspaceId: string,
  ) {
    const file = await filePromise;
    const fileExtension = path.extname(file.filename).toLowerCase();
    const fileName = sanitizeFileName(
      path.basename(file.filename, fileExtension),
    );
    const fileNameWithExt = fileName + fileExtension;

    const fileTaskId = uuid7();
    const filePath = `${getFileTaskFolderPath(FileTaskType.Import, workspaceId)}/${fileTaskId}/${fileNameWithExt}`;

    // upload file
    const fileSize = await streamMultipartFile(file, (stream) =>
      this.storageService.upload(filePath, stream),
    );

    const fileTask = await this.db
      .insertInto('fileTasks')
      .values({
        id: fileTaskId,
        type: FileTaskType.Import,
        source: source,
        status: FileTaskStatus.Processing,
        fileName: fileNameWithExt,
        filePath: filePath,
        fileSize: fileSize,
        fileExt: 'zip',
        creatorId: userId,
        spaceId: spaceId,
        workspaceId: workspaceId,
      })
      .returningAll()
      .executeTakeFirst();

    await this.fileTaskQueue.add(QueueJob.IMPORT_TASK, {
      fileTaskId: fileTaskId,
    });

    return fileTask;
  }
}
