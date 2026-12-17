// The depth pass, reflective surfaces, glyphs and atmospheric particles
// sample one travelling pulse. All six tracks use the same GPU programs.
// Kick displacement is distinct from the pressure of its light wave.
export const kickMotion = 0.46;
export const arrangement = /* glsl */ `
const float kickMotion=${kickMotion};
uniform vec4 phrase;
uniform vec4 bassField; // pan, side energy, left slide, right slide
// Work in the projected image so mirroring a shot cannot swap the channels.
// Local height, lateral pull and the amount of the note reaching this bank.
vec3 bassLane(float x){
  float pan=bassField.x;
  float width=bassField.y;
  if(width<.003&&abs(pan)<.003)return vec3(score.y,0.,1.);
  float bank=smoothstep(-171.,171.,x);
  float side=2.*bank-1.;
  float note=mix(bassField.z,bassField.w,bank);
  float separation=min(1.,max(1.13*abs(pan),.84*width));
  float weight=1.-.94*max(0.,-side*pan);
  float height=mix(score.y,.85*note,separation)*weight;
  float drive=.16*stems.x+.33*abs(transients.w)+.25*transients.z+.52*note;
  float pull=weight*(pan*drive+.58*side*width*(1.-abs(pan))*note);
  return vec3(height,pull,weight);
}
// A single excursion for each loose glyph. The pitch, pan and drum
// envelopes can crest together. Bound the combined path continuously,
// without clipping its direction or moving the underlying 3D surface.
vec2 excursion(vec2 delta,float reach){
  float bass=clamp(stems.x+.86*transients.z+score.y,0.,1.);
  float travel=reach*(1.+.214*bass);
  return delta*inversesqrt(1.+dot(delta,delta)/(travel*travel));
}
float wavefront(vec2 p,float reach,float soft){
  if(score.z<=0.||beat.w>=1.)return 0.;
  float phase=beat.w;
  float r=length(p);
  float d=r;
  float extra=0.;
  if(score.x==1.){
    // Bipolar personality. Two fronts separate from opposite banks.
    vec2 twin=vec2(abs(p.x-phrase.z*83.)-178.,p.y*.87);
    d=length(twin);
  }else if(score.x==2.){
    // Ethnic. A rotating crest follows the instrumental layer.
    float turn=dial.x*1.72+1.6*stems.z;
    vec2 axis=vec2(cos(turn),sin(turn));
    d+=.318*dot(axis,p);
  }else if(score.x==3.){
    // Hexagon. A pulse with six flat faces.
    vec2 q=abs(p);
    d=1.061*max(dot(q,vec2(.8660254,.5)),q.y);
  }else if(score.x==4.){
    // Mehico. A slanted front pulls a short second wake.
    d=abs(p.y+.36*p.x)+.14*abs(p.x);
    extra=.51*(1.-smoothstep(4.,soft*.69,abs(d-phase*reach+102.)));
  }else if(score.x==5.){
    // Family. A second, softer echo meets the first on the way back.
    d=length(p*vec2(.826,1.08));
    extra=.73*(1.-smoothstep(7.,soft*.83,abs(d-(1.-phase)*reach*.66)));
  }
  float delta=abs(mix(r,d,phrase.x)-phase*reach);
  float crest=1.-smoothstep(soft*.11,soft,delta);
  return score.z*(1.-phase)*max(crest,extra*phrase.x);
}

vec2 pulseRay(vec2 radial){
  vec2 sent=radial;
  if(score.x==1.){
    sent=vec2(sign(radial.x)*(1.09+.18*phrase.w),radial.y*.296);
  }else if(score.x==2.){
    sent=radial*.71+vec2(-radial.y,radial.x)*(.748+.373*stems.z);
  }else if(score.x==3.){
    vec2 q=abs(radial);
    sent=sign(radial)*(q.y>1.73205*q.x?vec2(0.,1.):vec2(.8660254,.5));
  }else if(score.x==4.){
    sent=vec2(radial.x*.614+.437*radial.y,-abs(radial.y)*1.16);
  }else if(score.x==5.){
    sent=vec2(radial.x*.72,radial.y*.67-.436);
  }
  return mix(radial,sent,phrase.x);
}

// Fine material follows the quieter parts of each arrangement between
// impacts. The solid model, the face, controls and copy stay registered.
vec2 counterpoint(vec2 p,vec2 radial,float seed){
  if(score.x==0.||phrase.x==0.)return vec2(0.);
  float side=seed<.52?-1.:1.;
  float pan=phrase.z,spread=phrase.w,echo=phrase.y;
  float tune=stems.z,voice=stems.w,clap=transients.y;
  vec2 w=vec2(0.);
  if(score.x==1.){
    w.x=side*(21.*tune+15.*voice+49.*clap+25.*spread)-51.*pan;
    w.y=side*(11.*stems.x-24.*echo);
  }else if(score.x==2.){
    float flow=sin(.009*p.y+2.7*dial.x+6.283*seed);
    w=vec2(-radial.y,radial.x)*(flow*(33.*tune+34.*spread)+39.*beat.y+23.*echo);
    w.y-=31.*voice*(.6+.4*flow);
  }else if(score.x==3.){
    w=pulseRay(radial)*(14.*tune+spread*16.+42.*clap-35.*echo);
  }else if(score.x==4.){
    float bounce=sin(.019*p.x-dial.x*4.73+1.96*stems.x);
    w.y=(15.*tune+38.*echo+23.*beat.y)*bounce-23.*clap;
    w.x=side*(24.*stems.y+16.*spread)+24.*pan;
  }else if(score.x==5.){
    w=-radial*(61.*echo+17.*spread);
    w.y-=(13.*tune+45.*voice)*(.72+.28*side);
  }
  return w*phrase.x;
}
`;

