import { createApp } from 'vue'
import '@fontsource-variable/outfit'
import '../../src/style.css'
import '../../src/styles/editors.css'
import App from '../../src/App.vue'
import '../../src/styles/carbon.css'
import '../../src/styles/workspaces.css'
import { trackKeyboard } from '../../src/observer/keyboardViewport'

type ScenarioControls = Pick<
  InstanceType<typeof App>,
  | 'captureScenario'
  | 'captureWorkspace'
  | 'restoreWorkspace'
  | 'activateScenario'
  | 'cancelActivation'
>
declare global {
  interface Window {
    scenarios: ScenarioControls
  }
}

// Only this development fixture exposes the mounted component to Playwright.
// Exercise the in-memory API independently of automatic persistence. The
// checkpoint journeys use the normal entry point and real IndexedDB.
const app = createApp(App, { manualCheckpoints: true })
app.onUnmount(trackKeyboard())
const { captureScenario, captureWorkspace, restoreWorkspace, activateScenario, cancelActivation } =
  app.mount('#app') as InstanceType<typeof App>
window.scenarios = {
  captureScenario,
  captureWorkspace,
  restoreWorkspace,
  activateScenario,
  cancelActivation,
}
