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

/** Read rows without acquiring sessions. Fetch the parent only for a slot
 * that exists, so a library of untouched skies costs no scenario reads. */
export function listWorkspaces(db: IDBDatabase) {
  return transaction<WorkspaceListing>(
    db,
    ['session', 'workspaces', 'scenarios'],
    'readonly',
    async (tx) => {
      const named = tx.objectStore('workspaces')
      const [unnamed, keys, rows] = await Promise.all([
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
      function problem(owner: string | null, reason: Failure['reason']) {
        const message =
          reason === 'incompatible'
            ? 'This workspace requires another version of Emberwane.'
            : reason === 'missing'
              ? 'The saved sky for this workspace is missing.'
              : 'This workspace could not be read.'
        problems.push({ ...failure(reason, message), owner })
      }
      function add(value: unknown, record: LocalScenario | null) {
        const result = summarizeCheckpoint(value, record)
        if (result.ok) items.push(result.value)
        else problem(record?.id ?? null, result.reason)
      }
      if (unnamed) add(unnamed.value, null)
      for (const [index, key] of keys.entries()) {
        const id = typeof key === 'string' ? key : ''
        if (!id.trim()) problem(id, 'invalid')
        else if (parents[index] === undefined) problem(id, 'missing')
        else {
          const record = validateScenarioRecord(parents[index], id)
          if (record.ok) add(rows[index], record.value)
          else problem(id, record.reason)
        }
      }
      // Stable ties keep the unnamed slot first, then IndexedDB key order.
      items.sort((a, b) => b.modifiedAt - a.modifiedAt)
      return success({ items, problems })
    },
  )
}