// Drums drive a travelling wavefront. It is measured against local
// geometry so the same stroke continues across the lake and its reflection.
export const resonance = /* glsl */ `
${arrangement}
float impact(vec3 p,float id){
  vec2 bed=vec2(p.x-1000.,.61*p.z-.72*(p.y-508.));
  if(id==0.)bed-=vec2(188.,208.);
  if(id==3.)bed.y-=185.;
  if(id==2.)bed=vec2(bed.x*.42,530.-p.y);
  if(id==8.)bed=vec2(bed.x*.447,p.y-748.);
  if(id==6.)bed=vec2(bed.x*.7,p.y-692.);
  return wavefront(bed,952.,85.);
}
// The glass and the beam share one moving optical centre.
float lanternRise(){
  return 6.4*kickMotion*transients.x+7.5*transients.z+1.6*stems.x+1.3*stems.z;
}
vec3 resonate(vec3 p,float id,int k,float seed){
  float bass=stems.x,hit=stems.y,tune=stems.z,voice=stems.w,t=dial.x;
  float kick=kickMotion*transients.x,snare=transients.y,note=transients.z,bend=transients.w;
  float rise=16.*bass+68.*note+37.*score.y;
  float depth=1.-p.z/focal;
  if(k==11||k==17){
    // A crest leaves the source, rolls away and pulls a trough behind it.
    float ridge=impact(p,id);
    float wave=.028*p.z+.013*p.x-t*3.48+note*6.28;
    float shore=smoothstep(-724.,244.,p.z);
    p.y-=ridge*23.+shore*((5.*tune+12.6*bass+11.*note)*sin(wave)+kick*18.);
    p.x+=ridge*18.6*sign(p.x-1000.)+13.*bend*sin(p.z*.043);
    p.z+=24.*ridge+24.*kick*shore;
  }else if(k==8){
    p.x+=depth*(24.*tune+voice*11.+23.*bend);
    p.y-=depth*(.414*rise+16.*kick+8.*tune);
  }else if(k==9){
    // Keep a full disc in frame at the top of an octave slide.
    p.y-=depth*(17.*kick+29.*note+5.*bass+4.*tune);
    p.z+=59.*tune+37.*bass+86.*kick;
  }else if(k==10){
    p.y-=depth*(.641*rise+32.*kick+26.*snare);
    p.x+=depth*(26.*bend-13.*voice);
  }else if(k==7){
    p.y-=depth*(7.6*bass+12.*kick+6.*note);
    p.z+=15.*kick;
  }else if(id==0.&&(k==19||k==23)){
    float high=1.-smoothstep(269.,676.,p.y);
    float foam=k==23?1.:0.;
    p.y-=high*(.56*rise+13.*tune+49.*kick+foam*(49.*hit+67.*snare+23.*kick));
    p.x+=high*(21.*bend-29.*kick+13.*voice)*sin(t*.72+p.z*.013);
    p.z+=high*(54.*kick+.411*rise);
  }else if(id==3.&&(k==13||k==25||k>=32)){
    if(k>=32){
      // Five independently sprung elements move along the optical axis.
      float layer=clamp(float(k-32)*.25,0.,1.);
      p.xy=vec2(1022.,249.)+(p.xy-vec2(1022.,249.))*(1.+.012*bass+.043*kick+.018*snare);
      p.z+=(12.+33.*layer)*kick+17.*note+(layer-.5)*25.*bend;
    }
    p.y-=lanternRise();
  }else if(id==1.){
    if(k==33){
      // The slash stays seated between the abutments, even when the
      // bass and the drum peak together. Let the cables take the pulse.
      float lift=.186*rise+21.*kick;
      p.y-=lift*inversesqrt(1.+lift*lift/(19.*19.));
      p.z+=33.*kick+10.*note;
    }else if(k==24||k==25){
      float a=1.-smoothstep(463.,657.,p.y);
      float bow=sin(.01996*(p.x-844.));
      p.y-=a*(19.*kick+.272*rise)*bow;
      p.z+=(15.*tune+24.*snare+13.*bend)*sin(.017*p.y+.032*p.x);
    }
  }else if(id==4.){
    if(k==13)p.y+=(9.*beat.z+16.*beat.x+15.*snare)*sin(p.x*.231-6.*t);
    if(k==41)p.y+=(13.*voice+7.*hit)*sin(p.x*.079+t*3.);
    if(k>=32){
      float body=(k==32||k>=39)?1.:.28;
      p.y-=body*(41.*kick+.589*rise+8.*tune);
      p.z+=body*(65.*kick+34.*note);
    }
  }else if(id==8.&&k>=18){
    // The branch and all its sockets move together. The roots are fixed.
    float bough=clamp((731.-p.y)/578.,.0,1.12);
    float side=p.x-1008.;
    p.x+=bough*((15.*tune+7.*voice)*sin(t*.73+p.y*.01)+28.*bend+side*.104*kick);
    p.y-=bough*(28.*kick+.411*rise+9.*tune)*(.58+.42*smoothstep(0.,331.,abs(side)));
    p.z+=bough*(91.*kick+.617*rise+21.*snare);
  }else if(id==2.&&k==4){
    // Only the flicker and its reflection move against the stone.
    p.y-=(8.*voice+11.*tune+.238*rise+26.*kick)*seed*seed;
    p.x+=4.*snare*(seed-.5);
  }else if((id==5.||id==10.||id==7.)&&(k==12||k==13||k==14)){
    p.y-=(15.*voice+.63*rise+39.*kick+27.*snare+9.*tune)*seed;
    p.x+=depth*(18.*bend+21.*snare)*(seed-.5);
  }
  return p;
}
float musicLight(float id,int k,vec3 p,float x){
  float bass=stems.x,hit=stems.y,tune=stems.z,voice=stems.w;
  float light=1.;
  // A line of light climbs over the surface as the note rises.
  vec3 channel=bassLane(x);
  if(channel.x>.003&&k!=72&&k!=73&&k!=79){
    float summit=817.-691.*channel.x+31.*sin(.027*p.x+1.6*dial.x);
    light+=channel.x*(.072+1.12*(1.-smoothstep(8.,123.,abs(p.y-summit))));
  }
  float kick=transients.x,crack=transients.y,note=transients.z;
  float line=impact(p,id);
  float scan=sin(p.x*.013+.036*p.y+dial.x*1.98);
  if(k>=64){
    // Rim lighting, without displacing the skin or flashing the eyes.
    if(k==72||k==73||k==79)return 1.;
    return light+.312*tune+.12*voice+.823*line+(.314*bass+.47*kick+.157*note)*max(0.,scan);
  }
  if(id==6.){
    // A sliding highlight follows the channel around the grooves and
    // into the glass of the tram stop. Measure radius in platter space.
    float strike=abs(channel.y)*smoothstep(8.,103.,abs(x));
    if(k==32){
      float radius=grooveRadius(p);
      float groove=1.-smoothstep(2.,21.,abs(radius-71.-113.*channel.x));
      light+=strike*(.74+3.1*groove);
    }
    if(k==25||k==4||k==11)light+=strike*(.65+.78*max(0.,scan));
    if(k==25)return light+2.13*voice+3.46*kick+3.*crack;
    if(k==4||k==3)return light+1.79*kick+2.11*crack+1.63*max(.0,scan)*note;
  }
  if(k==9)return light+.79*tune+.113*hit;
  if(k==8)return light+1.285*tune+.411*voice;
  if(k==11||k==17)return light+2.29*line+.451*bass+.336*kick+.727*voice*max(scan,0.);
  if(id==2.){
    if(k==4)return light+.91*voice+.35*tune+.41*bass;
    return light+line*.792+max(0.,scan)*.32*voice;
  }
  if(id==8.){
    if(k>=32)return light+.864*hit+.967*line+.88*voice*max(0.,scan);
    if(k==24)return light+2.79*line+.881*bass;
  }
  if(id==0.&&(k==19||k==23))return light+line*1.32+.572*hit+.452*voice;
  if(id==3.){
    if(k>=32)return light+.18*bass+.29*hit+.42*kick+.36*crack+.13*voice;
    if(k==13||k==25)return light+1.29*bass+1.291*hit+1.7*kick+1.79*crack+.52*voice;
  }
  if(id==4.&&(k==4||k==13))return light+2.61*hit+1.82*voice;
  if(id==6.&&k<32)return light+line*.469+max(.0,scan)*voice*.88;
  if(id==1.&&k==25)return light+line*3.12+beat.y*1.73;
  if(k==12||k==13||k==23||k==26)return light+1.46*line+1.063*beat.y+.73*tune;
  if(k>=32)return light+.671*line+.291*bass+.468*voice;
  return light+.49*line+.18*tune+.307*voice*max(0.,scan);
}
`;
