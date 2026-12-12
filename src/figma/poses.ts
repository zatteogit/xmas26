/**
 * Le pose che si scelgono in Figma. Ogni personaggio è un component set («Personaggio / Nome») con la proprietà
 * «Posa»: sulle tavole dei contenuti c'è un'istanza per ogni campo posa, il cui NOME è il puntatore al campo.
 * Funzioni pure: le usano il generatore delle tavole, il rientro e i test.
 */
export type PoseField = { pointer: string; path: (string | number)[]; character: string; pose: string };
type AnyBag = { game: any } & Record<string, Record<string, any>>;

/** Tutti i campi posa di cui si sa chi è il personaggio. `pose` è quella che si vede in gioco (se il campo è vuoto, la predefinita). */
export function poseFields(bag: AnyBag): PoseField[] {
  const out: PoseField[] = [], sorted = (c: string) => Object.keys(bag[c] ?? {}).sort().map((id) => bag[c][id]);
  const add = (collection: string, id: string, path: (string | number)[], character: unknown, pose: unknown) => {
    const c = typeof character === 'string' ? bag.characters?.[character] : undefined;
    if (c) out.push({ pointer: `@${collection}/${id}#${path.join('.')}`, path, character: c.id, pose: typeof pose === 'string' && pose ? pose : c.defaultPose });
  };
  for (const d of sorted('dialogues')) (d.lines ?? []).forEach((l: any, i: number) => {
    add('dialogues', d.id, ['lines', i, 'pose'], l.speaker, l.pose);
    (l.options ?? []).forEach((o: any, k: number) => {
      if (bag.game?.player && bag.game.player !== l.speaker) add('dialogues', d.id, ['lines', i, 'options', k, 'pose'], bag.game.player, o.pose);
      if (o.reply) add('dialogues', d.id, ['lines', i, 'options', k, 'replyPose'], l.speaker, o.replyPose ?? l.pose);
    });
  });
  for (const c of sorted('choices')) {
    add('choices', c.id, ['pose'], c.speaker, c.pose);
    if (bag.game?.player && bag.game.player !== c.speaker) (c.options ?? []).forEach((o: any, k: number) => add('choices', c.id, ['options', k, 'pose'], bag.game.player, o.pose));
  }
  for (const t of sorted('trials')) {
    add('trials', t.id, ['challengerPose'], t.challenger, t.challengerPose);
    (t.roster ?? []).forEach((r: any, i: number) => add('trials', t.id, ['roster', i, 'pose'], r.character, r.pose ?? (r.character === t.challenger ? t.challengerPose : undefined)));
  }
  for (const s of sorted('shops')) add('shops', s.id, ['keeperPose'], s.keeper, s.keeperPose);
  return out;
}

/** Nome del component set di un personaggio e delle sue varianti in Figma. */
export const setName = (characterName: string) => `Personaggio / ${characterName}`;
export const POSE_PROP = 'Posa';
