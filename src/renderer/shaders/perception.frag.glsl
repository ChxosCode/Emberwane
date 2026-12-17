uniform sampler2D surroundings;

void main() {
  vec4 sky = texelFetch(surroundings, ivec2(gl_FragCoord.xy), 0);
  gl_FragColor = vec4(perceivedDiffuse(sky.rgb), sky.a);
}
