import { placeForSite } from '../exploration/places'
import { token } from './identity'
import { scenarioVersion, resolveTime, type Scenario } from '../scenarios'
import {
  checkRevision,
  failure,
  scenarioName,
  summarizeContents,
  success,
  validateScenarioRecord,
  validateSky,
  type LibraryListing,
  type LibrarySummary,
  type LocalScenario,
  type Result,
} from './contracts'
import { connect, requestValue, transaction, type LibraryOptions } from './database'
import { checkpoint, workspaceStore } from './workspaceStore'

export { scenarioName, suggestCopyName } from './contracts'
export { libraryDatabaseName } from './databaseName'
export type {
  Checkpoint,
  Failure,
  LibraryListing,
  LibrarySummary,
  LocalScenario,
  Result,
  WorkingSnapshot,
  WorkspaceSession,
  WorkspaceSummary,
  WorkspaceListing,
  UnavailableReview,
  ResumedWorkspace,
  NamedWorkspace,
  OwnedCheckpoint,
} from './contracts'
export type { LibraryOptions } from './database'

async function saved(tx: IDBTransaction, id: string): Promise<Result<LocalScenario>> {
  const cursor = await requestValue(tx.objectStore('scenarios').openCursor(id))
  return cursor
    ? validateScenarioRecord(cursor.value, id)
    : failure('missing', 'Scenario not found.')
}

// Only mutations use this check. Never skip a conflict test because a caller
// omitted an expected revision.
function atRevision<T extends { readonly revision: string } | null>(
  record: Result<T>,
  expected: string | null,
): Result<T> {
  if (!record.ok) return record
  const matches = checkRevision(record.value?.revision ?? null, expected)
  return matches.ok ? record : matches
}

function insert(tx: IDBTransaction, name: string, scenario: Scenario) {
  const id = token()
  const now = Date.now()
  const record = Object.freeze({
    id,
    name,
    revision: token(),
    createdAt: now,
    modifiedAt: now,
    scenario,
  })
  tx.objectStore('scenarios').add(record, id)
  return record
}

