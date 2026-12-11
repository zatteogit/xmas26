import Phaser from 'phaser';
import { tint, type DrivePalette } from './drivePalette';

export const roofStyle = (outer: number[]) =>
  Math.abs(Math.round(outer[0] * 19 + outer[1] * 7)) % 6;

export function roofAngle(outer: number[]) {
  let bearing = 0, longest = 0;
  for (let i=0;i<outer.length;i+=2) {
    const j=(i+2)%outer.length;
    const dx=outer[j]-outer[i], dy=outer[j+1]-outer[i+1];
    if (dx*dx+dy*dy <= longest) continue;
    longest=dx*dx+dy*dy;
    bearing=Math.atan2(dy,dx);
  }
  return bearing*180/Math.PI;
}

type PaintRoof = (g: Phaser.GameObjects.Graphics, rings: number[][], color: number, x?: number, y?: number, alpha?: number) => void;

export function paintEurBuilding(g: Phaser.GameObjects.Graphics, rings: number[][], height: number,
  scale: number, day: boolean, paintRoof: PaintRoof, B: DrivePalette['buildings']) {
  const type = roofStyle(rings[0]);
  const dx = -height * .33, dy = -height * .54;
  const roof = tint(B.roofs[type % B.roofs.length]);
  const wall = tint(B.walls[type % B.walls.length]);
  const rgb = Phaser.Display.Color.IntegerToColor(wall);
  // Il segno dell'anello distingue il perimetro esterno dalle pareti rivolte sui cortili.
  for (const [part, ring] of rings.entries()) {
    const winding = ring.reduce((area,n,i) =>
      i%2 ? area : area + n*ring[(i+3)%ring.length]-ring[(i+2)%ring.length]*ring[i+1],0);
    for (let i=0;i<ring.length;i+=2) {
      const j=(i+2)%ring.length, x=ring[i], y=ring[i+1], tx=ring[j], ty=ring[j+1];
      const cross=(tx-x)*dy-(ty-y)*dx;
      const length=Math.hypot(tx-x,ty-y);
      if (!length || (cross*winding>0)===(part>0)) continue;
      const shade=.68 + .27*Math.max(0, ((x-tx)+(ty-y)) / (length*Math.SQRT2));
      const light = (day ? shade : shade*.66);
      const lit = Phaser.Display.Color.GetColor(rgb.red*light,rgb.green*light,rgb.blue*light);
      g.fillStyle(lit).fillTriangle(x*scale,y*scale,tx*scale,ty*scale,(x+dx)*scale,(y+dy)*scale)
        .fillTriangle((x+dx)*scale,(y+dy)*scale,tx*scale,ty*scale,(tx+dx)*scale,(ty+dy)*scale);
      if (length<2.8 || height<2.6) continue;
      const bays=Math.max(1,Math.floor(length/(type===5 ? 2.1 : 2.75)));
      const levels=Math.min(8,Math.max(1,Math.round(height/1.26)));
      const point = (u:number,z:number) => ({
        x:(x+(tx-x)*u+dx*z)*scale, y:(y+(ty-y)*u+dy*z)*scale,
      });
      for (let level=0;level<levels;level++) {
        const base=(level+.19)/levels, top=(level+.74)/levels;
        const lineA=point(0,(level+1)/levels), lineB=point(1,(level+1)/levels);
        g.lineStyle(.075*scale,tint(B.floorLine),day ? .25 : .14).lineBetween(lineA.x,lineA.y,lineB.x,lineB.y);
        for (let bay=0;bay<bays;bay++) {
          const left=(bay+(type===5 ? .12 : .24))/bays, right=(bay+(type===5 ? .88 : .7))/bays;
          const a=point(left,base), b=point(right,base), c=point(right,top), d=point(left,top);
          const glow=!day && (type+level*3+bay*5)%13===1;
          g.fillStyle(tint(glow ? B.windowLit : day ? B.windowDay : B.windowNight),glow ? .83 : .68)
            .fillTriangle(a.x,a.y,b.x,b.y,c.x,c.y)
            .fillTriangle(a.x,a.y,c.x,c.y,d.x,d.y);
          if (type !== 5) g.lineStyle(.085*scale, tint(day ? B.sillDay : B.sillNight),.55).lineBetween(a.x,a.y,b.x,b.y);
        }
      }
    }
  }
  paintRoof(g,rings,roof,dx,dy);
  for (const ring of rings) for(let i=0;i<ring.length;i+=2) {
    const j=(i+2)%ring.length, x=ring[i], y=ring[i+1], tx=ring[j], ty=ring[j+1];
    const accent=(tx-x)*.49-(ty-y)*.32;
    g.lineStyle(.24*scale,tint(accent<0 ? B.edgeLight : B.edgeDark), day ? .65 : .47)
      .lineBetween((x+dx)*scale,(y+dy)*scale,(tx+dx)*scale,(ty+dy)*scale);
  }
  const outline=rings[0];
  if (rings.length !== 1 || outline.length !== 8) return;
  const corners=outline.filter((_,i)=>i%2===0).map((x,i)=>({x,y:outline[2*i+1]}));
  if (type !== 0 && type !== 1) {
    const [a,b,c,d]=corners;
    if (Math.min(Math.hypot(b.x-a.x,b.y-a.y), Math.hypot(d.x-a.x,d.y-a.y)) < 8) return;
    // Lucernario o vano scala, allineato alla pianta del tetto.
    const inset = (u:number,v:number) => [
      (a.x+(b.x-a.x)*u)*(1-v)+(d.x+(c.x-d.x)*u)*v,
      (a.y+(b.y-a.y)*u)*(1-v)+(d.y+(c.y-d.y)*u)*v,
    ];
    const hatch = [inset(.22,.24),inset(.42,.24),inset(.42,.37),inset(.22,.37)].flat();
    paintRoof(g,[hatch],tint(B.skylightShadow),dx+.38,dy+.5,.55);
    paintRoof(g,[hatch],tint(type===5 ? B.skylightGlass : B.skylight),dx,dy);
    return;
  }
  const order=Math.hypot(corners[1].x-corners[0].x,corners[1].y-corners[0].y) >
    Math.hypot(corners[2].x-corners[1].x,corners[2].y-corners[1].y) ? 0 : 1;
  const [a,b,c,d]=corners.map((_,i)=>corners[(i+order)%4]);
  const ridgeA={x:(a.x+d.x)*.5+(b.x-a.x)*.15,y:(a.y+d.y)*.5+(b.y-a.y)*.15};
  const ridgeB={x:(b.x+c.x)*.5+(a.x-b.x)*.15,y:(b.y+c.y)*.5+(a.y-b.y)*.15};
  const slope=[a,b,ridgeB,ridgeA].flatMap(p=>[p.x,p.y]);
  paintRoof(g,[slope], tint(type===0 ? B.slopeTile : B.slopeSlate),dx,dy);
  g.lineStyle(.18*scale,tint(day ? B.ridgeDay : B.ridgeNight),.65)
    .lineBetween((ridgeA.x+dx)*scale,(ridgeA.y+dy)*scale,(ridgeB.x+dx)*scale,(ridgeB.y+dy)*scale);
}
