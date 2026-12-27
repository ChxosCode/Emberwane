<script setup lang="ts">
import { useRadiantStudy } from '../observer/useRadiantStudy'
import { decimal, magnitude as mag, standalone } from '../observer/measurements'
import { computed } from 'vue'
import { sameSettings } from '../observer/sameSettings'
import { lastHead } from '../observer/breakup'
import FlightDetection from './FlightDetection.vue'
import { flightSource, flightSubject } from '../observer/flightReadings'
import { chanceLabel, type FlightVisibility } from '../observer/flightVisibility'
import { ArrowUpRight, Crosshair } from '@lucide/vue'
import { formatMetric, metrics, modelColors, modelLabels, type Metric } from '../observer/plot'
import { obstructionFor, terrainBlocks, type Terrain } from '../observer/terrain'
import type { FlightInspection } from '../observer/useFlightInspection'
import { flightObserver, receivedMagnitude } from '../simulation/flights/observer'
import { horizontalToEnu } from '../astronomy/frames'
import { cloudDirection, cloudExtinctionMag } from '../simulation/clouds/direct'
import { baselineLimit } from '../simulation/perception/stimulus'
import type { FlightSolution } from '../simulation/solutions'
import { airMass, extinctionMag, transmission } from '../simulation/visibility/atmosphere'
import type { Environment } from '../simulation/visibility/environment'
import {
  assessSolution,
  environmentAtPeak,
  type Sighting,
} from '../simulation/visibility/sightings'

const relationship = useRadiantStudy()
const props = defineProps<{
  inspection: FlightInspection
  optics: Environment
  terrain: Terrain
  assessment: Omit<Sighting, 'flight'> | null
  visibility: FlightVisibility | null
}>()
const emit = defineEmits<{ seek: [utcMs: number] }>()
const tabs = [
  ['summary', 'Summary'],
  ['observation', 'Observation'],
  ['flight', 'Flight data'],
  ['entry', 'Entry details'],
] as const
const terminalLabels: Record<FlightSolution['termination'], string> = {
  extinction: 'Light ended',
  split: 'Split',
  release: 'Solid transfer',
  'speed-limit': 'Speed cutoff',
  'mass-limit': 'Mass cutoff',
  exit: 'Atmospheric exit',
  ground: 'Ground contact',
  'step-limit': 'Step limit',
  'time-limit': 'Time limit',
}
const telemetry = [
  { title: 'Motion', keys: ['velocity', 'deceleration', 'angular', 'lag'] },
  { title: 'Atmospheric interaction', keys: ['density', 'pressure'] },
  {
    title: 'Material and fragmentation',
    keys: ['mass', 'diameter', 'massLoss', 'separation', 'vaporized'],
  },
  {
    title: 'Temperature and energy',
    keys: ['temperature', 'core', 'power', 'dissipation', 'efficiency'],
  },
] as const satisfies readonly { title: string; keys: readonly Metric[] }[]
const source = computed(() => props.inspection.selected)
const active = computed(() => props.inspection.subject)
const reading = computed(() => props.inspection.reading)
const sample = computed(() => active.value?.sample(props.inspection.utcMs))
const site = computed(() => props.optics.sky.site)
const observer = computed(() => flightObserver(site.value))
const background = computed(
  () => reading.value && props.optics.sample(reading.value, props.inspection.utcMs),
)
const assessmentConditions = computed<Environment['conditions']>((previous) => {
  const next = props.optics.conditions
  return previous && sameSettings(previous, next) ? previous : next
})
const withoutAurora = computed(() => {
  const solution = props.inspection.active
  const { aurora, ...settings } = assessmentConditions.value
  if (!solution || !aurora || settings.limit !== null) return null
  const env = environmentAtPeak(solution, site.value, settings, props.inspection.shower)
  return assessSolution(solution, observer.value, env, obstructionFor(props.terrain))
})
const hidden = computed(
  () => reading.value && (reading.value.occluded || terrainBlocks(props.terrain, reading.value)),
)
const cloudLoss = computed(() => {
  const { clouds } = props.optics
  const p = reading.value
  if (!clouds || !p || p.altitudeDeg < 0) return 0
  return cloudExtinctionMag(
    clouds.optics.depth(cloudDirection(horizontalToEnu(p)), props.inspection.utcMs, p.rangeKm),
  )
})
const loss = computed(() =>
  reading.value
    ? extinctionMag(reading.value.altitudeDeg, props.optics.conditions.extinction) + cloudLoss.value
    : 0,
)
const last = computed(() => active.value?.sample(lastHead(active.value)))
const first = computed(() =>
  active.value?.sample(props.inspection.selectedBranch?.startMs ?? active.value.entry.utcMs),
)
const absence = computed(() => {
  const branch = props.inspection.selectedBranch
  if (!branch) return 'This flight has ended.'
  if (props.inspection.utcMs < branch.startMs) return 'This track has not started yet.'
  return branch.termination === 'split' || branch.termination === 'release'
    ? 'The selected body has transferred its remaining mass.'
    : 'This track has ended.'
})
const clipped = computed(
  () => active.value?.termination === 'step-limit' || active.value?.termination === 'time-limit',
)
const stamp = (t: number) => new Date(t).toISOString().slice(11, 23)
const seconds = (v: number | null) => (v === null ? '—' : v.toFixed(3) + ' s')
function metric(key: Metric, point = sample.value) {
  if (!point) return '—'
  const text = formatMetric(
    key,
    point,
    observer.value,
    props.optics,
    props.terrain,
    'standalone',
    props.inspection.utcMs,
  )
  return text === 'Unavailable' ? '—' : text
}
function viewFlight() {
  if (!active.value) return
  emit('seek', active.value.peakMs)
  props.inspection.panel = null
}
function toggle(option: 'shell' | 'camo') {
  props.inspection[option] = !props.inspection[option]
  props.inspection.request('thermal')
}
</script>

