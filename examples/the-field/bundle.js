var no={matte:0,stone:32,wood:64,foliage:96,terracotta:128,metal:160,glass:208,bioFluid:240};function Z(n,t,i){return n<t?t:n>i?i:n}function oo(n,t,i){return n+(t-n)*i}function ge(n,t){return[n[0]-t[0],n[1]-t[1],n[2]-t[2]]}function je(n,t){return n[0]*t[0]+n[1]*t[1]+n[2]*t[2]}function Oe(n,t){return[n[1]*t[2]-n[2]*t[1],n[2]*t[0]-n[0]*t[2],n[0]*t[1]-n[1]*t[0]]}function _r(n){return Math.hypot(n[0],n[1],n[2])}function _t(n){let t=Math.hypot(n[0],n[1],n[2]);return t>1e-8?[n[0]/t,n[1]/t,n[2]/t]:[0,0,-1]}function Ji(n,t,i,e){return oo(n,t,1-Math.exp(-Math.max(0,i)*Math.max(0,e)))}function Di(n,t,i,e){let s=(t-n)%(Math.PI*2);return s>Math.PI?s-=Math.PI*2:s<-Math.PI&&(s+=Math.PI*2),n+s*(1-Math.exp(-Math.max(0,i)*Math.max(0,e)))}function Ke(n,t=[1,1,1]){return typeof n=="number"?(t[0]=n,t[1]=n,t[2]=n):(t[0]=n[0],t[1]=n[1],t[2]=n[2]),t}function Ri(){return[0,0,0,1]}function Ks(n){let t=Math.hypot(n[0],n[1],n[2],n[3]);return t>1e-8?[n[0]/t,n[1]/t,n[2]/t,n[3]/t]:[0,0,0,1]}function ts(n,t){let i=_t(n),e=t*.5,s=Math.sin(e);return Ks([i[0]*s,i[1]*s,i[2]*s,Math.cos(e)])}function ao(n,t){let[i,e,s,o]=n,[a,r,c,l]=t;return[o*a+i*l+e*c-s*r,o*r-i*c+e*l+s*a,o*c+i*r-e*a+s*l,o*l-i*a-e*r-s*c]}function ro(n,t){let[i,e,s,o]=n,[a,r,c]=t,l=2*(e*c-s*r),h=2*(s*a-i*c),f=2*(i*r-e*a);return[a+o*l+(e*f-s*h),r+o*h+(s*l-i*f),c+o*f+(i*h-e*l)]}function es(n=new Float32Array(16)){return n.fill(0),n[0]=n[5]=n[10]=n[15]=1,n}function Le(n,t,i=new Float32Array(16)){for(let e=0;e<4;e++){let s=t[e*4],o=t[e*4+1],a=t[e*4+2],r=t[e*4+3];i[e*4+0]=n[0]*s+n[4]*o+n[8]*a+n[12]*r,i[e*4+1]=n[1]*s+n[5]*o+n[9]*a+n[13]*r,i[e*4+2]=n[2]*s+n[6]*o+n[10]*a+n[14]*r,i[e*4+3]=n[3]*s+n[7]*o+n[11]*a+n[15]*r}return i}function Ci(n,t,i,e=new Float32Array(16)){let[s,o,a,r]=t,c=s+s,l=o+o,h=a+a,f=s*c,d=s*l,m=s*h,x=o*l,p=o*h,v=a*h,u=r*c,M=r*l,T=r*h,[w,y,g]=i;return e[0]=(1-(x+v))*w,e[1]=(d+T)*w,e[2]=(m-M)*w,e[3]=0,e[4]=(d-T)*y,e[5]=(1-(f+v))*y,e[6]=(p+u)*y,e[7]=0,e[8]=(m+M)*g,e[9]=(p-u)*g,e[10]=(1-(f+x))*g,e[11]=0,e[12]=n[0],e[13]=n[1],e[14]=n[2],e[15]=1,e}function is(n,t,i=new Float32Array(16)){return i.fill(0),i[0]=t,i[6]=-t,i[9]=t,i[12]=-n[0]*t,i[13]=-n[2]*t,i[14]=n[1]*t,i[15]=1,i}function co(n,t,i,e,s=new Float32Array(16)){let o=1/Math.tan(n*.5),a=1/(i-e);return s.fill(0),s[0]=o/Math.max(t,1e-4),s[5]=o,s[10]=(e+i)*a,s[11]=-1,s[14]=2*e*i*a,s}function ss(n,t,i,e,s=new Float32Array(16)){let o=n*Math.max(t,1e-4),a=1/(-o-o),r=1/(-n-n),c=1/(i-e);return s.fill(0),s[0]=-2*a,s[5]=-2*r,s[10]=2*c,s[14]=(e+i)*c,s[15]=1,s}function lo(n,t,i,e=new Float32Array(16)){let s=_t(ge(n,t)),o=Oe(i,s);_r(o)<1e-6&&(o=Oe([0,0,-1],s)),o=_t(o);let a=Oe(s,o);return e[0]=o[0],e[1]=a[0],e[2]=s[0],e[3]=0,e[4]=o[1],e[5]=a[1],e[6]=s[1],e[7]=0,e[8]=o[2],e[9]=a[2],e[10]=s[2],e[11]=0,e[12]=-je(o,n),e[13]=-je(a,n),e[14]=-je(s,n),e[15]=1,e}function Qe(n,t=new Float32Array(16)){let i=n[0],e=n[1],s=n[2],o=n[3],a=n[4],r=n[5],c=n[6],l=n[7],h=n[8],f=n[9],d=n[10],m=n[11],x=n[12],p=n[13],v=n[14],u=n[15],M=i*r-e*a,T=i*c-s*a,w=i*l-o*a,y=e*c-s*r,g=e*l-o*r,b=s*l-o*c,S=h*p-f*x,E=h*v-d*x,D=h*u-m*x,R=f*v-d*p,A=f*u-m*p,C=d*u-m*v,P=M*C-T*A+w*R+y*D-g*E+b*S;return Math.abs(P)<1e-12?es(t):(P=1/P,t[0]=(r*C-c*A+l*R)*P,t[1]=(s*A-e*C-o*R)*P,t[2]=(p*b-v*g+u*y)*P,t[3]=(d*g-f*b-m*y)*P,t[4]=(c*D-a*C-l*E)*P,t[5]=(i*C-s*D+o*E)*P,t[6]=(v*w-x*b-u*T)*P,t[7]=(h*b-d*w+m*T)*P,t[8]=(a*A-r*D+l*S)*P,t[9]=(e*D-i*A-o*S)*P,t[10]=(x*g-p*w+u*M)*P,t[11]=(f*w-h*g-m*M)*P,t[12]=(r*E-a*R-c*S)*P,t[13]=(i*R-e*E+s*S)*P,t[14]=(p*T-x*y-v*M)*P,t[15]=(h*y-f*T+d*M)*P,t)}function Xt(n,t){let[i,e,s]=t,o=n[3]*i+n[7]*e+n[11]*s+n[15],a=Math.abs(o)>1e-8?1/o:1;return[(n[0]*i+n[4]*e+n[8]*s+n[12])*a,(n[1]*i+n[5]*e+n[9]*s+n[13])*a,(n[2]*i+n[6]*e+n[10]*s+n[14])*a]}function Qs(n,t){let[i,e,s]=t;return[n[0]*i+n[4]*e+n[8]*s,n[1]*i+n[5]*e+n[9]*s,n[2]*i+n[6]*e+n[10]*s]}function ho(n,t,i,e,s,o,a=0,r=new Float32Array(16)){let c=Math.max(n,1e-4),l=1/(c*Math.max(t,1e-4)),h=1/c,f=1/Math.max((e-i)*.5,.001),d=Math.cos(a),m=Math.sin(a),[x,p,v]=o;return r[0]=d*l,r[1]=-m*h,r[2]=0,r[3]=0,r[4]=0,r[5]=s*h,r[6]=-f,r[7]=0,r[8]=-m*l,r[9]=-d*h,r[10]=0,r[11]=0,r[12]=-(d*x-m*v)*l,r[13]=-(-m*x+s*p-d*v)*h,r[14]=p*f,r[15]=1,r}function si(n,t=new Float32Array(24)){let i=(e,s,o,a,r)=>{let c=1/(Math.hypot(s,o,a)||1),l=e*4;t[l]=s*c,t[l+1]=o*c,t[l+2]=a*c,t[l+3]=r*c};return i(0,n[3]+n[0],n[7]+n[4],n[11]+n[8],n[15]+n[12]),i(1,n[3]-n[0],n[7]-n[4],n[11]-n[8],n[15]-n[12]),i(2,n[3]+n[1],n[7]+n[5],n[11]+n[9],n[15]+n[13]),i(3,n[3]-n[1],n[7]-n[5],n[11]-n[9],n[15]-n[13]),i(4,n[3]+n[2],n[7]+n[6],n[11]+n[10],n[15]+n[14]),i(5,n[3]-n[2],n[7]-n[6],n[11]-n[10],n[15]-n[14]),t}function ni(n,t,i,e,s){for(let o=0;o<24;o+=4)if(n[o]*t+n[o+1]*i+n[o+2]*e+n[o+3]<-s)return!1;return!0}var h0=Math.atan(Math.SQRT1_2)*180/Math.PI;function Pi(n,t,i=new Float32Array(16),e=new Float32Array(16),s=new Float32Array(16)){if(n.mode==="oblique"){let r=n.obliqueSkew??1,c=(n.obliqueYawDeg??0)*Math.PI/180;return ho(n.orthoSize,t,n.near,n.far,r,n.target,c,s)}let o=lo(n.pos,n.target,n.up,i),a=n.mode==="ortho"?ss(n.orthoSize,t,n.near,n.far,e):co(n.fovDeg*Math.PI/180,t,n.near,n.far,e);return Le(a,o,s)}function Fi(n,t,i,e,s=24,o){let a=o??{x:0,y:0,depth:0,inFront:!1,inView:!1,edgeX:0,edgeY:0,edgeAngle:0,scale:1},[r,c,l]=n,h=t[0]*r+t[4]*c+t[8]*l+t[12],f=t[1]*r+t[5]*c+t[9]*l+t[13],d=t[2]*r+t[6]*c+t[10]*l+t[14],m=t[3]*r+t[7]*c+t[11]*l+t[15],x=i*.5,p=e*.5,v=Math.max(0,Math.min(s,Math.min(x,p)-1)),u=Math.max(1,x-v),M=Math.max(1,p-v),T=m>1e-6;if(a.inFront=T,T){let R=1/m,A=h*R,C=f*R,P=d*R,L=(A*.5+.5)*i,B=(.5-C*.5)*e,_=A>=-1&&A<=1&&C>=-1&&C<=1&&P>=-1&&P<=1;a.x=L,a.y=B,a.depth=P*.5+.5,a.inView=_,a.scale=R;let I=L-x,U=B-p;if(a.edgeAngle=Math.atan2(U,I),_)a.edgeX=Math.max(v,Math.min(i-v,L)),a.edgeY=Math.max(v,Math.min(e-v,B));else{let V=Math.max(Math.abs(I)/u,Math.abs(U)/M,1e-6);a.edgeX=x+I/V,a.edgeY=p+U/V}return a}let w=Math.max(Math.abs(m),1e-6),y=h/w,g=f/w,b=d/w;a.x=(y*.5+.5)*i,a.y=(.5-g*.5)*e,a.depth=b*.5+.5,a.inView=!1,a.scale=0;let S=h,E=-f;Math.hypot(S,E)<1e-6&&(S=0,E=1);let D=Math.max(Math.abs(S)/u,Math.abs(E)/M,1e-6);return a.edgeX=x+S/D,a.edgeY=p+E/D,a.edgeAngle=Math.atan2(E,S),a}function Js(n,t,i,e,s){let o=0;e[0]=0,s[0]=-1e18,s[1]=1e18;for(let a=1;a<t;a++){let r;for(;;){let c=e[o];if(r=(n[a]+a*a-(n[c]+c*c))/(2*(a-c)),r<=s[o])o--;else break}o++,e[o]=a,s[o]=r,s[o+1]=1e18}o=0;for(let a=0;a<t;a++){for(;s[o+1]<a;)o++;let r=a-e[o];i[a]=r*r+n[e[o]]}}function Ir(n,t,i,e,s=.14){let o=t*i,a=e*o,r=1e7,c=9e6,l=new Float32Array(a),h=new Float32Array(a);for(let y=0;y<a;y++){let g=n[y*4+3]>=128;l[y]=g?0:r,h[y]=g?r:0}let f=Math.max(t,i,e),d=new Float32Array(f),m=new Float32Array(f),x=new Int32Array(f),p=new Float32Array(f+1),v=y=>{for(let g=0;g<e;g++){let b=g*o;for(let S=0;S<i;S++){let E=b+S*t,D=!1;for(let R=0;R<t;R++){let A=y[E+R];d[R]=A,A<c&&(D=!0)}if(D){Js(d,t,m,x,p);for(let R=0;R<t;R++)y[E+R]=m[R]}}}for(let g=0;g<e;g++){let b=g*o;for(let S=0;S<t;S++){let E=!1;for(let D=0;D<i;D++){let R=y[b+D*t+S];d[D]=R,R<c&&(E=!0)}if(E){Js(d,i,m,x,p);for(let D=0;D<i;D++)y[b+D*t+S]=m[D]}}}for(let g=0;g<i;g++)for(let b=0;b<t;b++){let S=g*t+b,E=!1;for(let D=0;D<e;D++){let R=y[D*o+S];d[D]=R,R<c&&(E=!0)}if(E){Js(d,e,m,x,p);for(let D=0;D<e;D++)y[D*o+S]=m[D]}}};v(l),v(h);let u=new Float32Array(a);for(let y=0;y<e;y++){let g=Math.min(y+1,e-y),b=y*o;for(let S=0;S<i;S++){let E=Math.min(g,S+1,i-S),D=b+S*t;for(let R=0;R<t;R++){let A=D+R,C=n[A*4+3]/255,P=Math.min(E,R+1,t-R),L=Math.min(Math.sqrt(h[A]),P),B=C>=.5?-(L-.5):Math.sqrt(l[A])-.5;C>.01&&C<.99&&Math.abs(B)<=1&&(B=.5-C),u[A]=B}}}if(s<=0)return u;let M=new Float32Array(a),T=Z(s,0,.25),w=1-2*T;for(let y=0;y<e;y++){let g=y*o;for(let b=0;b<i;b++){let S=g+b*t;for(let E=0;E<t;E++){let D=E>0?E-1:0,R=E<t-1?E+1:t-1;M[S+E]=w*u[S+E]+T*(u[S+D]+u[S+R])}}}for(let y=0;y<e;y++){let g=y*o;for(let b=0;b<i;b++){let S=b>0?b-1:0,E=b<i-1?b+1:i-1;for(let D=0;D<t;D++)u[g+b*t+D]=w*M[g+b*t+D]+T*(M[g+S*t+D]+M[g+E*t+D])}}for(let y=0;y<e;y++){let g=y>0?y-1:0,b=y<e-1?y+1:e-1;for(let S=0;S<o;S++)M[y*o+S]=w*u[y*o+S]+T*(u[g*o+S]+u[b*o+S])}return M}function Ur(n,t,i,e,s=3){let o=t*i,a=e*o,r=new Uint8Array(n),c=new Uint8Array(n),l=new Uint8Array(a),h=new Uint8Array(a);for(let d=0;d<a;d++)l[d]=r[d*4+3]>0?1:0;let f=[[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]];for(let d=0;d<s;d++){h.set(l),c.set(r);for(let p=0;p<e;p++){let v=p*o;for(let u=0;u<i;u++){let M=v+u*t;for(let T=0;T<t;T++){let w=M+T;if(l[w])continue;let y=0,g=0,b=0,S=0;for(let E=0;E<6;E++){let D=T+f[E][0],R=u+f[E][1],A=p+f[E][2];if(D<0||D>=t||R<0||R>=i||A<0||A>=e)continue;let C=A*o+R*t+D;if(l[C]){let P=C*4;y+=r[P],g+=r[P+1],b+=r[P+2],S++}}if(S>0){let E=w*4;c[E]=y/S|0,c[E+1]=g/S|0,c[E+2]=b/S|0,h[w]=1}}}}let m=r;r=c,c=m;let x=l;l=h,h=x}return r}function ns(n){let t=2166136261,i=Math.max(1,n.length/4096|0);for(let e=0;e<n.length;e+=i)t^=n[e],t=Math.imul(t,16777619);return(t>>>0).toString(16).padStart(8,"0")}var uo=new Float32Array(1),Nr=new Uint32Array(uo.buffer);function tn(n){let t=new Uint16Array(n.length);for(let i=0;i<n.length;i++){let e=n[i];uo[0]=e;let s=Nr[0],o=s>>>16&32768;if(!Number.isFinite(e)){t[i]=Number.isNaN(e)?31743:o|31743;continue}let a=(s>>>23&255)-127+15,r=s&8388607;if(a<=0)a<-10?t[i]=o:(r=(r|8388608)>>>1-a,t[i]=o|r+4095+(r>>>13&1)>>>13);else if(a>=31)t[i]=o|31743;else{let c=(a<<10)+(r+4095+(r>>>13&1)>>>13);t[i]=o|(c>=31743?31743:c)}}return t}function en(n){let{w:t,l:i,h:e}=n,s=t*i,o=e*s,a=n.sdfRange??6,r=1/a,c=n.computeSdf!==!1||!!n.explicitSdf,h=n.skipEdgeDilation??!c?new Uint8Array(n.rgba):Ur(n.rgba,t,i,e,3),f=c?n.explicitSdf??Ir(h,t,i,e,n.smoothSdf??.14):new Float32Array(0),d=c?new Uint8Array(o):new Uint8Array(0),m=new Uint8Array(o*4),x=n.explicitEmissive?new Uint8Array(n.explicitEmissive):new Uint8Array(o),p=!n.explicitEmissive&&n.autoEmissive!==!1,v=p?new Map:null,u=0,M=p?new Uint8Array(o):null,T=t-1,w=i-1,y=e-1,g=!!n.explicitSdf;for(let D=0;D<e;D++){let R=D*s,A=D>0?(D-1)*s:-1,C=D<y?(D+1)*s:-1,P=D+2<e?(D+2)*s:-1,L=D>0?(D-1)*s:0,B=D<y?(D+1)*s:y*s,_=D>0?0:1,I=D<y?0:1;for(let U=0;U<i;U++){let V=R+U*t,W=U*t,k=U>0?(U-1)*t:-1,N=U<w?(U+1)*t:-1,q=U>0?(U-1)*t:0,K=U<w?(U+1)*t:w*t,nt=U>0?0:1,Y=U<w?0:1;for(let O=0;O<t;O++){let at=V+O,tt=at*4,et=h[tt+3]>=128;if(c){let ct=f[at],vt=ct*r;if(vt<-1?vt=-1:vt>1&&(vt=1),d[at]=vt*127+128.5|0,!et&&g&&ct>2.5){m[tt]=128,m[tt+1]=128,m[tt+2]=255,m[tt+3]=255;continue}if(et&&g&&ct<-2.5){m[tt]=128,m[tt+1]=128,m[tt+2]=255,m[tt+3]=140;continue}}else if(!et){m[tt]=128,m[tt+1]=128,m[tt+2]=255,m[tt+3]=255;continue}let ht=O>0&&h[(at-1)*4+3]>=128?1:0,wt=O<T&&h[(at+1)*4+3]>=128?1:0,Rt=k>=0&&h[(R+k+O)*4+3]>=128?1:0,Ct=N>=0&&h[(R+N+O)*4+3]>=128?1:0,Et=A>=0&&h[(A+W+O)*4+3]>=128?1:0,St=C>=0&&h[(C+W+O)*4+3]>=128?1:0,Dt=et&&ht&&wt&&Rt&&Ct&&Et&&St;if(Dt&&(!c||g)){m[tt]=128,m[tt+1]=128,m[tt+2]=255,m[tt+3]=140;continue}let gt,ft,mt;if(c){let ct=O>0?O-1:0,vt=O<T?O+1:T,xt=O>0?0:1,Mt=O<T?0:1;gt=f[V+vt]+Mt-(f[V+ct]+xt),ft=f[R+K+O]+Y-(f[R+q+O]+nt),mt=f[B+W+O]+I-(f[L+W+O]+_)}else gt=ht-wt,ft=Rt-Ct,mt=Et-St;let J=Math.sqrt(gt*gt+ft*ft+mt*mt);if(J>1e-4){let ct=1/J;gt*=ct,ft*=ct,mt*=ct}else gt=0,ft=0,mt=1;let $=0;if(et){let ct=0;if(k>=0){let Tt=R+k;O>0&&h[(Tt+O-1)*4+3]>=128&&ct++,O<T&&h[(Tt+O+1)*4+3]>=128&&ct++}if(N>=0){let Tt=R+N;O>0&&h[(Tt+O-1)*4+3]>=128&&ct++,O<T&&h[(Tt+O+1)*4+3]>=128&&ct++}let vt=(ht+wt+Rt+Ct)*.45+ct*.55,xt=0,Mt=0;if(C>=0){let Tt=C+W;if(O>0&&h[(Tt+O-1)*4+3]>=128&&xt++,O<T&&h[(Tt+O+1)*4+3]>=128&&xt++,k>=0){let zt=C+k;h[(zt+O)*4+3]>=128&&xt++,O>0&&h[(zt+O-1)*4+3]>=128&&Mt++,O<T&&h[(zt+O+1)*4+3]>=128&&Mt++}if(N>=0){let zt=C+N;h[(zt+O)*4+3]>=128&&xt++,O>0&&h[(zt+O-1)*4+3]>=128&&Mt++,O<T&&h[(zt+O+1)*4+3]>=128&&Mt++}}let kt=P>=0&&h[(P+W+O)*4+3]>=128?.6:0;$=vt+St*1.15+xt*.95+Mt*.65+kt}let lt=Z(1-Math.max(0,$-1.8)*.068,.44,1);if(m[tt]=Z(Math.round((gt*.5+.5)*255),0,255),m[tt+1]=Z(Math.round((ft*.5+.5)*255),0,255),m[tt+2]=Z(Math.round((mt*.5+.5)*255),0,255),m[tt+3]=Z(Math.round(lt*255),0,255),p&&et&&!Dt){M[at]=1,u++;let ct=h[tt]<<16|h[tt+1]<<8|h[tt+2];v.set(ct,(v.get(ct)??0)+1)}}}}if(p&&u>0){let D=new Set;for(let[R,A]of v.entries())A/u>.14&&D.add(R);for(let R=0;R<o;R++){if(!M[R])continue;let A=R*4,C=h[A]<<16|h[A+1]<<8|h[A+2];if(D.has(C))continue;let P=h[A],L=h[A+1],B=h[A+2],_=.299*P+.587*L+.114*B,I=Math.max(P,L,B),U=Math.min(P,L,B),V=(I-U)/(I||1);(_>=180&&(V>=.3||_>=232)||I>=215&&V>=.62&&_>=110)&&(x[R]=255)}}let b=n.explicitMaterial?new Uint8Array(n.explicitMaterial):void 0,S=n.explicitUvPhase?new Uint8Array(n.explicitUvPhase):void 0,E=ns(n.rgba);return n.explicitSdf&&(E+="-"+ns(new Uint8Array(n.explicitSdf.buffer,n.explicitSdf.byteOffset,n.explicitSdf.byteLength))),b&&(E+="-"+ns(b)),S&&(E+="-"+ns(S)),{id:n.id,name:n.name??n.id,hash:E,w:t,l:i,h:e,voxelScale:n.voxelScale??1,pivot:n.pivot??[t*.5,i*.5,e*.5],sdfRange:a,rgba:h,sdfF32:f,sdfU8:d,normAo:m,emisU8:x,materialU8:b,uvPhaseU8:S,hasExactSdf:!!n.explicitSdf,sockets:n.sockets??{},provenance:n.provenance??{kind:"slices"}}}var Ge=16,fo=Math.PI*2;function sn(){return{dir:[.85,.52],strength:0,gustLen:28,gustSpeed:10,flutterFreq:5.3}}function mo(){return{rain:0,mist:0,mistBaseY:0,mistFalloff:.12,wetness:0,groundY:0}}function po(n){let t=n[0],i=n[1],e=Math.hypot(t,i);return e>1e-5?[t/e,i/e]:[1,0]}function Li(n,t,i,e){let[s,o]=po(e.dir),a=Math.max(e.gustLen,1),r=e.gustSpeed,c=e.flutterFreq??5.3,l=n*s+t*o,h=-n*o+t*s,f=(l-i*r)/a,d=h/a,m=.5+.3*Math.sin(fo*(f+.12*Math.sin(3.7*d)))+.2*Math.sin(fo*(2.3*f+.6*d)+1.7),x=.1*Math.sin(i*c+(n*.37+t*.61));return Z(m+x,0,1.35)*e.strength}function ki(n,t,i,e,s,o,a){let r=n??sn(),[c,l]=po(r.dir),h=i?Math.min(i.length,Ge):0;if(e[0]=c,e[1]=l,e[2]=r.strength,e[3]=t,s[0]=Math.max(r.gustLen,1),s[1]=r.gustSpeed,s[2]=r.flutterFreq??5.3,s[3]=h,h>0&&i)for(let f=0;f<h;f++){let d=i[f],m=f*4;o[m+0]=d.pos[0],o[m+1]=d.pos[1],o[m+2]=d.pos[2],o[m+3]=Math.max(0,d.radius),a[m+0]=Math.max(0,d.strength),a[m+1]=d.verticalSpan!==void 0&&d.verticalSpan>1e-4?d.verticalSpan:6,a[m+2]=Math.max(0,d.treadCutHeight??.35),a[m+3]=0}for(let f=h;f<Ge;f++){let d=f*4;o[d+3]=0,a[d+0]=0,a[d+2]=0}return h}var zi=`
uniform vec4 uWindDirStrTime;
uniform vec4 uWindGustParams;
uniform vec4 uPushersPos[16];
uniform vec4 uPushersMeta[16];

float sampleWindGust(vec2 xz) {
  vec2 wDir = uWindDirStrTime.xy;
  float wLen = length(wDir);
  wDir = wLen > 1e-5 ? (wDir / wLen) : vec2(1.0, 0.0);
  float gustLen = max(uWindGustParams.x, 1.0);
  float gustSpeed = uWindGustParams.y;
  float flutterFreq = uWindGustParams.z;
  float t = uWindDirStrTime.w;
  float along = xz.x * wDir.x + xz.y * wDir.y;
  float across = -xz.x * wDir.y + xz.y * wDir.x;
  float u = (along - t * gustSpeed) / gustLen;
  float v = across / gustLen;
  float gust = 0.5
    + 0.3 * sin(6.2831853 * (u + 0.12 * sin(3.7 * v)))
    + 0.2 * sin(6.2831853 * (2.3 * u + 0.6 * v) + 1.7);
  float flutter = 0.1 * sin(t * flutterFreq + (xz.x * 0.37 + xz.y * 0.61));
  return clamp(gust + flutter, 0.0, 1.35) * uWindDirStrTime.z;
}

vec4 evalWindAndPushers(vec3 worldPos) {
  vec2 wDir = uWindDirStrTime.xy;
  float wLen = length(wDir);
  wDir = wLen > 1e-5 ? (wDir / wLen) : vec2(1.0, 0.0);
  float g = sampleWindGust(worldPos.xz);
  vec2 lean = wDir * g;
  float press = 0.0;
  float tread = 0.0;
  int pCount = uWindGustParams.w < -0.5 ? 16 : int(uWindGustParams.w + 0.5);

  for (int i = 0; i < 16; i++) {
    if (i >= pCount) break;
    vec4 pPos = uPushersPos[i];
    vec4 pMeta = uPushersMeta[i];
    float rad = pPos.w;
    float str = pMeta.x;
    if (rad <= 1e-4 || str <= 1e-4) continue;
    vec2 rel = worldPos.xz - pPos.xz;
    float distSq = dot(rel, rel);
    if (distSq >= rad * rad) continue;
    float vSpan = pMeta.y > 1e-4 ? pMeta.y : 6.0;
    float dy = abs(worldPos.y - pPos.y);
    if (dy >= vSpan) continue;
    float vT = clamp(1.0 - dy / vSpan, 0.0, 1.0);
    float vFade = vT * vT * (3.0 - 2.0 * vT);
    float dist = sqrt(distSq);
    float q = 1.0 - dist / rad;
    float weight = q * q * vFade * str;
    float coreR = max(rad * 0.15, 1e-4);
    float rT = clamp(dist / coreR, 0.0, 1.0);
    float radialScale = rT * rT * (3.0 - 2.0 * rT);
    vec2 pushDir = dist > 1e-4 ? (rel / dist) : wDir;
    lean += pushDir * (radialScale * weight);
    press += weight;
    float treadCut = pMeta.z;
    if (treadCut > 1e-4) {
      float treadSpan = min(vSpan, 2.5);
      float tv = clamp(1.0 - dy / max(treadSpan, 1e-4), 0.0, 1.0);
      float treadVFade = tv * tv * (3.0 - 2.0 * tv);
      float treadRad = clamp(q * 1.35, 0.0, 1.0);
      float treadAmt = treadRad * treadRad * treadVFade * clamp(str, 0.0, 1.5) * treadCut;
      tread = max(tread, treadAmt);
    }
  }
  return vec4(lean.x, lean.y, clamp(press, 0.0, 1.0), tread);
}
`;function xo(n,t,i,e,s){let o=Math.max(1,t>>s),a=Math.max(1,i>>s),r=Math.max(1,e>>s),c=new Uint8Array(o*a*r*4),l=t*i;if(n.length<l*e*4||t<=0||i<=0||e<=0)return{data:c,dims:[o,a,r]};let h=1<<s,f=o*a;for(let d=0;d<r;d++){let m=d*h,x=d===r-1?e:Math.min(e,m+h),p=d*f;for(let v=0;v<a;v++){let u=v*h,M=v===a-1?i:Math.min(i,u+h),T=p+v*o;for(let w=0;w<o;w++){let y=w*h,g=w===o-1?t:Math.min(t,y+h),b=0,S=0,E=0,D=0;for(let R=m;R<x;R++){let A=R*l;for(let C=u;C<M;C++){let P=A+C*t;for(let L=y;L<g;L++){let B=(P+L)*4;n[B+3]>=128&&(b+=n[B],S+=n[B+1],E+=n[B+2],D++)}}}if(D>0){let R=(T+w)*4;c[R]=Math.round(b/D),c[R+1]=Math.round(S/D),c[R+2]=Math.round(E/D),c[R+3]=255}}}}return{data:c,dims:[o,a,r]}}function nn(n,t,i,e){let s=xo(n,t,i,e,1),o=xo(n,t,i,e,2);return{mip1:s.data,mip1Dims:s.dims,mip2:o.data,mip2Dims:o.dims}}var on=`#version 300 es
out vec2 vUv;
void main() {
  vec2 p = vec2((gl_VertexID & 1) << 2, (gl_VertexID & 2) << 1) - 1.0;
  vUv = p * 0.5 + 0.5;
  gl_Position = vec4(p, 0.0, 1.0);
}`,qe=32,Wr=255,Vr=8,oi=256,os=3,bo=65535,vo=new Float32Array(24),Hr=new Float32Array(16),Xr=new Float32Array(16),Bi=new Uint8Array(0);function an(n){let t=Z(n/255,0,1);return t<=.04045?t/12.92:Math.pow((t+.055)/1.055,2.4)}function Or(n,t,i,e,s,o){let a=Math.max(1,Math.floor(i)),r=Math.max(1,Math.floor(e)),c=Math.max(1,Math.ceil(a/qe)),l=Math.max(1,Math.ceil(r/qe)),h=c*l;if(s.fill(bo,0,Math.min(s.length,h*4)),n.length===0)return{activeCount:0,tilesX:c,tilesY:l};Bi.length<h&&(Bi=new Uint8Array(h)),Bi.fill(0,0,h),si(t,vo);let f=t[0],d=t[4],m=t[8],x=t[12],p=t[1],v=t[5],u=t[9],M=t[13],T=t[3],w=t[7],y=t[11],g=t[15],b=f*f+d*d+m*m,S=p*p+v*v+u*u,E=T*T+w*w+y*y,D=Math.sqrt(E),R=f*T+d*w+m*y,A=p*T+v*w+u*y,C=0,P=oi*4,L=oi*8;for(let B=0;B<n.length&&!(C>=Wr);B++){let _=n[B],I=_.radius,U=_.intensity??1;if(!Number.isFinite(I)||I<=0||!Number.isFinite(U)||U<=0)continue;let V=_.pos[0],W=_.pos[1],k=_.pos[2];if(!ni(vo,V,W,k,I))continue;let N=f*V+d*W+m*k+x,q=p*V+v*W+u*k+M,K=T*V+w*W+y*k+g,nt,Y,O,at,tt=I*I,et=K*K-tt*E;if(K<=I*D+1e-4||et<=1e-6)nt=-1,Y=1,O=-1,at=1;else{let J=1/et,$=N*K-tt*R,lt=N*N-tt*b,ct=Math.sqrt(Math.max(0,$*$-et*lt));nt=($-ct)*J,Y=($+ct)*J;let vt=q*K-tt*A,xt=q*q-tt*S,Mt=Math.sqrt(Math.max(0,vt*vt-et*xt));O=(vt-Mt)*J,at=(vt+Mt)*J}if(Y<-1||nt>1||at<-1||O>1)continue;let ht=(Math.max(-1,nt)*.5+.5)*a,wt=(Math.min(1,Y)*.5+.5)*a,Rt=(Math.max(-1,O)*.5+.5)*r,Ct=(Math.min(1,at)*.5+.5)*r,Et=Z(Math.floor(ht/qe),0,c-1),St=Z(Math.floor(Math.max(ht,wt-1e-4)/qe),Et,c-1),Dt=Z(Math.floor(Rt/qe),0,l-1),gt=Z(Math.floor(Math.max(Rt,Ct-1e-4)/qe),Dt,l-1),ft=C,mt=ft*4;if(L+mt+3<o.length){o[mt+0]=V,o[mt+1]=W,o[mt+2]=k,o[mt+3]=I;let J=P+mt;o[J+0]=an(_.color[0])*U,o[J+1]=an(_.color[1])*U,o[J+2]=an(_.color[2])*U;let $=L+mt;if(_.dir){let lt=Math.hypot(_.dir[0],_.dir[1],_.dir[2]);lt>1e-6?(o[J+3]=_.spotCos??.8,o[$+0]=_.dir[0]/lt,o[$+1]=_.dir[1]/lt,o[$+2]=_.dir[2]/lt,o[$+3]=_.spotSoft??.14):(o[J+3]=-1,o[$+0]=0,o[$+1]=-1,o[$+2]=0,o[$+3]=.14)}else o[J+3]=-1,o[$+0]=0,o[$+1]=-1,o[$+2]=0,o[$+3]=.14}for(let J=Dt;J<=gt;J++){let $=J*c;for(let lt=Et;lt<=St;lt++){let ct=$+lt,vt=Bi[ct];if(vt>=Vr)continue;let xt=ct*4+(vt>>1);xt<s.length&&((vt&1)===0?s[xt]=65280|ft:s[xt]=s[xt]&255|ft<<8),Bi[ct]=vt+1}}C++}return{activeCount:C,tilesX:c,tilesY:l}}function Gr(n,t,i,e,s=new Float32Array(16)){let o=Math.hypot(t[0],t[1],t[2]),a=o>1e-6?[t[0]/o,t[1]/o,t[2]/o]:_t([.4,.8,.44]),r=Math.abs(a[1])>.98?[0,0,-1]:[0,1,0],c=_t(Oe(r,a)),l=Oe(a,c),h=Math.max(i,.001),f=Math.max(1,Math.floor(e)),d=2*h/f,m=je(n,c),x=je(n,l),p=je(n,a),v=Math.round(m/d)*d,u=Math.round(x/d)*d,M=Math.round(p/d)*d,T=Math.max(h*2.5,64),w=v,y=u,g=M+T,b=Hr;b[0]=c[0],b[1]=l[0],b[2]=a[0],b[3]=0,b[4]=c[1],b[5]=l[1],b[6]=a[1],b[7]=0,b[8]=c[2],b[9]=l[2],b[10]=a[2],b[11]=0,b[12]=-w,b[13]=-y,b[14]=-g,b[15]=1;let S=ss(h,1,0,T*2,Xr);return Le(S,b,s)}function qr(n){return n==="eco"||n==="mobile"?512:n==="ultra"?2048:1024}var Ue=`
uniform highp usampler2D uLightTileTex;
uniform highp sampler2D uLightDataTex;
uniform int uTiledLightCount;

vec3 evalSingleTiledLight(
  int idx, vec3 worldPos, vec3 worldN, vec3 viewDirW, float rough, float metal, vec3 baseLin
) {
  vec4 lp = texelFetch(uLightDataTex, ivec2(idx, 0), 0);
  vec3 toL = lp.xyz - worldPos;
  float distSq = dot(toL, toL);
  float r2 = lp.w * lp.w;
  if (distSq >= r2 || distSq < 1e-8) return vec3(0.0);

  vec4 lc = texelFetch(uLightDataTex, ivec2(idx, 1), 0);
  float dist = sqrt(distSq);
  vec3 L = toL / dist;
  float q = max(0.0, 1.0 - dist / max(lp.w, 1e-4));
  float atten = (q * q) / (1.0 + distSq * 0.016);

  if (lc.w > -0.5) {
    vec4 ld = texelFetch(uLightDataTex, ivec2(idx, 2), 0);
    float cosA = dot(-L, ld.xyz);
    atten *= smoothstep(lc.w - ld.w, lc.w + ld.w, cosA);
    if (atten <= 0.001) return vec3(0.0);
  }

  float ndl = max(0.0, dot(worldN, L));
  float wrapNdl = clamp((dot(worldN, L) + 0.22) / 1.22, 0.0, 1.0);
  vec3 diff = baseLin * (1.0 - metal * 0.62) * mix(ndl, wrapNdl, 0.36);

  vec3 specTerm = vec3(0.0);
  float specMask = max(metal, smoothstep(0.42, 0.08, rough));
  if (specMask > 0.01 && ndl > 0.0) {
    vec3 H = normalize(L + viewDirW);
    float ndh = max(0.0, dot(worldN, H));
    float ndv = max(0.05, dot(worldN, viewDirW));
    float a = max(0.06, rough * rough);
    float a2 = a * a;
    float denom = ndh * ndh * (a2 - 1.0) + 1.0;
    float D = a2 / max(3.14159265 * denom * denom, 1e-4);
    float k = (rough + 1.0) * (rough + 1.0) * 0.125;
    float G = (ndl / (ndl * (1.0 - k) + k)) * (ndv / (ndv * (1.0 - k) + k));
    vec3 F0 = mix(vec3(0.04), baseLin, metal);
    vec3 F = F0 + (1.0 - F0) * pow(1.0 - max(0.0, dot(H, viewDirW)), 5.0);
    specTerm = (D * G * F) / max(4.0 * ndv * ndl, 0.05) * ndl * specMask;
  }

  return lc.rgb * atten * (diff + specTerm);
}

vec3 evalTiledLights(vec3 worldPos, vec3 worldN, vec3 viewDirW, float rough, float metal, vec3 baseLin) {
  if (uTiledLightCount <= 0) return vec3(0.0);
  ivec2 tileDim = max(textureSize(uLightTileTex, 0), ivec2(1));
  ivec2 tileCoord = clamp(ivec2(gl_FragCoord.xy) >> 5, ivec2(0), tileDim - ivec2(1));
  uvec4 tile = texelFetch(uLightTileTex, tileCoord, 0);
  if (tile.x == 0xFFFFu) return vec3(0.0);

  vec3 total = vec3(0.0);
  for (int slot = 0; slot < 4; slot++) {
    uint ch = (slot == 0) ? tile.x : (slot == 1) ? tile.y : (slot == 2) ? tile.z : tile.w;
    if (ch == 0xFFFFu) break;
    uint lo = ch & 255u;
    if (lo < 255u && int(lo) < uTiledLightCount) {
      total += evalSingleTiledLight(int(lo), worldPos, worldN, viewDirW, rough, metal, baseLin);
    } else {
      break;
    }
    uint hi = ch >> 8u;
    if (hi < 255u && int(hi) < uTiledLightCount) {
      total += evalSingleTiledLight(int(hi), worldPos, worldN, viewDirW, rough, metal, baseLin);
    } else {
      break;
    }
  }
  return total;
}
`,Ne=`
uniform highp sampler2DShadow uShadowMap;
uniform mat4 uLightViewProj;
uniform vec4 uShadowParams;

float sampleShadowPcf(vec3 worldPos, vec3 worldN) {
  if (uShadowParams.x < 0.5) return 1.0;
  vec3 biasedPos = worldPos + worldN * uShadowParams.z;
  vec4 lp = uLightViewProj * vec4(biasedPos, 1.0);
  vec3 proj = (lp.xyz / max(lp.w, 1e-6)) * 0.5 + 0.5;
  if (
    proj.x <= 0.0 || proj.x >= 1.0 ||
    proj.y <= 0.0 || proj.y >= 1.0 ||
    proj.z <= 0.0 || proj.z >= 1.0
  ) {
    return 1.0;
  }

  vec2 border = min(proj.xy, 1.0 - proj.xy);
  float edgeFade = smoothstep(0.0, 0.06, min(border.x, border.y));
  float refZ = proj.z - 0.0012;

  float ang = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.2831853;
  float ca = cos(ang);
  float sa = sin(ang);
  mat2 rot = mat2(ca, sa, -sa, ca);
  float radius = uShadowParams.w * 1.65;

  const vec2 vogel[4] = vec2[4](
    vec2( 0.353553,  0.000000),
    vec2(-0.451535,  0.413610),
    vec2( 0.069103, -0.787544),
    vec2( 0.569100,  0.742386)
  );

  float vis = 0.0;
  vis += texture(uShadowMap, vec3(proj.xy + (rot * vogel[0]) * radius, refZ));
  vis += texture(uShadowMap, vec3(proj.xy + (rot * vogel[1]) * radius, refZ));
  vis += texture(uShadowMap, vec3(proj.xy + (rot * vogel[2]) * radius, refZ));
  vis += texture(uShadowMap, vec3(proj.xy + (rot * vogel[3]) * radius, refZ));
  vis *= 0.25;

  return mix(1.0, vis, uShadowParams.y * edgeFade);
}
`,Yr=`#version 300 es
precision highp float;

uniform sampler2D uColorTex;
uniform sampler2D uAuxTex;
uniform vec2 uTexelSize;

in vec2 vUv;
out vec4 fragColor;

vec3 srgbToLin(vec3 c) {
  return mix(pow((c + 0.055) / 1.055, vec3(2.4)), c / 12.92, lessThanEqual(c, vec3(0.04045)));
}

void main() {
  // 4-tap bilinear box filter (exact 4x4 downscale from full-res -> 1/4 res) to suppress 1px firefly flicker
  vec2 d = uTexelSize;
  vec2 uvs[4] = vec2[4](
    vUv + vec2(-d.x, -d.y),
    vUv + vec2( d.x, -d.y),
    vUv + vec2(-d.x,  d.y),
    vUv + vec2( d.x,  d.y)
  );

  vec3 acc = vec3(0.0);
  for (int i = 0; i < 4; i++) {
    vec2 uv = clamp(uvs[i], vec2(0.0), vec2(1.0));
    float e = texture(uAuxTex, uv).g;
    if (e > 0.03) {
      vec3 cLin = srgbToLin(clamp(texture(uColorTex, uv).rgb, 0.0, 1.0));
      acc += cLin * smoothstep(0.03, 0.96, e);
    }
  }
  fragColor = vec4(clamp(acc * 0.25 * 0.55, 0.0, 1.0), 1.0);
}`,Zr=`#version 300 es
precision highp float;

uniform sampler2D uSrcTex;
uniform vec2 uTexelSize;

in vec2 vUv;
out vec4 fragColor;

void main() {
  vec2 hp = uTexelSize;
  vec3 sum = texture(uSrcTex, vUv).rgb * 4.0;
  sum += texture(uSrcTex, vUv - hp).rgb;
  sum += texture(uSrcTex, vUv + hp).rgb;
  sum += texture(uSrcTex, vUv + vec2(hp.x, -hp.y)).rgb;
  sum += texture(uSrcTex, vUv + vec2(-hp.x, hp.y)).rgb;
  fragColor = vec4(sum * 0.125, 1.0);
}`,$r=`#version 300 es
precision highp float;

uniform sampler2D uSrcTex;
uniform vec2 uTexelSize;
uniform float uWeight;

in vec2 vUv;
out vec4 fragColor;

void main() {
  vec2 o = uTexelSize;
  vec3 sum = texture(uSrcTex, vUv + vec2(-o.x * 2.0, 0.0)).rgb;
  sum += texture(uSrcTex, vUv + vec2(-o.x,  o.y)).rgb * 2.0;
  sum += texture(uSrcTex, vUv + vec2(0.0,   o.y * 2.0)).rgb;
  sum += texture(uSrcTex, vUv + vec2( o.x,  o.y)).rgb * 2.0;
  sum += texture(uSrcTex, vUv + vec2( o.x * 2.0, 0.0)).rgb;
  sum += texture(uSrcTex, vUv + vec2( o.x, -o.y)).rgb * 2.0;
  sum += texture(uSrcTex, vUv + vec2(0.0,  -o.y * 2.0)).rgb;
  sum += texture(uSrcTex, vUv + vec2(-o.x, -o.y)).rgb * 2.0;
  fragColor = vec4((sum / 12.0) * uWeight, 1.0);
}`;function yo(n,t,i,e){let s=n.createShader(t);if(!s)throw new Error(`${e}: failed to allocate WebGLShader.`);if(n.shaderSource(s,i),n.compileShader(s),!n.getShaderParameter(s,n.COMPILE_STATUS)){let o=n.getShaderInfoLog(s)??"unknown error";throw n.deleteShader(s),new Error(`${e} shader compile error: ${o}`)}return s}function rn(n,t,i,e){let s=yo(n,n.VERTEX_SHADER,t,`${e} VS`),o=yo(n,n.FRAGMENT_SHADER,i,`${e} FS`),a=n.createProgram();if(!a)throw n.deleteShader(s),n.deleteShader(o),new Error(`${e}: failed to allocate WebGLProgram.`);if(n.attachShader(a,s),n.attachShader(a,o),n.linkProgram(a),n.detachShader(a,s),n.detachShader(a,o),n.deleteShader(s),n.deleteShader(o),!n.getProgramParameter(a,n.LINK_STATUS)){let l=n.getProgramInfoLog(a)??"unknown error";throw n.deleteProgram(a),new Error(`${e} program link error: ${l}`)}let r={},c=n.getProgramParameter(a,n.ACTIVE_UNIFORMS);for(let l=0;l<c;l++){let h=n.getActiveUniform(a,l);h&&(r[h.name.replace(/\[0\]$/,"")]=n.getUniformLocation(a,h.name))}return{program:a,u:r}}var as=class{tileTex=null;dataTex=null;tilesX=0;tilesY=0;activeCount=0;tileBuf=new Uint16Array(0);dataBuf=new Float32Array(oi*os*4);clearedEmpty=!1;get vramBytes(){let t=this.tilesX*this.tilesY*8,i=this.dataTex?oi*os*16:0;return t+i}ensureDataTex(t){if(this.dataTex)return;let i=t.createTexture();if(!i)throw new Error("GpuLightTileGrid: failed to create uLightDataTex.");t.bindTexture(t.TEXTURE_2D,i),t.pixelStorei(t.UNPACK_ALIGNMENT,1),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_MIN_FILTER,t.NEAREST),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_MAG_FILTER,t.NEAREST),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_WRAP_S,t.CLAMP_TO_EDGE),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_WRAP_T,t.CLAMP_TO_EDGE),t.texImage2D(t.TEXTURE_2D,0,t.RGBA32F,oi,os,0,t.RGBA,t.FLOAT,this.dataBuf),this.dataTex=i}ensureTileTex(t,i,e){if(!(!this.tileTex||this.tilesX!==i||this.tilesY!==e))return!1;if(!this.tileTex){let a=t.createTexture();if(!a)throw new Error("GpuLightTileGrid: failed to create uLightTileTex.");this.tileTex=a,t.bindTexture(t.TEXTURE_2D,a),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_MIN_FILTER,t.NEAREST),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_MAG_FILTER,t.NEAREST),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_WRAP_S,t.CLAMP_TO_EDGE),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_WRAP_T,t.CLAMP_TO_EDGE)}this.tilesX=i,this.tilesY=e;let o=i*e*4;return this.tileBuf.length<o&&(this.tileBuf=new Uint16Array(o)),this.clearedEmpty=!1,!0}update(t,i,e,s,o){let a=Math.max(1,Math.floor(s)),r=Math.max(1,Math.floor(o)),c=Math.max(1,Math.ceil(a/qe)),l=Math.max(1,Math.ceil(r/qe));this.ensureDataTex(t);let h=this.ensureTileTex(t,c,l);if(i.length===0&&!h&&this.clearedEmpty)return this.activeCount=0,{activeCount:0,tilesX:c,tilesY:l};let f=Or(i,e,a,r,this.tileBuf,this.dataBuf);this.activeCount=f.activeCount,this.clearedEmpty=f.activeCount===0,t.pixelStorei(t.UNPACK_ALIGNMENT,1),t.bindTexture(t.TEXTURE_2D,this.tileTex);let d=this.tileBuf.subarray(0,c*l*4);return h?t.texImage2D(t.TEXTURE_2D,0,t.RGBA16UI,c,l,0,t.RGBA_INTEGER,t.UNSIGNED_SHORT,d):t.texSubImage2D(t.TEXTURE_2D,0,0,0,c,l,t.RGBA_INTEGER,t.UNSIGNED_SHORT,d),f.activeCount>0&&(t.bindTexture(t.TEXTURE_2D,this.dataTex),t.texSubImage2D(t.TEXTURE_2D,0,0,0,oi,os,t.RGBA,t.FLOAT,this.dataBuf)),f}bind(t,i,e){this.dataTex||(t.activeTexture(t.TEXTURE0+e),this.ensureDataTex(t)),this.tileTex||(t.activeTexture(t.TEXTURE0+i),this.ensureTileTex(t,1,1)&&(this.tileBuf.fill(bo,0,4),t.pixelStorei(t.UNPACK_ALIGNMENT,1),t.bindTexture(t.TEXTURE_2D,this.tileTex),t.texImage2D(t.TEXTURE_2D,0,t.RGBA16UI,1,1,0,t.RGBA_INTEGER,t.UNSIGNED_SHORT,this.tileBuf.subarray(0,4)),this.clearedEmpty=!0)),t.activeTexture(t.TEXTURE0+i),t.bindTexture(t.TEXTURE_2D,this.tileTex),t.activeTexture(t.TEXTURE0+e),t.bindTexture(t.TEXTURE_2D,this.dataTex)}onContextRestored(t){this.tileTex=null,this.dataTex=null,this.tilesX=0,this.tilesY=0,this.activeCount=0,this.clearedEmpty=!1}dispose(t){this.tileTex&&t.deleteTexture(this.tileTex),this.dataTex&&t.deleteTexture(this.dataTex),this.tileTex=null,this.dataTex=null,this.tilesX=0,this.tilesY=0,this.activeCount=0,this.clearedEmpty=!1}},rs=class{mips=[];srcW=0;srcH=0;prefilterProg=null;downProg=null;upProg=null;get vramBytes(){let t=0;for(let i=0;i<this.mips.length;i++)t+=this.mips[i].w*this.mips[i].h*4;return t}ensurePrograms(t){this.prefilterProg&&this.downProg&&this.upProg||(this.prefilterProg=rn(t,on,Yr,"GpuBloomPyramid/Prefilter"),this.downProg=rn(t,on,Zr,"GpuBloomPyramid/Down"),this.upProg=rn(t,on,$r,"GpuBloomPyramid/Up"),t.useProgram(this.prefilterProg.program),t.uniform1i(this.prefilterProg.u.uColorTex,0),t.uniform1i(this.prefilterProg.u.uAuxTex,1),t.useProgram(this.downProg.program),t.uniform1i(this.downProg.u.uSrcTex,0),t.useProgram(this.upProg.program),t.uniform1i(this.upProg.u.uSrcTex,0),t.useProgram(null))}deleteMips(t){for(let i=0;i<this.mips.length;i++)t.deleteFramebuffer(this.mips[i].fbo),t.deleteTexture(this.mips[i].tex);this.mips.length=0}resize(t,i,e){let s=Math.max(4,Math.floor(i)),o=Math.max(4,Math.floor(e));if(this.srcW===s&&this.srcH===o&&this.mips.length===3)return;this.deleteMips(t),this.srcW=s,this.srcH=o;let a=[[Math.max(2,s>>2),Math.max(2,o>>2)],[Math.max(2,s>>3),Math.max(2,o>>3)],[Math.max(1,s>>4),Math.max(1,o>>4)]];for(let r=0;r<a.length;r++){let[c,l]=a[r],h=t.createTexture(),f=t.createFramebuffer();if(!h||!f)throw h&&t.deleteTexture(h),f&&t.deleteFramebuffer(f),this.deleteMips(t),new Error("GpuBloomPyramid: failed to allocate mip texture/FBO.");t.bindTexture(t.TEXTURE_2D,h),t.texImage2D(t.TEXTURE_2D,0,t.RGBA8,c,l,0,t.RGBA,t.UNSIGNED_BYTE,null),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_MIN_FILTER,t.LINEAR),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_MAG_FILTER,t.LINEAR),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_WRAP_S,t.CLAMP_TO_EDGE),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_WRAP_T,t.CLAMP_TO_EDGE),t.bindFramebuffer(t.FRAMEBUFFER,f),t.framebufferTexture2D(t.FRAMEBUFFER,t.COLOR_ATTACHMENT0,t.TEXTURE_2D,h,0);let d=t.checkFramebufferStatus(t.FRAMEBUFFER);if(d!==t.FRAMEBUFFER_COMPLETE)throw t.deleteFramebuffer(f),t.deleteTexture(h),this.deleteMips(t),new Error(`GpuBloomPyramid: mip ${r} FBO incomplete (status 0x${d.toString(16)}).`);this.mips.push({w:c,h:l,tex:h,fbo:f})}t.bindFramebuffer(t.FRAMEBUFFER,null)}render(t,i,e,s,o){if(!o||this.mips.length<3)return null;this.ensurePrograms(t);let a=this.mips[0],r=this.mips[1],c=this.mips[2];return t.disable(t.DEPTH_TEST),t.disable(t.CULL_FACE),t.depthMask(!1),t.bindVertexArray(s),t.disable(t.BLEND),t.bindFramebuffer(t.FRAMEBUFFER,a.fbo),t.viewport(0,0,a.w,a.h),t.useProgram(this.prefilterProg.program),t.activeTexture(t.TEXTURE0),t.bindTexture(t.TEXTURE_2D,i),t.activeTexture(t.TEXTURE1),t.bindTexture(t.TEXTURE_2D,e),t.uniform2f(this.prefilterProg.u.uTexelSize,1/this.srcW,1/this.srcH),t.drawArrays(t.TRIANGLES,0,3),t.useProgram(this.downProg.program),t.bindFramebuffer(t.FRAMEBUFFER,r.fbo),t.viewport(0,0,r.w,r.h),t.activeTexture(t.TEXTURE0),t.bindTexture(t.TEXTURE_2D,a.tex),t.uniform2f(this.downProg.u.uTexelSize,1/a.w,1/a.h),t.drawArrays(t.TRIANGLES,0,3),t.bindFramebuffer(t.FRAMEBUFFER,c.fbo),t.viewport(0,0,c.w,c.h),t.bindTexture(t.TEXTURE_2D,r.tex),t.uniform2f(this.downProg.u.uTexelSize,1/r.w,1/r.h),t.drawArrays(t.TRIANGLES,0,3),t.enable(t.BLEND),t.blendFunc(t.ONE,t.ONE),t.useProgram(this.upProg.program),t.bindFramebuffer(t.FRAMEBUFFER,r.fbo),t.viewport(0,0,r.w,r.h),t.bindTexture(t.TEXTURE_2D,c.tex),t.uniform2f(this.upProg.u.uTexelSize,1/c.w,1/c.h),t.uniform1f(this.upProg.u.uWeight,.72),t.drawArrays(t.TRIANGLES,0,3),t.bindFramebuffer(t.FRAMEBUFFER,a.fbo),t.viewport(0,0,a.w,a.h),t.bindTexture(t.TEXTURE_2D,r.tex),t.uniform2f(this.upProg.u.uTexelSize,1/r.w,1/r.h),t.uniform1f(this.upProg.u.uWeight,.72),t.drawArrays(t.TRIANGLES,0,3),t.disable(t.BLEND),t.depthMask(!0),t.bindFramebuffer(t.FRAMEBUFFER,null),a.tex}onContextRestored(t){this.mips.length=0,this.srcW=0,this.srcH=0,this.prefilterProg=null,this.downProg=null,this.upProg=null}dispose(t){this.deleteMips(t),this.prefilterProg&&t.deleteProgram(this.prefilterProg.program),this.downProg&&t.deleteProgram(this.downProg.program),this.upProg&&t.deleteProgram(this.upProg.program),this.prefilterProg=null,this.downProg=null,this.upProg=null,this.srcW=0,this.srcH=0}},cs=class{lightViewProj=new Float32Array(16);texelWorldSize=.05;mapSize=0;fbo=null;depthTex=null;dummyTex=null;get texture(){return this.depthTex}get vramBytes(){return this.mapSize*this.mapSize*2}ensureSize(t,i){if(this.fbo&&this.depthTex&&this.mapSize===i)return;this.fbo&&t.deleteFramebuffer(this.fbo),this.depthTex&&t.deleteTexture(this.depthTex),this.fbo=null,this.depthTex=null,this.mapSize=0;let e=t.createTexture(),s=t.createFramebuffer();if(!e||!s)throw e&&t.deleteTexture(e),s&&t.deleteFramebuffer(s),new Error("GpuShadowMap: failed to allocate depth texture/FBO.");t.bindTexture(t.TEXTURE_2D,e),t.texImage2D(t.TEXTURE_2D,0,t.DEPTH_COMPONENT16,i,i,0,t.DEPTH_COMPONENT,t.UNSIGNED_SHORT,null),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_MIN_FILTER,t.LINEAR),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_MAG_FILTER,t.LINEAR),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_WRAP_S,t.CLAMP_TO_EDGE),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_WRAP_T,t.CLAMP_TO_EDGE),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_COMPARE_MODE,t.COMPARE_REF_TO_TEXTURE),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_COMPARE_FUNC,t.LEQUAL),t.bindFramebuffer(t.FRAMEBUFFER,s),t.framebufferTexture2D(t.FRAMEBUFFER,t.DEPTH_ATTACHMENT,t.TEXTURE_2D,e,0),t.drawBuffers([t.NONE]),t.readBuffer(t.NONE);let o=t.checkFramebufferStatus(t.FRAMEBUFFER);if(o!==t.FRAMEBUFFER_COMPLETE)throw t.bindFramebuffer(t.FRAMEBUFFER,null),t.deleteFramebuffer(s),t.deleteTexture(e),new Error(`GpuShadowMap: FBO incomplete (status 0x${o.toString(16)}).`);t.bindFramebuffer(t.FRAMEBUFFER,null),this.fbo=s,this.depthTex=e,this.mapSize=i}ensureDummyTex(t){if(this.dummyTex)return this.dummyTex;let i=t.createTexture();if(!i)throw new Error("GpuShadowMap: failed to create dummy shadow texture.");return t.bindTexture(t.TEXTURE_2D,i),t.pixelStorei(t.UNPACK_ALIGNMENT,1),t.texImage2D(t.TEXTURE_2D,0,t.DEPTH_COMPONENT16,1,1,0,t.DEPTH_COMPONENT,t.UNSIGNED_SHORT,new Uint16Array([65535])),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_MIN_FILTER,t.LINEAR),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_MAG_FILTER,t.LINEAR),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_WRAP_S,t.CLAMP_TO_EDGE),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_WRAP_T,t.CLAMP_TO_EDGE),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_COMPARE_MODE,t.COMPARE_REF_TO_TEXTURE),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_COMPARE_FUNC,t.LEQUAL),this.dummyTex=i,i}beginPass(t,i,e,s,o="balanced"){let a=qr(o);this.ensureSize(t,a);let r=Math.max(s,.001);Gr(i,e,r,a,this.lightViewProj),this.texelWorldSize=2*r/a,t.bindFramebuffer(t.FRAMEBUFFER,this.fbo),t.viewport(0,0,a,a),t.colorMask(!1,!1,!1,!1),t.enable(t.DEPTH_TEST),t.depthFunc(t.LESS),t.depthMask(!0),t.disable(t.BLEND),t.enable(t.POLYGON_OFFSET_FILL),t.polygonOffset(1.5,2),t.clearDepth(1),t.clear(t.DEPTH_BUFFER_BIT)}endPass(t){t.disable(t.POLYGON_OFFSET_FILL),t.colorMask(!0,!0,!0,!0),t.bindFramebuffer(t.FRAMEBUFFER,null)}bind(t,i){t.activeTexture(t.TEXTURE0+i),t.bindTexture(t.TEXTURE_2D,this.depthTex??this.ensureDummyTex(t))}onContextRestored(t){this.fbo=null,this.depthTex=null,this.dummyTex=null,this.mapSize=0}dispose(t){this.fbo&&t.deleteFramebuffer(this.fbo),this.depthTex&&t.deleteTexture(this.depthTex),this.dummyTex&&t.deleteTexture(this.dummyTex),this.fbo=null,this.depthTex=null,this.dummyTex=null,this.mapSize=0}};var ls=8,go=ls*4,Mo=.35;function jr(n){if(!n)return 2097151;let t=Math.round(Z(n[0],0,255)*127/255),i=Math.round(Z(n[1],0,255)*127/255),e=Math.round(Z(n[2],0,255)*127/255);return t|i<<7|e<<14}function Kr(n,t){let i=Math.sin(n*12.9898+t*78.233)*43758.5453;return(i-Math.floor(i))*Math.PI*2}function Qr(n,t){let i=Math.max(1,Math.floor(n)),e=i+(t?2:0),s=new Float32Array(e*4*4),o=new Uint16Array(e*6),a=Math.max(i-1,1),r=0,c=0,l=0;for(let h=i-1;h>=0;h--){let f=i>1?h/a:1;s[r++]=0,s[r++]=0,s[r++]=h,s[r++]=f,s[r++]=1,s[r++]=0,s[r++]=h,s[r++]=f,s[r++]=1,s[r++]=1,s[r++]=h,s[r++]=f,s[r++]=0,s[r++]=1,s[r++]=h,s[r++]=f,o[c++]=l+0,o[c++]=l+1,o[c++]=l+2,o[c++]=l+0,o[c++]=l+2,o[c++]=l+3,l+=4}return t&&(s[r++]=0,s[r++]=0,s[r++]=-1,s[r++]=0,s[r++]=1,s[r++]=1,s[r++]=-1,s[r++]=0,s[r++]=1,s[r++]=1,s[r++]=-1,s[r++]=1,s[r++]=0,s[r++]=0,s[r++]=-1,s[r++]=1,o[c++]=l+0,o[c++]=l+1,o[c++]=l+2,o[c++]=l+0,o[c++]=l+2,o[c++]=l+3,l+=4,s[r++]=0,s[r++]=1,s[r++]=-2,s[r++]=0,s[r++]=1,s[r++]=0,s[r++]=-2,s[r++]=0,s[r++]=1,s[r++]=0,s[r++]=-2,s[r++]=1,s[r++]=0,s[r++]=1,s[r++]=-2,s[r++]=1,o[c++]=l+0,o[c++]=l+1,o[c++]=l+2,o[c++]=l+0,o[c++]=l+2,o[c++]=l+3),{verts:s,indices:o}}function Jr(n,t=new Float32Array(n.length*ls)){for(let i=0;i<n.length;i++){let e=n[i],s=i*ls;t[s+0]=e.pos[0],t[s+1]=e.pos[1],t[s+2]=e.pos[2],t[s+3]=e.scale??1,t[s+4]=e.yaw??0,t[s+5]=e.sway,t[s+6]=jr(e.tint),t[s+7]=e.phase??Kr(e.pos[0],e.pos[2])}return t}var To=`
layout(location = 0) in vec4 aSliceLocal;    // (u01, v01, sliceIdx, sliceNormZ)
layout(location = 1) in vec4 aWorldPosScale; // (x, y, z, scale)
layout(location = 2) in vec4 aRotSwayTint;   // (yawRad, signedSwayAmp, packedTint21, phase)

uniform mat4 uViewProj;
uniform vec3 uVolSize;
uniform vec3 uPivot;
uniform float uVoxelScale;
uniform float uTreadCutHeight;
uniform vec3 uAtlasOrigin;
uniform vec3 uAtlasSize;
uniform float uAoInAlpha;

${zi}
`,tc=`#version 300 es
precision highp float;

${To}

out vec3 vTexUv;
out vec3 vWorldPos;
out vec3 vNormal;
out vec3 vTintLin;
out vec4 vMeta; // x = heightFrac, y = treadShade, z = isFin, w = aoInAlpha

vec3 srgbToLin(vec3 c) {
  return mix(pow((c + 0.055) / 1.055, vec3(2.4)), c / 12.92, lessThanEqual(c, vec3(0.04045)));
}

void main() {
  vec3 basePos = aWorldPosScale.xyz;
  float instScale = max(aWorldPosScale.w, 1e-4);
  float yaw = aRotSwayTint.x;
  float signedSway = aRotSwayTint.y;
  float swayAmp = abs(signedSway);
  bool isTreadGrass = signedSway < 0.0;
  float phase = aRotSwayTint.w;

  vec4 wp = evalWindAndPushers(basePos);
  float flutter = 0.08 * uWindDirStrTime.z * sin(uWindDirStrTime.w * uWindGustParams.z + phase);
  vec2 lean = wp.xy + uWindDirStrTime.xy * flutter;

  bool isFin = aSliceLocal.z < -0.5;
  float sliceNormZ = aSliceLocal.w;
  float voxelUnit = uVoxelScale * instScale;
  float totalWorldH = max(uVolSize.z * voxelUnit, 1e-4);
  float cutH = max(uTreadCutHeight, 0.05);
  float treadFactor = clamp(wp.w / cutH, 0.0, 1.5);

  float sliceVoxZ = isFin ? (sliceNormZ * uVolSize.z) : (aSliceLocal.z + 0.5);
  float sliceWorldH = sliceVoxZ * voxelUnit;

  // Tread culling for walk-through grass: cull upper slices in VS -> 0 fragments!
  if (isTreadGrass) {
    if (!isFin && sliceWorldH * treadFactor > cutH) {
      gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
      return;
    }
    if (isFin && treadFactor > 0.01) {
      float maxFinH = cutH / treadFactor;
      if (maxFinH < voxelUnit * 0.5) {
        gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
        return;
      }
      if (sliceWorldH > maxFinH) {
        sliceWorldH = maxFinH;
        sliceVoxZ = clamp(sliceWorldH / max(voxelUnit, 1e-5), 0.0, uVolSize.z);
        sliceNormZ = clamp(sliceVoxZ / max(uVolSize.z, 1.0), 0.0, 1.0);
      }
    }
  }

  float lx = (aSliceLocal.x * uVolSize.x - uPivot.x) * voxelUnit;
  float lz = -(aSliceLocal.y * uVolSize.y - uPivot.y) * voxelUnit;
  float ly = (sliceVoxZ - uPivot.z) * voxelUnit;

  float cy = cos(yaw);
  float sy = sin(yaw);
  float rx = cy * lx + sy * lz;
  float rz = -sy * lx + cy * lz;

  // 3D arc-conserving parabolic bend in world XZ + vertical dip
  float hFrac = clamp(sliceNormZ, 0.0, 1.0);
  float bendQuad = hFrac * hFrac;
  vec2 dispXZ = lean * (swayAmp * totalWorldH * bendQuad);
  float maxDisp = max(sliceWorldH, 0.05) * 0.88;
  float dLen = length(dispXZ);
  if (dLen > maxDisp && dLen > 1e-5) {
    dispXZ *= maxDisp / dLen;
    dLen = maxDisp;
  }
  float L = max(sliceWorldH, 1e-4);
  float arcDip = L - sqrt(max(L * L - dLen * dLen, 0.0));
  float pressDip = wp.z * max(ly, 0.0) * 0.25;
  float totalDip = min(arcDip + pressDip, max(ly, 0.0) * 0.85);

  vec3 worldPos = basePos + vec3(rx + dispXZ.x, ly - totalDip, rz + dispXZ.y);
  gl_Position = uViewProj * vec4(worldPos, 1.0);

  vec3 atlasVox = uAtlasOrigin + vec3(
    aSliceLocal.x * uVolSize.x,
    aSliceLocal.y * uVolSize.y,
    clamp(sliceVoxZ, 0.5, max(uVolSize.z - 0.5, 0.5))
  );
  vTexUv = atlasVox / max(uAtlasSize, vec3(1.0));
  vWorldPos = worldPos;

  if (isFin) {
    // Diagonal fin perpendicular normal rotated into world space
    vec2 fnLoc = aSliceLocal.z > -1.5 ? vec2(0.70710678, 0.70710678) : vec2(-0.70710678, 0.70710678);
    vec3 fnW = vec3(cy * fnLoc.x + sy * fnLoc.y, 0.35, -sy * fnLoc.x + cy * fnLoc.y);
    vNormal = normalize(fnW);
  } else {
    vec2 crownFlare = vec2(rx, rz) * 0.45 + dispXZ * 0.65;
    vNormal = normalize(vec3(crownFlare.x, max(totalWorldH * 0.65, 0.25), crownFlare.y));
  }

  int tintPacked = int(aRotSwayTint.z + 0.5);
  vec3 tintSrgb = vec3(
    float(tintPacked & 127),
    float((tintPacked >> 7) & 127),
    float((tintPacked >> 14) & 127)
  ) / 127.0;
  vTintLin = srgbToLin(tintSrgb);
  vMeta = vec4(hFrac, isTreadGrass ? clamp(treadFactor, 0.0, 1.0) : 0.0, isFin ? 1.0 : 0.0, uAoInAlpha);
}`,ec=`#version 300 es
precision highp float;
precision highp sampler3D;

uniform sampler3D uAlbedoTex;
uniform vec3 uCamPos;
uniform vec3 uSunDir;
uniform float uTimeOfDay;
uniform float uFogDensity;
uniform int uStyle;
uniform int uShadeStyle;
uniform vec2 uResolution;
uniform float uSplitX;
uniform int uLeftLegacy;
uniform int uRightLegacy;

${Ne}
${Ue}

in vec3 vTexUv;
in vec3 vWorldPos;
in vec3 vNormal;
in vec3 vTintLin;
in vec4 vMeta;

layout(location = 0) out vec4 outColor;
layout(location = 1) out vec4 outAux;

const float TREAD_SHADE = 0.55;

vec3 srgbToLin(vec3 c) {
  return mix(pow((c + 0.055) / 1.055, vec3(2.4)), c / 12.92, lessThanEqual(c, vec3(0.04045)));
}

vec3 linToSrgb(vec3 c) {
  c = clamp(c, 0.0, 1.0);
  return mix(1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, c * 12.92, lessThanEqual(c, vec3(0.0031308)));
}

void main() {
  bool isLegacy = (uSplitX >= 0.0 && (gl_FragCoord.x / max(uResolution.x, 1.0)) < uSplitX)
    ? (uLeftLegacy == 1)
    : (uRightLegacy == 1);
  vec3 sampleUv = vTexUv;
  if (isLegacy) {
    vec3 texDim = vec3(textureSize(uAlbedoTex, 0));
    sampleUv = (floor(vTexUv * texDim) + 0.5) / max(texDim, vec3(1.0));
  }
  vec4 tex = textureLod(uAlbedoTex, sampleUv, 0.0);
  float rawA = tex.a;
  float aaAlpha;
  if (isLegacy) {
    if (rawA < 0.5) discard;
    aaAlpha = 1.0;
  } else {
    // Derivative-based analytical edge AA + Early-Z cutout discard (no gl_FragDepth write!)
    float fw = max(fwidth(rawA), 0.001);
    aaAlpha = smoothstep(0.5 - fw * 0.75, 0.5 + fw * 0.75, rawA);
    if (aaAlpha < 0.45) discard;
  }

  vec3 baseLin = srgbToLin(clamp(tex.rgb, 0.0, 1.0)) * vTintLin;
  // Apply 55% TREAD_SHADE to trodden walk-through grass
  baseLin *= mix(1.0, TREAD_SHADE, vMeta.y);

  vec3 worldN = normalize(vNormal);
  if (vMeta.z > 0.5 && !gl_FrontFacing) {
    worldN = -worldN;
  }

  float rootAo = mix(0.66, 1.0, vMeta.x);
  float ao = vMeta.w > 0.5 ? rootAo * clamp((rawA - 0.5) * 2.0, 0.35, 1.0) : rootAo;

  vec3 shadedLin = baseLin;
  float sunsetW = max(0.0, 1.0 - abs(uTimeOfDay - 0.5) * 2.4);
  float nightW = max(0.0, (uTimeOfDay - 0.48) / 0.52);
  bool arcade = (uStyle == 0 || uStyle == 3);
  bool miniDay = (uStyle == 4);

  if (uShadeStyle != 2) {
    vec3 shMul = miniDay
      ? mix(mix(vec3(0.74, 0.77, 0.83), vec3(0.62, 0.58, 0.72), sunsetW), vec3(0.24, 0.28, 0.42), nightW)
      : arcade
        ? mix(mix(vec3(0.50, 0.60, 0.84), vec3(0.44, 0.40, 0.68), sunsetW), vec3(0.18, 0.24, 0.44), nightW)
        : mix(mix(vec3(0.62, 0.69, 0.84), vec3(0.52, 0.48, 0.70), sunsetW), vec3(0.20, 0.25, 0.42), nightW);
    vec3 midMul = miniDay
      ? mix(mix(vec3(0.95, 0.95, 0.94), vec3(1.00, 0.88, 0.80), sunsetW), vec3(0.40, 0.46, 0.62), nightW)
      : mix(mix(vec3(0.98, 0.98, 1.02), vec3(1.02, 0.86, 0.78), sunsetW), vec3(0.36, 0.44, 0.64), nightW);
    vec3 litMul = miniDay
      ? mix(mix(vec3(1.08, 1.06, 1.01), vec3(1.18, 1.00, 0.82), sunsetW), vec3(0.56, 0.64, 0.84), nightW)
      : arcade
        ? mix(mix(vec3(1.18, 1.13, 1.02), vec3(1.32, 1.04, 0.78), sunsetW), vec3(0.60, 0.70, 0.94), nightW)
        : mix(mix(vec3(1.13, 1.10, 1.02), vec3(1.26, 1.02, 0.80), sunsetW), vec3(0.56, 0.66, 0.88), nightW);

    float sunVis = sampleShadowPcf(vWorldPos, worldN);
    float ndotl = dot(worldN, uSunDir);
    float litVal = mix(min(ndotl, -0.28), ndotl, sunVis);

    vec3 tint;
    if (miniDay) {
      tint = mix(shMul, litMul, smoothstep(-0.62, 0.88, litVal));
    } else if (uShadeStyle == 0) {
      float bw = arcade ? 0.08 : 0.18;
      float tSh = smoothstep(-0.12 - bw, -0.12 + bw, litVal);
      float tLit = smoothstep(0.34 - bw, 0.34 + bw, litVal);
      tint = mix(mix(shMul, midMul, tSh), litMul, tLit);
    } else {
      tint = mix(shMul, litMul, smoothstep(-0.72, 0.95, litVal));
    }

    float hemi = worldN.y * 0.5 + 0.5;
    vec3 skyBounce = miniDay
      ? mix(vec3(1.02, 0.99, 0.94), vec3(0.98, 1.00, 1.03), hemi)
      : mix(vec3(1.03, 0.96, 0.88), vec3(0.96, 1.01, 1.06), hemi);
    tint *= mix(vec3(1.0), skyBounce, miniDay ? 0.25 : 0.35);

    // Subtle sunlit leaf translucency at tips
    float tipTrans = vMeta.x * max(0.0, sunVis) * (1.0 - nightW * 0.75) * 0.10;
    shadedLin = baseLin * (srgbToLin(clamp(tint, 0.0, 2.2)) + vec3(0.18, 0.22, 0.06) * tipTrans) * ao;

    vec3 viewDirW = normalize(uCamPos - vWorldPos);
    shadedLin += evalTiledLights(vWorldPos, worldN, viewDirW, 0.78, 0.0, baseLin) * mix(0.65, 1.0, ao);
  }

  vec3 dayHor = miniDay ? vec3(0.89, 0.89, 0.88) : (arcade ? vec3(0.66, 0.86, 0.99) : vec3(0.76, 0.89, 0.98));
  vec3 horCol = mix(mix(dayHor, vec3(0.99, 0.56, 0.34), sunsetW), vec3(0.08, 0.13, 0.26), nightW);
  float worldDist = length(vWorldPos - uCamPos);
  float fogStart = arcade || miniDay ? 115.0 : 45.0;
  float fogT = uFogDensity <= 0.001
    ? 0.0
    : clamp(1.0 - exp(-pow(max(0.0, worldDist - fogStart) * (arcade ? 0.0040 : 0.0046) * uFogDensity, 1.6)), 0.0, 0.92);

  vec3 finalSrgb = mix(linToSrgb(shadedLin), horCol, fogT);
  // Subtle analytical edge softening at cutout boundary without corrupting MRT outAux object IDs
  finalSrgb *= mix(0.88, 1.0, aaAlpha);
  outColor = vec4(finalSrgb, 1.0);
  outAux = vec4(0.0, 0.0, isLegacy ? 1.0 : 0.0, 1.0);
}`,ic=`#version 300 es
precision highp float;

${To}

out vec3 vTexUv;

void main() {
  vec3 basePos = aWorldPosScale.xyz;
  float instScale = max(aWorldPosScale.w, 1e-4);
  float yaw = aRotSwayTint.x;
  float signedSway = aRotSwayTint.y;
  float swayAmp = abs(signedSway);
  bool isTreadGrass = signedSway < 0.0;
  float phase = aRotSwayTint.w;

  vec4 wp = evalWindAndPushers(basePos);
  float flutter = 0.08 * uWindDirStrTime.z * sin(uWindDirStrTime.w * uWindGustParams.z + phase);
  vec2 lean = wp.xy + uWindDirStrTime.xy * flutter;

  bool isFin = aSliceLocal.z < -0.5;
  float sliceNormZ = aSliceLocal.w;
  float voxelUnit = uVoxelScale * instScale;
  float totalWorldH = max(uVolSize.z * voxelUnit, 1e-4);
  float cutH = max(uTreadCutHeight, 0.05);
  float treadFactor = clamp(wp.w / cutH, 0.0, 1.5);

  float sliceVoxZ = isFin ? (sliceNormZ * uVolSize.z) : (aSliceLocal.z + 0.5);
  float sliceWorldH = sliceVoxZ * voxelUnit;

  if (isTreadGrass) {
    if (!isFin && sliceWorldH * treadFactor > cutH) {
      gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
      return;
    }
    if (isFin && treadFactor > 0.01) {
      float maxFinH = cutH / treadFactor;
      if (maxFinH < voxelUnit * 0.5) {
        gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
        return;
      }
      if (sliceWorldH > maxFinH) {
        sliceWorldH = maxFinH;
        sliceVoxZ = clamp(sliceWorldH / max(voxelUnit, 1e-5), 0.0, uVolSize.z);
        sliceNormZ = clamp(sliceVoxZ / max(uVolSize.z, 1.0), 0.0, 1.0);
      }
    }
  }

  float lx = (aSliceLocal.x * uVolSize.x - uPivot.x) * voxelUnit;
  float lz = -(aSliceLocal.y * uVolSize.y - uPivot.y) * voxelUnit;
  float ly = (sliceVoxZ - uPivot.z) * voxelUnit;

  float cy = cos(yaw);
  float sy = sin(yaw);
  float rx = cy * lx + sy * lz;
  float rz = -sy * lx + cy * lz;

  float hFrac = clamp(sliceNormZ, 0.0, 1.0);
  float bendQuad = hFrac * hFrac;
  vec2 dispXZ = lean * (swayAmp * totalWorldH * bendQuad);
  float maxDisp = max(sliceWorldH, 0.05) * 0.88;
  float dLen = length(dispXZ);
  if (dLen > maxDisp && dLen > 1e-5) {
    dispXZ *= maxDisp / dLen;
    dLen = maxDisp;
  }
  float L = max(sliceWorldH, 1e-4);
  float arcDip = L - sqrt(max(L * L - dLen * dLen, 0.0));
  float pressDip = wp.z * max(ly, 0.0) * 0.25;
  float totalDip = min(arcDip + pressDip, max(ly, 0.0) * 0.85);

  vec3 worldPos = basePos + vec3(rx + dispXZ.x, ly - totalDip, rz + dispXZ.y);
  gl_Position = uViewProj * vec4(worldPos, 1.0);

  vec3 atlasVox = uAtlasOrigin + vec3(
    aSliceLocal.x * uVolSize.x,
    aSliceLocal.y * uVolSize.y,
    clamp(sliceVoxZ, 0.5, max(uVolSize.z - 0.5, 0.5))
  );
  vTexUv = atlasVox / max(uAtlasSize, vec3(1.0));
}`,sc=`#version 300 es
precision highp float;
precision highp sampler3D;

uniform sampler3D uAlbedoTex;
in vec3 vTexUv;

void main() {
  float a = textureLod(uAlbedoTex, vTexUv, 0.0).a;
  if (a < 0.35) discard;
}`;function wo(n,t,i,e){let s=n.createShader(t);if(!s)throw new Error(`${e}: failed to allocate WebGLShader.`);if(n.shaderSource(s,i),n.compileShader(s),!n.getShaderParameter(s,n.COMPILE_STATUS)){let o=n.getShaderInfoLog(s)??"unknown error";throw n.deleteShader(s),new Error(`${e} shader compile error: ${o}`)}return s}function So(n,t,i,e){let s=wo(n,n.VERTEX_SHADER,t,`${e} VS`),o=wo(n,n.FRAGMENT_SHADER,i,`${e} FS`),a=n.createProgram();if(!a)throw n.deleteShader(s),n.deleteShader(o),new Error(`${e}: failed to allocate WebGLProgram.`);if(n.attachShader(a,s),n.attachShader(a,o),n.linkProgram(a),n.detachShader(a,s),n.detachShader(a,o),n.deleteShader(s),n.deleteShader(o),!n.getProgramParameter(a,n.LINK_STATUS)){let l=n.getProgramInfoLog(a)??"unknown error";throw n.deleteProgram(a),new Error(`${e} program link error: ${l}`)}let r={},c=n.getProgramParameter(a,n.ACTIVE_UNIFORMS);for(let l=0;l<c;l++){let h=n.getActiveUniform(a,l);h&&(r[h.name.replace(/\[0\]$/,"")]=n.getUniformLocation(a,h.name))}return{program:a,u:r}}var hs=class{mainProg=null;shadowProg=null;sliceMeshes=new Map;fieldCaches=new Map;dummyShadowTex=null;dummyLightTileTex=null;dummyLightDataTex=null;packScratch=new Float32Array(0);windDirStrTime=new Float32Array(4);windGustParams=new Float32Array(4);pushersPos=new Float32Array(Ge*4);pushersMeta=new Float32Array(Ge*4);identityMat4=new Float32Array([1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]);get vramBytes(){let t=0;for(let i of this.sliceMeshes.values())t+=i.bytes;for(let i of this.fieldCaches.values())t+=i.bytes;return t}ensureMainProgram(t){if(this.mainProg)return this.mainProg;let i=So(t,tc,ec,"GpuFoliagePass/Main");return t.useProgram(i.program),t.uniform1i(i.u.uAlbedoTex,0),t.uniform1i(i.u.uShadowMap,5),t.uniform1i(i.u.uLightTileTex,6),t.uniform1i(i.u.uLightDataTex,7),t.useProgram(null),this.mainProg=i,i}ensureShadowProgram(t){if(this.shadowProg)return this.shadowProg;let i=So(t,ic,sc,"GpuFoliagePass/Shadow");return t.useProgram(i.program),t.uniform1i(i.u.uAlbedoTex,0),t.useProgram(null),this.shadowProg=i,i}ensureDummies(t){if(!(this.dummyShadowTex&&this.dummyLightTileTex&&this.dummyLightDataTex)){if(t.pixelStorei(t.UNPACK_ALIGNMENT,1),!this.dummyShadowTex){let i=t.createTexture();t.bindTexture(t.TEXTURE_2D,i),t.texImage2D(t.TEXTURE_2D,0,t.DEPTH_COMPONENT16,1,1,0,t.DEPTH_COMPONENT,t.UNSIGNED_SHORT,new Uint16Array([65535])),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_MIN_FILTER,t.LINEAR),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_MAG_FILTER,t.LINEAR),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_WRAP_S,t.CLAMP_TO_EDGE),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_WRAP_T,t.CLAMP_TO_EDGE),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_COMPARE_MODE,t.COMPARE_REF_TO_TEXTURE),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_COMPARE_FUNC,t.LEQUAL),this.dummyShadowTex=i}if(!this.dummyLightTileTex){let i=t.createTexture();t.bindTexture(t.TEXTURE_2D,i),t.texImage2D(t.TEXTURE_2D,0,t.RGBA16UI,1,1,0,t.RGBA_INTEGER,t.UNSIGNED_SHORT,new Uint16Array([65535,65535,65535,65535])),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_MIN_FILTER,t.NEAREST),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_MAG_FILTER,t.NEAREST),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_WRAP_S,t.CLAMP_TO_EDGE),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_WRAP_T,t.CLAMP_TO_EDGE),this.dummyLightTileTex=i}if(!this.dummyLightDataTex){let i=t.createTexture();t.bindTexture(t.TEXTURE_2D,i),t.texImage2D(t.TEXTURE_2D,0,t.RGBA32F,1,3,0,t.RGBA,t.FLOAT,new Float32Array(12)),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_MIN_FILTER,t.NEAREST),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_MAG_FILTER,t.NEAREST),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_WRAP_S,t.CLAMP_TO_EDGE),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_WRAP_T,t.CLAMP_TO_EDGE),this.dummyLightDataTex=i}}}getOrCreateSliceMesh(t,i,e){let s=Math.max(1,Math.floor(i)),o=`${s}:${e?1:0}`,a=this.sliceMeshes.get(o);if(a)return{key:o,mesh:a};let{verts:r,indices:c}=Qr(s,e),l=t.createBuffer(),h=t.createBuffer();if(!l||!h)throw l&&t.deleteBuffer(l),h&&t.deleteBuffer(h),new Error("GpuFoliagePass: failed to allocate shared slice mesh buffers.");t.bindVertexArray(null),t.bindBuffer(t.ARRAY_BUFFER,l),t.bufferData(t.ARRAY_BUFFER,r,t.STATIC_DRAW),t.bindBuffer(t.ELEMENT_ARRAY_BUFFER,h),t.bufferData(t.ELEMENT_ARRAY_BUFFER,c,t.STATIC_DRAW);let f={vbo:l,ebo:h,indexCount:c.length,bytes:r.byteLength+c.byteLength};return this.sliceMeshes.set(o,f),{key:o,mesh:f}}ensureFieldCache(t,i,e,s){let o=i.revision??0,a=i.tufts.length,r=this.fieldCaches.get(i.id),c=l=>{t.bindVertexArray(l),t.bindBuffer(t.ARRAY_BUFFER,s.vbo),t.enableVertexAttribArray(0),t.vertexAttribPointer(0,4,t.FLOAT,!1,16,0),t.vertexAttribDivisor(0,0),t.bindBuffer(t.ELEMENT_ARRAY_BUFFER,s.ebo)};if(r)r.meshKey!==e&&(c(r.vao),t.bindVertexArray(null),r.meshKey=e);else{let l=t.createVertexArray(),h=t.createBuffer();if(!l||!h)throw l&&t.deleteVertexArray(l),h&&t.deleteBuffer(h),new Error(`GpuFoliagePass: failed to allocate VAO/VBO for field "${i.id}".`);c(l),t.bindBuffer(t.ARRAY_BUFFER,h),t.enableVertexAttribArray(1),t.vertexAttribPointer(1,4,t.FLOAT,!1,go,0),t.vertexAttribDivisor(1,1),t.enableVertexAttribArray(2),t.vertexAttribPointer(2,4,t.FLOAT,!1,go,16),t.vertexAttribDivisor(2,1),t.bindVertexArray(null),r={vao:l,vbo:h,count:-1,revision:Number.NaN,meshKey:e,bytes:0},this.fieldCaches.set(i.id,r)}if(r.revision!==o||r.count!==a){let l=a*ls;if(this.packScratch.length<l){let f=Math.max(1024,this.packScratch.length);for(;f<l;)f*=2;this.packScratch=new Float32Array(f)}Jr(i.tufts,this.packScratch);let h=this.packScratch.subarray(0,l);t.bindBuffer(t.ARRAY_BUFFER,r.vbo),t.bufferData(t.ARRAY_BUFFER,h,t.STATIC_DRAW),r.count=a,r.revision=o,r.bytes=h.byteLength}return r}uploadWindUniforms(t,i,e,s,o){let a=ki(e,s,o,this.windDirStrTime,this.windGustParams,this.pushersPos,this.pushersMeta);t.uniform4fv(i.u.uWindDirStrTime,this.windDirStrTime),t.uniform4fv(i.u.uWindGustParams,this.windGustParams),a>0&&(i.u.uPushersPos&&t.uniform4fv(i.u.uPushersPos,this.pushersPos),i.u.uPushersMeta&&t.uniform4fv(i.u.uPushersMeta,this.pushersMeta))}render(t,i,e){if(i.length===0)return 0;let s=this.ensureMainProgram(t);if(this.ensureDummies(t),t.enable(t.DEPTH_TEST),t.depthFunc(t.LEQUAL),t.depthMask(!0),t.disable(t.CULL_FACE),t.disable(t.BLEND),t.useProgram(s.program),t.uniformMatrix4fv(s.u.uViewProj,!1,e.viewProj),t.uniform3f(s.u.uCamPos,e.camPos[0],e.camPos[1],e.camPos[2]),t.uniform3f(s.u.uSunDir,e.sunDir[0],e.sunDir[1],e.sunDir[2]),t.uniform1f(s.u.uTimeOfDay,e.timeOfDay),t.uniform1f(s.u.uFogDensity,e.fogDensity),t.uniform1i(s.u.uStyle,e.style),t.uniform1i(s.u.uShadeStyle,e.shadeStyle),s.u.uResolution){let l=e.resolution?e.resolution[0]:1,h=e.resolution?e.resolution[1]:1;t.uniform2f(s.u.uResolution,l,h)}s.u.uSplitX&&t.uniform1f(s.u.uSplitX,e.splitX??-1),s.u.uLeftLegacy&&t.uniform1i(s.u.uLeftLegacy,e.leftLegacy?1:0),s.u.uRightLegacy&&t.uniform1i(s.u.uRightLegacy,e.rightLegacy?1:0),t.uniform1f(s.u.uTreadCutHeight,e.treadCutHeight??Mo),this.uploadWindUniforms(t,s,e.wind,e.time,e.pushers);let o=e.shadowMap;!!(e.shadowEnabled&&o&&o.mapSize>0)&&o?(o.bind(t,5),t.uniformMatrix4fv(s.u.uLightViewProj,!1,o.lightViewProj),t.uniform4f(s.u.uShadowParams,1,e.shadowStrength??.55,o.texelWorldSize*(e.shadowBias??1.5),1/o.mapSize)):(t.activeTexture(t.TEXTURE5),t.bindTexture(t.TEXTURE_2D,this.dummyShadowTex),t.uniformMatrix4fv(s.u.uLightViewProj,!1,this.identityMat4),t.uniform4f(s.u.uShadowParams,0,0,0,0));let r=e.lightGrid;r&&r.activeCount>0?(r.bind(t,6,7),t.uniform1i(s.u.uTiledLightCount,r.activeCount)):(t.activeTexture(t.TEXTURE6),t.bindTexture(t.TEXTURE_2D,this.dummyLightTileTex),t.activeTexture(t.TEXTURE7),t.bindTexture(t.TEXTURE_2D,this.dummyLightDataTex),t.uniform1i(s.u.uTiledLightCount,0));let c=0;for(let l=0;l<i.length;l++){let h=i[l];if(h.tufts.length===0)continue;let f=e.resolveAsset(h.assetId);if(!f)continue;let{asset:d,albedoTex:m}=f,{key:x,mesh:p}=this.getOrCreateSliceMesh(t,d.h,!!h.crossedFins),v=this.ensureFieldCache(t,h,x,p);t.activeTexture(t.TEXTURE0),t.bindTexture(t.TEXTURE_3D,m),t.uniform3f(s.u.uVolSize,d.w,d.l,d.h),t.uniform3f(s.u.uPivot,d.pivot[0],d.pivot[1],d.pivot[2]),t.uniform1f(s.u.uVoxelScale,d.voxelScale),s.u.uAoInAlpha&&t.uniform1f(s.u.uAoInAlpha,d.aoInAlpha?1:0),d.atlasOrigin&&d.atlasSize?(t.uniform3f(s.u.uAtlasOrigin,d.atlasOrigin[0],d.atlasOrigin[1],d.atlasOrigin[2]),t.uniform3f(s.u.uAtlasSize,d.atlasSize[0],d.atlasSize[1],d.atlasSize[2])):(t.uniform3f(s.u.uAtlasOrigin,0,0,0),t.uniform3f(s.u.uAtlasSize,d.w,d.l,d.h)),t.bindVertexArray(v.vao),t.drawElementsInstanced(t.TRIANGLES,p.indexCount,t.UNSIGNED_SHORT,0,v.count),c++}return t.bindVertexArray(null),c}renderShadowDepth(t,i,e){if(i.length===0)return 0;let s=!1;for(let r=0;r<i.length;r++)if(i[r].castShadow!==!1&&i[r].tufts.length>0){s=!0;break}if(!s)return 0;let o=this.ensureShadowProgram(t);t.disable(t.CULL_FACE),t.useProgram(o.program),t.uniformMatrix4fv(o.u.uViewProj,!1,e.lightViewProj),t.uniform1f(o.u.uTreadCutHeight,e.treadCutHeight??Mo),this.uploadWindUniforms(t,o,e.wind,e.time,e.pushers);let a=0;for(let r=0;r<i.length;r++){let c=i[r];if(c.castShadow===!1||c.tufts.length===0)continue;let l=e.resolveAsset(c.assetId);if(!l)continue;let{asset:h,albedoTex:f}=l,{key:d,mesh:m}=this.getOrCreateSliceMesh(t,h.h,!!c.crossedFins),x=this.ensureFieldCache(t,c,d,m);t.activeTexture(t.TEXTURE0),t.bindTexture(t.TEXTURE_3D,f),t.uniform3f(o.u.uVolSize,h.w,h.l,h.h),t.uniform3f(o.u.uPivot,h.pivot[0],h.pivot[1],h.pivot[2]),t.uniform1f(o.u.uVoxelScale,h.voxelScale),h.atlasOrigin&&h.atlasSize?(t.uniform3f(o.u.uAtlasOrigin,h.atlasOrigin[0],h.atlasOrigin[1],h.atlasOrigin[2]),t.uniform3f(o.u.uAtlasSize,h.atlasSize[0],h.atlasSize[1],h.atlasSize[2])):(t.uniform3f(o.u.uAtlasOrigin,0,0,0),t.uniform3f(o.u.uAtlasSize,h.w,h.l,h.h)),t.bindVertexArray(x.vao),t.drawElementsInstanced(t.TRIANGLES,m.indexCount,t.UNSIGNED_SHORT,0,x.count),a++}return t.bindVertexArray(null),a}evictField(t,i){let e=this.fieldCaches.get(i);return e?(t.deleteVertexArray(e.vao),t.deleteBuffer(e.vbo),this.fieldCaches.delete(i),!0):!1}onContextRestored(t){this.mainProg=null,this.shadowProg=null,this.sliceMeshes.clear(),this.fieldCaches.clear(),this.dummyShadowTex=null,this.dummyLightTileTex=null,this.dummyLightDataTex=null}dispose(t){this.mainProg&&t.deleteProgram(this.mainProg.program),this.shadowProg&&t.deleteProgram(this.shadowProg.program);for(let i of this.sliceMeshes.values())t.deleteBuffer(i.vbo),t.deleteBuffer(i.ebo);for(let i of this.fieldCaches.values())t.deleteVertexArray(i.vao),t.deleteBuffer(i.vbo);this.dummyShadowTex&&t.deleteTexture(this.dummyShadowTex),this.dummyLightTileTex&&t.deleteTexture(this.dummyLightTileTex),this.dummyLightDataTex&&t.deleteTexture(this.dummyLightDataTex),this.mainProg=null,this.shadowProg=null,this.sliceMeshes.clear(),this.fieldCaches.clear(),this.dummyShadowTex=null,this.dummyLightTileTex=null,this.dummyLightDataTex=null}};var ln=8192,ai=16,cn=ai*4,Eo=new Float32Array([-.5,-.5,.5,-.5,.5,.5,-.5,.5]),Ao=new Uint16Array([0,1,2,0,2,3]);function nc(n,t=!1){return n==="atlas"?0:n==="orb"?1:n==="spark"?2:n==="slash"?3:n==="leaf"?4:n==="smoke"?5:t?0:1}function Do(n,t,i,e=180){let s=Math.min(ln,Math.floor(i.length/ai)),o=0;for(let a=0;a<n.length&&!(o>=s);a++){let r=n[a],c=!!r.solid;if(c!==t)continue;let l=r.alpha!==void 0?Z(r.alpha,0,1):1;if(l<=.004||r.scale<=1e-5)continue;let h=r.uvRect!==void 0,f=nc(r.shape,h),d=r.upright?1:0,m=!c&&r.additive?1:0,x=(r.lit!==void 0?r.lit:c)?1:0,p=c&&r.outline!==!1?1:0,v=c?(e+o)%250+1&255:0,u=r.hitFlash?Math.round(Z(r.hitFlash,0,1)*255)&255:0,M=f&7|d<<3|m<<4|x<<5|p<<6|v<<7|u<<15,T=r.depthBias!==void 0?r.depthBias:c?0:.35,w=r.glow!==void 0?Math.max(0,r.glow):0,y=r.color,g=r.uvRect,b=o*ai;i[b+0]=r.pos[0],i[b+1]=r.pos[1],i[b+2]=r.pos[2],i[b+3]=r.scale,i[b+4]=r.spin??0,i[b+5]=T,i[b+6]=M,i[b+7]=w,i[b+8]=y?Z(y[0]/255,0,1):1,i[b+9]=y?Z(y[1]/255,0,1):1,i[b+10]=y?Z(y[2]/255,0,1):1,i[b+11]=l,i[b+12]=g?g[0]:0,i[b+13]=g?g[1]:0,i[b+14]=g?g[2]:1,i[b+15]=g?g[3]:1,o++}return o}var Ro=`#version 300 es
precision highp float;

layout(location = 0) in vec2 aQuadCorner;    // [-0.5..+0.5]^2
layout(location = 1) in vec4 aPosScale;      // (wx, wy, wz, scale)
layout(location = 2) in vec4 aSpinBiasFlags; // (spinRad, depthBias, packedFlags, glowGain)
layout(location = 3) in vec4 aColorAlpha;    // (r01, g01, b01, alpha)
layout(location = 4) in vec4 aUvRect;        // (u0, v0, uW, vH)

uniform mat4 uViewProj;
uniform vec3 uCamPos;
uniform vec3 uCamRight;
uniform vec3 uCamUp;
uniform vec3 uCamForward;
uniform float uIsParallel;

out vec2 vLocalPos;
out vec2 vAtlasUv;
out vec3 vWorldPos;
out vec4 vColorAlpha;
flat out vec2 vFlagsGlow;
flat out vec3 vAxisRight;
flat out vec3 vAxisUp;
flat out vec3 vToCam;

void main() {
  vec3 basePos = aPosScale.xyz;
  float scale = aPosScale.w;
  float spin = aSpinBiasFlags.x;
  float depthBias = aSpinBiasFlags.y;
  int flags = int(aSpinBiasFlags.z + 0.5);
  bool isUpright = ((flags >> 3) & 1) != 0;

  vec3 rawToCam = uCamPos - basePos;
  float tcLen = length(rawToCam);
  vec3 toCam = (uIsParallel > 0.5 || tcLen < 1e-4) ? -uCamForward : (rawToCam / tcLen);

  vec3 axisRight;
  vec3 axisUp;
  if (isUpright) {
    axisUp = vec3(0.0, 1.0, 0.0);
    vec3 rRaw = cross(uCamForward, axisUp);
    axisRight = length(rRaw) > 1e-4 ? normalize(rRaw) : uCamRight;
  } else {
    axisRight = uCamRight;
    axisUp = uCamUp;
  }

  float cs = cos(spin);
  float sn = sin(spin);
  vec2 rotCorner = vec2(
    aQuadCorner.x * cs - aQuadCorner.y * sn,
    aQuadCorner.x * sn + aQuadCorner.y * cs
  );

  // Shift quad center along -viewDir (toward camera) by depthBias to avoid Z-clipping chest sparks
  vec3 worldPos = basePos + toCam * depthBias + (axisRight * rotCorner.x + axisUp * rotCorner.y) * scale;
  gl_Position = uViewProj * vec4(worldPos, 1.0);

  vLocalPos = aQuadCorner * 2.0;
  vAtlasUv = aUvRect.xy + vec2(aQuadCorner.x + 0.5, 0.5 - aQuadCorner.y) * aUvRect.zw;
  vWorldPos = worldPos;
  vColorAlpha = aColorAlpha;
  vFlagsGlow = vec2(aSpinBiasFlags.z, aSpinBiasFlags.w);
  vAxisRight = axisRight;
  vAxisUp = axisUp;
  vToCam = toCam;
}`,Fo=`
uniform sampler2D uSpriteAtlas;
uniform float uHasAtlas;
uniform vec3 uCamPos;
uniform vec3 uSunDir;
uniform float uTimeOfDay;
uniform float uFogDensity;
uniform int uStyle;
uniform int uShadeStyle;

${Ne}
${Ue}

in vec2 vLocalPos;
in vec2 vAtlasUv;
in vec3 vWorldPos;
in vec4 vColorAlpha;
flat in vec2 vFlagsGlow;
flat in vec3 vAxisRight;
flat in vec3 vAxisUp;
flat in vec3 vToCam;

layout(location = 0) out vec4 outColor;
layout(location = 1) out vec4 outAux;

vec3 srgbToLin(vec3 c) {
  return mix(pow((c + 0.055) / 1.055, vec3(2.4)), c / 12.92, lessThanEqual(c, vec3(0.04045)));
}

vec3 linToSrgb(vec3 c) {
  c = clamp(c, 0.0, 1.0);
  return mix(1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, c * 12.92, lessThanEqual(c, vec3(0.0031308)));
}

float sminQuad(float a, float b, float k) {
  float h = clamp(0.5 + 0.5 * (b - a) / max(k, 1e-4), 0.0, 1.0);
  return mix(b, a, h) - k * h * (1.0 - h);
}

// Evaluates atlas sample OR one of 5 procedural analytic SDF shapes (orb, spark, slash, leaf, smoke).
// Returns vec4(albedoSrgbMul, shapeAlpha) and writes billboard-space surface normal to outLocalN.
vec4 evalBillboardShape(int shapeId, vec2 p, bool solidPass, out vec3 outLocalN) {
  outLocalN = vec3(0.0, 0.0, 1.0);

  if (shapeId == 0 && uHasAtlas > 0.5) {
    vec4 tex = texture(uSpriteAtlas, vAtlasUv);
    outLocalN = normalize(vec3(p * 0.25, 1.0));
    return tex;
  }

  float pxW = max(max(fwidth(p.x), fwidth(p.y)), 0.015);

  if (shapeId == 2) {
    // 2: spark - crisp 4-point anisotropic hit spark / star glint
    vec2 ap = abs(p);
    float dH = length(vec2(ap.x * 0.98, ap.y * 5.2));
    float dV = length(vec2(ap.x * 5.2, ap.y * 0.98));
    float dDiag = length(vec2((ap.x + ap.y) * 1.45, abs(ap.x - ap.y) * 2.8));
    float d = min(min(dH, dV), min(dDiag * 1.15, length(p) * 1.75)) - 0.88;
    float a = solidPass
      ? smoothstep(pxW, -pxW, d)
      : clamp(smoothstep(0.16 + pxW, -0.22, d) + exp(-dot(p, p) * 7.0) * 0.65, 0.0, 1.0) * smoothstep(1.02, 0.82, max(ap.x, ap.y));
    float coreHot = exp(-dot(p, p) * 8.5);
    vec3 colMul = mix(vec3(1.0), vec3(1.45, 1.40, 1.32), coreHot * 0.6);
    outLocalN = normalize(vec3(p * 0.4, 1.0));
    return vec4(colMul, a);
  }

  if (shapeId == 3) {
    // 3: slash - dynamic crescent blade arc with razor leading edge
    float dOuter = length(p - vec2(0.0, -0.18)) - 0.86;
    float dInner = length(p - vec2(0.0, -0.44)) - 0.78;
    float dCrescent = max(dOuter, -dInner);
    float tipFade = smoothstep(-0.34, 0.08, p.y);
    float a = solidPass
      ? smoothstep(pxW, -pxW, dCrescent) * step(-0.22, p.y)
      : smoothstep(0.06 + pxW, -0.05 - pxW, dCrescent) * tipFade;
    float edgeHighlight = smoothstep(-0.14, 0.02, dOuter) * (1.0 - smoothstep(0.0, 0.06, dOuter));
    vec3 colMul = mix(vec3(0.95), vec3(1.38, 1.36, 1.32), edgeHighlight);
    outLocalN = normalize(vec3(p.x * 0.5, 0.35, 0.85));
    return vec4(colMul, a);
  }

  if (shapeId == 4) {
    // 4: leaf - curved pointed organic leaf / petal with midrib shading
    vec2 q = vec2((p.x + 0.14 * p.y * p.y) * 1.08, p.y * 1.12);
    float rLeaf = 1.04;
    float off = 0.62;
    float dLeaf = max(length(q - vec2(off, 0.0)) - rLeaf, length(q + vec2(off, 0.0)) - rLeaf);
    float a = smoothstep(pxW, -pxW, dLeaf);
    float vein = smoothstep(0.08, 0.0, abs(q.x)) * 0.14;
    float fold = clamp(q.x * 0.85, -0.5, 0.5);
    outLocalN = normalize(vec3(fold, 0.25 - q.y * 0.2, 0.92));
    return vec4(vec3(1.0 + vein - abs(q.x) * 0.16), a);
  }

  if (shapeId == 5) {
    // 5: smoke - soft 3-lobe volumetric puff cloud
    float d0 = length(p - vec2(0.0, 0.08)) - 0.54;
    float d1 = length(p - vec2(-0.34, -0.10)) - 0.40;
    float d2 = length(p - vec2(0.34, -0.08)) - 0.38;
    float d = sminQuad(d0, sminQuad(d1, d2, 0.22), 0.22);
    float a = solidPass
      ? smoothstep(pxW, -pxW, d)
      : smoothstep(0.24 + pxW, -0.30, d) * smoothstep(1.0, 0.72, length(p));
    float puffShade = clamp(0.84 + p.y * 0.24 - max(0.0, d) * 0.25, 0.68, 1.12);
    outLocalN = normalize(vec3(p.x * 0.65, p.y * 0.65 + 0.2, sqrt(max(0.15, 1.0 - dot(p, p) * 0.5))));
    return vec4(vec3(puffShade), a);
  }

  // 1: orb (and atlas fallback when no sprite atlas is bound)
  float r = length(p);
  float a = solidPass
    ? smoothstep(0.88 + pxW, 0.88 - pxW, r)
    : clamp(pow(clamp(1.0 - r, 0.0, 1.0), 1.65) + exp(-r * r * 6.0) * 0.55, 0.0, 1.0);
  float core = exp(-r * r * 5.2);
  vec3 colMul = solidPass ? vec3(1.0) : mix(vec3(1.0), vec3(1.35, 1.32, 1.25), core * 0.55);
  outLocalN = normalize(vec3(p * 0.85, sqrt(max(0.08, 1.0 - dot(p, p) * 0.72))));
  return vec4(colMul, a);
}

vec3 shadeBillboardLit(vec3 baseLin, vec3 worldN, vec3 viewDirW) {
  if (uShadeStyle == 2) return baseLin;
  float sunsetW = max(0.0, 1.0 - abs(uTimeOfDay - 0.5) * 2.4);
  float nightW = max(0.0, (uTimeOfDay - 0.48) / 0.52);
  bool arcade = (uStyle == 0 || uStyle == 3);
  bool miniDay = (uStyle == 4);

  vec3 shMul = miniDay
    ? mix(mix(vec3(0.74, 0.77, 0.83), vec3(0.62, 0.58, 0.72), sunsetW), vec3(0.24, 0.28, 0.42), nightW)
    : arcade
      ? mix(mix(vec3(0.50, 0.60, 0.84), vec3(0.44, 0.40, 0.68), sunsetW), vec3(0.18, 0.24, 0.44), nightW)
      : mix(mix(vec3(0.62, 0.69, 0.84), vec3(0.52, 0.48, 0.70), sunsetW), vec3(0.20, 0.25, 0.42), nightW);
  vec3 midMul = miniDay
    ? mix(mix(vec3(0.95, 0.95, 0.94), vec3(1.00, 0.88, 0.80), sunsetW), vec3(0.40, 0.46, 0.62), nightW)
    : mix(mix(vec3(0.98, 0.98, 1.02), vec3(1.02, 0.86, 0.78), sunsetW), vec3(0.36, 0.44, 0.64), nightW);
  vec3 litMul = miniDay
    ? mix(mix(vec3(1.08, 1.06, 1.01), vec3(1.18, 1.00, 0.82), sunsetW), vec3(0.56, 0.64, 0.84), nightW)
    : arcade
      ? mix(mix(vec3(1.18, 1.13, 1.02), vec3(1.32, 1.04, 0.78), sunsetW), vec3(0.60, 0.70, 0.94), nightW)
      : mix(mix(vec3(1.13, 1.10, 1.02), vec3(1.26, 1.02, 0.80), sunsetW), vec3(0.56, 0.66, 0.88), nightW);

  float sunVis = sampleShadowPcf(vWorldPos, worldN);
  float ndotl = dot(worldN, uSunDir);
  float litVal = mix(min(ndotl, -0.25), ndotl, sunVis);

  vec3 tint;
  if (miniDay) {
    tint = mix(shMul, litMul, smoothstep(-0.62, 0.88, litVal));
  } else if (uShadeStyle == 0) {
    float bw = arcade ? 0.08 : 0.16;
    float tSh = smoothstep(-0.12 - bw, -0.12 + bw, litVal);
    float tLit = smoothstep(0.34 - bw, 0.34 + bw, litVal);
    tint = mix(mix(shMul, midMul, tSh), litMul, tLit);
  } else {
    tint = mix(shMul, litMul, smoothstep(-0.72, 0.95, litVal));
  }

  float hemi = worldN.y * 0.5 + 0.5;
  vec3 skyBounce = miniDay
    ? mix(vec3(1.02, 0.99, 0.94), vec3(0.98, 1.00, 1.03), hemi)
    : mix(vec3(1.03, 0.96, 0.88), vec3(0.96, 1.01, 1.06), hemi);
  tint *= mix(vec3(1.0), skyBounce, miniDay ? 0.25 : 0.35);

  vec3 shaded = baseLin * srgbToLin(clamp(tint, 0.0, 2.2));
  shaded += evalTiledLights(vWorldPos, worldN, viewDirW, 0.72, 0.0, baseLin);
  return shaded;
}

vec3 applyBillboardFog(vec3 srgbCol, float glowAmt) {
  if (uFogDensity <= 0.001) return srgbCol;
  bool arcade = (uStyle == 0 || uStyle == 3);
  bool miniDay = (uStyle == 4);
  float sunsetW = max(0.0, 1.0 - abs(uTimeOfDay - 0.5) * 2.4);
  float nightW = max(0.0, (uTimeOfDay - 0.48) / 0.52);
  vec3 dayHor = miniDay ? vec3(0.89, 0.89, 0.88) : (arcade ? vec3(0.66, 0.86, 0.99) : vec3(0.76, 0.89, 0.98));
  vec3 horCol = mix(mix(dayHor, vec3(0.99, 0.56, 0.34), sunsetW), vec3(0.08, 0.13, 0.26), nightW);
  float worldDist = length(vWorldPos - uCamPos);
  float fogStart = arcade || miniDay ? 115.0 : 45.0;
  float fogT = clamp(
    1.0 - exp(-pow(max(0.0, worldDist - fogStart) * (arcade ? 0.0040 : 0.0046) * uFogDensity, 1.6)),
    0.0,
    0.92
  );
  return mix(srgbCol, horCol, fogT * (1.0 - clamp(glowAmt, 0.0, 1.0) * 0.75));
}
`,oc=`#version 300 es
precision highp float;

${Fo}

void main() {
  int flags = int(vFlagsGlow.x + 0.5);
  int shapeId = flags & 7;
  bool isLit = ((flags >> 5) & 1) != 0;
  bool outlineOn = ((flags >> 6) & 1) != 0;
  float objIdNorm = float((flags >> 7) & 255) / 255.0;
  float hitFlash = float((flags >> 15) & 255) / 255.0;
  float glowGain = vFlagsGlow.y;

  vec3 localN;
  vec4 shapeSample = evalBillboardShape(shapeId, vLocalPos, true, localN);
  float a = clamp(shapeSample.a * vColorAlpha.a, 0.0, 1.0);
  if (a < 0.5) discard;

  vec3 rawSrgb = clamp(shapeSample.rgb * vColorAlpha.rgb, 0.0, 1.0);
  vec3 finalSrgb;
  if (isLit) {
    vec3 worldN = normalize(vAxisRight * localN.x + vAxisUp * localN.y + vToCam * localN.z);
    vec3 shadedLin = shadeBillboardLit(srgbToLin(rawSrgb), worldN, vToCam);
    finalSrgb = linToSrgb(shadedLin);
  } else {
    finalSrgb = rawSrgb;
  }

  finalSrgb = applyBillboardFog(finalSrgb, glowGain);
  if (hitFlash > 0.002) {
    finalSrgb = mix(finalSrgb, vec3(1.0), hitFlash);
  }

  outColor = vec4(finalSrgb, 1.0);
  outAux = vec4(outlineOn ? objIdNorm : 0.0, glowGain > 0.001 ? clamp(glowGain, 0.0, 1.0) : 0.0, 0.0, 1.0);
}`,ac=`#version 300 es
precision highp float;

${Fo}

void main() {
  int flags = int(vFlagsGlow.x + 0.5);
  int shapeId = flags & 7;
  bool isAdditive = ((flags >> 4) & 1) != 0;
  bool isLit = ((flags >> 5) & 1) != 0;
  float hitFlash = float((flags >> 15) & 255) / 255.0;
  float glowGain = vFlagsGlow.y;
  bool isGlow = glowGain > 0.001;

  vec3 localN;
  vec4 shapeSample = evalBillboardShape(shapeId, vLocalPos, false, localN);
  float a = clamp(shapeSample.a * vColorAlpha.a, 0.0, 1.0);
  if (a < 0.004) discard;

  vec3 rawSrgb = clamp(shapeSample.rgb * vColorAlpha.rgb, 0.0, 1.5);
  vec3 finalSrgb;
  if (isLit) {
    vec3 worldN = normalize(vAxisRight * localN.x + vAxisUp * localN.y + vToCam * localN.z);
    vec3 shadedLin = shadeBillboardLit(srgbToLin(clamp(rawSrgb, 0.0, 1.0)), worldN, vToCam);
    finalSrgb = linToSrgb(shadedLin);
  } else {
    finalSrgb = clamp(rawSrgb, 0.0, 1.0);
  }

  if (!isAdditive) {
    finalSrgb = applyBillboardFog(finalSrgb, glowGain);
  }
  if (hitFlash > 0.002) {
    finalSrgb = mix(finalSrgb, vec3(1.0), hitFlash);
  }

  // Batches premultiplied alpha (a) AND pure additive (0.0) in 1 draw call via ONE / ONE_MINUS_SRC_ALPHA.
  // outAux.a = 0.0 preserves JFA object IDs underneath while additively injecting glow into outAux.g!
  outColor = vec4(finalSrgb * a, isAdditive ? 0.0 : a);
  outAux = vec4(0.0, isGlow ? clamp(glowGain * a, 0.0, 1.0) : 0.0, 0.0, 0.0);
}`;function Co(n,t,i,e){let s=n.createShader(t);if(!s)throw new Error(`${e}: failed to allocate WebGLShader.`);if(n.shaderSource(s,i),n.compileShader(s),!n.getShaderParameter(s,n.COMPILE_STATUS)){let o=n.getShaderInfoLog(s)??"unknown error";throw n.deleteShader(s),new Error(`${e} shader compile error: ${o}`)}return s}function Po(n,t,i,e){let s=Co(n,n.VERTEX_SHADER,t,`${e} VS`),o=Co(n,n.FRAGMENT_SHADER,i,`${e} FS`),a=n.createProgram();if(!a)throw n.deleteShader(s),n.deleteShader(o),new Error(`${e}: failed to allocate WebGLProgram.`);if(n.attachShader(a,s),n.attachShader(a,o),n.linkProgram(a),n.detachShader(a,s),n.detachShader(a,o),n.deleteShader(s),n.deleteShader(o),!n.getProgramParameter(a,n.LINK_STATUS)){let l=n.getProgramInfoLog(a)??"unknown error";throw n.deleteProgram(a),new Error(`${e} program link error: ${l}`)}let r={},c=n.getProgramParameter(a,n.ACTIVE_UNIFORMS);for(let l=0;l<c;l++){let h=n.getActiveUniform(a,l);h&&(r[h.name.replace(/\[0\]$/,"")]=n.getUniformLocation(a,h.name))}return{program:a,u:r}}function rc(n){if(n.camRight&&n.camUp&&n.camForward)return{right:n.camRight,up:n.camUp,forward:n.camForward};if(n.invViewProj){let t=n.invViewProj,i=Xt(t,[0,0,-1]),e=Xt(t,[0,0,1]),s=Xt(t,[-1,0,0]),o=Xt(t,[1,0,0]),a=Xt(t,[0,-1,0]),r=Xt(t,[0,1,0]);return{right:n.camRight??_t(ge(o,s)),up:n.camUp??_t(ge(r,a)),forward:n.camForward??_t(ge(e,i))}}return{right:n.camRight??[1,0,0],up:n.camUp??[0,1,0],forward:n.camForward??[0,0,-1]}}var us=class{solidProg=null;fxProg=null;vao=null;quadVbo=null;quadEbo=null;instanceVbo=null;instanceCapacity=256;instanceBuf=new Float32Array(256*ai);vboCapacityBytes=256*cn;spriteAtlasTex=null;dummyAtlasTex=null;dummyShadowTex=null;dummyLightTileTex=null;dummyLightDataTex=null;identityMat4=new Float32Array([1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]);get vramBytes(){return this.instanceVbo?this.vboCapacityBytes+Eo.byteLength+Ao.byteLength:0}setSpriteAtlas(t){this.spriteAtlasTex=t}ensureGeometry(t){if(this.vao&&this.instanceVbo)return;let i=t.createVertexArray(),e=t.createBuffer(),s=t.createBuffer(),o=t.createBuffer();if(!i||!e||!s||!o)throw i&&t.deleteVertexArray(i),e&&t.deleteBuffer(e),s&&t.deleteBuffer(s),o&&t.deleteBuffer(o),new Error("GpuBillboardPass: failed to allocate VAO/VBO buffers.");t.bindVertexArray(i),t.bindBuffer(t.ARRAY_BUFFER,e),t.bufferData(t.ARRAY_BUFFER,Eo,t.STATIC_DRAW),t.enableVertexAttribArray(0),t.vertexAttribPointer(0,2,t.FLOAT,!1,8,0),t.vertexAttribDivisor(0,0),t.bindBuffer(t.ELEMENT_ARRAY_BUFFER,s),t.bufferData(t.ELEMENT_ARRAY_BUFFER,Ao,t.STATIC_DRAW),t.bindBuffer(t.ARRAY_BUFFER,o),t.bufferData(t.ARRAY_BUFFER,this.vboCapacityBytes,t.DYNAMIC_DRAW);for(let a=0;a<4;a++)t.enableVertexAttribArray(1+a),t.vertexAttribPointer(1+a,4,t.FLOAT,!1,cn,a*16),t.vertexAttribDivisor(1+a,1);t.bindVertexArray(null),this.vao=i,this.quadVbo=e,this.quadEbo=s,this.instanceVbo=o}ensureCapacity(t){let i=Math.min(ln,t);if(i<=this.instanceCapacity)return;let e=this.instanceCapacity;for(;e<i;)e=Math.min(ln,e*2);this.instanceCapacity=e,this.instanceBuf=new Float32Array(e*ai),this.vboCapacityBytes=e*cn}ensureProgram(t,i){if(i){if(this.solidProg)return this.solidProg;let s=Po(t,Ro,oc,"GpuBillboardPass/Solid");return this.bindSamplersOnce(t,s),this.solidProg=s,s}if(this.fxProg)return this.fxProg;let e=Po(t,Ro,ac,"GpuBillboardPass/Fx");return this.bindSamplersOnce(t,e),this.fxProg=e,e}bindSamplersOnce(t,i){t.useProgram(i.program),t.uniform1i(i.u.uSpriteAtlas,0),t.uniform1i(i.u.uShadowMap,5),t.uniform1i(i.u.uLightTileTex,6),t.uniform1i(i.u.uLightDataTex,7),t.useProgram(null)}ensureDummies(t){if(!(this.dummyAtlasTex&&this.dummyShadowTex&&this.dummyLightTileTex&&this.dummyLightDataTex)){if(t.pixelStorei(t.UNPACK_ALIGNMENT,1),!this.dummyAtlasTex){let i=t.createTexture();t.bindTexture(t.TEXTURE_2D,i),t.texImage2D(t.TEXTURE_2D,0,t.RGBA8,1,1,0,t.RGBA,t.UNSIGNED_BYTE,new Uint8Array([255,255,255,255])),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_MIN_FILTER,t.LINEAR),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_MAG_FILTER,t.LINEAR),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_WRAP_S,t.CLAMP_TO_EDGE),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_WRAP_T,t.CLAMP_TO_EDGE),this.dummyAtlasTex=i}if(!this.dummyShadowTex){let i=t.createTexture();t.bindTexture(t.TEXTURE_2D,i),t.texImage2D(t.TEXTURE_2D,0,t.DEPTH_COMPONENT16,1,1,0,t.DEPTH_COMPONENT,t.UNSIGNED_SHORT,new Uint16Array([65535])),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_MIN_FILTER,t.LINEAR),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_MAG_FILTER,t.LINEAR),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_WRAP_S,t.CLAMP_TO_EDGE),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_WRAP_T,t.CLAMP_TO_EDGE),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_COMPARE_MODE,t.COMPARE_REF_TO_TEXTURE),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_COMPARE_FUNC,t.LEQUAL),this.dummyShadowTex=i}if(!this.dummyLightTileTex){let i=t.createTexture();t.bindTexture(t.TEXTURE_2D,i),t.texImage2D(t.TEXTURE_2D,0,t.RGBA16UI,1,1,0,t.RGBA_INTEGER,t.UNSIGNED_SHORT,new Uint16Array([65535,65535,65535,65535])),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_MIN_FILTER,t.NEAREST),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_MAG_FILTER,t.NEAREST),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_WRAP_S,t.CLAMP_TO_EDGE),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_WRAP_T,t.CLAMP_TO_EDGE),this.dummyLightTileTex=i}if(!this.dummyLightDataTex){let i=t.createTexture();t.bindTexture(t.TEXTURE_2D,i),t.texImage2D(t.TEXTURE_2D,0,t.RGBA32F,1,3,0,t.RGBA,t.FLOAT,new Float32Array(12)),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_MIN_FILTER,t.NEAREST),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_MAG_FILTER,t.NEAREST),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_WRAP_S,t.CLAMP_TO_EDGE),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_WRAP_T,t.CLAMP_TO_EDGE),this.dummyLightDataTex=i}}}bindSharedUniforms(t,i,e){let s=rc(e);t.useProgram(i.program),t.uniformMatrix4fv(i.u.uViewProj,!1,e.viewProj),t.uniform3f(i.u.uCamPos,e.camPos[0],e.camPos[1],e.camPos[2]),t.uniform3f(i.u.uCamRight,s.right[0],s.right[1],s.right[2]),t.uniform3f(i.u.uCamUp,s.up[0],s.up[1],s.up[2]),t.uniform3f(i.u.uCamForward,s.forward[0],s.forward[1],s.forward[2]),t.uniform1f(i.u.uIsParallel,e.isParallel?1:0),t.uniform3f(i.u.uSunDir,e.sunDir[0],e.sunDir[1],e.sunDir[2]),t.uniform1f(i.u.uTimeOfDay,e.timeOfDay),t.uniform1f(i.u.uFogDensity,e.fogDensity),t.uniform1i(i.u.uStyle,e.style),t.uniform1i(i.u.uShadeStyle,e.shadeStyle),t.uniform1f(i.u.uHasAtlas,this.spriteAtlasTex?1:0),t.activeTexture(t.TEXTURE0),t.bindTexture(t.TEXTURE_2D,this.spriteAtlasTex??this.dummyAtlasTex);let o=e.shadowMap;!!(e.shadowEnabled&&o&&o.mapSize>0)&&o?(o.bind(t,5),t.uniformMatrix4fv(i.u.uLightViewProj,!1,o.lightViewProj),t.uniform4f(i.u.uShadowParams,1,e.shadowStrength??.55,o.texelWorldSize*(e.shadowBias??1.5),1/o.mapSize)):(t.activeTexture(t.TEXTURE5),t.bindTexture(t.TEXTURE_2D,this.dummyShadowTex),t.uniformMatrix4fv(i.u.uLightViewProj,!1,this.identityMat4),t.uniform4f(i.u.uShadowParams,0,0,0,0));let r=e.lightGrid;r&&r.activeCount>0?(r.bind(t,6,7),t.uniform1i(i.u.uTiledLightCount,r.activeCount)):(t.activeTexture(t.TEXTURE6),t.bindTexture(t.TEXTURE_2D,this.dummyLightTileTex),t.activeTexture(t.TEXTURE7),t.bindTexture(t.TEXTURE_2D,this.dummyLightDataTex),t.uniform1i(i.u.uTiledLightCount,0))}streamAndDraw(t,i){t.bindVertexArray(this.vao),t.bindBuffer(t.ARRAY_BUFFER,this.instanceVbo),t.bufferData(t.ARRAY_BUFFER,this.vboCapacityBytes,t.DYNAMIC_DRAW),t.bufferSubData(t.ARRAY_BUFFER,0,this.instanceBuf.subarray(0,i*ai)),t.drawElementsInstanced(t.TRIANGLES,6,t.UNSIGNED_SHORT,0,i),t.bindVertexArray(null)}renderSolid(t,i,e){if(i.length===0)return 0;let s=0;for(let r=0;r<i.length;r++)i[r].solid&&s++;if(s===0)return 0;this.ensureCapacity(s);let o=Do(i,!0,this.instanceBuf,e.objIdBase??180);if(o===0)return 0;this.ensureGeometry(t),this.ensureDummies(t);let a=this.ensureProgram(t,!0);return t.enable(t.DEPTH_TEST),t.depthFunc(t.LEQUAL),t.depthMask(!0),t.disable(t.CULL_FACE),t.disable(t.BLEND),this.bindSharedUniforms(t,a,e),this.streamAndDraw(t,o),1}renderFx(t,i,e){if(i.length===0)return 0;let s=0;for(let r=0;r<i.length;r++)i[r].solid||s++;if(s===0)return 0;this.ensureCapacity(s);let o=Do(i,!1,this.instanceBuf,e.objIdBase??180);if(o===0)return 0;this.ensureGeometry(t),this.ensureDummies(t);let a=this.ensureProgram(t,!1);return t.enable(t.DEPTH_TEST),t.depthFunc(t.LEQUAL),t.depthMask(!1),t.disable(t.CULL_FACE),t.enable(t.BLEND),t.blendFuncSeparate(t.ONE,t.ONE_MINUS_SRC_ALPHA,t.ONE,t.ONE_MINUS_SRC_ALPHA),this.bindSharedUniforms(t,a,e),this.streamAndDraw(t,o),t.depthMask(!0),1}onContextRestored(t){this.solidProg=null,this.fxProg=null,this.vao=null,this.quadVbo=null,this.quadEbo=null,this.instanceVbo=null,this.dummyAtlasTex=null,this.dummyShadowTex=null,this.dummyLightTileTex=null,this.dummyLightDataTex=null}dispose(t){this.solidProg&&t.deleteProgram(this.solidProg.program),this.fxProg&&t.deleteProgram(this.fxProg.program),this.vao&&t.deleteVertexArray(this.vao),this.quadVbo&&t.deleteBuffer(this.quadVbo),this.quadEbo&&t.deleteBuffer(this.quadEbo),this.instanceVbo&&t.deleteBuffer(this.instanceVbo),this.dummyAtlasTex&&t.deleteTexture(this.dummyAtlasTex),this.dummyShadowTex&&t.deleteTexture(this.dummyShadowTex),this.dummyLightTileTex&&t.deleteTexture(this.dummyLightTileTex),this.dummyLightDataTex&&t.deleteTexture(this.dummyLightDataTex),this.solidProg=null,this.fxProg=null,this.vao=null,this.quadVbo=null,this.quadEbo=null,this.instanceVbo=null,this.spriteAtlasTex=null,this.dummyAtlasTex=null,this.dummyShadowTex=null,this.dummyLightTileTex=null,this.dummyLightDataTex=null}};function Kt(n,t,i){return n<t?t:n>i?i:n}var ds=class{minX=0;minZ=0;minY=0;maxY=0;cellSize=8;invCell=.125;cols=0;rows=0;start=new Uint32Array(0);items=new Uint32Array(0);movers=new Uint32Array(0);moverCount=0;maxBoundR=0;revision=-1;cursor=new Uint32Array(0);rebuild(t,i,e=8){let s=t.length,o=0,a=0,r=1/0,c=-1/0,l=1/0,h=-1/0,f=1/0,d=-1/0,m=0;for(let A=0;A<s;A++){let C=t[A];if(C.static===!0&&!C.parentId){o++;let P=C.pos[0],L=C.pos[1],B=C.pos[2];P<r&&(r=P),P>c&&(c=P),L<l&&(l=L),L>h&&(h=L),B<f&&(f=B),B>d&&(d=B);let _=i(C);_>m&&(m=_)}else a++}if(this.movers.length<a){let A=Math.max(16,this.movers.length);for(;A<a;)A*=2;this.movers=new Uint32Array(A)}if(this.moverCount=a,o===0){for(let A=0;A<s;A++)this.movers[A]=A;this.minX=0,this.minZ=0,this.minY=0,this.maxY=0,this.cellSize=Math.max(.001,e),this.invCell=1/this.cellSize,this.cols=0,this.rows=0,this.maxBoundR=0,this.start.length!==0&&(this.start=new Uint32Array(0)),this.items.length!==0&&(this.items=new Uint32Array(0));return}let x=Math.max(.001,e),p=Math.max(0,c-r),v=Math.max(0,d-f),u=Math.max(1,Math.floor(p/x)+1),M=Math.max(1,Math.floor(v/x)+1);for(;(u>1024||M>1024||u*M>1048576)&&x<1e12;)x*=2,u=Math.max(1,Math.floor(p/x)+1),M=Math.max(1,Math.floor(v/x)+1);u=Kt(u,1,1024),M=Kt(M,1,1024);let T=1/x,w=u*M,y=u-1,g=M-1;this.start.length!==w+1?this.start=new Uint32Array(w+1):this.start.fill(0),this.items.length!==o&&(this.items=new Uint32Array(o)),this.cursor.length<w&&(this.cursor=new Uint32Array(w));let b=this.start,S=this.items,E=this.movers,D=this.cursor,R=0;for(let A=0;A<s;A++){let C=t[A];if(C.static===!0&&!C.parentId){let P=Kt(Math.floor((C.pos[0]-r)*T),0,y),L=Kt(Math.floor((C.pos[2]-f)*T),0,g);b[L*u+P+1]++}else E[R++]=A}for(let A=1;A<=w;A++)b[A]+=b[A-1];for(let A=0;A<w;A++)D[A]=b[A];for(let A=0;A<s;A++){let C=t[A];if(C.static===!0&&!C.parentId){let P=Kt(Math.floor((C.pos[0]-r)*T),0,y),B=Kt(Math.floor((C.pos[2]-f)*T),0,g)*u+P;S[D[B]++]=A}}this.minX=r,this.minZ=f,this.minY=l,this.maxY=h,this.cellSize=x,this.invCell=T,this.cols=u,this.rows=M,this.maxBoundR=m}queryAabb(t,i,e,s,o){let a=0,r=o.length;if(this.cols>0&&this.rows>0&&this.items.length>0&&t<=e&&i<=s){let h=Math.floor((t-this.minX)*this.invCell),f=Math.floor((e-this.minX)*this.invCell),d=Math.floor((i-this.minZ)*this.invCell),m=Math.floor((s-this.minZ)*this.invCell);if(f>=0&&h<this.cols&&m>=0&&d<this.rows){h<0&&(h=0),f>=this.cols&&(f=this.cols-1),d<0&&(d=0),m>=this.rows&&(m=this.rows-1);let x=this.cols,p=this.start,v=this.items;for(let u=d;u<=m;u++){let M=u*x,T=p[M+h],w=p[M+f+1];for(let y=T;y<w&&a<r;y++)o[a++]=v[y]}}}let c=this.movers,l=this.moverCount;for(let h=0;h<l&&a<r;h++)o[a++]=c[h];return a}},Ye=class{minX=0;minZ=0;cellSize=4;invCell=.25;cols=0;rows=0;start=new Uint32Array(0);items=new Uint32Array(0);seenStamp=new Uint32Array(0);stamp=0;cursor=new Uint32Array(0);rebuild(t,i,e,s,o,a=4){if(o<=0){this.minX=0,this.minZ=0,this.cellSize=Math.max(.001,a),this.invCell=1/this.cellSize,this.cols=0,this.rows=0,this.start.length!==0&&(this.start=new Uint32Array(0)),this.items.length!==0&&(this.items=new Uint32Array(0));return}let r=1/0,c=-1/0,l=1/0,h=-1/0,f=0;for(let E=0;E<o;E++){let D=t[E],R=e[E],A=i[E],C=s[E];D>R||A>C||Number.isNaN(D)||Number.isNaN(A)||(f++,D<r&&(r=D),R>c&&(c=R),A<l&&(l=A),C>h&&(h=C))}if(f===0){this.minX=0,this.minZ=0,this.cellSize=Math.max(.001,a),this.invCell=1/this.cellSize,this.cols=0,this.rows=0,this.start.length!==0&&(this.start=new Uint32Array(0)),this.items.length!==0&&(this.items=new Uint32Array(0));return}let d=Math.max(.001,a),m=Math.max(0,c-r),x=Math.max(0,h-l),p=Math.max(1,Math.floor(m/d)+1),v=Math.max(1,Math.floor(x/d)+1);for(;(p>1024||v>1024||p*v>1048576)&&d<1e12;)d*=2,p=Math.max(1,Math.floor(m/d)+1),v=Math.max(1,Math.floor(x/d)+1);p=Kt(p,1,1024),v=Kt(v,1,1024);let u=1/d,M=p*v,T=p-1,w=v-1;if(this.seenStamp.length<o){let E=Math.max(32,this.seenStamp.length);for(;E<o;)E*=2;this.seenStamp=new Uint32Array(E),this.stamp=0}this.start.length!==M+1?this.start=new Uint32Array(M+1):this.start.fill(0),this.cursor.length<M&&(this.cursor=new Uint32Array(M));let y=this.start,g=this.cursor;for(let E=0;E<o;E++){let D=t[E],R=e[E],A=i[E],C=s[E];if(D>R||A>C||Number.isNaN(D)||Number.isNaN(A))continue;let P=Kt(Math.floor((D-r)*u),0,T),L=Kt(Math.floor((R-r)*u),0,T),B=Kt(Math.floor((A-l)*u),0,w),_=Kt(Math.floor((C-l)*u),0,w);for(let I=B;I<=_;I++){let U=I*p+1;for(let V=P;V<=L;V++)y[U+V]++}}for(let E=1;E<=M;E++)y[E]+=y[E-1];let b=y[M];this.items.length!==b&&(this.items=new Uint32Array(b));for(let E=0;E<M;E++)g[E]=y[E];let S=this.items;for(let E=0;E<o;E++){let D=t[E],R=e[E],A=i[E],C=s[E];if(D>R||A>C||Number.isNaN(D)||Number.isNaN(A))continue;let P=Kt(Math.floor((D-r)*u),0,T),L=Kt(Math.floor((R-r)*u),0,T),B=Kt(Math.floor((A-l)*u),0,w),_=Kt(Math.floor((C-l)*u),0,w);for(let I=B;I<=_;I++){let U=I*p;for(let V=P;V<=L;V++)S[g[U+V]++]=E}}this.minX=r,this.minZ=l,this.cellSize=d,this.invCell=u,this.cols=p,this.rows=v}nextStamp(){let t=this.stamp+1>>>0;return t===0&&(this.seenStamp.fill(0),t=1),this.stamp=t,t}forEachInAabb(t,i,e,s,o){if(this.cols===0||this.rows===0||this.items.length===0||t>e||i>s)return;let a=Math.floor((t-this.minX)*this.invCell),r=Math.floor((e-this.minX)*this.invCell),c=Math.floor((i-this.minZ)*this.invCell),l=Math.floor((s-this.minZ)*this.invCell);if(r<0||a>=this.cols||l<0||c>=this.rows)return;a<0&&(a=0),r>=this.cols&&(r=this.cols-1),c<0&&(c=0),l>=this.rows&&(l=this.rows-1);let h=this.nextStamp(),f=this.cols,d=this.start,m=this.items,x=this.seenStamp;for(let p=c;p<=l;p++){let v=p*f,u=d[v+a],M=d[v+r+1];for(let T=u;T<M;T++){let w=m[T];x[w]!==h&&(x[w]=h,o(w))}}}forEachAlongSegment(t,i,e,s,o,a,r){if(this.cols===0||this.rows===0||this.items.length===0)return;let c=o>0?o:0,l=a>0?a:0,h=this.minX,f=h+this.cols*this.cellSize,d=this.minZ,m=d+this.rows*this.cellSize,x=e-t,p=s-i,v=0,u=1,M=h-c,T=f+c;if(Math.abs(x)<1e-12){if(t<M||t>T)return}else{let Dt=1/x,gt=(M-t)*Dt,ft=(T-t)*Dt;if(gt>ft){let mt=gt;gt=ft,ft=mt}if(gt>v&&(v=gt),ft<u&&(u=ft),v>u)return}let w=d-l,y=m+l;if(Math.abs(p)<1e-12){if(i<w||i>y)return}else{let Dt=1/p,gt=(w-i)*Dt,ft=(y-i)*Dt;if(gt>ft){let mt=gt;gt=ft,ft=mt}if(gt>v&&(v=gt),ft<u&&(u=ft),v>u)return}let g=t+x*v,b=i+p*v,S=t+x*u,E=i+p*u,D=this.invCell,R=(g-h)*D,A=(b-d)*D,C=(S-h)*D,P=(E-d)*D,L=this.cols,B=this.rows,_=L-1,I=B-1,U=Math.floor(R),V=Math.floor(A),W=Math.floor(C),k=Math.floor(P),N=C-R,q=P-A,K=N>0?1:N<0?-1:0,nt=q>0?1:q<0?-1:0;U===L&&R<=L+1e-6&&K<=0&&(U=_),V===B&&A<=B+1e-6&&nt<=0&&(V=I),W===L&&C<=L+1e-6&&K>=0&&(W=_),k===B&&P<=B+1e-6&&nt>=0&&(k=I);let Y=c>0?Math.ceil(c*D+1e-6):0,O=l>0?Math.ceil(l*D+1e-6):0,at=K!==0?Math.abs(1/N):1/0,tt=nt!==0?Math.abs(1/q):1/0,et=K>0?(U+1-R)/N:K<0?(U-R)/N:1/0,ht=nt>0?(V+1-A)/q:nt<0?(V-A)/q:1/0,wt=this.nextStamp(),Rt=this.start,Ct=this.items,Et=this.seenStamp,St=Math.abs(W-U)+Math.abs(k-V)+2;for(let Dt=0;Dt<St;Dt++){if(Y===0&&O===0){if(U>=0&&U<L&&V>=0&&V<B){let gt=V*L+U,ft=Rt[gt],mt=Rt[gt+1];for(let J=ft;J<mt;J++){let $=Ct[J];if(Et[$]!==wt&&(Et[$]=wt,r($)===!0))return}}}else{let gt=U-Y<0?0:U-Y,ft=U+Y>_?_:U+Y,mt=V-O<0?0:V-O,J=V+O>I?I:V+O;if(gt<=ft&&mt<=J)for(let $=mt;$<=J;$++){let lt=$*L,ct=Rt[lt+gt],vt=Rt[lt+ft+1];for(let xt=ct;xt<vt;xt++){let Mt=Ct[xt];if(Et[Mt]!==wt&&(Et[Mt]=wt,r(Mt)===!0))return}}}if(U===W&&V===k)break;U!==W&&(V===k||et<=ht)?(U+=K,et+=at):(V+=nt,ht+=tt)}}};var Lo=[0,0,0,1],ko=[1,1,1],zo=10;function hn(n){return typeof n=="number"?Math.abs(n):Math.max(Math.abs(n[0]),Math.abs(n[1]),Math.abs(n[2]))}function un(n,t,i){let e=n.bend?Math.hypot(n.bend[0],n.bend[1]):0,s=Math.max(Math.abs(t.pivot[0]),Math.abs(t.w-t.pivot[0]))+e,o=Math.max(Math.abs(t.pivot[1]),Math.abs(t.l-t.pivot[1]))+e,a=Math.max(Math.abs(t.pivot[2]),Math.abs(t.h-t.pivot[2]));return Math.hypot(s,o,a)*t.voxelScale*i*1.12}function fs(n,t){let i=n*.1031%1;i<0&&(i+=1);let e=t*.103%1;e<0&&(e+=1);let s=i*(e+33.33)+e*(i+33.33);i+=s,e+=s;let o=(i+e)*i%1;return o<0&&(o+=1),o}function cc(n,t){let i=Math.floor(n),e=Math.floor(t),s=n-i,o=t-e,a=s*s*(3-2*s),r=o*o*(3-2*o),c=fs(i,e),l=fs(i+1,e),h=fs(i,e+1),f=fs(i+1,e+1);return c+(l-c)*a+(h-c)*r+(c-l-h+f)*a*r}function _i(n,t,i){if(!i.enabled)return 0;let e=i.scale,s=n*e+i.seed*17.31,o=t*e+i.seed*31.17,a=.54,r=1,c=0;for(let f=0;f<4;f++)c+=a*cc(s*r,o*r),r*=2.07,a*=.48;let l=c-.53;if(l<=0)return 0;let h=Math.pow(l/.47,1.32)*i.maxHeight;if(i.terraceSteps>0){let f=i.maxHeight/i.terraceSteps,d=Math.floor(h/f),m=h/f-d,x=Z((m-.76)/.24,0,1),p=(d+x*x*(3-2*x))*f;h=Math.max(Math.min(h,.55),p)}return h}function lc(n,t,i,e=.35){if(!i.enabled)return[0,1,0];let s=_i(n-e,t,i),o=_i(n+e,t,i),a=_i(n,t-e,i),r=_i(n,t+e,i);return _t([s-o,2*e,a-r])}function hc(n=7){return{version:1,seed:n,time:0,tick:0,style:"arcade-8bit",aaMode:"voxel-dda",samples:4,camera:{mode:"chase",pos:[0,26,42],target:[0,18,0],up:[0,1,0],fovDeg:52,orthoSize:28,near:.4,far:650},lighting:{sunAzimuthDeg:38,sunElevationDeg:54,timeOfDay:0,fogDensity:.35,shadeStyle:"toon-aa",outlineWidth:.85,selfShadow:!0},terrain:{enabled:!0,seed:n,maxHeight:16,scale:.0085,waveTime:0,terraceSteps:6},splitCompare:{enabled:!1,splitX:.5,leftMode:"legacy",rightMode:"voxel-dda"},debugOverlay:"none",entities:[],ribbons:[]}}function ms(n){if(n===null||typeof n!="object")return n;if(Array.isArray(n)){let e=new Array(n.length);for(let s=0;s<n.length;s++)e[s]=ms(n[s]);return e}let t=n,i={};for(let e of Object.keys(t))i[e]=ms(t[e]);return i}function uc(n,t,i){let e=t.split(".").filter(Boolean);if(e.length===0)return;let s=n;for(let o=0;o<e.length-1;o++){let a=e[o];(s[a]==null||typeof s[a]!="object")&&(s[a]={}),s=s[a]}s[e[e.length-1]]=i}var ps=class{doc;assets=new Map;entityIndex=new Map;indexedEntitiesRef=null;undoStack=[];redoStack=[];maxHistory=64;onAssetChangeListeners=[];onAssetRemoveListeners=[];scratchEntMat=new Float32Array(16);scratchA2lMat=new Float32Array(16);scratchRayV2w=new Float32Array(16);scratchRayW2v=new Float32Array(16);scratchLocalMats=[];scratchParentMats=[];scratchSockMats=[];scratchSockA2lMats=[];scratchTempMats=[];scratchScaleVecs=[];staticRevision=0;staticPointGrid=new ds;staticPointGridEntityCount=-1;staticPointGridEntitiesRef=null;staticPointGridCellSize=8;staticAabbGrid=new Ye;staticAabbMovers=new Uint32Array(0);staticAabbMoverCount=0;staticAabbRevision=-1;staticAabbEntityCount=-1;staticAabbEntitiesRef=null;staticAabbMinXs=new Float32Array(0);staticAabbMinZs=new Float32Array(0);staticAabbMaxXs=new Float32Array(0);staticAabbMaxZs=new Float32Array(0);staticAabbResult={grid:this.staticAabbGrid,movers:this.staticAabbMovers,moverCount:0};constructor(t){let i=hc(t?.seed??7),e={...i,...t,camera:{...i.camera,...t?.camera},lighting:{...i.lighting,...t?.lighting},terrain:{...i.terrain,...t?.terrain},splitCompare:{...i.splitCompare,...t?.splitCompare},wind:t?.wind?{...sn(),...t.wind}:void 0,weather:t?.weather?{...mo(),...t.weather}:void 0};t?.wind||delete e.wind,t?.weather||delete e.weather,this.doc=e;for(let s=0;s<=zo;s++)this.scratchLocalMats.push(new Float32Array(16)),this.scratchParentMats.push(new Float32Array(16)),this.scratchSockMats.push(new Float32Array(16)),this.scratchSockA2lMats.push(new Float32Array(16)),this.scratchTempMats.push(new Float32Array(16)),this.scratchScaleVecs.push([1,1,1]);this.rebuildEntityIndex()}rebuildEntityIndex(){this.entityIndex.clear();let t=this.doc.entities;for(let i=0;i<t.length;i++)this.entityIndex.set(t[i].id,i);this.indexedEntitiesRef=t}registerAsset(t){this.assets.set(t.id,t),this.staticRevision++;for(let i of this.onAssetChangeListeners)i(t.id)}unregisterAsset(t){let i=this.assets.delete(t);if(i){this.staticRevision++;for(let e of this.onAssetRemoveListeners)e(t)}return i}markStaticDirty(){this.staticRevision++}getStaticGrid(t){let i=this.doc.entities,e=t??this.staticPointGridCellSize;return(this.staticPointGrid.revision!==this.staticRevision||this.staticPointGridEntityCount!==i.length||this.staticPointGridEntitiesRef!==i||e!==this.staticPointGridCellSize)&&(this.staticPointGridCellSize=e,this.staticPointGrid.rebuild(i,s=>{let o=this.assets.get(s.assetId);return o?un(s,o,hn(s.scale)):0},e),this.staticPointGrid.revision=this.staticRevision,this.staticPointGridEntityCount=i.length,this.staticPointGridEntitiesRef=i),this.staticPointGrid}getStaticAabbGrid(){let t=this.doc.entities,i=t.length;if(this.staticAabbRevision!==this.staticRevision||this.staticAabbEntityCount!==i||this.staticAabbEntitiesRef!==t){if(this.staticAabbMinXs.length<i){let l=Math.max(32,this.staticAabbMinXs.length);for(;l<i;)l*=2;this.staticAabbMinXs=new Float32Array(l),this.staticAabbMinZs=new Float32Array(l),this.staticAabbMaxXs=new Float32Array(l),this.staticAabbMaxZs=new Float32Array(l)}if(this.staticAabbMovers.length<i){let l=Math.max(32,this.staticAabbMovers.length);for(;l<i;)l*=2;this.staticAabbMovers=new Uint32Array(l)}let e=this.staticAabbMinXs,s=this.staticAabbMinZs,o=this.staticAabbMaxXs,a=this.staticAabbMaxZs,r=this.staticAabbMovers,c=0;for(let l=0;l<i;l++){let h=t[l];if(h.static===!0&&!h.parentId){let f=this.assets.get(h.assetId);if(f){let d=un(h,f,hn(h.scale));e[l]=h.pos[0]-d,o[l]=h.pos[0]+d,s[l]=h.pos[2]-d,a[l]=h.pos[2]+d}else e[l]=1,o[l]=-1,s[l]=1,a[l]=-1}else e[l]=1,o[l]=-1,s[l]=1,a[l]=-1,r[c++]=l}this.staticAabbGrid.rebuild(e,s,o,a,i,4),this.staticAabbMoverCount=c,this.staticAabbRevision=this.staticRevision,this.staticAabbEntityCount=i,this.staticAabbEntitiesRef=t,this.staticAabbResult.grid=this.staticAabbGrid,this.staticAabbResult.movers=this.staticAabbMovers,this.staticAabbResult.moverCount=this.staticAabbMoverCount}return this.staticAabbResult}getAsset(t){return this.assets.get(t)}listAssets(){return Array.from(this.assets.values())}onAssetChange(t){return this.onAssetChangeListeners.push(t),()=>{let i=this.onAssetChangeListeners.indexOf(t);i>=0&&this.onAssetChangeListeners.splice(i,1)}}onAssetRemove(t){return this.onAssetRemoveListeners.push(t),()=>{let i=this.onAssetRemoveListeners.indexOf(t);i>=0&&this.onAssetRemoveListeners.splice(i,1)}}getEntity(t){let i=this.doc.entities,e=this.entityIndex.get(t);if(e!==void 0&&e<i.length&&i[e].id===t)return i[e];if(e!==void 0||this.indexedEntitiesRef!==i||this.entityIndex.size!==i.length){this.rebuildEntityIndex();let s=this.entityIndex.get(t);return s!==void 0?i[s]:void 0}}getEntitiesByTag(t){let i=[];for(let e of this.doc.entities)e.tag===t&&i.push(e);return i}applyPatch(t,i=!0){i&&(this.undoStack.push(this.snapshot()),this.undoStack.length>this.maxHistory&&this.undoStack.shift(),this.redoStack.length=0);for(let e of t)if(e.op==="set")uc(this.doc,e.path,e.value),(e.path==="entities"||e.path.startsWith("entities."))&&(this.rebuildEntityIndex(),this.staticRevision++);else if(e.op==="spawn"){let s=this.getEntity(e.entity.id),o=ms(e.entity);if(s){let a=this.entityIndex.get(e.entity.id);this.doc.entities[a]=o}else this.entityIndex.set(o.id,this.doc.entities.length),this.doc.entities.push(o),this.indexedEntitiesRef=this.doc.entities;this.staticRevision++}else if(e.op==="remove"){if(e.cascade){let s=new Set([e.entityId]),o=!0;for(;o;){o=!1;for(let a of this.doc.entities)!s.has(a.id)&&a.parentId&&s.has(a.parentId)&&(s.add(a.id),o=!0)}this.doc.entities=this.doc.entities.filter(a=>!s.has(a.id))}else{for(let s of this.doc.entities)if(s.parentId===e.entityId){let o=this.getEntityWorldMatrix(s.id,0,this.scratchTempMats[0]);s.pos=[o[12],o[13],o[14]],delete s.parentId,delete s.parentSocket}this.doc.entities=this.doc.entities.filter(s=>s.id!==e.entityId)}this.rebuildEntityIndex(),this.staticRevision++}else if(e.op==="updateEntity"){let s=this.getEntity(e.entityId);if(s){let o=s.static===!0;Object.assign(s,ms(e.patch)),(o||s.static===!0)&&this.staticRevision++}}}undo(){let t=this.undoStack.pop();return t?(this.redoStack.push(this.snapshot()),this.restore(t),!0):!1}redo(){let t=this.redoStack.pop();return t?(this.undoStack.push(this.snapshot()),this.restore(t),!0):!1}stepClock(t){this.doc.tick+=1,this.doc.time+=t,this.doc.terrain.waveTime+=t}snapshot(){return JSON.stringify(this.doc)}restore(t){this.doc=JSON.parse(t),this.rebuildEntityIndex(),this.staticRevision++}getEntityWorldMatrix(t,i=0,e){let s=e??new Float32Array(16),o=this.getEntity(t);if(!o||i>=zo)return Ci([0,0,0],Lo,ko,s);let a=Ke(o.scale,this.scratchScaleVecs[i]);if(!o.parentId)return Ci(o.pos,o.rot,a,s);let r=Ci(o.pos,o.rot,a,this.scratchLocalMats[i]),c=this.getEntity(o.parentId);if(!c)return s.set(r),s;let l=this.getEntityWorldMatrix(o.parentId,i+1,this.scratchParentMats[i]);if(o.parentSocket){let h=this.assets.get(c.assetId),f=h?.sockets[o.parentSocket];if(h&&f){let d=is(h.pivot,h.voxelScale,this.scratchSockA2lMats[i]),m=Xt(d,f.pos),x=Ci(m,f.rot??Lo,ko,this.scratchSockMats[i]),p=Le(l,x,this.scratchTempMats[i]);return Le(p,r,s)}}return Le(l,r,s)}getVoxelToWorldMatrix(t,i){let e=this.assets.get(t.assetId);if(!e)return null;let s=this.getEntityWorldMatrix(t.id,0,this.scratchEntMat),o=is(e.pivot,e.voxelScale,this.scratchA2lMat);return Le(s,o,i??new Float32Array(16))}getSocketWorldPos(t,i){let e=this.getEntity(t);if(!e)return null;let s=this.assets.get(e.assetId),o=s?.sockets[i];if(!s||!o)return null;let a=this.getVoxelToWorldMatrix(e,this.scratchRayV2w);return a?Xt(a,o.pos):null}getSocketWorldDir(t,i){let e=this.getEntity(t);if(!e)return null;let s=this.assets.get(e.assetId),o=s?.sockets[i];if(!s||!o)return null;let a=this.getVoxelToWorldMatrix(e,this.scratchRayV2w);return a?_t(Qs(a,o.dir??[0,1,0])):null}sampleTerrainHeight(t,i){return _i(t,i,this.doc.terrain)}sampleTerrainNormal(t,i,e=.35){return lc(t,i,this.doc.terrain,e)}raycastEntities(t,i,e=500,s){let o=_t(i),a=null,r=1e-6,c=s?.ignoreIds?s.ignoreIds instanceof Set?s.ignoreIds:new Set(s.ignoreIds):null,l=s?.tag,h=p=>{if(p.visible===!1||c&&c.has(p.id)||l!==void 0&&p.tag!==l)return;let v=this.assets.get(p.assetId);if(!v)return;let u=v.rgba.length===0&&v.occupancyBits!==void 0;if(!u&&v.rgba.length===0)return;let M=p.sliceClip?Z(p.sliceClip[0],0,1):0,T=p.sliceClip?Z(p.sliceClip[1],0,1):1,w=M*v.h,y=T*v.h;if(y<=w+1e-4)return;let g=null,b=p.pos[0],S=p.pos[1],E=p.pos[2],D=hn(p.scale);p.parentId&&(g=this.getEntityWorldMatrix(p.id,0,this.scratchEntMat),b=g[12],S=g[13],E=g[14],D=Math.max(Math.hypot(g[0],g[1],g[2]),Math.hypot(g[4],g[5],g[6]),Math.hypot(g[8],g[9],g[10])));let R=un(p,v,D),A=b-t[0],C=S-t[1],P=E-t[2],L=A*o[0]+C*o[1]+P*o[2],B=a?a.distance:e;if(L+R<0||L-R>B||A*A+C*C+P*P-L*L>R*R)return;let I=Z(Math.floor(w),0,v.h-1),U=Z(Math.ceil(y)-1,0,v.h-1),V;if(g!==null){let It=is(v.pivot,v.voxelScale,this.scratchA2lMat);V=Le(g,It,this.scratchRayV2w)}else V=this.getVoxelToWorldMatrix(p,this.scratchRayV2w);if(!V)return;let W=Qe(V,this.scratchRayW2v),k=Xt(W,t),N=Qs(W,o),q=Math.abs(N[0])>r?1/N[0]:1e20,K=Math.abs(N[1])>r?1/N[1]:1e20,nt=Math.abs(N[2])>r?1/N[2]:1e20,Y=(0-k[0])*q,O=(v.w-k[0])*q,at=(0-k[1])*K,tt=(v.l-k[1])*K,et=(w-k[2])*nt,ht=(y-k[2])*nt,wt=Math.min(Y,O),Rt=Math.max(Y,O),Ct=Math.min(at,tt),Et=Math.max(at,tt),St=Math.min(et,ht),Dt=Math.max(et,ht),gt=Math.max(wt,Ct,St,0),ft=Math.min(Rt,Et,Dt,a?a.distance:e);if(ft<=gt+1e-4)return;let mt=gt+1e-4,J=k[0]+N[0]*mt,$=k[1]+N[1]*mt,lt=k[2]+N[2]*mt,ct=Z(Math.floor(J),0,v.w-1),vt=Z(Math.floor($),0,v.l-1),xt=Z(Math.floor(lt),I,U),Mt=N[0]>r?1:N[0]<-r?-1:0,kt=N[1]>r?1:N[1]<-r?-1:0,Tt=N[2]>r?1:N[2]<-r?-1:0,zt=Mt!==0?Math.abs(q):1e20,de=kt!==0?Math.abs(K):1e20,Jt=Tt!==0?Math.abs(nt):1e20,Ot=Mt!==0?(ct+(Mt>0?1:0)-J)*q:1e20,Nt=kt!==0?(vt+(kt>0?1:0)-$)*K:1e20,Ie=Tt!==0?(xt+(Tt>0?1:0)-lt)*nt:1e20,Wt=[0,0,1];wt>=Ct&&wt>=St?Wt=[-Mt||1,0,0]:Ct>=wt&&Ct>=St?Wt=[0,-kt||1,0]:Wt=[0,0,-Tt||1];let Ce=0,Vt=v.w*v.l,Ve=v.w+v.l+v.h+2,Pe=u?v.occupancyBits:null,He=v.rgba;for(let It=0;It<Ve;It++){let F=xt*Vt+vt*v.w+ct;if(Pe!==null?(Pe[F>>>5]>>>(F&31)&1)!==0:He[F*4+3]>=128){let j=mt+Ce;if(!a||j<a.distance){let ot=[t[0]+o[0]*j,t[1]+o[1]*j,t[2]+o[2]*j],z=_t([W[0]*Wt[0]+W[1]*Wt[1]+W[2]*Wt[2],W[4]*Wt[0]+W[5]*Wt[1]+W[6]*Wt[2],W[8]*Wt[0]+W[9]*Wt[1]+W[10]*Wt[2]]);a={entityId:p.id,distance:j,point:ot,normal:z,voxel:[ct,vt,xt]}}break}if(Ot<=Nt&&Ot<=Ie?(Ce=Ot,ct+=Mt,Ot+=zt,Wt=[-Mt,0,0]):Nt<=Ie?(Ce=Nt,vt+=kt,Nt+=de,Wt=[0,-kt,0]):(Ce=Ie,xt+=Tt,Ie+=Jt,Wt=[0,0,-Tt]),ct<0||ct>=v.w||vt<0||vt>=v.l||xt<I||xt>U||mt+Ce>ft)break}},f=this.doc.entities,{grid:d,movers:m,moverCount:x}=this.getStaticAabbGrid();for(let p=0;p<x;p++)h(f[m[p]]);if(d.cols>0&&d.rows>0){let p=Number.isFinite(e)?e:1e6,v=t[0],u=t[2],M=v+o[0]*p,T=u+o[2]*p;d.forEachAlongSegment(v,u,M,T,0,0,w=>{h(f[w])})}return a}};var Je=`#version 300 es
out vec2 vUv;
void main() {
  vec2 p = vec2((gl_VertexID & 1) << 2, (gl_VertexID & 2) << 1) - 1.0;
  vUv = p * 0.5 + 0.5;
  gl_Position = vec4(p, 0.0, 1.0);
}`,Bo=`#version 300 es
precision highp float;
precision highp int;

uniform vec2 uResolution;
uniform mat4 uInvViewProj;
uniform vec3 uSunDir;
uniform float uTimeOfDay;
uniform int uStyle;
uniform float uSplitX;
uniform int uLeftLegacy;
uniform int uRightLegacy;
uniform int uShadowCount;
uniform vec4 uShadowCasters[28];

${Ne}
${Ue}

in vec2 vUv;
layout(location = 0) out vec4 outColor;
layout(location = 1) out vec4 outAux;

vec3 srgbToLin(vec3 c) {
  return mix(pow((c + 0.055) / 1.055, vec3(2.4)), c / 12.92, lessThanEqual(c, vec3(0.04045)));
}
vec3 linToSrgb(vec3 c) {
  c = clamp(c, 0.0, 1.0);
  return mix(1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, c * 12.92, lessThanEqual(c, vec3(0.0031308)));
}

float castShadowAt(vec3 worldPos) {
  float sh = 0.0;
  vec2 sunHoriz = uSunDir.xz / max(uSunDir.y, 0.24);
  for (int i = 0; i < 28; i++) {
    if (i >= uShadowCount) break;
    vec4 sc = uShadowCasters[i];
    if (sc.y <= worldPos.y + 0.5) continue;
    vec2 proj = sc.xz - sunHoriz * (sc.y - worldPos.y);
    vec2 rel = worldPos.xz - proj;
    float bound = sc.w * 1.48;
    if (abs(rel.x) > bound || abs(rel.y) > bound) continue;
    float d0 = length(rel);
    float d1 = length(rel - vec2(sc.w * 0.42, sc.w * 0.16));
    float d2 = length(rel + vec2(sc.w * 0.36, -sc.w * 0.22));
    float d = min(d0, min(d1 * 1.18, d2 * 1.22));
    sh = max(sh, 1.0 - smoothstep(sc.w * 0.58, sc.w * 1.06, d));
  }
  return sh;
}

void main() {
  bool isLegacy = (uSplitX >= 0.0 && (gl_FragCoord.x / uResolution.x) < uSplitX) ? (uLeftLegacy == 1) : (uRightLegacy == 1);
  vec2 fragPx = gl_FragCoord.xy;
  if (isLegacy) {
    float blk = max(3.0, floor(min(uResolution.x, uResolution.y) / 145.0));
    fragPx = (floor(fragPx / blk) + 0.5) * blk;
  }
  vec2 ndc = (fragPx / uResolution) * 2.0 - 1.0;
  vec4 nearP = uInvViewProj * vec4(ndc, -1.0, 1.0); nearP /= nearP.w;
  vec4 farP  = uInvViewProj * vec4(ndc,  1.0, 1.0); farP  /= farP.w;
  vec3 ro = nearP.xyz;
  vec3 rd = normalize(farP.xyz - nearP.xyz);

  float nightW = max(0.0, (uTimeOfDay - 0.48) / 0.52);
  bool miniDay = (uStyle == 4);
  vec3 dayBot = miniDay ? vec3(0.92, 0.90, 0.86) : vec3(0.95, 0.97, 0.99);
  vec3 dayTop = miniDay ? vec3(0.84, 0.86, 0.88) : vec3(0.84, 0.89, 0.96);
  vec3 stBot = mix(dayBot, vec3(0.10, 0.14, 0.23), nightW);
  vec3 stTop = mix(dayTop, vec3(0.05, 0.08, 0.14), nightW);
  float vy = clamp(gl_FragCoord.y / max(uResolution.y, 1.0), 0.0, 1.0);
  vec3 stCol = mix(stBot, stTop, pow(vy, 0.85));
  if (rd.y < -0.002 && (uShadowCount > 0 || uShadowParams.x > 0.5 || uTiledLightCount > 0)) {
    float tFloor = (0.0 - ro.y) / rd.y;
    if (tFloor > 0.0 && tFloor < 220.0) {
      vec3 fp = ro + rd * tFloor;
      vec3 shTint = miniDay ? vec3(0.68, 0.70, 0.74) : vec3(0.76, 0.81, 0.89);
      if (uShadowParams.x > 0.5) {
        float sunVis = sampleShadowPcf(fp, vec3(0.0, 1.0, 0.0));
        stCol = mix(stCol, stCol * shTint, 1.0 - sunVis);
      } else if (uShadowCount > 0) {
        float sh = castShadowAt(fp);
        stCol = mix(stCol, stCol * shTint, sh * (miniDay ? 0.52 : 0.45));
      }
      if (uTiledLightCount > 0) {
        vec3 baseLin = srgbToLin(clamp(stCol, 0.0, 1.0));
        baseLin += evalTiledLights(fp, vec3(0.0, 1.0, 0.0), -rd, 0.86, 0.0, baseLin);
        stCol = linToSrgb(baseLin);
      }
    }
  }
  outColor = vec4(stCol, 1.0);
  outAux = vec4(0.0, 0.0, isLegacy ? 1.0 : 0.0, 0.0);
  gl_FragDepth = 0.99999;
}`,_o=`
mat3 mat3FromQuat(vec4 qIn) {
  float qLen = length(qIn);
  vec4 q = qLen > 1e-6 ? (qIn / qLen) : vec4(0.0, 0.0, 0.0, 1.0);
  float x = q.x, y = q.y, z = q.z, w = q.w;
  float x2 = x + x, y2 = y + y, z2 = z + z;
  float xx = x * x2, xy = x * y2, xz = x * z2;
  float yy = y * y2, yz = y * z2, zz = z * z2;
  float wx = w * x2, wy = w * y2, wz = w * z2;
  return mat3(
    vec3(1.0 - (yy + zz), xy + wz, xz - wy),
    vec3(xy - wz, 1.0 - (xx + zz), yz + wx),
    vec3(xz + wy, yz - wx, 1.0 - (xx + yy))
  );
}

float safeScaleComp(float s) {
  if (abs(s) < 1e-5) return s < 0.0 ? -1e-5 : 1e-5;
  return s;
}
`,Io=`#version 300 es
precision highp float;
precision highp int;

layout(location = 0) in vec3 aUnitPos;
layout(location = 1) in vec4 aPosScaleX;   // worldX, worldY, worldZ, scaleX
layout(location = 2) in vec4 aRotQuat;     // qx, qy, qz, qw
layout(location = 3) in vec4 aScaleYZMeta; // scaleY, scaleZ, objIdNorm, emisBoost
layout(location = 4) in vec4 aFlags;       // packedBits, packedTint21, hitFlash, alphaMul
layout(location = 5) in vec4 aSliceSway;   // sliceMin, sliceMax, signedSwayAmp, manualBendX
layout(location = 6) in vec4 aExtra;       // normSmooth, entSamples, phase, manualBendY

uniform mat4 uViewProj;
uniform mat4 uInvViewProj;
uniform vec2 uResolution;
uniform vec3 uCamPos;
uniform vec3 uSunDir;
uniform vec3 uVolSize;
uniform vec3 uAssetPivot;
uniform float uVoxelScale;
uniform float uIsParallel;
uniform float uTreadCutHeight;
uniform vec4 uFrustumPlanes[6];
uniform float uUseVsFrustum;
uniform int uFocusCount;
uniform vec4 uFocusScreen[8];
uniform vec4 uFocusParams[8];

${zi}
${_o}

flat out vec4 vVoxToClipZ;
flat out vec4 vVoxToClipW;
flat out vec4 vClipCol0;
flat out vec4 vClipCol1;
flat out vec4 vClipCol2;
flat out vec4 vClipCol3;
flat out vec4 vNorm0;       // xyz = normMat[0], w = treadShade
flat out vec3 vNorm1;
flat out vec3 vNorm2;
flat out vec4 vSunAndScale;
flat out vec4 vMeta;
flat out vec4 vFlags;
flat out vec4 vSliceBend;
flat out int vCutoutMask;

void main() {
  if (aFlags.w <= 0.004) {
    gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
    return;
  }

  vec3 worldPosEnt = aPosScaleX.xyz;
  vec3 sc = vec3(
    safeScaleComp(aPosScaleX.w),
    safeScaleComp(aScaleYZMeta.x),
    safeScaleComp(aScaleYZMeta.y)
  );
  vec3 absSc = abs(sc);
  float vs = max(uVoxelScale, 1e-5);
  mat3 R = mat3FromQuat(aRotQuat);

  // Analytical v2w = T(pos) * R * diag(sc) * AxisSwap * vs, and exact inverse w2v (zero inverse(mat4)!)
  mat3 M = mat3(
    R[0] * (sc.x * vs),
    -R[2] * (sc.z * vs),
    R[1] * (sc.y * vs)
  );
  vec3 M_t = worldPosEnt - M * uAssetPivot;

  vec3 invS = vec3(1.0 / (sc.x * vs), 1.0 / (sc.y * vs), 1.0 / (sc.z * vs));
  vec3 wr0 = R[0] * invS.x;
  vec3 wr1 = -R[2] * invS.z;
  vec3 wr2 = R[1] * invS.y;
  mat3 W = transpose(mat3(wr0, wr1, wr2));
  vec3 W_t = uAssetPivot - W * worldPosEnt;

  // Evaluate traveling wind, radial pushers, and walk-through tread in VS
  vec2 bend = vec2(aSliceSway.w, aExtra.w);
  float zMinFrac = clamp(aSliceSway.x, 0.0, 1.0);
  float zMaxFrac = clamp(aSliceSway.y, 0.0, 1.0);
  float treadShade = 0.0;
  float signedSway = aSliceSway.z;
  if (abs(signedSway) > 1e-4) {
    float swayAmp = abs(signedSway);
    vec4 wp = evalWindAndPushers(worldPosEnt);
    float flutter = 0.08 * uWindDirStrTime.z * sin(uWindDirStrTime.w * uWindGustParams.z + aExtra.z);
    vec2 leanXZ = wp.xy + uWindDirStrTime.xy * flutter;
    float totalWorldH = max(uVolSize.z * vs * absSc.y, 1e-4);
    vec2 dispWorldXZ = leanXZ * (swayAmp * totalWorldH);
    float maxWorldDisp = totalWorldH * 0.85;
    float dLen = length(dispWorldXZ);
    if (dLen > maxWorldDisp && dLen > 1e-5) {
      dispWorldXZ *= maxWorldDisp / dLen;
    }
    vec3 localDisp = W * vec3(dispWorldXZ.x, 0.0, dispWorldXZ.y);
    bend += localDisp.xy;

    if (signedSway < 0.0 && wp.w > 1e-4) {
      float cutH = max(uTreadCutHeight, 0.05);
      float treadFactor = clamp(wp.w / cutH, 0.0, 1.5);
      if (treadFactor > 0.01) {
        float maxWorldH = cutH / treadFactor;
        zMaxFrac = min(zMaxFrac, clamp(maxWorldH / totalWorldH, 0.0, 1.0));
      }
      treadShade = clamp(treadFactor, 0.0, 1.0);
    }
  }

  float zMin = zMinFrac * uVolSize.z;
  float zMax = zMaxFrac * uVolSize.z;
  if (zMax <= zMin + 1e-4) {
    gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
    return;
  }

  // GPU Vertex-Shader Frustum Culling for static chunk STATIC_DRAW VBOs
  if (uUseVsFrustum > 0.5) {
    float maxSc = max(absSc.x, max(absSc.y, absSc.z));
    float bendPad = length(bend);
    vec3 rAxis = max(abs(uAssetPivot), abs(uVolSize - uAssetPivot)) + vec3(bendPad, bendPad, 0.0);
    float boundR = length(rAxis) * vs * maxSc * 1.15;
    for (int pi = 0; pi < 6; pi++) {
      vec4 pl = uFrustumPlanes[pi];
      if (dot(pl.xyz, worldPosEnt) + pl.w < -boundR) {
        gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
        return;
      }
    }
  }

  mat4 v2w = mat4(
    vec4(M[0], 0.0),
    vec4(M[1], 0.0),
    vec4(M[2], 0.0),
    vec4(M_t, 1.0)
  );
  mat4 w2v = mat4(
    vec4(W[0], 0.0),
    vec4(W[1], 0.0),
    vec4(W[2], 0.0),
    vec4(W_t, 1.0)
  );
  mat4 voxToClip = uViewProj * v2w;
  mat4 clipToVox = w2v * uInvViewProj;

  vec3 pad = vec3(0.45);
  vec2 bMinXY = min(vec2(0.0), bend) - pad.xy;
  vec2 bMaxXY = uVolSize.xy + max(vec2(0.0), bend) + pad.xy;
  vec3 bMin = vec3(bMinXY, zMin - pad.z);
  vec3 bMax = vec3(bMaxXY, zMax + pad.z);
  vec3 voxPos = mix(bMin, bMax, aUnitPos);
  gl_Position = voxToClip * vec4(voxPos, 1.0);

  // Inverse-transpose normal matrix (uniformly scaled to preserve exact non-uniform scale ratios)
  float nInv = 1.0 / max(length(wr0), max(length(wr1), max(length(wr2), 1e-8)));
  vec3 n0 = wr0 * nInv;
  vec3 n1 = wr1 * nInv;
  vec3 n2 = wr2 * nInv;

  vec3 sunL = W * uSunDir;
  float slLen = length(sunL);
  sunL = slLen > 1e-6 ? (sunL / slLen) : vec3(0.0, 0.0, 1.0);
  float voxWorldScale = min(absSc.x, min(absSc.y, absSc.z)) * vs;

  // Live GPU distance-adaptive RGSS LOD for static props (negative entSamples encodes auto-LOD max)
  float effSamples = aExtra.y;
  float packedBitsF = aFlags.x;
  int packedBits = int(packedBitsF + 0.5);
  if (effSamples < 0.0) {
    float maxSpp = -effSamples;
    if (uIsParallel > 0.5) {
      effSamples = maxSpp;
    } else {
      float dCam = length(worldPosEnt - uCamPos);
      effSamples = dCam < 44.0 ? maxSpp : (dCam < 96.0 ? min(maxSpp, 2.0) : 1.0);
      if (dCam >= 44.0) {
        packedBits = packedBits & (~1);
        packedBitsF = float(packedBits);
      }
    }
  }

  // VS Focus Cutout broadphase -> flat out int vCutoutMask (0 cost in FS for non-occluding props!)
  int cutoutMask = 0;
  bool cutoutExempt = ((packedBits >> 6) & 1) != 0;
  if (uFocusCount > 0 && !cutoutExempt) {
    vec4 c0 = voxToClip * vec4(bMin, 1.0);
    vec3 span = bMax - bMin;
    vec4 dx = voxToClip[0] * span.x;
    vec4 dy = voxToClip[1] * span.y;
    vec4 dz = voxToClip[2] * span.z;
    vec2 sMin = vec2(1e20);
    vec2 sMax = vec2(-1e20);
    float dMin = 1e20;
    for (int ci = 0; ci < 8; ci++) {
      vec4 cc = c0
        + ((ci & 1) != 0 ? dx : vec4(0.0))
        + ((ci & 2) != 0 ? dy : vec4(0.0))
        + ((ci & 4) != 0 ? dz : vec4(0.0));
      if (cc.w > 1e-4) {
        vec3 ndcC = cc.xyz / cc.w;
        vec2 pxC = (ndcC.xy * 0.5 + 0.5) * uResolution;
        sMin = min(sMin, pxC);
        sMax = max(sMax, pxC);
        dMin = min(dMin, ndcC.z * 0.5 + 0.5);
      } else {
        sMin = vec2(-1e5);
        sMax = vec2(1e5);
        dMin = 0.0;
      }
    }
    float objId = aScaleYZMeta.z;
    for (int fi = 0; fi < 8; fi++) {
      if (fi >= uFocusCount) break;
      vec4 fScr = uFocusScreen[fi];
      vec4 fPar = uFocusParams[fi];
      if (fPar.w > 0.0 && abs(objId - fPar.w) < 0.0019) continue;
      if (dMin >= fScr.z - 0.0005) continue;
      float padX = fScr.w * 1.25;
      float padY = fPar.x * 1.25;
      if (sMax.x >= fScr.x - padX && sMin.x <= fScr.x + padX &&
          sMax.y >= fScr.y - padY && sMin.y <= fScr.y + padY) {
        cutoutMask |= (1 << fi);
      }
    }
  }

  vVoxToClipZ = vec4(voxToClip[0].z, voxToClip[1].z, voxToClip[2].z, voxToClip[3].z);
  vVoxToClipW = vec4(voxToClip[0].w, voxToClip[1].w, voxToClip[2].w, voxToClip[3].w);
  vClipCol0 = clipToVox[0];
  vClipCol1 = clipToVox[1];
  vClipCol2 = clipToVox[2];
  vClipCol3 = clipToVox[3];
  vNorm0 = vec4(n0, treadShade);
  vNorm1 = n1;
  vNorm2 = n2;
  vSunAndScale = vec4(sunL, voxWorldScale);
  vMeta = vec4(aScaleYZMeta.z, aScaleYZMeta.w, aExtra.x, effSamples);
  vFlags = vec4(packedBitsF, aFlags.y, aFlags.z, aFlags.w);
  vSliceBend = vec4(zMin, zMax, bend);
  vCutoutMask = cutoutMask;
}`,Uo=`#version 300 es
precision highp float;
precision highp int;
precision highp sampler3D;

uniform sampler3D uAlbedoTex;
uniform sampler3D uSdfTex;
uniform sampler3D uNormalTex;
uniform sampler3D uEmisTex;
uniform sampler3D uUvTex;

${Ne}
${Ue}

uniform vec2 uResolution;
uniform vec3 uVolSize;
uniform ivec3 uAtlasOrigin;
uniform vec3 uAtlasSize;
uniform int uHasOccMips;
uniform int uAoInAlpha;
uniform float uHasNormTex;
uniform float uSdfRange;
uniform float uSdfIsFloat;
uniform float uHasUvTex;
uniform mat4 uInvViewProj;
uniform vec3 uCamPos;

uniform int uStyle;           // 0=arcade-8bit, 1=hd-2d, 2=smooth-toy, 3=retro-raw, 4=miniature-daylight
uniform float uSplitX;
uniform int uShadeStyle;
uniform vec3 uSunDir;
uniform float uTimeOfDay;
uniform float uFogDensity;
uniform float uMicroRelief;
uniform float uStyleDial;
uniform int uDebugOverlay;
uniform float uOverdrawUnit;

uniform int uFocusCount;
uniform vec4 uFocusScreen[8];
uniform vec4 uFocusParams[8];
uniform int uBlinkCount;
uniform vec4 uBlinkTable[16];
uniform float uTime;

flat in vec4 vVoxToClipZ;
flat in vec4 vVoxToClipW;
flat in vec4 vClipCol0;
flat in vec4 vClipCol1;
flat in vec4 vClipCol2;
flat in vec4 vClipCol3;
flat in vec4 vNorm0;
flat in vec3 vNorm1;
flat in vec3 vNorm2;
flat in vec4 vSunAndScale;
flat in vec4 vMeta;
flat in vec4 vFlags;
flat in vec4 vSliceBend;
flat in int vCutoutMask;

layout(location = 0) out vec4 outColor;
layout(location = 1) out vec4 outAux;

const float TREAD_SHADE = 0.55;

vec3 srgbToLin(vec3 c) {
  return mix(pow((c + 0.055) / 1.055, vec3(2.4)), c / 12.92, lessThanEqual(c, vec3(0.04045)));
}
vec3 linToSrgb(vec3 c) {
  c = clamp(c, 0.0, 1.0);
  return mix(1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, c * 12.92, lessThanEqual(c, vec3(0.0031308)));
}

vec3 volToAtlasUv(vec3 q) {
  vec3 clamped = clamp(q, vec3(0.5), uVolSize - vec3(0.5));
  return (vec3(uAtlasOrigin) + clamped) / max(uAtlasSize, vec3(1.0));
}

float evalBlinkEmissive(float ef, int matId, inout vec3 baseLin) {
  if (uBlinkCount <= 0 || ef <= 0.01) return ef;
  int slot = (matId >= 1 && matId <= 16) ? (matId - 1) : ((matId & 15) - 1);
  if (slot < 0 || slot >= uBlinkCount) return ef;
  vec4 rule = uBlinkTable[slot];
  if (rule.x <= 1e-4) return ef;
  float cyc = fract((uTime + rule.y) / rule.x);
  float on = cyc < rule.z ? 1.0 : rule.w;
  if (on < 0.99) {
    baseLin *= mix(1.0, max(on, 0.25), smoothstep(0.2, 0.6, ef));
  }
  return ef * on;
}

vec2 getRgssOffset(int idx, int count) {
  if (count <= 1) return vec2(0.0);
  if (count == 2) {
    return idx == 0 ? vec2(-0.25, -0.25) : vec2(0.25, 0.25);
  }
  if (count == 4) {
    const vec2 r4[4] = vec2[4](
      vec2(-0.375, -0.125), vec2(0.125, -0.375),
      vec2( 0.375,  0.125), vec2(-0.125, 0.375)
    );
    return r4[idx];
  }
  const vec2 r8[8] = vec2[8](
    vec2( 1.0, -3.0), vec2(-1.0,  3.0), vec2( 5.0,  1.0), vec2(-3.0, -5.0),
    vec2(-5.0,  5.0), vec2(-7.0, -1.0), vec2( 3.0,  7.0), vec2( 7.0, -7.0)
  );
  return r8[idx] / 16.0;
}

vec3 shadeVoxel(
  vec3 baseLin, vec3 worldN, float ao, float emisFlag, float selfSh, float mapVis, bool hardToon, float emisBoost
) {
  if (uShadeStyle == 2) return baseLin;
  float sunsetW = max(0.0, 1.0 - abs(uTimeOfDay - 0.5) * 2.4);
  float nightW = max(0.0, (uTimeOfDay - 0.48) / 0.52);
  bool arcade = (uStyle == 0 || uStyle == 3);
  bool miniDay = (uStyle == 4);

  vec3 shMul = miniDay
    ? mix(mix(vec3(0.74, 0.77, 0.83), vec3(0.62, 0.58, 0.72), sunsetW), vec3(0.24, 0.28, 0.42), nightW)
    : arcade
      ? mix(mix(vec3(0.50, 0.60, 0.84), vec3(0.44, 0.40, 0.68), sunsetW), vec3(0.18, 0.24, 0.44), nightW)
      : mix(mix(vec3(0.62, 0.69, 0.84), vec3(0.52, 0.48, 0.70), sunsetW), vec3(0.20, 0.25, 0.42), nightW);
  vec3 midMul = miniDay
    ? mix(mix(vec3(0.95, 0.95, 0.94), vec3(1.00, 0.88, 0.80), sunsetW), vec3(0.40, 0.46, 0.62), nightW)
    : mix(mix(vec3(0.98, 0.98, 1.02), vec3(1.02, 0.86, 0.78), sunsetW), vec3(0.36, 0.44, 0.64), nightW);
  vec3 litMul = miniDay
    ? mix(mix(vec3(1.08, 1.06, 1.01), vec3(1.18, 1.00, 0.82), sunsetW), vec3(0.56, 0.64, 0.84), nightW)
    : arcade
      ? mix(mix(vec3(1.18, 1.13, 1.02), vec3(1.32, 1.04, 0.78), sunsetW), vec3(0.60, 0.70, 0.94), nightW)
      : mix(mix(vec3(1.13, 1.10, 1.02), vec3(1.26, 1.02, 0.80), sunsetW), vec3(0.56, 0.66, 0.88), nightW);

  float ndotl = dot(worldN, uSunDir);
  float sunShadow = max(selfSh * (miniDay ? 0.62 : 0.85), 1.0 - mapVis);
  float litVal = mix(ndotl, min(ndotl, -0.28), sunShadow);

  vec3 tint;
  if (hardToon) {
    if (litVal > 0.34) tint = litMul;
    else if (litVal > -0.12) tint = midMul;
    else tint = shMul;
  } else if (miniDay) {
    float diff = smoothstep(-0.62, 0.88, litVal);
    tint = mix(shMul, litMul, diff);
  } else if (uShadeStyle == 0) {
    float bw = arcade ? 0.06 : 0.16;
    float tSh = smoothstep(-0.12 - bw, -0.12 + bw, litVal);
    float tLit = smoothstep(0.34 - bw, 0.34 + bw, litVal);
    tint = mix(mix(shMul, midMul, tSh), litMul, tLit);
  } else {
    float diff = smoothstep(-0.72, 0.95, litVal);
    tint = mix(shMul, litMul, diff);
  }
  float hemi = worldN.y * 0.5 + 0.5;
  vec3 skyBounce = miniDay
    ? mix(vec3(1.02, 0.99, 0.94), vec3(0.98, 1.00, 1.03), hemi)
    : mix(vec3(1.03, 0.96, 0.88), vec3(0.96, 1.01, 1.06), hemi);
  float bounceBack = max(0.0, -ndotl) * (1.0 - nightW * 0.7) * (miniDay ? 0.06 : 0.10);
  tint = tint * mix(vec3(1.0), skyBounce, miniDay ? 0.25 : 0.35) + vec3(0.14, 0.10, 0.06) * bounceBack;
  float effAo = miniDay ? mix(1.0, ao, 0.72) : ao;
  vec3 shadedLin = baseLin * srgbToLin(clamp(tint, 0.0, 2.2)) * effAo;

  if (emisFlag > 0.01) {
    float selfLit = smoothstep(0.02, 0.45, emisFlag);
    float hot = max(0.0, (emisFlag - 0.55) / 0.45);
    float boost = mix(0.92, 1.0 + (0.42 + nightW * 0.85) * emisBoost, hot);
    vec3 glowLin = baseLin * boost + vec3(0.10, 0.06, 0.015) * emisBoost * hot;
    return mix(shadedLin, glowLin, selfLit);
  }
  return shadedLin;
}

bool traceLocalShadow(vec3 ro, vec3 rd) {
  vec3 invD = vec3(
    abs(rd.x) > 1e-6 ? 1.0 / rd.x : 1e20,
    abs(rd.y) > 1e-6 ? 1.0 / rd.y : 1e20,
    abs(rd.z) > 1e-6 ? 1.0 / rd.z : 1e20
  );
  vec3 t0 = (vec3(0.0) - ro) * invD;
  vec3 t1 = (uVolSize - ro) * invD;
  float tEnter = max(max(min(t0.x, t1.x), min(t0.y, t1.y)), max(min(t0.z, t1.z), 0.0));
  float tExit = min(min(max(t0.x, t1.x), max(t0.y, t1.y)), max(t0.z, t1.z));
  if (tExit <= tEnter + 1e-4) return false;

  ivec3 volI = ivec3(uVolSize);
  ivec3 cMax = volI - 1;
  ivec3 mip2Max = max(volI >> 2, ivec3(1)) - 1;
  ivec3 lastOccMacro = ivec3(-1);

  vec3 pos = ro + rd * (tEnter + 0.02);
  ivec3 cell = clamp(ivec3(floor(pos)), ivec3(0), cMax);
  ivec3 stepDir = ivec3(
    abs(rd.x) > 1e-6 ? (rd.x > 0.0 ? 1 : -1) : 0,
    abs(rd.y) > 1e-6 ? (rd.y > 0.0 ? 1 : -1) : 0,
    abs(rd.z) > 1e-6 ? (rd.z > 0.0 ? 1 : -1) : 0
  );
  vec3 tDelta = abs(invD);
  vec3 nextB = vec3(cell) + max(vec3(stepDir), vec3(0.0));
  vec3 tMax = (nextB - pos) * invD;
  if (stepDir.x == 0) tMax.x = 1e20;
  if (stepDir.y == 0) tMax.y = 1e20;
  if (stepDir.z == 0) tMax.z = 1e20;

  for (int i = 0; i < 64; i++) {
    if (uHasOccMips > 0) {
      ivec3 macro = min(cell >> 2, mip2Max);
      if (macro != lastOccMacro) {
        if (texelFetch(uAlbedoTex, macro, 2).a < 0.5) {
          ivec3 b0 = macro << 2;
          ivec3 b1 = ivec3(
            macro.x == mip2Max.x ? volI.x : (macro.x + 1) << 2,
            macro.y == mip2Max.y ? volI.y : (macro.y + 1) << 2,
            macro.z == mip2Max.z ? volI.z : (macro.z + 1) << 2
          );
          vec3 mExitB = vec3(
            stepDir.x > 0 ? float(b1.x) : float(b0.x),
            stepDir.y > 0 ? float(b1.y) : float(b0.y),
            stepDir.z > 0 ? float(b1.z) : float(b0.z)
          );
          vec3 tMacro = (mExitB - pos) * invD;
          if (stepDir.x == 0) tMacro.x = 1e20;
          if (stepDir.y == 0) tMacro.y = 1e20;
          if (stepDir.z == 0) tMacro.z = 1e20;
          if (tMacro.x <= tMacro.y && tMacro.x <= tMacro.z) {
            vec3 np = pos + rd * tMacro.x;
            cell = ivec3(
              stepDir.x > 0 ? b1.x : b0.x - 1,
              clamp(int(floor(np.y)), b0.y, b1.y - 1),
              clamp(int(floor(np.z)), b0.z, b1.z - 1)
            );
          } else if (tMacro.y <= tMacro.z) {
            vec3 np = pos + rd * tMacro.y;
            cell = ivec3(
              clamp(int(floor(np.x)), b0.x, b1.x - 1),
              stepDir.y > 0 ? b1.y : b0.y - 1,
              clamp(int(floor(np.z)), b0.z, b1.z - 1)
            );
          } else {
            vec3 np = pos + rd * tMacro.z;
            cell = ivec3(
              clamp(int(floor(np.x)), b0.x, b1.x - 1),
              clamp(int(floor(np.y)), b0.y, b1.y - 1),
              stepDir.z > 0 ? b1.z : b0.z - 1
            );
          }
          if (any(lessThan(cell, ivec3(0))) || any(greaterThan(cell, cMax))) break;
          vec3 nb = vec3(cell) + max(vec3(stepDir), vec3(0.0));
          tMax = (nb - pos) * invD;
          if (stepDir.x == 0) tMax.x = 1e20;
          if (stepDir.y == 0) tMax.y = 1e20;
          if (stepDir.z == 0) tMax.z = 1e20;
          continue;
        }
        lastOccMacro = macro;
      }
    }
    if (texelFetch(uAlbedoTex, cell + uAtlasOrigin, 0).a >= 0.5) return true;
    if (tMax.x <= tMax.y && tMax.x <= tMax.z) { cell.x += stepDir.x; tMax.x += tDelta.x; }
    else if (tMax.y <= tMax.z) { cell.y += stepDir.y; tMax.y += tDelta.y; }
    else { cell.z += stepDir.z; tMax.z += tDelta.z; }
    if (any(lessThan(cell, ivec3(0))) || any(greaterThan(cell, cMax))) break;
  }
  return false;
}

float hash31(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.zyx + 31.32);
  return fract((p.x + p.y) * p.z);
}

float vnoise3(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(
      mix(hash31(i + vec3(0, 0, 0)), hash31(i + vec3(1, 0, 0)), f.x),
      mix(hash31(i + vec3(0, 1, 0)), hash31(i + vec3(1, 1, 0)), f.x),
      f.y
    ),
    mix(
      mix(hash31(i + vec3(0, 0, 1)), hash31(i + vec3(1, 0, 1)), f.x),
      mix(hash31(i + vec3(0, 1, 1)), hash31(i + vec3(1, 1, 1)), f.x),
      f.y
    ),
    f.z
  );
}

vec3 unbendPos(vec3 p) {
  vec2 b = vSliceBend.zw;
  if (dot(b, b) <= 1e-5) return p;
  float zn = clamp(p.z / max(uVolSize.z, 1.0), 0.0, 1.0);
  return vec3(p.xy - b * (zn * zn), p.z);
}

float sampleSdf(vec3 p) {
  vec3 q = unbendPos(p);
  vec3 bMin = vec3(0.0, 0.0, vSliceBend.x);
  vec3 bMax = vec3(uVolSize.x, uVolSize.y, vSliceBend.y);
  vec3 dBoxV = max(bMin - q, q - bMax);
  float dBox = max(max(dBoxV.x, dBoxV.y), dBoxV.z);
  vec3 uv = volToAtlasUv(q);
  float raw = texture(uSdfTex, uv).r;
  float d = (uSdfIsFloat > 0.5)
    ? raw
    : (raw - 128.0 / 255.0) * (255.0 / 127.0) * uSdfRange;
  return max(d, dBox);
}

float computeSdfAo(vec3 hp, vec3 nLoc) {
  float occ = 0.0;
  float sca = 1.0;
  for (int i = 1; i <= 5; i++) {
    float h = 0.28 + 0.22 * float(i) * float(i);
    float d = sampleSdf(hp + nLoc * h);
    occ += clamp((h - d) / h, 0.0, 1.0) * sca;
    sca *= 0.62;
  }
  return clamp(1.0 - 0.58 * occ, 0.32, 1.0);
}

float traceSoftSdfShadow(vec3 ro, vec3 rd) {
  float res = 1.0;
  float t = 0.65;
  for (int i = 0; i < 24; i++) {
    vec3 p = ro + rd * t;
    if (any(lessThan(p, vec3(0.0))) || any(greaterThan(p, uVolSize))) break;
    float h = sampleSdf(p);
    if (h < 0.015) return 0.0;
    res = min(res, 5.2 * h / t);
    t += clamp(h, 0.30, 3.2);
    if (t > 48.0) break;
  }
  return clamp(res, 0.0, 1.0);
}

void applyMaterialRelief(
  vec3 hp, vec3 uvVol, ivec3 ic, float pxVox, inout vec3 nLoc, inout vec3 albedo, int matId, float strength,
  out float rough, out float metal, out float sss, out float fresnelAmt
) {
  rough = 0.84;
  metal = 0.0;
  sss = 0.0;
  fresnelAmt = 0.04;

  float reliefFade = 1.0 - smoothstep(1.8, 5.4, pxVox);
  float effStr = strength * reliefFade;
  float aaW = clamp(pxVox * 0.055, 0.0, 0.14);

  vec3 upRef = abs(nLoc.z) < 0.992 ? vec3(0.0, 0.0, 1.0) : vec3(1.0, 0.0, 0.0);
  vec3 tangU = normalize(cross(upRef, nLoc));
  vec3 tangV = normalize(cross(nLoc, tangU));

  bool hasWrappedUv = false;
  float uTile = 0.0;
  float vTile = 0.0;
  if (uHasUvTex > 0.5) {
    vec4 uvSc = texture(uUvTex, uvVol) * 2.0 - 1.0;
    if (length(uvSc.xy) <= 0.28 || length(uvSc.zw) <= 0.28) {
      uvSc = texelFetch(uUvTex, ic + uAtlasOrigin, 0) * 2.0 - 1.0;
    }
    if (length(uvSc.xy) > 0.28 && length(uvSc.zw) > 0.28) {
      hasWrappedUv = true;
      uTile = fract(atan(uvSc.y, uvSc.x) * 0.15915494);
      vTile = fract(atan(uvSc.w, uvSc.z) * 0.15915494);

      if (effStr > 0.01) {
        vec3 baseU = tangU;
        vec3 baseV = tangV;
        vec4 uvDx = texture(uUvTex, volToAtlasUv(hp + baseU * 0.45)) * 2.0 - 1.0;
        vec4 uvDy = texture(uUvTex, volToAtlasUv(hp + baseV * 0.45)) * 2.0 - 1.0;
        if (length(uvDx.xy) > 0.35 && length(uvDy.xy) > 0.35) {
          float duDx = uvDx.y * uvSc.x - uvDx.x * uvSc.y;
          float duDy = uvDy.y * uvSc.x - uvDy.x * uvSc.y;
          vec2 gU = vec2(duDx, duDy);
          if (dot(gU, gU) > 1e-5) {
            tangU = normalize(baseU * gU.x + baseV * gU.y);
          }
        }
        if (length(uvDx.zw) > 0.35 && length(uvDy.zw) > 0.35) {
          float dvDx = uvDx.w * uvSc.z - uvDx.z * uvSc.w;
          float dvDy = uvDy.w * uvSc.z - uvDy.z * uvSc.w;
          vec2 gV = vec2(dvDx, dvDy);
          if (dot(gV, gV) > 1e-5) {
            tangV = normalize(baseU * gV.x + baseV * gV.y);
          }
        }
      }
    }
  }

  vec3 an = abs(nLoc);
  vec3 wTri = pow(an, vec3(4.0));
  wTri /= max(wTri.x + wTri.y + wTri.z, 1e-4);

  if (matId >= 24 && matId <= 48) {
    rough = 0.86;
    if (effStr > 0.01) {
      float uStag, vInRow, blkHash;
      if (hasWrappedUv) {
        float rowHalf = step(0.5, vTile);
        vInRow = fract(vTile * 2.0);
        float uShift = fract(uTile + rowHalf * 0.25);
        uStag = fract(uShift * 2.0);
        vec3 blkCenter = hp + tangU * ((0.5 - uStag) * 1.15) + tangV * ((0.5 - vInRow) * 0.75);
        float colIdx = floor(uShift * 2.0);
        blkHash = fract(vnoise3(blkCenter * 0.34) * 0.65 + hash31(vec3(colIdx * 3.1, rowHalf * 5.7, floor(blkCenter.z * 0.25) * 2.3)) * 0.55);
      } else {
        vec3 sp = hp * 0.72;
        float rowZ = floor(sp.z);
        float stag = mod(rowZ, 2.0) * 0.5;
        uStag = mix(fract(sp.x * 0.55 + stag), fract(sp.y * 0.55 + stag), step(an.y, an.x));
        vInRow = mix(fract(sp.z), fract(sp.y * 0.55), wTri.z);
        blkHash = hash31(vec3(floor(sp.x * 0.55 + stag), floor(sp.y * 0.55 + stag), rowZ));
      }
      float eU = min(uStag, 1.0 - uStag);
      float eV = min(vInRow, 1.0 - vInRow);
      float mortar = smoothstep(0.032, 0.078 + aaW, eU) * smoothstep(0.048, 0.115 + aaW, eV);
      float bevelLip = (smoothstep(0.84, 0.94, vInRow) - smoothstep(0.16, 0.06, vInRow)) * mortar;
      float bevelSide = (smoothstep(0.88, 0.96, uStag) - smoothstep(0.12, 0.04, uStag)) * mortar;
      float blkVar = (blkHash - 0.5) * 0.13;
      float grit = (vnoise3(hp * 2.15) - 0.5) * 0.08;
      albedo *= (1.0 + (blkVar + grit) * effStr) * mix(0.80, 1.03, mix(1.0, mortar, effStr));
      vec3 bump = tangU * (bevelSide * 0.34) + tangV * (bevelLip * 0.38);
      vec3 microG = vec3(
        vnoise3(hp * 2.0 + vec3(0.2, 0, 0)) - vnoise3(hp * 2.0 - vec3(0.2, 0, 0)),
        vnoise3(hp * 2.0 + vec3(0, 0.2, 0)) - vnoise3(hp * 2.0 - vec3(0, 0.2, 0)),
        vnoise3(hp * 2.0 + vec3(0, 0, 0.2)) - vnoise3(hp * 2.0 - vec3(0, 0, 0.2))
      ) * 0.14;
      nLoc = normalize(nLoc + (bump + microG) * effStr);
    }
  } else if (matId >= 56 && matId <= 80) {
    rough = 0.76;
    if (effStr > 0.01) {
      float uW = hasWrappedUv ? uTile * 2.0 : hp.x * 0.4;
      float vW = hasWrappedUv ? fract(vTile * 2.0) : fract(hp.z * 0.45);
      float grain = sin(uW * 12.0 + vnoise3(hp * 0.85) * 4.5) * 0.5 + 0.5;
      float seam = smoothstep(0.03, 0.09 + aaW, min(vW, 1.0 - vW));
      albedo *= mix(0.84, 1.06, mix(0.5, grain * seam, effStr));
      nLoc = normalize(nLoc + tangV * ((seam - 0.5) * 0.26 + (grain - 0.5) * 0.12) * effStr);
    }
  } else if (matId >= 88 && matId <= 112) {
    rough = 0.72;
    sss = 0.52;
    if (effStr > 0.01) {
      float fl = vnoise3(hp * 2.1);
      float fl2 = vnoise3(hp * 4.2 + 11.3);
      float cluster = smoothstep(0.28, 0.72, fl * 0.65 + fl2 * 0.35);
      albedo *= mix(0.82, 1.15, mix(0.5, cluster, effStr));
      vec3 leafG = vec3(fl - 0.5, fl2 - 0.5, (cluster - 0.5)) * (0.36 * effStr);
      nLoc = normalize(nLoc + leafG);
    }
  } else if (matId >= 120 && matId <= 144) {
    rough = 0.44;
    fresnelAmt = 0.12;
    if (effStr > 0.01) {
      float uR = hasWrappedUv ? fract(uTile * 2.0) : fract((hp.x + hp.y) * 0.42);
      float vR = hasWrappedUv ? fract(vTile * 2.0) : fract(hp.z * 0.65);
      float barrel = sin(uR * 3.14159265);
      float barrelSlope = cos(uR * 3.14159265);
      float lip = smoothstep(0.05, 0.14 + aaW, vR);
      vec3 tileCenter = hp + tangU * ((0.5 - uR) * 1.15) + tangV * ((0.5 - vR) * 1.15);
      float tVar = (vnoise3(tileCenter * 0.38) - 0.5) * 0.13;
      albedo *= (1.0 + tVar * effStr) * mix(0.82, 1.08, mix(0.5, (0.45 + 0.55 * barrel) * lip, effStr));
      vec3 tileN = tangU * (barrelSlope * 0.36) + tangV * ((vR < 0.14 ? -0.35 : 0.08));
      nLoc = normalize(nLoc + tileN * effStr);
    }
  } else if (matId >= 152 && matId <= 184) {
    rough = 0.24;
    metal = 0.88;
    fresnelAmt = 0.38;
    if (effStr > 0.01) {
      float brush = (vnoise3(hp * vec3(1.4, 1.4, 5.0)) - 0.5) * 0.10;
      float rivet = hasWrappedUv
        ? smoothstep(0.14 + aaW, 0.05, length(vec2(fract(uTile * 2.0) - 0.5, fract(vTile * 2.0) - 0.5)))
        : 0.0;
      albedo *= (1.0 + (brush + rivet * 0.14) * effStr);
    }
  } else if (matId >= 196 && matId <= 224) {
    rough = 0.08;
    metal = 0.16;
    fresnelAmt = 0.68;
    sss = 0.30;
  } else if (matId >= 232) {
    rough = 0.16;
    fresnelAmt = 0.48;
    sss = 0.85;
  } else if (effStr > 0.01) {
    float strata = sin(hp.z * 0.85 + vnoise3(hp * 0.25) * 3.5) * 0.5 + 0.5;
    float grit = (vnoise3(hp * 2.2) - 0.5) * 0.11;
    albedo *= (1.0 + grit * effStr) * mix(0.92, 1.06, mix(0.5, strata, effStr * 0.7));
    nLoc = normalize(nLoc + tangV * ((strata - 0.5) * 0.22 * effStr));
  }
}

bool traceVoxelDdaHit(
  vec3 roVox, vec3 rdVox,
  out ivec3 outCell, out vec3 outFaceN, out vec3 outHitPos, out float outT, out vec3 outRgb, out float outAlpha
) {
  outCell = ivec3(-1);
  outFaceN = vec3(0.0, 0.0, 1.0);
  outHitPos = vec3(0.0);
  outT = 1e20;
  outRgb = vec3(0.0);
  outAlpha = 0.0;

  vec3 invD = vec3(
    abs(rdVox.x) > 1e-6 ? 1.0 / rdVox.x : 1e20,
    abs(rdVox.y) > 1e-6 ? 1.0 / rdVox.y : 1e20,
    abs(rdVox.z) > 1e-6 ? 1.0 / rdVox.z : 1e20
  );
  vec2 bend = vSliceBend.zw;
  bool hasBend = dot(bend, bend) > 1e-5;
  vec3 bMin = vec3(min(vec2(0.0), bend), vSliceBend.x);
  vec3 bMax = vec3(uVolSize.xy + max(vec2(0.0), bend), vSliceBend.y);
  if (bMax.z <= bMin.z + 1e-4) return false;
  vec3 t0 = (bMin - roVox) * invD;
  vec3 t1 = (bMax - roVox) * invD;
  vec3 tmin = min(t0, t1);
  vec3 tmax = max(t0, t1);
  float tEnter = max(max(tmin.x, tmin.y), max(tmin.z, 0.0));
  float tExit = min(min(tmax.x, tmax.y), tmax.z);
  if (tExit <= tEnter + 1e-4) return false;

  ivec3 volI = ivec3(uVolSize);
  ivec3 cMin = ivec3(0, 0, clamp(int(floor(bMin.z + 1e-4)), 0, volI.z - 1));
  ivec3 cMax = ivec3(volI.x - 1, volI.y - 1, clamp(int(ceil(bMax.z - 1e-4)) - 1, 0, volI.z - 1));
  ivec3 mip2Max = max(volI >> 2, ivec3(1)) - 1;

  if (hasBend) {
    // Piecewise-Linear Chord DDA: K in [2..6] unbent chords -> exact voxel DDA with no 76.8-voxel cap!
    int K = clamp(int(ceil(sqrt(2.0 * length(bend)))), 2, 6);
    float invK = 1.0 / float(K);
    vec3 ubMin = vec3(0.0, 0.0, bMin.z);
    vec3 ubMax = vec3(uVolSize.x, uVolSize.y, bMax.z);

    for (int seg = 0; seg < 6; seg++) {
      if (seg >= K) break;
      float tA = mix(tEnter, tExit, float(seg) * invK);
      float tB = mix(tEnter, tExit, float(seg + 1) * invK);
      vec3 q0 = unbendPos(roVox + rdVox * tA);
      vec3 q1 = unbendPos(roVox + rdVox * tB);
      vec3 dq = q1 - q0;
      if (dot(dq, dq) < 1e-10) continue;

      vec3 invDq = vec3(
        abs(dq.x) > 1e-6 ? 1.0 / dq.x : 1e20,
        abs(dq.y) > 1e-6 ? 1.0 / dq.y : 1e20,
        abs(dq.z) > 1e-6 ? 1.0 / dq.z : 1e20
      );
      vec3 u0 = (ubMin - q0) * invDq;
      vec3 u1 = (ubMax - q0) * invDq;
      vec3 umin = min(u0, u1);
      vec3 umax = max(u0, u1);
      float uEnter = max(max(umin.x, umin.y), max(umin.z, 0.0));
      float uExit = min(min(umax.x, umax.y), min(umax.z, 1.0));
      if (uExit <= uEnter + 1e-5) continue;

      float ue = uEnter + 1e-5;
      vec3 pos = q0 + dq * ue;
      ivec3 cell = clamp(ivec3(floor(pos)), cMin, cMax);
      ivec3 stepDir = ivec3(
        abs(dq.x) > 1e-6 ? (dq.x > 0.0 ? 1 : -1) : 0,
        abs(dq.y) > 1e-6 ? (dq.y > 0.0 ? 1 : -1) : 0,
        abs(dq.z) > 1e-6 ? (dq.z > 0.0 ? 1 : -1) : 0
      );
      vec3 uDelta = abs(invDq);
      vec3 nextB = vec3(cell) + max(vec3(stepDir), vec3(0.0));
      vec3 uMax = (nextB - pos) * invDq;
      if (stepDir.x == 0) uMax.x = 1e20;
      if (stepDir.y == 0) uMax.y = 1e20;
      if (stepDir.z == 0) uMax.z = 1e20;

      vec3 faceN = vec3(0.0, 0.0, 1.0);
      if (uEnter > 1e-5) {
        if (umin.x >= umin.y && umin.x >= umin.z) faceN = vec3(-float(stepDir.x), 0.0, 0.0);
        else if (umin.y >= umin.x && umin.y >= umin.z) faceN = vec3(0.0, -float(stepDir.y), 0.0);
        else faceN = vec3(0.0, 0.0, -float(stepDir.z));
      } else {
        vec3 adq = abs(dq);
        if (adq.x >= adq.y && adq.x >= adq.z) faceN = vec3(-float(stepDir.x), 0.0, 0.0);
        else if (adq.y >= adq.z) faceN = vec3(0.0, -float(stepDir.y), 0.0);
        else faceN = vec3(0.0, 0.0, -float(stepDir.z));
      }

      float uCur = 0.0;
      float uSpan = uExit - ue;
      ivec3 lastOccMacro = ivec3(-1);

      for (int i = 0; i < 160; i++) {
        if (uHasOccMips > 0) {
          ivec3 macro = min(cell >> 2, mip2Max);
          if (macro != lastOccMacro) {
            if (texelFetch(uAlbedoTex, macro, 2).a < 0.5) {
              ivec3 mb0 = macro << 2;
              ivec3 mb1 = ivec3(
                macro.x == mip2Max.x ? volI.x : (macro.x + 1) << 2,
                macro.y == mip2Max.y ? volI.y : (macro.y + 1) << 2,
                macro.z == mip2Max.z ? volI.z : (macro.z + 1) << 2
              );
              vec3 mExitB = vec3(
                stepDir.x > 0 ? float(mb1.x) : float(mb0.x),
                stepDir.y > 0 ? float(mb1.y) : float(mb0.y),
                stepDir.z > 0 ? float(mb1.z) : float(mb0.z)
              );
              vec3 uMacro = (mExitB - pos) * invDq;
              if (stepDir.x == 0) uMacro.x = 1e20;
              if (stepDir.y == 0) uMacro.y = 1e20;
              if (stepDir.z == 0) uMacro.z = 1e20;
              float uSkip;
              if (uMacro.x <= uMacro.y && uMacro.x <= uMacro.z) {
                uSkip = uMacro.x;
                faceN = vec3(-float(stepDir.x), 0.0, 0.0);
                vec3 np = pos + dq * uSkip;
                cell = ivec3(
                  stepDir.x > 0 ? mb1.x : mb0.x - 1,
                  clamp(int(floor(np.y)), max(mb0.y, cMin.y), min(mb1.y - 1, cMax.y)),
                  clamp(int(floor(np.z)), max(mb0.z, cMin.z), min(mb1.z - 1, cMax.z))
                );
              } else if (uMacro.y <= uMacro.z) {
                uSkip = uMacro.y;
                faceN = vec3(0.0, -float(stepDir.y), 0.0);
                vec3 np = pos + dq * uSkip;
                cell = ivec3(
                  clamp(int(floor(np.x)), max(mb0.x, cMin.x), min(mb1.x - 1, cMax.x)),
                  stepDir.y > 0 ? mb1.y : mb0.y - 1,
                  clamp(int(floor(np.z)), max(mb0.z, cMin.z), min(mb1.z - 1, cMax.z))
                );
              } else {
                uSkip = uMacro.z;
                faceN = vec3(0.0, 0.0, -float(stepDir.z));
                vec3 np = pos + dq * uSkip;
                cell = ivec3(
                  clamp(int(floor(np.x)), max(mb0.x, cMin.x), min(mb1.x - 1, cMax.x)),
                  clamp(int(floor(np.y)), max(mb0.y, cMin.y), min(mb1.y - 1, cMax.y)),
                  stepDir.z > 0 ? mb1.z : mb0.z - 1
                );
              }
              uCur = max(uCur, uSkip);
              if (uCur > uSpan || any(lessThan(cell, cMin)) || any(greaterThan(cell, cMax))) break;
              vec3 nb = vec3(cell) + max(vec3(stepDir), vec3(0.0));
              uMax = (nb - pos) * invDq;
              if (stepDir.x == 0) uMax.x = 1e20;
              if (stepDir.y == 0) uMax.y = 1e20;
              if (stepDir.z == 0) uMax.z = 1e20;
              continue;
            }
            lastOccMacro = macro;
          }
        }

        vec4 tex = texelFetch(uAlbedoTex, cell + uAtlasOrigin, 0);
        if (tex.a >= 0.5) {
          float uHit = clamp(ue + uCur, 0.0, 1.0);
          float tHit = mix(tA, tB, uHit);
          vec3 hp = roVox + rdVox * tHit;
          float zn = clamp(hp.z / max(uVolSize.z, 1.0), 0.0, 1.0);
          float dzSlope = 2.0 * zn / max(uVolSize.z, 1.0);
          vec3 bentN = normalize(vec3(faceN.xy, faceN.z - dot(bend, faceN.xy) * dzSlope));
          outCell = cell;
          outFaceN = bentN;
          outHitPos = hp;
          outT = tHit;
          outRgb = tex.rgb;
          outAlpha = tex.a;
          return true;
        }
        if (uMax.x <= uMax.y && uMax.x <= uMax.z) {
          uCur = uMax.x; cell.x += stepDir.x; uMax.x += uDelta.x;
          faceN = vec3(-float(stepDir.x), 0.0, 0.0);
        } else if (uMax.y <= uMax.z) {
          uCur = uMax.y; cell.y += stepDir.y; uMax.y += uDelta.y;
          faceN = vec3(0.0, -float(stepDir.y), 0.0);
        } else {
          uCur = uMax.z; cell.z += stepDir.z; uMax.z += uDelta.z;
          faceN = vec3(0.0, 0.0, -float(stepDir.z));
        }
        if (uCur > uSpan || any(lessThan(cell, cMin)) || any(greaterThan(cell, cMax))) break;
      }
    }
    return false;
  }

  float te = tEnter + 1e-4;
  vec3 pos = roVox + rdVox * te;
  ivec3 cell = clamp(ivec3(floor(pos)), cMin, cMax);
  ivec3 stepDir = ivec3(
    abs(rdVox.x) > 1e-6 ? (rdVox.x > 0.0 ? 1 : -1) : 0,
    abs(rdVox.y) > 1e-6 ? (rdVox.y > 0.0 ? 1 : -1) : 0,
    abs(rdVox.z) > 1e-6 ? (rdVox.z > 0.0 ? 1 : -1) : 0
  );
  vec3 tDelta = abs(invD);
  vec3 nextB = vec3(cell) + max(vec3(stepDir), vec3(0.0));
  vec3 tMax = (nextB - pos) * invD;
  if (stepDir.x == 0) tMax.x = 1e20;
  if (stepDir.y == 0) tMax.y = 1e20;
  if (stepDir.z == 0) tMax.z = 1e20;

  vec3 faceN = vec3(0.0, 0.0, 1.0);
  if (tmin.x >= tmin.y && tmin.x >= tmin.z) faceN = vec3(-float(stepDir.x), 0.0, 0.0);
  else if (tmin.y >= tmin.x && tmin.y >= tmin.z) faceN = vec3(0.0, -float(stepDir.y), 0.0);
  else faceN = vec3(0.0, 0.0, -float(stepDir.z));

  float tCur = 0.0;
  ivec3 lastOccMacro = ivec3(-1);

  for (int i = 0; i < 512; i++) {
    if (uHasOccMips > 0) {
      ivec3 macro = min(cell >> 2, mip2Max);
      if (macro != lastOccMacro) {
        if (texelFetch(uAlbedoTex, macro, 2).a < 0.5) {
          ivec3 mb0 = macro << 2;
          ivec3 mb1 = ivec3(
            macro.x == mip2Max.x ? volI.x : (macro.x + 1) << 2,
            macro.y == mip2Max.y ? volI.y : (macro.y + 1) << 2,
            macro.z == mip2Max.z ? volI.z : (macro.z + 1) << 2
          );
          vec3 mExitB = vec3(
            stepDir.x > 0 ? float(mb1.x) : float(mb0.x),
            stepDir.y > 0 ? float(mb1.y) : float(mb0.y),
            stepDir.z > 0 ? float(mb1.z) : float(mb0.z)
          );
          vec3 tMacro = (mExitB - pos) * invD;
          if (stepDir.x == 0) tMacro.x = 1e20;
          if (stepDir.y == 0) tMacro.y = 1e20;
          if (stepDir.z == 0) tMacro.z = 1e20;
          float tSkip;
          if (tMacro.x <= tMacro.y && tMacro.x <= tMacro.z) {
            tSkip = tMacro.x;
            faceN = vec3(-float(stepDir.x), 0.0, 0.0);
            vec3 np = pos + rdVox * tSkip;
            cell = ivec3(
              stepDir.x > 0 ? mb1.x : mb0.x - 1,
              clamp(int(floor(np.y)), max(mb0.y, cMin.y), min(mb1.y - 1, cMax.y)),
              clamp(int(floor(np.z)), max(mb0.z, cMin.z), min(mb1.z - 1, cMax.z))
            );
          } else if (tMacro.y <= tMacro.z) {
            tSkip = tMacro.y;
            faceN = vec3(0.0, -float(stepDir.y), 0.0);
            vec3 np = pos + rdVox * tSkip;
            cell = ivec3(
              clamp(int(floor(np.x)), max(mb0.x, cMin.x), min(mb1.x - 1, cMax.x)),
              stepDir.y > 0 ? mb1.y : mb0.y - 1,
              clamp(int(floor(np.z)), max(mb0.z, cMin.z), min(mb1.z - 1, cMax.z))
            );
          } else {
            tSkip = tMacro.z;
            faceN = vec3(0.0, 0.0, -float(stepDir.z));
            vec3 np = pos + rdVox * tSkip;
            cell = ivec3(
              clamp(int(floor(np.x)), max(mb0.x, cMin.x), min(mb1.x - 1, cMax.x)),
              clamp(int(floor(np.y)), max(mb0.y, cMin.y), min(mb1.y - 1, cMax.y)),
              stepDir.z > 0 ? mb1.z : mb0.z - 1
            );
          }
          if (any(lessThan(cell, cMin)) || any(greaterThan(cell, cMax))) break;
          tCur = max(tCur, tSkip);
          vec3 nb = vec3(cell) + max(vec3(stepDir), vec3(0.0));
          tMax = (nb - pos) * invD;
          if (stepDir.x == 0) tMax.x = 1e20;
          if (stepDir.y == 0) tMax.y = 1e20;
          if (stepDir.z == 0) tMax.z = 1e20;
          continue;
        }
        lastOccMacro = macro;
      }
    }

    vec4 tex = texelFetch(uAlbedoTex, cell + uAtlasOrigin, 0);
    if (tex.a >= 0.5) {
      outCell = cell;
      outFaceN = faceN;
      outHitPos = pos + rdVox * tCur;
      outT = te + tCur;
      outRgb = tex.rgb;
      outAlpha = tex.a;
      return true;
    }
    if (tMax.x <= tMax.y && tMax.x <= tMax.z) {
      tCur = tMax.x; cell.x += stepDir.x; tMax.x += tDelta.x;
      faceN = vec3(-float(stepDir.x), 0.0, 0.0);
    } else if (tMax.y <= tMax.z) {
      tCur = tMax.y; cell.y += stepDir.y; tMax.y += tDelta.y;
      faceN = vec3(0.0, -float(stepDir.y), 0.0);
    } else {
      tCur = tMax.z; cell.z += stepDir.z; tMax.z += tDelta.z;
      faceN = vec3(0.0, 0.0, -float(stepDir.z));
    }
    if (any(lessThan(cell, cMin)) || any(greaterThan(cell, cMax))) break;
  }
  return false;
}

vec3 computeSdfNormal(vec3 hp) {
  const float e = 0.085;
  return normalize(
    vec3( 1, -1, -1) * sampleSdf(hp + vec3( e, -e, -e)) +
    vec3(-1, -1,  1) * sampleSdf(hp + vec3(-e, -e,  e)) +
    vec3(-1,  1, -1) * sampleSdf(hp + vec3(-e,  e, -e)) +
    vec3( 1,  1,  1) * sampleSdf(hp + vec3( e,  e,  e))
  );
}

bool intersectSmoothSdfRay(
  vec3 roVox, vec3 rdN, float nearThresh,
  out vec3 outHp, out float outT, out float outMinD, out bool outNearMiss
) {
  outHp = vec3(0.0);
  outT = 1e20;
  outMinD = 1e9;
  outNearMiss = false;

  vec3 invD = 1.0 / mix(rdN, vec3(1e-6), lessThan(abs(rdN), vec3(1e-6)));
  vec2 bend = vSliceBend.zw;
  vec3 bMin = vec3(min(vec2(0.0), bend) - 0.35, vSliceBend.x - 0.25);
  vec3 bMax = vec3(uVolSize.xy + max(vec2(0.0), bend) + 0.35, vSliceBend.y + 0.25);
  if (bMax.z <= bMin.z + 1e-4) return false;
  vec3 t0 = (bMin - roVox) * invD;
  vec3 t1 = (bMax - roVox) * invD;
  float tEnter = max(max(min(t0.x, t1.x), min(t0.y, t1.y)), max(min(t0.z, t1.z), 0.0));
  float tExit = min(min(max(t0.x, t1.x), max(t0.y, t1.y)), max(t0.z, t1.z));
  if (tExit <= tEnter + 1e-4) return false;

  float stepMul = 0.78 / (1.0 + length(bend) * 2.0 / max(uVolSize.z, 1.0));
  float s = tEnter;
  float sPrev = tEnter;
  float dPrev = 1e9;
  for (int i = 0; i < 96; i++) {
    vec3 p = roVox + rdN * s;
    float d = sampleSdf(p);
    outMinD = min(outMinD, d);
    if (d > dPrev + 0.025 && dPrev < nearThresh) {
      outNearMiss = true;
    }
    if (d <= 0.015) {
      float lo = sPrev;
      float hi = s;
      for (int b = 0; b < 4; b++) {
        float mid = 0.5 * (lo + hi);
        if (sampleSdf(roVox + rdN * mid) <= 0.0) hi = mid;
        else lo = mid;
      }
      outT = hi;
      outHp = roVox + rdN * hi;
      return true;
    }
    dPrev = d;
    sPrev = s;
    s += max(d * stepMul, 0.08);
    if (s > tExit) break;
  }
  return false;
}

void shadeSmoothSdfHit(
  vec3 hp, vec3 nLocIn, float pxVox, vec2 baseNdc, vec3 viewDirW, mat3 normalMat, vec3 sunLocal,
  bool doSelfShadow, float emisBoost, vec3 instTintLin, float treadShade,
  out vec3 outLin, out vec3 outWorldN, out float outEmis
) {
  vec3 nLoc = nLocIn;

  float curv = (uSdfIsFloat > 0.5)
    ? clamp((sampleSdf(hp + nLoc * 0.38) + sampleSdf(hp - nLoc * 0.38)) * 2.8, -1.0, 1.0)
    : 0.0;

  vec3 hpSample = clamp(unbendPos(hp - nLoc * 0.25), vec3(0.5), uVolSize - 0.5);
  vec3 uv = volToAtlasUv(hpSample);
  ivec3 ic = clamp(ivec3(floor(hpSample)), ivec3(0), ivec3(uVolSize) - 1);
  vec2 emMat = texelFetch(uEmisTex, ic + uAtlasOrigin, 0).rg;
  float ef = emMat.r;
  int matId = int(floor(emMat.g * 255.0 + 0.5));
  // Always textureLod(..., 0.0) so trilinear never samples max-alpha occupancy mip 1/2!
  vec3 albedoLin = textureLod(uAlbedoTex, uv, 0.0).rgb;
  vec3 albedoNear = texelFetch(uAlbedoTex, ic + uAtlasOrigin, 0).rgb;
  float linMix = (matId == 0 || matId >= 232) ? 0.62 : 0.14;
  vec3 albedo = mix(albedoNear, albedoLin, linMix);

  float reliefWeight = uMicroRelief * clamp(1.0 - uStyleDial * 1.15, 0.0, 1.0);
  float rough, metal, sss, fresnelAmt;
  applyMaterialRelief(hpSample, uv, ic, pxVox, nLoc, albedo, matId, reliefWeight, rough, metal, sss, fresnelAmt);

  if (ef < 0.25) {
    albedo *= (1.0 + max(0.0, curv) * 0.10);
  }

  if (uStyleDial > 0.25) {
    vec3 an = abs(nLoc);
    vec3 snapN = (an.x >= an.y && an.x >= an.z) ? vec3(sign(nLoc.x), 0.0, 0.0)
      : (an.y >= an.z) ? vec3(0.0, sign(nLoc.y), 0.0)
      : vec3(0.0, 0.0, sign(nLoc.z));
    float snapT = smoothstep(0.25, 0.85, uStyleDial) * 0.72;
    nLoc = normalize(mix(nLoc, snapN, snapT));
  }

  vec3 worldN = normalize(normalMat * nLoc);
  float ao = (uSdfIsFloat > 0.5)
    ? computeSdfAo(hp, nLoc)
    : (uAoInAlpha > 0 ? clamp((textureLod(uAlbedoTex, uv, 0.0).a - 0.5) * 2.0, 0.0, 1.0) : texture(uNormalTex, uv).a);
  ao = clamp(ao * (1.0 - max(0.0, -curv) * 0.24), 0.28, 1.0);

  vec3 worldPos = vec3(0.0);
  bool needWorldPos = (uShadowParams.x > 0.5 || uTiledLightCount > 0);
  if (needWorldPos) {
    float clipZ = dot(vVoxToClipZ, vec4(hp, 1.0));
    float clipW = dot(vVoxToClipW, vec4(hp, 1.0));
    vec4 wp4 = uInvViewProj * vec4(baseNdc, clipZ / clipW, 1.0);
    worldPos = wp4.xyz / wp4.w;
  }

  float mapVis = (uShadowParams.x > 0.5 && ef < 0.5 && uShadeStyle != 2)
    ? sampleShadowPcf(worldPos, worldN)
    : 1.0;

  float selfSh = 0.0;
  if (doSelfShadow && ef < 0.5 && uShadeStyle != 2 && dot(worldN, uSunDir) > -0.25) {
    float litSoft = (uSdfIsFloat > 0.5)
      ? traceSoftSdfShadow(hp + nLoc * 0.35, sunLocal)
      : (traceLocalShadow(hpSample + nLoc * 0.35, sunLocal) ? 0.0 : 1.0);
    selfSh = 1.0 - litSoft;
  }

  vec3 baseLin = srgbToLin(clamp(albedo, 0.0, 1.0)) * instTintLin * mix(1.0, TREAD_SHADE, treadShade);
  ef = evalBlinkEmissive(ef, matId, baseLin);
  float nightW = max(0.0, (uTimeOfDay - 0.48) / 0.52);
  vec3 shaded = shadeVoxel(baseLin, worldN, ao, ef, selfSh, mapVis, false, emisBoost);

  float specMask = max(metal, smoothstep(0.36, 0.08, rough));
  if (specMask > 0.01) {
    float ndotl = max(0.0, dot(worldN, uSunDir));
    vec3 Hsun = normalize(uSunDir + viewDirW);
    float shin = mix(28.0, 110.0, 1.0 - rough);
    float sunVis = min(1.0 - selfSh * 0.85, mapVis);
    float sunSpec = pow(max(0.0, dot(worldN, Hsun)), shin) * sunVis * ndotl;
    vec3 specCol = mix(vec3(1.0, 0.98, 0.92), baseLin * 1.45, metal);
    shaded += specCol * sunSpec * specMask * 0.85 * (1.0 - nightW * 0.55);

    float fres = pow(1.0 - max(0.0, dot(worldN, viewDirW)), 3.6) * fresnelAmt * specMask;
    vec3 skyRim = mix(vec3(0.55, 0.78, 1.0), vec3(0.16, 0.36, 0.62), nightW);
    shaded += skyRim * fres * ao * 0.50;
  }

  if (uTiledLightCount > 0) {
    shaded += evalTiledLights(worldPos, worldN, viewDirW, rough, metal, baseLin) * mix(0.65, 1.0, ao);
  }

  outLin = shaded;
  outWorldN = worldN;
  outEmis = ef;
}

vec3 computeViewDirW(vec2 baseNdc) {
  vec4 nearW = uInvViewProj * vec4(baseNdc, -1.0, 1.0); nearW /= nearW.w;
  vec4 farW  = uInvViewProj * vec4(baseNdc,  1.0, 1.0); farW  /= farW.w;
  return normalize(nearW.xyz - farW.xyz);
}

void main() {
  if (uDebugOverlay == 5) {
    outColor = vec4(0.0, uOverdrawUnit, 0.0, 1.0);
    outAux = vec4(0.0);
    return;
  }
  int flagsBits = int(vFlags.x + 0.5);
  bool doSelfShadow = (flagsBits & 1) != 0;
  bool outlineOn = (flagsBits & 2) != 0;
  int iModeA = (flagsBits >> 2) & 3;
  int iModeB = (flagsBits >> 4) & 3;
  int tintPacked = int(vFlags.y + 0.5);
  vec3 instTintSrgb = vec3(
    float(tintPacked & 127),
    float((tintPacked >> 7) & 127),
    float((tintPacked >> 14) & 127)
  ) / 127.0;
  vec3 instTintLin = srgbToLin(instTintSrgb);
  float hitFlash = clamp(vFlags.z, 0.0, 1.0);
  float instAlpha = clamp(vFlags.w, 0.0, 1.0);
  if (instAlpha <= 0.004) discard;

  int mode = (uSplitX >= 0.0 && (gl_FragCoord.x / uResolution.x) < uSplitX) ? iModeA : iModeB;
  bool isLegacy = (mode == 0);
  bool smoothSdf = (mode == 2);
  int spp = (isLegacy || uDebugOverlay >= 4) ? 1 : int(vMeta.w + 0.5);
  float objIdNorm = vMeta.x;
  float emisBoost = vMeta.y;
  float normSmooth = vMeta.z;
  float treadShade = vNorm0.w;
  vec3 sunLocal = vSunAndScale.xyz;
  float voxWorldScale = vSunAndScale.w;
  mat3 normalMat = mat3(vNorm0.xyz, vNorm1, vNorm2);

  vec2 basePx = gl_FragCoord.xy;
  if (isLegacy) {
    float blk = max(3.0, floor(min(uResolution.x, uResolution.y) / 145.0));
    basePx = (floor(basePx / blk) + 0.5) * blk;
  }

  vec2 baseNdc = (basePx / uResolution) * 2.0 - 1.0;
  vec4 xyBase = vClipCol0 * baseNdc.x + vClipCol1 * baseNdc.y + vClipCol3;
  vec4 nearBase = xyBase - vClipCol2;
  vec4 farBase  = xyBase + vClipCol2;
  vec4 dVoxDx   = vClipCol0 * (2.0 / uResolution.x);
  vec4 dVoxDy   = vClipCol1 * (2.0 / uResolution.y);

  bool useSmoothSdf = smoothSdf && (uStyleDial < 0.88);

  vec3 accLin = vec3(0.0);
  vec3 accNorm = vec3(0.0);
  vec3 accBaseLin = vec3(0.0);
  float accAo = 0.0;
  float accEmis = 0.0;
  float hits = 0.0;
  float minT = 1e20;
  vec3 bestVoxHit = vec3(0.0);

  if (useSmoothSdf) {
    vec3 ro0 = nearBase.xyz / nearBase.w;
    vec3 far0 = farBase.xyz / farBase.w;
    vec3 rd0 = normalize(far0 - ro0);

    vec4 nX = nearBase + dVoxDx; nX /= nX.w;
    vec4 fX = farBase  + dVoxDx; fX /= fX.w;
    vec3 rdX = normalize(fX.xyz - nX.xyz);
    vec4 nY = nearBase + dVoxDy; nY /= nY.w;
    vec4 fY = farBase  + dVoxDy; fY /= fY.w;
    vec3 rdY = normalize(fY.xyz - nY.xyz);

    float tEst = max(1.0, dot(uVolSize * 0.5 - ro0, rd0));
    float pxVoxEst = max(
      length((nX.xyz + rdX * tEst) - (ro0 + rd0 * tEst)),
      length((nY.xyz + rdY * tEst) - (ro0 + rd0 * tEst))
    );

    vec3 hp0; float t0; float minD0; bool nearMiss0;
    bool hit0 = intersectSmoothSdfRay(ro0, rd0, pxVoxEst * 2.1 + 0.55, hp0, t0, minD0, nearMiss0);

    if (spp <= 1) {
      if (!hit0) discard;
      vec3 viewDirW = computeViewDirW(baseNdc);
      vec3 dxAtT = (nX.xyz + rdX * t0) - hp0;
      vec3 dyAtT = (nY.xyz + rdY * t0) - hp0;
      float pxVox = max(length(dxAtT), length(dyAtT));
      vec3 nLoc0 = computeSdfNormal(hp0);
      vec3 cLin; vec3 wN; float em;
      shadeSmoothSdfHit(hp0, nLoc0, pxVox, baseNdc, viewDirW, normalMat, sunLocal, doSelfShadow, emisBoost, instTintLin, treadShade, cLin, wN, em);
      accLin = cLin;
      accNorm = wN;
      accEmis = em;
      hits = 1.0;
      minT = t0;
      bestVoxHit = hp0;
    } else {
      if (!hit0 && minD0 >= pxVoxEst * 2.2 + 0.65) discard;

      bool needSubpixel = !hit0 || nearMiss0;
      vec3 nLoc0 = vec3(0.0, 0.0, 1.0);
      float pxVox = pxVoxEst;
      if (hit0) {
        vec3 dxAtT = (nX.xyz + rdX * t0) - hp0;
        vec3 dyAtT = (nY.xyz + rdY * t0) - hp0;
        pxVox = max(length(dxAtT), length(dyAtT));
        nLoc0 = computeSdfNormal(hp0);
        float ndr = dot(rd0, nLoc0);
        if (abs(ndr) < 0.36) {
          needSubpixel = true;
        } else if (!needSubpixel) {
          vec3 tStepX = (dxAtT - rd0 * (dot(dxAtT, nLoc0) / ndr)) * 0.62;
          vec3 tStepY = (dyAtT - rd0 * (dot(dyAtT, nLoc0) / ndr)) * 0.62;
          float edgeLim = pxVox * 0.14 + 0.08;
          if (
            abs(sampleSdf(hp0 + tStepX)) > edgeLim ||
            abs(sampleSdf(hp0 - tStepX)) > edgeLim ||
            abs(sampleSdf(hp0 + tStepY)) > edgeLim ||
            abs(sampleSdf(hp0 - tStepY)) > edgeLim
          ) {
            needSubpixel = true;
          }
        }
      }

      if (!needSubpixel) {
        vec3 viewDirW = computeViewDirW(baseNdc);
        vec3 cLin; vec3 wN; float em;
        shadeSmoothSdfHit(hp0, nLoc0, pxVox, baseNdc, viewDirW, normalMat, sunLocal, doSelfShadow, emisBoost, instTintLin, treadShade, cLin, wN, em);
        accLin = cLin * float(spp);
        accNorm = wN * float(spp);
        accEmis = em * float(spp);
        hits = float(spp);
        minT = t0;
        bestVoxHit = hp0;
      } else {
        float maxT = -1.0;
        vec3 farHp = vec3(0.0);
        float subNearThresh = 0.0;
        for (int i = 0; i < 8; i++) {
          if (i >= spp) break;
          vec2 off = getRgssOffset(i, spp);
          vec4 delta = dVoxDx * off.x + dVoxDy * off.y;
          vec4 nearV = nearBase + delta; nearV /= nearV.w;
          vec4 farV  = farBase  + delta; farV  /= farV.w;
          vec3 roV = nearV.xyz;
          vec3 rdV = normalize(farV.xyz - nearV.xyz);
          vec3 hpS; float tS; float mdS; bool nmS;
          if (intersectSmoothSdfRay(roV, rdV, subNearThresh, hpS, tS, mdS, nmS)) {
            hits += 1.0;
            if (tS < minT) {
              minT = tS;
              bestVoxHit = hpS;
            }
            if (tS > maxT) {
              maxT = tS;
              farHp = hpS;
            }
          }
        }
        if (hits < 0.5) discard;

        vec3 viewDirW = computeViewDirW(baseNdc);
        vec3 dxBest = (nX.xyz + rdX * minT) - bestVoxHit;
        vec3 dyBest = (nY.xyz + rdY * minT) - bestVoxHit;
        float pxBest = max(length(dxBest), length(dyBest));
        vec3 nBest = (hit0 && length(bestVoxHit - hp0) < 0.05) ? nLoc0 : computeSdfNormal(bestVoxHit);
        vec3 cNear; vec3 wNear; float eNear;
        shadeSmoothSdfHit(bestVoxHit, nBest, pxBest, baseNdc, viewDirW, normalMat, sunLocal, doSelfShadow, emisBoost, instTintLin, treadShade, cNear, wNear, eNear);

        if (hits > 1.5 && (maxT - minT) > pxBest * 2.5) {
          vec3 nFar = computeSdfNormal(farHp);
          vec3 cFar; vec3 wFar; float eFar;
          shadeSmoothSdfHit(farHp, nFar, pxBest, baseNdc, viewDirW, normalMat, sunLocal, doSelfShadow, emisBoost, instTintLin, treadShade, cFar, wFar, eFar);
          float fgW = (hit0 && abs(t0 - minT) < abs(t0 - maxT)) ? 0.62 : 0.38;
          accLin = mix(cFar, cNear, fgW) * hits;
          accNorm = normalize(mix(wFar, wNear, fgW)) * hits;
          accEmis = mix(eFar, eNear, fgW) * hits;
        } else {
          accLin = cNear * hits;
          accNorm = wNear * hits;
          accEmis = eNear * hits;
        }
      }
    }
  } else {
    ivec3 cCell = ivec3(-1);
    vec3 cFace = vec3(0.0);
    vec3 cBaseLin = vec3(0.0);
    vec3 cWorldN = vec3(0.0, 1.0, 0.0);
    float cAo = 1.0;
    float cEmis = 0.0;
    vec3 cShadedLin = vec3(0.0);
    float nBlend = (normSmooth >= 0.0) ? clamp(normSmooth, 0.0, 1.0) : ((uStyle == 0 || uStyle == 3 || uStyle == 4 || isLegacy) ? 0.24 : 0.45);
    bool fastAlphaAo = (uAoInAlpha > 0 && (nBlend <= 0.001 || uHasNormTex < 0.5));

    for (int i = 0; i < 8; i++) {
      if (i >= spp) break;
      vec2 off = getRgssOffset(i, spp);
      vec4 delta = dVoxDx * off.x + dVoxDy * off.y;
      vec4 nearV = nearBase + delta; nearV /= nearV.w;
      vec4 farV  = farBase  + delta; farV  /= farV.w;
      vec3 roV = nearV.xyz;
      vec3 rdV = normalize(farV.xyz - nearV.xyz);

      ivec3 hitCell; vec3 faceN; vec3 hitPos; float tHit; vec3 albedoRgb; float hitAlpha;
      if (traceVoxelDdaHit(roV, rdV, hitCell, faceN, hitPos, tHit, albedoRgb, hitAlpha)) {
        bool sameCell = (hitCell == cCell && all(equal(faceN, cFace)));
        if (!sameCell) {
          ivec3 atlasCell = hitCell + uAtlasOrigin;
          vec2 emMat = texelFetch(uEmisTex, atlasCell, 0).rg;
          cEmis = emMat.r;
          int matId = int(floor(emMat.g * 255.0 + 0.5));
          if (fastAlphaAo) {
            cWorldN = normalize(normalMat * faceN);
            cAo = clamp((hitAlpha - 0.5) * 2.0, 0.0, 1.0);
          } else {
            vec4 na = texelFetch(uNormalTex, atlasCell, 0);
            vec3 smoothN = normalize(na.xyz * 2.0 - 1.0);
            vec3 nLoc = normalize(mix(faceN, smoothN, uHasNormTex > 0.5 ? nBlend : 0.0));
            cWorldN = normalize(normalMat * nLoc);
            cAo = (uAoInAlpha > 0) ? clamp((hitAlpha - 0.5) * 2.0, 0.0, 1.0) : na.a;
          }
          cBaseLin = srgbToLin(albedoRgb) * instTintLin * mix(1.0, TREAD_SHADE, treadShade);
          cEmis = evalBlinkEmissive(cEmis, matId, cBaseLin);
          float cNdotL = dot(cWorldN, uSunDir);
          float selfSh = (doSelfShadow && !isLegacy && cEmis < 0.5 && uShadeStyle != 2 && cNdotL > -0.28)
            ? (traceLocalShadow(unbendPos(hitPos) + faceN * 0.08, sunLocal) ? 1.0 : 0.0)
            : 0.0;
          cShadedLin = shadeVoxel(cBaseLin, cWorldN, cAo, cEmis, selfSh, 1.0, isLegacy, emisBoost);
          cCell = hitCell;
          cFace = faceN;
        }
        accLin += cShadedLin;
        accNorm += cWorldN;
        accEmis += cEmis;
        accBaseLin += cBaseLin;
        accAo += cAo;
        hits += 1.0;
        if (tHit < minT) {
          minT = tHit;
          bestVoxHit = hitPos;
        }
      }
    }
  }

  if (hits < 0.5) discard;

  float cov = (hits / float(spp)) * instAlpha;
  vec3 avgLin = accLin / hits;
  vec3 avgN = normalize(accNorm / hits);
  float avgEm = accEmis / hits;
  float worldDist = minT * voxWorldScale;

  vec4 bvh = vec4(bestVoxHit, 1.0);
  float bestNdcZ = dot(vVoxToClipZ, bvh) / dot(vVoxToClipW, bvh);
  float fragDepth = clamp(bestNdcZ * 0.5 + 0.5, 0.0, 0.99997);

  // Focus cutout translucency / art-pixel Bayer 4x4 dissolve (0 cost when vCutoutMask == 0!)
  bool inCutoutRim = false;
  if (vCutoutMask != 0 && uDebugOverlay == 0) {
    float cutoutKeep = 1.0;
    bool useSmoothCut = false;
    for (int fi = 0; fi < 8; fi++) {
      if ((vCutoutMask & (1 << fi)) == 0) continue;
      vec4 fScr = uFocusScreen[fi];
      if (fragDepth >= fScr.z - 0.0005) continue;
      vec4 fPar = uFocusParams[fi];
      vec2 rel = (gl_FragCoord.xy - fScr.xy) / max(vec2(fScr.w, fPar.x), vec2(1.0));
      float d = length(rel);
      if (d < 1.15) {
        inCutoutRim = true;
        float t = smoothstep(0.45, 1.08, d);
        float k = mix(fPar.y, 1.0, t);
        if (k < cutoutKeep) {
          cutoutKeep = k;
          useSmoothCut = fPar.z > 0.5;
        }
      }
    }
    if (cutoutKeep < 0.999) {
      if (useSmoothCut) {
        cov *= cutoutKeep;
        if (cov <= 0.004) discard;
      } else {
        float artPx = max(1.0, floor(min(uResolution.x, uResolution.y) / 360.0));
        ivec2 bp = ivec2(floor(gl_FragCoord.xy / artPx)) & 3;
        const float bayer4[16] = float[16](
           0.0 / 16.0,  8.0 / 16.0,  2.0 / 16.0, 10.0 / 16.0,
          12.0 / 16.0,  4.0 / 16.0, 14.0 / 16.0,  6.0 / 16.0,
           3.0 / 16.0, 11.0 / 16.0,  1.0 / 16.0,  9.0 / 16.0,
          15.0 / 16.0,  7.0 / 16.0, 13.0 / 16.0,  5.0 / 16.0
        );
        if (cutoutKeep <= bayer4[bp.y * 4 + bp.x]) discard;
      }
    }
  }

  if (!useSmoothSdf && !isLegacy && (uShadowParams.x > 0.5 || uTiledLightCount > 0)) {
    vec4 wp4 = uInvViewProj * vec4(baseNdc, bestNdcZ, 1.0);
    vec3 worldPos = wp4.xyz / wp4.w;
    if (uShadowParams.x > 0.5 && avgEm < 0.5 && uShadeStyle != 2) {
      float mapVis = sampleShadowPcf(worldPos, avgN);
      float sunFacing = smoothstep(-0.15, 0.25, dot(avgN, uSunDir));
      float shAmt = (1.0 - mapVis) * sunFacing * (1.0 - avgEm * 0.9);
      avgLin = mix(avgLin, avgLin * srgbToLin(vec3(0.56, 0.63, 0.78)), shAmt);
    }
    if (uTiledLightCount > 0) {
      vec3 viewDirW = computeViewDirW(baseNdc);
      avgLin += evalTiledLights(worldPos, avgN, viewDirW, 0.78, 0.0, accBaseLin / hits) * mix(0.65, 1.0, accAo / hits);
    }
  }

  bool arcade = (uStyle == 0 || uStyle == 3);
  bool miniDay = (uStyle == 4);
  float sunsetW = max(0.0, 1.0 - abs(uTimeOfDay - 0.5) * 2.4);
  float nightW = max(0.0, (uTimeOfDay - 0.48) / 0.52);
  vec3 dayHor = miniDay ? vec3(0.89, 0.89, 0.88) : (arcade ? vec3(0.66, 0.86, 0.99) : vec3(0.76, 0.89, 0.98));
  vec3 horCol = mix(mix(dayHor, vec3(0.99, 0.56, 0.34), sunsetW), vec3(0.08, 0.13, 0.26), nightW);
  float fogStart = arcade || miniDay ? 115.0 : 45.0;
  float fogT = uFogDensity <= 0.001
    ? 0.0
    : clamp(1.0 - exp(-pow(max(0.0, worldDist - fogStart) * (arcade ? 0.0040 : 0.0046) * uFogDensity, 1.6)), 0.0, 0.92);
  vec3 finalSrgb = mix(linToSrgb(avgLin), horCol, fogT * (1.0 - avgEm * 0.7));
  if (hitFlash > 0.001) {
    finalSrgb = mix(finalSrgb, vec3(1.0), hitFlash);
  }

  if (uDebugOverlay == 1) finalSrgb = avgN * 0.5 + 0.5;
  else if (uDebugOverlay == 2) finalSrgb = vec3(clamp(1.0 - worldDist / 220.0, 0.0, 1.0));
  else if (uDebugOverlay == 3) finalSrgb = vec3(fract(objIdNorm * 7.3), fract(objIdNorm * 13.7), fract(objIdNorm * 23.1));

  gl_FragDepth = fragDepth;

  if (uDebugOverlay == 4) {
    outColor = vec4(uOverdrawUnit, 0.0, 0.0, 1.0);
    outAux = vec4(0.0);
    return;
  }

  outColor = vec4(finalSrgb, cov);
  float bloomSignal = clamp((avgEm - 0.34) * 1.52, 0.0, 1.0);
  outAux = vec4((outlineOn && !inCutoutRim) ? objIdNorm : 0.0, bloomSignal, isLegacy ? 1.0 : 0.0, cov);
}`,No=`#version 300 es
precision highp float;
precision highp int;

layout(location = 0) in vec3 aUnitPos;
layout(location = 1) in vec4 aPosScaleX;
layout(location = 2) in vec4 aRotQuat;
layout(location = 3) in vec4 aScaleYZMeta;
layout(location = 4) in vec4 aFlags;
layout(location = 5) in vec4 aSliceSway;
layout(location = 6) in vec4 aExtra;

uniform mat4 uViewProj;
uniform mat4 uInvViewProj;
uniform vec3 uVolSize;
uniform vec3 uAssetPivot;
uniform float uVoxelScale;
uniform float uTreadCutHeight;
uniform vec4 uFrustumPlanes[6];
uniform float uUseVsFrustum;

${zi}
${_o}

flat out vec4 vVoxToClipZ;
flat out vec4 vVoxToClipW;
flat out vec4 vClipCol0;
flat out vec4 vClipCol1;
flat out vec4 vClipCol2;
flat out vec4 vClipCol3;
flat out vec4 vSliceBend;
flat out int vShadowMode;

void main() {
  int packedBits = int(aFlags.x + 0.5);
  bool castShadow = ((packedBits >> 7) & 1) != 0;
  if (!castShadow || aFlags.w < 0.25) {
    gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
    return;
  }

  vec3 worldPosEnt = aPosScaleX.xyz;
  vec3 sc = vec3(
    safeScaleComp(aPosScaleX.w),
    safeScaleComp(aScaleYZMeta.x),
    safeScaleComp(aScaleYZMeta.y)
  );
  vec3 absSc = abs(sc);
  float vs = max(uVoxelScale, 1e-5);
  mat3 R = mat3FromQuat(aRotQuat);

  mat3 M = mat3(
    R[0] * (sc.x * vs),
    -R[2] * (sc.z * vs),
    R[1] * (sc.y * vs)
  );
  vec3 M_t = worldPosEnt - M * uAssetPivot;

  vec3 invS = vec3(1.0 / (sc.x * vs), 1.0 / (sc.y * vs), 1.0 / (sc.z * vs));
  mat3 W = transpose(mat3(R[0] * invS.x, -R[2] * invS.z, R[1] * invS.y));
  vec3 W_t = uAssetPivot - W * worldPosEnt;

  vec2 bend = vec2(aSliceSway.w, aExtra.w);
  float zMinFrac = clamp(aSliceSway.x, 0.0, 1.0);
  float zMaxFrac = clamp(aSliceSway.y, 0.0, 1.0);
  float signedSway = aSliceSway.z;
  if (abs(signedSway) > 1e-4) {
    float swayAmp = abs(signedSway);
    vec4 wp = evalWindAndPushers(worldPosEnt);
    float flutter = 0.08 * uWindDirStrTime.z * sin(uWindDirStrTime.w * uWindGustParams.z + aExtra.z);
    vec2 leanXZ = wp.xy + uWindDirStrTime.xy * flutter;
    float totalWorldH = max(uVolSize.z * vs * absSc.y, 1e-4);
    vec2 dispWorldXZ = leanXZ * (swayAmp * totalWorldH);
    float maxWorldDisp = totalWorldH * 0.85;
    float dLen = length(dispWorldXZ);
    if (dLen > maxWorldDisp && dLen > 1e-5) {
      dispWorldXZ *= maxWorldDisp / dLen;
    }
    bend += (W * vec3(dispWorldXZ.x, 0.0, dispWorldXZ.y)).xy;

    if (signedSway < 0.0 && wp.w > 1e-4) {
      float cutH = max(uTreadCutHeight, 0.05);
      float treadFactor = clamp(wp.w / cutH, 0.0, 1.5);
      if (treadFactor > 0.01) {
        zMaxFrac = min(zMaxFrac, clamp((cutH / treadFactor) / totalWorldH, 0.0, 1.0));
      }
    }
  }

  float zMin = zMinFrac * uVolSize.z;
  float zMax = zMaxFrac * uVolSize.z;
  if (zMax <= zMin + 1e-4) {
    gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
    return;
  }

  if (uUseVsFrustum > 0.5) {
    float maxSc = max(absSc.x, max(absSc.y, absSc.z));
    float bendPad = length(bend);
    vec3 rAxis = max(abs(uAssetPivot), abs(uVolSize - uAssetPivot)) + vec3(bendPad, bendPad, 0.0);
    float boundR = length(rAxis) * vs * maxSc * 1.15;
    for (int pi = 0; pi < 6; pi++) {
      vec4 pl = uFrustumPlanes[pi];
      if (dot(pl.xyz, worldPosEnt) + pl.w < -boundR) {
        gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
        return;
      }
    }
  }

  mat4 v2w = mat4(vec4(M[0], 0.0), vec4(M[1], 0.0), vec4(M[2], 0.0), vec4(M_t, 1.0));
  mat4 w2v = mat4(vec4(W[0], 0.0), vec4(W[1], 0.0), vec4(W[2], 0.0), vec4(W_t, 1.0));
  mat4 voxToClip = uViewProj * v2w;
  mat4 clipToVox = w2v * uInvViewProj;

  vec3 pad = vec3(0.45);
  vec3 bMin = vec3(min(vec2(0.0), bend) - pad.xy, zMin - pad.z);
  vec3 bMax = vec3(uVolSize.xy + max(vec2(0.0), bend) + pad.xy, zMax + pad.z);
  gl_Position = voxToClip * vec4(mix(bMin, bMax, aUnitPos), 1.0);

  vVoxToClipZ = vec4(voxToClip[0].z, voxToClip[1].z, voxToClip[2].z, voxToClip[3].z);
  vVoxToClipW = vec4(voxToClip[0].w, voxToClip[1].w, voxToClip[2].w, voxToClip[3].w);
  vClipCol0 = clipToVox[0];
  vClipCol1 = clipToVox[1];
  vClipCol2 = clipToVox[2];
  vClipCol3 = clipToVox[3];
  vSliceBend = vec4(zMin, zMax, bend);
  vShadowMode = (packedBits >> 4) & 3;
}`,Wo=`#version 300 es
precision highp float;
precision highp int;
precision highp sampler3D;

uniform sampler3D uAlbedoTex;
uniform sampler3D uSdfTex;
uniform vec2 uResolution;
uniform vec3 uVolSize;
uniform ivec3 uAtlasOrigin;
uniform vec3 uAtlasSize;
uniform int uHasOccMips;
uniform float uSdfRange;
uniform float uSdfIsFloat;
uniform float uStyleDial;

flat in vec4 vVoxToClipZ;
flat in vec4 vVoxToClipW;
flat in vec4 vClipCol0;
flat in vec4 vClipCol1;
flat in vec4 vClipCol2;
flat in vec4 vClipCol3;
flat in vec4 vSliceBend;
flat in int vShadowMode;

vec3 volToAtlasUv(vec3 q) {
  vec3 clamped = clamp(q, vec3(0.5), uVolSize - vec3(0.5));
  return (vec3(uAtlasOrigin) + clamped) / max(uAtlasSize, vec3(1.0));
}

vec3 unbendPos(vec3 p) {
  vec2 b = vSliceBend.zw;
  if (dot(b, b) <= 1e-5) return p;
  float zn = clamp(p.z / max(uVolSize.z, 1.0), 0.0, 1.0);
  return vec3(p.xy - b * (zn * zn), p.z);
}

float sampleShadowSdf(vec3 p) {
  vec3 q = unbendPos(p);
  vec3 bMin = vec3(0.0, 0.0, vSliceBend.x);
  vec3 bMax = vec3(uVolSize.x, uVolSize.y, vSliceBend.y);
  vec3 dBoxV = max(bMin - q, q - bMax);
  float dBox = max(max(dBoxV.x, dBoxV.y), dBoxV.z);
  float raw = texture(uSdfTex, volToAtlasUv(q)).r;
  float d = (uSdfIsFloat > 0.5) ? raw : (raw - 128.0 / 255.0) * (255.0 / 127.0) * uSdfRange;
  return max(d, dBox);
}

bool traceShadowDda(vec3 roVox, vec3 rdVox, out vec3 outHitPos) {
  outHitPos = vec3(0.0);
  vec3 invD = vec3(
    abs(rdVox.x) > 1e-6 ? 1.0 / rdVox.x : 1e20,
    abs(rdVox.y) > 1e-6 ? 1.0 / rdVox.y : 1e20,
    abs(rdVox.z) > 1e-6 ? 1.0 / rdVox.z : 1e20
  );
  vec2 bend = vSliceBend.zw;
  bool hasBend = dot(bend, bend) > 1e-5;
  vec3 bMin = vec3(min(vec2(0.0), bend), vSliceBend.x);
  vec3 bMax = vec3(uVolSize.xy + max(vec2(0.0), bend), vSliceBend.y);
  if (bMax.z <= bMin.z + 1e-4) return false;
  vec3 t0 = (bMin - roVox) * invD;
  vec3 t1 = (bMax - roVox) * invD;
  float tEnter = max(max(min(t0.x, t1.x), min(t0.y, t1.y)), max(min(t0.z, t1.z), 0.0));
  float tExit = min(min(max(t0.x, t1.x), max(t0.y, t1.y)), max(t0.z, t1.z));
  if (tExit <= tEnter + 1e-4) return false;

  ivec3 volI = ivec3(uVolSize);
  ivec3 cMin = ivec3(0, 0, clamp(int(floor(bMin.z + 1e-4)), 0, volI.z - 1));
  ivec3 cMax = ivec3(volI.x - 1, volI.y - 1, clamp(int(ceil(bMax.z - 1e-4)) - 1, 0, volI.z - 1));
  ivec3 mip2Max = max(volI >> 2, ivec3(1)) - 1;

  if (hasBend) {
    int K = clamp(int(ceil(sqrt(2.0 * length(bend)))), 2, 6);
    float invK = 1.0 / float(K);
    vec3 ubMin = vec3(0.0, 0.0, bMin.z);
    vec3 ubMax = vec3(uVolSize.x, uVolSize.y, bMax.z);
    for (int seg = 0; seg < 6; seg++) {
      if (seg >= K) break;
      float tA = mix(tEnter, tExit, float(seg) * invK);
      float tB = mix(tEnter, tExit, float(seg + 1) * invK);
      vec3 q0 = unbendPos(roVox + rdVox * tA);
      vec3 q1 = unbendPos(roVox + rdVox * tB);
      vec3 dq = q1 - q0;
      if (dot(dq, dq) < 1e-10) continue;
      vec3 invDq = vec3(
        abs(dq.x) > 1e-6 ? 1.0 / dq.x : 1e20,
        abs(dq.y) > 1e-6 ? 1.0 / dq.y : 1e20,
        abs(dq.z) > 1e-6 ? 1.0 / dq.z : 1e20
      );
      vec3 u0 = (ubMin - q0) * invDq;
      vec3 u1 = (ubMax - q0) * invDq;
      float uEnter = max(max(min(u0.x, u1.x), min(u0.y, u1.y)), max(min(u0.z, u1.z), 0.0));
      float uExit = min(min(max(u0.x, u1.x), max(u0.y, u1.y)), min(max(u0.z, u1.z), 1.0));
      if (uExit <= uEnter + 1e-5) continue;
      float ue = uEnter + 1e-5;
      vec3 pos = q0 + dq * ue;
      ivec3 cell = clamp(ivec3(floor(pos)), cMin, cMax);
      ivec3 stepDir = ivec3(
        abs(dq.x) > 1e-6 ? (dq.x > 0.0 ? 1 : -1) : 0,
        abs(dq.y) > 1e-6 ? (dq.y > 0.0 ? 1 : -1) : 0,
        abs(dq.z) > 1e-6 ? (dq.z > 0.0 ? 1 : -1) : 0
      );
      vec3 uDelta = abs(invDq);
      vec3 uMax = (vec3(cell) + max(vec3(stepDir), vec3(0.0)) - pos) * invDq;
      if (stepDir.x == 0) uMax.x = 1e20;
      if (stepDir.y == 0) uMax.y = 1e20;
      if (stepDir.z == 0) uMax.z = 1e20;
      float uCur = 0.0;
      float uSpan = uExit - ue;
      for (int i = 0; i < 128; i++) {
        if (texelFetch(uAlbedoTex, cell + uAtlasOrigin, 0).a >= 0.5) {
          outHitPos = roVox + rdVox * mix(tA, tB, clamp(ue + uCur, 0.0, 1.0));
          return true;
        }
        if (uMax.x <= uMax.y && uMax.x <= uMax.z) { uCur = uMax.x; cell.x += stepDir.x; uMax.x += uDelta.x; }
        else if (uMax.y <= uMax.z) { uCur = uMax.y; cell.y += stepDir.y; uMax.y += uDelta.y; }
        else { uCur = uMax.z; cell.z += stepDir.z; uMax.z += uDelta.z; }
        if (uCur > uSpan || any(lessThan(cell, cMin)) || any(greaterThan(cell, cMax))) break;
      }
    }
    return false;
  }

  float te = tEnter + 1e-4;
  vec3 pos = roVox + rdVox * te;
  ivec3 cell = clamp(ivec3(floor(pos)), cMin, cMax);
  ivec3 stepDir = ivec3(
    abs(rdVox.x) > 1e-6 ? (rdVox.x > 0.0 ? 1 : -1) : 0,
    abs(rdVox.y) > 1e-6 ? (rdVox.y > 0.0 ? 1 : -1) : 0,
    abs(rdVox.z) > 1e-6 ? (rdVox.z > 0.0 ? 1 : -1) : 0
  );
  vec3 tDelta = abs(invD);
  vec3 tMax = (vec3(cell) + max(vec3(stepDir), vec3(0.0)) - pos) * invD;
  if (stepDir.x == 0) tMax.x = 1e20;
  if (stepDir.y == 0) tMax.y = 1e20;
  if (stepDir.z == 0) tMax.z = 1e20;

  float tCur = 0.0;
  ivec3 lastOccMacro = ivec3(-1);
  for (int i = 0; i < 384; i++) {
    if (uHasOccMips > 0) {
      ivec3 macro = min(cell >> 2, mip2Max);
      if (macro != lastOccMacro) {
        if (texelFetch(uAlbedoTex, macro, 2).a < 0.5) {
          ivec3 mb0 = macro << 2;
          ivec3 mb1 = ivec3(
            macro.x == mip2Max.x ? volI.x : (macro.x + 1) << 2,
            macro.y == mip2Max.y ? volI.y : (macro.y + 1) << 2,
            macro.z == mip2Max.z ? volI.z : (macro.z + 1) << 2
          );
          vec3 mExitB = vec3(
            stepDir.x > 0 ? float(mb1.x) : float(mb0.x),
            stepDir.y > 0 ? float(mb1.y) : float(mb0.y),
            stepDir.z > 0 ? float(mb1.z) : float(mb0.z)
          );
          vec3 tMacro = (mExitB - pos) * invD;
          if (stepDir.x == 0) tMacro.x = 1e20;
          if (stepDir.y == 0) tMacro.y = 1e20;
          if (stepDir.z == 0) tMacro.z = 1e20;
          float tSkip;
          if (tMacro.x <= tMacro.y && tMacro.x <= tMacro.z) {
            tSkip = tMacro.x;
            vec3 np = pos + rdVox * tSkip;
            cell = ivec3(
              stepDir.x > 0 ? mb1.x : mb0.x - 1,
              clamp(int(floor(np.y)), max(mb0.y, cMin.y), min(mb1.y - 1, cMax.y)),
              clamp(int(floor(np.z)), max(mb0.z, cMin.z), min(mb1.z - 1, cMax.z))
            );
          } else if (tMacro.y <= tMacro.z) {
            tSkip = tMacro.y;
            vec3 np = pos + rdVox * tSkip;
            cell = ivec3(
              clamp(int(floor(np.x)), max(mb0.x, cMin.x), min(mb1.x - 1, cMax.x)),
              stepDir.y > 0 ? mb1.y : mb0.y - 1,
              clamp(int(floor(np.z)), max(mb0.z, cMin.z), min(mb1.z - 1, cMax.z))
            );
          } else {
            tSkip = tMacro.z;
            vec3 np = pos + rdVox * tSkip;
            cell = ivec3(
              clamp(int(floor(np.x)), max(mb0.x, cMin.x), min(mb1.x - 1, cMax.x)),
              clamp(int(floor(np.y)), max(mb0.y, cMin.y), min(mb1.y - 1, cMax.y)),
              stepDir.z > 0 ? mb1.z : mb0.z - 1
            );
          }
          if (any(lessThan(cell, cMin)) || any(greaterThan(cell, cMax))) break;
          tCur = max(tCur, tSkip);
          tMax = (vec3(cell) + max(vec3(stepDir), vec3(0.0)) - pos) * invD;
          if (stepDir.x == 0) tMax.x = 1e20;
          if (stepDir.y == 0) tMax.y = 1e20;
          if (stepDir.z == 0) tMax.z = 1e20;
          continue;
        }
        lastOccMacro = macro;
      }
    }
    if (texelFetch(uAlbedoTex, cell + uAtlasOrigin, 0).a >= 0.5) {
      outHitPos = pos + rdVox * tCur;
      return true;
    }
    if (tMax.x <= tMax.y && tMax.x <= tMax.z) { tCur = tMax.x; cell.x += stepDir.x; tMax.x += tDelta.x; }
    else if (tMax.y <= tMax.z) { tCur = tMax.y; cell.y += stepDir.y; tMax.y += tDelta.y; }
    else { tCur = tMax.z; cell.z += stepDir.z; tMax.z += tDelta.z; }
    if (any(lessThan(cell, cMin)) || any(greaterThan(cell, cMax))) break;
  }
  return false;
}

void main() {
  vec2 ndc = (gl_FragCoord.xy / uResolution) * 2.0 - 1.0;
  vec4 xyBase = vClipCol0 * ndc.x + vClipCol1 * ndc.y + vClipCol3;
  vec4 nearV = xyBase - vClipCol2; nearV /= nearV.w;
  vec4 farV  = xyBase + vClipCol2; farV  /= farV.w;
  vec3 roV = nearV.xyz;
  vec3 rdV = normalize(farV.xyz - roV);

  vec3 hitPos = vec3(0.0);
  bool hit = false;
  if (vShadowMode == 2 && uStyleDial < 0.88) {
    vec3 invD = 1.0 / mix(rdV, vec3(1e-6), lessThan(abs(rdV), vec3(1e-6)));
    vec2 bend = vSliceBend.zw;
    vec3 bMin = vec3(min(vec2(0.0), bend) - 0.35, vSliceBend.x - 0.25);
    vec3 bMax = vec3(uVolSize.xy + max(vec2(0.0), bend) + 0.35, vSliceBend.y + 0.25);
    vec3 t0 = (bMin - roV) * invD;
    vec3 t1 = (bMax - roV) * invD;
    float tEnter = max(max(min(t0.x, t1.x), min(t0.y, t1.y)), max(min(t0.z, t1.z), 0.0));
    float tExit = min(min(max(t0.x, t1.x), max(t0.y, t1.y)), max(t0.z, t1.z));
    if (tExit > tEnter + 1e-4) {
      float stepMul = 0.78 / (1.0 + length(bend) * 2.0 / max(uVolSize.z, 1.0));
      float s = tEnter;
      for (int i = 0; i < 64; i++) {
        float d = sampleShadowSdf(roV + rdV * s);
        if (d <= 0.025) {
          hitPos = roV + rdV * s;
          hit = true;
          break;
        }
        s += max(d * stepMul, 0.14);
        if (s > tExit) break;
      }
    }
  } else {
    hit = traceShadowDda(roV, rdV, hitPos);
  }

  if (!hit) discard;
  vec4 bvh = vec4(hitPos, 1.0);
  float ndcZ = dot(vVoxToClipZ, bvh) / dot(vVoxToClipW, bvh);
  gl_FragDepth = clamp(ndcZ * 0.5 + 0.5, 0.0, 0.99997);
}`,Vo=`#version 300 es
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec2 aMeta;

uniform mat4 uViewProj;
out vec2 vMeta;

void main() {
  vMeta = aMeta;
  gl_Position = uViewProj * vec4(aPos, 1.0);
}`,Ho=`#version 300 es
precision highp float;
uniform vec3 uColor;
uniform float uAlpha;
uniform float uEmissive;

in vec2 vMeta;
layout(location = 0) out vec4 outColor;
layout(location = 1) out vec4 outAux;

void main() {
  float edge = 1.0 - smoothstep(uEmissive > 0.5 ? 0.62 : 0.45, 1.0, abs(vMeta.y));
  float fade = uEmissive > 0.5 ? (1.0 - vMeta.x * 0.78) : (1.0 - vMeta.x) * (1.0 - vMeta.x);
  float a = edge * fade * uAlpha;
  if (a < 0.01) discard;
  outColor = vec4(uColor, a);
  outAux = vec4(0.0, uEmissive * a, 0.0, 0.0);
}`,Xo=`#version 300 es
precision highp float;
uniform sampler2D uAuxTex;
uniform sampler2D uDepthTex;
uniform vec2 uResolution;
uniform vec2 uSceneResolution;
uniform float uJfaScale;
uniform vec4 uDepthParams; // near, far, isParallel, 0
in vec2 vUv;
out vec4 outSeed;

float linearizeDepth(float depth01) {
  if (uDepthParams.z > 0.5) {
    return mix(uDepthParams.x, uDepthParams.y, depth01);
  }
  float zNdc = depth01 * 2.0 - 1.0;
  float n = uDepthParams.x;
  float f = uDepthParams.y;
  return (2.0 * n * f) / max(f + n - zNdc * (f - n), 1e-4);
}

vec4 encodeSeed(vec2 uv) {
  vec2 q = clamp(floor(uv * 65535.0 + 0.5), 0.0, 65535.0);
  vec2 hi = floor(q / 256.0) / 255.0;
  vec2 lo = mod(q, 256.0) / 255.0;
  return vec4(hi.x, lo.x, hi.y, lo.y);
}

bool isOutlineEdgePixel(vec2 uv, vec2 fullPx, out float outLinD) {
  vec4 auxC = texture(uAuxTex, uv);
  outLinD = 1e20;
  if (auxC.r <= 0.002 || auxC.a <= 0.20) return false;
  float dC = linearizeDepth(texture(uDepthTex, uv).r);
  outLinD = dC;
  vec2 nOff[4] = vec2[4](
    vec2( fullPx.x, 0.0),
    vec2(-fullPx.x, 0.0),
    vec2(0.0,  fullPx.y),
    vec2(0.0, -fullPx.y)
  );
  for (int k = 0; k < 4; k++) {
    vec2 nuv = clamp(uv + nOff[k], vec2(0.0), vec2(1.0));
    vec4 auxN = texture(uAuxTex, nuv);
    float dN = linearizeDepth(texture(uDepthTex, nuv).r);
    if (auxN.r <= 0.002) {
      // Treat true background (auxN.a <= 0.20) or deeper un-outlined surfaces as silhouette edges,
      // while avoiding artificial outline rings at same-surface focus-cutout rim transitions!
      if (auxN.a <= 0.20 || (dN - dC) / max(dC, 0.5) > 0.06) return true;
      continue;
    }
    if ((dN - dC) / max(dC, 0.5) > 0.06) return true;
    if (abs(auxC.r - auxN.r) > 0.002 && dC + 0.015 < dN) return true;
  }
  return false;
}

void main() {
  vec2 fullPx = 1.0 / max(uSceneResolution, vec2(1.0));
  if (uJfaScale >= 0.75) {
    float linD;
    if (isOutlineEdgePixel(vUv, fullPx, linD)) {
      outSeed = encodeSeed(vUv);
      return;
    }
    outSeed = vec4(0.0);
    return;
  }
  vec2 hp = 0.25 / max(uResolution, vec2(1.0));
  vec2 offs[4] = vec2[4](vec2(-hp.x, -hp.y), vec2(hp.x, -hp.y), vec2(-hp.x, hp.y), vec2(hp.x, hp.y));
  bool found = false;
  float bestD = 1e20;
  vec2 bestUv = vUv;
  for (int i = 0; i < 4; i++) {
    vec2 suv = clamp(vUv + offs[i], vec2(0.0), vec2(1.0));
    float linD;
    if (isOutlineEdgePixel(suv, fullPx, linD) && linD < bestD) {
      bestD = linD;
      bestUv = suv;
      found = true;
    }
  }
  outSeed = found ? encodeSeed(bestUv) : vec4(0.0);
}`,Oo=`#version 300 es
precision highp float;
uniform sampler2D uSeedTex;
uniform vec2 uResolution;
uniform float uStep;
in vec2 vUv;
out vec4 outSeed;

vec2 decodeSeed(vec4 s) {
  vec2 hi = floor(s.xz * 255.0 + 0.5);
  vec2 lo = floor(s.yw * 255.0 + 0.5);
  return (hi * 256.0 + lo) / 65535.0;
}

void main() {
  vec2 px = 1.0 / uResolution;
  vec2 myPx = vUv * uResolution;
  vec4 bestSeed = vec4(0.0);
  float bestD2 = 1e20;

  for (int dy = -1; dy <= 1; dy++) {
    for (int dx = -1; dx <= 1; dx++) {
      vec2 suv = vUv + vec2(float(dx), float(dy)) * uStep * px;
      if (suv.x < 0.0 || suv.x > 1.0 || suv.y < 0.0 || suv.y > 1.0) continue;
      vec4 s = texture(uSeedTex, suv);
      if (dot(s, vec4(1.0)) <= 0.0001) continue;
      vec2 sp = decodeSeed(s) * uResolution;
      vec2 diff = sp - myPx;
      float d2 = dot(diff, diff);
      if (d2 < bestD2) {
        bestD2 = d2;
        bestSeed = s;
      }
    }
  }
  outSeed = bestSeed;
}`,Go=`#version 300 es
precision highp float;
precision highp int;

uniform sampler2D uColorTex;
uniform sampler2D uAuxTex;
uniform sampler2D uSeedTex;
uniform sampler2D uBloomTex;
uniform sampler2D uDepthTex;

uniform vec2 uResolution;
uniform float uOutlinePx;
uniform vec3 uOutlineSrgb;
uniform float uBloomStrength;
uniform int uUseBloomPyramid;
uniform int uStyle;
uniform int uTransparent;

uniform vec4 uDepthParams;    // near, far, isParallel, 0
uniform mat4 uViewProj;
uniform mat4 uInvViewProj;
uniform vec3 uCamPos;
uniform vec4 uWeatherParams;  // wetness, rain, mist, time
uniform vec4 uWeatherHeights; // groundY, mistBaseY, mistFalloff, timeOfDay
uniform vec4 uWeatherWind;    // windDirX, windDirZ, windStrength, gustSpeed
uniform vec4 uDitherParams;   // modeInt (0..3), steps, melt, applyToEntities

in vec2 vUv;
out vec4 fragColor;

vec3 srgbToLin(vec3 c) {
  return mix(pow((c + 0.055) / 1.055, vec3(2.4)), c / 12.92, lessThanEqual(c, vec3(0.04045)));
}
vec3 linToSrgb(vec3 c) {
  c = clamp(c, 0.0, 1.0);
  return mix(1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, c * 12.92, lessThanEqual(c, vec3(0.0031308)));
}
vec3 reinhardShoulder(vec3 c) {
  const float T = 0.94;
  const float L = 0.06;
  vec3 over = max(c - vec3(T), vec3(0.0));
  return min(c, vec3(T)) + (over * L) / (vec3(L) + over);
}
vec2 decodeSeed(vec4 s) {
  vec2 hi = floor(s.xz * 255.0 + 0.5);
  vec2 lo = floor(s.yw * 255.0 + 0.5);
  return (hi * 256.0 + lo) / 65535.0;
}
float linearizeDepth(float depth01) {
  if (uDepthParams.z > 0.5) {
    return mix(uDepthParams.x, uDepthParams.y, depth01);
  }
  float zNdc = depth01 * 2.0 - 1.0;
  float n = uDepthParams.x;
  float f = uDepthParams.y;
  return (2.0 * n * f) / max(f + n - zNdc * (f - n), 1e-4);
}
float hash21c(vec2 p) {
  p = fract(p * vec2(0.1031, 0.1030));
  p += dot(p, p.yx + 33.33);
  return fract((p.x + p.y) * p.x);
}
float vnoise2c(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21c(i), hash21c(i + vec2(1.0, 0.0)), u.x),
    mix(hash21c(i + vec2(0.0, 1.0)), hash21c(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

void main() {
  vec4 aux = texture(uAuxTex, vUv);
  vec2 px = 1.0 / uResolution;
  bool isLegacy = aux.b > 0.5;
  vec2 sampleUv = vUv;
  if (isLegacy) {
    float blk = max(3.0, floor(min(uResolution.x, uResolution.y) / 145.0));
    sampleUv = (floor(gl_FragCoord.xy / blk) + 0.5) * blk * px;
    aux = texture(uAuxTex, sampleUv);
  }
  vec4 sceneCol = texture(uColorTex, sampleUv);

  float olAlpha = 0.0;
  if (uOutlinePx > 0.1) {
    if (isLegacy) {
      if (aux.r <= 0.002) {
        float blk = max(3.0, floor(min(uResolution.x, uResolution.y) / 145.0));
        float n1 = texture(uAuxTex, vUv + vec2( blk, 0.0) * px).r;
        float n2 = texture(uAuxTex, vUv + vec2(-blk, 0.0) * px).r;
        float n3 = texture(uAuxTex, vUv + vec2(0.0,  blk) * px).r;
        float n4 = texture(uAuxTex, vUv + vec2(0.0, -blk) * px).r;
        olAlpha = max(max(n1, n2), max(n3, n4)) > 0.002 ? 1.0 : 0.0;
      }
    } else {
      vec4 seed = texture(uSeedTex, vUv);
      if (dot(seed, vec4(1.0)) > 0.0001) {
        vec2 seedUv = decodeSeed(seed);
        float distPx = length((seedUv - vUv) * uResolution);
        if (aux.r <= 0.002) {
          // Only draw exterior outline on ground/sky (aux.a <= 0.20) or un-outlined surfaces BEHIND the seed
          // (never paint a background entity's outline onto foreground foliage blades!)
          if (aux.a <= 0.20) {
            olAlpha = 1.0 - smoothstep(uOutlinePx - 0.65, uOutlinePx + 0.65, distPx);
          } else {
            float myD = linearizeDepth(texture(uDepthTex, vUv).r);
            float sdD = linearizeDepth(texture(uDepthTex, seedUv).r);
            if (myD >= sdD - 0.04) {
              olAlpha = 1.0 - smoothstep(uOutlinePx - 0.65, uOutlinePx + 0.65, distPx);
            }
          }
        } else if (distPx < uOutlinePx + 0.75) {
          float myD = linearizeDepth(texture(uDepthTex, vUv).r);
          float sdD = linearizeDepth(texture(uDepthTex, seedUv).r);
          vec4 seedAux = texture(uAuxTex, seedUv);
          if ((myD - sdD) / max(sdD, 0.5) > 0.06 || (abs(aux.r - seedAux.r) > 0.002 && myD > sdD + 0.015)) {
            olAlpha = 1.0 - smoothstep(uOutlinePx - 0.65, uOutlinePx + 0.65, distPx);
          }
        }
      }
    }
  }

  // Dual-Kawase Bloom (1 bilinear fetch when emissive active, 0 fetches when !hasEmissive!)
  vec3 bloomLin = vec3(0.0);
  if (uBloomStrength > 0.02 && uUseBloomPyramid > 0) {
    bloomLin = texture(uBloomTex, vUv).rgb * uBloomStrength * 0.62;
  }

  vec3 olLin = srgbToLin(uOutlineSrgb);

  if (uTransparent == 1) {
    float fgA = clamp(sceneCol.a, 0.0, 1.0);
    vec3 fgStraightSrgb = fgA > 1e-4 ? clamp(sceneCol.rgb / fgA, 0.0, 1.0) : vec3(0.0);
    vec3 fgLin = srgbToLin(fgStraightSrgb);
    float olA = clamp(olAlpha * 0.94, 0.0, 1.0);
    float outA = clamp(fgA + olA * (1.0 - fgA), 0.0, 1.0);
    vec3 premulLin = fgLin * fgA + olLin * (olA * (1.0 - fgA));
    vec3 straightLin = outA > 1e-4 ? premulLin / outA : vec3(0.0);
    float bloomA = clamp(max(bloomLin.r, max(bloomLin.g, bloomLin.b)) * 0.72, 0.0, 1.0);
    float finalA = clamp(outA + bloomA * (1.0 - outA), 0.0, 1.0);
    if (finalA < 1e-4) {
      fragColor = vec4(0.0);
      return;
    }
    vec3 srgb = linToSrgb(reinhardShoulder(straightLin + bloomLin / max(finalA, 0.15)));
    if (uStyle == 0 || uStyle == 3) {
      float luma = dot(srgb, vec3(0.299, 0.587, 0.114));
      srgb = mix(vec3(luma), srgb, 1.16);
      srgb = clamp((srgb - 0.5) * 1.06 + 0.5, 0.0, 1.0);
    }
    fragColor = vec4(srgb * finalA, finalA);
    return;
  }

  vec3 baseLin = srgbToLin(sceneCol.rgb);
  vec3 finalLin = mix(baseLin, olLin, olAlpha * 0.94);

  // Optional Weather Atmosphere (wetness SSR-Lite puddles, wind-advected mist, 3D depth-tested rain)
  float wetness = uWeatherParams.x;
  float rain = uWeatherParams.y;
  float mist = uWeatherParams.z;
  bool hasWeather = (wetness > 0.001 || rain > 0.001 || mist > 0.001);
  int ditherMode = int(uDitherParams.x + 0.5);
  bool needWorldPos = hasWeather || (ditherMode > 0);
  float fragDepth01 = 1.0;
  vec3 worldPos = vec3(0.0);
  vec3 rayDir = vec3(0.0, -1.0, 0.0);
  float linDepth = 1e6;

  if (needWorldPos) {
    fragDepth01 = texture(uDepthTex, vUv).r;
    linDepth = linearizeDepth(fragDepth01);
    vec2 ndc = vUv * 2.0 - 1.0;
    vec4 wp4 = uInvViewProj * vec4(ndc, fragDepth01 * 2.0 - 1.0, 1.0);
    worldPos = wp4.xyz / max(abs(wp4.w), 1e-6) * (wp4.w < 0.0 ? -1.0 : 1.0);
    if (hasWeather) {
      vec4 nearP = uInvViewProj * vec4(ndc, -1.0, 1.0); nearP /= nearP.w;
      vec4 farP  = uInvViewProj * vec4(ndc,  1.0, 1.0); farP  /= farP.w;
      rayDir = normalize(farP.xyz - nearP.xyz);
    }
  }

  if (hasWeather) {
    float tSec = uWeatherParams.w;
    float groundY = uWeatherHeights.x;
    float mistBaseY = uWeatherHeights.y;
    float mistFalloff = max(uWeatherHeights.z, 0.01);
    float tod = uWeatherHeights.w;
    float sunsetW = max(0.0, 1.0 - abs(tod - 0.5) * 2.4);
    float nightW = max(0.0, (tod - 0.48) / 0.52);

    bool onGround = (fragDepth01 < 0.9999 && aux.r <= 0.002 && abs(worldPos.y - groundY) < 0.45);

    // 1. SSR-Lite 6-step wet puddle reflections + damp darkening
    if (wetness > 0.001 && onGround) {
      float pN = vnoise2c(worldPos.xz * 0.22) * 0.65 + vnoise2c(worldPos.xz * 0.65) * 0.35;
      float puddleMask = smoothstep(1.0 - wetness * 0.95, 1.0 - wetness * 0.32, pN) * wetness;
      finalLin *= mix(1.0, 0.70, wetness * 0.55 + puddleMask * 0.25);
      if (puddleMask > 0.02) {
        vec3 reflN = vec3(0.0, 1.0, 0.0);
        if (rain > 0.01) {
          vec2 ripCell = floor(worldPos.xz * 1.35);
          vec2 ripLocal = fract(worldPos.xz * 1.35) - 0.5;
          float rSeed = hash21c(ripCell);
          float rPhase = fract(tSec * (1.2 + rSeed * 0.9) + rSeed * 7.13);
          float rDist = length(ripLocal);
          float ring = sin((rDist - rPhase * 0.48) * 34.0) * exp(-abs(rDist - rPhase * 0.48) * 14.0) * (1.0 - rPhase);
          reflN = normalize(vec3(ripLocal.x * ring * rain * 0.35, 1.0, ripLocal.y * ring * rain * 0.35));
        }
        vec3 refDir = reflect(rayDir, reflN);
        vec3 reflCol = vec3(0.0);
        float reflHit = 0.0;
        const float steps[6] = float[6](0.9, 2.0, 3.6, 5.8, 8.8, 12.8);
        for (int si = 0; si < 6; si++) {
          vec3 probe = worldPos + refDir * steps[si];
          vec4 pc = uViewProj * vec4(probe, 1.0);
          if (pc.w <= 1e-4) continue;
          vec3 pNdc = pc.xyz / pc.w;
          vec2 pUv = pNdc.xy * 0.5 + 0.5;
          float pD = pNdc.z * 0.5 + 0.5;
          if (pUv.x < 0.01 || pUv.x > 0.99 || pUv.y < 0.01 || pUv.y > 0.99 || pD <= 0.0 || pD >= 1.0) continue;
          float sceneD = texture(uDepthTex, pUv).r;
          if (sceneD < 0.9999 && pD >= sceneD - 0.002 && pD < sceneD + 0.05) {
            reflCol = srgbToLin(texture(uColorTex, pUv).rgb);
            reflHit = 1.0 - float(si) * 0.12;
            break;
          }
        }
        if (reflHit > 0.01) {
          float fres = pow(1.0 - max(0.0, dot(-rayDir, vec3(0.0, 1.0, 0.0))), 3.0);
          finalLin = mix(finalLin, reflCol, clamp(puddleMask * (0.28 + 0.48 * fres) * reflHit, 0.0, 0.72));
        }
      }
    }

    // 2. Wind-advected height-layered ground mist
    if (mist > 0.001) {
      vec2 wDrift = uWeatherWind.xy * (tSec * max(uWeatherWind.w * 0.14, 0.55));
      vec2 mistXz = fragDepth01 < 0.9999 ? worldPos.xz : (uCamPos.xz + rayDir.xz * 75.0);
      float mNoise = vnoise2c(mistXz * 0.065 - wDrift) * 0.65 + vnoise2c(mistXz * 0.16 - wDrift * 1.45) * 0.35;
      float effY = fragDepth01 < 0.9999 ? worldPos.y : max(mistBaseY, uCamPos.y + rayDir.y * 55.0);
      float heightFactor = exp(-max(0.0, effY - mistBaseY) * mistFalloff);
      float distFactor = 1.0 - exp(-min(linDepth, 160.0) * 0.018 * mist);
      float mistAmt = clamp(heightFactor * distFactor * (0.55 + 0.65 * mNoise) * mist, 0.0, 0.82);
      vec3 mistSrgb = mix(mix(vec3(0.84, 0.89, 0.94), vec3(0.94, 0.72, 0.56), sunsetW), vec3(0.11, 0.16, 0.28), nightW);
      finalLin = mix(finalLin, srgbToLin(mistSrgb), mistAmt);
    }

    // 3. 3D depth-tested slanted rain streaks + ground splash ripples
    if (rain > 0.001) {
      float slant = clamp(uWeatherWind.x * uWeatherWind.z * 0.18 + 0.06, -0.35, 0.35);
      vec3 rainColLin = srgbToLin(mix(vec3(0.76, 0.84, 0.94), vec3(0.42, 0.54, 0.72), nightW));
      float streakAcc = 0.0;
      for (int layer = 0; layer < 2; layer++) {
        float layerDepth = layer == 0 ? 12.0 : 28.0;
        if (linDepth < layerDepth) continue;
        float scX = layer == 0 ? 48.0 : 86.0;
        float scY = layer == 0 ? 7.5 : 13.0;
        float speed = layer == 0 ? 3.8 : 2.6;
        vec2 rUv = vec2((vUv.x + vUv.y * slant) * scX + float(layer) * 17.3, vUv.y * scY + tSec * speed);
        vec2 cell = floor(rUv);
        vec2 f = fract(rUv);
        float rnd = hash21c(cell + float(layer) * 31.7);
        float activeDrop = step(1.0 - rain * 0.42, rnd);
        float xLine = smoothstep(0.09, 0.015, abs(f.x - (0.2 + 0.6 * fract(rnd * 13.7))));
        float yTail = smoothstep(0.0, 0.35, f.y) * smoothstep(1.0, 0.55, f.y);
        streakAcc += activeDrop * xLine * yTail * (layer == 0 ? 0.38 : 0.24);
      }
      if (onGround) {
        vec2 spCell = floor(worldPos.xz * 1.6);
        vec2 spF = fract(worldPos.xz * 1.6) - 0.5;
        float spSeed = hash21c(spCell + 9.3);
        float spT = fract(tSec * (1.8 + spSeed) + spSeed * 11.1);
        float ring = smoothstep(0.06, 0.0, abs(length(spF) - spT * 0.34)) * (1.0 - spT);
        streakAcc += ring * rain * 0.22;
      }
      finalLin += rainColLin * min(streakAcc, 0.65);
    }
  }

  finalLin += bloomLin;
  vec3 srgb = linToSrgb(reinhardShoulder(finalLin));

  // Optional world-locked ordered dither quantization (0 cost when ditherMode == 0!)
  if (ditherMode > 0) {
    bool applyEnt = uDitherParams.w > 0.5;
    if (applyEnt || aux.r <= 0.002) {
      float steps = clamp(uDitherParams.y, 2.0, 16.0);
      float melt = clamp(uDitherParams.z, 0.0, 1.0);
      ivec2 cell;
      if (fragDepth01 < 0.9999) {
        cell = ivec2(floor(worldPos.xz * 4.0 + vec2(worldPos.y * 2.0)));
      } else {
        float artPx = max(1.0, floor(min(uResolution.x, uResolution.y) / 360.0));
        cell = ivec2(floor(gl_FragCoord.xy / artPx));
      }
      float th = 0.5;
      if (ditherMode == 1) {
        ivec2 b2 = cell & 1;
        const float m2[4] = float[4](0.0 / 4.0, 2.0 / 4.0, 3.0 / 4.0, 1.0 / 4.0);
        th = m2[b2.y * 2 + b2.x];
      } else if (ditherMode == 2) {
        ivec2 b4 = cell & 3;
        const float m4[16] = float[16](
           0.0 / 16.0,  8.0 / 16.0,  2.0 / 16.0, 10.0 / 16.0,
          12.0 / 16.0,  4.0 / 16.0, 14.0 / 16.0,  6.0 / 16.0,
           3.0 / 16.0, 11.0 / 16.0,  1.0 / 16.0,  9.0 / 16.0,
          15.0 / 16.0,  7.0 / 16.0, 13.0 / 16.0,  5.0 / 16.0
        );
        th = m4[b4.y * 4 + b4.x];
      } else {
        th = hash21c(vec2(cell));
      }
      vec3 quant = floor(srgb * steps + th) / steps;
      srgb = mix(srgb, clamp(quant, 0.0, 1.0), melt);
    }
  }

  if (uStyle == 0 || uStyle == 3) {
    float luma = dot(srgb, vec3(0.299, 0.587, 0.114));
    srgb = mix(vec3(luma), srgb, 1.16);
    srgb = clamp((srgb - 0.5) * 1.06 + 0.5, 0.0, 1.0);
  }
  fragColor = vec4(srgb, 1.0);
}`,qo=`#version 300 es
precision highp float;
uniform sampler2D uCountTex;
uniform int uChannel;
uniform float uUnit;
in vec2 vUv;
out vec4 fragColor;
void main() {
  vec4 c = texture(uCountTex, vUv);
  float v = (uChannel == 0 ? c.r : c.g) / max(uUnit, 1e-6);
  if (v < 0.05) { fragColor = vec4(0.04, 0.05, 0.08, 1.0); return; }
  float t = clamp(log2(v + 1.0) / 8.0, 0.0, 1.0);
  vec3 col = t < 0.25 ? mix(vec3(0.05, 0.22, 0.72), vec3(0.06, 0.75, 0.38), t * 4.0)
    : t < 0.50 ? mix(vec3(0.06, 0.75, 0.38), vec3(0.95, 0.88, 0.14), (t - 0.25) * 4.0)
    : t < 0.75 ? mix(vec3(0.95, 0.88, 0.14), vec3(0.96, 0.18, 0.12), (t - 0.50) * 4.0)
    : mix(vec3(0.96, 0.18, 0.12), vec3(1.0, 1.0, 1.0), (t - 0.75) * 4.0);
  fragColor = vec4(col, 1.0);
}`;function ke(n){return n==="legacy"?0:n==="smooth-sdf"?2:n==="bandlimited"?3:1}function Yo(n){return n==="hd-2d"?1:n==="smooth-toy"?2:n==="retro-raw"?3:n==="miniature-daylight"?4:0}function dc(n){return!n||n.mode==="none"?0:n.mode==="bayer2"?1:n.mode==="bayer4"?2:3}function dn(n){return typeof n=="number"?Math.abs(n):Math.max(Math.abs(n[0]),Math.abs(n[1]),Math.abs(n[2]))}function fc(n){if(!n)return 2097151;let t=Math.round(Z(n[0],0,255)*127/255),i=Math.round(Z(n[1],0,255)*127/255),e=Math.round(Z(n[2],0,255)*127/255);return t|i<<7|e<<14}function Zo(n){return((n+1)%250+1)/255}function mc(n,t){let i=Math.sin(n*12.9898+t*78.233)*43758.5453;return(i-Math.floor(i))*Math.PI*2}function $o(n,t){return n==="retro-raw"?"legacy":n==="smooth-toy"?"smooth-sdf":t}function jo(n){return n==="pbr-lite"?1:n==="unlit"?2:0}function pc(n){return n==="normals"?1:n==="depth"?2:n==="object-id"?3:0}function Ko(n){for(let t=0;t<n.length;t++)if(n[t]>8)return!0;return!1}function xc(n,t,i,e,s,o,a,r,c,l){let h=n+s+c,f,d,m,x;if(h>0){let v=Math.sqrt(h+1)*2;f=(r-o)/v,d=(i-a)/v,m=(e-t)/v,x=.25*v}else if(n>s&&n>c){let v=Math.sqrt(1+n-s-c)*2;f=.25*v,d=(t+e)/v,m=(i+a)/v,x=(r-o)/v}else if(s>c){let v=Math.sqrt(1+s-n-c)*2;f=(t+e)/v,d=.25*v,m=(o+r)/v,x=(i-a)/v}else{let v=Math.sqrt(1+c-n-s)*2;f=(i+a)/v,d=(o+r)/v,m=.25*v,x=(e-t)/v}let p=1/(Math.hypot(f,d,m,x)||1);l[0]=f*p,l[1]=d*p,l[2]=m*p,l[3]=x*p}var vc=new Float32Array([0,0,0,1,0,0,1,1,0,0,1,0,0,0,1,1,0,1,1,1,1,0,1,1]),yc=new Uint16Array([0,2,1,0,3,2,4,5,6,4,6,7,0,4,7,0,7,3,1,2,6,1,6,5,0,1,5,0,5,4,3,7,6,3,6,2]),Me=24,fn=Me*4,Qo=32,mn=.35,Ii=[1,.88,.78,.68],pn=[0,1,2,3,4,5,6,7,0,2,1,3,4,6,5,7,0,4,1,5,2,6,3,7],bc=new Float32Array([1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]),ri=class{canvas;isMobile;gl=null;ready=!1;quality;aaQuality;background;backgroundColor;terrainShaderSrc;instanceBatching;jfaScale=.5;adaptiveDpr;maxDpr;drsScale=1;drsStepIdx=0;drsHighFrames=0;drsLowFrames=0;worldPasses=[];postPasses=[];contextListeners=[];errorListeners=[];fboBytes=0;assetBytes=0;progs;floatColorExt=!1;dummySdfTex=null;dummyNormTex=null;dummyUvTex=null;dummyBlackTex=null;emptyVao=null;cubeVao=null;cubeVbo=null;cubeEbo=null;instanceVbo=null;instanceCapacity=256;instanceBuf=new Float32Array(256*Me);staticVbo=null;staticVboBytes=0;staticPackBuf=new Float32Array(0);staticBatches=[];visibleStaticBatches=[];staticTranslucentIndices=[];staticCacheRevision=-1;staticCacheEntitiesRef=null;staticCacheEntitiesLen=-1;staticCacheStateKey=-1;ribbonVao=null;ribbonVbo=null;ribbonBuf=new Float32Array(2048*5);shadowMap=new cs;lightGrid=new as;bloomPyramid=new rs;foliagePass=new hs;billboardPass=new us;viewMat=es(new Float32Array(16));projMat=es(new Float32Array(16));viewProjMat=new Float32Array(16);invViewProjMat=new Float32Array(16);invLightViewProjMat=new Float32Array(16);tmpParentMat=new Float32Array(16);tmpScale3=[1,1,1];tmpQuat4=new Float32Array(4);frustumPlanes=new Float32Array(24);lightFrustumPlanes=new Float32Array(24);frustumCorners=new Float32Array(24);queryIndices=new Uint32Array(1024);sunDirBuf=new Float32Array(3);postSunDirTuple=[0,1,0];camRightTuple=[1,0,0];camUpTuple=[0,1,0];camFwdTuple=[0,0,-1];visiblePool=[];visibleActive=[];dynamicBatchPool=[];dynamicBatchCount=0;activePostPassesBuf=[];postPassCtx=null;drawFullscreenQuadBound;boundAssetState={gpuTex:null,hadSdf:!1,hadNorm:!1};windDirStrTime=new Float32Array(4);windGustParams=new Float32Array(4);windPushersPos=new Float32Array(Ge*4);windPushersMeta=new Float32Array(Ge*4);focusScreenBuf=new Float32Array(32);focusParamsBuf=new Float32Array(32);blinkTableBuf=new Float32Array(64);focusCountActive=0;blinkCountActive=0;windPusherCountActive=0;cachedCssW=0;cachedCssH=0;resizeObserver=null;preserveDrawingBufferOpt=!0;powerPreferenceOpt="default";onContextLostBound=null;onContextRestoredBound=null;assetCache=new Map;fbo={w:0,h:0,jfaW:0,jfaH:0,scene:null,color:null,aux:null,depth:null,jfaA:null,jfaB:null,seedA:null,seedB:null,overdrawFbo:null,overdrawTex:null,postFboA:null,postTexA:null,postFboB:null,postTexB:null};timerExt=null;activeTimerQueries=[];rollingMs=2;rollingGpuMs=void 0;rollingCadenceMs=16.67;lastRenderStart=0;lastDrawCalls=0;lastVisible=0;lastTotal=0;lastDpr=1;lastSamples=4;lastTick=0;lastTime=0;shadowBuf=new Float32Array(112);pointLightPosBuf=new Float32Array(64);pointLightColBuf=new Float32Array(64);pointLightDirBuf=new Float32Array(64);constructor(t,i={}){this.canvas=t,this.quality=i.quality??"auto",this.background=i.background??"terrain",this.backgroundColor=i.backgroundColor??[12,18,32],this.terrainShaderSrc=i.terrainShader??null,this.instanceBatching=i.instanceBatching??"auto",this.adaptiveDpr=i.adaptiveDpr??!0;let e=typeof window<"u"&&window.matchMedia?.("(pointer: coarse)").matches,s=typeof window<"u"&&Math.min(window.innerWidth,window.innerHeight)<760;this.isMobile=this.quality==="mobile"||this.quality==="auto"&&!!(e||s),this.aaQuality=this.quality==="ultra"?"ultra":this.quality==="eco"||this.quality==="mobile"?"eco":"balanced",this.jfaScale=this.aaQuality==="ultra"?1:.5;let o=this.aaQuality==="ultra"?2:this.aaQuality==="eco"?this.isMobile?1.15:1.25:this.isMobile?1.35:1.5;this.maxDpr=i.maxDpr??o,this.preserveDrawingBufferOpt=i.preserveDrawingBuffer??!0,this.powerPreferenceOpt=i.powerPreference??"default",this.drawFullscreenQuadBound=()=>{this.gl&&(this.gl.bindVertexArray(this.emptyVao),this.gl.drawArrays(this.gl.TRIANGLES,0,3))},typeof ResizeObserver<"u"&&(this.resizeObserver=new ResizeObserver(a=>{let r=a[a.length-1];if(!r)return;let c=r.contentRect.width,l=r.contentRect.height;c>0&&l>0&&(this.cachedCssW=c,this.cachedCssH=l)}),this.resizeObserver.observe(this.canvas)),this.onContextLostBound=a=>{a.preventDefault(),this.ready=!1,this.activeTimerQueries.length=0,this.emitError({code:"context-lost",message:"WebGL2 context lost."});for(let r of this.contextListeners)r("lost")},this.onContextRestoredBound=()=>{if(this.assetCache.clear(),this.assetBytes=0,this.fboBytes=0,this.staticVbo=null,this.staticVboBytes=0,this.invalidateStaticCache(),this.activeTimerQueries.length=0,this.fbo.w=0,this.fbo.h=0,this.fbo.jfaW=0,this.fbo.jfaH=0,this.fbo.scene=null,this.fbo.color=null,this.fbo.aux=null,this.fbo.depth=null,this.fbo.jfaA=null,this.fbo.jfaB=null,this.fbo.seedA=null,this.fbo.seedB=null,this.fbo.overdrawFbo=null,this.fbo.overdrawTex=null,this.fbo.postFboA=null,this.fbo.postTexA=null,this.fbo.postFboB=null,this.fbo.postTexB=null,this.dummySdfTex=null,this.dummyNormTex=null,this.dummyUvTex=null,this.dummyBlackTex=null,this.initGL(this.preserveDrawingBufferOpt,this.powerPreferenceOpt),this.ready&&this.gl){this.shadowMap.onContextRestored(this.gl),this.lightGrid.onContextRestored(this.gl),this.bloomPyramid.onContextRestored(this.gl),this.foliagePass.onContextRestored(this.gl),this.billboardPass.onContextRestored(this.gl);for(let a of this.worldPasses)a.onContextRestored?.(this.gl);for(let a of this.postPasses)a.onContextRestored?.(this.gl);for(let a of this.contextListeners)a("restored")}},this.canvas.addEventListener("webglcontextlost",this.onContextLostBound),this.canvas.addEventListener("webglcontextrestored",this.onContextRestoredBound),this.initGL(this.preserveDrawingBufferOpt,this.powerPreferenceOpt)}setBillboardAtlas(t){this.billboardPass.setSpriteAtlas(t)}evictFoliageField(t){return this.gl?this.foliagePass.evictField(this.gl,t):!1}invalidateStaticCache(){this.staticCacheRevision=-1,this.staticCacheEntitiesRef=null,this.staticCacheEntitiesLen=-1,this.staticCacheStateKey=-1,this.staticBatches.length=0,this.staticTranslucentIndices.length=0}dispose(){this.resizeObserver&&(this.resizeObserver.disconnect(),this.resizeObserver=null),this.onContextLostBound&&(this.canvas.removeEventListener("webglcontextlost",this.onContextLostBound),this.onContextLostBound=null),this.onContextRestoredBound&&(this.canvas.removeEventListener("webglcontextrestored",this.onContextRestoredBound),this.onContextRestoredBound=null);let t=this.gl;if(t){this.shadowMap.dispose(t),this.lightGrid.dispose(t),this.bloomPyramid.dispose(t),this.foliagePass.dispose(t),this.billboardPass.dispose(t);for(let e of this.worldPasses)e.dispose?.(t);for(let e of this.postPasses)e.dispose?.(t);for(let e of this.activeTimerQueries)t.deleteQuery(e);this.activeTimerQueries.length=0;let i=this.fbo;for(let e of[i.color,i.aux,i.depth,i.seedA,i.seedB,i.overdrawTex,i.postTexA,i.postTexB])e&&t.deleteTexture(e);for(let e of[i.scene,i.jfaA,i.jfaB,i.overdrawFbo,i.postFboA,i.postFboB])e&&t.deleteFramebuffer(e);i.w=i.h=i.jfaW=i.jfaH=0,i.color=i.aux=i.depth=i.seedA=i.seedB=i.overdrawTex=i.postTexA=i.postTexB=null,i.scene=i.jfaA=i.jfaB=i.overdrawFbo=i.postFboA=i.postFboB=null,this.fboBytes=0;for(let e of this.assetCache.values())t.deleteTexture(e.albedo),e.sdf&&t.deleteTexture(e.sdf),e.norm&&t.deleteTexture(e.norm),t.deleteTexture(e.emis),e.uv&&t.deleteTexture(e.uv);this.assetCache.clear(),this.assetBytes=0;for(let e of[this.dummySdfTex,this.dummyNormTex,this.dummyUvTex,this.dummyBlackTex])e&&t.deleteTexture(e);this.dummySdfTex=this.dummyNormTex=this.dummyUvTex=this.dummyBlackTex=null;for(let e of[this.emptyVao,this.cubeVao,this.ribbonVao])e&&t.deleteVertexArray(e);for(let e of[this.cubeVbo,this.cubeEbo,this.instanceVbo,this.staticVbo,this.ribbonVbo])e&&t.deleteBuffer(e);if(this.emptyVao=this.cubeVao=this.ribbonVao=null,this.cubeVbo=this.cubeEbo=this.instanceVbo=this.staticVbo=this.ribbonVbo=null,this.staticVboBytes=0,this.invalidateStaticCache(),this.progs)for(let e of Object.values(this.progs))e&&t.deleteProgram(e.program)}this.ready=!1,this.gl=null}evictAsset(t){let i=this.assetCache.get(t);if(!i)return!1;let e=this.gl;return e&&(e.deleteTexture(i.albedo),i.sdf&&e.deleteTexture(i.sdf),i.norm&&e.deleteTexture(i.norm),e.deleteTexture(i.emis),i.uv&&e.deleteTexture(i.uv)),this.assetBytes=Math.max(0,this.assetBytes-i.bytes),this.assetCache.delete(t),this.invalidateStaticCache(),!0}bindWorld(t){return t.onAssetRemove(i=>{this.evictAsset(i)})}prewarmAssets(t){if(!(!this.ready||!this.gl))for(let i of t){if(i.atlasId)continue;let e=i.w*i.l*i.h,s=!!(i.hasExactSdf&&i.sdfF32.length>=e)||i.sdfU8.length>=e,o=i.normAo.length>=e*4;this.ensureAssetGPU(i,s,o,i.provenance?.source==="volume-atlas")}}updateAssetSubRegion(t,i,e){let s=this.gl,o=this.assetCache.get(t.id);if(!s||!this.ready||!o||o.w!==t.w||o.l!==t.l||o.h!==t.h)return!1;let a=Z(Math.floor(i[0]),0,t.w-1),r=Z(Math.floor(i[1]),0,t.l-1),c=Z(Math.floor(i[2]),0,t.h-1),l=Z(Math.floor(e[0]),a,t.w-1),h=Z(Math.floor(e[1]),r,t.l-1),f=Z(Math.floor(e[2]),c,t.h-1),d=l-a+1,m=h-r+1,x=f-c+1;if(s.pixelStorei(s.UNPACK_ALIGNMENT,1),s.pixelStorei(s.UNPACK_ROW_LENGTH,t.w),s.pixelStorei(s.UNPACK_IMAGE_HEIGHT,t.l),s.pixelStorei(s.UNPACK_SKIP_PIXELS,a),s.pixelStorei(s.UNPACK_SKIP_ROWS,r),s.pixelStorei(s.UNPACK_SKIP_IMAGES,c),s.bindTexture(s.TEXTURE_3D,o.albedo),s.texSubImage3D(s.TEXTURE_3D,0,a,r,c,d,m,x,s.RGBA,s.UNSIGNED_BYTE,t.rgba),o.norm&&t.normAo.length>=t.w*t.l*t.h*4&&(s.bindTexture(s.TEXTURE_3D,o.norm),s.texSubImage3D(s.TEXTURE_3D,0,a,r,c,d,m,x,s.RGBA,s.UNSIGNED_BYTE,t.normAo)),o.sdf){let p=t.w*t.l*t.h;if(o.sdfIsFloat&&t.sdfF32.length>=p){s.bindTexture(s.TEXTURE_3D,o.sdf);let v=tn(t.sdfF32);s.texSubImage3D(s.TEXTURE_3D,0,a,r,c,d,m,x,s.RED,s.HALF_FLOAT,v)}else!o.sdfIsFloat&&t.sdfU8.length>=p&&(s.bindTexture(s.TEXTURE_3D,o.sdf),s.texSubImage3D(s.TEXTURE_3D,0,a,r,c,d,m,x,s.RED,s.UNSIGNED_BYTE,t.sdfU8))}if(o.emisHasMat&&t.materialU8){s.pixelStorei(s.UNPACK_ROW_LENGTH,0),s.pixelStorei(s.UNPACK_IMAGE_HEIGHT,0),s.pixelStorei(s.UNPACK_SKIP_PIXELS,0),s.pixelStorei(s.UNPACK_SKIP_ROWS,0),s.pixelStorei(s.UNPACK_SKIP_IMAGES,0);let p=new Uint8Array(d*m*x*2),v=t.w*t.l,u=0;for(let M=c;M<=f;M++)for(let T=r;T<=h;T++){let w=M*v+T*t.w+a;for(let y=0;y<d;y++)p[u++]=t.emisU8[w+y],p[u++]=t.materialU8[w+y]}s.bindTexture(s.TEXTURE_3D,o.emis),s.texSubImage3D(s.TEXTURE_3D,0,a,r,c,d,m,x,s.RG,s.UNSIGNED_BYTE,p)}else s.bindTexture(s.TEXTURE_3D,o.emis),s.texSubImage3D(s.TEXTURE_3D,0,a,r,c,d,m,x,s.RED,s.UNSIGNED_BYTE,t.emisU8),s.pixelStorei(s.UNPACK_ROW_LENGTH,0),s.pixelStorei(s.UNPACK_IMAGE_HEIGHT,0),s.pixelStorei(s.UNPACK_SKIP_PIXELS,0),s.pixelStorei(s.UNPACK_SKIP_ROWS,0),s.pixelStorei(s.UNPACK_SKIP_IMAGES,0);if(o.hasOccMips&&t.rgba.length>=t.w*t.l*t.h*4){let p=nn(t.rgba,t.w,t.l,t.h);s.bindTexture(s.TEXTURE_3D,o.albedo),s.texSubImage3D(s.TEXTURE_3D,1,0,0,0,p.mip1Dims[0],p.mip1Dims[1],p.mip1Dims[2],s.RGBA,s.UNSIGNED_BYTE,p.mip1),s.texSubImage3D(s.TEXTURE_3D,2,0,0,0,p.mip2Dims[0],p.mip2Dims[1],p.mip2Dims[2],s.RGBA,s.UNSIGNED_BYTE,p.mip2)}return o.hasEmissiveVoxels=Ko(t.emisU8),o.hash=t.hash,!0}registerWorldPass(t){let i=this.worldPasses.findIndex(e=>e.id===t.id);return i>=0?this.worldPasses[i]=t:this.worldPasses.push(t),()=>{this.unregisterWorldPass(t.id)}}unregisterWorldPass(t){let i=this.worldPasses.findIndex(s=>s.id===t);if(i<0)return!1;let[e]=this.worldPasses.splice(i,1);return this.gl&&e.dispose?.(this.gl),!0}registerPostPass(t){let i=this.postPasses.findIndex(e=>e.id===t.id);return i>=0?this.postPasses[i]=t:this.postPasses.push(t),()=>{this.unregisterPostPass(t.id)}}unregisterPostPass(t){let i=this.postPasses.findIndex(s=>s.id===t);if(i<0)return!1;let[e]=this.postPasses.splice(i,1);return this.gl&&e.dispose?.(this.gl),!0}onContextEvent(t){return this.contextListeners.push(t),()=>{let i=this.contextListeners.indexOf(t);i>=0&&this.contextListeners.splice(i,1)}}onError(t){return this.errorListeners.push(t),()=>{let i=this.errorListeners.indexOf(t);i>=0&&this.errorListeners.splice(i,1)}}emitError(t){for(let i of this.errorListeners)try{i(t)}catch{}}setQuality(t,i){this.aaQuality=t,this.drsStepIdx=0,this.drsScale=Ii[0],this.drsHighFrames=0,this.drsLowFrames=0,t==="ultra"?(this.maxDpr=2,this.jfaScale=1,i&&(i.doc.samples=8)):t==="eco"?(this.maxDpr=this.isMobile?1.15:1.25,this.jfaScale=.5,i&&(i.doc.samples=2)):(this.maxDpr=this.isMobile?1.35:1.5,this.jfaScale=.5,i&&(i.doc.samples=4))}getQuality(){return this.aaQuality}setBackground(t,i){this.background=t,i&&(this.backgroundColor=i)}getBackground(){return this.background}setTerrainShader(t){this.terrainShaderSrc=t,this.gl&&this.progs?.terrain&&(this.gl.deleteProgram(this.progs.terrain.program),this.progs.terrain=null)}setInstanceBatching(t){this.instanceBatching=t}getInstanceBatching(){return this.instanceBatching}get isReady(){return this.ready}compile(t,i,e){let s=t.createShader(i);if(t.shaderSource(s,e),t.compileShader(s),!t.getShaderParameter(s,t.COMPILE_STATUS)){let o=t.getShaderInfoLog(s)??"unknown";throw t.deleteShader(s),new Error(`Shader compile error: ${o}`)}return s}link(t,i,e){let s=this.compile(t,t.VERTEX_SHADER,i),o=this.compile(t,t.FRAGMENT_SHADER,e),a=t.createProgram();if(t.attachShader(a,s),t.attachShader(a,o),t.linkProgram(a),t.detachShader(a,s),t.detachShader(a,o),t.deleteShader(s),t.deleteShader(o),!t.getProgramParameter(a,t.LINK_STATUS)){let l=t.getProgramInfoLog(a)??"unknown";throw new Error(`Program link error: ${l}`)}let r={},c=t.getProgramParameter(a,t.ACTIVE_UNIFORMS);for(let l=0;l<c;l++){let h=t.getActiveUniform(a,l);if(h){let f=h.name.replace(/\[0\]$/,"");r[f]=t.getUniformLocation(a,h.name)}}return{program:a,u:r}}initGL(t,i){let e=this.canvas.getContext("webgl2",{alpha:!0,premultipliedAlpha:!0,antialias:!1,depth:!1,powerPreference:i,preserveDrawingBuffer:t});if(!e){this.emitError({code:"webgl2-unavailable",message:"WebGL2 context could not be created."});return}this.gl=e,this.timerExt=e.getExtension("EXT_disjoint_timer_query_webgl2"),this.floatColorExt=!!e.getExtension("EXT_color_buffer_float");try{this.progs={studioBg:null,terrain:null,overdrawHeat:null,shadowEntity:null,entity:this.link(e,Io,Uo),ribbon:this.link(e,Vo,Ho),jfaInit:this.link(e,Je,Xo),jfaStep:this.link(e,Je,Oo),comp:this.link(e,Je,Go)}}catch(c){let l=c instanceof Error?c.message:String(c);this.emitError({code:l.includes("Program link")?"program-link":"shader-compile",message:l,cause:c}),this.ready=!1;return}e.useProgram(this.progs.entity.program),e.uniform1i(this.progs.entity.u.uAlbedoTex,0),e.uniform1i(this.progs.entity.u.uSdfTex,1),e.uniform1i(this.progs.entity.u.uNormalTex,2),e.uniform1i(this.progs.entity.u.uEmisTex,3),e.uniform1i(this.progs.entity.u.uUvTex,4),e.uniform1i(this.progs.entity.u.uShadowMap,5),e.uniform1i(this.progs.entity.u.uLightTileTex,6),e.uniform1i(this.progs.entity.u.uLightDataTex,7),e.useProgram(this.progs.jfaInit.program),e.uniform1i(this.progs.jfaInit.u.uAuxTex,0),e.uniform1i(this.progs.jfaInit.u.uDepthTex,1),e.useProgram(this.progs.jfaStep.program),e.uniform1i(this.progs.jfaStep.u.uSeedTex,0),e.useProgram(this.progs.comp.program),e.uniform1i(this.progs.comp.u.uColorTex,0),e.uniform1i(this.progs.comp.u.uAuxTex,1),e.uniform1i(this.progs.comp.u.uSeedTex,2),e.uniform1i(this.progs.comp.u.uBloomTex,3),e.uniform1i(this.progs.comp.u.uDepthTex,4),e.useProgram(null),e.pixelStorei(e.UNPACK_ALIGNMENT,1);let s=e.createTexture();e.bindTexture(e.TEXTURE_3D,s),e.texImage3D(e.TEXTURE_3D,0,e.R8,1,1,1,0,e.RED,e.UNSIGNED_BYTE,new Uint8Array([128])),e.texParameteri(e.TEXTURE_3D,e.TEXTURE_MIN_FILTER,e.NEAREST),e.texParameteri(e.TEXTURE_3D,e.TEXTURE_MAG_FILTER,e.NEAREST),this.dummySdfTex=s;let o=e.createTexture();e.bindTexture(e.TEXTURE_3D,o),e.texImage3D(e.TEXTURE_3D,0,e.RGBA8,1,1,1,0,e.RGBA,e.UNSIGNED_BYTE,new Uint8Array([128,128,255,255])),e.texParameteri(e.TEXTURE_3D,e.TEXTURE_MIN_FILTER,e.NEAREST),e.texParameteri(e.TEXTURE_3D,e.TEXTURE_MAG_FILTER,e.NEAREST),this.dummyNormTex=o;let a=e.createTexture();e.bindTexture(e.TEXTURE_3D,a),e.texImage3D(e.TEXTURE_3D,0,e.RGBA8,1,1,1,0,e.RGBA,e.UNSIGNED_BYTE,new Uint8Array([128,128,128,128])),e.texParameteri(e.TEXTURE_3D,e.TEXTURE_MIN_FILTER,e.NEAREST),e.texParameteri(e.TEXTURE_3D,e.TEXTURE_MAG_FILTER,e.NEAREST),this.dummyUvTex=a;let r=e.createTexture();e.bindTexture(e.TEXTURE_2D,r),e.texImage2D(e.TEXTURE_2D,0,e.RGBA8,1,1,0,e.RGBA,e.UNSIGNED_BYTE,new Uint8Array([0,0,0,0])),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_MIN_FILTER,e.LINEAR),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_MAG_FILTER,e.LINEAR),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_WRAP_S,e.CLAMP_TO_EDGE),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_WRAP_T,e.CLAMP_TO_EDGE),this.dummyBlackTex=r,this.emptyVao=e.createVertexArray(),this.cubeVao=e.createVertexArray(),e.bindVertexArray(this.cubeVao),this.cubeVbo=e.createBuffer(),e.bindBuffer(e.ARRAY_BUFFER,this.cubeVbo),e.bufferData(e.ARRAY_BUFFER,vc,e.STATIC_DRAW),e.enableVertexAttribArray(0),e.vertexAttribPointer(0,3,e.FLOAT,!1,0,0),this.cubeEbo=e.createBuffer(),e.bindBuffer(e.ELEMENT_ARRAY_BUFFER,this.cubeEbo),e.bufferData(e.ELEMENT_ARRAY_BUFFER,yc,e.STATIC_DRAW),this.instanceVbo=e.createBuffer(),e.bindBuffer(e.ARRAY_BUFFER,this.instanceVbo),e.bufferData(e.ARRAY_BUFFER,this.instanceBuf.byteLength,e.STREAM_DRAW);for(let c=0;c<6;c++)e.enableVertexAttribArray(1+c),e.vertexAttribPointer(1+c,4,e.FLOAT,!1,fn,c*16),e.vertexAttribDivisor(1+c,1);this.staticVbo=e.createBuffer(),this.ribbonVao=e.createVertexArray(),e.bindVertexArray(this.ribbonVao),this.ribbonVbo=e.createBuffer(),e.bindBuffer(e.ARRAY_BUFFER,this.ribbonVbo),e.bufferData(e.ARRAY_BUFFER,this.ribbonBuf.byteLength,e.STREAM_DRAW),e.enableVertexAttribArray(0),e.vertexAttribPointer(0,3,e.FLOAT,!1,20,0),e.enableVertexAttribArray(1),e.vertexAttribPointer(1,2,e.FLOAT,!1,20,12),e.bindVertexArray(null),this.ready=!0}create2DTex(t,i,e){let s=t.createTexture();return t.bindTexture(t.TEXTURE_2D,s),t.texImage2D(t.TEXTURE_2D,0,t.RGBA8,i,e,0,t.RGBA,t.UNSIGNED_BYTE,null),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_MIN_FILTER,t.NEAREST),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_MAG_FILTER,t.NEAREST),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_WRAP_S,t.CLAMP_TO_EDGE),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_WRAP_T,t.CLAMP_TO_EDGE),s}createDepthTex(t,i,e){let s=t.createTexture();return t.bindTexture(t.TEXTURE_2D,s),t.texImage2D(t.TEXTURE_2D,0,t.DEPTH_COMPONENT24,i,e,0,t.DEPTH_COMPONENT,t.UNSIGNED_INT,null),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_MIN_FILTER,t.NEAREST),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_MAG_FILTER,t.NEAREST),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_WRAP_S,t.CLAMP_TO_EDGE),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_WRAP_T,t.CLAMP_TO_EDGE),s}recomputeFboBytes(){let t=this.fbo;if(t.w<=0||t.h<=0){this.fboBytes=0;return}let i=t.w*t.h,e=t.jfaW*t.jfaH,s=i*12+e*8;t.overdrawTex&&(s+=i*(this.floatColorExt?8:4)),t.postTexA&&(s+=i*4),t.postTexB&&(s+=i*4),this.fboBytes=s}ensureFBOs(t,i){let e=this.gl,s=this.fbo,o=this.jfaScale>=.75?t:Math.max(32,Math.ceil(t*.5)),a=this.jfaScale>=.75?i:Math.max(32,Math.ceil(i*.5));if(s.w===t&&s.h===i&&s.jfaW===o&&s.jfaH===a&&s.scene)return;for(let c of[s.color,s.aux,s.depth,s.seedA,s.seedB,s.overdrawTex,s.postTexA,s.postTexB])c&&e.deleteTexture(c);for(let c of[s.scene,s.jfaA,s.jfaB,s.overdrawFbo,s.postFboA,s.postFboB])c&&e.deleteFramebuffer(c);s.overdrawTex=null,s.overdrawFbo=null,s.postTexA=null,s.postFboA=null,s.postTexB=null,s.postFboB=null,s.w=t,s.h=i,s.jfaW=o,s.jfaH=a,s.color=this.create2DTex(e,t,i),s.aux=this.create2DTex(e,t,i),s.depth=this.createDepthTex(e,t,i),s.seedA=this.create2DTex(e,s.jfaW,s.jfaH),s.seedB=this.create2DTex(e,s.jfaW,s.jfaH),s.scene=e.createFramebuffer(),e.bindFramebuffer(e.FRAMEBUFFER,s.scene),e.framebufferTexture2D(e.FRAMEBUFFER,e.COLOR_ATTACHMENT0,e.TEXTURE_2D,s.color,0),e.framebufferTexture2D(e.FRAMEBUFFER,e.COLOR_ATTACHMENT1,e.TEXTURE_2D,s.aux,0),e.framebufferTexture2D(e.FRAMEBUFFER,e.DEPTH_ATTACHMENT,e.TEXTURE_2D,s.depth,0),e.drawBuffers([e.COLOR_ATTACHMENT0,e.COLOR_ATTACHMENT1]);let r=e.checkFramebufferStatus(e.FRAMEBUFFER);r!==e.FRAMEBUFFER_COMPLETE&&this.emitError({code:"fbo-incomplete",message:`Scene FBO incomplete (0x${r.toString(16)}).`}),s.jfaA=e.createFramebuffer(),e.bindFramebuffer(e.FRAMEBUFFER,s.jfaA),e.framebufferTexture2D(e.FRAMEBUFFER,e.COLOR_ATTACHMENT0,e.TEXTURE_2D,s.seedA,0),s.jfaB=e.createFramebuffer(),e.bindFramebuffer(e.FRAMEBUFFER,s.jfaB),e.framebufferTexture2D(e.FRAMEBUFFER,e.COLOR_ATTACHMENT0,e.TEXTURE_2D,s.seedB,0),e.bindFramebuffer(e.FRAMEBUFFER,null),this.bloomPyramid.resize(e,t,i),this.recomputeFboBytes()}ensurePostFbos(t,i,e){let s=this.gl,o=this.fbo;(!o.postFboA||!o.postTexA)&&(o.postTexA=this.create2DTex(s,t,i),o.postFboA=s.createFramebuffer(),s.bindFramebuffer(s.FRAMEBUFFER,o.postFboA),s.framebufferTexture2D(s.FRAMEBUFFER,s.COLOR_ATTACHMENT0,s.TEXTURE_2D,o.postTexA,0),s.drawBuffers([s.COLOR_ATTACHMENT0])),e&&(!o.postFboB||!o.postTexB)&&(o.postTexB=this.create2DTex(s,t,i),o.postFboB=s.createFramebuffer(),s.bindFramebuffer(s.FRAMEBUFFER,o.postFboB),s.framebufferTexture2D(s.FRAMEBUFFER,s.COLOR_ATTACHMENT0,s.TEXTURE_2D,o.postTexB,0),s.drawBuffers([s.COLOR_ATTACHMENT0])),s.bindFramebuffer(s.FRAMEBUFFER,null),this.recomputeFboBytes()}ensureOverdrawFbo(t,i){let e=this.gl,s=this.fbo,o=this.floatColorExt,a=o?1:1/255;if(s.overdrawFbo&&s.overdrawTex&&s.w===t&&s.h===i)return{fbo:s.overdrawFbo,tex:s.overdrawTex,unit:a,exact:o};s.overdrawTex&&e.deleteTexture(s.overdrawTex),s.overdrawFbo&&e.deleteFramebuffer(s.overdrawFbo);let r=e.createTexture();e.bindTexture(e.TEXTURE_2D,r),e.texImage2D(e.TEXTURE_2D,0,o?e.RGBA16F:e.RGBA8,t,i,0,e.RGBA,o?e.HALF_FLOAT:e.UNSIGNED_BYTE,null),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_MIN_FILTER,e.NEAREST),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_MAG_FILTER,e.NEAREST),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_WRAP_S,e.CLAMP_TO_EDGE),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_WRAP_T,e.CLAMP_TO_EDGE);let c=e.createFramebuffer();return e.bindFramebuffer(e.FRAMEBUFFER,c),e.framebufferTexture2D(e.FRAMEBUFFER,e.COLOR_ATTACHMENT0,e.TEXTURE_2D,r,0),e.framebufferTexture2D(e.FRAMEBUFFER,e.DEPTH_ATTACHMENT,e.TEXTURE_2D,s.depth,0),e.drawBuffers([e.COLOR_ATTACHMENT0]),e.bindFramebuffer(e.FRAMEBUFFER,null),s.overdrawTex=r,s.overdrawFbo=c,this.recomputeFboBytes(),{fbo:c,tex:r,unit:a,exact:o}}packInstanceRecord(t,i,e,s,o,a,r,c,l){let h,f,d,m,x,p,v,u,M,T;if(i.parentId){let A=t.getEntityWorldMatrix(i.id,0,this.tmpParentMat);h=A[12],f=A[13],d=A[14],m=Math.hypot(A[0],A[1],A[2])||1e-5,x=Math.hypot(A[4],A[5],A[6])||1e-5,p=Math.hypot(A[8],A[9],A[10])||1e-5;let C=A[0]/m,P=A[1]/m,L=A[2]/m,B=A[4]/x,_=A[5]/x,I=A[6]/x,U=A[8]/p,V=A[9]/p,W=A[10]/p;C*(_*W-V*I)-B*(P*W-V*L)+U*(P*I-_*L)<0&&(m=-m,C=-C,P=-P,L=-L),xc(C,B,U,P,_,V,L,I,W,this.tmpQuat4),v=this.tmpQuat4[0],u=this.tmpQuat4[1],M=this.tmpQuat4[2],T=this.tmpQuat4[3]}else{h=i.pos[0],f=i.pos[1],d=i.pos[2];let A=Ke(i.scale,this.tmpScale3);m=A[0],x=A[1],p=A[2],v=i.rot[0],u=i.rot[1],M=i.rot[2],T=i.rot[3]}let w=i.outline===!1?0:2,y=i.cutoutExempt?64:0,g=i.castShadow===!1?0:128,b=c|w|(a&3)<<2|(r&3)<<4|y|g,S=i.sliceClip,E=i.bend,D=i.sway??0,R=i.tread?-Math.abs(D||.35):D;s[o+0]=h,s[o+1]=f,s[o+2]=d,s[o+3]=m,s[o+4]=v,s[o+5]=u,s[o+6]=M,s[o+7]=T,s[o+8]=x,s[o+9]=p,s[o+10]=Zo(e),s[o+11]=i.emissiveBoost??1,s[o+12]=b,s[o+13]=fc(i.tint),s[o+14]=i.tint?Z(i.tint[3],0,1):0,s[o+15]=i.alpha!==void 0?Z(i.alpha,0,1):1,s[o+16]=S?S[0]:0,s[o+17]=S?S[1]:1,s[o+18]=R,s[o+19]=E?E[0]:0,s[o+20]=i.normalSmoothness??-1,s[o+21]=l,s[o+22]=mc(h,d),s[o+23]=E?E[1]:0}ensureStaticChunkCache(t,i,e,s,o,a,r){let c=this.gl,l=t.doc,h=l.entities,f=t.getStaticGrid();if(this.instanceBatching==="off"||f.items.length===0){this.staticBatches.length>0&&(this.staticBatches.length=0,this.staticTranslucentIndices.length=0);return}let d=(l.lighting.styleDial??0)>=.88?1:0,m=i&7|ke(e)<<3|(s?1:0)<<5|ke(o)<<6|ke(a)<<8|(l.lighting.selfShadow?1:0)<<10|(r&15)<<11|d<<15;if(this.staticCacheRevision===f.revision&&this.staticCacheEntitiesRef===h&&this.staticCacheEntitiesLen===h.length&&this.staticCacheStateKey===m)return;this.staticCacheRevision=f.revision,this.staticCacheEntitiesRef=h,this.staticCacheEntitiesLen=h.length,this.staticCacheStateKey=m,this.staticBatches.length=0,this.staticTranslucentIndices.length=0;let x=new Map,p=f.items,v=0;for(let y=0;y<p.length;y++){let g=p[y],b=h[g];if(!b||b.visible===!1)continue;if(b.alpha!==void 0&&b.alpha<.999){this.staticTranslucentIndices.push(g);continue}let S=t.getAsset(b.assetId);if(!S)continue;let E=Math.floor(b.pos[0]/Qo),D=Math.floor(b.pos[2]/Qo),R=`${E},${D}|${S.id}|${S.hash}`,A=x.get(R);A||(A={indices:[],asset:S,backingKey:S.atlasId??S.id,minX:1/0,minY:1/0,minZ:1/0,maxX:-1/0,maxY:-1/0,maxZ:-1/0,maxItemR:0,needSdf:!1,needNorm:!S.hasExactSdf||d===1,hasOutlined:!1,hasEmissiveBoost:!1},x.set(R,A)),A.indices.push(g),v++;let C=b.pos[0],P=b.pos[1],L=b.pos[2];C<A.minX&&(A.minX=C),C>A.maxX&&(A.maxX=C),P<A.minY&&(A.minY=P),P>A.maxY&&(A.maxY=P),L<A.minZ&&(A.minZ=L),L>A.maxZ&&(A.maxZ=L);let B=dn(b.scale),_=(b.bend?Math.hypot(b.bend[0],b.bend[1]):0)+(b.sway?Math.abs(b.sway)*S.h*.6:0),I=Math.max(Math.abs(S.pivot[0]),Math.abs(S.w-S.pivot[0]))+_,U=Math.max(Math.abs(S.pivot[1]),Math.abs(S.l-S.pivot[1]))+_,V=Math.max(Math.abs(S.pivot[2]),Math.abs(S.h-S.pivot[2])),W=Math.hypot(I,U,V)*S.voxelScale*B*1.15;W>A.maxItemR&&(A.maxItemR=W);let k=ke(s?o:b.aaMode??e),N=ke(s?a:b.aaMode??e);(k===2||N===2)&&(A.needSdf=!0),(k!==2||N!==2)&&(!S.aoInAlpha||(b.normalSmoothness??-1)!==0)&&(A.needNorm=!0),b.outline!==!1&&(A.hasOutlined=!0),(b.emissiveBoost??1)>.01&&(A.hasEmissiveBoost=!0)}if(v===0)return;let u=Array.from(x.values());u.sort((y,g)=>y.backingKey!==g.backingKey?y.backingKey<g.backingKey?-1:1:y.asset.id!==g.asset.id?y.asset.id<g.asset.id?-1:1:0);let M=v*Me;if(this.staticPackBuf.length<M){let y=Math.max(1024*Me,this.staticPackBuf.length);for(;y<M;)y*=2;this.staticPackBuf=new Float32Array(y)}let T=this.staticPackBuf,w=0;for(let y=0;y<u.length;y++){let g=u[y],b=w,S=g.indices;for(let C=0;C<S.length;C++){let P=S[C],L=h[P],B=ke(s?o:L.aaMode??e),_=ke(s?a:L.aaMode??e),U=L.aaPriority==="hero"||L.tag==="player"?r:-r,V=l.lighting.selfShadow&&L.receiveSelfShadow!==!1?1:0;this.packInstanceRecord(t,L,P,T,w*Me,B,_,V,U),w++}let E=(g.minX+g.maxX)*.5,D=(g.minY+g.maxY)*.5,R=(g.minZ+g.maxZ)*.5,A=Math.hypot(g.maxX-g.minX,g.maxY-g.minY,g.maxZ-g.minZ)*.5;this.staticBatches.push({start:b,count:S.length,cx:E,cy:D,cz:R,boundR:A+g.maxItemR,sortKey:0,asset:g.asset,backingKey:g.backingKey,needSdf:g.needSdf,needNorm:g.needNorm,hasOutlined:g.hasOutlined,hasEmissiveBoost:g.hasEmissiveBoost})}c.bindBuffer(c.ARRAY_BUFFER,this.staticVbo),c.bufferData(c.ARRAY_BUFFER,T,c.STATIC_DRAW,0,M),this.staticVboBytes=M*4}tryAddVisibleEntity(t,i,e,s,o,a,r,c,l,h,f,d){if(i.visible===!1)return d;let m=t.getAsset(i.assetId);if(!m)return d;let x=i.pos[0],p=i.pos[1],v=i.pos[2],u=dn(i.scale);if(i.parentId){let C=t.getEntityWorldMatrix(i.id,0,this.tmpParentMat);x=C[12],p=C[13],v=C[14],u=Math.max(Math.hypot(C[0],C[1],C[2]),Math.hypot(C[4],C[5],C[6]),Math.hypot(C[8],C[9],C[10]))}let M=(i.bend?Math.hypot(i.bend[0],i.bend[1]):0)+(i.sway?Math.abs(i.sway)*m.h*.6:0),T=Math.max(Math.abs(m.pivot[0]),Math.abs(m.w-m.pivot[0]))+M,w=Math.max(Math.abs(m.pivot[1]),Math.abs(m.l-m.pivot[1]))+M,y=Math.max(Math.abs(m.pivot[2]),Math.abs(m.h-m.pivot[2])),g=Math.hypot(T,w,y)*m.voxelScale*u*1.15;if(!ni(s,x,p,v,g))return d;let b=x-o,S=p-a,E=v-r,D=Math.hypot(b,S,E),R=c?b*l+S*h+E*f:D,A=this.visiblePool[d];return A?(A.ent=i,A.asset=m,A.dist=D,A.sortKey=R,A.entityIndex=e):(A={ent:i,asset:m,dist:D,sortKey:R,entityIndex:e},this.visiblePool[d]=A),this.visibleActive.push(A),d+1}collectVisibleDynamicEntities(t,i,e,s,o,a,r,c){let l=t.doc,h=l.entities,f=l.camera.pos[0],d=l.camera.pos[1],m=l.camera.pos[2],x=this.visibleActive;x.length=0;let p=0,v=t.getStaticGrid();if(c){let u=v.movers,M=v.moverCount;for(let w=0;w<M;w++){let y=u[w];p=this.tryAddVisibleEntity(t,h[y],y,i,f,d,m,s,o,a,r,p)}let T=this.staticTranslucentIndices;for(let w=0;w<T.length;w++){let y=T[w];p=this.tryAddVisibleEntity(t,h[y],y,i,f,d,m,s,o,a,r,p)}}else if(v.items.length>0){let u=v.maxBoundR,M=v.minY-u,T=v.maxY+u,w=this.frustumCorners,y=!0,g=!1,b=1/0,S=-1/0,E=1/0,D=-1/0;for(let R=0;R<8;R++){let A=R&1?1:-1,C=R&2?1:-1,P=R&4?1:-1,L=e[3]*A+e[7]*C+e[11]*P+e[15];if(Math.abs(L)<1e-6){y=!1;break}let B=1/L,_=(e[0]*A+e[4]*C+e[8]*P+e[12])*B,I=(e[1]*A+e[5]*C+e[9]*P+e[13])*B,U=(e[2]*A+e[6]*C+e[10]*P+e[14])*B;if(!Number.isFinite(_)||!Number.isFinite(I)||!Number.isFinite(U)){y=!1;break}w[R*3+0]=_,w[R*3+1]=I,w[R*3+2]=U,I>=M&&I<=T&&(_<b&&(b=_),_>S&&(S=_),U<E&&(E=U),U>D&&(D=U),g=!0)}if(y){for(let R=0;R<pn.length;R+=2){let A=pn[R]*3,C=pn[R+1]*3,P=w[A],L=w[A+1],B=w[A+2],_=w[C],I=w[C+1],U=w[C+2],V=I-L;if(Math.abs(V)>1e-8){if((L-M)*(I-M)<=0){let W=Z((M-L)/V,0,1),k=P+(_-P)*W,N=B+(U-B)*W;k<b&&(b=k),k>S&&(S=k),N<E&&(E=N),N>D&&(D=N),g=!0}if((L-T)*(I-T)<=0){let W=Z((T-L)/V,0,1),k=P+(_-P)*W,N=B+(U-B)*W;k<b&&(b=k),k>S&&(S=k),N<E&&(E=N),N>D&&(D=N),g=!0}}}if(g){if(this.queryIndices.length<h.length){let C=this.queryIndices.length;for(;C<h.length;)C*=2;this.queryIndices=new Uint32Array(C)}let R=v.queryAabb(b-u,E-u,S+u,D+u,this.queryIndices),A=this.queryIndices;for(let C=0;C<R;C++){let P=A[C];p=this.tryAddVisibleEntity(t,h[P],P,i,f,d,m,s,o,a,r,p)}}else{let R=v.movers,A=v.moverCount;for(let C=0;C<A;C++){let P=R[C];p=this.tryAddVisibleEntity(t,h[P],P,i,f,d,m,s,o,a,r,p)}}}else for(let R=0;R<h.length;R++)p=this.tryAddVisibleEntity(t,h[R],R,i,f,d,m,s,o,a,r,p)}else for(let u=0;u<h.length;u++)p=this.tryAddVisibleEntity(t,h[u],u,i,f,d,m,s,o,a,r,p);return this.instanceBatching==="aggressive"?x.sort((u,M)=>u.asset.id!==M.asset.id?u.asset.id<M.asset.id?-1:1:M.sortKey-u.sortKey):x.sort((u,M)=>M.sortKey-u.sortKey),x}resolveBackingAssetGPU(t,i,e,s){if(i.atlasId){let a=t.getAsset(i.atlasId);if(a){let r=this.ensureAssetGPU(a,e,s,!0),c=i.atlasOrigin,l=i.atlasSize;return{gpuTex:r,isAtlasView:!0,ox:c?c[0]|0:0,oy:c?c[1]|0:0,oz:c?c[2]|0:0,aw:l?l[0]:a.w,al:l?l[1]:a.l,ah:l?l[2]:a.h}}}return{gpuTex:this.ensureAssetGPU(i,e,s,!1),isAtlasView:!1,ox:0,oy:0,oz:0,aw:i.w,al:i.l,ah:i.h}}bindAssetForEntityProg(t,i,e,s,o,a,r){let c=this.resolveBackingAssetGPU(e,s,o,a),l=c.gpuTex,h=this.boundAssetState;return(h.gpuTex!==l||o&&!h.hadSdf||!r&&a&&!h.hadNorm)&&(t.activeTexture(t.TEXTURE0),t.bindTexture(t.TEXTURE_3D,l.albedo),t.activeTexture(t.TEXTURE1),t.bindTexture(t.TEXTURE_3D,l.sdf??this.dummySdfTex),r||(t.activeTexture(t.TEXTURE2),t.bindTexture(t.TEXTURE_3D,l.norm??this.dummyNormTex),t.activeTexture(t.TEXTURE3),t.bindTexture(t.TEXTURE_3D,l.emis),t.activeTexture(t.TEXTURE4),t.bindTexture(t.TEXTURE_3D,l.uv??this.dummyUvTex)),h.gpuTex=l,h.hadSdf=o||h.hadSdf,h.hadNorm=a||h.hadNorm),t.uniform3f(i.u.uVolSize,s.w,s.l,s.h),t.uniform3f(i.u.uAssetPivot,s.pivot[0],s.pivot[1],s.pivot[2]),t.uniform1f(i.u.uVoxelScale,s.voxelScale),i.u.uAtlasOrigin&&t.uniform3i(i.u.uAtlasOrigin,c.ox,c.oy,c.oz),i.u.uAtlasSize&&t.uniform3f(i.u.uAtlasSize,c.aw,c.al,c.ah),i.u.uHasOccMips&&t.uniform1i(i.u.uHasOccMips,!c.isAtlasView&&l.hasOccMips?1:0),i.u.uSdfRange&&t.uniform1f(i.u.uSdfRange,s.sdfRange),i.u.uSdfIsFloat&&t.uniform1f(i.u.uSdfIsFloat,l.sdf&&l.sdfIsFloat?1:0),r||(i.u.uAoInAlpha&&t.uniform1i(i.u.uAoInAlpha,s.aoInAlpha?1:0),i.u.uHasNormTex&&t.uniform1f(i.u.uHasNormTex,l.norm?1:0),i.u.uHasUvTex&&t.uniform1f(i.u.uHasUvTex,l.uv?1:0)),l}setInstancePointers(t,i){let e=i*fn;for(let s=0;s<6;s++)t.vertexAttribPointer(1+s,4,t.FLOAT,!1,fn,e+s*16)}uploadWindUniformsToProg(t,i){i.u.uWindDirStrTime&&t.uniform4fv(i.u.uWindDirStrTime,this.windDirStrTime),i.u.uWindGustParams&&t.uniform4fv(i.u.uWindGustParams,this.windGustParams),this.windPusherCountActive>0&&(i.u.uPushersPos&&t.uniform4fv(i.u.uPushersPos,this.windPushersPos),i.u.uPushersMeta&&t.uniform4fv(i.u.uPushersMeta,this.windPushersMeta)),i.u.uTreadCutHeight&&t.uniform1f(i.u.uTreadCutHeight,mn)}uploadShadowUniformsToProg(t,i,e,s){if(i.u.uShadowParams)if(e&&this.shadowMap.mapSize>0){let o=s.doc.shadows;t.uniformMatrix4fv(i.u.uLightViewProj,!1,this.shadowMap.lightViewProj),t.uniform4f(i.u.uShadowParams,1,o.strength??.55,this.shadowMap.texelWorldSize*(o.bias??1.5),1/this.shadowMap.mapSize)}else i.u.uLightViewProj&&t.uniformMatrix4fv(i.u.uLightViewProj,!1,bc),t.uniform4f(i.u.uShadowParams,0,0,0,0)}drawEntityBatches(t,i,e,s,o,a,r,c,l,h,f,d,m,x,p,v,u,M,T,w,y,g){let b=this.gl,S=t.doc,E=this.progs.entity;b.useProgram(E.program),b.bindVertexArray(this.cubeVao),b.uniformMatrix4fv(E.u.uViewProj,!1,s),b.uniformMatrix4fv(E.u.uInvViewProj,!1,o),b.uniform2f(E.u.uResolution,i,e),b.uniform3fv(E.u.uCamPos,S.camera.pos),b.uniform3fv(E.u.uSunDir,r),b.uniform1f(E.u.uIsParallel,c?1:0),b.uniform1f(E.u.uSplitX,v),b.uniform1i(E.u.uStyle,x),b.uniform1i(E.u.uShadeStyle,jo(S.lighting.shadeStyle)),b.uniform1f(E.u.uTimeOfDay,S.lighting.timeOfDay),b.uniform1f(E.u.uFogDensity,d||m?0:S.lighting.fogDensity),b.uniform1f(E.u.uMicroRelief,S.lighting.microRelief??0),b.uniform1f(E.u.uStyleDial,S.lighting.styleDial??0),b.uniform1i(E.u.uDebugOverlay,T),b.uniform1f(E.u.uOverdrawUnit,w),b.uniform1f(E.u.uTime,S.time),this.uploadWindUniformsToProg(b,E),this.uploadShadowUniformsToProg(b,E,y,t),b.uniform1i(E.u.uTiledLightCount,this.lightGrid.activeCount),b.uniform1i(E.u.uFocusCount,this.focusCountActive),this.focusCountActive>0&&(E.u.uFocusScreen&&b.uniform4fv(E.u.uFocusScreen,this.focusScreenBuf),E.u.uFocusParams&&b.uniform4fv(E.u.uFocusParams,this.focusParamsBuf)),b.uniform1i(E.u.uBlinkCount,this.blinkCountActive),this.blinkCountActive>0&&E.u.uBlinkTable&&b.uniform4fv(E.u.uBlinkTable,this.blinkTableBuf);let D=T>=4?1:this.isMobile&&this.aaQuality!=="ultra"?Math.min(S.samples,4):S.samples;T<4&&(this.lastSamples=D);let R=0,A=!1,C=!1,P=0;if(this.boundAssetState.gpuTex=null,this.boundAssetState.hadSdf=!1,this.boundAssetState.hadNorm=!1,g&&this.staticBatches.length>0){let _=S.camera.pos[0],I=S.camera.pos[1],U=S.camera.pos[2],V=this.visibleStaticBatches;V.length=0;for(let W=0;W<this.staticBatches.length;W++){let k=this.staticBatches[W];if(!ni(a,k.cx,k.cy,k.cz,k.boundR))continue;let N=k.cx-_,q=k.cy-I,K=k.cz-U;k.sortKey=c?N*l+q*h+K*f:Math.hypot(N,q,K),V.push(k)}if(V.length>0){this.instanceBatching==="aggressive"?V.sort((W,k)=>W.backingKey!==k.backingKey?W.backingKey<k.backingKey?-1:1:k.sortKey-W.sortKey):V.sort((W,k)=>k.sortKey-W.sortKey),b.bindBuffer(b.ARRAY_BUFFER,this.staticVbo),b.uniform1f(E.u.uUseVsFrustum,1),b.uniform4fv(E.u.uFrustumPlanes,a);for(let W=0;W<V.length;W++){let k=V[W],N=this.bindAssetForEntityProg(b,E,t,k.asset,k.needSdf,k.needNorm,!1);k.hasOutlined&&(A=!0),k.hasEmissiveBoost&&N.hasEmissiveVoxels&&(C=!0),this.setInstancePointers(b,k.start),b.drawElementsInstanced(b.TRIANGLES,36,b.UNSIGNED_SHORT,0,k.count),R++,P+=k.count}}}let L=this.visibleActive,B=L.length;if(B>0){this.ensureInstanceCapacity(B);let _=this.instanceBuf,I=S.lighting.styleDial??0,U=0;this.dynamicBatchCount=0;for(let V=0;V<B;){let W=L[V].asset,k=V+1;if(this.instanceBatching!=="off")for(;k<B&&L[k].asset.id===W.id&&L[k].asset.hash===W.hash;)k++;let N=U,q=!1,K=!W.hasExactSdf||I>=.88;for(let Y=V;Y<k;Y++){let{ent:O,dist:at,entityIndex:tt}=L[Y];O.outline!==!1&&(A=!0);let et=ke(S.splitCompare.enabled?u:O.aaMode??p),ht=ke(S.splitCompare.enabled?M:O.aaMode??p);(et===2||ht===2)&&(q=!0),(et!==2||ht!==2)&&(!W.aoInAlpha||(O.normalSmoothness??-1)!==0)&&(K=!0);let wt=c||O.aaPriority==="hero"||O.tag==="player"||at<44,Rt=T>=4?1:wt?D:at<96?Math.min(D,2):1,Ct=S.lighting.selfShadow&&O.receiveSelfShadow!==!1&&wt?1:0;this.packInstanceRecord(t,O,tt,_,U*Me,et,ht,Ct,Rt),U++}let nt=U-N;if(nt>0){let Y=this.dynamicBatchPool[this.dynamicBatchCount];Y?(Y.start=N,Y.count=nt,Y.asset=W,Y.needSdf=q,Y.needNorm=K):(Y={start:N,count:nt,asset:W,needSdf:q,needNorm:K},this.dynamicBatchPool[this.dynamicBatchCount]=Y),this.dynamicBatchCount++}V=k}if(U>0){b.bindBuffer(b.ARRAY_BUFFER,this.instanceVbo),b.bufferData(b.ARRAY_BUFFER,_,b.STREAM_DRAW,0,U*Me),b.uniform1f(E.u.uUseVsFrustum,0);for(let V=0;V<this.dynamicBatchCount;V++){let W=this.dynamicBatchPool[V];if(this.bindAssetForEntityProg(b,E,t,W.asset,W.needSdf,W.needNorm,!1).hasEmissiveVoxels){for(let N=W.start;N<W.start+W.count;N++)if(_[N*Me+11]>.01){C=!0;break}}this.setInstancePointers(b,W.start),b.drawElementsInstanced(b.TRIANGLES,36,b.UNSIGNED_SHORT,0,W.count),R++}P+=U}}return{drawCalls:R,hasOutlinedEntity:A,hasEmissive:C,visibleCount:P}}renderShadowMapPass(t,i,e){let s=this.gl,o=t.doc,a=o.shadows;this.shadowMap.beginPass(s,o.camera.target,this.postSunDirTuple,a.extent??42,this.aaQuality),this.progs.shadowEntity||(this.progs.shadowEntity=this.link(s,No,Wo),s.useProgram(this.progs.shadowEntity.program),s.uniform1i(this.progs.shadowEntity.u.uAlbedoTex,0),s.uniform1i(this.progs.shadowEntity.u.uSdfTex,1));let r=this.progs.shadowEntity,c=this.shadowMap.lightViewProj,l=Qe(c,this.invLightViewProjMat),h=si(c,this.lightFrustumPlanes),f=this.shadowMap.mapSize;s.enable(s.CULL_FACE),s.cullFace(s.FRONT),s.useProgram(r.program),s.bindVertexArray(this.cubeVao),s.uniformMatrix4fv(r.u.uViewProj,!1,c),s.uniformMatrix4fv(r.u.uInvViewProj,!1,l),s.uniform2f(r.u.uResolution,f,f),s.uniform1f(r.u.uStyleDial,o.lighting.styleDial??0),this.uploadWindUniformsToProg(s,r);let d=0;if(this.boundAssetState.gpuTex=null,this.boundAssetState.hadSdf=!1,this.boundAssetState.hadNorm=!1,e&&this.staticBatches.length>0){s.bindBuffer(s.ARRAY_BUFFER,this.staticVbo),s.uniform1f(r.u.uUseVsFrustum,1),s.uniform4fv(r.u.uFrustumPlanes,h);for(let M=0;M<this.staticBatches.length;M++){let T=this.staticBatches[M];ni(h,T.cx,T.cy,T.cz,T.boundR)&&(this.bindAssetForEntityProg(s,r,t,T.asset,T.needSdf,!1,!0),this.setInstancePointers(s,T.start),s.drawElementsInstanced(s.TRIANGLES,36,s.UNSIGNED_SHORT,0,T.count),d++)}}let m=o.entities,x=t.getStaticGrid(),p=this.visibleActive;p.length=0;let v=0,u=o.camera.pos;if(e){let M=x.movers,T=x.moverCount;for(let w=0;w<T;w++){let y=M[w],g=m[y];g.castShadow!==!1&&(v=this.tryAddVisibleEntity(t,g,y,h,u[0],u[1],u[2],!0,0,-1,0,v))}}else for(let M=0;M<m.length;M++){let T=m[M];T.castShadow!==!1&&(v=this.tryAddVisibleEntity(t,T,M,h,u[0],u[1],u[2],!0,0,-1,0,v))}if(p.length>0){p.sort((w,y)=>w.asset.id<y.asset.id?-1:w.asset.id>y.asset.id?1:0),this.ensureInstanceCapacity(p.length);let M=this.instanceBuf,T=0;this.dynamicBatchCount=0;for(let w=0;w<p.length;){let y=p[w].asset,g=w+1;for(;g<p.length&&p[g].asset.id===y.id&&p[g].asset.hash===y.hash;)g++;let b=T,S=!1;for(let D=w;D<g;D++){let{ent:R,entityIndex:A}=p[D],C=ke(R.aaMode??i);C===2&&(S=!0),this.packInstanceRecord(t,R,A,M,T*Me,C,C,0,1),T++}let E=T-b;if(E>0){let D=this.dynamicBatchPool[this.dynamicBatchCount];D?(D.start=b,D.count=E,D.asset=y,D.needSdf=S,D.needNorm=!1):(D={start:b,count:E,asset:y,needSdf:S,needNorm:!1},this.dynamicBatchPool[this.dynamicBatchCount]=D),this.dynamicBatchCount++}w=g}if(T>0){s.bindBuffer(s.ARRAY_BUFFER,this.instanceVbo),s.bufferData(s.ARRAY_BUFFER,M,s.STREAM_DRAW,0,T*Me),s.uniform1f(r.u.uUseVsFrustum,0);for(let w=0;w<this.dynamicBatchCount;w++){let y=this.dynamicBatchPool[w];this.bindAssetForEntityProg(s,r,t,y.asset,y.needSdf,!1,!0),this.setInstancePointers(s,y.start),s.drawElementsInstanced(s.TRIANGLES,36,s.UNSIGNED_SHORT,0,y.count),d++}}}return o.foliageFields&&o.foliageFields.length>0&&(d+=this.foliagePass.renderShadowDepth(s,o.foliageFields,{lightViewProj:c,time:o.time,wind:o.wind,pushers:o.pushers,treadCutHeight:mn,resolveAsset:M=>{let T=t.getAsset(M);if(!T)return null;let w=this.resolveBackingAssetGPU(t,T,!1,!1);return{asset:T,albedoTex:w.gpuTex.albedo}}})),this.shadowMap.endPass(s),d}runOverdrawPass(t,i,e,s,o,a,r,c,l,h,f,d,m,x,p,v,u,M,T){let w=this.gl,y=this.ensureOverdrawFbo(i,e);this.shadowMap.bind(w,5),this.lightGrid.bind(w,6,7),w.viewport(0,0,i,e),w.bindFramebuffer(w.FRAMEBUFFER,y.fbo),w.clearDepth(1),w.clearColor(0,0,0,0),w.clear(w.COLOR_BUFFER_BIT|w.DEPTH_BUFFER_BIT),w.enable(w.CULL_FACE),w.cullFace(w.FRONT),w.enable(w.BLEND),w.blendFunc(w.ONE,w.ONE),w.enable(w.DEPTH_TEST),w.depthFunc(w.LEQUAL),w.depthMask(!0);let g=this.drawEntityBatches(t,i,e,s,o,a,r,c,l,h,f,d,m,x,p,v,u,M,4,y.unit,!1,T);return w.disable(w.DEPTH_TEST),w.depthMask(!1),this.drawEntityBatches(t,i,e,s,o,a,r,c,l,h,f,d,m,x,p,v,u,M,5,y.unit,!1,T),w.depthMask(!0),{...y,drawCalls:g.drawCalls,visibleCount:g.visibleCount}}make3DTex(t,i,e,s,o,a,r,c){let l=t.createTexture();return t.bindTexture(t.TEXTURE_3D,l),t.texImage3D(t.TEXTURE_3D,0,o,i,e,s,0,a,t.UNSIGNED_BYTE,r),t.texParameteri(t.TEXTURE_3D,t.TEXTURE_BASE_LEVEL,0),t.texParameteri(t.TEXTURE_3D,t.TEXTURE_MAX_LEVEL,0),t.texParameteri(t.TEXTURE_3D,t.TEXTURE_MIN_FILTER,c),t.texParameteri(t.TEXTURE_3D,t.TEXTURE_MAG_FILTER,c),t.texParameteri(t.TEXTURE_3D,t.TEXTURE_WRAP_S,t.CLAMP_TO_EDGE),t.texParameteri(t.TEXTURE_3D,t.TEXTURE_WRAP_T,t.CLAMP_TO_EDGE),t.texParameteri(t.TEXTURE_3D,t.TEXTURE_WRAP_R,t.CLAMP_TO_EDGE),l}make3DAlbedoTex(t,i,e,s,o,a){let r=t.createTexture();if(t.bindTexture(t.TEXTURE_3D,r),t.texImage3D(t.TEXTURE_3D,0,t.RGBA8,i,e,s,0,t.RGBA,t.UNSIGNED_BYTE,o),t.texParameteri(t.TEXTURE_3D,t.TEXTURE_WRAP_S,t.CLAMP_TO_EDGE),t.texParameteri(t.TEXTURE_3D,t.TEXTURE_WRAP_T,t.CLAMP_TO_EDGE),t.texParameteri(t.TEXTURE_3D,t.TEXTURE_WRAP_R,t.CLAMP_TO_EDGE),a&&i>=4&&e>=4&&s>=4){let c=nn(o,i,e,s);return t.texImage3D(t.TEXTURE_3D,1,t.RGBA8,c.mip1Dims[0],c.mip1Dims[1],c.mip1Dims[2],0,t.RGBA,t.UNSIGNED_BYTE,c.mip1),t.texImage3D(t.TEXTURE_3D,2,t.RGBA8,c.mip2Dims[0],c.mip2Dims[1],c.mip2Dims[2],0,t.RGBA,t.UNSIGNED_BYTE,c.mip2),t.texParameteri(t.TEXTURE_3D,t.TEXTURE_BASE_LEVEL,0),t.texParameteri(t.TEXTURE_3D,t.TEXTURE_MAX_LEVEL,2),t.texParameteri(t.TEXTURE_3D,t.TEXTURE_MIN_FILTER,t.LINEAR_MIPMAP_NEAREST),t.texParameteri(t.TEXTURE_3D,t.TEXTURE_MAG_FILTER,t.LINEAR),{tex:r,hasOccMips:!0,extraBytes:c.mip1.byteLength+c.mip2.byteLength}}return t.texParameteri(t.TEXTURE_3D,t.TEXTURE_BASE_LEVEL,0),t.texParameteri(t.TEXTURE_3D,t.TEXTURE_MAX_LEVEL,0),t.texParameteri(t.TEXTURE_3D,t.TEXTURE_MIN_FILTER,t.LINEAR),t.texParameteri(t.TEXTURE_3D,t.TEXTURE_MAG_FILTER,t.LINEAR),{tex:r,hasOccMips:!1,extraBytes:0}}make3DTexF16(t,i,e,s,o){let a=tn(o),r=t.createTexture();return t.bindTexture(t.TEXTURE_3D,r),t.texImage3D(t.TEXTURE_3D,0,t.R16F,i,e,s,0,t.RED,t.HALF_FLOAT,a),t.texParameteri(t.TEXTURE_3D,t.TEXTURE_BASE_LEVEL,0),t.texParameteri(t.TEXTURE_3D,t.TEXTURE_MAX_LEVEL,0),t.texParameteri(t.TEXTURE_3D,t.TEXTURE_MIN_FILTER,t.LINEAR),t.texParameteri(t.TEXTURE_3D,t.TEXTURE_MAG_FILTER,t.LINEAR),t.texParameteri(t.TEXTURE_3D,t.TEXTURE_WRAP_S,t.CLAMP_TO_EDGE),t.texParameteri(t.TEXTURE_3D,t.TEXTURE_WRAP_T,t.CLAMP_TO_EDGE),t.texParameteri(t.TEXTURE_3D,t.TEXTURE_WRAP_R,t.CLAMP_TO_EDGE),r}uploadSdfTex(t,i){let e=i.w*i.l*i.h;return i.hasExactSdf&&i.sdfF32.length>=e?{tex:this.make3DTexF16(t,i.w,i.l,i.h,i.sdfF32),isFloat:!0}:i.sdfU8.length>=e?{tex:this.make3DTex(t,i.w,i.l,i.h,t.R8,t.RED,i.sdfU8,t.LINEAR),isFloat:!1}:null}uploadEmisMatTex(t,i){let e=i.w*i.l*i.h,s=i.emisU8.length>=e?i.emisU8:new Uint8Array(e);if(i.materialU8&&i.materialU8.length===s.length){let o=s.length,a=new Uint8Array(o*2);for(let r=0;r<o;r++)a[r*2]=s[r],a[r*2+1]=i.materialU8[r];return this.make3DTex(t,i.w,i.l,i.h,t.RG8,t.RG,a,t.NEAREST)}return this.make3DTex(t,i.w,i.l,i.h,t.R8,t.RED,s,t.NEAREST)}packPointLights(t){let i=t.doc.lighting.pointLights,e=i?Math.min(i.length,16):0;if(e>0&&i)for(let s=0;s<e;s++){let o=i[s],a=s*4,r=o.intensity??1;if(this.pointLightPosBuf[a+0]=o.pos[0],this.pointLightPosBuf[a+1]=o.pos[1],this.pointLightPosBuf[a+2]=o.pos[2],this.pointLightPosBuf[a+3]=Math.max(.1,o.radius),this.pointLightColBuf[a+0]=Math.pow(o.color[0]/255,2.2)*r,this.pointLightColBuf[a+1]=Math.pow(o.color[1]/255,2.2)*r,this.pointLightColBuf[a+2]=Math.pow(o.color[2]/255,2.2)*r,this.pointLightColBuf[a+3]=o.dir?o.spotCos??.8:-1,o.dir){let c=Math.hypot(o.dir[0],o.dir[1],o.dir[2])||1;this.pointLightDirBuf[a+0]=o.dir[0]/c,this.pointLightDirBuf[a+1]=o.dir[1]/c,this.pointLightDirBuf[a+2]=o.dir[2]/c,this.pointLightDirBuf[a+3]=o.spotSoft??.14}else this.pointLightDirBuf[a+0]=0,this.pointLightDirBuf[a+1]=-1,this.pointLightDirBuf[a+2]=0,this.pointLightDirBuf[a+3]=.14}return e}uploadPointLightsUniforms(t,i,e){i.u.uPointLightCount&&(t.uniform1i(i.u.uPointLightCount,e),e>0&&(i.u.uPointLights&&t.uniform4fv(i.u.uPointLights,this.pointLightPosBuf),i.u.uPointLightCols&&t.uniform4fv(i.u.uPointLightCols,this.pointLightColBuf),i.u.uPointLightDirs&&t.uniform4fv(i.u.uPointLightDirs,this.pointLightDirBuf)))}packFocusCutouts(t,i,e,s){let o=t.doc.focusCutouts;if(!o||o.length===0)return 0;let a=Math.min(o.length,8),r=this.camRightTuple[0],c=this.camRightTuple[1],l=this.camRightTuple[2],h=this.camUpTuple[0],f=this.camUpTuple[1],d=this.camUpTuple[2],m=t.doc.entities,x=0;for(let p=0;p<a;p++){let v=o[p],u=v.pos[0],M=v.pos[1],T=v.pos[2],w=i[0]*u+i[4]*M+i[8]*T+i[12],y=i[1]*u+i[5]*M+i[9]*T+i[13],g=i[2]*u+i[6]*M+i[10]*T+i[14],b=i[3]*u+i[7]*M+i[11]*T+i[15];if(b<=1e-4)continue;let S=1/b,E=w*S,D=y*S,R=g*S,A=(E*.5+.5)*e,C=(D*.5+.5)*s,P=Z(R*.5+.5,0,1),L=Math.max(v.radius??1.6,.05),B=Math.max(v.halfHeight??2.2,.05),_=u+r*L,I=M+c*L,U=T+l*L,V=Math.max(i[3]*_+i[7]*I+i[11]*U+i[15],1e-4),W=((i[0]*_+i[4]*I+i[8]*U+i[12])/V*.5+.5)*e,k=((i[1]*_+i[5]*I+i[9]*U+i[13])/V*.5+.5)*s,N=Math.max(Math.hypot(W-A,k-C),6),q=u+h*B,K=M+f*B,nt=T+d*B,Y=Math.max(i[3]*q+i[7]*K+i[11]*nt+i[15],1e-4),O=((i[0]*q+i[4]*K+i[8]*nt+i[12])/Y*.5+.5)*e,at=((i[1]*q+i[5]*K+i[9]*nt+i[13])/Y*.5+.5)*s,tt=Math.max(Math.hypot(O-A,at-C),6),et=-1;if(v.excludeEntityId){for(let wt=0;wt<m.length;wt++)if(m[wt].id===v.excludeEntityId){et=Zo(wt);break}}let ht=x*4;this.focusScreenBuf[ht+0]=A,this.focusScreenBuf[ht+1]=C,this.focusScreenBuf[ht+2]=P,this.focusScreenBuf[ht+3]=N,this.focusParamsBuf[ht+0]=tt,this.focusParamsBuf[ht+1]=Z(v.innerKeep??.25,0,1),this.focusParamsBuf[ht+2]=v.mode==="smooth"?1:0,this.focusParamsBuf[ht+3]=et,x++}return x}packBlinkTable(t){let i=t.doc.blinkTable;if(!i||i.length===0)return 0;let e=Math.min(i.length,16);for(let s=0;s<e;s++){let o=i[s],a=s*4;this.blinkTableBuf[a+0]=Math.max(0,o.period),this.blinkTableBuf[a+1]=o.phase??0,this.blinkTableBuf[a+2]=Z(o.dutyCycle??.5,0,1),this.blinkTableBuf[a+3]=Z(o.offDim??.12,0,1)}return e}ensureAssetGPU(t,i,e,s=!1){let o=this.gl,a=t.w*t.l*t.h,r=this.assetCache.get(t.id);if(r&&r.hash===t.hash){if(i&&!r.sdf){o.pixelStorei(o.UNPACK_ALIGNMENT,1);let M=this.uploadSdfTex(o,t);if(M){r.sdf=M.tex,r.sdfIsFloat=M.isFloat;let T=a*(M.isFloat?2:1);r.bytes+=T,this.assetBytes+=T}}if(e&&!r.norm&&t.normAo.length>=a*4){o.pixelStorei(o.UNPACK_ALIGNMENT,1),r.norm=this.make3DTex(o,t.w,t.l,t.h,o.RGBA8,o.RGBA,t.normAo,o.LINEAR);let M=a*4;r.bytes+=M,this.assetBytes+=M}return r}r&&(o.deleteTexture(r.albedo),r.sdf&&o.deleteTexture(r.sdf),r.norm&&o.deleteTexture(r.norm),o.deleteTexture(r.emis),r.uv&&o.deleteTexture(r.uv),this.assetBytes=Math.max(0,this.assetBytes-r.bytes)),o.pixelStorei(o.UNPACK_ALIGNMENT,1);let c=i?this.uploadSdfTex(o,t):null,l=e&&t.normAo.length>=a*4?this.make3DTex(o,t.w,t.l,t.h,o.RGBA8,o.RGBA,t.normAo,o.LINEAR):null,h=t.uvPhaseU8&&t.uvPhaseU8.length===a*4?this.make3DTex(o,t.w,t.l,t.h,o.RGBA8,o.RGBA,t.uvPhaseU8,o.LINEAR):null,f=t.rgba.length>=a*4?t.rgba:new Uint8Array(a*4),d=!s&&!t.atlasId&&t.provenance?.source!=="volume-atlas",m=this.make3DAlbedoTex(o,t.w,t.l,t.h,f,d),x=!!(t.materialU8&&t.materialU8.length===a&&t.emisU8.length===a),p=Ko(t.emisU8),v=a*4+m.extraBytes;v+=a*(x?2:1),c&&(v+=a*(c.isFloat?2:1)),l&&(v+=a*4),h&&(v+=a*4);let u={hash:t.hash,w:t.w,l:t.l,h:t.h,albedo:m.tex,sdf:c?c.tex:null,sdfIsFloat:c?c.isFloat:!1,norm:l,emis:this.uploadEmisMatTex(o,t),emisHasMat:x,uv:h,hasOccMips:m.hasOccMips,hasEmissiveVoxels:p,bytes:v};return this.assetCache.set(t.id,u),this.assetBytes+=v,u}ensureInstanceCapacity(t){if(t<=this.instanceCapacity)return;let i=this.instanceCapacity;for(;i<t;)i*=2;this.instanceCapacity=i,this.instanceBuf=new Float32Array(i*Me)}resolveCameraBasis(t,i){if(t!=="oblique"){let d=this.viewMat;this.camRightTuple[0]=d[0],this.camRightTuple[1]=d[4],this.camRightTuple[2]=d[8],this.camUpTuple[0]=d[1],this.camUpTuple[1]=d[5],this.camUpTuple[2]=d[9],this.camFwdTuple[0]=-d[2],this.camFwdTuple[1]=-d[6],this.camFwdTuple[2]=-d[10];return}let e=Xt(i,[0,0,-1]),s=Xt(i,[0,0,1]),o=Xt(i,[-1,0,0]),a=Xt(i,[1,0,0]),r=Xt(i,[0,-1,0]),c=Xt(i,[0,1,0]),l=_t(ge(a,o)),h=_t(ge(c,r)),f=_t(ge(s,e));this.camRightTuple[0]=l[0],this.camRightTuple[1]=l[1],this.camRightTuple[2]=l[2],this.camUpTuple[0]=h[0],this.camUpTuple[1]=h[1],this.camUpTuple[2]=h[2],this.camFwdTuple[0]=f[0],this.camFwdTuple[1]=f[1],this.camFwdTuple[2]=f[2]}resizeToDisplay(t,i){let e,s;if(t!==void 0&&i!==void 0)e=Math.max(1,t),s=Math.max(1,i),this.cachedCssW=e,this.cachedCssH=s;else{if(this.cachedCssW<=0||this.cachedCssH<=0||!this.resizeObserver){let l=this.canvas.getBoundingClientRect();l.width>0&&l.height>0&&(this.cachedCssW=l.width,this.cachedCssH=l.height)}e=Math.max(1,t??(this.cachedCssW||this.canvas.clientWidth||this.canvas.width)),s=Math.max(1,i??(this.cachedCssH||this.canvas.clientHeight||this.canvas.height))}let o=typeof window<"u"&&window.devicePixelRatio||1,a=Math.min(o,this.maxDpr)*this.drsScale;this.lastDpr=a;let r=Math.max(64,Math.round(e*a)),c=Math.max(64,Math.round(s*a));(this.canvas.width!==r||this.canvas.height!==c)&&(this.canvas.width=r,this.canvas.height=c)}render(t){if(!this.ready||!this.gl)return;let i=performance.now();if(this.lastRenderStart>0){let J=i-this.lastRenderStart;J>2&&J<250&&(this.rollingCadenceMs=this.rollingCadenceMs*.85+J*.15)}this.lastRenderStart=i;let e=this.gl,s=t.doc;if(this.timerExt&&this.activeTimerQueries.length>0){let J=e.getParameter(this.timerExt.GPU_DISJOINT_EXT);for(;this.activeTimerQueries.length>0;){let $=this.activeTimerQueries[0];if(!e.getQueryParameter($,e.QUERY_RESULT_AVAILABLE))break;if(this.activeTimerQueries.shift(),!J){let vt=e.getQueryParameter($,e.QUERY_RESULT)/1e6;this.rollingGpuMs=this.rollingGpuMs===void 0?vt:this.rollingGpuMs*.85+vt*.15}e.deleteQuery($)}}let o=null;this.timerExt&&this.activeTimerQueries.length<4&&(o=e.createQuery(),o&&e.beginQuery(this.timerExt.TIME_ELAPSED_EXT,o)),this.resizeToDisplay();let a=this.canvas.width,r=this.canvas.height;this.ensureFBOs(a,r);let c=a/Math.max(r,1),l=s.camera,h=l.mode==="ortho"||l.mode==="oblique",f=Pi(l,c,this.viewMat,this.projMat,this.viewProjMat),d=Qe(f,this.invViewProjMat),m=si(f,this.frustumPlanes);this.resolveCameraBasis(l.mode,d);let x=l.target[0]-l.pos[0],p=l.target[1]-l.pos[1],v=l.target[2]-l.pos[2],u=1/(Math.hypot(x,p,v)||1),M=x*u,T=p*u,w=v*u,y=s.lighting.sunAzimuthDeg*Math.PI/180,g=s.lighting.sunElevationDeg*Math.PI/180,b=this.sunDirBuf;b[0]=Math.cos(y)*Math.cos(g),b[1]=Math.sin(g),b[2]=Math.sin(y)*Math.cos(g),this.postSunDirTuple[0]=b[0],this.postSunDirTuple[1]=b[1],this.postSunDirTuple[2]=b[2];let S=Yo(s.style??"arcade-8bit"),E=$o(s.style??"arcade-8bit",s.aaMode),D=s.splitCompare.enabled?s.splitCompare.splitX:-1,R=s.splitCompare.enabled?s.splitCompare.leftMode:E,A=s.splitCompare.enabled?s.splitCompare.rightMode:E,C=this.isMobile&&this.aaQuality!=="ultra"?Math.min(s.samples,4):s.samples;this.ensureStaticChunkCache(t,S,E,s.splitCompare.enabled,R,A,C);let P=this.instanceBatching!=="off"&&this.staticBatches.length>0;this.windPusherCountActive=ki(s.wind,s.time,s.pushers,this.windDirStrTime,this.windGustParams,this.windPushersPos,this.windPushersMeta),this.focusCountActive=this.packFocusCutouts(t,f,a,r),this.blinkCountActive=this.packBlinkTable(t);let L=s.lighting.pointLights;L&&L.length>0?this.lightGrid.update(e,L,f,a,r):this.lightGrid.activeCount=0;let B=this.background==="transparent",_=this.background==="solid",I=0;if(s.debugOverlay==="overdraw"){this.collectVisibleDynamicEntities(t,m,d,h,M,T,w,P);let J=this.runOverdrawPass(t,a,r,f,d,m,b,h,M,T,w,B,_,S,E,D,R,A,P);this.progs.overdrawHeat||(this.progs.overdrawHeat=this.link(e,Je,qo),e.useProgram(this.progs.overdrawHeat.program),e.uniform1i(this.progs.overdrawHeat.u.uCountTex,0));let $=this.progs.overdrawHeat;e.bindFramebuffer(e.FRAMEBUFFER,null),e.viewport(0,0,a,r),e.disable(e.DEPTH_TEST),e.disable(e.BLEND),e.disable(e.CULL_FACE),e.useProgram($.program),e.bindVertexArray(this.emptyVao),e.activeTexture(e.TEXTURE0),e.bindTexture(e.TEXTURE_2D,J.tex),e.uniform1i($.u.uChannel,1),e.uniform1f($.u.uUnit,J.unit),e.drawArrays(e.TRIANGLES,0,3),I=J.drawCalls*2+1,o&&this.timerExt&&(e.endQuery(this.timerExt.TIME_ELAPSED_EXT),this.activeTimerQueries.push(o));let lt=performance.now()-i;this.rollingMs=this.rollingMs*.88+lt*.12,this.lastDrawCalls=I,this.lastVisible=J.visibleCount,this.lastTotal=s.entities.length,this.lastTick=s.tick,this.lastTime=s.time;return}let U=!!s.shadows?.enabled;U&&(I+=this.renderShadowMapPass(t,E,P)),this.shadowMap.bind(e,5),this.lightGrid.bind(e,6,7);let V=0;if(!U)for(let J of s.entities){if(V>=28)break;if(J.visible===!1||!J.castShadow)continue;let $=t.getAsset(J.assetId);if(!$)continue;let lt=J.pos[0],ct=J.pos[1],vt=J.pos[2],xt=dn(J.scale);if(J.parentId){let Tt=t.getEntityWorldMatrix(J.id,0,this.tmpParentMat);lt=Tt[12],ct=Tt[13],vt=Tt[14],xt=Math.max(Math.hypot(Tt[0],Tt[1],Tt[2]),Math.hypot(Tt[4],Tt[5],Tt[6]),Math.hypot(Tt[8],Tt[9],Tt[10]))}let Mt=Math.max($.w,$.l)*.52*$.voxelScale*xt,kt=Math.max(0,$.h*.5-$.pivot[2])*$.voxelScale*xt;this.shadowBuf[V*4+0]=lt,this.shadowBuf[V*4+1]=ct+kt,this.shadowBuf[V*4+2]=vt,this.shadowBuf[V*4+3]=Mt,V++}if(e.viewport(0,0,a,r),e.bindFramebuffer(e.FRAMEBUFFER,this.fbo.scene),e.drawBuffers([e.COLOR_ATTACHMENT0,e.COLOR_ATTACHMENT1]),e.clearDepth(1),B)e.clearColor(0,0,0,0),e.clear(e.COLOR_BUFFER_BIT|e.DEPTH_BUFFER_BIT);else if(_)e.drawBuffers([e.COLOR_ATTACHMENT0]),e.clearColor(this.backgroundColor[0]/255,this.backgroundColor[1]/255,this.backgroundColor[2]/255,1),e.clear(e.COLOR_BUFFER_BIT|e.DEPTH_BUFFER_BIT),e.drawBuffers([e.COLOR_ATTACHMENT1]),e.clearColor(0,0,0,0),e.clear(e.COLOR_BUFFER_BIT),e.drawBuffers([e.COLOR_ATTACHMENT0,e.COLOR_ATTACHMENT1]);else{e.clear(e.DEPTH_BUFFER_BIT);let J=this.background==="terrain"&&s.terrain.enabled&&this.terrainShaderSrc!==null;if(e.enable(e.DEPTH_TEST),e.depthFunc(e.ALWAYS),e.depthMask(!0),e.disable(e.BLEND),e.disable(e.CULL_FACE),J){if(!this.progs.terrain){this.progs.terrain=this.link(e,Je,this.terrainShaderSrc);let lt=this.progs.terrain;e.useProgram(lt.program),lt.u.uShadowMap&&e.uniform1i(lt.u.uShadowMap,5),lt.u.uLightTileTex&&e.uniform1i(lt.u.uLightTileTex,6),lt.u.uLightDataTex&&e.uniform1i(lt.u.uLightDataTex,7)}let $=this.progs.terrain;if(e.useProgram($.program),e.bindVertexArray(this.emptyVao),e.uniform2f($.u.uResolution,a,r),e.uniformMatrix4fv($.u.uViewProj,!1,f),e.uniformMatrix4fv($.u.uInvViewProj,!1,d),e.uniform3fv($.u.uCamPos,l.pos),e.uniform3fv($.u.uSunDir,b),e.uniform1f($.u.uTimeOfDay,s.lighting.timeOfDay),e.uniform1f($.u.uFogDensity,s.lighting.fogDensity),e.uniform1i($.u.uStyle,S),e.uniform1i($.u.uTerrainEnabled,1),e.uniform1f($.u.uSeed,s.terrain.seed),e.uniform1f($.u.uMaxHeight,s.terrain.maxHeight),e.uniform1f($.u.uTerrainScale,s.terrain.scale),e.uniform1f($.u.uWaveTime,s.terrain.waveTime),e.uniform1f($.u.uTerraceSteps,s.terrain.terraceSteps),e.uniform1f($.u.uStepFactor,this.isMobile?1.35:1),e.uniform1f($.u.uSplitX,D),e.uniform1i($.u.uLeftLegacy,R==="legacy"?1:0),e.uniform1i($.u.uRightLegacy,A==="legacy"?1:0),e.uniform1i($.u.uShadowCount,V),V>0&&$.u.uShadowCasters&&e.uniform4fv($.u.uShadowCasters,this.shadowBuf),this.uploadShadowUniformsToProg(e,$,U,t),$.u.uTiledLightCount&&e.uniform1i($.u.uTiledLightCount,this.lightGrid.activeCount),$.u.uPointLightCount){let lt=this.packPointLights(t);this.uploadPointLightsUniforms(e,$,lt)}}else{if(!this.progs.studioBg){this.progs.studioBg=this.link(e,Je,Bo);let lt=this.progs.studioBg;e.useProgram(lt.program),e.uniform1i(lt.u.uShadowMap,5),e.uniform1i(lt.u.uLightTileTex,6),e.uniform1i(lt.u.uLightDataTex,7)}let $=this.progs.studioBg;e.useProgram($.program),e.bindVertexArray(this.emptyVao),e.uniform2f($.u.uResolution,a,r),e.uniformMatrix4fv($.u.uInvViewProj,!1,d),e.uniform3fv($.u.uSunDir,b),e.uniform1f($.u.uTimeOfDay,s.lighting.timeOfDay),e.uniform1i($.u.uStyle,S),e.uniform1f($.u.uSplitX,D),e.uniform1i($.u.uLeftLegacy,R==="legacy"?1:0),e.uniform1i($.u.uRightLegacy,A==="legacy"?1:0),e.uniform1i($.u.uShadowCount,V),V>0&&e.uniform4fv($.u.uShadowCasters,this.shadowBuf),this.uploadShadowUniformsToProg(e,$,U,t),e.uniform1i($.u.uTiledLightCount,this.lightGrid.activeCount)}e.drawArrays(e.TRIANGLES,0,3),I++}let W=Math.max(0,s.time-this.lastTime),k=J=>{if(this.worldPasses.length!==0){for(let $ of this.worldPasses)if(!($.enabled===!1||$.stage!==J)){try{$.render({gl:e,width:a,height:r,viewProj:f,invViewProj:d,world:t,time:s.time,dt:W}),I++}catch(lt){this.emitError({code:"pass-error",message:`WorldPass "${$.id}" failed: ${lt instanceof Error?lt.message:String(lt)}`,cause:lt})}e.bindFramebuffer(e.FRAMEBUFFER,this.fbo.scene),e.drawBuffers([e.COLOR_ATTACHMENT0,e.COLOR_ATTACHMENT1]),e.viewport(0,0,a,r)}this.shadowMap.bind(e,5),this.lightGrid.bind(e,6,7)}};k("beforeEntities"),this.collectVisibleDynamicEntities(t,m,d,h,M,T,w,P),e.enable(e.DEPTH_TEST),e.depthFunc(e.LEQUAL),e.depthMask(!0),e.enable(e.CULL_FACE),e.cullFace(e.FRONT),e.enable(e.BLEND),e.blendFuncSeparate(e.SRC_ALPHA,e.ONE_MINUS_SRC_ALPHA,e.ONE,e.ONE_MINUS_SRC_ALPHA);let N=this.drawEntityBatches(t,a,r,f,d,m,b,h,M,T,w,B,_,S,E,D,R,A,pc(s.debugOverlay),1,U,P);I+=N.drawCalls;let q=N.hasOutlinedEntity,K=N.hasEmissive||this.worldPasses.length>0,nt=jo(s.lighting.shadeStyle),Y=B||_?0:s.lighting.fogDensity;s.foliageFields&&s.foliageFields.length>0&&(I+=this.foliagePass.render(e,s.foliageFields,{viewProj:f,camPos:l.pos,sunDir:this.postSunDirTuple,time:s.time,timeOfDay:s.lighting.timeOfDay,fogDensity:Y,style:S,shadeStyle:nt,wind:s.wind,pushers:s.pushers,shadowMap:this.shadowMap,shadowEnabled:U,shadowStrength:s.shadows?.strength,shadowBias:s.shadows?.bias,lightGrid:this.lightGrid,treadCutHeight:mn,resolution:[a,r],splitX:D,leftLegacy:R==="legacy",rightLegacy:A==="legacy",resolveAsset:J=>{let $=t.getAsset(J);if(!$)return null;let lt=this.resolveBackingAssetGPU(t,$,!1,!1);return{asset:$,albedoTex:lt.gpuTex.albedo}}}));let O=null;if(s.billboards&&s.billboards.length>0){for(let J=0;J<s.billboards.length;J++){let $=s.billboards[J];$.solid&&$.outline!==!1&&(q=!0),($.glow??0)>.001&&(K=!0)}O={viewProj:f,invViewProj:d,camPos:l.pos,camRight:this.camRightTuple,camUp:this.camUpTuple,camForward:this.camFwdTuple,isParallel:h,sunDir:this.postSunDirTuple,timeOfDay:s.lighting.timeOfDay,fogDensity:Y,style:S,shadeStyle:nt,shadowMap:this.shadowMap,shadowEnabled:U,shadowStrength:s.shadows?.strength,shadowBias:s.shadows?.bias,lightGrid:this.lightGrid},I+=this.billboardPass.renderSolid(e,s.billboards,O)}if(k("afterEntities"),s.ribbons.length>0){e.disable(e.CULL_FACE),e.depthMask(!1),e.enable(e.BLEND),e.blendFunc(e.SRC_ALPHA,e.ONE_MINUS_SRC_ALPHA);let J=this.progs.ribbon;e.useProgram(J.program),e.bindVertexArray(this.ribbonVao),e.uniformMatrix4fv(J.u.uViewProj,!1,f);for(let $ of s.ribbons){let lt=$.points;if(lt.length<2)continue;$.emissive&&(K=!0);let ct=0,vt=Math.min(lt.length,900);for(let xt=0;xt<vt;xt++){let Mt=lt[xt],kt=lt[Math.max(0,xt-1)].pos,Tt=lt[Math.min(vt-1,xt+1)].pos,zt=_t(ge(Tt,kt)),de=_t(ge(l.pos,Mt.pos)),Jt=_t(Oe(zt,de)),Ot=Mt.width*.5*(1-Mt.age*.55),Nt=ct*5;this.ribbonBuf[Nt+0]=Mt.pos[0]-Jt[0]*Ot,this.ribbonBuf[Nt+1]=Mt.pos[1]-Jt[1]*Ot,this.ribbonBuf[Nt+2]=Mt.pos[2]-Jt[2]*Ot,this.ribbonBuf[Nt+3]=Mt.age,this.ribbonBuf[Nt+4]=-1,this.ribbonBuf[Nt+5]=Mt.pos[0]+Jt[0]*Ot,this.ribbonBuf[Nt+6]=Mt.pos[1]+Jt[1]*Ot,this.ribbonBuf[Nt+7]=Mt.pos[2]+Jt[2]*Ot,this.ribbonBuf[Nt+8]=Mt.age,this.ribbonBuf[Nt+9]=1,ct+=2}e.bindBuffer(e.ARRAY_BUFFER,this.ribbonVbo),e.bufferData(e.ARRAY_BUFFER,this.ribbonBuf,e.STREAM_DRAW,0,ct*5),e.uniform3f(J.u.uColor,$.color[0]/255,$.color[1]/255,$.color[2]/255),e.uniform1f(J.u.uAlpha,$.alpha),e.uniform1f(J.u.uEmissive,$.emissive?1:0),e.drawArrays(e.TRIANGLE_STRIP,0,ct),I++}e.depthMask(!0)}O&&s.billboards&&s.billboards.length>0&&(I+=this.billboardPass.renderFx(e,s.billboards,O)),k("afterRibbons"),e.disable(e.DEPTH_TEST),e.disable(e.BLEND),e.disable(e.CULL_FACE),e.bindVertexArray(this.emptyVao);let at=s.lighting.outlineWidth*Math.max(1.2,Math.min(3.5,Math.min(a,r)/260)),tt=q?at:0,et=this.fbo.seedA;if(tt>.15){let J=this.fbo.jfaW,$=this.fbo.jfaH;e.viewport(0,0,J,$);let lt=this.progs.jfaInit;e.bindFramebuffer(e.FRAMEBUFFER,this.fbo.jfaA),e.useProgram(lt.program),e.activeTexture(e.TEXTURE0),e.bindTexture(e.TEXTURE_2D,this.fbo.aux),e.activeTexture(e.TEXTURE1),e.bindTexture(e.TEXTURE_2D,this.fbo.depth),e.uniform2f(lt.u.uResolution,J,$),e.uniform2f(lt.u.uSceneResolution,a,r),e.uniform1f(lt.u.uJfaScale,this.jfaScale),e.uniform4f(lt.u.uDepthParams,l.near,l.far,h?1:0,0),e.drawArrays(e.TRIANGLES,0,3),I++;let ct=1,vt=Math.ceil(tt*this.jfaScale)+2;for(;ct*2<vt;)ct*=2;let xt=this.progs.jfaStep;e.useProgram(xt.program),e.uniform2f(xt.u.uResolution,J,$);let Mt=this.fbo.seedA,kt=this.fbo.jfaB,Tt=this.fbo.seedB;for(let zt=ct;zt>=1;zt>>=1)e.bindFramebuffer(e.FRAMEBUFFER,kt),e.activeTexture(e.TEXTURE0),e.bindTexture(e.TEXTURE_2D,Mt),e.uniform1f(xt.u.uStep,zt),e.drawArrays(e.TRIANGLES,0,3),I++,et=Tt,kt===this.fbo.jfaB?(Mt=this.fbo.seedB,kt=this.fbo.jfaA,Tt=this.fbo.seedA):(Mt=this.fbo.seedA,kt=this.fbo.jfaB,Tt=this.fbo.seedB);e.viewport(0,0,a,r)}let ht=Math.max(0,(s.lighting.timeOfDay-.48)/.52),wt=S===4?.28+ht*.85:.75+ht*.85,Rt=this.bloomPyramid.render(e,this.fbo.color,this.fbo.aux,this.emptyVao,K&&wt>.001);Rt&&I++;let Ct=this.activePostPassesBuf;if(Ct.length=0,this.postPasses.length>0)for(let J=0;J<this.postPasses.length;J++){let $=this.postPasses[J];$.enabled!==!1&&Ct.push($)}let Et=Ct.length>0;Et&&this.ensurePostFbos(a,r,Ct.length>1);let St=this.progs.comp;e.bindFramebuffer(e.FRAMEBUFFER,Et?this.fbo.postFboA:null),e.viewport(0,0,a,r),e.disable(e.DEPTH_TEST),e.disable(e.BLEND),e.disable(e.CULL_FACE),e.bindVertexArray(this.emptyVao),e.useProgram(St.program),e.activeTexture(e.TEXTURE0),e.bindTexture(e.TEXTURE_2D,this.fbo.color),e.activeTexture(e.TEXTURE1),e.bindTexture(e.TEXTURE_2D,this.fbo.aux),e.activeTexture(e.TEXTURE2),e.bindTexture(e.TEXTURE_2D,et),e.activeTexture(e.TEXTURE3),e.bindTexture(e.TEXTURE_2D,Rt??this.dummyBlackTex),e.activeTexture(e.TEXTURE4),e.bindTexture(e.TEXTURE_2D,this.fbo.depth),e.uniform2f(St.u.uResolution,a,r),e.uniform1f(St.u.uOutlinePx,tt),S===4?e.uniform3f(St.u.uOutlineSrgb,.11*(1-ht*.45),.125*(1-ht*.45),.155*(1-ht*.35)):e.uniform3f(St.u.uOutlineSrgb,.08*(1-ht*.6),.1*(1-ht*.6),.14*(1-ht*.4)),e.uniform1f(St.u.uBloomStrength,wt),e.uniform1i(St.u.uUseBloomPyramid,Rt?1:0),e.uniform1i(St.u.uStyle,S),e.uniform1i(St.u.uTransparent,B?1:0),e.uniform4f(St.u.uDepthParams,l.near,l.far,h?1:0,0),e.uniformMatrix4fv(St.u.uViewProj,!1,f),e.uniformMatrix4fv(St.u.uInvViewProj,!1,d),e.uniform3fv(St.u.uCamPos,l.pos);let Dt=s.weather;e.uniform4f(St.u.uWeatherParams,Dt?Z(Dt.wetness,0,1):0,Dt?Z(Dt.rain,0,1):0,Dt?Z(Dt.mist,0,1):0,s.time),e.uniform4f(St.u.uWeatherHeights,Dt?.groundY??0,Dt?.mistBaseY??0,Dt?.mistFalloff??.12,s.lighting.timeOfDay),e.uniform4f(St.u.uWeatherWind,this.windDirStrTime[0],this.windDirStrTime[1],this.windDirStrTime[2],this.windGustParams[1]);let gt=s.lighting.dither;if(e.uniform4f(St.u.uDitherParams,dc(gt),gt?.steps??6,gt?.melt??.85,gt?.applyToEntities?1:0),e.drawArrays(e.TRIANGLES,0,3),I++,Et){let J=this.fbo.postTexA,$=this.fbo.postFboB,lt=this.fbo.postTexB,ct=this.postPassCtx;ct?(ct.gl=e,ct.width=a,ct.height=r,ct.auxTex=this.fbo.aux,ct.depthTex=this.fbo.depth,ct.time=s.time,ct.dt=W,ct.quadVao=this.emptyVao,ct.viewProj=f,ct.invViewProj=d,ct.view=this.viewMat,ct.proj=this.projMat,ct.world=t,ct.sunDir=this.postSunDirTuple,ct.sceneColorTex=this.fbo.color):(ct={gl:e,width:a,height:r,colorTex:J,auxTex:this.fbo.aux,depthTex:this.fbo.depth,time:s.time,dt:W,quadVao:this.emptyVao,drawFullscreenQuad:this.drawFullscreenQuadBound,viewProj:f,invViewProj:d,view:this.viewMat,proj:this.projMat,world:t,sunDir:this.postSunDirTuple,sceneColorTex:this.fbo.color},this.postPassCtx=ct);for(let vt=0;vt<Ct.length;vt++){let xt=vt===Ct.length-1;e.bindFramebuffer(e.FRAMEBUFFER,xt?null:$),e.viewport(0,0,a,r),e.disable(e.DEPTH_TEST),e.disable(e.BLEND),e.disable(e.CULL_FACE),ct.colorTex=J;let Mt=Ct[vt];try{Mt.render(ct),I++}catch(kt){this.emitError({code:"pass-error",message:`PostPass "${Mt.id}" failed: ${kt instanceof Error?kt.message:String(kt)}`,cause:kt})}if(!xt&&lt){let kt=J;J=lt,lt=kt,$=$===this.fbo.postFboB?this.fbo.postFboA:this.fbo.postFboB}}e.bindFramebuffer(e.FRAMEBUFFER,null)}o&&this.timerExt&&(e.endQuery(this.timerExt.TIME_ELAPSED_EXT),this.activeTimerQueries.push(o));let ft=performance.now()-i;this.rollingMs=this.rollingMs*.88+ft*.12;let mt=Math.max(this.rollingMs,this.rollingGpuMs??0);if(this.adaptiveDpr){let J=this.isMobile?14:12.5,$=this.isMobile?7.5:6,lt=this.isMobile?Ii.length-1:Ii.length-2;mt>J&&this.drsStepIdx<lt?(this.drsHighFrames++,this.drsLowFrames=0,this.drsHighFrames>=24&&(this.drsStepIdx++,this.drsScale=Ii[this.drsStepIdx],this.drsHighFrames=0)):mt<$&&this.drsStepIdx>0?(this.drsLowFrames++,this.drsHighFrames=0,this.drsLowFrames>=90&&(this.drsStepIdx--,this.drsScale=Ii[this.drsStepIdx],this.drsLowFrames=0)):(this.drsHighFrames=0,this.drsLowFrames=0)}this.lastDrawCalls=I,this.lastVisible=N.visibleCount,this.lastTotal=s.entities.length,this.lastTick=s.tick,this.lastTime=s.time}getStats(){let i=(this.assetBytes+this.fboBytes+this.staticVboBytes+this.shadowMap.vramBytes+this.lightGrid.vramBytes+this.bloomPyramid.vramBytes+this.foliagePass.vramBytes+this.billboardPass.vramBytes)/(1024*1024);return{fps:Math.min(120,Math.round(1e3/Math.max(this.rollingCadenceMs,4))),frameMs:Number(this.rollingMs.toFixed(2)),...this.rollingGpuMs!==void 0?{gpuMs:Number(this.rollingGpuMs.toFixed(2))}:{},canvasWidth:this.canvas.width,canvasHeight:this.canvas.height,dpr:Number(this.lastDpr.toFixed(2)),drsScale:Number(this.drsScale.toFixed(2)),drawCalls:this.lastDrawCalls,visibleEntities:this.lastVisible,totalEntities:this.lastTotal,vramMB:Number(i.toFixed(2)),gpuAssets:this.assetCache.size,isMobile:this.isMobile,backend:this.ready?"webgl2":"none",quality:this.aaQuality,activeSamples:this.lastSamples,tick:this.lastTick,time:Number(this.lastTime.toFixed(3))}}measureOverdraw(t){if(!this.ready||!this.gl)return{writtenAvg:0,writtenMax:0,coveredAvg:0,coveredMax:0,drawCalls:0,visibleEntities:0,pixels:0,exact:!1};let i=this.gl,e=t.doc;this.resizeToDisplay();let s=this.canvas.width,o=this.canvas.height;this.ensureFBOs(s,o);let a=s/Math.max(o,1),r=e.camera,c=r.mode==="ortho"||r.mode==="oblique",l=Pi(r,a,this.viewMat,this.projMat,this.viewProjMat),h=Qe(l,this.invViewProjMat),f=si(l,this.frustumPlanes),d=r.target[0]-r.pos[0],m=r.target[1]-r.pos[1],x=r.target[2]-r.pos[2],p=1/(Math.hypot(d,m,x)||1),v=d*p,u=m*p,M=x*p,T=e.lighting.sunAzimuthDeg*Math.PI/180,w=e.lighting.sunElevationDeg*Math.PI/180,y=this.sunDirBuf;y[0]=Math.cos(T)*Math.cos(w),y[1]=Math.sin(w),y[2]=Math.sin(T)*Math.cos(w);let g=Yo(e.style??"arcade-8bit"),b=$o(e.style??"arcade-8bit",e.aaMode),S=e.splitCompare.enabled?e.splitCompare.splitX:-1,E=e.splitCompare.enabled?e.splitCompare.leftMode:b,D=e.splitCompare.enabled?e.splitCompare.rightMode:b,R=this.isMobile&&this.aaQuality!=="ultra"?Math.min(e.samples,4):e.samples;this.ensureStaticChunkCache(t,g,b,e.splitCompare.enabled,E,D,R);let A=this.instanceBatching!=="off"&&this.staticBatches.length>0;this.windPusherCountActive=ki(e.wind,e.time,e.pushers,this.windDirStrTime,this.windGustParams,this.windPushersPos,this.windPushersMeta),this.collectVisibleDynamicEntities(t,f,h,c,v,u,M,A);let C=this.runOverdrawPass(t,s,o,l,h,f,y,c,v,u,M,this.background==="transparent",this.background==="solid",g,b,S,E,D,A),P=s*o,L=0,B=0,_=0,I=0;if(i.bindFramebuffer(i.FRAMEBUFFER,C.fbo),C.exact){let U=new Float32Array(P*4);i.readPixels(0,0,s,o,i.RGBA,i.FLOAT,U);for(let V=0;V<U.length;V+=4){let W=U[V],k=U[V+1];L+=W,W>B&&(B=W),_+=k,k>I&&(I=k)}}else{let U=new Uint8Array(P*4);i.readPixels(0,0,s,o,i.RGBA,i.UNSIGNED_BYTE,U);for(let V=0;V<U.length;V+=4){let W=U[V],k=U[V+1];L+=W,W>B&&(B=W),_+=k,k>I&&(I=k)}}return i.bindFramebuffer(i.FRAMEBUFFER,null),{writtenAvg:Number((L/Math.max(P,1)).toFixed(3)),writtenMax:Math.round(B),coveredAvg:Number((_/Math.max(P,1)).toFixed(3)),coveredMax:Math.round(I),drawCalls:C.drawCalls,visibleEntities:C.visibleCount,pixels:P,exact:C.exact}}captureDataUrl(t,i="image/png"){return this.render(t),this.canvas.toDataURL(i)}};function Jo(n,t,i,e,s,o,a={top:0,right:0,bottom:0,left:0}){let r=Math.max(1,n),c=Math.max(1,t),l=Math.max(1,e),h=Math.max(1,s),f=r,d=c,m=r,x=c,p=1,v=0,u=0;if(i==="fit")p=Math.min(r/l,c/h),f=Math.max(1,Math.round(l*p)),d=Math.max(1,Math.round(h*p)),m=l,x=h,v=Math.floor((r-f)*.5),u=Math.floor((c-d)*.5);else if(i==="integer"){let M=Math.min(r/l,c/h);p=M>=1?Math.floor(M):M,f=Math.max(1,Math.round(l*p)),d=Math.max(1,Math.round(h*p)),m=l,x=h,v=Math.floor((r-f)*.5),u=Math.floor((c-d)*.5)}else i==="cover"&&(p=Math.max(r/l,c/h),f=r,d=c,m=r/p,x=c/p,v=0,u=0);return{containerWidth:r,containerHeight:c,cssWidth:f,cssHeight:d,logicalWidth:m,logicalHeight:x,offsetX:v,offsetY:u,scale:p,dpr:o,aspect:f/Math.max(d,1),safeArea:{...a}}}function ta(n,t,i={}){let e=i.mode??"expand",s=i.designWidth??640,o=i.designHeight??360,a=i.maxDpr??2,r=null;typeof document<"u"&&document.body&&(r=document.createElement("div"),r.setAttribute("aria-hidden","true"),r.style.cssText="position:fixed;top:0;left:0;width:0;height:0;visibility:hidden;pointer-events:none;padding:env(safe-area-inset-top,0px) env(safe-area-inset-right,0px) env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px);",document.body.appendChild(r));let c=()=>{if(!r||typeof window>"u")return{top:0,right:0,bottom:0,left:0};let p=window.getComputedStyle(r);return{top:parseFloat(p.paddingTop)||0,right:parseFloat(p.paddingRight)||0,bottom:parseFloat(p.paddingBottom)||0,left:parseFloat(p.paddingLeft)||0}},l=Jo(n.clientWidth||t.clientWidth||s,n.clientHeight||t.clientHeight||o,e,s,o,Math.min(typeof window<"u"&&window.devicePixelRatio||1,a),c()),h=0,f=0,d=()=>{let p=n.getBoundingClientRect(),v=Math.max(1,p.width||n.clientWidth||s),u=Math.max(1,p.height||n.clientHeight||o),M=typeof window<"u"&&window.devicePixelRatio||1,T=Math.min(M,a);return l=Jo(v,u,e,s,o,T,c()),h=p.left+l.offsetX,f=p.top+l.offsetY,t.style.width=`${l.cssWidth}px`,t.style.height=`${l.cssHeight}px`,e==="fit"||e==="integer"?(t.style.position="absolute",t.style.left=`${l.offsetX}px`,t.style.top=`${l.offsetY}px`):(t.style.left="0px",t.style.top="0px"),e==="integer"?t.style.imageRendering="pixelated":t.style.imageRendering="",i.onResize?.(l),l},m=null;typeof ResizeObserver<"u"&&(m=new ResizeObserver(()=>{d()}),m.observe(n));let x=()=>{d()};return typeof window<"u"&&(window.addEventListener("resize",x,{passive:!0}),window.addEventListener("orientationchange",x,{passive:!0})),d(),{getState:()=>l,resize:()=>d(),setMode(p){return e=p,d()},clientToGame(p,v){let u=p-h,M=v-f,T=u/Math.max(l.cssWidth,1)*l.logicalWidth,w=M/Math.max(l.cssHeight,1)*l.logicalHeight,y=u>=0&&u<=l.cssWidth&&M>=0&&M<=l.cssHeight;return{x:T,y:w,inBounds:y}},compositeCapture(p,v="image/png"){if(!p)return t.toDataURL(v);let u=Math.max(1,t.width),M=Math.max(1,t.height),T=document.createElement("canvas");T.width=u,T.height=M;let w=T.getContext("2d");return w?(w.drawImage(t,0,0,u,M),w.drawImage(p,0,0,u,M),T.toDataURL(v)):t.toDataURL(v)},createCompositeStream(p,v=30){let u=document.createElement("canvas");u.width=Math.max(1,t.width),u.height=Math.max(1,t.height);let M=u.getContext("2d"),T=()=>{if(!M)return;let y=Math.max(1,t.width),g=Math.max(1,t.height);(u.width!==y||u.height!==g)&&(u.width=y,u.height=g),M.clearRect(0,0,y,g),M.drawImage(t,0,0,y,g),p&&M.drawImage(p,0,0,y,g)};T();let w=u.captureStream(v);return{stream:w,update:T,stop(){for(let y of w.getTracks())y.stop()}}},dispose(){m?.disconnect(),m=null,typeof window<"u"&&(window.removeEventListener("resize",x),window.removeEventListener("orientationchange",x)),r&&r.parentNode&&(r.parentNode.removeChild(r),r=null)}}}var gc={left:[{kind:"key",code:"KeyA"},{kind:"key",code:"ArrowLeft"},{kind:"gamepadButton",index:14},{kind:"gamepadAxis",index:0,sign:-1},{kind:"touchAxis",axis:"x",sign:-1}],right:[{kind:"key",code:"KeyD"},{kind:"key",code:"ArrowRight"},{kind:"gamepadButton",index:15},{kind:"gamepadAxis",index:0,sign:1},{kind:"touchAxis",axis:"x",sign:1}],up:[{kind:"key",code:"KeyW"},{kind:"key",code:"ArrowUp"},{kind:"gamepadButton",index:12},{kind:"gamepadAxis",index:1,sign:-1},{kind:"touchAxis",axis:"y",sign:-1}],down:[{kind:"key",code:"KeyS"},{kind:"key",code:"ArrowDown"},{kind:"gamepadButton",index:13},{kind:"gamepadAxis",index:1,sign:1},{kind:"touchAxis",axis:"y",sign:1}],jump:[{kind:"key",code:"Space"},{kind:"gamepadButton",index:0},{kind:"touchButton",action:"jump"}],fire:[{kind:"mouse",button:0},{kind:"key",code:"KeyJ"},{kind:"key",code:"KeyZ"},{kind:"gamepadButton",index:2},{kind:"gamepadButton",index:7},{kind:"touchButton",action:"fire"}],dash:[{kind:"key",code:"ShiftLeft"},{kind:"key",code:"ShiftRight"},{kind:"key",code:"KeyK"},{kind:"gamepadButton",index:1},{kind:"touchButton",action:"dash"}],interact:[{kind:"key",code:"KeyE"},{kind:"gamepadButton",index:3},{kind:"touchButton",action:"interact"}],confirm:[{kind:"key",code:"Enter"},{kind:"key",code:"Space"},{kind:"gamepadButton",index:0}],cancel:[{kind:"key",code:"Escape"},{kind:"key",code:"Backspace"},{kind:"gamepadButton",index:1}],pause:[{kind:"key",code:"Escape"},{kind:"key",code:"KeyP"},{kind:"gamepadButton",index:9}]},xs=class{bindings=new Map;cachedBindingKeys=[];bindingKeysDirty=!0;keysDown=new Set;mouseButtonsDown=new Set;injectedValues=new Map;touchState=null;defaultDeadzone;curValues=new Map;prevHeld=new Set;curHeld=new Set;latchedPress=new Set;bufferRemaining=new Map;coyoteRemaining=new Map;scratchPads=[];stepSeq=0;menuNavStates=new Map;pointer={x:0,y:0,deltaX:0,deltaY:0,wheelDelta:0,buttons:0};pendingDeltaX=0;pendingDeltaY=0;pendingWheel=0;rebindWaiter=null;cleanups=[];disposed=!1;constructor(t={}){if(this.defaultDeadzone=Math.max(0,Math.min(.5,t.gamepadDeadzone??.16)),this.touchState=t.touchState??null,t.mergeDefaults!==!1)for(let[i,e]of Object.entries(gc))this.bindings.set(i,e.map(s=>({...s})));if(t.actions)for(let[i,e]of Object.entries(t.actions))this.bindings.set(i,e.map(s=>({...s})));!t.headless&&typeof window<"u"&&this.attachDom(t.target??window,t.preventDefaultKeys!==!1)}attachDom(t,i){let e=new Set(["Space","ArrowUp","ArrowDown","ArrowLeft","ArrowRight"]),s=d=>{let m=d;if(this.rebindWaiter){if(m.code==="Escape"){let x=this.rebindWaiter;this.rebindWaiter=null,x.reject(new Error("Rebind cancelled by Escape."));return}m.preventDefault(),this.finishRebind({kind:"key",code:m.code});return}if(i&&e.has(m.code)){let x=m.target?.tagName;x!=="INPUT"&&x!=="TEXTAREA"&&x!=="SELECT"&&m.preventDefault()}this.keysDown.has(m.code)||(this.keysDown.add(m.code),this.latchMatchingActions("key",m.code))},o=d=>{let m=d;if(m.code==="MetaLeft"||m.code==="MetaRight"){this.keysDown.clear();return}this.keysDown.delete(m.code)},a=d=>{let m=d;if(this.rebindWaiter&&m.pointerType==="mouse"){this.finishRebind({kind:"mouse",button:m.button});return}m.pointerType==="mouse"&&(this.mouseButtonsDown.has(m.button)||(this.mouseButtonsDown.add(m.button),this.latchMatchingActions("mouse",m.button)),this.pointer.buttons=m.buttons),this.pointer.x=m.clientX,this.pointer.y=m.clientY},r=d=>{let m=d;m.pointerType==="mouse"&&(this.mouseButtonsDown.delete(m.button),this.pointer.buttons=m.buttons)},c=d=>{let m=d,x=typeof m.movementX=="number"&&m.movementX!==0?m.movementX:m.clientX-this.pointer.x,p=typeof m.movementY=="number"&&m.movementY!==0?m.movementY:m.clientY-this.pointer.y;this.pendingDeltaX+=x,this.pendingDeltaY+=p,this.pointer.x=m.clientX,this.pointer.y=m.clientY,this.pointer.buttons=m.buttons},l=d=>{let m=d;this.pendingWheel+=m.deltaY},h=()=>{this.clearHeldDevices()},f=()=>{typeof document<"u"&&document.hidden&&this.clearHeldDevices()};window.addEventListener("keydown",s),window.addEventListener("keyup",o),window.addEventListener("blur",h),t.addEventListener("pointerdown",a),window.addEventListener("pointerup",r),t.addEventListener("pointermove",c),t.addEventListener("wheel",l,{passive:!0}),typeof document<"u"&&document.addEventListener("visibilitychange",f),this.cleanups.push(()=>{window.removeEventListener("keydown",s),window.removeEventListener("keyup",o),window.removeEventListener("blur",h),t.removeEventListener("pointerdown",a),window.removeEventListener("pointerup",r),t.removeEventListener("pointermove",c),t.removeEventListener("wheel",l),typeof document<"u"&&document.removeEventListener("visibilitychange",f)})}latchMatchingActions(t,i){for(let[e,s]of this.bindings.entries())for(let o of s){if(t==="key"&&o.kind==="key"&&o.code===i){this.latchedPress.add(e);break}if(t==="mouse"&&o.kind==="mouse"&&o.button===i){this.latchedPress.add(e);break}}}finishRebind(t){let i=this.rebindWaiter;if(i){if(this.rebindWaiter=null,i.replace)this.bindings.set(i.action,[t]);else{let e=this.bindings.get(i.action)??[];e.push(t),this.bindings.set(i.action,e)}this.bindingKeysDirty=!0,i.resolve(t)}}clearHeldDevices(){this.keysDown.clear(),this.mouseButtonsDown.clear(),this.pointer.buttons=0}setTouchState(t){this.touchState=t}setBindings(t,i){this.bindings.set(t,i.map(e=>({...e}))),this.bindingKeysDirty=!0}clearBindings(t){t===void 0?this.bindings.clear():this.bindings.delete(t),this.bindingKeysDirty=!0}getBindings(t){return(this.bindings.get(t)??[]).map(i=>({...i}))}exportBindings(){let t={};for(let[i,e]of this.bindings.entries())t[i]=e.map(s=>({...s}));return t}rebindNext(t,i={}){return this.rebindWaiter&&(this.rebindWaiter.reject(new Error("Superseded by a new rebindNext() request.")),this.rebindWaiter=null),new Promise((e,s)=>{if(i.signal?.aborted){s(new Error("Rebind aborted."));return}let o=()=>{this.rebindWaiter&&(this.rebindWaiter=null,s(new Error("Rebind aborted.")))};i.signal?.addEventListener("abort",o,{once:!0}),this.rebindWaiter={action:t,replace:i.replace??!0,resolve:a=>{i.signal?.removeEventListener("abort",o),e(a)},reject:a=>{i.signal?.removeEventListener("abort",o),s(a)}}})}injectAction(t,i){let e=typeof i=="boolean"?i?1:0:Math.max(0,Math.min(1,i)),s=this.injectedValues.get(t)??0;e>=.5&&s<.5&&this.latchedPress.add(t),e<=0?this.injectedValues.delete(t):this.injectedValues.set(t,e)}clearInjected(){this.injectedValues.clear()}pollGamepads(){let t=this.scratchPads;if(t.length=0,typeof navigator>"u"||typeof navigator.getGamepads!="function")return t;let i=navigator.getGamepads();for(let e=0;e<i.length;e++){let s=i[e];s&&s.connected&&t.push(s)}return t}readGamepadAxisRadial(t,i,e){let s=i-i%2,o=t.axes[s]??0,a=t.axes[s+1]??0,r=Math.hypot(o,a);if(r<=e)return 0;let c=Math.min(1,(r-e)/Math.max(1e-4,1-e));return(i===s?o:a)/r*c}ensureBindingKeys(){if(this.bindingKeysDirty){this.cachedBindingKeys.length=0;for(let t of this.bindings.keys())this.cachedBindingKeys.push(t);this.bindingKeysDirty=!1}return this.cachedBindingKeys}evaluateAction(t,i){let e=this.injectedValues.get(t)??0,s=this.bindings.get(t);if(s)for(let o=0;o<s.length;o++){let a=s[o];if(a.kind==="key")this.keysDown.has(a.code)&&(e=Math.max(e,1));else if(a.kind==="mouse")this.mouseButtonsDown.has(a.button)&&(e=Math.max(e,1));else if(a.kind==="touchButton")this.touchState?.buttons?.[a.action]&&(e=Math.max(e,1)),a.action==="thrust"&&this.touchState?.thrust&&(e=Math.max(e,1));else if(a.kind==="touchAxis"&&this.touchState){let c=(a.axis==="x"?this.touchState.steerX:this.touchState.steerY)*a.sign;c>0&&(e=Math.max(e,Math.min(1,c)))}else if(a.kind==="gamepadButton")for(let r=0;r<i.length;r++){let c=i[r];if(a.pad!==void 0&&c.index!==a.pad)continue;let l=c.buttons[a.index];l&&(e=Math.max(e,l.pressed?Math.max(1,l.value):l.value))}else if(a.kind==="gamepadAxis"){let r=a.deadzone??this.defaultDeadzone;for(let c=0;c<i.length;c++){let l=i[c];if(a.pad!==void 0&&l.index!==a.pad)continue;let h=this.readGamepadAxisRadial(l,a.index,r)*a.sign;h>0&&(e=Math.max(e,Math.min(1,h)))}}}this.latchedPress.has(t)&&e<.5&&(e=1),this.curValues.set(t,e),e>=.5&&this.curHeld.add(t)}step(t,i){let e=Math.max(0,t),s=i?.decayBuffers!==!1;this.stepSeq+=1;let o=this.pollGamepads();if(this.rebindWaiter&&o.length>0)for(let r=0;r<o.length;r++){let c=o[r];for(let l=0;l<c.buttons.length;l++)if(c.buttons[l]?.pressed){this.finishRebind({kind:"gamepadButton",index:l,pad:c.index});break}if(!this.rebindWaiter)break}if(s)for(let[r,c]of this.bufferRemaining.entries()){let l=c-e;l<=0?this.bufferRemaining.delete(r):this.bufferRemaining.set(r,l)}for(let[r,c]of this.coyoteRemaining.entries()){let l=c-e;l<=0?this.coyoteRemaining.delete(r):this.coyoteRemaining.set(r,l)}this.prevHeld.clear();for(let r of this.curHeld)this.prevHeld.add(r);this.curHeld.clear(),this.curValues.clear();let a=this.ensureBindingKeys();for(let r=0;r<a.length;r++)this.evaluateAction(a[r],o);if(this.injectedValues.size>0)for(let r of this.injectedValues.keys())this.bindings.has(r)||this.evaluateAction(r,o);if(this.latchedPress.size>0)for(let r of this.latchedPress)!this.bindings.has(r)&&!this.injectedValues.has(r)&&this.evaluateAction(r,o);for(let r of this.curHeld)(!this.prevHeld.has(r)||this.latchedPress.has(r))&&this.bufferRemaining.set(r,.5);this.latchedPress.clear(),this.pointer.deltaX=this.pendingDeltaX,this.pointer.deltaY=this.pendingDeltaY,this.pointer.wheelDelta=this.pendingWheel,this.pendingDeltaX=0,this.pendingDeltaY=0,this.pendingWheel=0}value(t){return this.curValues.get(t)??0}pressed(t){return this.curHeld.has(t)}justPressed(t){return this.curHeld.has(t)&&!this.prevHeld.has(t)}justReleased(t){return!this.curHeld.has(t)&&this.prevHeld.has(t)}axis(t,i){return this.value(i)-this.value(t)}vector2(t="left",i="right",e="up",s="down"){let o=this.axis(t,i),a=this.axis(e,s),r=Math.hypot(o,a);return r>1&&(o/=r,a/=r),[o,a]}vector2WorldXZ(t,i="left",e="right",s="up",o="down"){let[a,r]=this.vector2(i,e,s,o);if(a===0&&r===0)return[0,0];let c=t.target[0]-t.pos[0],l=t.target[2]-t.pos[2],h=Math.hypot(c,l);if(h>1e-6)c/=h,l/=h;else if(t.mode==="oblique"&&t.obliqueYawDeg!==void 0){let u=t.obliqueYawDeg*Math.PI/180;c=-Math.sin(u),l=-Math.cos(u)}else c=0,l=-1;let f=-l,d=c,m=-r,x=f*a+c*m,p=d*a+l*m,v=Math.hypot(x,p);return v>1&&(x/=v,p/=v),[x===0?0:x,p===0?0:p]}menuDirection(t={}){let i=Math.max(.05,Math.min(1,t.activate??.6)),e=Math.max(0,Math.min(i,t.release??.3)),s=t.left??"left",o=t.right??"right",a=t.up??"up",r=t.down??"down",c=`${s}|${o}|${a}|${r}`,l=this.menuNavStates.get(c);if(l||(l={sx:0,sy:0,lastSeq:-1,outX:0,outY:0},this.menuNavStates.set(c,l)),l.lastSeq===this.stepSeq)return[l.outX,l.outY];let h=this.axis(s,o),f=this.axis(a,r),d=0;l.sx===0?h>=i?(l.sx=1,d=1):h<=-i&&(l.sx=-1,d=-1):l.sx===1?h<=-i?(l.sx=-1,d=-1):h<=e&&(l.sx=0):h>=i?(l.sx=1,d=1):h>=-e&&(l.sx=0);let m=0;return l.sy===0?f>=i?(l.sy=1,m=1):f<=-i&&(l.sy=-1,m=-1):l.sy===1?f<=-i?(l.sy=-1,m=-1):f<=e&&(l.sy=0):f>=i?(l.sy=1,m=1):f>=-e&&(l.sy=0),l.outX=d,l.outY=m,l.lastSeq=this.stepSeq,[d,m]}buffer(t,i=.14){let e=this.bufferRemaining.get(t);return e===void 0||e<=0?!1:.5-e<=i+1e-6}consumeBuffer(t){this.bufferRemaining.delete(t)}consumeBuffers(t){for(let i=0;i<t.length;i++)this.bufferRemaining.delete(t[i])}consumeFirstBuffered(t,i,e=!0){for(let s=0;s<t.length;s++){let o=t[s],a=this.bufferRemaining.get(o);if(!(a===void 0||a<=0)&&!(i!==void 0&&.5-a>i+1e-6))return e!==!1?this.consumeBuffers(t):this.bufferRemaining.delete(o),o}return null}markCoyote(t,i=.12){this.coyoteRemaining.set(t,Math.max(0,i))}coyote(t){return(this.coyoteRemaining.get(t)??0)>0}consumeCoyote(t){this.coyoteRemaining.delete(t)}getPointer(){return this.pointer}rumble(t,i=t,e=120,s){let o=this.pollGamepads(),a=!1;for(let r of o){if(s!==void 0&&r.index!==s)continue;let c=r.vibrationActuator;if(c&&typeof c.playEffect=="function")try{c.playEffect("dual-rumble",{startDelay:0,duration:Math.max(10,e),strongMagnitude:Math.max(0,Math.min(1,t)),weakMagnitude:Math.max(0,Math.min(1,i))}),a=!0}catch{}}return a}dispose(){if(!this.disposed){this.disposed=!0;for(let t of this.cleanups)t();this.cleanups.length=0,this.clearHeldDevices(),this.rebindWaiter&&(this.rebindWaiter.reject(new Error("InputManager disposed.")),this.rebindWaiter=null)}}};var me=Math.PI*2,ea=-120,Mc=[1,2.756,5.404,8.933,13.344,18.64],wc=[1,2,3,4.5,6.2];function Ut(n,t,i){return Number.isFinite(n)?n<t?t:n>i?i:n:t}function vs(n){let t=n>>>0;return t===0&&(t=1831565813),t^=t<<13,t^=t>>>17,t^=t<<5,t>>>0}function Sc(n){let t=2166136261;for(let i=0;i<n.length;i++)t^=n.charCodeAt(i),t=Math.imul(t,16777619)>>>0;return t===0?1337:t}function ia(n){if(!Number.isFinite(n))return 0;let t=Math.abs(n);if(t<=.95)return n;let i=t-.95,e=.95+.045*Math.tanh(i/.045);return n<0?-e:e}var sa={jump:{wave:"square",freq:260,slide:680,attack:.004,sustain:.04,release:.1,volume:.35},laser:{wave:"sawtooth",freq:880,slide:-1800,attack:.002,sustain:.03,release:.09,volume:.32},hit:{wave:"noise",freq:180,slide:-320,attack:.001,sustain:.02,release:.08,bitCrush:6,volume:.45},explosion:{wave:"noise",freq:110,slide:-95,attack:.003,sustain:.09,release:.34,bitCrush:5,volume:.55},coin:{wave:"triangle",freq:720,slide:420,attack:.002,sustain:.05,release:.14,volume:.36},powerup:{wave:"square",freq:330,slide:920,modRate:24,modDepth:35,attack:.005,sustain:.12,release:.18,volume:.35},click:{wave:"sine",freq:620,slide:-140,attack:.001,sustain:.012,release:.03,volume:.28},step:{wave:"noise",freq:240,slide:-200,attack:.001,sustain:.01,release:.035,bitCrush:8,volume:.18},unstack:{wave:"triangle",freq:420,slide:-640,modRate:36,modDepth:50,attack:.002,sustain:.04,release:.14,volume:.4}};function xn(n,t=22050){let i=n.wave??"square",e=Math.max(20,n.freq??440),s=n.slide??0,o=n.deltaSlide??0,a=Math.max(.001,n.attack??.005),r=Math.max(0,n.sustain??.04),c=Math.max(.005,n.release??.12),l=n.modRate??0,h=n.modDepth??0,f=Math.max(0,n.bitCrush??0),d=Math.max(0,Math.min(1,n.volume??.45)),m=Math.min(4,a+r+c),x=Math.max(16,Math.ceil(m*t)),p=new Float32Array(x),v=1/t,u=0,M=19088743,T=0,w=0;for(let y=0;y<x;y++){let g=y*v,b=1;g<a?b=g/a:g>a+r&&(b=Math.max(0,1-(g-a-r)/c));let S=l>0?Math.sin(g*l*me)*h:0,E=Math.max(20,e+s*g+.5*o*g*g+S);u+=E*v;let D=u-Math.floor(u),R=0;if(i==="sine")R=Math.sin(D*me);else if(i==="square")R=D<.5?1:-1;else if(i==="sawtooth")R=D*2-1;else if(i==="triangle")R=1-4*Math.abs(D-.5);else{let A=Math.max(1,Math.floor(t/Math.max(40,E*8)));w<=0&&(M=M*1664525+1013904223>>>0,T=M/4294967295*2-1,w=A),w--,R=T}if(f>0){let A=Math.pow(2,Math.min(12,f));R=Math.round(R*A)/A}p[y]=R*b*d}return p}var ne=class{low=0;band=0;high=0;sampleRate;a1=0;a2=0;a3=0;k=Math.SQRT2;ic1eq=0;ic2eq=0;out=[0,0,0];constructor(t=48e3){this.sampleRate=Math.max(1e3,Number.isFinite(t)?t:48e3),this.setParams(1e3,Math.SQRT1_2)}setParams(t,i=Math.SQRT1_2){let e=Ut(t,10,this.sampleRate*.45),s=Math.max(.5,Number.isFinite(i)?i:Math.SQRT1_2),o=Math.tan(Math.PI*e/this.sampleRate),a=1/s;this.a1=1/(1+o*(o+a)),this.a2=o*this.a1,this.a3=o*this.a2,this.k=a}step(t){let i=Number.isFinite(t)?t:0,e=i-this.ic2eq,s=this.a1*this.ic1eq+this.a2*e,o=this.ic2eq+this.a2*this.ic1eq+this.a3*e;this.ic1eq=2*s-this.ic1eq,this.ic2eq=2*o-this.ic2eq,this.low=o,this.band=s,this.high=i-this.k*s-o}process(t){return this.step(t),this.out[0]=this.low,this.out[1]=this.band,this.out[2]=this.high,this.out}reset(){this.ic1eq=0,this.ic2eq=0,this.low=0,this.band=0,this.high=0,this.out[0]=0,this.out[1]=0,this.out[2]=0}},ze=12,Tc=128,Ui=class{silenceAfterFrames;sampleRate;initialSeed;rngState;bodyL;bodyR;whistleL;whistleR;leavesL;leavesR;rainL;rainR;dropActive=new Uint8Array(ze);dropPhase=new Float32Array(ze);dropFreq=new Float32Array(ze);dropChirp=new Float32Array(ze);dropAmp=new Float32Array(ze);dropDecay=new Float32Array(ze);dropPanL=new Float32Array(ze);dropPanR=new Float32Array(ze);activeDropCount=0;targetWind=0;targetGust=0;targetRain=0;targetLevel=1;curWind=0;curGust=0;curRain=0;curLevel=0;dialAlpha;levelAlpha;framesSinceTouch=0;blockCountdown=0;constructor(t=48e3,i=1337){this.sampleRate=Math.max(8e3,Number.isFinite(t)?Math.round(t):48e3),this.initialSeed=i>>>0||1337,this.rngState=this.initialSeed,this.silenceAfterFrames=Math.round(this.sampleRate*4),this.dialAlpha=1-Math.exp(-1/(.035*this.sampleRate)),this.levelAlpha=1-Math.exp(-1/(.02*this.sampleRate)),this.bodyL=new ne(this.sampleRate),this.bodyR=new ne(this.sampleRate),this.whistleL=new ne(this.sampleRate),this.whistleR=new ne(this.sampleRate),this.leavesL=new ne(this.sampleRate),this.leavesR=new ne(this.sampleRate),this.rainL=new ne(this.sampleRate),this.rainR=new ne(this.sampleRate),this.updateFilterTunings(0,0,0)}nextUnit(){return this.rngState=vs(this.rngState),this.rngState/4294967296}nextSigned(){return this.rngState=vs(this.rngState),this.rngState/2147483648-1}touch(){this.framesSinceTouch=0}setLevel(t){this.targetLevel=Ut(t,0,2),this.framesSinceTouch=0}setTarget(t){t.wind!==void 0&&(this.targetWind=Ut(t.wind,0,2)),t.gust!==void 0&&(this.targetGust=Ut(t.gust,0,2)),t.rain!==void 0&&(this.targetRain=Ut(t.rain,0,1.5)),t.level!==void 0&&(this.targetLevel=Ut(t.level,0,2)),this.framesSinceTouch=0}updateFilterTunings(t,i,e){let s=Ut(t+i*.85,0,2);this.bodyL.setParams(90+s*170,.72),this.bodyR.setParams(97+s*182,.72);let a=7.5+Ut((i-.35)/.65,0,1.5)*5;this.whistleL.setParams(520+i*680+t*140,a),this.whistleR.setParams(558+i*715+t*150,a+.3);let r=Ut(t+i,0,2.2);this.leavesL.setParams(1780+r*1050,1.4),this.leavesR.setParams(1940+r*1120,1.45);let c=Ut(e,0,1.2);this.rainL.setParams(2450-c*620,.707),this.rainR.setParams(2620-c*670,.707)}spawnRaindrop(t){let i=-1,e=0,s=this.dropAmp[0];for(let h=0;h<ze;h++){if(this.dropActive[h]===0){i=h;break}this.dropAmp[h]<s&&(s=this.dropAmp[h],e=h)}i<0&&(i=e);let o=900+this.nextUnit()*2800,a=.009+this.nextUnit()*.024,r=(.04+this.nextUnit()*.08)*(.4+.6*Ut(t,0,1)),l=(this.nextSigned()+1)*.25*Math.PI;this.dropActive[i]===0&&this.activeDropCount++,this.dropActive[i]=1,this.dropPhase[i]=0,this.dropFreq[i]=o,this.dropChirp[i]=1+(.28+this.nextUnit()*.45)/(a*this.sampleRate),this.dropAmp[i]=r,this.dropDecay[i]=Math.exp(-1/(a*this.sampleRate)),this.dropPanL[i]=Math.cos(l),this.dropPanR[i]=Math.sin(l)}stepStereo(t,i,e){let s=Math.min(e!==void 0?Math.max(0,Math.floor(e)):Math.min(t.length,i.length),t.length,i.length);if(s<=0)return;let o=1/this.sampleRate,a=this.sampleRate*.4,r=this.dialAlpha,c=this.levelAlpha,l=this.silenceAfterFrames,h=this.rngState>>>0;for(let f=0;f<s;f++){this.framesSinceTouch++;let m=l>0&&Number.isFinite(l)&&this.framesSinceTouch>l?0:this.targetLevel;this.curWind+=(this.targetWind-this.curWind)*r,this.curGust+=(this.targetGust-this.curGust)*r,this.curRain+=(this.targetRain-this.curRain)*r,this.curLevel+=(m-this.curLevel)*c;let x=this.curWind,p=this.curGust,v=this.curRain,u=this.curLevel;this.blockCountdown<=0&&(this.updateFilterTunings(x,p,v),this.blockCountdown=Tc),this.blockCountdown--,h^=h<<13,h^=h>>>17,h^=h<<5;let M=(h>>>0)*(2/4294967295)-1;h^=h<<13,h^=h>>>17,h^=h<<5;let T=.78*((h>>>0)*(2/4294967295)-1)+.22*M;h^=h<<13,h^=h>>>17,h^=h<<5;let w=.78*((h>>>0)*(2/4294967295)-1)+.22*M;this.bodyL.step(T),this.bodyR.step(w),this.whistleL.step(T),this.whistleR.step(w),this.leavesL.step(T),this.leavesR.step(w),this.rainL.step(T),this.rainR.step(w);let y=x+p*.85,g=y>1.5?1.5:y<0?0:y,b=(.16*x+.26*p)*(.65+.35*g),S=(p-.35)*(1/.65),E=S<=0?0:S>1.5?1.5:S,D=E>0?E*E*(.16/Math.sqrt(7.5+E*5)):0,R=x*.55+p*.95,A=(R<=0?0:R>1.8?1.8:R)*.14,C=v*.28,P=this.bodyL.low*b+this.whistleL.band*D+this.leavesL.band*A+(this.rainL.high*.85+this.rainL.band*.25)*C,L=this.bodyR.low*b+this.whistleR.band*D+this.leavesR.band*A+(this.rainR.high*.85+this.rainR.band*.25)*C;if(v>.02){let I=8+85*v*v,U=Math.min(.25,I*o);h^=h<<13,h^=h>>>17,h^=h<<5,(h>>>0)*(1/4294967296)<U&&(this.rngState=h>>>0,this.spawnRaindrop(v),h=this.rngState>>>0)}if(this.activeDropCount>0)for(let I=0;I<ze;I++){if(this.dropActive[I]===0)continue;let U=this.dropAmp[I],V=this.dropPhase[I],W=Math.sin(V)*U;P+=W*this.dropPanL[I],L+=W*this.dropPanR[I];let k=this.dropFreq[I]*this.dropChirp[I];k>a&&(k=a),this.dropFreq[I]=k;let N=V+me*k*o;N>=me&&(N-=me),this.dropPhase[I]=N;let q=U*this.dropDecay[I];q<1e-4?(this.dropActive[I]=0,this.dropAmp[I]=0,this.activeDropCount--):this.dropAmp[I]=q}let B=P*u*(1/.98),_=L*u*(1/.98);t[f]=B>=3?.98:B<=-3?-.98:.98*(B*(27+B*B)/(27+9*B*B)),i[f]=_>=3?.98:_<=-3?-.98:.98*(_*(27+_*_)/(27+9*_*_))}this.rngState=h>>>0}reset(){this.rngState=this.initialSeed,this.curWind=0,this.curGust=0,this.curRain=0,this.curLevel=0,this.framesSinceTouch=0,this.blockCountdown=0,this.bodyL.reset(),this.bodyR.reset(),this.whistleL.reset(),this.whistleR.reset(),this.leavesL.reset(),this.leavesR.reset(),this.rainL.reset(),this.rainR.reset(),this.dropActive.fill(0),this.dropPhase.fill(0),this.dropFreq.fill(0),this.dropChirp.fill(0),this.dropAmp.fill(0),this.dropDecay.fill(0),this.dropPanL.fill(0),this.dropPanR.fill(0),this.activeDropCount=0,this.updateFilterTunings(0,0,0)}};function vn(n,t=48e3){let i=Math.max(8e3,Number.isFinite(t)?Math.round(t):48e3),e=n.kind,s=e==="air"?.22:e==="steel"?.38:e==="thump"?.18:.28,o=e==="air"?950:e==="steel"?620:e==="thump"?110:440,a=e==="steel"?4.5:e==="thump"?5.5:4,r=Ut(n.durationSec??s,.015,4),c=Ut(n.pitchHz??o,20,i*.42),l=Ut(n.gain??.85,0,2),h=Ut(n.brightness??.65,0,1),f=Math.max(.25,Number.isFinite(n.decay)?n.decay:a),d=Math.max(32,Math.round(r*i)),m=new Float32Array(d),x=1/i,p=d>1?1/(d-1):1,v=(n.seed!==void 0?n.seed>>>0:Sc(`foley:${e}`))||1337,u=()=>(v=vs(v),v/2147483648-1),M=()=>(v=vs(v),v/4294967296);if(e==="air"){let y=new ne(i),g=1.6+h*2.4,b=1/Math.sqrt(g),S=c*(.55+h*1.15),E=c*(1.15+h*1.35),D=c*.28;for(let R=0;R<d;R++){let A=R*p;if((R&7)===0){let L=A<.25?S+(E-S)*(A/.25):E+(D-E)*((A-.25)/.75);y.setParams(L,g)}y.process(u());let C=Math.pow(Math.sin(Math.PI*A),1.35)*Math.exp(-.65*A),P=(y.band*b*.88+y.low*.18)*C;m[R]=P}}else if(e==="steel"){let y=n.partials&&n.partials.length>0?n.partials:Mc,g=y.length,b=new Float64Array(g),S=new Float64Array(g),E=new Float64Array(g),D=new Float64Array(g),R=new Float64Array(g),A=0,C=i*.46;for(let _=0;_<g;_++){let I=c*Math.max(.1,y[_]);if(I>=C){b[_]=0,R[_]=0;continue}b[_]=I,S[_]=Math.min(C,I*(1.0032+_*7e-4)),E[_]=M()*me,D[_]=M()*me;let U=Math.pow(.62+h*.3,_);R[_]=U,A+=U}let P=A>1e-6?.82/A:0,L=new ne(i);L.setParams(Ut(c*3.8,1200,i*.42),1.5);let B=.45+.55*h;for(let _=0;_<d;_++){let I=_*x,U=_*p,V=0;for(let N=0;N<g;N++){let q=b[N];if(q<=0)continue;let K=Math.exp(-f*(1+N*.52)*U),nt=Math.sin(E[N]),Y=N<3?Math.sin(D[N])*.45:0;V+=(nt+Y)*R[N]*K,E[N]+=me*q*x,N<3&&(D[N]+=me*S[N]*x)}L.process(u());let W=Math.exp(-I/.0035),k=(L.band*.65+L.high*.35)*W*B;m[_]=V*P+k}}else if(e==="thump"){let y=new ne(i);y.setParams(Ut(c*(2.4+h*5),160,i*.4),.9);let g=Math.max(.008,r*.18),b=.35+h*.35,S=0;for(let E=0;E<d;E++){let D=E*x,R=E*p,A=c*(.45+1.75*Math.exp(-8*R));S+=me*A*x;let C=Math.sin(S)*Math.exp(-f*R);y.process(u());let P=y.low*Math.exp(-D/g);m[E]=C*.78+P*b}}else{let y=n.partials&&n.partials.length>0?n.partials:wc,g=y.length,b=new Float64Array(g),S=new Float64Array(g),E=new Float64Array(g),D=i*.46,R=0;for(let L=0;L<g;L++){let B=c*Math.max(.1,y[L]);if(B>=D)continue;b[L]=B,S[L]=M()*me;let _=Math.pow(.55+h*.38,L);E[L]=_,R+=_}let A=R>1e-6?.8/R:0,C=new ne(i);C.setParams(Ut(c*(1.2+h*3.2),200,i*.42),1.35);let P=Math.max(.01,r*.2);for(let L=0;L<d;L++){let B=L*x,_=L*p,I=0;for(let V=0;V<g;V++){let W=b[V];if(W<=0)continue;let k=Math.exp(-f*(1+V*.35)*_);I+=Math.sin(S[V])*E[V]*k,S[V]+=me*W*x}C.process(u());let U=C.band*Math.exp(-B/P)*h*.35;m[L]=I*A+U}}let T=Math.min(Math.floor(d*.25),Math.max(1,Math.round(i*.002))),w=Math.min(Math.floor(d*.4),Math.max(1,Math.round(i*.005)));for(let y=0;y<d;y++){let g=.98*Math.tanh(m[y]*l/.98);if(y<T){let S=.5-.5*Math.cos(Math.PI*y/T);g*=S}let b=d-1-y;if(b<w){let S=.5-.5*Math.cos(Math.PI*b/w);g*=S}m[y]=g===0?0:g}return m}function Ec(n,t){let i=Math.max(1,Number.isFinite(t)?Math.round(t):48e3),e=n.length-(n.length&1),s=e*2,o=new Uint8Array(44+s),a=new DataView(o.buffer,o.byteOffset,o.byteLength);o[0]=82,o[1]=73,o[2]=70,o[3]=70,a.setUint32(4,36+s,!0),o[8]=87,o[9]=65,o[10]=86,o[11]=69,o[12]=102,o[13]=109,o[14]=116,o[15]=32,a.setUint32(16,16,!0),a.setUint16(20,1,!0),a.setUint16(22,2,!0),a.setUint32(24,i,!0),a.setUint32(28,i*4,!0),a.setUint16(32,4,!0),a.setUint16(34,16,!0),o[36]=100,o[37]=97,o[38]=116,o[39]=97,a.setUint32(40,s,!0);let r=44;for(let c=0;c<e;c++){let l=n[c],h=Number.isFinite(l)?l<-1?-1:l>1?1:l:0,f=h<0?Math.round(h*32768):Math.round(h*32767),d=f<-32768?-32768:f>32767?32767:f;a.setInt16(r,d,!0),r+=2}return o}function Ac(n){return typeof n.kind=="string"}function Dc(n,t,i){let e=n.length;if(e===0){i.wind=0,i.gust=0,i.rain=0,i.level=0;return}if(e===1||t<=n[0].time){let m=n[0];i.wind=m.wind,i.gust=m.gust,i.rain=m.rain,i.level=m.level??1;return}let s=n[e-1];if(t>=s.time){i.wind=s.wind,i.gust=s.gust,i.rain=s.rain,i.level=s.level??1;return}let o=0,a=e-1;for(;a-o>1;){let m=o+a>>>1;n[m].time<=t?o=m:a=m}let r=n[o],c=n[a],l=c.time-r.time,h=l>1e-6?Ut((t-r.time)/l,0,1):0;i.wind=r.wind+(c.wind-r.wind)*h,i.gust=r.gust+(c.gust-r.gust)*h,i.rain=r.rain+(c.rain-r.rain)*h;let f=r.level??1,d=c.level??1;i.level=f+(d-f)*h}function na(n,t,i){let e=Math.max(8e3,Number.isFinite(i?.sampleRate)?Math.round(i.sampleRate):48e3),s=null;for(let g=0;g<n.length;g++){let b=n[g];"kind"in b&&b.kind==="bus"||typeof b.time!="number"&&"timeMs"in b&&Number.isFinite(b.timeMs)&&(s===null||b.timeMs<s)&&(s=b.timeMs)}let o=[];for(let g=0;g<n.length;g++){let b=n[g];if("kind"in b&&b.kind==="bus")continue;let S="sound"in b?b.sound:b.id;if(!S)continue;let E=typeof b.time=="number"&&Number.isFinite(b.time)?Math.max(0,b.time):"timeMs"in b&&Number.isFinite(b.timeMs)?Math.max(0,(b.timeMs-(s??b.timeMs))/1e3):0;o.push({time:E,sound:S,volume:b.volume,pan:b.pan,pitch:b.pitch})}let a=new Map,r=g=>{let b=a.get(g);if(b)return b;let S=t[g];if(!S)return null;let E=Ac(S)?vn(S,e):xn(S,e);return a.set(g,E),E},c=i?.weatherSamples&&i.weatherSamples.length>0?[...i.weatherSamples].sort((g,b)=>g.time-b.time):null,l=i?.durationSec;if(l===void 0||!Number.isFinite(l)){let g=.5;c&&c.length>0&&(g=Math.max(g,c[c.length-1].time+.1));for(let b=0;b<o.length;b++){let S=o[b],E=r(S.sound);if(!E)continue;let D=Ut(S.pitch??1,.1,8),R=S.time+E.length/(e*D);R>g&&(g=R)}l=g}else l=Math.max(.01,l);let h=Math.max(1,Math.round(l*e)),f=new Float32Array(h),d=new Float32Array(h);if(c&&c.length>0){let g=new Ui(e,i?.seed??1337),b=256,S=new Float32Array(b),E=new Float32Array(b),D={wind:0,gust:0,rain:0,level:1};for(let R=0;R<h;R+=b){let A=Math.min(b,h-R),C=(R+A*.5)/e;Dc(c,C,D),g.setTarget(D),g.stepStereo(S,E,A);for(let P=0;P<A;P++)f[R+P]=S[P],d[R+P]=E[P]}}let m=0;for(let g=0;g<o.length;g++){let b=o[g],S=r(b.sound);if(!S||S.length===0)continue;let E=Math.max(0,Number.isFinite(b.volume)?b.volume:1);if(E<=1e-6)continue;let D=Math.round(b.time*e);if(D>=h)continue;let R=Ut(b.pitch??1,.1,8),C=(Ut(b.pan??0,-1,1)+1)*.25*Math.PI,P=Math.cos(C)*E,L=Math.sin(C)*E,B=Math.floor((S.length-1)/R)+1,_=Math.max(0,-D),I=Math.min(B,h-D);if(!(I<=_))if(m++,Math.abs(R-1)<1e-6)for(let U=_;U<I;U++){let V=S[U],W=D+U;f[W]+=V*P,d[W]+=V*L}else{let U=S.length-1;for(let V=_;V<I;V++){let W=V*R,k=Math.floor(W);if(k>U)break;let N=W-k,q=S[k],K=k<U?S[k+1]:0,nt=q+(K-q)*N,Y=D+V;f[Y]+=nt*P,d[Y]+=nt*L}}}let x=new Float32Array(h*2),p=0,v=0,u=0;for(let g=0;g<h;g++){let b=ia(f[g]),S=ia(d[g]),E=Math.abs(b),D=Math.abs(S);E>p&&(p=E),D>p&&(p=D),E>=.9999&&u++,D>=.9999&&u++,v+=b*b+S*S,x[g*2]=b,x[g*2+1]=S}let M=Math.sqrt(v/(h*2)),T=p>1e-6?20*Math.log10(p):ea,w=M>1e-6?20*Math.log10(M):ea;return{wav:Ec(x,e),peakDb:T,rmsDb:w,clippedSamples:u,activeEvents:m,durationSec:h/e,sampleRate:e}}function oa(n,t){let i=Math.max(1e-4,Number.isFinite(n)?n:1.5),e=i*.6,s=!1,o=0,a=0,r=!1,c=e;return{update(l,h){let f=l[0],d=l[2];if(!s){s=!0,o=f,a=d,r=h,c=e;return}if(!h){o=f,a=d,r=!1,c=e;return}r||(c=e,r=!0);let m=Math.hypot(f-o,d-a);if(o=f,a=d,m<=0)return;c+=m;let x=0;for(;c>=i&&x<4;)c-=i,x++,t([l[0],l[1],l[2]]);c>=i&&(c=c%i)},reset(){s=!1,o=0,a=0,r=!1,c=e}}}var aa="aastack-weather-processor",Rc=`
class AastackWeatherProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    const sr = (typeof sampleRate === "number" && sampleRate > 0) ? sampleRate : 48000;
    this.sr = sr;
    this.rng = 1337;
    this.alive = true;
    this.tWind = 0;
    this.tGust = 0;
    this.tRain = 0;
    this.tLevel = 0;
    this.cWind = 0;
    this.cGust = 0;
    this.cRain = 0;
    this.cLevel = 0;
    this.dialAlpha = 1 - Math.exp(-1 / (0.035 * sr));
    this.levelAlpha = 1 - Math.exp(-1 / (0.020 * sr));
    this.patience = Math.round(sr * 4);
    this.sinceTouch = 0;
    this.blockCountdown = 0;

    const mkSvf = () => ({ a1: 0, a2: 0, a3: 0, k: Math.SQRT2, ic1: 0, ic2: 0, low: 0, band: 0, high: 0 });
    this.bodyL = mkSvf();
    this.bodyR = mkSvf();
    this.whistleL = mkSvf();
    this.whistleR = mkSvf();
    this.leavesL = mkSvf();
    this.leavesR = mkSvf();
    this.rainL = mkSvf();
    this.rainR = mkSvf();

    this.dropCount = 12;
    this.dActive = new Uint8Array(12);
    this.dPhase = new Float32Array(12);
    this.dFreq = new Float32Array(12);
    this.dChirp = new Float32Array(12);
    this.dAmp = new Float32Array(12);
    this.dDecay = new Float32Array(12);
    this.dPanL = new Float32Array(12);
    this.dPanR = new Float32Array(12);

    this.tune(0, 0, 0);

    this.port.onmessage = (ev) => {
      const d = ev.data;
      if (!d) return;
      if (d.stop) {
        this.alive = false;
        return;
      }
      if (typeof d.wind === "number") this.tWind = Math.max(0, Math.min(2, d.wind));
      if (typeof d.gust === "number") this.tGust = Math.max(0, Math.min(2, d.gust));
      if (typeof d.rain === "number") this.tRain = Math.max(0, Math.min(1.5, d.rain));
      if (typeof d.level === "number") this.tLevel = Math.max(0, Math.min(2, d.level));
      this.sinceTouch = 0;
    };
  }

  nextU32() {
    let x = this.rng >>> 0;
    if (x === 0) x = 0x6d2b79f5;
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    this.rng = x >>> 0;
    return this.rng;
  }

  nextUnit() {
    return this.nextU32() / 4294967296;
  }

  nextSigned() {
    return (this.nextU32() / 2147483648) - 1;
  }

  setSvf(s, cutoff, q) {
    const fc = Math.max(10, Math.min(this.sr * 0.45, cutoff));
    const safeQ = Math.max(0.5, q);
    const g = Math.tan((Math.PI * fc) / this.sr);
    const k = 1 / safeQ;
    s.a1 = 1 / (1 + g * (g + k));
    s.a2 = g * s.a1;
    s.a3 = g * s.a2;
    s.k = k;
  }

  stepSvf(s, x) {
    const v3 = x - s.ic2;
    const v1 = s.a1 * s.ic1 + s.a2 * v3;
    const v2 = s.ic2 + s.a2 * s.ic1 + s.a3 * v3;
    s.ic1 = 2 * v1 - s.ic1;
    s.ic2 = 2 * v2 - s.ic2;
    s.low = v2;
    s.band = v1;
    s.high = x - s.k * v1 - v2;
  }

  tune(w, g, r) {
    const wEff = Math.max(0, Math.min(2, w + g * 0.85));
    this.setSvf(this.bodyL, 90 + wEff * 170, 0.72);
    this.setSvf(this.bodyR, 97 + wEff * 182, 0.72);
    const wDrive = Math.max(0, Math.min(1.5, (g - 0.35) / 0.65));
    const wQ = 7.5 + wDrive * 5.0;
    this.setSvf(this.whistleL, 520 + g * 680 + w * 140, wQ);
    this.setSvf(this.whistleR, 558 + g * 715 + w * 150, wQ + 0.3);
    const fDrive = Math.max(0, Math.min(2.2, w + g));
    this.setSvf(this.leavesL, 1780 + fDrive * 1050, 1.4);
    this.setSvf(this.leavesR, 1940 + fDrive * 1120, 1.45);
    const rCut = Math.max(0, Math.min(1.2, r));
    this.setSvf(this.rainL, 2450 - rCut * 620, 0.707);
    this.setSvf(this.rainR, 2620 - rCut * 670, 0.707);
  }

  spawnDrop(rain) {
    let slot = -1;
    let qIdx = 0;
    let qAmp = this.dAmp[0];
    for (let i = 0; i < this.dropCount; i++) {
      if (this.dActive[i] === 0) { slot = i; break; }
      if (this.dAmp[i] < qAmp) { qAmp = this.dAmp[i]; qIdx = i; }
    }
    if (slot < 0) slot = qIdx;
    const freq = 900 + this.nextUnit() * 2800;
    const tau = 0.009 + this.nextUnit() * 0.024;
    const amp = (0.04 + this.nextUnit() * 0.08) * (0.4 + 0.6 * Math.min(1, rain));
    const pan = this.nextSigned();
    const theta = (pan + 1) * 0.25 * Math.PI;
    this.dActive[slot] = 1;
    this.dPhase[slot] = 0;
    this.dFreq[slot] = freq;
    this.dChirp[slot] = 1 + (0.28 + this.nextUnit() * 0.45) / (tau * this.sr);
    this.dAmp[slot] = amp;
    this.dDecay[slot] = Math.exp(-1 / (tau * this.sr));
    this.dPanL[slot] = Math.cos(theta);
    this.dPanR[slot] = Math.sin(theta);
  }

  process(_inputs, outputs) {
    if (!this.alive) return false;
    const out = outputs[0];
    if (!out || out.length === 0) return true;
    const outL = out[0];
    const outR = out.length > 1 ? out[1] : null;
    const n = outL.length;
    const invSr = 1 / this.sr;
    const twoPi = Math.PI * 2;
    const maxDropFreq = this.sr * 0.4;

    for (let i = 0; i < n; i++) {
      this.sinceTouch++;
      const effLevel = this.sinceTouch > this.patience ? 0 : this.tLevel;
      this.cWind += (this.tWind - this.cWind) * this.dialAlpha;
      this.cGust += (this.tGust - this.cGust) * this.dialAlpha;
      this.cRain += (this.tRain - this.cRain) * this.dialAlpha;
      this.cLevel += (effLevel - this.cLevel) * this.levelAlpha;

      const w = this.cWind;
      const g = this.cGust;
      const r = this.cRain;
      const lv = this.cLevel;

      if (this.blockCountdown <= 0) {
        this.tune(w, g, r);
        this.blockCountdown = 32;
      }
      this.blockCountdown--;

      const common = this.nextSigned();
      const rawL = 0.78 * this.nextSigned() + 0.22 * common;
      const rawR = 0.78 * this.nextSigned() + 0.22 * common;

      this.stepSvf(this.bodyL, rawL);
      this.stepSvf(this.bodyR, rawR);
      this.stepSvf(this.whistleL, rawL);
      this.stepSvf(this.whistleR, rawR);
      this.stepSvf(this.leavesL, rawL);
      this.stepSvf(this.leavesR, rawR);
      this.stepSvf(this.rainL, rawL);
      this.stepSvf(this.rainR, rawR);

      const wEff = Math.max(0, Math.min(2, w + g * 0.85));
      const bodyG = (0.16 * w + 0.26 * g) * (0.65 + 0.35 * Math.min(1.5, wEff));
      const wDrive = Math.max(0, Math.min(1.5, (g - 0.35) / 0.65));
      const wQ = 7.5 + wDrive * 5.0;
      const whistleG = wDrive * wDrive * (0.16 / Math.sqrt(wQ));
      const leavesG = Math.max(0, Math.min(1.8, w * 0.55 + g * 0.95)) * 0.14;
      const rainG = r * 0.28;

      let mL =
        this.bodyL.low * bodyG +
        this.whistleL.band * whistleG +
        this.leavesL.band * leavesG +
        (this.rainL.high * 0.85 + this.rainL.band * 0.25) * rainG;
      let mR =
        this.bodyR.low * bodyG +
        this.whistleR.band * whistleG +
        this.leavesR.band * leavesG +
        (this.rainR.high * 0.85 + this.rainR.band * 0.25) * rainG;

      if (r > 0.02) {
        const pSpawn = Math.min(0.25, (8 + 85 * r * r) * invSr);
        if (this.nextUnit() < pSpawn) this.spawnDrop(r);
      }

      for (let d = 0; d < this.dropCount; d++) {
        if (this.dActive[d] === 0) continue;
        const amp = this.dAmp[d];
        const ph = this.dPhase[d];
        const s = Math.sin(ph) * amp;
        mL += s * this.dPanL[d];
        mR += s * this.dPanR[d];
        let f = this.dFreq[d] * this.dChirp[d];
        if (f > maxDropFreq) f = maxDropFreq;
        this.dFreq[d] = f;
        let np = ph + twoPi * f * invSr;
        if (np >= twoPi) np -= twoPi;
        this.dPhase[d] = np;
        const na = amp * this.dDecay[d];
        if (na < 1e-4) { this.dActive[d] = 0; this.dAmp[d] = 0; }
        else { this.dAmp[d] = na; }
      }

      const sL = 0.98 * Math.tanh((mL * lv) / 0.98);
      const sR = 0.98 * Math.tanh((mR * lv) / 0.98);
      if (outR) {
        outL[i] = sL;
        outR[i] = sR;
      } else {
        outL[i] = (sL + sR) * 0.5;
      }
    }
    return true;
  }
}
registerProcessor("${aa}", AastackWeatherProcessor);
`;function ys(){return typeof performance<"u"&&typeof performance.now=="function"?performance.now():Date.now()}var bs=class{ctx=null;limiter=null;visibilityGain=null;busNodes={};busVolumes={master:.9,sfx:.85,music:.65,ui:.8,voice:.9};busMuted={master:!1,sfx:!1,music:!1,ui:!1,voice:!1};buffers=new Map;synthDefs=new Map;synthBufferCache=new Map;synthPcmCache=new Map;foleyRecipes=new Map;foleyBufferCache=new Map;lastCustomSynthParams=null;weatherSynth;weatherTarget={wind:0,gust:0,rain:0,level:0};weatherLevelExplicit=!1;weatherHistory=[];maxWeatherHistory=8192;weatherGain=null;weatherWorkletNode=null;weatherFallback=null;weatherNodeState="idle";tabHidden=!1;activeVoices=[];cooldowns=new Map;maxVoices;synthSampleRate;headless;rng;listenerPos=[0,0,0];listenerRight=[1,0,0];musicSlots=[];activeMusicSlot=0;log=[];maxLog=2048;nextVoiceId=1;cleanups=[];activeSequencers=new Set;disposed=!1;hasSimClock=!1;simTimeSec=0;firstWallEventMs=null;constructor(t={}){this.maxVoices=Math.max(4,t.maxVoices??24),this.synthSampleRate=t.sampleRate??22050,this.headless=!!t.headless||typeof window>"u",this.rng=t.rng??Math.random,this.weatherSynth=new Ui(t.sampleRate??48e3),this.weatherSynth.setTarget(this.weatherTarget);for(let[i,e]of Object.entries(sa))this.synthDefs.set(i,{...e});this.headless||(this.tabHidden=typeof document<"u"&&!!document.hidden,this.installGestureUnlock())}currentTimelineSec(){if(this.hasSimClock)return Math.max(0,this.simTimeSec);let t=Date.now();return this.firstWallEventMs===null&&(this.firstWallEventMs=t),Math.max(0,(t-this.firstWallEventMs)/1e3)}installGestureUnlock(){let t=()=>{this.unlock()};window.addEventListener("pointerdown",t,{passive:!0}),window.addEventListener("keydown",t,{passive:!0}),window.addEventListener("touchstart",t,{passive:!0});let i=()=>{if(typeof document>"u")return;let e=!!document.hidden;this.tabHidden=e,e?this.applyVisibilityFade(0,.12):(this.unlock(),this.applyVisibilityFade(1,.12)),this.pushWeatherToOutputs()};typeof document<"u"&&document.addEventListener("visibilitychange",i),this.cleanups.push(()=>{window.removeEventListener("pointerdown",t),window.removeEventListener("keydown",t),window.removeEventListener("touchstart",t),typeof document<"u"&&document.removeEventListener("visibilitychange",i)})}applyVisibilityFade(t,i){let e=this.ctx,s=this.visibilityGain;if(!e||!s)return;let o=e.currentTime,a=s.gain.value;s.gain.cancelScheduledValues(o),s.gain.setValueAtTime(a,o),s.gain.linearRampToValueAtTime(t,o+Math.max(.01,i))}ensureContext(){if(this.headless||this.disposed)return null;if(this.ctx)return this.ctx;let t=window.AudioContext||window.webkitAudioContext;if(!t)return null;let i=new t,e=i.createDynamicsCompressor();e.threshold.value=-2,e.knee.value=4,e.ratio.value=20,e.attack.value=.002,e.release.value=.05,e.connect(i.destination);let s=i.createGain();s.gain.value=this.tabHidden?0:1,s.connect(e);let o=i.createGain();o.gain.value=this.busMuted.master?0:this.busVolumes.master,o.connect(s),this.ctx=i,this.limiter=e,this.visibilityGain=s,this.busNodes.master=o;for(let a of["sfx","music","ui","voice"]){let r=i.createGain();r.gain.value=this.busMuted[a]?0:this.busVolumes[a],r.connect(o),this.busNodes[a]=r}return i.onstatechange=()=>{let a=i.state;!this.tabHidden&&(a==="interrupted"||a==="suspended")&&i.resume().catch(()=>{})},i}async unlock(){let t=this.ensureContext();if(!t)return!1;if(t.state!=="running")try{await t.resume()}catch{return!1}let i=t.state==="running";return i&&this.hasActiveWeatherTarget()&&this.ensureWeatherGraph(t),i}hasActiveWeatherTarget(){return this.weatherTarget.wind>1e-4||this.weatherTarget.gust>1e-4||this.weatherTarget.rain>1e-4}ensureWeatherGraph(t){if(this.headless||this.disposed||this.weatherNodeState!=="idle")return;let i=this.busNodes.sfx??this.busNodes.master;if(!i)return;let e=t.createGain();if(e.gain.value=1,e.connect(i),this.weatherGain=e,!(typeof Blob<"u"&&typeof URL<"u"&&typeof URL.createObjectURL=="function"&&typeof AudioWorkletNode<"u"&&!!t.audioWorklet&&typeof t.audioWorklet.addModule=="function")){this.initWeatherFallback(t,e);return}this.weatherNodeState="loading";let o="";try{let a=new Blob([Rc],{type:"application/javascript"});o=URL.createObjectURL(a)}catch{this.initWeatherFallback(t,e);return}t.audioWorklet.addModule(o).then(()=>{if(o&&URL.revokeObjectURL(o),!(this.disposed||this.ctx!==t||this.weatherNodeState!=="loading"))try{let a=new AudioWorkletNode(t,aa,{numberOfInputs:0,numberOfOutputs:1,outputChannelCount:[2]});a.connect(e),this.weatherWorkletNode=a,this.weatherNodeState="worklet",this.pushWeatherToOutputs()}catch{this.initWeatherFallback(t,e)}}).catch(()=>{o&&URL.revokeObjectURL(o),!(this.disposed||this.ctx!==t||this.weatherNodeState!=="loading")&&this.initWeatherFallback(t,e)})}initWeatherFallback(t,i){if(!(this.disposed||this.ctx!==t))try{let e=Math.max(4096,Math.round(t.sampleRate*2)),s=t.createBuffer(2,e,t.sampleRate),o=1369949137;for(let m=0;m<2;m++){let x=s.getChannelData(m);for(let p=0;p<e;p++)o^=o<<13,o^=o>>>17,o^=o<<5,x[p]=(o>>>0)/2147483648-1}let a=t.createBufferSource();a.buffer=s,a.loop=!0;let r=t.createBiquadFilter();r.type="lowpass",r.frequency.value=180,r.Q.value=.72;let c=t.createGain();c.gain.value=0;let l=t.createBiquadFilter();l.type="bandpass",l.frequency.value=800,l.Q.value=8;let h=t.createGain();h.gain.value=0;let f=t.createBiquadFilter();f.type="highpass",f.frequency.value=2200,f.Q.value=.707;let d=t.createGain();d.gain.value=0,a.connect(r),r.connect(c),c.connect(i),a.connect(l),l.connect(h),h.connect(i),a.connect(f),f.connect(d),d.connect(i),a.start(),this.weatherFallback={source:a,bodyFilter:r,bodyGain:c,whistleFilter:l,whistleGain:h,rainFilter:f,rainGain:d},this.weatherNodeState="fallback",this.pushWeatherToOutputs()}catch{this.weatherNodeState="idle"}}pushWeatherToOutputs(){let t=this.tabHidden?0:this.weatherTarget.level??0,i={wind:this.weatherTarget.wind,gust:this.weatherTarget.gust,rain:this.weatherTarget.rain,level:t};if(this.weatherSynth.setTarget(i),this.weatherWorkletNode)try{this.weatherWorkletNode.port.postMessage(i)}catch{}else if(this.weatherFallback&&this.ctx){let e=this.ctx.currentTime,s=this.weatherFallback,o=i.wind,a=i.gust,r=i.rain,c=i.level,l=Math.max(0,Math.min(2,o+a*.85)),h=(.14*o+.22*a)*c,f=Math.max(0,Math.min(1.5,(a-.35)/.65)),d=f*f*.08*c,m=r*.22*c;s.bodyFilter.frequency.setTargetAtTime(90+l*170,e,.04),s.bodyGain.gain.setTargetAtTime(h,e,.04),s.whistleFilter.frequency.setTargetAtTime(520+a*680+o*140,e,.04),s.whistleGain.gain.setTargetAtTime(d,e,.04),s.rainFilter.frequency.setTargetAtTime(Math.max(900,2450-r*620),e,.04),s.rainGain.gain.setTargetAtTime(m,e,.04)}}setWeather(t){let i=t.wind!==void 0?Math.max(0,Math.min(2,Number.isFinite(t.wind)?t.wind:0)):this.weatherTarget.wind,e=t.gust!==void 0?Math.max(0,Math.min(2,Number.isFinite(t.gust)?t.gust:0)):this.weatherTarget.gust,s=t.rain!==void 0?Math.max(0,Math.min(1.5,Number.isFinite(t.rain)?t.rain:0)):this.weatherTarget.rain,o=this.weatherTarget.level??0;t.level!==void 0?(o=Math.max(0,Math.min(2,Number.isFinite(t.level)?t.level:0)),this.weatherLevelExplicit=!0):!this.weatherLevelExplicit&&o===0&&(i>1e-4||e>1e-4||s>1e-4)&&(o=1),this.weatherTarget={wind:i,gust:e,rain:s,level:o},!this.headless&&this.ctx&&this.hasActiveWeatherTarget()&&this.ensureWeatherGraph(this.ctx),this.pushWeatherToOutputs();let a=this.currentTimelineSec(),r={time:a,wind:i,gust:e,rain:s,level:o},c=this.weatherHistory[this.weatherHistory.length-1];c&&Math.abs(c.time-a)<1e-6?this.weatherHistory[this.weatherHistory.length-1]=r:(this.weatherHistory.push(r),this.weatherHistory.length>this.maxWeatherHistory&&this.weatherHistory.shift())}syncWeatherFromWorld(t,i,e){let s="doc"in t?t.doc:t,o=i??s.camera.target,a=s.wind,r=s.weather,c=a?Math.max(0,a.strength):0,l=a&&c>1e-4?Li(o[0],o[2],s.time,a):0,h=Math.min(1.5,c*.75),f=Math.min(1.5,l),d=r?Math.max(0,Math.min(1,r.rain)):0,m=e!==void 0?Math.max(0,Math.min(2,e)):h>1e-4||f>1e-4||d>1e-4?1:0;this.simTimeSec=s.time,this.hasSimClock=!0,this.setWeather({wind:h,gust:f,rain:d,level:m})}getWeatherTarget(){return this.weatherTarget}getWeatherHistory(){return this.weatherHistory}stepWeatherStereo(t,i,e){this.weatherSynth.stepStereo(t,i,e)}setBusVolume(t,i){let e=Math.max(0,Math.min(1.5,i));this.busVolumes[t]=e;let s=this.busNodes[t];s&&this.ctx&&s.gain.setTargetAtTime(this.busMuted[t]?0:e,this.ctx.currentTime,.015),this.pushLog({kind:"bus",id:t,bus:t,timeMs:Date.now(),volume:e,pan:0})}getBusVolume(t){return this.busVolumes[t]}muteBus(t,i){this.busMuted[t]=i;let e=this.busNodes[t];e&&this.ctx&&e.gain.setTargetAtTime(i?0:this.busVolumes[t],this.ctx.currentTime,.01)}isBusMuted(t){return this.busMuted[t]}setListener(t,i=[0,0,-1],e=[0,1,0]){this.listenerPos=[t[0],t[1],t[2]];let s=i[1]*e[2]-i[2]*e[1],o=i[2]*e[0]-i[0]*e[2],a=i[0]*e[1]-i[1]*e[0],r=Math.hypot(s,o,a);this.listenerRight=r>1e-5?[s/r,o/r,a/r]:[1,0,0]}computeSpatial(t){if(!t.pos)return{gainMul:1,pan:0};let i=t.pos[0]-this.listenerPos[0],e=t.pos[1]-this.listenerPos[1],s=t.pos[2]-this.listenerPos[2],o=Math.hypot(i,e,s),a=Math.max(1,t.maxDist??80),r=Math.max(.5,t.refDist??8);if(o>=a)return{gainMul:0,pan:0};let c=o<=r?1:Math.max(0,1-(o-r)/Math.max(1e-4,a-r)),l=c*c,h=i*this.listenerRight[0]+e*this.listenerRight[1]+s*this.listenerRight[2],f=o>1e-4?Math.max(-1,Math.min(1,h/o)):0;return{gainMul:l,pan:f}}defineSynth(t,i){this.synthDefs.set(t,{...i}),this.synthBufferCache.delete(t),this.synthPcmCache.delete(t)}defineFoley(t,i){this.foleyRecipes.set(t,{...i,partials:i.partials?[...i.partials]:void 0}),this.foleyBufferCache.delete(t)}async loadSound(t,i){let e=this.ensureContext();if(!e)return!1;let s;if(typeof i=="string"){let a=await fetch(i);if(!a.ok)throw new Error(`Failed to fetch audio "${t}" (HTTP ${a.status}).`);s=await a.arrayBuffer()}else s=i.slice(0);let o=await e.decodeAudioData(s);return this.buffers.set(t,o),!0}getOrBakeSynthBuffer(t,i,e){let s=this.synthBufferCache.get(i);if(s)return s;let o=this.synthPcmCache.get(i);o||(o=xn(e,this.synthSampleRate),this.synthPcmCache.set(i,o));let a=t.createBuffer(1,o.length,this.synthSampleRate);return a.copyToChannel(o,0),this.synthBufferCache.set(i,a),a}getOrBakeFoleyBuffer(t,i,e){let s=this.foleyBufferCache.get(i);if(s&&s.sampleRate===t.sampleRate)return s;let o=vn(e,t.sampleRate),a=t.createBuffer(1,o.length,t.sampleRate);return a.copyToChannel(o,0),this.foleyBufferCache.set(i,a),a}checkCooldown(t,i){if(!i||i<=0)return!0;let e=ys(),s=this.cooldowns.get(t);return s!==void 0&&e-s<i?!1:(this.cooldowns.set(t,e),!0)}enforcePolyphony(t){for(;this.activeVoices.length>=this.maxVoices;){let i=-1;for(let s=0;s<this.activeVoices.length;s++){let o=this.activeVoices[s];(i<0||o.priority<this.activeVoices[i].priority)&&(i=s)}if(i<0||this.activeVoices[i].priority>t)break;let[e]=this.activeVoices.splice(i,1);e.stop(.008)}}playBufferInternal(t,i,e,s){let o=s.bus??"sfx",a=this.computeSpatial(s),r=s.gainJitter?1+(this.rng()*2-1)*s.gainJitter:1,c=Math.max(0,(s.volume??1)*a.gainMul*r),l=s.pitchJitter?1+(this.rng()*2-1)*s.pitchJitter:1,h=Math.max(.1,(s.pitch??1)*l),f=this.nextVoiceId++;this.pushLog({kind:i,id:t,bus:o,timeMs:Date.now(),time:Number(this.currentTimelineSec().toFixed(6)),volume:Number(c.toFixed(3)),pan:Number(a.pan.toFixed(3)),pitch:Number(h.toFixed(4))});let d=this.ctx;if(!d||!e||c<=.001)return{id:f,stop(){}};let m=s.priority??0;this.enforcePolyphony(m);let x=d.createBufferSource();x.buffer=e,x.loop=!!s.loop,x.playbackRate.value=h;let p=d.createGain();p.gain.value=c;let v=this.busNodes[o]??this.busNodes.master;if(typeof d.createStereoPanner=="function"&&Math.abs(a.pan)>.01){let w=d.createStereoPanner();w.pan.value=a.pan,x.connect(p),p.connect(w),w.connect(v)}else x.connect(p),p.connect(v);let u=!1,M=(w=0)=>{if(u)return;u=!0;let y=this.activeVoices.findIndex(g=>g.id===f);y>=0&&this.activeVoices.splice(y,1);try{if(w>.002&&this.ctx){let g=this.ctx.currentTime;p.gain.cancelScheduledValues(g),p.gain.setValueAtTime(p.gain.value,g),p.gain.linearRampToValueAtTime(1e-4,g+w),x.stop(g+w+.01)}else x.stop()}catch{}},T={id:f,priority:m,startedAt:ys(),stop:M};return this.activeVoices.push(T),x.onended=()=>{let w=this.activeVoices.findIndex(y=>y.id===f);w>=0&&this.activeVoices.splice(w,1)},s.startTime!==void 0&&Number.isFinite(s.startTime)?x.start(Math.max(d.currentTime,s.startTime)):x.start(),{id:f,stop:M}}play(t,i={}){if(!this.checkCooldown(`play:${t}`,i.cooldownMs))return{id:0,stop(){}};let e=this.buffers.get(t);if(e)return this.playBufferInternal(t,"play",e,i);let s=this.foleyRecipes.get(t);if(s){let o=this.ensureContext(),a=o?this.getOrBakeFoleyBuffer(o,t,s):null;return this.playBufferInternal(t,"play",a,i)}return this.synthDefs.has(t)?this.playSynth(t,i):this.playBufferInternal(t,"play",null,i)}playSynth(t,i={}){let e=typeof t=="string"?t:JSON.stringify(t);if(!this.checkCooldown(`synth:${e}`,i.cooldownMs))return{id:0,stop(){}};let s=typeof t=="string"?this.synthDefs.get(t):t;if(!s)return{id:0,stop(){}};typeof t!="string"&&(this.lastCustomSynthParams={...s});let o=this.ensureContext(),a=o?this.getOrBakeSynthBuffer(o,e,s):null;return this.playBufferInternal(typeof t=="string"?t:"custom-synth","synth",a,i)}playMusicStream(t,i={}){let e=Math.max(.05,i.fadeSec??.8),s=Math.max(0,Math.min(1,i.volume??1));if(this.pushLog({kind:"music",id:t,bus:"music",timeMs:Date.now(),time:Number(this.currentTimelineSec().toFixed(6)),volume:s,pan:0}),this.headless||typeof Audio>"u")return;let o=this.ensureContext();if(!o||!this.busNodes.music)return;for(;this.musicSlots.length<2;){let m=new Audio;m.crossOrigin="anonymous";let x=o.createMediaElementSource(m),p=o.createGain();p.gain.value=0,x.connect(p),p.connect(this.busNodes.music),this.musicSlots.push({el:m,src:x,gain:p})}let a=this.musicSlots[this.activeMusicSlot];this.activeMusicSlot=1-this.activeMusicSlot;let r=this.musicSlots[this.activeMusicSlot];r.el.src=t,r.el.loop=i.loop!==!1,r.el.play().catch(()=>{});let c=o.currentTime,l=16,h=new Float32Array(l),f=new Float32Array(l),d=a.gain.gain.value;for(let m=0;m<l;m++){let x=m/(l-1);h[m]=Math.sin(x*Math.PI*.5)*s,f[m]=Math.cos(x*Math.PI*.5)*d}r.gain.gain.cancelScheduledValues(c),r.gain.gain.setValueCurveAtTime(h,c,e),a.gain.gain.cancelScheduledValues(c),a.gain.gain.setValueCurveAtTime(f,c,e),setTimeout(()=>{this.musicSlots[this.activeMusicSlot]!==a&&a.el.pause()},e*1e3+60)}stopMusic(t=.4){if(!this.ctx)return;let i=this.ctx.currentTime;for(let e of this.musicSlots)e.gain.gain.cancelScheduledValues(i),e.gain.gain.setValueAtTime(e.gain.gain.value,i),e.gain.gain.linearRampToValueAtTime(1e-4,i+Math.max(.02,t)),setTimeout(()=>e.el.pause(),t*1e3+40)}createSequencer(t,i=128){let e=Math.max(30,i),s=!1,o=0,a=0,r=null,c=.1,l=25,h=(x,p)=>{for(let v of t){if(v.steps.length===0)continue;let u=v.steps[x%v.steps.length];if(!u||u<=0)continue;let M=u>12?Math.pow(2,(u-69)/12):u;this.play(v.sound,{bus:v.bus??"music",volume:v.volume??.5,pitch:M,startTime:p})}},f=()=>{r!==null&&(clearTimeout(r),r=null)},d=()=>{if(!s||this.disposed)return;let x=60/e/4,p=this.ctx;if(p){for(a<p.currentTime-x*4&&(a=p.currentTime+.005);a<p.currentTime+c;)h(o,a),o++,a+=x;r=setTimeout(d,l)}else{let v=ys()/1e3,u=0;for(;a<=v+.002&&u<4;)h(o),o++,a+=x,u++;a<v&&(a=v+x);let M=Math.max(10,Math.round((a-v)*1e3));r=setTimeout(d,M)}},m={start:()=>{if(s||this.disposed)return;s=!0,o=0,this.activeSequencers.add(m);let x=this.ctx;if(x)a=x.currentTime+.005,d();else{let p=60/e/4;h(o),o++,a=ys()/1e3+p,r=setTimeout(d,Math.max(10,Math.round(p*1e3)))}},stop:()=>{s=!1,f(),this.activeSequencers.delete(m)},setBpm:x=>{e=Math.max(30,x)},isPlaying:()=>s};return m}createStrideTracker(t,i){return oa(t,i)}exportWav(t){let i={};for(let[a,r]of this.synthDefs.entries())i[a]=r;this.lastCustomSynthParams&&(i["custom-synth"]=this.lastCustomSynthParams);for(let[a,r]of this.foleyRecipes.entries())i[a]=r;let e=null;for(let a of this.log)a.kind!=="bus"&&a.time===void 0&&e===null&&(e=a.timeMs);let s=[];for(let a of this.log){if(a.kind==="bus")continue;let r=a.time!==void 0?Math.max(0,a.time):Math.max(0,(a.timeMs-(e??a.timeMs))/1e3);s.push({time:r,sound:a.id,volume:a.volume,pan:a.pan,pitch:a.pitch??1})}let o=t?.weatherSamples??(this.weatherHistory.length>0?this.weatherHistory:void 0);return na(s,i,{durationSec:t?.durationSec,sampleRate:t?.sampleRate,weatherSamples:o,seed:t?.seed})}pushLog(t){this.log.push(t),this.log.length>this.maxLog&&this.log.shift()}getActiveVoiceCount(){return this.activeVoices.length}getLimiterReductionDb(){return this.limiter?Number(this.limiter.reduction.toFixed(2)):0}getLog(){return this.log}clearLog(){this.log.length=0,this.weatherHistory.length=0,this.hasSimClock=!1,this.simTimeSec=0,this.firstWallEventMs=null}dispose(){this.disposed=!0,this.weatherNodeState="disposed";for(let t of[...this.activeSequencers])t.stop();this.activeSequencers.clear();for(let t of[...this.activeVoices])t.stop();this.activeVoices.length=0;for(let t of this.musicSlots)t.el.pause();if(this.musicSlots.length=0,this.weatherWorkletNode){try{this.weatherWorkletNode.port.postMessage({stop:!0}),this.weatherWorkletNode.disconnect()}catch{}this.weatherWorkletNode=null}if(this.weatherFallback){try{this.weatherFallback.source.stop(),this.weatherFallback.source.disconnect(),this.weatherFallback.bodyGain.disconnect(),this.weatherFallback.whistleGain.disconnect(),this.weatherFallback.rainGain.disconnect()}catch{}this.weatherFallback=null}if(this.weatherGain){try{this.weatherGain.disconnect()}catch{}this.weatherGain=null}for(let t of this.cleanups)t();this.cleanups.length=0,this.ctx&&(this.ctx.close().catch(()=>{}),this.ctx=null),this.limiter=null,this.visibilityGain=null,this.busNodes={}}};var ra={" ":[0,0,0,0,0,0,0],"!":[4,4,4,4,4,0,4],'"':[10,10,0,0,0,0,0],"#":[10,31,10,10,31,10,0],$:[4,15,20,14,5,30,4],"%":[25,25,2,4,8,19,19],"&":[12,18,20,8,21,18,13],"'":[4,4,0,0,0,0,0],"(":[2,4,8,8,8,4,2],")":[8,4,2,2,2,4,8],"*":[0,4,21,14,21,4,0],"+":[0,4,4,31,4,4,0],",":[0,0,0,0,0,4,8],"-":[0,0,0,31,0,0,0],".":[0,0,0,0,0,0,4],"/":[1,1,2,4,8,16,16],0:[14,17,19,21,25,17,14],1:[4,12,4,4,4,4,14],2:[14,17,1,6,8,16,31],3:[30,1,1,14,1,1,30],4:[2,6,10,18,31,2,2],5:[31,16,30,1,1,17,14],6:[14,16,30,17,17,17,14],7:[31,1,2,4,8,8,8],8:[14,17,17,14,17,17,14],9:[14,17,17,15,1,2,12],":":[0,4,0,0,0,4,0],";":[0,4,0,0,4,4,8],"<":[2,4,8,16,8,4,2],"=":[0,0,31,0,31,0,0],">":[8,4,2,1,2,4,8],"?":[14,17,1,6,4,0,4],"@":[14,17,23,21,23,16,14],A:[14,17,17,31,17,17,17],B:[30,17,17,30,17,17,30],C:[14,17,16,16,16,17,14],D:[30,17,17,17,17,17,30],E:[31,16,16,30,16,16,31],F:[31,16,16,30,16,16,16],G:[14,17,16,23,17,17,14],H:[17,17,17,31,17,17,17],I:[14,4,4,4,4,4,14],J:[7,2,2,2,18,18,12],K:[17,18,20,24,20,18,17],L:[16,16,16,16,16,16,31],M:[17,27,21,21,17,17,17],N:[17,25,21,19,17,17,17],O:[14,17,17,17,17,17,14],P:[30,17,17,30,16,16,16],Q:[14,17,17,17,21,18,13],R:[30,17,17,30,20,18,17],S:[15,16,16,14,1,1,30],T:[31,4,4,4,4,4,4],U:[17,17,17,17,17,17,14],V:[17,17,17,17,17,10,4],W:[17,17,17,21,21,27,17],X:[17,17,10,4,10,17,17],Y:[17,17,10,4,4,4,4],Z:[31,1,2,4,8,16,31],"[":[14,8,8,8,8,8,14],"]":[14,2,2,2,2,2,14],"^":[4,10,17,0,0,0,0],_:[0,0,0,0,0,0,31],"|":[4,4,4,4,4,4,4]};function Cc(n){for(let t=0;t<n.length;t++)if(n.charCodeAt(t)>126)return!1;return!0}function Pc(n,t,i,e="en"){let s=n.split(`
`),o=[],r=typeof Intl<"u"&&typeof Intl.Segmenter=="function"?new Intl.Segmenter(e,{granularity:"word"}):null;for(let c of s){if(!c){o.push("");continue}let l=[];if(r)for(let f of r.segment(c))l.push(f.segment);else l.push(...c.split(/(\s+)/).filter(Boolean));let h="";for(let f of l){let d=h?h+f:f.trimStart();i(d)<=t||!h?h=d:(o.push(h.trimEnd()),h=f.trimStart())}h&&o.push(h.trimEnd())}return o}var yn=class{locale="en";fallback="en";tables=new Map;constructor(t="en"){this.locale=t,this.fallback=t}addLocale(t,i){let e=this.tables.get(t)??{};this.tables.set(t,{...e,...i})}setLocale(t){this.locale=t}getLocale(){return this.locale}t(t,i){let e=this.tables.get(this.locale)?.[t]??this.tables.get(this.fallback)?.[t]??t;return i?e.replace(/\{(\w+)\}/g,(s,o)=>i[o]!==void 0?String(i[o]):`{${o}}`):e}},gs=class{canvas;i18n;ctx;width=640;height=360;dpr=1;floatingTexts=[];nextFloatId=1;menuStack=[];scratchProj={x:0,y:0,depth:0,inFront:!1,inView:!1,edgeX:0,edgeY:0,edgeAngle:0,scale:1};constructor(t,i={}){this.canvas=t??null,this.ctx=t?t.getContext("2d"):null,this.i18n=new yn(i.locale??"en")}resize(t,i,e=1){if(this.width=Math.max(1,t),this.height=Math.max(1,i),this.dpr=Math.max(1,e),this.canvas){let s=Math.round(this.width*this.dpr),o=Math.round(this.height*this.dpr);(this.canvas.width!==s||this.canvas.height!==o)&&(this.canvas.width=s,this.canvas.height=o)}}beginFrame(){let t=this.ctx;!t||!this.canvas||(t.setTransform(1,0,0,1,0,0),t.clearRect(0,0,this.canvas.width,this.canvas.height),t.setTransform(this.dpr,0,0,this.dpr,0,0),t.imageSmoothingEnabled=!1)}drawText(t,i,e,s={}){let o=this.ctx;if(!o||!t)return;let a=s.color??"#ffffff",r=s.outlineColor??"#1a1d24",c=s.align??"left";if(s.pixelFont!==!1&&Cc(t)){let p=Math.max(1,Math.round(s.scale??2)),v=t.toUpperCase(),u=6*p,M=v.length*u-p,T=Math.round(c==="center"?i-M*.5:c==="right"?i-M:i),w=Math.round(e),y=(b,S,E)=>{o.fillStyle=E;for(let D=0;D<v.length;D++){let R=ra[v[D]]??ra["?"],A=T+D*u+b;for(let C=0;C<7;C++){let P=R[C];if(P)for(let L=0;L<5;L++)P&16>>L&&o.fillRect(A+L*p,w+C*p+S,p,p)}}},g=s.outlineWidth??1;g>0&&(y(-g,0,r),y(g,0,r),y(0,-g,r),y(0,g,r),y(g,g,r)),y(0,0,a);return}let h=Math.round(s.fontSize??(s.scale?s.scale*7:15)),f=s.fontFamily??"system-ui, -apple-system, 'Hiragino Sans', 'Noto Sans CJK JP', sans-serif";o.save(),o.font=`700 ${h}px ${f}`,o.textAlign=c,o.textBaseline="top";let d=Math.round(i),m=Math.round(e),x=s.outlineWidth??3;x>0&&(o.lineJoin="round",o.lineWidth=x,o.strokeStyle=r,o.strokeText(t,d,m)),o.fillStyle=a,o.fillText(t,d,m),o.restore()}addFloatingText(t,i,e={}){let s=this.nextFloatId++;return this.floatingTexts.push({id:s,worldPos:[t[0],t[1],t[2]],text:i,age:0,duration:Math.max(.1,e.duration??.9),riseSpeed:e.riseSpeed??2.4,color:e.color??"#fff4b8",outlineColor:e.outlineColor??"#1a1d24",scale:e.scale??2,pixelFont:e.pixelFont??!0}),s}stepFloatingTexts(t){let i=Math.max(0,t);for(let e=this.floatingTexts.length-1;e>=0;e--){let s=this.floatingTexts[e];s.age+=i,s.worldPos[1]+=s.riseSpeed*i,s.age>=s.duration&&this.floatingTexts.splice(e,1)}}getFloatingTextCount(){return this.floatingTexts.length}drawFloatingTexts(t){let i=this.ctx;if(!(!i||this.floatingTexts.length===0))for(let e of this.floatingTexts){let s=Fi(e.worldPos,t,this.width,this.height,16,this.scratchProj);if(!s.inFront||!s.inView)continue;let o=Math.min(1,e.age/e.duration),a=o<.7?1:1-(o-.7)/.3;i.save(),i.globalAlpha=Math.max(0,a),this.drawText(e.text,s.x,s.y,{align:"center",color:e.color,outlineColor:e.outlineColor,scale:e.scale,pixelFont:e.pixelFont}),i.restore()}}drawWorldBar(t,i,e,s={}){let o=this.ctx,a=Fi(t,i,this.width,this.height,8,this.scratchProj);if(!a.inFront||!a.inView)return!1;if(!o)return!0;let r=s.width??44,c=s.height??6,l=Math.round(a.x-r*.5),h=Math.round(a.y+(s.offsetY??-22)),f=Math.max(0,Math.min(1,e));return o.fillStyle=s.borderColor??"#1a1d24",o.fillRect(l-2,h-2,r+4,c+4),o.fillStyle=s.bgColor??"#3a3f4b",o.fillRect(l,h,r,c),o.fillStyle=s.fillColor??(f>.35?"#52d178":"#ef5350"),o.fillRect(l,h,Math.round(r*f),c),!0}drawSpeechBubble(t,i,e,s={}){let o=this.ctx,a=Fi(t,i,this.width,this.height,12,this.scratchProj);if(!a.inFront||!a.inView)return!1;if(!o)return!0;let r=s.fontSize??13,c=s.maxWidth??180;o.save(),o.font=`700 ${r}px system-ui, -apple-system, 'Hiragino Sans', 'Noto Sans CJK JP', sans-serif`;let l=Pc(e,c,M=>o.measureText(M).width,this.i18n.getLocale()),h=24;for(let M of l)h=Math.max(h,o.measureText(M).width);let f=10,d=6,m=Math.round(r*1.35),x=Math.round(h+f*2),p=Math.round(l.length*m+d*2),v=Math.round(Math.max(8,Math.min(this.width-x-8,a.x-x*.5))),u=Math.round(a.y+(s.offsetY??-p-18));o.fillStyle=s.bgColor??"#faf7f0",o.strokeStyle=s.borderColor??"#1a1d24",o.lineWidth=2,o.beginPath(),o.roundRect?.(v,u,x,p,6)??o.rect(v,u,x,p),o.fill(),o.stroke(),o.fillStyle=s.textColor??"#1a1d24",o.textAlign="left",o.textBaseline="top";for(let M=0;M<l.length;M++)o.fillText(l[M],v+f,u+d+M*m);return o.restore(),!0}drawEdgeMarker(t,i,e={}){let s=Fi(t,i,this.width,this.height,e.marginPx??26,this.scratchProj);if(s.inFront&&s.inView)return!1;let o=this.ctx;if(!o)return!0;let a=e.size??10;return o.save(),o.translate(s.edgeX,s.edgeY),o.rotate(s.edgeAngle),o.beginPath(),o.moveTo(a,0),o.lineTo(-a*.75,-a*.65),o.lineTo(-a*.75,a*.65),o.closePath(),o.fillStyle=e.color??"#ff5a4f",o.strokeStyle=e.outlineColor??"#1a1d24",o.lineWidth=2,o.fill(),o.stroke(),o.restore(),e.label&&this.drawText(e.label,s.edgeX,s.edgeY+a+4,{align:"center",scale:1,color:e.color??"#ffffff"}),!0}pushMenu(t){let i=Math.max(0,t.items.findIndex(e=>!e.disabled));this.menuStack.push({spec:t,focusIndex:i})}popMenu(){return this.menuStack.pop()?.spec}getActiveMenu(){return this.menuStack.length>0?this.menuStack[this.menuStack.length-1].spec:void 0}getMenuFocusIndex(){return this.menuStack.length>0?this.menuStack[this.menuStack.length-1].focusIndex:-1}handleMenuInput(t){if(this.menuStack.length===0)return!1;let i=this.menuStack[this.menuStack.length-1],e=i.spec.items;if(e.length===0)return!0;let s=a=>{for(let r=1;r<=e.length;r++){let c=(i.focusIndex+a*r+e.length)%e.length;if(!e[c].disabled){i.focusIndex=c;break}}};t.justPressed("down")?s(1):t.justPressed("up")&&s(-1);let o=e[i.focusIndex];if(o&&!o.disabled){if(t.justPressed("left")||t.justPressed("right")){let a=t.justPressed("right")?1:-1;o.kind==="slider"?(o.value=Math.max(o.min,Math.min(o.max,Number((o.value+a*o.step).toFixed(4)))),o.onChange?.(o.value)):o.kind==="toggle"?(o.value=!o.value,o.onChange?.(o.value)):o.kind==="select"&&o.options.length>0&&(o.index=(o.index+a+o.options.length)%o.options.length,o.onChange?.(o.index,o.options[o.index]))}t.justPressed("confirm")&&(o.kind==="button"?o.onSelect?.():o.kind==="toggle"?(o.value=!o.value,o.onChange?.(o.value)):o.kind==="select"&&o.options.length>0&&(o.index=(o.index+1)%o.options.length,o.onChange?.(o.index,o.options[o.index])))}return t.justPressed("cancel")&&this.popMenu()?.onCancel?.(),!0}drawActiveMenu(){let t=this.ctx;if(!t||this.menuStack.length===0)return;let i=this.menuStack[this.menuStack.length-1],e=i.spec.items,s=Math.min(360,this.width-32),o=34,a=54+e.length*o+16,r=Math.round((this.width-s)*.5),c=Math.round((this.height-a)*.5);t.save(),t.fillStyle="rgba(18, 22, 30, 0.58)",t.fillRect(0,0,this.width,this.height),t.fillStyle="#faf7f0",t.strokeStyle="#1a1d24",t.lineWidth=3,t.beginPath(),t.roundRect?.(r,c,s,a,10)??t.rect(r,c,s,a),t.fill(),t.stroke(),this.drawText(i.spec.title,r+s*.5,c+16,{align:"center",color:"#1a1d24",outlineWidth:0,scale:2,fontSize:18});for(let l=0;l<e.length;l++){let h=e[l],f=c+52+l*o,d=l===i.focusIndex;d&&(t.fillStyle="#1a1d24",t.fillRect(r+14,f-4,s-28,o-4));let m="";h.kind==="toggle"?m=h.value?"[ON]":"[OFF]":h.kind==="slider"?m=`${h.value}`:h.kind==="select"&&(m=`< ${h.options[h.index]??""} >`);let x=h.disabled?"#9aa0ab":d?"#faf7f0":"#1a1d24";this.drawText(d?`> ${h.label}`:`  ${h.label}`,r+22,f+4,{color:x,outlineWidth:0,scale:2,fontSize:14}),m&&this.drawText(m,r+s-22,f+4,{align:"right",color:d?"#ffd466":"#4e5666",outlineWidth:0,scale:2,fontSize:14})}t.restore()}};var ca=`#version 300 es
precision highp float;
precision highp int;

uniform vec2 uResolution;
uniform mat4 uViewProj;
uniform mat4 uInvViewProj;
uniform vec3 uCamPos;
uniform vec3 uSunDir;
uniform float uTimeOfDay;
uniform float uFogDensity;
uniform int uStyle;
uniform float uWaveTime;
uniform float uSplitX;
uniform int uLeftLegacy;
uniform int uRightLegacy;
uniform int uShadowCount;
uniform vec4 uShadowCasters[28];

${Ne}
${Ue}

in vec2 vUv;
layout(location = 0) out vec4 outColor;
layout(location = 1) out vec4 outAux;

const vec2 SHRINE_YARD = vec2(0.0, -19.0);
const float SHRINE_YARD_R = 8.4;
const float STREAM_BASE_Z = 11.5;
const float STREAM_SWING = 1.8;
const float STREAM_WAVELEN = 36.0;
const float STREAM_HALF_W = 1.65;
const float TWO_PI = 6.28318530718;

vec3 srgbToLin(vec3 c) {
  return mix(pow((c + 0.055) / 1.055, vec3(2.4)), c / 12.92, lessThanEqual(c, vec3(0.04045)));
}

vec3 linToSrgb(vec3 c) {
  c = clamp(c, 0.0, 1.0);
  return mix(1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, c * 12.92, lessThanEqual(c, vec3(0.0031308)));
}

// Sin-free Dave Hoskins 2D hash (bit-consistent 1:1 twin of field-layout.ts hash21)
float hash21(vec2 p) {
  p = fract(p * vec2(0.1031, 0.1030));
  p += dot(p, p.yx + 33.33);
  return fract((p.x + p.y) * p.x);
}

float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float fieldNoise2D(vec2 xz, float scale) {
  return vnoise(xz / max(scale, 1e-4));
}

float pathCenterX(float z) {
  if (z <= SHRINE_YARD.y) return SHRINE_YARD.x;
  float south = z - SHRINE_YARD.y;
  float ramp = clamp((south - 14.0) / 14.0, 0.0, 1.0);
  return SHRINE_YARD.x + 5.8 * sin((south * TWO_PI) / 56.0) * ramp;
}

float streamCenterZ(float x) {
  return STREAM_BASE_Z + STREAM_SWING * sin((x * TWO_PI) / STREAM_WAVELEN);
}

float signedDistToPath(vec2 xz) {
  if (xz.y < SHRINE_YARD.y) return length(xz - SHRINE_YARD) - 2.0;
  return abs(xz.x - pathCenterX(xz.y)) - 1.95;
}

float signedDistToYard(vec2 xz) {
  return length(xz - SHRINE_YARD) - SHRINE_YARD_R;
}

float signedDistToStream(vec2 xz) {
  return abs(xz.y - streamCenterZ(xz.x)) - STREAM_HALF_W;
}

float driftDensityAt(vec2 xz) {
  return fieldNoise2D(xz + vec2(31.1, 5.7), 9.5) * 0.68
       + fieldNoise2D(xz + vec2(1.8, 23.4), 3.2) * 0.32;
}

float castShadowFallback(vec3 worldPos) {
  float sh = 0.0;
  vec2 sunHoriz = uSunDir.xz / max(uSunDir.y, 0.28);
  for (int i = 0; i < 28; i++) {
    if (i >= uShadowCount) break;
    vec4 sc = uShadowCasters[i];
    if (sc.w <= 0.05) continue;
    float h = max(0.35, sc.y - worldPos.y);
    vec2 proj = sc.xz - sunHoriz * (h * 0.65);
    vec2 rel = worldPos.xz - proj;
    float bound = sc.w * 1.5;
    if (abs(rel.x) > bound || abs(rel.y) > bound) continue;
    float d = length(rel);
    sh = max(sh, 1.0 - smoothstep(sc.w * 0.48, sc.w * 1.05, d));
  }
  return sh;
}

vec3 evalSky(vec3 rd, float duskW, float nightW, float squallW) {
  float h = clamp(rd.y * 1.85, 0.0, 1.0);
  // Bright pastoral morning -> warm amber-violet Susuki dusk -> deep indigo moonlit sky
  vec3 dayTop = vec3(0.30, 0.56, 0.84);
  vec3 dayHor = vec3(0.76, 0.86, 0.92);
  vec3 duskTop = vec3(0.18, 0.17, 0.36);
  vec3 duskMid = vec3(0.46, 0.28, 0.42);
  vec3 duskHor = vec3(0.95, 0.56, 0.32);
  vec3 ngtTop = vec3(0.03, 0.05, 0.14);
  vec3 ngtHor = vec3(0.08, 0.13, 0.26);

  vec3 duskGrad = mix(duskHor, mix(duskMid, duskTop, smoothstep(0.22, 0.82, h)), pow(h, 0.52));
  vec3 dayGrad = mix(dayHor, dayTop, pow(h, 0.55));
  vec3 ngtGrad = mix(ngtHor, ngtTop, pow(h, 0.58));

  vec3 col = mix(mix(dayGrad, duskGrad, duskW), ngtGrad, nightW);

  // Brooding slate-violet storm shift when atmospheric fog/rain density rises
  vec3 squallTop = mix(vec3(0.14, 0.18, 0.25), vec3(0.05, 0.07, 0.12), nightW);
  vec3 squallHor = mix(vec3(0.26, 0.30, 0.37), vec3(0.09, 0.12, 0.19), nightW);
  vec3 squallGrad = mix(squallHor, squallTop, pow(h, 0.6));
  col = mix(col, squallGrad, squallW * 0.72);

  // Subtle drifting twilight cloud ribbons near the upper horizon
  if (rd.y > 0.01) {
    vec2 cloudUv = rd.xz / (rd.y + 0.18) * 1.6 + vec2(uWaveTime * 0.018, 0.0);
    float c1 = vnoise(cloudUv);
    float c2 = vnoise(cloudUv * 2.3 + vec2(4.1, 7.3));
    float cloud = smoothstep(0.50, 0.84, c1 * 0.65 + c2 * 0.35) * smoothstep(0.01, 0.18, rd.y) * (1.0 - smoothstep(0.45, 0.92, rd.y));
    vec3 cloudTint = mix(mix(vec3(0.94, 0.92, 0.88), vec3(0.98, 0.66, 0.44), duskW), vec3(0.16, 0.22, 0.36), nightW);
    cloudTint = mix(cloudTint, vec3(0.22, 0.25, 0.32), squallW * 0.7);
    col = mix(col, cloudTint, cloud * 0.36);
  }

  // Sun / moon glow disc
  float sunDot = max(dot(rd, uSunDir), 0.0);
  vec3 discCol = mix(mix(vec3(1.0, 0.94, 0.78), vec3(1.0, 0.58, 0.28), duskW), vec3(0.72, 0.82, 1.0), nightW);
  float glowStrength = (1.0 - squallW * 0.65) * mix(0.60, 0.36, nightW);
  col += discCol * pow(sunDot, mix(28.0, 56.0, nightW)) * glowStrength;
  return col;
}

void main() {
  bool isLegacy = (uSplitX >= 0.0 && (gl_FragCoord.x / max(uResolution.x, 1.0)) < uSplitX)
    ? (uLeftLegacy == 1)
    : (uRightLegacy == 1);
  vec2 fragPx = gl_FragCoord.xy;
  if (isLegacy) {
    float blk = max(3.0, floor(min(uResolution.x, uResolution.y) / 145.0));
    fragPx = (floor(fragPx / blk) + 0.5) * blk;
  }

  vec2 ndc = (fragPx / max(uResolution, vec2(1.0))) * 2.0 - 1.0;
  vec4 nearP = uInvViewProj * vec4(ndc, -1.0, 1.0);
  nearP /= nearP.w;
  vec4 farP = uInvViewProj * vec4(ndc, 1.0, 1.0);
  farP /= farP.w;
  vec3 ro = nearP.xyz;
  vec3 rd = normalize(farP.xyz - nearP.xyz);

  // Dusk peaks warmly around uTimeOfDay ~ 0.56, night deepens toward 0.88..1.0
  float duskW = clamp(1.0 - abs(uTimeOfDay - 0.54) * 2.15, 0.0, 1.0);
  float nightW = clamp((uTimeOfDay - 0.52) / 0.44, 0.0, 1.0);
  float squallW = smoothstep(0.52, 0.88, uFogDensity);

  vec3 skyCol = evalSky(rd, duskW, nightW, squallW);
  if (rd.y >= -0.0005) {
    outColor = vec4(clamp(skyCol, 0.0, 1.0), 1.0);
    outAux = vec4(0.0, 0.0, isLegacy ? 1.0 : 0.0, 0.0);
    gl_FragDepth = 0.99999;
    return;
  }

  float t = (0.0 - ro.y) / rd.y;
  if (t <= 0.0 || t > 900.0) {
    outColor = vec4(clamp(skyCol, 0.0, 1.0), 1.0);
    outAux = vec4(0.0, 0.0, isLegacy ? 1.0 : 0.0, 0.0);
    gl_FragDepth = 0.99999;
    return;
  }

  vec3 worldPos = ro + rd * t;
  vec2 xz = worldPos.xz;

  // Multi-scale organic noise & crisp art-pixel soil grain
  float drift = driftDensityAt(xz);
  float nBroad = fieldNoise2D(xz + vec2(11.4, -19.2), 11.0);
  float nMed = vnoise(xz * 0.48);
  float nFine = vnoise(xz * 2.15);
  float pixGrain = (hash21(floor(xz * 4.5)) - 0.5) * 0.032;

  float dPath = signedDistToPath(xz);
  float dYard = signedDistToYard(xz);
  float dStream = signedDistToStream(xz);

  // ---------------------------------------------------------------------------
  // 1. LUSH DAPPLED SUSUKI MEADOW & ORGANIC BARE-EARTH DRIFTS
  // ---------------------------------------------------------------------------
  vec3 mossDeep = vec3(0.20, 0.27, 0.17);
  vec3 meadowOlive = vec3(0.32, 0.39, 0.22);
  vec3 meadowAmber = vec3(0.45, 0.42, 0.24);
  vec3 loamEarth = vec3(0.27, 0.22, 0.16);

  vec3 meadowCol = mix(mossDeep, meadowOlive, smoothstep(0.25, 0.72, nBroad * 0.7 + nMed * 0.3));
  meadowCol = mix(meadowCol, meadowAmber, smoothstep(0.52, 0.85, drift * 0.65 + nBroad * 0.35) * 0.62);
  // Reveal damp bare-earth loam wherever grass tuft density thins out (drift <= 0.28)
  float bareMask = 1.0 - smoothstep(0.18, 0.32, drift);
  vec3 albedo = mix(meadowCol, loamEarth, bareMask * 0.72) + (nFine - 0.5) * 0.04 + pixGrain;

  vec3 groundN = vec3(0.0, 1.0, 0.0);
  float rough = 0.86;
  bool isWater = false;

  // ---------------------------------------------------------------------------
  // 2. WARM OCHRE-EARTH RAGGED-EDGED SHRINE PATH
  // ---------------------------------------------------------------------------
  float pathEdgeNoise = (nMed - 0.5) * 0.62 + (nFine - 0.5) * 0.24;
  float pathSoft = 1.0 - smoothstep(-0.22, 0.42, dPath + pathEdgeNoise);
  if (pathSoft > 0.005) {
    vec3 pathCore = vec3(0.56, 0.45, 0.31);
    vec3 pathEdge = vec3(0.39, 0.31, 0.21);
    float centerWear = smoothstep(1.9, 0.35, abs(xz.x - pathCenterX(xz.y)));
    vec3 pCol = mix(pathEdge, pathCore, centerWear * 0.82 + 0.18);
    // Scattered warm pale pebbles along the worn shrine trail
    float pebble = step(0.87, hash21(floor(xz * 3.2))) * 0.07;
    pCol += vec3(pebble) + (nFine - 0.5) * 0.055 + pixGrain;
    albedo = mix(albedo, pCol, pathSoft);
    rough = mix(rough, 0.82, pathSoft);
  }

  // ---------------------------------------------------------------------------
  // 3. RAKED PALE-SAND SHRINE COURTYARD CIRCLE & GRANITE FLAGSTONE APPROACH
  // ---------------------------------------------------------------------------
  float yardMask = 1.0 - smoothstep(-0.22, 0.28, dYard + (nFine - 0.5) * 0.16);
  if (yardMask > 0.005) {
    float distCenter = length(xz - SHRINE_YARD);
    // Concentric Zen raked pale sand grooves
    float rake = sin(distCenter * 10.5) * 0.032 + sin(xz.x * 7.0) * 0.008;
    vec3 sandBase = vec3(0.66, 0.60, 0.49) + rake + (nFine - 0.5) * 0.035 + pixGrain * 0.7;
    albedo = mix(albedo, sandBase, yardMask);
    rough = mix(rough, 0.80, yardMask);
  }
  // Carved granite perimeter stone curb edging the shrine courtyard (open on south entrance)
  float curbAngle = atan(xz.x - SHRINE_YARD.x, xz.y - SHRINE_YARD.y);
  if (abs(dYard) < 0.34 && abs(curbAngle) > 0.46) {
    float blockSeam = fract(curbAngle * 14.0) < 0.08 ? -0.07 : 0.0;
    vec3 curbCol = vec3(0.45, 0.46, 0.44) + blockSeam + pixGrain;
    float curbMask = 1.0 - smoothstep(0.18, 0.34, abs(dYard));
    albedo = mix(albedo, curbCol, curbMask);
  }

  // Hand-laid granite flagstone pavers around shrine steps [0, -21..-11] and beneath Torii gate [0, -6.5..-2.5]
  bool inShrineWalk = abs(xz.x) < 2.25 && xz.y >= -21.5 && xz.y <= -10.8;
  bool inToriiWalk = abs(xz.x) < 2.45 && xz.y >= -6.6 && xz.y <= -2.4;
  if (inShrineWalk || inToriiWalk) {
    vec2 stoneCell = floor(xz * vec2(0.85, 1.05));
    vec2 stoneFrac = fract(xz * vec2(0.85, 1.05));
    float stoneRand = hash21(stoneCell);
    bool inMortar = stoneFrac.x < 0.11 || stoneFrac.x > 0.89 || stoneFrac.y < 0.12 || stoneFrac.y > 0.88;
    if (!inMortar) {
      vec3 flagCol = mix(vec3(0.42, 0.44, 0.43), vec3(0.55, 0.55, 0.51), stoneRand) + pixGrain;
      float edgeFade = inShrineWalk
        ? (1.0 - smoothstep(1.65, 2.25, abs(xz.x)))
        : (1.0 - smoothstep(1.85, 2.45, abs(xz.x)));
      albedo = mix(albedo, flagCol, edgeFade * 0.92);
      rough = mix(rough, 0.72, edgeFade * 0.92);
    } else {
      albedo = mix(albedo, vec3(0.24, 0.30, 0.19), 0.55);
    }
  }

  // ---------------------------------------------------------------------------
  // 4. ANIMATED EAST-FLOWING CROSSING STREAM & SHALLOW PEBBLED FORD
  // ---------------------------------------------------------------------------
  float bankJitter = (nMed - 0.5) * 0.45 + (nFine - 0.5) * 0.14;
  float streamSigned = dStream + bankJitter;
  float fordMask = 1.0 - smoothstep(-0.35, 0.75, dPath);

  // Damp mossy riverbank pebbles bordering the water
  if (streamSigned >= 0.0 && streamSigned < 0.85) {
    float bankT = 1.0 - smoothstep(0.0, 0.85, streamSigned);
    float cobble = hash21(floor(xz * 3.4));
    vec3 bankCol = mix(vec3(0.24, 0.23, 0.19), vec3(0.36, 0.34, 0.28), cobble) + pixGrain;
    albedo = mix(albedo, bankCol, bankT * 0.78);
    rough = mix(rough, 0.44, bankT * 0.75);
  }

  // Flowing stream channel (water flows eastward along +X -> sample x - uWaveTime)
  if (streamSigned < 0.08) {
    isWater = true;
    float depthFrac = clamp(-streamSigned / max(STREAM_HALF_W, 0.5), 0.0, 1.0);

    // Dual-speed eastward-scrolling crisp riffle bands (Susuki-inspired pixel-art water glints)
    vec2 flowUv1 = vec2(xz.x * 1.35 - uWaveTime * 1.75, xz.y * 2.85 + sin(xz.x * 0.55) * 0.4);
    vec2 flowUv2 = vec2(xz.x * 2.65 - uWaveTime * 1.12, xz.y * 4.45 - uWaveTime * 0.22);
    float r1 = vnoise(flowUv1);
    float r2 = vnoise(flowUv2);
    float ripple = r1 * 0.58 + r2 * 0.42;

    // Crisp horizontal current streaks & animated sunlight/moonlight sparkles
    vec2 glintCell = floor(vec2((xz.x - uWaveTime * 1.9) * 2.6, xz.y * 4.8));
    float glintSpark = step(0.91, hash21(glintCell)) * smoothstep(0.52, 0.78, r2);
    float streakBand = smoothstep(0.60, 0.74, sin(xz.y * 5.2 + r1 * 4.2 + xz.x * 0.35 - uWaveTime * 1.6) * 0.5 + 0.5);

    // Perturbed water surface normal so dusk sun/moon and stone lanterns shimmer across the stream!
    float rdx = vnoise(flowUv1 + vec2(0.18, 0.0)) - r1;
    float rdz = vnoise(flowUv2 + vec2(0.0, 0.18)) - r2;
    groundN = normalize(vec3(rdx * 0.95, 1.0, rdz * 0.95));

    vec3 waterDeep = mix(mix(vec3(0.09, 0.23, 0.34), vec3(0.12, 0.20, 0.32), duskW), vec3(0.04, 0.09, 0.18), nightW);
    vec3 waterShallow = mix(mix(vec3(0.20, 0.38, 0.44), vec3(0.28, 0.33, 0.38), duskW), vec3(0.09, 0.17, 0.28), nightW);
    vec3 foamCol = mix(mix(vec3(0.84, 0.90, 0.92), vec3(0.96, 0.80, 0.66), duskW), vec3(0.42, 0.54, 0.72), nightW);

    vec3 wCol = mix(waterShallow, waterDeep, smoothstep(0.05, 0.72, depthFrac));

    // Shallow pebbled ford & stepping stones where the shrine trail crosses the stream
    if (fordMask > 0.02) {
      float gravel = hash21(floor(xz * 4.4));
      vec3 fordBed = mix(vec3(0.46, 0.39, 0.29), vec3(0.60, 0.52, 0.38), gravel);
      vec2 stepCell = floor(xz * 1.15);
      vec2 stepFrac = fract(xz * 1.15) - 0.5;
      float stoneDist = length(stepFrac);
      float hasStepStone = step(0.42, hash21(stepCell + vec2(7.1, 3.3))) * (1.0 - smoothstep(0.24, 0.34, stoneDist));
      fordBed = mix(fordBed, vec3(0.58, 0.58, 0.54), hasStepStone * 0.78);
      wCol = mix(wCol, fordBed, fordMask * (0.50 + hasStepStone * 0.30));
    }

    // Animated current highlights, sparkling glints & shoreline foam
    float crest = smoothstep(0.62, 0.82, ripple);
    float shoreWave = 0.15 + 0.05 * sin(xz.x * 2.1 - uWaveTime * 2.5);
    float shoreFoam = 1.0 - smoothstep(0.0, shoreWave, -streamSigned);
    float fordFoam = fordMask * smoothstep(0.55, 0.78, ripple) * 0.42;
    wCol = mix(wCol, foamCol, clamp(shoreFoam * 0.62 + crest * 0.20 + streakBand * 0.14 + fordFoam + glintSpark * 0.55, 0.0, 0.88));

    // Soft sky reflection tint on water
    vec3 reflSky = evalSky(reflect(rd, groundN), duskW, nightW, squallW);
    float fresnel = pow(1.0 - max(dot(-rd, groundN), 0.0), 3.0);
    wCol = mix(wCol, reflSky, clamp(0.14 + fresnel * 0.38, 0.0, 0.56));

    float edgeBlend = 1.0 - smoothstep(-0.08, 0.08, streamSigned);
    albedo = mix(albedo, wCol, edgeBlend);
    rough = mix(rough, 0.16, edgeBlend);
  }

  // ---------------------------------------------------------------------------
  // 5. DIRECTIONAL DUSK/MOON LIGHTING, PASS 0.5 PCF SHADOWS, & 255 TILED LIGHTS
  // ---------------------------------------------------------------------------
  vec3 baseLin = srgbToLin(clamp(albedo, 0.0, 1.0));

  float sunVis = 1.0;
  if (uShadowParams.x > 0.5) {
    sunVis = sampleShadowPcf(worldPos, vec3(0.0, 1.0, 0.0));
  } else if (uShadowCount > 0) {
    sunVis = 1.0 - castShadowFallback(worldPos) * 0.55;
  }

  // Match FOLIAGE_FS / ENTITY_OBB_FS dusk & moonlight color grading so tufts root seamlessly
  vec3 dayLit = vec3(1.06, 1.03, 0.96);
  vec3 daySh = vec3(0.62, 0.69, 0.82);
  vec3 duskLit = vec3(1.22, 0.96, 0.74);
  vec3 duskSh = vec3(0.46, 0.44, 0.64);
  vec3 ngtLit = vec3(0.46, 0.55, 0.76);
  vec3 ngtSh = vec3(0.18, 0.23, 0.38);

  vec3 litTint = mix(mix(dayLit, duskLit, duskW), ngtLit, nightW);
  vec3 shTint = mix(mix(daySh, duskSh, duskW), ngtSh, nightW);
  // Subtle squall overcast flattening
  litTint = mix(litTint, mix(vec3(0.68, 0.73, 0.80), vec3(0.28, 0.34, 0.48), nightW), squallW * 0.55);

  float ndotl = max(0.0, dot(groundN, uSunDir));
  float directFactor = clamp(smoothstep(0.0, 0.72, ndotl) * sunVis, 0.0, 1.0);
  vec3 envTintLin = srgbToLin(clamp(mix(shTint, litTint, directFactor), 0.0, 2.0));
  vec3 shadedLin = baseLin * envTintLin;

  // Sparkling directional sun/moon specular glint across flowing stream ripples
  vec3 viewDir = normalize(uCamPos - worldPos);
  if (isWater) {
    vec3 halfVec = normalize(uSunDir + viewDir);
    float spec = pow(max(dot(groundN, halfVec), 0.0), 64.0) * sunVis * (1.0 - squallW * 0.65);
    vec3 glintCol = mix(mix(vec3(1.0, 0.95, 0.82), vec3(1.0, 0.68, 0.38), duskW), vec3(0.62, 0.76, 1.0), nightW);
    shadedLin += srgbToLin(glintCol) * spec * 0.85;
  }

  // Real 255 tiled point lights (warm golden stone lantern pools + shimmering stream reflections!)
  if (uTiledLightCount > 0) {
    shadedLin += evalTiledLights(worldPos, groundN, viewDir, rough, 0.0, baseLin);
  }

  // Atmospheric horizon distance fog matching FOLIAGE_FS
  vec3 horCol = evalSky(normalize(vec3(rd.x, 0.025, rd.z)), duskW, nightW, squallW);
  float fogStart = 42.0;
  float fogT = uFogDensity <= 0.001
    ? 0.0
    : clamp(1.0 - exp(-pow(max(0.0, t - fogStart) * 0.0052 * uFogDensity, 1.55)), 0.0, 0.94);

  vec3 finalSrgb = mix(linToSrgb(shadedLin), horCol, fogT);

  vec4 clipP = uViewProj * vec4(worldPos, 1.0);
  gl_FragDepth = clamp((clipP.z / clipP.w) * 0.5 + 0.5, 0.0, 0.99999);
  outColor = vec4(clamp(finalSrgb, 0.0, 1.0), 1.0);
  outAux = vec4(0.0, 0.0, isLegacy ? 1.0 : 0.0, 0.0);
}`;var Ms=class{state;constructor(t=1337){this.state=t>>>0||2654435769}getState(){return this.state>>>0}setState(t){this.state=t>>>0}nextUint32(){let t=this.state=this.state+1831565813>>>0;return t=Math.imul(t^t>>>15,t|1),t^=t+Math.imul(t^t>>>7,t|61),(t^t>>>14)>>>0}next(){return this.nextUint32()/4294967296}range(t,i){return t+this.next()*(i-t)}int(t,i){let e=Math.ceil(t),s=Math.floor(i);return s<=e?e:e+this.nextUint32()%(s-e+1)}chance(t){return this.next()<t}pick(t){if(t.length!==0)return t[this.nextUint32()%t.length]}};function la(n=1337){let t=n>>>0;return{sim:new Ms(t),fx:new Ms((t^2246822507)>>>0)}}var ws=class{fixedDt;maxSubSteps;maxFrameDt;tick=0;timeScale=1;paused=!1;isResimulating=!1;hitStopTicks=0;frozenTicks=0;accumulator=0;constructor(t={}){this.fixedDt=t.fixedDt??1/60,this.maxSubSteps=Math.max(1,t.maxSubSteps??5),this.maxFrameDt=Math.max(this.fixedDt,t.maxFrameDt??.25)}get time(){return this.tick*this.fixedDt}get alpha(){return Math.max(0,Math.min(1,this.accumulator/this.fixedDt))}reset(t=0){this.tick=Math.max(0,Math.floor(t)),this.accumulator=0,this.hitStopTicks=0,this.frozenTicks=0}freezeSim(t){let i=Math.max(0,Math.floor(t));i>this.hitStopTicks&&(this.hitStopTicks=i)}consumeHitStopTick(){return this.hitStopTicks>0?(this.hitStopTicks-=1,this.frozenTicks+=1,!0):!1}snapshot(){return{tick:this.tick,accumulator:this.accumulator,timeScale:this.timeScale,paused:this.paused,hitStopTicks:this.hitStopTicks,frozenTicks:this.frozenTicks}}restore(t){this.tick=Math.max(0,Math.floor(t.tick)),this.accumulator=Math.max(0,t.accumulator),this.timeScale=t.timeScale,this.paused=t.paused,this.hitStopTicks=Math.max(0,Math.floor(t.hitStopTicks)),this.frozenTicks=Math.max(0,Math.floor(t.frozenTicks))}pause(){this.paused=!0}resume(){this.paused=!1}stepOnce(t){this.tick+=1,t(this.fixedDt,this.tick)}advance(t,i){if(this.paused||this.timeScale<=0)return{steps:0,alpha:this.alpha};let e=Math.max(0,Math.min(this.maxFrameDt,t))*this.timeScale;this.accumulator+=e;let s=0;for(;this.accumulator>=this.fixedDt-1e-9&&s<this.maxSubSteps;)this.accumulator-=this.fixedDt,this.accumulator<0&&(this.accumulator=0),this.tick+=1,i(this.fixedDt,this.tick),s++;return s===this.maxSubSteps&&this.accumulator>this.fixedDt&&(this.accumulator=this.fixedDt*.5),{steps:s,alpha:this.alpha}}};var Fc=new TextEncoder,Lc=new TextDecoder;function ha(n,t){let i=n.doc.entities,e=[],s=0;for(let f=0;f<i.length;f++){let d=Fc.encode(i[f].id);e.push(d),s+=2+d.byteLength+57}let o=t.customState?t.customState.byteLength:0,a=24+s+o,r=new Uint8Array(a),c=new DataView(r.buffer);r[0]=65,r[1]=65,r[2]=83,r[3]=83,c.setUint32(4,1,!0),c.setUint32(8,t.tick>>>0,!0),c.setUint32(12,t.rngState>>>0,!0),c.setUint32(16,i.length,!0),c.setUint32(20,o,!0);let l=24,h=[1,1,1];for(let f=0;f<i.length;f++){let d=i[f],m=e[f];c.setUint16(l,m.byteLength,!0),l+=2,r.set(m,l),l+=m.byteLength;let x=Ke(d.scale,h);c.setFloat32(l+0,d.pos[0],!0),c.setFloat32(l+4,d.pos[1],!0),c.setFloat32(l+8,d.pos[2],!0),c.setFloat32(l+12,d.rot[0],!0),c.setFloat32(l+16,d.rot[1],!0),c.setFloat32(l+20,d.rot[2],!0),c.setFloat32(l+24,d.rot[3],!0),c.setFloat32(l+28,x[0],!0),c.setFloat32(l+32,x[1],!0),c.setFloat32(l+36,x[2],!0),c.setFloat32(l+40,d.sliceClip?d.sliceClip[0]:0,!0),c.setFloat32(l+44,d.sliceClip?d.sliceClip[1]:1,!0),c.setFloat32(l+48,d.bend?d.bend[0]:0,!0),c.setFloat32(l+52,d.bend?d.bend[1]:0,!0);let p=(d.visible===!1?0:1)|(d.sliceClip?2:0)|(d.bend?4:0);c.setUint8(l+56,p),l+=57}return t.customState&&o>0&&r.set(t.customState,l),r}function ua(n,t){let i=new DataView(t.buffer,t.byteOffset,t.byteLength);if(t.byteLength<24||t[0]!==65||t[1]!==65||t[2]!==83||t[3]!==83)throw new Error("Invalid AASprite SimSnapshot binary header.");let e=i.getUint32(8,!0),s=i.getUint32(12,!0),o=i.getUint32(16,!0),a=i.getUint32(20,!0),r=24;for(let l=0;l<o&&r+2<=t.byteLength;l++){let h=i.getUint16(r,!0);r+=2;let f=Lc.decode(t.subarray(r,r+h));r+=h;let d=n.getEntity(f);if(d&&r+57<=t.byteLength){d.pos=[i.getFloat32(r+0,!0),i.getFloat32(r+4,!0),i.getFloat32(r+8,!0)],d.rot=[i.getFloat32(r+12,!0),i.getFloat32(r+16,!0),i.getFloat32(r+20,!0),i.getFloat32(r+24,!0)];let m=i.getFloat32(r+28,!0),x=i.getFloat32(r+32,!0),p=i.getFloat32(r+36,!0);d.scale=m===x&&x===p?m:[m,x,p];let v=i.getFloat32(r+40,!0),u=i.getFloat32(r+44,!0),M=i.getFloat32(r+48,!0),T=i.getFloat32(r+52,!0),w=i.getUint8(r+56);d.visible=(w&1)!==0,w&2?d.sliceClip=[v,u]:delete d.sliceClip,w&4?d.bend=[M,T]:delete d.bend}r+=57}n.doc.tick=e;let c=a>0?t.slice(r,r+a):new Uint8Array(0);return{tick:e,rngState:s,customState:c}}function da(n,t,i){let e=2166136261,s=a=>{let r=a|0;e^=r&255,e=Math.imul(e,16777619)>>>0,e^=r>>>8&255,e=Math.imul(e,16777619)>>>0,e^=r>>>16&255,e=Math.imul(e,16777619)>>>0,e^=r>>>24&255,e=Math.imul(e,16777619)>>>0};s(t),s(i);let o=[1,1,1];for(let a of n.doc.entities){s(a.visible===!1?0:1),s(Math.round(a.pos[0]*1e3)),s(Math.round(a.pos[1]*1e3)),s(Math.round(a.pos[2]*1e3)),s(Math.round(a.rot[0]*1e4)),s(Math.round(a.rot[1]*1e4)),s(Math.round(a.rot[2]*1e4)),s(Math.round(a.rot[3]*1e4));let r=Ke(a.scale,o);s(Math.round(r[0]*1e3)),s(Math.round(r[1]*1e3)),s(Math.round(r[2]*1e3))}return e>>>0}var Ni=class{listeners=new Map;on(t,i,e){let s=this.listeners.get(t);s||(s=new Set,this.listeners.set(t,s));let o=i;s.add(o);let a=()=>{this.off(t,i)};return e?.onCleanup(a),a}once(t,i,e){let s=o=>{this.off(t,s),i(o)};return this.on(t,s,e)}off(t,i){let e=this.listeners.get(t);e&&(e.delete(i),e.size===0&&this.listeners.delete(t))}emit(t,i){let e=this.listeners.get(t);if(!(!e||e.size===0))for(let s of Array.from(e))s(i)}clear(){this.listeners.clear()}},bn=class{cleanups=[];disposed=!1;onCleanup(t){return this.disposed?(t(),()=>{}):(this.cleanups.push(t),()=>{let i=this.cleanups.indexOf(t);i>=0&&this.cleanups.splice(i,1)})}dispose(){if(!this.disposed){this.disposed=!0;for(let t=this.cleanups.length-1;t>=0;t--)this.cleanups[t]();this.cleanups.length=0}}get isDisposed(){return this.disposed}},Ss=class{entries=[];world;events;activeTransition=null;constructor(t,i=new Ni){this.world=t,this.events=i}createContext(t){return{world:this.world,events:this.events,scope:t,stack:this,onCleanup:i=>t.onCleanup(i)}}startTransition(t){if(!t||!t.duration||t.duration<=0){this.activeTransition=null;return}this.activeTransition={kind:t.kind??"fade",duration:t.duration,elapsed:0,color:t.color??"#1a1d24",direction:"in"}}push(t,i){if(t.blocksUpdate!==!1&&this.entries.length>0){let a=this.entries[this.entries.length-1];a.paused||(a.paused=!0,a.scene.onPause?.(a.ctx))}let s=new bn,o=this.createContext(s);this.entries.push({scene:t,ctx:o,paused:!1}),t.onEnter?.(o),this.startTransition(i)}pop(t){let i=this.entries.pop();if(i){if(i.scene.onExit?.(i.ctx),i.ctx.scope.dispose(),this.entries.length>0){let e=this.entries[this.entries.length-1];e.paused&&(e.paused=!1,e.scene.onResume?.(e.ctx))}return this.startTransition(t),i.scene}}replace(t,i){let e=this.entries.pop();e&&(e.scene.onExit?.(e.ctx),e.ctx.scope.dispose()),this.push(t,i)}clear(){for(;this.entries.length>0;){let t=this.entries.pop();t.scene.onExit?.(t.ctx),t.ctx.scope.dispose()}this.activeTransition=null}top(){return this.entries.length>0?this.entries[this.entries.length-1].scene:void 0}list(){return this.entries.map(t=>t.scene)}getTransition(){return this.activeTransition}step(t,i){if(this.activeTransition&&(this.activeTransition.elapsed+=t,this.activeTransition.elapsed>=this.activeTransition.duration&&(this.activeTransition=null)),this.entries.length===0)return;let e=this.entries.length-1;for(;e>0&&this.entries[e].scene.blocksUpdate===!1;)e--;for(let s=e;s<this.entries.length;s++){let o=this.entries[s];o.scene.onFixedUpdate?.(t,i,o.ctx)}}render(t){if(this.entries.length===0)return;let i=this.entries.length-1;for(;i>0&&this.entries[i].scene.transparent===!0;)i--;for(let e=i;e<this.entries.length;e++){let s=this.entries[e];s.scene.onRender?.(t,s.ctx)}}},Ts=class{defs=new Map;counter=0;register(t){this.defs.set(t.id,t)}get(t){return this.defs.get(t)}spawn(t,i,e){let s=this.defs.get(t);if(!s)throw new Error(`Unknown prefab "${t}".`);let o=e.id??`${t}_${++this.counter}`,a=[o],c=[{op:"spawn",entity:{id:o,assetId:s.assetId,pos:[e.pos[0],e.pos[1],e.pos[2]],rot:e.rot?[...e.rot]:Ri(),scale:e.scale??s.scale??1,aaMode:s.aaMode,outline:s.outline,castShadow:s.castShadow,emissiveBoost:s.emissiveBoost,tag:e.tag??s.tag,visible:!0}}];if(s.children)for(let f of s.children){let d=`${o}_${f.suffix}`;a.push(d),c.push({op:"spawn",entity:{id:d,assetId:f.assetId,pos:f.pos?[f.pos[0],f.pos[1],f.pos[2]]:[0,0,0],rot:f.rot?[...f.rot]:Ri(),scale:f.scale??1,parentId:o,parentSocket:f.parentSocket,outline:f.outline??s.outline,castShadow:f.castShadow??!1,emissiveBoost:f.emissiveBoost,tag:f.tag??e.tag??s.tag,visible:!0}})}i.applyPatch(c,!1);let l=!1,h=()=>{l||(l=!0,i.applyPatch([{op:"remove",entityId:o,cascade:!0}],!1))};return e.scope?.onCleanup(h),{prefabId:t,rootId:o,entityIds:a,destroy:h}}};var Yt=1,Wi=2,mi=4;var kc=16;var ci=4294967295,di=[1,0],fi=[1,0],pi=[1,0];function oe(n,t,i=[1,0]){if(n.cosYaw!==void 0&&n.sinYaw!==void 0){let e=Math.hypot(n.cosYaw,n.sinYaw);if(e>1e-6)return i[0]=n.cosYaw/e,i[1]=n.sinYaw/e,i}if(n.yaw!==void 0)return i[0]=Math.cos(n.yaw),i[1]=Math.sin(n.yaw),i;if(t){let[e,s,o,a]=t,r=1-2*(s*s+o*o),c=2*(e*o-a*s),l=Math.hypot(r,c);if(l>1e-6)return i[0]=r/l,i[1]=-c/l,i;let h=2*(e*o+a*s),f=1-2*(e*e+s*s),d=Math.hypot(h,f);if(d>1e-6)return i[0]=f/d,i[1]=h/d,i}return i[0]=1,i[1]=0,i}function va(n,t){let i=n.w,e=n.l,s=n.h,o=n.voxelScale,a=i*e,r=a*s,c=n.rgba&&n.rgba.length>=r*4,l=n.occupancyBits,h=!c&&!!(l&&l.length>0),f=(d,m)=>{let x=i,p=-1,v=e,u=-1,M=s,T=-1;for(let w=d;w<=m;w++){let y=w*a;for(let g=0;g<e;g++){let b=y+g*i;for(let S=0;S<i;S++){let E=b+S;(c?n.rgba[E*4+3]>=128:h&&(l[E>>>5]>>>(E&31)&1)!==0)&&(S<x&&(x=S),S>p&&(p=S),g<v&&(v=g),g>u&&(u=g),w<M&&(M=w),w>T&&(T=w))}}}return p<x?null:[Math.max(1e-4,(p-x+1)*.5*o),Math.max(1e-4,(T-M+1)*.5*o),Math.max(1e-4,(u-v+1)*.5*o)]};if(i>0&&e>0&&s>0&&(c||h)){let d=s-1,m=t?Z(Math.floor(t[0]),0,d):0,x=t?Z(Math.floor(t[1]),m,d):Math.min(d,Math.max(0,Math.floor(s*.45))),p=f(m,x)??(m>0||x<d?f(0,d):null);if(p)return{type:"obb2d",halfExtents:p}}return{type:"obb2d",halfExtents:[Math.max(1e-4,i*.5*o),Math.max(1e-4,s*.5*o),Math.max(1e-4,e*.5*o)]}}function li(n,t){if(n.type==="aabb")return n.halfExtents[0];if(n.type==="obb2d"){let i=oe(n,t,pi);return Math.abs(i[0])*n.halfExtents[0]+Math.abs(i[1])*n.halfExtents[2]}return n.radius}function qt(n){return n.type==="aabb"||n.type==="obb2d"?n.halfExtents[1]:n.type==="sphere"?n.radius:n.halfHeight+n.radius}function hi(n,t){if(n.type==="aabb")return n.halfExtents[2];if(n.type==="obb2d"){let i=oe(n,t,pi);return Math.abs(i[1])*n.halfExtents[0]+Math.abs(i[0])*n.halfExtents[2]}return n.radius}function zc(n){return n.type==="sphere"||n.type==="capsule"?n.radius:(n.halfExtents[0]+n.halfExtents[2])*.5}function Bc(n){return n.type==="aabb"?{type:"aabb",halfExtents:[n.halfExtents[0],n.halfExtents[1],n.halfExtents[2]]}:n.type==="obb2d"?{type:"obb2d",halfExtents:[n.halfExtents[0],n.halfExtents[1],n.halfExtents[2]],yaw:n.yaw,cosYaw:n.cosYaw,sinYaw:n.sinYaw}:n.type==="sphere"?{type:"sphere",radius:n.radius}:{type:"capsule",radius:n.radius,halfHeight:n.halfHeight}}function fa(n){return{id:n.id,entityId:n.entityId,kind:n.kind,shape:Bc(n.shape),pos:[n.pos[0],n.pos[1],n.pos[2]],vel:[n.vel[0],n.vel[1],n.vel[2]],angVel:[n.angVel[0],n.angVel[1],n.angVel[2]],rot:[n.rot[0],n.rot[1],n.rot[2],n.rot[3]],mass:n.mass,invMass:n.invMass,restitution:n.restitution,friction:n.friction,gravityScale:n.gravityScale,layer:n.layer,mask:n.mask,ccd:n.ccd,sleeping:n.sleeping,sleepTimer:n.sleepTimer,onFloor:n.onFloor,lifetime:n.lifetime,age:n.age,sliceComOffsetY:n.sliceComOffsetY,tag:n.tag,userData:n.userData}}function ma(n){return{...n,pos:[n.pos[0],n.pos[1],n.pos[2]],dir:n.dir?[n.dir[0],n.dir[1],n.dir[2]]:void 0}}function we(n,t){if(t<=1)return t;for(let e=1;e<t;e++){let s=n[e],o=e-1;for(;o>=0&&n[o]>s;)n[o+1]=n[o],o--;n[o+1]=s}let i=1;for(let e=1;e<t;e++)n[e]!==n[i-1]&&(n[i++]=n[e]);return i}function gn(n,t){return(n.layer&t.mask)!==0&&(t.layer&n.mask)!==0}function Mn(n,t){let i=n.shape,e=t.shape;if(i.type==="sphere"&&e.type==="sphere"){let y=n.pos[0]-t.pos[0],g=n.pos[1]-t.pos[1],b=n.pos[2]-t.pos[2],S=i.radius+e.radius,E=y*y+g*g+b*b;if(E>=S*S)return null;let D=Math.sqrt(E),R=D>1e-6?[y/D,g/D,b/D]:[0,1,0];return{normal:R,penetration:S-D,point:[t.pos[0]+R[0]*e.radius,t.pos[1]+R[1]*e.radius,t.pos[2]+R[2]*e.radius]}}if(i.type==="aabb"&&e.type==="aabb"){let y=n.pos[0]-t.pos[0],g=n.pos[1]-t.pos[1],b=n.pos[2]-t.pos[2],S=i.halfExtents[0]+e.halfExtents[0]-Math.abs(y);if(S<=0)return null;let E=i.halfExtents[1]+e.halfExtents[1]-Math.abs(g);if(E<=0)return null;let D=i.halfExtents[2]+e.halfExtents[2]-Math.abs(b);if(D<=0)return null;if(E<=S&&E<=D){let A=g>=0?1:-1;return{normal:[0,A,0],penetration:E,point:[n.pos[0],t.pos[1]+A*e.halfExtents[1],n.pos[2]]}}if(S<=D){let A=y>=0?1:-1;return{normal:[A,0,0],penetration:S,point:[t.pos[0]+A*e.halfExtents[0],n.pos[1],n.pos[2]]}}let R=b>=0?1:-1;return{normal:[0,0,R],penetration:D,point:[n.pos[0],n.pos[1],t.pos[2]+R*e.halfExtents[2]]}}let s=(y,g,b,S)=>{let E=Z(y[0],b[0]-S[0],b[0]+S[0]),D=Z(y[1],b[1]-S[1],b[1]+S[1]),R=Z(y[2],b[2]-S[2],b[2]+S[2]),A=y[0]-E,C=y[1]-D,P=y[2]-R,L=A*A+C*C+P*P;if(L>=g*g)return null;if(L>1e-10){let V=Math.sqrt(L);return{normal:[A/V,C/V,P/V],penetration:g-V,point:[E,D,R]}}let B=S[0]-Math.abs(y[0]-b[0]),_=S[1]-Math.abs(y[1]-b[1]),I=S[2]-Math.abs(y[2]-b[2]);if(_<=B&&_<=I){let V=y[1]>=b[1]?1:-1;return{normal:[0,V,0],penetration:_+g,point:[E,b[1]+V*S[1],R]}}if(B<=I){let V=y[0]>=b[0]?1:-1;return{normal:[V,0,0],penetration:B+g,point:[b[0]+V*S[0],D,R]}}let U=y[2]>=b[2]?1:-1;return{normal:[0,0,U],penetration:I+g,point:[E,D,b[2]+U*S[2]]}},o=(y,g,b,S)=>{let E=y[1]-g,D=y[1]+g;return S<E?E:b>D?D:Z((b+S)*.5,Math.max(E,b),Math.min(D,S))},a=(y,g,b,S,E,D)=>{let R=y[0]-b[0],A=y[1]-b[1],C=y[2]-b[2],P=R*E-C*D,L=R*D+C*E,B=Z(P,-S[0],S[0]),_=Z(A,-S[1],S[1]),I=Z(L,-S[2],S[2]),U=P-B,V=A-_,W=L-I,k=U*U+V*V+W*W;if(k>=g*g)return null;let N=b[0]+B*E+I*D,q=b[1]+_,K=b[2]-B*D+I*E;if(k>1e-10){let et=Math.sqrt(k),ht=U/et,wt=V/et,Rt=W/et;return{normal:[ht*E+Rt*D,wt,-ht*D+Rt*E],penetration:g-et,point:[N,q,K]}}let nt=S[0]-Math.abs(P),Y=S[1]-Math.abs(A),O=S[2]-Math.abs(L);if(Y<=nt&&Y<=O){let et=A>=0?1:-1;return{normal:[0,et,0],penetration:Y+g,point:[N,b[1]+et*S[1],K]}}if(nt<=O){let et=P>=0?1:-1,ht=et*S[0];return{normal:[et*E,0,-et*D],penetration:nt+g,point:[b[0]+ht*E+I*D,q,b[2]-ht*D+I*E]}}let at=L>=0?1:-1,tt=at*S[2];return{normal:[at*D,0,at*E],penetration:O+g,point:[b[0]+B*E+tt*D,q,b[2]-B*D+tt*E]}},r=(y,g,b,S,E,D,R,A)=>{let C=y[1]-E[1],P=g[1]+D[1]-Math.abs(C);if(P<=0)return null;let L=y[0]-E[0],B=y[2]-E[2],_=Math.abs(b*R+S*A),I=Math.abs(b*A-S*R),U=1/0,V=1,W=0,k=0;{let q=L*b-B*S,K=g[0],nt=_*D[0]+I*D[2],Y=K+nt-Math.abs(q);if(Y<=0)return null;if(Y<U){let O=q>=0?1:-1;U=Y,V=b*O,W=-S*O,k=nt}}{let q=L*S+B*b,K=g[2],nt=I*D[0]+_*D[2],Y=K+nt-Math.abs(q);if(Y<=0)return null;if(Y<U){let O=q>=0?1:-1;U=Y,V=S*O,W=b*O,k=nt}}{let q=L*R-B*A,K=_*g[0]+I*g[2],nt=D[0],Y=K+nt-Math.abs(q);if(Y<=0)return null;if(Y<U){let O=q>=0?1:-1;U=Y,V=R*O,W=-A*O,k=nt}}{let q=L*A+B*R,K=I*g[0]+_*g[2],nt=D[2],Y=K+nt-Math.abs(q);if(Y<=0)return null;if(Y<U){let O=q>=0?1:-1;U=Y,V=A*O,W=R*O,k=nt}}if(P<=U){let q=C>=0?1:-1;return{normal:[0,q,0],penetration:P,point:[y[0],E[1]+q*D[1],y[2]]}}let N=Z(y[1],E[1]-D[1],E[1]+D[1]);return{normal:[V,0,W],penetration:U,point:[E[0]+V*k,N,E[2]+W*k]}};if((i.type==="obb2d"||i.type==="aabb")&&(e.type==="obb2d"||e.type==="aabb")){let y=i.type==="obb2d"?oe(i,n.rot,di):(di[0]=1,di[1]=0,di),g=e.type==="obb2d"?oe(e,t.rot,fi):(fi[0]=1,fi[1]=0,fi);return r(n.pos,i.halfExtents,y[0],y[1],t.pos,e.halfExtents,g[0],g[1])}if((i.type==="sphere"||i.type==="capsule")&&e.type==="obb2d"){let y=oe(e,t.rot,fi),g=i.type==="capsule"?o(n.pos,i.halfHeight,t.pos[1]-e.halfExtents[1],t.pos[1]+e.halfExtents[1]):n.pos[1];return a([n.pos[0],g,n.pos[2]],i.radius,t.pos,e.halfExtents,y[0],y[1])}if(i.type==="obb2d"&&(e.type==="sphere"||e.type==="capsule")){let y=oe(i,n.rot,di),g=e.type==="capsule"?o(t.pos,e.halfHeight,n.pos[1]-i.halfExtents[1],n.pos[1]+i.halfExtents[1]):t.pos[1],b=a([t.pos[0],g,t.pos[2]],e.radius,n.pos,i.halfExtents,y[0],y[1]);return b?{normal:[-b.normal[0],-b.normal[1],-b.normal[2]],penetration:b.penetration,point:b.point}:null}if((i.type==="sphere"||i.type==="capsule")&&e.type==="aabb"){let y=i.type==="capsule"?o(n.pos,i.halfHeight,t.pos[1]-e.halfExtents[1],t.pos[1]+e.halfExtents[1]):n.pos[1];return s([n.pos[0],y,n.pos[2]],i.radius,t.pos,e.halfExtents)}if(i.type==="aabb"&&(e.type==="sphere"||e.type==="capsule")){let y=e.type==="capsule"?o(t.pos,e.halfHeight,n.pos[1]-i.halfExtents[1],n.pos[1]+i.halfExtents[1]):t.pos[1],g=s([t.pos[0],y,t.pos[2]],e.radius,n.pos,i.halfExtents);return g?{normal:[-g.normal[0],-g.normal[1],-g.normal[2]],penetration:g.penetration,point:g.point}:null}let c=i.type==="capsule"?n.pos[1]-i.halfHeight:n.pos[1],l=i.type==="capsule"?n.pos[1]+i.halfHeight:n.pos[1],h=e.type==="capsule"?t.pos[1]-e.halfHeight:t.pos[1],f=e.type==="capsule"?t.pos[1]+e.halfHeight:t.pos[1],d=Z((h+f)*.5,c,l),m=Z(d,h,f),x=n.pos[0]-t.pos[0],p=d-m,v=n.pos[2]-t.pos[2],u=(i.type==="sphere"||i.type==="capsule"?i.radius:0)+(e.type==="sphere"||e.type==="capsule"?e.radius:0),M=x*x+p*p+v*v;if(M>=u*u)return null;let T=Math.sqrt(M),w=T>1e-6?[x/T,p/T,v/T]:[0,1,0];return{normal:w,penetration:u-T,point:[t.pos[0]+w[0]*u*.5,m,t.pos[2]+w[2]*u*.5]}}var ae=0,Se=0,re=0;function Sn(n,t,i,e,s,o,a,r,c,l,h,f,d,m){let x=0,p=d,v=-1,u=1;if(Math.abs(e)<1e-8){if(n<a||n>l)return-1}else{let M=1/e,T=(a-n)*M,w=(l-n)*M,y=-1;if(T>w){let g=T;T=w,w=g,y=1}if(T>x&&(x=T,v=0,u=y),w<p&&(p=w),x>p)return-1}if(Math.abs(s)<1e-8){if(t<r||t>h)return-1}else{let M=1/s,T=(r-t)*M,w=(h-t)*M,y=-1;if(T>w){let g=T;T=w,w=g,y=1}if(T>x&&(x=T,v=1,u=y),w<p&&(p=w),x>p)return-1}if(Math.abs(o)<1e-8){if(i<c||i>f)return-1}else{let M=1/o,T=(c-i)*M,w=(f-i)*M,y=-1;if(T>w){let g=T;T=w,w=g,y=1}if(T>x&&(x=T,v=2,u=y),w<p&&(p=w),x>p)return-1}if(v<0){if(!m)return-1;let M=Math.hypot(e,s,o);return M>1e-8?(ae=-e/M,Se=-s/M,re=-o/M):(ae=0,Se=1,re=0),0}return ae=v===0?u:0,Se=v===1?u:0,re=v===2?u:0,x}function wn(n,t,i,e,s,o,a,r,c,l,h){let f=n-a,d=t-r,m=i-c,x=f*e+d*s+m*o,p=f*f+d*d+m*m-l*l;if(p<=0)return ae=-e,Se=-s,re=-o,0;if(x>0)return-1;let v=x*x-p;if(v<0)return-1;let u=-x-Math.sqrt(v);if(u<0||u>h)return-1;let M=l>1e-8?1/l:1;return ae=(f+e*u)*M,Se=(d+s*u)*M,re=(m+o*u)*M,u}function _c(n,t,i,e,s,o,a,r,c,l,h,f){let d=r-h,m=r+h,x=Z(t,d,m),p=n-a,v=t-x,u=i-c;if(p*p+v*v+u*u<=l*l)return ae=-e,Se=-s,re=-o,0;let M=-1,T=0,w=1,y=0,g=f,b=e*e+o*o;if(b>1e-10){let D=n-a,R=i-c,A=D*e+R*o,C=D*D+R*R-l*l,P=A*A-b*C;if(P>=0){let L=(-A-Math.sqrt(P))/b;if(L>=0&&L<=g){let B=t+s*L;if(B>=d&&B<=m){let _=l>1e-8?1/l:1;M=L,g=L,T=(D+e*L)*_,w=0,y=(R+o*L)*_}}}}let S=wn(n,t,i,e,s,o,a,m,c,l,g);S>=0&&(M<0||S<M)&&(M=S,g=S,T=ae,w=Se,y=re);let E=wn(n,t,i,e,s,o,a,d,c,l,g);return E>=0&&(M<0||E<M)&&(M=E,T=ae,w=Se,y=re),M<0?-1:(ae=T,Se=w,re=y,M)}function ya(n,t,i,e,s,o,a,r,c,l,h,f,d,m,x,p){let v=n-a,u=i-c,M=v*d-u*m,T=t-r,w=v*m+u*d,y=e*d-o*m,g=e*m+o*d,b=Sn(M,T,w,y,s,g,-l,-h,-f,l,h,f,x,p);if(b<0)return-1;let S=ae*d+re*m,E=-ae*m+re*d;return ae=S,re=E,b}function pa(n,t,i,e,s,o,a,r,c,l,h){let f=n-s,d=t-o,m=f*c-d*l,x=f*l+d*c,p=i*c-e*l,v=i*l+e*c,u=0,M=h;if(Math.abs(p)<1e-8){if(m<-a||m>a)return-1}else{let T=1/p,w=(-a-m)*T,y=(a-m)*T;if(w>y){let g=w;w=y,y=g}if(w>u&&(u=w),y<M&&(M=y),u>M)return-1}if(Math.abs(v)<1e-8){if(x<-r||x>r)return-1}else{let T=1/v,w=(-r-x)*T,y=(r-x)*T;if(w>y){let g=w;w=y,y=g}if(w>u&&(u=w),y<M&&(M=y),u>M)return-1}return u}function Ic(n,t,i,e,s,o,a,r){let c=a.shape;if(c.type==="aabb"){let l=c.halfExtents;return Sn(n,t,i,e,s,o,a.pos[0]-l[0],a.pos[1]-l[1],a.pos[2]-l[2],a.pos[0]+l[0],a.pos[1]+l[1],a.pos[2]+l[2],r,!0)}if(c.type==="obb2d"){let l=oe(c,a.rot,pi);return ya(n,t,i,e,s,o,a.pos[0],a.pos[1],a.pos[2],c.halfExtents[0],c.halfExtents[1],c.halfExtents[2],l[0],l[1],r,!0)}return c.type==="sphere"?wn(n,t,i,e,s,o,a.pos[0],a.pos[1],a.pos[2],c.radius,r):_c(n,t,i,e,s,o,a.pos[0],a.pos[1],a.pos[2],c.radius,c.halfHeight,r)}function Uc(n,t,i,e,s){let o=s.shape;if(o.type==="sphere"){let f=n-s.pos[0],d=t-s.pos[1],m=i-s.pos[2],x=e+o.radius;return f*f+d*d+m*m<=x*x}if(o.type==="aabb"){let f=o.halfExtents,d=Z(n,s.pos[0]-f[0],s.pos[0]+f[0]),m=Z(t,s.pos[1]-f[1],s.pos[1]+f[1]),x=Z(i,s.pos[2]-f[2],s.pos[2]+f[2]),p=n-d,v=t-m,u=i-x;return p*p+v*v+u*u<=e*e}if(o.type==="obb2d"){let f=oe(o,s.rot,pi),d=o.halfExtents,m=n-s.pos[0],x=i-s.pos[2],p=m*f[0]-x*f[1],v=t-s.pos[1],u=m*f[1]+x*f[0],M=p-Z(p,-d[0],d[0]),T=v-Z(v,-d[1],d[1]),w=u-Z(u,-d[2],d[2]);return M*M+T*T+w*w<=e*e}let a=Z(t,s.pos[1]-o.halfHeight,s.pos[1]+o.halfHeight),r=n-s.pos[0],c=t-a,l=i-s.pos[2],h=e+o.radius;return r*r+c*c+l*l<=h*h}var pe=0,xe=0,Ft=0;function ui(n,t,i,e){let s=e.shape;if(s.type==="sphere"||s.type==="capsule"){let T=n-e.pos[0],w=t-e.pos[2],y=i+s.radius,g=T*T+w*w;if(g>=y*y)return!1;if(g>1e-10){let b=Math.sqrt(g);pe=T/b,xe=w/b,Ft=y-b}else pe=1,xe=0,Ft=y;return!0}if(s.type==="aabb"){let T=s.halfExtents[0],w=s.halfExtents[2],y=Z(n,e.pos[0]-T,e.pos[0]+T),g=Z(t,e.pos[2]-w,e.pos[2]+w),b=n-y,S=t-g,E=b*b+S*S;if(E>=i*i)return!1;if(E>1e-10){let D=Math.sqrt(E);pe=b/D,xe=S/D,Ft=i-D}else{let D=T-Math.abs(n-e.pos[0]),R=w-Math.abs(t-e.pos[2]);D<=R?(pe=n>=e.pos[0]?1:-1,xe=0,Ft=D+i):(pe=0,xe=t>=e.pos[2]?1:-1,Ft=R+i)}return!0}let o=oe(s,e.rot,pi),a=o[0],r=o[1],c=s.halfExtents[0],l=s.halfExtents[2],h=n-e.pos[0],f=t-e.pos[2],d=h*a-f*r,m=h*r+f*a,x=Z(d,-c,c),p=Z(m,-l,l),v=d-x,u=m-p,M=v*v+u*u;if(M>=i*i)return!1;if(M>1e-10){let T=Math.sqrt(M),w=v/T,y=u/T;pe=w*a+y*r,xe=-w*r+y*a,Ft=i-T}else{let T=c-Math.abs(d),w=l-Math.abs(m);if(T<=w){let y=d>=0?1:-1;pe=y*a,xe=-y*r,Ft=T+i}else{let y=m>=0?1:-1;pe=y*r,xe=y*a,Ft=w+i}}return!0}function Nc(n,t,i,e,s,o,a,r,c,l,h,f,d,m,x){let p=f-n,v=d-t,u=p*p+v*v,M=s+m;if(u>M*M+1e-9)return null;let T=Math.sqrt(u);if(T<=m+1e-8)return{distance:0,angleRad:0,closestPoint:[n,x,t]};let w=1/T,y=Z((p*i+v*e)*w,-1,1);if(o>=Math.PI-1e-6||y>=a-1e-7){let E=Math.max(0,T-m);return{distance:E,angleRad:Math.acos(y),closestPoint:[n+p*w*E,x,t+v*w*E]}}let g=1/0,b=0,S=0;for(let E=0;E<2;E++){let D=E===0?r:l,R=E===0?c:h,A=Z(p*D+v*R,0,s),C=p-D*A,P=v-R*A;if(C*C+P*P<=m*m+1e-7){let L=p*D+v*R,B=u-m*m,_=Math.max(0,L*L-B),I=Z(L-Math.sqrt(_),0,s);I<g&&(g=I,b=D,S=R)}}return g<=s+1e-6?{distance:g,angleRad:o,closestPoint:[n+b*g,x,t+S*g]}:null}function xa(n,t,i,e,s,o,a,r,c,l,h,f,d,m,x,p,v,u){let M=n-f,T=t-d,w=M*p-T*v,y=M*v+T*p,g=Z(w,-m,m),b=Z(y,-x,x),S=f+g*p+b*v,E=d-g*v+b*p,D=S-n,R=E-t,A=D*D+R*R,C=s*s;if(A>C+1e-9)return null;if(A<=1e-10)return{distance:0,angleRad:0,closestPoint:[n,u,t]};let P=Math.sqrt(A),L=Z((D*i+R*e)/P,-1,1);if(o>=Math.PI-1e-6||L>=a-1e-7)return{distance:P,angleRad:Math.acos(L),closestPoint:[S,u,E]};let B=1/0,_=0,I=0,U=0,V=(Et,St)=>{let Dt=Et-n,gt=St-t,ft=Dt*Dt+gt*gt;if(ft>C+1e-6)return;let mt=Math.sqrt(ft),J=mt>1e-8?Z((Dt*i+gt*e)/mt,-1,1):1;J<a-1e-6||mt<B&&(B=mt,_=Et,I=St,U=mt>1e-8?Math.acos(J):0)},W=pa(n,t,r,c,f,d,m,x,p,v,s);W>=0&&W<=s+1e-6&&W<B&&(B=W,_=n+r*W,I=t+c*W,U=o);let k=pa(n,t,l,h,f,d,m,x,p,v,s);k>=0&&k<=s+1e-6&&k<B&&(B=k,_=n+l*k,I=t+h*k,U=o);let N=p*m,q=-v*m,K=v*x,nt=p*x,Y=f-N-K,O=d-q-nt,at=f+N-K,tt=d+q-nt,et=f+N+K,ht=d+q+nt,wt=f-N+K,Rt=d-q+nt;V(Y,O),V(at,tt),V(et,ht),V(wt,Rt);let Ct=(Et,St,Dt,gt)=>{let ft=Et-n,mt=St-t,J=Dt-Et,$=gt-St,lt=J*J+$*$;if(lt<1e-12)return;let ct=ft*J+mt*$,vt=Z(-ct/lt,0,1);V(Et+J*vt,St+$*vt);let xt=ft*ft+mt*mt-C,Mt=ct*ct-lt*xt;if(Mt>=0){let kt=Math.sqrt(Mt),Tt=(-ct-kt)/lt;Tt>=0&&Tt<=1&&V(Et+J*Tt,St+$*Tt);let zt=(-ct+kt)/lt;zt>=0&&zt<=1&&V(Et+J*zt,St+$*zt)}};return Ct(Y,O,at,tt),Ct(at,tt,et,ht),Ct(et,ht,wt,Rt),Ct(wt,Rt,Y,O),B<=s+1e-6?{distance:B,angleRad:U,closestPoint:[_,u,I]}:null}var Es=class n{gravity;groundY;useTerrain;cellSize;bodies=new Map;staticBodies=[];dynamicBodies=[];staticGrid=new Ye;dynamicGrid=new Ye;staticDirty=!0;dynamicOrderDirty=!0;dynamicGridDirty=!0;timedStaticCount=0;staticMinX=new Float32Array(64);staticMinZ=new Float32Array(64);staticMaxX=new Float32Array(64);staticMaxZ=new Float32Array(64);dynMinX=new Float32Array(64);dynMinZ=new Float32Array(64);dynMaxX=new Float32Array(64);dynMaxZ=new Float32Array(64);candStatic=new Int32Array(64);candStaticCount=0;candDyn=new Int32Array(64);candDynCount=0;queryMinDynIdx=-1;candMoveStatic=new Int32Array(32);candMoveStaticCount=0;candMoveDyn=new Int32Array(32);candMoveDynCount=0;crowdGrid=new Ye;crowdMinX=new Float32Array(32);crowdMinZ=new Float32Array(32);crowdMaxX=new Float32Array(32);crowdMaxZ=new Float32Array(32);candCrowd=new Int32Array(32);candCrowdCount=0;crowdQueryMinIdx=-1;onCrowdCand=t=>{if(!(t<=this.crowdQueryMinIdx)){if(this.candCrowdCount>=this.candCrowd.length){let i=new Int32Array(this.candCrowd.length*2);i.set(this.candCrowd),this.candCrowd=i}this.candCrowd[this.candCrowdCount++]=t}};expiredIds=[];nextTriggers=new Map;forceFields=new Map;bendVelocities=new Map;activeTriggers=new Set;triggerEnterListeners=[];triggerStayListeners=[];triggerExitListeners=[];contactListeners=[];onStaticCand=t=>{if(this.candStaticCount>=this.candStatic.length){let i=new Int32Array(this.candStatic.length*2);i.set(this.candStatic),this.candStatic=i}this.candStatic[this.candStaticCount++]=t};onDynCand=t=>{if(!(t<=this.queryMinDynIdx)){if(this.candDynCount>=this.candDyn.length){let i=new Int32Array(this.candDyn.length*2);i.set(this.candDyn),this.candDyn=i}this.candDyn[this.candDynCount++]=t}};onMoveStaticCand=t=>{if(this.candMoveStaticCount>=this.candMoveStatic.length){let i=new Int32Array(this.candMoveStatic.length*2);i.set(this.candMoveStatic),this.candMoveStatic=i}this.candMoveStatic[this.candMoveStaticCount++]=t};onMoveDynCand=t=>{if(this.candMoveDynCount>=this.candMoveDyn.length){let i=new Int32Array(this.candMoveDyn.length*2);i.set(this.candMoveDyn),this.candMoveDyn=i}this.candMoveDyn[this.candMoveDynCount++]=t};constructor(t={}){this.gravity=t.gravity?[...t.gravity]:[0,-28,0],this.cellSize=Math.max(1,t.cellSize??6),this.groundY=t.groundY===void 0?0:t.groundY,this.useTerrain=!!t.useTerrain}static compareBodyIds(t,i){return t.id<i.id?-1:t.id>i.id?1:0}removeBodyFromPartition(t){if(t.kind==="static"){let i=this.staticBodies.indexOf(t);if(i>=0){let e=this.staticBodies.length-1;i!==e&&(this.staticBodies[i]=this.staticBodies[e]),this.staticBodies.pop()}t.lifetime!==void 0&&this.timedStaticCount>0&&this.timedStaticCount--,this.staticDirty=!0}else{let i=this.dynamicBodies.indexOf(t);if(i>=0){let e=this.dynamicBodies.length-1;i!==e&&(this.dynamicBodies[i]=this.dynamicBodies[e]),this.dynamicBodies.pop()}this.dynamicOrderDirty=!0,this.dynamicGridDirty=!0}}markStaticDirty(){this.staticDirty=!0}addBody(t){let i=this.bodies.get(t.id);i&&this.removeBodyFromPartition(i);let e=t.kind??"dynamic",s=e==="dynamic"?Math.max(.001,t.mass??1):0,o={id:t.id,entityId:t.entityId,kind:e,shape:t.shape,pos:[t.pos[0],t.pos[1],t.pos[2]],vel:t.vel?[t.vel[0],t.vel[1],t.vel[2]]:[0,0,0],angVel:t.angVel?[t.angVel[0],t.angVel[1],t.angVel[2]]:[0,0,0],rot:t.rot?[...t.rot]:Ri(),mass:s,invMass:s>0?1/s:0,restitution:Z(t.restitution??.25,0,1),friction:Z(t.friction??.65,0,1),gravityScale:t.gravityScale??1,layer:t.layer??(e==="sensor"?kc:e==="static"?Yt:Wi),mask:t.mask??ci,ccd:!!t.ccd,sleeping:!1,sleepTimer:0,onFloor:!1,lifetime:t.lifetime,age:0,sliceComOffsetY:t.sliceComOffsetY,tag:t.tag,userData:t.userData};return this.bodies.set(o.id,o),e==="static"?(this.staticBodies.push(o),o.lifetime!==void 0&&this.timedStaticCount++,this.staticDirty=!0):(this.dynamicBodies.push(o),this.dynamicOrderDirty=!0,this.dynamicGridDirty=!0),o}getBody(t){return this.bodies.get(t)}removeBody(t){let i=this.bodies.get(t);if(!i)return!1;if(this.bodies.delete(t),this.removeBodyFromPartition(i),this.activeTriggers.size>0)for(let e of Array.from(this.activeTriggers))(e.startsWith(`${t}|`)||e.endsWith(`|${t}`))&&this.activeTriggers.delete(e);return!0}listBodies(){return Array.from(this.bodies.values())}listForceFields(){return Array.from(this.forceFields.values())}snapshot(){let t=[];for(let e of this.bodies.values())t.push(fa(e));t.sort(n.compareBodyIds);let i=[];for(let e of this.forceFields.values())i.push(ma(e));return{gravity:[this.gravity[0],this.gravity[1],this.gravity[2]],groundY:this.groundY,useTerrain:this.useTerrain,bodies:t,forceFields:i,activeTriggers:Array.from(this.activeTriggers).sort()}}restore(t){this.gravity=[t.gravity[0],t.gravity[1],t.gravity[2]],this.groundY=t.groundY,this.useTerrain=t.useTerrain,this.bodies.clear(),this.staticBodies.length=0,this.dynamicBodies.length=0,this.timedStaticCount=0,this.forceFields.clear(),this.bendVelocities.clear(),this.activeTriggers.clear(),this.nextTriggers.clear();for(let i of t.bodies){let e=fa(i);this.bodies.set(e.id,e),e.kind==="static"?(this.staticBodies.push(e),e.lifetime!==void 0&&this.timedStaticCount++):this.dynamicBodies.push(e)}for(let i of t.forceFields)this.forceFields.set(i.id,ma(i));for(let i of t.activeTriggers)this.activeTriggers.add(i);this.staticDirty=!0,this.dynamicOrderDirty=!0,this.dynamicGridDirty=!0}wakeBody(t){let i=this.bodies.get(t);i&&(i.sleeping=!1,i.sleepTimer=0)}addForceField(t){return this.forceFields.set(t.id,{enabled:!0,...t}),()=>{this.forceFields.delete(t.id)}}removeForceField(t){return this.forceFields.delete(t)}getForceField(t){return this.forceFields.get(t)}onTriggerEnter(t){return this.triggerEnterListeners.push(t),()=>{let i=this.triggerEnterListeners.indexOf(t);i>=0&&this.triggerEnterListeners.splice(i,1)}}onTriggerStay(t){return this.triggerStayListeners.push(t),()=>{let i=this.triggerStayListeners.indexOf(t);i>=0&&this.triggerStayListeners.splice(i,1)}}onTriggerExit(t){return this.triggerExitListeners.push(t),()=>{let i=this.triggerExitListeners.indexOf(t);i>=0&&this.triggerExitListeners.splice(i,1)}}onContact(t){return this.contactListeners.push(t),()=>{let i=this.contactListeners.indexOf(t);i>=0&&this.contactListeners.splice(i,1)}}ensureStaticCapacity(t){if(t<=this.staticMinX.length)return;let i=this.staticMinX.length;for(;i<t;)i*=2;this.staticMinX=new Float32Array(i),this.staticMinZ=new Float32Array(i),this.staticMaxX=new Float32Array(i),this.staticMaxZ=new Float32Array(i)}ensureDynamicCapacity(t){if(t<=this.dynMinX.length)return;let i=this.dynMinX.length;for(;i<t;)i*=2;this.dynMinX=new Float32Array(i),this.dynMinZ=new Float32Array(i),this.dynMaxX=new Float32Array(i),this.dynMaxZ=new Float32Array(i)}ensureStaticGrid(){if(!this.staticDirty)return;let t=this.staticBodies.length;t>1&&this.staticBodies.sort(n.compareBodyIds),this.ensureStaticCapacity(t);let i=this.staticMinX,e=this.staticMinZ,s=this.staticMaxX,o=this.staticMaxZ;for(let a=0;a<t;a++){let r=this.staticBodies[a],c=li(r.shape,r.rot),l=hi(r.shape,r.rot),h=Math.max(1e-4,Math.abs(r.pos[0])*1e-6),f=Math.max(1e-4,Math.abs(r.pos[2])*1e-6);i[a]=r.pos[0]-c-h,e[a]=r.pos[2]-l-f,s[a]=r.pos[0]+c+h,o[a]=r.pos[2]+l+f}this.staticGrid.rebuild(i,e,s,o,t,this.cellSize),this.staticDirty=!1}rebuildDynamicGrid(){let t=this.dynamicBodies.length;this.dynamicOrderDirty&&(t>1&&this.dynamicBodies.sort(n.compareBodyIds),this.dynamicOrderDirty=!1),this.ensureDynamicCapacity(t);let i=this.dynMinX,e=this.dynMinZ,s=this.dynMaxX,o=this.dynMaxZ;for(let a=0;a<t;a++){let r=this.dynamicBodies[a],c=li(r.shape,r.rot),l=hi(r.shape,r.rot),h=Math.max(1e-4,Math.abs(r.pos[0])*1e-6),f=Math.max(1e-4,Math.abs(r.pos[2])*1e-6);i[a]=r.pos[0]-c-h,e[a]=r.pos[2]-l-f,s[a]=r.pos[0]+c+h,o[a]=r.pos[2]+l+f}this.dynamicGrid.rebuild(i,e,s,o,t,this.cellSize),this.dynamicGridDirty=!1}ensureDynamicGrid(){(this.dynamicGridDirty||this.dynamicOrderDirty)&&this.rebuildDynamicGrid()}sweepShape(t,i,e,s=ci,o,a){this.ensureStaticGrid(),this.ensureDynamicGrid();let r=t[0],c=t[1],l=t[2],h=i[0],f=i[1],d=i[2],m=li(e,a),x=qt(e),p=hi(e,a),v=1,u=0;if(e.type==="obb2d"){let A=oe(e,a,di);v=A[0],u=A[1]}let M=null,T=2,w=0,y=1,g=0,b=A=>{if(A.id===o||A.kind==="sensor"||(A.layer&s)===0)return;let C;if(A.shape.type==="obb2d"){let P=oe(A.shape,A.rot,fi),L=P[0],B=P[1],_,I;if(e.type==="sphere"||e.type==="capsule")_=e.radius,I=e.radius;else if(e.type==="aabb")_=Math.abs(L)*e.halfExtents[0]+Math.abs(B)*e.halfExtents[2],I=Math.abs(B)*e.halfExtents[0]+Math.abs(L)*e.halfExtents[2];else{let U=Math.abs(L*v+B*u),V=Math.abs(L*u-B*v);_=U*e.halfExtents[0]+V*e.halfExtents[2],I=V*e.halfExtents[0]+U*e.halfExtents[2]}C=ya(r,c,l,h,f,d,A.pos[0],A.pos[1],A.pos[2],A.shape.halfExtents[0]+_,A.shape.halfExtents[1]+x,A.shape.halfExtents[2]+I,L,B,1,!1)}else{let P=li(A.shape,A.rot)+m,L=qt(A.shape)+x,B=hi(A.shape,A.rot)+p;C=Sn(r,c,l,h,f,d,A.pos[0]-P,A.pos[1]-L,A.pos[2]-B,A.pos[0]+P,A.pos[1]+L,A.pos[2]+B,1,!1)}C>=0&&(C<T||C===T&&(!M||A.id<M.id))&&(T=C,M=A,w=ae,y=Se,g=re)},S=m+1e-4,E=p+1e-4,D=Math.abs(h)<1e-9&&Math.abs(d)<1e-9;return this.staticBodies.length>0&&(D?this.staticGrid.forEachInAabb(r-S,l-E,r+S,l+E,A=>{b(this.staticBodies[A])}):this.staticGrid.forEachAlongSegment(r,l,r+h,l+d,S,E,A=>{b(this.staticBodies[A])})),this.dynamicBodies.length>0&&(D?this.dynamicGrid.forEachInAabb(r-S,l-E,r+S,l+E,A=>{b(this.dynamicBodies[A])}):this.dynamicGrid.forEachAlongSegment(r,l,r+h,l+d,S,E,A=>{b(this.dynamicBodies[A])})),M?{bodyId:M.id,t:T,point:[r+h*T,c+f*T,l+d*T],normal:[w,y,g]}:null}raycast(t,i,e=100,s=ci,o){let a=Math.hypot(i[0],i[1],i[2]);if(a<1e-8||e<=0)return null;this.ensureStaticGrid(),this.ensureDynamicGrid();let r=t[0],c=t[1],l=t[2],h=1/a,f=i[0]*h,d=i[1]*h,m=i[2]*h,x=null,p=e,v=0,u=1,M=0,T=S=>{if(S.id===o||S.kind==="sensor"||(S.layer&s)===0)return;let E=Ic(r,c,l,f,d,m,S,p);E>=0&&(x===null||E<p||E===p&&S.id<x.id)&&(p=E,x=S,v=ae,u=Se,M=re)},w=r+f*e,y=l+m*e,g=Math.abs(f)<1e-9&&Math.abs(m)<1e-9;if(this.staticBodies.length>0&&(g?this.staticGrid.forEachInAabb(r-1e-4,l-1e-4,r+1e-4,l+1e-4,S=>{T(this.staticBodies[S])}):this.staticGrid.forEachAlongSegment(r,l,w,y,1e-4,1e-4,S=>{T(this.staticBodies[S])})),this.dynamicBodies.length>0&&(g?this.dynamicGrid.forEachInAabb(r-1e-4,l-1e-4,r+1e-4,l+1e-4,S=>{T(this.dynamicBodies[S])}):this.dynamicGrid.forEachAlongSegment(r,l,w,y,1e-4,1e-4,S=>{T(this.dynamicBodies[S])})),!x)return null;let b=x;return{bodyId:b.id,entityId:b.entityId,distance:p,t:p/e,point:[r+f*p,c+d*p,l+m*p],normal:[v,u,M]}}overlapSphere(t,i,e=ci,s,o=!0){if(i<0)return[];this.ensureStaticGrid(),this.ensureDynamicGrid();let a=t[0],r=t[1],c=t[2],l=i+1e-4,h=[],f=d=>{d.id!==s&&(!o&&d.kind==="sensor"||(d.layer&e)!==0&&Uc(a,r,c,i,d)&&h.push(d))};if(this.staticBodies.length>0&&this.staticGrid.forEachInAabb(a-l,c-l,a+l,c+l,d=>{f(this.staticBodies[d])}),this.dynamicBodies.length>0&&this.dynamicGrid.forEachInAabb(a-l,c-l,a+l,c+l,d=>{f(this.dynamicBodies[d])}),h.length>1){h.sort(n.compareBodyIds);let d=1;for(let m=1;m<h.length;m++)h[m].id!==h[d-1].id&&(h[d++]=h[m]);h.length=d}return h}querySector(t){if(t.radius<=0||t.halfAngleRad<0)return[];let i=t.includeStatic!==!1;i&&this.ensureStaticGrid(),this.ensureDynamicGrid();let e=t.origin[0],s=t.origin[1],o=t.origin[2],a=Math.hypot(t.dirXZ[0],t.dirXZ[1]),r=a>1e-8?t.dirXZ[0]/a:0,c=a>1e-8?t.dirXZ[1]/a:-1,l=t.radius,h=Z(t.halfAngleRad,0,Math.PI),f=Math.cos(h),d=Math.sin(h),m=r*f-c*d,x=r*d+c*f,p=r*f+c*d,v=-r*d+c*f,u=t.mask??ci,M=t.ignoreId,T=t.yRange!==void 0,w=T?Math.min(t.yRange[0],t.yRange[1]):-1/0,y=T?Math.max(t.yRange[0],t.yRange[1]):1/0,g=[],b=E=>{if(E.id===M||E.kind==="sensor"||(E.layer&u)===0)return;let D=qt(E.shape),R=E.pos[1]-D,A=E.pos[1]+D;if(T&&(A<w||R>y))return;let C=Z(s,R,A),P=E.shape,L;if(P.type==="sphere"||P.type==="capsule")L=Nc(e,o,r,c,l,h,f,m,x,p,v,E.pos[0],E.pos[2],P.radius,C);else if(P.type==="aabb")L=xa(e,o,r,c,l,h,f,m,x,p,v,E.pos[0],E.pos[2],P.halfExtents[0],P.halfExtents[2],1,0,C);else{let B=oe(P,E.rot,pi);L=xa(e,o,r,c,l,h,f,m,x,p,v,E.pos[0],E.pos[2],P.halfExtents[0],P.halfExtents[2],B[0],B[1],C)}L&&g.push({body:E,distance:L.distance,angleRad:L.angleRad,closestPoint:L.closestPoint})},S=l+1e-4;return i&&this.staticBodies.length>0&&this.staticGrid.forEachInAabb(e-S,o-S,e+S,o+S,E=>{b(this.staticBodies[E])}),this.dynamicBodies.length>0&&this.dynamicGrid.forEachInAabb(e-S,o-S,e+S,o+S,E=>{b(this.dynamicBodies[E])}),g.length>1&&g.sort((E,D)=>E.distance!==D.distance?E.distance-D.distance:E.body.id<D.body.id?-1:E.body.id>D.body.id?1:0),g}pushOutInternal(t,i,e,s,o,a){let r=Math.max(1e-4,i);this.ensureStaticGrid(),a||this.ensureDynamicGrid();let c=e!==void 0,l=c?Math.min(e[0],e[1]):-1/0,h=c?Math.max(e[0],e[1]):1/0,f=t[0],d=t[1],m=t[2],x=!1,p=0;for(let u=0;u<6;u++){let M=0,T=r+.001;if(this.staticBodies.length>0){this.candMoveStaticCount=0,this.staticGrid.forEachInAabb(f-T,m-T,f+T,m+T,this.onMoveStaticCand);let w=we(this.candMoveStatic,this.candMoveStaticCount);for(let y=0;y<w;y++){let g=this.staticBodies[this.candMoveStatic[y]];if(!(g.id===o||g.kind==="sensor"||(g.layer&s)===0)){if(c){let b=qt(g.shape);if(g.pos[1]+b<l||g.pos[1]-b>h)continue}ui(f,m,r,g)&&Ft>1e-6&&(f+=pe*Ft,m+=xe*Ft,x=!0,Ft>M&&(M=Ft),Ft>p&&(p=Ft))}}}if(!a&&this.dynamicBodies.length>0){this.candMoveDynCount=0,this.dynamicGrid.forEachInAabb(f-T,m-T,f+T,m+T,this.onMoveDynCand);let w=we(this.candMoveDyn,this.candMoveDynCount);for(let y=0;y<w;y++){let g=this.dynamicBodies[this.candMoveDyn[y]];if(!(g.id===o||g.kind==="sensor"||(g.layer&s)===0)){if(c){let b=qt(g.shape);if(g.pos[1]+b<l||g.pos[1]-b>h)continue}ui(f,m,r,g)&&Ft>1e-6&&(f+=pe*Ft,m+=xe*Ft,x=!0,Ft>M&&(M=Ft),Ft>p&&(p=Ft))}}}if(M<=1e-5)break}let v=Math.hypot(f-t[0],m-t[2]);return{pos:[f,d,m],pushed:x,depth:x?Math.max(v,p):0}}pushOut(t,i,e,s=ci,o){return this.pushOutInternal(t,i,e,s,o,!1)}moveCircle2D(t,i,e={}){let s=this.bodies.get(t);if(!s)return{pos:[0,0,0],collided:!1,hits:[]};this.ensureStaticGrid(),this.ensureDynamicGrid();let o=Math.max(.001,e.radius??(s.shape.type==="sphere"||s.shape.type==="capsule"?s.shape.radius:Math.min(s.shape.halfExtents[0],s.shape.halfExtents[2]))),a=e.mask??s.mask,r=Math.max(1,Math.floor(e.maxSlideIters??4)),c=Math.max(.001,e.stepSize??o*.45),l=e.clampY!==!1,h=qt(s.shape),f=s.pos[1]-h,d=s.pos[1]+h,m=(S,E)=>{let D=0,R=o+.001;if(this.staticBodies.length>0){this.candMoveStaticCount=0,this.staticGrid.forEachInAabb(S-R,E-R,S+R,E+R,this.onMoveStaticCand);let A=we(this.candMoveStatic,this.candMoveStaticCount);for(let C=0;C<A;C++){let P=this.staticBodies[this.candMoveStatic[C]];if(!(P.id===t||P.kind==="sensor"||(P.layer&a)===0)){if(l){let L=qt(P.shape);if(P.pos[1]+L<f||P.pos[1]-L>d)continue}ui(S,E,o,P)&&Ft>D&&(D=Ft)}}}if(this.dynamicBodies.length>1){this.candMoveDynCount=0,this.dynamicGrid.forEachInAabb(S-R,E-R,S+R,E+R,this.onMoveDynCand);let A=we(this.candMoveDyn,this.candMoveDynCount);for(let C=0;C<A;C++){let P=this.dynamicBodies[this.candMoveDyn[C]];if(!(P.id===t||P.kind==="sensor"||(P.layer&a)===0)){if(l){let L=qt(P.shape);if(P.pos[1]+L<f||P.pos[1]-L>d)continue}ui(S,E,o,P)&&Ft>D&&(D=Ft)}}}return D},x=s.pos[0],p=s.pos[2],v=i[0],u=i[1],M=Math.hypot(v,u),T=M>1e-7?Math.max(1,Math.ceil(M/c)):1,w=v/T,y=u/T,g=!1,b=new Map;for(let S=0;S<T;S++){let E=x,D=p,R=m(E,D);x+=w,p+=y;for(let C=0;C<r;C++){let P=0,L=o+.001;if(this.staticBodies.length>0){this.candMoveStaticCount=0,this.staticGrid.forEachInAabb(x-L,p-L,x+L,p+L,this.onMoveStaticCand);let B=we(this.candMoveStatic,this.candMoveStaticCount);for(let _=0;_<B;_++){let I=this.staticBodies[this.candMoveStatic[_]];if(!(I.id===t||I.kind==="sensor"||(I.layer&a)===0)){if(l){let U=qt(I.shape);if(I.pos[1]+U<f||I.pos[1]-U>d)continue}ui(x,p,o,I)&&Ft>1e-6&&(x+=pe*Ft,p+=xe*Ft,g=!0,b.has(I.id)||b.set(I.id,I),Ft>P&&(P=Ft))}}}if(this.dynamicBodies.length>1){this.candMoveDynCount=0,this.dynamicGrid.forEachInAabb(x-L,p-L,x+L,p+L,this.onMoveDynCand);let B=we(this.candMoveDyn,this.candMoveDynCount);for(let _=0;_<B;_++){let I=this.dynamicBodies[this.candMoveDyn[_]];if(!(I.id===t||I.kind==="sensor"||(I.layer&a)===0)){if(l){let U=qt(I.shape);if(I.pos[1]+U<f||I.pos[1]-U>d)continue}ui(x,p,o,I)&&Ft>1e-6&&(x+=pe*Ft,p+=xe*Ft,g=!0,b.has(I.id)||b.set(I.id,I),Ft>P&&(P=Ft))}}}if(P<=1e-5)break}if(m(x,p)>Math.max(.001,R+1e-4)){x=E,p=D;break}}return s.pos[0]=x,s.pos[2]=p,s.kind==="static"?this.staticDirty=!0:this.dynamicGridDirty=!0,{pos:[s.pos[0],s.pos[1],s.pos[2]],collided:g,hits:Array.from(b.values())}}separateCircles(t,i=2,e=!0){let s=[],o=[];for(let l=0;l<t.length;l++){let h=this.bodies.get(t[l]);h&&(s.push(h),o.push(Math.max(.001,zc(h.shape))))}let a=s.length;if(a===0)return;let r=Math.max(1,Math.floor(i)),c=(l,h)=>{let f=s[l],d=s[h];if(f.kind==="static"&&d.kind==="static")return;let m=d.pos[0]-f.pos[0],x=d.pos[2]-f.pos[2],p=o[l]+o[h],v=m*m+x*x;if(v>=p*p)return;let u,M,T;if(v>1e-10){let w=Math.sqrt(v);u=m/w,M=x/w,T=p-w}else u=f.id<d.id?1:-1,M=0,T=p;if(f.kind==="static")d.pos[0]+=u*T,d.pos[2]+=M*T;else if(d.kind==="static")f.pos[0]-=u*T,f.pos[2]-=M*T;else{let w=T*.5;f.pos[0]-=u*w,f.pos[2]-=M*w,d.pos[0]+=u*w,d.pos[2]+=M*w}};if(a>24&&this.crowdMinX.length<a){let l=this.crowdMinX.length;for(;l<a;)l*=2;this.crowdMinX=new Float32Array(l),this.crowdMinZ=new Float32Array(l),this.crowdMaxX=new Float32Array(l),this.crowdMaxZ=new Float32Array(l)}for(let l=0;l<r;l++){if(a<=24)for(let h=0;h<a;h++)for(let f=h+1;f<a;f++)c(h,f);else{let h=this.crowdMinX,f=this.crowdMinZ,d=this.crowdMaxX,m=this.crowdMaxZ,x=.5;for(let p=0;p<a;p++){let v=s[p],u=o[p];u>x&&(x=u),h[p]=v.pos[0]-u,f[p]=v.pos[2]-u,d[p]=v.pos[0]+u,m[p]=v.pos[2]+u}this.crowdGrid.rebuild(h,f,d,m,a,Math.max(1,x*3));for(let p=0;p<a;p++){this.candCrowdCount=0,this.crowdQueryMinIdx=p,this.crowdGrid.forEachInAabb(h[p],f[p],d[p],m[p],this.onCrowdCand);let v=we(this.candCrowd,this.candCrowdCount);for(let u=0;u<v;u++)c(p,this.candCrowd[u])}}if(e&&this.staticBodies.length>0)for(let h=0;h<a;h++){let f=s[h];if(f.kind==="static")continue;let d=qt(f.shape),m=this.pushOutInternal(f.pos,o[h],[f.pos[1]-d,f.pos[1]+d],f.mask,f.id,!0);m.pushed&&(f.pos[0]=m.pos[0],f.pos[2]=m.pos[2])}}this.dynamicGridDirty=!0}sampleGround(t,i,e){let s=this.groundY;if(this.useTerrain&&e?.doc.terrain.enabled){let o=e.sampleTerrainHeight(t,i);s=s===null?o:Math.max(s,o)}return s}moveAndSlide(t,i,e,s={}){let o=this.bodies.get(t);if(!o)return{pos:[0,0,0],vel:[0,0,0],onFloor:!1,onWall:!1,onCeiling:!1,steppedUp:!1,floorNormal:[0,1,0],hitIds:[]};let a=Math.cos((s.maxSlopeDeg??46)*Math.PI/180),r=Math.max(0,s.stepHeight??.65),c=o.onFloor,l=li(o.shape,o.rot),h=qt(o.shape),f=hi(o.shape,o.rot),d=i[0],m=i[1],x=i[2],p=!1,v=!1,u=!1,M=!1,T=[0,1,0],w=[],y=d*e,g=m*e,b=x*e;for(let C=0;C<4&&!(Math.hypot(y,g,b)<1e-6);C++){let P=this.sweepShape(o.pos,[y,g,b],o.shape,o.mask,o.id,o.rot);if(!P){o.pos[0]+=y,o.pos[1]+=g,o.pos[2]+=b;break}let L=this.bodies.get(P.bodyId);if(L&&r>0&&(c||p)&&Math.abs(P.normal[1])<a){let W=qt(L.shape),k=L.pos[1]+W,N=o.pos[1]-h,q=k-N;if(q>.01&&q<=r+.02){let K=[o.pos[0],o.pos[1]+q+.02,o.pos[2]];if(!this.sweepShape(K,[y,0,b],o.shape,o.mask,o.id,o.rot)){o.pos[0]=K[0]+y,o.pos[1]=K[1],o.pos[2]=K[2]+b,p=!0,M=!0,T=[0,1,0],m<0&&(m=0);break}}}let B=Math.max(0,P.t-.001);o.pos[0]+=y*B,o.pos[1]+=g*B,o.pos[2]+=b*B,w.includes(P.bodyId)||w.push(P.bodyId);let _=P.normal;_[1]>=a?(p=!0,T=[..._]):_[1]<=-a?u=!0:v=!0;let I=1-B;y*=I,g*=I,b*=I;let U=y*_[0]+g*_[1]+b*_[2];U<0&&(y-=_[0]*U,g-=_[1]*U,b-=_[2]*U);let V=d*_[0]+m*_[1]+x*_[2];V<0&&(d-=_[0]*V,m-=_[1]*V,x-=_[2]*V)}this.ensureStaticGrid(),this.ensureDynamicGrid();let S=o.pos[0]-l-1e-4,E=o.pos[0]+l+1e-4,D=o.pos[2]-f-1e-4,R=o.pos[2]+f+1e-4;if(this.staticBodies.length>0){this.candMoveStaticCount=0,this.staticGrid.forEachInAabb(S,D,E,R,this.onMoveStaticCand);let C=we(this.candMoveStatic,this.candMoveStaticCount);for(let P=0;P<C;P++){let L=this.staticBodies[this.candMoveStatic[P]];if(L.id===o.id||!gn(o,L)||Math.abs(o.pos[1]-L.pos[1])>=h+qt(L.shape))continue;let B=Mn(o,L);B&&B.penetration>0&&(o.pos[0]+=B.normal[0]*B.penetration,o.pos[1]+=B.normal[1]*B.penetration,o.pos[2]+=B.normal[2]*B.penetration,B.normal[1]>=a&&(p=!0,T=B.normal,m<0&&(m=0)))}}if(this.dynamicBodies.length>1){this.candMoveDynCount=0,this.dynamicGrid.forEachInAabb(S,D,E,R,this.onMoveDynCand);let C=we(this.candMoveDyn,this.candMoveDynCount);for(let P=0;P<C;P++){let L=this.dynamicBodies[this.candMoveDyn[P]];if(L.id===o.id||L.kind!=="kinematic"||!gn(o,L)||Math.abs(o.pos[1]-L.pos[1])>=h+qt(L.shape))continue;let B=Mn(o,L);B&&B.penetration>0&&(o.pos[0]+=B.normal[0]*B.penetration,o.pos[1]+=B.normal[1]*B.penetration,o.pos[2]+=B.normal[2]*B.penetration,B.normal[1]>=a&&(p=!0,T=B.normal,m<0&&(m=0)))}}let A=this.sampleGround(o.pos[0],o.pos[2],s.world);if(A!==null&&o.pos[1]-h<=A+1e-4&&(o.pos[1]=A+h,m<0&&(m=0),p=!0,T=s.world&&this.useTerrain?s.world.sampleTerrainNormal(o.pos[0],o.pos[2]):[0,1,0]),o.vel=[d,m,x],o.onFloor=p,o.kind==="static"?this.staticDirty=!0:this.dynamicGridDirty=!0,s.world&&o.entityId){let C=s.world.getEntity(o.entityId);C&&(C.pos=[o.pos[0],o.pos[1],o.pos[2]])}return{pos:[...o.pos],vel:[...o.vel],onFloor:p,onWall:v,onCeiling:u,steppedUp:M,floorNormal:T,hitIds:w}}resolvePair(t,i){if(!gn(t,i)||t.kind==="static"&&i.kind==="static"||Math.abs(t.pos[1]-i.pos[1])>=qt(t.shape)+qt(i.shape))return!1;let e=Mn(t,i);if(!e)return!1;if(t.kind==="sensor"||i.kind==="sensor"){let a=t.kind==="sensor"?t:i,r=t.kind==="sensor"?i:t,c=`${a.id}|${r.id}`;return this.nextTriggers.set(c,{sensorId:a.id,otherId:r.id,sensorEntityId:a.entityId,otherEntityId:r.entityId}),!1}let s=!1,o=t.invMass+i.invMass;if(o>0){let a=e.penetration/o;t.pos[0]+=e.normal[0]*a*t.invMass,t.pos[1]+=e.normal[1]*a*t.invMass,t.pos[2]+=e.normal[2]*a*t.invMass,i.pos[0]-=e.normal[0]*a*i.invMass,i.pos[1]-=e.normal[1]*a*i.invMass,i.pos[2]-=e.normal[2]*a*i.invMass,s=!0;let r=t.vel[0]-i.vel[0],c=t.vel[1]-i.vel[1],l=t.vel[2]-i.vel[2],h=r*e.normal[0]+c*e.normal[1]+l*e.normal[2];if(h<0){let d=-(1+Math.min(t.restitution,i.restitution))*h/o;t.vel[0]+=e.normal[0]*d*t.invMass,t.vel[1]+=e.normal[1]*d*t.invMass,t.vel[2]+=e.normal[2]*d*t.invMass,i.vel[0]-=e.normal[0]*d*i.invMass,i.vel[1]-=e.normal[1]*d*i.invMass,i.vel[2]-=e.normal[2]*d*i.invMass,t.sleeping=!1,i.sleeping=!1}e.normal[1]>.65&&(t.onFloor=!0),e.normal[1]<-.65&&(i.onFloor=!0)}if(this.contactListeners.length>0){let a={bodyA:t.id,bodyB:i.id,normal:e.normal,penetration:e.penetration,point:e.point};for(let r of this.contactListeners)r(a)}return s}step(t,i){let e=Math.max(0,t),s=this.expiredIds;if(s.length=0,this.stepForceFields(e,i),this.timedStaticCount>0)for(let c=0;c<this.staticBodies.length;c++){let l=this.staticBodies[c];l.lifetime!==void 0&&(l.age+=e,l.age>=l.lifetime&&s.push(l.id))}for(let c=0;c<this.dynamicBodies.length;c++){let l=this.dynamicBodies[c];if(l.age+=e,l.lifetime!==void 0&&l.age>=l.lifetime){s.push(l.id);continue}if(l.kind!=="dynamic"||l.sleeping)continue;l.vel[0]+=this.gravity[0]*l.gravityScale*e,l.vel[1]+=this.gravity[1]*l.gravityScale*e,l.vel[2]+=this.gravity[2]*l.gravityScale*e,l.onFloor=!1;let h=l.vel[0]*e,f=l.vel[1]*e,d=l.vel[2]*e;if(l.ccd&&Math.hypot(h,f,d)>1e-4){let u=this.sweepShape(l.pos,[h,f,d],l.shape,l.mask,l.id,l.rot);if(u){let M=Math.max(0,u.t-.001);l.pos[0]+=h*M,l.pos[1]+=f*M,l.pos[2]+=d*M;let T=l.vel[0]*u.normal[0]+l.vel[1]*u.normal[1]+l.vel[2]*u.normal[2];if(T<0){let w=-(1+l.restitution)*T;l.vel[0]+=u.normal[0]*w,l.vel[1]+=u.normal[1]*w,l.vel[2]+=u.normal[2]*w}if(this.contactListeners.length>0){let w={bodyA:l.id,bodyB:u.bodyId,normal:u.normal,penetration:0,point:u.point};for(let y of this.contactListeners)y(w)}}else l.pos[0]+=h,l.pos[1]+=f,l.pos[2]+=d}else l.pos[0]+=h,l.pos[1]+=f,l.pos[2]+=d;let m=Math.hypot(l.angVel[0],l.angVel[1],l.angVel[2]);if(m>1e-5){let u=ts([l.angVel[0]/m,l.angVel[1]/m,l.angVel[2]/m],m*e);l.rot=Ks(ao(u,l.rot))}let x=qt(l.shape),p=this.sampleGround(l.pos[0],l.pos[2],i);if(p!==null&&l.pos[1]-x<=p){l.pos[1]=p+x,l.onFloor=!0,l.vel[1]<0&&(l.vel[1]=Math.abs(l.vel[1])>1.2?-l.vel[1]*l.restitution:0);let u=Math.exp(-l.friction*8*e);l.vel[0]*=u,l.vel[2]*=u,l.angVel[0]*=u,l.angVel[1]*=u,l.angVel[2]*=u}let v=Math.hypot(l.vel[0],l.vel[1],l.vel[2]);l.onFloor&&v<.08&&m<.08?(l.sleepTimer+=e,l.sleepTimer>.45&&(l.sleeping=!0,l.vel[0]=0,l.vel[1]=0,l.vel[2]=0,l.angVel[0]=0,l.angVel[1]=0,l.angVel[2]=0)):l.sleepTimer=0}this.ensureStaticGrid(),this.rebuildDynamicGrid(),this.nextTriggers.size>0&&this.nextTriggers.clear();let o=this.dynamicBodies.length,a=this.staticBodies.length,r=!1;for(let c=0;c<o;c++){let l=this.dynamicBodies[c];if(!l)continue;let h=li(l.shape,l.rot),f=hi(l.shape,l.rot),d=l.pos[0]-h,m=l.pos[0]+h,x=l.pos[2]-f,p=l.pos[2]+f,v=0;a>0&&(this.candStaticCount=0,this.staticGrid.forEachInAabb(d,x,m,p,this.onStaticCand),v=we(this.candStatic,this.candStaticCount));let u=0;o>1&&(this.candDynCount=0,this.queryMinDynIdx=c,this.dynamicGrid.forEachInAabb(d,x,m,p,this.onDynCand),u=we(this.candDyn,this.candDynCount));for(let M=0;M<v;M++){let T=this.candStatic[M];if(T>=this.staticBodies.length)continue;let w=this.staticBodies[T],y=l.id<w.id?l:w,g=l.id<w.id?w:l;this.resolvePair(y,g)&&(r=!0)}for(let M=0;M<u;M++){let T=this.candDyn[M];if(T>=this.dynamicBodies.length)continue;let w=this.dynamicBodies[T];this.resolvePair(l,w)&&(r=!0)}}if(r&&(this.dynamicGridDirty=!0),this.nextTriggers.size>0||this.activeTriggers.size>0){let c=Array.from(this.nextTriggers.keys()).sort(),l=Array.from(this.activeTriggers).sort();for(let h of c){let f=this.nextTriggers.get(h);if(this.activeTriggers.has(h))for(let d of this.triggerStayListeners)d(f);else for(let d of this.triggerEnterListeners)d(f)}for(let h of l)if(!this.nextTriggers.has(h)){let[f,d]=h.split("|"),m={sensorId:f,otherId:d,sensorEntityId:this.bodies.get(f)?.entityId,otherEntityId:this.bodies.get(d)?.entityId};for(let x of this.triggerExitListeners)x(m)}this.activeTriggers.clear();for(let h of c)this.activeTriggers.add(h)}if(i){for(let c=0;c<this.dynamicBodies.length;c++){let l=this.dynamicBodies[c];if(l.kind!=="dynamic"||!l.entityId)continue;let h=i.getEntity(l.entityId);if(h){if(l.sliceComOffsetY){let f=ro(l.rot,[0,l.sliceComOffsetY,0]);h.pos=[l.pos[0]-f[0],l.pos[1]-f[1],l.pos[2]-f[2]]}else h.pos=[l.pos[0],l.pos[1],l.pos[2]];h.rot=[l.rot[0],l.rot[1],l.rot[2],l.rot[3]],l.lifetime!==void 0&&l.age>l.lifetime*.72&&(h.alpha=Z(1-(l.age-l.lifetime*.72)/(l.lifetime*.28),0,1))}}for(let c=0;c<s.length;c++){let l=s[c],h=this.bodies.get(l);h?.entityId&&i.applyPatch([{op:"remove",entityId:h.entityId}],!1),this.removeBody(l)}}else for(let c=0;c<s.length;c++)this.removeBody(s[c])}stepForceFields(t,i){if(this.forceFields.size===0&&this.bendVelocities.size===0)return;let e=[];for(let r of this.forceFields.values())r.enabled!==!1&&e.push(r);if(e.length>0)for(let r=0;r<this.dynamicBodies.length;r++){let c=this.dynamicBodies[r];if(c.kind==="dynamic")for(let l of e){if(l.mask!==void 0&&(c.layer&l.mask)===0)continue;let h=c.pos[0]-l.pos[0],f=c.pos[1]-l.pos[1],d=c.pos[2]-l.pos[2],m=Math.hypot(h,f,d);if(m>=l.radius)continue;let x=1-m/Math.max(l.radius,1e-4),p=l.strength*x*x*c.invMass*t;if(l.kind==="directional"){let v=_t(l.dir??[1,0,0]);c.vel[0]+=v[0]*p,c.vel[1]+=v[1]*p+(l.lift??0)*x*t,c.vel[2]+=v[2]*p}else if(l.kind==="vortex"){let v=Math.hypot(h,d)||1,u=-d/v,M=h/v;c.vel[0]+=(u*.75+h/v*.35)*p,c.vel[1]+=(l.lift??0)*x*t,c.vel[2]+=(M*.75+d/v*.35)*p}else{let v=m>1e-4?1/m:0;c.vel[0]+=h*v*p,c.vel[1]+=f*v*p+(l.lift??0)*x*t,c.vel[2]+=d*v*p}c.sleeping=!1,c.sleepTimer=0}}if(!i)return;let s=new Map;for(let r of e){if(!r.bendTag)continue;let c=r.maxBend??6.5;for(let l of i.doc.entities){if(l.visible===!1||l.tag!==r.bendTag)continue;let h=l.pos[0]-r.pos[0],f=l.pos[1]-r.pos[1],d=l.pos[2]-r.pos[2],m=Math.hypot(h,f,d);if(m>=r.radius)continue;let x=1-m/Math.max(r.radius,1e-4),p=x*x*r.strength*.16,v=0,u=0;if(r.kind==="directional"){let w=_t(r.dir??[1,0,0]);v=w[0]*p,u=-w[2]*p}else if(r.kind==="vortex"){let w=Math.hypot(h,d)||1,y=h/w*.65-d/w*.55,g=d/w*.65+h/w*.55;v=y*p,u=-g*p}else{let w=Math.hypot(h,d)||1;v=h/w*p,u=-(d/w)*p}let M=s.get(l.id)??[0,0];M[0]+=v,M[1]+=u;let T=Math.hypot(M[0],M[1]);T>c&&(M[0]=M[0]/T*c,M[1]=M[1]/T*c),s.set(l.id,M)}}let o=42,a=8.5;for(let r of i.doc.entities){let c=s.get(r.id),l=r.bend;if(!c&&!l)continue;let h=l?l[0]:0,f=l?l[1]:0,d=c?c[0]:0,m=c?c[1]:0,x=this.bendVelocities.get(r.id)??[0,0];x[0]+=((d-h)*o-x[0]*a)*t,x[1]+=((m-f)*o-x[1]*a)*t;let p=h+x[0]*t,v=f+x[1]*t;!c&&Math.hypot(p,v)<.02&&Math.hypot(x[0],x[1])<.05?(delete r.bend,this.bendVelocities.delete(r.id)):(r.bend=[p,v],this.bendVelocities.set(r.id,x))}}};var Wc={linear:n=>n,quadIn:n=>n*n,quadOut:n=>1-(1-n)*(1-n),quadInOut:n=>n<.5?2*n*n:1-Math.pow(-2*n+2,2)/2,cubicIn:n=>n*n*n,cubicOut:n=>1-Math.pow(1-n,3),cubicInOut:n=>n<.5?4*n*n*n:1-Math.pow(-2*n+2,3)/2,quartOut:n=>1-Math.pow(1-n,4),quintOut:n=>1-Math.pow(1-n,5),sineIn:n=>1-Math.cos(n*Math.PI/2),sineOut:n=>Math.sin(n*Math.PI/2),sineInOut:n=>-(Math.cos(Math.PI*n)-1)/2,expoOut:n=>n>=1?1:1-Math.pow(2,-10*n),circOut:n=>Math.sqrt(1-Math.pow(n-1,2)),backIn:n=>(1.70158+1)*n*n*n-1.70158*n*n,backOut:n=>1+(1.70158+1)*Math.pow(n-1,3)+1.70158*Math.pow(n-1,2),backInOut:n=>{let t=2.5949095;return n<.5?Math.pow(2*n,2)*((t+1)*2*n-t)/2:(Math.pow(2*n-2,2)*((t+1)*(n*2-2)+t)+2)/2},elasticOut:n=>{if(n<=0)return 0;if(n>=1)return 1;let t=2*Math.PI/3;return Math.pow(2,-10*n)*Math.sin((n*10-.75)*t)+1},bounceOut:n=>{if(n<1/2.75)return 7.5625*n*n;if(n<2/2.75){let s=n-.5454545454545454;return 7.5625*s*s+.75}if(n<2.5/2.75){let s=n-.8181818181818182;return 7.5625*s*s+.9375}let e=n-2.625/2.75;return 7.5625*e*e+.984375}};var As=class{tweens=[];nextId=1;to(t){let i={id:this.nextId++,group:t.group??"sim",duration:Math.max(1e-4,t.duration),delay:Math.max(0,t.delay??0),elapsed:0,ease:t.ease??Wc.cubicOut,yoyo:!!t.yoyo,repeatsLeft:Math.max(0,t.repeat??0),reversed:!1,paused:!1,done:!1,onUpdate:t.onUpdate,onComplete:t.onComplete};return this.tweens.push(i),{id:i.id,cancel:()=>{i.done=!0},pause:()=>{i.paused=!0},resume:()=>{i.paused=!1},isDone:()=>i.done}}step(t,i){let e=Math.max(0,t);for(let s=this.tweens.length-1;s>=0;s--){let o=this.tweens[s];if(o.done){this.tweens.splice(s,1);continue}if(o.paused||i!==void 0&&o.group!==i)continue;if(o.delay>0){if(o.delay-=e,o.delay>0)continue;o.elapsed+=-o.delay,o.delay=0}else o.elapsed+=e;let a=Z(o.elapsed/o.duration,0,1),r=o.reversed?1-a:a;o.onUpdate(o.ease(r),r),o.elapsed>=o.duration&&(o.repeatsLeft>0?(o.repeatsLeft--,o.elapsed=0,o.yoyo&&(o.reversed=!o.reversed)):(o.done=!0,o.onComplete?.(),this.tweens.splice(s,1)))}}clear(t){if(!t){this.tweens.length=0;return}this.tweens=this.tweens.filter(i=>i.group!==t)}get activeCount(){return this.tweens.length}};var Tn=Math.SQRT2;var Vc=new Int8Array([1,-1,0,0,1,-1,1,-1]),Hc=new Int8Array([0,0,1,-1,1,1,-1,-1]),Ds=class{width;depth;cellSize;originX;originZ;costs;scratch=null;constructor(t,i,e=1,s=0,o=0,a=1){if(typeof t=="object"){this.width=Math.max(1,Math.floor(t.width)),this.depth=Math.max(1,Math.floor(t.depth)),this.cellSize=Math.max(1e-4,t.cellSize??1),this.originX=t.originX??0,this.originZ=t.originZ??0;let r=Z(Math.round(t.defaultCost??1),0,254);this.costs=new Uint8Array(this.width*this.depth),r!==0&&this.costs.fill(r)}else{this.width=Math.max(1,Math.floor(t)),this.depth=Math.max(1,Math.floor(i??t)),this.cellSize=Math.max(1e-4,e),this.originX=s,this.originZ=o;let r=Z(Math.round(a),0,254);this.costs=new Uint8Array(this.width*this.depth),r!==0&&this.costs.fill(r)}}_getScratch(){let t=this.width*this.depth;return(!this.scratch||this.scratch.size!==t)&&(this.scratch={size:t,gen:0,visitedGen:new Uint32Array(t),gScore:new Float32Array(t),fScore:new Float32Array(t),cameFrom:new Int32Array(t),closed:new Uint8Array(t),heap:new Int32Array(t),heapPos:new Int32Array(t)}),this.scratch}inBounds(t,i){return t>=0&&t<this.width&&i>=0&&i<this.depth}worldToCell(t,i){return[Math.floor((t-this.originX)/this.cellSize),Math.floor((i-this.originZ)/this.cellSize)]}cellToWorld(t,i,e=0){return[this.originX+(t+.5)*this.cellSize,e,this.originZ+(i+.5)*this.cellSize]}isWalkable(t,i){return t<0||t>=this.width||i<0||i>=this.depth?!1:this.costs[i*this.width+t]>0}getCost(t,i){return t<0||t>=this.width||i<0||i>=this.depth?0:this.costs[i*this.width+t]}setBlocked(t,i,e=!0){if(t<0||t>=this.width||i<0||i>=this.depth)return;let s=i*this.width+t;e?this.costs[s]=0:this.costs[s]===0&&(this.costs[s]=1)}setCost(t,i,e){t<0||t>=this.width||i<0||i>=this.depth||(this.costs[i*this.width+t]=Z(Math.round(e),0,254))}clear(t=1){this.costs.fill(Z(Math.round(t),0,254))}stampBox(t,i,e,s,o=!0){let a=Math.min(t,e),r=Math.max(t,e),c=Math.min(i,s),l=Math.max(i,s),h=1/this.cellSize,f=Math.floor((a-this.originX)*h),d=r>a+1e-6?Math.floor((r-this.originX-1e-6)*h):f,m=Math.floor((c-this.originZ)*h),x=l>c+1e-6?Math.floor((l-this.originZ-1e-6)*h):m;if(d<0||f>=this.width||x<0||m>=this.depth)return;let p=Math.max(0,f),v=Math.min(this.width-1,d),u=Math.max(0,m),M=Math.min(this.depth-1,x),T=o?0:1;for(let w=u;w<=M;w++){let y=w*this.width;for(let g=p;g<=v;g++)this.costs[y+g]=T}}stampCircle(t,i,e,s=!0){if(e<0)return;let o=s?0:1;if(e<=1e-6){let u=Math.floor((t-this.originX)/this.cellSize),M=Math.floor((i-this.originZ)/this.cellSize);this.inBounds(u,M)&&(this.costs[M*this.width+u]=o);return}let a=1/this.cellSize,r=Math.floor((t-e-this.originX)*a),c=Math.floor((t+e-this.originX)*a),l=Math.floor((i-e-this.originZ)*a),h=Math.floor((i+e-this.originZ)*a);if(c<0||r>=this.width||h<0||l>=this.depth)return;let f=Math.max(0,r),d=Math.min(this.width-1,c),m=Math.max(0,l),x=Math.min(this.depth-1,h),p=e*e,v=this.cellSize;for(let u=m;u<=x;u++){let M=this.originZ+u*v,T=M+v,w=i<M?M:i>T?T:i,y=i-w,g=y*y,b=u*this.width;for(let S=f;S<=d;S++){let E=this.originX+S*v,D=E+v,R=t<E?E:t>D?D:t,A=t-R;A*A+g<p&&(this.costs[b+S]=o)}}}stampObb(t,i,e,s,o,a,r=0,c=!0){if(e<0||s<0)return;let l=Math.max(0,r),h=e+l,f=s+l,d=Math.hypot(o,a),m=d>1e-8?o/d:1,x=d>1e-8?a/d:0,p=Math.abs(m)*h+Math.abs(x)*f,v=Math.abs(x)*h+Math.abs(m)*f,u=1/this.cellSize,M=Math.floor((t-p-this.originX)*u),T=Math.floor((t+p-this.originX)*u),w=Math.floor((i-v-this.originZ)*u),y=Math.floor((i+v-this.originZ)*u);if(T<0||M>=this.width||y<0||w>=this.depth)return;let g=Math.max(0,M),b=Math.min(this.width-1,T),S=Math.max(0,w),E=Math.min(this.depth-1,y),D=c?0:1,R=this.cellSize;for(let A=S;A<=E;A++){let P=this.originZ+(A+.5)*R-i,L=A*this.width;for(let B=g;B<=b;B++){let I=this.originX+(B+.5)*R-t,U=I*m-P*x,V=I*x+P*m;Math.abs(U)<=h&&Math.abs(V)<=f&&(this.costs[L+B]=D)}}}bakeFromPhysics(t,i={}){this.costs.fill(1);let e=i.mask??Yt,s=Math.max(0,i.inflate??.35),o=[1,0];for(let a of t.listBodies())if(a.kind==="static"&&(a.layer&e)!==0)if(a.shape.type==="aabb"){let r=a.shape.halfExtents[0]+s,c=a.shape.halfExtents[2]+s;this.stampBox(a.pos[0]-r,a.pos[2]-c,a.pos[0]+r,a.pos[2]+c,!0)}else a.shape.type==="obb2d"?(oe(a.shape,a.rot,o),this.stampObb(a.pos[0],a.pos[2],a.shape.halfExtents[0],a.shape.halfExtents[2],o[0],o[1],s,!0)):this.stampCircle(a.pos[0],a.pos[2],a.shape.radius+s,!0);if(i.world?.doc.terrain.enabled){let a=i.world,r=Z(i.maxSlopeDeg??45,0,90),c=Math.cos(r*Math.PI/180),l=this.cellSize;for(let h=0;h<this.depth;h++){let f=this.originZ+(h+.5)*l,d=h*this.width;for(let m=0;m<this.width;m++){if(this.costs[d+m]===0)continue;let x=this.originX+(m+.5)*l;a.sampleTerrainNormal(x,f)[1]<c&&(this.costs[d+m]=0)}}}return this}};function ba(n,t,i,e,s,o=254){let a=1/n.cellSize,r=(t-n.originX)*a,c=(i-n.originZ)*a,l=(e-n.originX)*a,h=(s-n.originZ)*a,f=Math.floor(r),d=Math.floor(c),m=Math.floor(l),x=Math.floor(h),p=(E,D)=>{if(E<0||E>=n.width||D<0||D>=n.depth)return!1;let R=n.costs[D*n.width+E];return R>0&&R<=o};if(!p(f,d)||!p(m,x))return!1;if(f===m&&d===x)return!0;let v=l-r,u=h-c,M=v>0?1:v<0?-1:0,T=u>0?1:u<0?-1:0,w=M!==0?Math.abs(1/v):1/0,y=T!==0?Math.abs(1/u):1/0,g=M>0?(f+1-r)/v:M<0?(f-r)/v:1/0,b=T>0?(d+1-c)/u:T<0?(d-c)/u:1/0,S=Math.abs(m-f)+Math.abs(x-d)+2;for(let E=0;E<S;E++){if(f===m&&d===x)return!0;let D=M!==0&&f!==m?g:1/0,R=T!==0&&d!==x?b:1/0;if(D===1/0&&R===1/0)break;if(Math.abs(D-R)<=1e-7){if(!p(f+M,d)||!p(f,d+T)||(f+=M,d+=T,g+=w,b+=y,!p(f,d)))return!1}else if(D<R){if(f+=M,g+=w,!p(f,d))return!1}else if(d+=T,b+=y,!p(f,d))return!1}return f===m&&d===x}function En(n,t,i,e){if(!ba(n,t[0],t[2],i[0],i[2],254))return!1;if(e?.world?.doc.terrain.enabled){let s=e.world,o=e.eyeHeight??1.5,a=s.sampleTerrainHeight(t[0],t[2]),r=s.sampleTerrainHeight(i[0],i[2]),c=Math.max(t[1],a)+o,l=Math.max(i[1],r)+o,h=Math.hypot(i[0]-t[0],i[2]-t[2]);if(h>1e-4){let f=Math.max(.25,Math.min(n.cellSize*.5,1)),d=Math.max(2,Math.ceil(h/f));for(let m=1;m<d;m++){let x=m/d,p=t[0]+(i[0]-t[0])*x,v=t[2]+(i[2]-t[2])*x,u=c+(l-c)*x;if(s.sampleTerrainHeight(p,v)>u+1e-4)return!1}}}return!0}function Xc(n,t,i){if(t.length<=2)return t.map(a=>[a[0],a[1],a[2]]);let e=new Uint8Array(t.length);for(let a=0;a<t.length;a++){let[r,c]=n.worldToCell(t[a][0],t[a][2]);e[a]=n.getCost(r,c)}let s=[[t[0][0],t[0][1],t[0][2]]],o=0;for(;o<t.length-1;){let a=o+1;for(let c=t.length-1;c>o+1;c--){let l=1;for(let d=o;d<=c;d++)e[d]>l&&(l=e[d]);let h=t[o],f=t[c];if(ba(n,h[0],h[2],f[0],f[2],l)&&!(i?.world?.doc.terrain.enabled&&!En(n,h,f,i))){a=c;break}}let r=t[a];s.push([r[0],r[1],r[2]]),o=a}return s}function ga(n,t,i,e={}){let s=n.width,o=n.depth,a=n.costs,[r,c]=n.worldToCell(t[0],t[2]),[l,h]=n.worldToCell(i[0],i[2]);if(!n.isWalkable(r,c)||!n.isWalkable(l,h))return[];if(r===l&&c===h)return Math.hypot(i[0]-t[0],i[1]-t[1],i[2]-t[2])>1e-4?[[t[0],t[1],t[2]],[i[0],i[1],i[2]]]:[[i[0],i[1],i[2]]];let f=e.allowDiagonal??!0,d=f?8:4,m=Math.max(1,Math.floor(e.maxExpansions??s*o)),x=n._getScratch();x.gen=x.gen+1>>>0,x.gen===0&&(x.visitedGen.fill(0),x.gen=1);let p=x.gen,{visitedGen:v,gScore:u,fScore:M,cameFrom:T,closed:w,heap:y,heapPos:g}=x,b=0,S=(Y,O)=>{let at=M[Y],tt=M[O];if(at!==tt)return at<tt;let et=u[Y],ht=u[O];return et!==ht?et>ht:Y<O},E=Y=>{let O=y[Y];for(;Y>0;){let at=Y-1>>1,tt=y[at];if(!S(O,tt))break;y[Y]=tt,g[tt]=Y,Y=at}y[Y]=O,g[O]=Y},D=Y=>{let O=y[Y],at=b>>1;for(;Y<at;){let tt=(Y<<1)+1,et=y[tt],ht=tt+1;if(ht<b&&S(y[ht],et)&&(tt=ht,et=y[ht]),!S(et,O))break;y[Y]=et,g[et]=Y,Y=tt}y[Y]=O,g[O]=Y},R=Y=>{let O=b++;y[O]=Y,g[Y]=O,E(O)},A=()=>{let Y=y[0];if(g[Y]=-1,b--,b>0){let O=y[b];y[0]=O,g[O]=0,D(0)}return Y},C=(Y,O)=>{let at=Y>l?Y-l:l-Y,tt=O>h?O-h:h-O;return f?at>tt?at-tt+Tn*tt:tt-at+Tn*at:at+tt},P=c*s+r,L=h*s+l;v[P]=p,u[P]=0,M[P]=C(r,c),T[P]=-1,w[P]=0,g[P]=-1,R(P);let B=0,_=!1;for(;b>0;){let Y=A();if(Y===L){_=!0;break}if(B>=m)break;w[Y]=1,B++;let O=Y%s,at=(Y-O)/s,tt=u[Y];for(let et=0;et<d;et++){let ht=Vc[et],wt=Hc[et],Rt=O+ht,Ct=at+wt;if(Rt<0||Rt>=s||Ct<0||Ct>=o)continue;let Et=Ct*s+Rt,St=a[Et];if(St===0||et>=4&&(a[at*s+Rt]===0||a[Ct*s+O]===0))continue;if(v[Et]!==p)v[Et]=p,u[Et]=1/0,T[Et]=-1,w[Et]=0,g[Et]=-1;else if(w[Et]===1)continue;let Dt=et>=4?St*Tn:St,gt=tt+Dt;if(gt<u[Et]){T[Et]=Y,u[Et]=gt,M[Et]=gt+C(Rt,Ct);let ft=g[Et];ft===-1?R(Et):E(ft)}}}if(!_)return[];let I=0,U=L;for(;U!==-1;)y[I++]=U,U=T[U];let V=new Array(I),W=n.cellSize,k=n.originX,N=n.originZ,q=t[1],K=i[1]-q,nt=Math.max(1,I-1);for(let Y=0;Y<I;Y++){let O=y[I-1-Y],at=O%s,tt=(O-at)/s,et=q+K*Y/nt;V[Y]=[k+(at+.5)*W,et,N+(tt+.5)*W]}return e.smooth?Xc(n,V):V}function An(n,t,i,e=!1){let s=t>0?t:0,o=i>0?i:0;if(s===0||o===0)return n;let a=Math.exp(-s*o);return n[0]*=a,e&&(n[1]*=a),n[2]*=a,n}function Ps(n,t,i,e,s=.5){if(e<=0||i.length===0)return null;let o=Math.hypot(t[0],t[1]);if(o<1e-8)return null;let a=t[0]/o,r=t[1]/o,c=Math.max(-1,Math.min(1,s)),l=Math.max(1e-4,1-c),h=1/Math.max(1e-4,e),f=null,d=-1/0;for(let m=0;m<i.length;m++){let x=i[m],p=x.weight??1;if(p<=0)continue;let v=x.pos[0]-n[0],u=x.pos[2]-n[2],M=Math.hypot(v,u),T=x.radius&&x.radius>0?x.radius:0,w=Math.max(0,M-T);if(w>e)continue;let y=M>1e-6?(v*a+u*r)/M:1;if(y<c-1e-6)continue;let g=Math.max(0,Math.min(1,(y-c)/l)),b=Math.max(0,Math.min(1,1-w*h)),S=(g*.65+b*.35)*p;(S>d||S===d&&(!f||x.id<f.id))&&(d=S,f=x)}return f}function Oc(n){let t=2166136261;for(let i=0;i<n.length;i++)t^=n.charCodeAt(i),t=Math.imul(t,16777619)>>>0;return t>>>0}var Rs=class{maxEngaged;ringRadius;swingGapSec;flankBias;engaged=new Map;lastSwingSec=-1/0;lastSwingerId=null;constructor(t={}){this.maxEngaged=Math.max(1,Math.floor(t.maxEngaged??2)),this.ringRadius=Math.max(.1,t.ringRadius??3.2),this.swingGapSec=Math.max(0,t.swingGapSec??.65),this.flankBias=Math.max(.1,t.flankBias??.85)}requestSlot(t,i){return this.engaged.has(t)?!0:this.engaged.size<this.maxEngaged?(this.engaged.set(t,i),!0):!1}releaseSlot(t){this.engaged.delete(t)}canSwing(t,i){return this.engaged.has(t)?i-this.lastSwingSec>=this.swingGapSec-1e-6:!1}recordSwing(t,i){this.lastSwingSec=i,this.lastSwingerId=t}computeRingPos(t,i,e,s){let o=e[0]-i[0],a=e[2]-i[2],r=Math.hypot(o,a)>1e-5?Math.atan2(a,o):0,c=r,l=this.engaged.has(t);if(s!==void 0){let h=Math.max(0,Math.floor(s)),f=(h&1)===0?1:-1,d=Math.floor(h/2)+1;c=r+f*d*this.flankBias}else if(l){let h=0;for(let f of this.engaged.keys()){if(f===t)break;h++}if(h>0){let f=(h&1)===1?1:-1,d=Math.ceil(h/2);c=r+f*d*this.flankBias*.5}}else{let h=Oc(t),f=(h&1)===0?1:-1,d=(h>>>1)%3+1;c=r+f*d*this.flankBias}return[i[0]+Math.cos(c)*this.ringRadius,i[1],i[2]+Math.sin(c)*this.ringRadius]}hasSlot(t){return this.engaged.has(t)}get count(){return this.engaged.size}activeIds(){return Array.from(this.engaged.keys())}clear(){this.engaged.clear(),this.lastSwingSec=-1/0,this.lastSwingerId=null}snapshot(){let t=[];for(let[i,e]of this.engaged.entries())t.push({id:i,grantedAt:e});return{engaged:t,lastSwingSec:Number.isFinite(this.lastSwingSec)?this.lastSwingSec:null,lastSwingerId:this.lastSwingerId}}restore(t){this.engaged.clear();for(let i=0;i<t.engaged.length;i++){let e=t.engaged[i];this.engaged.set(e.id,e.grantedAt)}this.lastSwingSec=t.lastSwingSec===null?-1/0:t.lastSwingSec,this.lastSwingerId=t.lastSwingerId}},Cs=class{amp=0;decay;defaultDecay;snapPx;epsilon;time=0;constructor(t={}){this.defaultDecay=Math.max(.01,t.decay??14),this.decay=this.defaultDecay,this.snapPx=Math.max(0,t.snapPx??0),this.epsilon=Math.max(1e-6,t.epsilon??.001)}get amplitude(){return this.amp}trigger(t,i){let e=Math.max(0,t),s=this.amp<=this.epsilon;(e>=this.amp||s)&&(this.amp=Math.max(this.amp,e),i!==void 0?this.decay=Math.max(.01,i):s&&(this.decay=this.defaultDecay))}step(t,i){let e=Math.max(0,t);if(this.time+=e,this.amp<=this.epsilon)return this.amp=0,i?(i[0]=0,i[1]=0,i):[0,0];let s=this.time,o=(Math.sin(s*53.7)+.5*Math.sin(s*89.3))/1.5,a=(Math.cos(s*61.1)+.5*Math.sin(s*97.7))/1.5,r=o*this.amp,c=a*this.amp;return this.snapPx>0&&(r=Math.round(r/this.snapPx)*this.snapPx,c=Math.round(c/this.snapPx)*this.snapPx),r===0&&(r=0),c===0&&(c=0),this.amp*=Math.exp(-this.decay*e),this.amp<this.epsilon&&(this.amp=0),i?(i[0]=r,i[1]=c,i):[r,c]}reset(){this.amp=0,this.time=0,this.decay=this.defaultDecay}};var Dn=class{world;loop;rng;events;scenes;prefabs;physics;tweens;input;audio;ui;renderer;viewport;plugins=[];unbindRendererWorld=null;rafId=null;lastRafMs=0;running=!1;scratchView=new Float32Array(16);scratchProj=new Float32Array(16);scratchVp=new Float32Array(16);constructor(t={}){let i=t.seed??t.world?.seed??7,e=!!t.headless||!t.canvas;if(this.world=new ps({seed:i,...t.world}),this.loop=new ws(t.loop),this.rng=la(i),this.events=new Ni,this.scenes=new Ss(this.world,this.events),this.prefabs=new Ts,this.physics=new Es(t.physics),this.tweens=new As,this.input=new xs({headless:e,target:t.canvas??void 0,...t.input}),this.audio=new bs({headless:e,rng:()=>this.rng.fx.next(),...t.audio}),this.ui=new gs(e?null:t.uiCanvas??null,{locale:t.locale}),!e&&t.canvas)if(this.renderer=new ri(t.canvas,t.renderer),this.unbindRendererWorld=this.renderer.bindWorld(this.world),t.container){this.viewport=ta(t.container,t.canvas,{...t.viewport,onResize:o=>{this.ui.resize(o.logicalWidth,o.logicalHeight,o.dpr),t.viewport?.onResize?.(o)}});let s=this.viewport.getState();this.ui.resize(s.logicalWidth,s.logicalHeight,s.dpr)}else this.viewport=null,this.ui.resize(t.canvas.clientWidth||t.canvas.width||640,t.canvas.clientHeight||t.canvas.height||360,1);else this.renderer=null,this.viewport=null}use(t){let i=this.plugins.findIndex(e=>e.id===t.id);return i>=0?(this.plugins[i].dispose?.(this),this.plugins[i]=t):this.plugins.push(t),t.install?.(this),this}freezeSim(t){this.loop.freezeSim(t)}stepFixed(t,i){if(this.loop.consumeHitStopTick()){this.input.step(t,{decayBuffers:!1}),this.ui.handleMenuInput(this.input);for(let s of this.plugins)s.runDuringHitStop&&s.onBeforeStep?.(t,i,this),s.onHitStopStep?.(t,i,this);this.tweens.step(t,"ui"),this.tweens.step(t,"camera"),this.ui.stepFloatingTexts(t);for(let s of this.plugins)s.runDuringHitStop&&s.onAfterStep?.(t,i,this);return}this.input.step(t);let e=this.ui.handleMenuInput(this.input);for(let s of this.plugins)s.onBeforeStep?.(t,i,this);if(!e){this.tweens.step(t,"sim"),this.scenes.step(t,i),this.physics.step(t,this.world),this.world.stepClock(t);let s=Math.max(0,i-this.loop.frozenTicks);this.world.doc.tick=s,this.world.doc.time=s*this.loop.fixedDt}this.tweens.step(t,"ui"),this.tweens.step(t,"camera"),this.ui.stepFloatingTexts(t);for(let s of this.plugins)s.onAfterStep?.(t,i,this)}stepTicks(t=1){for(let i=0;i<t;i++)this.loop.stepOnce((e,s)=>this.stepFixed(e,s))}renderFrame(t=this.loop.alpha){if(this.scenes.render(t),this.renderer&&this.renderer.isReady&&this.renderer.render(this.world),this.ui.canvas){let i=this.viewport?.getState(),e=i?.logicalWidth??(this.renderer?.canvas.clientWidth||640),s=i?.logicalHeight??(this.renderer?.canvas.clientHeight||360),o=Pi(this.world.doc.camera,e/Math.max(s,1),this.scratchView,this.scratchProj,this.scratchVp);this.ui.beginFrame(),this.ui.drawFloatingTexts(o)}for(let i of this.plugins)i.onRender?.(t,this);this.ui.canvas&&this.ui.drawActiveMenu()}start(){if(this.running||typeof requestAnimationFrame>"u")return;this.running=!0,this.lastRafMs=performance.now();let t=i=>{if(!this.running)return;let e=Math.max(0,(i-this.lastRafMs)/1e3);this.lastRafMs=i;let{alpha:s}=this.loop.advance(e,(o,a)=>this.stepFixed(o,a));this.loop.paused&&(this.tweens.step(Math.min(e,.05),"ui"),this.tweens.step(Math.min(e,.05),"camera")),this.renderFrame(s),this.rafId=requestAnimationFrame(t)};this.rafId=requestAnimationFrame(t)}stop(){this.running=!1,this.rafId!==null&&typeof cancelAnimationFrame<"u"&&(cancelAnimationFrame(this.rafId),this.rafId=null)}snapshotBinary(t){return ha(this.world,{tick:this.loop.tick,rngState:this.rng.sim.getState(),customState:t})}restoreBinary(t){let i=ua(this.world,t);return this.loop.reset(i.tick),this.rng.sim.setState(i.rngState),i.customState}checksum(){return da(this.world,this.loop.tick,this.rng.sim.getState())}dispose(){this.stop(),this.scenes.clear();for(let t=this.plugins.length-1;t>=0;t--)this.plugins[t].dispose?.(this);this.plugins.length=0,this.tweens.clear(),this.events.clear(),this.input.dispose(),this.audio.dispose(),this.viewport?.dispose(),this.unbindRendererWorld?.(),this.renderer?.dispose()}};function Ma(n){return new Dn(n)}function bt(n,t,i,e=17){let s=(n|0)*374761393+(t|0)*668265263+(i|0)*2147483647+(e|0)*1597334677|0;return s=Math.imul(s^s>>>13,1274126177),(s^s>>>16)>>>0&255}function st(n,t){return[Math.max(0,Math.min(255,Math.round(n[0]+t))),Math.max(0,Math.min(255,Math.round(n[1]+t))),Math.max(0,Math.min(255,Math.round(n[2]+t)))]}function te(n,t,i){let e=Z(i,0,1);return[Math.round(n[0]+(t[0]-n[0])*e),Math.round(n[1]+(t[1]-n[1])*e),Math.round(n[2]+(t[2]-n[2])*e)]}var Vi={miniatureDaylight:{plaster:[224,219,206],plasterShade:[194,189,176],creamWall:[212,209,200],creamShade:[186,182,173],tanTile:[161,145,126],tanTileDark:[138,123,106],tanTileHi:[181,166,147],concHi:[198,202,208],concMid:[173,178,186],concDark:[134,140,150],concBase:[106,112,122],slateWall:[128,139,154],slateWallHi:[148,158,172],slateWallDark:[102,112,126],cedarDark:[102,78,60],cedarMid:[134,104,78],roofBlue:[66,95,136],roofBlueHi:[88,118,158],roofBlueDark:[48,72,108],roofTerra:[142,86,72],roofTerraHi:[164,104,88],roofTerraDark:[112,66,54],roofTar:[122,127,136],roofTarDark:[96,101,110],glassDark:[56,68,86],glassMid:[76,94,116],glassSpec:[130,156,182],glassFrame:[52,58,68],winWarmInt:[236,214,156],winCoolInt:[198,224,232],steelHi:[186,194,204],steelMid:[124,132,144],steelDark:[66,72,84],ink:[36,40,48],ironBlack:[42,46,54],postRed:[186,62,56],awningTeal:[62,122,126],signYellow:[222,188,78],leafDeep:[58,94,44],leafShade:[78,120,56],leafMid:[102,148,69],leafSun:[128,174,84],leafTip:[154,196,102],barkDark:[84,66,52],barkMid:[108,86,68]},hd2dFeudal:{pampasDeep:[116,96,58],pampasGold:[182,152,88],pampasPlume:[224,206,156],pampasTip:[242,232,198],meadowDark:[44,58,42],meadowMid:[68,86,54],meadowOlive:[98,108,64],earthDark:[62,48,38],earthPath:[112,92,72],toriiVermilion:[198,56,42],toriiHi:[224,78,56],toriiDark:[142,36,28],lacquerBlack:[34,32,38],goldLeaf:[226,184,78],shideWhite:[236,232,222],timberDark:[56,42,34],timberMid:[88,66,50],timberWeathered:[118,96,76],kawaraDark:[46,50,62],kawaraMid:[68,74,88],kawaraHi:[96,104,120],thatchDark:[114,96,66],thatchLight:[158,136,94],shojiPaper:[232,222,196],shojiGlow:[248,198,108],mapleDeep:[108,28,30],mapleCrimson:[176,44,40],mapleScarlet:[214,74,48],mapleAmber:[218,128,46],mapleGold:[238,178,68],pineDeep:[30,52,44],pineMid:[46,76,58],pineTip:[68,102,74],stoneDark:[78,80,84],stoneMid:[116,118,116],stoneLight:[158,158,150],stoneMoss:[86,108,70],lanternGlow:[252,206,112],lanternCore:[255,240,188],duskWater:[44,58,78],inkOutline:[28,26,34]},cyberHarbor:{asphaltWet:[32,36,46],asphaltSheen:[52,62,78],asphaltLine:[152,146,122],slateWet:[48,56,72],slateDark:[36,42,54],steelDark:[44,50,62],steelMid:[74,84,100],steelHi:[118,132,152],concreteDamp:[82,90,102],hullRust:[118,62,48],containerNavy:[42,66,98],containerTeal:[38,94,98],containerCrimson:[134,44,54],neonCyan:[54,236,248],neonCyanSoft:[118,224,238],neonMagenta:[242,68,188],neonPink:[248,118,196],neonAmber:[252,176,54],neonOrange:[246,112,48],neonLime:[122,238,92],holoWhite:[228,246,254],glassTint:[34,48,68],glassReflect:[82,126,156],harborDeep:[18,28,44],harborMid:[28,48,72],harborFoam:[94,146,168],hazardYellow:[224,182,52],inkShadow:[18,20,28]},mediterraneanCoast:{whitewash:[240,236,226],limestoneHi:[228,218,198],limestone:[204,192,168],limestoneWarm:[186,168,140],limestoneShade:[152,140,122],stoneCobble:[132,126,116],terracottaHi:[196,108,74],terracotta:[168,84,56],terracottaDark:[128,60,42],ochrePlaster:[212,162,96],shutterBlue:[64,118,168],shutterTeal:[62,134,136],timberSun:[148,108,72],timberDark:[96,68,46],ironRailing:[46,52,60],oliveDeep:[62,78,46],oliveMid:[92,112,68],oliveSilver:[132,148,108],oliveSun:[158,172,124],cypressDark:[38,66,48],cypressMid:[54,88,60],bougainvillea:[198,54,116],lemonYellow:[236,204,74],barkWarm:[112,92,72],azureDeep:[26,92,152],azureMid:[44,134,192],azureShallow:[78,176,206],seaFoam:[224,240,244],sandWarm:[218,198,156],sandWet:[176,154,116],inkSlate:[42,48,58]}};function wa(n,t){if(!t||Object.keys(t).length===0)return;let i={...t};t.blink&&(i.blink=t.blink.map(e=>({color:[e.color[0],e.color[1],e.color[2]],period:e.period,...e.phase!==void 0?{phase:e.phase}:{}}))),Array.isArray(t.solid)&&(i.solid=[t.solid[0],t.solid[1]]),n.meta=i}function Gc(n){return n.meta}function Fs(n){return Array.isArray(n)}function qc(n){return typeof n=="boolean"?n?255:0:typeof n=="number"&&n>0?Z(Math.round(n),0,255):0}function Yc(n){return typeof n=="number"?Z(Math.round(n),0,255):no[n]}function Zc(n){if(Array.isArray(n))return[n[0],n[1],n[2],n[3]];let t=n;return[t.x0,t.y0,t.x1,t.y1]}function $c(n){if(n<=0)return[];let t=Math.ceil(n),i=n*n+1e-6,e=[];for(let s=-t;s<=t;s++)for(let o=-t;o<=t;o++){let a=o*o+s*s;a>0&&a<=i&&e.push([o,s])}return e.sort((s,o)=>s[0]*s[0]+s[1]*s[1]-(o[0]*o[0]+o[1]*o[1])),e}var Zt=class{w;l;h;voxelScale;rgba;emis;mat=null;socketsMap={};metadata=void 0;constructor(t,i,e,s=1){let o=Math.floor(t),a=Math.floor(i),r=Math.floor(e);if(o<1||a<1||r<1||o*a*r>512*512*256)throw new RangeError(`Invalid VoxelCanvas dimensions [${t}, ${i}, ${e}]`);this.w=o,this.l=a,this.h=r,this.voxelScale=s>0?s:1;let c=o*a*r;this.rgba=new Uint8Array(c*4),this.emis=new Uint8Array(c)}inBounds(t,i,e){let s=Math.round(t),o=Math.round(i),a=Math.round(e);return s>=0&&s<this.w&&o>=0&&o<this.l&&a>=0&&a<this.h}set(t,i,e,s,o=0,a){let r=Math.round(t),c=Math.round(i),l=Math.round(e);if(r<0||r>=this.w||c<0||c>=this.l||l<0||l>=this.h)return this;let h=l*this.l*this.w+c*this.w+r,f=h*4;return this.rgba[f]=Z(Math.round(s[0]),0,255),this.rgba[f+1]=Z(Math.round(s[1]),0,255),this.rgba[f+2]=Z(Math.round(s[2]),0,255),this.rgba[f+3]=255,this.emis[h]=qc(o),a!==void 0&&(this.mat||(this.mat=new Uint8Array(this.w*this.l*this.h)),this.mat[h]=Yc(a)),this}put(t,i,e,s,o=0,a){return this.set(t,i,e,s,o,a)}clear(t,i,e){let s=Math.round(t),o=Math.round(i),a=Math.round(e);if(s<0||s>=this.w||o<0||o>=this.l||a<0||a>=this.h)return this;let r=a*this.l*this.w+o*this.w+s;return this.rgba[r*4+3]=0,this.emis[r]=0,this.mat&&(this.mat[r]=0),this}get(t,i,e){let s=Math.round(t),o=Math.round(i),a=Math.round(e);if(s<0||s>=this.w||o<0||o>=this.l||a<0||a>=this.h)return null;let r=(a*this.l*this.w+o*this.w+s)*4;return this.rgba[r+3]<128?null:[this.rgba[r],this.rgba[r+1],this.rgba[r+2]]}has(t,i,e){let s=Math.round(t),o=Math.round(i),a=Math.round(e);return s<0||s>=this.w||o<0||o>=this.l||a<0||a>=this.h?!1:this.rgba[(a*this.l*this.w+o*this.w+s)*4+3]>=128}getEmissive(t,i,e){let s=Math.round(t),o=Math.round(i),a=Math.round(e);if(s<0||s>=this.w||o<0||o>=this.l||a<0||a>=this.h)return 0;let r=a*this.l*this.w+o*this.w+s;return this.rgba[r*4+3]>=128?this.emis[r]:0}paintResult(t,i,e,s,o=0){s&&(Fs(s)?this.set(t,i,e,s,o):this.set(t,i,e,s.color,s.emissive??o,s.material))}box(t,i,e,s,o,a,r,c=0,l=0,h=11){let f=Math.max(0,Math.round(Math.min(t,s))),d=Math.min(this.w-1,Math.round(Math.max(t,s))),m=Math.max(0,Math.round(Math.min(i,o))),x=Math.min(this.l-1,Math.round(Math.max(i,o))),p=Math.max(0,Math.round(Math.min(e,a))),v=Math.min(this.h-1,Math.round(Math.max(e,a))),u=typeof r=="function";for(let M=p;M<=v;M++)for(let T=m;T<=x;T++)for(let w=f;w<=d;w++)if(u){let y=r(w,T,M);if(!y)continue;if(Fs(y)){let g=l>0?st(y,(bt(w,T,M,h)/255-.5)*2*l):y;this.set(w,T,M,g,c)}else{let g=l>0?st(y.color,(bt(w,T,M,h)/255-.5)*2*l):y.color;this.set(w,T,M,g,y.emissive??c,y.material)}}else{let y=l>0?st(r,(bt(w,T,M,h)/255-.5)*2*l):r;this.set(w,T,M,y,c)}return this}clearBox(t,i,e,s,o,a){let r=Math.max(0,Math.round(Math.min(t,s))),c=Math.min(this.w-1,Math.round(Math.max(t,s))),l=Math.max(0,Math.round(Math.min(i,o))),h=Math.min(this.l-1,Math.round(Math.max(i,o))),f=Math.max(0,Math.round(Math.min(e,a))),d=Math.min(this.h-1,Math.round(Math.max(e,a)));for(let m=f;m<=d;m++)for(let x=l;x<=h;x++)for(let p=r;p<=c;p++)this.clear(p,x,m);return this}cylinder(t,i,e,s,o,a,r){let c=typeof r=="object"&&r!==null?r:{emissive:r??0},l=c.rTop??o,h=c.emissive??0,f=c.noiseAmp??0,d=c.seed??19,m=c.hollow??0,x=Math.max(0,Math.round(Math.min(e,s))),p=Math.min(this.h-1,Math.round(Math.max(e,s))),v=Math.max(1,p-x),u=typeof a=="function";for(let M=x;M<=p;M++){let T=p>x?(M-x)/v:0,w=Math.max(0,o+(l-o)*T),y=w*w,g=m>0?Math.max(0,w-m):-1,b=g>=0?g*g:-1,S=Math.max(0,Math.floor(t-w)),E=Math.min(this.w-1,Math.ceil(t+w)),D=Math.max(0,Math.floor(i-w)),R=Math.min(this.l-1,Math.ceil(i+w));for(let A=D;A<=R;A++){let C=A-i;for(let P=S;P<=E;P++){let L=P-t,B=L*L+C*C;if(B>y||b>=0&&B<b)continue;let _=u?a(P,A,M):a;if(_)if(Fs(_)){let I=f>0?st(_,(bt(P,A,M,d)/255-.5)*2*f):_;this.set(P,A,M,I,h)}else{let I=f>0?st(_.color,(bt(P,A,M,d)/255-.5)*2*f):_.color;this.set(P,A,M,I,_.emissive??h,_.material)}}}}return this}ellipsoid(t,i,e,s,o,a,r,c){let l=typeof c=="object"&&c!==null?c:{emissive:c??0},h=l.emissive??0,f=l.noiseAmp??0,d=l.seed??29,m=Math.max(.25,s),x=Math.max(.25,o),p=Math.max(.25,a),v=Math.max(0,Math.floor(t-m)),u=Math.min(this.w-1,Math.ceil(t+m)),M=Math.max(0,Math.floor(i-x)),T=Math.min(this.l-1,Math.ceil(i+x)),w=Math.max(0,Math.floor(e-p)),y=Math.min(this.h-1,Math.ceil(e+p)),g=typeof r=="function";for(let b=w;b<=y;b++){let S=(b-e)/p,E=S*S;for(let D=M;D<=T;D++){let R=(D-i)/x,A=R*R;for(let C=v;C<=u;C++){let P=(C-t)/m;if(P*P+A+E>1)continue;let L=g?r(C,D,b):r;if(L)if(Fs(L)){let B=f>0?st(L,(bt(C,D,b,d)/255-.5)*2*f):L;this.set(C,D,b,B,h)}else{let B=f>0?st(L.color,(bt(C,D,b,d)/255-.5)*2*f):L.color;this.set(C,D,b,B,L.emissive??h,L.material)}}}}return this}chamferRect(t,i,e,s,o,a,r,c=0){let l=Math.round(t);if(l<0||l>=this.h)return this;let h=Math.round(Math.min(i,s)),f=Math.round(Math.max(i,s)),d=Math.round(Math.min(e,o)),m=Math.round(Math.max(e,o)),x=Math.max(0,a),p=Math.max(0,h),v=Math.min(this.w-1,f),u=Math.max(0,d),M=Math.min(this.l-1,m),T=typeof r=="function";for(let w=u;w<=M;w++){let y=Math.min(w-d,m-w);for(let g=p;g<=v;g++){if(Math.min(g-h,f-g)+y<x)continue;let S=T?r(g,w):r;this.paintResult(g,w,l,S,c)}}return this}disc(t,i,e,s,o,a=0){let r=Math.round(t);if(r<0||r>=this.h||s<0)return this;let c=Math.max(0,Math.floor(i-s)),l=Math.min(this.w-1,Math.ceil(i+s)),h=Math.max(0,Math.floor(e-s)),f=Math.min(this.l-1,Math.ceil(e+s)),d=s*s,m=s>1e-6?1/s:0,x=typeof o=="function";for(let p=h;p<=f;p++){let v=p-e;for(let u=c;u<=l;u++){let M=u-i,T=M*M+v*v;if(T>d)continue;let w=x?o(u,p,Math.sqrt(T)*m):o;this.paintResult(u,p,r,w,a)}}return this}pitchedRoof(t,i,e,s,o,a,r,c={}){let l=c.axis??"y",h=c.style??"gable",f=Math.max(0,Math.round(c.overhang??0)),d=c.corrugation??10,m=c.noiseAmp??6,x=c.seed??37,p=Math.max(1,Math.round(a)),v=Math.round(Math.min(t,e))-f,u=Math.round(Math.max(t,e))+f,M=Math.round(Math.min(i,s))-f,T=Math.round(Math.max(i,s))+f,w=(v+u)*.5,y=(M+T)*.5,g=Math.max(.5,(u-v)*.5),b=Math.max(.5,(T-M)*.5),S=Math.round(o);for(let E=0;E<p;E++){let D=S+E;if(D<0||D>=this.h)continue;let R=p>1?E/(p-1):1,A=g,C=b;if(l==="y"){if(A=Math.max(.5,g*(1-R)),h==="hip"){let U=Math.min(1,g/b);C=Math.max(.5,b*(1-R*U))}}else if(C=Math.max(.5,b*(1-R)),h==="hip"){let U=Math.min(1,b/g);A=Math.max(.5,g*(1-R*U))}let P=Math.max(0,Math.round(w-A)),L=Math.min(this.w-1,Math.round(w+A)),B=Math.max(0,Math.round(y-C)),_=Math.min(this.l-1,Math.round(y+C)),I=E===p-1;for(let U=B;U<=_;U++)for(let V=P;V<=L;V++){let W=V===P||V===L,k=U===B||U===_,N=l==="y"?W:k,q=h==="gable"&&(l==="y"?k:W),K=r,nt=(bt(V,U,D,x)/255-.5)*2*m;if(I&&c.ridgeCol)K=c.ridgeCol;else if(E===0&&(W||k)&&c.trimCol)K=c.trimCol;else if(q&&!N&&!I&&c.gableCol)K=c.gableCol;else{let Y=l==="y"?U:V;d>0&&(nt+=((Y&1)===0?.5:-.5)*d,(E&1)===0&&(nt-=d*.35))}this.set(V,U,D,st(K,nt))}}return this}texturedShell(t,i,e,s,o,a,r,c={}){let l=Math.round(Math.min(t,s)),h=Math.round(Math.max(t,s)),f=Math.round(Math.min(i,o)),d=Math.round(Math.max(i,o)),m=Math.round(Math.min(e,a)),x=Math.round(Math.max(e,a)),p=c.thick??3,v=c.courseZ??3,u=c.panelStep??0,M=c.noise??10,T=c.seed??23;for(let w=m;w<=x;w++)for(let y=f;y<=d;y++)for(let g=l;g<=h;g++){let b=g===l||g===h||y===f||y===d;if(!(g<l+p||g>h-p||y<f+p||y>d-p||w===m||w===x))continue;let E=(g<=l+1||g>=h-1)&&(y<=f+1||y>=d-1);if(c.cornerCol&&E&&b){this.set(g,y,w,st(c.cornerCol,(bt(g,y,w,T+5)/255-.5)*10));continue}let D=(bt(g,y,w,T)/255-.5)*2*M;b?(v>0&&(w-m)%v===0&&(D-=7),u>0&&(g===l||g===h?y-f:g-l)%u===0&&(D-=8),w<m+4&&(D-=(4-(w-m))*3.5)):D-=16,this.set(g,y,w,st(r,D))}return this}recessedWindow(t){let i=Vi.miniatureDaylight,{face:e,wallCoord:s,uCenter:o,zBot:a,halfW:r,height:c,frame:l=i.glassFrame,sill:h=i.concHi,depth:f=2,lit:d=!1,warm:m=!0,mullionV:x=!0,mullionH:p=!1,glassDark:v=i.glassDark,glassMid:u=i.glassMid,glassSpec:M=i.glassSpec,litColor:T,litEmissive:w=65}=t,y=e==="+y"||e==="+x"?-1:1,g=e==="+y"||e==="-y",b=(A,C,P,L,B=0)=>{g?this.set(A,s+C,P,L,B):this.set(s+C,A,P,L,B)},S=(A,C,P)=>{g?this.clear(A,s+C,P):this.clear(s+C,A,P)},E=Math.round(o-r),D=Math.round(o+r),R=a+c;for(let A=a;A<=R;A++)for(let C=E;C<=D;C++)if(C===E||C===D||A===a||A===R)b(C,0,A,l),b(C,y,A,st(l,-10));else{for(let _=0;_<f;_++)S(C,y*_,A);let L=x&&Math.abs(C-Math.round(o))===0,B=p&&A===Math.round(a+c*.48);if(L||B)b(C,y*(f-1),A,l);else if(d){let _=(A-a)/Math.max(1,c),I=T??(m?i.winWarmInt:i.winCoolInt);b(C,y*f,A,st(I,(_-.5)*18),w)}else{let _=C-E+(R-A),U=_===2||_===3||A===R-1&&C-E<=2?M:A>a+c*.55?u:v;b(C,y*f,A,st(U,(bt(C,A,s,71)/255-.5)*8))}}for(let A=E-1;A<=D+1;A++)b(A,-y,a,h);return this}rooftopHvac(t,i,e,s=7,o=5,a=5,r={}){let c=Vi.miniatureDaylight,l=r.bodyHi??c.concHi,h=r.bodyMid??c.concMid,f=r.louverDark??c.ironBlack,d=r.louverMid??c.steelDark,m=r.pipeCol??c.steelMid,x=r.seed??41;this.box(t,i,e,t+s-1,i+o-1,e+a-1,l,0,6,x),s>=3&&o>=3&&this.box(t+1,i+1,e+a-1,t+s-2,i+o-2,e+a-1,h);let p=t+1,v=t+Math.max(2,Math.floor(s*.55));for(let u=e+1;u<=e+a-2;u++)for(let M=p;M<=v;M++)this.set(M,i+o-1,u,(u-e)%2===0?f:d);return this.box(t+s,i+1,e,t+s+1,i+2,e+1,m),this}stippledFoliageBlob(t,i,e,s,o,a,r=53){let c=typeof r=="number"?{seed:r}:r,l=c.seed??53,h=Vi.miniatureDaylight,f=c.palette&&c.palette.length>0?c.palette:[h.leafDeep,h.leafShade,h.leafMid,h.leafSun,h.leafTip],d=c.noiseAmp??12,m=c.bump??1,x=Math.max(0,Math.floor(t-s-1)),p=Math.min(this.w-1,Math.ceil(t+s+1)),v=Math.max(0,Math.floor(i-o-1)),u=Math.min(this.l-1,Math.ceil(i+o+1)),M=Math.max(0,Math.floor(e-a-1)),T=Math.min(this.h-1,Math.ceil(e+a+1)),w=1/Math.max(.5,s),y=1/Math.max(.5,o),g=1/Math.max(.5,a);for(let b=M;b<=T;b++){let S=(b-e)*g;for(let E=v;E<=u;E++){let D=(E-i)*y;for(let R=x;R<=p;R++){let A=(R-t)*w,C=A*A+D*D+S*S,P=Math.atan2(D,A),L=m*(.16*Math.sin(P*5+l)+.11*Math.cos(S*4.5-P*3+l*.7)),B=bt(R,E,b,l),_=1+L+(B/255-.5)*.24;if(C>_*_)continue;let I=S*.58+A*.28-D*.22+(B/255-.5)*.42,U=Z((I+.75)/1.5,0,1),V=Math.min(f.length-1,Math.floor(U*f.length)),W=f[V];this.set(R,E,b,st(W,(bt(R,E,b,l+19)/255-.5)*d))}}}return this}partSlice(t,i,e,s,o,a=2){let r=Math.round(t);if(r<0||r>=this.h)return this;let[c,l,h,f]=Zc(i),d=Math.max(0,Math.floor(Math.min(c,h))),m=Math.min(this.w-1,Math.ceil(Math.max(c,h))),x=Math.max(0,Math.floor(Math.min(l,f))),p=Math.min(this.l-1,Math.ceil(Math.max(l,f)));if(m<d||p<x)return this;let v=m-d+1,u=p-x+1,M=new Uint8Array(v*u);for(let b=0;b<u;b++){let S=x+b,E=b*v;for(let D=0;D<v;D++)e(d+D,S)&&(M[E+D]=1)}let T=$c(a),w=T.length>0,y=typeof s=="function",g=typeof o=="function";for(let b=0;b<u;b++){let S=x+b,E=b*v;for(let D=0;D<v;D++){if(!M[E+D])continue;let R=!1;if(w)for(let P=0;P<T.length;P++){let L=D+T[P][0],B=b+T[P][1];if(L<0||L>=v||B<0||B>=u||!M[B*v+L]){R=!0;break}}let A=d+D,C=R?g?o(A,S):o:y?s(A,S):s;this.paintResult(A,S,r,C)}}return this}blockSlice(t,i,e,s,o,a,r){let c=Math.round(t);if(c<0||c>=this.h)return this;let l=Math.round(Math.min(i,s)),h=Math.round(Math.max(i,s)),f=Math.round(Math.min(e,o)),d=Math.round(Math.max(e,o)),m=h-l+1,x=d-f+1;if(m<1||x<1)return this;let p=typeof a=="function",v=(u,M,T,w,y)=>p?a(u,M,T,w,y):a;for(let u=0;u<m;u++){let M=l+u,T=v(0,u,m,M,f);this.paintResult(M,f,c,T),x>=2&&u>=1&&u<=m-2&&this.paintResult(M,f+1,c,T)}for(let u=0;u<x;u++){let M=f+u,T=v(1,u,x,h,M);this.paintResult(h,M,c,T),m>=2&&u>=1&&u<=x-2&&this.paintResult(h-1,M,c,T)}if(x>=2)for(let u=0;u<m;u++){let M=l+u,T=v(2,u,m,M,d);this.paintResult(M,d,c,T),x>=3&&u>=1&&u<=m-2&&this.paintResult(M,d-1,c,T)}if(m>=2)for(let u=0;u<x;u++){let M=f+u,T=v(3,u,x,l,M);this.paintResult(l,M,c,T),m>=3&&u>=1&&u<=x-2&&this.paintResult(l+1,M,c,T)}if(r!==void 0){let u=typeof r=="function",M=Math.max(0,l),T=Math.min(this.w-1,h),w=Math.max(0,f),y=Math.min(this.l-1,d);for(let g=w;g<=y;g++)if(g<=f+1||g>=d-1)for(let S=M;S<=T;S++){if(!(S<=l+1||S>=h-1))continue;let D=u?r(S,g):r;this.paintResult(S,g,c,D)}}return this}socket(t,i,e){return this.socketsMap[t]=e?{pos:[i[0],i[1],i[2]],dir:[e[0],e[1],e[2]]}:{pos:[i[0],i[1],i[2]]},this}meta(t){return this.metadata={...this.metadata??{},...t},this}build(t,i={}){let e={};for(let[a,r]of Object.entries(this.socketsMap))e[a]={pos:[r.pos[0],r.pos[1],r.pos[2]],...r.dir?{dir:[r.dir[0],r.dir[1],r.dir[2]]}:{},...r.rot?{rot:[r.rot[0],r.rot[1],r.rot[2],r.rot[3]]}:{}};if(i.sockets)for(let[a,r]of Object.entries(i.sockets))e[a]={pos:[r.pos[0],r.pos[1],r.pos[2]],...r.dir?{dir:[r.dir[0],r.dir[1],r.dir[2]]}:{},...r.rot?{rot:[r.rot[0],r.rot[1],r.rot[2],r.rot[3]]}:{}};let s=i.autoEmissive===!0,o=en({id:t,name:i.name??t,w:this.w,l:this.l,h:this.h,voxelScale:i.voxelScale??this.voxelScale,pivot:i.pivot??[this.w*.5,this.l*.5,0],rgba:this.rgba,computeSdf:i.computeSdf??!1,skipEdgeDilation:i.skipEdgeDilation,autoEmissive:s,explicitEmissive:s?void 0:this.emis,explicitMaterial:this.mat??void 0,sockets:e,provenance:{kind:"blueprint",source:`voxel-canvas:${t}`}});if(s)for(let a=0;a<this.emis.length;a++)this.emis[a]>o.emisU8[a]&&(o.emisU8[a]=this.emis[a]);return wa(o,this.metadata),o}};function jc(n,t){let i=t*4;return n[i+3]<128?0:16777216|n[i]<<16|n[i+1]<<8|n[i+2]}function Ls(n,t,i,e){let s=t*4,o=e*4;n.rgba[s+3]>=128?(i.rgba[o]=n.rgba[s],i.rgba[o+1]=n.rgba[s+1],i.rgba[o+2]=n.rgba[s+2],i.rgba[o+3]=255,i.emis[e]=n.emis[t],i.mat&&n.mat&&(i.mat[e]=n.mat[t])):(i.rgba[o]=0,i.rgba[o+1]=0,i.rgba[o+2]=0,i.rgba[o+3]=0,i.emis[e]=0,i.mat&&(i.mat[e]=0))}function Kc(n){let t=n.w,i=n.l,e=t*2,s=i*2,o={w:e,l:s,rgba:new Uint8Array(e*s*4),emis:new Uint8Array(e*s),mat:n.mat?new Uint8Array(e*s):null},a=new Int32Array(t*i);for(let r=0;r<t*i;r++)a[r]=jc(n.rgba,r);for(let r=0;r<i;r++){let c=r>0?r-1:0,l=r+1<i?r+1:i-1,h=r*t,f=c*t,d=l*t,m=r*2*e,x=(r*2+1)*e;for(let p=0;p<t;p++){let v=p>0?p-1:0,u=p+1<t?p+1:t-1,M=h+p,T=f+p,w=h+u,y=h+v,g=d+p,b=a[T],S=a[w],E=a[y],D=a[g],R=M,A=M,C=M,P=M;E!==S&&b!==D&&(E===b&&(R=T),b===S&&(A=w),D===E&&(C=y),S===D&&(P=g));let L=p*2;Ls(n,R,o,m+L),Ls(n,A,o,m+L+1),Ls(n,C,o,x+L),Ls(n,P,o,x+L+1)}}return o}function Qc(n,t){let{w:i,l:e}=n,s=i*e,o=new Uint8Array(s*4),a=new Uint8Array(s),r=n.materialU8?new Uint8Array(s):null,c=t*s;for(let l=0;l<s;l++){let h=c+l,f=h*4;if(n.rgba[f+3]>=128){let d=l*4;o[d]=n.rgba[f],o[d+1]=n.rgba[f+1],o[d+2]=n.rgba[f+2],o[d+3]=255,a[l]=n.emisU8[h],r&&n.materialU8&&(r[l]=n.materialU8[h])}}return{w:i,l:e,rgba:o,emis:a,mat:r}}function Jc(n){if(n.hasExactSdf)return!0;let t=n.sdfF32;if(t.length===0)return!1;for(let i=0;i<t.length;i++){let e=t[i];if(e!==.5&&e!==-.5)return!0}return!1}function Sa(n,t,i={}){if(!Number.isFinite(t)||t<=0)throw new RangeError(`Invalid Scale2x factor: ${t}`);let e=Math.max(1,Math.round(n.w*t)),s=Math.max(1,Math.round(n.l*t)),o=Math.max(1,Math.round(n.h*t));if(e*s*o>512*512*256)throw new RangeError(`Scaled volume [${e}, ${s}, ${o}] exceeds maximum allowed voxel budget`);let a=0,r=n.w,c=n.l;for(;r<e||c<s;)r*=2,c*=2,a++;let l=e*s,h=l*o,f=new Uint8Array(h*4),d=new Uint8Array(h),m=n.materialU8?new Uint8Array(h):void 0,x=new Int32Array(e);for(let g=0;g<e;g++)x[g]=Math.min(r-1,Math.floor((g+.5)*r/e));let p=new Int32Array(s);for(let g=0;g<s;g++)p[g]=Math.min(c-1,Math.floor((g+.5)*c/s));let v=-1,u=null;for(let g=0;g<o;g++){let b=Math.min(n.h-1,Math.floor((g+.5)*n.h/o));if(b!==v||!u){let D=Qc(n,b);for(let R=0;R<a;R++)D=Kc(D);u=D,v=b}let S=u,E=g*l;for(let D=0;D<s;D++){let R=p[D]*S.w,A=E+D*e;for(let C=0;C<e;C++){let P=R+x[C],L=P*4;if(S.rgba[L+3]<128)continue;let B=A+C,_=B*4;f[_]=S.rgba[L],f[_+1]=S.rgba[L+1],f[_+2]=S.rgba[L+2],f[_+3]=255,d[B]=S.emis[P],m&&S.mat&&(m[B]=S.mat[P])}}}let M={};for(let[g,b]of Object.entries(n.sockets))M[g]={pos:[b.pos[0]*t,b.pos[1]*t,b.pos[2]*t],...b.dir?{dir:[b.dir[0],b.dir[1],b.dir[2]]}:{},...b.rot?{rot:[b.rot[0],b.rot[1],b.rot[2],b.rot[3]]}:{}};let T=[n.pivot[0]*t,n.pivot[1]*t,n.pivot[2]*t],w=i.computeSdf??Jc(n),y=en({id:i.id??n.id,name:n.name,w:e,l:s,h:o,voxelScale:n.voxelScale,pivot:T,sdfRange:n.sdfRange,rgba:f,computeSdf:w,explicitEmissive:d,explicitMaterial:m,sockets:M,provenance:{...n.provenance}});return wa(y,Gc(n)),y}var Fh=new Uint8Array([137,80,78,71,13,10,26,10]);function Hi(n,t,i){let e=new Map;e.set(100,1);for(let c=0;c<i.length;c++){let l=i[c];if(!Number.isFinite(l)||l<=0)continue;let h=Math.max(1,Math.round(l*100));h===100?e.set(100,1):e.has(h)||e.set(h,l)}let s=Array.from(e.entries()).sort((c,l)=>c[0]-l[0]),o=[],a=[],r=[];for(let c=0;c<s.length;c++){let[l,h]=s[c];if(l===100)n.registerAsset(t),o.push(1),a.push(t.id),r.push(t);else{let f=`${t.id}_s${l}`,d=Sa(t,h,{id:f});n.registerAsset(d),o.push(h),a.push(f),r.push(d)}}return{baseId:t.id,scales:o,assetIds:a,assets:r,pickId(c){if(!Number.isFinite(c)||o.length===0)return t.id;let l=0,h=Math.abs(o[0]-c);for(let f=1;f<o.length;f++){let d=Math.abs(o[f]-c);d<h-1e-9&&(h=d,l=f)}return a[l]}}}function Ta(){return{pelvisOffset:[0,0,0],torsoYaw:0,torsoPitch:0,headYaw:0,leftFoot:[0,0,0],rightFoot:[0,0,0],leftHand:[0,0,0],rightHand:[0,0,0],weaponAngle:0,weaponSwing:0,smearArc:0}}function Gi(n){let t=Ta();return n?{pelvisOffset:n.pelvisOffset?[n.pelvisOffset[0],n.pelvisOffset[1],n.pelvisOffset[2]]:t.pelvisOffset,torsoYaw:n.torsoYaw??0,torsoPitch:n.torsoPitch??0,headYaw:n.headYaw??0,leftFoot:n.leftFoot?[n.leftFoot[0],n.leftFoot[1],n.leftFoot[2]]:t.leftFoot,rightFoot:n.rightFoot?[n.rightFoot[0],n.rightFoot[1],n.rightFoot[2]]:t.rightFoot,leftHand:n.leftHand?[n.leftHand[0],n.leftHand[1],n.leftHand[2]]:t.leftHand,rightHand:n.rightHand?[n.rightHand[0],n.rightHand[1],n.rightHand[2]]:t.rightHand,weaponAngle:n.weaponAngle??0,weaponSwing:n.weaponSwing??0,smearArc:n.smearArc??0}:t}function xi(n,t,i){return n+(t-n)*i}function Xi(n,t,i){return[n[0]+(t[0]-n[0])*i,n[1]+(t[1]-n[1])*i,n[2]+(t[2]-n[2])*i]}function tl(n,t){return[n[1]*t[2]-n[2]*t[1],n[2]*t[0]-n[0]*t[2],n[0]*t[1]-n[1]*t[0]]}function el(n){let t=[];return n&1&&t.push("-X"),n&2&&t.push("+X"),n&4&&t.push("-Y"),n&8&&t.push("+Y"),n&16&&t.push("-Z"),n&32&&t.push("+Z"),t.join(",")}function ks(n,t,i,e,s){let o=Math.max(1e-5,Math.abs(i)),a=Math.max(1e-5,Math.abs(e)),r=t[0]-n[0],c=t[1]-n[1],l=t[2]-n[2],h=Math.hypot(r,c,l),f=0,d=0,m=-1;if(h>1e-6)f=r/h,d=c/h,m=l/h;else{let S=Math.hypot(s[0],s[1],s[2]);S>1e-6&&(f=s[0]/S,d=s[1]/S,m=s[2]/S)}let x=s[0]*f+s[1]*d+s[2]*m,p=s[0]-f*x,v=s[1]-d*x,u=s[2]-m*x,M=Math.hypot(p,v,u);if(M<=1e-6){let S=Math.abs(d)<.9?[0,1,0]:[1,0,0],E=tl([f,d,m],S);M=Math.hypot(E[0],E[1],E[2]),M>1e-6?(p=E[0]/M,v=E[1]/M,u=E[2]/M):(p=1,v=0,u=0)}else p/=M,v/=M,u/=M;if(h>=o+a-1e-4)return[n[0]+f*o,n[1]+d*o,n[2]+m*o];let T=Math.abs(o-a);if(h<=T+1e-4){if(T<1e-5)return[n[0]+p*o,n[1]+v*o,n[2]+u*o];let S=o>=a?1:-1;return[n[0]+f*o*S,n[1]+d*o*S,n[2]+m*o*S]}let w=Z((o*o+h*h-a*a)/(2*o*h),-1,1),y=Math.sqrt(Math.max(0,1-w*w)),g=o*w,b=o*y;return[n[0]+f*g+p*b,n[1]+d*g+v*b,n[2]+m*g+u*b]}function il(n,t,i=!1){if(n.length===0)return Ta();if(n.length===1)return Gi(n[0].pose);let e=n.slice().sort((v,u)=>v.t-u.t),s=e[0].t,o=e[e.length-1].t,a=o-s;if(a<=1e-8)return Gi(e[0].pose);let r;if(i){let v=((t-s)%a+a)%a;r=s+v}else r=Z(t,s,o);let c=0;for(let v=0;v<e.length-1;v++)if(r<=e[v+1].t||v===e.length-2){c=v;break}let l=e[c],h=e[c+1],f=h.t-l.t,d=f>1e-8?Z((r-l.t)/f,0,1):0,m=d*d*(3-2*d),x=Gi(l.pose),p=Gi(h.pose);return{pelvisOffset:Xi(x.pelvisOffset,p.pelvisOffset,m),torsoYaw:xi(x.torsoYaw,p.torsoYaw,m),torsoPitch:xi(x.torsoPitch,p.torsoPitch,m),headYaw:xi(x.headYaw,p.headYaw,m),leftFoot:Xi(x.leftFoot,p.leftFoot,m),rightFoot:Xi(x.rightFoot,p.rightFoot,m),leftHand:Xi(x.leftHand,p.leftHand,m),rightHand:Xi(x.rightHand,p.rightHand,m),weaponAngle:xi(x.weaponAngle,p.weaponAngle,m),weaponSwing:xi(x.weaponSwing,p.weaponSwing,m),smearArc:xi(x.smearArc,p.smearArc,m)}}function Ea(n,t,i,e,s,o,a=0){let r=!1;if(i<0?(t.axes|=1,r=!0):i>=n.w&&(t.axes|=2,r=!0),e<0?(t.axes|=4,r=!0):e>=n.l&&(t.axes|=8,r=!0),s<0?(t.axes|=16,r=!0):s>=n.h&&(t.axes|=32,r=!0),r){t.oobCount++;return}n.set(i,e,s,o,a)}function $t(n,t,i,e,s,o,a,r,c=0,l=17){let h=Math.max(s,o),f=Math.floor(Math.min(i[0],e[0])-h),d=Math.ceil(Math.max(i[0],e[0])+h),m=Math.floor(Math.min(i[1],e[1])-h),x=Math.ceil(Math.max(i[1],e[1])+h),p=Math.floor(Math.min(i[2],e[2])-h),v=Math.ceil(Math.max(i[2],e[2])+h),u=e[0]-i[0],M=e[1]-i[1],T=e[2]-i[2],w=u*u+M*M+T*T;for(let y=p;y<=v;y++)for(let g=m;g<=x;g++)for(let b=f;b<=d;b++){let S=b+.5,E=g+.5,D=y+.5,R=w>1e-8?Z(((S-i[0])*u+(E-i[1])*M+(D-i[2])*T)/w,0,1):0,A=S-(i[0]+u*R),C=E-(i[1]+M*R),P=D-(i[2]+T*R),L=s+(o-s)*R;if(A*A+C*C+P*P<=L*L){let B=te(a,r,R),_=(bt(b,g,y,l)/255-.5)*10,I=st(B,_+P/Math.max(.5,L)*6);Ea(n,t,b,g,y,I,c)}}}function Oi(n,t,i,e,s,o=0){let a=Math.max(.35,e[0]),r=Math.max(.35,e[1]),c=Math.max(.35,e[2]),l=Math.floor(i[0]-a),h=Math.ceil(i[0]+a),f=Math.floor(i[1]-r),d=Math.ceil(i[1]+r),m=Math.floor(i[2]-c),x=Math.ceil(i[2]+c);for(let p=m;p<=x;p++){let v=(p+.5-i[2])/c,u=v*v;for(let M=f;M<=d;M++){let T=(M+.5-i[1])/r,w=T*T;for(let y=l;y<=h;y++){let g=(y+.5-i[0])/a;if(g*g+w+u>1)continue;let b=s(y,M,p,g,T,v);b&&Ea(n,t,y,M,p,b,o)}}}}function ve(n,t,i,e,s,o){let a=Math.cos(o),r=Math.sin(o),c=i*a+e*r,l=-i*r+e*a,h=Math.cos(s),f=Math.sin(s),d=t*h-c*f,m=t*f+c*h;return[n[0]+d,n[1]+m,n[2]+l]}function sl(n){let t=n.rgba,i=0;for(let e=3;e<t.length;e+=4)t[e]>=128&&i++;return i}function Aa(n,t,i={}){let[e,s,o]=n.size??[24,24,32],a=n.voxelScale??1,r=n.pivot?[n.pivot[0],n.pivot[1],n.pivot[2]]:[e*.5,s*.5,0],c=Math.max(1,Math.round(t.fps??12)),l=Math.max(1,Math.round(i.frameCount??Math.max(1,Math.round(t.durationSec*c)))),h=i.computeSdf??i.renderMode==="sdf",f=i.smearTrails!==!1,d=t.loop??!0,m=0,x=Math.max(1e-4,t.durationSec);if(t.keyframes.length>=2){m=t.keyframes[0].t,x=t.keyframes[0].t;for(let U=1;U<t.keyframes.length;U++)t.keyframes[U].t<m&&(m=t.keyframes[U].t),t.keyframes[U].t>x&&(x=t.keyframes[U].t)}let p=Math.max(0,x-m),v=e*.5,u=s*.5,M=n.leg.upperLen+n.leg.lowerLen,T=n.arm.upperLen+n.arm.lowerLen,w=n.pelvisHeight??Math.max(3,Math.min(o*.42,M*.92)),y=n.hipWidth??Math.max(2.6,Math.min(e*.24,5.2)),g=n.shoulderWidth??Math.max(4.4,Math.min(e*.38,8.8)),b=n.torsoSize??[Math.max(3.6,g*.85),Math.max(2.8,Math.min(s*.22,5)),Math.max(4.5,Math.min(o*.26,8.2))],S=n.headRadius??Math.max(2,Math.min(e,o)*.14),E=n.tunicColor??st(n.torsoColor,-20),D=st(E,-36),R=n.hairColor??st(n.headColor,-95),A=n.leg.accentColor??st(n.leg.color,-18),C=st(A,-26),P=n.arm.accentColor??st(n.arm.color,-16),L=n.arm.accentColor??st(n.torsoColor,16),B=[26,28,38],_=[],I=[];for(let U=0;U<l;U++){let V=l===1?0:d?U/l:U/(l-1),W=m+V*p,k=Gi(il(t.keyframes,W,d)),N=new Zt(e,s,o,a),q={oobCount:0,axes:0},K=k.torsoYaw,nt=k.torsoPitch,Y=K*.4,O=b[0],at=b[1],tt=b[2],et=[v+k.pelvisOffset[0],u+k.pelvisOffset[1],w+k.pelvisOffset[2]],ht=ve(et,-y*.5,0,-.3,Y,0),wt=ve(et,y*.5,0,-.3,Y,0),Rt=ve(et,-g*.5,0,tt*.88,K,nt),Ct=ve(et,g*.5,0,tt*.88,K,nt),Et=ve(et,0,0,tt*.52,K,nt),St=ve(et,0,0,tt,K,nt),Dt=ve(et,0,0,tt+S*.92,K,nt),gt=Math.max(.75,n.leg.radius*.72),ft=[v-y*.5+k.leftFoot[0],u+k.leftFoot[1],gt+k.leftFoot[2]],mt=[v+y*.5+k.rightFoot[0],u+k.rightFoot[1],gt+k.rightFoot[2]],J=Math.cos(Y),$=Math.sin(Y),lt=[-.2*J-$,-.2*$+J,.15],ct=[.2*J-$,.2*$+J,.15],vt=ks(ht,ft,n.leg.upperLen,n.leg.lowerLen,lt),xt=ks(wt,mt,n.leg.upperLen,n.leg.lowerLen,ct),Mt=Math.min(T*.78,tt*.92),kt=ve(et,-g*.5-n.arm.radius*.65,1,tt*.88-Mt,K,nt*.6),Tt=ve(et,g*.5+n.arm.radius*.65,1,tt*.88-Mt,K,nt*.6),zt=[kt[0]+k.leftHand[0],kt[1]+k.leftHand[1],kt[2]+k.leftHand[2]],de=[Tt[0]+k.rightHand[0],Tt[1]+k.rightHand[1],Tt[2]+k.rightHand[2]],Jt=Math.cos(K),Ot=Math.sin(K),Nt=[-.65*Jt+.75*Ot,-.65*Ot-.75*Jt,-.15],Ie=[.65*Jt+.75*Ot,.65*Ot-.75*Jt,-.15],Wt=ks(Rt,zt,n.arm.upperLen,n.arm.lowerLen,Nt),Ce=ks(Ct,de,n.arm.upperLen,n.arm.lowerLen,Ie),Vt=Math.max(.65,n.leg.radius);$t(N,q,ht,vt,Vt,Vt*.88,n.leg.color,A,0,11),$t(N,q,vt,ft,Vt*.86,Vt*.74,A,C,0,13),$t(N,q,wt,xt,Vt,Vt*.88,n.leg.color,A,0,17),$t(N,q,xt,mt,Vt*.86,Vt*.74,A,C,0,19);let Ve=-$*(Vt*.75),Pe=J*(Vt*.75);$t(N,q,ft,[ft[0]+Ve,ft[1]+Pe,ft[2]-Vt*.12],Vt*.72,Vt*.56,C,st(C,10),0,23),$t(N,q,mt,[mt[0]+Ve,mt[1]+Pe,mt[2]-Vt*.12],Vt*.72,Vt*.56,C,st(C,10),0,29),Oi(N,q,[et[0],et[1],et[2]-.4],[O*.54,at*.56,Math.max(1.8,tt*.28)],(Q,X,dt,At,Lt,Pt)=>{let Bt=Pt>.35&&Pt<.75?D:E;return st(Bt,(bt(Q,X,dt,31)/255-.5)*10)});let He=Math.max(5,Math.ceil(tt*1.5));for(let Q=0;Q<=He;Q++){let X=Q/He,dt=ve(et,0,0,X*tt,K,nt),At=.84+.26*Math.sin(X*Math.PI*.85),Lt=O*.5*At,Pt=at*.5*(.88+.16*X),Gt=Math.max(.85,tt/He*1.05);Oi(N,q,dt,[Lt,Pt,Gt],(Bt,Fe,se,be,Ti,fe)=>{let ei=X<.18||Math.abs(be)<.28&&Ti>.35?E:n.torsoColor,ji=(X-.4)*14+(bt(Bt,Fe,se,37)/255-.5)*8;return st(ei,ji)})}let It=Math.max(.55,n.arm.radius);Oi(N,q,Rt,[It*1.25,It*1.2,It*1.15],(Q,X,dt)=>st(L,(bt(Q,X,dt,41)/255-.5)*10)),Oi(N,q,Ct,[It*1.25,It*1.2,It*1.15],(Q,X,dt)=>st(L,(bt(Q,X,dt,43)/255-.5)*10)),$t(N,q,Rt,Wt,It,It*.88,n.arm.color,P,0,47),$t(N,q,Wt,zt,It*.86,It*.72,P,n.headColor,0,53),$t(N,q,Ct,Ce,It,It*.88,n.arm.color,P,0,59),$t(N,q,Ce,de,It*.86,It*.72,P,n.headColor,0,61);let F=K+k.headYaw,H=Math.cos(F),j=Math.sin(F);Oi(N,q,Dt,[S,S*.96,S*1.04],(Q,X,dt,At,Lt,Pt)=>{let Gt=At*H+Lt*j,Bt=-At*j+Lt*H;return Pt>.42||Bt<-.12&&Pt>-.32?st(R,Pt*14+(bt(Q,X,dt,67)/255-.5)*10):Bt>.7&&Math.abs(Pt-.02)<.15&&Math.abs(Math.abs(Gt)-.36)<.14?B:st(n.headColor,Pt*10+(bt(Q,X,dt,71)/255-.5)*6)});let ot=ve(Dt,0,-S*.55,S*.72,F,0),z=ve(Dt,0,S*.25,S*.96,F,0);$t(N,q,z,ot,S*.34,S*.44,st(R,14),st(R,-10),0,73);let it;if(n.weapon){let Q=n.weapon,X=Q.hand==="left"?zt:de,dt=Math.max(.55,Q.width??1.05),At=K+k.weaponSwing*.9,Lt=.52-k.weaponAngle,Pt=Math.cos(Lt),Gt=Math.sin(Lt),Bt=[-Math.sin(At)*Pt,Math.cos(At)*Pt,Gt],Fe=[Math.cos(At),Math.sin(At),0],se=Math.max(1.2,Q.length*.18),be=Math.max(.8,Q.length*.12),Ti=[X[0]-Bt[0]*se,X[1]-Bt[1]*se,X[2]-Bt[2]*se],fe=[X[0]+Bt[0]*be,X[1]+Bt[1]*be,X[2]+Bt[2]*be];it=[X[0]+Bt[0]*Q.length,X[1]+Bt[1]*Q.length,X[2]+Bt[2]*Q.length],$t(N,q,Ti,fe,dt*.62,dt*.68,st(Q.hiltColor,-10),Q.hiltColor,0,79);let Ei=dt*1.45;$t(N,q,[fe[0]-Fe[0]*Ei,fe[1]-Fe[1]*Ei,fe[2]],[fe[0]+Fe[0]*Ei,fe[1]+Fe[1]*Ei,fe[2]],dt*.52,dt*.52,Q.hiltColor,st(Q.hiltColor,18),0,83);let ei=Q.emissiveEdge!==void 0?Z(Math.round(Q.emissiveEdge),0,255):0;if($t(N,q,fe,it,dt*.72,dt*.28,st(Q.bladeColor,-12),st(Q.bladeColor,24),ei>0?Math.round(ei*.45):0,89),ei>0){let Ys=[fe[0]+Bt[0]*(Q.length*.25),fe[1]+Bt[1]*(Q.length*.25),fe[2]+Bt[2]*(Q.length*.25)+.35];$t(N,q,Ys,it,dt*.36,dt*.24,te(Q.bladeColor,[255,252,232],.55),[255,252,236],ei,97)}let ji=Math.abs(k.weaponSwing),qs=Math.max(k.smearArc,ji*.95);if(f&&(ji>.05||k.smearArc>.05)){let Ys=k.weaponSwing<-1e-4?-1:1,Kn=Z(Math.ceil(qs*10),6,16),Qn=it,Jn=[X[0]+Bt[0]*(Q.length*.55),X[1]+Bt[1]*(Q.length*.55),X[2]+Bt[2]*(Q.length*.55)];for(let Ai=1;Ai<=Kn;Ai++){let Xe=Ai/Kn,to=At-Ys*qs*Xe,Zs=Lt+.22*qs*Xe,ii=[-Math.sin(to)*Math.cos(Zs),Math.cos(to)*Math.cos(Zs),Math.sin(Zs)],$s=Q.length*(.55+.22*Xe),js=Q.length*(1-.08*Xe),eo=[X[0]+ii[0]*$s,X[1]+ii[1]*$s,X[2]+ii[2]*$s],io=[X[0]+ii[0]*js,X[1]+ii[1]*js,X[2]+ii[2]*js],Ki=te(Q.bladeColor,[255,248,220],.72*(1-Xe*.45)),so=Z(Math.round(235*(1-Xe*.55)),75,255),Qi=Math.max(.78,dt*.62*(1-.3*Xe));$t(N,q,Qn,io,Qi,Math.max(.76,Qi*.94),Ki,st(Ki,14),so,101+Ai),Xe<.72&&$t(N,q,Jn,eo,Math.max(.76,Qi*.85),Math.max(.76,Qi*.78),Ki,st(Ki,-8),Math.round(so*.8),131+Ai),Qn=io,Jn=eo}}}N.socket("pelvis",et).socket("chest",Et).socket("neck",St).socket("head",Dt).socket("leftHand",zt).socket("rightHand",de).socket("leftFoot",ft).socket("rightFoot",mt),it&&N.socket("weaponTip",it);let ut=`${n.id}_${t.name}_f${U}`;sl(N)===0&&I.push(`Frame ${U} (${ut}) has 0 solid voxels (empty frame)`),q.oobCount>0&&I.push(`Frame ${U} (${ut}) clipped volume boundary (${q.oobCount} out-of-bounds voxels on ${el(q.axes)})`);let yt=N.build(ut,{pivot:r,voxelScale:a,computeSdf:h});_.push(yt)}return{frames:_,frameCount:l,fps:c,warnings:I}}var G=Vi.hd2dFeudal;function ye(n){let{w:t,l:i,h:e,rgba:s}=n,o=t*i,a=o*e,r=new Uint8Array(a),c=new Int32Array(a),l=new Int32Array(a);l.fill(-1);let h=-1,f=0,d=0;for(let m=0;m<a;m++){if(r[m]||s[m*4+3]<128)continue;r[m]=1;let x=0,p=0;for(c[p++]=m,l[m]=d;x<p;){let v=c[x++],u=Math.floor(v/o),M=v-u*o,T=Math.floor(M/t),w=M-T*t;if(w>0){let y=v-1;!r[y]&&s[y*4+3]>=128&&(r[y]=1,l[y]=d,c[p++]=y)}if(w+1<t){let y=v+1;!r[y]&&s[y*4+3]>=128&&(r[y]=1,l[y]=d,c[p++]=y)}if(T>0){let y=v-t;!r[y]&&s[y*4+3]>=128&&(r[y]=1,l[y]=d,c[p++]=y)}if(T+1<i){let y=v+t;!r[y]&&s[y*4+3]>=128&&(r[y]=1,l[y]=d,c[p++]=y)}if(u>0){let y=v-o;!r[y]&&s[y*4+3]>=128&&(r[y]=1,l[y]=d,c[p++]=y)}if(u+1<e){let y=v+o;!r[y]&&s[y*4+3]>=128&&(r[y]=1,l[y]=d,c[p++]=y)}}p>f&&(f=p,h=d),d++}if(!(d<=1))for(let m=0;m<a;m++)l[m]!==-1&&l[m]!==h&&(s[m*4+3]=0,n.emis[m]=0)}function Qt(n,t,i,e,s,o,a,r){let c=Math.max(e,s)+.5,l=Math.max(0,Math.floor(Math.min(t[0],i[0])-c)),h=Math.min(n.w-1,Math.ceil(Math.max(t[0],i[0])+c)),f=Math.max(0,Math.floor(Math.min(t[1],i[1])-c)),d=Math.min(n.l-1,Math.ceil(Math.max(t[1],i[1])+c)),m=Math.max(0,Math.floor(Math.min(t[2],i[2])-c)),x=Math.min(n.h-1,Math.ceil(Math.max(t[2],i[2])+c)),p=i[0]-t[0],v=i[1]-t[1],u=i[2]-t[2],M=p*p+v*v+u*u;for(let T=m;T<=x;T++)for(let w=f;w<=d;w++)for(let y=l;y<=h;y++){let g=y+.5,b=w+.5,S=T+.5,E=M>1e-6?Math.max(0,Math.min(1,((g-t[0])*p+(b-t[1])*v+(S-t[2])*u)/M)):0,D=t[0]+p*E,R=t[1]+v*E,A=t[2]+u*E,C=e+(s-e)*E,P=g-D,L=b-R,B=S-A;if(P*P+L*L+B*B<=C*C){let _=(bt(y,w,T,r)/255-.5)*16,I=te(o,a,Math.max(0,Math.min(1,.35+P/Math.max(.5,C)*.35+E*.25)));n.set(y,w,T,st(I,_))}}}function nl(){let e=new Zt(34,28,32,.14);for(let c=0;c<=2;c++)e.chamferRect(c,2,5,31,25,2,(l,h)=>{let f=bt(l,h,c,11)/255,m=c<=1&&(l<=4||l>=29||h>=23)&&f>.58?G.stoneMoss:c===0?G.stoneDark:G.stoneMid,x=(l%4===0||h%4===0)&&c>0?-12:0;return st(m,(f-.5)*18+x)});for(let c=3;c<=5;c++)e.chamferRect(c,3,6,30,24,1,(l,h)=>{let f=bt(l,h,c,17)/255,d=c===5?G.stoneLight:G.stoneMid,m=l%5===0?-10:0;return st(d,(f-.5)*14+m)});for(let c=0;c<=5;c++){let l=c;e.box(12,l,c,21,5,c,(f,d,m)=>{let x=bt(f,d,m,23)/255;return st(d===l?G.stoneLight:G.stoneMid,(x-.5)*14)});let h=Math.min(6,c+1);e.box(11,l,c,11,5,h,G.stoneDark,0,8,29),e.box(22,l,c,22,5,h,G.stoneDark,0,8,31)}e.box(4,6,5,29,23,5,(c,l,h)=>{let f=c%2===0?6:-6,d=(bt(c,l,h,37)/255-.5)*10;return st(G.timberMid,f+d)});for(let c of[4,7,10,23,26,29])e.box(c,6,6,c,6,8,G.toriiVermilion,0,6,41),e.set(c,6,9,G.goldLeaf);e.box(4,6,6,10,6,6,G.toriiDark,0,5,42),e.box(4,6,8,10,6,8,G.toriiHi,0,5,43),e.box(23,6,6,29,6,6,G.toriiDark,0,5,44),e.box(23,6,8,29,6,8,G.toriiHi,0,5,45);for(let c of[4,29]){e.box(c,6,6,c,22,6,G.toriiDark,0,5,46),e.box(c,6,8,c,22,8,G.toriiVermilion,0,5,47);for(let l of[10,14,18,22])e.box(c,l,6,c,l,8,G.toriiVermilion)}e.texturedShell(6,10,6,27,22,18,G.timberDark,{thick:2,courseZ:4,panelStep:4,noise:9,seed:53,cornerCol:G.toriiVermilion});for(let c=15;c<=17;c++)e.blockSlice(c,6,10,27,22,(l,h,f,d,m)=>h%4===0?G.timberDark:st(G.shideWhite,(bt(d,m,c,59)/255-.5)*12),G.toriiVermilion);let s=[6,12,20,26];for(let c of s)e.box(c,7,6,c+1,8,6,G.lacquerBlack,0,4,61),e.box(c,7,7,c+1,8,17,G.toriiVermilion,0,7,63),e.box(c,7,17,c+1,8,17,G.goldLeaf),e.box(c,7,18,c+1,8,18,G.toriiDark);e.box(5,7,17,28,8,18,G.toriiVermilion,0,6,67),e.box(6,8,17,7,10,18,G.toriiDark),e.box(26,8,17,27,10,18,G.toriiDark),e.box(12,8,17,13,10,18,G.toriiDark),e.box(20,8,17,21,10,18,G.toriiDark),e.recessedWindow({face:"-x",wallCoord:6,uCenter:16,zBot:9,halfW:3,height:6,frame:G.timberDark,sill:G.toriiVermilion,depth:2,lit:!0,warm:!0,mullionV:!0,mullionH:!0,litColor:G.shojiGlow,litEmissive:155}),e.recessedWindow({face:"+x",wallCoord:27,uCenter:16,zBot:9,halfW:3,height:6,frame:G.timberDark,sill:G.toriiVermilion,depth:2,lit:!0,warm:!0,mullionV:!0,mullionH:!0,litColor:G.shojiGlow,litEmissive:155}),e.clearBox(14,10,6,19,12,14),e.box(12,12,6,21,19,6,G.lacquerBlack),e.box(12,18,7,21,19,15,G.timberDark,0,6,71),e.box(13,10,6,13,11,15,G.toriiVermilion),e.box(20,10,6,20,11,15,G.toriiVermilion),e.box(13,10,15,20,11,15,G.goldLeaf),e.box(14,15,7,19,17,8,G.lacquerBlack),e.box(15,15,9,18,17,9,G.goldLeaf,60),e.box(15,15,10,18,17,13,G.lanternGlow,225),e.box(16,15,11,17,16,12,G.lanternCore,245),e.box(14,7,6,19,9,8,(c,l,h)=>h===8&&l===8&&c>=15&&c<=18?c%2===0?G.timberDark:G.timberWeathered:st(G.timberWeathered,(bt(c,l,h,73)/255-.5)*14)),e.box(12,7,16,21,7,16,(c,l,h)=>c%2===0?G.thatchLight:G.thatchDark),e.box(14,7,15,19,7,15,(c,l,h)=>c%2===0?G.thatchLight:G.thatchDark);for(let c of[13,15,18,20])e.set(c,7,15,G.shideWhite),e.set(c,7,14,G.shideWhite),e.set(c,7,13,st(G.shideWhite,-12));e.box(4,5,18,29,24,18,G.timberDark,0,5,79);for(let c=4;c<=29;c+=3)e.box(c,4,18,c+1,25,19,G.toriiDark);let o=19,a=11;for(let c=0;c<a;c++){let l=o+c,h=c/(a-1),f=Math.pow(h,.78),d=Math.max(1,12.6*(1-f)),m=Math.min(1,h*1.45),x=Math.max(11,16.4-4.2*m),p=Math.max(0,Math.round(16.5-x)),v=Math.min(33,Math.round(16.5+x)),u=Math.max(1,Math.round(14.5-d)),M=Math.min(26,Math.round(14.5+d));for(let T=u;T<=M;T++)for(let w=p;w<=v;w++){let y=w===p||w===v,g=T===u||T===M,b=c>=5&&y&&!g&&c<a-1,S=(w&1)===0?11:-9,E=(bt(w,T,l,83)/255-.5)*12,D;if(c===a-1)D=w===p||w===v?G.goldLeaf:G.kawaraDark;else if(c===0&&(y||g))D=G.kawaraHi;else if(b)D=G.shideWhite;else{let R=c<3?G.kawaraDark:c<7?G.kawaraMid:G.kawaraHi;D=st(R,S+E)}e.set(w,T,l,D)}}let r=[[0,2],[32,2],[0,25],[32,25]];for(let[c,l]of r){e.box(c,l,20,c+1,l+1,20,G.kawaraHi);let h=c===0?0:33,f=l===2?1:26;e.set(h,f,21,G.kawaraHi),e.set(c===0?1:32,l===2?2:25,21,G.kawaraMid)}return e.box(4,14,30,29,15,30,(c,l,h)=>c%3===0?G.goldLeaf:G.kawaraDark),e.box(3,14,30,5,15,31,G.goldLeaf),e.box(28,14,30,30,15,31,G.goldLeaf),e.box(15,14,31,18,15,31,G.goldLeaf),e.socket("altar",[17,15,11]),e.socket("steps",[17,2,1]),ye(e),e.build("field_shrine",{name:"Field Shinto Shrine",pivot:[34*.5,28*.5,0],voxelScale:.14,computeSdf:!1})}function ol(){let e=new Zt(36,12,34,.14),s=[8.5,26.5],o=5.5;for(let a of s)e.cylinder(a,o,0,4,2.25,(r,c,l)=>{let h=bt(r,c,l,101)/255;return l===0&&h>.62?G.stoneMoss:st(l>=3?G.lacquerBlack:G.stoneDark,(h-.5)*14)},{rTop:1.95}),e.cylinder(a,o,5,28,1.85,(r,c,l)=>{let h=(r-a)*6,f=(bt(r,c,l,107)/255-.5)*12,d=l<8?G.toriiDark:G.toriiVermilion;return st(d,h+f)},{rTop:1.55}),e.cylinder(a,o,26,27,1.9,G.lacquerBlack);e.box(3,5,22,32,6,24,(a,r,c)=>a===3||a===32?G.lacquerBlack:st(c===24?G.toriiHi:G.toriiVermilion,(bt(a,r,c,113)/255-.5)*10));for(let a of s)e.box(Math.round(a-2),4,22,Math.round(a+2),7,23,G.lacquerBlack);e.box(15,4,24,20,7,27,(a,r,c)=>a===15||a===20||c===24||c===27||(r===4||r===7)&&(a===17||a===18)&&(c===25||c===26)?G.goldLeaf:G.lacquerBlack);for(let a=1;a<=34;a++){let c=Math.abs(a-17.5)>13.5?1:0;e.box(a,4,28+c,a,7,29+c,(l,h,f)=>st(f===29+c?G.toriiHi:G.toriiVermilion,(bt(a,5,f,127)/255-.5)*10))}for(let a=0;a<=35;a++){let r=Math.abs(a-17.5),c=r>15?2:r>11.5?1:0,l=30+Math.max(0,c-1),h=31+c;e.box(a,3,l,a,8,h,(f,d,m)=>m===h&&(d===5||d===6)?G.kawaraHi:m===h&&(a===0||a===35)?G.goldLeaf:st(G.lacquerBlack,(m-l)*8+(bt(a,d,m,131)/255-.5)*8))}for(let a=10;a<=25;a++){let r=Math.abs(a-17.5)<4.5?1:0,c=21-r,l=(a&1)===0?G.thatchLight:G.thatchDark;e.set(a,5,c,l),e.set(a,6,c,st(l,-10)),r===1&&e.set(a,5,21,G.thatchDark)}for(let a of[13,16,19,22]){let c=20-(Math.abs(a-17.5)<4.5?1:0);e.set(a,5,c,G.shideWhite),e.set(a,5,c-1,G.shideWhite),e.set(a,5,c-2,st(G.shideWhite,-14))}return e.socket("archCenter",[18,6,12]),e.socket("plaque",[18,4,26]),ye(e),e.build("field_torii",{name:"Vermilion Torii Gate",pivot:[36*.5,12*.5,0],voxelScale:.14,computeSdf:!1})}function al(){let e=new Zt(12,12,22,.11);e.chamferRect(0,1,1,10,10,2,(o,a)=>{let r=bt(o,a,0,149)/255;return st(r>.56?G.stoneMoss:G.stoneDark,(r-.5)*16)}),e.chamferRect(1,2,2,9,9,2,(o,a)=>{let r=bt(o,a,1,151)/255;return st(r>.72?G.stoneMoss:G.stoneMid,(r-.5)*14)}),e.chamferRect(2,3,3,8,8,1,G.stoneMid),e.chamferRect(3,3,3,8,8,2,G.stoneLight);for(let o=4;o<=10;o++)e.chamferRect(o,4,4,7,7,1,(a,r)=>{let c=o===7?10:0;return st(G.stoneMid,c+(bt(a,r,o,157)/255-.5)*14)});e.chamferRect(11,3,3,8,8,1,G.stoneDark),e.chamferRect(12,2,2,9,9,2,G.stoneLight);let s=[255,198,92];for(let o=13;o<=16;o++){for(let a of[3,8])for(let r of[3,8])e.set(a,r,o,st(G.stoneDark,(o-13)*5));for(let a=4;a<=7;a++)for(let r=4;r<=7;r++){let c=r>=5&&r<=6&&a>=5&&a<=6&&o>=14&&o<=15;e.set(r,a,o,c?G.lanternCore:s,c?255:245)}}e.chamferRect(17,1,1,10,10,2,(o,a)=>{let r=bt(o,a,17,163)/255;return st(r>.78?G.stoneMoss:G.stoneMid,(r-.5)*14)}),e.chamferRect(18,2,2,9,9,2,(o,a)=>{let r=bt(o,a,18,167)/255;return st(r>.7?G.stoneMoss:G.stoneLight,(r-.5)*14)});for(let[o,a]of[[1,2],[10,2],[1,9],[10,9]])e.set(o,a,18,G.stoneLight);return e.chamferRect(19,3,3,8,8,2,G.stoneMid),e.box(4,4,20,7,7,20,G.stoneDark),e.box(5,5,21,6,6,21,G.stoneLight),e.socket("flame",[6,6,15]),ye(e),e.build("field_lantern",{name:"Stone Shrine Lantern",pivot:[12*.5,12*.5,0],voxelScale:.11,computeSdf:!1})}function rl(){let e=new Zt(24,6,14,.11);e.box(0,1,0,23,4,2,(s,o,a)=>{let r=bt(s,o,a,173)/255;if(a===0&&r>.65)return G.stoneMoss;let c=s%6===0?-14:0;return st(a===2?G.stoneLight:G.stoneMid,c+(r-.5)*14)});for(let[s,o]of[[0,2],[11,12],[21,23]])e.box(s,1,3,o,4,12,G.timberDark,0,8,179);e.box(0,2,4,23,3,4,G.timberMid,0,6,181),e.box(0,2,10,23,3,10,G.timberMid,0,6,183);for(let s of[4,6,8,10,13,15,17,19])e.box(s,2,3,s,3,11,(o,a,r)=>st(G.timberWeathered,(bt(o,a,r,191)/255-.5)*16));return e.box(0,1,12,23,4,12,G.kawaraDark,0,6,193),e.box(0,1,13,23,4,13,(s,o,a)=>st((s&1)===0?G.kawaraMid:G.kawaraHi,(bt(s,o,a,197)/255-.5)*10)),ye(e),e.build("field_fence",{name:"Cedar Shrine Tamagaki Fence",pivot:[24*.5,6*.5,0],voxelScale:.11,computeSdf:!1})}function Da(n,t,i,e){let r=new Zt(10,6,28,.1);r.box(1,2,0,4,3,2,G.stoneDark,0,8,211),r.box(2,1,0,3,4,1,G.stoneMid,0,6,213),r.box(2,2,0,2,3,26,G.lacquerBlack,0,5,223),r.box(2,2,27,2,3,27,G.goldLeaf),r.box(2,2,25,8,3,25,G.lacquerBlack,0,4,227),r.set(9,2,25,G.goldLeaf),r.set(9,3,25,G.goldLeaf);for(let c of[22,17,12,8])r.set(3,2,c,G.shideWhite),r.set(3,3,c,G.shideWhite);for(let c=6;c<=24;c++){let h=Math.sin(c*.36)>.2?3:2;for(let f=3;f<=8;f++){if(c===6&&(f===5||f===6)||c===7&&f===5)continue;let d=f===3||f===8||c===24,m=Math.abs(f-5.5)+Math.abs(c-17.5)*.72,x=m<2.15&&m>.65,p=m<=.65,v;if(x||p)v=e;else if(d)v=te(i,e,.38);else{let u=.5+.5*Math.sin(c*.45+f*.3);v=st(te(i,t,u),(bt(f,h,c,229)/255-.5)*12)}r.set(f,h,c,v),r.set(f,h===2?3:2,c,st(v,-12))}}return ye(r),r.build(n,{name:n,pivot:[10*.5,6*.5,0],voxelScale:.1,computeSdf:!1})}function Ra(n,t){let o=new Zt(24,24,30,.14),a=G.timberDark,r=G.timberMid,c=t==="crimson"?307:409;Qt(o,[12,12,.5],[9.2,10.5,.6],1.4,.75,a,G.stoneMoss,c+1),Qt(o,[12,12,.5],[14.8,11.2,.6],1.4,.75,a,r,c+2),Qt(o,[12,12,.5],[11.6,15,.6],1.4,.75,a,G.stoneMoss,c+3),Qt(o,[12,12,.5],[12.4,9,.6],1.3,.75,a,r,c+4);let l=t==="crimson"?-1.1:1.1;Qt(o,[12,12,.5],[12+l*.5,11.7,7.5],2.1,1.65,a,r,c+5),Qt(o,[12+l*.5,11.7,7.2],[12+l,12.1,14.5],1.65,1.3,a,r,c+6);let h=[8.2,11.2,18.2],f=[15.8,13,19.6],d=[12,11.4,23.6],m=[12+l,12.1,13.8];Qt(o,m,h,1.15,.8,a,r,c+7),Qt(o,m,f,1.15,.8,a,r,c+8),Qt(o,m,d,1.2,.85,a,r,c+9);let x=t==="crimson"?[G.mapleDeep,st(G.mapleCrimson,-20),G.mapleCrimson,G.mapleScarlet,te(G.mapleScarlet,G.mapleGold,.34)]:[G.mapleDeep,[162,66,36],G.mapleAmber,te(G.mapleAmber,G.mapleGold,.52),G.mapleGold];return o.stippledFoliageBlob(h[0],h[1],h[2],6.4,5.8,4.1,{seed:c+21,palette:x,noiseAmp:14,bump:1.05}),o.stippledFoliageBlob(f[0],f[1],f[2],6.1,5.6,4.1,{seed:c+33,palette:x,noiseAmp:14,bump:1.05}),o.stippledFoliageBlob(d[0],d[1],d[2],6.8,6.2,4.3,{seed:c+45,palette:x,noiseAmp:14,bump:1}),ye(o),o.build(n,{name:n,pivot:[24*.5,24*.5,0],voxelScale:.14,computeSdf:!1})}function cl(){let e=new Zt(22,22,32,.14),s=[68,46,38],o=[104,72,54],a=[[22,40,36],G.pineDeep,G.pineMid,G.pineTip,[94,128,90]];Qt(e,[11,11,.5],[8.5,10.2,.6],1.35,.75,s,G.stoneMoss,501),Qt(e,[11,11,.5],[13.5,11.8,.6],1.35,.75,s,o,502),Qt(e,[11,11,.5],[10.6,13.8,.6],1.3,.75,s,o,503),Qt(e,[11,11,.5],[10.1,10.6,10],2,1.55,s,o,504),Qt(e,[10.1,10.6,9.8],[11.6,11.4,19],1.55,1.2,s,o,505),Qt(e,[11.6,11.4,18.8],[10.9,10.8,26.8],1.2,.85,s,o,506);let r=[{branchFrom:[10.5,10.9,12.8],center:[7.6,10.2,13.8],rx:5.8,ry:5.4,rz:2.7,seed:511},{branchFrom:[11.4,11.3,17.5],center:[14.2,12.2,18.4],rx:5.6,ry:5.2,rz:2.7,seed:517},{branchFrom:[11.2,11,22.4],center:[9,11.8,23.2],rx:5.4,ry:5,rz:2.6,seed:523},{branchFrom:[10.9,10.8,26.4],center:[11.2,10.8,27.6],rx:5.6,ry:5.2,rz:3,seed:529}];for(let c of r)Qt(e,c.branchFrom,c.center,.95,.72,s,o,c.seed),e.stippledFoliageBlob(c.center[0],c.center[1],c.center[2],c.rx,c.ry,c.rz,{seed:c.seed+7,palette:a,noiseAmp:12,bump:.95});return ye(e),e.build("field_pine",{name:"Japanese Black Pine",pivot:[22*.5,22*.5,0],voxelScale:.14,computeSdf:!1})}function ll(){let e=new Zt(12,12,9,.12);for(let s=0;s<9;s++)for(let o=0;o<12;o++)for(let a=0;a<12;a++){let r=(a-5.4)/4.8,c=(o-5.6)/4.4,l=(s-2.6)/4.8,h=r*r+c*c+l*l,f=(a-7.3)/3.4,d=(o-6.8)/3.2,m=(s-2)/3.6,x=f*f+d*d+m*m,p=(bt(a,o,s,601)/255-.5)*.24;if(Math.min(h,x)>1+p)continue;let v=bt(a,o,s,607)/255,u=h>.72&&x>.72&&s<=3,M;s>=5&&v>.34?M=st(v>.68?G.meadowMid:G.stoneMoss,(v-.5)*18):u||s===0?M=st(G.stoneDark,(v-.5)*14):M=st(s>=4?G.stoneLight:G.stoneMid,(v-.5)*20),e.set(a,o,s,M)}return ye(e),e.build("field_rock",{name:"Mossy Granite Boulder",pivot:[12*.5,12*.5,0],voxelScale:.12,computeSdf:!1})}function hl(){let e=new Zt(10,10,10,.1),s=[112,134,88],o=[164,192,124],a=[218,232,174];e.box(4,4,0,5,5,1,(c,l,h)=>st(s,(bt(c,l,h,701)/255-.5)*14)),e.set(3,4,0,st(s,-8)),e.set(6,5,0,st(s,-6)),e.set(4,3,0,st(s,-10)),e.set(5,6,0,st(s,-6));let r=[{sx:4.5,sy:4.5,dx:-3.2,dy:-2.2,maxZ:8},{sx:5.2,sy:4.3,dx:3.3,dy:-1.8,maxZ:9},{sx:4.3,sy:5.3,dx:-2.8,dy:2.9,maxZ:7},{sx:5.4,sy:5.2,dx:2.7,dy:3.1,maxZ:8},{sx:4.8,sy:4.1,dx:.2,dy:-3.4,maxZ:9},{sx:4.9,sy:5.5,dx:-.4,dy:3.4,maxZ:8},{sx:4.8,sy:4.8,dx:1.4,dy:.4,maxZ:9}];for(let c=0;c<r.length;c++){let l=r[c],h=Math.round(l.sx),f=Math.round(l.sy);for(let d=1;d<=l.maxZ;d++){let m=d/l.maxZ,x=m*m,p=Math.max(0,Math.min(9,Math.round(l.sx+l.dx*x))),v=Math.max(0,Math.min(9,Math.round(l.sy+l.dy*x))),u=m<.5?te(s,o,m*2):te(o,a,(m-.5)*2),M=st(u,(bt(p,v,d,709+c)/255-.5)*14);e.set(p,v,d,M),(p!==h||v!==f)&&e.set(h,f,d,st(M,-8)),h=p,f=v}}return ye(e),e.build("field_grass_tuft",{name:"Meadow Grass Tuft",pivot:[10*.5,10*.5,0],voxelScale:.1,computeSdf:!1})}function ul(){let e=new Zt(10,10,18,.1),s=[132,122,74],o=[184,166,108],a=[226,212,170],r=[254,248,226];e.box(4,4,0,5,5,1,(l,h,f)=>st(s,(bt(l,h,f,751)/255-.5)*14)),e.set(3,5,0,st(s,-10)),e.set(6,4,0,st(s,-8)),e.set(4,3,0,st(s,-10)),e.set(5,6,0,st(s,-8));let c=[{sx:4.5,sy:4.5,dx:-3.2,dy:-2.6,maxZ:16},{sx:5.2,sy:4.4,dx:3.3,dy:-2,maxZ:17},{sx:4.4,sy:5.2,dx:-2.9,dy:3.1,maxZ:15},{sx:5.3,sy:5.2,dx:2.8,dy:3,maxZ:16},{sx:4.8,sy:4.8,dx:.7,dy:-.9,maxZ:17}];for(let l=0;l<c.length;l++){let h=c[l],f=Math.round(h.sx),d=Math.round(h.sy);for(let m=1;m<=h.maxZ;m++){let x=m/h.maxZ,p=x*x*.92,v=Math.max(0,Math.min(9,Math.round(h.sx+h.dx*p))),u=Math.max(0,Math.min(9,Math.round(h.sy+h.dy*p))),M;if(m<=9){let T=m/9;M=st(te(s,o,T),(bt(v,u,m,757+l)/255-.5)*12)}else{let T=(m-10)/Math.max(1,h.maxZ-10);M=st(te(a,r,T),(bt(v,u,m,761+l)/255-.5)*10)}if(e.set(v,u,m,M),(v!==f||u!==d)&&e.set(f,d,m,st(M,-8)),m>=11&&m<=h.maxZ-1){let T=v+(h.dx>=0?1:-1),w=u+(h.dy>=0?1:-1),y=st(te(a,r,.65),(bt(T,u,m,769)/255-.5)*10);T>=0&&T<10&&e.set(T,u,m,y),m<=h.maxZ-2&&w>=0&&w<10&&e.set(v,w,m,st(y,-6))}f=v,d=u}}return ye(e),e.build("field_pampas_reed",{name:"Susuki Pampas Reed",pivot:[10*.5,10*.5,0],voxelScale:.1,computeSdf:!1})}function dl(n,t){let i=new Zt(n.w,n.l,n.h,n.voxelScale),e=n.w*n.l*n.h;for(let o=0;o<e;o++){let a=o*4;n.rgba[a+3]>=128&&(i.rgba[a]=n.rgba[a],i.rgba[a+1]=n.rgba[a+1],i.rgba[a+2]=n.rgba[a+2],i.rgba[a+3]=255,i.emis[o]=n.emisU8[o])}let s=n.sockets.head?.pos;if(s){let o=s[0],a=s[1],r=s[2];if(t==="ronin"){let c=Math.min(n.h-4,Math.round(r+1)),l=[38,34,42],h=[166,134,82],f=[208,178,118];for(let m=0;m<=3;m++){let x=c+m;if(x<0||x>=n.h)continue;let p=4.35-m*1.15,v=Math.max(0,p-1.55),u=Math.max(0,Math.floor(o-p)),M=Math.min(n.w-1,Math.ceil(o+p)),T=Math.max(0,Math.floor(a-p)),w=Math.min(n.l-1,Math.ceil(a+p));for(let y=T;y<=w;y++){let g=y+.5-a;for(let b=u;b<=M;b++){let S=b+.5-o,E=Math.hypot(S,g);if(E>p||m===0&&E<v)continue;let D=m===0&&E>p-1.05,R=(Math.floor((Math.atan2(g,S)+Math.PI)*3.8)&1)===0?10:-8,A=D?l:st(m>=2?f:h,R+(bt(b,y,x,809)/255-.5)*10);i.set(b,y,x,A)}}}let d=n.sockets.chest?.pos;if(d){let m=Math.round(d[0]),x=Math.round(d[1]+1.5),p=Math.round(d[2]+1);i.inBounds(m,x,p)&&i.set(m,x,p,[238,232,214])}}else{let c=Math.max(1,Math.min(n.h-2,Math.round(r+.5))),l=[204,44,42],h=[232,68,54],f=2.45;for(let p=Math.max(0,Math.floor(a-f));p<=Math.min(n.l-1,Math.ceil(a+f));p++){let v=p+.5-a;for(let u=Math.max(0,Math.floor(o-f));u<=Math.min(n.w-1,Math.ceil(o+f));u++){let M=u+.5-o,T=Math.hypot(M,v);T>=1.45&&T<=f&&i.set(u,p,c,v>0?h:l)}}let d=Math.round(o),m=Math.round(a-2),x=c;for(let p=0;p<3;p++){let v=c-Math.floor(p*.5),u=m-p;v!==x&&i.inBounds(d,u,x)&&i.set(d,u,x,l),i.inBounds(d,u,v)&&i.set(d,u,v,p===0?h:l),x=v}}}return ye(i),i.build(n.id,{name:n.name,pivot:[n.pivot[0],n.pivot[1],0],voxelScale:n.voxelScale,computeSdf:!1,sockets:n.sockets})}function fl(){return{id:"ronin",size:[20,20,26],voxelScale:.088,pivot:[10,10,0],pelvisHeight:7.4,hipWidth:3.4,shoulderWidth:5.8,torsoSize:[5,3.6,6.2],headRadius:2.25,torsoColor:[38,52,86],tunicColor:[232,224,204],headColor:[232,198,168],hairColor:[32,34,44],arm:{upperLen:3.6,lowerLen:3.6,radius:1.15,color:[46,64,104],accentColor:[228,220,198]},leg:{upperLen:4,lowerLen:4,radius:1.3,color:[34,40,58],accentColor:[216,208,188]},weapon:{length:6.2,width:1.48,bladeColor:[188,236,252],hiltColor:[206,170,78],emissiveEdge:225,hand:"right"}}}function ml(){return{id:"bandit",size:[20,20,26],voxelScale:.088,pivot:[10,10,0],pelvisHeight:7.3,hipWidth:3.6,shoulderWidth:6,torsoSize:[5.2,3.8,6.2],headRadius:2.25,torsoColor:[162,116,62],tunicColor:[84,52,38],headColor:[216,174,138],hairColor:[36,30,32],arm:{upperLen:3.6,lowerLen:3.6,radius:1.18,color:[148,98,52],accentColor:[188,48,42]},leg:{upperLen:4,lowerLen:4,radius:1.3,color:[68,52,42],accentColor:[132,96,56]},weapon:{length:6,width:1.52,bladeColor:[246,152,72],hiltColor:[168,42,36],emissiveEdge:195,hand:"right"}}}function zs(n,t){for(let i=0;i<t.assets.length;i++){if(t.scales[i]===1)continue;let e=t.assets[i],s=new Zt(e.w,e.l,e.h,e.voxelScale),o=e.w*e.l*e.h;for(let r=0;r<o;r++){let c=r*4;e.rgba[c+3]>=128&&(s.rgba[c]=e.rgba[c],s.rgba[c+1]=e.rgba[c+1],s.rgba[c+2]=e.rgba[c+2],s.rgba[c+3]=255,s.emis[r]=e.emisU8[r])}ye(s);let a=s.build(e.id,{name:e.name,pivot:[e.pivot[0],e.pivot[1],0],voxelScale:e.voxelScale,computeSdf:!1,sockets:e.sockets});t.assets[i]=a,n.registerAsset(a)}return t}function Ca(n,t,i,e){let s={};for(let o of e){let a=Aa(t,o.clip,{frameCount:o.frameCount,computeSdf:!1,smearTrails:o.smearTrails}),r=[];for(let c of a.frames){let l=dl(c,i);n.registerAsset(l),r.push(l.id)}s[o.key]=r}return s}function Pa(n){let t=nl(),i=ol(),e=al(),s=rl(),o=Da("field_banner_crimson",[182,42,38],[134,28,28],G.goldLeaf),a=Da("field_banner_gold",[220,174,68],[172,128,44],G.toriiVermilion),r=hl(),c=ul();n.registerAsset(t),n.registerAsset(i),n.registerAsset(e),n.registerAsset(s),n.registerAsset(o),n.registerAsset(a),n.registerAsset(r),n.registerAsset(c);let l=zs(n,Hi(n,Ra("field_maple_crimson","crimson"),[1.28])),h=zs(n,Hi(n,Ra("field_maple_amber","amber"),[1.28])),f=zs(n,Hi(n,cl(),[1.28])),d=zs(n,Hi(n,ll(),[1.35])),m=fl(),x=Ca(n,m,"ronin",[{key:"idle",frameCount:3,smearTrails:!1,clip:{name:"idle",durationSec:.9,fps:6,loop:!0,keyframes:[{t:0,pose:{pelvisOffset:[0,0,0],torsoYaw:-.14,torsoPitch:.06,leftFoot:[-.4,.8,0],rightFoot:[.5,-.7,0],leftHand:[.8,1.2,1.2],rightHand:[-.6,1,1.2],weaponAngle:.25}},{t:.5,pose:{pelvisOffset:[0,0,-.35],torsoYaw:-.08,torsoPitch:.1,leftFoot:[-.4,.8,0],rightFoot:[.5,-.7,0],leftHand:[.8,1.3,1.4],rightHand:[-.6,1.1,1.4],weaponAngle:.2}},{t:1,pose:{pelvisOffset:[0,0,0],torsoYaw:-.14,torsoPitch:.06,leftFoot:[-.4,.8,0],rightFoot:[.5,-.7,0],leftHand:[.8,1.2,1.2],rightHand:[-.6,1,1.2],weaponAngle:.25}}]}},{key:"run",frameCount:5,smearTrails:!1,clip:{name:"run",durationSec:.45,fps:12,loop:!0,keyframes:[{t:0,pose:{pelvisOffset:[0,0,-.4],torsoYaw:.18,torsoPitch:.26,leftFoot:[-.2,2.2,.4],rightFoot:[.2,-2.1,.8],leftHand:[-.4,1.6,1.2],rightHand:[.4,-1.6,.4],weaponAngle:.85}},{t:.25,pose:{pelvisOffset:[0,0,.25],torsoYaw:0,torsoPitch:.22,leftFoot:[-.2,.2,0],rightFoot:[.2,.2,1.3],leftHand:[0,.4,.9],rightHand:[.6,-1.2,.5],weaponAngle:.92}},{t:.5,pose:{pelvisOffset:[0,0,-.4],torsoYaw:-.18,torsoPitch:.26,leftFoot:[-.2,-2.1,.8],rightFoot:[.2,2.2,.4],leftHand:[.2,-1.2,.8],rightHand:[.2,-1.8,.6],weaponAngle:.82}},{t:.75,pose:{pelvisOffset:[0,0,.25],torsoYaw:0,torsoPitch:.22,leftFoot:[-.2,.2,1.3],rightFoot:[.2,.2,0],leftHand:[0,.5,1],rightHand:[.5,-1.3,.5],weaponAngle:.9}},{t:1,pose:{pelvisOffset:[0,0,-.4],torsoYaw:.18,torsoPitch:.26,leftFoot:[-.2,2.2,.4],rightFoot:[.2,-2.1,.8],leftHand:[-.4,1.6,1.2],rightHand:[.4,-1.6,.4],weaponAngle:.85}}]}},{key:"slash",frameCount:5,smearTrails:!0,clip:{name:"slash",durationSec:.34,fps:15,loop:!1,keyframes:[{t:0,pose:{pelvisOffset:[0,-.4,-.5],torsoYaw:-.65,torsoPitch:.12,leftFoot:[-.5,1.2,0],rightFoot:[.6,-1.2,0],leftHand:[1.4,1.2,2.8],rightHand:[-.4,.6,3.8],weaponAngle:-.55,weaponSwing:0,smearArc:0}},{t:.42,pose:{pelvisOffset:[0,.5,-.7],torsoYaw:.32,torsoPitch:.24,leftFoot:[-.6,1.8,0],rightFoot:[.6,-1.2,0],leftHand:[1,1.6,1.8],rightHand:[-1.4,1.4,2],weaponAngle:.38,weaponSwing:1.15,smearArc:1.35}},{t:.72,pose:{pelvisOffset:[0,.7,-.6],torsoYaw:.82,torsoPitch:.2,leftFoot:[-.6,1.8,0],rightFoot:[.7,-1,0],leftHand:[-.2,.8,1.2],rightHand:[-2.4,.8,.8],weaponAngle:.72,weaponSwing:.75,smearArc:.95}},{t:1,pose:{pelvisOffset:[0,.2,-.2],torsoYaw:.35,torsoPitch:.1,leftFoot:[-.4,1,0],rightFoot:[.5,-.8,0],leftHand:[.5,1,1.2],rightHand:[-1.2,.8,1],weaponAngle:.45,weaponSwing:0,smearArc:0}}]}},{key:"whirl",frameCount:6,smearTrails:!0,clip:{name:"whirl",durationSec:.42,fps:15,loop:!1,keyframes:[{t:0,pose:{pelvisOffset:[0,0,-.8],torsoYaw:0,torsoPitch:.18,leftFoot:[-.8,.9,0],rightFoot:[.8,-.9,0],leftHand:[.4,1.2,1.8],rightHand:[-.8,1,1.8],weaponAngle:.45,weaponSwing:1.2,smearArc:1.5}},{t:.33,pose:{pelvisOffset:[0,0,-.9],torsoYaw:Math.PI*.68,torsoPitch:.22,leftFoot:[-.6,-.6,.2],rightFoot:[.6,.6,.2],leftHand:[.2,.8,1.8],rightHand:[-.8,.8,1.8],weaponAngle:.48,weaponSwing:1.35,smearArc:1.65}},{t:.66,pose:{pelvisOffset:[0,0,-.8],torsoYaw:Math.PI*1.35,torsoPitch:.2,leftFoot:[.4,-.8,.2],rightFoot:[-.4,.8,.2],leftHand:[.2,.8,1.8],rightHand:[-.8,.8,1.8],weaponAngle:.48,weaponSwing:1.35,smearArc:1.65}},{t:1,pose:{pelvisOffset:[0,0,-.4],torsoYaw:Math.PI*2,torsoPitch:.12,leftFoot:[-.5,.8,0],rightFoot:[.5,-.8,0],leftHand:[.6,1,1.4],rightHand:[-.8,.9,1.4],weaponAngle:.36,weaponSwing:.65,smearArc:.8}}]}},{key:"guard",frameCount:2,smearTrails:!1,clip:{name:"guard",durationSec:.25,fps:8,loop:!0,keyframes:[{t:0,pose:{pelvisOffset:[0,-.3,-.9],torsoYaw:-.28,torsoPitch:.08,leftFoot:[-.7,1.2,0],rightFoot:[.8,-1.1,0],leftHand:[1.4,1.6,3],rightHand:[-1.4,1.6,3.4],weaponAngle:-.68}},{t:1,pose:{pelvisOffset:[0,-.3,-1.05],torsoYaw:-.24,torsoPitch:.1,leftFoot:[-.7,1.2,0],rightFoot:[.8,-1.1,0],leftHand:[1.5,1.7,3.2],rightHand:[-1.3,1.7,3.5],weaponAngle:-.64}}]}},{key:"dash",frameCount:2,smearTrails:!1,clip:{name:"dash",durationSec:.2,fps:10,loop:!1,keyframes:[{t:0,pose:{pelvisOffset:[0,.5,-1.7],torsoYaw:.22,torsoPitch:.48,leftFoot:[-.5,2,0],rightFoot:[.6,-2.2,.3],leftHand:[.4,1.4,.8],rightHand:[.6,-1.8,.6],weaponAngle:.92}},{t:1,pose:{pelvisOffset:[0,.8,-1.9],torsoYaw:.28,torsoPitch:.54,leftFoot:[-.5,2.2,0],rightFoot:[.6,-2.4,.5],leftHand:[.2,1.6,.6],rightHand:[.8,-2,.4],weaponAngle:.98}}]}},{key:"hurt",frameCount:2,smearTrails:!1,clip:{name:"hurt",durationSec:.22,fps:10,loop:!1,keyframes:[{t:0,pose:{pelvisOffset:[0,-.7,-.6],torsoYaw:-.35,torsoPitch:-.32,leftFoot:[-.6,.8,0],rightFoot:[.6,-1,0],leftHand:[-1.2,.4,2.2],rightHand:[1.2,-.4,1.8],weaponAngle:.35}},{t:1,pose:{pelvisOffset:[0,-.9,-.8],torsoYaw:-.45,torsoPitch:-.38,leftFoot:[-.6,.6,0],rightFoot:[.7,-1.2,0],leftHand:[-1.4,.2,2.4],rightHand:[1.4,-.6,1.5],weaponAngle:.48}}]}}]),p=ml(),v=Ca(n,p,"bandit",[{key:"idle",frameCount:3,smearTrails:!1,clip:{name:"idle",durationSec:.9,fps:6,loop:!0,keyframes:[{t:0,pose:{pelvisOffset:[0,0,-.5],torsoYaw:-.18,torsoPitch:.14,leftFoot:[-.7,.8,0],rightFoot:[.7,-.8,0],leftHand:[-.3,1,1],rightHand:[.3,.6,.8],weaponAngle:.52}},{t:.5,pose:{pelvisOffset:[0,0,-.85],torsoYaw:-.1,torsoPitch:.18,leftFoot:[-.7,.8,0],rightFoot:[.7,-.8,0],leftHand:[-.2,1.1,1.2],rightHand:[.2,.8,1],weaponAngle:.46}},{t:1,pose:{pelvisOffset:[0,0,-.5],torsoYaw:-.18,torsoPitch:.14,leftFoot:[-.7,.8,0],rightFoot:[.7,-.8,0],leftHand:[-.3,1,1],rightHand:[.3,.6,.8],weaponAngle:.52}}]}},{key:"run",frameCount:5,smearTrails:!1,clip:{name:"run",durationSec:.48,fps:12,loop:!0,keyframes:[{t:0,pose:{pelvisOffset:[0,0,-.6],torsoYaw:.22,torsoPitch:.3,leftFoot:[-.3,2,.4],rightFoot:[.3,-1.9,.7],leftHand:[-.4,1.4,1.4],rightHand:[.6,-1,1.2],weaponAngle:.78}},{t:.25,pose:{pelvisOffset:[0,0,.1],torsoYaw:0,torsoPitch:.26,leftFoot:[-.3,.2,0],rightFoot:[.3,.2,1.2],leftHand:[0,.5,1.1],rightHand:[.5,-.8,1.1],weaponAngle:.82}},{t:.5,pose:{pelvisOffset:[0,0,-.6],torsoYaw:-.22,torsoPitch:.3,leftFoot:[-.3,-1.9,.7],rightFoot:[.3,2,.4],leftHand:[.3,-1,.9],rightHand:[.2,-1.2,1.3],weaponAngle:.75}},{t:.75,pose:{pelvisOffset:[0,0,.1],torsoYaw:0,torsoPitch:.26,leftFoot:[-.3,.2,1.2],rightFoot:[.3,.2,0],leftHand:[0,.5,1.1],rightHand:[.4,-.8,1.1],weaponAngle:.8}},{t:1,pose:{pelvisOffset:[0,0,-.6],torsoYaw:.22,torsoPitch:.3,leftFoot:[-.3,2,.4],rightFoot:[.3,-1.9,.7],leftHand:[-.4,1.4,1.4],rightHand:[.6,-1,1.2],weaponAngle:.78}}]}},{key:"windup",frameCount:2,smearTrails:!1,clip:{name:"windup",durationSec:.35,fps:8,loop:!1,keyframes:[{t:0,pose:{pelvisOffset:[0,-.4,-.7],torsoYaw:-.58,torsoPitch:-.14,leftFoot:[-.7,1.1,0],rightFoot:[.7,-1.2,0],leftHand:[1,.6,3.8],rightHand:[-.6,-.4,4.6],weaponAngle:-.78}},{t:1,pose:{pelvisOffset:[0,-.6,-.9],torsoYaw:-.76,torsoPitch:-.22,leftFoot:[-.7,1.2,0],rightFoot:[.8,-1.3,0],leftHand:[1.2,.4,4.2],rightHand:[-.8,-.6,5],weaponAngle:-.92}}]}},{key:"slash",frameCount:4,smearTrails:!0,clip:{name:"slash",durationSec:.32,fps:14,loop:!1,keyframes:[{t:0,pose:{pelvisOffset:[0,-.2,-.7],torsoYaw:-.5,torsoPitch:0,leftFoot:[-.7,1.2,0],rightFoot:[.7,-1.1,0],leftHand:[1,.8,3.6],rightHand:[-.6,.2,4.2],weaponAngle:-.62,weaponSwing:0,smearArc:0}},{t:.45,pose:{pelvisOffset:[0,.6,-.9],torsoYaw:.42,torsoPitch:.32,leftFoot:[-.6,1.8,0],rightFoot:[.7,-1.2,0],leftHand:[.6,1.2,1.8],rightHand:[-1.4,1.4,1.6],weaponAngle:.44,weaponSwing:1.2,smearArc:1.35}},{t:1,pose:{pelvisOffset:[0,.8,-1],torsoYaw:.78,torsoPitch:.34,leftFoot:[-.6,1.8,0],rightFoot:[.7,-1.1,0],leftHand:[-.2,.8,1],rightHand:[-2.2,.8,.6],weaponAngle:.78,weaponSwing:.6,smearArc:.75}}]}},{key:"stun",frameCount:2,smearTrails:!1,clip:{name:"stun",durationSec:.3,fps:8,loop:!0,keyframes:[{t:0,pose:{pelvisOffset:[0,-.8,-.5],torsoYaw:.48,torsoPitch:-.34,leftFoot:[-.7,.7,0],rightFoot:[.8,-1.1,0],leftHand:[-1.4,-.2,2.6],rightHand:[1.6,-.8,2.4],weaponAngle:-.15}},{t:1,pose:{pelvisOffset:[0,-1,-.7],torsoYaw:.32,torsoPitch:-.4,leftFoot:[-.7,.6,0],rightFoot:[.8,-1.2,0],leftHand:[-1.6,-.4,2.2],rightHand:[1.8,-1,2],weaponAngle:.05}}]}},{key:"down",frameCount:2,smearTrails:!1,clip:{name:"down",durationSec:.35,fps:6,loop:!1,keyframes:[{t:0,pose:{pelvisOffset:[0,-.5,-2.8],torsoYaw:.25,torsoPitch:.56,leftFoot:[-.9,-1.4,0],rightFoot:[.9,-1.2,0],leftHand:[-.8,.8,-.4],rightHand:[.6,.4,-.4],weaponAngle:.45}},{t:1,pose:{pelvisOffset:[0,-.8,-3.5],torsoYaw:.35,torsoPitch:.72,leftFoot:[-1.1,-1.7,0],rightFoot:[1.1,-1.5,0],leftHand:[-1,.9,-.5],rightHand:[.6,.5,-.3],weaponAngle:.48}}]}}]);return{shrineId:t.id,toriiId:i.id,lanternId:e.id,fenceId:s.id,bannerCrimsonId:o.id,bannerGoldId:a.id,grassId:r.id,pampasId:c.id,mapleCrimson:l,mapleAmber:h,pine:f,rock:d,roninClips:{idle:x.idle,run:x.run,slash:x.slash,whirl:x.whirl,guard:x.guard,dash:x.dash,hurt:x.hurt},banditClips:{idle:v.idle,run:v.run,windup:v.windup,slash:v.slash,stun:v.stun,down:v.down}}}var ce=[0,-19],za=8.4,ee=[0,-4.5],Ee=[0,17.5],pl=11.5,xl=1.8,vl=36,Ba=1.65,Te=Math.PI*2;function Cn(n){return n<0?0:n>1?1:n}function Rn(n){return n-Math.floor(n)}function Bs(n,t){let i=Rn(n*.1031),e=Rn(t*.103),s=i*(e+33.33)+e*(i+33.33);return i+=s,e+=s,Rn((i+e)*i)}function vi(n,t,i){let e=i>1e-6?1/i:1,s=n*e,o=t*e,a=Math.floor(s),r=Math.floor(o),c=s-a,l=o-r,h=c*c*(3-2*c),f=l*l*(3-2*l),d=Bs(a,r),m=Bs(a+1,r),x=Bs(a,r+1),p=Bs(a+1,r+1);return d+(m-d)*h+(x-d)*f+(d-m-x+p)*h*f}function ti(n){if(n<=ce[1])return ce[0];let t=n-ce[1],i=Cn((t-14)/14);return ce[0]+5.8*Math.sin(t*Te/56)*i}function bi(n){return pl+xl*Math.sin(n*Te/vl)}function _s(n,t){return t<ce[1]?Math.hypot(n-ce[0],t-ce[1])-2:Math.abs(n-ti(t))-1.95}function Is(n,t){return Math.hypot(n-ce[0],t-ce[1])-za}function yi(n,t){return Math.abs(t-bi(n))-Ba}function Fa(n,t){return vi(n+31.1,t+5.7,9.5)*.68+vi(n+1.8,t+23.4,3.2)*.32}function yl(n){let t=n|0||1831565813;return t===0&&(t=1831565813),()=>(t^=t<<13,t^=t>>>17,t^=t<<5,(t>>>0)/4294967296)}function Us(n,t,i){let e=Cn(i);return[Math.round(n[0]+(t[0]-n[0])*e),Math.round(n[1]+(t[1]-n[1])*e),Math.round(n[2]+(t[2]-n[2])*e)]}var La=[185,206,142],bl=[214,198,134],gl=[148,176,122],ka=[246,232,198],Ml=[232,210,162],wl=[255,242,214],Sl=[255,178,86],Tl=[255,162,74];function _a(n=2026){let t=yl(n^1327217884),i=[],e=[],s=[],o=[],a=[],r=(W,k,N)=>{a.push([W,k,N])};i.push({id:"shrine_main",assetKind:"shrine",pos:[0,0,-23],yaw:0,scale:1,solid:!0,colliderHalf:[2.35,2.24,1.95]}),r(0,-23,3.6),i.push({id:"torii_gate",assetKind:"torii",pos:[ee[0],0,ee[1]],yaw:0,scale:1,solid:!1}),r(ee[0]-1.26,ee[1],1.15),r(ee[0]+1.26,ee[1],1.15);let c=za+.6,l=14,h=.48,f=Te-h*2;for(let W=0;W<l;W++){let k=W/(l-1),N=h+k*f,q=ce[0]+Math.sin(N)*c,K=ce[1]+Math.cos(N)*c;i.push({id:`fence_${W}`,assetKind:"fence",pos:[q,0,K],yaw:N,scale:1.16,solid:!0,colliderHalf:[1.52,.78,.36]}),r(q,K,1.65)}let d=ti(3.2),m=ti(8.2),x=ti(14.8),p=ti(21.5),v=[[-3.2,-20],[3.2,-20],[-3.8,-11.5],[3.8,-11.5],[-3.1,-2.5],[3.1,-2.5],[d-2.8,3.2],[d+2.8,3.2],[m-2.9,8.2],[m+2.9,8.2],[x-2.8,14.8],[x+2.8,14.8],[p-3.2,21.5],[p+3.2,21.5],[-7.2,-21.5],[7.2,-21.5]];for(let W=0;W<v.length;W++){let[k,N]=v[W],q=`lantern_${W}`,K=k<0?Math.PI*.5:-Math.PI*.5;i.push({id:q,assetKind:"lantern",pos:[k,0,N],yaw:K,scale:1,solid:!0,colliderHalf:[.54,1.21,.54]}),e.push({id:q,pos:[k,0,N],lightPos:[k,1.95,N],radius:10.5,color:(W&1)===0?Sl:Tl,intensity:1.55,blinkRuleIndex:W%4}),r(k,N,1.15)}let u=[{id:"banner_torii_w",kind:"banner_crimson",x:-4.4,z:-4.3,yaw:.12},{id:"banner_torii_e",kind:"banner_gold",x:4.4,z:-4.3,yaw:-.12},{id:"banner_shrine_w",kind:"banner_gold",x:-4.6,z:-21.2,yaw:.24},{id:"banner_shrine_e",kind:"banner_crimson",x:4.6,z:-21.2,yaw:-.24}];for(let W of u)i.push({id:W.id,assetKind:W.kind,pos:[W.x,0,W.z],yaw:W.yaw,scale:1,sway:.28,solid:!0,colliderHalf:[.36,1.4,.36]}),r(W.x,W.z,.9);let M=[[-1.4,-1.2],[1.8,2.2],[-5,-6.8],[5,-6.8],[-5,-14.8],[5,-14.8],[-5.2,-19.2],[5.2,-19.2],[-13.5,4.5],[13.5,3.8],[-12.2,-9.8],[12.6,-10.4]],T=[{x:-11.2,z:-28.2,kind:"maple_amber",scale:1.28},{x:-7.4,z:-30.8,kind:"maple_crimson",scale:1.28},{x:-3.2,z:-32.6,kind:"maple_crimson",scale:1},{x:.6,z:-33.4,kind:"maple_amber",scale:1.28},{x:4.6,z:-32.2,kind:"maple_crimson",scale:1.28},{x:8.6,z:-30.2,kind:"maple_amber",scale:1},{x:11.8,z:-28,kind:"maple_crimson",scale:1.28}];for(let W=0;W<T.length;W++){let k=T[W],N=t()*Te,q=.08+t()*.04;i.push({id:`grove_maple_${W}`,assetKind:k.kind,pos:[k.x,0,k.z],yaw:N,scale:k.scale,sway:q,solid:!0,colliderHalf:[.58*k.scale,2.1*k.scale,.58*k.scale]}),o.push([k.x,k.z]),s.push([k.x,2.9*k.scale,k.z]),r(k.x,k.z,1.8*k.scale)}let w=(W,k,N)=>{if(Math.hypot(W-Ee[0],k-Ee[1])<5)return!1;for(let q=0;q<M.length;q++)if(Math.hypot(W-M[q][0],k-M[q][1])<N)return!1;return!0},y=(W,k,N)=>{for(let q=0;q<a.length;q++){let K=a[q];if(Math.hypot(W-K[0],k-K[1])<K[2]+N)return!1}return!0},g=54,b=0;for(let W=0;W<2400&&b<g;W++){let k=(t()*2-1)*44.5,N=(t()*2-1)*44.5;if(_s(k,N)<4.8||yi(k,N)<3.2||Is(k,N)<3.4||!w(k,N,3.6)||!y(k,N,2.2))continue;let q=!1;for(let et=0;et<o.length;et++)if(Math.hypot(k-o[et][0],N-o[et][1])<5.2){q=!0;break}if(q)continue;let K=t(),nt=N<4?.56:.36,Y=K<nt*.56?"maple_crimson":K<nt?"maple_amber":"pine",O=t()<.45?1.28:1,at=t()*Te,tt=.08+t()*.04;i.push({id:`field_tree_${b}`,assetKind:Y,pos:[k,0,N],yaw:at,scale:O,sway:tt,solid:!0,colliderHalf:[.56*O,2.1*O,.56*O]}),o.push([k,N]),r(k,N,1.5*O),(Y==="maple_crimson"||Y==="maple_amber")&&s.push([k,2.9*O,N]),b++}let S=36,E=392/S;for(let W=0;W<S;W++){let k=(W+.35+(t()-.5)*.25)*E,N=48+t()*3.8,q=0,K=0;k<98?(q=-49+k,K=-N):k<196?(q=N,K=-49+(k-98)):k<294?(q=49-(k-196),K=N):(q=-N,K=49-(k-294)),Math.abs(K-bi(q))<2.8&&(K+=K>=bi(q)?3.2:-3.2),K>44&&Math.abs(q-ti(K))<3.4&&(q+=q>=ti(K)?4.2:-4.2);let nt=t(),Y=nt<.62?"pine":nt<.82?"maple_crimson":"maple_amber",O=t()<.55?1.28:1;i.push({id:`perim_tree_${W}`,assetKind:Y,pos:[q,0,K],yaw:t()*Te,scale:O,sway:.08+t()*.03,solid:!0,colliderHalf:[.62*O,2.2*O,.62*O]}),(Y==="maple_crimson"||Y==="maple_amber")&&s.push([q,2.9*O,K]),r(q,K,1.5*O)}let D=18,R=0;for(let W=0;W<900&&R<D;W++){let k,N;if(R<6){k=(t()*2-1)*36;let K=t()<.5?-1:1;N=bi(k)+K*(Ba+1.1+t()*2.2)}else k=(t()*2-1)*43,N=(t()*2-1)*43;if(_s(k,N)<2.2||yi(k,N)<.85||Is(k,N)<1.6||!w(k,N,3)||!y(k,N,1.3))continue;let q=t()<.45?1.35:1;i.push({id:`rock_${R}`,assetKind:"rock",pos:[k,0,N],yaw:t()*Te,scale:q,solid:!0,colliderHalf:[.68*q,.54*q,.68*q]}),r(k,N,1.2*q),R++}let A=[],C=[],P=-48,L=48,B=.51,_=(W,k,N)=>{for(let q=0;q<a.length;q++){let K=a[q],nt=W-K[0],Y=k-K[1],O=K[2]*.78+N;if(nt*nt+Y*Y<O*O)return!1}return!0};for(let W=P;W<=L;W+=B)for(let k=P;k<=L;k+=B){let N=k+(t()-.5)*.44,q=W+(t()-.5)*.44;if(_s(N,q)<=.35||Is(N,q)<=.4||yi(N,q)<=.35||!_(N,q,.05)||Fa(N,q)<=.24)continue;let nt=vi(N+11.4,q-19.2,11),Y=vi(N-7.3,q+14.8,3.8),O=Cn(nt*.72+Y*.28),at=O<.5?Us(gl,La,O*2):Us(La,bl,(O-.5)*2);A.push({pos:[N,0,q],scale:.85+t()*.45,yaw:t()*Te,sway:-.95,tint:at,phase:t()*Te})}let I=-47,U=47,V=.74;for(let W=I;W<=U;W+=V)for(let k=I;k<=U;k+=V){let N=k+(t()-.5)*.78,q=W+(t()-.5)*.78,K=_s(N,q),nt=Is(N,q),Y=yi(N,q);if(K<=.65||nt<=.75||Y<=.45||!_(N,q,.25))continue;let O=Fa(N,q),at=vi(N-21.5,q+13.7,7.6),tt=K>1.8&&K<11,et=Y>1.5&&Y<7,ht=0;if(tt&&O>.34?ht=.82:et&&O>.32?ht=.78:O>.46&&at>.44?ht=.62:O>.56&&(ht=.32),ht<=0||t()>ht)continue;let wt=vi(N+42.2,q-8.1,8.5),Rt=wt<.48?Us(Ml,ka,wt/.48):Us(ka,wl,(wt-.48)/.52);C.push({pos:[N,0,q],scale:.92+t()*.52,yaw:t()*Te,sway:-1.12,tint:Rt,phase:t()*Te})}return{props:i,lanterns:e,grassTufts:A,pampasTufts:C,banditSpawns:M,mapleCanopyCenters:s}}var Al=120,Dl=1/Al,We=Math.PI*2,Ua=Math.PI/180,Na=0,Wa=42,Va=21,Ha=16,Xa=68,Oa=10,Ga=40,Pn=.46,qi=.44,Ns=9.2,qa=20,Ya=4.6,Za=8,Rl=6,Fn=16,Cl=84,Pl=24,Fl=96,Ln=["guard","dash","whirl","gale","slash"],kn=[{period:2.3,phase:0,dutyCycle:.92,offDim:.86},{period:2.75,phase:.65,dutyCycle:.92,offDim:.86},{period:3.2,phase:1.4,dutyCycle:.92,offDim:.86},{period:3.7,phase:2.25,dutyCycle:.92,offDim:.86}],zn={dusk:{timeOfDay:.56,sunAzimuthDeg:224,sunElevationDeg:23,fogDensity:.28,wind:{dir:[.86,.51],strength:.85,gustLen:26,gustSpeed:9.5,flutterFreq:5.8},weather:{rain:0,mist:.16,mistBaseY:0,mistFalloff:.18,wetness:.12,groundY:0},lanternIntensityScale:1,lanternIntensityOverride:null,fireflyBoost:1},moon:{timeOfDay:.88,sunAzimuthDeg:145,sunElevationDeg:34,fogDensity:.42,wind:{dir:[.86,.51],strength:.65,gustLen:26,gustSpeed:8.2,flutterFreq:5.2},weather:{rain:0,mist:.42,mistBaseY:0,mistFalloff:.14,wetness:.18,groundY:0},lanternIntensityScale:1,lanternIntensityOverride:2.15,fireflyBoost:1.35},rain:{timeOfDay:.68,sunAzimuthDeg:210,sunElevationDeg:18,fogDensity:.48,wind:{dir:[.86,.51],strength:1.35,gustLen:24,gustSpeed:14.5,flutterFreq:7},weather:{rain:.78,mist:.34,mistBaseY:0,mistFalloff:.15,wetness:.72,groundY:0},lanternIntensityScale:1.15,lanternIntensityOverride:null,fireflyBoost:.45}};function Ze(n){return[-Math.sin(n),-Math.cos(n)]}function le(n,t){return Math.atan2(-n,-t)}function gi(n){return ts([0,1,0],n)}function $a(n){let t=n%360;return t>180&&(t-=360),t<=-180&&(t+=360),t===0?0:t}function he(n,t,i,e,s){let o=n.length;if(o<=1)return n[0]??"";if(e){let c=Math.floor(Math.max(0,t)*s)%o;return n[c]}let a=i>1e-5?Z(t/i,0,.9999):0,r=Math.min(o-1,Math.floor(a*o));return n[r]}function Ll(n,t,i){switch(n){case"shrine":return{assetId:i.shrineId,entityScale:t,isTree:!1};case"torii":return{assetId:i.toriiId,entityScale:t,isTree:!1};case"lantern":return{assetId:i.lanternId,entityScale:t,isTree:!1};case"fence":return{assetId:i.fenceId,entityScale:t,isTree:!1};case"banner_crimson":case"bannerCrimson":return{assetId:i.bannerCrimsonId,entityScale:t,isTree:!1};case"banner_gold":case"bannerGold":return{assetId:i.bannerGoldId,entityScale:t,isTree:!1};case"maple_crimson":case"mapleCrimson":return{assetId:i.mapleCrimson.pickId(t),entityScale:1,isTree:!0};case"maple_amber":case"mapleAmber":return{assetId:i.mapleAmber.pickId(t),entityScale:1,isTree:!0};case"pine":return{assetId:i.pine.pickId(t),entityScale:1,isTree:!0};case"rock":return{assetId:i.rock.pickId(t),entityScale:1,isTree:!1};default:return{assetId:i.rock.pickId(t),entityScale:1,isTree:!1}}}function kl(n){n.input.setBindings("left",[{kind:"key",code:"KeyA"},{kind:"key",code:"ArrowLeft"},{kind:"gamepadButton",index:14},{kind:"gamepadAxis",index:0,sign:-1},{kind:"touchAxis",axis:"x",sign:-1}]),n.input.setBindings("right",[{kind:"key",code:"KeyD"},{kind:"key",code:"ArrowRight"},{kind:"gamepadButton",index:15},{kind:"gamepadAxis",index:0,sign:1},{kind:"touchAxis",axis:"x",sign:1}]),n.input.setBindings("up",[{kind:"key",code:"KeyW"},{kind:"key",code:"ArrowUp"},{kind:"gamepadButton",index:12},{kind:"gamepadAxis",index:1,sign:-1},{kind:"touchAxis",axis:"y",sign:-1}]),n.input.setBindings("down",[{kind:"key",code:"KeyS"},{kind:"key",code:"ArrowDown"},{kind:"gamepadButton",index:13},{kind:"gamepadAxis",index:1,sign:1},{kind:"touchAxis",axis:"y",sign:1}]),n.input.setBindings("slash",[{kind:"key",code:"KeyJ"},{kind:"key",code:"Space"},{kind:"gamepadButton",index:2},{kind:"touchButton",action:"slash"}]),n.input.setBindings("dash",[{kind:"key",code:"KeyK"},{kind:"key",code:"ShiftLeft"},{kind:"key",code:"ShiftRight"},{kind:"gamepadButton",index:1},{kind:"touchButton",action:"dash"}]),n.input.setBindings("whirl",[{kind:"key",code:"Digit1"},{kind:"key",code:"KeyQ"},{kind:"gamepadButton",index:3},{kind:"touchButton",action:"whirl"}]),n.input.setBindings("gale",[{kind:"key",code:"Digit2"},{kind:"key",code:"KeyE"},{kind:"gamepadButton",index:5},{kind:"touchButton",action:"gale"}]),n.input.setBindings("guard",[{kind:"key",code:"Digit3"},{kind:"key",code:"KeyF"},{kind:"gamepadButton",index:4},{kind:"touchButton",action:"guard"}])}function zl(n){n.audio.defineFoley("swing",{kind:"air",durationSec:.16,pitchHz:860,gain:.65,brightness:.75,seed:11}),n.audio.defineFoley("swing_foe",{kind:"air",durationSec:.18,pitchHz:620,gain:.55,brightness:.6,seed:12}),n.audio.defineFoley("hit",{kind:"thump",durationSec:.16,pitchHz:125,gain:.82,brightness:.62,seed:13}),n.audio.defineFoley("kill",{kind:"steel",durationSec:.36,pitchHz:520,gain:.85,brightness:.8,decay:3.8,seed:14}),n.audio.defineFoley("hurt",{kind:"thump",durationSec:.2,pitchHz:92,gain:.8,brightness:.4,seed:15}),n.audio.defineFoley("parry",{kind:"steel",durationSec:.42,pitchHz:940,gain:.92,brightness:.95,decay:3.2,seed:16}),n.audio.defineFoley("dash",{kind:"air",durationSec:.14,pitchHz:1120,gain:.55,brightness:.82,seed:17}),n.audio.defineFoley("whirl",{kind:"air",durationSec:.34,pitchHz:760,gain:.78,brightness:.85,seed:18}),n.audio.defineFoley("gale",{kind:"air",durationSec:.32,pitchHz:1280,gain:.75,brightness:.9,seed:19}),n.audio.defineFoley("guard",{kind:"steel",durationSec:.14,pitchHz:780,gain:.5,brightness:.7,decay:8.5,seed:20}),n.audio.defineFoley("step",{kind:"thump",durationSec:.07,pitchHz:98,gain:.32,brightness:.3,seed:21}),n.audio.defineFoley("wave",{kind:"steel",durationSec:.5,pitchHz:440,gain:.7,brightness:.85,decay:2.6,seed:22})}function Bl(n,t){let i=Math.max(.1,n.period),e=n.phase??0,s=Z(n.dutyCycle??.92,.05,1),o=Z(n.offDim??.86,0,1),r=((t+e)%i+i)%i/i,c=.96+.04*Math.sin((t+e)*7.3);return(r<=s?1:o)*c}function ja(n={}){let t=n.seed??2026,i=n.enableFoliage!==!1,e=Ma({seed:t,loop:{fixedDt:Dl,maxSubSteps:8},physics:{groundY:0,cellSize:4},input:{headless:!1,mergeDefaults:!1},audio:{headless:!1}}),s=e.rng.sim.getState(),o=e.rng.fx.getState();kl(e),zl(e);let a=Pa(e.world),r=_a(t),c=e.world.doc;c.style="hd-2d",c.aaMode="voxel-dda",c.samples=8,c.terrain={enabled:!0,seed:t,maxHeight:0,scale:1,waveTime:0,terraceSteps:0},c.shadows={enabled:!0,extent:40,strength:.56,bias:1.5},c.blinkTable=kn.map(F=>({...F})),c.splitCompare={enabled:!1,splitX:.5,leftMode:"legacy",rightMode:"voxel-dda"},c.lighting.shadeStyle="toon-aa",c.lighting.outlineWidth=1.25,c.lighting.selfShadow=!0;let l=new Map,h=(F,H)=>{let j=`${F}:${H?"T":"S"}`,ot=l.get(j);if(ot)return ot;let z=e.world.getAsset(F);if(!z){let yt=[.5,1,.5];return l.set(j,yt),yt}let it=H?[0,Math.max(1,Math.floor(z.h*.28))]:void 0,ut=va(z,it),rt=[ut.halfExtents[0],ut.halfExtents[1],ut.halfExtents[2]];return l.set(j,rt),rt},f=new Set,d=[];for(let F=0;F<r.props.length;F++){let H=r.props[F],j=Ll(H.assetKind,H.scale,a),ot=gi(H.yaw),z={id:H.id,assetId:j.assetId,pos:[H.pos[0],H.pos[1],H.pos[2]],rot:ot,scale:j.entityScale,static:!0,castShadow:!0,outline:!0,tag:H.assetKind};if(H.sway!==void 0&&H.sway!==0&&(z.sway=H.sway),d.push({op:"spawn",entity:z}),f.add(H.id),H.solid&&H.assetKind!=="torii"){let it=h(j.assetId,j.isTree),ut=it[0]*j.entityScale,rt=Math.max(1,it[1]*j.entityScale),yt=it[2]*j.entityScale;j.isTree&&H.colliderHalf&&(ut=Math.min(ut,H.colliderHalf[0]),yt=Math.min(yt,H.colliderHalf[2])),e.physics.addBody({id:`col_${H.id}`,entityId:H.id,kind:"static",shape:{type:"obb2d",halfExtents:[ut,rt,yt],yaw:H.yaw},pos:[H.pos[0],H.pos[1]+rt,H.pos[2]],rot:ot,layer:Yt,tag:H.assetKind})}}for(let F=0;F<r.lanterns.length;F++){let H=r.lanterns[F];if(f.has(H.id))continue;let j=H.pos[0]<0?Math.PI*.5:-Math.PI*.5,ot=gi(j);d.push({op:"spawn",entity:{id:H.id,assetId:a.lanternId,pos:[H.pos[0],H.pos[1],H.pos[2]],rot:ot,scale:1,static:!0,castShadow:!0,outline:!0,tag:"lantern"}}),f.add(H.id);let z=h(a.lanternId,!1),it=Math.max(1,z[1]);e.physics.addBody({id:`col_${H.id}`,entityId:H.id,kind:"static",shape:{type:"obb2d",halfExtents:[z[0],it,z[2]],yaw:j},pos:[H.pos[0],H.pos[1]+it,H.pos[2]],rot:ot,layer:Yt,tag:"lantern"})}e.physics.addBody({id:"col_torii_pillar_l",kind:"static",shape:{type:"obb2d",halfExtents:[.38,2.2,.38],yaw:0},pos:[ee[0]-1.55,1.8,ee[1]],layer:Yt,tag:"torii_pillar"}),e.physics.addBody({id:"col_torii_pillar_r",kind:"static",shape:{type:"obb2d",halfExtents:[.38,2.2,.38],yaw:0},pos:[ee[0]+1.55,1.8,ee[1]],layer:Yt,tag:"torii_pillar"});let m=54-4.5,x=1.5,p=4,v=56;e.physics.addBody({id:"col_border_n",kind:"static",shape:{type:"obb2d",halfExtents:[v,p,x],yaw:0},pos:[0,p,-(m+x)],layer:Yt,tag:"border"}),e.physics.addBody({id:"col_border_s",kind:"static",shape:{type:"obb2d",halfExtents:[v,p,x],yaw:0},pos:[0,p,m+x],layer:Yt,tag:"border"}),e.physics.addBody({id:"col_border_w",kind:"static",shape:{type:"obb2d",halfExtents:[x,p,v],yaw:0},pos:[-(m+x),p,0],layer:Yt,tag:"border"}),e.physics.addBody({id:"col_border_e",kind:"static",shape:{type:"obb2d",halfExtents:[x,p,v],yaw:0},pos:[m+x,p,0],layer:Yt,tag:"border"});let u={pos:[Ee[0],0,Ee[1]],yaw:0,hp:6,maxHp:6,spirit:2,maxSpirit:3,state:"idle",stateElapsed:0,stateDuration:0,animTime:0,hitCount:0,comboStep:0,dashDirX:0,dashDirZ:-1,dashSmokeAcc:0,dashCooldown:0,invulnTimer:0,guardParryTimer:0,hitFlashTimer:0,knockVel:[0,0,0]};d.push({op:"spawn",entity:{id:"ronin",assetId:a.roninClips.idle[0],pos:[u.pos[0],0,u.pos[2]],rot:gi(u.yaw),scale:1,aaPriority:"hero",castShadow:!0,outline:!0,cutoutExempt:!0,tag:"player"}}),e.world.applyPatch(d,!1),e.physics.addBody({id:"ronin",entityId:"ronin",kind:"kinematic",shape:{type:"capsule",radius:Pn,halfHeight:.44},pos:[u.pos[0],.9,u.pos[2]],layer:Wi,mask:Yt|mi,tag:"player"});let M=new Ds({width:64,depth:64,cellSize:1.7,originX:-54.4,originZ:-54.4});M.bakeFromPhysics(e.physics,{inflate:.35}),M.stampBox(ee[0]-.9,ee[1]-.9,ee[0]+.9,ee[1]+.9,!1);let[T,w]=M.worldToCell(Ee[0],Ee[1]);M.setBlocked(T,w,!1);let[y,g]=M.worldToCell(ce[0],ce[1]);M.setBlocked(y,g,!1);let b=i?r.grassTufts.length+r.pampasTufts.length:0;i?c.foliageFields=[{id:"field_grass",assetId:a.grassId,tufts:r.grassTufts,crossedFins:!0,castShadow:!0,revision:1},{id:"field_pampas",assetId:a.pampasId,tufts:r.pampasTufts,crossedFins:!0,castShadow:!0,revision:1}]:c.foliageFields=[];let S=!1,E=!1,D=0,R=0,A=0,C=1,P=0,L="dusk",B=!1,_=null,I=0,U=Na,V=Wa,W=Va,k=[0,1.3,6.5],N=new Cs({decay:16,snapPx:.03}),q=[0,0],K=0,nt=0,Y=null,O=new Rs({maxEngaged:2,ringRadius:4.5,swingGapSec:.55}),at=[],tt=[],et=[],ht=[],wt=[],Rt=[],Ct=[[214,56,46],[232,82,52],[242,134,56],[194,42,40]],Et=(F,H)=>{let j=r.mapleCanopyCenters;if(j.length>0){let ot=j[e.rng.fx.int(0,j.length-1)],z=e.rng.fx.range(0,We),it=e.rng.fx.range(.4,3.4);F.pos[0]=ot[0]+Math.cos(z)*it,F.pos[1]=H?e.rng.fx.range(.5,ot[1]+2.2):ot[1]+e.rng.fx.range(.2,2.4),F.pos[2]=ot[2]+Math.sin(z)*it}else F.pos[0]=e.rng.fx.range(-32,32),F.pos[1]=H?e.rng.fx.range(.6,5.5):e.rng.fx.range(3.5,6.2),F.pos[2]=e.rng.fx.range(-32,26);F.vy=e.rng.fx.range(.42,.88),F.phase=e.rng.fx.range(0,We),F.spin=e.rng.fx.range(0,We),F.spinSpeed=e.rng.fx.range(-3.2,3.2),F.scale=e.rng.fx.range(.32,.54),F.color=Ct[e.rng.fx.int(0,Ct.length-1)]};for(let F=0;F<Cl;F++){let H={pos:[0,2,0],vy:.6,phase:0,spin:0,spinSpeed:1,scale:.4,color:Ct[0]};Et(H,!0),Rt.push(H)}let St=[];for(let F=0;F<Pl;F++)if(F<r.lanterns.length&&F<14){let H=r.lanterns[F];St.push({baseX:H.pos[0]+e.rng.fx.range(-2.2,2.2),baseY:e.rng.fx.range(.75,2.25),baseZ:H.pos[2]+e.rng.fx.range(-2.2,2.2),orbitR:e.rng.fx.range(.55,1.5),speed:e.rng.fx.range(.7,1.45),phase:e.rng.fx.range(0,We),scale:e.rng.fx.range(.24,.38)})}else{let H=e.rng.fx.range(-26,26),j=bi(H)+e.rng.fx.range(-2.4,2.4);St.push({baseX:H,baseY:e.rng.fx.range(.65,1.85),baseZ:j,orbitR:e.rng.fx.range(.7,1.9),speed:e.rng.fx.range(.65,1.35),phase:e.rng.fx.range(0,We),scale:e.rng.fx.range(.24,.38)})}let Dt=e.audio.createStrideTracker(1.6,F=>{let H=yi(F[0],F[2])<0;e.audio.play("step",{volume:H?.38:.3,pitch:H?1.28:1,pitchJitter:.08,gainJitter:.08,pos:F})}),gt=(F,H=2)=>{_=F,I=H},ft=(F,H,j,ot,z)=>{ht.length>=Rl&&ht.shift(),ht.push({pos:[F[0],F[1],F[2]],color:[H[0],H[1],H[2]],radius:j,intensity:ot,age:0,duration:Math.max(.04,z)})},mt=F=>{wt.length>=Fl&&wt.shift(),wt.push({...F,age:0})},J=(F,H,j,ot=4,z=10)=>{for(let it=0;it<H;it++){let ut=e.rng.fx.range(0,We),rt=e.rng.fx.range(ot,z),yt=e.rng.fx.range(2.2,6.2);mt({pos:[F[0]+e.rng.fx.range(-.18,.18),F[1]+e.rng.fx.range(-.15,.2),F[2]+e.rng.fx.range(-.18,.18)],vel:[Math.cos(ut)*rt,yt,Math.sin(ut)*rt],gravity:-18,drag:3.5,scaleStart:e.rng.fx.range(.45,.8),scaleEnd:.06,spin:e.rng.fx.range(0,We),spinVel:e.rng.fx.range(-6,6),color:j,alphaStart:1,alphaEnd:0,shape:"spark",additive:!0,glow:1,lit:!1,depthBias:.45,life:e.rng.fx.range(.18,.34)})}},$=(F,H=[212,200,178])=>{mt({pos:[F[0]+e.rng.fx.range(-.22,.22),F[1]+e.rng.fx.range(.12,.32),F[2]+e.rng.fx.range(-.22,.22)],vel:[e.rng.fx.range(-.9,.9),e.rng.fx.range(.6,1.4),e.rng.fx.range(-.9,.9)],gravity:.5,drag:4,scaleStart:.55,scaleEnd:1.25,spin:e.rng.fx.range(0,We),spinVel:e.rng.fx.range(-1.5,1.5),color:H,alphaStart:.58,alphaEnd:0,shape:"smoke",additive:!1,glow:0,lit:!0,depthBias:.25,life:e.rng.fx.range(.28,.45)})},lt=(F,H,j,ot,z=0,it=.16)=>{let[ut,rt]=Ze(H);mt({pos:[F[0]+ut*1.15,F[1]+1.05,F[2]+rt*1.15],vel:[ut*1.8,.2,rt*1.8],gravity:0,drag:6,scaleStart:j,scaleEnd:j*1.22,spin:z,spinVel:z>=0?4.5:-4.5,color:ot,alphaStart:.98,alphaEnd:0,shape:"slash",additive:!0,glow:.95,lit:!1,depthBias:.55,life:it})},ct=F=>{let H=zn[L],j=[];for(let ot=0;ot<r.lanterns.length;ot++){let z=r.lanterns[ot],it=kn[z.blinkRuleIndex%kn.length],ut=H.lanternIntensityOverride!==null?H.lanternIntensityOverride:z.intensity*H.lanternIntensityScale,rt=Bl(it,F+ot*.17);j.push({pos:[z.lightPos[0],z.lightPos[1],z.lightPos[2]],radius:z.radius,color:[z.color[0],z.color[1],z.color[2]],intensity:Number((ut*rt).toFixed(3))})}for(let ot=0;ot<ht.length;ot++){let z=ht[ot],it=Z(1-z.age/z.duration,0,1),ut=it*it;ut<=.01||j.push({pos:[z.pos[0],z.pos[1],z.pos[2]],radius:z.radius,color:z.color,intensity:z.intensity*ut})}c.lighting.pointLights=j},vt=F=>{L=F;let H=zn[F];c.lighting.timeOfDay=H.timeOfDay,c.lighting.sunAzimuthDeg=H.sunAzimuthDeg,c.lighting.sunElevationDeg=H.sunElevationDeg,c.lighting.fogDensity=H.fogDensity,c.wind={dir:[H.wind.dir[0],H.wind.dir[1]],strength:H.wind.strength,gustLen:H.wind.gustLen,gustSpeed:H.wind.gustSpeed,flutterFreq:H.wind.flutterFreq},c.weather={rain:H.weather.rain,mist:H.weather.mist,mistBaseY:H.weather.mistBaseY,mistFalloff:H.weather.mistFalloff,wetness:H.weather.wetness,groundY:H.weather.groundY},ct(c.time),e.audio.syncWeatherFromWorld(e.world,u.pos,S?.78:.48)},xt=(F,H=!1)=>{let j=c.time,ot,z,it,ut=U;if(!S)ot=Math.sin(j*.22)*1.6,z=1.35,it=5.5+Math.cos(j*.18)*1.1,ut=U+Math.sin(j*.16)*6.5;else{let[be,Ti]=Ze(u.yaw);ot=u.pos[0]+be*.65,z=1.2,it=u.pos[2]+Ti*.65}if(H)k[0]=ot,k[1]=z,k[2]=it;else{let be=S?8.5:3.2;k[0]=Ji(k[0],ot,be,F),k[1]=Ji(k[1],z,be,F),k[2]=Ji(k[2],it,be,F)}let[rt,yt]=N.step(F,q),Q=ut*Ua,X=V*Ua,dt=Math.cos(X)*W,At=Math.cos(Q),Lt=-Math.sin(Q),Pt=k[0]+At*rt,Gt=k[1]+yt*.65,Bt=k[2]+Lt*rt;c.camera.mode="free",c.camera.fovDeg=38,c.camera.near=.5,c.camera.far=260,c.camera.up=[0,1,0],c.camera.target=[Pt,Gt,Bt],c.camera.pos=[Pt+Math.sin(Q)*dt,Gt+Math.sin(X)*W,Bt+Math.cos(Q)*dt];let Fe=-Math.sin(Q),se=-Math.cos(Q);e.audio.setListener(u.pos,[Fe,0,se],[0,1,0])},Mt=F=>{let H=at[F];O.releaseSlot(H.id),e.physics.removeBody(H.id),e.world.applyPatch([{op:"remove",entityId:H.id}],!1),at.splice(F,1)},kt=()=>{for(;at.length>0;)Mt(at.length-1);O.clear()},Tt=()=>{let F=0;for(let H=0;H<at.length;H++)at[H].state!=="down"&&F++;return F},zt=F=>{D=F;let H=Math.min(6,2+F),j=Tt(),ot=Math.max(0,H-j);if(ot===0)return;let z=r.banditSpawns.map((rt,yt)=>{let Q=Math.hypot(rt[0]-u.pos[0],rt[1]-u.pos[2]),dt=Q>=9.5&&Q<=20.5?Math.abs(Q-14.5):Math.abs(Q-14.5)+18,At=e.rng.sim.range(0,3.2);return{pt:rt,idx:yt,score:dt+At}});z.sort((rt,yt)=>rt.score!==yt.score?rt.score-yt.score:rt.idx-yt.idx);let it=[],ut=F<=1?2:3;for(let rt=0;rt<ot;rt++){let yt=z[rt%z.length],Q=yt.pt[0]+e.rng.sim.range(-.6,.6),X=yt.pt[1]+e.rng.sim.range(-.6,.6),dt=e.physics.pushOut([Q,.9,X],qi+.12,[0,1.8],Yt);Q=dt.pos[0],X=dt.pos[2];let At=`bandit_${C++}`,Lt=le(u.pos[0]-Q,u.pos[2]-X),Pt={id:At,pos:[Q,0,X],yaw:Lt,hp:ut,maxHp:ut,state:"run",stateElapsed:0,stateDuration:0,animTime:e.rng.sim.range(0,1.5),hitFired:!1,attackCooldown:e.rng.sim.range(.2,.65),hitFlashTimer:0,knockVel:[0,0,0],path:[],pathIndex:0,pathTimer:0,telegraphPulse:0};at.push(Pt),it.push({op:"spawn",entity:{id:At,assetId:a.banditClips.idle[0],pos:[Q,0,X],rot:gi(Lt),scale:1,castShadow:!0,outline:!0,tag:"enemy"}}),e.physics.addBody({id:At,entityId:At,kind:"kinematic",shape:{type:"capsule",radius:qi,halfHeight:.44},pos:[Q,.9,X],layer:mi,mask:Yt|Wi,tag:"enemy"})}it.length>0&&e.world.applyPatch(it,!1),gt(F===1?"WAVE 1 \xB7 DEFEND THE SHRINE":`WAVE ${F}`,1.75),e.audio.play("wave",{volume:.62,pos:u.pos})},de=(F,H,j,ot,z,it,ut,rt)=>{if(F.state==="down")return!1;let yt=F.state==="stun"?Math.max(H,2):H;F.hp=Math.max(0,F.hp-yt),F.hitFlashTimer=.14;let Q=F.pos[0]-j[0],X=F.pos[2]-j[2],dt=Math.hypot(Q,X),At=dt>1e-4?Q/dt:-Math.sin(u.yaw),Lt=dt>1e-4?X/dt:-Math.cos(u.yaw);F.knockVel[0]=At*ot,F.knockVel[2]=Lt*ot,ut>0&&(u.spirit=Math.min(u.maxSpirit,u.spirit+ut));let Pt=[F.pos[0],1.05,F.pos[2]];return F.hp<=0?(F.state="down",F.stateElapsed=0,F.stateDuration=1.85,R+=1,O.releaseSlot(F.id),e.physics.removeBody(F.id),e.freezeSim(it),N.trigger(rt+.18),e.audio.play("kill",{volume:.8,pitchJitter:.06,pos:F.pos}),J(Pt,10,[255,206,112],5,12),ft(Pt,[255,190,96],6.5,2.2,.2),!0):(F.state==="windup"&&(F.state="run",F.stateElapsed=0,F.attackCooldown=Math.max(F.attackCooldown,.55)),e.freezeSim(z),N.trigger(rt),e.audio.play("hit",{volume:.78,pitchJitter:.08,pos:F.pos}),J(Pt,6,[255,224,148],4,9.5),ft(Pt,[255,188,108],5.2,1.5,.14),!1)},Jt=F=>{if(u.state==="dead")return;if(u.state==="guard"){let z=[(u.pos[0]+F.pos[0])*.5,1.15,(u.pos[2]+F.pos[2])*.5];if(u.guardParryTimer>0){A+=1,u.spirit=Math.min(u.maxSpirit,u.spirit+1),u.guardParryTimer=0,u.stateElapsed=Math.max(u.stateElapsed,.24),u.invulnTimer=Math.max(u.invulnTimer,.35),F.state="stun",F.stateElapsed=0,F.stateDuration=1.1,F.hitFired=!0,F.hitFlashTimer=.22,O.releaseSlot(F.id);let it=F.pos[0]-u.pos[0],ut=F.pos[2]-u.pos[2],rt=Math.hypot(it,ut)||1;F.knockVel[0]=it/rt*8.5,F.knockVel[2]=ut/rt*8.5,e.freezeSim(10),N.trigger(.55),e.audio.play("parry",{volume:.9,pitchJitter:.04,pos:z}),J(z,12,[255,232,120],5.5,13),mt({pos:z,vel:[0,.2,0],gravity:0,drag:2,scaleStart:.8,scaleEnd:3.1,spin:0,spinVel:0,color:[255,224,126],alphaStart:.95,alphaEnd:0,shape:"orb",additive:!0,glow:1,lit:!1,depthBias:.6,life:.24}),ft(z,[255,232,138],8.5,2.8,.24),gt("PERFECT PARRY!",1.2)}else{let it=u.pos[0]-F.pos[0],ut=u.pos[2]-F.pos[2],rt=Math.hypot(it,ut)||1;u.knockVel[0]=it/rt*4.5,u.knockVel[2]=ut/rt*4.5,e.audio.play("guard",{volume:.65,pos:z}),J(z,5,[220,234,255],3,7),ft(z,[210,228,255],4.5,1.2,.12)}return}if(u.invulnTimer>0)return;u.hp=Math.max(0,u.hp-1),u.hitFlashTimer=.18,u.invulnTimer=.65;let H=u.pos[0]-F.pos[0],j=u.pos[2]-F.pos[2],ot=Math.hypot(H,j)||1;u.knockVel[0]=H/ot*9,u.knockVel[2]=j/ot*9,e.freezeSim(6),N.trigger(.45),e.audio.play("hurt",{volume:.82,pos:u.pos}),J([u.pos[0],1,u.pos[2]],7,[255,92,76],4,9),ft([u.pos[0],1.1,u.pos[2]],[255,84,68],5.5,1.8,.18),u.hp<=0?(u.state="dead",u.stateElapsed=0,u.stateDuration=1,E=!0,gt("FALLEN IN THE REEDS",10)):(u.state="hurt",u.stateElapsed=0,u.stateDuration=.22)},Ot=()=>{let[F,H]=e.input.vector2WorldXZ(c.camera,"left","right","up","down"),j=F,ot=H;if(Math.abs(K)>1e-4||Math.abs(nt)>1e-4){let it=c.camera,ut=it.target[0]-it.pos[0],rt=it.target[2]-it.pos[2],yt=Math.hypot(ut,rt);yt>1e-6?(ut/=yt,rt/=yt):(ut=0,rt=-1);let Q=-rt,X=ut,dt=-nt;j+=Q*K+ut*dt,ot+=X*K+rt*dt}let z=Math.hypot(j,ot);return z>1&&(j/=z,ot/=z),[j,ot]},Nt=()=>{let F=[];for(let H=0;H<at.length;H++){let j=at[H];j.state!=="down"&&F.push({id:j.id,pos:j.pos,radius:qi})}return F},Ie=(F,H,j)=>{let ot=Math.hypot(H[0],H[1])>.15,[z,it]=Ze(u.yaw),ut=j||(ot?H:[z,it]);if(F==="guard"){if(u.state="guard",u.stateElapsed=0,u.stateDuration=.4,u.guardParryTimer=.24,u.hitCount=0,j)u.yaw=le(j[0],j[1]);else{let X=Ps(u.pos,ut,Nt(),6,-.4);X&&(u.yaw=le(X.pos[0]-u.pos[0],X.pos[2]-u.pos[2]))}e.audio.play("guard",{volume:.52,pos:u.pos});let[yt,Q]=Ze(u.yaw);return mt({pos:[u.pos[0]+yt*.7,1.05,u.pos[2]+Q*.7],vel:[0,.1,0],gravity:0,drag:5,scaleStart:.7,scaleEnd:.95,spin:0,spinVel:2,color:[216,232,255],alphaStart:.8,alphaEnd:0,shape:"spark",additive:!0,glow:.85,lit:!1,depthBias:.45,life:.16}),!0}if(F==="dash"){if(u.dashCooldown>0)return!1;let yt=Math.hypot(ut[0],ut[1]),Q=yt>1e-4?ut[0]/yt:z,X=yt>1e-4?ut[1]/yt:it;return u.state="dash",u.stateElapsed=0,u.stateDuration=.16,u.dashDirX=Q,u.dashDirZ=X,u.dashSmokeAcc=0,u.dashCooldown=.45,u.invulnTimer=Math.max(u.invulnTimer,.2),u.yaw=le(Q,X),e.audio.play("dash",{volume:.62,pitchJitter:.06,pos:u.pos}),$(u.pos),!0}if(F==="whirl")return u.spirit<1?!1:(u.spirit=Math.max(0,u.spirit-1),u.state="whirl",u.stateElapsed=0,u.stateDuration=.48,u.hitCount=0,e.audio.play("whirl",{volume:.76,pos:u.pos}),et.push({pos:[u.pos[0],.4,u.pos[2]],age:0,duration:.48,startRadius:1.3,endRadius:5.8}),ft([u.pos[0],1.2,u.pos[2]],[255,168,86],8.2,2.2,.36),!0);if(F==="gale"){if(u.spirit<1)return!1;u.spirit=Math.max(0,u.spirit-1);let yt=Ps(u.pos,ut,Nt(),14,.35),Q=ut[0],X=ut[1];yt&&(Q=yt.pos[0]-u.pos[0],X=yt.pos[2]-u.pos[2]);let dt=Math.hypot(Q,X);return dt>1e-4?(Q/=dt,X/=dt):(Q=z,X=it),u.yaw=le(Q,X),u.state="slash",u.stateElapsed=0,u.stateDuration=.22,u.hitCount=1,tt.push({pos:[u.pos[0]+Q*1,.75,u.pos[2]+X*1],dirX:Q,dirZ:X,speed:19,traveled:0,maxRange:16,hitIds:new Set,vfxAcc:0}),e.audio.play("gale",{volume:.76,pos:u.pos}),lt(u.pos,u.yaw,2.2,[142,246,206],.25,.22),ft([u.pos[0]+Q*1.5,1.1,u.pos[2]+X*1.5],[136,242,204],7.5,2,.24),!0}let rt=Ps(u.pos,ut,Nt(),4.8,.35);return rt?u.yaw=le(rt.pos[0]-u.pos[0],rt.pos[2]-u.pos[2]):Math.hypot(ut[0],ut[1])>.15&&(u.yaw=le(ut[0],ut[1])),u.state="slash",u.stateElapsed=0,u.stateDuration=.28,u.hitCount=0,u.comboStep=u.comboStep+1&1,!0},Wt=F=>{if(u.animTime+=F,u.dashCooldown>0&&(u.dashCooldown=Math.max(0,u.dashCooldown-F)),u.invulnTimer>0&&(u.invulnTimer=Math.max(0,u.invulnTimer-F)),u.guardParryTimer>0&&(u.guardParryTimer=Math.max(0,u.guardParryTimer-F)),u.hitFlashTimer>0&&(u.hitFlashTimer=Math.max(0,u.hitFlashTimer-F)),Y&&(Y.ttl-=F,Y.ttl<=0&&(Y=null)),An(u.knockVel,Za,F),!S||u.state==="dead"){Dt.update(u.pos,!1),Ve();return}u.spirit<u.maxSpirit&&(u.spirit=Math.min(u.maxSpirit,u.spirit+.05*F));let H=Ot(),j=Math.hypot(H[0],H[1]);if(u.state==="idle"||u.state==="run"||u.state==="slash"&&u.stateElapsed>=u.stateDuration*.65||u.state==="guard"&&u.stateElapsed>=.18)if(Y){let rt=Y;Ie(rt.kind,H,rt.dirXZ)&&(Y=null,e.input.consumeBuffers(Ln))}else{let rt=e.input.consumeFirstBuffered(Ln,.15,!0);rt&&Ie(rt,H,null)}let z=u.knockVel[0]*F,it=u.knockVel[2]*F,ut=!1;if(u.state==="idle"||u.state==="run")if(j>.08){z+=H[0]*Ns*F,it+=H[1]*Ns*F;let rt=le(H[0],H[1]);u.yaw=Di(u.yaw,rt,18,F),u.state="run",ut=!0}else u.state="idle";else if(u.state==="dash")u.stateElapsed+=F,z+=u.dashDirX*qa*F,it+=u.dashDirZ*qa*F,u.dashSmokeAcc+=F,u.dashSmokeAcc>=.036&&(u.dashSmokeAcc-=.036,$(u.pos)),u.stateElapsed>=u.stateDuration&&(u.state=j>.08?"run":"idle",u.stateElapsed=0);else if(u.state==="slash"){u.stateElapsed+=F;let[rt,yt]=Ze(u.yaw);if(u.stateElapsed<.11&&(z+=rt*5.8*F,it+=yt*5.8*F),u.hitCount===0&&u.stateElapsed>=.08){u.hitCount=1,e.audio.play("swing",{volume:.68,pitchJitter:.07,pos:u.pos});let Q=u.comboStep===0?.55:-.55;lt(u.pos,u.yaw,2.15,[255,240,206],Q,.16),ft([u.pos[0]+rt*1.4,1.15,u.pos[2]+yt*1.4],[255,214,142],5.8,1.45,.14);let X=e.physics.querySector({origin:[u.pos[0],.9,u.pos[2]],dirXZ:[rt,yt],radius:3,halfAngleRad:1.15,yRange:[0,2.2],mask:mi,ignoreId:"ronin",includeStatic:!1});for(let dt=0;dt<X.length;dt++){let At=X[dt].body.id,Lt=at.find(Pt=>Pt.id===At);Lt&&Lt.state!=="down"&&de(Lt,1,u.pos,11,8,16,.25,.35)}}u.stateElapsed>=u.stateDuration&&(u.state=j>.08?"run":"idle",u.stateElapsed=0)}else if(u.state==="whirl"){u.stateElapsed+=F,j>.1&&(z+=H[0]*(Ns*.45)*F,it+=H[1]*(Ns*.45)*F),u.yaw+=We*2.1*F;let rt=u.hitCount===0&&u.stateElapsed>=.1,yt=u.hitCount===1&&u.stateElapsed>=.28;if(rt||yt){u.hitCount+=1;for(let At=0;At<4;At++){let Lt=u.yaw+At*Math.PI*.5;lt(u.pos,Lt,2.35,[255,206,118],At%2===0?.8:-.8,.18)}let[Q,X]=Ze(u.yaw),dt=e.physics.querySector({origin:[u.pos[0],.9,u.pos[2]],dirXZ:[Q,X],radius:3.3,halfAngleRad:Math.PI,yRange:[0,2.2],mask:mi,ignoreId:"ronin",includeStatic:!1});for(let At=0;At<dt.length;At++){let Lt=dt[At].body.id,Pt=at.find(Gt=>Gt.id===Lt);Pt&&Pt.state!=="down"&&de(Pt,1,u.pos,12,6,14,0,.42)}}u.stateElapsed>=u.stateDuration&&(u.state=j>.08?"run":"idle",u.stateElapsed=0)}else u.state==="guard"?(u.stateElapsed+=F,u.stateElapsed>=u.stateDuration&&(u.state=j>.08?"run":"idle",u.stateElapsed=0)):u.state==="hurt"&&(u.stateElapsed+=F,u.stateElapsed>=u.stateDuration&&(u.state="idle",u.stateElapsed=0));if(Math.abs(z)>1e-6||Math.abs(it)>1e-6){let rt=e.physics.moveCircle2D("ronin",[z,it],{radius:Pn,mask:Yt});u.pos[0]=rt.pos[0],u.pos[2]=rt.pos[2]}Dt.update(u.pos,ut)},Ce=F=>{for(let H=tt.length-1;H>=0;H--){let j=tt[H],ot=j.speed*F;j.pos[0]+=j.dirX*ot,j.pos[2]+=j.dirZ*ot,j.traveled+=ot,j.vfxAcc+=F,j.vfxAcc>=.025&&(j.vfxAcc-=.025,mt({pos:[j.pos[0],.95,j.pos[2]],vel:[j.dirX*2,.15,j.dirZ*2],gravity:0,drag:5,scaleStart:2,scaleEnd:2.5,spin:le(j.dirX,j.dirZ)*.25,spinVel:3,color:[148,250,212],alphaStart:.92,alphaEnd:0,shape:"slash",additive:!0,glow:.95,lit:!1,depthBias:.5,life:.12}),$([j.pos[0],.2,j.pos[2]],[204,232,220]));let z=1.65+qi;for(let ut=0;ut<at.length;ut++){let rt=at[ut];if(rt.state==="down"||j.hitIds.has(rt.id))continue;Math.hypot(rt.pos[0]-j.pos[0],rt.pos[2]-j.pos[2])<=z&&(j.hitIds.add(rt.id),de(rt,2,[j.pos[0]-j.dirX,0,j.pos[2]-j.dirZ],10.5,6,12,0,.35))}(Math.abs(j.pos[0])>m||Math.abs(j.pos[2])>m||j.traveled>=j.maxRange)&&tt.splice(H,1)}for(let H=et.length-1;H>=0;H--){let j=et[H];j.age+=F,j.pos[0]=u.pos[0],j.pos[2]=u.pos[2],j.age>=j.duration&&et.splice(H,1)}},Vt=F=>{if(!S)return;let H=c.time,j=[];u.state!=="dead"&&j.push("ronin");for(let ot=at.length-1;ot>=0;ot--){let z=at[ot];if(z.animTime+=F,z.attackCooldown>0&&(z.attackCooldown=Math.max(0,z.attackCooldown-F)),z.hitFlashTimer>0&&(z.hitFlashTimer=Math.max(0,z.hitFlashTimer-F)),z.pathTimer>0&&(z.pathTimer=Math.max(0,z.pathTimer-F)),An(z.knockVel,Za,F),z.state==="down"){z.stateElapsed+=F;let X=e.world.getEntity(z.id);if(X){X.assetId=he(a.banditClips.down,z.stateElapsed,.45,!1,8);let dt=z.stateDuration-.7;X.alpha=z.stateElapsed>dt?Z(1-(z.stateElapsed-dt)/.7,0,1):1,X.tint=[165,160,170,0]}z.stateElapsed>=z.stateDuration&&Mt(ot);continue}j.push(z.id);let it=z.knockVel[0]*F,ut=z.knockVel[2]*F,rt=u.pos[0]-z.pos[0],yt=u.pos[2]-z.pos[2],Q=Math.hypot(rt,yt);if(z.state==="stun")z.stateElapsed+=F,z.stateElapsed>=z.stateDuration&&(z.state="run",z.stateElapsed=0,z.attackCooldown=.5);else if(z.state==="windup"){if(z.stateElapsed+=F,z.telegraphPulse+=F,z.yaw=Di(z.yaw,le(rt,yt),14,F),z.telegraphPulse>=.09){z.telegraphPulse=0;let[X,dt]=Ze(z.yaw);mt({pos:[z.pos[0]+X*.45,2.05,z.pos[2]+dt*.45],vel:[0,.35,0],gravity:0,drag:4,scaleStart:.78,scaleEnd:.18,spin:z.stateElapsed*8,spinVel:4,color:[255,198,72],alphaStart:1,alphaEnd:0,shape:"spark",additive:!0,glow:1,lit:!1,depthBias:.55,life:.14})}z.stateElapsed>=z.stateDuration&&(z.state="slash",z.stateElapsed=0,z.stateDuration=.22,z.hitFired=!1,e.audio.play("swing_foe",{volume:.54,pitchJitter:.08,pos:z.pos}),lt(z.pos,z.yaw,1.85,[255,134,96],-.45,.15))}else if(z.state==="slash"){z.stateElapsed+=F;let[X,dt]=Ze(z.yaw);z.stateElapsed<.09&&(it+=X*5.2*F,ut+=dt*5.2*F),!z.hitFired&&z.stateElapsed>=.06&&(z.hitFired=!0,Q<=2.55&&(Q>1e-4?(rt*X+yt*dt)/Q:1)>=.22&&Jt(z)),z.state==="slash"&&z.stateElapsed>=z.stateDuration&&(z.state="run",z.stateElapsed=0,z.attackCooldown=.68+e.rng.sim.range(0,.36),O.releaseSlot(z.id))}else if(E)z.state="idle";else{(Q<=16||O.count<O.maxEngaged)&&O.requestSlot(z.id,H);let X=O.hasSlot(z.id),dt;if(X?dt=u.pos:dt=O.computeRingPos(z.id,u.pos,z.pos),X&&Q<=2.4&&z.attackCooldown<=0&&O.canSwing(z.id,H))O.recordSwing(z.id,H),z.state="windup",z.stateElapsed=0,z.stateDuration=.38,z.telegraphPulse=.09,z.yaw=le(rt,yt);else{let At=dt[0],Lt=dt[2];if(En(M,z.pos,dt))z.path.length=0;else if((z.pathTimer<=0||z.path.length===0)&&(z.path=ga(M,z.pos,dt,{smooth:!0}),z.pathIndex=z.path.length>1?1:0,z.pathTimer=.42),z.pathIndex<z.path.length){let se=z.path[z.pathIndex];Math.hypot(se[0]-z.pos[0],se[2]-z.pos[2])<1.1&&z.pathIndex+1<z.path.length&&(z.pathIndex+=1),At=z.path[z.pathIndex][0],Lt=z.path[z.pathIndex][2]}let Pt=At-z.pos[0],Gt=Lt-z.pos[2],Bt=Math.hypot(Pt,Gt);if(Bt>(X?1.95:.75)){let se=X?Ya:Ya*.85;it+=Pt/Bt*se*F,ut+=Gt/Bt*se*F,z.yaw=Di(z.yaw,le(Pt,Gt),11,F),z.state="run"}else z.yaw=Di(z.yaw,le(rt,yt),10,F),z.state="idle"}}if(Math.abs(it)>1e-6||Math.abs(ut)>1e-6){let X=e.physics.moveCircle2D(z.id,[it,ut],{radius:qi,mask:Yt});z.pos[0]=X.pos[0],z.pos[2]=X.pos[2]}}if(j.length>1){e.physics.separateCircles(j,2,!0);let ot=e.physics.getBody("ronin");ot&&(u.pos[0]=ot.pos[0],u.pos[2]=ot.pos[2]);for(let z=0;z<at.length;z++){let it=at[z];if(it.state==="down")continue;let ut=e.physics.getBody(it.id);ut&&(it.pos[0]=ut.pos[0],it.pos[2]=ut.pos[2])}}for(let ot=0;ot<at.length;ot++){let z=at[ot];if(z.state==="down")continue;let it=e.world.getEntity(z.id);it&&(it.pos[0]=z.pos[0],it.pos[1]=0,it.pos[2]=z.pos[2],it.rot=gi(z.yaw),z.state==="windup"?it.assetId=he(a.banditClips.windup,z.stateElapsed,z.stateDuration,!1,8):z.state==="slash"?it.assetId=he(a.banditClips.slash,z.stateElapsed,z.stateDuration,!1,14):z.state==="stun"?it.assetId=he(a.banditClips.stun,z.animTime,1,!0,6):z.state==="run"?it.assetId=he(a.banditClips.run,z.animTime,1,!0,11):it.assetId=he(a.banditClips.idle,z.animTime,1,!0,5),z.hitFlashTimer>0?it.tint=[255,255,255,Z(z.hitFlashTimer/.14,0,1)*.85]:z.state==="windup"&&z.stateElapsed>z.stateDuration*.55?it.tint=[255,220,155,.2]:z.state==="stun"?it.tint=[255,232,138,.18]:delete it.tint)}!E&&Tt()===0?(P+=F,P>=1.35&&(P=0,u.hp<u.maxHp&&(u.hp=Math.min(u.maxHp,u.hp+1)),zt(D+1))):P=0},Ve=()=>{let F=e.world.getEntity("ronin");F&&(F.pos[0]=u.pos[0],F.pos[1]=0,F.pos[2]=u.pos[2],F.rot=gi(u.yaw),u.state==="slash"?F.assetId=he(a.roninClips.slash,u.stateElapsed,u.stateDuration,!1,14):u.state==="whirl"?F.assetId=he(a.roninClips.whirl,u.stateElapsed,u.stateDuration,!1,14):u.state==="guard"?F.assetId=he(a.roninClips.guard,u.stateElapsed,u.stateDuration,!1,10):u.state==="dash"?F.assetId=he(a.roninClips.dash,u.stateElapsed,u.stateDuration,!1,12):u.state==="hurt"||u.state==="dead"?F.assetId=he(a.roninClips.hurt,u.stateElapsed,Math.max(.22,u.stateDuration),!1,8):u.state==="run"?F.assetId=he(a.roninClips.run,u.animTime,1,!0,12):F.assetId=he(a.roninClips.idle,u.animTime,1,!0,5),u.hitFlashTimer>0?F.tint=[255,255,255,Z(u.hitFlashTimer/.18,0,1)*.85]:u.state==="guard"&&u.guardParryTimer>0?F.tint=[232,244,255,.22]:delete F.tint)},Pe=F=>{let H=c.time,j=c.wind;for(let Q=ht.length-1;Q>=0;Q--)ht[Q].age+=F,ht[Q].age>=ht[Q].duration&&ht.splice(Q,1);ct(H);let ot=[];ot.push({pos:[u.pos[0],.4,u.pos[2]],radius:u.state==="dash"?2.8:2.1,strength:u.state==="dash"?1.55:1.15,verticalSpan:3.5,treadCutHeight:.38});for(let Q=0;Q<et.length&&ot.length<Fn;Q++){let X=et[Q],dt=Z(X.age/X.duration,0,1);ot.push({pos:[X.pos[0],.4,X.pos[2]],radius:X.startRadius+(X.endRadius-X.startRadius)*dt,strength:2*(1-dt*.45),verticalSpan:4.5,treadCutHeight:.42})}for(let Q=0;Q<tt.length&&ot.length<Fn;Q++){let X=tt[Q];ot.push({pos:[X.pos[0],.4,X.pos[2]],radius:3,strength:1.8,verticalSpan:4.5,treadCutHeight:.4})}for(let Q=0;Q<at.length&&ot.length<Fn;Q++){let X=at[Q];X.state!=="down"&&ot.push({pos:[X.pos[0],.4,X.pos[2]],radius:1.75,strength:.95,verticalSpan:3.5,treadCutHeight:.34})}c.pushers=ot,c.focusCutouts=[{pos:[u.pos[0],1.1,u.pos[2]],radius:1.8,halfHeight:2,innerKeep:.22,mode:"bayer",excludeEntityId:"ronin"}];let z=[],it=Math.hypot(j.dir[0],j.dir[1])||1,ut=j.dir[0]/it,rt=j.dir[1]/it;for(let Q=0;Q<Rt.length;Q++){let X=Rt[Q],At=1.1+Li(X.pos[0],X.pos[2],H,j)*2.8,Lt=Math.sin(H*2.4+X.phase)*.65;X.pos[0]+=(ut*At-rt*Lt)*F,X.pos[2]+=(rt*At+ut*Lt)*F,X.pos[1]-=X.vy*(.7+.3*Math.cos(H*3.1+X.phase))*F,X.spin+=X.spinSpeed*F,(X.pos[1]<.08||Math.abs(X.pos[0])>m+3||Math.abs(X.pos[2])>m+3)&&Et(X,!1),z.push({pos:[X.pos[0],X.pos[1],X.pos[2]],scale:X.scale,spin:X.spin,shape:"leaf",color:X.color,alpha:.92,lit:!0,solid:!1,additive:!1,glow:0,depthBias:.12})}let yt=zn[L].fireflyBoost;for(let Q=0;Q<St.length;Q++){let X=St[Q],dt=H*X.speed+X.phase,At=X.baseX+Math.cos(dt)*X.orbitR,Lt=X.baseY+Math.sin(dt*1.7+X.phase)*.35,Pt=X.baseZ+Math.sin(dt*.9)*X.orbitR,Gt=.45+.55*Math.sin(H*3.2+X.phase*2.1);z.push({pos:[At,Lt,Pt],scale:X.scale*(.85+.25*Gt),shape:"orb",color:[255,224,126],alpha:Z(Gt*.85*yt,.08,1),additive:!0,glow:1,lit:!1,solid:!1,depthBias:.3})}for(let Q=wt.length-1;Q>=0;Q--){let X=wt[Q];if(X.age+=F,X.age>=X.life){wt.splice(Q,1);continue}let dt=Math.exp(-X.drag*F);X.vel[0]*=dt,X.vel[1]=X.vel[1]*dt+X.gravity*F,X.vel[2]*=dt,X.pos[0]+=X.vel[0]*F,X.pos[1]=Math.max(.05,X.pos[1]+X.vel[1]*F),X.pos[2]+=X.vel[2]*F,X.spin+=X.spinVel*F;let At=Z(X.age/X.life,0,1),Lt=X.scaleStart+(X.scaleEnd-X.scaleStart)*At,Pt=X.alphaStart+(X.alphaEnd-X.alphaStart)*At;z.push({pos:[X.pos[0],X.pos[1],X.pos[2]],scale:Lt,spin:X.spin,shape:X.shape,color:X.color,alpha:Pt,additive:X.additive,glow:X.glow,lit:X.lit,solid:!1,depthBias:X.depthBias})}c.billboards=z};e.use({id:"the-field-sim",onAfterStep(F,H){c.terrain.waveTime=c.time,I>0&&(I=Math.max(0,I-F),I===0&&!E&&(_=null)),Wt(F),Ce(F),Vt(F),Ve(),Pe(F),xt(F,!1),(H&3)===0&&e.audio.syncWeatherFromWorld(e.world,u.pos,S?.78:.48)},onHitStopStep(F){xt(F,!1)}}),vt("dusk"),Pe(0),xt(0,!0);let He=F=>{kt(),tt.length=0,et.length=0,ht.length=0,wt.length=0,Y=null,e.loop.reset(0),c.tick=0,c.time=0,c.terrain.waveTime=0,e.rng.sim.setState(s),e.rng.fx.setState(o),e.input.clearInjected(),N.reset(),Dt.reset(),u.pos[0]=Ee[0],u.pos[1]=0,u.pos[2]=Ee[1],u.yaw=0,u.hp=u.maxHp,u.spirit=2,u.state="idle",u.stateElapsed=0,u.stateDuration=0,u.animTime=0,u.hitCount=0,u.comboStep=0,u.dashCooldown=0,u.invulnTimer=0,u.guardParryTimer=0,u.hitFlashTimer=0,u.knockVel[0]=0,u.knockVel[1]=0,u.knockVel[2]=0,e.physics.addBody({id:"ronin",entityId:"ronin",kind:"kinematic",shape:{type:"capsule",radius:Pn,halfHeight:.44},pos:[Ee[0],.9,Ee[1]],layer:Wi,mask:Yt|mi,tag:"player"}),R=0,A=0,D=0,P=0,C=1,E=!1,S=F,_=null,I=0,Ve(),F&&zt(1),Pe(0),xt(0,!0),e.audio.syncWeatherFromWorld(e.world,u.pos,S?.78:.48)},It=()=>{if(E){He(!0);return}S||(S=!0,D=0,P=0,Y=null,e.input.consumeBuffers(Ln),zt(1),e.audio.syncWeatherFromWorld(e.world,u.pos,.78))};return n.autoStart&&(It(),xt(0,!0),Pe(0)),{app:e,nav:M,layout:r,assets:a,startGame:It,restart(){He(!0)},setWeatherPreset(F){vt(F)},setSplitCompare(F,H){c.splitCompare.enabled=!!F,H!==void 0&&Number.isFinite(H)&&(c.splitCompare.splitX=Z(H,.05,.95))},setCameraOrbit(F,H,j){Number.isFinite(F)&&(U=$a(F)),Number.isFinite(H)&&(V=Z(H,Ha,Xa)),Number.isFinite(j)&&(W=Z(j,Oa,Ga)),xt(0,!1)},nudgeCameraOrbit(F,H,j){Number.isFinite(F)&&(U=$a(U+F)),Number.isFinite(H)&&(V=Z(V+H,Ha,Xa)),Number.isFinite(j)&&(W=Z(W+j,Oa,Ga)),xt(0,!1)},resetCamera(){U=Na,V=Wa,W=Va,xt(0,!1)},triggerPointerAction(F,H){if(!S||E)return;let j=F==="parry"?"guard":F,ot=null;if(H){let z=Math.hypot(H[0],H[1]);z>1e-4&&(ot=[H[0]/z,H[1]/z])}Y={kind:j,dirXZ:ot,ttl:.16}},setTouchMove(F,H){let j=Number.isFinite(F)?Z(F,-1,1):0,ot=Number.isFinite(H)?Z(H,-1,1):0,z=Math.hypot(j,ot);z>1&&(j/=z,ot/=z),K=j,nt=ot},setMuted(F){B=!!F,e.audio.muteBus("master",B)},isMuted(){return B},getHudSnapshot(){let F=c.wind?Li(u.pos[0],u.pos[2],c.time,c.wind):0;return{started:S,gameOver:E,hp:u.hp,maxHp:u.maxHp,spirit:Number(u.spirit.toFixed(2)),maxSpirit:u.maxSpirit,wave:D,kills:R,parries:A,aliveBandits:Tt(),totalTufts:b,lanternCount:r.lanterns.length,weather:L,splitEnabled:c.splitCompare.enabled,splitX:c.splitCompare.splitX,cameraYawDeg:Number(U.toFixed(1)),cameraPitchDeg:Number(V.toFixed(1)),cameraDistance:Number(W.toFixed(2)),windGust:Number(F.toFixed(3)),bannerMessage:_,muted:B,roninPos:[u.pos[0],u.pos[1],u.pos[2]]}},step(F){!Number.isFinite(F)||F<=0||e.loop.advance(F,(H,j)=>e.stepFixed(H,j))},stepTicks(F){e.stepTicks(F)},dispose(){e.dispose()}}}var Bn=["dusk","moon","rain"],_n=["ultra","balanced","eco"];function _l(n){return n==="eco"||n==="balanced"||n==="ultra"?n:"ultra"}function pr(n){return n==="dusk"||n==="moon"||n==="rain"?n:null}function Zi(n){if(n===null||n.trim()==="")return null;let t=Number(n);return Number.isFinite(t)?t:null}function xr(n){return n==="ultra"?"Ultra 8x":n==="balanced"?"Bal 4x":"Eco 2x"}var Re=new URLSearchParams(window.location.search),Il=Re.get("demo")==="1",Ht=Re.get("hold")==="1",Ul=Re.get("nohud")==="1",vr=Il||Ht,Nl=Re.get("split")==="1",Wl=Z(Zi(Re.get("splitX"))??.5,.08,.92),Ka=pr(Re.get("weather")),Vl=Math.trunc(Zi(Re.get("seed"))??2026),Qa=Zi(Re.get("yaw")),Ja=Zi(Re.get("pitch")),tr=Zi(Re.get("dist")),Mi=_l(Re.get("quality"));Ul&&document.body.classList.add("nohud");var ue=document.getElementById("c"),er=document.getElementById("titleOverlay"),Hl=document.getElementById("btnEnter"),In=document.getElementById("hpPips"),Xl=document.getElementById("spiritBar"),Ol=document.getElementById("statsLine"),Un=document.getElementById("bannerMsg"),Gl=document.getElementById("gameOverOverlay"),ql=document.getElementById("gameOverStats"),Yl=document.getElementById("btnRestart"),yr=document.getElementById("btnSplit"),Zl=document.getElementById("btnCamReset"),Vn=document.getElementById("btnMute"),br=document.getElementById("perfChip"),$l=document.getElementById("btnAbout"),ie=document.getElementById("aboutModal"),wi=document.getElementById("splitBar"),gr=document.getElementById("splitHandle"),jl=document.getElementById("splitTags"),Si=document.getElementById("touchPad"),Mr=document.getElementById("touchKnob"),Kl=document.getElementById("btnTouchSlash"),Ql=document.getElementById("btnTouchDash"),Jl=document.getElementById("btnTouchParry"),t0=document.getElementById("btnTouchWhirl"),e0=document.getElementById("a11yStatus"),wr=Array.from(document.querySelectorAll("#toolbar button[data-weather]")),Hn=Array.from(Xl.querySelectorAll(".spirit-seg")),i0=Hn.map(n=>n.querySelector(".spirit-seg-fill"));function Ae(n){e0.textContent=n}var pt=ja({seed:Vl,autoStart:vr}),De=new ri(ue,{quality:Mi,background:"terrain",terrainShader:ca,instanceBatching:"aggressive",adaptiveDpr:!Ht,maxDpr:Mi==="ultra"?2:1.5,preserveDrawingBuffer:!0});De.setQuality(Mi,pt.app.world);var s0=De.bindWorld(pt.app.world);De.prewarmAssets(pt.app.world.listAssets());var ir=pt.app.input;typeof ir.attach=="function"&&ir.attach(window);Ka&&pt.setWeatherPreset(Ka);Nl&&pt.setSplitCompare(!0,Wl);if(Qa!==null||Ja!==null||tr!==null){let n=pt.getHudSnapshot();pt.setCameraOrbit(Qa??n.cameraYawDeg,Ja??n.cameraPitchDeg,tr??n.cameraDistance)}var sr=null,nr=null,or=-1,Nn=-1,ar="",rr="",cr=null,lr=null,hr="",ur=null,dr="",fr="",Wn=0;function $n(n,t){let i=Z(t,.08,.92),e=`${(i*100).toFixed(2)}%`;lr!==n&&(lr=n,yr.setAttribute("aria-pressed",n?"true":"false"),wi.classList.toggle("active",n),jl.classList.toggle("active",n)),hr!==e&&(hr=e,document.documentElement.style.setProperty("--split-x",e),gr.setAttribute("aria-valuenow",String(Math.round(i*100))))}function jn(n=!1){let t=De.getStats(),e=`${t.fps>0?`${t.fps} FPS | `:""}${xr(Mi)}`;(n||e!==fr)&&(fr=e,br.textContent=e)}function _e(n=!1){let t=pt.getHudSnapshot();if((n||t.started!==sr)&&(sr=t.started,er.classList.toggle("hidden",t.started),er.setAttribute("aria-hidden",t.started?"true":"false"),document.body.classList.toggle("playing",t.started)),(n||t.gameOver!==nr)&&(nr=t.gameOver,Gl.classList.toggle("visible",t.gameOver),document.body.classList.toggle("gameover",t.gameOver),t.gameOver&&(ql.textContent=`Wave ${t.wave}  |  ${t.kills} Defeated  |  ${t.parries} Parries`,Ae(`Fallen in the reeds. Wave ${t.wave}, ${t.kills} defeated.`))),n||t.hp!==or||t.maxHp!==Nn){let l=Math.max(1,Math.round(t.maxHp)),h=Z(Math.round(t.hp),0,l);if(l!==Nn){In.replaceChildren();for(let f=0;f<l;f++){let d=document.createElement("span");d.className=f<h?"hp-pip filled":"hp-pip",In.appendChild(d)}}else{let f=In.children;for(let d=0;d<f.length;d++)f[d].classList.toggle("filled",d<h)}or=h,Nn=l}let i=Math.max(.001,t.maxSpirit),e=Z(t.spirit/i,0,1),s=Hn.length,o=e*s,a=`${Math.round(o*100)}`;if(n||a!==ar){ar=a;for(let l=0;l<s;l++){let h=Z(o-l,0,1);i0[l].style.width=`${(h*100).toFixed(1)}%`,Hn[l].classList.toggle("full",h>=.999)}}let r=`Wave ${t.wave} \xB7 ${t.kills} Defeated \xB7 ${t.parries} Parries`;if((n||r!==rr)&&(rr=r,Ol.textContent=r),n||t.weather!==cr){cr=t.weather;for(let l of wr)l.setAttribute("aria-pressed",l.dataset.weather===t.weather?"true":"false")}$n(t.splitEnabled,t.splitX),(n||t.muted!==ur)&&(ur=t.muted,Vn.setAttribute("aria-pressed",t.muted?"true":"false"),Vn.textContent=t.muted?"Muted":"Sound On");let c=t.bannerMessage||"";(n||c!==dr)&&(dr=c,c?(Un.textContent=c,Un.classList.add("show"),Ae(c)):Un.classList.remove("show")),n&&jn(!0)}function jt(){De.render(pt.app.world),_e(!0)}function Sr(){pt.app.audio.unlock(),pt.getHudSnapshot().started||pt.startGame(),_e(!0),Ht&&jt(),Ae("Entered The Field. Combat started.")}function Tr(n){Mi=n,De.setQuality(n,pt.app.world),jn(!0),Ht&&jt(),Ae(`Anti-aliasing quality set to ${xr(n)}`)}function Er(){let n=pt.getHudSnapshot(),t=!n.splitEnabled,i=n.splitX>=.08&&n.splitX<=.92?n.splitX:.5;pt.setSplitCompare(t,i),_e(!0),Ht&&jt(),Ae(t?"Retro 1x vs 8x RGSS AA split curtain enabled.":"Split curtain disabled.")}function n0(){let n=pt.getHudSnapshot().weather,t=Bn.indexOf(n),i=Bn[(t+1)%Bn.length];pt.setWeatherPreset(i),_e(!0),Ht&&jt(),Ae(`Weather set to ${i}`)}function Ar(){let n=!pt.isMuted();pt.setMuted(n),n||pt.app.audio.unlock(),_e(!0),Ae(n?"Audio muted.":"Audio enabled.")}function o0(){pt.app.input.clearHeldDevices(),ie.open||ie.showModal()}Hl.addEventListener("click",Sr);Yl.addEventListener("click",()=>{pt.app.audio.unlock(),pt.restart(),_e(!0),Ht&&jt(),Ae("Restarted combat.")});yr.addEventListener("click",Er);for(let n of wr)n.addEventListener("click",()=>{let t=pr(n.dataset.weather??null);t&&(pt.setWeatherPreset(t),_e(!0),Ht&&jt(),Ae(`Weather set to ${t}`))});Zl.addEventListener("click",()=>{pt.resetCamera(),Ht&&jt(),Ae("Camera reset.")});Vn.addEventListener("click",Ar);br.addEventListener("click",()=>{let n=_n.indexOf(Mi),t=_n[(n+1)%_n.length];Tr(t)});$l.addEventListener("click",o0);ie.addEventListener("close",()=>{ie.returnValue="",pt.app.input.clearHeldDevices()});if(!("closedBy"in HTMLDialogElement.prototype)){let n=(i,e)=>{let s=e.getBoundingClientRect();return i.clientX<s.left||i.clientX>s.right||i.clientY<s.top||i.clientY>s.bottom},t=!1;ie.addEventListener("pointerdown",i=>{t=n(i,ie)}),ie.addEventListener("pointerup",i=>{t&&n(i,ie)&&ie.close(),t=!1})}var Hs=!1;function Dr(n){let t=ue.getBoundingClientRect(),i=t.width>0?t.width:Math.max(1,window.innerWidth),e=Z((n-t.left)/i,.08,.92);pt.setSplitCompare(!0,e),$n(!0,e),Ht&&jt()}wi.addEventListener("pointerdown",n=>{n.stopPropagation(),Hs=!0,wi.setPointerCapture(n.pointerId),Dr(n.clientX)});wi.addEventListener("pointermove",n=>{Hs&&(n.stopPropagation(),Dr(n.clientX))});wi.addEventListener("pointerup",()=>{Hs=!1});wi.addEventListener("pointercancel",()=>{Hs=!1});gr.addEventListener("keydown",n=>{let t=pt.getHudSnapshot();if(t.splitEnabled&&(n.key==="ArrowLeft"||n.key==="ArrowRight")){n.preventDefault();let i=n.key==="ArrowLeft"?-.04:.04,e=Z(t.splitX+i,.08,.92);pt.setSplitCompare(!0,e),$n(!0,e),Ht&&jt()}});var Be=new Map,Ws=null,Rr=0,Cr=0,Xn=0,On=0,Gn=0,$e=!1,qn=0,Yn=0,Zn=0;function Pr(){if(Be.size<2)return null;let n=Be.values(),t=n.next().value,i=n.next().value;return!t||!i?null:{dist:Math.hypot(i.x-t.x,i.y-t.y),midX:(t.x+i.x)*.5,midY:(t.y+i.y)*.5}}ue.addEventListener("contextmenu",n=>{n.preventDefault()});ue.addEventListener("pointerdown",n=>{if(!ie.open){pt.getHudSnapshot().started&&pt.app.audio.unlock(),Be.set(n.pointerId,{x:n.clientX,y:n.clientY});try{ue.setPointerCapture(n.pointerId)}catch{}if(Be.size===1)Ws=n.pointerId,Rr=Xn=n.clientX,Cr=On=n.clientY,Gn=n.button,$e=n.altKey||n.button===1,$e&&ue.classList.add("orbiting");else if(Be.size===2){$e=!0,ue.classList.add("orbiting");let t=Pr();t&&(qn=t.dist,Yn=t.midX,Zn=t.midY)}}});ue.addEventListener("pointermove",n=>{if(!Be.has(n.pointerId))return;if(Be.set(n.pointerId,{x:n.clientX,y:n.clientY}),Be.size>=2){let e=Pr();if(e){let s=e.midX-Yn,o=e.midY-Zn,a=e.dist-qn;Yn=e.midX,Zn=e.midY,qn=e.dist,pt.nudgeCameraOrbit(-s*.32,o*.22,-a*.05),Ht&&jt()}return}if(n.pointerId!==Ws)return;let t=n.clientX-Xn,i=n.clientY-On;Xn=n.clientX,On=n.clientY,!$e&&Math.hypot(n.clientX-Rr,n.clientY-Cr)>6&&($e=!0,ue.classList.add("orbiting")),$e&&(pt.nudgeCameraOrbit(-t*.32,i*.22,0),Ht&&jt())});function Fr(n,t){let i=n.pointerId===Ws;if(Be.delete(n.pointerId),Be.size===0&&ue.classList.remove("orbiting"),i){if(t&&!$e&&!ie.open){let e=pt.getHudSnapshot();e.started&&!e.gameOver&&(Gn===0?pt.triggerPointerAction("slash"):Gn===2&&pt.triggerPointerAction("dash"))}Ws=null,$e=!1}}ue.addEventListener("pointerup",n=>Fr(n,!0));ue.addEventListener("pointercancel",n=>Fr(n,!1));ue.addEventListener("wheel",n=>{ie.open||(n.preventDefault(),pt.nudgeCameraOrbit(0,0,n.deltaY*.015),Ht&&jt())},{passive:!1});var Xs=!1,Os=!1;window.addEventListener("keydown",n=>{ie.open&&n.code!=="Escape"&&n.code!=="Tab"&&n.code!=="Enter"&&n.code!=="Space"&&n.stopPropagation()},{capture:!0});window.addEventListener("keydown",n=>{if(ie.open)return;let t=n.target,i=t?.tagName;if(i==="INPUT"||i==="TEXTAREA"||i==="SELECT")return;let e=t instanceof HTMLButtonElement||t instanceof HTMLAnchorElement||t?.getAttribute("role")==="slider",s=pt.getHudSnapshot();if(!s.started&&!e&&(n.code==="Enter"||n.code==="Space")){n.preventDefault(),Sr();return}if(s.gameOver&&!e&&n.code==="Enter"){n.preventDefault(),pt.app.audio.unlock(),pt.restart(),_e(!0),Ht&&jt();return}if(n.code==="KeyZ"){Xs=!0,Ht&&(pt.nudgeCameraOrbit(-14,0,0),jt());return}if(n.code==="KeyC"){Os=!0,Ht&&(pt.nudgeCameraOrbit(14,0,0),jt());return}n.repeat||(n.code==="KeyX"?Er():n.code==="KeyM"?Ar():n.code==="KeyR"?(pt.resetCamera(),Ht&&jt(),Ae("Camera reset.")):n.code==="KeyT"?n0():n.code==="KeyH"&&document.body.classList.toggle("nohud"))});window.addEventListener("keyup",n=>{n.code==="KeyZ"&&(Xs=!1),n.code==="KeyC"&&(Os=!1)});window.addEventListener("blur",()=>{Xs=!1,Os=!1});var $i=null,Yi=36;function Lr(n,t){let i=Si.getBoundingClientRect(),e=i.left+i.width*.5,s=i.top+i.height*.5,o=n-e,a=t-s,r=Math.hypot(o,a);r>Yi&&(o=o/r*Yi,a=a/r*Yi),Mr.style.transform=`translate(${o.toFixed(1)}px, ${a.toFixed(1)}px)`,pt.setTouchMove(o/Yi,a/Yi)}function kr(){$i=null,Mr.style.transform="translate(0px, 0px)",pt.setTouchMove(0,0)}Si.addEventListener("pointerdown",n=>{n.stopPropagation(),pt.app.audio.unlock(),$i=n.pointerId,Si.setPointerCapture(n.pointerId),Lr(n.clientX,n.clientY)});Si.addEventListener("pointermove",n=>{n.pointerId===$i&&(n.stopPropagation(),Lr(n.clientX,n.clientY))});Si.addEventListener("pointerup",n=>{n.pointerId===$i&&kr()});Si.addEventListener("pointercancel",n=>{n.pointerId===$i&&kr()});function Gs(n,t){let i=0,e=s=>{s.stopPropagation();let o=performance.now();o-i<60||(i=o,pt.app.audio.unlock(),pt.triggerPointerAction(t))};n.addEventListener("pointerdown",e),n.addEventListener("click",e)}Gs(Kl,"slash");Gs(Ql,"dash");Gs(Jl,"parry");Gs(t0,"whirl");var a0=Ht?12:vr?4:2;for(let n=0;n<a0;n++)pt.step(1/60);De.render(pt.app.world);_e(!0);document.body.classList.add("ready");var zr=window;zr.__FIELD_READY__=!0;zr.__FIELD_DEBUG__={sim:pt,renderer:De,getTelemetry:()=>De.getStats(),getHud:()=>pt.getHudSnapshot(),setQuality:Tr,renderOnce:jt};var Vs=0,mr=performance.now();function Br(n){let t=Z((n-mr)/1e3,.001,.05);mr=n,ie.open||(Xs&&pt.nudgeCameraOrbit(-95*t,0,0),Os&&pt.nudgeCameraOrbit(95*t,0,0)),pt.step(t),De.render(pt.app.world),_e(!1),Wn+=t,Wn>=.25&&(Wn=0,jn(!1)),Vs=requestAnimationFrame(Br)}Ht||(Vs=requestAnimationFrame(Br));window.addEventListener("beforeunload",()=>{Vs&&cancelAnimationFrame(Vs),s0(),pt.dispose(),De.dispose()});
//# sourceMappingURL=bundle.js.map
