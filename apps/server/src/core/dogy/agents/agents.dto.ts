import {
  ArrayMaxSize,
  ArrayNotEmpty,
  IsArray,
  IsBoolean,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
} from 'class-validator';

/** Programs with ready instructions on the screen. */
export const PROGRAMS = ['claude-code', 'codex', 'cursor', 'outro'] as const;

/** One line, without "@": people call the agent by it in the room. */
const AGENT_NAME = /^[^\s@][^@\p{Cc}\p{Cf}]*$/u;

export class AgentPermissionsDto {
  @IsString()
  @Matches(AGENT_NAME)
  @MaxLength(40)
  name: string;

  @IsBoolean()
  canCreate: boolean;

  @IsBoolean()
  canEdit: boolean;

  /** Null: every space of the owner. Left out in a change: stays as it is. */
  @IsOptional()
  @IsArray()
  @ArrayNotEmpty()
  @ArrayMaxSize(200)
  @IsUUID(undefined, { each: true })
  spaceIds?: string[] | null;

  /** Asked again when the agent gets more than it has. */
  @IsOptional()
  @IsString()
  @MaxLength(1_000)
  password?: string;
}

export class CreateAgentDto extends AgentPermissionsDto {
  @IsIn(PROGRAMS)
  program: (typeof PROGRAMS)[number];
}

export class UpdateAgentDto extends AgentPermissionsDto {
  @IsUUID()
  id: string;
}

export class AgentTokenDto {
  @IsUUID()
  id: string;

  @IsOptional()
  @IsString()
  @MaxLength(1_000)
  password?: string;
}

export class SignInRequestDto {
  @IsString()
  @MaxLength(4_000)
  clientId: string;

  @IsString()
  @MaxLength(1_000)
  redirectUri: string;

  @IsString()
  @MaxLength(200)
  codeChallenge: string;

  @IsOptional()
  @IsString()
  @MaxLength(2_000)
  state?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1_000)
  resource?: string;
}

export class ApproveSignInDto extends SignInRequestDto {
  /** An agent that connects again. Without it, a new one is created. */
  @IsOptional()
  @IsUUID()
  agentId?: string;

  @IsOptional()
  @IsString()
  @Matches(AGENT_NAME)
  @MaxLength(40)
  name?: string;

  @IsOptional()
  @IsBoolean()
  canCreate?: boolean;

  @IsOptional()
  @IsBoolean()
  canEdit?: boolean;

  @IsOptional()
  @IsArray()
  @ArrayNotEmpty()
  @ArrayMaxSize(200)
  @IsUUID(undefined, { each: true })
  spaceIds?: string[];

  @IsOptional()
  @IsString()
  @MaxLength(1_000)
  password?: string;
}
