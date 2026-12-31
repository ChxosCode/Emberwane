import { inject } from '../studyPlugin.ts'

// Read the reactive comparison control on the immutable light snapshot.
// Paused reference switches recalculate the same UTC with the common
// production geometry and never edit the observation or its saved settings.
export function transformEnvironment(source: string) {
  return (
    "import {display as lunarDisplay} from '../../../tools/visual/lunar/display.ts'\n" +
    inject(
      source,
      'conditions.lunarEclipses ? eclipseFor(sky, moon) : null',
      '!lunarDisplay.reference ? eclipseFor(sky, moon) : null',
    )
  )
}
