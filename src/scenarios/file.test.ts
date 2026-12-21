import { assert, describe, expect, it, vi } from 'vitest'
import { guideScenario } from '../../e2e/fixtures/guideScenario'
import { createScenario } from './index'
import {
  encodeScenarioFile,
  maxTitleLength,
  readScenarioFile,
  reviewSavedSky,
  scenarioTitleError,
  suggestedFileTitle,
} from './file'

const sky = guideScenario()
const file = reviewSavedSky('Winter crossing', sky)
const json = JSON.stringify(file)
const read = (text: string) => readScenarioFile(new Blob([text]))
const check = (value: unknown) => read(JSON.stringify(value))

async function reject(text: string, reason: RegExp) {
  const result = await read(text)
  assert(!result.ok)
  expect(result.message).toMatch(reason)
  expect(result.message).not.toContain('private')
  expect(result).not.toHaveProperty('value')
}

describe('portable sky', () => {
  it('pins the reviewed record and shares only the approved title and definition', async () => {
    const record = { name: 'private library name', id: 'private', scenario: sky }
    const reviewed = reviewSavedSky(record.name, record.scenario)
    record.scenario = guideScenario('watchPerseids')
    expect(Object.isFrozen(reviewed)).toBe(true)
    expect(reviewed.scenario).toBe(sky)
    const title = 'Summer over the Valley'
    const result = encodeScenarioFile('  ' + title + '  ', reviewed.scenario)
    assert(result.ok)
    expect(result.filename).toBe('Summer-over-the-Valley.emberwane.json')
    expect(result.blob.type).toBe('application/json')
    const text = await result.blob.text()
    expect(text).toContain('\n  "scenario": {')
    expect(text).not.toContain('private')
    expect(JSON.parse(text)).toStrictEqual({
      type: 'emberwane-scenario',
      fileVersion: 1,
      title,
      scenario: sky,
    })
    expect(record.name).toBe('private library name')
    expect(encodeScenarioFile(title, record as unknown as typeof sky).ok).toBe(false)
  })

  describe.each(['watch', 'watchPerseids'] as const)('%s', (id) => {
    it.each(['empirical', 'classical', 'thermal'] as const)(
      'round trips %s without altering opening rules or measurement inputs',
      async (model) => {
        const guide = guideScenario(id)
        const result = createScenario({
          sky: {
            ...guide.sky,
            model,
            seed: 0,
            conditions: { ...guide.sky.conditions, limit: 0, observerSeed: 0xffffffff },
            landscapeId: id === 'watch' ? 'open-prairie' : 'mountain-valley',
          },
          presentation: {
            ...guide.presentation,
            grassMotion: false,
            twinkling: null,
            spectral: true,
          },
          opening: {
            ...guide.opening,
            rate: 60,
            autoplay: true,
            time:
              id === 'watch'
                ? { kind: 'relative', offsetMs: -125.125 }
                : { kind: 'absolute', utcMs: guide.sky.epochUtcMs + 80_000.125 },
          },
        })
        assert(result.ok)
        const title = 'Vallée "été" : {星} \\ 🌠'
        const download = encodeScenarioFile(title, result.scenario)
        assert(download.ok)
        const parsed = await readScenarioFile(download.blob)
        assert(parsed.ok)
        expect(parsed.value.title).toBe(title)
        expect(parsed.value.scenario).toStrictEqual(result.scenario)
        expect(parsed.value.scenario.sky.site).not.toBe(result.scenario.sky.site)
        expect(Object.isFrozen(parsed.value)).toBe(true)
        expect(Object.isFrozen(parsed.value.scenario.sky.site)).toBe(true)
        const again = encodeScenarioFile(parsed.value.title, parsed.value.scenario)
        assert(again.ok)
        expect(await again.blob.text()).toBe(await download.blob.text())
      },
    )
  })

  it('allows an opening before the first editor year and checks the surrounding clock bounds', async () => {
    const candidate = {
      ...sky,
      sky: { ...sky.sky, epochUtcMs: Date.UTC(1900, 0, 1) },
      opening: { ...sky.opening, time: { kind: 'relative', offsetMs: -11000.25 } },
    }
    expect(await check({ ...file, scenario: candidate })).toMatchObject({
      ok: true,
      value: { scenario: candidate },
    })
    const opening = { ...sky.opening, time: { kind: 'absolute', utcMs: 8.64e15 } }
    await reject(JSON.stringify({ ...file, scenario: { ...sky, opening } }), /range/i)
  })

  it('checks the original before serialization can drop private keys or evaluate accessors', () => {
    const read = vi.fn(() => 1)
    const candidate = { ...sky }
    Object.defineProperty(candidate, 'seed', { get: read })
    for (const scenario of [
      candidate,
      { ...sky, snapshot: undefined },
      { ...sky, sky: { ...sky.sky, seed: NaN } },
    ])
      expect(encodeScenarioFile(file.title, scenario).ok).toBe(false)
    expect(read).not.toHaveBeenCalled()
  })
})

