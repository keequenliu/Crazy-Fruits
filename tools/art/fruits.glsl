#version 300 es
// 水果的三维造型和材质。离线渲染成贴图（tools/art/render.mjs），游戏运行时不执行。
precision highp float;
uniform vec2 uRes;
// uKind（种类）和 uPart（0 整个，1 下半，-1 上半）由 render.mjs 以常量写入，编译时去掉无关分支。
//CONST
out vec4 outColor;

#define PI 3.14159265
const int WATERMELON=0,ORANGE=1,APPLE=2,PEACH=3,LEMON=4,KIWI=5,BANANA=6,STRAWBERRY=7,PINEAPPLE=8,COCONUT=9,MANGO=10,PEAR=11,
 BLUEBERRY=12,CRANBERRY=13,GRAPE=14,PAWPAW=15,CHERRY=16,AVOCADO=17,GOLDEN=18,FREEZE=19,STORM=20,DOUBLE=21,GIANT=22,BOMB=23;

float hash(vec3 p){p=fract(p*.3183099+vec3(.1,.17,.13));p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float noise(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
 return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),
 mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec3 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*noise(p);p=p*2.03+1.7;a*=.5;}return s;}
float smin(float a,float b,float k){float h=max(k-abs(a-b),0.)/k;return min(a,b)-h*h*k*.25;}
mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}
float ell(vec3 p,vec3 r){float k0=length(p/r),k1=length(p/(r*r));return k0*(k0-1.)/k1;}
float cap(vec3 p,vec3 a,vec3 b,float r0,float r1){vec3 pa=p-a,ba=b-a;float h=clamp(dot(pa,ba)/dot(ba,ba),0.,1.);return length(pa-ba*h)-mix(r0,r1,h);}
// 叶子：从原点沿 +x 长出，长度 l。
float leaf(vec3 p,float l,float w){p.y-=.35*p.x*(1.-p.x/l)*1.2;float t=clamp(p.x/l,0.,1.);float ww=w*sin(PI*pow(t,.75));
 p.y-=abs(p.z)*.25;vec3 q=vec3(p.x-clamp(p.x,0.,l),p.y,max(abs(p.z)-ww,0.));return length(q)-.018;}
// 球面上均匀分布的点（黄金螺旋）里离 n 最近的一个：xyz 方向，w 夹角余弦。
vec4 fib(vec3 n,float N){vec4 best=vec4(0,0,0,-1);
 for(float i=0.;i<N;i++){float y=1.-(2.*i+1.)/N,r=sqrt(1.-y*y),a=i*2.399963;vec3 q=vec3(cos(a)*r,y,sin(a)*r);float d=dot(q,n);if(d>best.w)best=vec4(q,d);}return best;}

vec2 U(vec2 a,vec2 b){return a.x<b.x?a:b;} // x 距离，y 材质
const float SKIN=0.,STEM=1.,LEAF=2.,DARK=3.,SPARK=4.;

float appleShape(vec3 p){p/=.93;float a=length(p.xz);float r=length(vec2(a-.3,p.y*.8))-.66;r+=.05*smoothstep(0.,-1.,p.y)*smoothstep(.2,.8,a);
 float at=atan(p.z,p.x);r+=.018*cos(at*5.)*smoothstep(-.1,-.9,p.y);return r*.93;}

vec3 grapeC(int i){ // 一串葡萄：上宽下窄
 const vec3 g[15]=vec3[15](vec3(-.52,.48,.0),vec3(0,.52,.22),vec3(.5,.47,.02),vec3(-.26,.42,-.3),vec3(.28,.42,-.3),
 vec3(-.32,.1,.32),vec3(.26,.1,.38),vec3(-.55,.06,-.06),vec3(.56,.08,-.05),vec3(0,.05,-.25),
 vec3(-.27,-.3,.1),vec3(.25,-.28,.14),vec3(0,-.3,.4),vec3(0,-.36,-.2),vec3(.0,-.68,.08));return g[i];}

