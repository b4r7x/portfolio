import { agentSkillsProject } from "../../shared/projects/agent-skills";
import { scanSurface } from "../effects/polarity";
import { landscapeMarks, subjectMarks } from "../geometry/coordinates";
import { optics } from "./kinetics";

// The patch plane sweeps from the hooves to the ears. Points on the seam
// lift off the surface and briefly turn into rolling type or + and - signs.
const PATCH = {
  plane: [-0.1, 1, -0.3],
  hop: 0.05,
  signs: 0.06,
  rise: 0.025,
  lift: 0.006,
  typed: 0.2,
  rolls: 150,
  sign: 0.7,
};
const skills = agentSkillsProject.registry.entries.length;

export const points = /* glsl */ `#version 300 es
${optics}
layout(location=0) in vec4 a;
layout(location=1) in vec4 tone;
layout(location=2) in vec4 b;
layout(location=3) in vec4 gloss;
// A selection in the index can interrupt any in-progress shot. Retain the
// three-dimensional position and ink of each mark, before lens or gesture.
layout(location=4) in vec4 held;
layout(location=5) in vec4 heldFace;
uniform vec4 passage;
${scanSurface}
out vec4 placeOut;
out vec4 faceOut;
uniform highp sampler2D profile;
uniform highp sampler2D future;
uniform highp sampler2D source;
uniform vec2 span[96];
uniform vec4 pen;
uniform vec4 shock;
uniform vec4 windowBox;
uniform vec4 uSites[${skills}];
out vec4 glyph;
out vec3 split;
bool animalScene(float id){
  return id==5.||id==10.||id==7.;
}
float compactPrint(){
  return shade.z<viewport.y ? 1.-smoothstep(568.,760.,viewport.y)
                            : wind.z*(1.-smoothstep(568.,760.,viewport.x));
}
// Each half of a transition keeps the normal landscape/subject timing.
// The animals have a different sample split, so favour actual height there.
float markOrder(float row){
  float order=gl_VertexID<${landscapeMarks}
    ?float(gl_VertexID)/${landscapeMarks}.
    :float(gl_VertexID-${landscapeMarks})/${subjectMarks}.;
  if(animalScene(dial.y)||animalScene(dial.z))order=mix(order,row,.68);
  return order;
}
float lensWeight(float id,float kind){
  float k=mod(kind,128.);
  return id==3.&&k>=32.&&k<64.?.214:1.;
}
float exposure(vec4 site,vec4 grade,float id,vec3 p,vec2 screenXY){
  int k=int(site.w);
  float e=grade.x,t=dial.x;
  if(beat.z>0.)e*=musicLight(id,k>=128?k-128:k,p,(screenXY.x-shot.x)/shot.z);
  // The compact lens reveals both ends of the print. The coast has its
  // own bounds. Other plates are trimmed in register() after projection.
  float fit=compactPrint();
  if(fit>0.&&k<32&&id!=7.){
    float x=1000.+(site.x-1000.)*focal/(focal-site.z);
    float edge=id==0. ? smoothstep(-161.,176.,site.x)*(1.-smoothstep(1380.,1607.,site.x))
                      : smoothstep(-166.,41.,x)*(1.-smoothstep(1410.,1610.,x));
    e*=mix(1.,edge,fit);
  }
  if(k>=128)return e*(.47+.314*cos(.46*p.y+.039*p.x+t*1.78))*smoothstep(-2.,14.,p.y-water);
  if(k>=64){
    // Behind the moving edge, inverted paper still needs the old
    // lighting on the coat. The rest of the scene uses one ink weight.
    float flip=front.w==0. ? 0. : smoothstep(-14.*front.z,14.*front.z,front.w*paperEdge(screenXY));
    float dark=mix(shade.x,1.-shade.x,flip);
    float day=clamp(1.034-.887*e,.067,1.);
    if(k==75||k==72||k==73||k==79)day=k==72?.18:.983;
    return mix(day,k==79?.004:e,dark);
  }
  float angle=1.-smoothstep(.367,.737,shot.z);
  if(id==3.)e*=1.-(k>=32?.68:.34)*angle;
  if(id==2.&&shade.z<viewport.y)e*=mix(.093,.716,smoothstep(.038,.146,screenXY.y/viewport.y));
  if(id==8.)e*=1.-(k>=32?.493:.223)*angle;
  if(id==4.)e*=1.-.232*angle;
  if(id==1.||id==9.){
    if(k==16&&p.x<180.)e*=.533;
    if(k==12&&p.x<422.)e*=.656;
    if(k==11)e*=1.24;
    if(k==9)e*=.877-.117*angle;
    if(id==1.&&k==21)e*=.61;
    if(id==1.&&k==16&&p.x>685.&&p.x<1220.)e*=.673;
  }
  if(id==1.&&k==25)e*=.463+1.728*smoothstep(.193,.961,cos(p.x*.014+t*1.396-.01*p.y));
  if(id==8.){
    float pulse=smoothstep(.72,.997,cos(.024*p.y+t*1.87+.004*p.x));
    if(k==24)e*=.83+2.03*pulse;
    if(k==26)e*=.466+.351*cos(t*.86+grade.w*51.);
    if(wind.z>.5&&k==3)e*=.414;
    if(k>=32)e*=.853+.386*pulse;
  }
  if(id==0.){
    if(k==38)e*=.514;
    if(k==25)e*=.84+.23*sin(1.3*t+p.x*.41)+.083*cos(t*4.76);
    if(shade.z<viewport.y)e*=k==9?.586:k==19?.718:k==11?.76:.854;
  }
  if(k>=32){
    float pluck=step(.49,1.-abs(seat.x-(id==8.?entry(site.w):float(k-32))));
    return e*(id==1.?1.49:1.)*(1.-seat.y*(.46-.852*pluck))*(id==6.?.759+motion.z*.324:.951);
  }
  if((id==1.||id==9.)&&k==11)e*=.76+.298*sin(p.z*.24+p.x*.018+t*.884);
  if(id==0.&&k==23)e*=smoothstep(.0,.091,fract(t*.413+grade.w))*(1.-smoothstep(.711,.988,fract(t*.413+grade.w)));
  if(id==7.&&k==13)e*=.773+.47*cos(t+grade.w*716.);
  if(id==3.&&k==25){
    float swing=cos(t*.51);
    float phase=.416+.087*sin(t*.433)+.177*transients.w-.213*transients.x;
    vec2 v=p.xy-vec2(1022.,249.-lanternRise());
    float shaft=smoothstep(.945,.999,dot(normalize(vec2(swing,-phase)),normalize(v)));
    e*=.183+shaft*(.64+.836*swing*swing);
  }
  if(id==3.&&k==13){
    vec2 ray=normalize(vec2(cos(t*.51),-.416-.087*sin(t*.433)-.177*transients.w+.213*transients.x));
    vec2 v=p.xy-vec2(1022.,249.-lanternRise());
    float d=length(v);
    float shaft=smoothstep(.988,.999,dot(ray,v/max(1.,d)));
    e*=(.023+shaft*(.64+.42*sin(t*.862)))*(.117+.883*smoothstep(495.,781.,p.x));
  }
  if(id==4.){
    if(k==13)e*=.824+.527*sin(t*4.26-p.x*.049)+.68*smoothstep(.868,.998,cos(t*4.42-p.x*.035));
    if(k==4)e*=.673+.614*cos(t*2.83+floor(p.x/23.))+.173*sin(t*5.96);
    if(k==3)e*=.98+.051*cos(16.03*t)*sin(2.97*t);
  }
  if(id==2.&&k==4)e*=.908+.135*sin(t*5.47+p.x*.18)*cos(t*7.7+p.y*.22);
  if(id==6.){
    float d=abs(p.x-1234.)*.011;
    float band=pow(max(.0,cos(.941*d+floor(p.y/49.)*1.48)),2.);
    if(k==3)e*=.597+.38*band+.39*motion.w+.37*motion.z;
    if(k==25)e*=.274+2.151*motion.z+1.879*band*motion.w;
    if(k==4)e*=.713+.829*motion.z+.631*band*motion.w;
    if(k==9)e*=.886+.784*motion.z;
    if(k==13)e*=.74+.884*motion.w;
    if(k==11)e*=.734+.952*motion.z+.532*motion.w*band;
  }
  return e;
}
float seen(vec4 site,vec3 screen,float id){
  float k=site.w;
  bool figure=animalScene(id);
  if(k>=128.||!figure&&id!=6.&&(k==11.||k==13.))return 1.;
  vec2 q=screen.xy/viewport.xy;
  vec2 uv=vec2(q.x,1.-q.y);
  float z=id==dial.y?texture(profile,uv).r:texture(future,uv).r;
  float tol=figure&&k>=64.?.000566:k>=32.?.00133:k==1.?.00227:.00246;
  float dim=smoothstep(tol,tol*1.725,screen.z-z);
  return 1.-dim;
}
void main(){
  gl_Position=vec4(3.,3.,1.,1.);
  gl_PointSize=1.;
  float t=dial.x;
  float id=dial.y;
  bool blending=dial.w>0.&&!(dial.y==10.&&dial.z==5.&&a.w<64.);
  float seed=tone.w;
  float rnd=fract(seed*173.721);
  vec3 start=worldAt(a,id,origin[0],seed);
  vec3 mapped=view(start);
  float level=exposure(a,tone,id,start,mapped.xy);
  float opacity=seen(a,mapped,id);
  float ch=round(tone.z),em=tone.y;
  float angle=(tone.z-ch)*8.;
  float kind=a.w;
  float travel=lensWeight(id,kind);
  float crosscut=0.,mark=0.,applied=0.;
  if(blending){
    // Identical sample counts. A narrow, curved band of each structure
    // travels first. Its neighbours follow the same path in reverse on upscroll.
    vec3 other=worldAt(b,dial.z,origin[1],gloss.w);
    vec3 dest=view(other);
    // Registration is sorted by height within the landscape and within
    // the sculpture. A rolling front rises from the shore. Settled points
    // on either side retain all their surface detail, also mid-scroll.
    float row=clamp((a.y+b.y)*.5/920.,0.,1.);
    float order=markOrder(row);
    float x=(a.x+b.x-2000.)*.0013;
    float seam=.093*sin(4.086*x+3.33*row)+.061*sin(7.87*x-2.46*row);
    float grain=.041*(seed+gloss.w-1.)+.022*sin(18.9*row+3.*x);
    float lag=clamp(.766*(1.-order)+.234*(1.-row)+seam+grain,0.,1.);
    float width=.23+.158*smoothstep(43.,506.,length(other-start));
    float u=smoothstep(.0,1.,(dial.w-(1.-width)*lag)/width);
    bool amending=dial.y==10.&&dial.z==5.&&a.w>=64.&&a.w<128.;
    if(amending){
      // Draw the crown in as the ears come forward.
      vec3 plane=normalize(vec3(${PATCH.plane.map(n => n.toFixed(2)).join(",")}));
      vec3 s=(start-origin[0].xyz)*vec3(1.,-1.,1.)/origin[0].w;
      vec3 d=(other-origin[1].xyz)*vec3(1.,-1.,1.)/origin[1].w;
      float rack=smoothstep(.64,.963,s.y)*smoothstep(.064,.31,-s.x);
      float height=dot(mix(s,d*1.217,.416),plane);
      float head=clamp(height+.057,.058,.948);
      float reaches=mix(head,.833-.192*rack,rack);
      float halfspan=${PATCH.hop.toFixed(3)}+.027+.026*rack;
      float at=dial.w-reaches;
      u=smoothstep(-halfspan,halfspan,at);
      float pulse=1.-smoothstep(.0,${(PATCH.signs * 1.62).toFixed(4)},abs(at));
      mark=sign(at)*pulse;
      applied=pulse;
    }
    float flow=u*(1.-u)*4.;
    vec3 path=mix(start,other,u);
    vec3 side=other-start;
    path.z+=min(length(side.xy)*.173,139.)*flow;
    path.xy+=flow*(9.+min(23.,abs(side.y)*.07))*vec2(sin(x*5.7+row*4.716),-.67*cos(x*3.741+row*5.3));
    if(amending){
      path.y-=flow*${PATCH.rise.toFixed(4)}*length(side.xy);
      path.x+=sign(seed-.5)*applied*${PATCH.lift.toFixed(4)}*origin[0].w;
    }
    path.xy+=flow*vec2(-.107*side.y,.068*side.x);
    start=path;
    mapped=view(path);
    float visibility=seen(b,dest,dial.z);
    opacity=mix(opacity,visibility,u);
    level=mix(level,exposure(b,gloss,dial.z,other,dest.xy),u);
    level*=1.+.439*flow;
    em=mix(em,gloss.y,u);
    crosscut=flow;
    travel=mix(travel,lensWeight(dial.z,b.w),u);
    angle=mix(angle,(gloss.z-round(gloss.z))*8.,u);
    if(u>.483){ch=round(gloss.z);seed=gloss.w;id=dial.z;kind=b.w;}
  }
  if(passage.x<1.){
    vec3 dst=start;
    float order=markOrder(clamp((held.y+dst.y)*.5/920.,0.,1.));
    float lateral=clamp(.5+(held.x+dst.x-2000.)*.00054,0.,1.);
    float fan=.28*lateral+.72*order+.063*sin(12.*lateral+3.1*order);
    float wave=clamp(fan+.052*(heldFace.w+seed-1.),0.,1.);
    float width=.406+.14*smoothstep(42.,480.,length(dst-held.xyz));
    float u=smoothstep(.0,width,passage.x-(1.-width)*wave);
    float swell=4.*u*(1.-u);
    vec3 delta=dst-held.xyz;
    start=mix(held.xyz,dst,u);
    start.x+=swell*(.064*delta.y+12.*sin(4.5*order));
    start.y+=swell*(.077*delta.x-11.*cos(4.1*lateral));
    start.z+=swell*min(108.,.131*length(delta.xy));
    mapped=view(start);
    level=mix(heldFace.x,level*opacity,u)*(1.+.374*swell);
    opacity=1.;
    angle=mix(8.*(heldFace.z-round(heldFace.z)),angle,u);
    em=mix(heldFace.y,em,u);
    crosscut=max(crosscut*u,swell);
    if(u<.5){ch=round(heldFace.z);seed=heldFace.w;kind=held.w;}
  }
  placeOut=vec4(start,kind);
  faceOut=vec4(level*opacity,em,ch+angle*.125,seed);
  if(level*opacity<.016)return;
  vec2 v=mapped.xy;
  if(wind.y>.0005){
    // Looking through the lens or into the canopy. Every point traces
    // an arc around the opening, including on the way back out.
    vec2 s=windowBox.zw;
    vec2 q=(v-windowBox.xy)/s;
    float radius=pow(dot(q*q,q*q),.25);
    float gate=1.+min(.08,13./min(s.x,s.y));
    vec2 radial=q/max(.001,radius);
    float spiral=.26*(1.-smoothstep(.0,1.3,radius));
    mat2 bearing=turn(spiral*(1.+.202*sin(t*.71)));
    vec2 edge=bearing*radial;
    float unwarp=pow(max(.000001,dot(edge*edge,edge*edge)),-.25);
    float spaced=gate+.011+.154*radius+.016*seed;
    vec2 outer=windowBox.xy+s*edge*unwarp*spaced;
    float influence=wind.y*(1.-smoothstep(gate+.12,gate+.359,radius));
    if(id==8.&&kind>=32.&&kind<64.){
      // Every labelled entry uses the same bearing as the corresponding
      // branch of the registry. Each has its own projected seat.
      int index=clamp(int(entry(kind)),0,${skills - 1});
      vec4 node=uSites[index];
      float phase=6.283185*seed+.17*sin(t*.71+float(index));
      vec2 ray=vec2(cos(phase),sin(phase));
      float gear=step(.51,fract(phase*2.83));
      float extent=mix(.96+.197*rnd,1.14+.09*gear,step(.883,rnd));
      vec2 place=node.xy+node.z*extent*ray;
      float u=smoothstep(.03,.94,wind.y);
      vec2 arc=place-v;
      v=mix(v,place,u)+vec2(-arc.y,arc.x)*(.56*u*(1.-u));
      float excited=smoothstep(.56,.94,node.w);
      level=mix(level,mix(.056,.274,node.w)*(.48+.641*gear+.51*excited),u);
      em=mix(em,mix(.46,.689,excited),u);
      angle=mix(angle,-phase-1.5708,u);
      if(u>.823){
        if(node.w<.24&&rnd>.051||node.w>=.24&&rnd>.746)return;
        ch=seed>.918?11.:13.;
      }
    }else{
      if(id==8.){
        // The boughs bend away from the sockets. Roots stay in the soil.
        spaced+=.058*seed+.084*cos(q.y*7.+t*.166);
        outer=windowBox.xy+s*edge*unwarp*max(gate,spaced);
      }else if(id==3.&&kind>=32.&&kind<64.){
        float surround=1.09+.057*(kind-32.)+.029*rnd;
        outer=windowBox.xy+s*edge*unwarp*surround;
      }
      // Keep the near rim inside the viewing side of the book, even in
      // a short, wide landscape view.
      if(shade.z>=viewport.y){
        float reach=1.173-wind.z*.096;
        float lip=max((windowBox.x-outer.x)*shot.w-s.x*reach,0.);
        outer.x+=shot.w*lip*.873;
      }
      v=mix(v,outer,influence);
      level*=1.-(id==8.?.83:.681)*influence;
    }
  }
  float shelf=shade.z;
  if(v.x< -56.||v.x>viewport.x+56.||v.y< -29.||v.y>shelf+29.)return;
  float fit=id==7. ? 0. : compactPrint();
  if(shelf>=viewport.y){
    // In a low camera the far bank would be foreshortened into a
    // dense mass. Keep the ink of the receding side proportional to
    // the reduced surface area. The near side retains the full key light.
    float x=v.x/viewport.x;
    float falloff=smoothstep(.416,.538,x);
    float shortScreen=1.-smoothstep(335.,488.,viewport.y);
    float low=wind.z*mix(.456,.981,max(shortScreen,smoothstep(.72,.872,v.y/viewport.y)));
    if(fit>0.){
      falloff=mix(falloff,smoothstep(.373,.495,x),fit);
      low=mix(low,.997,fit);
      level*=1.-.74*fit*(1.-smoothstep(0.,.068,x));
    }
    float zoom=seat.z*.736*(1.-smoothstep(.681,.846,v.y/viewport.y));
    level*=1.-falloff*max(low,zoom);
    if(id==2.)level*=mix(.229,1.,smoothstep(.043,.142,v.y/viewport.y));
  }
  float amp=0.;
  float size=viewport.z*em;
  if(kind>=64.&&kind<128.)size*=1.021;
  float unit=viewport.z;
  float hit=0.;
  vec2 d=v-pen.xy;
  float pinch=(1.-smoothstep(.064,1.,length(d)/pen.z))*pen.w;
  float row=paperNoise(floor(v.y*.183)+floor(t*13.9));
  if(beat.z>0.){
    float kick=transients.x,snare=transients.y,slide=transients.w;
    float lift=transients.z;
    vec2 anchor=v;
    // The dry snare opens horizontal slivers of the plate. The kick
    // releases a smaller copy of the contour, away from its own centre.
    vec2 away=(v-shot.xy)/max(1.,shot.z);
    vec3 channel=bassLane((v.x-shot.x)/shot.z);
    lift*=channel.z;
    slide*=channel.z;
    float radius=length(away);
    float close=(1.-smoothstep(396.,703.,radius))*(1.-wind.y*.88);
    close*=travel;
    if(id==2.)close*=smoothstep(63.,147.,length((start.xy-vec2(1033.,523.))*vec2(1.,.51)));
    if(id==9.&&kind==2.)close=0.;
    float edge=smoothstep(.787,.912,row);
    float cut=close*edge*(snare+.083*stems.y);
    float shockwave=wavefront(away,1035.,92.);
    vec2 normal=away/max(24.,radius);
    float plume=step(.928,rnd)*smoothstep(.16,.42,seed);
    float spray=plume*close;
    // Keep eyes, lids and nostrils intact on both animals.
    float localKind=mod(kind,128.);
    if(localKind==72.||localKind==73.||localKind==79.){spray=0.;cut=0.;}
    if(localKind>=64.)cut*=.71;
    // At the high end of a slide, the outer layer of the print draws
    // out into vertical threads. Each thread keeps its own depth.
    if(channel.x>.001&&rnd>.778&&close>0.&&localKind!=72.&&localKind!=73.&&localKind!=79.){
      float ceiling=smoothstep(.058,.239,v.y/viewport.y);
      float high=channel.x*close*ceiling;
      float comb=.56+.44*sin(away.x*.043+1.2*sin(away.x*.127)+2.2*high);
      float vein=smoothstep(.778,.967,rnd)*high;
      float tip=vein*(.296+.704*seed)*(.243+.794*comb);
      tip*=id==4.?.784:localKind>=64.?.771:1.;
      v.y-=shot.z*tip*(102.+27.*slide);
      v.x+=shot.z*tip*(11.*sin(away.y*.021+high*5.7)+22.*slide+57.*channel.y);
      size*=1.+tip*.393;
      amp=max(amp,tip*.49);
      level*=1.+tip*.938;
    }
    // The thin outer fibres lean into the active channel. The lower
    // register can travel sideways without an artificial upward slide.
    if(close>0.&&abs(channel.y)>.002&&rnd>.681&&rnd<.90&&localKind!=72.&&localKind!=73.&&localKind!=79.){
      float strand=sin((rnd-.681)*14.345)*(.46+.54*seed)*close;
      float lean=strand*channel.y;
      v.x+=shot.z*lean*(45.+23.*cos(away.y*.041));
      v.y-=shot.z*abs(lean)*(7.+25.*channel.x);
      amp=max(amp,abs(lean)*.5);
      level*=1.+abs(lean)*.71;
    }
    float flicker=step(.978,rnd)*stems.z*close;
    v+=shot.z*pulseRay(normal)*(close*shockwave*(4.+9.*seed)+spray*kick*(12.+17.*seed));
    v.y-=shot.z*spray*(39.*lift+7.5*stems.x+19.*snare)*(1.13-rnd*.253);
    v.x+=shot.z*(spray*(17.*slide+8.*stems.w)*(seed-.386)+cut*(row<.915?-1.:1.)*(29.+32.*seed));
    v.y-=flicker*shot.z*(17.+56.*seed);
    if(score.x>.5&&close>.0&&rnd<.237&&localKind!=72.&&localKind!=73.&&localKind!=79.){
      float fine=close*(1.-smoothstep(.107,.237,rnd))*(.43+.57*seed);
      vec2 thread=counterpoint(away,normal,seed);
      v+=shot.z*fine*thread;
      level*=1.+fine*(phrase.w*.61+phrase.y*.71);
      amp=max(amp,fine*length(thread)*.0057);
    }
    v=anchor+excursion(v-anchor,28.*shot.z);
    amp=max(amp,min(1.,.992*cut+spray*(.707*kick+.238*abs(slide))+.36*shockwave*close));
    size*=1.+close*(.173*kick+.142*shockwave)+spray*(.57*kick+.28*lift)+flicker*.363;
    level*=1.+spray*(.447*lift+.79*kick+snare)+.428*cut+.816*flicker;
  }
  if(shock.w>0.){
    float q=length((v-shock.xy)*vec2(.894,1.))-shock.z;
    float ring=(1.-smoothstep(.0,28.,abs(q)))*shock.w;
    hit=(1.-smoothstep(-61.,4.,q))*shock.w;
    v.x+=ring*(row-.454)*unit*7.7;
    v.y+=ring*unit*sin(.163*q+t)*1.116;
    amp=max(amp,ring);
  }
  if(pinch+crosscut>0.){
    float flight=step(.36,paperNoise(floor(v.y*.071)+floor(t*7.1)));
    float scratch=step(.821,row)*crosscut;
    float pull=pinch*.17*(.21+.79*flight);
    v.x+=unit*((row-.49)*(7.83*pull+.617*scratch)+(seed-.48)*1.26*pinch);
    v.y+=pinch*(seed-.5)*2.34;
    v+=.036*pinch*d;
    amp=max(amp,max(scratch*.281,pinch*.142*(.43+.61*flight)));
    if(pinch>.22&&seed>.82)size*=1.51;
  }
  float imprint=0.,remake=0.;
  if(idlePhase.x>0.){
    bool beast=animalScene(id);
    bool crown=kind==69.||kind==70.;
    bool body=kind==64.||kind==65.||kind==71.||crown;
    bool material=kind<128.&&kind!=8.&&kind!=10.;
    if(beast?body:material){
      float change=printing(v,seed);
      if(beast&&id!=5.&&(idlePhase.z==1.||idlePhase.z==4.)&&!crown)change=0.;
      if(change>0.){
        float edge=4.*change*(1.-change);
        float frame=floor(idlePhase.y/.055+1.93*seed);
        if(idlePhase.z==3.){
          imprint=change;
          amp*=1.-change;
          amp=max(amp,.233*edge);
        }else if(idlePhase.z==2.){
          float inner=abs(v.y-idleArea.y)/idleArea.w;
          float shift=idlePhase.w*clamp(shot.z,.51,1.4);
          v.x+=shift*change*(inner<.732?1.:.48);
          amp=max(amp,change*(.213+.36*row));
          level*=1.+.172*change;
        }else if(idlePhase.z==5.){
          remake=change;
        }else{
          if(idlePhase.z==4.){
            vec2 path=vec2(cos(seed*24.),sin(seed*24.));
            v+=shot.z*change*(5.+24.*rnd)*path*step(.664,seed);
            level*=1.-.39*change;
          }
          if(rnd>.574&&change>.25+seed*.378){
            ch=2.+floor(paperNoise(frame+seed*427.)*89.);
            angle*=1.-change;
          }
          if(rnd>.81)size*=1.+change*(.251+.332*rnd);
          level*=1.+.34*change;
          amp=max(amp,edge*.314+change*.087);
        }
      }
    }
  }
  // Type makes a brief, sideways pull at the actual paper boundary.
  // Leave the volume and every retained position intact behind it.
  if(front.w!=0.){
    float gap=paperEdge(v)/front.z;
    float extent=77.+44.*smoothstep(431.,1124.,viewport.x);
    if(abs(gap)<extent){
      float disturbance=1.-smoothstep(4.,extent,abs(gap));
      float line=floor(v.y/(12.*front.z));
      float tear=sin(line*4.316-front.x*.005363/front.z);
      float comb=sin(floor(v.y/(2.4*front.z))*5.769+line);
      float remaining=min(viewport.x-front.x,front.x+viewport.y*front.y)/front.z;
      float section=disturbance*disturbance*smoothstep(-81.,43.,remaining);
      float slip=section*front.z*(15.*tear+9.*comb+26.*(rnd-.52)*step(.57,seed));
      v.x+=slip;
      v.y+=section*front.z*(2.9*comb+3.1*(seed-.5));
      level*=1.+(.328+.37*comb)*section;
      amp=max(amp,section*(.18+.58*abs(tear))*smoothstep(.19,.62,seed));
      if(rnd>.648&&abs(gap)<.51*extent){
        float px=max(8.,12.*front.z);
        vec2 cell=round(v/vec2(.615*px,px));
        ivec2 at=ivec2(mod(cell,vec2(256.,32.)));
        // Use the full-width source band. The indented half starts
        // at column 128, beyond the right edge of a portrait phone.
        at.y+=int(min(10.,id))*32;
        float type=round(texelFetch(source,at,0).r*255.);
        if(type>0.)ch=type;
        v=mix(v,cell*vec2(.615*px,px),.688*section);
        size=mix(size,px*.889,section);
        angle*=1.-section;
      }
    }
  }
  vec3 seam=registerAt(v.y);
  v+=seam.xy;
  amp=clamp(max(amp,abs(seam.z)),0.,1.);
  float code=max(hit,wind.x);
  if(code>.0){
    float stepSize=max(7.5,unit*1.63);
    vec2 cell=round(v/vec2(.624*stepSize,stepSize));
    float line=mod(cell.x+floor(cell.y/32.)*71.,256.);
    ivec2 letter=ivec2(line,mod(cell.y,32.)+min(10.,id)*32.);
    if(seed<code)ch=round(texelFetch(source,letter,0).r*255.);
    if(rnd>mix(1.,.207,code))return;
    v=mix(v,cell*vec2(.624*stepSize,stepSize),min(.983,code*1.216));
    size=mix(size,stepSize,code);
    level=mix(level,min(1.,level*1.82),code);
  }
  if(imprint>0.){
    // Use this surface's own source. Cells at the edge turn first into
    // publishing marks, then into type. No point fills an empty cell.
    float px=clamp(unit*2.39,10.,19.5);
    vec2 grid=px*vec2(.615,1.);
    vec2 cell=round((v-idleArea.xy)/grid);
    vec2 startRow=vec2(128.+floor(.858*idleArea.z/grid.x),floor(4.*idlePhase.w));
    ivec2 at=ivec2(mod(cell+startRow,vec2(256.,32.)));
    at.y+=textureSize(source,0).y/2+int(id)*32;
    if(rnd>1.-.56*imprint)return;
    if(imprint>.29+.45*seed)ch=round(255.*texelFetch(source,at,0).r);
    v=mix(v,idleArea.xy+cell*grid,imprint);
    float density=mix(.061,.208,smoothstep(.33,1.39,shot.z));
    level=mix(level,(.673+.571*min(1.,level))*(density+(id==9.?.139:0.)),imprint);
    size=mix(size,px,imprint);
    angle*=1.-imprint;
  }
  if(shelf<viewport.y)opacity*=1.-smoothstep(shelf-53.+sin(v.x*.028)*7.,shelf,v.y);
  if(amp>.19&&rnd<amp&&code<.717&&imprint<.383)ch=mod(floor(t*23.+seed*438.),90.)+2.;
  if(applied>.04){
    float typed=step(seed,${PATCH.typed.toFixed(3)});
    if(typed>.5){
      ch=mod(floor(dial.w*${PATCH.rolls.toFixed(1)}+seed*79.),90.)+2.;
    }else if(rnd<.285){
      ch=mark>.0?11.:13.;
      size*=1.+1.03*applied;
      level=max(level,applied*${PATCH.sign.toFixed(3)});
    }else{
      level*=1.-applied*.541;
    }
    v.x+=unit*applied*(row-.5)*3.29;
    amp=max(amp,applied*.338);
  }
  if(ch<.5)return;
  bool stipple=false;
  if(shade.w>.0){
    vec4 mat=sections(v.y);
    mat=mix(mat,vec4(1.,0.,0.,0.),imprint);
    mat=mix(mat,mat.y+mat.z>.5?vec4(1.,0.,0.,0.):vec4(0.,1.,0.,0.),remake);
    // The full cut includes the sky and the undulating water. These
    // fine details stay in the volume as points and short line segments.
    stipple=mat.y>.01&&seed<mat.y;
    if(mat.z+mat.w>.001){
      float shell=kind>=128.||kind==10.||kind==8.||kind==16.||kind==5.||kind==6.||kind==3.?1.:0.;
      level*=1.-(.93-.55*shell)*mat.z-(.961-.421*shell)*mat.w;
      if(kind==8.){stipple=true;level*=.562;}
      else level*=max(0.,1.-mat.z-mat.w);
      if(seed<mat.z)ch=seed>.6?13.:14.;
    }
  }
  if(remake>0.&&shade.w==0.){
    stipple=seed<remake;
    size*=1.+.364*remake;
    level*=1.+.69*remake;
  }
  if(opacity*level<.011)return;
  if(stipple){
    glyph=vec4(0.,0.,min(1.,level*1.41)*opacity,-2.);
    gl_Position=clip(vec3(v,mapped.z));
    gl_PointSize=viewport.w*max(1.19,size*(.287+.126*rnd));
    return;
  }
  // All plates have the same point count. On a small print the minimum
  // glyph size fills in fine detail, especially at one pixel per CSS pixel.
  // The code reveal has its own grid and must keep its original type size.
  float sf=max(4.5,size*viewport.w);
  if(fit>0.){
    float crowding=fit*(1.-smoothstep(.105,.36,shot.z))*(1.-max(code,imprint));
    float single=clamp(2.-viewport.w,0.,1.);
    sf*=1.-(.28+.09*single)*crowding;
    opacity*=1.-(.36+.285*single)*crowding;
  }
  vec2 halfsize=span[clamp(int(ch),0,95)];
  float grow=min(1.,max(halfsize.x,halfsize.y)+1.2/sf)+.893*amp;
  if(abs(angle)>.012)grow=max(grow,1.017);
  glyph=vec4(mod(ch,16.),floor(ch/16.),min(1.,level)*opacity,grow);
  angle*=-shot.w*(1.-code);
  split=vec3(amp*sign(seed-.5),cos(angle),sin(angle));
  gl_Position=clip(vec3(v,mapped.z));
  gl_PointSize=sf*1.378*grow;
}
`;

