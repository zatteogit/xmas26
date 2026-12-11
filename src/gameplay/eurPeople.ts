import type Phaser from 'phaser';
import geometry from '../../assets/sorgenti-gioco/eur-vettoriale.json';
import type { Item } from '../../schemas';
import { eurCrossings, type Crossing } from './eurPaint';
import { CURB, ROAD, SOLID, WATER } from './city';
import { sampleRoute, type Pt } from './route';

export const eurPeople = ['driver', 'warden', 'rose', 'sand', 'mint'] as const;
export type PersonStyle = typeof eurPeople[number];

const clothes: Record<PersonStyle, [string, string, string]> = {
  driver: ['#376eb1', '#d2a17e', '#352922'],
  warden: ['#263e5c', '#c79573', '#e3ecec'],
  rose: ['#b7516b', '#ba845c', '#3d2c28'],
  sand: ['#c1945e', '#d9af91', '#57473a'],
  mint: ['#438a7e', '#946444', '#222833'],
};

/** Personaggi in pianta, rivolti a destra, disegnati per restare leggibili in pochi pixel. */
export function createEurPeopleSprites(scene: Phaser.Scene) {
  for (const style of eurPeople) for (let frame = 0; frame < 3; frame++) {
    const canvas = document.createElement('canvas');
    canvas.width = 120; canvas.height = 96;
    const c = canvas.getContext('2d')!;
    c.scale(2, 2);
    const [coat, skin, hair] = clothes[style];
    const oval = (x: number, y: number, width: number, height: number, fill: string) => {
      c.beginPath(); c.ellipse(x,y,width,height,0,0,Math.PI*2); c.fillStyle=fill; c.fill();
    };
    oval(30,26,23,17,'#12172248');
    const step = frame ? (frame === 1 ? 1 : -1) : 0;
    oval(16 + step*5,16,6.8,4.4,'#25272c');
    oval(16 - step*5,30,6.8,4.4,'#25272c');
    oval(30,23,13,16,'#222932');
    oval(30,22,12,14,coat);
    oval(29 - step*3,8,7.3,4,coat);
    oval(29 + step*3,36,7.3,4,coat);
    oval(35 - step*3,8,3.8,3,skin);
    oval(35 + step*3,36,3.8,3,skin);
    oval(41,22,9.3,8.7,'#332920');
    oval(42,22,8.5,8,skin);
    oval(40,22,7,7.8,hair);
    if (style === 'warden') { oval(45,22,4.3,6.8,'#e6eeee'); oval(47,22,2.4,4.6,'#a4bcc4'); }
    scene.textures.addCanvas(personTexture(style, frame), canvas);
  }
}

export const personTexture = (style: PersonStyle, frame = 0) => `eur-person-${style}-${frame}`;

const paths = geometry.paths
  .filter(flat => flat.length >= 4)
  .map(flat => Array.from({ length: flat.length / 2 }, (_, i) => ({ x: flat[i * 2], y: flat[i * 2 + 1] })))
  .filter(path => Math.hypot(path[0].x-path.at(-1)!.x, path[0].y-path.at(-1)!.y) >= 5);

export function eurSidewalk(anchor: Pt, scale: number, isWalkable: (x: number, y: number) => boolean, used: Set<Pt[]>) {
  const best = paths.filter(path => !used.has(path)).map(path => ({
    path, distance: Math.min(...path.map(p => Math.hypot(p.x - anchor.x / scale, p.y - anchor.y / scale))),
  })).filter(p => p.distance < 65).sort((a,b) => a.distance - b.distance);
  for (const { path } of best) {
    const points = sampleRoute(path, Math.max(16, path.length * 3), .6).map(p=>({x:p.x*scale,y:p.y*scale}));
    // Si usa il tratto pedonale continuo più lungo, lontano da acqua e carreggiata.
    let segment: Pt[] = [], longest: Pt[] = [];
    for (const p of points) {
      if (isWalkable(p.x, p.y)) {
        segment.push(p);
        if (segment.length > longest.length) longest = segment;
      } else segment = [];
    }
    const length = longest.slice(1).reduce((sum,p,i) => sum + Math.hypot(p.x-longest[i].x,p.y-longest[i].y), 0);
    if (length >= 5 * scale) {
      used.add(path);
      return { points: longest, length };
    }
  }
}

