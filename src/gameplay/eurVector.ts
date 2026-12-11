import Phaser from 'phaser';
import { paintEurBuilding, roofAngle, roofStyle } from './eurBuildings';
import { eurCrossings, paintAtCrossing } from './eurPaint';
import { eurRoadList, type EurRoad } from './eurRoads';
import { drawEurMonuments, hasMonumentModel } from './eurMonuments';
import { CURB, ROAD, SOLID, WATER } from './city';
import { tint, type DrivePalette } from './drivePalette';
import type { City } from '../../schemas';
import geometry from '../../assets/sorgenti-gioco/eur-vettoriale.json';

/** Ciò che la città decide della mappa vettoriale: colori già risolti, monumenti, cordolo e materiali. */
export type EurMapStyle = {
  palette: Pick<DrivePalette, 'map' | 'buildings' | 'monuments'>;
  monuments: City['monuments'];
  curb: number;
  textures: City['textures'];
};

type Shape = { rings: number[][]; height?: number; kind?: number };
type Tile = { bounds: Phaser.Geom.Rectangle; draw: Phaser.GameObjects.Graphics };
const tileSize = 140;
const markCellSize = 12;

function paintRoadMarks(roads: EurRoad[]) {
  const laneMarks = roads.flatMap(([width, points, major, lanes, junctions]) => {
    if (lanes < 2) return [];
    const along = [0];
    for (let i = 2; i < points.length; i += 2) along.push(along.at(-1)! + Math.hypot(points[i] - points[i-2], points[i+1] - points[i-1]));
    const total = along.at(-1)!;
    const exclusion = junctions.map(i => along[i]);
    const marks: number[][] = [];
    const dash = major ? 2 : 1.6, period = major ? 5 : 3.8;
    let segment = 1;
    for (let d = 1.3; d + dash < total - .75; d += period) {
      if (exclusion.some(at => Math.abs(d + dash / 2 - at) < width * .59 + 1.8)) continue;
      while (along[segment] < d) segment++;
      if (d + dash > along[segment]) continue;
      const i = segment * 2, span = along[segment] - along[segment - 1];
      if (!span) continue;
      const dx = (points[i] - points[i - 2]) / span, dy = (points[i + 1] - points[i - 1]) / span;
      const x = points[i - 2] + dx * (d - along[segment - 1]), y = points[i - 1] + dy * (d - along[segment - 1]);
      for (let lane = 1; lane < lanes; lane++) {
        const offset = (lane / lanes - .5) * width;
        const ax = x - dy * offset, ay = y + dx * offset;
        if ([0, .5, 1].some(t => paintAtCrossing(ax + dx * dash * t, ay + dy * dash * t))) continue;
        marks.push([ax, ay, ax + dx * dash, ay + dy * dash]);
      }
    }
    return marks;
  });

  const directionMarks = roads.flatMap(([width, points, , , junctions, forward, backward]) => {
    if ((forward > 0) === (backward > 0)) return [];
    const exclusion = junctions.map(i => [points[i * 2], points[i * 2 + 1]]);
    const marks: number[][] = [], stride = 19;
    const dir = forward ? 1 : -1;
    let gap = stride * .52;
    for (let i = 2; i < points.length; i += 2) {
      const ax = points[i - 2], ay = points[i - 1];
      const span = Math.hypot(points[i] - ax, points[i + 1] - ay);
      if (!span) continue;
      const dx = (points[i] - ax) / span, dy = (points[i + 1] - ay) / span;
      while (gap < span) {
        const x = ax + dx * gap, y = ay + dy * gap;
        if (!exclusion.some(([jx, jy]) => Math.hypot(x - jx, y - jy) < width * .8)) {
          const lanes = forward || backward;
          for (let lane = 0; lane < lanes; lane++) {
            const offset = ((lane + .5) / lanes - .5) * width;
            const ax = x - dy * offset, ay = y + dx * offset;
            if (!paintAtCrossing(ax, ay)) marks.push([ax, ay, dx * dir, dy * dir]);
          }
        }
        gap += stride;
      }
      gap -= span;
    }
    return marks;
  });

  const markCells = new Map<string, number[][]>();
  for (const mark of [...laneMarks, ...directionMarks.map(([x, y, dx, dy]) => [x - dx, y - dy, x + dx * 1.35, y + dy * 1.35])]) {
    const [ax, ay, bx, by] = mark;
    for (let x = Math.floor((Math.min(ax, bx) - .8) / markCellSize); x <= Math.floor((Math.max(ax, bx) + .8) / markCellSize); x++) {
      for (let y = Math.floor((Math.min(ay, by) - .8) / markCellSize); y <= Math.floor((Math.max(ay, by) + .8) / markCellSize); y++) {
        const key = `${x}:${y}`;
        const marks = markCells.get(key);
        if (marks) marks.push(mark);
        else markCells.set(key, [mark]);
      }
    }
  }

  // Pochi tracciati SVG per il radar, raggruppati per larghezza.
  const paths = new Map<number, string[]>();
  for (const [width, points] of roads) {
    const data = `M${points[0]},${points[1]} L${points.slice(2).join(' ')}`;
    const group = paths.get(Math.round(width * 10) / 10);
    if (group) group.push(data);
    else paths.set(Math.round(width * 10) / 10, [data]);
  }
  const radar = [...paths].map(([width, data]) => ({ width, d: data.join(' ') }));
  return { roads, laneMarks, directionMarks, markCells, radar };
}