export const slopes = /* glsl */ `#version 300 es
${optics}
layout(location=0) in vec4 vertex;
out vec3 local;
out vec3 projected;
out vec3 bary;
flat out int plate;
void main(){
  float id=dial.w>.5?dial.z:dial.y;
  vec3 p=worldAt(vertex,id,origin[dial.w>.5?1:0],.5);
  vec3 v=view(lake.x>.5?vec3(p.x,2.*water-p.y,p.z):p);
  bary=vec3(0.);
  bary[gl_VertexID%3]=1.;
  local=p;
  plate=int(vertex.w);
  projected=v;
  gl_Position=(lake.x>.5&&plate==11)?vec4(3.,3.,1.,1.):clip(v);
}
`;

export const coat = /* glsl */ `#version 300 es
${optics}
uniform vec4 ink;
uniform highp sampler2D reflection;
in vec3 local;
in vec3 projected;
in vec3 bary;
flat in int plate;
out vec4 color;
void main(){
  if((plate==0||plate==1)&&local.y>water)discard;
  vec4 weight=sections(projected.y);
  if(idlePhase.x>0.&&lake.x<.5&&(idlePhase.z==3.||idlePhase.z==5.)){
    weight*=1.-.841*printing(projected.xy,.5);
  }
  vec3 n=normalize(cross(dFdx(local),dFdy(local)));
  n*=sign(n.z);
  float edge=min(min(bary.x,bary.y),bary.z);
  float e=edge/max(.0001,fwidth(edge));
  float wire=1.-smoothstep(.0,.68*viewport.w,e);
  float light=dot(n,vec3(-.562,-.669,.481));
  float grain=fract(sin(dot(floor(local.xy*1.63),vec2(.375,.472)))*17771.);
  float value=clamp(.227+.498*light+.05*grain,.041,.904);
  if(plate==11)value=.139+.097*cos(local.z*.073+local.x*.03+dial.x)+.026*grain;
  float w=.037+.776*wire;
  if(plate==0||plate==1){
    float crag=clamp(.19+.403*max(0.,light)+.126*n.x+.054*grain,.089,.784);
    float ledge=(1.-smoothstep(269.,440.,local.y+29.*n.x))*(1.-smoothstep(-.884,.06,n.y));
    value=mix(crag,.956,ledge*.877);
    if(plate==0){value*=.678;w*=.639;}
  }
  if(plate==2)value=.937;
  if(plate==3){value=clamp(.114+.198*light,.03,.317);w*=.406;}
  if(plate==4)value=clamp(.392+.415*light+.028*grain,.073,.93);
  if(plate==7){
    float cloth=(1.-smoothstep(637.,655.,local.y));
    value=mix(.156+.318*light,.613+.304*light+.045*cos(local.y*.414),cloth);
    w=min(.984,w+.103);
  }
  if(plate==9)value=.194+.736*smoothstep(-.41,.846,light)+.035*grain;
  if(plate==16)value=.29+.284*light+.05*grain;
  if(plate==10)value=.811;
  if(plate==12)value=.181+.224*light+.047*grain;
  if(lake.x>.5){
    color=vec4(clamp(w,.0,1.),clamp(value,.0,1.),0.,1.);return;
  }
  if(plate==11&&lake.y>.5){
    vec2 uv=vec2(projected.x/viewport.x,1.-projected.y/viewport.y);
    float t=dial.x;
    float far=smoothstep(-351.,811.,local.z);
    float row=floor(local.z*.54);
    float swell=sin(.183*local.z+.008*local.x+.513*cos(.053*local.x)+1.377*t);
    float film=cos(.863*local.z+.041*local.x-2.436*t+sin(.242*local.z+.017*local.x));
    float ripple=.688*swell+.651*film+.613*(paperNoise(row)-.5);
    vec2 offset=vec2(4.81*ripple+2.17*film,3.54*ripple+7.82*swell);
    vec2 bounced=texture(reflection,uv+offset*shot.z*(.47+far)/viewport.xy).rg;
    float streak=pow(max(0.,.74*swell+.32*film),4.);
    float spark=streak*(.231+.597*bounced.g);
    float wash=.048+.057*far+.029*grain+.047*ripple;
    value=wash+spark+(.711-.288*far)*bounced.g;
    w=.027+.577*wire+.433*bounced.r+.143*spark;
  }
  value=clamp(value,.018,1.);
  float tint=beat.z>0.?1.+.674*impact(local,9.)+.36*stems.x:1.;
  float a=clamp(tint*(weight.z*w+weight.w*(value+.024*wire)),0.,1.);
  if(plate==11)a*=smoothstep(-456.,-103.,local.z);
  if(shade.z<viewport.y)a*=1.-smoothstep(shade.z-64.,shade.z,projected.y);
  else if(viewport.y<500.)a*=1.-.96*(1.-smoothstep(335.,488.,viewport.y))*smoothstep(.41,.534,projected.x/viewport.x);
  color=vec4(ink.rgb*a,a);
}
`;

