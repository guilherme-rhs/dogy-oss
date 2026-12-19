import { Inject, Logger, OnModuleDestroy } from '@nestjs/common';
import { OnWorkerEvent, Processor, WorkerHost } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { InjectKysely } from 'nestjs-kysely';
import { KyselyDB } from '@dogy/db/types/kysely.types';
import { QueueJob, QueueName } from '../../integrations/queue/constants';
import {
  IApprovalRejectedNotificationJob,
  IApprovalRequestedNotificationJob,
  ICommentNotificationJob,
  ICommentResolvedNotificationJob,
  IPageMentionNotificationJob,
  IPageUpdateNotificationJob,
  IPageVerifiedNotificationJob,
  IPermissionGrantedNotificationJob,
  IVerificationExpiringNotificationJob,
  IVerificationExpiredNotificationJob,
  IVerificationInvalidatedJob,
} from '../../integrations/queue/constants/queue.interface';
import { CommentNotificationService } from './services/comment.notification';
import { PageNotificationService } from './services/page.notification';
import { VerificationNotificationService } from './services/verification.notification';
import { WsService } from '../../ws/ws.service';
import {
  AUDIT_SERVICE,
  IAuditService,
} from '../../integrations/audit/audit.service';
import { AuditEvent, AuditResource } from '../../common/events/audit-events';
import { DomainService } from '../../integrations/environment/domain.service';