let painted: ReturnType<typeof paintRoadMarks> | undefined;
/** Segnaletica calcolata sulle carreggiate in uso: si rifà solo se la città cambia le larghezze. */
function roadMarks() {
  const roads = eurRoadList();
  if (painted?.roads !== roads) painted = paintRoadMarks(roads);
  return painted;
}

export function eurPaintAt(x: number, y: number) {
  if (paintAtCrossing(x, y)) return true;
  return roadMarks().markCells.get(`${Math.floor(x / markCellSize)}:${Math.floor(y / markCellSize)}`)?.some(([ax, ay, bx, by]) => {
    const dx = bx - ax, dy = by - ay;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)));
    return Math.hypot(x - ax - t * dx, y - ay - t * dy) < .72;
  }) ?? false;
}

function strokeRoadMask(ctx: CanvasRenderingContext2D, extra = 0) {
  ctx.lineJoin = ctx.lineCap = 'round';
  for (const [w, points] of eurRoadList()) {
    ctx.beginPath();
    ctx.moveTo(points[0], points[1]);
    for (let i = 2; i < points.length; i += 2) ctx.lineTo(points[i], points[i + 1]);
    ctx.lineWidth = w + extra;
    ctx.stroke();
  }
}

export function drawEurVector(scene: Phaser.Scene, scale: number, shadow: { length: number; opacity: number }, trees: number[][], day: boolean, style: EurMapStyle) {
  const tiles: Tile[] = [];
  const M = style.palette.map, curbWidth = style.curb;
  const { roads, laneMarks, directionMarks } = roadMarks();
  const tone = (n: number) => day ? Phaser.Display.Color.GetColor(
    Math.min(255, ((n >> 16) & 255) * 1.22 + 39),
    Math.min(255, ((n >> 8) & 255) * 1.19 + 40),
    Math.min(255, (n & 255) * .98 + 39),
  ) : n;
  const vec = (flat: number[]) => {
    const points = [];
    for (let i = 0; i < flat.length; i += 2) points.push(new Phaser.Math.Vector2(flat[i] * scale, flat[i + 1] * scale));
    return points;
  };
  const path = (g: Phaser.GameObjects.Graphics, ring: number[][], color: number, x = 0, y = 0, alpha = 1) => {
    const flat = ring.flat();
    const holes: number[] = [];
    let index = 0;
    for (const part of ring.slice(0, -1)) { index += part.length / 2; holes.push(index); }
    const triangles = Phaser.Geom.Polygon.Earcut(flat, holes);
    g.fillStyle(tone(color), alpha);
    for (let i = 0; i < triangles.length; i += 3) {
      const a = triangles[i] * 2, b = triangles[i + 1] * 2, c = triangles[i + 2] * 2;
      g.fillTriangle((flat[a] + x) * scale, (flat[a + 1] + y) * scale, (flat[b] + x) * scale, (flat[b + 1] + y) * scale, (flat[c] + x) * scale, (flat[c + 1] + y) * scale);
    }
  };

  function layer<T>(entries: T[], depth: number, boundsOf: (v: T) => number[], paint: (g: Phaser.GameObjects.Graphics, v: T) => void) {
    const buckets = new Map<string, Tile>();
    for (const entry of entries) {
      const flat = boundsOf(entry);
      if (flat.length < 2) continue;
      const key = `${Math.floor(flat[0] / tileSize)}:${Math.floor(flat[1] / tileSize)}`;
      let tile = buckets.get(key);
      if (!tile) {
        tile = { bounds: new Phaser.Geom.Rectangle(flat[0] * scale, flat[1] * scale, 0, 0), draw: scene.add.graphics().setDepth(depth).setVisible(false) };
        buckets.set(key, tile);
        tiles.push(tile);
      }
      const { bounds } = tile;
      for (let i = 0; i < flat.length; i += 2) {
        const x = flat[i] * scale, y = flat[i + 1] * scale;
        const right = Math.max(bounds.right, x), bottom = Math.max(bounds.bottom, y);
        bounds.x = Math.min(bounds.x, x); bounds.y = Math.min(bounds.y, y);
        bounds.width = right - bounds.x; bounds.height = bottom - bounds.y;
      }
      paint(tile.draw, entry);
    }
  }

  const [width, height] = geometry.size;
  const base = scene.add.graphics().setDepth(-19).fillStyle(tone(tint(M.base))).fillRect(0, 0, width * scale, height * scale);
  const land: Shape[] = geometry.land.map(([kind, rings]) => ({ kind, rings })) as Shape[];
  const roofs: Shape[] = (geometry.roofs as [number, number[][]][]).filter(([, rings], index) => !hasMonumentModel(rings, index, style.monuments)).map(([height, rings]) => ({ height, rings })) as Shape[];
  const footprint = (v: Shape) => v.rings[0];
  const ground = [M.park, M.wood, M.water, M.plaza].map(tint);
  for (let kind = 0; kind < ground.length; kind++) {
    layer(land.filter(v => v.kind === kind), -18 + kind, footprint, (g, v) => {
      if (kind === 2) for (const ring of v.rings) g.lineStyle(2.4 * scale, tone(tint(M.waterEdge))).strokePoints(vec(ring), true);
      path(g, v.rings, ground[kind]);
      if (kind === 2) for (const ring of v.rings) {
        g.lineStyle(.38 * scale, tone(tint(M.waterEdge)), day ? .76 : .48).strokePoints(vec(ring), true);
      }
    });
  }
  layer(geometry.paths, -14, v => v, (g, v) => g.lineStyle(.85 * scale, tone(tint(M.footpath)), .52).strokePoints(vec(v)));
  const paintRoad = (g: Phaser.GameObjects.Graphics, points: number[], width: number, color: number) => {
    const line = vec(points);
    g.lineStyle(width * scale, color).strokePoints(line);
    g.fillStyle(color);
    for (const p of line) g.fillCircle(p.x, p.y, width * scale / 2);
  };
  const curb = tint(day ? M.curbDay : M.curbNight);
  // Due gradini entro il profilo dei cordoli: il bordo esterno è in ombra, quello interno prende luce.
  layer(roads, -13.1, v => v[1], (g, [w, v]) =>
    paintRoad(g, v, w + curbWidth, Phaser.Display.Color.IntegerToColor(curb).darken(day ? 19 : 23).color));
  layer(roads, -13, v => v[1], (g, [w, v]) => paintRoad(g, v, w + curbWidth * .66, curb));
  layer(roads, -12, v => v[1], (g, [w, v]) => paintRoad(g, v, w, tint(day ? M.asphaltDay : M.asphaltNight)));
  layer(laneMarks, -11, v => v, (g, [ax, ay, bx, by]) => {
    g.lineStyle(.14 * scale, tint(day ? M.paintDay : M.laneNight), day ? .8 : .65)
      .lineBetween(ax * scale, ay * scale, bx * scale, by * scale);
  });
  layer(directionMarks, -11, v => v.slice(0, 2), (g, [x, y, dx, dy]) => {
    const shaftX = x + dx * .8, shaftY = y + dy * .8;
    g.lineStyle(.14 * scale, tint(day ? M.paintDay : M.arrowNight), day ? .76 : .61)
      .lineBetween((x - dx) * scale, (y - dy) * scale, shaftX * scale, shaftY * scale);
    g.fillStyle(tint(day ? M.paintDay : M.arrowNight), day ? .76 : .61).fillTriangle(
      (x + dx * 1.35) * scale, (y + dy * 1.35) * scale,
      (x + dx * .52 - dy * .43) * scale, (y + dy * .52 + dx * .43) * scale,
      (x + dx * .52 + dy * .43) * scale, (y + dy * .52 - dx * .43) * scale,
    );
  });
  layer(eurCrossings, -11, v => [v.x, v.y], (g, { x, y, heading, width, length }) => {
    const ux = Math.cos(heading), uy = Math.sin(heading);
    const clear = width / 2;
    g.lineStyle(.31 * scale, tint(day ? M.paintDay : M.zebraNight), day ? .86 : .71);
    for (let offset = -clear + .33; offset < clear; offset += .66) {
      const cx = x - uy * offset, cy = y + ux * offset;
      g.lineBetween((cx - ux * length / 2) * scale, (cy - uy * length / 2) * scale,
        (cx + ux * length / 2) * scale, (cy + uy * length / 2) * scale);
    }
  });
  if (shadow.length && shadow.opacity) layer(roofs, -10, footprint, (g, v) => {
    const h = v.height! * shadow.length / 12;
    path(g, v.rings, tint(M.roofShadowFar), h * .48, h * .78, .49 * shadow.opacity);
    path(g, v.rings, tint(M.roofShadowNear), h * .26, h * .46, .58 * shadow.opacity);
  });

  layer(trees, -9, v => v.slice(0, 2), (g, [x, y, r]) => {
    if (shadow.length) {
      const shift = r * shadow.length / 12;
      g.fillStyle(tint(M.treeShadow), .58 * shadow.opacity).fillEllipse((x + shift * .8) * scale, (y + shift * 1.1) * scale, r * 2.8 * scale, r * 1.9 * scale);
    }
    const shade = tone(tint(M.tree)), light = tone(tint(M.treeLight));
    g.fillStyle(shade).fillEllipse(x * scale, y * scale, r * 2 * scale, r * 1.77 * scale);
    g.fillStyle(light, .48).fillEllipse((x - r * .13) * scale, (y - r * .16) * scale, r * 1.66 * scale, r * 1.34 * scale);
    g.fillStyle(light, .72).fillEllipse((x - r * .23) * scale, (y - r * .26) * scale, r * 1.20 * scale, r * .82 * scale);
  });
  layer(roofs, -8, footprint, (g, v) => paintEurBuilding(g, v.rings, v.height!, scale, day, path, style.palette.buildings));

  const monuments = drawEurMonuments(scene, scale, day, style.monuments, style.palette.monuments, style.textures.stone);
  base.setVisible(false);
  return (cam: Phaser.Cameras.Scene2D.Camera, active = true) => {
    base.setVisible(active); monuments(active);
    const padding = 30 * scale;
    const { x, y, width, height } = cam.worldView;
    for (const { bounds, draw } of tiles) {
      draw.setVisible(active && bounds.right >= x - padding && bounds.x <= x + width + padding && bounds.bottom >= y - padding && bounds.y <= y + height + padding);
    }
  };
}

