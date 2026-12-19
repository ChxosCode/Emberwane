import { describe, expect, it } from 'vitest'
import { checkStartupResources, type StartupResource } from './startup.ts'

const asset = (path: string, initial = true): StartupResource => ({
  path: '/assets/' + path,
  initial,
  startMs: 5,
  responseStartMs: 20,
  endMs: 60,
  encodedBytes: 120,
  transferBytes: 420,
})
const mask = asset('open-prairie-mask-hash.png')
const panorama = asset('open-prairie-8192-hash.webp')
const survey = asset('milky-way-hash.bin', false)

describe('startup request inventory', () => {
  it('keeps the chosen panorama, horizon and delayed survey distinct', () => {
    expect(checkStartupResources([survey, mask, panorama])).toEqual({ mask, panorama, survey })
  })
  it('catches a second tier after controls appear and repeated requests for the same path', () => {
    const valid = [mask, panorama, survey]
    expect(() =>
      checkStartupResources([...valid, asset('open-prairie-4096-hash.webp', false)]),
    ).toThrow()
    expect(() => checkStartupResources([...valid, { ...mask, initial: false }])).toThrow(/Repeated/)
  })
  it('requires the first view to contain the panorama and the verified horizon', () => {
    expect(() => checkStartupResources([mask, survey])).toThrow()
    expect(() => checkStartupResources([panorama, { ...mask, initial: false }, survey])).toThrow()
    expect(() => checkStartupResources([panorama, mask])).toThrow()
  })
})
