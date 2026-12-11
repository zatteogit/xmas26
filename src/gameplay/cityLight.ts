import { ROAD, SOLID, WATER } from './city';

type LampReflection = { x: number; y: number; angle: number };

const canvas = (width: number, height: number) => {
  const result = document.createElement('canvas');
  result.width = width;
  result.height = height;
  return result;
};

/** Illumina una copia della mappa. Il terreno già estratto resta la sorgente per fisica e collisioni. */
export function lightCity(
  source: ImageData, ground: Uint8Array, relief: number, length: number, opacity: number, density: number,
  reflections: LampReflection[], color: string,
) {
  const { width, height, data } = source;
  const surface = canvas(width, height);
  const ctx = surface.getContext('2d')!;
  const heightMap = new Uint8Array(ground.length);
  const road = ctx.createImageData(width, height);
  const buildings = ctx.createImageData(width, height);
  const trees = ctx.createImageData(width, height);
  for (let i = 0; i < ground.length; i++) {
    const j = i * 4;
    const r = data[j], g = data[j + 1], b = data[j + 2];
    const asphalt = ground[i] === ROAD && Math.min(r, g, b) > 211 && Math.max(r, g, b) - Math.min(r, g, b) < 17;
    if (asphalt) road.data[j + 3] = 255;
    if (ground[i] === SOLID) {
      buildings.data[j + 3] = 255;
      heightMap[i] = 2;
    } else if (ground[i] !== WATER && g - r > 20 && g - b > 24 && g < 198) {
      trees.data[j + 3] = 255;
      heightMap[i] = 1;
    }
  }

  const asphaltColor = [.34, .39, .48], roofColor = [.68, .68, .72], treeColor = [.48, .57, .60];
  const waterColor = [.45, .54, .67], groundColor = [.44, .48, .55];
  const edgeStep = Math.round(1.25 * density);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x, j = i * 4, h = heightMap[i];
      const asphalt = road.data[j + 3] > 0;
      const lightEdge = h > 0 && x >= edgeStep && y >= edgeStep && heightMap[i - edgeStep * width - edgeStep] < h;
      const darkEdge = h > 0 && x < width - edgeStep && y < height - edgeStep && heightMap[i + edgeStep * width + edgeStep] < h;
      const grain = asphalt ? (((x * 29) ^ (y * 17) ^ (x * y * 13)) & 7) - 3 : 0;
      const palette = asphalt ? asphaltColor : h === 2 ? roofColor : h === 1 ? treeColor
        : ground[i] === WATER ? waterColor : groundColor;
      const edge = (lightEdge ? 22 : 0) - (darkEdge ? 28 : 0);
      for (let c = 0; c < 3; c++) data[j + c] += relief * (data[j + c] * (palette[c] - 1) + grain + edge);
    }
  }
  ctx.putImageData(source, 0, 0);

  const buildingMask = canvas(width, height);
  buildingMask.getContext('2d')!.putImageData(buildings, 0, 0);
  const treeMask = canvas(width, height);
  treeMask.getContext('2d')!.putImageData(trees, 0, 0);
  if (length > 0 && opacity > 0) {
    const shadows = canvas(width, height);
    const sh = shadows.getContext('2d')!;
    for (const [mask, distance] of [[buildingMask, length], [treeMask, length * .56]] as const) {
      sh.globalAlpha = .45;
      sh.drawImage(mask, density, 2 * density);
      sh.globalAlpha = .4;
      for (let offset = 2; offset <= distance; offset += 2) sh.drawImage(mask, offset * .68 * density, offset * density);
    }
    sh.globalAlpha = 1;
    sh.globalCompositeOperation = 'destination-out';
    sh.drawImage(buildingMask, 0, 0);
    sh.drawImage(treeMask, 0, 0);
    ctx.globalAlpha = opacity;
    ctx.filter = `blur(${1.25 * density}px)`;
    ctx.drawImage(shadows, 0, 0);
    ctx.filter = 'none';
    ctx.globalAlpha = 1;
  }

  if (reflections.length) {
    const asphalt = canvas(width, height);
    asphalt.getContext('2d')!.putImageData(road, 0, 0);
    const reflected = canvas(width, height);
    const glow = reflected.getContext('2d')!;
    for (const { x, y, angle } of reflections) {
      glow.save();
      glow.translate(x, y);
      glow.rotate(angle);
      glow.scale(1.75 * density, .40 * density);
      const gradient = glow.createRadialGradient(0, 0, 0, 0, 0, 14);
      gradient.addColorStop(0, color + 'd0');
      gradient.addColorStop(.3, color + '78');
      gradient.addColorStop(1, color + '00');
      glow.fillStyle = gradient;
      glow.fillRect(-14, -14, 28, 28);
      glow.restore();
    }
    glow.globalCompositeOperation = 'destination-in';
    glow.drawImage(asphalt, 0, 0);
    ctx.globalAlpha = relief * .72;
    ctx.globalCompositeOperation = 'screen';
    ctx.drawImage(reflected, 0, 0);
  }
  return surface;
}
