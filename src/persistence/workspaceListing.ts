import {
  failure,
  success,
  summarizeCheckpoint,
  validateScenarioRecord,
  type Failure,
  type LocalScenario,
  type WorkspaceListing,
  type WorkspaceSummary,
} from './contracts'
import { requestValue, transaction } from './database'
import { identifiable } from './unavailable'
import { previousSessionKey, previousSessionOwner } from './databaseName'

/** Read rows without acquiring sessions. Fetch the parent only for a slot
 * that exists, so a library of untouched skies costs no scenario reads. */
export function listWorkspaces(db: IDBDatabase) {
  return transaction<WorkspaceListing>(
    db,
    ['session', 'workspaces', 'scenarios'],
    'readonly',
    async (tx) => {
      const named = tx.objectStore('workspaces')
      const [previous, unnamed, keys, rows] = await Promise.all([
        requestValue(tx.objectStore('session').openCursor(previousSessionKey)),
        requestValue(tx.objectStore('session').openCursor('current')),
        requestValue(named.getAllKeys()),
        requestValue(named.getAll()),
      ])
      const scenarios = tx.objectStore('scenarios')
      const parents = await Promise.all(keys.map((key) => requestValue(scenarios.get(key))))
      const items: WorkspaceSummary[] = []
      const problems: WorkspaceListing['problems'][number][] = []

      // Internal validation errors may contain field names from corrupted
      // records. Expose only the affected owner and a safe explanation.
      function problem(
        owner: string | null,
        reason: Failure['reason'],
        message: string,
        reviewable = false,
      ) {
        problems.push({ ...failure(reason, message), owner, reviewable })
      }
      function add(value: unknown, record: LocalScenario | null, personal = false) {
        const result = summarizeCheckpoint(value, record, personal)
        if (result.ok) items.push(result.value)
        else {
          const owner = personal ? previousSessionOwner : (record?.id ?? null)
          const reviewable = identifiable(value, owner)
          const message = !reviewable
            ? 'This autosave cannot be safely identified. It is protected.'
            : result.reason === 'incompatible'
              ? 'This workspace requires another version of Emberwane.'
              : 'This workspace could not be read.'
          problem(owner, result.reason, message, reviewable)
        }
      }
      if (previous) add(previous.value, null, true)
      if (unnamed) add(unnamed.value, null)
      for (const [index, key] of keys.entries()) {
        const id = typeof key === 'string' ? key : ''
        if (!id.trim() || id === previousSessionOwner)
          problem(id, 'invalid', 'This autosave cannot be safely identified.')
        else if (parents[index] === undefined)
          problem(id, 'missing', 'The saved sky for this workspace is missing.')
        else {
          const record = validateScenarioRecord(parents[index], id)
          if (record.ok) add(rows[index], record.value)
          else
            problem(
              id,
              record.reason,
              'The saved sky could not be verified. Its work is protected.',
            )
        }
      }
      // Stable ties keep the personal session first, then legacy slots.
      items.sort((a, b) => b.modifiedAt - a.modifiedAt)
      return success({ items, problems })
    },
  )
}
