import { arrangement } from "../shaders/audio";

// The volume continues around the subject and through the margins.
// Keep the light of even the closest dust below caption intensity.
export const motes = /* glsl */ `#version 300 es
precision highp float;
precision highp int;
uniform vec4 viewport;
uniform vec4 dial;
uniform vec4 eye;
uniform vec4 pen;
uniform vec4 shot;
uniform vec4 material;
uniform vec4 stems;
uniform vec4 beat;
uniform vec4 score;
uniform vec4 transients;
${arrangement}
out vec4 glyph;
out vec3 split;
vec4 random4(uint index){
  uvec4 a=index*uvec4(747796405u,264179647u,277803737u,2891336453u)+uvec4(93847u,14711u,25253u,6279u);
  a=(a^(a>>16u))*2246822519u;
  a=(a^(a>>13u))*3266489917u;
  return vec4(a^(a>>16u))*(1./4294967296.);
}
void main(){
  vec4 a=random4(uint(gl_VertexID));
  vec4 b=random4(uint(gl_VertexID)+123781u);
  float near=a.z;
  float depth=mix(-1660.,679.,near);
  float lens=1860./(1860.-depth-eye.z*.45);
  float t=dial.x;
  vec2 field=viewport.xy;
  vec2 ray=(a.xy-.5)*field*1.277;
  vec2 shift=vec2(eye.x,-eye.y)*depth*.727;
  vec2 curl=vec2(sin(t*(.209+b.y*.246)+23.1*a.y),cos(t*(.138+b.z*.197)+15.7*a.x));
  vec2 drift=(5.+8.*a.w)*curl+vec2(-.741,.346)*t*(1.17+b.x*1.561);
  float gain=clamp(shot.z,.417,1.437);
  vec2 p=ray+gain*lens*(shift+drift);
  p=mod(p+.64*field,1.28*field)-.14*field;
  vec2 path=p-shot.xy;
  float wake=beat.z*wavefront(path/gain,956.,154.);
  vec2 radial=path/max(1.,length(path));
  float kick=transients.x,snare=transients.y,note=transients.z,bend=transients.w;
  vec3 channel=bassLane(path.x/gain);
  note*=channel.z;
  bend*=channel.z;
  float cloud=(1.-smoothstep(.36,1.37,length(path)/max(1.,field.y)));
  float band=floor(p.y/(7.1*gain));
  float slap=snare*step(.0,cos(band*9.329+t*1.11));
  float flare=cloud*(.37+.63*near);
  float song=sqrt(stems.z);
  vec2 anchor=p;
  p+=gain*lens*((.019*stems.x+.064*wake+.023*kick)*length(path)*pulseRay(radial)+curl*vec2(song*35.,stems.w*39.));
  if(score.x>.5&&beat.z>0.)p+=flare*gain*lens*counterpoint(path/gain,radial,b.x)*1.42;
  p.y-=gain*lens*(11.*stems.x+51.*note+13.*kick+15.*song)*(.273+.727*b.z);
  p.x+=gain*lens*(33.*bend+70.*slap*(sin(band)+.113));
  p.x+=gain*lens*flare*channel.y*(46.+76.*b.y);
  float loft=channel.x*flare;
  p.y-=gain*lens*loft*(15.+63.*b.y);
  p.x+=gain*lens*loft*(22.*sin(21.*a.x+5.*loft)+34.*bend);
  p=anchor+excursion(p-anchor,37.*gain);
  float focus=pen.w*(1.-smoothstep(.0,.73,length(p-pen.xy)/pen.z));
  p+=.112*focus*(p-pen.xy);
  float shimmer=.784+.216*cos(t*(.49+b.w*.69)+116.83*a.x);
  float vivid=pow(b.y,4.);
  float light=(.067+.079*near+.152*vivid)*shimmer+.189*focus;
  light*=1.+loft*3.13+flare*(1.71*abs(channel.y)+2.97*wake+2.01*kick+2.65*slap+1.23*abs(bend))+.67*beat.y+.81*stems.w+.594*song;
  float mode=clamp(material.x-material.w,.0,1.);
  float ch=a.w>.981?11.:a.w>.964?10.:a.w>.921?13.:a.w>.844?26.:14.;
  if(b.z<mode)ch=14.;
  if(b.w<material.z-material.w)ch=10.;
  float size=(.655+.397*near+.34*vivid+.464*focus)*viewport.z;
  if(ch!=14.)size*=.764;
  size*=1.+.47*loft+flare*(.53*kick+.39*slap+.551*wake+.171*note);
  glyph=vec4(mod(ch,16.),floor(ch/16.),light*(1.-.41*mode),.84);
  split=vec3(min(1.,flare*(.72*wake+slap+.391*abs(bend))),1.,0.);
  gl_Position=vec4(2.*p.x/field.x-1.,1.-2.*p.y/field.y,.984,1.);
  gl_PointSize=max(4.5,viewport.w*size)*1.378*.84;
}
`;
