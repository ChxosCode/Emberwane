import { createApp } from 'vue'
import '@fontsource-variable/outfit'
import '../../../src/style.css'
import Viewer from './Viewer.vue'
import { recordClip } from '../video'

declare global {
  interface Window {
    recordAurora(durationMs: number): Promise<string>
  }
}

createApp(Viewer).mount('#app')
window.recordAurora = async (durationMs) => {
  const canvas = document.querySelector<HTMLCanvasElement>('canvas[aria-label="Night sky"]')
  if (!canvas || !Number.isFinite(durationMs) || durationMs <= 0)
    throw Error('Invalid recording request')
  const result = await recordClip(
    canvas,
    durationMs,
    () => {},
    () => {
      if (document.hidden || !canvas.isConnected || canvas.getAttribute('aria-busy') === 'true')
        throw Error('Interrupted recording')
    },
  )
  return 'data:' + result.mimeType + ';base64,' + result.base64
}
