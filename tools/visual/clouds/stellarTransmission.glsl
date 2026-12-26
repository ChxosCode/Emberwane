// local is a unit direction in the same east/up/south frame as the
// cloud volume. Clear atmosphere is already in magnitude. Only the cloud
// column enters this term, with no extra reddening or exposure adjustment.
vec3 sightline=normalize(local);
float cloudDepth=depthAlong(0,sightline,1e5,96)+depthAlong(1,sightline,1e5,1);
float additionalLoss=1.08573620475813*cloudDepth;
magnitude+=additionalLoss;
margin-=additionalLoss;
visible=smoothstep(-.72,.5,margin + (detailed ? .52 : 0.0));
if(visible<=0.){hideStar();return;}
