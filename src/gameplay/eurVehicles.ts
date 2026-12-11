import type Phaser from 'phaser';
import type { DrivePalette } from './drivePalette';

type VehiclePalette = DrivePalette['vehicles'];

/** Cinquecento F vista dall'alto, con il muso a destra. */
function createCinquecento(scene: Phaser.Scene, C: VehiclePalette['cinquecento']) {
  const canvas = document.createElement('canvas');
  canvas.width = 480; canvas.height = 216;
  const c = canvas.getContext('2d')!;
  c.scale(3, 3);
  const pill = (x: number, y: number, w: number, h: number, r: number, fill: string) => {
    c.beginPath(); c.roundRect(x, y, w, h, r); c.fillStyle = fill; c.fill();
  };
  for (const x of [25, 117]) for (const y of [2, 63]) pill(x, y, 18, 7, 3, C.tyre);
  c.beginPath();
  c.moveTo(6, 33);
  c.bezierCurveTo(6, 12, 17, 3, 44, 3);
  c.bezierCurveTo(66, 0, 105, 1, 123, 6);
  c.bezierCurveTo(149, 7, 154, 18, 155, 36);
  c.bezierCurveTo(154, 54, 149, 65, 123, 66);
  c.bezierCurveTo(105, 71, 66, 72, 44, 69);
  c.bezierCurveTo(17, 69, 6, 60, 6, 39);
  c.closePath();
  const enamel = c.createLinearGradient(0, 0, 0, 72);
  enamel.addColorStop(0, C.enamelLight); enamel.addColorStop(.47, C.enamel); enamel.addColorStop(1, C.enamelShade);
  c.fillStyle = enamel; c.fill();
  c.strokeStyle = C.outline; c.lineWidth = 2; c.stroke();
  pill(9, 18, 6, 36, 3, C.rearBumper);
  pill(151, 15, 7, 42, 3, C.frontBumper);
  pill(143, 28, 7, 16, 2, C.plate);
  pill(24, 21, 28, 30, 7, C.engineLid);
  for (let x = 26; x < 42; x += 4) pill(x, 24, 1.5, 24, .6, C.louvre);
  pill(42, 9, 70, 54, 17, C.glass);
  pill(55, 11, 42, 50, 11, C.roof);
  pill(59, 15, 34, 42, 8, C.sunroof);
  pill(62, 18, 29, 2, 1, C.sunroofBar);
  pill(99, 14, 8, 39, 3, C.windscreen);
  pill(49, 17, 3, 36, 1, C.rearWindow);
  for (const y of [14, 58]) {
    c.beginPath(); c.ellipse(139, y, 7, 6, 0, 0, Math.PI * 2);
    c.fillStyle = C.headlightRim; c.fill();
    c.beginPath(); c.ellipse(140, y, 4.5, 4, 0, 0, Math.PI * 2);
    c.fillStyle = C.headlight; c.fill();
    pill(13, y - 4, 5, 9, 2, C.tail);
  }
  scene.textures.addCanvas('eur-cinquecento', canvas);
}

