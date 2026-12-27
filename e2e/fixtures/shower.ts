import { createApp } from 'vue'
import '@fontsource-variable/outfit'
import '../../src/style.css'
import '../../src/styles/editors.css'
import App from '../../src/App.vue'
import '../../src/styles/carbon.css'
import '../../src/styles/workspaces.css'
import { trackKeyboard } from '../../src/observer/keyboardViewport'
import { prepareShower } from '../../src/simulation/showers'
import { perseidNumericalDefinition } from '../../src/simulation/showers/perseidNumerical'
import { perseidMorning } from '../../src/simulation/showers/perseidBench'
import {
  testEpoch,
  testShower,
  testSite,
  numericalOnlyShower,
} from '../../src/simulation/showers/fixture'

// A separate Vite entry drives the real components, renderer and workers.
// No query parameter or test catalog is available on the production route.
const empiricalOnly = prepareShower({
  ...testShower,
  calibrationVersion: 3,
  models: { ...testShower.models, thermal: null, classical: null },
})
const perseids = location.hash === '#perseids'
const app = createApp(App, {
  start: {
    shower: perseids
      ? perseidNumericalDefinition
      : location.hash === '#numerical'
        ? numericalOnlyShower
        : location.hash === '#empirical'
          ? empiricalOnly
          : testShower,
    observation: perseids
      ? { epochUtcMs: perseidMorning.start, site: perseidMorning.site }
      : { epochUtcMs: testEpoch, site: testSite },
    seed: 837294,
    playing: false,
    view: { azimuth: 15, altitude: 45, fov: 72 },
  },
})
app.onUnmount(trackKeyboard())
app.mount('#app')
