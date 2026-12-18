import observation from '../../docs/guides/observation.md?url&no-inline'
import flight from '../../docs/guides/flight.md?url&no-inline'
import train from '../../docs/guides/train.md?url&no-inline'
import recovery from '../../docs/guides/recovery.md?url&no-inline'

export const guides = [
  { name: 'Observation', title: 'Observing the sky', url: observation },
  { name: 'Flight', title: 'Inspecting a meteor', url: flight },
  { name: 'Train', title: 'Following a persistent train', url: train },
  { name: 'Recovery', title: 'Studying observer recovery', url: recovery },
] as const

export type VisitorGuide = (typeof guides)[number]

/** A previous deployment may return a 404 or even a site shell with status 200. */
export async function fetchGuide(guide: VisitorGuide, signal: AbortSignal) {
  const response = await fetch(guide.url, { signal, redirect: 'error', cache: 'no-cache' })
  if (!response.ok) return response.status === 404 || response.status === 410 ? 'missing' : 'retry'
  if (/html/i.test(response.headers.get('content-type') ?? '')) return 'missing'

  const bytes = await response.arrayBuffer()
  let text: string
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    return 'missing'
  }
  if (
    text.split(/\r?\n/, 1)[0] !== '# ' + guide.title ||
    !/^## Protect your work\r?$/m.test(text) ||
    !/^## Troubleshooting\r?$/m.test(text) ||
    !/^## What the model can tell you\r?$/m.test(text) ||
    /\0|<!doctype|<html\b/i.test(text)
  )
    return 'missing'
  return new Blob([bytes], { type: 'text/markdown;charset=utf-8' })
}

export function requestDownload(guide: VisitorGuide, file: Blob) {
  const link = document.createElement('a')
  link.download = 'Emberwane-' + guide.name + '.md'
  link.href = URL.createObjectURL(file)
  try {
    link.click()
  } finally {
    // Leave time for the browser to start reading the Blob after the click.
    window.setTimeout(() => URL.revokeObjectURL(link.href), 30_000)
  }
}
