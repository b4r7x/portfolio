import { fault } from "../effects/registration";
import { focal, pitchAngle, water } from "../geometry/coordinates";
import { attention } from "../wildlife/attention";
import { resonance } from "./audio";

// Identical world deformation, lens and relative depth for the two mesh
// passes and every character, including the characters in a reflection.
export const optics = /* glsl */ `
precision highp float;
precision highp int;
uniform vec4 viewport;
uniform vec4 shot;   // target on paper, magnification and handedness
uniform vec4 eye;    // yaw, pitch, dolly, lens shift
uniform vec4 dial;   // time, previous scene, next scene, travel
uniform vec4 lake;
uniform vec4 score; // arrangement, high register, shock strength, wet amount
uniform vec4 stems;
uniform vec4 beat;
uniform vec4 transients; // kick, snare, tracked 808 height, signed glide
uniform vec4 motion; // disc, pickup, bass, transient
uniform vec4 seat;   // active project part, amount, open, tactile response
uniform vec4 actor;  // gaze, body rotation, blink, tilt
uniform vec4 origin[2];
uniform vec4 material;
uniform vec4 shade;
uniform vec4 wind;
const float water=${water}.;
const float focal=${focal}.;
${fault}
${attention}
mat2 turn(float a){float c=cos(a),s=sin(a);return mat2(c,s,-s,c);}
// The registry entry of a Forest bearing (arbor.ts).
float entry(float kind){return (kind-32.)*2.;}
const vec2 spindle=vec2(-.048,.014);
float grooveRadius(vec3 p){
  vec4 pin=dial.y==6.?origin[0]:origin[1];
  p-=pin.xyz;
  p.yz=turn(-${pitchAngle})*p.yz;
  return length(p.xy-spindle*pin.w);
}
${resonance}
vec3 assembly(vec3 world,int k,float id,vec4 pin){
  float t=dial.x;
  vec3 p=(world-pin.xyz)/pin.w;
  float part=float(k-32);
  float pick=1.-step(.3,abs(part-seat.x));
  float lift=pick*seat.y;
  if(id==3.){
    p.y-=.022;
    if(part<4.5)p.xy=turn((.08+.029*part)*t*(mod(part,2.)-.5)+.28*lift)*p.xy;
    p.z+=.039*lift+seat.z*.027*(part-2.);
    p.xz=turn(.144*sin(t*.51)+actor.x*.079)*p.xz;
  }else if(id==1.){
    // Pivot through the stone below the left and right columns.
    p.z+=lift*.062*(.4-p.y);
    p.xz=turn(.187)*p.xz;
  }else if(id==2.){
    p.xy=turn(.081*sin(t*.216))*p.xy;
    p.z*=.461;
    p.z+=lift*.061;
    p.xz=turn(.18*sin(t*.385))*p.xz;
  }else if(id==0.){
    float tension=(1.+.072*part)*(.062*kickMotion*transients.x+.147*transients.z+.031*transients.w);
    p.xy=turn(-t*.092-(part>=5.5?.24:0.)-seat.z*.37-tension)*p.xy;
    p.z+=lift*.051;
  }else if(id==4.){
    if(part<.5||part>6.5){
      if(part==7.){
        p.y=-.09+(p.y+.09)*actor.z;
        p.xy+=actor.xw*vec2(.019,.011);
      }
      if(part==8.)p.y+=.019*sin(t*.89)+.018*actor.w+.007*sign(p.x)*actor.x;
      if(part==9.)p.y+=.042*(1.-smoothstep(.0,.08,abs(p.x)))*sin(t*.543);
      p.y-=.075;
      p.xz=turn(-.16*actor.x+.121*sin(.698*t))*p.xz;
      p.xy=turn(.07*actor.x+.047*sin(.59*t)-.061*transients.y+.038*transients.w)*p.xy;
      p.y+=.075+.008*sin(1.48*t);
    }else if(part==1.){
      float side=sign(p.x);
      vec2 hinge=vec2(.128*side,.211);
      p.xy=hinge+turn(side*(.077*sin(t*1.63)-.129*lift))* (p.xy-hinge);
    }else if(part==2.)p.xy=turn(.044*sin(t*1.89))*p.xy;
  }else if(id==6.){
    p.yz=turn(-${pitchAngle})*p.yz;
    if(part<1.5){
      p.xy=spindle+turn(motion.x)*(p.xy-spindle);
      p.z+=.0023*motion.z;
    }else if(part<2.5){
      vec2 pivot=vec2(.377,-.321);
      p.xy=pivot+turn(.358*motion.y)*(p.xy-pivot);
    }
    // Arm and record share the same suspension. Keep the vertical
    // stroke small relative to the deck and leave the grooves responsive.
    if(part<2.5){
      float spring=.039*kickMotion*transients.x+.029*transients.z+.006*stems.x;
      p.z+=spring*inversesqrt(1.+spring*spring/(.044*.044));
    }
    if(part==2.)p.z+=.012*transients.y+.009*transients.w;
    p.z+=.014*lift;
    p.yz=turn(${pitchAngle})*p.yz;
  }
  if(id!=6.&&id!=0.)p.x*=shot.w;
  return pin.xyz+pin.w*p;
}
vec3 worldAt(vec4 vertex,float id,vec4 pin,float seed){
  float t=dial.x;
  int k=int(vertex.w);
  bool image=k>=128;
  if(image)k-=128;
  vec3 p=vertex.xyz;
  if(id==8.&&k>=18){
    float growth=clamp((731.-p.y)/578.,.0,1.3);
    p.x+=growth*(6.3*sin(p.y*.008+t*.541)+5.58*cos(t*.982+p.x*.009+p.z*.006));
    p.y+=growth*2.7*sin(p.z*.013+p.x*.007+t*.633);
    if(wind.z>.5)p.x+=107.*(1.-smoothstep(602.,891.,p.x));
    if(k==29){
      p.x+=1.36*cos(t*1.72+p.y*.021);
      p.y+=1.87*sin(t*1.93+p.x*.032);
    }
    if(k>=32)p.z+=seat.y*26.*(1.-step(.3,abs(entry(vertex.w)-seat.x)));
  }else if(k>=64){
    p=listen(p,k,id,t);
  }else if(k>=32){
    p=assembly(p,k,id,pin);
  }else if(id==1.||id==9.){
    if(k==7){
      vec3 dock=vec3(id==1.?772.:922.,water,338.);
      p-=dock;
      float sailSize=id==1.?116.:156.;
      float belly=smoothstep(.19,.42,-p.y/sailSize)*(1.-smoothstep(.69,.933,-p.y/sailSize));
      p.z+=belly*abs(p.x)*sin(2.42*t+p.y*.031)*.18;
      p.xy=turn(.037*sin(t*.983))*p.xy;
      p.xz=turn(.217*cos(t*.462)+.05)*p.xz;
      p+=dock+vec3(73.*sin(.173*t+.92),2.6*sin(1.63*t),20.*sin(.26*t));
    }
    if(k==3||k==5||k==6||k==12||k==16){
      p.x+=sin(t*.94+p.y*.021+p.z*.004)*max(0.,water-p.y)*.015;
    }
    if(id==1.&&k==16&&p.x<280.){
      p.y+=max(0.,water-p.y)*(.212+.192*seat.z)*(1.-smoothstep(122.,273.,p.x));
    }
    if(k==8)p.x+=68.*sin(.078*t);
    if(k==10){
      float wing=mod(p.z+657.,53.);
      float bird=(p.z+657.-wing)/53.;
      p.x+=98.*sin(.184*t+bird*.137);
      p.y+=16.*cos(.39*t+bird*.232)+wing*.553*sin(4.33*t+bird*.93);
    }
    if(k==11){
      float a=sin(.028*p.x+t*.872+.139*p.z),b=cos(.019*p.z-.91*t);
      float mainWave=sin(p.z*.087+p.x*.018+.62*cos(.026*p.x+p.z*.004)+t*1.43);
      float counter=cos(p.z*.058-p.x*.035-1.6*t+.41*sin(.039*p.z));
      p.y+=(a*1.2+b*1.69+mainWave*2.8+counter*1.71)*smoothstep(-176.,689.,p.z);
      p.x+=4.2*cos(t*.725+.086*p.z);
    }
  }else{
    if(k==8)p.x+=23.*sin(t*.121+p.y*.009);
    if(k==11){
      float swell=1.5+smoothstep(-379.,384.,p.z)*(id==0.?13.:7.);
      float phi=.017*p.x+.021*p.z+t*.731;
      p.x+=cos(phi)*swell;
      p.y+=swell*(.72*sin(phi)+.26*sin(-1.3*t+p.z*.087));
    }
    if(k==5||k==6){
      p.x+=3.71*sin(.037*p.y+.013*p.z+t*.8);
      p.y+=1.38*sin(.043*p.x+t*1.021);
    }
    if(k==10){
      if(id==0.){
        float wing=mod(p.z+282.,36.)-18.;
        float bird=(p.z+264.-wing)/36.;
        p.x+=57.*cos(.174*t+bird*.146);
        p.y+=17.*sin(.316*t+bird*.07)+abs(wing)*.44*sin(2.91*t+bird*.74);
      }else p.xy+=vec2(88.*cos(t*.141),14.*sin(.33*t+p.z*.074));
    }
    if(k==7){
      if(id==0.){
        vec3 keel=vec3(1101.,674.,63.);
        p-=keel;
        p.xy=turn(.068*sin(t*1.36))*p.xy;
        p.xz=turn(.148*cos(.424*t))*p.xz;
        p+=keel+vec3(17.*sin(.171*t),4.31*cos(1.36*t),9.*sin(.56*t));
      }else if(id==3.){
        vec2 hull=vec2(216.6,723.2);
        p.xy=hull+turn(.034*sin(t*1.09))*(p.xy-hull);
        p.xy+=vec2(39.*sin(t*.145),3.18*sin(1.09*t+.93));
      }else p.xy+=vec2(28.*sin(t*.163),2.97*sin(t*1.36+p.x*.03));
    }
    if(id==0.&&(k==19||k==23)){
      float curl=1.-smoothstep(278.,657.,p.y);
      float phi=.774*t+p.x*.0046+p.z*.006;
      p.x-=17.*curl*cos(phi)+4.*sin(1.023*t+p.y*.025);
      p.y+=10.*curl*sin(phi+.992)+2.82*cos(t*.62+.012*p.x);
      p.z+=8.*sin(t*.673+.018*p.x);
      float breath=sin(t*.839+1.83-.004*p.x);
      p.y-=curl*(18.*breath+4.83*cos(.023*p.x+t*1.236));
      p.z+=curl*(37.*sin(t*.684+.021*p.y)+11.*cos(.013*p.x-.72*t));
      p.x-=curl*14.*cos(t*.839+.93-.005*p.y);
      if(k==23){
        float v=fract(t*.413+seed);
        float speed=.34+.97*fract(seed*181.081);
        p.x+=mix(1.,-1.,smoothstep(752.,1072.,p.x))*v*(9.+speed*77.*curl+34.*seed);
        p.y-=v*((61.+321.*curl)*(1.-v)*speed-(26.+93.*curl)*v);
        p.z+=v*56.;
      }
    }
    if((id==5.||id==10.)&&k==12){
      float d=mod(p.y+t*(18.+seed*43.),1011.)-p.y;
      p.y+=d-48.;p.x+=16.*cos(.47*t+.011*p.y)+.154*d;
    }
    if(id==3.&&k==12){float d=mod(p.y+t*362.,1059.)-p.y;p.xy+=vec2(-.23*d,d-74.);}
    if(id==4.&&k==13)p.y+=3.1*sin(.184*p.x-t*4.85)+1.4*cos(.52*p.x+t*8.6);
  }
  if(id==3.&&wind.z>.5){
    p.y-=111.*(1.-smoothstep(468.,919.,p.x))*smoothstep(181.,559.,p.y);
  }
  if(id==6.&&k<32){
    p.y+=49.*seat.z*(1.-smoothstep(309.,712.,p.x))*smoothstep(392.,612.,p.y);
  }
  if(id==0.){
    bool tall=shade.z<viewport.y;
    if(k==9&&tall)p.y+=29.+seat.z*16.;
    if(k==5&&p.z>0.){
      p.x-=eye.w*124.+wind.z*151.;
      float bow=1.-smoothstep(102.,217.,p.x);
      p.y-=bow*max(0.,p.y-152.)*.767;
    }
    if(!tall&&p.z<0.&&p.y>280.&&p.x<610.){
      // Give the ridge clearance below the project navigator. Foreground
      // water stays in front as the viewing angle changes for a case.
      float shortSide=1.-smoothstep(589.,831.,viewport.y);
      float shoulder=1.-smoothstep(410.,607.,p.x);
      float crest=1.-smoothstep(622.,863.,p.y);
      p.y+=shoulder*smoothstep(278.,518.,p.y)*(17.+74.*seat.z+shortSide*(47.+69.*seat.z)+wind.z*377.)*(.36+.64*crest);
    }
  }
  if(k==9&&(id==7.||id==10.||id==5.||id==0.||id==1.||id==9.)){
    // A turn orbits the foreground. The moon moves much more slowly
    // across the sky and keeps its distance from the antlers.
    if(id==7.&&shade.z<viewport.y)p.x+=31.*(1.-p.z/focal);
    if((id==9.||id==1.)&&shade.z<viewport.y){
      p.y+=(33.+38.*seat.z+36.*eye.w)*(1.-p.z/focal);
      p.x-=19.*seat.z*(1.-p.z/focal);
    }
    vec3 sky=p-vec3(1000.,450.,0.);
    sky.yz=turn(-.69*eye.y)*sky.yz;
    sky.xz=turn(-.837*eye.x)*sky.xz;
    p=vec3(1000.,450.,0.)+sky;
  }
  // The mirrored print ends 610 units west of centre and 1166 east.
  // Widen the outer ground to fit the actual lens, independently of
  // viewport breakpoints. The subject, tree graph and sky disc keep
  // their optical scale. This also runs for depth and reflected marks.
  if(shade.z<viewport.y&&k<32&&k!=9){
    float depth=max(.2,1.-p.z/focal);
    float dx=(p.x-1000.)/depth;
    if(id==6.){
      // The tram shelter ends earlier, behind the turntable.
      float extra=max(0.,.5*viewport.x/shot.z-385.);
      if(k<16)p.x+=depth*extra*(.76*clamp((dx-42.)/355.,-1.,1.)+.24*smoothstep(124.,438.,dx));
    }else if(id!=8.||k<18||k==26){
      float west=max(0.,shot.x/shot.z-405.)*smoothstep(215.,449.,dx);
      float east=max(0.,(viewport.x-shot.x)/shot.z-840.)*smoothstep(368.,931.,-dx);
      p.x+=depth*(west-east);
    }
  }
  if(beat.z>0.)p=resonate(p,id,k,seed);
  if(image){
    float above=(id==7.?688.:water)-p.y;
    p.y+=1.578*above;
    float stripe=floor(p.y*.54)+floor(t*3.);
    float d=clamp(.0043*above,.07,1.);
    p.x+=d*(17.*cos(p.y*.166+t*1.7)+8.*sin(p.x*.083+p.y*.147-t)+35.*(paperNoise(stripe)-.5));
    p.y+=d*5.*sin(t*.65+p.x*.046);
  }
  return p;
}
vec3 view(vec3 p){
  // The lake widens toward the left shore in a panoramic view.
  float left=1.-smoothstep(507.,704.,p.x);
  float near=smoothstep(-882.,73.,p.z);
  float ground=smoothstep(121.,514.,p.y);
  float seats=smoothstep(.72,1.,shade.z/viewport.y);
  p.y+=left*seats*(ground*(.76+.24*near)*(43.+wind.z*79.+eye.w*166.));
  p-=vec3(1000.,450.,0.);
  p.xz=turn(eye.x)*p.xz;
  p.yz=turn(eye.y)*p.yz;
  p.z+=eye.z;
  float q=focal/max(380.,focal-p.z);
  vec2 spot=shot.xy+shot.z*vec2(shot.w*p.x,p.y)*q;
  if(shade.z>=viewport.y){
    // Widen the outer reaches of the shore when a screen is wider than
    // the camera gate. The sculpture stays at its optical magnification.
    float d=(spot.x-shot.x)/shot.z;
    float leftEdge=shot.x/shot.z;
    float rightEdge=(viewport.x-shot.x)/shot.z;
    // On a short, narrow screen the fitted breaker needs its outer edge.
    float widen=1.-wind.z*(1.-smoothstep(568.,760.,viewport.x));
    spot.x+=shot.z*widen*(max(0.,rightEdge-1060.)*smoothstep(375.,1030.,d)
                   -max(0.,leftEdge-419.)*smoothstep(160.,393.,-d));
  }
  return vec3(spot,.601-p.z*.000163);
}
vec4 clip(vec3 screen){
  return vec4(screen.xy/viewport.xy*vec2(2.,-2.)+vec2(-1.,1.),clamp(screen.z*2.-1.,-.994,.999),1.);
}

// The plate and the type sample the same boundary. A line of source
// holds its registration for the whole exposure, down to its last cell.
uniform vec4 idleArea;
uniform vec4 idlePhase;
float printing(vec2 spot,float late){
  vec2 q=(spot-idleArea.xy)/idleArea.zw;
  if(max(abs(q.x),abs(q.y))>1.36)return 0.;
  float roll=abs(idlePhase.w);
  float r;
  if(idlePhase.z==3.){
    float row=floor(spot.y/max(10.,viewport.z*2.39));
    float tooth=.256*(paperNoise(row+roll)-.5);
    r=max(abs(q.x)+tooth,abs(q.y)*.927)+.119*dot(q,q);
  }else if(idlePhase.z==2.){
    r=max(abs(q.x)*.823,abs(q.y));
    return (1.-smoothstep(.936,1.02,r))*idlePhase.x;
  }else{
    r=length(q)*(1.+.147*cos(4.3*q.x+roll)*sin(4.1*q.y+roll));
  }
  float end=.67*r+.116*late;
  return (1.-smoothstep(.855,1.156,r))*smoothstep(end,end+.214,idlePhase.x);
}
vec4 sections(float y){
  float r=clamp((shot.y-y)/shot.z/940.+.52,0.,1.);
  vec4 pass=smoothstep(vec4(0.),vec4(.103),material*1.112-vec4(r));
  return vec4(1.-pass.x+pass.w,pass.x-pass.y,pass.y-pass.z,pass.z-pass.w);
}
`;
