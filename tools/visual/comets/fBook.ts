import assert from 'node:assert/strict'
import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import type { Browser } from 'playwright'
import { references } from './reference.ts'
import type { VisualRecord, Sequence } from './fVisual'

// Keep the lossless captures outside the book. The book embeds its own
// visual copies and doesn't fetch from disk or the network while viewing.
export async function writeBook(
  folder: string,
  records: VisualRecord[],
  sequences: Sequence[],
  browser: Browser,
) {
  const p = await browser.newPage({ viewport: { width: 1370, height: 890 } })
  try {
    await p.context().setOffline(true)
    const images: Record<string, string> = {}
    async function add(key: string, suffix: string) {
      const img = await readFile(join(folder, 'frames', key + '-' + suffix + '.png'))
      images[key + '-' + suffix] = await p.evaluate(async (src) => {
        const input = new Image()
        input.src = 'data:image/png;base64,' + src
        await input.decode()
        const canvas = document.createElement('canvas')
        canvas.width = input.width
        canvas.height = input.height
        canvas.getContext('2d')!.drawImage(input, 0, 0)
        return canvas.toDataURL('image/webp', 0.96)
      }, img.toString('base64'))
    }
    for (const { key, treatment } of records) {
      await add(key, 'app')
      await add(key, 'ii')
      await add(key, 'sky')
      if (treatment === 'reference')
        images[key + '-a'] =
          'data:image/webp;base64,' +
          (await readFile(join(folder, 'plates', key + '.webp'))).toString('base64')
    }
    for (const clip of sequences)
      for (const { key } of clip.frames) {
        await add(key, 'app')
        await add(key, 'ii')
      }
    const payload = JSON.stringify({ records, sequences, images, references }).replaceAll(
      '<',
      '\\u003c',
    )
    const file = join(folder, 'Comets.html')
    const template = await readFile(join(import.meta.dirname, 'fBook.html'), 'utf8')
    await writeFile(
      file,
      template.replace('"BOOK_DATA"', () => payload),
    )
    const errors: string[] = []
    p.on('pageerror', (e) => errors.push(e.message))
    await p.goto(pathToFileURL(file).href)
    assert.equal(await p.title(), 'Comets · Emberwane field book')
    await p.locator('#sky').evaluate((e: HTMLImageElement) => e.decode())
    await p.screenshot({ path: join(folder, 'book.png') })
    await p.locator('#motion').click()
    await p.locator('#time').press('End')
    await p.locator('#sky').evaluate((e: HTMLImageElement) => e.decode())
    assert.match(await p.locator('#utc').innerText(), /00:40/)
    await p.setViewportSize({ width: 390, height: 844 })
    await p.getByRole('button', { name: 'Hale-Bopp', exact: true }).click()
    await p.locator('#sky').evaluate((e: HTMLImageElement) => e.decode())
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth), 390)
    await p.screenshot({ path: join(folder, 'book-mobile.png'), fullPage: true })
    assert.deepEqual(errors, [])
  } finally {
    await p.close()
  }
}