/** Illustrazioni ortografiche, muso a destra. Il canvas supersampled resta nitido al cambio di zoom. */
export function createEurVehicleSprites(scene: Phaser.Scene, V: VehiclePalette) {
  const A = V.car, B = V.busParts, P = V.policeMarks, S = V.scooterParts;
  function vehicle(key: string, w: number, h: number, color: string, kind: 'car' | 'bus' | 'scooter' | 'police') {
    const canvas = document.createElement('canvas');
    canvas.width = w * 3; canvas.height = h * 3;
    const c = canvas.getContext('2d')!;
    c.scale(3, 3);
    const rect = (x: number, y: number, width: number, height: number, radius: number, fill: string | CanvasGradient) => {
      c.beginPath(); c.roundRect(x, y, width, height, radius); c.fillStyle = fill; c.fill();
    };
    const gradient = (from: string, mid: string, to: string) => {
      const g = c.createLinearGradient(0, 3, 0, h - 3);
      g.addColorStop(0, from); g.addColorStop(.24, mid); g.addColorStop(.66, mid); g.addColorStop(1, to);
      return g;
    };
    if (kind === 'scooter') {
      rect(1,h/2-4,17,8,3,S.tyre); rect(w-20,h/2-4,19,8,3,S.tyre);
      rect(8,h/2-7,w-16,14,7,gradient(S.bodyLight, color, S.bodyShade));
      rect(23,9,16,16,7,S.seat); rect(41,6,6,22,3,S.handlebar);
      c.beginPath(); c.ellipse(45,17,8,8,0,0,Math.PI*2); c.fillStyle=S.helmet; c.fill();
      rect(w-10,13,6,8,2,S.headlight); rect(8,14,5,6,2,S.tail);
    } else {
      const bus = kind === 'bus';
      const radius = bus ? 9 : 13;
      for (const x of [w*.2, w*.72]) for (const y of [0,h-8]) rect(x,y,15,8,2,A.tyre);
      rect(0,3,w,h-6,radius,A.underbody);
      rect(2,5,w-4,h-10,radius,gradient(A.bodyLight, color, A.bodyShade));
      const glass = gradient(A.glassLight,A.glass,A.glassShade);
      if (bus) {
        rect(10,9,w-20,8,2,glass); rect(10,h-17,w-20,8,2,glass);
        rect(w-31,10,20,h-20,5,glass);
        for (let x=22;x<w-35;x+=21) {
          rect(x,9,3,8,1,B.pillar); rect(x,h-17,3,8,1,B.pillar);
        }
        rect(33,22,w-79,h-44,5,B.roofPanel);
        rect(w*.36,h*.33,w*.23,h*.34,5,B.hatch);
        rect(w*.39,h*.39,w*.17,h*.21,3,B.hatchInner);
      } else {
        const canopy = [.23,.69,.77,.71,.22,.16];
        c.beginPath();
        canopy.forEach((x,i) => {const y=[.19,.18,.36,.78,.81,.62][i]*h; if (i===0) c.moveTo(x*w,y); else c.lineTo(x*w,y);});
        c.closePath(); c.fillStyle=glass; c.fill();
        rect(w*.34,h*.24,w*.24,h*.51,4,gradient(A.roofLight,color,A.roofShade));
        rect(w*.64,h*.26,w*.015,h*.46,1,A.glint);
        for (const y of [5,h-10]) rect(w*.61,y,10,5,2,A.mirror);
        rect(w*.79,h*.28,w*.12,2,1,A.hoodLine);
        if (kind === 'police') {
          rect(w*.36,h*.44,w*.19,h*.13,2,P.stripe);
          rect(w*.47,h*.28,9,h*.44,2,P.lightbar);
          rect(w*.47,h*.29,9,h*.18,2,P.blue);
          rect(w*.47,h*.52,9,h*.18,2,P.blueDeep);
        }
      }
      for (const y of [10,h-18]) {
        rect(w-11,y,8,8,2,A.headlightRim); rect(w-8,y+1,4,6,1,A.headlight);
        rect(3,y,6,8,2,A.tailRim); rect(3,y+1,3,6,1,A.tail);
      }
      rect(w-7,h*.35,4,h*.3,1,A.grille);
      rect(2,h*.43,5,h*.14,1,A.plate);
    }
    scene.textures.addCanvas(key, canvas);
  }
  createCinquecento(scene, V.cinquecento);
  vehicle('eur-police',136,74,V.police,'police');
  vehicle('eur-scooter',76,34,V.scooter,'scooter');
  vehicle('eur-bus',250,78,V.bus,'bus');
  V.bodies.forEach((color, i) => vehicle(`eur-auto-${i}`,128,70,color,'car'));
}
