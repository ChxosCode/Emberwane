<script setup lang="ts">
import { magnitudeGuide } from '../observer/flightReadings'
import { enhancementDetail } from '../observer/measurements'
import { useShower } from '../observer/shower'
import { computed, nextTick, ref, shallowRef, useTemplateRef, watch } from 'vue'
import { useShortcuts } from '../observer/shortcuts'
import type { ViewSnapshot } from '../observer/readingSummary'
import CurrentView from './CurrentView.vue'
import PanelClose from './PanelClose.vue'
import type { FlightInspection } from '../observer/useFlightInspection'
import type { ExampleId } from '../observer/examples'
import type { Destinations } from '../observer/navigation'
import GuideDownloads from './GuideDownloads.vue'
import HelpStart from './HelpStart.vue'
import HelpShortcuts from './HelpShortcuts.vue'
import type { VisitorGuide } from '../observer/visitorGuides'

const { inspection, map, example, currentView } = defineProps<{
  currentView: () => ViewSnapshot
  inspection: FlightInspection
  map: boolean
  playing: boolean
  example: ExampleId | null
  featured: boolean
  actions: Destinations
  resetDescription: string
}>()
const shower = useShower()
const shortcuts = useShortcuts()
const snapshot = shallowRef<ViewSnapshot | null>(null)
const disclosure = useTemplateRef('disclosure')
const opened = ref(false)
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
const guide = computed<VisitorGuide['name']>(() =>
  inspection.recoveryMode
    ? 'Recovery'
    : inspection.trainMode
      ? 'Train'
      : inspection.inspecting
        ? 'Flight'
        : 'Observation',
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
watch(tab, (value) => {
  if (value !== tabs[0]) snapshot.value = null
})

function show(direct = false) {
  snapshot.value = direct ? currentView() : null
  tab.value = tabs[0]
  opened.value = true
  dialog.value?.showModal()
  if (direct)
    void nextTick(() => {
      disclosure.value?.focus({ preventScroll: true })
      disclosure.value?.scrollIntoView({ block: 'start' })
    })
}
function close() {
  opened.value = false
  dialog.value?.close()
}
defineExpose({ show })
</script>
<template>
  <dialog
    ref="dialog"
    aria-labelledby="help-title"
    @click.self="close"
    @cancel="opened = false"
    @close="!dialog?.open && (opened = false)"
  >
    <section>
      <PanelClose class="close" label="Close help" @click="close" />
      <div class="title">
        <h2 id="help-title">Help</h2>
        <span class="play-state" :class="{ playing }">{{
          playing ? 'Help leaves playback on' : 'Playback paused'
        }}</span>
      </div>
      <div class="ui-segments" role="group" aria-label="Help sections">
        <button v-for="item in tabs" :key="item" :aria-pressed="tab === item" @click="tab = item">
          {{ item }}
        </button>
      </div>
      <div
        class="content ui-scroll"
        :key="tab"
        v-if="opened"
        tabindex="0"
        role="region"
        :aria-label="tab"
      >
        <template v-if="tab === tabs[0]">
          <HelpStart
            :inspection="inspection"
            :map="map"
            :featured="featured"
            :example="example"
            :actions="actions"
          />
          <GuideDownloads :current="guide" />
          <details :open="!!snapshot">
            <summary ref="disclosure" @click.prevent="snapshot = snapshot ? null : currentView()">
              <span id="current-view">Current view</span>
              <kbd v-if="shortcuts" aria-hidden="true">S</kbd>
            </summary>
            <CurrentView v-if="snapshot" :snapshot="snapshot" @refresh="snapshot = currentView()" />
          </details>
          <details>
            <summary>Camera and keyboard navigation</summary>
            <p>
              Choose <strong>Camera</strong> in the toolbar or <strong>More → Camera</strong> on a
              small screen. Use the buttons or enter azimuth, altitude and field of view in degrees.
              The sky holds still while Camera is open and resumes at the same speed if it was
              playing.
            </p>
            <p>
              Enter or leave a field to apply a value. Escape restores an unfinished edit first.
              Turning releases Follow. Zooming preserves Follow. The camera moves independently of
              the reference field and the simulated gaze in Recovery.
            </p>
            <p v-if="map">
              Focus a timeline and press Enter or Space to inspect the tick nearest the time cursor.
              Local entries use crossing times. All sky shows emission peaks and opens the selected
              meteor at best contrast. Choose a time from the list to inspect an exact event.
            </p>
            <p v-if="inspection.inspecting && !inspection.recoveryMode && !inspection.trainMode">
              Choose <strong>Zoom</strong> on the Flight graph to adjust the time span around the
              cursor. Full restores the whole flight. Done or Escape closes the controls. If you
              changed the span, press Play when you are ready to resume.
            </p>
            <p>
              With controls hidden, press Tab to reveal <strong>Show controls</strong>. Press Enter
              or Space to restore the interface. You can also tap the sky or press Escape.
            </p>
          </details>
          <details v-if="inspection.inspecting">
            <summary>Return to the sky</summary>
            <p v-if="inspection.trainMode || inspection.recoveryMode">
              <strong>{{ actions.flight.label }}</strong> · {{ actions.flight.detail }}
            </p>
            <p>
              <strong>{{ actions.return.label }}</strong> · {{ actions.return.detail }}
            </p>
            <p>
              <strong>{{ actions.continue.label }}</strong> · {{ actions.continue.detail }}
            </p>
            <p v-if="example">
              <strong>{{ actions.leave.label }}</strong> restores {{ actions.leave.detail }}.
            </p>
            <p>
              Find additional choices under <strong>Other exits</strong> or <strong>More</strong>.
            </p>
          </details>
          <details v-if="inspection.recoveryMode">
            <summary>Gaze, sensitivity and target stars</summary>
            <p>
              Open <strong>Gaze → Use camera</strong> to set the simulated gaze for this flight.
              <strong>Center gaze</strong> points the camera where the sliders indicate. While the
              study updates, the reticle and readings still reflect the last calculation.
            </p>
            <p>
              Times are relative to flight end. A target can return above its visibility threshold
              before the simulated sensitivity loss falls to 0.05 mag.
            </p>
            <p>
              <strong>Reset study</strong> restores the original comparison at the emission peak.
              Use <strong>Reset observer</strong> for just one slot.
            </p>
          </details>
          <details v-else-if="inspection.trainMode">
            <summary>Read the train graph</summary>
            <p>
              The graph shows relative light at the source. <strong>Data</strong> accounts for
              distance, extinction and terrain. Above 1× only the selected meteor plays against the
              moving sky.
            </p>
            <p>
              <strong>End experiment</strong> discards train settings. Use
              <strong>Back to flight</strong> to keep them.
            </p>
          </details>
          <details v-else-if="inspection.inspecting">
            <summary>Explore this flight</summary>
            <p>
              Start with <strong>Watch</strong> for readings and nearby entries. Choose
              <strong>Models</strong> to compare predictions or <strong>Experiment</strong> to try a
              change privately. <strong>Tools</strong> opens detailed readings, emission,
              appearance, illumination and the studies after flight.
            </p>
            <p>
              <strong>Fold</strong> keeps your draft and leaves the graph usable.
              <strong>Graph</strong> shows or hides the chart. Expanding the timeline lifts it out
              of the editor until you restore its size. Choose <strong>Keep detached</strong> or
              <strong>Detach</strong> to keep it separate. <strong>Attach</strong> brings it back.
            </p>
            <p>
              Use <strong>Chart readings</strong> to read values at the cursor. Choose a model to
              keep the instant or <strong>Emission peak</strong> to jump to maximum emitted light.
            </p>
            <p>
              In <strong>Tools → Overview → Observation</strong>, Received peak finds the brightest
              light at the site. Best contrast accounts for the sky behind the meteor. The fixed
              field chance determines the simulated result.
            </p>
            <p>
              Choose <strong>Tools → Overview → Show radiant relationship</strong> to trace the
              flight backward. Its direction can differ from the shower mean.
              <strong>Return to flight</strong> restores the camera and cursor.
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
          </details>
          <template v-else>
            <details v-if="map">
              <summary>Find and replay meteors</summary>
              <p v-if="featured">
                <template v-if="example === 'watchPerseids'"
                  >Look high in the south toward Pegasus.</template
                >
                <template v-else-if="example === 'moonlit'">Look below the Moon.</template>
                <template v-else>Watch near the center for the opening Geminid.</template>
                <strong>Watch again</strong> restores the view and plays at 1× from three seconds
                before the streak begins.
              </p>
              <p>
                <strong>Rewind 10 seconds</strong> keeps your camera direction.
                <strong>Last meteor</strong> uses the most recent qualifying event in your view,
                which can differ from the featured meteor.
              </p>
              <p>
                With flights on, open <strong>{{ shower.name }} activity</strong> beside playback.
                Choose <strong>Local entries → Find a meteor</strong> or
                <strong>All sky → Sighting</strong> for the next reference sighting. In Classical
                and Thermal, pause or slow to 1× to see flights.
              </p>
              <p>
                Local entries use crossings at 120 km altitude within 150 km of your site. All sky
                groups flights by emission peak. Expected detections add the chances within the
                fixed reference field. Simulated detections count one observer’s reports.
              </p>
              <p>
                The simulation seed determines which meteors occur. The observer seed determines
                which flights the reference observer reports. Moving the camera changes neither.
              </p>
            </details>
            <details>
              <summary>Visit another shower or configure a sky</summary>
              <p>
                Explore holds the clock. Choose <strong>Watch Geminids</strong> for December or
                <strong>Watch Perseids</strong> for August. Choose <strong>Leave example</strong> to
                return.
              </p>
              <p v-if="example">Your previous sky · {{ actions.leave.detail }}</p>
              <p>
                <strong>Explore → Custom observation</strong> opens
                <strong>Observation settings</strong>, just like selecting the sky name at the top
                left. Changing <strong>Meteor shower</strong> keeps your location, date and time.
                <strong>Use peak date</strong> changes only the UTC date in your selected year.
                <strong>Use Chicago preset</strong> replaces the site and sets the shower’s 2026
                preset date at 08:00 UTC.
              </p>
              <p>
                Activity compares the incoming stream with its peak. Check the viewing conditions
                and enable flights to see streaks. You can still choose an inactive date. On short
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
              <p v-if="!inspection.inspecting && map">
                In Explore, choose <strong>Explore the night sky</strong> for a winter sky without
                meteors, <strong>View the Milky Way</strong> for the Galactic center from Chile or
                <strong>Fictional demo</strong> for the original synthetic sky.
              </p>
              <p v-if="!inspection.inspecting">
                Under <strong>Explore → Compare</strong>, try <strong>Inspect a split</strong> and
                <strong>Inspect grain lag</strong>. Switch from A to B in each view to see which
                streak remains when the shutter tracks the meteor.
              </p>
            </details>
            <details v-if="map">
              <summary>Find and shape an aurora</summary>
              <p>
                Open <strong>Explore → Aurora</strong> or choose
                <strong>Sky → Atmosphere → Aurora</strong>. Turn it on and choose
                <strong>Find aurora</strong> to face the brightest visible band. Adjustments take
                effect as the sky plays.
              </p>
              <p>
                The auroral oval uses approximate magnetic coordinates and simulated activity. If
                it’s out of sight, raise <strong>Simulated Kp</strong> or choose
                <strong>Place here</strong> for a creative display. Creative curtains stay at their
                anchor until you move them in <strong>Placement details</strong>. A shared file
                includes the anchor even with the display off.
              </p>
              <p>
                Try <strong>Movement</strong> at 0% to freeze the curtains. Change the aurora seed
                and replay the same meteor against a different background.
              </p>
            </details>
            <details v-if="map">
              <summary>Browse the current sky</summary>
              <p>
                Open <strong>Sky</strong> for highlights. Browse by subject to reach controls even
                when a layer is off. <strong>View all</strong> shows the working sky. Browsing
                leaves playback and the camera alone.
              </p>
              <p>
                Choose an authored meteor by name or marker. Its entry time stays fixed while the
                cursor follows playback. Times count from the opening, or from the observation start
                if no opening is set. Choose <strong>Watch</strong> for a replay or
                <strong>Inspect</strong> for Flight.
              </p>
              <p>
                Use <strong>Scenario</strong> to preview the opening. It holds playback until you
                return. Fold a live editor with the minus button and select its name to resume
                editing.
              </p>
            </details>
            <details v-if="map">
              <summary>Find stars and constellations</summary>
              <p>
                Choose <strong>Find</strong
                ><template v-if="shortcuts"> or press <strong>N</strong></template
                >. Search by name, designation or HIP number. Arrow keys browse results. Enter
                identifies an object. Tab reaches Center or Frame.
              </p>
              <p>
                Find also lists controls, authored meteors and guided examples. Use
                <strong>Visit example</strong> to start a visit.
                <strong>Back to results</strong> restores your search.
              </p>
              <p>
                Center turns once at the current zoom. Frame fits a constellation.
                <strong>Back to view</strong> restores the last settled direction and zoom without
                moving the clock. If you interrupt the return by dragging or zooming, choose
                <strong>Back to view</strong> again to finish it.
              </p>
              <p>
                Tap a visible object to identify it. Meteors take priority. Use
                <strong>Sky → Stars &amp; planets → Sky guides → Identify</strong> to pick a star
                behind a flight, or aim with the arrow keys and choose
                <strong>Identify center</strong>.
              </p>
              <p>
                <strong>Show shower guide</strong> highlights the {{ shower.singular }} radiant and
                nearby landmarks. Hide controls to clear all annotations.
              </p>
              <p v-if="shower.id === 'PER'">
                Look for Mirfak and Miram in Perseus. The radiant moves with the season and can
                cross into Cassiopeia or Camelopardalis.
              </p>
            </details>
          </template>
          <template v-if="map">
            <details>
              <summary>Sky appearance and the Moon</summary>
              <p>
                <template v-if="inspection.inspecting"
                  >Open <strong>Observing conditions</strong>.</template
                >
                <template v-else>Open <strong>Sky → Atmosphere → Sky conditions</strong>.</template>
                Choose <strong>Natural</strong> for subtle colors or <strong>Detailed</strong> to
                bring out faint stars and dark lanes of dust in the Milky Way.
              </p>
              <p>
                Turn off <strong>Milky Way</strong> to hide the glow of distant stars, or
                <strong>Planets</strong> to hide Mercury, Venus, Mars, Jupiter and Saturn.
                <strong>Twinkling</strong> starts off if your device requests reduced motion.
              </p>
              <p>
                Saved scenarios keep these choices. Meteor brightness, observer thresholds and
                sighting counts stay unchanged. <strong>View the Milky Way</strong> turns the glow
                on just for that example.
              </p>
              <p>
                The sky opens while the detailed Milky Way loads. If you see
                <strong>Illustrative Milky Way</strong>, the map is unavailable. Choose
                <strong>Retry</strong> to load it again at the current time and direction.
              </p>
              <p v-if="!inspection.inspecting">
                Open <strong>Sky → Observation → Astronomical details</strong> for planet positions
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
            </details>
            <details>
              <summary>Change the landscape</summary>
              <p>
                In
                <strong>{{
                  inspection.inspecting ? 'Observing conditions' : 'Sky conditions'
                }}</strong>, switch <strong>Landscape</strong> to compare the same sky above
                different terrain. The landscapes are illustrative and independent of your location
                and sky brightness. Open <strong>Landscape details</strong> to turn the camera using
                the horizon profile.
              </p>
              <p>
                In <strong>Open Prairie</strong>, enable <strong>Grass motion</strong> under
                Landscape details. Aim toward the horizon at 1× and watch the nearest grass. It
                stays still when your device requests reduced motion or playback reaches 30×.
                Pausing and rewinding also hold and rewind the breeze.
              </p>
              <p>
                For either landscape, choose <strong>Landscape quality</strong> under Landscape
                details. Auto picks a size for your display. Compact (4K) uses less memory. High
                (8K) shows finer detail and falls back to Compact if your device cannot display it.
                Both sizes use the same terrain for visibility calculations. Your preference lasts
                until you reload.
              </p>
              <p v-if="inspection.inspecting">
                Terrain can hide part or all of a flight. Your selected meteor stays available. Both
                comparison slots share the landscape. Restoring a saved experiment uses your current
                landscape.
              </p>
            </details>
          </template>
          <details v-if="map">
            <summary>Apply a meteor to the sky</summary>
            <p>
              Inspect a meteor, open Experiment and adjust a value. When the trial is ready, choose
              <strong>Apply to sky</strong>. Replace the original or keep both events. A separate
              meteor starts five seconds later by default.
            </p>
            <p>
              <strong>Watch in sky</strong> frames the applied meteor at 1×. Use
              <strong>Explore → Authored meteors</strong> to find it again, even if it is dark.
              Local entries and All sky include applied meteors. Square marks identify them. The
              mass filter and simulation seed affect generated meteors only. Expand
              <strong>Detection breakdown</strong> in All sky to compare both sources. The reference
              observer scores overlapping events separately even when they look like one.
            </p>
            <p>
              Bright authored meteors light the sky and landscape, even behind you. Pause or play at
              1× or slower. Turn off <strong>Environmental flashes</strong> in Sky → Meteors →
              Display to keep the meteor image alone. This choice lasts until reload. Enhanced
              affects the meteor image only. Flight studies the selected meteor's light separately.
            </p>
            <p>
              Choose <strong>Edit</strong> to schedule atmospheric entry at a fixed UTC or an offset
              from the scenario start. First light and peak brightness follow from the flight.
              <strong>Location</strong> moves the entry above the observer, by compass bearing and
              distance, or to specific coordinates. It stays there when you change sites.
            </p>
            <p>
              <strong>More → Duplicate</strong> creates an independent copy five seconds later by
              default. Adjust its timing and location before adding it. Coincident meteors can
              appear as one brighter event.
            </p>
            <p>
              Choose <strong>Update meteor</strong> to apply later edits. Reset returns to the
              applied version. Restore original removes a replacement. Undo is available for the
              most recent change in this visit.
            </p>
            <p>
              <strong>More → Rename</strong> gives the meteor a public name of up to 48 characters.
              Clear it to restore the automatic label. Choose Details to check its original and
              relocated entry coordinates. Save the sky separately to include these changes in a
              file.
            </p>
          </details>
          <details v-if="map && !inspection.inspecting">
            <summary>Compose a scenario and preview its opening</summary>
            <p>
              Switch tools on the rail to keep unfinished settings, timing and opening edits in this
              visit. Close the workspace to return to the sky. On the Linked Strip choose
              <strong>Attach</strong> or <strong>Detach</strong> to move the timeline and use the
              chart button to hide it. Folding the editor keeps the strip available.
            </p>
            <p>
              Choose <strong>Explore → Winter’s Last Light</strong> to watch three authored Geminids
              over Mountain Valley, or start with your own sky. Open
              <strong>Explore → Scenario</strong> or <strong>More → Scenario</strong>. The live
              observation waits here.
            </p>
            <p>
              Choose <strong>Edit opening</strong> for a fixed UTC or signed seconds from the
              observation start. Set the camera, vertical field of view, speed and autoplay.
              <strong>Frame for opening</strong> starts three seconds before first light at 1×. Use
              <strong>Time</strong> for the start rule and playback, <strong>Camera</strong> for the
              view and <strong>Meteor</strong> to change that lead.
            </p>
            <p>
              The Linked Strip connects each thumbnail to atmospheric entry. Select one in Scenario
              to review the meteor. In Preview, selecting it seeks its brightest received instant if
              available. Framing estimates describe the luminous path. Off-camera flashes can still
              light the ground. Playback above 1× hides authored flights.
            </p>
            <p>
              Drag the preview or focus it and use arrows, plus and minus.
              <strong>Use preview camera</strong> copies your rehearsal framing.
              <strong>Copy live camera</strong> copies the held observation instead.
              <strong>Apply opening</strong> updates your working sky. Save separately.
              <strong>Replay opening</strong> keeps your edits and plays from the chosen time. Reset
              view moves the camera alone.
            </p>
          </details>
          <details v-if="map">
            <summary>Save a sky and open it again</summary>
            <p v-if="inspection.inspecting">
              Choose <strong>Save underlying sky</strong> in the toolbar or More. This saves the
              observation that Back to observation would restore. Unapplied trials, Train and
              Recovery settings stay separate from the saved sky. Return to observation before
              opening another sky.
            </p>
            <p v-else>
              Rewind before a meteor you want to see again. Choose
              <strong>Explore → Save current sky</strong>, check the time and name, then save. New
              skies default to paused at the captured time and view. An applied opening or imported
              scenario can specify autoplay. Saving an example keeps your way back.
            </p>
            <p>
              Choose <strong>Explore → My scenarios</strong> to open or manage skies.
              <strong>Save changes</strong> keeps the original opening unless you applied a new one.
              <strong>Save a copy</strong>
              creates a variation and can use your current time and view. Duplicate copies the saved
              version.
            </p>
            <p>
              In <strong>My scenarios</strong>, choose
              <strong>More actions → Export saved sky</strong>. Review the title and exact location
              before choosing <strong>Download file</strong>. Saved meteors include their names,
              applied settings and original sources. Even after changing sites, their positions can
              reveal an earlier location. Private trials, studies and unsaved changes stay here.
            </p>
            <p>
              <strong>Share scenario</strong> uses the saved version. Choose another site and
              <strong>Preview shared sky</strong> to check visibility. <strong>Use in file</strong>
              keeps that camera for the download only. A creative aurora can include exact
              coordinates even while off. You can exclude its inactive settings from the copy.
            </p>
            <p>
              To try a shared sky, choose <strong>Open scenario file</strong>, review its opening
              and select <strong>Open sky</strong>. This replaces the observation. Choose
              <strong>Explore → Save a copy</strong> to keep a local version.
            </p>
            <p>
              <strong>Open</strong> starts at the saved opening. <strong>Resume</strong> returns to
              your last autosave, paused. It can reopen Flight, Train or Recovery on a different
              version of the sky. Choose <strong>Save a copy</strong> to keep both versions.
            </p>
            <p>
              Reloading starts a fresh sky. Choose <strong>Explore → Resume work</strong> or find
              your autosave in <strong>My scenarios</strong>, including under
              <strong>Unnamed sky</strong>. The autosave time is local. Sky times use UTC. Reopen
              Observation settings to see an unfinished form.
            </p>
            <p>
              An autosave can include your observation location, study settings and unfinished
              fields. This browser stores one per named sky and one for unnamed work on this site.
              Clearing site data or ending a private browsing session can remove them.
            </p>
            <p>
              <strong>Discard work</strong> removes the autosave alone. Deleting a scenario also
              removes its work.
            </p>
          </details>
          <details v-if="map">
            <summary>When autosave stops</summary>
            <p>
              Keep this tab open. If storage is full, free space without clearing this site's data.
              For a temporary problem, choose <strong>Retry autosave</strong> or
              <strong>Retry storage</strong> when access returns.
            </p>
            <p>
              If another tab saved a different version, choose <strong>Review work</strong> or
              <strong>Explore → Resolve conflict</strong>. Save your edits as a separate copy to
              keep both.
            </p>
            <p>
              For an unavailable autosave, choose
              <strong>Explore → My scenarios → Review work</strong> beside its sky, including
              <strong>Unnamed sky</strong>. Choose <strong>Keep work</strong>
              if you may need it later. You can still open or export a compatible saved sky. An
              exported file cannot recover private studies or drafts.
            </p>
            <p>
              To free that one slot permanently, choose
              <strong>Discard unavailable autosave</strong> and confirm
              <strong>Discard autosave</strong>. The current sky stays open. Make a new edit to
              start autosaving again.
            </p>
          </details>
          <details v-if="map">
            <summary>Protect and restore experiments</summary>
            <p>
              This tab keeps one previous edited meteor per observation. Saving a scenario preserves
              the underlying sky.
            </p>
            <p>
              Open the shower’s Activity panel or the Flight experiment editor and choose
              <strong>Restore last experiment</strong>. If the panel is hidden, turn flights on in
              <strong>Sky → Meteors</strong>. Check Current view for the retained meteor.
            </p>
            <p>
              Restoring while editing another meteor swaps the two. A regular departure can replace
              the retained experiment after confirmation. An example holds your original observation
              separately.
            </p>
            <p>
              <strong>Reset entire experiment</strong> clears this meteor’s physics, breakup, color,
              appearance, lighting, Train and Recovery. An experiment retained for another meteor
              stays available.
            </p>
          </details>
          <details>
            <summary>Troubleshooting and controls</summary>
            <p>
              Changing browser tabs pauses playback until you return. If graphics or a calculation
              are interrupted, try <strong>Retry</strong> first. Reloading ends the current editing
              session. My scenarios can reopen saved skies and resume the last successful autosave.
            </p>
            <p v-if="map">
              If a study cannot open, retry or return to the previous view. A failed guided example
              can take you back to the sky you left.
            </p>
            <p v-if="inspection.inspecting">
              An unapplied Thermal change leaves the last result labeled. Retry or choose
              <strong>Revert settings</strong> before replaying it.
            </p>
            <p v-if="map">
              Leave a valid number or press Enter to apply it. Correct an invalid value, choose
              <strong>Restore value</strong> or press Escape to revert.
            </p>
            <p>
              Tap the sky or press Escape to restore hidden controls. Escape dismisses one layer at
              a time. In a phone editor it folds the panel before closing it.
            </p>
            <p>
              Pinch the sky or Flight graph to zoom. Lift both fingers before dragging again.
              Zooming keeps Follow on. Drag the sky to release it. To magnify the page, pinch
              elsewhere or hold Ctrl or Command while scrolling.
            </p>
            <p>
              At high page zoom, close Sky or the activity panel to reveal the camera controls.
              During Flight, find model choices under <strong>Tools → Models</strong>. Open
              <strong>Chart readings</strong> to match each line pattern to its measurement.
            </p>
          </details>
        </template>
        <HelpShortcuts
          v-else-if="tab === tabs[1]"
          :inspection="inspection"
          :map="map"
          :actions="actions"
        />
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
          <p v-if="map">
            <strong>Aurora</strong> adds light to the sky and terrain. Bright bands reduce contrast
            and can lower automatic detection chances without changing the meteor’s received light.
            A manual limit keeps the reference threshold fixed.
            <strong>Color and appearance</strong> changes only the presentation.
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
  --help-limit: min(92dvh, var(--dialog-limit));
  max-height: var(--help-limit);
  overflow: hidden;
  color: var(--text);
}
section {
  display: flex;
  flex-direction: column;
  max-height: calc(var(--help-limit) - 2px);
  padding: var(--space-5);
}
.ui-segments {
  flex: none;
}
.title {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  padding-right: var(--target);
  margin-bottom: var(--space-3);
}
.title h2 {
  margin: 0;
  padding: 0;
}
.play-state {
  color: var(--secondary);
  font-size: var(--size-note);
  display: flex;
  align-items: center;
  gap: 6px;
}
.play-state:before {
  content: '';
  border-radius: 50%;
  width: 6px;
  height: 6px;
  background: var(--muted);
}
.play-state.playing:before {
  background: var(--mint);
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
summary kbd {
  margin-left: auto;
  color: var(--secondary);
  font: 500 var(--size-note) var(--font-mono);
  padding: 2px 6px;
  border: 1px solid var(--line);
  border-radius: var(--radius-control);
}
details {
  border-top: 1px solid var(--line);
}
summary {
  display: flex;
  min-height: var(--target);
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
  font-weight: 500;
  cursor: pointer;
  list-style: none;
}
summary::-webkit-details-marker {
  display: none;
}
summary:after {
  content: '';
  height: 7px;
  width: 7px;
  border: solid var(--muted);
  border-width: 0 1.5px 1.5px 0;
  transform: rotate(45deg) translateY(-2px);
  flex: none;
  margin-right: 5px;
}
details[open] > summary:after {
  transform: rotate(225deg);
}
summary:hover,
details[open] summary {
  color: var(--mint);
}
details[open] {
  padding-bottom: var(--space-3);
}
.content p {
  margin: 0 0 var(--space-2);
}
.content p:last-child {
  margin-bottom: 0;
}
@media (pointer: coarse) {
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
@media (max-width: 425px), (max-height: 490px) {
  section {
    padding: var(--space-4) var(--space-3) var(--space-2);
  }
  .title {
    padding-left: var(--space-1);
  }
  .close {
    top: 3px;
    right: var(--space-2);
  }
  .content {
    margin-top: var(--space-3);
  }
}
@media (max-height: 490px) {
  .title {
    margin-bottom: var(--space-2);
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
