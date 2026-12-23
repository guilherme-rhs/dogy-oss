import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { UserSessionRepo } from '@dogy/db/repos/session/user-session.repo';
import { CreateWorkspaceDto } from '../dto/create-workspace.dto';
import { UpdateWorkspaceDto } from '../dto/update-workspace.dto';
import { SpaceService } from '../../space/services/space.service';
import { CreateSpaceDto } from '../../space/dto/create-space.dto';
import { SpaceRole, UserRole } from '../../../common/helpers/types/permission';
import { SpaceMemberService } from '../../space/services/space-member.service';
import { EnvironmentService } from '../../../integrations/environment/environment.service';
import { WorkspaceRepo } from '@dogy/db/repos/workspace/workspace.repo';
import { KyselyDB, KyselyTransaction } from '@dogy/db/types/kysely.types';
import { executeTx, invalidateAfterCommit } from '@dogy/db/utils';
import { InjectKysely } from 'nestjs-kysely';
import { User } from '@dogy/db/types/entity.types';
import { GroupUserRepo } from '@dogy/db/repos/group/group-user.repo';
import { GroupRepo } from '@dogy/db/repos/group/group.repo';
import { PaginationOptions } from '@dogy/db/pagination/pagination-options';
import { UpdateWorkspaceUserRoleDto } from '../dto/update-workspace-user-role.dto';
import { UserRepo } from '@dogy/db/repos/user/user.repo';
import {
  DEFAULT_LOCALE,
  WorkspaceUserListStatus,
} from '../workspace.constants';
import {
  getWorkspaceDefaultLocale,
  isAdminActingOnOwner,
} from '../workspace.util';
import { v4 } from 'uuid';
import { InjectQueue } from '@nestjs/bullmq';
import { QueueJob, QueueName } from '../../../integrations/queue/constants';
import { Queue } from 'bullmq';
import { diffAuditTrackedFields } from '../../../common/helpers';
import { CursorPaginationResult } from '@dogy/db/pagination/cursor-pagination';
import { PublicSpaceRepo } from '@dogy/db/repos/public-space/public-space.repo';
import { WatcherRepo } from '@dogy/db/repos/watcher/watcher.repo';
import { FavoriteRepo } from '@dogy/db/repos/favorite/favorite.repo';
import { AuditEvent, AuditResource } from '../../../common/events/audit-events';
import {
  AUDIT_SERVICE,
  IAuditService,
} from '../../../integrations/audit/audit.service';
import { IntegrationConnectionRepo } from '../../integration/repos/integration-connection.repo';
import { isMcpEnabled } from '../../dogy/mcp/mcp-enabled';
import { WsService } from '../../../ws/ws.service';
import { CollabAccessService } from '../../../collaboration/services/collab-access.service';

@Injectable()
export class WorkspaceService {
  private readonly logger = new Logger(WorkspaceService.name);

  constructor(
    private workspaceRepo: WorkspaceRepo,
    private spaceService: SpaceService,
    private spaceMemberService: SpaceMemberService,
    private groupRepo: GroupRepo,
    private groupUserRepo: GroupUserRepo,
    private userRepo: UserRepo,
    private readonly publicSpaceRepo: PublicSpaceRepo,
    private watcherRepo: WatcherRepo,
    private favoriteRepo: FavoriteRepo,
    @InjectKysely() private readonly db: KyselyDB,
    @InjectQueue(QueueName.ATTACHMENT_QUEUE) private attachmentQueue: Queue,
    private readonly environmentService: EnvironmentService,
    @Inject(AUDIT_SERVICE) private readonly auditService: IAuditService,
    private userSessionRepo: UserSessionRepo,
    private integrationConnectionRepo: IntegrationConnectionRepo,
    private wsService: WsService,
    private readonly collabAccessService: CollabAccessService,
  ) {}

  async findById(workspaceId: string) {
    return this.workspaceRepo.findById(workspaceId);
  }