vec2 mapFull(vec3 p){
 vec2 d=vec2(1e3,0);
 if(uPart!=0&&(uKind==CHERRY||uKind==DOUBLE))p.y-=.33; // 樱桃的切面要穿过两颗果子
 float a=atan(p.z,p.x),rx=length(p.xz);vec3 n=normalize(p);
 if(uKind==WATERMELON){d.x=length(p)-.97;}
 else if(uKind==ORANGE){float k=length(p*vec3(1,1.04,1))-.93;k+=.05*exp(-18.*rx*rx)*step(0.,p.y);if(k<.03){vec4 f=fib(n.yxz,700.);k+=.007*smoothstep(.9985,.99985,f.w);}
  d.x=k;d=U(d,vec2(cap(p,vec3(0,.84,0),vec3(.02,.95,0),.07,.05),STEM));vec3 q=p-vec3(.03,.9,.02);q.xy*=rot(.3);q.xz*=rot(.5);d=U(d,vec2(leaf(q,.72,.2),LEAF));}
 else if(uKind==APPLE||uKind==GOLDEN){d.x=appleShape(p);d=U(d,vec2(cap(p,vec3(0,.45,0),vec3(.1,1.1,.03),.035,.05),STEM));
  vec3 q=p-vec3(.04,.8,.02);q.xy*=rot(.45);q.xz*=rot(.5);d=U(d,vec2(leaf(q,.66,.19),LEAF));}
 else if(uKind==PEACH){vec3 q=p;q.y*=1.02;float k=length(q)-.92;float c=abs(q.x+.12*q.y*q.y-.1);k+=.09*exp(-c*c*90.)*smoothstep(-.3,.3,q.z)*smoothstep(-1.,.3,q.y);
  k+=.14*exp(-14.*rx*rx)*step(0.,p.y);k-=.07*exp(-30.*rx*rx)*step(p.y,0.);d.x=k;d=U(d,vec2(cap(p,vec3(0,.7,0),vec3(.03,.93,0),.05,.05),STEM));
  q=p-vec3(.03,.82,.02);vec3 s=q;q.xy*=rot(.4);q.xz*=rot(.4);d=U(d,vec2(leaf(q,.78,.17),LEAF));s.x=-s.x;s.xy*=rot(.3);s.xz*=rot(.5);d=U(d,vec2(leaf(s,.55,.14),LEAF));}
 else if(uKind==LEMON){vec3 q=p;q.xy*=rot(.5);float k=ell(q,vec3(.72,.86,.72));k=smin(k,ell(q-vec3(0,-.86,0),vec3(.17,.2,.17)),.25);k=smin(k,ell(q-vec3(0,.84,0),vec3(.2,.13,.2)),.2);
  k+=.02*(noise(p*9.)-.5);if(k<.03){vec4 f=fib(normalize(q).yxz,420.);k+=.008*smoothstep(.997,.9997,f.w);}d.x=k*.9;
  d=U(d,vec2(cap(q,vec3(0,.9,0),vec3(0,1.,0),.06,.045),STEM));q-=vec3(.03,.95,0);q.xy*=rot(.2);d=U(d,vec2(leaf(q,.55,.16),LEAF));}
 else if(uKind==KIWI){d.x=ell(p,vec3(.86,.95,.86));d.x-=.012*noise(p*vec3(60,18,60));d=U(d,vec2(ell(p-vec3(0,.94,0),vec3(.12,.05,.12)),DARK));}
 else if(uKind==BANANA){ // 弯曲的香蕉，竖放
  vec3 q=p-vec3(1.05,0,0);float R=1.25,ang=atan(q.y,-q.x);float rad=length(q.xy)-R;float t=ang/.92;
  float w=.27*pow(max(1.-pow(abs(t),3.2),0.02),.5);vec2 c=vec2(rad,q.z);float ca=atan(c.y,c.x);float k=length(c)-w*(1.+.05*cos(ca*5.+.6));
  k=max(k,(abs(ang)-.95)*R);k*=.75;
  float st=cap(p,vec3(1.05-1.25*cos(.84),1.25*sin(.84),0),vec3(1.05-1.2*cos(1.08),1.2*sin(1.08),0),.1,.075);
  d=vec2(smin(k,st,.12),SKIN);d=U(d,vec2(length(p-vec3(1.05-1.2*cos(1.09),1.2*sin(1.09),0))-.082,DARK));
  d=U(d,vec2(length(p-vec3(1.05-1.25*cos(.925),-1.25*sin(.925),0))-.075,DARK));}
 else if(uKind==STRAWBERRY){vec3 q=p;float y=(q.y+.1);float w=.8*sqrt(max(0.,1.-pow(abs((y-.1)/.92),y>.1?2.6:1.65)));
  float k=(length(q.xz)-w)*.62;k=max(k,abs(y-.08)-.93);k=smin(k,ell(p-vec3(0,.12,0),vec3(.76,.6,.76)),.12);
  if(k<.05){vec4 f=fib(normalize(p*vec3(1,.9,1)),150.);k+=.028*smoothstep(.988,.9975,f.w);}d.x=k*.8;
  for(int i=0;i<7;i++){float b=float(i)/7.*2.*PI+.35;vec3 s=p-vec3(0,.68,0);s.xz*=rot(b);s.xy*=rot(-.38);d=U(d,vec2(leaf(s,.62,.13),LEAF));}
  d=U(d,vec2(cap(p,vec3(0,.65,0),vec3(.06,1.02,0),.05,.045),LEAF));}
 else if(uKind==PINEAPPLE){vec3 q=p-vec3(0,-.22,0);float k=ell(q,vec3(.62,.76,.62));float u=a/(2.*PI)*9.,v=q.y*4.4;
  vec2 g=vec2(u+v*.5,u-v*.5);vec2 c=abs(fract(g)-.5);float m=max(c.x,c.y);k+=.055*smoothstep(.3,.5,m)-.05*smoothstep(.12,.0,length(c));d.x=k*.6;
  for(int j=0;j<3;j++)for(int i=0;i<6;i++){float b=(float(i)+float(j)*.5)/6.*2.*PI;vec3 s=p-vec3(0,.42+float(j)*.1,0);s.xz*=rot(b);s.xy*=rot(-.7-float(j)*.27);
   d=U(d,vec2(leaf(s,.62-.02*float(j),.085),LEAF));}}
 else if(uKind==COCONUT){float k=ell(p,vec3(.95,.97,.95));k-=.035*fbm(p*vec3(14,3,14))+.015*noise(p*vec3(50,9,50));d.x=k*.8;
  for(int i=0;i<3;i++){float b=float(i)*2.094+.6;vec3 c=normalize(vec3(cos(b)*.3,.9,sin(b)*.3+.12))*.97;d.x=max(d.x,-(length(p-c)-.085));}}
 else if(uKind==MANGO){vec3 q=p;q.xy*=rot(-.5);float k=ell(q,vec3(.7,.93,.62));k=smin(k,length(q-vec3(.18,-.35,0))-.5,.35);d.x=k*.9;
  d=U(d,vec2(cap(q,vec3(-.02,.85,0),vec3(-.02,1.0,0),.06,.045),STEM));}
 else if(uKind==PEAR){float k=length(p-vec3(0,-.33,0))-.64;k=smin(k,ell(p-vec3(.03,.42,0),vec3(.35,.44,.35)),.52);k+=.06*exp(-40.*rx*rx)*step(0.,p.y);d.x=k*.9;
  d=U(d,vec2(cap(p,vec3(.03,.78,0),vec3(.13,1.1,0),.035,.05),STEM));vec3 q=p-vec3(.06,.86,0);q.xy*=rot(.2);d=U(d,vec2(leaf(q,.6,.17),LEAF));}
 else if(uKind==BLUEBERRY){float k=ell(p,vec3(.94,.86,.94));vec3 q=p;q.yz*=rot(-.62);float r=length(q.xz),b=atan(q.z,q.x);
  float crown=.34+.075*cos(b*5.);k=max(k,-(ell(q-vec3(0,.93,0),vec3(.27,.2,.27))));
  float ring=length(vec2(r-crown*.92,q.y-.84-.05*cos(b*5.)))-.05;k=smin(k,ring,.09);d.x=k*.8;}
 else if(uKind==CRANBERRY){d.x=ell(p,vec3(.8,.93,.8));d.x+=.1*exp(-60.*rx*rx)*step(0.,p.y);float b=a;
  d=U(d,vec2(length(vec2(rx-.09-.02*cos(b*4.),p.y+.93))-.03,DARK));d=U(d,vec2(cap(p,vec3(0,.8,0),vec3(.1,1.12,0),.028,.035),STEM));}
 else if(uKind==GRAPE){for(int i=0;i<15;i++)d.x=min(d.x,length(p-grapeC(i))-.285);
  d=U(d,vec2(cap(p,vec3(0,.5,0),vec3(.04,1.08,0),.045,.055),STEM));vec3 q=p-vec3(.02,.86,.05);q.xy*=rot(.15);q.xz*=rot(.4);d=U(d,vec2(leaf(q,.72,.3),LEAF));}
 else if(uKind==PAWPAW){vec3 q=p;q.xy*=rot(-.35);float k=ell(q,vec3(.62,.93,.62));k=smin(k,length(q-vec3(.13,-.3,0))-.52,.3);k=smin(k,length(q-vec3(-.05,.42,0))-.46,.3);k+=.012*noise(p*6.);d.x=k*.9;
  d=U(d,vec2(cap(q,vec3(0,.88,0),vec3(.05,1.1,0),.06,.07),STEM));}
 else if(uKind==CHERRY||uKind==DOUBLE){vec3 l=p-vec3(-.45,-.42,.06),r=p-vec3(.47,-.32,-.06);float k=length(l)-.47;k+=.1*exp(-40.*dot(l.xz,l.xz))*step(0.,l.y);
  float k2=length(r)-.47;k2+=.1*exp(-40.*dot(r.xz,r.xz))*step(0.,r.y);d.x=min(k,k2);
  vec3 t=vec3(.12,1.02,0);float s=1e3;vec3 A=vec3(-.45,-.08,.06),B=vec3(.47,.02,-.06),M1=vec3(-.24,.55,.03),M2=vec3(.4,.6,0);
  s=min(cap(p,A,M1,.028,.026),cap(p,M1,t,.026,.035));s=min(s,min(cap(p,B,M2,.028,.026),cap(p,M2,t,.026,.035)));d=U(d,vec2(s,STEM));
  vec3 q=p-vec3(.12,1.,0);q.x=-q.x;q.xy*=rot(-.3);d=U(d,vec2(leaf(q,.72,.2),LEAF));}
 else if(uKind==AVOCADO){float k=length(p-vec3(0,-.27,0))-.68;k=smin(k,ell(p-vec3(0,.46,0),vec3(.38,.44,.38)),.5);k-=.02*noise(p*17.)+.012*noise(p*34.);d.x=k*.85;
  d=U(d,vec2(cap(p,vec3(0,.86,0),vec3(.02,.97,0),.07,.06),STEM));}
 else if(uKind==FREEZE){vec4 f=fib(n,34.);d.x=(length(p)-.9+.16*(1.-f.w)*8.*.18)*.8;d.x=max(d.x,dot(p,f.xyz)-.86);}
 else if(uKind==STORM){float k=ell(p,vec3(.78,.88,.78));d.x=k*.9; // 火龙果的鳞片
  for(int j=0;j<4;j++)for(int i=0;i<6;i++){float y=-.62+float(j)*.42;float rr=.76*sqrt(max(0.,1.-y*y/.8));float b=(float(i)+float(j)*.5)/6.*2.*PI;
   vec3 s=p;s.xz*=rot(b);s-=vec3(rr-.03,y,0);s.xy*=rot(-1.0);d=U(d,vec2(leaf(s,.44,.13)-.01,LEAF));}}
 else if(uKind==GIANT){float b=a;vec3 q=p;q.y*=1.18;float rib=abs(sin(b*5.));float rr=length(q.xz);float k=length(vec2(rr-.36,q.y))-.52;k-=.085*pow(rib,.6)*smoothstep(0.05,.6,rr);d.x=k*.7;
  d=U(d,vec2(cap(p,vec3(0,.3,0),vec3(.02,.62,0),.13,.085),STEM));d=U(d,vec2(cap(p,vec3(.02,.62,0),vec3(.2,.86,.03),.085,.1),STEM));}
 else if(uKind==BOMB){d.x=length(p)-.9;vec3 q=p;q.xy*=rot(-.35);d=U(d,vec2(max(length(q.xz)-.24,abs(q.y-.95)-.12)-.02,DARK));
  d=U(d,vec2(cap(q,vec3(0,1.,0),vec3(.1,1.17,0),.045,.045),STEM));d=U(d,vec2(cap(q,vec3(.1,1.17,0),vec3(.28,1.2,0),.045,.04),STEM));}
 return d;}