@Processor(QueueName.NOTIFICATION_QUEUE)
export class NotificationProcessor
  extends WorkerHost
  implements OnModuleDestroy
{
  private readonly logger = new Logger(NotificationProcessor.name);

  constructor(
    private readonly commentNotificationService: CommentNotificationService,
    private readonly pageNotificationService: PageNotificationService,
    private readonly verificationNotificationService: VerificationNotificationService,
    private readonly domainService: DomainService,
    private readonly wsService: WsService,
    @Inject(AUDIT_SERVICE) private readonly auditService: IAuditService,
    @InjectKysely() private readonly db: KyselyDB,
  ) {
    super();
  }

  async process(
    job: Job<
      | ICommentNotificationJob
      | ICommentResolvedNotificationJob
      | IPageMentionNotificationJob
      | IPageUpdateNotificationJob
      | IPermissionGrantedNotificationJob
      | IVerificationExpiringNotificationJob
      | IVerificationExpiredNotificationJob
      | IPageVerifiedNotificationJob
      | IApprovalRequestedNotificationJob
      | IApprovalRejectedNotificationJob
      | IVerificationInvalidatedJob,
      void
    >,
  ): Promise<void> {
    try {

      const workspaceId = await this.resolveWorkspaceId(job);
      if (!workspaceId) {
        this.logger.debug(
          `Skipping ${job.name} job ${job.id}: workspace not found`,
        );
        return;
      }
      const appUrl = this.domainService.getUrl();

      switch (job.name) {
        case QueueJob.COMMENT_NOTIFICATION: {
          await this.commentNotificationService.processComment(
            job.data as ICommentNotificationJob,
            appUrl,
          );
          break;
        }

        case QueueJob.COMMENT_RESOLVED_NOTIFICATION: {
          await this.commentNotificationService.processResolved(
            job.data as ICommentResolvedNotificationJob,
            appUrl,
          );
          break;
        }

        case QueueJob.PAGE_MENTION_NOTIFICATION: {
          await this.pageNotificationService.processPageMention(
            job.data as IPageMentionNotificationJob,
            appUrl,
          );
          break;
        }

        case QueueJob.PAGE_PERMISSION_GRANTED: {
          await this.pageNotificationService.processPermissionGranted(
            job.data as IPermissionGrantedNotificationJob,
            appUrl,
          );
          break;
        }

        case QueueJob.PAGE_UPDATED: {
          await this.pageNotificationService.processPageUpdate(
            job.data as IPageUpdateNotificationJob,
            appUrl,
          );
          break;
        }

        case QueueJob.PAGE_UPDATE_DIGEST: {
          const { userId } = job.data as unknown as { userId: string };
          await this.pageNotificationService.processDigest(userId, appUrl);
          break;
        }

        case QueueJob.PAGE_VERIFICATION_EXPIRING: {
          await this.verificationNotificationService.processVerificationExpiring(
            job.data as IVerificationExpiringNotificationJob,
            appUrl,
          );
          break;
        }

        case QueueJob.PAGE_VERIFICATION_EXPIRED: {
          await this.verificationNotificationService.processVerificationExpired(
            job.data as IVerificationExpiredNotificationJob,
            appUrl,
          );
          break;
        }

        case QueueJob.PAGE_VERIFIED_NOTIFICATION: {
          await this.verificationNotificationService.processPageVerified(
            job.data as IPageVerifiedNotificationJob,
          );
          break;
        }

        case QueueJob.PAGE_APPROVAL_REQUESTED_NOTIFICATION: {
          await this.verificationNotificationService.processApprovalRequested(
            job.data as IApprovalRequestedNotificationJob,
            appUrl,
          );
          break;
        }

        case QueueJob.PAGE_APPROVAL_REJECTED_NOTIFICATION: {
          await this.verificationNotificationService.processApprovalRejected(
            job.data as IApprovalRejectedNotificationJob,
            appUrl,
          );
          break;
        }

        case QueueJob.PAGE_VERIFICATION_INVALIDATED: {
          const data = job.data as IVerificationInvalidatedJob;
          await this.afterVerificationInvalidated(data);
          await this.verificationNotificationService.processVerificationInvalidated(
            data,
            appUrl,
          );
          break;
        }

        default:
          this.logger.warn(`Unknown notification job: ${job.name}`);
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Unknown error';
      this.logger.error(`Failed to process ${job.name}: ${message}`);
      throw err;
    }
  }

  private async afterVerificationInvalidated(
    data: IVerificationInvalidatedJob,
  ): Promise<void> {
    const { pageId, spaceId, workspaceId, actorId } = data;
    try {
      const page = await this.db
        .selectFrom('pages')
        .select('title')
        .where('id', '=', pageId)
        .executeTakeFirst();

      await this.auditService.logWithContext(
        {
          event: AuditEvent.PAGE_VERIFICATION_INVALIDATED,
          resourceType: AuditResource.PAGE,
          resourceId: pageId,
          spaceId,
          metadata: {
            pageTitle: page?.title,
            verificationType: data.verificationType,
            previousStatus: data.previousStatus,
            newStatus: data.newStatus,
            source: data.source,
          },
        },
        {
          workspaceId,
          actorId: actorId ?? undefined,
          actorType: actorId ? 'user' : 'system',
        },
      );
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Unknown error';
      this.logger.error(`Failed to audit verification invalidation: ${message}`);
    }

    try {
      await this.wsService.emitPageEvent(spaceId, pageId, {
        operation: 'verificationUpdated',
        pageId,
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Unknown error';
      this.logger.error(`Failed to emit verificationUpdated: ${message}`);
    }
  }

  private async resolveWorkspaceId(job: Job): Promise<string | undefined> {
    if (
      job.name === QueueJob.PAGE_VERIFICATION_EXPIRING ||
      job.name === QueueJob.PAGE_VERIFICATION_EXPIRED
    ) {
      const { verificationId } = job.data as { verificationId: string };
      const row = await this.db
        .selectFrom('pageVerifications')
        .select('workspaceId')
        .where('id', '=', verificationId)
        .executeTakeFirst();
      return row?.workspaceId;
    }
    return (job.data as { workspaceId?: string }).workspaceId;
  }

  @OnWorkerEvent('failed')
  onError(job: Job) {
    this.logger.error(
      `Error processing ${job.name} job. Reason: ${job.failedReason}`,
    );
  }

  async onModuleDestroy(): Promise<void> {
    if (this.worker) {
      await this.worker.close();
    }
  }
}
