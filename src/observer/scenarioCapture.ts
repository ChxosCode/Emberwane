import {
  createScenario,
  openingAt,
  type Scenario,
  type ScenarioIssue,
  type ScenarioOpening,
  type ScenarioPresentation,
} from '../scenarios'
import { showerRegistry } from '../simulation/showers'
import type { ObservationControls, ShowerConfiguration } from './examples'
import type { SkyPosition } from './observationTime'
import { sameSettings } from './workProtection'

export type ObservationCapture =
  | { readonly ok: true; readonly scenario: Scenario }
  | {
      readonly ok: false
      readonly reason: 'not-ready' | 'transition' | 'demo'
      readonly message: string
    }
  | {
      readonly ok: false
      readonly reason: 'invalid'
      readonly message: string
      readonly issues: readonly ScenarioIssue[]
    }

type Source = Pick<SkyPosition, 'observation' | 'utcMs'> &
  Pick<
    ObservationControls,
    | 'atmosphere'
    | 'lunarEclipses'
    | 'landscapeId'
    | 'conditions'
    | 'entries'
    | 'flights'
    | 'paths'
    | 'enhanced'
    | 'rate'
    | 'view'
  >
type SharedDisplay = Pick<
  ScenarioPresentation,
  'spectral' | 'optics' | 'appearance' | 'milkyWay' | 'planets' | 'twinkling' | 'grassMotion'
>

function invalid(issues: readonly ScenarioIssue[]): ObservationCapture {
  return {
    ok: false,
    reason: 'invalid',
    message: issues[0]?.message ?? 'Invalid observation.',
    issues,
  }
}

/** Select only portable inputs. A live observer may have been started with
 * an injected definition, including one that reuses a public shower key. */
export function captureObservation(
  source: Source,
  config: ShowerConfiguration,
  display: SharedDisplay,
  opening?: ScenarioOpening,
  meteors?: Scenario['meteors'],
  aurora?: Scenario['aurora'],
  clouds?: Scenario['clouds'],
): ObservationCapture {
  const { shower, seed, model, profile, structure, minimumMg } = config
  const { id, version } = shower
  const registered = showerRegistry.list.find((s) => s.id === id && s.version === version)
  // Unknown IDs and arrival revisions are diagnosed by createScenario below.
  const { meteorControls, ...definition } = shower
  if (registered && !sameSettings(definition, registered)) {
    return invalid([
      {
        path:
          shower.calibrationVersion === registered.calibrationVersion
            ? 'sky.shower'
            : 'compatibility.calibrationVersion',
        code: 'incompatible-revision',
        message: 'The active shower definition differs from the registered version.',
      },
    ])
  }
  const { observation, landscapeId, conditions, entries, flights, paths, enhanced } = source
  const result = createScenario({
    ...(meteors?.length && { meteors }),
    ...(aurora && { aurora }),
    ...(clouds && { clouds }),
    sky: {
      ...(meteorControls && { meteorControls }),
      ...(source.atmosphere && { atmosphere: source.atmosphere }),
      ...(source.lunarEclipses && { lunarEclipses: source.lunarEclipses }),
      ...(observation.exploration && { exploration: observation.exploration }),
      epochUtcMs: observation.epochUtcMs,
      site: observation.site,
      landscapeId,
      shower: { id, version },
      seed,
      model,
      profile,
      structure,
      minimumMg,
      conditions,
    },
    presentation: { entries, flights, paths, enhanced, ...display },
    opening: opening === undefined ? openingAt(source.utcMs, source.view, source.rate) : opening,
  })
  return result.ok ? { ok: true, scenario: result.scenario } : invalid(result.issues)
}