vec3 cutP(vec3 p){return p;}
vec2 map(vec3 p){vec2 d=mapFull(p);
 if(uPart!=0){float c=uPart==1?p.y:-p.y;
  if(uKind==COCONUT)d.x=max(d.x,-(length(p)-.62));
  if(uKind==CRANBERRY){vec3 q=p;q.xz=abs(q.xz)-.24;d.x=max(d.x,-(length(q*vec3(1,.6,1))-.15));}
  if((uKind==PEACH||uKind==AVOCADO||uKind==CHERRY||uKind==DOUBLE)&&uPart==-1){ // 果核留在下半，上半是凹坑
   float k=uKind==PEACH?ell(p,vec3(.36,.3,.3)):uKind==AVOCADO?length(p-vec3(0,-.05,0))-.36:1e3;d.x=max(d.x,-k);}
  if(c>d.x)d.x=c;
  if((uKind==PEACH||uKind==AVOCADO)&&uPart==1){float k=uKind==PEACH?ell(p,vec3(.34,.28,.28))+.02*noise(p*16.):length(p-vec3(0,-.05,0))-.34;d=U(d,vec2(k*.9,5.));}
 }
 return d;}

vec3 normal(vec3 p){vec2 e=vec2(.0012,-.0012);return normalize(e.xyy*map(p+e.xyy).x+e.yyx*map(p+e.yyx).x+e.yxy*map(p+e.yxy).x+e.xxx*map(p+e.xxx).x);}