  async getWorkspacePublicData(workspaceId: string) {
    const workspace = await this.db
      .selectFrom('workspaces')
      .select([
        'id',
        'name',
        'logo',
        'settings',
      ])
      .where('id', '=', workspaceId)
      .executeTakeFirst();

    if (!workspace) {
      throw new NotFoundException('Workspace not found');
    }

    const { settings, ...rest } = workspace;

    return {
      ...rest,
      defaultLocale: getWorkspaceDefaultLocale(workspace) ?? DEFAULT_LOCALE,
    };
  }

  async create(
    user: User,
    createWorkspaceDto: CreateWorkspaceDto,
    trx?: KyselyTransaction,
  ) {

    const createdWorkspace = await executeTx(
      this.db,
      async (trx) => {

        // create workspace
        const workspace = await this.workspaceRepo.insertWorkspace(
          {
            name: createWorkspaceDto.name,
            description: createWorkspaceDto.description,
            // A new installation opens /mcp only after an admin turns it on.
            settings: { mcp: { enabled: false }, defaultLocale: user.locale },
          },
          trx,
        );

        // create default group
        const group = await this.groupRepo.createDefaultGroup(workspace.id, {
          userId: user.id,
          trx: trx,
        });

        // add user to workspace
        await trx
          .updateTable('users')
          .set({
            workspaceId: workspace.id,
            role: UserRole.OWNER,
          })
          .where('users.id', '=', user.id)
          .execute();

        // add user to default group created above
        await this.groupUserRepo.insertGroupUser(
          {
            userId: user.id,
            groupId: group.id,
          },
          trx,
        );

        // create default space
        const spaceInfo: CreateSpaceDto = {
          name: user.locale?.startsWith('pt') ? 'Geral' : 'General',
          slug: 'general',
        };

        const createdSpace = await this.spaceService.create(
          user.id,
          workspace.id,
          spaceInfo,
          trx,
        );

        // and add user to space as owner
        await this.spaceMemberService.addUserToSpace(
          user.id,
          createdSpace.id,
          SpaceRole.ADMIN,
          workspace.id,
          trx,
        );

        // add default group to space as writer
        await this.spaceMemberService.addGroupToSpace(
          group.id,
          createdSpace.id,
          SpaceRole.WRITER,
          workspace.id,
          trx,
        );

        // update default spaceId
        workspace.defaultSpaceId = createdSpace.id;
        await this.workspaceRepo.updateWorkspace(
          {
            defaultSpaceId: createdSpace.id,
          },
          workspace.id,
          trx,
        );

        return workspace;
      },
      trx,
    );

    return createdWorkspace;
  }

  async addUserToWorkspace(
    userId: string,
    workspaceId: string,
    assignedRole?: UserRole,
    trx?: KyselyTransaction,
  ): Promise<void> {
    return await executeTx(
      this.db,
      async (trx) => {
        const workspace = await trx
          .selectFrom('workspaces')
          .select(['id', 'defaultRole'])
          .where('workspaces.id', '=', workspaceId)
          .executeTakeFirst();

        if (!workspace) {
          throw new BadRequestException('Workspace not found');
        }

        await trx
          .updateTable('users')
          .set({
            role: assignedRole ?? workspace.defaultRole,
            workspaceId: workspace.id,
          })
          .where('id', '=', userId)
          .execute();
      },
      trx,
    );
  }

  async update(workspaceId: string, updateWorkspaceDto: UpdateWorkspaceDto) {
    if (updateWorkspaceDto.emailDomains) {
      const regex =
        /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9][a-z0-9-]{0,61}[a-z0-9]$/;
      const emailDomains = updateWorkspaceDto.emailDomains.map((domain) =>
        domain.trim().toLowerCase().replace(/^@/, ''),
      );
      const invalidDomains = emailDomains.filter(
        (domain) => !regex.test(domain),
      );
      if (invalidDomains.length > 0) {
        throw new BadRequestException(
          `Invalid email domains: ${invalidDomains.join(', ')}`,
        );
      }
      updateWorkspaceDto.emailDomains = [...new Set(emailDomains)];
    }

    const before: Record<string, any> = {};
    const after: Record<string, any> = {};

