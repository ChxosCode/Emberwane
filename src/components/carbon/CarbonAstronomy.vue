<script setup lang="ts">
import { computed, ref } from 'vue'
import { LocateFixed, MapPin } from '@lucide/vue'
import type { SkySnapshot } from '../../astronomy/observation'
import type { View } from '../../observer/view'
import type { Environment } from '../../simulation/visibility/environment'
import { DEFAULT_ATMOSPHERE, enuDirectionToEcef, rayEllipsoidInterval } from '../../astronomy/earth'
import { horizontalToEnu } from '../../astronomy/frames'
import { planetsAt } from '../../astronomy/planets'
import { useStars } from '../../observer/useStars'
import { useCelestial } from '../../observer/useCelestial'
import { elapsedTime } from '../../observer/playback'
import { lunarSummary } from '../../observer/lunarReadings'
const nav = useCelestial()
const stars = useStars()
const props = defineProps<{ sky: SkySnapshot; view: View; optics: Environment; visible: boolean }>()
const emit = defineEmits<{ reveal: [] }>()
const astronomyOpen = ref(false)
// Keep all five ephemerides out of the collapsed panel and inspection loop.
const planets = computed(() => planetsAt(props.sky).filter((body) => body.altitudeDeg >= 0))

function centerPlanet(name: string) {
  nav.center('planet:' + name)
  emit('reveal')
}

function bearing(degrees: number) {
  return ((Math.round(degrees * 10) % 3600) / 10).toFixed(1)
}
const location = computed(() => {
  const { latitudeDeg: lat, longitudeDeg: lng } = props.sky.site
  if (lat === 41.8781 && lng === -87.6298) return 'Chicago'
  return [
    Math.abs(lat).toFixed(2) + '° ' + (lat < 0 ? 'S' : 'N'),
    Math.abs(lng).toFixed(2) + '° ' + (lng < 0 ? 'W' : 'E'),
  ].join(' · ')
})
const rangeKm = computed(() => {
  const direction = horizontalToEnu({
    azimuthDeg: props.view.azimuth,
    altitudeDeg: props.view.altitude,
  })
  const ray = enuDirectionToEcef(direction, props.sky.site)
  return rayEllipsoidInterval(props.sky.observerEcefKm, ray, DEFAULT_ATMOSPHERE.topKm)?.farKm
})
</script>

<template>
  <div class="astronomy">
    <div class="site">
      <MapPin :size="16" />{{ location }}
      <span class="ui-number">{{ sky.site.elevationM }} m</span>
    </div>
    <details
      :open="astronomyOpen"
      @toggle="astronomyOpen = ($event.currentTarget as HTMLDetailsElement).open"
    >
      <summary>Astronomical details</summary>
      <dl class="ui-readings">
        <dt>Local sidereal time</dt>
        <dd>{{ elapsedTime(sky.localSiderealDeg * 240) }}</dd>
        <dt>Solar longitude <small>J2000</small></dt>
        <dd>{{ sky.solarLongitudeJ2000Deg.toFixed(2) }}°</dd>
        <dt>Sun altitude</dt>
        <dd>{{ sky.sun.altitudeDeg.toFixed(1) }}°</dd>
        <dt>
          Moon
          <small>{{
            optics.eclipse
              ? lunarSummary(optics.eclipse)
              : Math.round(optics.moon.fraction * 100) + '% lit'
          }}</small>
        </dt>
        <dd>{{ optics.moon.altitudeDeg.toFixed(1) }}°</dd>
        <dt title="Distance along the center of your view to the model’s upper boundary">
          Range to {{ DEFAULT_ATMOSPHERE.topKm }} km layer
        </dt>
        <dd>{{ rangeKm?.toFixed(1) }} km</dd>
      </dl>
      <section
        class="planets"
        aria-label="Planets above the horizon"
        v-if="visible && astronomyOpen"
      >
        <h3 class="section-title">Planets above the horizon</h3>
        <template v-if="planets.length">
          <table>
            <thead>
              <tr>
                <th>Planet</th>
                <th>Azimuth</th>
                <th>Altitude</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="body in planets" :key="body.name">
                <th scope="row">
                  <button
                    type="button"
                    :aria-label="'Center ' + body.name"
                    :title="'Center ' + body.name"
                    @click="centerPlanet(body.name)"
                  >
                    <LocateFixed :size="15" aria-hidden="true" />{{ body.name }}
                  </button>
                </th>
                <td class="ui-number">{{ bearing(body.azimuthDeg) }}°</td>
                <td class="ui-number">{{ body.altitudeDeg.toFixed(1) }}°</td>
              </tr>
            </tbody>
          </table>
          <small>{{
            stars.planets
              ? 'Terrain and glare can limit visibility.'
              : 'Planets are hidden in Sky display.'
          }}</small>
        </template>
        <small v-else>All five planets are below the horizon.</small>
      </section>
    </details>
  </div>
</template>

<style scoped>
.site {
  display: flex;
  gap: 7px;
  align-items: center;
  flex-wrap: wrap;
  font-size: 14px;
  padding-block: 7px;
}
.site span {
  margin-left: auto;
  color: var(--carbon-soft);
}
summary {
  display: flex;
  align-items: center;
  min-height: var(--carbon-row);
  cursor: pointer;
}
summary::after {
  content: '+';
  margin-left: auto;
}
details[open] summary::after {
  content: '−';
}
.ui-readings {
  margin: 0;
  gap: 7px;
}
.planets table {
  width: 100%;
  font: inherit;
  font-size: 13px;
  font-variant-numeric: tabular-nums;
  text-align: right;
}
.planets th {
  font-weight: 500;
}
.planets th:first-child {
  text-align: left;
}
.planets button {
  min-height: var(--carbon-row);
  gap: 6px;
  display: flex;
  align-items: center;
}
.planets h3 {
  font-size: 14px;
}
.planets small {
  font-size: 13px;
  color: var(--carbon-soft);
}
</style>