struct Mat{vec3 c;float rough;float spec;float sss;float metal;vec3 emit;};
Mat M(vec3 c,float r,float s,float ss){return Mat(c,r,s,ss,0.,vec3(0));}

Mat skin(vec3 p,vec3 n0){
 vec3 n=normalize(p);float a=atan(p.z,p.x),f=fbm(p*3.);
 if(uKind==WATERMELON){float w=a+.22*(fbm(p*vec3(3.,5.,3.))-.5)*2.;float s=cos(w*7.);float j=fbm(p*9.)-.5;float t=smoothstep(-.15,.35,s+j*1.5);
  vec3 c=mix(vec3(.36,.68,.16),vec3(.025,.2,.045),t);c=mix(c,vec3(.6,.8,.3),.35*smoothstep(.55,.75,fbm(p*14.))*(1.-t));return M(c,.28,.55,.15);}
 if(uKind==ORANGE)return M(mix(vec3(1.,.27,.004),vec3(1.,.36,.012),f)*(1.-.25*smoothstep(.75,.95,p.y)),.38,.5,.35);
 if(uKind==APPLE){float s=fbm(vec3(a*9.,p.y*1.3,1.));vec3 c=mix(vec3(.72,.015,.03),vec3(.95,.1,.05),smoothstep(.35,.7,s));float top=smoothstep(.35,.75,p.y)*smoothstep(.6,.1,length(p.xz));
  c=mix(c,vec3(.75,.75,.15),top*.8);c=mix(c,vec3(1.,.75,.4),.45*smoothstep(.9997,.99985,fib(n,170.).w)*smoothstep(-.6,.6,p.y));return M(c,.18,.8,.2);}
 if(uKind==PEACH){float b=smoothstep(-.5,.7,p.x*.7+p.y*.5+(f-.5)*1.5);return M(mix(vec3(1.,.62,.26),vec3(.95,.2,.18),b),.7,.15,.55);}
 if(uKind==LEMON)return M(mix(vec3(1.,.78,.02),vec3(1.,.88,.12),f)*mix(vec3(1),vec3(.8,.95,.4),.4*smoothstep(.7,1.,p.y)),.35,.5,.4);
 if(uKind==KIWI){float h=noise(p*vec3(70,16,70));return M(mix(vec3(.24,.13,.04),vec3(.5,.34,.13),h*.7+f*.4),.85,.1,.1);}
 if(uKind==BANANA){vec3 c=mix(vec3(1.,.74,.05),vec3(1.,.83,.16),f);float e=abs(p.y);c=mix(c,vec3(.62,.72,.12),.75*smoothstep(.62,1.,e));
  c=mix(c,vec3(.3,.17,.04),.8*smoothstep(.81,.84,noise(p*vec3(26,13,26))));return M(c,.42,.35,.35);}
 if(uKind==STRAWBERRY){vec4 b=fib(normalize(p*vec3(1,.9,1)),150.);vec3 c=mix(vec3(.88,.02,.03),vec3(1.,.12,.06),f);c=mix(c,vec3(1.,.55,.3),.6*smoothstep(.45,.75,p.y));
  c=mix(c,vec3(1.,.82,.3),smoothstep(.9986,.9991,b.w));return M(c,.2,.8,.4);}
 if(uKind==PINEAPPLE){vec3 q=p-vec3(0,-.22,0);vec2 g=vec2(a/(2.*PI)*9.+q.y*2.2,a/(2.*PI)*9.-q.y*2.2);vec2 c=abs(fract(g)-.5);float m=max(c.x,c.y);
  vec3 k=mix(vec3(.98,.6,.06),vec3(.45,.26,.04),smoothstep(.27,.48,m));k=mix(k,vec3(.55,.55,.1),.5*smoothstep(-.1,.6,q.y+f*.4));k=mix(k,vec3(.35,.17,.05),smoothstep(.13,.04,length(c)));return M(k,.5,.35,.2);}
 if(uKind==COCONUT){float h=fbm(p*vec3(26,3,26));return M(mix(vec3(.16,.07,.025),vec3(.52,.32,.15),h*1.1),.9,.08,.05);}
 if(uKind==MANGO){float b=smoothstep(-.6,.6,p.x*.6+p.y*.8+(f-.5));vec3 c=mix(vec3(1.,.66,.05),vec3(.93,.2,.06),b);c=mix(c,vec3(.45,.6,.1),.55*smoothstep(-.1,-.8,p.x*.8+p.y*.5));return M(c,.3,.5,.35);}
 if(uKind==PEAR){vec3 c=mix(vec3(.66,.76,.13),vec3(.9,.84,.2),f);c=mix(c,vec3(.9,.38,.12),.45*smoothstep(.1,.75,p.x+(f-.5)));c=mix(c,vec3(.45,.35,.1),.5*smoothstep(.9996,.9998,fib(n,240.).w));return M(c,.35,.4,.3);}
 if(uKind==BLUEBERRY){float b=fbm(p*4.+3.);vec3 c=mix(vec3(.035,.05,.22),vec3(.3,.4,.78),smoothstep(.25,.75,b));vec3 q=p;q.yz*=rot(-.62);c=mix(c,vec3(.06,.03,.1),smoothstep(.35,.22,length(q.xz))*step(0.,q.y));return M(c,.55,.3,.15);}
 if(uKind==CRANBERRY){vec3 c=mix(vec3(.55,.0,.03),vec3(.95,.05,.08),smoothstep(.3,.7,f+.2*p.y));return M(c,.12,1.,.3);}
 if(uKind==GRAPE){float b=fbm(p*5.);vec3 c=mix(vec3(.09,.015,.2),vec3(.36,.22,.62),smoothstep(.35,.75,b));return M(c,.3,.6,.3);}
 if(uKind==PAWPAW){vec3 c=mix(vec3(.5,.62,.13),vec3(.74,.76,.27),f);c=mix(c,vec3(.13,.09,.04),.85*smoothstep(.62,.72,fbm(p*vec3(7,5,7)+4.)));return M(c,.5,.3,.25);}
 if(uKind==CHERRY)return M(mix(vec3(.42,.0,.03),vec3(.85,.02,.07),f*1.1),.1,1.,.25);
 if(uKind==DOUBLE){Mat m=M(mix(vec3(1.,.05,.42),vec3(1.,.5,.03),smoothstep(-.1,.1,p.x)),.12,1.,.3);m.emit=m.c*.18;return m;}
 if(uKind==AVOCADO)return M(mix(vec3(.05,.09,.025),vec3(.2,.27,.07),fbm(p*10.)),.5,.4,.05);
 if(uKind==GOLDEN){Mat m=M(vec3(1.,.66,.14),.16,1.,0.);m.metal=1.;m.emit=vec3(.12,.06,.0);return m;}
 if(uKind==FREEZE){float y1=-1.,y2=-1.;for(float i=0.;i<34.;i++){float y=1.-(2.*i+1.)/34.,r=sqrt(1.-y*y),b=i*2.399963;float d=dot(vec3(cos(b)*r,y,sin(b)*r),n);if(d>y1){y2=y1;y1=d;}else if(d>y2)y2=d;}
  float edge=smoothstep(.03,.0,y1-y2);Mat m=M(mix(mix(vec3(.12,.5,.95),vec3(.45,.82,1.),f),vec3(1.),.75*edge),.06,1.6,.7);m.emit=vec3(.02,.12,.24)+edge*.12;return m;}
 if(uKind==STORM)return M(mix(vec3(.85,.03,.38),vec3(1.,.2,.5),f),.3,.6,.4);
 if(uKind==GIANT){float r=abs(sin(a*5.));vec3 c=mix(vec3(.75,.2,.0),vec3(1.,.5,.04),pow(r,.5)*(.7+.5*f));return M(c,.35,.5,.25);}
 if(uKind==BOMB){vec3 c=vec3(.018,.02,.03);vec2 q=p.xy-vec2(0.,-.02);q*=rot(PI/4.);float x=min(abs(q.x),abs(q.y));float l=max(abs(q.x),abs(q.y));float w=noise(p*30.)*.012;
  float cross_=smoothstep(.115,.095,x+w)*smoothstep(.52,.5,l+w)*step(0.,p.z);Mat m=M(mix(c,vec3(.95,.03,.02),cross_),mix(.2,.4,cross_),1.,0.);m.emit=vec3(.5,.0,.0)*cross_;
  float band=smoothstep(.045,.03,abs(length(p.xy)-.66))*step(0.,p.z);m.c=mix(m.c,vec3(.95,.03,.02),band);m.emit=mix(m.emit,vec3(.5,0,0),band);return m;}
 return M(vec3(1,0,1),.5,.5,0.);}

