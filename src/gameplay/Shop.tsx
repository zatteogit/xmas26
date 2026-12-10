/** Negozio e garage. Tre colonne: la vetrina (il negoziante, oppure l'auto sulla pedana con le sue prestazioni),
 *  lo scaffale con il cursore, e la scheda di ciò che si sta guardando. Si usa tutto da joypad:
 *  croce = scorri · LB/RB = reparto · A = compra o monta · X = vendi · B = esci.
 *  Prezzi, sconti, requisiti, battute e scritte stanno nei contenuti. */
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { useStore } from 'zustand';
import { CAR_STATS, type CarStat, type Effect, type Item } from '../../schemas';
import { discounts, priceOf, resaleOf, unlocked } from '../engine/shop';
import { carMods, carPaint, carScore } from '../engine/state';
import { Stage } from '../render/Stage';
import { assetUrl } from '../render/theme';
import { Glyph, Prompts, usePad } from '../ui/pad';
import type { ModuleProps } from './types';
import { useKey } from './useKey';
import { sfx } from '../ui/sfx';
import { useAfter, useClock } from './useClock';

const BAR_MAX = 60; // una barra piena vale 60 punti percentuali

/** Numero che scorre fino al valore nuovo: il portafoglio «conta» i crediti spesi. */
function useCount(value: number) {
  const [shown, setShown] = useState(value);
  useEffect(() => {
    if (shown === value) return;
    const t = setTimeout(() => setShown((n) => n + Math.sign(value - n) * Math.max(1, Math.ceil(Math.abs(value - n) / 6))), 28);
    return () => clearTimeout(t);
  }, [shown, value]);
  return shown;
}