<template>
  <div class="readings">
    <slot />
    <div
      v-if="inspection.panel !== 'info'"
      class="views ui-segments"
      role="group"
      aria-label="Overview sections"
    >
      <button
        v-for="[key, label] in tabs"
        :key="key"
        :aria-pressed="inspection.panel === key"
        @click="inspection.panel = key"
      >
        {{ label }}
      </button>
    </div>

    <template v-if="inspection.panel === 'entry' && source">
      <template v-if="inspection.applied">
        <p>
          <bdi v-if="inspection.applied.definition.name"
            >{{ inspection.applied.definition.name }} · </bdi
          >Authored {{ inspection.shower.singular }} ·
          {{ inspection.applied.definition.role === 'addition' ? 'Addition' : 'Replacement' }} ·
          {{ inspection.applied.definition.placement ? 'Relocated' : 'Original location' }} ·
          {{
            inspection.applied.definition.time.kind === 'relative' ? 'Relative time' : 'Fixed UTC'
          }}
        </p>
        <p>
          Entry before trial changes. Speeds in space and radiant offset describe the generated
          source. The authored path may differ from the shower radiant.
        </p>
        <p>{{ new Date(source.utcMs).toISOString().slice(0, 10) }}</p>
      </template>
      <p v-else-if="active?.experiment">Original entry before experiment changes</p>
      <div class="stamp ui-number">{{ stamp(source.utcMs) }} UTC</div>
      <details class="identity">
        <summary>Event identifier</summary>
        <code>{{ source.id }}</code>
        <p>
          {{ inspection.shower.name }} · {{ source.showerId }} v{{ source.showerVersion }} ·
          Calibration {{ inspection.shower.calibrationVersion }}
        </p>
        <p>Population · {{ source.populationId }}</p>
      </details>
      <dl class="ui-readings">
        <dt>Latitude</dt>
        <dd>{{ source.latitudeDeg.toFixed(4) }}°</dd>
        <dt>Longitude</dt>
        <dd>{{ source.longitudeDeg.toFixed(4) }}°</dd>
        <dt>Altitude</dt>
        <dd>{{ (source.elevationM / 1000).toFixed(2) }} km</dd>
        <dt>Mass</dt>
        <dd>{{ standalone(source.massMg, 'mg', 3) }}</dd>
        <dt>{{ inspection.applied ? 'Source geocentric speed' : 'Geocentric speed' }}</dt>
        <dd>{{ source.geocentricKmS.toFixed(2) }} km/s</dd>
        <dt>
          {{ inspection.applied ? 'Source Earth-centered speed' : 'Earth-centered speed at entry' }}
        </dt>
        <dd>{{ source.entryKmS.toFixed(2) }} km/s</dd>
        <dt>Air-relative speed</dt>
        <dd>{{ source.relativeKmS.toFixed(2) }} km/s</dd>
        <dt>Entry angle</dt>
        <dd>{{ source.entryAngleDeg.toFixed(2) }}°</dd>
        <dt>{{ inspection.applied ? 'Source radiant offset' : 'Radiant offset' }}</dt>
        <dd>{{ source.offsetDeg.toFixed(3) }}°</dd>
      </dl>
      <p>
        Earth-centered speed includes the pull of gravity up to entry. Air-relative speed also
        accounts for the atmosphere rotating with Earth.
      </p>
      <button class="jump" :disabled="inspection.activeBlocked" @click="viewFlight">
        <Crosshair :size="15" />View flight
      </button>
    </template>
    <p
      v-else-if="!active"
      :role="inspection.activeError || inspection.pending.length ? undefined : 'status'"
    >
      {{
        inspection.current === 'empirical' && inspection.empiricalDark
          ? 'This entry misses the luminous layer.'
          : inspection.activeError
            ? 'Flight calculation failed. Retry in the timeline.'
            : inspection.pending.length
              ? 'Calculating flight…'
              : 'No flight available'
      }}
    </p>
    <template v-else>
      <p v-if="inspection.selectedBranch">
        {{ flightSubject(inspection) }} · Detection estimates cover the entire event.
      </p>
      <p v-else-if="active.system">
        Event totals for light and mass. Geometry, speed and sky conditions refer to the leader.
        Select a track in Breakup for component measurements.
      </p>
      <div class="tag">
        <span :style="{ color: modelColors[active.model] }">{{ flightSource(inspection) }}</span>
        <span v-if="inspection.panel === 'observation' || inspection.panel === 'flight'"
          >At cursor · {{ stamp(inspection.utcMs) }} UTC</span
        >
      </div>
      <div
        class="celestial"
        v-if="inspection.panel === 'observation' || inspection.panel === 'summary'"
      >
        <dl class="ui-readings">
          <template v-if="relationship.region && !inspection.activeBlocked">
            <dt>Current constellation</dt>
            <dd>{{ relationship.region.name }}</dd>
            <dt v-if="relationship.region.distance !== null">From radiant</dt>
            <dd v-if="relationship.region.distance !== null">
              {{ relationship.region.distance.toFixed(2) }}°
            </dd>
          </template>
          <template v-if="relationship.geometry?.peakRegion">
            <dt>Constellation at emission peak</dt>
            <dd>{{ relationship.geometry.peakRegion }}</dd>
          </template>
        </dl>
        <button
          type="button"
          v-if="relationship.geometry"
          class="jump"
          @click="relationship.open()"
          aria-label="Show radiant relationship"
        >
          <Crosshair :size="15" />Show radiant relationship
        </button>
      </div>
      <template v-if="inspection.panel === 'observation'">
        <p v-if="!reading">{{ absence }}</p>
        <template v-else-if="background">
          <p v-if="hidden && !active.system" class="notice">
            {{ reading.occluded ? 'Below the horizon' : 'Blocked by the landscape' }}
          </p>
          <dl class="ui-readings">
            <dt>Observer range</dt>
            <dd>{{ reading.rangeKm.toFixed(1) }} km</dd>
            <dt>Azimuth / altitude</dt>
            <dd>{{ reading.azimuthDeg.toFixed(1) }}° / {{ reading.altitudeDeg.toFixed(1) }}°</dd>
            <dt>Geometric magnitude</dt>
            <dd data-testid="apparent-mag">{{ mag(reading.apparentMag) }}</dd>
            <dt>{{ active.system ? 'Leader loss' : 'Atmospheric loss' }}</dt>
            <dd>{{ loss.toFixed(2) }} mag</dd>
            <dt>Received magnitude</dt>
            <dd class="accent" data-testid="received-mag">
              {{
                mag(
                  receivedMagnitude(
                    observer,
                    active,
                    inspection.utcMs,
                    optics.conditions.extinction,
                    (d) => terrainBlocks(terrain, d),
                    optics.clouds?.optics,
                  ),
                )
              }}
            </dd>
            <dt>Air mass</dt>
            <dd>{{ airMass(reading.altitudeDeg).toFixed(2) }}</dd>
            <dt>Transmission</dt>
            <dd>
              {{
                optics.clouds
                  ? chanceLabel(transmission(loss))
                  : (transmission(loss) * 100).toFixed(1) + '%'
              }}
            </dd>
            <template v-if="optics.clouds && !hidden">
              <dt>{{ active.system ? 'Leader through clouds' : 'Through clouds' }}</dt>
              <dd>{{ chanceLabel(transmission(cloudLoss)) }}</dd>
            </template>
            <dt>Sky <small>mag/arcsec²</small></dt>
            <dd>{{ hidden ? '—' : decimal(background.skyMag, 2, true) }}</dd>
            <template v-if="optics.conditions.aurora && !hidden">
              <dt>Aurora share of sky light</dt>
              <dd data-testid="aurora-share">{{ chanceLabel(background.auroraFraction) }}</dd>
            </template>
            <dt>Local stellar limit</dt>
            <dd>
              {{ hidden ? '—' : mag(baselineLimit(reading, optics, background, inspection.utcMs)) }}
            </dd>
          </dl>
        </template>
        <template v-if="assessment && visibility">
          <p>
            Smaller magnitudes mean brighter light. Geometric magnitude includes distance. Received
            magnitude also accounts for atmosphere and obstructions.
          </p>
          <FlightDetection :visibility="visibility" :azimuth="optics.conditions.azimuthDeg" />
          <div v-if="optics.conditions.aurora" class="notice" data-testid="aurora-contrast">
            <template v-if="withoutAurora">
              <strong>Reference field · whole flight</strong>
              <dl class="ui-readings">
                <dt>With aurora</dt>
                <dd>{{ visibility.fieldChance }}</dd>
                <dt>Without aurora</dt>
                <dd>{{ chanceLabel(withoutAurora.referenceProbability) }}</dd>
              </dl>
              {{
                assessment.referenceProbability < withoutAurora.referenceProbability
                  ? 'The brighter background reduces contrast in the reference field.'
                  : 'There is no modeled loss of detection chance in this field.'
              }}
              Direct received light stays the same. Estimates use broad bands and omit individual
              rays.
            </template>
            <template v-else
              >Manual limiting magnitude holds the detection threshold fixed. The visible background
              still changes.</template
            >
          </div>
          <div class="pair" v-if="Number.isFinite(assessment.receivedMag)">
            <button
              :disabled="inspection.activeBlocked"
              @click="emit('seek', assessment.receivedMs)"
            >
              Received peak
            </button>
            <button :disabled="inspection.activeBlocked" @click="emit('seek', assessment.bestMs)">
              Best contrast
            </button>
          </div>
          <p
            v-if="
              active.model !== inspection.skyModel ||
              (active.model === 'thermal' &&
                (inspection.appliedThermal?.camo || inspection.appliedThermal?.shell))
            "
          >
            This estimate uses the selected model. The all-sky timeline uses
            {{ modelLabels[inspection.skyModel] }} with its original settings.
          </p>
        </template>
      </template>

      <template v-else-if="inspection.panel === 'flight'">
        <p v-if="!sample || !reading">{{ absence }} See Summary for its final state.</p>
        <template v-else>
          <dl class="ui-readings">
            <dt>Height</dt>
            <dd>{{ metric('height') }}</dd>
            <dt>Observer range</dt>
            <dd>{{ reading.rangeKm.toFixed(1) }} km</dd>
            <dt>Absolute magnitude at 100 km</dt>
            <dd class="accent">{{ mag(reading.absoluteMag) }}</dd>
          </dl>
          <section v-for="group in telemetry" :key="group.title">
            <h4 class="caption">{{ group.title }}</h4>
            <dl class="ui-readings">
              <template v-for="key in group.keys" :key="key">
                <dt>{{ key === 'velocity' ? 'Air-relative speed' : metrics[key][1] }}</dt>
                <dd>{{ metric(key) }}</dd>
              </template>
            </dl>
          </section>
          <p v-if="sample.extrapolated" class="notice">
            CAMO efficiency is extrapolated at this instant.
          </p>
          <p v-if="sample.coreTemperatureK === null">
            A dash marks a quantity unavailable for this model.
          </p>
        </template>
      </template>

      <template v-else-if="inspection.panel === 'summary'">
        <FlightDetection
          v-if="visibility"
          :visibility="visibility"
          :azimuth="optics.conditions.azimuthDeg"
        />
        <div class="caption">{{ flightSubject(inspection) }} · Summary</div>
        <p v-if="clipped" class="notice">
          Partial solution. Measurements cover the calculated interval only.
        </p>
        <dl class="ui-readings">
          <dt>Flight duration</dt>
          <dd>
            {{
              seconds(
                (active.endMs - (inspection.selectedBranch?.startMs ?? active.entry.utcMs)) / 1000,
              )
            }}
          </dd>
          <dt>Termination</dt>
          <dd>{{ terminalLabels[active.termination] }}</dd>
          <dt>Final speed</dt>
          <dd>{{ metric('velocity', last) }}</dd>
          <dt>Final mass</dt>
          <dd>{{ metric('mass', last) }}</dd>
          <dt>Peak absolute magnitude at 100 km</dt>
          <dd class="accent">{{ mag(active.peakMagnitude) }}</dd>
          <dt>Peak optical power</dt>
          <dd>{{ active.light.peak ? metric('power', active.sample(active.peakMs)) : '—' }}</dd>
          <dt>Optical energy</dt>
          <dd>{{ standalone(active.light.opticalJ, 'J') }}</dd>
          <dt>Width at half power</dt>
          <dd>{{ seconds(active.light.fwhmS) }}</dd>
          <dt>Central 90% of energy</dt>
          <dd>
            {{
              seconds(
                active.light.energy95S !== null && active.light.energy05S !== null
                  ? active.light.energy95S - active.light.energy05S
                  : null,
              )
            }}
          </dd>
        </dl>
        <div class="caption">Jump to a milestone</div>
        <div class="milestones">
          <button
            v-if="active.evaporationMs !== null"
            :disabled="inspection.activeBlocked"
            @click="emit('seek', active.evaporationMs)"
          >
            Evaporation onset <span>{{ stamp(active.evaporationMs) }}</span>
          </button>
          <button
            v-if="active.light.peak"
            :disabled="inspection.activeBlocked"
            @click="emit('seek', active.peakMs)"
          >
            Emission peak <span>{{ (active.light.peak.altitudeM / 1000).toFixed(2) }} km</span>
          </button>
          <button
            v-if="active.maxTemperatureMs !== null"
            :disabled="inspection.activeBlocked"
            @click="emit('seek', active.maxTemperatureMs)"
          >
            Hottest <span>{{ metric('temperature', active.sample(active.maxTemperatureMs)) }}</span>
          </button>
          <button
            v-if="active.maxMassLossMs !== null"
            :disabled="inspection.activeBlocked"
            @click="emit('seek', active.maxMassLossMs)"
          >
            Fastest mass loss
            <span>{{ metric('massLoss', active.sample(active.maxMassLossMs)) }}</span>
          </button>
          <button
            v-if="active.maxDecelerationMs !== null"
            :disabled="inspection.activeBlocked"
            @click="emit('seek', active.maxDecelerationMs)"
          >
            Peak deceleration
            <span>{{ metric('deceleration', active.sample(active.maxDecelerationMs)) }}</span>
          </button>
          <button
            v-if="active.maxDissipationMs !== null"
            :disabled="inspection.activeBlocked"
            @click="emit('seek', active.maxDissipationMs)"
          >
            Peak dissipation
            <span>{{ metric('dissipation', active.sample(active.maxDissipationMs)) }}</span>
          </button>
          <button :disabled="inspection.activeBlocked" @click="emit('seek', lastHead(active))">
            End of flight <span>{{ stamp(active.endMs) }}</span>
          </button>
        </div>
      </template>

      <template v-else-if="inspection.panel === 'info'">
        <p v-if="active.model === 'empirical'">
          {{ inspection.shower.source.label }} {{ inspection.shower.name }}. An empirical light
          curve follows a constant-speed path.
          {{ inspection.shower.source.limitations }}
        </p>
        <p v-else-if="active.model === 'classical'">
          One shrinking body decelerates and loses mass from entry. The effective ablation
          coefficient is
          {{ (inspection.material!.classical.ablationS2M2 * 1e6).toPrecision(3) }} s²/km².
        </p>
        <p v-else-if="inspection.active?.system">
          Each released group evolves from the original trajectory at its release time. Identical
          pieces share one weighted track.
        </p>
        <p v-else>
          Heating, radiation and evaporation evolve together in one intact body. The material
          assumptions are provisional. Fragmentation can change the timing and width of the light
          curve.
        </p>
        <dl class="ui-readings">
          <dt>Initial mass</dt>
          <dd>{{ standalone(first?.massMg ?? active.entry.massMg, 'mg', 3) }}</dd>
          <dt>Initial air-relative speed</dt>
          <dd>{{ (first?.speedKmS ?? active.entry.relativeKmS).toFixed(3) }} km/s</dd>
          <dt>Bulk density</dt>
          <dd>
            {{ active.densityKgM3 === null ? '—' : decimal(active.densityKgM3, 3) + ' kg/m³' }}
          </dd>
          <template v-if="active.model === 'thermal' || active.experiment"
            ><dt>Heat of ablation</dt>
            <dd>
              {{
                active.experiment?.heatMJkg ?? inspection.material!.thermal.heatOfAblationJKg / 1e6
              }}
              MJ/kg
            </dd></template
          >
          <dt>Efficiency</dt>
          <dd>
            {{
              active.model === 'empirical'
                ? '—'
                : active.photometry.id === 'camo'
                  ? 'CAMO variable'
                  : (active.photometry.efficiency * 100).toFixed(3) + '%'
            }}
          </dd>
          <dt>Magnitude zero</dt>
          <dd>{{ decimal(active.photometry.zeroMagnitudeW) }} W</dd>
        </dl>
        <p>
          {{ active.photometry.bandpass }}
          <a
            v-if="active.photometry.source"
            :href="active.photometry.source"
            target="_blank"
            rel="noopener noreferrer"
            >Source <ArrowUpRight :size="12"
          /></a>
        </p>
        <p v-if="active.extrapolated" class="notice">
          CAMO efficiency is extrapolated during this flight. The fitted measurements span 0.17–56.9
          mg and 13.03–68.9 km/s.
        </p>
        <div class="caption">Thermal options</div>
        <p v-if="inspection.thermalReason">{{ inspection.thermalReason }}</p>
        <p v-else-if="inspection.skyBreakup">
          Fragmentation uses uniform temperature and fixed efficiency. Disable sky breakup for CAMO
          and two-zone controls.
        </p>
        <template v-else>
          <label
            ><input
              type="checkbox"
              aria-label="CAMO photometry"
              :checked="inspection.camo"
              @change="toggle('camo')"
            />CAMO photometry</label
          >
          <p>Use a mass- and speed-dependent efficiency and the 840 W reference.</p>
          <label
            ><input
              type="checkbox"
              aria-label="Two-zone thermal model"
              :checked="inspection.shell"
              @change="toggle('shell')"
            />Two-zone thermal model</label
          >
          <p>Model an outer shell with 25% of the remaining mass and a separate core.</p>
          <p class="error" v-if="inspection.thermalUnapplied">
            {{ inspection.thermalPreview }}. The new settings have not been applied.
          </p>
          <p v-if="active.model !== 'thermal'">
            These options affect Thermal only. Experiments use fixed efficiency and uniform
            temperature.
          </p>
        </template>
      </template>
    </template>
  </div>
