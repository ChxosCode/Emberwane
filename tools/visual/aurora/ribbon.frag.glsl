varying vec4 samplePoint;
varying float weight;
void main(){
  vec3 light=emission(samplePoint.x,samplePoint.y,samplePoint.z,samplePoint.w);
  // Across the tangent of a returning fold a single pixel can cover many
  // rays. Roll off the unresolved sliver before accumulating both faces.
  float extent=length(vec2(dFdx(samplePoint.x),dFdy(samplePoint.x)));
  float cover=1.-smoothstep(.015,.070,extent);
  gl_FragColor=vec4(light*cover*weight,1.);
}
