// The cut uses screen coordinates so the same row of ink shifts across
// the sky, the solid model and the water, regardless of their depth.
export const fault = /* glsl */ `
uniform vec4 uRegister;
float paperNoise(float seed) {
  vec3 c=fract(vec3(seed)*vec3(.11387,.31991,.14124));
  c+=dot(c,c.yzx+31.32);
  return fract((c.x+c.y)*c.z);
}
vec3 registerAt(float y) {
  float power=abs(uRegister.w);
  if(power<.013)return vec3(0.);
  float pitch=uRegister.x;
  float v=(y-uRegister.y)/pitch;
  if(abs(v)>105.)return vec3(0.);
  float row=y/pitch;
  float s=paperNoise(floor(row/13.7)+uRegister.z*.617);
  float tooth=paperNoise(floor(row*.67)+uRegister.z*.36);
  // A thin incision, a torn edge, and one displaced line of type behind it.
  float d=v*sign(uRegister.w);
  float cut=1.-smoothstep(3.,7.7,abs(d));
  float filament=1.-smoothstep(1.,2.8,abs(d-31.));
  float wing=(1.-smoothstep(13.,103.,abs(v)))*smoothstep(.26,.9,s);
  float strength=power*max(max(cut,filament*.86),wing*.82);
  float side=sign(uRegister.w)*((d>9.?-1.:1.));
  float dx=(7.+16.*s+6.*tooth+8.*cut)*(1.-1.72*step(.91,tooth));
  float dy=(s-.54)*3.+step(.84,s)*(tooth-.5)*8.;
  return vec3(dx*pitch,dy*pitch,.925)*strength*side;
}
`;