float seg(float a,float n){return abs(fract(a/(2.*PI)*n)-.5)*2.;} // 1 在瓣膜处
Mat face(vec3 p){ // 切面
 vec3 q=vec3(p.x,0.,p.z);float dep=-mapFull(q).x,r=length(q.xz),a=atan(q.z,q.x);float nn=noise(vec3(q.xz*40.,2.)),f=fbm(vec3(q.xz*6.,5.));
 if(uKind==WATERMELON){vec3 c=mix(vec3(1.,.09,.13),vec3(.88,.02,.07),smoothstep(.3,.8,r));c+=.13*(f-.5)+.07*(nn-.5);c=mix(c,vec3(1.,.42,.4),.35*smoothstep(.25,0.,r));
  c=mix(c,vec3(1.,.78,.68),smoothstep(.17,.13,dep));c=mix(c,vec3(.86,.96,.66),smoothstep(.13,.1,dep));c=mix(c,vec3(.1,.38,.08),smoothstep(.045,.02,dep));
  float s=0.;for(int i=0;i<19;i++){float R=i<7?.36:.63;float b=i<7?float(i)/7.*2.*PI:float(i)/12.*2.*PI+.3;vec2 v=q.xz-R*vec2(cos(b),sin(b));v*=rot(b);v.y*=1.9;s=max(s,smoothstep(.062,.05,length(v)));}
  c=mix(c,vec3(.03,.012,.01),s);return M(c,mix(.3,.15,s),.7,.5);}
 if(uKind==ORANGE||uKind==LEMON){bool L=uKind==LEMON;float R=r+dep;float m=seg(a,L?9.:10.);float pulp=fbm(vec3(cos(a)*r*7.+r*3.,sin(a)*r*7.,r*4.))+.35*noise(vec3(a*22.,r*7.,1.));
  vec3 c=L?mix(vec3(.96,.8,.12),vec3(1.,.95,.42),pulp):mix(vec3(1.,.2,.0),vec3(1.,.4,.03),pulp);vec3 pith=L?vec3(1.,.97,.78):vec3(1.,.9,.68);
  float line=smoothstep(.028,.01,(1.-m)*r*.33);c=mix(c,pith,line*.9);c=mix(c,pith,smoothstep(.1,.06,r));c=mix(c,pith,smoothstep(.105,.085,dep));c=mix(c,L?vec3(1.,.8,.05):vec3(1.,.45,.02),smoothstep(.045,.03,dep));return M(c,.16,.9,.6);}
 if(uKind==APPLE||uKind==GOLDEN){vec3 c=mix(vec3(.99,.93,.66),vec3(1.,.97,.82),f);if(uKind==GOLDEN)c=mix(c,vec3(1.,.8,.25),.55);float st=.26+.09*cos(a*5.);c=mix(c,vec3(.86,.82,.45),.6*smoothstep(.02,.0,abs(r-st)));
  for(int i=0;i<5;i++){float b=float(i)/5.*2.*PI;vec2 v=q.xz-.2*vec2(cos(b),sin(b));v*=rot(b);v.y*=2.;c=mix(c,vec3(.93,.86,.55),smoothstep(.13,.1,length(v)));c=mix(c,vec3(.2,.07,.02),smoothstep(.08,.065,length(v)));}
  c=mix(c,uKind==GOLDEN?vec3(1.,.6,.05):vec3(.8,.03,.05),smoothstep(.03,.015,dep));return M(c,.3,.5,.5);}
 if(uKind==PEACH){vec3 c=mix(vec3(1.,.66,.2),vec3(1.,.78,.36),f);c=mix(c,vec3(.85,.1,.1),smoothstep(.55,.33,r+.12*noise(vec3(a*9.,r*3.,0.)))*.85);c=mix(c,vec3(.95,.3,.2),smoothstep(.04,.015,dep));return M(c,.2,.8,.6);}
 if(uKind==KIWI){float ray=noise(vec3(cos(a)*14.,sin(a)*14.,r*2.));vec3 c=mix(vec3(.3,.62,.05),vec3(.6,.84,.16),ray*.8+.2*f);c=mix(c,vec3(.62,.86,.25),smoothstep(.2,.42,r)*0.+.0);
  c=mix(c,vec3(.95,.97,.76),smoothstep(.24,.16,r+.05*ray));for(int i=0;i<34;i++){float b=float(i)/34.*2.*PI;float R=.34+.07*sin(float(i)*2.4);vec2 v=q.xz-R*vec2(cos(b),sin(b));v*=rot(b);v.y*=1.7;c=mix(c,vec3(.02,.015,.02),smoothstep(.042,.03,length(v)));}
  c=mix(c,vec3(.35,.22,.08),smoothstep(.03,.012,dep));return M(c,.15,.9,.5);}
 if(uKind==BANANA){vec2 v=q.xz-vec2(-.2,0.);float R=length(v),b=atan(v.y,v.x);vec3 c=mix(vec3(1.,.93,.66),vec3(1.,.97,.8),f);c=mix(c,vec3(.93,.8,.45),.5*smoothstep(.1,.07,R+.02*cos(b*3.)));c=mix(c,vec3(.35,.22,.08),smoothstep(.022,.012,abs(R-.05)+.03*step(.0,-cos(b*3.))));
  c=mix(c,vec3(1.,.82,.25),smoothstep(.055,.03,dep));return M(c,.4,.4,.6);}
 if(uKind==STRAWBERRY){float ray=noise(vec3(a*7.,r*2.,3.));vec3 c=mix(vec3(1.,.78,.7),vec3(.95,.06,.08),smoothstep(.12,.55,r+.16*ray));c=mix(c,vec3(1.,.85,.8),.6*smoothstep(.05,.0,abs(r-.16-.05*cos(a*3.))));c=mix(c,vec3(.85,.01,.03),smoothstep(.1,.03,dep));return M(c,.2,.8,.6);}
 if(uKind==PINEAPPLE){float ray=noise(vec3(cos(a)*16.,sin(a)*16.,r*3.));vec3 c=mix(vec3(1.,.72,.08),vec3(1.,.88,.35),ray);c=mix(c,vec3(1.,.93,.6),smoothstep(.2,.15,r));c=mix(c,vec3(.9,.55,.05),.6*smoothstep(.75,1.,seg(a,14.))*smoothstep(.2,.4,r));c=mix(c,vec3(.5,.3,.05),smoothstep(.07,.03,dep));return M(c,.18,.8,.6);}
 if(uKind==COCONUT){vec3 c=mix(vec3(.97,.97,.94),vec3(1.),f);c=mix(c,vec3(.3,.15,.06),smoothstep(.09,.07,dep));return M(c,.35,.5,.4);}
 if(uKind==MANGO){vec3 c=mix(vec3(1.,.56,.02),vec3(1.,.72,.12),f+.3*noise(vec3(a*20.,r*3.,0.)));float s=ell(vec3(q.x,0,q.z),vec3(.4,1.,.15));c=mix(c,vec3(.97,.86,.55),smoothstep(.02,-.02,s));c=mix(c,vec3(.95,.45,.05),smoothstep(.04,.015,dep));return M(c,.17,.85,.6);}
 if(uKind==PEAR){vec3 c=mix(vec3(.97,.95,.76),vec3(1.,.99,.88),f+.3*nn);c=mix(c,vec3(.88,.85,.55),.5*smoothstep(.27,.2,r));for(int i=0;i<5;i++){float b=float(i)/5.*2.*PI;vec2 v=q.xz-.14*vec2(cos(b),sin(b));v*=rot(b);v.y*=2.;c=mix(c,vec3(.15,.06,.02),smoothstep(.065,.05,length(v)));}
  c=mix(c,vec3(.7,.75,.2),smoothstep(.03,.015,dep));return M(c,.25,.6,.55);}
 if(uKind==BLUEBERRY){vec3 c=mix(vec3(.74,.82,.5),vec3(.9,.92,.68),f);c=mix(c,vec3(.45,.16,.5),smoothstep(.3,.05,dep+.1*f));c=mix(c,vec3(.12,.08,.4),smoothstep(.07,.03,dep));
  c=mix(c,vec3(.6,.55,.35),.6*smoothstep(.02,.0,abs(r-.3-.08*cos(a*5.))));for(int i=0;i<10;i++){float b=float(i)/10.*2.*PI;c=mix(c,vec3(.42,.2,.08),smoothstep(.045,.03,length(q.xz-(.26+.08*float(i%2))*vec2(cos(b),sin(b)))));}return M(c,.15,.9,.6);}
 if(uKind==CRANBERRY){vec3 c=mix(vec3(1.,.9,.88),vec3(1.,.72,.72),f);c=mix(c,vec3(.8,.02,.06),smoothstep(.12,.04,dep));return M(c,.2,.8,.5);}
 if(uKind==GRAPE){vec3 c=mix(vec3(.55,.68,.28),vec3(.8,.88,.5),smoothstep(.0,.2,dep)*(.6+.5*f));vec2 best=vec2(9);for(int i=0;i<15;i++){vec3 g=grapeC(i);if(abs(g.y)<.285){vec2 v=q.xz-g.xz;if(length(v)<length(best))best=v;}}
  best.x=abs(best.x)-.05;best.y*=.55;c=mix(c,vec3(.32,.17,.05),smoothstep(.045,.035,length(best)));c=mix(c,vec3(.22,.05,.38),smoothstep(.055,.025,dep));return M(c,.12,1.,.7);}
 if(uKind==PAWPAW){vec3 c=mix(vec3(1.,.8,.3),vec3(1.,.9,.52),f);for(int i=0;i<4;i++){vec2 v=q.xz-vec2((i%2==0?-1.:1.)*.17,(i<2?-1.:1.)*.24);v*=rot(.4*(i%2==0?1.:-1.));v.x*=1.7;c=mix(c,vec3(.97,.84,.5),smoothstep(.2,.17,length(v)));c=mix(c,vec3(.1,.035,.015),smoothstep(.15,.135,length(v)));}
  c=mix(c,vec3(.55,.65,.15),smoothstep(.045,.02,dep));return M(c,.22,.7,.6);}
 if(uKind==CHERRY||uKind==DOUBLE){vec3 c=mix(vec3(.75,.02,.08),vec3(.95,.12,.16),f);vec2 v=q.x<0.?q.xz-vec2(-.45,.06):q.xz-vec2(.47,-.06);float R=length(v);
  if(uKind==DOUBLE)c=mix(vec3(1.,.5,.3),vec3(1.,.75,.4),f);c=mix(c,vec3(.45,.0,.05),smoothstep(.05,.02,dep));c=mix(c,vec3(.78,.55,.32),smoothstep(.17,.155,R));c*=1.-.4*smoothstep(.03,.0,abs(R-.165));return M(c,.14,1.,.5);}
 if(uKind==AVOCADO){vec3 c=mix(vec3(.94,.9,.42),vec3(.62,.76,.2),smoothstep(.25,.06,dep+.06*f));c=mix(c,vec3(.12,.2,.04),smoothstep(.035,.015,dep));return M(c,.3,.5,.6);}
 if(uKind==FREEZE){float cr=fbm(vec3(q.xz*5.,1.));vec3 c=mix(vec3(.55,.85,1.),vec3(.95,1.,1.),cr);c=mix(c,vec3(.2,.6,.95),smoothstep(.04,.0,abs(fract(a/(2.*PI)*6.)-.5)*r)*.8);Mat m=M(c,.08,1.3,.8);m.emit=vec3(.04,.14,.22);return m;}
 if(uKind==STORM){vec3 c=vec3(.98,.96,.98)*(.94+.08*f);float s=0.;for(float i=0.;i<120.;i++){float R=.62*sqrt((i+.5)/120.);float b=i*2.4;s=max(s,smoothstep(.026,.017,length(q.xz-R*vec2(cos(b),sin(b))-.02*vec2(hash(vec3(i,1,2)),hash(vec3(i,3,2))))));}
  c=mix(c,vec3(.02),s);c=mix(c,vec3(.95,.06,.42),smoothstep(.09,.05,dep));return M(c,.2,.8,.5);}
 if(uKind==GIANT){vec3 c=mix(vec3(1.,.5,.05),vec3(1.,.66,.16),f);float str=noise(vec3(a*26.,r*9.,2.));c=mix(c,mix(vec3(.95,.4,.03),vec3(1.,.72,.25),str),smoothstep(.56,.48,r));for(int i=0;i<16;i++){float b=float(i)/16.*2.*PI;vec2 v=q.xz-(.34+.08*sin(float(i)*3.))*vec2(cos(b),sin(b));v*=rot(b+.5);v.y*=2.;c=mix(c,vec3(1.,.93,.72),smoothstep(.075,.06,length(v)));}
  c=mix(c,vec3(.9,.32,.0),smoothstep(.045,.02,dep));return M(c,.25,.6,.5);}
 return M(vec3(.05),.5,.3,0.);}

