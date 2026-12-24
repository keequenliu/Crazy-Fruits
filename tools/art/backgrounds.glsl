#version 300 es
// 游戏背景。中间压暗、对比放低，让水果始终最醒目。离线渲染（tools/art/backgrounds.mjs）。
precision highp float;
uniform vec2 uRes;
out vec4 outColor;
//CONST
#define PI 3.14159265
float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float noise(vec2 x){vec2 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<6;i++){s+=a*noise(p);p=mat2(1.6,1.2,-1.2,1.6)*p+3.1;a*=.5;}return s;}
mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}
float ridge(float x,float seed,float rough){float h=0.,a=1.;for(int i=0;i<6;i++){h+=a*(noise(vec2(x,seed+float(i)*7.))-.5);x*=2.1;a*=rough;}return h;}
float sdSeg(vec2 p,vec2 a,vec2 b){vec2 pa=p-a,ba=b-a;return length(pa-ba*clamp(dot(pa,ba)/dot(ba,ba),0.,1.));}

// 木板道场
float planks(vec2 p,out vec3 id){float w=.29;float k=floor(p.y/w);float off=hash(vec2(k,3.))*2.;float L=2.3;float j=floor((p.x+off)/L);id=vec3(k,j,hash(vec2(k,j)));
 vec2 q=vec2(fract((p.x+off)/L)*L,fract(p.y/w)*w);float e=min(min(q.y,w-q.y),min(q.x,L-q.x));
 float g=fbm(vec2(p.x*1.3+id.z*30.,p.y*17.+id.z*50.));float g2=fbm(vec2(p.x*5.+id.z*9.,p.y*90.));
 vec2 kn=q-vec2(.4+id.z*1.4,w*.5);float kr=length(kn*vec2(1.,2.2));float knot=step(.62,id.z)*exp(-kr*14.);g+=knot*.5+.12*sin(kr*90.)*exp(-kr*9.)*step(.62,id.z);
 float h=smoothstep(0.,.018,e);return h*.8+.12*g+.07*g2;}
vec3 dojo(vec2 p){vec3 id,id2;float h=planks(p,id);float hx=planks(p+vec2(.002,0),id2),hy=planks(p+vec2(0,.002),id2);vec3 n=normalize(vec3((h-hx)*1.6,(h-hy)*1.6,.02));
 float g=fbm(vec2(p.x*1.3+id.z*30.,p.y*17.+id.z*50.));vec3 c=mix(vec3(.20,.085,.03),vec3(.50,.26,.105),g*1.15);c*=.82+.32*id.z;c=mix(c,c*vec3(1.1,.86,.7),noise(id.xy*7.));
 float d=dot(n,normalize(vec3(-.4,.6,.75)));c*=.5+.75*max(d,0.);c*=mix(.25,1.,smoothstep(.0,.55,h));
 for(int i=0;i<7;i++){float f=float(i);vec2 a=vec2(hash(vec2(f,1.))*3.2-1.6,hash(vec2(f,2.))*1.8-.9);vec2 b=a+rot(hash(vec2(f,4.))*3.)*vec2(.5+.4*hash(vec2(f,5.)),0.);float s=sdSeg(p,a,b);c*=1.-.45*smoothstep(.004,.001,s);c+=.08*smoothstep(.003,.0,abs(s-.005));}
 return c*1.15;}
// 竹林
vec3 bamboo(vec2 p){vec3 c=mix(vec3(.05,.16,.10),vec3(.50,.66,.36),smoothstep(-.9,1.1,p.y+.35*(fbm(p*1.6)-.5)));c=mix(c,vec3(.93,.97,.66),.75*exp(-3.2*length((p-vec2(.75,.95))*vec2(.8,1.))));
 for(int L=0;L<4;L++){float l=float(L);float n=mix(26.,7.,l/3.);float x=p.x*n*.5+p.y*.12*(l-1.5)+l*3.7;float k=floor(x);float r=hash(vec2(k,l));if(r<.35)continue;float w=.16+.13*r;float f=(fract(x)-.5+(.5-r)*.3)/w;
  if(abs(f)<1.){float sh=sqrt(1.-f*f);vec3 b=mix(vec3(.10,.24,.07),vec3(.42,.60,.19),sh*(.55+.45*smoothstep(1.,-1.,f)));float y=p.y*mix(4.,1.7,l/3.)+r*9.;float nd=abs(fract(y)-.5);b*=1.-.55*smoothstep(.47,.495,nd);b+=.18*smoothstep(.44,.46,nd)*smoothstep(.48,.47,nd);b*=.9+.2*noise(vec2(f*4.+k,p.y*3.));
   vec3 fog=mix(vec3(.55,.70,.42),vec3(.85,.92,.62),smoothstep(-.5,1.,p.y));c=mix(mix(b,fog,.78-.22*l),c,0.);}}
 for(int i=0;i<70;i++){float f=float(i);float s=hash(vec2(f,8.));vec2 o=vec2((hash(vec2(f,1.))-.5)*4.2,1.15-pow(hash(vec2(f,2.)),1.6)*.95);if(abs(o.x)<1.1)o.y=max(o.y,.72);vec2 q=rot(.8+1.5*s)*(p-o);float l=.16+.13*s;float w=.022*sin(PI*clamp(q.x/l,0.,1.));float d=max(abs(q.y)-w,max(-q.x,q.x-l));c=mix(c,mix(vec3(.05,.2,.05),vec3(.3,.52,.12),s),smoothstep(.004,-.002,d)*.9);}
 float ray=fbm(vec2(atan(p.x-.9,1.6-p.y)*9.,0.));c+=vec3(.9,.95,.6)*.13*smoothstep(.45,.75,ray)*smoothstep(-1.,1.,p.y);
 return c*.80;}
