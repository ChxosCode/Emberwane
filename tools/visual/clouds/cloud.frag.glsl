varying vec3 ray;
uniform sampler2D weather;
uniform highp sampler3D billow;
uniform vec2 salt;
uniform vec4 lowDeck, highDeck; // amount, vertical depth, base, extent (km)
uniform vec4 lowWind, highWind; // xz displacement, spatial period, evolution
uniform vec2 gapSlope;
uniform vec4 clearing;          // center xz, radius, deck index
uniform int technique;          // 1 layered, 2 hybrid, 3 both volumetric
uniform float urban;

vec3 toward;
float mu;
float day;
float night;
float lunar;
vec3 flashLightRGB;
vec3 curtainGlow;
vec3 outputLight;
float beam;
float randomOffset;

// Coarse coverage is shared by all methods, anchored in the weather's
// rest frame. A gap removes density, not light in screen coordinates.
float footprint(vec2 point,bool high,float level,bool detail){
  vec4 w=high?highWind:lowWind;
  float amount=high?highDeck.x:lowDeck.x;
  if(amount<=0.)return 0.;
  vec2 pos=point-w.xy;
  float gap=1.;
  if(clearing.w==(high?2.:1.)){
    float r=distance(pos,clearing.xy+gapSlope*(level-.5))/clearing.z;
    gap=smoothstep(.68,1.24,r);
  }
  vec2 q=pos/w.z;
  if(high) q=mat2(.72,.69,-.69,.72)*q*vec2(.49,2.25);
  vec2 uv=q/12.+(high?salt.yx+.35:salt);
  vec4 twist=textureLod(weather,uv*.43+vec2(.157,.079),0.);
  uv+=(twist.rg-.5)*(high?.032:.024);
  vec4 map=textureLod(weather,uv,0.);
  float broad=high?map.g:map.r;
  // Morph between fixed fields without scrolling the large-scale pattern.
  float small=detail ? textureLod(weather,uv*2.7+vec2(.003,-.007)*w.w,0.).b : .5;
  float field=broad+.115*(small-.5)+.055*(map.a-.5);
  float contrast=high?.35:.31;
  float threshold=1.-amount;
  float mask=smoothstep(threshold-contrast*.44,threshold+contrast,field);
  mask=mix(mask,1.,smoothstep(.88,1.,amount));
  float filaments=high? .48+.42*map.b+.28*(small-.5):.64+.36*map.b;
  return gap*mask*filaments*smoothstep(0.,.1,amount);
}

float density(vec3 p,float h,bool high,bool detail){
  vec4 w=high?highWind:lowWind;
  float cover=footprint(p.xz,high,h,detail);
  if(cover<=.001)return 0.;
  vec3 uv=vec3((p.xz-w.xy)/w.z, h*.56);
  uv=uv*.47+vec3(salt, w.w*.018);
  if(high)uv.xy=mat2(.72,.69,-.69,.72)*uv.xy*vec2(.35,2.9);
  float mass=textureLod(billow,uv,0.).r;
  if(detail){
    float fine=textureLod(billow,uv*3.81+.06*w.w,0.).r;
    mass+=.52*(fine-.5);
  }
  float edges=detail ? textureLod(billow,uv*12.5-w.w*.03,0.).r : .5;
  // Finer erosion near the boundary of the higher sample-count volume.
  if(detail && technique==3){
    edges+=.44*(textureLod(billow,uv*28.+w.w*.012,0.).r-.5);
    mass+=.40*(edges-.50);
  }
  float cap=high?.94:.25+.86*cover;
  cap+=.27*(mass-.5);
  float bottom=(mass-.5)*.2;
  float profile=smoothstep(bottom,bottom+.12,h)*(1.-smoothstep(cap-.29,cap,h));
  float shape=profile*cover;
  // Wisps and stacked lobes break up the projected edges of the bank.
  float erosion=(mass-.56)*.96+(edges-.53)*.27;
  return max(0.,shape+erosion*min(1.,shape*2.15))*1.46;
}

// March a short, expanding shadow ray toward the dominant disk. C also
// estimates the softer, higher-order component on a longer path.
float shadowDepth(vec3 p,float h,bool high){
  vec4 deck=high?highDeck:lowDeck;
  float sum=0.,last=0.;
  int count=technique==3?5:2;
  for(int j=1;j<=5;j++){
    if(j>count)break;
    float t=float(j)/float(count);
    float end=t*t*(technique==3?1.58:1.04);
    float s=.5*(last+end);
    vec3 q=p+toward*(s*deck.w);
    float level=h+toward.y*s;
    if(level>=1.||level<0.)break;
    sum+=density(q,level,high,false)*(end-last);
    last=end;
  }
  return deck.y*sum;
}

