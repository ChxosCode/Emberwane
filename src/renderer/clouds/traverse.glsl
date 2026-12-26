// Shared by the diffuse low-cloud pass and the numerical readback. Neither
// the high sheet nor the full-resolution direct beam uses this sampler.
#ifdef PROFILE_VOLUME
// Fixed profile contract. Discard all other marchers and diagnostics at
// compile time while retaining the established allocation and positions.
const int marcher=4,marchCap=64,sampleView=0,phasePattern=0;
const int samples=18,lightGroup=6;
const float targetKm=.35;
#else
uniform int marcher,phasePattern,marchCap,sampleView;
uniform int samples,lightGroup;
uniform float targetKm;
#endif
float localMass;
uniform bool useHierarchy;

struct MarchStats {
  int count;
  int lights;
  float largest;
  float occupied;
  float skipped;
  bool capped;
};

// Screen reproduces the C.5.4.1 sequence. The two smoothly varying
// alternatives use a direction or a fixed position (km), never frame time.
float screenOffset(vec2 pixel){
  vec3 random=fract(pixel.xyx*vec3(.1031,.1030,.0973));
  random+=dot(random,random.yzx+33.33);
  return fract((random.x+random.y)*random.z)-.5;
}
#ifdef SPATIAL_STUDY
#ifdef PROFILE_VOLUME
const int placementId=2,spatialView=0;
const float jitterScale=.75;
#else
uniform int placementId,spatialView;
uniform float jitterScale;
#endif
uniform sampler2D blueRanks;
#ifdef TEMPORAL_STUDY
uniform vec2 temporalOffset;
float complementary=0.;
#endif
// A continuous 3D field on the unit direction. Fixed angular frequency,
// independent of viewport width, with no azimuth wrap or zenith singularity.
float phaseAt(ivec3 p){
  uvec3 q=uvec3(p)*uvec3(1664525u,1013904223u,22695477u);
  uint v=q.x^q.y^q.z;
  v=(v^(v>>16u))*2246822519u;
  return float(v^(v>>13u))/4294967296.;
}
float spatialOffset(vec3 d,vec2 pixel){
  if(jitterScale==0.)return 0.;
  if(placementId==2){
    float rank=texelFetch(blueRanks,ivec2(pixel)&63,0).r;
    #ifdef TEMPORAL_STUDY
    if(any(notEqual(temporalOffset,vec2(0.)))){
      float angle=6.2831853*rank;
      complementary=.06*(1.+dot(temporalOffset,vec2(cos(angle),sin(angle))));
    }
    #endif
    return (rank*255.+.5)/256.-.5;
  }
  if(placementId==3){
    vec3 p=d*400., f=smoothstep(vec3(0.),vec3(1.),fract(p));
    ivec3 origin=ivec3(floor(p));
    float sum=0.;
    for(int i=0;i<8;i++){
      ivec3 corner=ivec3(i&1,(i>>1)&1,i>>2);
      vec3 w=mix(1.-f,f,vec3(corner));
      sum+=w.x*w.y*w.z*phaseAt(origin+corner);
    }
    return sum-.5;
  }
  return screenOffset(pixel);
}
#endif
float offsetAlong(vec3 d,float center,int index,float jitter){
  #ifdef SPATIAL_STUDY
  // Fold the angular phase continuously instead of wrapping a sawtooth
  // at a fixed direction. Zero amplitude is exactly the midpoint.
  if(placementId==3)
    return .94*jitterScale*(abs(2.*fract(jitter+.25+float(index)*.382)-1.)-.5);
  float locationInCell=fract(jitter+.5+float(index)*.382)-.5;
  #ifdef TEMPORAL_STUDY
  // Interpolate *inside* the bin. Changing ranks outright made slow
  // weather flicker. A half-interval partner bounds movement to 6%.
  locationInCell+=complementary*(locationInCell<0.?.5:-.5);
  #endif
  return jitterScale*(.94*locationInCell);
  #else
  if(phasePattern==0)return .94*(fract(jitter+.5+float(index)*.382)-.5);
  if(phasePattern==1)return 0.;
  vec3 v=phasePattern==2?d*450.:d*center*7.;
  // Bounded away from both ends even where the two waves coincide.
  return .235*(sin(dot(v,vec3(1.13,-.93,.73))+float(index)*2.4)+
               sin(dot(v,vec3(-.55,1.41,.94))-float(index)*1.77));
  #endif
}