Mat material(vec3 p,vec3 n,float id){
 if(uPart!=0){if(abs(p.y)<.003&&abs(n.y)>.9&&id!=STEM&&id!=LEAF&&id!=5.)return face(p);
  if(uKind==COCONUT&&id==SKIN&&length(p)<.7)return M(vec3(.95,.97,.98)*(.9+.1*noise(p*8.)),.3,.6,.5);
  if(uKind==CRANBERRY&&id==SKIN&&-mapFull(p).x>.05)return M(vec3(.98,.72,.7),.4,.4,.5);
  if(uPart==-1&&uKind==PEACH&&length(p)<.45)return M(vec3(.7,.1,.08),.35,.5,.4);
  if(uPart==-1&&uKind==AVOCADO&&length(p-vec3(0,-.05,0))<.42)return M(vec3(.88,.85,.38),.35,.5,.5);}
 if(id==STEM){if(uKind==BOMB)return M(mix(vec3(.75,.55,.3),vec3(.4,.25,.1),step(.5,fract((p.x*1.2+p.y)*14.))),.8,.1,0.);
  if(uKind==CHERRY||uKind==GRAPE||uKind==DOUBLE)return M(vec3(.34,.48,.1),.5,.3,.2);if(uKind==GIANT)return M(mix(vec3(.3,.36,.1),vec3(.5,.45,.2),noise(p*vec3(20,3,20))),.8,.1,.1);return M(vec3(.27,.15,.05)*(.7+.6*noise(p*20.)),.8,.1,0.);}
 if(id==LEAF){float v=noise(p*vec3(12,12,12));if(uKind==STORM)return M(mix(vec3(1.,.25,.55),vec3(.45,.8,.2),smoothstep(.78,1.02,length(p))),.4,.4,.4);
  if(uKind==PINEAPPLE)return M(mix(vec3(.06,.28,.1),vec3(.35,.6,.25),v*.8),.45,.4,.3);
  if(uKind==GOLDEN){Mat m=M(vec3(.95,.75,.2),.25,1.,0.);m.metal=1.;return m;}return M(mix(vec3(.08,.36,.05),vec3(.32,.66,.12),v),.4,.45,.45);}
 if(id==DARK){if(uKind==BOMB){Mat m=M(vec3(.42,.38,.33),.25,1.,0.);m.metal=.8;return m;}return M(vec3(.12,.07,.03),.8,.1,0.);}
 if(id==5.){if(uKind==PEACH)return M(vec3(.4,.16,.06)*(.6+.8*noise(p*18.)),.6,.3,.1);return M(mix(vec3(.42,.2,.08),vec3(.6,.34,.15),fbm(p*5.)),.25,.7,.1);}
 return skin(p,n);}

