/** Dati per scripts/figma/regia.figma.js: le tendine di regia, la durata e le pose di chi gioca, per ogni battuta e scelta. */
import { loadBag } from './lib';
import { Game } from '../../schemas';
import { DIRECTION, DIRECTION_KEYS, directionFields, directionSet, labelsOf, DIRECTION_TAG } from '../../src/figma/direction';
import { poseFields } from '../../src/figma/poses';
import { entries, figmaText } from '../../src/figma/contentMap';

const bag = loadBag();
const sets = DIRECTION_KEYS.map((k) => ({ key: k, name: directionSet(k), prop: DIRECTION[k].prop, tag: DIRECTION_TAG + k, labels: labelsOf(k) }));
const picks = directionFields(bag).map((f) => [f.pointer, f.label]);
const playerPoses = poseFields(bag).filter((f) => /options\.\d+\.pose$/.test(f.pointer)).map((f) => [f.pointer, f.character, f.pose]);
const durations = Object.values(bag.dialogues).flatMap((d: any) => entries('dialogues', d.id, d).filter((e) => e.path.at(-1) === 'durationMs').map((e) => [e.pointer, figmaText(e.value)]));
console.log(JSON.stringify({ sets, picks, playerPoses, durations, emotes: Game.parse(bag.game).ui.dialogue.emotes }));
