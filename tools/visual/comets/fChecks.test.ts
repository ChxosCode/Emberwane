import { expect, it } from 'vitest'
import type { Reading } from '../../release/performance/metrics'
import { validateSoak } from './fSoak'

const base = Date.parse('2007-01-19T10:20:00Z')
function minute(i: number, idle = false): Reading {
  const start = i * 60_000
  const utc = (offset: number) => new Date(base + start + offset).toISOString()
  const catalog = idle
    ? []
    : Array.from({ length: 3600 }, (_, frame) => start + (frame * 1000) / 60)
  return {
    name: idle ? 'P16 Settled pause' : 'P15 M2 minute ' + (i + 1),
    raw: {
      start,
      end: start + 60_000,
      utc: utc(0),
      endUtc: utc(idle ? 0 : 60_000),
      catalog,
      firstDraw: 1,
      sweeps: [],
      calls: catalog.length,
      cpuMs: [],
      inputMs: [],
      longTasks: [],
      waits: [],
      replies: [],
      hidden: false,
      contextLost: false,
      textureBytes: 400,
      peakTextureBytes: 400,
      textures: 2,
      unknown: 0,
      bitmapBytes: 0,
      peakBitmapBytes: 0,
    },
    workers: 1,
    taskMs: 0,
    heapBytes: 200,
    backingBytes: 100,
  }
}

it('checks full coverage and settled inactivity even with an apparently good average', () => {
  const rows = Array.from({ length: 10 }, (_, i) => minute(i))
  const idle = minute(10, true)
  const report = validateSoak('M2', rows, idle)
  expect(report.pace.status).toBe('pass')
  expect(report.stable).toBe(true)
  expect(() => validateSoak('M2', rows.slice(1), idle)).toThrow()
  expect(() => validateSoak('M2', rows, null)).toThrow()
  idle.raw.calls = 1
  expect(() => validateSoak('M2', rows, idle)).toThrow('Unexpected redraw')
  idle.raw.calls = 0
  rows[4]!.raw.hidden = true
  expect(() => validateSoak('M2', rows, idle)).toThrow('Interrupted')
})

it('keeps infrequent long gaps and growing resources visible in a smooth ten-minute sky', () => {
  const rows = Array.from({ length: 10 }, (_, i) => minute(i))
  rows[3]!.raw.catalog.splice(38, 2)
  rows[4]!.raw.catalog.splice(82, 2)
  rows[9]!.workers++
  const result = validateSoak('M2', rows, minute(10, true))
  expect(result.pace.status).toBe('review required')
  expect(result.stable).toBe(false)
})
