import { expect, it } from 'vitest'
import { chicago, destinations } from '../../exploration/places'
import { generateOpportunities } from '../../opportunities/generate'
import { naturalLight } from '../../opportunities/sample'
import { eclipseCard } from './eclipseCards'

const fromChicago = {
  ...chicago,
  utcMs: Date.parse('2026-01-10T03:00:00Z'),
  horizon: 'highlights' as const,
  conditions: naturalLight,
}

it('reserves the five stories for the curated visits and explains the local recommendation', () => {
  const highlights = generateOpportunities({ ...fromChicago, eclipse: { mode: 'featured' } })
  expect(highlights.items.map((i) => eclipseCard(i).heading)).toEqual([
    'Copper Moon over the prairie',
    'A long night in shadow',
    'A fleeting totality',
    'An eclipse at dawn',
    'A silver sliver',
  ])
  const local = generateOpportunities({ ...fromChicago, eclipse: { mode: 'local' } })
  const pick = local.items.find((i) => i.eclipse?.recommended)!
  expect(pick.key).toBe('2026-08-28')
  expect(eclipseCard(pick)).toMatchObject({
    heading: 'Partial lunar eclipse',
    badge: 'Recommended',
  })
  expect(eclipseCard(pick).description).toMatch(/rim|shadow/)
})

it('distinguishes a shaded moonrise from the unavailable copper Moon and hides blocked illustrations', () => {
  const tokyo = destinations.find((d) => d.place.name === 'Tokyo')!
  const items = generateOpportunities({
    ...fromChicago,
    ...tokyo,
    eclipse: { mode: 'year', year: 2025 },
  }).items
  const morning = items[0]!
  const peak = Math.round(morning.eclipse!.event.peak / 1000) * 1000
  const local = eclipseCard(morning)
  expect(local.description).toContain('Subtle shading')
  expect(local.warning).toMatch(/totality.*below/i)
  expect(local.blocked).toBe(false)
  expect(eclipseCard(morning, peak).otherTime).toContain('Below horizon')
  expect(eclipseCard(morning, morning.utcMs).otherTime).toBe('')
  const chicagoYear = generateOpportunities({
    ...fromChicago,
    eclipse: { mode: 'year', year: 2025 },
  })
  expect(eclipseCard(chicagoYear.items[1]!)).toMatchObject({ blocked: true, description: '' })
  const dark = generateOpportunities({
    ...fromChicago,
    conditions: { ...naturalLight, moonlight: false },
    eclipse: { mode: 'local' },
  })
  expect(eclipseCard(dark.items[0]!)).toMatchObject({ blocked: true, badge: '', description: '' })
})
