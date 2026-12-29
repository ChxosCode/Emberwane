// All directions are in angular degrees in the local sky plane. The
// appearance clock and the projected sky can be held independently.
uniform vec4 comaSigma, comaWeight;
uniform vec4 tailProfile; // dust extent, plasma extent, dust gain, plasma gain
uniform float comaFlux, shellPhase, ionPhase;

// Four normalized lobes share a single integrated coma flux. Arc and jet
// modulation has zero angular mean on each annulus. Preserve light as the
// pixel footprint grows and suppress features smaller than a pixel.
float comaDensity(vec2 p, float r, float pixel, bool hale, bool neo, bool refine) {
  float size=comaSigma.w;
  if (r>6.*(size+pixel)) return 0.;
  vec4 variance=comaSigma*comaSigma+vec4(.29*pixel*pixel);
  vec4 flux=comaWeight*exp((-.5*r*r)/variance)/(6.2831853*variance);
  float u=r/size;
  vec2 d=p/max(r,1e-7);
  float angle=shellPhase-3.4*u;
  float jet=dot(d,vec2(cos(angle),sin(angle)));
  float fan=2.*jet*jet-1.;
  float arc=cos(23.*u-2.*shellPhase)*d.y;
  if (refine && hale) {
    // Nested sunward arcs. Both angular harmonics integrate to zero.
    float ripple=cos(22.*u-2.*shellPhase+.8*sin(5.*u-shellPhase));
    arc=ripple*(.38*(d.y*d.y-d.x*d.x)-.94*d.y);
  }
  float fine=(1.-smoothstep(.038,.23,pixel/size))*smoothstep(.0,.14,u);
  float strength=(hale?.34:neo?.21:.16)*fine;
  float inner=flux.y*(1.+strength*(jet+.59*fan));
  float diffuse=flux.z*(1.+.22*d.y*smoothstep(.03,.4,u)+strength*(.38*fan+.66*arc));
  return comaFlux*(flux.x+inner+diffuse+flux.w);
}

vec3 comaTint(float r, bool neo) {
  vec3 outer=neo?vec3(.84,1.,.938):vec3(.87,.98,1.);
  return mix(vec3(1.,.985,.949),outer,smoothstep(.05,1.,r/comaSigma.w));
}
