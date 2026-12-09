import sys, json, heapq
import numpy as np
from PIL import Image
SRC='eur-osm-small.png'
def load(path=SRC, light=200, spread=28):
    a=np.asarray(Image.open(path).convert('RGB')).astype(int)
    mn=a.min(2); mx=a.max(2)
    return (mn>=light)&(mx-mn<=spread)
def dilate(m,r=1):
    out=m.copy()
    for dy in range(-r,r+1):
        for dx in range(-r,r+1):
            s=np.roll(np.roll(m,dy,0),dx,1); out|=s
    return out
def edge_dist(m,maxd=10):
    d=np.zeros(m.shape,int); cur=m.copy()
    for i in range(maxd):
        d+=cur
        e=cur.copy()
        for dy,dx in((1,0),(-1,0),(0,1),(0,-1)): e&=np.roll(np.roll(cur,dy,0),dx,1)
        cur=e
    return d
def snap(m,d,x,y,R=70):
    best=None
    for yy in range(max(0,y-R),min(m.shape[0],y+R+1)):
        for xx in range(max(0,x-R),min(m.shape[1],x+R+1)):
            if m[yy,xx]:
                s=(xx-x)**2+(yy-y)**2-d[yy,xx]*6
                if best is None or s<best[0]: best=(s,xx,yy)
    return best[1],best[2]
def astar(m,d,a,b):
    H,W=m.shape; ax,ay=a; bx,by=b
    g={ (ax,ay):0 }; prev={}; pq=[(0,ax,ay)]
    while pq:
        f,x,y=heapq.heappop(pq)
        if (x,y)==(bx,by): break
        gc=g[(x,y)]
        if f>gc+np.hypot(bx-x,by-y)+1e-6: continue
        for dx in(-1,0,1):
            for dy in(-1,0,1):
                if not dx and not dy: continue
                nx,ny=x+dx,y+dy
                if nx<0 or ny<0 or nx>=W or ny>=H or not m[ny,nx]: continue
                c=gc+np.hypot(dx,dy)*(1+8.0/d[ny,nx])
                if c<g.get((nx,ny),1e18):
                    g[(nx,ny)]=c; prev[(nx,ny)]=(x,y); heapq.heappush(pq,(c+np.hypot(bx-nx,by-ny),nx,ny))
    if (bx,by) not in prev: return None
    p=[(bx,by)]
    while p[-1]!=(ax,ay): p.append(prev[p[-1]])
    return p[::-1]
def rdp(p,eps):
    if len(p)<3: return p
    a=np.array(p[0],float); b=np.array(p[-1],float); ab=b-a; L=np.hypot(*ab) or 1
    ds=[abs(ab[0]*(q[1]-a[1])-ab[1]*(q[0]-a[0]))/L for q in p]
    i=int(np.argmax(ds))
    if ds[i]<=eps: return [p[0],p[-1]]
    return rdp(p[:i+1],eps)[:-1]+rdp(p[i:],eps)