/** Maschera di superfici e ingombri costruita dalle stesse sagome disegnate da Phaser. */
export function eurTerrain(curbWidth: number) {
  const [width, height] = geometry.size;
  const canvas = document.createElement('canvas');
  canvas.width = width; canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  const surface = new Uint8Array(width * height);
  const mark = (kind: number) => {
    const pixels = ctx.getImageData(0, 0, width, height).data;
    for (let i = 0; i < surface.length; i++) if (pixels[i * 4 + 3] >= 128) surface[i] = kind;
    ctx.clearRect(0, 0, width, height);
  };
  const trace = (points: number[]) => {
    ctx.moveTo(points[0], points[1]);
    for (let i = 2; i < points.length; i += 2) ctx.lineTo(points[i], points[i + 1]);
  };
  const fill = (rings: number[][]) => {
    ctx.beginPath();
    for (const ring of rings) { trace(ring); ctx.closePath(); }
    ctx.fill('evenodd');
  };
  for (const [kind, rings] of geometry.land as [number, number[][]][]) if (kind === 2) fill(rings);
  mark(WATER);
  strokeRoadMask(ctx, curbWidth);
  mark(CURB);
  strokeRoadMask(ctx);
  mark(ROAD);
  for (const [, rings] of geometry.roofs as [number, number[][]][]) fill(rings);
  mark(SOLID);

  const under = (x: number, y: number) => {
    const mx = Math.floor(x), my = Math.floor(y);
    return mx >= 0 && mx < width && my >= 0 && my < height ? surface[my * width + mx] : SOLID;
  };
  const trees = geometry.trees.filter(([x, y, r]) => [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]].every(([dx, dy]) => under(x + dx, y + dy) === 0));
  for (const [x, y, r] of trees) {
    ctx.beginPath(); ctx.arc(x, y, r * .64, 0, Math.PI * 2); ctx.fill();
  }
  mark(SOLID);
  return { width, height, surface, trees };
}

