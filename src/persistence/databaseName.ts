// The observer can check for an existing library before loading its readers.
export const libraryDatabaseName = 'emberwane-library'

// Scenario IDs are hexadecimal. The private session has its own key, separate
// from both named workspaces and the legacy unnamed 'current' slot.
export const previousSessionOwner = 'previous-session'
export const previousSessionKey = 'previous'

export function hasWorkspaceParent(owner: string | null): owner is string {
  return owner !== null && owner !== previousSessionOwner
}