type WalkLook = NonNullable<Item['walkLook']>;
const defaultLook: WalkLook = {
  top: '#243554', trousers: '#b7aa91', trim: '#f5ecde', pattern: 'plain', shorts: false, glasses: false,
};

export function createLuigiWalkSprites(scene: Phaser.Scene, outfit?: Item, hat?: Item) {
  const sprite = luigiWalkTexture(outfit,hat);
  if (scene.textures.exists(sprite)) return;
  const look = outfit?.walkLook ?? defaultLook;
  const head = scene.textures.exists('char.luigi.walk-head')
    ? scene.textures.get('char.luigi.walk-head').getSourceImage() as HTMLImageElement : undefined;
  for (let frame=0; frame<3; frame++) {
    const canvas = document.createElement('canvas');
    canvas.width=192; canvas.height=152;
    const c=canvas.getContext('2d')!;
    c.scale(2,2);
    const ellipse=(x:number,y:number,rx:number,ry:number,fill:string|CanvasGradient,angle=0) => {
      c.beginPath(); c.ellipse(x,y,rx,ry,angle,0,Math.PI*2); c.fillStyle=fill; c.fill();
    };
    const stroke=(color:string,width:number, line:number[]) => {
      c.beginPath(); c.moveTo(line[0],line[1]);
      for(let i=2;i<line.length;i+=2) c.lineTo(line[i],line[i+1]);
      c.strokeStyle=color; c.lineWidth=width; c.lineCap='round'; c.lineJoin='round'; c.stroke();
    };
    const step=frame===1 ? 1 : frame===2 ? -1 : 0;
    ellipse(47,42,37,29,'#15141c45');
    for (const sign of [-1,1]) {
      const stride=step*sign, y=37+sign*11;
      ellipse(28+stride*9,y,15,7.5,look.shorts ? '#d2a27b' : look.trousers);
      if(look.shorts) ellipse(35+stride*5,y,8,7.6,look.trousers);
      ellipse(18+stride*12,y,9.5,5.6,'#33313b');
      ellipse(17+stride*12,y-.6,8.5,4.7,'#eee8df');
      stroke('#655b55',1.2,[16+stride*12,y-2,19+stride*12,y+1]);
      ellipse(45-stride*5,37+sign*25,12,6.1,look.top);
      ellipse(52-stride*8,37+sign*26,5,4.4,'#c8946e');
    }
    const textile=c.createLinearGradient(36,15,54,60);
    textile.addColorStop(0,look.top);textile.addColorStop(.64,look.top);textile.addColorStop(1,'#2b2930');
    ellipse(46,37,21,24,'#1d222b');
    ellipse(46,36,19.5,22.4,textile);
    c.save(); c.clip();
    if(look.pattern==='floral'||look.pattern==='baroque'||look.pattern==='camo') {
      for(let i=0;i<18;i++) {
        const x=29+i*17%38,y=15+i*29%44;
        ellipse(x,y,look.pattern==='camo'?5:3.6,2.1,i%3 ? look.trim : '#ece0b9',i);
        if(look.pattern==='floral') ellipse(x+1.4,y-1.6,1.35,3.8,look.trim,i+.8);
      }
    } else if(look.pattern==='stripe'||look.pattern==='check') {
      for(let y=16;y<59;y+=7) stroke(look.trim,look.pattern==='check'?1.9:2.6,[26,y,67,y]);
      if(look.pattern==='check') for(let x=28;x<67;x+=7) stroke('#dbd1c57b',1.8,[x,13,x,59]);
    }
    c.restore();
    // Colletto e profilo delle spalle restano leggibili anche con uno sprite piccolo.
    stroke(look.trim,2.8,[56,24,52,36,56,48]);
    stroke('#ffffff40',1.3,[37,20,43,17,51,17]);
    if(head) c.drawImage(head,52,20,33,33);
    else {
      ellipse(67,36,15,14,'#754c39'); ellipse(68,35,13.8,13.1,'#d7a076');
      ellipse(78,36,5.3,4.1,'#d9a377');
      stroke('#36251f',1.7,[76,31,78,33]); stroke('#36251f',1.7,[78,40,76,42]);
      ellipse(63,30,7.2,5.4,'#e5b28a',.6);
    }
    if (look.glasses) {
      stroke('#232329',1.8,[76,24,79,30,78,36,79,41,75,47]);
      ellipse(78,29.3,3.7,3.4,'#29282d'); ellipse(78,42,3.7,3.4,'#29282d');
    }
    if (hat?.walkHat === 'santa') {
      c.beginPath(); c.moveTo(72,21); c.quadraticCurveTo(53,19,53,30);
      c.quadraticCurveTo(44,34,41,41); c.quadraticCurveTo(55,40,66,50);
      c.quadraticCurveTo(74,54,76,47); c.closePath();
      const red=c.createLinearGradient(52,21,70,51);
      red.addColorStop(0,'#f34c49'); red.addColorStop(1,'#8e1733');
      c.fillStyle=red;c.fill();stroke('#fff5df',5.7,[72,23,74,31,74,42,72,48]);
      ellipse(41,40,5.7,5.2,'#fff5df');
    } else if(hat?.walkHat === 'cap') {
      ellipse(65,36,13,13,'#273347'); ellipse(53,36,7,9,'#171e2b');
      stroke('#697d91',1.4,[61,25,65,35,62,47]);
    }
    scene.textures.addCanvas(luigiWalkTexture(outfit,hat,frame),canvas);
  }
}

