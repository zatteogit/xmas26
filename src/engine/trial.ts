/** Prove «a scelta»: chi si può sfidare e come cambia la prova quando si sceglie qualcuno. Funzioni pure. */
import type { Project, Trial } from '../../schemas';

export type Opponent = Trial['roster'][number];

/** Gli sfidanti tra cui scegliere: quelli elencati nella prova, poi tutti i personaggi del gruppo indicato. */
export function rosterOf(p: Project, t: Trial): Opponent[] {
  const listed = t.roster.filter((r) => p.characters[r.character]);
  const seen = new Set(listed.map((r) => r.character));
  const group = t.rosterGroup
    ? Object.values(p.characters).filter((c) => c.group === t.rosterGroup && !seen.has(c.id) && c.id !== t.player).sort((a, b) => a.name.localeCompare(b.name, 'it'))
      .map((c): Opponent => ({ id: c.id, character: c.id, intro: '' }))
    : [];
  return [...listed, ...group];
}

/** Le domande di una prova: le sue, oppure quelle della prova da cui le prende. */
export const questionsOf = (p: Project, t: Trial) => (t.questionsFrom && p.trials[t.questionsFrom]?.questions.length ? p.trials[t.questionsFrom].questions : t.questions);

/** La prova com'è contro lo sfidante scelto: cambia chi sfida, la sua battuta e, se indicato, le domande. */
export function withOpponent(p: Project, base: Trial, pick: Opponent | undefined): Trial {
  const t = { ...base, questions: questionsOf(p, base) };
  if (!pick) return t;
  const from = pick.from ? p.trials[pick.from] : undefined;
  return {
    ...t, challenger: pick.character, challengerPose: pick.pose ?? (pick.character === t.challenger ? t.challengerPose : undefined), intro: pick.intro || t.intro,
    ...(from ? { questions: questionsOf(p, from), topic: from.topic } : {}),
  };
}
