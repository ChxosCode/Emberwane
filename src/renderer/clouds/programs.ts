import field from './field.glsl?raw'
import environment from './environment.glsl?raw'
import interaction from './interaction.glsl?raw'
import illumination from '../shaders/illumination.glsl?raw'
import stars from '../shaders/stars.vert.glsl?raw'

export const weatherResponse = environment + '\n' + interaction
export const weatherStars = [field, illumination, weatherResponse, stars].join('\n')

// Direct loss is already in the shutter and packet energies. Only change
// the contrast of the physical ray before any lens or tracking movement.
export const weatherMotions = [
  illumination,
  '#define MORPHOLOGY 1\n#define ARTISTIC_STUDY 1',
  field,
  weatherResponse,
  `float movingBackground(vec3 d) {
      if(!weatherLit || d.y<=0.)return sceneMagnitude(d);
      return weatherMagnitude(d,beamAt(d,1.e5,32));
    }
    #define sceneMagnitude movingBackground`,
].join('\n')