export const fragment = /* glsl */ `#version 300 es
precision highp float;
uniform sampler2D atlas;
uniform vec4 ink;
uniform vec4 paper;
in vec4 glyph;
in vec3 split;
out vec4 color;
float strike(vec2 p){
  return texture(atlas,(glyph.xy+clamp(.5+p,.01,.99))/vec2(16.,6.)).a;
}
void main(){
  if(glyph.w< -1.5){
    float point=glyph.z*(1.-smoothstep(.24,.499,length(gl_PointCoord-.5)));
    color=vec4(ink.rgb*point,point);
    return;
  }
  vec2 u=(gl_PointCoord-.5)*glyph.w;
  vec2 point=mat2(split.y,split.z,-split.z,split.y)*u;
  float a=strike(point);
  if(abs(split.x)<.035){
    float d=glyph.z*a;
    color=vec4(ink.rgb*d,d);
    return;
  }
  vec2 skew=vec2(.441,.088)*split.x;
  float left=strike(point-skew),right=strike(point+skew);
  vec3 plate=mix(vec3(a),max(vec3(.341*a),vec3(left,mix(right,a,.32),right)),abs(split.x)*.978);
  float cover=max(max(plate.x,plate.y),plate.z);
  color=vec4((paper.rgb*cover+(ink.rgb-paper.rgb)*plate)*glyph.z,cover*glyph.z);
}
`;
