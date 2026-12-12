/**
 * Dati per scripts/figma/map.figma.js: la mappa della città con luoghi e percorsi di guida, in coordinate della mappa.
 * Il tracciato è quello che il gioco guida davvero (strade vere tra partenza e arrivo), ricalcolato qui come fa Drive.tsx.
 */
import { loadBag } from './lib';
import { COLLECTIONS, Game } from '../../schemas';
import { buildCity } from '../../src/gameplay/city';
import { eurDirections, setEurRoadWidths } from '../../src/gameplay/eurRoads';
import { poseOnRoute } from '../../src/gameplay/route';

const bag = loadBag(), cityId = process.argv[2] ?? 'eur';
const parse = (c: string, d: unknown) => (COLLECTIONS as any)[c].schema.parse(d);
const city = parse('cities', bag.cities[cityId]), game = Game.parse(bag.game), S = city.worldScale;
const r1 = (n: number) => Math.round(n * 10) / 10;
const routes = Object.keys(bag.routes).sort().map((id) => parse('routes', bag.routes[id])).filter((r: any) => r.city === cityId).map((route: any) => {
  const world = buildCity(route, city, game.canvas);
  let main = world.main;
  if (city.id === 'eur' && city.look.vectorMap && city.ground) { setEurRoadWidths(city.roads); const legal = eurDirections(world.main[0], world.main.at(-1)!, S); if (legal) main = legal.points; }
  const path = main.map((p: any) => ({ x: p.x / S, y: p.y / S }));
  const at = (a: number, off: number) => { const p = poseOnRoute(path, a, off * city.laneWidth); return { x: r1(p.x), y: r1(p.y) }; };
  // Il tracciato si alleggerisce per Figma tenendo un punto ogni `stride` campioni: la posizione nell'elenco resta
  // proporzionale a quella del gioco (che misura l'avanzamento in campioni), così crediti e incontri si rileggono giusti.
  const stride = Math.max(1, Math.ceil((path.length - 1) / 160)), thin: { x: number; y: number }[] = [];
  for (let i = 0; i < path.length - 1; i += stride) thin.push({ x: r1(path[i].x), y: r1(path[i].y) });
  const tail = path.at(-1)!; thin.push({ x: r1(tail.x), y: r1(tail.y) });
  return {
    id: route.id, title: route.title, destination: route.destinationLabel, start: route.points[0], end: route.points.at(-1), toward: route.walkIn?.toward, walk: route.walkIn?.label,
    path: thin, pickups: route.pickups.map((p: any) => ({ id: p.id, ...at(p.at, p.offset), credits: p.credits })),
    quests: route.quests.map((q: any) => ({ id: q.id, ...at(q.at, q.offset), name: bag.characters[q.character]?.name ?? q.character })),
  };
});
const landmarks = city.landmarks.map((l: any, i: number) => ({ id: l.id, i, label: l.label, x: l.x, y: l.y, featured: !!l.featured }));
console.log(JSON.stringify({ city: { id: city.id, title: city.title, width: city.width, height: city.height, laneWidth: city.laneWidth, background: city.background }, landmarks, routes }));
