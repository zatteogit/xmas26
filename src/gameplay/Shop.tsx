import { useEffect, useState } from 'react';
import { useStore } from 'zustand';
import { Stage } from '../render/Stage';
import { assetUrl } from '../render/theme';
import type { ModuleProps } from './types';
import { useAfter, useClock } from './useClock';

export function Shop({ project, node, runner, complete, auto, paused }: ModuleProps) {
  const shop = project.shops[node.content!];
  const credits = useStore(runner.store, (s) => s.game.credits);
  const inventory = useStore(runner.store, (s) => s.game.inventory);
  const [bought, setBought] = useState<Record<string, number>>({});
  const buy = (itemId: string, price: number, stock: number) => {
    const n = bought[itemId] ?? 0; if (n >= stock || credits < price) return;
    // Una transazione per acquisto: crediti e inventario cambiano insieme, una sola volta.
    runner.apply(`buy:${itemId}:${n}`, [{ type: 'addCredits', amount: -price }, { type: 'addItem', item: itemId }]);
    setBought({ ...bought, [itemId]: n + 1 });
  };
  const t = useClock(paused, 'shop');
  useAfter(t, node.targetDurationSec * 400, auto, () => { const e = shop.entries.find((x) => x.price <= credits && x.stock > 0); if (e) buy(e.item, e.price, e.stock); });
  useAfter(t, node.targetDurationSec * 1000, auto, () => complete());
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape' || e.key === 'Enter') complete(); };
    window.addEventListener('keydown', key); return () => window.removeEventListener('keydown', key);
  });
  const keeper = shop.keeper ? project.characters[shop.keeper] : undefined;
  return (
    <Stage project={project} layoutId={node.layout}>
      <div className="panel shop">
        <header>
          {keeper && <img className="portrait" src={assetUrl(project, keeper.avatar)} alt="" />}
          <div><h2>{shop.title}</h2><p>{shop.greeting}</p></div>
          <strong className="credits" data-testid="shop-credits">{credits} crediti</strong>
        </header>
        <div className="shelf">
          {shop.entries.map((e) => {
            const item = project.items[e.item]; const left = e.stock - (bought[e.item] ?? 0); const can = left > 0 && credits >= e.price;
            return (
              <button key={e.item} className="product" disabled={!can} onClick={() => buy(e.item, e.price, e.stock)} data-testid={`buy-${e.item}`}>
                <img src={assetUrl(project, item?.icon)} alt="" />
                <b>{item?.name ?? e.item}</b><small>{item?.description}</small>
                <span className="price">{left > 0 ? `${e.price} crediti` : 'Esaurito'}</span>
                {(inventory[e.item] ?? 0) > 0 && <em>Ne hai {inventory[e.item]}</em>}
              </button>
            );
          })}
        </div>
        <footer><button className="btn" onClick={() => complete()} data-testid="shop-exit">Esci ▸</button></footer>
      </div>
    </Stage>
  );
}
