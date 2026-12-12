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
import { uiBox, uiPlace, type UiPart } from '../render/slots';
import { assetUrl } from '../render/theme';
import { Dressed, figureOf } from '../render/look';
import { Glyph, Prompts, fill, usePad } from '../ui/pad';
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
  const G = project.game.garage, T = G.labels, K = project.game.ui.pad;
  const garage = shop.kind === 'garage', boutique = shop.kind === 'boutique';
  const [bought, setBought] = useState<Record<string, number>>({});
  const [said, setSaid] = useState(shop.greeting);
  const [welcome, setWelcome] = useState(!!(shop.welcomeTitle || shop.welcomeText));
  const enter = () => { if (!welcome) return; setWelcome(false); sfx('click'); };
  const [stamp, setStamp] = useState<{ id: string; n: number }>();
  const tx = useRef(0), turn = useRef(0);
  const say = (lines: string[], fallback?: string) => { const l = lines.length ? lines[turn.current++ % lines.length] : fallback; if (l) setSaid(l); };

  // Reparti: nel garage un reparto per posto dell'auto; altrove oggetti e case.
  // Se i ricambi sono pochi stanno tutti in un reparto solo: niente scaffali con una voce sola.
  const parts = shop.entries.filter((e) => project.items[e.item]?.kind === 'ricambio').length;
  const groupOf = (i?: Item) => i?.aisle ?? (i?.kind === 'ricambio' ? (parts <= 6 ? G.parts : i.slot ?? G.counter) : i?.kind === 'vestito' ? i.slot ?? G.counter : G.counter);
  const groups = [...new Set(shop.entries.map((e) => groupOf(project.items[e.item])))];
  const [tab, setTabRaw] = useState(groups[0]);
  const shelf = shop.entries.filter((e) => project.items[e.item] && groupOf(project.items[e.item]) === tab);
  const [cursor, setCursor] = useState<string | undefined>(shelf[0]?.item);
  const setTab = (g: string) => { setTabRaw(g); setCursor(shop.entries.find((e) => groupOf(project.items[e.item]) === g)?.item); };
  const fitted = (id: string) => Object.values(game.car ?? {}).includes(id) || Object.values(game.wear ?? {}).includes(id);
  /** Ricambi e vestiti si «mettono» in un posto: cambia solo l'effetto. */
  const put = (item: Item) => (item.kind === 'vestito' ? { type: 'wear' as const, slot: item.slot!, item: item.id } : { type: 'installPart' as const, slot: item.slot!, item: item.id });
  const fits = (item?: Item) => !!item && (item.kind === 'ricambio' || item.kind === 'vestito') && !!item.slot;
  const missing = shop.required.filter((id) => !game.inventory[id] && !fitted(id));
  const leave = () => { if (missing.length) { sfx('ko'); setTab(groupOf(project.items[missing[0]])); setCursor(missing[0]); return say([], shop.requiredText || T.must); } complete(); };
  const deal = discounts(project, game, shop);
  const wallet = useCount(game.credits);

  const buy = (itemId: string) => {
    const e = shop.entries.find((x) => x.item === itemId), item = project.items[itemId]; if (!e || !item) return;
    const n = bought[itemId] ?? 0, price = priceOf(project, game, shop, e);
    if (!unlocked(project, game, e)) { sfx('ko'); return say([], e.lockedText || T.locked); }
    if (n >= e.stock) return;
    if (game.credits < price) { sfx('ko'); return say(shop.lines.poor); }
    const part = fits(item);
    const effects: Effect[] = [{ type: 'addCredits', amount: -price }, ...(item.consumable ? [] : [{ type: 'addItem' as const, item: itemId }]), ...item.onBuy, ...(part ? [put(item)] : [])];
    // Una transazione per acquisto: crediti, zaino e auto cambiano insieme, una sola volta.
    runner.apply(`buy:${itemId}:${tx.current++}`, effects);
    setBought({ ...bought, [itemId]: n + 1 }); setStamp({ id: itemId, n: tx.current }); sfx('buy'); say(part ? shop.lines.install.length ? shop.lines.install : shop.lines.buy : shop.lines.buy);
  };
  const fit = (item: Item) => { if (!item.slot) return; runner.apply(`fit:${item.id}:${tx.current++}`, [put(item)]); setStamp({ id: item.id, n: tx.current }); sfx('click'); say(shop.lines.install); };
  const takeOff = (item: Item) => {
    if (!item.slot) return;
    runner.apply(`take-off:${item.id}:${tx.current++}`, [{type:'unwear',slot:item.slot,item:item.id}]);
    sfx('click');
  };
  const sell = (itemId: string) => {
    const e = shop.entries.find((x) => x.item === itemId); if (!e || !game.inventory[itemId] || fitted(itemId)) return;
    runner.apply(`sell:${itemId}:${tx.current++}`, [{ type: 'removeItem', item: itemId }, { type: 'addCredits', amount: resaleOf(shop, e) }]); sfx('buy'); say(shop.lines.sell);
  };
  /** Stato di una voce: da qui escono sia la riga dello scaffale sia la scheda. */
  const view = (itemId: string) => {
    const e = shop.entries.find((x) => x.item === itemId)!, item = project.items[itemId];
    const left = e.stock - (bought[itemId] ?? 0), price = priceOf(project, game, shop, e), open = unlocked(project, game, e);
    const have = game.inventory[itemId] ?? 0, on = fitted(itemId), part = fits(item), dress = item.kind === 'vestito';
    const canTakeOff = on && dress && !!item.overlay;
    const canFit = part && have > 0 && !on, canSell = shop.buyback > 0 && have > 0 && !on;
    return { e, item, left, price, open, have, on, part, dress, must: shop.required.includes(itemId), canFit, canSell, canTakeOff, poor: open && left > 0 && game.credits < price, resale: resaleOf(shop, e) };
  };
  const act = (id?: string) => { if (!id) return; const v = view(id); if (v.canTakeOff) return takeOff(v.item); if (v.on) return; if (v.canFit) fit(v.item); else buy(id); };
  // Scaffale della boutique: pochi capi, schede grandi; tanti capi, una colonna in più.
  const COLS = shelf.length <= 6 ? 3 : 4;
  const move = (d: number) => { const i = shelf.findIndex((e) => e.item === cursor), n = shelf[Math.max(0, Math.min(shelf.length - 1, i + d))]; if (n && n.item !== cursor) { setCursor(n.item); sfx('click'); } };
  const hop = (d: number) => { if (groups.length < 2) return; sfx('click'); setTab(groups[(groups.indexOf(tab) + d + groups.length) % groups.length]); };

  const t = useClock(paused, 'shop');
  useAfter(t, node.targetDurationSec * 150, auto, () => setWelcome(false));
  useAfter(t, node.targetDurationSec * 400, auto, () => { const e = shop.entries.find((x) => missing.includes(x.item)) ?? shop.entries.find((x) => unlocked(project, game, x) && priceOf(project, game, shop, x) <= game.credits && x.stock > 0); if (e) { setTab(groupOf(project.items[e.item])); setCursor(e.item); buy(e.item); } });
  useAfter(t, node.targetDurationSec * 1000, auto, () => { if (missing.length) runner.apply(`must:${tx.current++}`, missing.flatMap((id): Effect[] => [{type:'addItem',item:id}, ...(project.items[id]?.slot ? [put(project.items[id])] : [])])); complete(); });
  usePad((b, down) => {
    if (!down) return;
    if (welcome) { if (b === 'a' || b === 'b') { enter(); return true; } return; }
    if (b === 'up') move(boutique ? -COLS : -1); else if (b === 'down') move(boutique ? COLS : 1); else if (b === 'lb' || (b === 'left' && !boutique)) hop(-1); else if (b === 'rb' || (b === 'right' && !boutique)) hop(1);
    else if (b === 'left') move(-1); else if (b === 'right') move(1);
    else if (b === 'a') act(cursor); else if (b === 'x') cursor && sell(cursor); else if (b === 'b') leave(); else return;
    return true;
  });
  useKey((e) => {
    if (welcome) { if (e.key === 'Enter' || e.key === ' ' || e.key === 'Escape') { e.preventDefault(); enter(); } return; }
    if (e.key === 'ArrowUp') move(boutique ? -COLS : -1); else if (e.key === 'ArrowDown') move(boutique ? COLS : 1); else if (e.key === 'ArrowLeft') boutique ? move(-1) : hop(-1); else if (e.key === 'ArrowRight') boutique ? move(1) : hop(1);
    else if (e.key === 'Tab' && boutique) hop(e.shiftKey ? -1 : 1);
    else if (e.key === 'Enter' || e.key === ' ') act(cursor); else if (e.key.toLowerCase() === 'x') cursor && sell(cursor); else if (e.key === 'Escape') leave(); else return;
    e.preventDefault();
  });

  const keeper = shop.keeper ? project.characters[shop.keeper] : undefined;
  const keeperArt = keeper ? assetUrl(project, keeper.poses[shop.keeperPose ?? ''] ?? keeper.poses[keeper.defaultPose]) : undefined;
  const now = carMods(project, game), score = carScore(project, game);
  // Anteprima: come cambierebbe l'auto montando il ricambio sotto il cursore.
  const eyed = cursor ? view(cursor) : undefined;
  const trying = eyed?.part && !eyed.dress && eyed.item.slot && !eyed.on ? eyed.item : undefined;
  // Boutique: il manichino prova l'abito sotto il cursore prima ancora di comprarlo.
  const model = project.characters[shop.model ?? project.game.player ?? ''];
  const dressed = boutique ? figureOf(project, eyed?.dress && eyed.item.look && eyed.item.slot && eyed.open ? { ...game.wear, [eyed.item.slot]: eyed.item.id } : game.wear, model) : undefined;
  const wornIn = eyed?.dress && eyed.item.slot ? project.items[game.wear?.[eyed.item.slot] ?? ''] : undefined;
  const thumb = (i: Item) => assetUrl(project, i.look ?? i.overlay ?? i.icon);
  const after = trying ? carMods(project, { car: { ...game.car, [trying.slot!]: trying.id } }) : now;
  const scoreAfter = Object.values(after).reduce((a, b) => a + b, 0);
  const paint = trying?.paint || carPaint(project, game);
  const car = assetUrl(project, shop.vehicle);
  const chips = (i: Item) => <>{CAR_STATS.filter((k) => i.mods[k]).map((k) => <i key={k} className={i.mods[k] > 0 ? 'up' : 'down'}>{i.mods[k] > 0 ? '+' : ''}{i.mods[k]} {G.stats[k]}</i>)}{i.discount > 0 && <i className="up">{fill(T.discountChip, { n: i.discount, testo: T.discount })}</i>}{i.pickupBonus > 0 && <i className="up">{fill(T.pickupChip, { n: i.pickupBonus, testo: T.pickup })}</i>}</>;
  const inSlot = trying?.slot ? project.items[game.car?.[trying.slot] ?? ''] : undefined;
  // Modello del negozio (Figma, «Modello · Negozio»): dove stanno i pezzi; il taglio diagonale segue il bordo della vetrina.
  const at = (part: UiPart<'shop'>) => uiPlace(project, part, 'shop'), shelfBox = uiBox(project, 'vetrina', 'shop');
  const storeStyle = { ...at('uscita'), ...(shelfBox ? { '--taglio': `${shelfBox.left + shelfBox.width - 40}px` } : {}) } as CSSProperties;

  return (
    <Stage project={project} layoutId={node.layout}>
      <div className={`store ${garage ? 'garage' : ''} ${boutique ? 'boutique' : ''}`} data-testid="shop" style={storeStyle}>
        <div className="store-sign" style={at('insegna')}>{shop.sign && <small>{shop.sign}</small>}<h2>{shop.title}</h2></div>
        <div className="wallet" style={at('portafoglio')}><small>{T.wallet}</small><strong className={wallet !== game.credits ? 'moving' : ''} data-testid="shop-credits">{wallet} <em>{T.credits}</em></strong>
          {deal.list.map((o) => <span key={o.label} className="offer">{fill(T.offer, { n: o.percent, nome: o.label })}</span>)}</div>

        <aside className="showcase" style={at('vetrina')}>
          {garage ? (
            <div className="bay">
              <div className="turntable"><div className="spot" /><div className="disc" />
                <div className="car" key={stamp?.n} style={{ '--paint': paint ?? 'transparent' } as CSSProperties}>{car && <><img src={car} alt="" /><i style={{ WebkitMaskImage: `url("${car}")`, maskImage: `url("${car}")` }} /></>}</div>
              </div>
              <div className="score" data-testid="car-score"><b>{score}</b>{scoreAfter !== score && <em className={scoreAfter > score ? 'up' : 'down'}>{fill(T.scoreAfter, { n: scoreAfter })}</em>}<span>{G.score}</span></div>
              <ul className="stats">{CAR_STATS.map((k: CarStat) => { const d = after[k] - now[k]; return (
                <li key={k}><span>{G.stats[k]}</span><div className="bar"><i style={{ width: `${Math.max(0, Math.min(100, (Math.min(now[k], after[k]) / BAR_MAX) * 100))}%` }} />{d !== 0 && <i className={d > 0 ? 'gain' : 'loss'} style={{ width: `${Math.min(100, (Math.abs(d) / BAR_MAX) * 100)}%` }} />}</div><em className={d > 0 ? 'up' : d < 0 ? 'down' : ''}>{d ? `${d > 0 ? '+' : ''}${d}` : now[k] || T.zero}</em></li>
              ); })}</ul>
            </div>
          ) : boutique && dressed ? (
            <div className="fitting" data-testid="fitting" data-look={dressed.asset} data-hat={dressed.hat ? 'on' : 'off'}><div className="mirror" /><Dressed fig={dressed} className="model" key={dressed.asset} /></div>
          ) : keeperArt && <img className="keeper-art" src={keeperArt} alt="" />}
          <div className={`bubble ${garage || boutique ? 'small' : ''}`}>{(garage || boutique) && keeper && <img src={assetUrl(project, keeper.avatar)} alt="" />}<div><b>{keeper?.name}</b><p key={said} data-testid="shop-line">{said}</p></div></div>
        </aside>

        <section className="aisle" style={at('scaffale')}>
          {groups.length > 1 && <nav className="tabs">{groups.map((g) => <button key={g} className={g === tab ? 'on' : ''} onClick={() => { sfx('click'); setTab(g); }} data-testid={`shop-tab-${g}`}>{g}</button>)}</nav>}
          {boutique ? (
            <div className={`rack ${COLS === 3 ? 'few' : ''}`} style={{ gridTemplateColumns: `repeat(${COLS}, 1fr)` }}>
              {shelf.map((e) => { const v = view(e.item); return (
                <button key={e.item} ref={cursor === e.item ? (el) => el?.scrollIntoView({ block: 'nearest' }) : undefined} className={`hanger ${cursor === e.item ? 'cur' : ''} ${v.on ? 'fitted' : ''} ${v.open ? '' : 'locked'} ${v.must && !v.have && !v.on ? 'must' : ''} ${v.item.look ? '' : 'small'}`} onPointerEnter={() => setCursor(e.item)} onClick={() => { setCursor(e.item); act(e.item); }} data-testid={`buy-${e.item}`}>
                  <img src={thumb(v.item)} alt="" />
                  <em>{v.canTakeOff ? T.unwear : v.on ? fill(T.done, { testo: T.worn }) : v.have > 0 ? T.wear : v.price ? v.price : T.free}</em>
                  {v.must && !v.have && !v.on && <i>{T.must}</i>}
                  {stamp?.id === e.item && <span className="stamp" key={stamp.n}>{T.stamp}</span>}
                </button>
              ); })}
            </div>
          ) : <div className="rows">
            {shelf.map((e) => { const v = view(e.item); return (
              <article key={e.item} ref={cursor === e.item ? (el) => el?.scrollIntoView({ block: 'nearest' }) : undefined} className={`row ${cursor === e.item ? 'cur' : ''} ${v.open ? '' : 'locked'} ${v.on ? 'fitted' : ''} ${v.left <= 0 && !v.canFit && !v.on ? 'sold' : ''} kind-${v.item.kind}`} onPointerEnter={() => setCursor(e.item)} onClick={() => setCursor(e.item)}>
                <img src={assetUrl(project, v.item.icon)} alt="" />
                <div className="what">{v.part && <small>{v.item.slot}</small>}<b>{v.item.name}</b><span className="chips">{chips(v.item)}</span></div>
                {v.have > 0 && !v.part && <em className="have">{T.owned} {v.have}</em>}
                {v.canTakeOff ? <button className="tag fit" onClick={(ev)=>{ev.stopPropagation();takeOff(v.item);}}>{T.unwear}</button>
                  : v.on ? <span className="state">{fill(T.done, { testo: v.dress ? T.worn : T.fitted })}</span>
                  : v.canFit ? <button className="tag fit" onClick={(ev) => { ev.stopPropagation(); fit(v.item); }} data-testid={`fit-${e.item}`}>{v.dress ? T.wear : T.fit}</button>
                  : <button className={`tag ${v.poor ? 'poor' : ''}`} disabled={v.open && (v.left <= 0 || v.poor)} onClick={(ev) => { ev.stopPropagation(); setCursor(e.item); buy(e.item); }} data-testid={`buy-${e.item}`}>
                    {!v.open ? fill(T.lockedTag, { testo: T.locked }) : v.left <= 0 ? T.soldOut : <><small>{v.dress ? T.buyWear : v.part ? T.buyFit : T.buy}</small>{v.price !== e.price && <s>{e.price}</s>}<b>{v.price}</b> <span>{T.credits}</span></>}
                  </button>}
                {v.canSell && <button className="tag sell" onClick={(ev) => { ev.stopPropagation(); sell(e.item); }} data-testid={`sell-${e.item}`}>{fill(T.sellFor, { testo: T.sell, n: v.resale })}</button>}
                {stamp?.id === e.item && <span className="stamp" key={stamp.n}>{T.stamp}</span>}
              </article>
            ); })}
          </div>}
        </section>

        <aside className="card" key={cursor} style={at('scheda')}>
          {eyed && <>
            <div className={`art kind-${eyed.item.kind} ${eyed.open ? '' : 'locked'} ${boutique && !eyed.item.look ? 'small' : ''}`}><img src={boutique ? thumb(eyed.item) : assetUrl(project, eyed.item.icon)} alt="" />{!eyed.open && <span>{T.lock}</span>}</div>
            <h3>{eyed.item.name}</h3>
            <p className={eyed.open ? '' : 'why'}>{eyed.open ? eyed.item.description : eyed.e.lockedText || eyed.item.description}</p>
            <div className="chips big">{chips(eyed.item)}</div>
            {trying && <div className="swap"><small>{T.fittedNow}</small><b>{inSlot ? inSlot.name : T.empty}</b></div>}
            {eyed.dress && !eyed.on && !boutique && <div className="swap"><small>{T.wornNow}</small><b>{wornIn ? wornIn.name : T.nothing}</b></div>}
            <div className="price"><small>{T.price}</small>{eyed.price !== eyed.e.price && <s>{eyed.e.price}</s>}<strong className={eyed.poor ? 'poor' : ''}>{eyed.price ? eyed.price : T.free}</strong>{eyed.price > 0 && <em>{T.credits}</em>}</div>
          </>}
        </aside>

        <Prompts style={at('comandi')} items={[
          { pad: 'a', kbd: K.enter, label: eyed?.canTakeOff ? T.unwear : !eyed || eyed.on || !eyed.open || (eyed.left <= 0 && !eyed.canFit) ? '' : eyed.dress ? (eyed.canFit ? T.wear : T.buyWear) : eyed.canFit ? T.fit : eyed.part ? T.buyFit : T.buy },
          { pad: 'x', kbd: T.keySell, label: eyed?.canSell ? fill(T.sellFor, { testo: T.sell, n: eyed.resale }) : '' },
          { pad: 'lb', kbd: boutique ? K.tab : K.leftRight, label: groups.length > 1 ? T.aisle : '' },
        ]} />
        <button className={`store-exit ${shop.exitLabel ? 'go' : ''} ${missing.length ? 'held' : ''}`} onClick={leave} data-testid="shop-exit"><Glyph pad="b" kbd={K.esc} />{shop.exitLabel || T.exit}</button>
        {welcome && (
          <div className="store-welcome" data-testid="shop-welcome" onClick={enter}>
            {keeperArt && <img className="welcome-keeper" src={keeperArt} alt="" />}
            <div className="welcome-copy">
              {shop.sign && <small>{shop.sign}</small>}
              {shop.welcomeTitle && <h2>{shop.welcomeTitle}</h2>}
              {shop.welcomeText && <p>{shop.welcomeText}</p>}
              <button className="welcome-go" onClick={(ev) => { ev.stopPropagation(); enter(); }} data-testid="shop-enter"><Glyph pad="a" kbd={K.enter} />{T.enter}</button>
            </div>
          </div>
        )}
      </div>
    </Stage>
  );
}
