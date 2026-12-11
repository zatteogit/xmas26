import Phaser from 'phaser';
import geometry from '../../assets/sorgenti-gioco/eur-vettoriale.json';
import type { City } from '../../schemas';
import { channels, ink, type DrivePalette } from './drivePalette';

type Point3 = readonly [x: number, y: number, z: number];
type Monument = City['monuments'][number];
type Model = Monument['model'];

/** Ingombro del disegno di ogni forma: metà tela e, per i palazzi, la base su cui è modellata. */
const models: Record<Model, { half: number; base?: readonly [number, number] }> = {
  civilta: { half: 44, base: [34, 33] }, congressi: { half: 66, base: [83, 47] }, sport: { half: 60 }, fungo: { half: 37 }, obelisco: { half: 23 },
};
/** Le forme che hanno la propria pianta nella cartografia: indice tra i tetti. */
const footprints: Partial<Record<Model, number>> = geometry.monuments;
const RADIANS = Math.PI / 180;

/** Il volume è orientato dal lato lungo dell'impronta cartografica. */
function frame(index: number) {
  const ring = geometry.roofs[index][1] as number[][];
  const p = ring[0];
  let length = 0, angle = 0;
  for (let i = 0; i < p.length; i += 2) {
    const j = (i + 2) % p.length;
    const dx = p[j] - p[i], dy = p[j + 1] - p[i + 1];
    const edge = Math.hypot(dx, dy);
    if (edge > length) { length = edge; angle = Math.atan2(dy, dx); }
  }
  if (angle > Math.PI / 2) angle -= Math.PI;
  if (angle < -Math.PI / 2) angle += Math.PI;
  const c = Math.cos(angle), s = Math.sin(angle);
  const u: number[] = [], v: number[] = [];
  for (let i = 0; i < p.length; i += 2) {
    u.push(p[i] * c + p[i + 1] * s);
    v.push(-p[i] * s + p[i + 1] * c);
  }
  const wu = Math.max(...u) - Math.min(...u), wv = Math.max(...v) - Math.min(...v);
  const cx = Math.min(...u) + wu / 2, cy = Math.min(...v) + wv / 2;
  return { x: cx * c - cy * s, y: cx * s + cy * c, angle, width: wu, depth: wv };
}

type Site = { x: number; y: number; angle: number; sx: number; sy: number };
const sites = new WeakMap<Monument, Site | null>();
/** Dove e come si disegna un monumento: posizione e rotazione lasciate vuote seguono la sua pianta sulla mappa. */
function siteOf(monument: Monument) {
  let site = sites.get(monument);
  if (site === undefined) {
    const index = footprints[monument.model];
    const plan = index === undefined ? undefined : frame(index);
    const base = models[monument.model].base;
    const x = monument.x ?? plan?.x, y = monument.y ?? plan?.y;
    site = x === undefined || y === undefined ? null : {
      x, y, angle: monument.rotation === undefined ? plan?.angle ?? 0 : monument.rotation * RADIANS,
      sx: plan && base ? plan.width / base[0] : 1, sy: plan && base ? plan.depth / base[1] : 1,
    };
    sites.set(monument, site);
  }
  return site ?? undefined;
}

export function monumentPosition(id: string, monuments: Monument[]) {
  const monument = monuments.find(m => m.id === id);
  return monument && siteOf(monument);
}

/** Il modello sostituisce il palazzo generico disegnato sulla stessa pianta. */
export function hasMonumentModel(rings: number[][], index: number, monuments: Monument[]) {
  // Un palazzo spostato dai contenuti lascia la propria pianta: lì torna un edificio qualunque.
  if (monuments.some(m => footprints[m.model] === index && m.x === undefined && m.y === undefined)) return true;
  const shape = rings[0];
  const xs = shape.filter((_, i) => i % 2 === 0), ys = shape.filter((_, i) => i % 2 === 1);
  const x = (Math.min(...xs) + Math.max(...xs)) / 2, y = (Math.min(...ys) + Math.max(...ys)) / 2;
  return monuments.some(m => footprints[m.model] === undefined && m.x !== undefined && m.y !== undefined && Math.hypot(m.x - x, m.y - y) < 9);
}

