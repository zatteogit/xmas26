/** Negozio e garage. Stesso modulo: il garage mostra in più l'auto, i posti e le prestazioni.
 *  Prezzi, sconti, requisiti, battute e scritte stanno nei contenuti. */
import { useRef, useState, type CSSProperties } from 'react';
import { useStore } from 'zustand';
import { CAR_STATS, type CarStat, type Effect, type Item } from '../../schemas';
import { discounts, priceOf, resaleOf, unlocked } from '../engine/shop';
import { carMods, carPaint, carScore } from '../engine/state';
import { Stage } from '../render/Stage';
import { assetUrl } from '../render/theme';
import type { ModuleProps } from './types';
import { useKey } from './useKey';
import { sfx } from '../ui/sfx';
import { useAfter, useClock } from './useClock';

const BAR_MAX = 60; // una barra piena vale 60 punti percentuali

export function Shop({ project, node, runner, complete, auto, paused }: ModuleProps) {
  const shop = project.shops[node.content!];
  const game = useStore(runner.store, (s) => s.game);
  const G = project.game.garage, T = G.labels;
  const garage = shop.kind === 'garage';
  const [bought, setBought] = useState<Record<string, number>>({});
  const [said, setSaid] = useState(shop.greeting);
  const [focus, setFocus] = useState<string>();
  const tx = useRef(0), turn = useRef(0);
  const say = (lines: string[], fallback?: string) => { const l = lines.length ? lines[turn.current++ % lines.length] : fallback; if (l) setSaid(l); };

  // Reparti: nel garage un reparto per posto dell'auto; altrove oggetti e case.
  const groupOf = (i?: Item) => (i?.kind === 'ricambio' ? i.slot ?? G.counter : G.counter);
  const groups = [...new Set(shop.entries.map((e) => groupOf(project.items[e.item])))];
  const [tab, setTab] = useState(groups[0]);
  const fitted = (id: string) => Object.values(game.car ?? {}).includes(id);
  const deal = discounts(project, game, shop);

  const buy = (itemId: string) => {
    const e = shop.entries.find((x) => x.item === itemId), item = project.items[itemId]; if (!e || !item) return;
    const n = bought[itemId] ?? 0, price = priceOf(project, game, shop, e);
    if (!unlocked(project, game, e)) { sfx('ko'); return say([], e.lockedText || T.locked); }
    if (n >= e.stock) return;
    if (game.credits < price) { sfx('ko'); return say(shop.lines.poor); }
    const part = item.kind === 'ricambio' && item.slot;
    const effects: Effect[] = [{ type: 'addCredits', amount: -price }, ...(item.consumable ? [] : [{ type: 'addItem' as const, item: itemId }]), ...item.onBuy, ...(part ? [{ type: 'installPart' as const, slot: part, item: itemId }] : [])];
    // Una transazione per acquisto: crediti, zaino e auto cambiano insieme, una sola volta.
    runner.apply(`buy:${itemId}:${tx.current++}`, effects);
    setBought({ ...bought, [itemId]: n + 1 }); sfx('buy'); say(part ? shop.lines.install.length ? shop.lines.install : shop.lines.buy : shop.lines.buy);
  };
  const fit = (item: Item) => { if (!item.slot) return; runner.apply(`fit:${item.id}:${tx.current++}`, [{ type: 'installPart', slot: item.slot, item: item.id }]); sfx('click'); say(shop.lines.install); };
  const sell = (itemId: string) => {
    const e = shop.entries.find((x) => x.item === itemId); if (!e || !game.inventory[itemId] || fitted(itemId)) return;
    runner.apply(`sell:${itemId}:${tx.current++}`, [{ type: 'removeItem', item: itemId }, { type: 'addCredits', amount: resaleOf(shop, e) }]); sfx('buy'); say(shop.lines.sell);
  };

  const t = useClock(paused, 'shop');
  useAfter(t, node.targetDurationSec * 400, auto, () => { const e = shop.entries.find((x) => unlocked(project, game, x) && priceOf(project, game, shop, x) <= game.credits && x.stock > 0); if (e) { setTab(groupOf(project.items[e.item])); buy(e.item); } });
  useAfter(t, node.targetDurationSec * 1000, auto, () => complete());
  useKey((e) => { if (e.key === 'Escape' || e.key === 'Enter') complete(); });

  const keeper = shop.keeper ? project.characters[shop.keeper] : undefined;
  const now = carMods(project, game), score = carScore(project, game);
  // Anteprima: come cambierebbe l'auto montando il ricambio sotto il puntatore.
  const eyed = focus ? project.items[focus] : undefined;
  const after = eyed?.kind === 'ricambio' && eyed.slot ? carMods(project, { car: { ...game.car, [eyed.slot]: eyed.id } }) : now;
  const paint = (eyed?.kind === 'ricambio' && eyed.paint) || carPaint(project, game);
  const car = assetUrl(project, shop.vehicle);
  const chips = (i: Item) => CAR_STATS.filter((k) => i.mods[k]).map((k) => <i key={k} className={i.mods[k] > 0 ? 'up' : 'down'}>{i.mods[k] > 0 ? '+' : ''}{i.mods[k]} {G.stats[k]}</i>);

  return (
    <Stage project={project} layoutId={node.layout}>
      <div className={`panel shop ${garage ? 'garage' : ''}`} data-testid="shop">
        <header>
          {keeper && <img className="portrait" src={assetUrl(project, keeper.avatar)} alt="" />}
          <div className="keeper"><h2>{shop.title}</h2><p key={said} data-testid="shop-line">{said}</p></div>
          <div className="till">
            <strong className="credits" data-testid="shop-credits">{game.credits} {T.credits}</strong>
            {deal.list.map((o) => <span key={o.label} className="offer">−{o.percent}% {o.label}</span>)}
          </div>
        </header>
        <div className="shop-body">
          {garage && (
            <aside className="bay">
              <div className="car" style={{ '--paint': paint ?? 'transparent' } as CSSProperties}>{car && <><img src={car} alt="" /><i style={{ WebkitMaskImage: `url("${car}")`, maskImage: `url("${car}")` }} /></>}</div>
              <div className="score" data-testid="car-score"><b>{score}</b>{G.score}</div>
              <ul className="stats">{CAR_STATS.map((k: CarStat) => { const d = after[k] - now[k]; return (
                <li key={k}><span>{G.stats[k]}</span><div className="bar"><i style={{ width: `${Math.max(0, Math.min(100, (Math.min(now[k], after[k]) / BAR_MAX) * 100))}%` }} />{d !== 0 && <i className={d > 0 ? 'gain' : 'loss'} style={{ width: `${Math.min(100, (Math.abs(d) / BAR_MAX) * 100)}%` }} />}</div><em className={d > 0 ? 'up' : d < 0 ? 'down' : ''}>{d ? `${d > 0 ? '+' : ''}${d}` : now[k] || ''}</em></li>
              ); })}</ul>
            </aside>
          )}
          <div className="aisle">
            {groups.length > 1 && <nav className="tabs">{groups.map((g) => <button key={g} className={g === tab ? 'on' : ''} onClick={() => { sfx('click'); setTab(g); }} data-testid={`shop-tab-${g}`}>{g}</button>)}</nav>}
            <div className="shelf">
              {shop.entries.filter((e) => groupOf(project.items[e.item]) === tab).map((e) => {
                const item = project.items[e.item]; if (!item) return null;
                const left = e.stock - (bought[e.item] ?? 0), price = priceOf(project, game, shop, e), open = unlocked(project, game, e);
                const have = game.inventory[e.item] ?? 0, on = fitted(e.item), part = item.kind === 'ricambio';
                const canFit = part && have > 0 && !on;
                return (
                  <article key={e.item} className={`product ${open ? '' : 'locked'} ${on ? 'fitted' : ''} kind-${item.kind}`} onPointerEnter={() => setFocus(e.item)} onPointerLeave={() => setFocus(undefined)}>
                    <img src={assetUrl(project, item.icon)} alt="" />
                    <b>{item.name}</b><small>{open ? item.description : e.lockedText || item.description}</small>
                    <div className="chips">{chips(item)}{item.discount > 0 && <i className="up">−{item.discount}% {T.discount}</i>}{item.pickupBonus > 0 && <i className="up">+{item.pickupBonus}% {T.pickup}</i>}</div>
                    {on ? <span className="state">✓ {T.fitted}</span> : canFit ? <button className="btn" onClick={() => fit(item)} data-testid={`fit-${e.item}`}>{T.fit}</button>
                      : <button className="btn buy" disabled={open && (left <= 0 || game.credits < price)} onClick={() => buy(e.item)} onFocus={() => setFocus(e.item)} data-testid={`buy-${e.item}`}>
                        {!open ? `🔒 ${T.locked}` : left <= 0 ? T.soldOut : <>{part ? T.buyFit : T.buy} · {price !== e.price && <s>{e.price}</s>} {price} {T.credits}</>}
                      </button>}
                    {have > 0 && !part && <em>{T.owned} {have}</em>}
                    {shop.buyback > 0 && have > 0 && !on && <button className="link" onClick={() => sell(e.item)} data-testid={`sell-${e.item}`}>{T.sell} +{resaleOf(shop, e)}</button>}
                  </article>
                );
              })}
            </div>
          </div>
        </div>
        <footer><button className="btn" onClick={() => complete()} data-testid="shop-exit">{T.exit}</button></footer>
      </div>
    </Stage>
  );
}
