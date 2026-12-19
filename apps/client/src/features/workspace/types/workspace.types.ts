export interface IWorkspace {
  id: string;
  name: string;
  description: string;
  logo: string;
  defaultSpaceId: string;
  enableInvite: boolean;
  settings: IWorkspaceSettings;
  status: string;
  createdAt: Date;
  updatedAt: Date;
  emailDomains: string[];
  memberCount?: number;
  disablePublicSharing?: boolean;
  disableExport?: boolean;
  allowPublicSpaces?: boolean;
  publicSpacesDirectory?: boolean;
  trashRetentionDays?: number;
  defaultPageEditMode?: string;
  defaultLocale?: string;
  allowMcp?: boolean;
}

export interface IWorkspaceSettings {
  mcp?: { enabled?: boolean };
  sharing?: IWorkspaceSharingSettings;
  export?: IWorkspaceExportSettings;
  publicSpaces?: IWorkspacePublicSpacesSettings;
  defaultPageEditMode?: string;
  defaultLocale?: string;
}

export interface IWorkspaceSharingSettings {
  disabled?: boolean;
}

export interface IWorkspaceExportSettings {
  disabled?: boolean;
}

export interface IWorkspacePublicSpacesSettings {
  enabled?: boolean;
  directory?: boolean;
}

export type MemberListStatus = "active" | "deactivated" | "deleted" | "all";

export interface ICreateInvite {
  role: string;
  emails: string[];
  groupIds: string[];
  message?: string;
}

export interface IInvitation {
  id: string;
  role: string;
  email: string;
  workspaceId: string;
  invitedById: string;
  createdAt: Date;
  expiresAt: Date;
}

export interface IInvitationLink {
  inviteLink: string;
}

export interface IAcceptInvite {
  invitationId: string;
  name: string;
  password: string;
  token: string;
}

export interface IPublicWorkspace {
  id: string;
  name: string;
  logo: string;
  defaultLocale: string;
}