describe('file and format checks', () => {
  it('checks total bytes before reading and accepts a UTF-8 BOM within the 64 KiB boundary', async () => {
    const content = '\ufeff' + json.replace(file.title, 'Étoile 🌠')
    const complete = new Blob([content, ' '.repeat(65536 - new Blob([content]).size)])
    expect(complete.size).toBe(65536)
    expect(await readScenarioFile(complete)).toMatchObject({
      ok: true,
      value: { title: 'Étoile 🌠' },
    })
    const extra = new Blob([complete, ' '])
    const read = vi.spyOn(extra, 'arrayBuffer')
    expect(await readScenarioFile(extra)).toMatchObject({
      ok: false,
      message: expect.stringContaining('64 KiB'),
    })
    expect(read).toHaveBeenCalledOnce() // A version 2 file can be larger.
    const oversized = new Blob([complete, extra])
    const skip = vi.spyOn(oversized, 'arrayBuffer')
    expect(await readScenarioFile(oversized)).toMatchObject({
      ok: false,
      message: expect.stringContaining('128 KiB'),
    })
    expect(skip).not.toHaveBeenCalled()
  })

  it('handles a missing file, invalid UTF-8 and malformed JSON without quoting the source', async () => {
    const lost = new Blob([json])
    vi.spyOn(lost, 'arrayBuffer').mockRejectedValue(new Error('private location'))
    expect(await readScenarioFile(lost)).toEqual({
      ok: false,
      message: expect.not.stringContaining('private'),
    })
    const [left, right] = json.split(file.title)
    const invalid = new Blob([left!, new Uint8Array([0xc0, 0x80]), right!])
    expect(await readScenarioFile(invalid)).toMatchObject({
      ok: false,
      message: expect.stringContaining('UTF-8'),
    })
    for (const text of ['', '<html>private</html>', json + 'private', json.slice(0, -1)])
      await reject(text, /valid JSON/)
  })

  it('rejects duplicate names at any level, including escaped names, without mistaking text for keys', async () => {
    for (const text of [
      '{"title":"private",' + json.slice(1),
      json.replace('"seed":', '"se\\u0065d" : 17, "seed":'),
      json.replace('"latitudeDeg":', '"latitudeDeg": 1,"latitudeDeg":'),
      json.replace('"type":', '"type":"private","type":'),
    ])
      await reject(text, /duplicate/)
    const title = 'Quoted "type":"test", an escaped slash \\, "seed": 22 } {'
    expect(await check({ ...file, title })).toMatchObject({ ok: true, value: { title } })
  })

  it('rejects unrelated files, private records, unknown fields and external asset references', async () => {
    for (const value of [
      null,
      [],
      sky,
      { ...file, type: 'private' },
      { scenario: sky, name: 'private' },
    ])
      await reject(JSON.stringify(value), /Emberwane/)
    for (const text of [
      JSON.stringify({ ...file, workspace: {} }),
      JSON.stringify({ ...file, scenario: { ...sky, private: 'notes' } }),
      JSON.stringify({
        ...file,
        scenario: { ...sky, presentation: { ...sky.presentation, url: 'https://private.invalid' } },
      }),
      json.replace('"site":{', '"site":{"__proto__":{"private":true},'),
      '{"private":' + '['.repeat(10000) + 'null' + ']'.repeat(10000) + ',' + json.slice(1),
    ])
      await reject(text, /unexpected fields/)
  })

  it('requires both versions and rejects revisions that would change a configured result', async () => {
    await reject(JSON.stringify({ ...file, fileVersion: 2 }), /unsupported scenario format/i)
    await reject(
      JSON.stringify({
        ...file,
        scenario: { ...sky, formatVersion: 2, extra: { nested: { newField: {} } } },
      }),
      /unsupported scenario format/i,
    )
    for (const [key, value] of Object.entries({
      generator: 'private',
      obstructionRevision: 3e5,
      flightModel: 'private',
      sharedScience: 3e5,
    })) {
      const mismatched = { ...sky, compatibility: { ...sky.compatibility, [key]: value } }
      await reject(JSON.stringify({ ...file, scenario: mismatched }), /revision/)
      expect(encodeScenarioFile(file.title, mismatched).ok).toBe(false)
    }
  })

  it('rejects invalid settings and unsupported resources before activation', async () => {
    for (const update of [
      { seed: 0x100000000 },
      { seed: '1' },
      { minimumMg: 0.022 },
      { structure: 'private' },
      { landscapeId: 'https://private.invalid' },
      { shower: { id: 'private', version: 1 } },
      { conditions: { ...sky.sky.conditions, limit: false } },
    ])
      await reject(
        JSON.stringify({ ...file, scenario: { ...sky, sky: { ...sky.sky, ...update } } }),
        /invalid|unavailable|support/,
      )
    await reject(json.replace(/"seed":\d+/, '"seed":1e500'), /invalid/)
  })
})

describe('public titles and filenames', () => {
  it('checks a bounded, visible single line on read and write without changing existing names', async () => {
    const limit = '🌠'.repeat(maxTitleLength / 2)
    expect(scenarioTitleError(limit)).toBe('')
    expect(suggestedFileTitle('   Sky 🌠  ')).toBe('Sky 🌠')
    for (const title of [
      '',
      '  ',
      '\u200b',
      'a\nb',
      'lead\u0000tail',
      'a\u2028b',
      'a\u202eb',
      '\ud800',
      limit + 'x',
    ]) {
      expect(scenarioTitleError(title)).toBeTruthy()
      expect(encodeScenarioFile(title, sky).ok).toBe(false)
      await reject(JSON.stringify({ ...file, title }), /title/)
      expect(scenarioTitleError(suggestedFileTitle(title))).toBe('')
    }
    const split = 'A'.repeat(maxTitleLength - 1) + '🌠'
    expect(suggestedFileTitle(split)).toBe('A'.repeat(maxTitleLength - 1))
  })

  it.each([
    ['../Vallée : été\\天空?', 'Vallée-été-天空'],
    ['CON', 'Emberwane-CON'],
    ['***', 'Emberwane'],
    ['Winter.emberwane.exe', 'Winter-emberwane-exe'],
  ])('uses a portable filename for %s', (title, stem) => {
    const result = encodeScenarioFile(title, sky)
    assert(result.ok)
    expect(result.filename).toBe(stem + '.emberwane.json')
  })
})
