<script setup lang="ts">
import { computed, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import { active } from '../../../src/simulation/clouds/weather'
import { sampling, type Sampling } from '../../../src/renderer/clouds/sampling'
import { trials, notes } from './lab'
import { measurePasses } from './passTimer'
import type { useCloudStudy } from './study'
import { diagnostics as samplingViews, samplerLabel } from './adaptive'
import {
  integratedStudy,
  artStudy,
  adaptiveStudy,
  lightingStudy,
  morphologyStudy,
  optimizationStudy,
  spatialStudy,
  temporalStudy,
  reconstructionStudy,
} from './weather'
import { spatialLabel, spatialPair, views as spatialViews } from './spatial'
import { views as temporalViews } from './temporal'
import ProfileLab from './ProfileLab.vue'
import TemporalStatus from './TemporalStatus.vue'
import { optimizationLabel, optimizationPair, views } from './optimization'
import { outputs, renderingLabel } from './lighting'
import { filters } from './reconstruction'
import { lightingStats as stats } from './lightingStats'
import { profileLabel, resolveField, setAxis } from './morphology'

const { study } = defineProps<{ study: ReturnType<typeof useCloudStudy> }>()
const s = study.settings
const rebuild = ref(true)
const trial = computed(() => trials[s.trial])
const base = computed(() => sampling[s.quality])
const baseLabel = computed(() => s.quality[0]!.toUpperCase() + s.quality.slice(1))
const cloudy = computed(() => {
  const field = resolveField(s, 'left')
  return active(field, 'low') || active(field, 'high')
})
const rows: [keyof Sampling, string][] = [
  ['cap', 'Buffer cap (px)'],
  ['steps', 'Max steps'],
  ['shadows', 'Shadow samples'],
  ['group', 'Steps per light'],
  ['radius', 'Filter offset (px)'],
]
const busy = ref(false)
const error = ref('')
const report = shallowRef<Awaited<ReturnType<typeof measurePasses>>>()
const labels = {
  sky: 'Celestial sky',
  volume: 'Cloud layers',
  composite: 'Blend + terrain',
  combined: 'Combined draw',
}
const allowed = computed(
  () =>
    cloudy.value &&
    !s.split &&
    (s.method === 'B' || s.method === 'C') &&
    !study.playing &&
    stats.value?.atlas !== 'Unavailable',
)
function compare() {
  Object.assign(s, { quality: 'standard', method: 'B', other: 'C', split: true, divide: 50 })
}
function single(method: 'B' | 'C') {
  Object.assign(s, { method, other: method === 'B' ? 'C' : 'B', split: false })
}
function clearReport() {
  error.value = ''
  report.value = undefined
}
watch(
  [
    s,
    rebuild,
    study.view,
    () => [study.utcMs, study.landscape, study.moonlight, study.sunlight, study.playing],
  ],
  clearReport,
)
window.addEventListener('resize', clearReport)
onBeforeUnmount(() => window.removeEventListener('resize', clearReport))
async function time() {
  busy.value = true
  report.value = undefined
  error.value = ''
  try {
    report.value = await measurePasses(study, 24, lightingStudy && rebuild.value)
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'GPU timing unavailable.'
  } finally {
    busy.value = false
  }
}
</script>
<template>
  <p>{{ artStudy ? study.scene.detail : (notes[study.scene.id] ?? study.scene.detail) }}</p>
  <template v-if="lightingStudy">
    <ProfileLab v-if="integratedStudy" :study="study" />
    <template v-else-if="temporalStudy">
      <h3>Temporal reconstruction</h3>
      <p v-if="s.method === 'off'">Clear sky · Cloud textures released</p>
      <p v-else-if="s.method === 'A'">Transmission · Shared direct beam</p>
      <p v-else-if="s.method === 'C'">Dense reference · Luminous</p>
      <template v-else>
        <p>
          {{ temporalViews[s.temporalView] }} · {{ stats?.diffuseFormat ?? 'Off' }} ·
          {{ s.historyStrength }}% maximum history
        </p>
        <TemporalStatus :settings="s" />
      </template>
    </template>
    <template v-else-if="spatialStudy">
      <h3>Spatial reconstruction</h3>
      <p v-if="s.method === 'off'">Clear sky · Cloud textures released</p>
      <p v-else-if="s.method === 'A'">Transmission · Shared direct beam</p>
      <p v-else-if="s.method === 'C'">Dense reference · Configuration B</p>
      <template v-else>
        <p>
          {{ spatialViews[s.spatialView] }} · {{ stats?.diffuseFormat ?? 'Off' }} · Configuration B
          lighting
        </p>
        <p v-for="(view, i) in spatialPair(s).slice(0, s.split ? 2 : 1)" :key="i">
          <strong v-if="s.split">{{ i === 0 ? 'Left' : 'Right' }} · </strong
          >{{ spatialLabel(view) }}
        </p>
      </template>
    </template>
    <template v-else-if="optimizationStudy">
      <h3>Illumination and atmosphere</h3>
      <p v-if="s.method === 'off'">Clear sky · Cloud textures released</p>
      <p v-else-if="s.method === 'A'">Transmission · Shared direct beam</p>
      <p v-else-if="s.method === 'C'">Dense reference · Analytical · Phase B</p>
      <template v-else>
        <p>
          {{ baseLabel }} · {{ views[s.optView] }} · Linear · {{ stats?.diffuseFormat ?? 'Off' }}
        </p>
        <p v-for="(view, i) in optimizationPair(s).slice(0, s.split ? 2 : 1)" :key="i">
          <strong v-if="s.split">{{ i === 0 ? 'Left' : 'Right' }} · </strong
          >{{ optimizationLabel(view) }}
        </p>
        <p v-if="s.split">Close the comparison to time the left rendering alone.</p>
      </template>
    </template>
    <template v-else-if="reconstructionStudy">
      <h3>{{ adaptiveStudy ? 'Sampling' : 'Reconstruction' }}</h3>
      <p v-if="s.method === 'off'">Clear sky · Cloud textures released</p>
      <p v-else-if="s.method === 'A'">Transmission · Shared direct beam</p>
      <p v-else>
        {{ renderingLabel(s.lightingLeft) }} · {{ s.method === 'C' ? 'Reference' : baseLabel }} ·
        {{
          adaptiveStudy && s.samplingDiagnostic !== 'final'
            ? samplingViews[s.samplingDiagnostic]
            : outputs[s.diagnostic]
        }}
      </p>
      <dl class="ui-readings">
        <dt>Cloud precision</dt>
        <dd>{{ s.precision === 'byte' ? 'Force 8-bit' : 'Auto' }}</dd>
        <dt>Cloud buffer</dt>
        <dd>{{ stats?.diffuseFormat ?? 'Off' }}</dd>
        <template v-if="adaptiveStudy">
          <dt>Reconstruction</dt>
          <dd>Linear</dd>
          <dt>{{ s.split ? 'Left sampler' : 'Sampler' }}</dt>
          <dd>{{ samplerLabel(s) }}</dd>
          <template v-if="s.split"
            ><dt>Right sampler</dt>
            <dd>{{ samplerLabel(s, true) }}</dd></template
          >
        </template>
        <template v-else>
          <dt>{{ s.split ? 'Left filter' : 'Filter' }}</dt>
          <dd>{{ filters[s.filterLeft] }}</dd>
          <template v-if="s.split">
            <dt>Right filter</dt>
            <dd>{{ filters[s.filterRight] }}</dd>
          </template>
        </template>
      </dl>
      <p v-if="!adaptiveStudy && stats?.diffuseFormat === 'RGBA8'">
        Both filters keep faint light in the encoded 8-bit texture. Linear decodes each sample
        before blending.
      </p>
      <p v-if="s.split">
        Close the comparison to time the left {{ adaptiveStudy ? 'sampler' : 'filter' }} alone.
      </p>
    </template>
    <p v-if="integratedStudy">{{ profileLabel(s, 'left') }} · Blue noise 75% · Luminous</p>
    <p v-else-if="temporalStudy">
      {{ profileLabel(s, 'left') }} · Blue noise 75% · Luminous.
      <a href="/?phase=c544a" target="_blank" rel="noopener">Compare spatial methods in C.5.4.4a</a>
    </p>
    <p v-else-if="spatialStudy">
      {{ profileLabel(s, 'left') }} · One weather field and camera.
      <a href="/?phase=c543" target="_blank" rel="noopener">Compare lighting in C.5.4.3</a>
    </p>
    <p v-else-if="optimizationStudy">
      {{ profileLabel(s, 'left') }} · Both sides share the weather, time and resolution.
      <a href="/?phase=c542" target="_blank" rel="noopener">Compare sampling in C.5.4.2</a>
    </p>
    <p v-else-if="adaptiveStudy">
      {{ profileLabel(s, 'left') }} · Both sides share the same resolution.
      <a href="/?phase=c541" target="_blank" rel="noopener">Compare reconstruction in C.5.4.1</a>
    </p>
    <p v-else>
      {{ profileLabel(s, 'left') }} · Both sides use the same sampling quality.
      <a href="/?phase=c52" target="_blank" rel="noopener">Compare sampling in C.5.2</a>
    </p>
    <dl class="ui-readings" v-if="stats">
      <dt>Cloud textures · {{ s.split ? 'split' : 'solo' }}</dt>
      <dd>{{ (stats.bytes / 1048576).toFixed(2) }} MiB</dd>
      <template v-if="reconstructionStudy && stats.targets">
        <template v-if="adaptiveStudy"
          ><dt>Occupancy hierarchy</dt>
          <dd>
            {{ stats.boundsBytes ? (stats.boundsBytes / 1024).toFixed(2) + ' KiB' : 'Off' }}
          </dd></template
        >
        <template v-if="spatialStudy">
          <template v-if="!integratedStudy">
            <dt>Cloud caps in use</dt>
            <dd>{{ stats.widths.join(' / ') }} px</dd>
          </template>
          <dt>Noise tile</dt>
          <dd>{{ (stats.noiseBytes / 1024).toFixed(1) }} KiB</dd>
        </template>
        <dt>Captured sky</dt>
        <dd>{{ (stats.skyBytes / 1048576).toFixed(2) }} MiB</dd>
        <dt>Cloud density</dt>
        <dd>{{ (stats.densityBytes / 1048576).toFixed(2) }} MiB</dd>
        <dt>Diffuse buffers · {{ stats.targets }}</dt>
        <dd>{{ (stats.diffuseBytes / 1048576).toFixed(2) }} MiB</dd>
      </template>
      <dt>Shadow grid</dt>
      <dd>
        {{ stats.atlas
        }}<template v-if="stats.atlasBytes"> · {{ stats.atlasBytes / 1024 }} KiB</template>
      </dd>
    </dl>
  </template>
  <template v-else-if="morphologyStudy">
    <template v-if="s.axis === 'shape'">
      <button class="ui-button" @click="setAxis(s, 'sampling')">Compare sampling</button>
      <p>Use {{ profileLabel(s, 'left') }} for both views to isolate rendering quality.</p>
    </template>
    <template v-else>
      <button class="ui-button" @click="setAxis(s, 'shape')">Compare models</button>
      <p>Sampling {{ profileLabel(s, 'left') }}. Change the generator under Shape.</p>
    </template>
  </template>
  <template v-if="!lightingStudy && s.axis === 'sampling'">
    <label
      >Comparison<select
        class="ui-field"
        aria-label="Comparison profile"
        v-model="s.trial"
        @change="compare"
      >
        <option v-for="(value, key) in trials" :key="key" :value="key">{{ value.label }}</option>
      </select></label
    >
    <p>{{ trial.detail }}</p>
    <table class="lab-table">
      <thead>
        <tr>
          <th>Sampling</th>
          <th>{{ baseLabel }}</th>
          <th>{{ trial.label }}</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="[key, name] in rows" :key="key">
          <th>{{ name }}</th>
          <td>{{ base[key] }}</td>
          <td>
            <strong v-if="base[key] !== trial.config[key]">{{ trial.config[key] }}</strong><template
              v-else
              >{{ trial.config[key] }}</template
            >
          </td>
        </tr>
      </tbody>
    </table>
    <button class="ui-button" @click="compare">Compare with Standard</button>
    <div class="aim-row">
      <button class="carbon-button" @click="single('B')">B · {{ baseLabel }}</button>
      <button class="carbon-button" @click="single('C')">C · {{ trial.label }}</button>
    </div>
  </template>
  <h3>GPU time</h3>
  <p v-if="temporalStudy">Paused measurements draw fresh frames and exclude live history reuse.</p>
  <p v-if="!cloudy">No cloud passes. Choose a cloudy scene to measure.</p>
  <p v-else-if="stats?.atlas === 'Unavailable'">
    The requested grid cannot be measured here. Select
    {{ optimizationStudy ? 'Analytical' : 'Analytical or Existing' }}.
  </p>
  <p v-else-if="!allowed">
    {{
      s.axis === 'shape' || lightingStudy
        ? 'Pause on a single cloudy view or Reference to measure.'
        : 'Pause and choose a single B or C view to measure.'
    }}
  </p>
  <label v-if="stats?.atlasBytes"
    >Rebuild grid for each draw<input type="checkbox" v-model="rebuild" :disabled="busy"
  /></label>
  <button class="ui-button" :disabled="busy || !allowed" @click="time">
    {{ busy ? 'Measuring…' : 'Measure passes' }}
  </button>
  <div role="status">
    <p v-if="error">{{ error }}</p>
    <template v-if="report">
      <table class="lab-table">
        <thead>
          <tr>
            <th>GPU · ms</th>
            <th>Median</th>
            <th>p95</th>
          </tr>
        </thead>
        <tbody>
          <tr v-if="report.field">
            <th>Shadow grid</th>
            <td>{{ report.field.median.toFixed(2) }}</td>
            <td>{{ report.field.p95.toFixed(2) }}</td>
          </tr>
          <tr v-for="(name, key) in labels" :key="key">
            <th>{{ name }}</th>
            <td>{{ report[key].median.toFixed(2) }}</td>
            <td>{{ report[key].p95.toFixed(2) }}</td>
          </tr>
        </tbody>
      </table>
      <p v-if="stats?.atlasBytes">
        {{
          report.field
            ? 'Combined includes a fresh shadow grid for each draw.'
            : 'Combined reuses the paused shadow grid.'
        }}
      </p>
      <p>
        24 samples of three draws each, in ms per draw. Combined is timed separately. Excludes
        atmosphere preparation and display refresh.
      </p>
    </template>
  </div>
</template>
