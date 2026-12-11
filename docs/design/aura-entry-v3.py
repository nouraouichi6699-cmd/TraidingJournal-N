# Entry-page aura, test v3 (Dec 2026, "very close" per Nour; continue next session).
# The hero stays clear; the aura is born at the body's edges and spreads outward slowly (radial streaks + slow rising
# wisps, reaching higher above the head); the irises glow in the hero's colour with a soft halo and a thin anime flare.
# Seamless loop: periodic noise, one period of scroll per loop. Offline preview renderer (OpenCV + NumPy), not part
# of the site build; in the site it would become a WebGL shader reading the hero cutout's distance field.
# Eye positions are hand-measured for assassin, elf and mage only (share of the 1024px cutout), refined on iris colour.
# Usage: python3 docs/design/aura-entry-v3.py <hero> <r,g,b> [gif]   e.g. mage 170,80,255 gif
import cv2, numpy as np, sys, os
H=W=720
ROOT=os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))),"public","heroes","cut")
# eye estimates (share of the 1024 picture) refined below on the iris colour
EYES={"assassin":[(0.540,0.178),(0.600,0.207)],"elf":[(0.499,0.193),(0.433,0.212)],"mage":[(0.513,0.216),(0.438,0.254)]}
def pfbm(h,w,seed,octaves=5,base=48):
    """fbm noise that tiles in both directions (period h x w)"""
    r=np.random.default_rng(seed); out=np.zeros((h,w),np.float32); amp=1.0; tot=0.0
    for o in range(octaves):
        gh=max(2,int(round(h/(base/2**o)))); gw=max(2,int(round(w/(base/2**o))))
        g=np.tile(r.random((gh,gw)).astype(np.float32),(3,3))
        big=cv2.resize(g,(3*w,3*h),interpolation=cv2.INTER_CUBIC)
        out+=amp*big[h:2*h,w:2*w]; tot+=amp; amp*=0.55
    return out/tot
P=360
NR=pfbm(P,720,1,5,40)    # radial streaks: rows = distance from the body, cols = angle around it
NU=pfbm(P,720,2,5,56)    # slow rising wisps in screen space
def sample(tex,rows,cols):
    h,w=tex.shape
    return cv2.remap(tex,(cols%w).astype(np.float32),(rows%h).astype(np.float32),cv2.INTER_LINEAR,borderMode=cv2.BORDER_WRAP)
def iris_mask(hero,img,col):
    """pixels of the irises: near each eye estimate, saturated and close to the hero's colour"""
    S=img.shape[0]; hsv=cv2.cvtColor(img[...,:3],cv2.COLOR_BGR2HSV).astype(np.float32)
    hue_t=cv2.cvtColor(np.uint8([[col[::-1]]]),cv2.COLOR_BGR2HSV)[0,0,0]
    dh=np.minimum(np.abs(hsv[...,0]-hue_t),180-np.abs(hsv[...,0]-hue_t))
    m=((dh<14)&(hsv[...,1]>120)&(hsv[...,2]>100)).astype(np.float32)
    win=np.zeros((S,S),np.float32)
    for ex,ey in EYES.get(hero,[]):
        cv2.circle(win,(int(ex*S),int(ey*S)),int(0.021*S),1,-1)
    return m*win
CACHE={}
def prep(hero,col):
    im=cv2.imread(f"{ROOT}/{hero}.webp",cv2.IMREAD_UNCHANGED)
    eyes=iris_mask(hero,im,col)
    s=int(H*0.86); x0=(W-s)//2; y0=H-s
    im=cv2.resize(im,(s,s),interpolation=cv2.INTER_AREA); eyes=cv2.resize(eyes,(s,s),interpolation=cv2.INTER_AREA)
    can=np.zeros((H,W,4),np.uint8); can[y0:,x0:x0+s]=im
    em=np.zeros((H,W),np.float32); em[y0:,x0:x0+s]=eyes
    a=can[...,3].astype(np.float32)/255; inside=(a>0.5).astype(np.uint8)
    d=cv2.distanceTransform(((1-inside)*255).astype(np.uint8),cv2.DIST_L2,5)
    ys,xs=np.nonzero(inside); cx,cy=xs.mean(),ys.mean()-H*0.08
    yy,xx=np.mgrid[0:H,0:W].astype(np.float32)
    ang=np.arctan2(yy-cy,xx-cx)
    up=np.clip((cy-yy)/np.maximum(np.hypot(xx-cx,yy-cy),1),0,1)
    d_eff=d/(1+0.9*up)                        # the aura reaches higher above the hero
    inner=cv2.distanceTransform((inside*255).astype(np.uint8),cv2.DIST_L2,5)
    rim=np.clip(1-inner/4.5,0,1)*inside
    # eye centres for the flare
    n,lab,stats,cent=cv2.connectedComponentsWithStats((em>0.2).astype(np.uint8))
    eyes_c=[tuple(cent[i]) for i in range(1,n) if stats[i,cv2.CC_STAT_AREA]>=12]
    return dict(can=can,a=a,d=d,d_eff=d_eff,ang=ang,rim=rim,em=em,eyes_c=eyes_c,xx=xx,yy=yy)
