uniform vec3 sun;
uniform vec2 tableSize;
// Integrate single scattering on a curved viewing path. Cache by view
// elevation and azimuth relative to the Sun. The square spacing resolves
// the approaching horizon and forward lobe even at low solar elevations.
void main(){
  vec2 uv=(gl_FragCoord.xy-.5)/(tableSize-1.);
  float angle=pi*uv.x*uv.x,up=uv.y*uv.y;
  float h=sqrt(max(0.,1.-up*up));
  vec3 d=vec3(h*cos(angle),up,h*sin(angle));
  vec3 light=vec3(sqrt(max(0.,1.-sun.y*sun.y)),sun.y,0.);
  float c=clamp(dot(d,light),-1.,1.);
  vec3 phaseR=rayleigh*(.75*(1.+c*c));
  vec3 phaseA=vec3(.067,.071,.077)*(.90*hazeAmount*hg(c,.79));
  float lengthKm=distanceToHeight(up,95.);
  vec3 sum=vec3(0.),path=vec3(0.);
  float last=0.;
  for(int i=1;i<=32;i++){
    float t=float(i)/32.;
    float end=lengthKm*t*t,ds=end-last;
    vec3 p=d*(last+.5*ds);
    float alt=heightAt(p);
    float z=(radius*sun.y+dot(p,light))/(radius+alt);
    vec3 layer=vec3(exp(-alt/8.),exp(-alt/1.2),max(0.,1.-abs(alt-25.)/15.))*ds;
    vec3 trans=exp(-airLossRGB(path+.5*layer));
    sum+=trans*incident(alt,z)*(phaseR*layer.x+phaseA*layer.y);
    path+=layer;
    last=end;
  }
  // A fitted ambient fill for higher orders, not a multiple scattering LUT.
  float daylight=smoothstep(-.11,.33,sun.y);
  sum+=vec3(.15,.21,.31)*(1.-exp(-airLossRGB(path)))*daylight;
  vec3 exposed=sum*mix(1.8,1.05,daylight);
  vec3 sky=pow(1.-exp(-exposed*vec3(.75,.92,1.24)),vec3(.53));
  gl_FragColor=vec4(sky,1.);
}