// 水墨山河
vec3 ink(vec2 p){float pap=fbm(p*40.)*.05+fbm(p*3.)*.06;vec3 c=mix(vec3(.93,.80,.60),vec3(.97,.90,.76),smoothstep(-1.,1.,p.y))-pap;
 float sun=length(p-vec2(.92,.52));c=mix(c,vec3(.80,.17,.10),smoothstep(.232,.225,sun+.006*noise(p*30.))*.88);
 for(int L=0;L<5;L++){float l=float(L)/4.;float base=mix(.42,-.78,l);float amp=mix(.62,.5,l);float edge=smoothstep(.1,1.6,abs(p.x));float h=base+amp*(ridge(p.x*mix(1.1,1.5,l)+l*17.,l*9.,.52)*.9+.35*edge);
  float d=h-p.y;float ink_=smoothstep(-.006,.012,d);float fade=exp(-max(d,0.)*mix(3.,1.7,l));float tex=.75+.5*fbm(vec2(p.x*7.,p.y*3.+p.x*4.)+l*9.);vec3 k=mix(vec3(.40,.47,.47),vec3(.075,.11,.13),l);c=mix(c,k,clamp(ink_*(fade*.85+.15*l)*tex,0.,1.)*mix(.45,.92,l));
  c=mix(c,vec3(.93,.85,.70),.38*smoothstep(.1,.5,d)*(1.-l));}
 for(int i=0;i<5;i++){float f=float(i);vec2 q=(p-vec2(.30+f*.085-.02*f*f,.70-.035*abs(f-2.)))*22.;float d=abs(q.y-abs(q.x)*.5+.22*q.x*q.x)-.07*(1.-abs(q.x)/1.);if(abs(q.x)<1.)c=mix(c,vec3(.12),smoothstep(.05,.0,d));}
 // 角落的松枝
 for(int s=0;s<2;s++){vec2 q=s==0?p+vec2(1.78,-.98):vec2(1.78-p.x,p.y+.93);if(s==1)q.y=-q.y;vec2 a=vec2(0),b=vec2(.62,-.17);c=mix(c,vec3(.10,.08,.07),smoothstep(.022,.012,sdSeg(q+vec2(0,.03*noise(q*9.)),a,b)+.02*q.x));
  for(int i=0;i<9;i++){float f=float(i);vec2 o=vec2(.08+.065*f,-.03-.017*f+.05*(hash(vec2(f,s))-.3));vec2 v=q-o;v.y=v.y*1.7;float r=length(v);float an=atan(v.y,v.x);float nee=smoothstep(.55,.9,abs(sin(an*17.+f)))*smoothstep(.12,.10,r+.02*noise(vec2(an*9.,f)));c=mix(c,vec3(.07,.15,.12),nee*.85);}}
 return c*.86;}
