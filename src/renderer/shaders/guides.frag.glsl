uniform float guideAlpha;
uniform vec3 moon;
uniform float moonRadius;
uniform vec3 sun;
uniform float sunRadius;
uniform vec2 diskScale;
varying vec3 ray;
varying vec3 stroke;
varying vec3 distances;

void main(){
  // The landscape composites after this annotation. Avoid
  // drawing above the projected disks or on the ground in a clear scene.
  vec3 dir = normalize(ray);
  float aa = max(.08,.55*fwidth(distances.z));
  vec2 factor = diskScale;
  if (dir.y<=0. || distance(dir,moon)<moonRadius*factor.y || distance(dir,sun)<sunRadius*factor.x) discard;
  bool selected = stroke.x>.5;
  bool trace = stroke.x>1.5;
  float radius = trace ? (stroke.x>2.5 ? 1.05 : .69) : (selected ? .67 : .47);
  float coverage = 1.-smoothstep(radius-aa,radius+aa,abs(distances.z));
  if (stroke.y>.5) coverage *= smoothstep(1.8,5.,distances.x);
  if (stroke.z>.5) coverage *= smoothstep(1.8,5.,distances.y);
  if (trace && stroke.x<2.5) {
    float dash = abs(mod(distances.x,11.)-3.1);
    coverage *= 1.-smoothstep(3.1-aa,3.1+aa,dash);
  }
  float day = smoothstep(-.17,.1,sun.y);
  vec3 ordinary = mix(vec3(.56,.83,.88),vec3(.08,.16,.29),day);
  vec3 highlight = mix(vec3(.53,.94,.87),vec3(.0,.23,.25),day);
  vec3 trail = mix(vec3(1.,.71,.37),vec3(.4,.15,.04),day);
  float alpha = min(trace ? .94 : .84,guideAlpha*(selected ? 1.72 : .82));
  alpha *= coverage * smoothstep(.0,.085,dir.y);
  gl_FragColor = vec4(trace?trail:(selected?highlight:ordinary),alpha);
}