</template>

<style scoped>
bdi {
  overflow-wrap: anywhere;
}
.readings {
  color: var(--secondary);
  font-size: var(--size-body);
}
.views,
.pair {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--space-1);
}
.views button {
  padding-inline: 2px;
  font-size: var(--size-note);
}
.identity {
  margin-top: var(--space-2);
  font-size: var(--size-note);
}
.identity summary {
  cursor: pointer;
  color: var(--mint);
}
.tag,
.stamp,
label,
a {
  display: flex;
  align-items: center;
  gap: var(--space-1);
}
.tag,
.stamp,
.caption {
  margin-top: var(--space-3);
}
.tag,
.milestones button {
  justify-content: space-between;
}
.tag {
  flex-wrap: wrap;
}
.tag span + span,
.milestones span {
  font: var(--size-note) var(--font-mono);
  color: var(--text);
}
.stamp {
  color: var(--text);
  font-size: var(--size-section);
}
.caption {
  margin-bottom: 0;
  border-top: 1px solid var(--line);
  padding-top: var(--space-2);
  color: var(--text);
  font-size: var(--size-section);
  font-weight: 550;
}
code {
  display: block;
  font: var(--size-note) var(--font-mono);
  color: var(--secondary);
  user-select: all;
  overflow-wrap: anywhere;
  margin-top: var(--space-1);
}
dl {
  margin: var(--space-3) 0;
  align-items: baseline;
}
dd {
  max-width: 16ch;
  overflow-wrap: anywhere;
}
.accent,
a,
.milestones span,
.jump {
  color: var(--mint);
}
.jump {
  width: 100%;
  border-color: var(--line-strong);
}
.milestones {
  display: grid;
  gap: var(--space-1);
  margin-top: var(--space-2);
}
.milestones button {
  padding: var(--space-2);
  text-align: left;
}
.milestones span {
  text-align: right;
}
p {
  color: var(--muted);
  font-size: var(--size-note);
  line-height: 1.45;
  margin-top: var(--space-2);
}
.notice {
  color: var(--action);
}
.error {
  color: var(--error);
}
a {
  display: inline-flex;
  vertical-align: middle;
  text-underline-offset: 3px;
  gap: 2px;
}
label {
  cursor: pointer;
  min-height: var(--control-height);
  margin-top: var(--space-2);
  gap: var(--space-2);
  color: var(--text);
}
input {
  flex-shrink: 0;
  accent-color: var(--mint);
  margin: 0;
}
@media (pointer: coarse) {
  button,
  label {
    min-height: var(--target);
  }
}
</style>
