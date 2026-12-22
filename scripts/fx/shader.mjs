/** Fragment shader único das animações: fogo nas bordas, sopro, olho da Draconisa e alvorada. */
export const VERT = 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}';

export const FRAG = `
precision highp float;
uniform vec2 uR;
uniform float uT,uFire,uReach,uIgn,uIgnA,uGold,uVeil,uBreath,uBreathA,uEye,uEyeA,uPupil,uDawn,uFlash,uEyeS;
uniform vec2 uMouth,uDir,uLook,uEyeC;
uniform vec3 uFlashC;

float hash(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float s=0.,a=.5;for(int i=0;i<4;i++){s+=a*noise(p);p=mat2(1.6,1.2,-1.2,1.6)*p+7.3;a*=.5;}return s/.9375;}

const vec3 VIOLET=vec3(.42,.12,.92), LILAC=vec3(.80,.62,1.), GREEN=vec3(.08,.80,.42), MINT=vec3(.62,1.,.76);
const vec3 AMBER=vec3(.95,.50,.10), GOLD=vec3(1.,.80,.38);

// uma parede de chamas: d = distância da borda, q = posição (x ao longo da base, y para onde o fogo sobe)
float wall(float d,vec2 q,float h,float seed){
  if(d>h*2.4) return 0.;
  float sway=(noise(vec2(q.x*2.3+seed,uT*.5))-.5)*d*1.6;
  vec2 w=vec2(fbm(vec2(q.x*4.+seed,q.y*3.-uT*1.1)),fbm(vec2(q.x*4.-seed,q.y*3.-uT*1.4)+9.))-.5;
  float big=noise(vec2(q.x*3.2+seed*2.,uT*.35));                           // línguas maiores e menores
  float n=fbm(vec2((q.x+sway)*11.+w.x*3.2,q.y*4.6-uT*2.6+w.y*2.)+seed*3.1);
  float ridge=1.-abs(2.*fbm(vec2((q.x+sway)*8.+w.x*4.,q.y*3.2-uT*1.9)+seed)-1.);
  float v=d/(h*(.55+1.25*big));
  float body=1.-v+(n-.52)*1.75*smoothstep(0.,.55,v);
  return clamp(body*(1.-v*.35),0.,1.)*(.30+.85*ridge*ridge)*(.55+.9*n)*smoothstep(2.3,1.3,d/h);
}
vec4 edgeFire(vec2 p,vec2 sz){
  float h=uReach; float dr=sz.x-p.x, dt=sz.y-p.y;
  float f=wall(p.y,p,h*1.45,1.);
  // nas laterais as línguas entram na cena e se curvam para cima
  f=max(f,wall(p.x,vec2(p.y-p.x*1.3,p.x+p.y*.35),h*.95,5.));
  f=max(f,wall(dr,vec2(p.y-dr*1.3,dr+p.y*.35),h*.95,9.));
  f=max(f,wall(dt,vec2(p.x,p.y),h*.6,13.));
  // a borda pega fogo a partir do ponto atingido pelo sopro
  vec2 c=p-.5*sz; float a=atan(c.y,c.x)-uIgnA; a=abs(atan(sin(a),cos(a)))/3.14159;
  float lit=smoothstep(uIgn+.02,uIgn-.12,a+.08*(noise(p*9.)-.5)); f*=lit;
  float d=min(min(p.x,dr),min(p.y,dt));
  float g=smoothstep(.50,.74,noise(p*2.6+vec2(uT*.07,-uT*.55))*.65+.35*noise(p*9.+vec2(0.,-uT*1.8))+.18*smoothstep(0.,h*1.2,d));
  vec3 root=mix(VIOLET,GREEN*.85,g), hot=mix(LILAC,MINT,g);
  root=mix(root,AMBER,uGold); hot=mix(hot,GOLD,uGold);
  vec3 col=root*min(1.,f*1.9); col=mix(col,hot*.93,smoothstep(.55,1.15,f)*.85);
  float al=smoothstep(.0,.62,f);
  float halo=exp(-d/(h*1.25))*.26*lit;
  return vec4(col*(.35+.65*al)+root*halo*(1.-al),al*.80+halo*.45)*uFire;
}
vec4 breath(vec2 q){
  vec2 v=q-uMouth; float s=dot(v,uDir); if(s<0.) return vec4(0.);
  float r=dot(v,vec2(-uDir.y,uDir.x)); r+=.05*s*sin(s*5.-uT*9.);
  float w=.012+.34*s+.16*s*s; float head=uBreath*2.6; if(s>head) return vec4(0.);
  float n=fbm(vec2(s*4.5-uT*6.5,r/w*1.7+uT*.6)), m=fbm(vec2(s*11.-uT*11.,r/w*4.));
  float x=1.-abs(r)/w; float b=smoothstep(.0,.55,x*1.25+(n-.62)*1.3)*smoothstep(head,head-.35,s);
  b*=.55+.75*m; float core=smoothstep(.45,1.25,x+n*.45)*smoothstep(1.3,.1,s);
  vec3 c=mix(GREEN*.75,MINT,smoothstep(.45,1.1,b)); c=mix(c,vec3(.95,1.,.92),core*.75);
  c+=VIOLET*.55*smoothstep(.5,.0,x)*b;
  b*=uBreathA; return vec4(c*b,b*.8);
}
// olho de réptil cercado de escamas
vec4 eye(vec2 q){
  vec2 p=(q-uEyeC)/uEyeS; float R=length(p*vec2(.8,1.)); if(R>3.) return vec4(0.);
  p.y+=.16*p.x*abs(p.x)*.5-.05*p.x;
  float ax=abs(p.x), lid=max(0.,1.-pow(ax,2.1)); lid=pow(lid,.8);
  float up=lid*.66*uEye-.0, lo=-lid*.42*uEye;
  float px=1.6/(uEyeS*min(uR.x,uR.y));
  float in_=smoothstep(-px,px,up-p.y)*smoothstep(-px,px,p.y-lo)*step(ax,1.)*step(.004,uEye);
  // escamas em anéis ao redor do olho
  float e=length(vec2(p.x*.78,p.y*1.28)); float lr=log(max(e,.05))*5.2; float row=floor(lr);
  float N=24., aa=atan(p.y*1.28,p.x*.78)/6.28318*N, fy=fract(lr);
  float x0=fract(aa+.5*mod(row,2.))-.5, x1=fract(aa+.5*mod(row+1.,2.))-.5;
  float d0=length(vec2(x0*1.12,fy)); float on=smoothstep(.80,.76,d0);           // escama de dentro cobre a de fora
  float d1=length(vec2(x1*1.12,fy-1.));
  float id0=hash(vec2(mod(floor(aa+.5*mod(row,2.)),N),row)), id1=hash(vec2(mod(floor(aa+.5*mod(row+1.,2.)),N),row+1.));
  float id=mix(id1,id0,on), dc=mix(d1,d0,on);
  float dome=smoothstep(.95,.15,dc)*mix(smoothstep(.76,1.12,d0),1.,on);
  float edge=smoothstep(.52,.74,d0)*on;                                         // fio de luz na borda da escama
  float ridge=smoothstep(.10,.0,abs(mix(x1,x0,on)))*.35;
  float lg=exp(-max(e-.72,0.)*2.2)*uEye;                         // luz verde que sai do olho
  float up2=.35+.65*smoothstep(-.7,1.,p.y+.4*p.x);
  vec3 sk=vec3(.022,.016,.055)*(.5+dome)+VIOLET*(.10*dome+.42*edge*(.4+.6*id)+.10*ridge*dome)*smoothstep(2.9,.9,R)*up2;
  sk+=GREEN*lg*(dome*.42+edge*.55+ridge*dome*.4)*(.6+.5*id);
  float brow=smoothstep(.0,.35,p.y-up)*smoothstep(.75,.3,p.y-up)*smoothstep(1.35,.9,ax); sk*=1.-.35*brow;
  sk*=.75+.5*fbm(p*7.);
  // sulco escuro da pálpebra
  float ed=min(abs(up-p.y),abs(p.y-lo)); sk*=mix(1.,smoothstep(0.,.13,ed),smoothstep(1.06,.98,ax));
  // íris
  vec2 g=p-uLook*.22-vec2(0.,.06); float r=length(g*vec2(1.,1.06)), th=atan(g.y,g.x);
  float fib=fbm(vec2(th*7.+3.*noise(g*4.),r*3.2-uT*.06)), fib2=noise(vec2(th*34.,r*6.));
  vec3 ir=mix(vec3(.98,.82,.30),vec3(.12,.86,.44),smoothstep(.10,.34,r+(fib-.5)*.22));
  ir=mix(ir,vec3(.01,.30,.24),smoothstep(.34,.78,r+(fib-.5)*.2)); ir=mix(ir,vec3(.02,.05,.10),smoothstep(.74,.98,r));
  ir*=.50+.95*fib+.28*fib2;
  ir+=.16*vec3(.5,.25,1.)*pow(noise(vec2(th*5.-uT*.15,r*9.)),3.);
  float ph=.56, pw=mix(.035,.21,uPupil); float yy=clamp(abs(g.y)/ph,0.,1.); float slit=abs(g.x)-pw*(1.-yy*yy)*(1.+.05*(noise(vec2(g.y*18.,2.))-.5));
  float pu=smoothstep(.012,-.012,slit)*step(abs(g.y),ph);
  ir+=vec3(1.,.86,.35)*exp(-max(slit,0.)*22.)*.35*step(abs(g.y),ph*1.05); ir=mix(ir,vec3(.004,.0,.012),pu);
  ir*=smoothstep(0.,.30,(up-p.y))*.8+.2; ir*=.35+.65*smoothstep(1.05,.55,ax);
  vec2 hl=p-vec2(-.24,.27); ir+=vec3(.9,1.,.95)*(smoothstep(.085,.045,length(hl*vec2(1.,1.5)))*.85+.10*smoothstep(.3,.0,length(hl)))*smoothstep(.55,.9,uEye);
  float wet=smoothstep(.05,.0,p.y-lo)*.35; ir+=MINT*wet;
  vec3 col=mix(sk,ir,in_);
  float al=smoothstep(2.6,1.15,R+.5*(fbm(p*2.2)-.5)); 
  return vec4(col*al,al)*uEyeA;
}
void main(){
  float mn=min(uR.x,uR.y); vec2 sz=uR/mn, p=gl_FragCoord.xy/mn, q=p-.5*sz;
  vec4 o=vec4(0.);
  if(uVeil>0.){float v=uVeil*(.93+.07*smoothstep(.1,.9,length(q/sz)*1.4));vec3 sky=mix(vec3(.010,.012,.045),vec3(.045,.018,.105),fbm(q*1.8+vec2(uT*.02,3.)));o=vec4(sky*v,v);}
  if(uDawn>0.){
    float y=p.y/sz.y; vec2 s=q-vec2(0.,-.5*sz.y-.12); float a=atan(s.x,s.y);
    float ray=pow(fbm(vec2(a*7.+uT*.03,uT*.09)),2.)*1.7; float d=length(s*vec2(.72,1.));
    float g=exp(-d*mix(5.,1.9,uDawn))*uDawn;
    vec3 c=mix(vec3(.55,.18,.50),vec3(1.,.66,.26),clamp(g*2.1,0.,1.)); c=mix(c,vec3(1.,.93,.74),smoothstep(.45,.95,g));
    float k=clamp(g*(.72+.62*ray)*1.25,0.,1.); o=o*(1.-k*.75)+vec4(c*k,k*.75);
  }
  if(uEyeA>0.){vec4 e=eye(q);o=o*(1.-e.a)+e;}
  if(uFire>0.){vec4 f=edgeFire(p,sz);o=o*(1.-f.a)+f;}
  if(uBreathA>0.){vec4 b=breath(q);o=o*(1.-b.a)+b;}
  if(uFlash>0.){float k=uFlash*(.55+.45*exp(-length(q-uMouth)*1.6));o=o*(1.-k*.6)+vec4(uFlashC*k,k*.6);}
  o.rgb+=(hash(gl_FragCoord.xy+fract(uT)*61.)-.5)/255.*step(.01,o.a);
  gl_FragColor=clamp(o,0.,1.);
}`;