type Surface = 'stone' | 'concrete' | 'metal' | 'glass' | 'recess';
const circle = (radius: number, z: number, steps = 48): Point3[] =>
  Array.from({ length: steps }, (_, i) => {
    const a = i * 2 * Math.PI / steps;
    return [Math.cos(a) * radius, Math.sin(a) * radius, z];
  });
function quad(w: number, d: number, z: number, x = 0, y = 0): Point3[] {
  return [[x-w/2,y-d/2,z], [x+w/2,y-d/2,z], [x+w/2,y+d/2,z], [x-w/2,y+d/2,z]];
}

/** Le mesh sono dipinte in proiezione obliqua e memorizzate una volta per illuminazione. */
export function drawEurMonuments(scene: Phaser.Scene, scale: number, day: boolean, monuments: Monument[], P: DrivePalette['monuments'], stoneTexture: string) {
  const images: Phaser.GameObjects.Image[] = [];
  const lit: Record<Surface, [number, number, number]> = day
    ? { stone: channels(P.stoneDay), concrete: channels(P.concreteDay), metal: channels(P.metalDay), glass: channels(P.glassDay), recess: channels(P.recessDay) }
    : { stone: channels(P.stoneNight), concrete: channels(P.concreteNight), metal: channels(P.metalNight), glass: channels(P.glassNight), recess: channels(P.recessNight) };
  for (const monument of monuments) {
    const site = siteOf(monument);
    if (!site) continue;
    const id = monument.model, { sx, sy } = site;
    const half = models[id].half;
    // Un monumento ingrandito dai contenuti conserva la stessa tela: si allarga solo sullo schermo.
    const density = 12 * Math.min(1, monument.scale);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = half * 2 * density;
    const ctx = canvas.getContext('2d')!;
    ctx.setTransform(density, 0, 0, density, half * density, half * density);
    const c = Math.cos(site.angle), s = Math.sin(site.angle);
    const coordinates = ([x, y, z]: Point3) => [x * sx * c - y * sy * s - .32 * z, x * sx * s + y * sy * c - .49 * z] as const;
    const color = (surface: Surface, light: number) => {
      return `rgb(${lit[surface].map(channel => Math.round(Math.min(255, channel * light))).join(',')})`;
    };
    const source = scene.textures.exists(stoneTexture) ? scene.textures.get(stoneTexture).getSourceImage() as HTMLImageElement : undefined;
    const grain = source && ctx.createPattern(source, 'repeat');
    grain?.setTransform(new DOMMatrix().scale(8 / source!.width, 8 / source!.height));
    const trace = (points: Point3[]) => {
      ctx.beginPath();
      points.forEach((point, index) => {
        const [x,y] = coordinates(point);
        if (index) ctx.lineTo(x,y); else ctx.moveTo(x,y);
      });
    };
    const blendGrain = () => {
      if (!grain) return;
      ctx.save();
      ctx.globalAlpha = day ? .26 : .16;
      ctx.globalCompositeOperation = 'soft-light';
      ctx.fillStyle = grain;
      ctx.fill();
      ctx.restore();
    };
    const face = (points: Point3[], surface: Surface, light = 1, textured = false) => {
      trace(points); ctx.closePath();
      ctx.fillStyle = color(surface, light); ctx.fill();
      if (textured) blendGrain();
    };
    const line = (points: Point3[], width: number, ink: string) => {
      trace(points); ctx.strokeStyle = ink; ctx.lineWidth = width; ctx.stroke();
    };
    const signedArea = (points: Point3[]) => points.reduce((area,p,i) => {
      const [x,y] = coordinates(p), [tx,ty] = coordinates(points[(i+1) % points.length]);
      return area + x*ty-y*tx;
    },0);
    const side = (a: Point3, b: Point3, B: Point3, A: Point3, surface: Surface, detail = false) => {
      const points = [a,b,B,A];
      if (signedArea(points) <= 0) return;
      const [x,y] = coordinates(a), [X,Y] = coordinates(b);
      const light = .72 + .25 * (.5 + .5 * (X-x-Y+y) / (Math.hypot(X-x,Y-y) * Math.SQRT2 || 1));
      face(points, surface, light, detail);
      if (detail) {
        const floors = Math.floor((A[2] - a[2]) / 1.8);
        for (let row = 1; row <= floors; row++) {
          const z = a[2] + row * 1.75;
          if (z < A[2] - .15) line([[a[0],a[1],z],[b[0],b[1],z]], .075, ink(P.floorLine, .22));
        }
        line([A,B], .2, ink(P.cornice, .42));
      }
    };
    const shell = (base: Point3[], top: Point3[], surface: Surface, detail = false) => {
      for (let i = 0; i < base.length; i++) {
        const j = (i+1) % base.length;
        side(base[i],base[j],top[j],top[i],surface,detail);
      }
    };
    const block = (w: number,d: number,from: number,to: number,x = 0,y = 0, surface: Surface = 'stone') => {
      const top = quad(w,d,to,x,y);
      shell(quad(w,d,from,x,y),top,surface,true);
      face(top,surface,1.04,true);
    };
    const round = (r: number, topR: number, from: number,to: number, surface: Surface) => {
      const top = circle(topR,to);
      shell(circle(r,from),top,surface);
      face(top,surface,1.02,surface !== 'glass');
    };
    const seams = (w: number, d: number, z: number, y = 0) => {
      for (let x = -w/2 + 1.6; x < w/2; x += 1.6) line([[x,y-d/2,z],[x,y+d/2,z]], .07, ink(P.seam, .27));
      for (let v = y-d/2 + 1.6; v < y+d/2; v += 1.6) line([[-w/2,v,z],[w/2,v,z]], .07, ink(P.seam, .26));
    };
    const shadow = (r: number, height: number) => {
      const x = height * (day ? .56 : .33), y = height * (day ? .68 : .43);
      for (const spread of [1.12,1.0,.88]) {
        ctx.fillStyle = day ? P.shadowDay+'1d' : P.shadowNight+'2a';
        ctx.beginPath();
        ctx.ellipse(x * spread, y * spread, r * spread, r * .68 * spread, .54, 0, Math.PI*2); ctx.fill();
      }
    };
    if (id === 'civilta') {
      shadow(16, 29);
      for (let i = 0; i < 4; i++) block(34-i*.86, 33-i*.86, i*.4, (i+1)*.4);
      const walls = quad(29,29,30.1);
      block(29,29,1.6,30.1);
      for (let edge = 0; edge < walls.length; edge++) {
        const a = walls[edge], b = walls[(edge+1)%walls.length];
        if (signedArea([[a[0],a[1],0],[b[0],b[1],0],b,a]) <= 0) continue;
        const point = (u: number,z: number): Point3 => [a[0] + (b[0]-a[0])*u/29,a[1]+(b[1]-a[1])*u/29,z];
        const arch = (x: number,z: number, width: number,height: number) => [
          point(x-width,z),point(x+width,z), ...Array.from({ length: 13 },(_,i) =>
            point(x+width*Math.cos(i*Math.PI/12),z+height+width*Math.sin(i*Math.PI/12))),
        ];
        for (let row = 0; row < 6; row++) for (let col = 0; col < 9; col++) {
          const x = 2.46+col*3.01, z = 2.15+row*4.32;
          face(arch(x,z-.09,1.18,2), 'stone', .53);
          face(arch(x+.04,z+.12,.99,1.79), 'recess', .83);
          face(arch(x+.18,z+.27,.73,1.58), !day && (col+row*3)%8 === 1 ? 'stone' : 'glass', !day && (col+row*3)%8 === 1 ? 1.12 : .66);
          line([point(x-1.11,z),point(x+1.11,z)], .21, color('stone',1.09));
          line(arch(x,z,1.12,1.97).slice(3), .13, ink(P.archLight, .43));
        }
      }
      block(29.8,29.8,29.8,30.6);
      seams(28.6,28.6,30.61);
      for (const x of [-14.45,14.45]) block(.72,29.6,30.6,31.42,x);
      for (const y of [-14.45,14.45]) block(28.4,.72,30.6,31.42,0,y);
      const court = quad(9.1,5.9,30.67,0,-.8);
      face(court,'recess',.78);
      face([court[0],court[1],[3.55,-2.61,30.65],[-3.55,-2.61,30.65]],'concrete',.63);
      face([court[1],court[2],[3.55,1.32,30.65],[3.55,-2.61,30.65]],'concrete',.85);
      face([[-3.55,-2.61,30.65],[3.55,-2.61,30.65],[3.55,1.32,30.65],[-3.55,1.32,30.65]], 'recess', .91, true);
      for (let x=-3;x<=3;x+=1.2) {
        line([[x,-2.75,30.66],[x,-2.24,30.66]],.17,P.courtLine+'75');
      }
      line([court[2],court[3],court[0]], .33, color('stone',1.13));
      block(3.2,2.2,30.6,31.45,-8,-7,'concrete');
    } else if (id === 'congressi') {
      shadow(26,20);
      for (let i=0;i<3;i++) block(83-i*.6,47-i*.55,i*.32,(i+1)*.32);
      block(79,43,.96,6.1);
      seams(75,41,6.12);
      block(35,34,6.1,20.2,-4,-1);
      for (let x=-19;x<=11;x+=2.4) {
        face([[x,16.01,7],[x+1.7,16.01,7],[x+1.7,16.01,18],[x,16.01,18]],'glass',.68);
        line([[x,16.02,13],[x+1.7,16.02,13]],.13,color('metal',1.1));
      }
      const vault = (x:number,y:number): Point3 =>
        [x-4,y-1,20.21+5.9*Math.max(1-(x/17.5)**2,1-(y/17)**2)];
      for (const edge of [1,-1]) {
        const arch = Array.from({length:25},(_,i) => vault(-17.5+i*35/24,17*edge));
        if (edge === 1) face([[13.5,16,20.2],[-21.5,16,20.2],...arch],'metal',.72);
        const flank = Array.from({length:25},(_,i) => vault(17.5*edge,17-i*34/24));
        if (edge === 1) face([[13.5,-18,20.2],[13.5,16,20.2],...flank],'metal',.78);
      }
      for (let y=-17;y<17;y+=1) for (let x=-17.5;x<17.5;x+=1) {
        const points=[vault(x,y),vault(x+1,y),vault(x+1,y+1),vault(x,y+1)];
        const light=.95 + .11*(x-y)/34 - .055*Math.abs(x+y)/34 + .025*Math.sin(x*5);
        face(points,'metal',light);
        if ((x+17.5)%4===0) line([points[0],points[3]],.06,P.rib+'42');
      }
      const ridge = Array.from({length:25},(_,i)=>i/24);
      trace([
        ...ridge.map(t=>vault(-17.5+t*35,-17)),
        ...ridge.map(t=>vault(17.5,-17+t*34)),
        ...ridge.map(t=>vault(17.5-t*35,17)),
        ...ridge.map(t=>vault(-17.5,17-t*34)),
      ]);
      ctx.closePath();
      blendGrain();
      line(Array.from({length:33},(_,i)=>vault(-17.5+i*35/32,-17+i*34/32)),.23,color('metal',1.18));
      line(Array.from({length:33},(_,i)=>vault(-17.5+i*35/32,17-i*34/32)),.23,color('metal',1.18));
      for (const side of [-1,1]) for (let i=-16;i<=16;i+=4) block(1.05,1.05,.96,5.48,side*39.4,i);
      for (const x of [-38.4,38.4]) block(6.6,40,5.48,6.18,x);
      for (let x=19;x<32;x+=1.65) block(.65,22,6.11,6.45,x,-2,'concrete');
    } else if (id === 'fungo') {
      shadow(9,30);
      round(4.6,4.6,0,.7,'concrete');
      round(2.4,2.4,.7,24,'concrete');
      for (const [x,y] of circle(3.8,0,8)) {
        const base = quad(.85,.85,.72,x,y);
        const top = quad(.63,.63,22,x*.86,y*.86);
        shell(base,top,'concrete');
      }
      round(3.4,9.3,20,25.9,'concrete');
      round(9.4,9.4,25.9,27,'stone');
      round(9.0,9.0,27,29.35,'glass');
      const glazing = circle(9.02,27);
      for (let i=0;i<glazing.length;i+=2) {
        const [x,y]=glazing[i];
        if (x+y>0) line([[x,y,27.1],[x,y,29.28]],.14,color('metal',1.38));
      }
      round(9.35,9.35,29.35,29.8,'stone');
      round(9.33,8.7,29.8,30.25,'metal');
      round(4.5,4.1,30.26,30.53,'concrete');
      for (const [x,y] of circle(1,0,20)) line([[4.5*x,4.5*y,30.27],[8.6*x,8.6*y,30.24]],.11,P.rib+'5c');
      round(1.9,1.9,30.53,30.85,'metal');
    } else if (id === 'sport') {
      shadow(32,14);
      round(37.8,37.8,0,1.2,'concrete');
      round(35.9,35.9,1.2,5.4,'glass');
      const columns=circle(36.2,1.15,48);
      for (const [x,y] of columns) {
        if (x+y>0) block(.52,.52,1.15,5.4,x,y,'concrete');
      }
      round(36.6,36.6,5.4,5.85,'concrete');
      const domeZ = (r: number) => 5.85 + 8.6 * (1-(r/36.5)**2);
      for (let k=14;k>0;k--) {
        const r=36.5*k/14, inner=36.5*(k-1)/14;
        const base=circle(r,domeZ(r)), top=circle(inner,domeZ(inner));
        for (let i=0;i<base.length;i++) {
          const j=(i+1)%base.length;
          const light = .86 + .24 * (1-(r/36.5)**2) + .2*(base[i][0]-base[i][1])/60;
          face([base[i],base[j],top[j],top[i]],'metal',light);
        }
      }
      trace(circle(36.5,domeZ(36.5)));
      ctx.closePath();
      blendGrain();
      for (const [x,y] of circle(1,0,32)) line(
        Array.from({length:17},(_,i)=>{ const r=36.5-i*2.15; return [x*r,y*r,domeZ(r)]; }),
        .12,P.domeRib+'64');
      round(3.5,3.2,14.38,14.74,'concrete');
    } else {
      shadow(5,19);
      block(6,6,0,.9); block(4.3,4.3,.9,1.9); block(2.6,2.6,1.9,16.5);
      const top=quad(2.6,2.6,16.5);
      for (let i=0;i<4;i++) {
        const points=[top[i],top[(i+1)%4],[0,0,18.3]] as Point3[];
        if (signedArea(points)>0) face(points,'stone',.86);
      }
    }
    const key = `eur-monument-${monument.id}-${day ? 'day' : 'night'}`;
    scene.textures.addCanvas(key, canvas);
    const extent = half*2*monument.scale*scale;
    images.push(scene.add.image(site.x*scale,site.y*scale,key).setDisplaySize(extent,extent).setDepth(-7.3).setVisible(false));
  }
  return (active: boolean) => { for (const image of images) image.setVisible(active); };
}
