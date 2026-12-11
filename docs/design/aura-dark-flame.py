# Aura style "dark flames" (saved for later, Dec 2026): the hero in shadow, lit only at the rim; flame tongues rise from
# the body's edges, a bright core, dark tips, a few embers. Reference: anime "live wallpaper" mood (our own heroes only).
# Offline preview renderer (OpenCV + NumPy), not part of the site build. In the site it would become a WebGL shader like
# FireBorder.tsx, sampling the hero cutout's distance field.
# Usage: python3 docs/design/aura-dark-flame.py <hero> <r,g,b colour> <r,g,b hot core> [gif]
#   e.g. python3 docs/design/aura-dark-flame.py mage 170,70,255 255,200,255 gif
import cv2, numpy as np, sys, os
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
H=W=720
def fbm(h,w,seed,oct=6,base=60):
    r=np.random.default_rng(seed); out=np.zeros((h,w),np.float32); amp=1; tot=0
    for o in range(oct):
        gh=max(2,int(h/(base/(2**o)))); gw=max(2,int(w/(base/(2**o))))
        out+=amp*cv2.resize(r.random((gh,gw)).astype(np.float32),(w,h),interpolation=cv2.INTER_CUBIC); tot+=amp; amp*=0.55
    return out/tot
N1=fbm(H*2,W,1); N2=fbm(H*2,W,2,base=30); N3=fbm(H*2,W,3,oct=4,base=120); N4=fbm(H*2,W,4,base=20)
def load(hero):
    im=cv2.imread(f"{ROOT}/public/heroes/cut/{hero}.webp",cv2.IMREAD_UNCHANGED)
    s=int(H*0.86); im=cv2.resize(im,(s,s),interpolation=cv2.INTER_AREA)
    can=np.zeros((H,W,4),np.uint8); x0=(W-s)//2; can[H-s:,x0:x0+s]=im; return can
def render(hero,col,hot,t):
    can=load(hero); a=can[...,3].astype(np.float32)/255
    d=cv2.distanceTransform(((a<0.5)*255).astype(np.uint8),cv2.DIST_L2,5)
    yy,xx=np.mgrid[0:H,0:W].astype(np.float32)
    def f(N,sp): o=int(t*H*sp)%H; return N[o:o+H]
    # flames: sample the body's distance from far below, bent sideways -> tall tongues licking up from the edges
    sway=(f(N3,0.4)-0.5)*70+(f(N2,1.2)-0.5)*26
    lift=np.clip(f(N1,0.9),0,1)**1.3*340
    ds=cv2.remap(d,xx+sway,yy+lift,cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE)
    tongues=np.clip(f(N4,1.6)*2.4-1.05,0,1)**1.3
    reach=10+120*tongues
    fl=np.clip(1-ds/reach,0,1)**1.8
    fl=fl*np.clip(1.15-yy/H*0.35,0,1)
    fl[a>0.5]*=0.15
    col=np.array(col,np.float32)/255; hot=np.array(hot,np.float32)/255
    dark=col*0.25
    # colour ramp: dark -> colour -> hot core
    c1=np.clip(fl*1.6,0,1)[...,None]; c2=np.clip((fl-0.78)*3.0,0,1)[...,None]
    rgb=(dark*(1-c1)+col*c1)*(1-c2)+hot*c2
    alpha=np.clip(fl*1.1,0,1)[...,None]
    fire=rgb*alpha
    bloom=cv2.GaussianBlur(fire,(0,0),10)*0.55+cv2.GaussianBlur(fire,(0,0),40)*0.35
    # dark smoky backdrop tinted by the aura
    smoke=np.clip(f(N3,0.25)*1.2-0.3,0,1)*np.exp(-(((xx-W/2)/(W*0.42))**2+((yy-H*0.55)/(H*0.6))**2))
    bg=smoke[...,None]*col*0.16
    img=bg+bloom+fire
    # the hero in shadow, lit only at the rim by the aura
    hero_rgb=can[...,:3][...,::-1].astype(np.float32)/255*0.55
    rim=np.clip(1-cv2.distanceTransform(((a>0.5)*255).astype(np.uint8),cv2.DIST_L2,5)/7,0,1)*(a>0.5)
    hero_rgb=hero_rgb*(1-rim[...,None]*0.6)+rim[...,None]*(col*0.9+hot*0.3)
    img=img*(1-a[...,None])+hero_rgb*a[...,None]
    # flames in front of the lower body
    front=fire*np.clip((yy-H*0.5)/(H*0.4),0,1)[...,None]*0.7
    img=img+front
    # dust embers
    r=np.random.default_rng(5)
    for i in range(70):
        x0=r.normal(W/2,170); y0=r.random()*H; sp=r.uniform(0.3,0.8)
        y=(y0-t*H*sp)%H; x=x0+np.sin(i+t*6.28)*10; b=r.uniform(0.3,1)*(0.5+0.5*np.sin(i*2+t*12.56))
        cv2.circle(img,(int(x),int(y)),1,tuple(float(v*b) for v in (hot*0.8+col*0.4)),-1,lineType=cv2.LINE_AA)
    vig=np.exp(-(((xx-W/2)/(W*0.7))**2+((yy-H/2)/(H*0.7))**2))[...,None]
    img=img*(0.35+0.65*vig)
    return (np.clip(img,0,1)[...,::-1]*255).astype(np.uint8)
hero=sys.argv[1]; col=tuple(int(x) for x in sys.argv[2].split(",")); hot=tuple(int(x) for x in sys.argv[3].split(","))
cv2.imwrite(f"/tmp/aura-{hero}.jpg",render(hero,col,hot,0.4),[cv2.IMWRITE_JPEG_QUALITY,90])
if len(sys.argv)>4:
    import PIL.Image as P
    n=36; fr=[P.fromarray(cv2.cvtColor(cv2.resize(render(hero,col,hot,i/n),(420,420),interpolation=cv2.INTER_AREA),cv2.COLOR_BGR2RGB)) for i in range(n)]
    fr[0].save(f"/tmp/aura-{hero}.gif",save_all=True,append_images=fr[1:],duration=70,loop=0)