vec3 lighting(float h,float shade,vec3 lightColor,float glow){
  float e=exp(-shade);
  float scattered=.27*exp(-.31*shade);
  if(technique==3)scattered+=.115*exp(-.075*shade);
  float diffuse=.36+.66*h;
  float rim=hg(mu,.68)*.058+hg(mu,-.24)*.32;
  if(technique==3)rim=.032*hg(mu,.81)+.085*hg(mu,.49)+.34*hg(mu,-.28);
  vec3 direct=lightColor*((rim+.21)*e+scattered)*glow;
  vec3 ambient=vec3(.23,.32,.45)*day*diffuse;
  ambient+=vec3(.012,.018,.040)*(1.-night)*(1.-day)*diffuse;
  ambient+=night*(vec3(.0016,.0022,.0044)*diffuse+urban*vec3(.106,.061,.041)*(.62+.65*h+.25*scattered));
  ambient+=night*(vec3(.019,.028,.052)*lunar*diffuse+(curtainGlow+flashLightRGB)*(.36+1.22*h+scattered));
  // Compress highlights before storing the bounded display study.
  vec3 energy=direct+ambient;
  return 1.-exp(-energy);
}

void accumulate(float dt,vec3 source){
  float weight=1.-exp(-dt);
  outputLight+=beam*weight*source;
  beam*=1.-weight;
}

void layer(vec3 d,bool high){
  vec4 deck=high?highDeck:lowDeck;
  if(deck.x<=0.||deck.y<=0.||beam<.002)return;
  float first=distanceToHeight(d.y,deck.z);
  float last=distanceToHeight(d.y,deck.z+deck.w);
  float mid=distanceToHeight(d.y,deck.z+.5*deck.w);
  float midHeight=deck.z+.5*deck.w;
  float localUp=(radius*toward.y+mid*dot(d,toward))/(radius+midHeight);
  vec3 sunbeam=incident(midHeight,localUp);
  float power=night>.5 ? .14*lunar*smoothstep(.5,1.,night):1.24*(1.-smoothstep(.28,.5,night));
  // In the reference volume a high bank can intercept direct illumination
  // of the low deck. Take one slant sample above the midpoint of this ray.
  if(technique==3&&!high&&highDeck.x*highDeck.y>0.&&localUp>.01){
    float range=distanceToHeight(localUp,highDeck.z+.5*highDeck.w-midHeight);
    vec2 point=d.xz*mid+toward.xz*range;
    float veil=footprint(point,true,.5,true)*highDeck.y;
    power*=mix(1.,.32+.68*exp(-veil/max(.08,localUp)),smoothstep(.03,.24,localUp));
  }
  // A slant ray through clear foreground air softens distant shapes.
  float farFade=1.-smoothstep(high?70.:20.,high?210.:90.,first);
  if(farFade<=0.)return;
  float strength=deck.y*farFade/deck.w;
  if(technique==1||(technique==2&&high)){
    vec2 q=d.xz*mid;
    float cover=footprint(q,high,.5,true);
    if(cover<=.001)return;
    float forward=footprint(q+toward.xz*deck.w*.42,high,.5,true);
    float shade=(.18*cover+.34*forward)*deck.y;
    vec3 light=lighting(.42+.38*(1.-cover),shade,sunbeam,power);
    accumulate(cover*(last-first)*strength,light);
  }else{
    int count=technique==2?22:(high?18:44);
    float stride=(last-first)/float(count);
    for(int i=0;i<44;i++){
      if(i>=count||beam<.002)break;
      float s=first+(float(i)+randomOffset)*stride;
      vec3 p=d*s;
      float level=clamp((heightAt(p)-deck.z)/deck.w,0.,1.);
      float rho=density(p,level,high,true);
      if(rho<=.002)continue;
      float shade=power>.001 ? shadowDepth(p,level,high) : deck.y*(1.-level)*rho;
      vec3 color=sunbeam;
      if(technique==3){
        float altitude=deck.z+level*deck.w;
        color=incident(altitude,(radius*toward.y+dot(p,toward))/(radius+altitude));
      }
      accumulate(strength*stride*rho,lighting(level,shade,color,power));
    }
  }
}

void main(){
  vec3 d=normalize(ray);
  if(d.y<=0.){gl_FragColor=vec4(0.,0.,0.,1.);return;}
  // Fixed screen-space quadrature jitter. Neither pause nor replay depends
  // on the history of submitted frames.
  randomOffset=.5+.38*(fract(dot(floor(gl_FragCoord.xy),vec2(.75487766,.56984029)))-.5);
  night=1.-smoothstep(-.15,-.04,sun.y);
  day=smoothstep(-.075,.32,sun.y);
  lunar=moonRadius>0.?smoothstep(-.01,.23,moon.y)*moonPhase*moonPhase:0.;
  toward=night>.5?moon:sun;
  mu=clamp(dot(d,toward),-1.,1.);
  flashLightRGB=vec3(0.);
  if(flashScale>0.){
    vec4 flash=flashAt(d);
    float stops=flashStops(skyAt(d).r,max(0.,flash.a));
    flashLightRGB=clamp(flash.rgb/max(1e-16,flash.a),.4,1.5)*min(.33,.017*stops);
  }
  curtainGlow=vec3(0.);
  if(auroraWeights.x+auroraWeights.y>0.){
    float gain=skyAt(d).r-auroraMagnitude(d,skyAt(d).r);
    curtainGlow=vec3(.0017,.0072,.0043)*min(3.,max(0.,gain));
  }
  outputLight=vec3(0.);
  beam=1.;
  layer(d,false);
  layer(d,true);
  gl_FragColor=vec4(sqrt(clamp(outputLight,0.,1.)),beam);
}