// A cheap column estimate steers subdivision. It can never authorize a
// skip. Keep a sample even when the midpoint falls outside the footprint.
// Resolve a small local addition before it disappears between two probes.
int requested(vec3 d,float midpoint,float width){
  vec4 l=decks[0];
  float rate=width/targetKm;
  float desired=.75*rate;
  if(l.x>0. && rate>.50){
    vec2 xy=d.xz*midpoint*form[0].y;
#ifdef MORPHOLOGY
    xy+=(levelAt(d.y,midpoint,l)-.14)*shapeRoll.zw;
#endif
    // Ordinary hardware filtering suffices for priority. Only the
    // independent conservative bounds may remove an interval.
    float priority;
    #ifdef ARTISTIC_BANK
    if(shapeModel>=4){
      vec2 warp=pattern(xy*(.43/12.)+offsets[0].xy).rg*artisticGain-.5;
      float rank=pattern(xy/12.+offsets[1].xy+warp*.024).r*artisticGain;
      priority=smoothstep(-.245,0.,rank+l.x-1.);
    }else
    #endif
    {
      vec2 warp=pattern(xy*.019+offsets[0].xy).rg-.5;
      float rank=pattern(xy*.074+offsets[1].xy+warp*.029).r;
      float edge=form[0].x==2.?.21:form[0].x==1.?.135:.105;
      priority=smoothstep(-edge-.11,0.,rank+l.x-1.);
    }
    desired=rate*mix(.75,1.95,priority);
  }
#ifndef GENERATED_ONLY
  for(int i=0;i<ranges.x;i++){
    vec4 a=aim[i],m=mods[i];
    // Clearings follow the viewing ray through the full thickness.
    float h=m.z<0.?levelAt(d.y,midpoint,l):.5;
    vec2 center=a.xz*distanceToLayer(l.z+h*l.w,a.y)+m.xy;
    if(distance(d.xz*midpoint,center)<1.5*a.w+.5*width)
      desired=max(desired,width/max(.025,.38*a.w));
  }
#endif
  return max(1,int(ceil(desired)));
}

