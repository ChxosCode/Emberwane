import axe from 'axe-core'
import { expect, test, type Page } from './browser'
import { measure } from './contrast'

const tags = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22a', 'wcag22aa']

// Local test code only. Never import the scanner in the application or
// request a remote script. Each navigation creates a new document.
export async function scanAccessibility(page: Page, state: string) {
  if (!(await page.evaluate(() => 'axe' in window)))
    await page.addScriptTag({ content: axe.source })
  const report = await page.evaluate(async (tags) => {
    await document.fonts.ready
    const scanner = (window as Window & { axe?: typeof axe }).axe
    if (!scanner) throw new Error('The local accessibility scanner did not load')
    const result = await scanner.run(document, {
      runOnly: { type: 'tag', values: tags },
      resultTypes: ['violations', 'incomplete'],
      elementRef: true,
    })
    const findings = (rules: axe.Result[]) =>
      rules.flatMap((rule) =>
        rule.nodes.map((node) => ({
          rule: rule.id,
          target: node.target,
          reason: node.failureSummary,
          // axe cannot always composite labels over WebGL. Recheck only these
          // known labels by measuring the rendered backing on a white sky.
          sample:
            rule.id === 'color-contrast' &&
            node.target.length === 1 &&
            typeof node.target[0] === 'string' &&
            node.element?.matches(
              '.peak-guide, .recovery .mark span, .ui-study .ruler, .sky-annotations:not(.daylight) .name.active[data-target^="comet:"]',
            )
              ? node.target[0]
              : null,
        })),
      )
    return {
      version: result.testEngine.version,
      passed: result.passes.map((rule) => rule.id),
      violations: findings(result.violations),
      incomplete: findings(result.incomplete),
      errors: result.incomplete
        .filter((rule) => rule.error || !rule.nodes.length)
        .map((rule) => rule.id),
    }
  }, tags)
  const selectors = report.incomplete.flatMap((n) => (n.sample ? [n.sample] : []))
  const measured = selectors.length ? (await measure(page, selectors)).readings : []
  await test.info().attach('Accessibility · ' + state, {
    contentType: 'application/json',
    body: Buffer.from(JSON.stringify({ state, tags, ...report, measured }, null, 2)),
  })
  expect(report.version).toBe(axe.version)
  expect(report.passed.length, state + ' ran no passing rules').toBeGreaterThan(0)
  expect(report.errors, state + ' scanner errors').toEqual([])
  expect(report.violations, state + ' accessibility violations').toEqual([])
  expect(
    report.incomplete.filter((n) => !n.sample),
    state + ' requires review',
  ).toEqual([])
  for (const reading of measured)
    expect(reading.ratio, state + ' ' + reading.selector).toBeGreaterThanOrEqual(4.5)
}