function library(db: IDBDatabase) {
  function change(
    id: string,
    expected: string,
    edits: { name: string } | { scenario: Scenario; replaceOpening?: boolean; title?: string },
  ) {
    return transaction<LocalScenario>(db, ['scenarios'], 'readwrite', async (tx) => {
      // Take ownership before the first asynchronous read.
      const input = 'name' in edits ? scenarioName(edits.name) : validateSky(edits.scenario)
      if (!input.ok) return input
      const current = atRevision(await saved(tx, id), expected)
      if (!current.ok) return current
      const previous = current.value
      const title = 'title' in edits && edits.title !== undefined ? scenarioName(edits.title) : null
      if (title && !title.ok) return title
      const next =
        typeof input.value === 'string'
          ? { name: input.value }
          : {
              ...(title && { name: title.value }),
              scenario: {
                ...input.value,
                opening:
                  'replaceOpening' in edits && edits.replaceOpening
                    ? input.value.opening
                    : previous.scenario.opening,
              },
            }
      // A relative opening must still resolve against a changed epoch.
      const updated = validateScenarioRecord(
        {
          ...previous,
          ...next,
          revision: token(),
          modifiedAt: Math.max(Date.now(), previous.modifiedAt),
        },
        id,
      )
      if (updated.ok) tx.objectStore('scenarios').put(updated.value, id)
      return updated
    })
  }

  return {
    close: () => db.close(),

    list() {
      return transaction<LibraryListing>(db, ['scenarios'], 'readonly', async (tx) => {
        const store = tx.objectStore('scenarios')
        const [keys, records] = await Promise.all([
          requestValue(store.getAllKeys()),
          requestValue(store.getAll()),
        ])
        const items: LibrarySummary[] = []
        const problems: LibraryListing['problems'][number][] = []
        for (const [i, key] of keys.entries()) {
          const id = typeof key === 'string' ? key : ''
          const record = validateScenarioRecord(records[i], id)
          if (!record.ok) {
            problems.push({ ...record, id })
            continue
          }
          const { scenario, ...metadata } = record.value
          const { sky, opening } = scenario
          const place = sky.exploration ?? placeForSite(sky.site)
          items.push({
            ...metadata,
            ...summarizeContents(scenario),
            showerId: sky.shower.id,
            landscapeId: sky.landscapeId,
            openingUtcMs: resolveTime(sky.epochUtcMs, opening.time),
            openingRate: opening.rate,
            openingPlaying: opening.autoplay,
            placeName: place.name,
            zone: place.zone,
          })
        }
        // IndexedDB returns keys in order. Keep that stable order for ties.
        items.sort((a, b) => b.modifiedAt - a.modifiedAt)
        return success({ items, problems })
      })
    },

    read(id: string) {
      return transaction(db, ['scenarios'], 'readonly', (tx) => saved(tx, id))
    },

    create(name: string, scenario: Scenario) {
      return transaction<LocalScenario>(db, ['scenarios'], 'readwrite', async (tx) => {
        const title = scenarioName(name)
        if (!title.ok) return title
        const sky = validateSky(scenario)
        if (!sky.ok) return sky
        return success(insert(tx, title.value, sky.value))
      })
    },

    update(id: string, expected: string, scenario: Scenario) {
      return change(id, expected, { scenario })
    },

    updateWithOpening(id: string, expected: string, scenario: Scenario, title?: string) {
      return change(id, expected, {
        scenario,
        replaceOpening: true,
        ...(title !== undefined && { title }),
      })
    },

    rename(id: string, expected: string, name: string) {
      return change(id, expected, { name })
    },

    duplicate(
      id: string,
      expected: string,
      name: string,
      upgrades: { atmosphere?: boolean; lunarEclipses?: boolean } = {},
    ) {
      const { atmosphere, lunarEclipses } = upgrades
      return transaction<LocalScenario>(db, ['scenarios'], 'readwrite', async (tx) => {
        const title = scenarioName(name)
        if (!title.ok) return title
        const current = atRevision(await saved(tx, id), expected)
        if (!current.ok) return current
        const original = current.value.scenario
        if (!atmosphere && !lunarEclipses) return success(insert(tx, title.value, original))
        if (atmosphere && original.sky.atmosphere)
          return failure('invalid', 'This sky already uses the new atmosphere.')
        if (lunarEclipses && original.sky.lunarEclipses)
          return failure('invalid', 'This sky already uses eclipse lighting.')
        // Keep the reviewed opening and all other revision stamps. Only the
        // saved record participates in this transaction, never a private draft.
        const upgraded = {
          ...original,
          sky: {
            ...original.sky,
            ...(atmosphere && { atmosphere: 2 as const }),
            ...(lunarEclipses && { lunarEclipses: 1 as const }),
          },
        }
        const copy = validateSky({ ...upgraded, formatVersion: scenarioVersion(upgraded) })
        return copy.ok ? success(insert(tx, title.value, copy.value)) : copy
      })
    },

    remove(id: string, expected: string, expectedWorkspace: string | null) {
      return transaction<void>(db, ['scenarios', 'workspaces'], 'readwrite', async (tx) => {
        const current = atRevision(await saved(tx, id), expected)
        if (!current.ok) return current
        const work = atRevision(await checkpoint(tx, id), expectedWorkspace)
        if (!work.ok) return work
        tx.objectStore('scenarios').delete(id)
        tx.objectStore('workspaces').delete(id)
        return success(undefined)
      })
    },

    ...workspaceStore(db, insert),
  }
}

export type Library = ReturnType<typeof library>

export async function openLibrary(options: LibraryOptions = {}): Promise<Result<Library>> {
  const result = await connect(options)
  return result.ok ? success(library(result.value)) : result
}