// 夏日海滩
float palmLeaf(vec2 q,float len){float t=clamp(q.x/len,0.,1.);float y=q.y+len*.55*t*t;float comb=.55+.45*abs(sin(q.x*70.));float w=.085*sin(PI*pow(t,.6))*comb;return max(abs(y)-w,max(-q.x,q.x-len));}
vec3 beach(vec2 p){vec3 c=mix(vec3(.42,.80,.92),vec3(.06,.42,.80),smoothstep(.0,1.1,p.y));float cl=fbm(vec2(p.x*1.1,p.y*2.6)+4.);c=mix(c,vec3(1.,.98,.95),.85*smoothstep(.52,.78,cl)*smoothstep(.02,.35,p.y));
 c+=vec3(1.,.85,.5)*.45*exp(-3.5*length(p-vec2(-1.05,.72)));c=mix(c,vec3(1.,.97,.8),smoothstep(.125,.115,length(p-vec2(-1.05,.72))));
 float isl=.05+.13*ridge(p.x*1.4+3.,2.,.5)+.10*exp(-8.*pow(p.x-.75,2.));c=mix(c,vec3(.16,.42,.44),step(p.y,isl)*step(.0,p.y)*.8);
 if(p.y<0.){float z=-p.y;vec3 s=mix(vec3(.10,.55,.72),vec3(.10,.72,.74),smoothstep(0.,.55,z));float wv=noise(vec2(p.x*6./(.15+z),30.*log(.05+z)));s+=.13*smoothstep(.62,.85,wv);c=s;float shore=.52+.05*sin(p.x*2.4)+.03*noise(vec2(p.x*7.,1.));float d=z-shore;
  vec3 sand=mix(vec3(.96,.82,.56),vec3(.88,.68,.42),fbm(p*vec2(3.,9.)))-.06*hash(floor(p*420.))-.10*smoothstep(.45,.6,fbm(p*vec2(5.,16.)));sand=mix(vec3(.66,.52,.36),sand,smoothstep(.0,.14,d));c=mix(c,sand,smoothstep(-.004,.004,d));c=mix(c,vec3(1.),.9*smoothstep(.035,.0,abs(d+.015+.018*(noise(p*vec2(26.,40.))-.5))));}
 for(int s=0;s<2;s++){float m=s==0?1.:-1.;vec2 q=vec2(p.x*m,p.y);vec2 top=vec2(-1.38+.12*float(s),.58+.12*float(s));float t=clamp((q.y+1.05)/(top.y+1.05),0.,1.);float x=mix(-1.72,top.x,t*t);float w=mix(.055,.03,t);float f=(q.x-x)/w;if(abs(f)<1.&&q.y<top.y){vec3 k=mix(vec3(.32,.19,.10),vec3(.66,.46,.27),.5-.5*f)*(.8+.3*step(.5,fract(q.y*13.)));c=k;}
  for(int i=0;i<9;i++){float a=float(i)/9.*2.*PI+.2;vec2 dir=vec2(cos(a),sin(a)*.75+.3);vec2 v=q-top;float an=atan(dir.y,dir.x);vec2 u=rot(an)*v;if(dir.x<0.)u.y=-u.y;u.y=-u.y*-1.;float d=palmLeaf(u,.52);c=mix(c,mix(vec3(.03,.27,.12),vec3(.20,.56,.17),float(i%3)/2.),smoothstep(.004,-.003,d));}
  for(int i=0;i<3;i++)c=mix(c,vec3(.30,.17,.07),smoothstep(.036,.030,length(q-top-vec2(-.03+.035*float(i),-.045-.02*float(i%2)))));}
 return c*.88;}
// 大峡谷日落
vec3 canyon(vec2 p){vec3 c=mix(vec3(1.,.62,.26),vec3(.30,.16,.42),smoothstep(-.05,1.05,p.y));c=mix(c,vec3(.96,.36,.28),.55*exp(-pow((p.y-.33)*3.,2.)));float cl=fbm(vec2(p.x*.9,p.y*6.)+8.);c=mix(c,vec3(1.,.70,.45),.6*smoothstep(.5,.72,cl)*smoothstep(.05,.5,p.y));
 float s=length(p-vec2(-.35,.17));c+=vec3(1.,.6,.2)*.6*exp(-4.*s);c=mix(c,vec3(1.,.93,.70),smoothstep(.155,.147,s));
 for(int L=0;L<4;L++){float l=float(L)/3.;float x=p.x*mix(1.3,.75,l)+l*11.;float st=noise(vec2(floor(x*3.2)+.5,l*5.))*.7+noise(vec2(floor(x*8.)+.5,l*3.))*.3;float sm=noise(vec2(x*3.2,l*5.));float h=mix(.12,-.55,l)+mix(.22,.42,l)*(mix(st,sm,.35)-.35)+.32*l*smoothstep(.7,1.8,abs(p.x));h+=.012*noise(vec2(p.x*40.,l));
  float d=h-p.y;if(d>0.){float b=fbm(vec2(p.x*1.4,p.y*24.+3.*noise(p*3.)));float v=noise(vec2(p.x*26.,p.y*2.+l*5.));vec3 k=mix(vec3(.80,.36,.20),vec3(.42,.13,.10),b);k*=.65+.6*v;k=mix(k,k*1.5+vec3(.16,.06,0.),smoothstep(.05,.0,d));vec3 fog=mix(vec3(.93,.47,.30),vec3(.40,.17,.24),l);c=mix(k*mix(.95,.62,l),fog,.70*(1.-l)+.12);c*=1.-.35*smoothstep(0.,.7,d);}}
 for(int i=0;i<4;i++){float f=float(i);vec2 o=vec2(i<2?-1.52+.34*f:1.18+.34*(f-2.),-.86-.04*mod(f,2.));float z=.75+.5*hash(vec2(f,3.));vec2 q=(p-o)/z;float d=sdSeg(q,vec2(0,-.4),vec2(0,.36))-.042;d=min(d,sdSeg(q,vec2(0,.03),vec2(.13,.05))-.03);d=min(d,sdSeg(q,vec2(.13,.05),vec2(.13,.21))-.03);d=min(d,sdSeg(q,vec2(0,-.05),vec2(-.12,-.03))-.028);d=min(d,sdSeg(q,vec2(-.12,-.03),vec2(-.12,.1))-.028);c=mix(c,vec3(.085,.075,.09),smoothstep(.005,-.004,d*z));}
 return c*.86;}
