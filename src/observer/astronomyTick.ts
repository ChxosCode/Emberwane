import { eclipseAt } from '../astronomy/lunarEclipse'

// Startup and guided skies normally have whole-second epochs. Imported
// observations can anchor their meteor and weather grids between seconds.
// Align the eclipse snapshot with the first displayed second of each stage
// without moving those grids or changing samples on uneclipsed nights.
let lastSecond = NaN
let inShadow = false
export function astronomyTick(epochUtcMs: number, utcMs: number, eclipses?: 1) {
  const tick = Math.floor((utcMs - epochUtcMs) / 1000)
  if (!eclipses || epochUtcMs % 1000 === 0) return tick
  const second = Math.floor(utcMs / 1000) * 1000
  if (second !== lastSecond) {
    inShadow = eclipseAt(second).phase !== 'clear' || eclipseAt(second - 1000).phase !== 'clear'
    lastSecond = second
  }
  return inShadow ? (second - epochUtcMs) / 1000 : tick
}
