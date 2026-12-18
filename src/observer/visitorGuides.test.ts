import { readFileSync } from 'node:fs'
import { afterEach, expect, it, vi } from 'vitest'
import { fetchGuide, guides } from './visitorGuides'
import { stepLabel, timelineIncrement } from './timelineSteps'

afterEach(() => vi.unstubAllGlobals())

it.each(guides)(
  'validates the standalone $name guide without changing its bytes',
  async (guide) => {
    const bytes = readFileSync('docs/guides/' + guide.name.toLowerCase() + '.md')
    const fetch = vi.fn(async () => new Response(bytes))
    vi.stubGlobal('fetch', fetch)
    const { signal } = new AbortController()
    const result = await fetchGuide(guide, signal)
    expect(fetch).toHaveBeenCalledWith(
      guide.url,
      expect.objectContaining({ signal, redirect: 'error' }),
    )
    if (!(result instanceof Blob)) throw Error('Expected a download')
    expect(Buffer.from(await result.arrayBuffer()).equals(bytes)).toBe(true)
  },
)

it('rejects error shells, other workspaces and malformed files before invoking the browser', async () => {
  const original = readFileSync('docs/guides/observation.md', 'utf8')
  const { signal } = new AbortController()
  for (const response of [
    new Response('missing', { status: 404 }),
    new Response('<!doctype html><title>App</title>'),
    new Response(original, { headers: { 'content-type': 'text/html' } }),
    new Response(readFileSync('docs/guides/train.md', 'utf8')),
    new Response(original.split('## Troubleshooting')[0]),
    new Response(new Uint8Array([0xc3, 0x28])),
  ]) {
    vi.stubGlobal('fetch', async () => response)
    expect(await fetchGuide(guides[0], signal)).toBe('missing')
  }
  vi.stubGlobal('fetch', async () => new Response('busy', { status: 503 }))
  expect(await fetchGuide(guides[0], signal)).toBe('retry')
})

it.each([
  ['flight', 10, 1, 100, '1 ms', '100 ms'],
  ['train', 10000, 1000, 60000, '1 s', '1 min'],
  ['recovery', 1000, 10, 10000, '10 ms', '10 s'],
] as const)(
  'identifies the fine and coarse %s keys independently of zoom',
  (view, step, alt, shift, fine, coarse) => {
    const amount = (altKey: boolean, shiftKey: boolean) =>
      timelineIncrement(view, step, { altKey, shiftKey })
    expect(amount(false, false)).toBe(step)
    expect(amount(true, false)).toBe(alt)
    expect(amount(false, true)).toBe(shift)
    expect(stepLabel(alt)).toBe(fine)
    expect(stepLabel(shift)).toBe(coarse)
  },
)