/** Tracciati SVG delle strade per il radar. */
export const eurRadarRoads = () => roadMarks().radar;

/** I raster aggiungono materiale alle sagome; il perimetro resta disegnato in vettoriale. */
export function drawEurMaterials(scene: Phaser.Scene, scale: number, surface: Uint8Array, style: EurMapStyle) {
  const [width, height] = geometry.size;
  const T = style.textures;
  for (const [material, depth, opacity, repeat, source] of [
    ['asphalt', -11.5, T.asphaltOpacity, T.asphaltRepeat, T.asphalt],
    ['grass', -11.4, T.grassOpacity, T.grassRepeat, T.grass],
    ['stone', -7.5, T.stoneOpacity, T.stoneRepeat, T.stone],
  ] as const) {
    if (!scene.textures.exists(source)) continue;
    const mask = document.createElement('canvas');
    const density = material === 'grass' ? 1 : 2;
    mask.width = width * density; mask.height = height * density;
    const ctx = mask.getContext('2d')!;
    ctx.scale(density, density);
    const fill = (rings: number[][], x = 0, y = 0) => {
      ctx.beginPath();
      for (const ring of rings) {
        ctx.moveTo(ring[0] + x, ring[1] + y);
        for (let i = 2; i < ring.length; i += 2) ctx.lineTo(ring[i] + x, ring[i + 1] + y);
        ctx.closePath();
      }
      ctx.fill('evenodd');
    };
    if (material === 'stone') {
      const roofs = (geometry.roofs as [number, number[][]][]).filter(([,rings],index) => !hasMonumentModel(rings,index,style.monuments));
      const image = scene.textures.get(source).getSourceImage() as HTMLImageElement;
      for (let type=0;type<3;type++) {
        const sample = roofMaterial(image,type,style.palette.buildings);
        const pattern = ctx.createPattern(sample,'repeat')!;
        for (const [h,rings] of roofs) {
          const outer = rings[0];
          if (Math.floor(roofStyle(outer)/2) !== type) continue;
          const dx=-h*.33, dy=-h*.54;
          pattern.setTransform(new DOMMatrix().translate(outer[0]+dx,outer[1]+dy)
            .rotate(roofAngle(outer)).scale(repeat/sample.width,repeat/sample.height));
          ctx.fillStyle = pattern;
          fill(rings,dx,dy);
        }
      }
    } else if (material === 'asphalt') {
      strokeRoadMask(ctx);
    } else {
      if (material === 'grass') {
        for (const [kind, rings] of geometry.land as [number, number[][]][]) if (kind < 2) fill(rings);
      }
      const pixels = ctx.getImageData(0, 0, width, height);
      for (let i = 0; i < surface.length; i++) {
        const a = i * 4 + 3;
        if (surface[i] !== 0) pixels.data[a] = 0;
      }
      ctx.putImageData(pixels, 0, 0);
    }
    if (material !== 'stone') {
      const image = scene.textures.get(source).getSourceImage() as HTMLImageElement;
      const pattern = ctx.createPattern(image, 'repeat');
      if (!pattern) continue;
      pattern.setTransform(new DOMMatrix().scale(repeat / image.width, repeat / image.height));
      ctx.globalCompositeOperation = 'source-in';
      ctx.fillStyle = pattern;
      ctx.fillRect(0, 0, width, height);
    }
    const key = `eur-layer-${material}`;
    scene.textures.addCanvas(key, mask);
    scene.add.image(0, 0, key).setOrigin(0).setDisplaySize(width * scale, height * scale).setDepth(depth).setAlpha(opacity);
  }
}

