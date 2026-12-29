vec3 historicalLight(vec2 p,float r,float pixel,bool fan,bool neo,bool hale,bool refine,bool second){
  vec3 head=evolvingHead(p,r,pixel,hale,neo,refine);
  float plasmaLight=refine?refinedIon(p,pixel,second):ionLight(p,pixel);
  // Report the common physical age distribution, before II's display weights.
  bool styled=second && dustGuide!=1.;
  return head+projectedGrains(p,r,pixel,fan,neo,refine,styled,vec3(1.),dustGuide==5.)+plasmaLight*vec3(.25,.65,1.);
}
