import cv2, numpy as np, json
import sys
im=cv2.imread(sys.argv[1] if len(sys.argv)>1 else 'src.png'); g=cv2.cvtColor(im,cv2.COLOR_BGR2GRAY)
keep=np.load('keep.npy')  # gerado por extract_stars.py
stars=json.load(open('stars.json'))
# merge close stars
merged=[]
for s in sorted(stars,key=lambda s:-s['area']):
    if any((s['x']-m['x'])**2+(s['y']-m['y'])**2<14**2 for m in merged): continue
    merged.append(s)
stars=merged
b,gg,r=[c.astype(int) for c in cv2.split(im)]
green=((gg-r>18)&(gg>60)).astype(np.uint8)
# line mask: thinner threshold for nicer strokes
lm=((g>70)&(cv2.dilate(keep,np.ones((5,5),np.uint8))>0)).astype(np.uint8)
lm=np.maximum(lm,cv2.dilate(green,np.ones((3,3),np.uint8))&(g>40))
cut=lm.copy()
for s in stars:
    rad=int(round(3+s['r']*1.6))
    s['cut']=rad
    cv2.circle(cut,(int(round(s['x'])),int(round(s['y']))),rad,0,-1)
n,lab,st,cen=cv2.connectedComponentsWithStats(cut,8)
# devolve aos segmentos os pixels de linha que foram cortados nos discos das estrelas
from scipy import ndimage
small=[i for i in range(1,n) if st[i,4]<6]
for i in small: lab[lab==i]=0
_,(iy,ix)=ndimage.distance_transform_edt(lab==0,return_indices=True)
fill=(lm>0)&(lab==0)
lab[fill]=lab[iy[fill],ix[fill]]
def wingB(x): # boundary between wing (above) and tail/body (below)
    pts=[(300,895),(390,885),(738,825),(890,740),(1210,660)]
    for (x0,y0),(x1,y1) in zip(pts,pts[1:]):
        if x<=x1: return y0+(y1-y0)*(x-x0)/(x1-x0)
    return 660
def part(cx,cy,isgreen=False):
    if isgreen: return 'breath'
    if (cx>1620 and cy<850) or (cx>1540 and 400<cy<560): return 'head'
    if cx>1200 and cy>760: return 'frontLegs'
    if cy>895 and (cx>560 or cy>960) and cx<1180: return 'hindLegs'
    if cx<640 and cy<400: return 'tail'
    if cx < 380+(880-cy)*0.32: return 'tail'
    if cx<745 and cy>wingB(cx)-8: return 'tail'
    if cx<1210 and cy<wingB(cx)-8: return 'wings'
    return 'body'
segs=[]
for i in range(1,n):
    if st[i,4]<6: continue
    comp=(lab==i).astype(np.uint8)
    if comp.sum()==0: continue
    isg=(green[lab==i].mean()>0.3)
    cx,cy=cen[i]
    p=part(cx,cy,isg)
    cs,_=cv2.findContours(comp,cv2.RETR_EXTERNAL,cv2.CHAIN_APPROX_NONE)
    for c in cs:
        a=cv2.approxPolyDP(c,0.7,True).reshape(-1,2)
        if len(a)>=3: segs.append(dict(part=p,pts=a.tolist(),cx=float(cx),cy=float(cy)))
for s in stars:
    s['part']=part(s['x'],s['y'], green[int(s['y']),int(s['x'])]>0 or (s['x']>1880 and s['y']>780))
json.dump(dict(stars=stars,segs=segs),open('geo.json','w'))
col=dict(tail=(255,120,0),wings=(0,200,255),hindLegs=(0,255,0),frontLegs=(255,0,255),head=(0,0,255),body=(200,200,200),breath=(0,255,120))
vis=np.zeros_like(im)
for s in segs: cv2.fillPoly(vis,[np.array(s['pts'])],col[s['part']])
for s in stars: cv2.circle(vis,(int(s['x']),int(s['y'])),s['cut'],col[s['part']],-1)
cv2.imwrite('parts.png',cv2.resize(vis[80:1180,280:2200],None,fx=0.55,fy=0.55))
print(len(stars),len(segs))