export const luigiWalkTexture=(outfit?:Item,hat?:Item,frame=0)=>`eur-luigi-walk-${outfit?.id ?? "default"}-${hat?.id ?? "bare"}-${frame}`;

/** Trova un ingresso raggiungibile a piedi e vicino alla fine della corsia, verso il luogo richiesto. */
export function eurWalkIn(end: Pt, toward: Pt, scale: number, surface: (x: number,y: number)=>number) {
  const heading=Math.atan2(toward.y-end.y,toward.x-end.x);
  const candidates: {point:Pt; score:number}[]=[];
  for(const distance of [9,12,15,7,18,5]) for(let i=0;i<24;i++) {
    const angle=heading+(i%2 ? 1 : -1)*Math.ceil(i/2)*Math.PI/12;
    const point={x:end.x+Math.cos(angle)*distance*scale,y:end.y+Math.sin(angle)*distance*scale};
    if (surface(point.x,point.y)!==0) continue;
    const steps=Math.ceil(distance*2);
    const clear=Array.from({length:steps-1},(_,n)=>(n+1)/steps).every(t=>{
      const s=surface(end.x+(point.x-end.x)*t,end.y+(point.y-end.y)*t);
      return s===0||s===ROAD||s===CURB;
    });
    if (!clear) continue;
    if (![[-1,0],[1,0],[0,-1],[0,1]].every(([dx,dy])=>surface(point.x+dx*scale,point.y+dy*scale)===0)) continue;
    const score=Math.abs(distance-11)*.9+Math.abs(Math.ceil(i/2))*1.45;
    candidates.push({point,score});
  }
  return candidates.sort((a,b)=>a.score-b.score)[0]?.point;
}

export function eurPedCrossing(anchor: Pt, scale: number, surface: (x:number,y:number)=>number, used: Set<Crossing>) {
  const close=eurCrossings.filter(z=>!used.has(z)&&Math.hypot(anchor.x/scale-z.x,anchor.y/scale-z.y)<42);
  close.sort((a,b)=>Math.hypot(anchor.x/scale-a.x,anchor.y/scale-a.y)-Math.hypot(anchor.x/scale-b.x,anchor.y/scale-b.y));
  for (const zebra of close) {
    for (const padding of [1.4,2.1]) {
      const r=zebra.width/2+padding, dx=-Math.sin(zebra.heading)*r, dy=Math.cos(zebra.heading)*r;
      const points=Array.from({length:13},(_,i)=>({x:(zebra.x+(i/6-1)*dx)*scale,y:(zebra.y+(i/6-1)*dy)*scale}));
      if (points.some(p=>{ const s=surface(p.x,p.y); return s===WATER||s===SOLID; })) continue;
      if ([points[0],points[12]].some(p=>surface(p.x,p.y)===ROAD)) continue;
      used.add(zebra);
      return {points,length:2*r*scale};
    }
  }
}
