<script setup lang="ts">
import { magnitudeGuide } from '../observer/flightReadings'
import { enhancementDetail } from '../observer/measurements'
import { useShower } from '../observer/shower'
import { computed, ref } from 'vue'
import { useShortcuts } from '../observer/shortcuts'
import type { ViewSummary } from '../observer/viewSummary'
import { RefreshCw } from '@lucide/vue'
import PanelClose from './PanelClose.vue'
import type { FlightInspection } from '../observer/useFlightInspection'
import type { ExampleId } from '../observer/examples'
import type { Destinations } from '../observer/navigation'
import { flightToolFor } from '../observer/flightTools'
import inspectionGuide from '../../docs/inspection.md?url'
import trainGuide from '../../docs/trains.md?url'
import recoveryGuide from '../../docs/recovery.md?url'
import skyGuide from '../../docs/numerical-sky.md?url'

const { inspection, map, example, currentView } = defineProps<{
  currentView: () => ViewSummary
  inspection: FlightInspection
  map: boolean
  example: ExampleId | null
  featured: boolean
  actions: Destinations
  resetDescription: string
}>()
const shower = useShower()
const shortcuts = useShortcuts()
const summary = ref<ViewSummary>([])
const supportsFullscreen = document.fullscreenEnabled
const dialog = ref<HTMLDialogElement | null>(null)
const tabs = ['Using this view', 'Keyboard shortcuts', 'How the model works'] as const
const licenseTexts = [
  ['Third-party notices', 'THIRD_PARTY_NOTICES.txt'],
  ['Software licenses', 'licenses/npm-dependencies.txt'],
  ['Outfit font license', 'licenses/OFL-1.1.txt'],
  ['Colour license', 'colour-LICENSE.txt'],
  ['CC BY 4.0', 'licenses/CC-BY-4.0.txt'],
  ['CC BY-SA 4.0 license text', 'licenses/CC-BY-SA-4.0.txt'],
] as const
const base = import.meta.env.BASE_URL
const tab = ref<(typeof tabs)[number]>(tabs[0])
const tool = computed(() => flightToolFor(inspection.panel))
const guide = computed(() =>
  inspection.recoveryMode
    ? recoveryGuide
    : inspection.trainMode
      ? trainGuide
      : inspection.inspecting
        ? inspectionGuide
        : skyGuide,
)
const terms = [
  ['Radiant', 'The point in the sky that parallel meteor paths appear to spread from.'],
  [
    'Entry',
    'A modeled particle crossing 120 km altitude. Some entries produce no detectable light.',
  ],
  [
    'Emitted optical power',
    'Light produced by the meteor at a given instant, in watts. Optical energy sums that power over time, in joules.',
  ],
  ...magnitudeGuide,
  ['Extinction', 'Light lost along the path to the observer through the atmosphere.'],
  [
    'Detection probability',
    'The estimated chance of noticing the flight if watching that part of the sky. The reference observer watches a fixed field.',
  ],
  ['Ablation', 'Loss of material as the particle heats up and vaporizes.'],
  ['Fragmentation', 'Breakup into smaller pieces that follow their own paths.'],
  [
    'Persistent train',
    'Glowing material left behind after a flight. The preview uses synthetic winds and relative brightness.',
  ],
]
function show() {
  summary.value = currentView()
  tab.value = tabs[0]
  dialog.value?.showModal()
}
defineExpose({ show })
</script>
<template>
  <dialog ref="dialog" aria-labelledby="help-title" @click.self="dialog?.close()">
    <section>
      <PanelClose class="close" label="Close help" @click="dialog?.close()" />
      <h2 id="help-title">Observer controls</h2>
      <div class="ui-segments" role="group" aria-label="Help sections">
        <button v-for="item in tabs" :key="item" :aria-pressed="tab === item" @click="tab = item">
          {{ item }}
        </button>
      </div>
      <div class="content" :key="tab">
        <template v-if="tab === tabs[0]">
          <div class="summary-head">
            <h3 id="current-view">Current view</h3>
            <button class="ui-button" @click="summary = currentView()">
              <RefreshCw :size="14" /> Refresh
            </button>
          </div>
          <dl class="snapshot" aria-labelledby="current-view">
            <template v-for="[label, value] in summary" :key="label">
              <dt>{{ label }}</dt>
              <dd>{{ value }}</dd>
            </template>
          </dl>
          <template v-if="inspection.recoveryMode">
            <h3>Observer recovery</h3>
            <p>
              Choose a star and switch observers at the same time. Dragging changes the camera.
              Choose <strong>Use camera</strong> to set the simulated observer’s gaze for the whole
              flight.
            </p>
            <p>
              Times are relative to flight end. Back to flight keeps this study. Reset study starts
              over at the meteor’s emission peak. The illustrative response compares a fixed gaze
              with a selected target. Star recovery and the return to within 0.05 mag of baseline
              measure different things.
            </p>
          </template>
          <template v-else-if="inspection.trainMode">
            <h3>Persistent train</h3>
            <p>
              The graph shows relative light at the source. Received light also accounts for
              distance, extinction and terrain. Try changing the synthetic wind, then drag the graph
              to follow the vapor. Above 1× only the selected meteor plays against the moving sky.
            </p>
            <p>Back to flight keeps the train. End experiment discards its settings.</p>
          </template>
          <template v-else-if="inspection.inspecting">
            <h3>{{ tool?.label ?? 'Inspect a flight' }}</h3>
            <p>
              Choose <strong>Overview → Show radiant relationship</strong> to pause and trace the
              path backward. The dashed line follows the selected flight's actual direction. Its
              endpoint can differ from the shower mean. <strong>Return to flight</strong> restores
              the camera and cursor.
            </p>
            <p v-if="tool">
              {{ tool.description }}.
              {{
                tool.requiresThermal ? 'Select Use Thermal to switch this flight if needed.' : ''
              }}
            </p>
            <p>
              Choose a model to keep the cursor time. <strong>Emission peak</strong> always jumps to
              maximum emitted light, even on another chart. Compare shows the other predictions.
              Drag the graph to pause and scrub.
            </p>
            <p>
              <strong>Overview → Observation</strong> separates readings at the cursor from
              detection over the whole flight. Received peak finds maximum light at your site. Best
              contrast accounts for the sky behind the meteor. The fixed field chance determines the
              simulated result.
            </p>
            <p>
              A trial changes only this inspection. The original sky and its sighting statistics
              stay unchanged. Open Illumination for the 1 kg trial. After flight opens Train and
              Recovery.
            </p>
            <p v-if="inspection.panel === 'experiment'">
              Try masses from 0.01 mg to 1 kg and bulk densities from 100 to 8,000 kg/m³. The mass
              slider is logarithmic. Type an exact value for finer control.
            </p>
            <p v-if="inspection.panel === 'emission'">
              With Material composition, raise <strong>Line limit</strong> above 0% in Spectrum to
              see elemental color. The assumed light yields use a Geminid comparison.
            </p>
            <p v-if="example === 'fireball'">
              In <strong>Explore a fireball</strong>, choose <strong>Look away</strong> to see the
              landscape opposite the meteor. Toggle <strong>Flash</strong> to compare A and B at the
              same instant. A lights the sky and terrain. B keeps the meteor and shutter with the
              environmental light off. <strong>Restore view</strong> returns to your previous
              framing.
            </p>
            <p v-if="inspection.panel === 'appearance'">
              In <strong>Measure</strong>, compare the instant and exposure spans before optical
              blur. Switch A and B to compare settings at the same time. In
              <strong>Inspect a split</strong> and <strong>Inspect grain lag</strong>, A holds the
              shutter fixed for 16 ms. B tracks the leader for the same interval. Any remaining
              spread comes from the emitting groups. Follow moves the camera separately.
            </p>
            <template v-if="inspection.panel === 'illumination'">
              <h3>Light the terrain</h3>
              <p>
                In <strong>Landscape</strong>, select <strong>Sky + landscape</strong>, then
                <strong>Frame landscape</strong> to look away from the meteor. Compare direct and
                scattered light at the same instant. <strong>Restore view</strong> returns to your
                previous camera position.
              </p>
              <p>
                Ground lighting uses slope and reflectance estimates from the panorama.
                <strong>Surface</strong> measures a separate reference plane.
              </p>
            </template>
          </template>
          <template v-else-if="map && !inspection.flightsEnabled">
            <h3>Sky map</h3>
            <p>
              Open the date panel and enable <strong>{{ shower.singular }} flights</strong> to watch
              meteors or find the next reference sighting. Entry markers show crossings at 120 km,
              even for meteors too faint to see.
            </p>
            <p>
              Choose <strong>Sky conditions</strong> to adjust the landscape, sky brightness and the
              simulated observer’s field.
            </p>
          </template>
          <template v-else-if="map">
            <h3>Observing the {{ shower.name }}</h3>
            <p v-if="featured">
              <template v-if="example === 'watchPerseids'"
                >Look high in the south for a Perseid crossing Pegasus.</template
              >
              <template v-else-if="example === 'moonlit'"
                >Look just below the Moon for a Geminid.</template
              >
              <template v-else>Watch near the center of the opening view for a Geminid.</template>
              In <strong>{{ shower.name }} activity</strong>, choose <strong>Watch again</strong> to
              restore the framing and play at 1× from three seconds before the meteor.
              <strong>Inspect</strong> pauses that featured meteor at its Empirical emission peak.
              <strong>Rewind 10 seconds</strong> moves back from the current time and keeps your
              camera direction.
              <template v-if="!example || example === 'watch'">
                The separate <strong>Inspect a Geminid</strong> example uses Thermal.
              </template>
            </p>
            <p>
              Choose <strong>Local entries → Find a meteor</strong> or
              <strong>All sky → Sighting</strong> for the next reference sighting, or select a
              flight on the timeline. Click a passing meteor to inspect it.
              <strong>Last meteor</strong> selects the most recent qualifying meteor in your view,
              which can be a faint one just after a bright streak.
            </p>
            <p>
              Local entries use crossing times at 120 km altitude within a 150 km radius. All sky
              groups flights by emission peak. A candidate has some chance of detection if you watch
              the right part of its path.
            </p>
            <p>
              Expected detections sum the chances in the fixed reference field. Simulated detections
              count what one observer reports. The simulation seed determines the meteors. The
              observer seed determines the detection draws. Moving the camera changes neither.
            </p>
            <p>
              Collapse {{ shower.name }} to hide its controls. The layer switches turn flights and
              entry markers off. Above 1× in Classical and Thermal, pause to see meteors.
            </p>
          </template>
          <template v-else>
            <h3>Fictional demo shower</h3>
            <p>
              Drag to look around, scroll or pinch to zoom. Rewind and turn around to find a meteor
              you missed.
            </p>
          </template>
          <p v-if="inspection.inspecting">
            <strong>{{ actions.return.label }}</strong> · {{ actions.return.detail }}
            <br /><strong>{{ actions.continue.label }}</strong> · {{ actions.continue.detail }}
          </p>
          <p v-if="example">
            <strong>{{ actions.leave.label }}</strong> restores {{ actions.leave.detail }}.
          </p>
          <template v-if="!inspection.inspecting">
            <h3>Choose a shower</h3>
            <p>
              Explore holds the sky while you choose. Help lets playback continue. Choose Refresh to
              update the readings above.
            </p>
            <p>
              In Explore, choose <strong>Watch Geminids</strong> for December or
              <strong>Watch Perseids</strong> for August. Under
              <strong>Investigate meteors</strong>, open the matching meteor to compare its flight
              models.
            </p>
            <p>
              <strong>Explore → Custom observation</strong> opens
              <strong>Observation settings</strong>, just like the telescope button. Changing
              <strong>Meteor shower</strong> keeps your location, date and time.
              <strong>Use peak date</strong> changes only the UTC date in your selected year.
              <strong>Use Chicago preset</strong> replaces the site and sets the shower’s 2026
              preset date at 08:00 UTC.
            </p>
            <p>
              Activity compares the incoming stream with its peak. Check the viewing conditions and
              enable flights to see streaks. You can still choose an inactive date. On short
              screens, expand <strong>Details</strong> for the full preview.
            </p>
            <p>
              Enter commits a number. Escape restores an unfinished edit. Close settings to keep
              your current sky.
              <template v-if="example">
                <strong>Start custom observation</strong> ends the example and starts a new sky.
              </template>
              <template v-else-if="map">
                <strong>Restart observation</strong> returns to the configured start at 1×, even
                without changes. Use Sky conditions for live adjustments.
              </template>
              <template v-else
                ><strong>Start observation</strong> opens the configured sky.</template
              >
            </p>
          </template>
          <p v-if="!inspection.inspecting && map">
            In Explore, choose <strong>Explore the night sky</strong> for a winter sky without
            meteors, <strong>View the Milky Way</strong> for the Galactic center from Chile or
            <strong>Fictional demo</strong> for the original synthetic sky.
          </p>
          <p v-if="!inspection.inspecting">
            Under <strong>Explore → Compare</strong>, try <strong>Inspect a split</strong> and
            <strong>Inspect grain lag</strong>. Switch from A to B in each view to see which streak
            remains when the shutter tracks the meteor.
          </p>
          <p v-if="inspection.inspecting">
            Look for <strong>Other exits</strong> when there are several ways back. On small
            screens, find them at the top of <strong>More</strong>. Fold the editor to see more sky.
            Choose the same item in <strong>Tools</strong> to reopen its current section. Open
            <strong>Chart readings</strong> for values at the timeline cursor.
          </p>
          <template v-if="map">
            <template v-if="!inspection.inspecting">
              <h3>Find in sky</h3>
              <p>
                Open the date panel and choose <strong>Find in sky</strong
                ><template v-if="shortcuts"> or press <strong>N</strong></template
                >. Search for a name, designation or HIP number. Arrow keys browse results. Enter
                identifies the object. Tab reaches Center or Frame.
              </p>
              <p>
                Center turns once at the current zoom. Frame fits a constellation.
                <strong>Back to view</strong> restores the last direction and zoom without moving
                the clock.
              </p>
              <p>
                Tap a visible object to identify it. Meteors take priority. Use
                <strong>Sky guides → Identify</strong> to pick a star behind a flight, or aim with
                the arrow keys and choose <strong>Identify center</strong>.
              </p>
              <p>
                <strong>Show shower guide</strong> highlights the {{ shower.singular }} radiant and
                nearby landmarks. Hide controls to clear all annotations.
              </p>
              <p v-if="shower.id === 'PER'">
                Look for Mirfak and Miram in Perseus. The radiant moves with the season and can
                cross into Cassiopeia or Camelopardalis.
              </p>
            </template>
            <h3>Sky appearance</h3>
            <p>
              <template v-if="inspection.inspecting"
                >Open <strong>Observing conditions</strong>.</template
              >
              <template v-else
                >Open the date panel and choose <strong>Sky conditions</strong>.</template
              >
              Choose <strong>Natural</strong> for subtle colors or <strong>Detailed</strong> to
              bring out faint stars and dark lanes of dust in the Milky Way.
            </p>
            <p>
              Turn off <strong>Milky Way</strong> to hide the glow of distant stars, or
              <strong>Planets</strong> to hide Mercury, Venus, Mars, Jupiter and Saturn.
              <strong>Twinkling</strong> starts off if your device requests reduced motion.
            </p>
            <p>
              These choices last until you reload and leave meteor brightness, observer thresholds
              and sighting counts unchanged. <strong>View the Milky Way</strong> turns the glow on
              just for that example.
            </p>
            <p>
              The sky opens while the detailed Milky Way loads. If you see
              <strong>Illustrative Milky Way</strong>, the map is unavailable. Choose
              <strong>Retry</strong> to load it again at the current time and direction.
            </p>
            <p v-if="!inspection.inspecting">
              Open <strong>Astronomical details</strong> in the date panel for planet positions
              above the horizon. Terrain, moonlight, city lights and twilight can still hide them.
            </p>
            <h3>The Moon</h3>
            <p>
              Expand <strong>Moon details</strong> in the conditions panel for phase, angular
              diameter and distance. When the Moon is above the horizon, select its altitude to
              center it. The sky continues to move during playback.
            </p>
            <p v-if="!inspection.inspecting">
              Pause, then pinch, scroll or use the FOV slider to narrow the field to 2°. Use
              <strong>Reset view</strong> for the default framing. {{ resetDescription }}
            </p>
            <p v-if="!inspection.inspecting">
              Try <strong>Moonlit Geminids</strong> in Explore. After about eight seconds, turn
              <strong>Moonlight</strong> off and choose <strong>Watch again</strong>. Compare the
              same meteor against the darker sky. Moonlight affects detection estimates, while the
              meteor’s brightness stays the same.
            </p>
            <h3>Change the landscape</h3>
            <p>
              In the same panel, switch <strong>Landscape</strong> to compare the same sky above
              different terrain. The landscapes are illustrative and independent of your location
              and sky brightness. Open <strong>Landscape details</strong> to turn the camera using
              the horizon profile.
            </p>
            <p>
              In <strong>Open Prairie</strong>, enable <strong>Grass motion</strong> under Landscape
              details. Aim toward the horizon at 1× and watch the nearest grass. It stays still when
              your device requests reduced motion or playback reaches 30×. Pausing and rewinding
              also hold and rewind the breeze.
            </p>
            <p>
              For either landscape, choose <strong>Landscape quality</strong> under Landscape
              details. Auto picks a size for your display. Compact (4K) uses less memory. High (8K)
              shows finer detail and falls back to Compact if your device cannot display it. Both
              sizes use the same terrain for visibility calculations. Your preference lasts until
              you reload.
            </p>
            <p v-if="inspection.inspecting">
              Terrain can hide part or all of a flight. Your selected meteor stays available. Both
              comparison slots share the landscape. Restoring a saved experiment uses your current
              landscape.
            </p>
          </template>
          <h3>Interruptions and saved work</h3>
          <p>
            Switching tabs or losing graphics pauses the sky. Playback resumes when the view returns
            if it was running. Retry an interrupted calculation to keep your current session.
          </p>
          <p>
            If Flight, Train or Recovery cannot open, retry or return to the previous view. A failed
            guided launch can take you back to the observation you left. Reloading discards all
            edits and the saved experiment.
          </p>
          <p v-if="inspection.inspecting">
            An unapplied Thermal change leaves the last result labeled. Retry or choose
            <strong>Revert settings</strong> before replaying it. For an invalid number, correct the
            draft and press Enter or press Escape to restore the last applied value.
          </p>
          <p v-if="map">
            <strong>Restore last experiment</strong> recalls one edited meteor.
            <strong>Reset entire experiment</strong> clears that meteor’s physics, color, both
            appearance slots, Train and Recovery. A saved experiment on a different meteor stays
            available.
          </p>
          <p>Tap the sky or press Escape to restore hidden controls.</p>
          <p>
            Escape dismisses one layer at a time. In a phone editor, Escape folds the panel, then
            closes it on a second press. Use the labeled back button to leave the workspace
            directly.
          </p>
          <p>
            Pinch the sky or Flight graph to zoom it. To magnify the page, pinch elsewhere or hold
            Ctrl or Command while scrolling.
          </p>
        </template>
        <template v-else-if="tab === tabs[1]">
          <label class="preference">
            <input type="checkbox" v-model="shortcuts" aria-describedby="shortcut-description" />
            Single-key shortcuts
          </label>
          <p id="shortcut-description">
            Turn off letter, number and symbol shortcuts for this session. Reloading restores them.
          </p>
          <dl>
            <template v-if="shortcuts">
              <template v-if="inspection.recoveryMode">
                <dt>{{ actions.flight.label }} / {{ actions.return.label }}</dt>
                <dd>O / I</dd>
                <dt>Compare observer slots</dt>
                <dd>B</dd>
                <dt>
                  Step
                  {{
                    inspection.recoveryStepMs === 10
                      ? '10 ms'
                      : inspection.recoveryStepMs / 1000 + ' s'
                  }}
                </dt>
                <dd>J / L</dd>
                <dt>Step 10 ms or 10 s</dt>
                <dd>Alt or Shift + J / L</dd>
                <dt>Center gaze / emission peak</dt>
                <dd>R / P</dd>
              </template>
              <template v-else-if="inspection.trainMode">
                <dt>Back to flight</dt>
                <dd>D</dd>
                <dt>{{ actions.return.label }}</dt>
                <dd>I</dd>
                <dt>Step {{ inspection.trainStepMs / 1000 }} s</dt>
                <dd>J / L</dd>
                <dt>Step 1 s or 1 min</dt>
                <dd>Alt or Shift + J / L</dd>
                <dt>Fit train / emission peak</dt>
                <dd>R / P</dd>
              </template>
              <template v-else-if="inspection.inspecting">
                <dt>Empirical / Classical / Thermal / Experiment</dt>
                <dd>1 / 2 / 3 / 4</dd>
                <dt>Zoom a focused Flight graph</dt>
                <dd>+ / −</dd>
                <dt>Compare / Jump to emission peak</dt>
                <dd>C / P</dd>
                <dt>Step {{ inspection.flightStep }} ms</dt>
                <dd>J / L</dd>
                <dt>Step 1 or 100 ms</dt>
                <dd>Alt or Shift + J / L</dd>
                <dt>{{ actions.return.label }}</dt>
                <dd>I</dd>
                <dt>Frame flight</dt>
                <dd>R</dd>
                <dt>Inspect emission and color</dt>
                <dd>E</dd>
                <dt>Appearance / switch A and B</dt>
                <dd>A / B</dd>
                <dt>Study recovery</dt>
                <dd>O</dd>
                <dt>Persistent train</dt>
                <dd>D</dd>
              </template>
              <template v-else>
                <dt>Observation settings</dt>
                <dd>M</dd>
                <template v-if="map">
                  <dt>Find in sky</dt>
                  <dd>N</dd>
                  <dt>Entry markers</dt>
                  <dd>G</dd>
                  <dt>{{ shower.singular }} flights</dt>
                  <dd>V</dd>
                  <dt>Inspect last meteor in view</dt>
                  <dd>I</dd>
                </template>
                <dt>Reset view</dt>
                <dd>R</dd>
                <dt>Back or forward 10 s</dt>
                <dd>J / L</dd>
              </template>
              <template v-if="map && !inspection.recoveryMode"
                ><dt>Flight paths</dt>
                <dd>T</dd></template
              >
              <dt>Hide or show controls</dt>
              <dd>H</dd>
              <template v-if="supportsFullscreen"
                ><dt>Fullscreen</dt>
                <dd>F</dd></template
              >
            </template>
            <dt>Dismiss the current layer or go back</dt>
            <dd>Escape</dd>
            <dt>Look around</dt>
            <dd>Drag or arrow keys</dd>
            <dt>Zoom</dt>
            <dd>Scroll or pinch<span v-if="shortcuts">, − / +</span></dd>
            <dt>Play or pause</dt>
            <dd>Space</dd>
          </dl>
        </template>
        <template v-else>
          <p>
            Empirical uses light curves calibrated for each shower. The two numerical models are
            experimental. Classical models mass loss. Thermal models heating and evaporation, with
            optional breakup and erosion.
          </p>
          <p v-if="map">
            Activity compares the stream’s current flux to its annual peak. The zenithal hourly rate
            (ZHR) describes ideal observing conditions. Your sky brightness, radiant height and
            field of view affect how many meteors you can see.
          </p>
          <p v-if="map && shower.id === 'PER'">
            The Perseid spectral reference starts neutral. The reference material uses a bulk
            density of 2,000 kg/m³ for controlled comparisons. Individual particles may be much more
            porous.
          </p>
          <p>
            <strong>Enhanced</strong> · {{ enhancementDetail }} Clipping and display-white readings
            can change. Observer recovery is an illustrative estimate for one event.
          </p>
          <dl class="terms">
            <template v-for="[name, definition] in terms" :key="name"
              ><dt>{{ name }}</dt>
              <dd>{{ definition }}</dd></template
            >
          </dl>
          <a :href="guide" download>Download this view’s guide (.md)</a>
          <div class="credits" role="region" aria-labelledby="credits-title">
            <h3 id="credits-title">Credits and licenses</h3>
            <div class="license-links">
              <a
                v-for="[label, path] in licenseTexts"
                :key="path"
                :href="base + path"
                target="_blank"
                rel="noopener noreferrer"
                aria-description="Opens in a new tab"
                >{{ label }}</a
              >
            </div>
            <p class="credit">
              Constellation lines adapted from
              <a
                href="https://github.com/Stellarium/stellarium/tree/b9c6058dcf7d28cf076b70e28a51a0cc9d7bb954/skycultures/modern"
                target="_blank"
                rel="noopener noreferrer"
                >Stellarium Modern</a
              >. Stars and names adapted from
              <a
                href="https://www.astronexus.com/projects/hyg"
                target="_blank"
                rel="noopener noreferrer"
                >HYG v4.1 by David Nash</a
              >
              ·
              <a
                href="https://creativecommons.org/licenses/by-sa/4.0/"
                target="_blank"
                rel="noopener noreferrer"
                >CC BY-SA 4.0</a
              >
            </p>
            <p class="credit">
              Milky Way adapted from
              <a href="https://svs.gsfc.nasa.gov/4851/" target="_blank" rel="noopener noreferrer"
                >Deep Star Maps 2020</a
              >
              by Ernie Wright, NASA/Goddard Space Flight Center Scientific Visualization Studio.
              Gaia DR2 data from ESA/Gaia/DPAC.
            </p>
            <p class="credit">
              Lunar surface from the
              <a href="https://svs.gsfc.nasa.gov/4720/" target="_blank" rel="noopener noreferrer"
                >CGI Moon Kit</a
              >, NASA’s Scientific Visualization Studio, Ernie Wright and the LRO camera and
              altimeter teams.
            </p>
            <p class="credit">
              Meteor colors use the
              <a
                href="https://doi.org/10.25039/CIE.DS.xvudnb9b"
                target="_blank"
                rel="noopener noreferrer"
                >CIE 1931 standard observer</a
              >, sampled from 380 to 780 nm via Colour 0.4.7. The data subset is licensed under CC
              BY-SA 4.0.
            </p>
          </div>
        </template>
      </div>
    </section>
  </dialog>
