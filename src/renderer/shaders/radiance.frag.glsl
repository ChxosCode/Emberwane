uniform float sourceUp;
uniform sampler2D indirect;
void main(){
  vec2 uv=(gl_FragCoord.xy-.5)/(passSize-1.);
  float up=uv.y*uv.y;
  float c=clamp(up*sourceUp+sqrt(max(0.,(1.-up*up)*(1.-sourceUp*sourceUp)))*cos(3.14159265*uv.x*uv.x),-1.,1.);
  float b=groundRadius*up;
  float lengthKm=sqrt(b*b+100.*(2.*groundRadius+100.))-b;
  vec3 beam=vec3(1.),sum=vec3(0.);
  float last=0.;
  for(int i=1;i<=40;i++){
    float t=float(i)/40.;
    float end=lengthKm*t*t,s=.5*(last+end);
    float h=heightOnRay(s*(2.*b+s));
    float mu=(groundRadius*sourceUp+c*s)/(groundRadius+h);
    vec3 ds=airDensity(h)*(end-last);
    vec3 loss=extinctionRGB(ds);
    vec2 coord=texelUV(vec2(.5+.5*sign(mu)*sqrt(abs(mu)),sqrt(.01*h)),textureSize(indirect,0));
    vec3 diffuse=unpackLight(textureLod(indirect,coord,0.).rgb);
    vec3 source=incidentLight(h,mu)*scatterSource(ds,c)+diffuse*(molecular*ds.x+singleAlbedo*aerosol*ds.y);
    sum+=beam*segmentWeight(loss)*source;
    beam*=exp(-loss);
    last=end;
  }
  gl_FragColor=packLight(sum);
}
