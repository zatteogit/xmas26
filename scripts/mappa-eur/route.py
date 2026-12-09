import sys, json, collections
sys.path.insert(0,'.')
from mask import *
from PIL import ImageDraw
m=np.asarray(Image.open('roads.png'))>0
H,W=m.shape; lab=np.zeros(m.shape,int); n=0; best=(0,0)
for y in range(H):
    for x in range(W):
        if m[y,x] and not lab[y,x]:
            n+=1; q=collections.deque([(x,y)]); lab[y,x]=n; c=0
            while q:
                cx,cy=q.popleft(); c+=1
                for dx,dy in((1,0),(-1,0),(0,1),(0,-1)):
                    nx,ny=cx+dx,cy+dy
                    if 0<=nx<W and 0<=ny<H and m[ny,nx] and not lab[ny,nx]: lab[ny,nx]=n; q.append((nx,ny))
            best=max(best,(c,n))
print(n,best,m.sum()); m&=(lab==best[1]); d=edge_dist(m,12)
P={'fungo':(463,1113),'civilta':(583,300),'congressi':(1040,470),'laghetto':(560,700),'sport':(652,1110)}
S={k:snap(m,d,*v) for k,v in P.items()}; print(S)
legs=[('eur-copy','fungo','civilta'),('eur-design','civilta','congressi'),('eur-social','congressi','laghetto'),('eur-analytics','laghetto','sport')]
streets={'colombo':((1050,15),(560,1300)),'europa':((390,560),(1290,930)),'america':((380,640),(1250,1010)),'civilta-lavoro':((480,200),(1100,470)),'beethoven':((700,250),(520,820)),'oceano':((20,790),(700,1300)),'tupini':((560,240),(380,640)),'umanesimo':((20,1100),(1380,1150)),'arte':((1150,300),(950,1000)),'tre-fontane':((1390,180),(1300,1290))}
out={'routes':{},'streets':{},'poi':S}
im=Image.open('eur-osm-small.png').convert('RGB'); dr=ImageDraw.Draw(im)
for id,(a,b) in streets.items():
    a=snap(m,d,*a); b=snap(m,d,*b); p=astar(m,d,a,b)
    if not p: print('NO',id); continue
    r=rdp(p,1.5); out['streets'][id]=r; dr.line(r,fill=(0,90,255),width=2)
for id,a,b in legs:
    p=astar(m,d,S[a],S[b]); L=sum(np.hypot(p[i+1][0]-p[i][0],p[i+1][1]-p[i][1]) for i in range(len(p)-1)); r=rdp(p,1.5); print(id,round(L),len(r))
    out['routes'][id]=r; dr.line(r,fill=(255,0,120),width=4)
for k,(x,y) in S.items(): dr.ellipse((x-7,y-7,x+7,y+7),fill=(255,220,0),outline=(0,0,0))
json.dump(out,open('paths.json','w'),default=int); im.save('paths.png')
