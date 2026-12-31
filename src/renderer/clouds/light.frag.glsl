varying vec3 ray;

uniform bool airLit;
#ifdef PROFILE_VOLUME
const int shadows=1;
#else
uniform int shadows;
#endif
#ifndef ADAPTIVE_STUDY
uniform int samples;
uniform int lightGroup;
float localMass;
#endif
uniform bool transmissionOnly;
uniform float urban;
#ifdef RECONSTRUCTION_STUDY
uniform bool storeLinear;
#endif

float phaseGlow(float c,float g){
  float v=max(.01,1.+g*g-2.*g*c);
  return (1.-g*g)/(v*sqrt(v));
}

// Unit source above this sample. Query Phase B with the local vertical.
// The higher deck can intercept either incoming beam.
float legacyShadow;
vec3 legacyDirect;
vec3 diskLight(vec3 p,float h,vec3 source,int k,vec3 d,float level){
  float up=(siteRadius*source.y+dot(source,p))/(siteRadius+h);
  vec3 incident=incidentLight(h,up);
  if(max(incident.r,incident.b)<.0001)return vec3(0.);
  if(k==0 && decks[1].y>0. && up>-.02){
    float t=distanceToLayer(decks[1].z+.5*decks[1].w-h,max(up,0.));
    float ice=density(1,p.xz+source.xz*t,.5)*decks[1].y;
    incident*=mix(1.,.14+.86*exp(-ice/max(up,.065)),smoothstep(-.02,.04,up));
  }
  vec4 l=decks[k];
  float shade=0.,last=0.;
  if(k==1){
    shade=.43*l.y*density(k,p.xz+source.xz*l.w*.36,.5);
  }else{
    float extent=min(1.6,(1.-level)/max(.05,up));
    for(int i=1;i<=shadows;i++){
      float t=float(i)/float(shadows);
      float end=t*t*extent,mid=.5*(end+last);
      float y=level+up*mid;
      if(y>=0.&&y<=1.)shade+=(end-last)*density(0,p.xz+source.xz*l.w*mid,y)*l.y;
      last=end;
    }
  }
  // The receiver sits inside a cell of finite optical thickness. Use
  // its own density near the probe to soften transitions to empty space.
  if(k==0)shade=mix(shade,localMass*l.y*max(.03,.82-level),.36);
  float c=dot(d,source);
  float forward=.045*phaseGlow(c,.76)+.12*phaseGlow(c,.41)+.24*phaseGlow(c,-.25);
  legacyShadow=max(legacyShadow,1.-exp(-shade));
  legacyDirect=incident*(forward+.19)*exp(-shade);
  // Approximate broad multiple scattering and the forward rim separately.
  return incident*((forward+.19)*exp(-shade)+.24*exp(-.38*shade)+.10*exp(-.09*shade));
}

vec3 ambient;
float daylight,lunar;
vec3 shadeCloud(vec3 p,vec3 d,int k,float level){
  float h=decks[k].z+level*decks[k].w;
  float up=(siteRadius*sun.y+dot(sun,p))/(siteRadius+h);
  legacyShadow=0.;
  vec3 directional=vec3(0.);
  float fill=.3+.72*level;
  vec3 light=ambient*(.73+.45*level);
  if(airLit && sun.y>-.21){
    vec3 skylight=fillAt(h,up);
    light+=fill*(vec3(.18,.26,.41)*daylight+skylight*1.9);
    legacyDirect=vec3(0.);
    vec3 direct=diskLight(p,h,sun,k,d,level);
    vec3 warmth=mix(vec3(1.05,.75,.60),vec3(1.05,1.,.99),smoothstep(.0,.26,up));
    directional+=legacyDirect*warmth*1.33*smoothstep(-.19,-.03,sun.y);
    light+=direct*warmth*1.33*smoothstep(-.19,-.03,sun.y);
  }
  if(airLit && lunar>.0001){
    legacyDirect=vec3(0.);
    light+=lunar*(vec3(.015,.025,.049)*fill+
         diskLight(p,h,moon,k,d,level)*vec3(.066,.095,.156));
    directional+=lunar*legacyDirect*vec3(.066,.095,.156);
  }
  // Broad variations in how much of the overhead sky reaches the
  // underside. Tie these to the field's moving coordinates.
  if(k==0){
    vec2 q=p.xz*form[0].y;
    float soft=pattern(q*.074+offsets[1].xy).r;
    float fine=pattern(q*.221+offsets[2].xy).b;
    float variation=.7*(soft-.5)+.4*(fine-.5);
    directional*=1.+variation*(form[0].x>1.5?.64:.39)*(1.-level);
    light*=1.+variation*(form[0].x>1.5?.64:.39)*(1.-level);
  }
#ifdef LIGHT_STUDY
  if(diagnostic==3)return vec3(legacyShadow);
  if(diagnostic==1)light=directional;
  if(diagnostic==2)light=max(light-directional,vec3(0.));
#endif
  return 1.-exp(-light);
}