/** I tre materiali sono raster periodici, con frequenze abbastanza larghe per la camera di guida. */
function roofMaterial(stone: HTMLImageElement, type: number, B: DrivePalette['buildings']) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 192;
  const ctx = canvas.getContext('2d')!;
  ctx.filter = 'grayscale(.72)';
  ctx.drawImage(stone,0,0,192,192);
  ctx.filter = 'none';
  ctx.fillStyle = [B.materialTile+'8c',B.materialGravel+'a6',B.materialMetal+'a6'][type];
  ctx.fillRect(0,0,192,192);
  if (type === 1) {
    for(let i=0;i<410;i++) {
      const x=(i*41+i*i*31)%192,y=(i*67+i*i*13)%192;
      ctx.fillStyle = i%2 ? B.speckLight+'4a' : B.speckDark+'4d';
      ctx.fillRect(x,y,1+i%3,1+i%2);
    }
  } else {
    const seam = type === 0 ? 24 : 32;
    for(let y=0;y<192;y+=seam) {
      ctx.fillStyle=B.seamDark+'99'; ctx.fillRect(0,y,192,type === 0 ? 3 : 2);
      ctx.fillStyle=B.seamLight+'80'; ctx.fillRect(0,y+3,192,2);
      if(type === 0) for(let x=(y/seam%2)*12;x<192;x+=24) {
        ctx.fillStyle=B.tileJoint+'77';ctx.fillRect(x,y,2,seam);
      }
    }
  }
  return canvas;
}