</template>
<style scoped>
dialog {
  width: min(520px, 94vw);
  max-height: 92dvh;
  overflow: hidden;
}
section {
  display: flex;
  flex-direction: column;
  max-height: inherit;
}
.ui-segments {
  flex: none;
}
.content {
  margin-top: var(--space-4);
  overflow: auto;
  overscroll-behavior: contain;
  padding: 0 var(--space-1) var(--space-2);
  scrollbar-width: thin;
}
h3 {
  margin: 0 0 var(--space-2);
  font-size: var(--size-section);
  color: var(--text);
}
.content strong,
a {
  color: var(--mint);
}
dl {
  grid-template-columns: 1fr auto;
  margin: 0;
  gap: var(--space-3);
}
.summary-head,
.preference {
  display: flex;
  align-items: center;
  gap: var(--space-2);
}
.summary-head {
  justify-content: space-between;
}
.summary-head h3 {
  margin-bottom: 0;
}
.snapshot {
  grid-template-columns: minmax(0, 2fr) minmax(0, 3fr);
  border-bottom: 1px solid var(--line);
  gap: var(--space-2);
  padding: var(--space-3) 0 var(--space-4);
  margin-bottom: var(--space-4);
}
.snapshot dd {
  color: var(--mint);
  overflow-wrap: anywhere;
  user-select: text;
}
.preference {
  min-height: var(--target);
  cursor: pointer;
  font-weight: 550;
}
.preference input {
  margin: 0;
  width: 20px;
  height: 20px;
  accent-color: var(--action);
}
#shortcut-description {
  padding-bottom: var(--space-4);
}
@media (pointer: coarse) {
  .summary-head button,
  .ui-segments button,
  .close {
    min-height: var(--target);
  }
}
.terms {
  margin-block: var(--space-4);
  display: block;
}
.terms dt {
  font-weight: 550;
  margin-top: var(--space-3);
}
.terms dd {
  text-align: left;
  color: var(--secondary);
  line-height: 1.4;
}
@media (max-width: 425px) {
  .ui-segments button {
    font-size: var(--size-note);
    padding-inline: 2px;
  }
  dl {
    font-size: var(--size-note);
    gap: var(--space-2);
  }
}
.credits {
  margin-top: var(--space-5);
  padding-top: var(--space-4);
  border-top: 1px solid var(--line);
}
.license-links {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 142px), 1fr));
  gap: var(--space-1) var(--space-3);
}
.license-links a {
  display: flex;
  align-items: center;
  min-height: var(--control-height);
  font-size: var(--size-note);
  text-underline-offset: 3px;
}
@media (pointer: coarse) {
  .license-links a {
    min-height: var(--target);
  }
}
.credit {
  margin-top: 14px;
  font-size: var(--size-note);
}
.credit a {
  color: inherit;
}
</style>