    const workspaceBefore = await this.workspaceRepo.findById(workspaceId);
    const settingsBefore = (workspaceBefore?.settings ?? {}) as Record<
      string,
      any
    >;

    await executeTx(this.db, async (trx) => {
      if (
        !this.environmentService.isBetaPublicSpaces() &&
        (typeof updateWorkspaceDto.allowPublicSpaces !== 'undefined' ||
          typeof updateWorkspaceDto.publicSpacesDirectory !== 'undefined')
      ) {
        throw new ForbiddenException(
          'Public spaces are not enabled on this instance',
        );
      }

      if (typeof updateWorkspaceDto.allowPublicSpaces !== 'undefined') {
        const prev = settingsBefore?.publicSpaces?.enabled ?? false;
        if (prev !== updateWorkspaceDto.allowPublicSpaces) {
          before.allowPublicSpaces = prev;
          after.allowPublicSpaces = updateWorkspaceDto.allowPublicSpaces;
        }
        await this.workspaceRepo.updatePublicSpacesSettings(
          workspaceId,
          'enabled',
          updateWorkspaceDto.allowPublicSpaces,
          trx,
        );
        if (!updateWorkspaceDto.allowPublicSpaces) {
          await this.publicSpaceRepo.disableByWorkspaceId(workspaceId, trx);
        }
      }

      if (typeof updateWorkspaceDto.publicSpacesDirectory !== 'undefined') {
        const prev = settingsBefore?.publicSpaces?.directory ?? false;
        if (prev !== updateWorkspaceDto.publicSpacesDirectory) {
          before.publicSpacesDirectory = prev;
          after.publicSpacesDirectory = updateWorkspaceDto.publicSpacesDirectory;
        }
        await this.workspaceRepo.updatePublicSpacesSettings(
          workspaceId,
          'directory',
          updateWorkspaceDto.publicSpacesDirectory,
          trx,
        );
      }

      if (typeof updateWorkspaceDto.defaultPageEditMode !== 'undefined') {
        const prev = settingsBefore?.defaultPageEditMode ?? null;
        const next = updateWorkspaceDto.defaultPageEditMode.toLowerCase();
        if (prev !== next) {
          before.defaultPageEditMode = prev;
          after.defaultPageEditMode = next;
        }
        await this.workspaceRepo.updateDefaultPageEditMode(
          workspaceId,
          next,
          trx,
        );
      }

      if (typeof updateWorkspaceDto.defaultLocale !== 'undefined') {
        const prev = getWorkspaceDefaultLocale(workspaceBefore) ?? DEFAULT_LOCALE;
        if (prev !== updateWorkspaceDto.defaultLocale) {
          before.defaultLocale = prev;
          after.defaultLocale = updateWorkspaceDto.defaultLocale;
        }
        await this.workspaceRepo.updateDefaultLocale(
          workspaceId,
          updateWorkspaceDto.defaultLocale,
          trx,
        );
      }

      if (typeof updateWorkspaceDto.allowMcp !== 'undefined') {
        const prev = isMcpEnabled(workspaceBefore);
        if (prev !== updateWorkspaceDto.allowMcp) {
          before.allowMcp = prev;
          after.allowMcp = updateWorkspaceDto.allowMcp;
        }
        await this.workspaceRepo.updateMcpEnabled(
          workspaceId,
          updateWorkspaceDto.allowMcp,
          trx,
        );
      }

      delete updateWorkspaceDto.allowMcp;
      delete updateWorkspaceDto.allowPublicSpaces;
      delete updateWorkspaceDto.publicSpacesDirectory;
      delete updateWorkspaceDto.defaultPageEditMode;
      delete updateWorkspaceDto.defaultLocale;

      await this.workspaceRepo.updateWorkspace(
        updateWorkspaceDto,
        workspaceId,
        trx,
      );
    });

    const workspace = await this.workspaceRepo.findById(workspaceId, {
      withMemberCount: true,
    });

    const columnChanges = diffAuditTrackedFields(
      [
        'name',
        'logo',
        'emailDomains',
      ],
      updateWorkspaceDto,
      workspaceBefore,
      workspace,
    );
    if (columnChanges) {
      Object.assign(before, columnChanges.before);
      Object.assign(after, columnChanges.after);
    }

