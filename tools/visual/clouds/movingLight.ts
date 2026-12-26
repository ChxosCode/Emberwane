import { interactionStudy } from './weather'
import field from '../../../src/renderer/clouds/field.glsl?raw'
import environment from '../../../src/renderer/clouds/environment.glsl?raw'
import interaction from './interaction.glsl?raw'

// Direct loss is already in the shutter and packet energies. Only change
// the contrast of the physical ray before any lens or tracking movement.
export function movingLight(clear: string) {
  if (!interactionStudy) return clear
  return [
    clear,
    '#define MORPHOLOGY 1\n#define ARTISTIC_STUDY 1',
    field,
    environment,
    interaction,
    `float movingBackground(vec3 d) {
      if(!weatherLit || d.y<=0.)return sceneMagnitude(d);
      return weatherMagnitude(d,beamAt(d,1.e5,32));
    }
    #define sceneMagnitude movingBackground`,
  ].join('\n')
}
