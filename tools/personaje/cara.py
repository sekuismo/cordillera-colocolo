import numpy as np, os
ELLA=os.environ.get('QUIEN')=='josefina'; EX,EY,BY=(.0007,-.0028,.0020) if ELLA else (0,0,0) # cuánto se corren los ojos y la boca
from PIL import Image, ImageDraw, ImageFilter
from scipy.ndimage import gaussian_filter as gf
N=1024; X0,Y0,L=-.08,1.472,.196; r=np.random.default_rng(7)
u=(np.arange(N)+.5)/N; x=X0*1.0+u*.16; y=Y0+L*(1-u); X,Y=np.meshgrid(x,y); ax=np.abs(X); px=N/.16; py=N/L
M=np.ones((N,N,3)); sm=lambda a,b,v:(lambda t:t*t*(3-2*t))(np.clip((v-a)/(b-a),0,1))
def tinte(m,c): global M; M=M*(1-m[...,None])+M*np.array(c)*m[...,None]
g=lambda cx,cy,rx,ry:np.exp(-(((ax-cx)/rx)**2+((Y-cy)/ry)**2))
# manchas suaves: mejillas y nariz más rojas, frente más clara, sombra de barba, ojeras
tinte(g(.040,1.555,.022,.018),(1.05,.90,.88)); tinte(g(0,1.553,.014,.014),(1.05,.90,.87)); tinte(g(0,1.64,.05,.02),(1.04,1.03,1.0))
tinte(g(.033,1.5765,.014,.0045)*.7,(.86,.80,.84)); tinte(g(.033,1.592,.016,.005)*.7,(.88,.80,.78))
bz=0*X if ELLA else np.clip(g(0,1.522,.024,.006)*1.0+sm(1.512,1.492,Y)*sm(.058,.03,ax)*.55,0,1); tinte(bz*.55,(.80,.80,.84))
tinte(g(.012,1.5445,.0055,.0028),(.45,.34,.32)) # narinas
# labios
sup=1.5205+BY-.0018*np.exp(-(X/.0035)**2)-.0085*(ax/.0232)**2.2; inf=1.5005+BY+.0125*(ax/.0225)**2.4; lab=sm(inf-.0012,inf+.0016,Y)*sm(sup+.0012,sup-.0012,Y)*sm(.0245,.0215,ax)
tinte(lab,(.88,.64,.66) if ELLA else (.85,.68,.68)); tinte(np.exp(-((Y-1.5125-BY+.0010*(ax/.022)**2)/.0011)**2)*sm(.0245,.021,ax),(.38,.25,.25)); tinte(lab*g(0,1.5065+BY,.011,.0025),(1.12,1.14,1.12))
# borde de los párpados y pestañas
t=(ax-.0325-EX)/.0122; arr=1.5852+EY+.0052*(1-np.clip(np.abs(t),0,1.3)**2.2); aba=1.5852+EY-.0050*(1-np.clip(np.abs(t),0,1.2)**2.4); de=sm(1.28,1.0,np.abs(t))
tinte(np.exp(-((Y-arr-.0004)/.0013)**2)*de*.92,(.16,.12,.11)); tinte(np.exp(-((Y-aba+.0002)/.0009)**2)*de*.45,(.40,.30,.29)); tinte(np.exp(-((Y-arr-.0052)/.0011)**2)*de*.5,(.62,.52,.50))
M=np.clip(M,0,2)
# poros
n=gf(r.normal(size=(N,N)),1.6); n/=n.std(); n2=gf(r.normal(size=(N,N)),9); n2/=n2.std(); M*=(1+.022*n+.022*n2)[...,None]
# cejas, pelo a pelo
S=2; im=Image.new('L',(N*S,N*S),0); d=ImageDraw.Draw(im); P=lambda a,b:((a-X0)*px*S,(Y0+L-b)*py*S)
for s in (-1,1):
    for _ in range(620 if ELLA else 900):
        q=r.beta(1.15,1.25); bx=.0125+q*.0385; cy=1.6010+EY+.0062*np.sin(min(1,q/.72)*np.pi/2)-.0085*max(0,(q-.66)/.34)**1.5; gr=(.0025 if ELLA else .0036)*(1-.72*q**1.7)*min(1,(q+.12)/.2); by=cy+r.normal()*gr*.55
        a=np.radians(np.interp(q,[0,.15,.5,1],[78,48,18,-22])+r.normal()*9); l=.0042+.0022*r.random(); w=1+int(r.random()<.6)
        d.line([P(s*bx,by),P(s*(bx+np.cos(a)*l*.6),by+np.sin(a)*l*.6),P(s*(bx+np.cos(a-.25)*l),by+np.sin(a-.25)*l)],fill=int(150+90*r.random()),width=w+1)
    for _ in range(0 if ELLA else 260): # bigote de cabro chico
        bx=r.uniform(.003,.024); by=1.5215+r.normal()*.0016+.0008-.10*max(0,bx-.017); d.line([P(s*bx,by),P(s*(bx+.0014),by-.0018)],fill=int(50+45*r.random()),width=1)
ce=np.asarray(im.filter(ImageFilter.GaussianBlur(.8)).resize((N,N),Image.LANCZOS))/255.; M=M*(1-ce[...,None]*.90)+np.array(([.16,.11,.085] if ELLA else [.10,.075,.065]))*ce[...,None]*.90
# al borde vuelve al tono parejo
o=sm(.079,.066,ax)*sm(1.474,1.486,Y)*sm(1.667,1.655,Y); M=1+(M-1)*o[...,None]
Image.fromarray(np.clip(M*127.5,0,255).astype(np.uint8)).resize((512,512),Image.LANCZOS).save('cara.webp',quality=88); Image.open('cara.webp').save('cara.png')