// 影棚式布光：左上主光柔光箱、右侧补光、顶部轮廓光。
vec3 envLight(vec3 r,float rough){vec3 c=mix(vec3(.16,.13,.14),vec3(.5,.6,.72),smoothstep(-.6,1.,r.y));
 vec3 k=normalize(vec3(-.55,.75,.62));float w=mix(.03,.4,rough);float a=dot(r,k);c+=vec3(1.,.96,.88)*3.6*smoothstep(1.-.1-w,1.-.06+w*.05,a)/(1.+rough*5.);
 c+=vec3(.6,.8,1.)*.9*smoothstep(.75-w,.95,dot(r,normalize(vec3(.95,.15,.35))))/(1.+rough*3.);return c;}

vec4 render(vec2 uv){
 float tilt=uPart==0?.12:(uPart==1?.68:-.68);if(uPart!=0&&uKind==BANANA)tilt*=.85;
 if(uPart==-1&&(uKind==CHERRY||uKind==DOUBLE))uv.y+=.3;
 vec3 rd=vec3(0,0,-1),ro=vec3(uv,4.);
 ro.yz*=rot(-tilt);rd.yz*=rot(-tilt);
 mat2 yaw=rot(uPart==0?.0:.25);ro.xz*=yaw;rd.xz*=yaw;
 float t=2.2;vec2 h=vec2(0);bool hit=false;
 for(int i=0;i<220;i++){h=map(ro+rd*t);if(h.x<.0012){hit=true;break;}t+=h.x*.7;if(t>6.2)break;}
 if(!hit)return vec4(0);
 vec3 p=ro+rd*t,n=normal(p);
 bool onFace=uPart!=0&&abs(p.y)<.004&&h.y!=5.;
 if(onFace&&h.y!=STEM&&h.y!=LEAF&&mapFull(p).x<-.004){float inn=1.;if(uKind==COCONUT)inn=step(.62,length(p));if(inn>.5&&abs(n.y)>.6)n=vec3(0,uPart==1?1.:-1.,0);}
 Mat m=material(p,n,h.y);
 if(onFace&&abs(n.y)>.99)n=normalize(n+.06*vec3(noise(p*24.)-.5,0,noise(p*24.+9.)-.5));
 vec3 L=normalize(vec3(-.55,.75,.62)),V=vec3(0,0,1);
 // 灯光固定在镜头坐标系。
 vec3 nv=n;nv.xz*=rot(uPart==0?-.0:-.25);nv.yz*=rot(tilt);
 float ao=1.;{float s=0.,w=1.;for(int i=1;i<=5;i++){float e=.05*float(i);s+=(e-map(p+n*e).x)*w;w*=.7;}ao=clamp(1.-1.5*s,.15,1.);}
 float sh=1.;{vec3 l=L;l.yz*=rot(-tilt);l.xz*=rot(uPart==0?.0:.25);float s=.03;for(int i=0;i<36;i++){float d=map(p+n*.01+l*s).x;sh=min(sh,9.*d/s);s+=clamp(d,.02,.12);if(sh<.01||s>2.)break;}sh=clamp(sh,0.,1.);sh=mix(.35,1.,sh);}
 float nl=dot(nv,L);float wrap=mix(max(nl,0.),max((nl+.55)/1.55,0.),clamp(m.sss*1.4,0.,1.));
 vec3 alb=pow(max(m.c,vec3(0)),vec3(m.metal>.5?1.3:1.55));
 vec3 dif=alb*(vec3(1.3,1.24,1.14)*wrap*sh+mix(vec3(.24,.18,.2),vec3(.42,.5,.6),nv.y*.5+.5)*ao*.85+vec3(.25,.33,.45)*max(dot(nv,normalize(vec3(.9,.0,.4))),0.)*.6);
 dif+=alb*alb*m.sss*.35*pow(1.-max(nv.z,0.),2.)*ao; // 薄边透光
 float fr=mix(.04,1.,pow(1.-max(nv.z,0.),5.));vec3 R=reflect(-V,nv);
 vec3 env=envLight(R,m.rough)*mix(1.,ao,.7);
 vec3 spec=env*mix(vec3(fr*m.spec*1.7+.035*m.spec),alb*1.1,m.metal)*mix(sh,1.,.4);
 float hv=max(dot(nv,normalize(L+V)),0.);spec+=vec3(1.,.97,.9)*m.spec*(1.-m.metal*.3)*pow(hv,mix(260.,14.,sqrt(m.rough)))*mix(.95,.16,m.rough)*sh;
 vec3 c=mix(dif,dif*.12,m.metal)+spec+m.emit;
 c+=vec3(.55,.7,.9)*.35*pow(1.-max(nv.z,0.),3.)*smoothstep(-.1,.8,nv.y)*m.spec;
 c=c*1.12;c=(c*(2.51*c+.03))/(c*(2.43*c+.59)+.14);c=mix(vec3(dot(c,vec3(.3,.59,.11))),c,1.22);
 return vec4(pow(clamp(c,0.,1.),vec3(1./2.05)),1);}

void main(){vec4 s=vec4(0);const int N=3;
 for(int y=0;y<N;y++)for(int x=0;x<N;x++){vec2 f=(gl_FragCoord.xy+(vec2(x,y)+.5)/float(N)-.5)/uRes;vec4 c=render((f-.5)*2.6);s+=vec4(c.rgb*c.a,c.a);}
 s/=float(N*N);outColor=vec4(s.a>0.?s.rgb/s.a:vec3(0),s.a);}
