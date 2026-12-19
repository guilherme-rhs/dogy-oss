/**
 * New installations start with it off. Those from before this setting have no
 * value saved and keep working as they were.
 */
export const isMcpEnabled = (workspace?: { settings?: unknown }) =>
  (workspace?.settings as any)?.mcp?.enabled !== false;
