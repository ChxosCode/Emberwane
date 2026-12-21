// Study coordinates are right along the band, forward and up, in units of
// 100 km. The magnetic axis is deliberately tilted away from the zenith.
// Look along the axis and long, parallel rays converge by perspective.
uniform sampler2D turbulence;
uniform vec2 bearing;
uniform vec2 lean;
uniform vec4 shape; // radius, folding, activity, relative energy
uniform vec3 air; // quiet, corona, storm
uniform float phase;
uniform float salt;
uniform float storageScale;

vec4 noiseAt(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  return textureLod(turbulence, (i + f*f*(3.-2.*f) + .5)/256., 0.);
}
float sq(float x) { return x*x; }

// The same broad curtain path in both studies. Secondary veils run
// independently. Changing the seed shifts all scales together.
vec3 footprint(float u, float layer) {
  float t = phase * mix(.43 + .56*air.z + .2*air.y,.19,air.x);
  float a = u + layer*3.3 + salt;
  float s = a + .21*sin(.04*t + 1.7*layer) + .13*sin(a*2.1+.069*t);
  float ripple = noiseAt(vec2(s*9., layer*8.+.037*t)).r - .5;
  float roll = 2.45*s + .077*t+.28;
  float bend = 6.5*s - .063*t + 1.1;
  float curl = 10.8*s + .13*t + .8*sin(4.1*s-.07*t) + .7*ripple;
  float folds = shape.y;
  float broad = .38*sin(roll) + .145*sin(bend);
  float depth = broad*(1.-.62*air.x) +
        folds*(.157*sin(curl)+.036*sin(2.14*curl+.22*t)+.11*ripple);
  float r = shape.x * exp(depth);
  if(layer>0.5) r *= layer<1.5 ? 1.94 : (layer<2.5 ? .56 : 3.45);
  if(air.y>0.){
    // The observer lies just inside several overlapping curved sheets.
    // Different distances produce different ray lengths near the pole.
    r *= exp(.66*sin(2.1*a+.14*t)+.51*sin(4.4*a-.08*t));
  }
  // Curl the parametric surface back across itself. The directional
  // candidate keeps one radius per bearing and cannot double back.
  float twistPhase = 7.1*s + .72*sin(a*3.5+.23*t)+.11*t;
  float twist = folds*(.113*cos(twistPhase) + .024*sin(12.1*a-.16*t));
  // Projected angular width of a fold. A sheet has finite thickness, so
  // fade the last fraction of a turn instead of popping in two new faces.
  float ds = 1.+.273*cos(a*2.1+.069*t);
  float slope = 7.1*ds+2.52*cos(a*3.5+.23*t);
  float width = 1.+folds*(-.113*sin(twistPhase)*slope+.2904*cos(12.1*a-.16*t));
  return vec3(r,twist,smoothstep(0.,.33,abs(width)));
}

vec3 emission(float u, float h, float layer, float range) {
  if (h < .73 || h > 3.8) return vec3(0.);
  float seed = 19.2*layer + salt;
  float t = phase * (.78 + .28*shape.z);
  float activity = shape.z;
  float quiet = air.x;
  float storm = air.z;
  float spread = 1.-smoothstep(2.12,2.87,abs(u));
  float angle = u + seed;
  // Long dark gaps separate coherent bright segments. Activity travels
  // along the ribbon independently of its broad movement.
  float sweep = angle + .14*sin(1.7*angle + .10*t) + .011*t;
  vec4 island = noiseAt(vec2(sweep*3.6,seed+.055*t+2.3));
  vec4 drift = noiseAt(vec2(8.*sweep + 1.5*island.g, .083*t+seed));
  float pulse = .5+.5*cos(sweep*8.5+.27*t+3.*island.b);
  float broad = smoothstep(.13,.9,.53*island.g+.25*drift.b+.22*pulse);
  float glow = .10 + 1.04*broad + .32*island.r;
  glow *= 1.+activity*(.75*sq(pulse)+.6*drift.g-.46);
  if (layer>.5) {
    glow *= layer<1.5 ? .60 : (layer<2.5 ? .41 : .33);
    glow *= .045 + 1.07*smoothstep(.27,.8,island.b+.17*drift.r);
  }
  glow = mix(glow,.74+.22*broad,quiet);
  if (layer > .5) glow *= 1.-quiet;

  // Keep rays correlated along the magnetic field. Warp the texture
  // coordinates before adding finer, faster changes in local excitation.
  float q = angle + .005*t + .022*sin(4.*angle + .13*t) +
            .014*drift.r + .013*island.b;
  float floorHeight = .97 + .055*island.b + .036*drift.a + .012*sin(13.*q+.26*t);
  float z = h-floorHeight;
  q += z*(.009*(island.a-.5)+.003*sin(4.*q+.32*t));
  vec4 column = noiseAt(vec2(q*34., .16*t+seed+10.));
  vec4 pleat = noiseAt(vec2(q*104.+.88*column.b,seed-.21*t+53.));
  vec4 strand = noiseAt(vec2(q*330.+1.3*pleat.a, .31*t+seed+39.));
  vec4 hair = noiseAt(vec2(q*734.+1.85*strand.b, .41*t+seed+12.));
  float rays = mix(1., .07 + 1.32*sq(.6*pleat.g+.4*column.r)
    + (.35+1.25*pleat.a)*(1.35*sq(strand.r)+.71*sq(hair.g)), (1.-quiet)*.96);
  float beam = smoothstep(.36,.98,.48*column.a+.3*pleat.b+.22*strand.b);
  float fine = 1. + activity*(.68*beam+.58*sq(strand.a)-.25);
  float up = max(0.,z);
  float lengthScale = .15 + .35*drift.g + .31*column.g + .37*beam + .18*pleat.g;
  // Green oxygen, a faster violet lower edge, and a diffuse upper red.
  // These are display colors, without an absolute flux calibration.
  float edge = mix(.065,.023,drift.b) + .047*quiet;
  float base = smoothstep(-edge,edge,z+.028);
  float shaft = exp(-up*(3.12+.55*quiet)/lengthScale);
  float green = base*shaft*(.78+.46*smoothstep(0.,.095,up)) +
                .38*exp(-sq((z-.012)/.060)) + .049*exp(-sq((z-.16)/.29));
  float detail = mix(.71+.5*column.b,rays*fine, smoothstep(-.025,.10,z)*(.85+.15*beam));
  float rim = exp(-sq((z+.031)/.035)) * (.04+.96*sq(pulse)) * (.02+activity*.23+smoothstep(.64,1.2,activity)*.87);
  float rayTop = exp(-sq((z-.48)/(.31+.17*beam))) * (.10+.9*beam);
  float red = smoothstep(.18,.88,z)*exp(-sq((z-1.06)/.81)) *
              (.027 + .19*sq(island.b)+.20*storm);
  vec3 greenTint = mix(vec3(.13,1.,.14),vec3(.035,.88,.76),island.a*.56+smoothstep(.042,.82,z)*.44);
  vec3 color = greenTint*green*detail +
    vec3(.13,.92,.57)*rayTop*rays*(.015+.27*activity) +
    vec3(.90,.041,.60)*rim*(.28+.72*column.g) +
    vec3(.82,.072,.26)*red*mix(1.,rays,.18);
  color = mix(color, vec3(.19,.97,.39)*green,quiet*.74);
  float attenuate = smoothstep(.73,.88,h)*(1.-smoothstep(2.65,3.8,h));
  return color * (attenuate * spread * max(0.,glow) * shape.w * storageScale / (1.+.025*range*range));
}
