import assert from 'node:assert/strict'
import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { Browser } from '@playwright/test'
import { recordClip } from '../video.ts'
import type { Sequence } from './fVisual'

declare global {
  interface Window {
    recordCometClip: typeof recordClip
    cometFilm: { earlier: ImageBitmap; app: ImageBitmap; utc: number }[]
  }
}

// Both panels always use the same source instant. The movie is a stepped
// visual aid. All comparisons run on the original lossless captures first.
export async function recordPair(browser: Browser, folder: string, sequence: Sequence) {
  const p = await browser.newPage()
  try {
    await p.context().setOffline(true)
    await p.addScriptTag({ content: 'window.recordCometClip = ' + recordClip.toString() })
    for (const { key, utc } of sequence.frames) {
      const png = async (version: string) =>
        (await readFile(join(folder, 'frames', key + '-' + version + '.png'))).toString('base64')
      const [earlier, app] = await Promise.all([png('ii'), png('app')])
      await p.evaluate(
        async ({ earlier, app, utc }) => {
          const decode = (s: string) =>
            createImageBitmap(
              new Blob([Uint8Array.from(atob(s), (c) => c.charCodeAt(0))], { type: 'image/png' }),
            )
          window.cometFilm ??= []
          window.cometFilm.push({ earlier: await decode(earlier), app: await decode(app), utc })
        },
        { earlier, app, utc },
      )
    }
    const label = sequence.from === 'N3' ? 'NEOWISE   /   Duluth' : 'McNaught   /   Paranal'
    const { base64, ...stats } = await p.evaluate(async (label) => {
      const canvas = document.createElement('canvas')
      canvas.width = 1600
      canvas.height = 620
      const ctx = canvas.getContext('2d')!
      const frames = window.cometFilm
      const interval = 300
      const lead = 900
      const duration = frames.length * interval + 2 * lead
      let start = 0,
        last = -1
      function draw() {
        const index = Math.min(
          frames.length - 1,
          Math.max(0, Math.floor((performance.now() - start - lead) / interval)),
        )
        if (index === last) return
        if (index !== last + 1) throw Error('Missed a time-lapse pair')
        last = index
        const pair = frames[index]!
        ctx.fillStyle = '#101113'
        ctx.fillRect(0, 0, canvas.width, canvas.height)
        ctx.drawImage(pair.earlier, 0, 60, 800, 500)
        ctx.drawImage(pair.app, 800, 60, 800, 500)
        ctx.fillStyle = '#eaeaec'
        ctx.font = '550 22px system-ui'
        ctx.fillText('Refined Hybrid II', 26, 39)
        ctx.fillText('Production', 826, 39)
        ctx.fillText(label, 26, 598)
        ctx.fillStyle = '#ffc38a'
        ctx.font = '20px monospace'
        ctx.textAlign = 'right'
        ctx.fillText(
          new Date(pair.utc).toISOString().slice(0, 19).replace('T', ' ') + ' UTC',
          1574,
          598,
        )
        ctx.textAlign = 'left'
        ctx.fillRect(0, 616, (1600 * (index + 1)) / frames.length, 4)
        ctx.fillStyle = '#a9abac'
        ctx.fillRect(799, 60, 1, 500)
      }
      const recorded = await window.recordCometClip(
        canvas,
        duration,
        () => {
          start = performance.now()
          draw()
        },
        () => {
          draw()
          // Emit a held end frame so the recording includes the final dwell.
          ctx.fillRect(799, 60, 1, 500)
        },
      )
      return { ...recorded, sourcePairs: last + 1 }
    }, label)
    assert.equal(stats.sourcePairs, sequence.frames.length)
    assert(stats.decodedFrames >= stats.sourcePairs)
    const file = sequence.from + '-' + sequence.to + '.webm'
    await writeFile(join(folder, file), Buffer.from(base64, 'base64'), { flag: 'wx' })
    return { file, ...stats }
  } finally {
    await p.close()
  }
}
