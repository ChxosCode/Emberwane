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

vec3 evolvingHead(vec2 p, float r, float pixel, bool hale, bool neo, bool refine) {
  // Shared display curve after projection. A zero signal stays zero.
  float exposure=.023*comaDensity(p,r,pixel,hale,neo,refine);
  float luminance=sqrt(exposure)*smoothstep(.00007,.0019,exposure);
  return comaTint(r,neo)*luminance;
}

// The independent plasma clock advances from the apparition's perihelion.
// Offset filaments travel outward and dissolve within a diffuse envelope.
float ionLight(vec2 p,float pixel){
  float lengthDeg=tailProfile.y;
  float y=p.y;
  if(y<=0. || y>=1.18*lengthDeg) return 0.;
  float t=y/lengthDeg;
  float w=.027+.019*y+.044*t;
  float wave=1.53*y-ionPhase;
  float x=p.x/w-.31*sin(.54*wave)-.24*sin(wave*.91);
  float sigma=sqrt(.087+pow(.5*pixel/w,2.));
  float lane=softProfile(x/sigma)*(.71+.15*cos(wave));
  lane+=.47*softProfile((x+.85+.37*sin(wave*.76))/sigma)*(1.-smoothstep(.25,.84,t));
  lane+=.28*softProfile((x-1.3-.45*cos(wave*.47))/(1.44*sigma))*smoothstep(.04,.31,t);
  float profile=.27*softProfile(x*.60)+lane*.295/sigma;
  return profile*tailProfile.w*smoothstep(0.,.05,t)*exp(-1.37*t)*(1.-smoothstep(.56,1.18,t));
}

vec3 evolvingLight(vec2 p,float r,float pixel,bool fan,bool neo,bool hale){
  float extent=tailProfile.x;
  float tail=0.;
  if(r<1.28*extent){
    float scale=dustLength/extent;
    vec2 q=p*scale;
    float radius=r*scale;
    float wide=analyticTail(q,radius,fan,neo);
    float grains=dustDensity(cometDust,q);
    tail=mix(wide,grains,fan?.74:neo?.46:.63)+.11*sqrt(max(0.,wide*grains));
    if(fan){
      float flank=q.x-.17*q.y+.033*radius*sin(radius*.55)+.006*q.x*q.y;
      float pattern=sin(3.15*flank+.85*sin(.92*flank))+.51*sin(6.44*flank-1.77)
                   +.33*sin(10.67*flank+.38*sin(q.y));
      tail*=1.+.16*pattern*smoothstep(.2,4.,radius)*(1.-smoothstep(.09,.25,pixel*scale));
    }else{
      float edge=q.x-(neo?.29:.51)*q.y;
      tail+=.09*softProfile(edge/(.027+.042*radius))*smoothstep(0.,1.,q.y)*exp(-radius*.33);
    }
    tail*=smoothstep(0.,max(2.*pixel,.74*comaSigma.w),r)*tailProfile.z*(1.-smoothstep(.95,1.28,r/extent));
  }
  vec3 ivory=fan?vec3(1.,.862,.70):vec3(1.,.936,.822);
  return evolvingHead(p,r,pixel,hale,neo,false)+tail*ivory+ionLight(p,pixel)*vec3(.25,.65,1.);
}
