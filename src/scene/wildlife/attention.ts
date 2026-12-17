// Pivot positions use the same head and withers as the generator.
// The motion also runs on the depth mesh, including the ears and eyelids.
export const attention = /* glsl */ `
vec2 animalRotate(vec2 d,float r) {
  float c=cos(r),s=sin(r);
  return vec2(d.x*c-d.y*s,d.x*s+d.y*c);
}
vec3 listen(vec3 p,int k,float id,float t) {
  bool wolf=id==5.;
  bool lake=id==7.;
  vec3 H=wolf?vec3(959.9,360.75,232.9):lake?vec3(968.27,314.13,57.56):vec3(953.13,311.82,104.7);
  float unit=wolf?5.18:lake?2.283:2.714;
  vec3 a=(p-H)/unit;
  float floorY=(lake?676.:742.);
  float mask=1.-smoothstep(wolf?13.:17.,wolf?39.:43.,a.y);
  float pull=1.-smoothstep(wolf?12.:6.,wolf?43.:44.,-a.z);
  float engage=k==65?mask*pull:k>=66&&k!=71&&k!=78?1.:0.;
  float phase=t*(wolf?1.948:1.482)+.37*sin(.756*t);
  float rib=sin(phase)+.162*sin(phase*2.);
  float air=smoothstep(wolf?22.:54.,wolf?54.:103.,(floorY-p.y)/unit);
  if(k==67||k==68){
    float side=k==67?1.:-1.;
    vec3 base=vec3(side*(wolf?7.1:7.84),wolf?-7.:-1.3,side*(lake?4.7:2.1));
    float cycle=sin(t*(side>0.?1.199:.77)-.971*side);
    float twitch=pow(max(0.,cycle),21.)*sin(t*(side>0.?11.57:7.1));
    vec3 e=a-base;
    float attached=smoothstep(1.,10.,length(e));
    e.yz=animalRotate(e.yz,attached*(.368*twitch+.21*side*actor.x+.103*sin(t*1.77+side)));
    e.xy=animalRotate(e.xy,attached*(.233*twitch+.053*sin(t*1.1+side)));
    a=base+e;
  }
  if(k==72||k==73||(k==79&&a.y<5.)){
    float blink=pow(max(0.,sin(.94*t-.36)),132.);
    float y=wolf?.879:(lake?-1.98:-1.22);
    a.y=mix(a.y,y,blink);
    if(k==72)a.z-=blink*5.;
  }
  if(k==71){
    float swing=wolf?smoothstep(7.,61.,a.y):.17;
    a.x+=4.53*sin(t*1.568-.031*a.y)*swing;
    a.y+=.975*sin(t*1.345-.041*a.y)*swing;
  }
  float gaze=.064*sin(t*.614)+.029*cos(t*1.18)+.154*actor.x;
  float tip=.019*cos(.92*t)+.017*sin(t*.473)+.092*actor.w;
  a.xz=animalRotate(a.xz,engage*gaze);
  a.yz=animalRotate(a.yz,engage*(tip+.008*rib));
  float lift=air*mix(.64,.219,engage);
  a.y-=rib*lift;
  a.x+=lift*.477*sin(t*1.063);
  return H+a*unit;
}
`;