export function Shop({ project, node, runner, complete, auto, paused }: ModuleProps) {
  const shop = project.shops[node.content!];
  const game = useStore(runner.store, (s) => s.game);
  const G = project.game.garage, T = G.labels;
  const garage = shop.kind === 'garage';
  const [bought, setBought] = useState<Record<string, number>>({});
  const [said, setSaid] = useState(shop.greeting);
  const [stamp, setStamp] = useState<{ id: string; n: number }>();
  const tx = useRef(0), turn = useRef(0);
  const say = (lines: string[], fallback?: string) => { const l = lines.length ? lines[turn.current++ % lines.length] : fallback; if (l) setSaid(l); };

  // Reparti: nel garage un reparto per posto dell'auto; altrove oggetti e case.
  // Se i ricambi sono pochi stanno tutti in un reparto solo: niente scaffali con una voce sola.
  const parts = shop.entries.filter((e) => project.items[e.item]?.kind === 'ricambio').length;
  const groupOf = (i?: Item) => (i?.kind === 'ricambio' ? (parts <= 6 ? G.parts : i.slot ?? G.counter) : G.counter);
  const groups = [...new Set(shop.entries.map((e) => groupOf(project.items[e.item])))];
  const [tab, setTabRaw] = useState(groups[0]);
  const shelf = shop.entries.filter((e) => project.items[e.item] && groupOf(project.items[e.item]) === tab);
  const [cursor, setCursor] = useState<string | undefined>(shelf[0]?.item);
  const setTab = (g: string) => { setTabRaw(g); setCursor(shop.entries.find((e) => groupOf(project.items[e.item]) === g)?.item); };
  const fitted = (id: string) => Object.values(game.car ?? {}).includes(id);
  const deal = discounts(project, game, shop);
  const wallet = useCount(game.credits);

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
    setBought({ ...bought, [itemId]: n + 1 }); setStamp({ id: itemId, n: tx.current }); sfx('buy'); say(part ? shop.lines.install.length ? shop.lines.install : shop.lines.buy : shop.lines.buy);
  };
  const fit = (item: Item) => { if (!item.slot) return; runner.apply(`fit:${item.id}:${tx.current++}`, [{ type: 'installPart', slot: item.slot, item: item.id }]); setStamp({ id: item.id, n: tx.current }); sfx('click'); say(shop.lines.install); };
  const sell = (itemId: string) => {
    const e = shop.entries.find((x) => x.item === itemId); if (!e || !game.inventory[itemId] || fitted(itemId)) return;
    runner.apply(`sell:${itemId}:${tx.current++}`, [{ type: 'removeItem', item: itemId }, { type: 'addCredits', amount: resaleOf(shop, e) }]); sfx('buy'); say(shop.lines.sell);
  };
  /** Stato di una voce: da qui escono sia la riga dello scaffale sia la scheda. */
  const view = (itemId: string) => {
    const e = shop.entries.find((x) => x.item === itemId)!, item = project.items[itemId];
    const left = e.stock - (bought[itemId] ?? 0), price = priceOf(project, game, shop, e), open = unlocked(project, game, e);
    const have = game.inventory[itemId] ?? 0, on = fitted(itemId), part = item.kind === 'ricambio';
    const canFit = part && have > 0 && !on, canSell = shop.buyback > 0 && have > 0 && !on;
    return { e, item, left, price, open, have, on, part, canFit, canSell, poor: open && left > 0 && game.credits < price, resale: resaleOf(shop, e) };
  };
  const act = (id?: string) => { if (!id) return; const v = view(id); if (v.on) return; if (v.canFit) fit(v.item); else buy(id); };
  const move = (d: number) => { const i = shelf.findIndex((e) => e.item === cursor), n = shelf[Math.max(0, Math.min(shelf.length - 1, i + d))]; if (n && n.item !== cursor) { setCursor(n.item); sfx('click'); } };
  const hop = (d: number) => { if (groups.length < 2) return; sfx('click'); setTab(groups[(groups.indexOf(tab) + d + groups.length) % groups.length]); };

  const t = useClock(paused, 'shop');
  useAfter(t, node.targetDurationSec * 400, auto, () => { const e = shop.entries.find((x) => unlocked(project, game, x) && priceOf(project, game, shop, x) <= game.credits && x.stock > 0); if (e) { setTab(groupOf(project.items[e.item])); setCursor(e.item); buy(e.item); } });
  useAfter(t, node.targetDurationSec * 1000, auto, () => complete());
  usePad((b, down) => {
    if (!down) return;
    if (b === 'up') move(-1); else if (b === 'down') move(1); else if (b === 'lb' || b === 'left') hop(-1); else if (b === 'rb' || b === 'right') hop(1);
    else if (b === 'a') act(cursor); else if (b === 'x') cursor && sell(cursor); else if (b === 'b') complete(); else return;
    return true;
  });
  useKey((e) => {
    if (e.key === 'ArrowUp') move(-1); else if (e.key === 'ArrowDown') move(1); else if (e.key === 'ArrowLeft') hop(-1); else if (e.key === 'ArrowRight') hop(1);
    else if (e.key === 'Enter' || e.key === ' ') act(cursor); else if (e.key.toLowerCase() === 'x') cursor && sell(cursor); else if (e.key === 'Escape') complete(); else return;
    e.preventDefault();
  });

  const keeper = shop.keeper ? project.characters[shop.keeper] : undefined;
  const keeperArt = keeper ? assetUrl(project, keeper.poses[shop.keeperPose ?? ''] ?? keeper.poses[keeper.defaultPose]) : undefined;
  const now = carMods(project, game), score = carScore(project, game);
  // Anteprima: come cambierebbe l'auto montando il ricambio sotto il cursore.
  const eyed = cursor ? view(cursor) : undefined;
  const trying = eyed?.part && eyed.item.slot && !eyed.on ? eyed.item : undefined;
  const after = trying ? carMods(project, { car: { ...game.car, [trying.slot!]: trying.id } }) : now;
  const scoreAfter = Object.values(after).reduce((a, b) => a + b, 0);
  const paint = trying?.paint || carPaint(project, game);
  const car = assetUrl(project, shop.vehicle);
  const chips = (i: Item) => <>{CAR_STATS.filter((k) => i.mods[k]).map((k) => <i key={k} className={i.mods[k] > 0 ? 'up' : 'down'}>{i.mods[k] > 0 ? '+' : ''}{i.mods[k]} {G.stats[k]}</i>)}{i.discount > 0 && <i className="up">−{i.discount}% {T.discount}</i>}{i.pickupBonus > 0 && <i className="up">+{i.pickupBonus}% {T.pickup}</i>}</>;
  const inSlot = trying?.slot ? project.items[game.car?.[trying.slot] ?? ''] : undefined;

  return (
    <Stage project={project} layoutId={node.layout}>
      <div className={`store ${garage ? 'garage' : ''}`} data-testid="shop">
        <div className="store-sign">{shop.sign && <small>{shop.sign}</small>}<h2>{shop.title}</h2></div>
        <div className="wallet"><small>{T.wallet}</small><strong className={wallet !== game.credits ? 'moving' : ''} data-testid="shop-credits">{wallet} <em>{T.credits}</em></strong>
          {deal.list.map((o) => <span key={o.label} className="offer">−{o.percent}% {o.label}</span>)}</div>

        <aside className="showcase">
          {garage ? (
            <div className="bay">
              <div className="turntable"><div className="spot" /><div className="disc" />
                <div className="car" key={stamp?.n} style={{ '--paint': paint ?? 'transparent' } as CSSProperties}>{car && <><img src={car} alt="" /><i style={{ WebkitMaskImage: `url("${car}")`, maskImage: `url("${car}")` }} /></>}</div>
              </div>
              <div className="score" data-testid="car-score"><b>{score}</b>{scoreAfter !== score && <em className={scoreAfter > score ? 'up' : 'down'}>▸ {scoreAfter}</em>}<span>{G.score}</span></div>
              <ul className="stats">{CAR_STATS.map((k: CarStat) => { const d = after[k] - now[k]; return (
                <li key={k}><span>{G.stats[k]}</span><div className="bar"><i style={{ width: `${Math.max(0, Math.min(100, (Math.min(now[k], after[k]) / BAR_MAX) * 100))}%` }} />{d !== 0 && <i className={d > 0 ? 'gain' : 'loss'} style={{ width: `${Math.min(100, (Math.abs(d) / BAR_MAX) * 100)}%` }} />}</div><em className={d > 0 ? 'up' : d < 0 ? 'down' : ''}>{d ? `${d > 0 ? '+' : ''}${d}` : now[k] || '·'}</em></li>
              ); })}</ul>
            </div>
          ) : keeperArt && <img className="keeper-art" src={keeperArt} alt="" />}
          <div className={`bubble ${garage ? 'small' : ''}`}>{garage && keeper && <img src={assetUrl(project, keeper.avatar)} alt="" />}<div><b>{keeper?.name}</b><p key={said} data-testid="shop-line">{said}</p></div></div>
        </aside>

        <section className="aisle">
          {groups.length > 1 && <nav className="tabs"><Glyph pad="lb" kbd="◀" />{groups.map((g) => <button key={g} className={g === tab ? 'on' : ''} onClick={() => { sfx('click'); setTab(g); }} data-testid={`shop-tab-${g}`}>{g}</button>)}<Glyph pad="rb" kbd="▶" /></nav>}
          <div className="rows">
            {shelf.map((e) => { const v = view(e.item); return (
              <article key={e.item} className={`row ${cursor === e.item ? 'cur' : ''} ${v.open ? '' : 'locked'} ${v.on ? 'fitted' : ''} ${v.left <= 0 && !v.canFit && !v.on ? 'sold' : ''} kind-${v.item.kind}`} onPointerEnter={() => setCursor(e.item)} onClick={() => setCursor(e.item)}>
                <img src={assetUrl(project, v.item.icon)} alt="" />
                <div className="what">{v.part && <small>{v.item.slot}</small>}<b>{v.item.name}</b><span className="chips">{chips(v.item)}</span></div>
                {v.have > 0 && !v.part && <em className="have">{T.owned} {v.have}</em>}
                {v.on ? <span className="state">✓ {T.fitted}</span>
                  : v.canFit ? <button className="tag fit" onClick={(ev) => { ev.stopPropagation(); fit(v.item); }} data-testid={`fit-${e.item}`}>{T.fit}</button>
                  : <button className={`tag ${v.poor ? 'poor' : ''}`} disabled={v.open && (v.left <= 0 || v.poor)} onClick={(ev) => { ev.stopPropagation(); setCursor(e.item); buy(e.item); }} data-testid={`buy-${e.item}`}>
                    {!v.open ? <>🔒 {T.locked}</> : v.left <= 0 ? T.soldOut : <><small>{v.part ? T.buyFit : T.buy}</small>{v.price !== e.price && <s>{e.price}</s>}<b>{v.price}</b> {T.credits}</>}
                  </button>}
                {v.canSell && <button className="tag sell" onClick={(ev) => { ev.stopPropagation(); sell(e.item); }} data-testid={`sell-${e.item}`}>{T.sell} +{v.resale}</button>}
                {stamp?.id === e.item && <span className="stamp" key={stamp.n}>✓</span>}
              </article>
            ); })}
          </div>
        </section>

        <aside className="card" key={cursor}>
          {eyed && <>
            <div className={`art kind-${eyed.item.kind} ${eyed.open ? '' : 'locked'}`}><img src={assetUrl(project, eyed.item.icon)} alt="" />{!eyed.open && <span>🔒</span>}</div>
            <h3>{eyed.item.name}</h3>
            <p className={eyed.open ? '' : 'why'}>{eyed.open ? eyed.item.description : eyed.e.lockedText || eyed.item.description}</p>
            <div className="chips big">{chips(eyed.item)}</div>
            {trying && <div className="swap"><small>{T.fittedNow}</small><b>{inSlot ? inSlot.name : T.empty}</b></div>}
            <div className="price"><small>{T.price}</small>{eyed.price !== eyed.e.price && <s>{eyed.e.price}</s>}<strong className={eyed.poor ? 'poor' : ''}>{eyed.price ? eyed.price : T.free}</strong>{eyed.price > 0 && <em>{T.credits}</em>}</div>
          </>}
        </aside>

        <Prompts items={[
          { pad: 'a', kbd: 'Invio', label: !eyed || eyed.on || !eyed.open || (eyed.left <= 0 && !eyed.canFit) ? '' : eyed.canFit ? T.fit : eyed.part ? T.buyFit : T.buy },
          { pad: 'x', kbd: 'X', label: eyed?.canSell ? `${T.sell} +${eyed.resale}` : '' },
          { pad: 'lb', kbd: '◀ ▶', label: groups.length > 1 ? T.aisle : '' },
        ]} />
        <button className="store-exit" onClick={() => complete()} data-testid="shop-exit"><Glyph pad="b" kbd="Esc" />{T.exit}</button>
      </div>
    </Stage>
  );
}