def render(hero,col,t):
    k=CACHE.setdefault(hero,prep(hero,col)); a,d,d_eff,ang,xx,yy=k["a"],k["d"],k["d_eff"],k["ang"],k["xx"],k["yy"]
    c=np.array(col,np.float32)[::-1]/255         # BGR
    # radial streaks born at the edge and travelling outward: one period per loop -> slow and seamless
    cols=(ang+np.pi)/(2*np.pi)*720*3+d_eff*0.35
    nr=sample(NR,d_eff*0.9-t*P,cols)
    nu=sample(NU,yy+t*P,xx+np.sin(yy/90+t*2*np.pi)*12)
    streak=np.clip((nr-0.40)*2.4,0,1)
    rise=np.clip((nu-0.42)*2.2,0,1)
    fall=np.exp(-d_eff/95.0)
    I=fall*(0.12+0.62*streak+0.36*rise)+0.5*np.exp(-d/12.0)
    I*=0.92+0.08*np.sin(t*2*np.pi*2+ang*3)
    I[a>0.5]=0
    hot=np.clip(I-0.8,0,1)[...,None]
    aura=c*np.clip(I*1.15,0,1.3)[...,None]+hot*0.55
    bloom=cv2.GaussianBlur(aura,(0,0),9)*0.45+cv2.GaussianBlur(aura,(0,0),36)*0.3
    bg=np.zeros((H,W,3),np.float32)
    mist=sample(NU,yy*0.5+t*P,xx*0.5)
    bg+=(np.clip(mist-0.45,0,1)*0.22*np.exp(-((xx-W/2)/(W*0.55))**2))[...,None]*c
    img=bg+aura+bloom
    # slow embers
    r=np.random.default_rng(5)
    for i in range(60):
        x0=r.normal(W/2,170); y0=r.random()*H; y=(y0-t*H)%H; x=x0+np.sin(i+t*2*np.pi)*8
        b=r.uniform(0.25,0.8)*(0.55+0.45*np.sin(i*1.7+t*2*np.pi*2))
        cv2.circle(img,(int(x),int(y)),1,tuple(float(v*b) for v in (c*0.7+0.3)),-1,lineType=cv2.LINE_AA)
    # the hero, clear, with a thin rim of aura light
    hero_bgr=k["can"][...,:3].astype(np.float32)/255*0.95
    rim=k["rim"][...,None]
    hero_bgr=hero_bgr*(1-rim*0.55)+rim*(c*0.85+0.15)
    img=img*(1-a[...,None])+hero_bgr*a[...,None]
    # eyes: the irises light up in the hero's colour, a soft halo and a thin anime flare
    pulse=0.8+0.2*np.sin(t*2*np.pi)
    em=k["em"]
    glow=cv2.GaussianBlur(em,(0,0),2)*0.8+cv2.GaussianBlur(em,(0,0),6)*0.9+cv2.GaussianBlur(em,(0,0),16)*0.7
    glow=glow/max(float(glow.max()),1e-3)
    img+=(glow*pulse*0.6)[...,None]*c
    core=cv2.GaussianBlur(em,(0,0),1.0); core=core/max(float(core.max()),1e-3)
    img+=(core*0.35*pulse)[...,None]*(c*0.5+0.5)
    fl=np.zeros((H,W),np.float32)
    for (ex,ey) in k["eyes_c"]:
        cv2.ellipse(fl,(int(ex),int(ey)),(15,1),0,0,360,1.0,-1,lineType=cv2.LINE_AA)
    fl=cv2.GaussianBlur(fl,(0,0),1.8)*0.45*pulse
    img+=fl[...,None]*(c*0.6+0.4)
    vig=np.exp(-(((xx-W/2)/(W*0.75))**2+((yy-H/2)/(H*0.8))**2))[...,None]
    img=np.clip(img*(0.35+0.65*vig),0,1)
    return (img*255).astype(np.uint8)
if __name__=="__main__":
    hero=sys.argv[1]; col=tuple(int(x) for x in sys.argv[2].split(","))
    cv2.imwrite(f"/tmp/aura-v3-{hero}.jpg",render(hero,col,0.3),[cv2.IMWRITE_JPEG_QUALITY,92])
    if len(sys.argv)>3:
        import PIL.Image as PI
        n=60
        fr=[PI.fromarray(cv2.cvtColor(cv2.resize(render(hero,col,i/n),(400,400),interpolation=cv2.INTER_AREA),cv2.COLOR_BGR2RGB)) for i in range(n)]
        fr[0].save(f"/tmp/aura-v3-{hero}.gif",save_all=True,append_images=fr[1:],duration=100,loop=0)
