import { afterEach, expect, it, vi } from 'vitest'
import { effectScope, nextTick } from 'vue'
import type { Library } from '../persistence'
import { checkpointVersionFor, success } from '../persistence/contracts'
import * as production from '../renderer/clouds/production'
import { settle, start } from './observerTestHarness'
import { useAutomaticCheckpoints } from './useAutomaticCheckpoints'

const acquireCheckpoint = vi.fn<Library['acquireCheckpoint']>(async (owner, snapshot) => {
  const session = { owner, revision: '1', workspaceId: 'work' }
  const version = checkpointVersionFor(snapshot.scenario)
  return success({ session, checkpoint: { ...session, version, snapshot, modifiedAt: 1 } })
})
vi.mock('../persistence', () => ({
  openLibrary: async () => ({
    ok: true,
    value: { acquireCheckpoint, releaseCheckpoint() {}, close() {} },
  }),
}))

afterEach(() => {
  acquireCheckpoint.mockClear()
  vi.restoreAllMocks()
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