void main(){
  vec3 d=normalize(ray);
  if(d.y<0.){gl_FragColor=vec4(0.,0.,0.,1.);return;}
  if(transmissionOnly){gl_FragColor=vec4(0.,0.,0.,beamAt(d,1e5,64));return;}
  #ifdef SPATIAL_STUDY
  if(spatialView==5){
    float phase=spatialOffset(d,floor(gl_FragCoord.xy));
    float value=.5+offsetAlong(d,0.,0,phase);
    gl_FragColor=vec4(vec3(storeLinear?value:sqrt(value)),1.);
    return;
  }
  #endif
  daylight=smoothstep(-.06,.32,sun.y);
  float night=1.-smoothstep(-.15,-.04,sun.y);
  lunar=moonRadius>0.?smoothstep(.0,.23,moon.y)*moonPhase*moonPhase*eclipseLight*(1.-smoothstep(-.11,.04,sun.y)):0.;
  #ifdef D2_INTERACTION
  if(weatherLit)ambient=bankAmbient(d,night,daylight,urban);
  else
  #endif
  {
  ambient=mix(vec3(.0012,.0019,.0041)+vec3(.114,.063,.032)*urban,
        vec3(.010,.016,.036)*(1.-daylight),1.-night);
  if(flashScale>0.){
    vec4 flash=flashAt(d);
    float stops=flashStops(skyAt(d).r,max(0.,flash.a));
    ambient+=clamp(flash.rgb/max(1e-16,flash.a),.4,1.5)*min(.29,.015*stops);
  }
  if(auroraWeights.x+auroraWeights.y>0.){
    float mag=skyAt(d).r;
    ambient+=vec3(.0017,.0072,.0043)*min(3.,mag-auroraMagnitude(d,mag));
  }
  }
  // Stratify the volume integral in space. A paused sample has no
  // dependence on frame history. The direct beam is always unjittered.
  vec2 pixel=floor(gl_FragCoord.xy);
  // Mix the interleaved pixel pattern with a spatial hash so that
  // aligned thin layers do not form repeating stripes.
  vec3 random=fract(pixel.xyx*vec3(.1031,.1030,.0973));
  random+=dot(random,random.yzx+33.33);
  float jitter=fract((random.x+random.y)*random.z)-.5;
  float beam=1.;
  vec3 lit=vec3(0.);
#ifdef ADAPTIVE_STUDY
  MarchStats stats;
  beam=marchLow(d,pixel,lit,stats);
  #ifdef TEMPORAL_STUDY
    float lowBeam=beam;
  #endif
  if(sampleView!=0){
    if(decks[1].y>0. && beam>=.0001)beam*=exp(-depthAlong(1,d,1e5,1));
    float v=readMarch(stats,beam,d);
    gl_FragColor=vec4(storeLinear?vec3(v):vec3(sqrt(max(0.,v))),beam);
    return;
  }
  const int firstDeck=1;
#else
  const int firstDeck=0;
#endif
  for(int k=firstDeck;k<2;k++){
    vec4 l=decks[k];
    if(l.y<=0.||beam<.0001)continue;
    vec2 range=limits(k,d.y,1e5);
    // Thin high ice and a cheaper distant volume. No cutoff at a
    // fixed distance. Distant layers still extinguish the direct ray.
    int count=k==1?1:int(mix(float(samples),float(samples)*.7,smoothstep(40.,180.,range.x)));
    float stride=(range.y-range.x)/float(count);
    // Integrate extinction at every step. Only the slowly changing
    // illumination is evaluated at the optical centroid of each group.
    // Reference uses a separate light sample at every occupied step.
    int groupSize=k==1?1:lightGroup;
    for(int begin=0;begin<count;begin+=groupSize){
      int stop=min(count,begin+groupSize);
      float weight=0.,moment=0.,mass=0.;
      for(int i=begin;i<stop;i++){
        float t=range.x+(float(i)+.5+(k==0?.94*(fract(jitter+.5+float(i)*.382)-.5):0.))*stride;
        float h=levelAt(d.y,t,l);
        float rho=density(k,d.xz*t,h);
        if(rho<=0.)continue;
        float pass=exp(-rho*stride*l.y/l.w);
        float scatter=beam*(1.-pass);
        weight+=scatter;
        moment+=scatter*t;
        mass+=scatter*rho;
        beam*=pass;
        if(beam<.0001)break;
      }
      if(weight>.000001){
        float s=moment/weight;
        localMass=mass/weight;
#ifdef LIGHT_STUDY
        lit+=weight*studyGroup(d,s,k,levelAt(d.y,s,l));
#else
        lit+=weight*shadeCloud(d*s,d,k,levelAt(d.y,s,l));
#endif
      }
      if(beam<.0001)break;
    }
  }
#ifdef LIGHT_STUDY
  float opacity=max(1.e-6,1.-beam);
  #ifdef OPTIMIZATION_STUDY
  if(diagnostic==7||diagnostic==8||diagnostic==9)lit=clamp(lit/opacity,0.,1.);
  if(diagnostic==11)lit=clamp(log2(1.+max(lit/opacity,vec3(0.)))*.25,0.,1.);
  if(diagnostic==12)lit=vec3(min(1.,lightWork/4.));
  if(diagnostic==13)lit=vec3(min(1.,airWork/56.));
  if(diagnostic==10)lit=opacity*(1.-exp(-lit/opacity));
  #endif
  if(diagnostic==5){
    // A thin sheet and an opaque one at the same distance should agree.
    float km=lit.x/opacity;
    lit=vec3(log(1.+min(200.,km))/log(201.));
  }else if(lightModel!=0 && diagnostic<3){
    lit=opacity*(1.-exp(-lit/opacity));
  }
#endif
  // Keep extra precision for dark tones in both byte paths.
#ifdef TEMPORAL_STUDY
  gl_FragColor=resolveCloud(d,lowBeam,vec4(lit,beam));
#elif defined(RECONSTRUCTION_STUDY)
  gl_FragColor=vec4(storeLinear?lit:sqrt(lit),beam);
#else
  gl_FragColor=vec4(sqrt(lit),beam);
#endif
}
