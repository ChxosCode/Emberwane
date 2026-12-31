<script setup lang="ts">
import { computed } from 'vue'
import { research } from '../exploration/research'
import type { FlightInspection } from '../observer/useFlightInspection'
import type { ExampleId } from '../observer/examples'
import type { Destinations } from '../observer/navigation'
import { flightToolFor } from '../observer/flightTools'

const { inspection: ui } = defineProps<{
  inspection: FlightInspection
  map: boolean
  featured: boolean
  outOfSeason: boolean
  example: ExampleId | null
  actions: Destinations
}>()
const tool = computed(() => flightToolFor(ui.panel))
const shower = computed(() => ui.shower)
</script>

<template>
  <div class="start">
    <template v-if="!ui.inspecting && map">
      <h3>Explore the Sky</h3>
      <p>
        Choose the location above <strong>Sky</strong> to compare places. Select the clock to
        preview daylight and darkness, then keep a moment or cancel. Your camera stays put.
      </p>
      <p v-if="research">
        <strong>Sky</strong> changes conditions as you watch. <strong>Explore</strong> holds time
        for a temporary visit. <strong>Find</strong> locates objects, places and controls.
      </p>
      <p v-else>
        Open <strong>Explore</strong> to hold the sky. Under <strong>Other moments</strong>, choose
        a time or photo to preview it. <strong>Visit</strong> takes you there.
        <strong>Leave visit</strong> restores your sky.
      </p>
      <p>
        <template v-if="!research">
          Choose <strong>Save observation</strong> to keep a view. Open
          <strong>More → Library</strong> to revisit it or resume your previous session.
        </template>
        <template v-else
          >Open <strong>More</strong> for your Library and observation settings.</template
        >
        Viewing utilities includes optional auto-hide. Move the pointer or tap the sky to reveal
        controls.
      </p>
    </template>
    <template v-if="ui.recoveryMode">
      <h3>Observer recovery</h3>
      <p>
        Choose a star in <strong>Target</strong>. Step forward to see when it returns above
        threshold.
      </p>
      <p>
        Switch <strong>Observer A / B</strong> to compare the same instant. Turning the camera
        leaves their gazes fixed.
      </p>
      <p><strong>Back to flight</strong> keeps the study.</p>
    </template>
    <template v-else-if="ui.trainMode">
      <h3>Persistent train</h3>
      <p>
        Choose <strong>Graph</strong> if the chart is hidden. Drag to follow the vapor. Zero is
        flight end.
      </p>
      <p>
        Open <strong>Wind</strong> to change the drift. Choose <strong>Fit</strong> to frame the
        train.
      </p>
      <p><strong>Back to flight</strong> keeps these settings.</p>
    </template>
    <template v-else-if="ui.inspecting && ui.replayOnly">
      <h3>Meteor replay</h3>
      <p>
        Drag the brightness curve to pause and scrub. The high point shows the brightest light to
        reach this site. Smaller magnitudes mean brighter light.
      </p>
      <p>
        <strong>Frame</strong> fits the path once. <strong>Follow</strong> tracks the head until you
        turn away. <strong>Path</strong> draws its route, and <strong>Radiant</strong> extends that
        route back toward the shower’s apparent origin.
      </p>
      <p>
        Close the meteor card for a clearer view. Tap the live reading beside the meteor or its name
        beside the curve to reopen the card.
      </p>
      <p>
        <strong>Back</strong> restores the observation. Choose
        <strong>Replay options → Continue from here</strong> to keep the inspected moment and
        direction, paused.
      </p>
    </template>
    <template v-else-if="ui.inspecting">
      <h3>
        {{
          tool?.label ?? (ui.panel === 'conditions' ? 'Observing conditions' : 'Inspect a meteor')
        }}
      </h3>
      <template v-if="tool?.id === 'experiment'">
        <p v-if="ui.experimentReason">{{ ui.experimentReason }}</p>
        <template v-else>
          <p>
            In <strong>Physical</strong>, change Mass, then tap away or press Enter. Wait for the
            trial to finish before replaying.
          </p>
          <p>
            Use <strong>Apply to sky</strong> to review a change to the working sky. Save the sky
            separately. A private autosave can resume an unfinished trial. This tab can also restore
            one previous edited meteor per observation.
          </p>
        </template>
      </template>
      <template v-else-if="tool?.id === 'models'">
        <p>
          Choose a model to compare it at the current time. <strong>Sky</strong> marks the model
          used in observation.
        </p>
        <p>
          <strong>Emission peak</strong> jumps to that model’s maximum emitted light. Use
          <strong>Compare</strong> for overlapping curves.
        </p>
      </template>
      <template v-else-if="tool?.id === 'emission'">
        <p>
          Open <strong>Spectrum</strong> to inspect the light. With Thermal, edit
          <strong>Composition</strong> to change the spectral color.
        </p>
        <p>Select an elemental graph to compare readings without changing the color.</p>
      </template>
      <template v-else-if="tool?.id === 'appearance'">
        <p>
          Adjust the shutter in <strong>Exposure</strong>. Switch A and B to compare settings at the
          same instant.
        </p>
        <p>Open <strong>Measure</strong> to compare the instant and exposure spans before blur.</p>
      </template>
      <template v-else-if="tool?.requiresThermal">
        <p v-if="ui.thermalReason">{{ ui.thermalReason }}</p>
        <p v-else-if="!ui.thermal">
          Choose <strong>Use Thermal</strong> when the calculation is ready. The observation keeps
          its original sky model.
        </p>
        <p v-else-if="tool.id === 'after'">
          Follow glowing vapor in <strong>Simulate persistent train</strong> or compare two
          simulated observers in <strong>Study recovery</strong>.
        </p>
        <p v-else>
          Choose <strong>Physical</strong> to illuminate the sky. Pin a direction to measure its
          light while you look around.
        </p>
      </template>
      <template v-else-if="ui.panel === 'conditions'">
        <p>
          Change <strong>Sky brightness</strong> to compare detection chances. Adjust atmospheric
          clarity to change how much light reaches you.
        </p>
        <p>
          Field azimuth changes where the simulated observer looks. It leaves your camera alone.
        </p>
      </template>
      <template v-else>
        <p>
          Watch starts with the graph hidden. Choose <strong>Graph</strong>, then drag the curve to
          pause and scrub. <strong>Emission peak</strong> jumps to maximum emitted light.
        </p>
        <p>
          See the brightness at your site in
          <strong>Overview → Observation → Received magnitude</strong>. Smaller magnitudes are
          brighter.
        </p>
      </template>
      <p>
        <strong>{{ actions.return.label }}</strong> returns to the sky you were inspecting.
      </p>
    </template>
    <template v-else-if="!map">
      <h3>Fictional demo shower</h3>
      <p>Drag to look around. Pinch or scroll to zoom.</p>
      <p><strong>Rewind 10 seconds</strong> and turn around to see a streak you missed.</p>
      <p>
        Choose <strong>Explore → Watch Geminids</strong> to visit a dated sky, then tap a streak to
        inspect it.
      </p>
    </template>
    <template v-else-if="!research">
      <h3>{{ outOfSeason ? 'A quiet sky' : 'Observing the ' + shower.name }}</h3>
      <p v-if="outOfSeason">
        No shower is active in this observation. Choose <strong>Explore → Examples</strong> for
        <strong>Watch Perseids</strong> in August or <strong>Watch Geminids</strong> in December.
      </p>
      <p v-if="!ui.flightsEnabled && (!outOfSeason || ui.authored.events.length)">
        Turn on meteors in <strong>Sky → Meteors</strong> to see streaks.
      </p>
      <p v-else-if="featured">
        Missed the featured crossing? Choose <strong>Sky → Replay</strong> to examine that exact
        meteor.
      </p>
      <p>
        Tap a star or choose <strong>Identify</strong> in Highlights. Tap the star row to fold or
        expand its note. <strong>View all</strong> connects numbered sky markers to the observing
        list.
      </p>
      <p v-if="ui.flightsEnabled && (!outOfSeason || ui.authored.events.length)">
        Tap a streak to replay it. <strong>Last meteor</strong> recalls a recent crossing in your
        view.
      </p>
    </template>
    <template v-else-if="!ui.flightsEnabled">
      <h3>Meteor visibility</h3>
      <p>
        In <strong>Sky → Meteors</strong>, turn on
        <strong
          >{{
            ui.authored.events.length || outOfSeason ? 'Meteor' : shower.singular
          }}
          flights</strong
        >
        to see streaks and inspect meteors.
      </p>
      <p>
        Use <strong>Find</strong> to locate a star, constellation or control. Choose
        <strong>Sky → Atmosphere → Sky conditions</strong> to change the view.
      </p>
    </template>
    <template v-else>
      <h3>{{ outOfSeason ? 'A quiet sky' : 'Observing the ' + shower.name }}</h3>
      <template v-if="outOfSeason">
        <p>
          No current shower activity. Try <strong>Explore</strong> for the Perseids in August or the
          Geminids in December.
        </p>
        <p v-if="ui.authored.events.length">
          Authored meteors keep their schedules. Use <strong>Sky → View all</strong> to find them.
        </p>
      </template>
      <template v-else-if="featured">
        <p>
          Missed it? Choose <strong>{{ shower.name }} activity → Watch again</strong> beside
          playback.
        </p>
        <p>
          <strong>Inspect</strong> pauses at its emission peak. Tap another streak to inspect it.
        </p>
      </template>
      <template v-else>
        <p>
          Open <strong>{{ shower.name }} activity → Local entries → Find a meteor</strong> for the
          next simulated sighting.
        </p>
        <p>
          Tap a streak or use <strong>Last meteor</strong> to inspect a recent flight in your view.
        </p>
      </template>
      <p v-if="!example">
        Try <strong>Explore → Watch {{ shower.id === 'PER' ? 'Geminids' : 'Perseids' }}</strong> to
        visit another shower. Or search in <strong>Find</strong> to set it up here.
      </p>
    </template>
    <p v-if="ui.inspecting && !ui.replayOnly">
      Select a reading in the editor summary to replace it. Choosing a reading already on display
      swaps the two positions. <strong>Default</strong> restores only this summary. Fold the editor
      to keep the readings in view. Use <strong>Graph</strong> to hide or bring back the chart
      independently.
    </p>
    <p v-if="ui.inspecting && !ui.replayOnly">
      Choose <strong>Visit graph</strong> beside the curve. Select
      <strong>{{ ui.trainMode ? 'Wind' : ui.recoveryMode ? 'Observer' : 'Mass' }}</strong> to show
      the adjustment. <strong>Editor</strong> or <strong>Folded view</strong> returns with your
      edits. <strong>Pin to playback</strong> keeps the strip by the clock when it fits.
    </p>
    <p v-if="example">
      <strong>Leave example</strong> returns to your previous sky. Look in
      {{
        ui.inspecting
          ? ui.replayOnly
            ? 'Replay options'
            : 'Other exits or More'
          : 'Explore or choose Leave visit beside the location'
      }}.
    </p>
  </div>
</template>

<style scoped>
.start h3 {
  font-size: var(--size-section);
  margin: 0 0 var(--space-2);
  font-weight: 550;
}
.start p {
  margin: var(--space-2) 0 0;
  line-height: 1.42;
}
.start strong {
  color: var(--mint);
  font-weight: 500;
}
@media (max-height: 480px) {
  .start p {
    margin-top: var(--space-1);
  }
}
</style>
