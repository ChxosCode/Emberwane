import { afterEach, expect, it, vi } from 'vitest'
import { effectScope, nextTick } from 'vue'
import type { Checkpoint, Library } from '../persistence'
import { checkpointVersionFor, success } from '../persistence/contracts'
import * as production from '../renderer/clouds/production'
import { beforeMount, settle, start } from './observerTestHarness'
import { useAutomaticCheckpoints } from './useAutomaticCheckpoints'
import { previousAtStartup, previousSessionOwner } from './previousSession'
import { libraryDatabaseName } from '../persistence/databaseName'

const acquireCheckpoint = vi.fn<Library['acquireCheckpoint']>(async (owner, snapshot) => {
  const session = { owner, revision: '1', workspaceId: 'work' }
  const version = checkpointVersionFor(snapshot.scenario)
  return success({ session, checkpoint: { ...session, version, snapshot, modifiedAt: 1 } })
})
const readCheckpoint = vi.fn<Library['readCheckpoint']>()
const close = vi.fn()
vi.mock('../persistence', () => ({
  openLibrary: async () => ({
    ok: true,
    value: { acquireCheckpoint, readCheckpoint, releaseCheckpoint() {}, close },
  }),
}))

afterEach(() => {
  acquireCheckpoint.mockClear()
  readCheckpoint.mockReset()
  close.mockClear()
  vi.restoreAllMocks()
})

it('remembers only the previous identity on startup and protects earlier unfinished inputs', async () => {
  const app = await start()
  const result = await app.captureWorkspace()
  if (!result.ok) throw Error(result.message)
  const { snapshot } = result
  const identity = { owner: previousSessionOwner, revision: 'old', workspaceId: 'personal' }
  const version = checkpointVersionFor(snapshot.scenario)
  const previous: Checkpoint = { ...identity, version, modifiedAt: 1, snapshot }
  vi.stubGlobal('indexedDB', { databases: async () => [{ name: libraryDatabaseName }] })
  readCheckpoint.mockResolvedValueOnce(success(previous))
  expect(await previousAtStartup()).toEqual(identity)
  const drafts = [{ editor: 'camera' as const, field: 'azimuth', text: '-' }]
  readCheckpoint.mockResolvedValueOnce(
    success({
      ...previous,
      snapshot: { ...snapshot, observation: { ...snapshot.observation, drafts } },
    }),
  )
  expect(await previousAtStartup()).toBeNull()
  readCheckpoint.mockRejectedValueOnce(Error('Interrupted'))
  expect(await previousAtStartup()).toBeNull()
  expect(readCheckpoint).toHaveBeenCalledWith(previousSessionOwner)
  expect(acquireCheckpoint).not.toHaveBeenCalled()
  expect(close).toHaveBeenCalledTimes(3)
})

it('captures an explicit time step without treating navigation cancellation as travel', async () => {
  const app = await start()
  app.playing.value = false
  await settle()
  vi.stubGlobal('document', new EventTarget())
  const scope = effectScope()
  const checkpoints = scope.run(() => useAutomaticCheckpoints(app, () => 'observation', true))!
  app.userNavigation()
  await nextTick()
  await checkpoints.flush()
  expect(acquireCheckpoint).not.toHaveBeenCalled()
  const before = await app.captureWorkspace()
  if (!before.ok) throw Error(before.message)
  app.skip(-10)
  await settle()
  await checkpoints.flush()
  expect(acquireCheckpoint).toHaveBeenCalledOnce()
  expect(acquireCheckpoint.mock.calls[0]![1].observation.utcMs).toBe(
    before.snapshot.observation.utcMs - 10000,
  )
  scope.stop()
})

it('leaves startup and a pause passive, then saves a deliberate camera move without a sky edit', async () => {
  const { ui: app, initialize } = beforeMount(false, undefined, true)
  vi.setSystemTime(Date.UTC(2026, 3, 7, 5, 14, 10, 731))
  vi.stubGlobal('document', new EventTarget())
  const scope = effectScope()
  const checkpoints = scope.run(() => useAutomaticCheckpoints(app, () => 'observation', true))!
  await initialize()
  app.playing.value = false
  await settle()
  await checkpoints.flush()
  expect(acquireCheckpoint).not.toHaveBeenCalled()
  app.view.azimuth = 43
  app.view.fov = 36
  await nextTick()
  expect(await checkpoints.flush()).toBe(true)
  expect(acquireCheckpoint).toHaveBeenCalledOnce()
  expect(acquireCheckpoint.mock.calls[0]![0]).toBe(previousSessionOwner)
  expect(acquireCheckpoint.mock.calls[0]![1].observation.view).toMatchObject({
    azimuth: 43,
    fov: 36,
  })
  scope.stop()
})

it.each(['success', 'cancel', 'failure', 'cancel during capture'])(
  'protects an earlier edit after slow cloud activation ends in %s',
  async (outcome) => {
    const app = await start()
    app.playing.value = false
    await settle()
    vi.stubGlobal('document', new EventTarget())
    const scope = effectScope()
    const checkpoints = scope.run(() => useAutomaticCheckpoints(app, () => 'observation'))!
    let finish!: () => void
    vi.spyOn(production, 'prepareCloudRenderer').mockReturnValueOnce(
      new Promise<void>((resolve, reject) => {
        finish = () => (outcome === 'failure' ? reject(Error('offline')) : resolve())
      }),
    )
    app.inspection.paths = true
    await nextTick()
    const loading = app.clouds.change('on')
    if (outcome === 'cancel during capture') {
      // Capture saw pending weather, but its rejection hasn't reached the scheduler.
      vi.advanceTimersByTime(700)
      app.clouds.cancel()
    } else {
      await vi.advanceTimersByTimeAsync(1200)
      expect(checkpoints.issue.value).toBe('transition')
    }
    expect(acquireCheckpoint).not.toHaveBeenCalled()

    if (outcome === 'cancel') app.clouds.cancel()
    finish()
    await loading
    await nextTick()
    await vi.advanceTimersByTimeAsync(800)
    await vi.dynamicImportSettled()
    expect(checkpoints.status.value.phase).toBe('saved')
    expect(acquireCheckpoint).toHaveBeenCalledOnce()
    const { scenario } = acquireCheckpoint.mock.calls[0]![1]
    expect(scenario.presentation.paths).toBe(true)
    if (outcome === 'success') expect(scenario.clouds?.enabled).toBe(true)
    else expect(scenario.clouds).toBeUndefined()
    scope.stop()
  },
)