float marchLow(vec3 d,vec2 pixel,inout vec3 lit,out MarchStats stats){
  stats=MarchStats(0,0,0.,0.,0.,false);
  vec4 l=decks[0];
  if(l.y<=0.)return 1.;
  vec2 range=limits(0,d.y,1e5);
  float lengthKm=range.y-range.x;
  int count=int(mix(float(samples),float(samples)*.7,smoothstep(40.,180.,range.x)));
  float stepKm=lengthKm/float(count);
  #ifdef SPATIAL_STUDY
  float jitter=spatialOffset(d,pixel);
  #else
  float jitter=screenOffset(pixel);
  #endif
  float beam=1.;
  bool distanceOnly=marcher==1;
  bool refine=marcher==2||marcher==4;
  bool skip=marcher>=3;
  if(skip && l.x==0. && emptySpan(d,range.x,range.y,false)){
    stats.skipped=1.;
    return 1.;
  }
  // For a short unedited path even maximum priority requests just
  // one sample per cell. Test a group once instead of asking six times.
  bool shortPath=ranges.x==0 && (marcher==3 ? stepKm<=.175 :
                  stepKm<=.5*targetKm && count<=marchCap);
  if(shortPath)refine=false;
  int wanted=max((count*2+2)/3,int(ceil(lengthKm/targetKm)));
  if(distanceOnly)stats.capped=wanted>marchCap;
  int total=distanceOnly?min(marchCap,wanted):marchCap;
  // Fix the physical boundaries, including the shorter final light group.
  // Rounding the cumulative quota prevents any overruns or uncovered tail.
  for(int begin=0;begin<count;begin+=lightGroup){
    int stop=min(count,begin+lightGroup);
    int prior=(begin*total+count/2)/count;
    int quota=(stop*total+count/2)/count-prior;
    int cells=distanceOnly?1:refine?min(stop-begin,quota):stop-begin;
    float width=cells==stop-begin?stepKm:stepKm*float(stop-begin)/float(cells);
    float start=range.x+float(begin)*stepKm;
    if(skip && shortPath && emptySpan(d,start,range.x+float(stop)*stepKm,useHierarchy)){
      stats.skipped+=float(stop-begin)*stepKm;
      continue;
    }
    // The existing profiles have at most six intervals per group.
    // Each word stores three 10-bit requests. Zero means proven air.
    uvec2 plan=uvec2(0);
    int reserved=0,extras=0;
    if(refine){
      for(int i=0;i<cells;i++){
        float a=start+float(i)*width;
        if(skip && emptySpan(d,a,a+width,useHierarchy))continue;
        int need=requested(d,a+.5*width,width);
        if(need>1023)stats.capped=true;
        need=min(1023,need);
        plan[i/3]|=uint(need)<<(10*(i%3));
        reserved++;
        extras+=need-1;
      }
      if(reserved+extras>quota)stats.capped=true;
    }
    int grant=min(extras,quota-reserved),prefix=0;
    float weight=0.,moment=0.,mass=0.;
    for(int i=0;i<cells;i++){
      float a=start+float(i)*width;
      int steps=distanceOnly?quota:1;
      if(refine){
        int need=int((plan[i/3]>>(10*(i%3)))&1023u);
        if(need==0)steps=0;
        else if(extras>0){
          int next=prefix+need-1;
          steps+=((next*grant+extras/2)/extras)-((prefix*grant+extras/2)/extras);
          prefix=next;
        }
      }else if(skip && !shortPath && emptySpan(d,a,a+width,useHierarchy))steps=0;
      if(steps==0){
        stats.skipped+=width;
        continue;
      }
      float ds=width/float(steps);
      stats.largest=max(stats.largest,ds);
      for(int j=0;j<steps;j++){
        // Fixed and Skip have identical coordinates, even after long skips.
        int sampleId=distanceOnly?prior+j:begin+i+j*count;
        float center=a+(float(j)+.5)*ds;
        float shift=offsetAlong(d,center,sampleId,jitter);
        float t=refine||distanceOnly?a+(float(j)+.5+shift)*ds:
          range.x+(float(begin+i)+.5+shift)*stepKm;
        stats.count++;
        float rho=density(0,d.xz*t,levelAt(d.y,t,l));
        if(rho<=0.)continue;
        stats.occupied+=ds;
        float pass=exp(-rho*ds*l.y/l.w);
        float scatter=beam*(1.-pass);
        weight+=scatter;
        moment+=scatter*t;
        mass+=scatter*rho;
        beam*=pass;
        if(beam<.0001)break;
      }
      if(beam<.0001)break;
    }
    if(weight>.000001){
      stats.lights++;
#ifndef MEASURE_MARCH
      if(sampleView==0){
        float s=moment/weight;
        localMass=mass/weight;
        lit+=weight*studyGroup(d,s,0,levelAt(d.y,s,l));
      }
#endif
    }
    if(beam<.0001)break;
  }
  stats.skipped/=lengthKm;
  stats.occupied/=lengthKm;
  return beam;
}

float readMarch(MarchStats s,float beam,vec3 d){
  #ifdef INTEGRATED_STUDY
  if(sampleView==1)return float(s.count)/float(marchCap);
  #else
  if(sampleView==1)return float(s.count)/96.;
  #endif
  if(sampleView==2)return min(1.,s.largest*.5);
  if(sampleView==3)return s.occupied;
  if(sampleView==4)return s.skipped;
  if(sampleView==5)return beam;
  if(sampleView==6)return min(1.,4.*abs(beam-beamAt(d,1e5,256)));
  if(sampleView==7)return s.capped?1.:0.;
  return float(s.lights)/ceil(float(samples)/float(lightGroup));
}
