// Static reference exposure on the native sky. No particle history, canvas
// coordinates or frame number enters a direction, including in split view.
uniform vec3 cometAxis, cometRight, cometUp;
uniform vec2 cometMethods;
uniform float cometWidth, cometSplit, cometStrength, cometKind, cometTime;
uniform float dustLength;
uniform sampler2D cometDust;
/* DUST_MAP */

float softProfile(float x) { return exp(-.5*x*x); }

// A. Smooth curved density profile. This is the low-complexity control.
float analyticTail(vec2 p, float r, bool fan, bool neo) {
  float t = r / dustLength;
  float bend = radians(fan ? 23.+54.*smoothstep(.0,.87,t) :
                    neo ? 5.+10.*t : 18.+11.*t);
  vec2 along = vec2(sin(bend),cos(bend));
  float transverse = dot(p,vec2(along.y,-along.x));
  float width = (neo?.056:fan?.116:.078)+r*(neo?.076:fan?.157:.093);
  float u=transverse/width;
  float lobe=softProfile(u)*.8+.24*softProfile((u+.47)*.67);
  float taper=mix(1.,fan?.28:.17,1.-exp(-3.9*t));
  return lobe*taper*(1.-smoothstep(.61,1.21,t))*smoothstep(-.08,.12,dot(p,along));
}

// The ion branch is independent of the dust in all three comparisons.
// Fine structure travels along the projected anti-solar direction and stays
// fixed on pause. Angular filtering softens threads narrower than a pixel.
float plasma(vec2 p, float pixel, float method, bool hale) {
  float d=max(p.y,0.);
  float width=.044+.023*d;
  float u=p.x/width;
  float profile=softProfile(u);
  if(method>1.5){
    float phase=.88*d-cometTime*.45;
    float wander=.26*sin(phase)+.16*sin(d*.38+1.2);
    float gap=.96+.31*cos(phase*.56);
    float w=sqrt(.105+pow(.52*pixel/width,2.));
    float strands=softProfile((u-wander)/w)
      +.47*softProfile((u+gap+.17*sin(phase*1.8))/w)*(1.-smoothstep(6.,12.,d))
      +.39*softProfile((u-1.35-.35*cos(d*.84))/w)*smoothstep(.5,4.,d);
    profile=.33*softProfile(u*.61)+.68*strands*.325/w*(.85+.15*cos(1.42*phase));
  }
  return profile*smoothstep(.025,.26,p.y)*exp(-d/(hale?9.:7.))*(1.-smoothstep(10.,18.,d));
}

/* EVOLUTION */
/* ENVIRONMENT */

vec3 cometLight(vec3 base,vec3 d,float pixel,float skyMag,float loss){
  float m=cometSplit>=0. && gl_FragCoord.x>=cometSplit*cometWidth ? cometMethods.y : cometMethods.x;
  // In weather the integrated source is evaluated in the cloud composite.
  if(m>7.5)return cometWet?base:integratedLight(base,d,pixel,1.);
  float z=dot(d,cometAxis);
  if(m<.5 || cometStrength<=0. || z<(m>4.5?cos(radians(max(34.,dustCoverage))):.69) || d.y<=0.)return base;
  vec2 q=vec2(dot(d,cometRight),dot(d,cometUp));
  float v=length(q);
  float r=degrees(atan(v,z));
  float footprint=degrees(pixel);
  vec2 p=q*(r/max(v,1e-7));
  bool neo=cometKind<.5, fan=cometKind>1.5, hale=!neo&&!fan;
  vec3 emission;
  if (m>4.5) {
    emission=historicalLight(p,r,footprint,fan,neo,hale,m>5.5,m>6.5);
  } else if (m>3.5) {
    emission=evolvingLight(p,r,footprint,fan,neo,hale);
  } else {
    float tail;
    if(m<1.5) {
      tail=analyticTail(p,r,fan,neo);
    } else {
      float grains=dustDensity(cometDust,p);
      if(m<2.5) {
        tail=grains;
      } else {
        // C. Keep the cohort structure and broaden its low-energy envelope.
        float wide=analyticTail(p,r,fan,neo);
        float flank=p.x-.17*p.y;
        // Thin dust lanes are locked to the fan. Variations have a finite
        // footprint and cannot turn into animated noise during a camera pan.
        float arc=flank+.033*r*sin(r*.55)+.006*p.x*p.y;
        float pattern=sin(3.15*arc+.85*sin(.92*arc))+.51*sin(6.44*arc-1.77)
                     +.33*sin(10.67*arc+.38*sin(p.y));
        float lanes=1.+(fan?.16:.047)*pattern*smoothstep(.2,4.,r)*(1.-smoothstep(.09,.25,footprint));
        float body=mix(wide,grains,fan?.74:.63);
        tail=body*lanes+.11*sqrt(max(0.,wide*grains));
        if(!fan){
          // A second, offset dust stream dissolves before the outer fan.
          float edge=p.x-(neo?.29:.51)*p.y;
          tail+=.113*softProfile(edge/(.027+.042*r))*smoothstep(0.,1.,p.y)*exp(-r*.33);
        }
      }
    }
    // A shared soft core with unresolved central concentration. Blend the
    // tails up *inside* the outer coma instead of cutting across the head.
    float inner=neo?.084:hale?.15:.124;
    float width=max(.011,.64*footprint);
    float center=softProfile(r/width);
    float reach=r-.22*p.y-.07*p.x;
    float cloud=inner*inner/(reach*reach+inner*inner);
    float coma=.66*cloud+.104*softProfile(reach/(inner*3.2));
    float gas=plasma(p,footprint,m,hale)*(hale?.51:fan?.034:dustLength<2.?0.:.116);
    tail*=smoothstep(.025,inner*1.46,r)*(fan?.78:hale?.62:.59);
    vec3 dustColor=fan ? vec3(1.,.862,.70) : vec3(1.,.936,.822);
    emission=vec3(1.18*center)+cometStrength*(vec3(.94,1.,.976)*coma+tail*dustColor+gas*vec3(.25,.65,1.));
  }
  float opacity=smoothstep(0.,max(1.e-5,pixel),d.y);
  if(moonRadius>0.)
    opacity*=smoothstep(moonRadius-.5*pixel,moonRadius+.5*pixel,distance(d,moon));
  float background=smoothstep(5.,19.5,skyMag);
  float air=exp2(-.26*max(0.,loss));
  vec3 value=emission*opacity*air*mix(.035,1.,background)*redden(loss*.56);
  return base+(1.-min(base,vec3(1.)))*(1.-exp(-value*1.32));
}
