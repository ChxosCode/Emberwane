<script setup lang="ts">
import { magnitudeGuide } from '../observer/flightReadings'
import { enhancementDetail } from '../observer/measurements'
import { useShower } from '../observer/shower'
import { computed, ref } from 'vue'
import { research } from '../exploration/research'
import { useShortcuts } from '../observer/shortcuts'
import type { FlightInspection } from '../observer/useFlightInspection'
import type { ExampleId } from '../observer/examples'
import type { Destinations } from '../observer/navigation'
import GuideDownloads from './GuideDownloads.vue'
import HelpStart from './HelpStart.vue'
import HelpShortcuts from './HelpShortcuts.vue'
import type { VisitorGuide } from '../observer/visitorGuides'

const { inspection, map, example } = defineProps<{
  inspection: FlightInspection
  visible: boolean
  map: boolean
  example: ExampleId | null
  featured: boolean
  outOfSeason: boolean
  actions: Destinations
  resetDescription: string
}>()
const shower = useShower()
const shortcuts = useShortcuts()
const guided = computed(() => map && !research && (!inspection.inspecting || inspection.replayOnly))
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
  guided.value
    ? 'Observation'
    : inspection.recoveryMode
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
const displayedTerms = computed(() =>
  guided.value
    ? terms.filter(([name]) => name !== 'Detection probability' && name !== 'Persistent train')
    : terms,
)
</script>
<template>
  <div class="help-body">
    <div class="ui-segments" role="group" aria-label="Help sections">
      <button v-for="item in tabs" :key="item" :aria-pressed="tab === item" @click="tab = item">
        {{ item }}
      </button>
    </div>
    <div class="content ui-scroll" :key="tab" tabindex="0" role="region" :aria-label="tab">
      <template v-if="tab === tabs[0]">
        <HelpStart
          :inspection="inspection"
          :map="map"
          :featured="featured"
          :out-of-season="outOfSeason"
          :example="example"
          :actions="actions"
        />
        <GuideDownloads :current="guide" v-if="visible" />
        <p v-if="guided">
          The additional Flight, Train and Recovery guides document the earlier research tools.
        </p>
        <details v-if="guided && !inspection.inspecting">
          <summary>Explore this night and visit another sky</summary>
          <p>
            The guide includes the evening and the following morning. Check the date and choose
            <strong>Times</strong> or <strong>Photos</strong> to compare other moments. Photos
            illustrate the subject. The information button explains the view and any visibility
            warnings. Compare <strong>Clearer</strong> and <strong>Original</strong> when offered.
          </p>
          <p>
            Choose <strong>Visit</strong> or the arrow beside a time. A
            <strong>Watch</strong> action plays a transition at the speed shown.
            <strong>Stop</strong> pauses it. At the end, playback continues at 1× and you can replay
            the transition. If a subject is off, the visit bar offers the required switches.
            Enabling them leaves Watch for you to start.
          </p>
          <p>
            In <strong>Year ahead</strong> and <strong>Worldwide</strong>, a photo or date visits
            directly. Look for <strong>Recent 7 nights</strong>,
            <strong>Upcoming 30 nights</strong> and <strong>Highlights</strong> for more choices.
            The arrow beside <strong>Surprise me</strong> can limit visits to your site.
          </p>
          <p>
            Try “dawn” or “Venus” in <strong>Find</strong>. A result beginning with
            <strong>Visit</strong> under <strong>Observing opportunities</strong> takes you straight
            there. In <strong>Sky</strong>, select <strong>Preview</strong> on a suggestion or
            <strong>About</strong> for your current visit.
          </p>
          <p>
            The arrows keep the order you chose at launch. On a local night, Next skips elapsed
            openings. Choose <strong>Browse</strong> to revisit one. Select the book to reopen the
            guide. <strong>Leave visit</strong> restores your original observation after any number
            of stops. Visit history helps vary similar suggestions and clears on reload.
          </p>
        </details>
        <details>
          <summary>Current view and the utility shelf</summary>
          <p>
            Choose <strong>Current view</strong> in the shelf<template v-if="shortcuts">
              or press <strong>S</strong> from the sky</template
            >
            to capture one instant. Expand Observation details for more measurements. Only Refresh
            replaces the reading.
          </p>
          <p>
            Visit Help, Camera or More without losing your reading. On smaller screens close the
            tool to return to the same capture. Camera holds time while you aim. Help leaves
            playback unchanged.
          </p>
        </details>
        <details>
          <summary>Camera and keyboard navigation</summary>
          <p>
            Choose <strong>Camera</strong> in the toolbar or in
            <strong>{{ inspection.inspecting && !guided ? 'More' : 'Viewing utilities' }}</strong>
            on a small screen. Use the buttons or enter azimuth, altitude and field of view in
            degrees. The sky holds still while Camera is open and resumes at the same speed if it
            was playing.
          </p>
          <p>
            Enter or leave a field to apply a value. Escape restores an unfinished edit first.
            Turning releases Follow. Zooming preserves Follow.
            <template v-if="!guided"
              >The camera moves independently of the reference field and the simulated gaze in
              Recovery.</template
            >
          </p>
          <p v-if="map && !guided">
            Focus a timeline and press Enter or Space to inspect the tick nearest the time cursor.
            Local entries use crossing times. All sky shows emission peaks and opens the selected
            meteor at best contrast. Choose a time from the list to inspect an exact event.
          </p>
          <p
            v-if="
              !guided && inspection.inspecting && !inspection.recoveryMode && !inspection.trainMode
            "
          >
            If the graph is hidden, choose <strong>Graph</strong> first. Use
            <strong>Zoom</strong> beside playback or the magnifier on the compact graph.
            <strong>Full</strong> restores the whole flight. Done or Escape closes the controls. If
            you changed the span, press Play when you are ready to resume.
          </p>
          <p>
            With controls hidden, press Tab to reveal <strong>Show controls</strong>. Press Enter or
            Space to restore the interface. You can also tap the sky or press Escape.
          </p>
        </details>
        <details v-if="!guided && inspection.inspecting">
          <summary>Visit the graph and return</summary>
          <p>
            Choose <strong>Graph</strong> to reveal the chart. <strong>Visit graph</strong> is the
            outward arrows beside the curve. Choose the value beside the return button to show or
            hide its control. Flight needs a trial in <strong>Experiment</strong> before Mass can
            change here.
          </p>
          <p>
            <strong>Editor</strong> or <strong>Folded view</strong> returns with the same chart and
            cursor. Each workspace remembers its own adjustment until you reload this tab.
            <strong>Pin to playback</strong> moves the strip by the clock. Choose the pin again to
            restore the previous placement.
          </p>
          <p>
            Escape restores an unfinished number in the focused field, then closes the adjustment,
            then returns from the graph. Physical and Breakup drafts stay with this meteor through
            tool changes. Finish them before changing meteors.
          </p>
        </details>
        <details v-if="!guided && inspection.inspecting">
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
        <details v-if="guided && inspection.inspecting">
          <summary>Read the brightness curve</summary>
          <p>
            The curve shows light reaching this site relative to the brightest instant of this
            crossing. The marker follows the cursor. Air, terrain and moving clouds can shift the
            peak or hide it entirely.
          </p>
          <p>
            The graph starts at the modeled onset and ends with the flight. A particle can enter
            earlier, and a short wake may remain afterward. Use Replay options for entry, centering
            and the step interval. Find the brightest moment beside playback or in Replay options on
            smaller screens.
          </p>
          <p>
            Choose the information button for duration, breakup, initial mass and light loss. Select
            <strong>Current view</strong> for an accessible reading of the same moment.
          </p>
        </details>
        <details v-else-if="inspection.recoveryMode">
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
            <strong>Reset study</strong> restores the original comparison at the emission peak. Use
            <strong>Reset observer A</strong> or <strong>Reset observer B</strong> for the selected
            slot. Choose <strong>Response</strong> first to change that observer’s mode.
            <strong>Target marker</strong> toggles the star label.
          </p>
        </details>
        <details v-else-if="inspection.trainMode">
          <summary>Read the train graph</summary>
          <p>
            Zero on the graph is flight end. The graph shows relative light at the source.
            <strong>Data</strong> accounts for distance, extinction and terrain. Above 1× only the
            selected meteor plays against the moving sky.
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
            change privately. <strong>Tools</strong> opens detailed readings, emission, appearance,
            illumination and the studies after flight. Choose <strong>Tools → Train</strong> or
            <strong>Tools → Observer recovery</strong>. Use <strong>After flight</strong> for
            Thermal setup.
          </p>
          <p>
            <strong>Fold</strong> keeps your draft and leaves the graph usable.
            <strong>Graph</strong> shows or hides the chart. On desktop, expanding the timeline
            lifts it out of the editor until you restore its size. Choose
            <strong>Keep detached</strong> or <strong>Detach</strong> to keep it separate.
            <strong>Attach</strong> brings it back.
          </p>
          <p>
            Use <strong>Chart readings</strong> to read values at the cursor. Choose a model to keep
            the instant or <strong>Emission peak</strong> to jump to maximum emitted light.
          </p>
          <p>
            In <strong>Tools → Overview → Observation</strong>, Received peak finds the brightest
            light at the site. Best contrast accounts for the sky behind the meteor. The fixed field
            chance determines the simulated result.
          </p>
          <p>
            Choose <strong>Tools → Overview → Show radiant relationship</strong> to trace the flight
            backward. Its direction can differ from the shower mean.
            <strong>Return to flight</strong> restores the camera and cursor.
          </p>
          <p v-if="inspection.panel === 'experiment'">
            Try masses from 0.01 mg to 1 kg and bulk densities from 100 to 8,000 kg/m³. The mass
            slider is logarithmic. Type an exact value for finer control.
            <strong>Material → Composition · Element mixture</strong> opens the emission editor
            without changing color or the graph.
          </p>
          <p v-if="inspection.panel === 'emission'">
            With Material composition, raise <strong>Line limit</strong> above 0% in Spectrum to see
            elemental color. The assumed light yields use a Geminid comparison.
          </p>
          <p v-if="example === 'fireball'">
            In <strong>Explore a fireball</strong>, choose <strong>Look away</strong> to see the
            landscape opposite the meteor. Toggle <strong>Flash</strong> to compare A and B at the
            same instant. A lights the sky and terrain. B keeps the meteor and shutter with the
            environmental light off. <strong>Restore view</strong> returns to your previous framing.
          </p>
          <p v-if="inspection.panel === 'appearance'">
            In <strong>Measure</strong>, compare the instant and exposure spans before optical blur.
            Switch A and B to compare settings at the same time. In
            <strong>Inspect a split</strong> and <strong>Inspect grain lag</strong>, A holds the
            shutter fixed for 16 ms. B tracks the leader for the same interval. Any remaining spread
            comes from the emitting groups. Follow moves the camera separately.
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
            <summary>Travel through time and change location</summary>
            <p>
              Choose the clock to preview a different moment. Drag the daylight strip, enter a date
              and time, or step by minutes, hours, days, months or years.
              <strong>Go to now</strong> returns to the present at this site and plays at 1×.
            </p>
            <p>
              The daylight strip follows the Sun, even when sunlight is hidden. Local uses the
              observing site’s clock. UTC shows the same instant worldwide. Some local times repeat
              or disappear when clocks change. Historical time zones are approximate.
            </p>
            <p>
              Choose the location at upper left or search in <strong>Find</strong>.
              <strong>Same moment</strong> keeps UTC. <strong>Same local time</strong> keeps the
              date and clock reading at the new place. Check the zone if entering coordinates.
            </p>
            <p>
              Keep the preview to continue exploring, or cancel to return. The landscape, camera and
              saved opening stay yours. Leaving a guided visit restores the sky you left.
            </p>
            <p v-if="guided">
              Emberwane starts at the current instant. This browser remembers the last location you
              confirmed outside a temporary visit. If none is available, it uses Chicago.
            </p>
            <p>
              In new seasonal skies, the Geminids appear in December and the Perseids around August.
              On other dates you can enjoy a quiet sky. Older observations can retain a fixed
              shower.
            </p>
            <p>
              The bell keeps recent updates and warnings in this session. Clearing history leaves
              any outstanding recovery actions available.
            </p>
          </details>
          <details v-if="guided">
            <summary>Find and replay meteors</summary>
            <p>
              Tap a streak to pause it or choose <strong>Last meteor</strong> to revisit a recent
              crossing in view. <strong>Replay</strong> in Highlights returns to the featured meteor
              when one is available.
            </p>
            <p>
              Try <strong>Meteor activity → Find a meteor</strong> for another crossing. Changing
              the date can take a seasonal sky to a different shower. A quiet minute is possible
              even near a peak.
            </p>
            <p>
              Choose <strong>Explore → Examples</strong> for a specific crossing.
              <strong>Watch Geminids</strong> visits December and <strong>Watch Perseids</strong>
              visits August. Leaving a visit restores your previous observation.
            </p>
          </details>
          <details v-if="guided">
            <summary>Adjust and pin meteor controls</summary>
            <p>
              In <strong>Sky → Meteors</strong>, Activity changes the number of arrivals and
              Fireball frequency adds larger particles. Brightness changes the display alone.
              Adjustments cannot make a shower occur outside its season.
            </p>
            <p>
              Pin a slider to see more sky. Use <strong>Add slider</strong> to keep a second
              control. Choosing that property in the primary row swaps them without changing either
              value.
            </p>
            <p>
              <strong>Regenerate</strong> changes the meteor pattern while the weather and aurora
              stay the same. <strong>Restore natural</strong> returns to the original pattern, rates
              and brightness.
            </p>
          </details>
          <details v-if="map && !guided">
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
              <strong>Last meteor</strong> uses the most recent qualifying event in your view, which
              can differ from the featured meteor.
            </p>
            <p>
              In season with flights on, open the <strong>activity</strong> control beside playback.
              Choose <strong>Local entries → Find a meteor</strong> or
              <strong>All sky → Sighting</strong> for the next reference sighting. In Classical and
              Thermal, pause or slow to 1× to see flights.
            </p>
            <p>
              Local entries use crossings at 120 km altitude within 150 km of your site. All sky
              groups flights by emission peak. Expected detections add the chances within the fixed
              reference field. Simulated detections count one observer’s reports.
            </p>
            <p>
              The simulation seed determines which meteors occur. The observer seed determines which
              flights the reference observer reports. Moving the camera changes neither.
            </p>
          </details>
          <details v-if="!guided">
            <summary>Visit another shower or configure a sky</summary>
            <p>
              Explore holds the clock. Choose <strong>Watch Geminids</strong> for December or
              <strong>Watch Perseids</strong> for August. Choose <strong>Leave visit</strong> to
              return.
            </p>
            <p v-if="map">
              In <strong>Find</strong>, search for a shower by name. Choose
              <strong>Watch</strong> for a temporary example or <strong>Set up</strong> to review
              that shower at your site. Cancel keeps the current sky.
            </p>
            <p v-if="example">Your previous sky · {{ actions.leave.detail }}</p>
            <p>
              <strong>Explore → Custom observation</strong> opens
              <strong>Observation settings</strong>, also available under
              <strong>More → Settings</strong>. Changing <strong>Meteor shower</strong> keeps your
              location, date and time. <strong>Use peak date</strong> changes only the UTC date in
              your selected year. <strong>Use Chicago preset</strong> replaces the site and sets the
              shower’s 2026 preset date at 08:00 UTC.
            </p>
            <p>
              Activity compares the incoming stream with its peak. Check the viewing conditions and
              enable flights to see streaks. <strong>Out of season</strong> means no generated
              meteors at this time. Authored meteors keep their schedules. A quiet minute alone can
              occur even at peak. Expand the preview with the chevron for more detail.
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
            <summary>Clouds and clearings</summary>
            <p>
              Open
              <strong>{{
                guided ? 'Sky → View all → Clouds' : 'Sky → Atmosphere → Edit clouds'
              }}</strong>
              to choose a preset. In <strong>Placements</strong>, clouds drift with the wind and
              gaps stay pinned by default. Use <strong>Follow wind</strong> to change either.
            </p>
            <p>
              <strong>Undo weather edit</strong> reverses the last weather or placement change.
              Going back keeps live changes.
            </p>
            <p>
              Compare Cloud conditions with Current view at the same time and camera direction. Each
              reading stays fixed until you refresh it.
            </p>
          </details>
          <details v-if="map">
            <summary>Find and shape an aurora</summary>
            <p>
              <template v-if="!guided">Open <strong>Explore → Aurora</strong> or choose</template>
              <template v-else>Open</template>
              <strong>{{
                guided ? 'Sky → View all → Aurora' : 'Sky → Atmosphere → Aurora'
              }}</strong>. Turn it on and choose <strong>Find aurora</strong> to face the brightest
              visible band. Adjustments take effect as the sky plays.
            </p>
            <p>
              The auroral oval uses approximate magnetic coordinates and simulated activity. If it’s
              out of sight, raise <strong>Simulated Kp</strong> or choose
              <strong>Place here · Creative</strong> to put curtains at your site. You can choose
              <strong>Creative</strong> at any time. Creative curtains stay at their anchor until
              you move them in <strong>Placement details</strong>. A shared file includes the anchor
              even with the display off.
            </p>
            <p>
              <strong>Restore preset</strong> restores the aurora values, including seed and
              distance. It keeps the placement mode, creative anchor and bearing. Try
              <strong>Movement</strong> at 0% to freeze the curtains. Change the aurora seed and
              replay the same meteor against a different background.
            </p>
          </details>
          <details v-if="guided">
            <summary>Browse the current sky</summary>
            <p>
              Open <strong>Sky</strong> for one suggestion at a time. Switch stars with the arrows
              or open <strong>View all</strong>. Choose a numbered row to highlight the matching
              marker, then <strong>Identify</strong> for more information.
            </p>
            <p>
              When a finder chart is available, choose a point to identify another star in the
              pattern. Open <strong>Details</strong> for coordinates. <strong>Center</strong> moves
              the camera. Browsing alone does not.
            </p>
          </details>
          <details v-if="map && !guided">
            <summary>Browse the current sky</summary>
            <p>
              Open <strong>Sky</strong> for highlights. Browse by subject to reach controls even
              when a layer is off. <strong>View all</strong> shows the working sky. Browsing leaves
              playback and the camera alone.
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
            <summary>Observe historical comets</summary>
            <p>
              In <strong>{{ guided ? 'Explore → Examples' : 'Explore' }}</strong>, choose Watch
              NEOWISE, Watch Hale-Bopp or Watch McNaught.
              <strong>{{ guided ? 'Leave visit' : 'Leave example' }}</strong> brings back your
              previous sky. For a view from your own site, search <strong>Find</strong> for “comets”
              or a designation such as C/2020 F3. Choose <strong>Observe from here…</strong> to
              review a suggested UTC and clear-sky contrast. A brief window has under ten minutes of
              comparable conditions ahead. The preview uses your chosen time and weather. Only
              starting the observation changes the sky.
            </p>
            <p>
              Comets appear automatically on supported dates. Try Hale-Bopp in March 1997, McNaught
              in January 2007 or NEOWISE in July 2020. Tap the head or a distinct part of its tail.
              A star in front of the tail takes priority. If the head sets,
              <strong>Frame tail</strong> can bring the exposed plume into view. If dust is
              unavailable, you can still identify a visible plasma tail and choose
              <strong>Retry dust</strong>.
            </p>
            <p>
              Open <strong>Details</strong> for visibility, then expand <strong>Position</strong> or
              <strong>History and model</strong>. The estimated magnitude describes the coma around
              the nucleus. The received value accounts for air, weather and obstruction. A bright
              sky can make the coma hard to distinguish even when light reaches you. The dust and
              ion tails are illustrations.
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
            <p v-if="!guided">
              Try “speed” for playback or cloud wind. “Seed” finds the meteor simulation, reference
              observer, aurora and weather settings. Use
              <strong>Visit example</strong> to start a temporary visit.
              <strong>Back to results</strong> restores your search.
            </p>
            <p>
              Center turns once at the current zoom. Frame fits a constellation.
              <strong>Return to previous view</strong> restores the last settled direction and zoom
              without moving the clock. If you interrupt the return by dragging or zooming, choose
              <strong>Return to previous view</strong> again to finish it.
            </p>
            <p>
              Tap a visible object to identify it. Meteors take priority. Use
              <strong>{{
                guided
                  ? 'Sky → View all → Sky guides → Identify'
                  : 'Sky → Stars & planets → Sky guides → Identify'
              }}</strong>
              to pick a star behind a flight, or aim with the arrow keys and choose
              <strong>Identify center</strong>.
            </p>
            <p v-if="!outOfSeason">
              <strong>Show shower guide</strong> highlights the {{ shower.singular }} radiant and
              nearby landmarks. Hide controls to clear all annotations.
            </p>
            <p v-if="shower.id === 'PER'">
              Look for Mirfak and Miram in Perseus. The radiant moves with the season and can cross
              into Cassiopeia or Camelopardalis.
            </p>
          </details>
        </template>
        <template v-if="map && !(guided && inspection.inspecting)">
          <details>
            <summary>Sky appearance and the Moon</summary>
            <p>
              <template v-if="guided"
                >Open <strong>Sky → View all → Stars &amp; planets → Sky display</strong>.</template
              >
              <template v-else-if="inspection.inspecting"
                >Open <strong>Observing conditions</strong>.</template
              >
              <template v-else
                >Open <strong>Sky → Atmosphere → Sky conditions</strong>. Use
                <strong>Visibility</strong> for brightness and clarity,
                <strong>Observer</strong> for detection settings and <strong>Appearance</strong> for
                the scene and sky display.</template
              >
              Choose <strong>Natural</strong> for subtle colors or <strong>Detailed</strong> to
              bring out faint stars and dark lanes of dust in the Milky Way.
            </p>
            <p>
              Turn off <strong>Milky Way</strong> to hide the glow of distant stars, or
              <strong>Planets</strong> to hide Mercury, Venus, Mars, Jupiter and Saturn.
              <strong>Twinkling</strong> is easiest to see on bright stars near the horizon at 1×.
              Look for small shifts in brightness and color. Planets stay much steadier. Twinkling
              freezes when paused and softens during fast travel. It starts off if your device
              requests reduced motion.
            </p>
            <p>
              Saved observations keep these choices. Meteor brightness, observer thresholds and
              sighting counts stay unchanged. <strong>View the Milky Way</strong> turns the glow on
              just for that example.
            </p>
            <p v-if="!inspection.inspecting">
              <strong>Enhanced</strong> makes the Sun and Moon easier to spot in wide views. It
              starts on unless you’ve chosen <strong>Astronomical</strong> for true angular sizes.
              Change both disks together in Sun or Moon details, in an eclipse preview, or in the
              expanded eclipse clock. You can also search for <strong>moon size</strong> in Find.
              The browser remembers your choice separately from saved observations.
            </p>
            <p v-if="!inspection.inspecting">
              Enhancement softens solar glare and fades near the horizon or as you zoom in. At a 10°
              field or closer, both settings show true size. Lighting and measurements stay the
              same.
            </p>
            <p>
              The sky opens while the detailed Milky Way loads. If you see
              <strong>Illustrative Milky Way</strong>, the map is unavailable. Choose
              <strong>Retry</strong> to load it again at the current time and direction.
            </p>
            <p v-if="!inspection.inspecting">
              Open
              <strong>{{
                guided ? 'Sky → View all → Observation' : 'Sky → Observation → Astronomical details'
              }}</strong>
              for planet positions above the horizon. Terrain, moonlight, city lights and twilight
              can still hide them.
            </p>
            <h3>The Moon</h3>
            <p v-if="!inspection.inspecting">
              Open <strong>Explore → Eclipses</strong> to find a view from here, or try
              <strong>Highlights → Copper Moon over the prairie</strong> in Chicago on March 14,
              2025. Tap a stage to preview it. <strong>Visit</strong> opens that moment at 1×.
              <strong>Watch eclipse</strong> plays the local passage at 600× and slows for brief
              totality. <strong>Leave visit</strong>
              returns to your previous sky.
            </p>
            <p v-if="!inspection.inspecting">
              Find <strong>next blood moon</strong> for totality still ahead above your horizon.
              Searching by year includes events hidden at your site.
              <strong>Visible totality</strong>
              measures how long totality coincides with the Moon’s center above the horizon.
            </p>
            <p v-if="!inspection.inspecting">
              Tap the Moon on the clock for a close-up. Expand the clock for both the night and the
              eclipse. Use the arrow keys on either timeline to move by a second. Hatching marks
              time below the horizon. The pictures show the lunar shadow alone. Clouds or terrain
              can obstruct the actual view. The copper color during totality is an estimate.
              <strong>Details → More measurements</strong> gives times at the observing site.
            </p>
            <p v-if="!inspection.inspecting">
              Older saved observations keep their original moonlight. To see eclipses in a copy,
              open <strong>Library</strong>, choose <strong>Duplicate</strong> from the photo’s
              options and select <strong>Use eclipse lighting</strong>.
            </p>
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
              Try <strong>Moonlit Geminids</strong> in
              <strong>{{ guided ? 'Explore → Examples' : 'Explore' }}</strong>. After about eight
              seconds, turn <strong>Moonlight</strong> off and choose <strong>Watch again</strong>.
              Compare the same meteor against the darker sky. Moonlight affects detection estimates,
              while the meteor’s brightness stays the same.
            </p>
          </details>
          <details>
            <summary>Change the landscape</summary>
            <p>
              In
              <strong>{{
                inspection.inspecting ? 'Observing conditions' : 'Sky conditions'
              }}</strong>, switch <strong>Landscape</strong> to compare the same sky above different
              terrain. <strong>Open Sky</strong> leaves the view unobstructed down to the
              astronomical horizon. Objects below it stay hidden. The painted landscapes are
              independent of your location and sky brightness. With either panorama, open
              <strong>Landscape details</strong> to turn the camera using the horizon profile.
            </p>
            <p>
              In <strong>Open Prairie</strong>, enable <strong>Grass motion</strong> under Landscape
              details. Aim toward the horizon at 1× and watch the nearest grass. It stays still when
              your device requests reduced motion or playback reaches 30×. Pausing and rewinding
              also hold and rewind the breeze.
            </p>
            <p>
              For either panorama, choose <strong>Landscape quality</strong> under Landscape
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
          </details>
        </template>
        <details v-if="map && !guided">
          <summary>Apply a meteor to the sky</summary>
          <p>
            From an empty <strong>Scenario → Meteors</strong> list, inspect the suggested meteor or
            use <strong>Meteor activity</strong> to find one. A temporary example has its own sky.
            In Flight, open <strong>Experiment</strong> and adjust a value. When the trial is ready,
            choose <strong>Apply to sky</strong>. Replace the original or keep both events. A
            separate meteor starts five seconds later by default.
          </p>
          <p>
            <strong>Watch in sky</strong> frames the applied meteor at 1×. Use
            <strong>Explore → Authored meteors</strong> to find it again, even if it is dark. Local
            entries and All sky include applied meteors. Square marks identify them. The mass filter
            and simulation seed affect generated meteors only. Expand
            <strong>Detection breakdown</strong> in All sky to compare both sources. The reference
            observer scores overlapping events separately even when they look like one.
          </p>
          <p>
            Bright authored meteors light the sky and landscape, even behind you. Pause or play at
            1× or slower. Turn off <strong>Environmental flashes</strong> in Sky → Meteors → Display
            to keep the meteor image alone. This choice lasts until reload. Enhanced affects the
            meteor image only. Flight studies the selected meteor's light separately.
          </p>
          <p>
            Choose <strong>Edit</strong> to schedule atmospheric entry at a fixed UTC or an offset
            from the scenario start. First light and peak brightness follow from the flight.
            <strong>Location</strong> moves the entry above the observer, by compass bearing and
            distance, or to specific coordinates. It stays there when you change sites.
          </p>
          <p>
            <strong>More → Duplicate</strong> creates an independent copy five seconds later by
            default. Adjust its timing and location before adding it. Coincident meteors can appear
            as one brighter event.
          </p>
          <p>
            Choose <strong>Update meteor</strong> to apply later edits. Reset returns to the applied
            version. Restore original removes a replacement. Undo is available for the most recent
            change in this visit.
          </p>
          <p>
            <strong>More → Rename</strong> gives the meteor a public name of up to 48 characters.
            Clear it to restore the automatic label. Choose Details to check its original and
            relocated entry coordinates. Save the sky separately to include these changes in a file.
          </p>
        </details>
        <details v-if="research && map && !inspection.inspecting">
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
            <strong>Explore → Scenario</strong> or <strong>Viewing utilities → Scenario</strong>.
            The live observation waits here.
          </p>
          <p>
            Choose <strong>Edit opening</strong> for a fixed UTC or signed seconds from the
            observation start. Set the camera, vertical field of view, speed and autoplay. The
            shortcut on a meteor card starts three seconds before first light at 1×. For a different
            start, choose <strong>Meteor</strong>, set the lead and choose
            <strong>Frame for opening</strong>. If you change the lead, frame again before applying.
          </p>
          <p>
            The Linked Strip connects each thumbnail to atmospheric entry. Select one in Scenario to
            review the meteor. In Preview, selecting it seeks its brightest received instant if
            available. <strong>Outside this frame</strong> means the peak is off camera. Turn the
            preview to find it. Seeking alone keeps the camera fixed. Off-camera flashes can still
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
        <details v-if="guided">
          <summary>Save and revisit an observation</summary>
          <p>
            Choose <strong>Save observation</strong> to keep this moment, location and camera. Check
            the name and view in <strong>Preview</strong>. New observations open paused unless you
            turn on <strong>Play on open</strong>. Saving during Watch captures the moment at 1×.
            The speed you set manually is preserved. Saving a temporary visit keeps a separate
            observation. You can still choose <strong>Leave visit</strong> to return.
          </p>
          <p>
            During replay, <strong>This moment</strong> saves the observation you left. To see a
            whole crossing again, choose <strong>Frame meteor</strong> when offered. Playback starts
            three seconds before first light and shows the path at 1×.
          </p>
          <p>
            Open <strong>More → Library</strong> to preview a saved observation. Use
            <strong>Browse</strong> to step through photographs at your own pace.
            <strong>Open paused</strong> or <strong>Open &amp; play</strong> loads the selected view
            with its saved playback choice.
          </p>
          <p>
            Choose <strong>Review update</strong> to compare your changes with the saved version.
            <strong>Update</strong> replaces it. <strong>Save as new</strong> keeps both views.
            <strong>Duplicate</strong> copies the version in the Library.
          </p>
        </details>
        <details v-if="guided">
          <summary>Share an observation or open a file</summary>
          <p>
            In <strong>Library</strong>, open a photo’s options and choose <strong>Export</strong>.
            Review the title, coordinates and event details before you download. Meteor locations
            and sources can reveal an earlier site. A creative aurora may include exact coordinates
            even when switched off.
          </p>
          <p>
            Choose <strong>Import observation</strong> to review a file before opening it. Choose
            <strong>Save observation → Save as new</strong> to keep your own copy. Private sessions,
            photos and device preferences stay in this browser.
          </p>
        </details>
        <details v-if="guided">
          <summary>Resume your previous session</summary>
          <p>
            Choose <strong>Resume previous session</strong> in <strong>Library</strong> to return to
            your last session, paused. This browser keeps one previous session separately from named
            observations. Moving the camera or changing time can start an autosave. Simply watching
            or taking a temporary visit leaves the previous session in place.
          </p>
          <p>
            The session can include your location and unfinished settings. Clearing site data or
            ending a private browsing session can remove it and your saved observations. Export
            observations you want to keep elsewhere.
          </p>
          <p>
            If saving stops, keep this tab open and check notifications for recovery options. If
            another tab saved a different version, save a separate copy to keep both.
          </p>
        </details>
        <details v-if="map && !guided">
          <summary>Save a sky and open it again</summary>
          <p v-if="inspection.inspecting">
            The autosave keeps private work. Choose <strong>Save underlying sky</strong> in the
            toolbar or More. This saves the observation that Back to observation would restore.
            Unapplied trials, Train and Recovery settings stay separate from the saved sky. Return
            to observation before opening another sky.
          </p>
          <p v-else>
            Rewind before a meteor you want to see again. Choose
            <strong>Explore → Save current sky</strong>, check the time and name, then save. New
            skies default to paused at the captured time and view. An applied opening or imported
            scenario can specify autoplay. Saving an example keeps your way back.
          </p>
          <p>
            Choose <strong>More → Library</strong> to open or manage skies.
            <strong>Save changes</strong> keeps the original opening unless you applied a new one.
            <strong>Save a copy</strong>
            creates a variation and can use your current time and view. Duplicate copies the saved
            version.
          </p>
          <p>
            Choose <strong>My scenarios → Share</strong> or
            <strong>Scenario → Share saved sky</strong>. Both use the saved version. Private trials,
            studies and unsaved changes stay here. Check the public title and choose
            <strong>Review</strong> beside the coordinate summary before
            <strong>Download file</strong>.
          </p>
          <p>
            Choose another site and <strong>Preview</strong> to check visibility.
            <strong>Use in file</strong> keeps that camera for the download only. Meteor names,
            settings and original sources travel with the file and can reveal an earlier site. A
            creative aurora can include exact coordinates even while off. You can exclude its
            inactive settings from the copy.
          </p>
          <p>
            To try a shared sky, choose <strong>Open scenario file</strong>, review its opening and
            select <strong>Open sky</strong>. This replaces the observation. Choose
            <strong>Explore → Save a copy</strong> to keep a local version.
          </p>
          <p>
            <strong>Open</strong> starts at the saved opening. <strong>Resume</strong> returns to
            your last autosave, paused. It can reopen Flight, Train or Recovery on a different
            version of the sky. Choose <strong>Save a copy</strong> to keep both versions.
          </p>
          <p>
            Reloading starts a fresh sky. Choose <strong>Explore → Resume work</strong> or find your
            autosave in <strong>My scenarios</strong>, including under <strong>Unnamed sky</strong>.
            The autosave time uses your device’s clock. The sky clock uses the chosen site’s time
            zone by default. Reopen Observation settings to see an unfinished form.
          </p>
          <p>
            An autosave can include your observation location, study settings and unfinished fields.
            This browser stores one per named sky and one for unnamed work on this site. Clearing
            site data or ending a private browsing session can remove them.
          </p>
          <p>
            <strong>Discard work</strong> removes the autosave alone. Deleting a scenario also
            removes its work.
          </p>
        </details>
        <details v-if="map && !guided">
          <summary>When autosave stops</summary>
          <p>
            Keep this tab open. If storage is full, free space without clearing this site's data.
            For a temporary problem, choose <strong>Retry autosave</strong> or
            <strong>Retry storage</strong> when access returns.
          </p>
          <p>
            If another tab saved a different version, choose <strong>Review work</strong> or
            <strong>Explore → Resolve conflict</strong>. Save your edits as a separate copy to keep
            both.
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
            <strong>Discard autosave</strong>. The current sky stays open. Make a new edit to start
            autosaving again.
          </p>
        </details>
        <details v-if="map && !guided">
          <summary>Protect and restore experiments</summary>
          <p>
            This tab keeps one previous edited meteor per observation. Saving a scenario preserves
            the underlying sky.
          </p>
          <p>
            Choose <strong>Sky → Meteors → Meteor activity → Restore last experiment</strong>. If
            both layers are off, turn on flights in <strong>Meteors</strong> first. In Flight,
            choose <strong>Experiment → Physical → Restore last experiment</strong>. Check Current
            view for the retained meteor.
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
            Changing browser tabs pauses playback until you return. If graphics or a calculation are
            interrupted, try <strong>Retry</strong> first. Reloading can lose recent changes. Open
            <strong>Library</strong> to find saved observations and the last successful autosave.
          </p>
          <p v-if="map">
            If a study cannot open, retry or return to the previous view. A failed guided example
            can take you back to the sky you left.
          </p>
          <p v-if="inspection.inspecting && !guided">
            An unapplied Thermal change leaves the last result labeled. Retry or choose
            <strong>Revert settings</strong> before replaying it.
          </p>
          <p v-if="map">
            Leave a valid number or press Enter to apply it. Correct an invalid value, choose
            <strong>Restore value</strong> or press Escape to revert.
          </p>
          <p>
            Tap the sky or press Escape to restore hidden controls. Escape dismisses one layer at a
            time. In a phone editor it folds the panel before closing it.
          </p>
          <p>
            Pinch the sky<template v-if="!guided"> or Flight graph</template> to zoom. Lift both
            fingers before dragging again. Zooming keeps Follow on. Drag the sky to release it. To
            magnify the page, pinch elsewhere or hold Ctrl or Command while scrolling.
          </p>
          <p>
            At high page zoom, close Sky or the activity panel to reveal the camera controls.
            <template v-if="!guided"
              >During Flight, find model choices under <strong>Tools → Models</strong>. Open
              <strong>Chart readings</strong> to match each line pattern to its
              measurement.</template
            >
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
        <p v-if="guided">
          Meteor showers are simulated from their seasonal activity and measured characteristics.
          The positions and timing are reproducible, but an individual crossing is a simulation of
          what might happen.
        </p>
        <p v-else>
          Empirical uses light curves calibrated for each shower. The two numerical models are
          experimental. Classical models mass loss. Thermal models heating and evaporation, with
          optional breakup and erosion.
        </p>
        <p v-if="map">
          Activity compares the stream’s current flux to its annual peak. The zenithal hourly rate
          (ZHR) describes ideal observing conditions. Your sky brightness, radiant height and field
          of view affect how many meteors you can see.
        </p>
        <p v-if="!guided && map && shower.id === 'PER'">
          The Perseid spectral reference starts neutral. The reference material uses a bulk density
          of 2,000 kg/m³ for controlled comparisons. Individual particles may be much more porous.
        </p>
        <p v-if="guided">
          Aurora and moonlight brighten the background. A meteor can be harder to distinguish even
          when just as much of its light reaches you.
        </p>
        <p v-else-if="map">
          <strong>Aurora</strong> adds light to the sky and terrain. Bright bands reduce contrast
          and can lower automatic detection chances without changing the meteor’s received light. A
          manual limit keeps the reference threshold fixed.
          <strong>Color and appearance</strong> changes only the presentation.
        </p>
        <p v-if="!guided">
          <strong>Enhanced</strong> · {{ enhancementDetail }} Clipping and display-white readings
          can change. Observer recovery is an illustrative estimate for one event.
        </p>
        <dl class="terms">
          <template v-for="[name, definition] in displayedTerms" :key="name"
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
            Historical comet positions and dust launch states derived from
            <a href="https://ssd.jpl.nasa.gov/horizons/" target="_blank" rel="noopener noreferrer"
              >NASA/JPL Horizons</a
            >. Brightness estimates use published German Comet Section analyses.
          </p>
          <p class="credit">
            Milky Way adapted from
            <a href="https://svs.gsfc.nasa.gov/4851/" target="_blank" rel="noopener noreferrer"
              >Deep Star Maps 2020</a
            >
            by Ernie Wright, NASA/Goddard Space Flight Center Scientific Visualization Studio. Gaia
            DR2 data from ESA/Gaia/DPAC.
          </p>
          <p class="credit">
            Lunar surface from the
            <a href="https://svs.gsfc.nasa.gov/4720/" target="_blank" rel="noopener noreferrer"
              >CGI Moon Kit</a
            >, NASA’s Scientific Visualization Studio, Ernie Wright and the LRO camera and altimeter
            teams.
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
  </div>
</template>
<style scoped>
.help-body {
  display: flex;
  flex-direction: column;
  min-height: 0;
  overflow: hidden;
}
.ui-segments {
  flex: none;
  margin: 10px 12px 0;
}
.ui-segments button {
  font-size: 13px;
  padding-inline: 4px;
}
.content {
  min-height: 0;
  margin-top: 10px;
  padding: 0 14px 12px;
  overflow: auto;
  overscroll-behavior: contain;
  scrollbar-width: thin;
  scroll-padding-block: 8px;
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
@media (max-width: 600px), (max-height: 490px) {
  .ui-segments {
    margin: 4px 6px 0;
  }
  .ui-segments button {
    font-size: 12px;
    padding-inline: 2px;
  }
  .content {
    padding-inline: 10px;
    margin-top: 7px;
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