    if (Object.keys(after).length > 0) {
      this.auditService.log({
        event: AuditEvent.WORKSPACE_UPDATED,
        resourceType: AuditResource.WORKSPACE,
        resourceId: workspaceId,
        changes: { before, after },
      });
    }

    return workspace;
  }

  async getWorkspaceUsers(
    workspaceId: string,
    pagination: PaginationOptions,
    opts?: { status?: WorkspaceUserListStatus; adminView?: boolean },
  ): Promise<CursorPaginationResult<User>> {
    return this.userRepo.getUsersPaginated(workspaceId, pagination, opts);
  }

  async updateWorkspaceUserRole(
    authUser: User,
    userRoleDto: UpdateWorkspaceUserRoleDto,
    workspaceId: string,
  ) {
    const newRole = userRoleDto.role.toLowerCase();
    const result = await executeTx(this.db, async (trx) => {
      const workspace = await this.workspaceRepo.findById(workspaceId, {
        withLock: true,
        trx,
      });
      if (!workspace) {
        throw new NotFoundException('Workspace not found');
      }

      const user = await this.userRepo.findById(
        userRoleDto.userId,
        workspaceId,
        { trx },
      );
      if (!user) {
        throw new BadRequestException('Workspace member not found');
      }

      if (
        isAdminActingOnOwner(authUser.role, newRole) ||
        isAdminActingOnOwner(authUser.role, user.role)
      ) {
        throw new ForbiddenException();
      }

      if (user.role === newRole) {
        return { changed: false, user };
      }

      if (
        user.role === UserRole.OWNER &&
        !user.deletedAt &&
        !user.deactivatedAt
      ) {
        await this.validateLastWorkspaceOwner(workspaceId, trx);
      }

      await this.userRepo.updateUser(
        {
          role: newRole,
        },
        user.id,
        workspaceId,
        trx,
      );

      return { changed: true, user };
    });

    if (!result.changed) {
      return result.user;
    }

    const { user } = result;

    this.auditService.log({
      event: AuditEvent.USER_ROLE_CHANGED,
      resourceType: AuditResource.USER,
      resourceId: user.id,
      changes: {
        before: { role: user.role },
        after: { role: newRole },
      },
    });
  }

  async deactivateUser(
    authUser: User,
    userId: string,
    workspaceId: string,
  ): Promise<void> {
    const user = await executeTx(this.db, async (trx) => {
      const workspace = await this.workspaceRepo.findById(workspaceId, {
        withLock: true,
        trx,
      });
      if (!workspace) {
        throw new NotFoundException('Workspace not found');
      }

      const user = await this.userRepo.findById(userId, workspaceId, { trx });
      if (!user || user.deletedAt) {
        throw new BadRequestException('Workspace member not found');
      }

      if (user.deactivatedAt) {
        throw new BadRequestException('User is already deactivated');
      }

      if (authUser.id === userId) {
        throw new BadRequestException('You cannot deactivate yourself');
      }

      if (isAdminActingOnOwner(authUser.role, user.role)) {
        throw new BadRequestException(
          'You cannot deactivate a user with owner role',
        );
      }

      if (user.role === UserRole.OWNER) {
        await this.validateLastWorkspaceOwner(workspaceId, trx);
      }

      await this.userRepo.updateUser(
        { deactivatedAt: new Date() },
        userId,
        workspaceId,
        trx,
      );
      await this.userSessionRepo.revokeByUserId(userId, workspaceId, trx);
      await this.integrationConnectionRepo.deleteUserConnections(userId, trx);

      return user;
    });

    this.wsService.disconnectUser(userId);
    await this.collabAccessService.recheckAccess({ userIds: [userId] });

    this.auditService.log({
      event: AuditEvent.USER_DEACTIVATED,
      resourceType: AuditResource.USER,
      resourceId: user.id,
      changes: {
        before: {
          name: user.name,
          email: user.email,
          role: user.role,
        },
      },
    });

  }

  async activateUser(
    authUser: User,
    userId: string,
    workspaceId: string,
  ): Promise<void> {
    const user = await this.userRepo.findById(userId, workspaceId);

    if (!user || user.deletedAt) {
      throw new BadRequestException('Workspace member not found');
    }

    if (!user.deactivatedAt) {
      throw new BadRequestException('User is not deactivated');
    }

    if (isAdminActingOnOwner(authUser.role, user.role)) {
      throw new BadRequestException(
        'You cannot activate a user with owner role',
      );
    }

    await this.userRepo.updateUser(
      { deactivatedAt: null },
      userId,
      workspaceId,
    );

    this.auditService.log({
      event: AuditEvent.USER_ACTIVATED,
      resourceType: AuditResource.USER,
      resourceId: user.id,
      changes: {
        before: {
          name: user.name,
          email: user.email,
          role: user.role,
        },
      },
    });
  }

  async deleteUser(
    authUser: User,
    userId: string,
    workspaceId: string,
  ): Promise<void> {
    const user = await executeTx(this.db, async (trx) => {
      const workspace = await this.workspaceRepo.findById(workspaceId, {
        withLock: true,
        trx,
      });
      if (!workspace) {
        throw new NotFoundException('Workspace not found');
      }

      const user = await this.userRepo.findById(userId, workspaceId, { trx });
      if (!user || user.deletedAt) {
        throw new BadRequestException('Workspace member not found');
      }

      if (authUser.id === userId) {
        throw new BadRequestException('You cannot delete yourself');
      }

      if (isAdminActingOnOwner(authUser.role, user.role)) {
        throw new BadRequestException(
          'You cannot delete a user with owner role',
        );
      }

      if (user.role === UserRole.OWNER && !user.deactivatedAt) {
        await this.validateLastWorkspaceOwner(workspaceId, trx);
      }

      await this.userRepo.updateUser(
        {
          name: 'Deleted user',
          email: v4() + '@deleted.invalid',
          avatarUrl: null,
          timezone: null,
          settings: null,
          deletedAt: new Date(),
        },
        userId,
        workspaceId,
        trx,
      );

      const groups = await trx
        .deleteFrom('groupUsers')
        .where('userId', '=', userId)
        .returning('groupId')
        .execute();
      const spaces = await trx
        .deleteFrom('spaceMembers')
        .where('userId', '=', userId)
        .returning('spaceId')
        .execute();
      await invalidateAfterCommit(trx, () =>
        this.spaceMemberService.invalidateMemberCounts(
          spaces.map((row) => row.spaceId),
          groups.map((row) => row.groupId),
        ),
      );
      await trx
        .deleteFrom('authAccounts')
        .where('userId', '=', userId)
        .execute();

      await this.watcherRepo.deleteByUserAndWorkspace(userId, workspaceId, {
        trx,
      });

      await this.favoriteRepo.deleteByUserAndWorkspace(userId, workspaceId, {
        trx,
      });

      await this.userSessionRepo.revokeByUserId(userId, workspaceId, trx);
      await this.integrationConnectionRepo.deleteUserConnections(userId, trx);

      return user;
    });

    this.wsService.disconnectUser(userId);
    await this.collabAccessService.recheckAccess({ userIds: [userId] });

    this.auditService.log({
      event: AuditEvent.USER_DELETED,
      resourceType: AuditResource.USER,
      resourceId: user.id,
      changes: {
        before: {
          name: user.name,
          email: user.email,
          role: user.role,
        },
      },
    });

    try {
      await this.attachmentQueue.add(QueueJob.DELETE_USER_AVATARS, user);
    } catch (err) {
      // empty
    }

  }

  private async validateLastWorkspaceOwner(
    workspaceId: string,
    trx: KyselyTransaction,
  ): Promise<void> {
    const workspaceOwnerCount = await this.userRepo.roleCountByWorkspaceId(
      UserRole.OWNER,
      workspaceId,
      trx,
    );
    if (workspaceOwnerCount <= 1) {
      throw new BadRequestException(
        'There must be at least one workspace owner',
      );
    }
  }
}
