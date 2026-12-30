import { expect, it } from 'vitest'
import stars from '../assets/catalog-hyg41.csv?raw'
import { createIdentities } from '../astronomy/identities'
import { observeAt } from '../astronomy/observation'
import { parseCatalog } from '../renderer/catalog'
import { environment } from '../simulation/visibility/environment'
import { skyTargets } from './celestialTargets'
import { initialObservation } from './examples'
import { fieldNote, fieldSubjects, finderChart, markerSide } from './fieldGuide'
const ids = createIdentities(parseCatalog(stars))
const named = ids.stars.filter((s) => s.proper)
const display = { planets: true, milkyWay: true, appearance: 'natural', twinkling: true } as const
function guide(example: 'watch' | 'watchPerseids', w: number, h: number, blocked = () => false) {
  const context = initialObservation(example)
  const { view } = context
  const env = environment(observeAt(context.observation!, 7, context.shower))
  const directory = skyTargets({ ids, env, display, active: true, blocked, view, aspect: w / h })
  return {
    visible: (cover = 0) =>
      fieldSubjects(
        directory,
        named,
        env,
        view,
        { w, h },
        cover ? [{ left: 0, top: h - cover, bottom: h, right: w }] : [],
        'view',
      ),
    chart: (id: string) => finderChart(directory, directory.resolve(id)!, view, { w, h }, ids),
  }
}
it('shows the real Great Square over Chicago and resolves its four clickable corners', () => {
  const g = guide('watchPerseids', 1280, 800)
  const a = g.visible()
  expect(a.map((item) => item.target.name)).toEqual(['Markab', 'Scheat', 'Alpheratz', 'Algenib'])
  const chart = g.chart('star:113963')!
  expect(chart.title).toBe('Great Square')
  expect(chart.named).toBe(true)
  expect(chart.points.map((p) => p.name)).toEqual(a.map((v) => v.target.name))
  expect(chart.points.find((p) => p.name === 'Scheat')?.warm).toBe(true)
  expect(fieldNote(a[0]!.target)).toContain('Algenib')
})
it('uses the same visibility decisions as the sky, accounting for terrain and controls', () => {
  const g = guide('watch', 390, 844)
  const visible = g.visible(420)
  expect(visible.length).toBeGreaterThan(0)
  expect(visible.every((item) => item.y < 404 && item.target.visible)).toBe(true)
  expect(g.visible(844)).toEqual([])
  const blocked = guide('watchPerseids', 1280, 800, () => true)
  expect(blocked.visible()).toEqual([])
  expect(blocked.chart('star:113963')).toBeNull()
})
it('keeps marks and tap regions off HUD surfaces and works at both edges', () => {
  expect(markerSide(25, 75, 360, 70, [])).toBe(1)
  expect(markerSide(349, 75, 360, 70, [])).toBe(-1)
  expect(markerSide(25, 75, 360, 70, [{ left: 38, top: 42, bottom: 100, right: 150 }])).toBe(0)
})

it('offers a recognizable subject in the opening Geminid sky with a clear chart', () => {
  const g = guide('watch', 1280, 800)
  const target = g.visible()[0]!.target
  expect(target.name).toBe('Polaris')
  expect(g.chart(target.id)?.points.map((p) => p.name)).toEqual(['Polaris', 'Yildun'])
})
