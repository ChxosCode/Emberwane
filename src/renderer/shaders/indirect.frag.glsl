uniform float groundAlbedo;
// Average incoming single-scattered light and the survival of an isotropic
// incident field over equal solid angles. Sum successive orders by the
// local geometric-series approximation (Hillaire 2020, section 5.5).
void main(){
  vec2 uv=(gl_FragCoord.xy-.5)/(passSize-1.);
  float x=2.*uv.x-1.;
  float sourceUp=x*abs(x),h0=100.*uv.y*uv.y;
  float r=groundRadius+h0;
  vec3 sum=vec3(0.),feedback=vec3(0.);
  const int count=48;
  for(int i=0;i<count;i++){
    float up=(float(i)+.5)*(2./float(count))-1.;
    float a=2.39996323*float(i);
    float c=up*sourceUp+sqrt((1.-up*up)*(1.-sourceUp*sourceUp))*cos(a);
    float b=r*up;
    float inner=b*b-h0*(r+groundRadius);
    bool ground=up<0. && inner>=0.;
    float lengthKm=ground?-b-sqrt(max(0.,inner)):
        sqrt(max(0.,b*b+(100.-h0)*(r+groundRadius+100.)))-b;
    vec3 beam=vec3(1.);
    float last=0.;
    for(int j=1;j<=20;j++){
      float t=float(j)/20.;
      // Ground endpoints need extra samples in the lower atmosphere.
      float end=lengthKm*(ground?t*(2.-t):t*t);
      float s=.5*(last+end);
      float h=heightOnRay(h0*(r+groundRadius)+s*(2.*b+s));
      float mu=(r*sourceUp+c*s)/(groundRadius+h);
      vec3 ds=airDensity(h)*(end-last);
      vec3 loss=extinctionRGB(ds),factor=beam*segmentWeight(loss);
      sum+=factor*incidentLight(h,mu)*scatterSource(ds,c);
      feedback+=factor*(ds.x*molecular+ds.y*singleAlbedo*aerosol);
      beam*=exp(-loss);
      last=end;
    }
    if(ground){
      float mu=(r*sourceUp+c*lengthKm)/groundRadius;
      sum+=beam*groundAlbedo*max(0.,mu)*incidentLight(0.,mu)*(4.*invSphere);
      feedback+=beam*groundAlbedo;
    }
  }
  gl_FragColor=packLight(sum/max(vec3(.02*float(count)),vec3(float(count))-feedback));
}
