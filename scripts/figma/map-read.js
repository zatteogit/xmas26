// —— Mappa: lettura (la stessa funzione è nel plugin, tools/figma-plugin/code.ts) ——
// Un frame «Mappa · <città>» in coordinate della mappa del gioco: luoghi «luogo:<id>», percorsi «percorso:<id>» con
// «partenza», «arrivo», «a piedi verso», crediti «credito:<id>» e incontri «incontro:<id>». Di ogni segnaposto conta il centro
// del suo «punto». Crediti e incontri si rileggono come avanzamento (at) e scostamento rispetto al «tracciato».
const MAP_PREFIX = 'Mappa · ', MAP_BASE = 'impronte mappa (non toccare)';
const mr = (n, d) => Math.round(n * d) / d;
function readMap(f) {
  const o = f.absoluteTransform;
  const centre = (n) => { const d = (n.type === 'GROUP' || n.type === 'FRAME') ? (n.findOne((c) => c.name === 'punto') || n) : n, b = d.absoluteBoundingBox; return { x: Math.round(b.x + b.width / 2 - o[0][2]), y: Math.round(b.y + b.height / 2 - o[1][2]) }; };
  const line = (v) => { const t = v.absoluteTransform, nums = (v.vectorPaths[0] ? v.vectorPaths[0].data : '').match(/-?\d*\.?\d+(e-?\d+)?/g) || [], out = [];
    for (let i = 0; i + 1 < nums.length; i += 2) { const x = +nums[i], y = +nums[i + 1]; out.push({ x: t[0][0] * x + t[0][1] * y + t[0][2] - o[0][2], y: t[1][0] * x + t[1][1] * y + t[1][2] - o[1][2] }); } return out; };
  const along = (p, path) => { let best = { d: Infinity, at: 0, lat: 0 };
    for (let i = 0; i < path.length - 1; i++) { const a = path[i], b = path[i + 1], dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy || 1, k = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2)), qx = a.x + dx * k, qy = a.y + dy * k, d = Math.hypot(p.x - qx, p.y - qy);
      if (d < best.d) best = { d, at: (i + k) / (path.length - 1), lat: ((p.x - a.x) * -dy + (p.y - a.y) * dx) / Math.sqrt(l2) }; }
    return best; };
  const lane = Number((f.name.match(/corsia (\d+(?:\.\d+)?)/) || [])[1] || 12);
  const out = { city: f.name.slice(MAP_PREFIX.length).split(' ')[0], landmarks: {}, routes: {} };
  for (const n of f.findAll((x) => x.name.startsWith('luogo:'))) out.landmarks[n.name.slice(6)] = centre(n);
  for (const r of f.children.filter((x) => x.name.startsWith('percorso:'))) {
    const track = r.findOne((x) => x.name === 'tracciato' && x.type === 'VECTOR'), path = track ? line(track) : [], q = {};
    const at = (n) => { const b = along(centre(n), path); return { at: mr(b.at, 1000), offset: mr(b.lat / lane, 100) }; };
    for (const k of ['partenza', 'arrivo', 'a piedi verso']) { const n = r.findOne((x) => x.name === k); if (n) q[k === 'a piedi verso' ? 'toward' : k === 'partenza' ? 'start' : 'end'] = centre(n); }
    q.pickups = {}; q.quests = {};
    if (path.length > 1) for (const n of r.findAll((x) => x.name.startsWith('credito:') || x.name.startsWith('incontro:'))) { const [kind, id] = n.name.split(':'); (kind === 'credito' ? q.pickups : q.quests)[id] = at(n); }
    out.routes[r.name.slice(9)] = q;
  }
  return out;
}