// 霓虹赛场
vec3 neon(vec2 p){vec3 c=mix(vec3(.05,.02,.14),vec3(.10,.03,.22),fbm(p*2.));float hz=-.18;
 for(int i=0;i<44;i++){float f=float(i);float x=-1.85+f*.086;float h=.12+.42*pow(hash(vec2(f,2.)),1.6)*(.5+.6*abs(x)/1.8);float w=.03+.02*hash(vec2(f,3.));vec2 q=vec2(p.x-x,p.y-hz);if(abs(q.x)<w&&q.y>0.&&q.y<h){c=mix(vec3(.05,.03,.13),vec3(.11,.05,.24),q.y/h);vec2 g=vec2(q.x/w*3.,q.y*44.);float on=step(.62,hash(floor(g)+f*3.));vec2 fr=abs(fract(g)-.5);c+=on*step(max(fr.x,fr.y),.3)*mix(vec3(1.,.45,.75),vec3(.35,.85,1.),hash(vec2(f,9.)))*.55;c+=.35*vec3(.9,.2,.8)*smoothstep(.006,.0,abs(q.y-h));}}
 float gl=exp(-9.*abs(p.y-hz));c+=vec3(.95,.18,.62)*gl*.55;
 if(p.y<hz){float z=.16/(hz-p.y);float gx=abs(fract(p.x*z*2.2)-.5),gy=abs(fract(z*2.4)-.5);float px=fwidth(p.x*z*2.2),py=fwidth(z*2.4);float ln=max(smoothstep(px*1.6+.018,.0,.5-gx),smoothstep(py*1.6+.018,.0,.5-gy));float fd=smoothstep(3.6,.4,z);c=mix(vec3(.045,.015,.12),vec3(.09,.03,.2),1.-fd)+ln*mix(vec3(.95,.2,.75),vec3(.15,.75,1.),.5+.5*p.x)*.62*fd+vec3(.95,.18,.62)*gl*.2;}
 for(int i=0;i<6;i++){float f=float(i);vec2 o=vec2(-1.6+f*.64,1.15);float a=(f-2.5)*.17+.12*sin(f*4.);vec2 q=rot(a)*(p-o);float w=.02+.13*-q.y;float b=smoothstep(w,.0,abs(q.x))*smoothstep(-1.7,.0,q.y)*step(q.y,0.);c+=mix(vec3(.2,.7,1.),vec3(1.,.3,.8),mod(f,2.))*b*.26;}
 float ring=abs(length((p-vec2(0,.34))*vec2(1.,1.))-.66);c+=vec3(.2,.75,1.)*(.10*exp(-12.*ring)+.38*smoothstep(.007,.0,ring))*step(hz,p.y);
 return c;}

vec3 scene(vec2 p){
#if uKind==0
 return dojo(p);
#elif uKind==1
 return bamboo(p);
#elif uKind==2
 return ink(p);
#elif uKind==3
 return beach(p);
#elif uKind==4
 return canyon(p);
#else
 return neon(p);
#endif
}
void main(){vec3 s=vec3(0);for(int y=0;y<2;y++)for(int x=0;x<2;x++){vec2 p=(gl_FragCoord.xy+vec2(x,y)*.5-.25)/uRes*2.-1.;p.x*=uRes.x/uRes.y;s+=scene(p);}
 s/=4.;vec2 v=gl_FragCoord.xy/uRes*2.-1.;float vg=1.-.42*pow(length(v*vec2(.72,.78)),2.6);s*=vg;s+=(hash(gl_FragCoord.xy)-.5)/255.;outColor=vec4(clamp(s,0.,1.),1);}
