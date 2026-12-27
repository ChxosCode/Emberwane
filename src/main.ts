import { createApp } from 'vue'
import '@fontsource-variable/outfit'
import './style.css'
import './styles/editors.css'
import { trackKeyboard } from './observer/keyboardViewport'
import App from './App.vue'
import './styles/carbon.css'
import './styles/workspaces.css'

declare global {
  interface Window {
    startEmberwane(mount: () => void): void
  }
}

window.startEmberwane(() => {
  const app = createApp(App)
  app.onUnmount(trackKeyboard())
  app.mount('#app')
})
