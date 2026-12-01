import cv2, numpy as np, json, sys
im=cv2.imread(sys.argv[1]); g=cv2.cvtColor(im,cv2.COLOR_BGR2GRAY)
m=(g>110).astype(np.uint8)
n,lab,st,cen=cv2.connectedComponentsWithStats(m,8)
keep=np.zeros_like(m)
for i in range(1,n):
    if st[i,4]>400: keep[lab==i]=1
print('big comps',sum(1 for i in range(1,n) if st[i,4]>400))
dt=cv2.distanceTransform(keep,cv2.DIST_L2,5)
core=(dt>=2.6).astype(np.uint8)
n2,lab2,st2,cen2=cv2.connectedComponentsWithStats(core,8)
stars=[]
for i in range(1,n2):
    ys,xs=np.where(lab2==i)
    r=float(dt[ys,xs].max()); peak=int(g[ys,xs].max())
    # brightness-weighted centre
    w=g[ys,xs].astype(float); cx=float((xs*w).sum()/w.sum()); cy=float((ys*w).sum()/w.sum())
    # glow size: count of pixels >200 within 30px
    x0,y0=int(cx),int(cy); win=g[max(0,y0-30):y0+30,max(0,x0-30):x0+30]
    stars.append(dict(x=round(cx,1),y=round(cy,1),r=round(r,2),area=int((win>200).sum())))
print(len(stars))
json.dump(stars,open('stars.json','w'))
np.save('keep.npy',keep)
vis=cv2.cvtColor(keep*120,cv2.COLOR_GRAY2BGR)
for s in stars: cv2.circle(vis,(int(s['x']),int(s['y'])),int(4+s['area']**0.5/2),(0,0,255),2)
cv2.imwrite('stars_vis.png',vis[80:1180,280:2150])
