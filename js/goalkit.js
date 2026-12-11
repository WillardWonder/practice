// Quick goals + fuel check: wrestlers tap instead of type.
// Goal = focus word → what she'll do → how many / how often → when in practice.
// "{move}" is filled with a move from today's practice plan.
import { store } from './store.js';

export const FUEL = [
  ['fruit', '🍎', 'Fruit'], ['veg', '🥦', 'Vegetable'], ['protein', '🍗', 'Protein'],
  ['grain', '🍞', 'Whole grain'], ['milk', '🥛', 'Milk'], ['water', '💧', 'Water'],
];
// Fuel answers, plus the two older yes/no fields so history and flags keep working.
export function fuelPatch(picked) {
  const fuel = Object.fromEntries(FUEL.map(([k]) => [k, picked.has(k)]));
  return { fuel, fruitVeg: fuel.fruit || fuel.veg, milk: fuel.milk };
}
export const fuelIcons = (r) => r?.fuel ? FUEL.filter(([k]) => r.fuel[k]).map(([, i]) => i).join('') : '';
export const fuelCount = (r) => r?.fuel ? FUEL.filter(([k]) => r.fuel[k]).length : null;

// Each goal: t = what she'll do, how = how many / how often, whens = the times that fit it.
// A step with only one choice is filled in automatically and skipped.
export const PRESETS = {
  Relentless: [
    { t: 'put in extra work on {move}', how: ['5 extra reps', '10 extra reps'], whens: ['in one drill', 'in two drills', 'in every drill'] },
    { t: 'finish every shot I take to points', how: ['every shot'], whens: ['in one live go', 'in every live go'] },
    { t: 'wrestle through every whistle with no stopping early', how: ['every go', 'every drill'], whens: ['the whole practice'] },
    { t: 'attack first and keep my feet moving', how: ['for the first 10 seconds', 'every second of the go'], whens: ['in one live go', 'in every live go'] },
    { t: 'sprint all the way through the line', how: ['every sprint', 'the last 3 sprints'], whens: ['during conditioning'] },
  ],
  Consistent: [
    { t: 'drill {move} the right way at full speed', how: ['every rep', '10 clean reps'], whens: ['in one drill', 'in every drill'] },
    { t: 'keep a good stance with my head up and hands active', how: ['every rep', 'with no coach reminders'], whens: ['during drilling', 'during live goes', 'the whole practice'] },
    { t: 'use a setup before every shot', how: ['every shot', 'at least 5 times'], whens: ['in one live go', 'in every live go'] },
    { t: 'be first to my spot and ready when the whistle blows', how: ['every drill change'], whens: ['the whole practice'] },
  ],
  Persistent: [
    { t: 'chain to a second attack when my first shot gets stopped', how: ['every time', 'at least 3 times'], whens: ['during live goes'] },
    { t: 'keep working {move} until it is clean', how: ['5 clean reps', '10 clean reps'], whens: ['in one drill', 'in two drills'] },
    { t: 'ask a coach to fix one thing on {move}, then fix it', how: ['1 question', '2 questions'], whens: ['during drilling'] },
    { t: 'keep moving on bottom until I escape or reverse', how: ['every bottom start'], whens: ['during live goes'] },
  ],
  Resilient: [
    { t: 'reset within 5 seconds after I get scored on (breathe, next point)', how: ['every time'], whens: ['during live goes'] },
    { t: 'attack on my very next move after a mistake', how: ['every time'], whens: ['during drilling', 'during live goes'] },
    { t: 'keep positive talk with no head down and no excuses', how: ['all practice', 'zero negative words'], whens: ['the whole practice'] },
    { t: 'sprint back to the center after giving up a takedown', how: ['every time'], whens: ['during live goes'] },
  ],
  Respectful: [
    { t: 'give my partner good looks and full-speed reps', how: ['every rep'], whens: ['in one drill', 'in every drill'] },
    { t: 'shake hands and thank every partner', how: ['every partner'], whens: ['after every drill', 'after every go'] },
    { t: 'keep my eyes on the coach and stay quiet when the coach is talking', how: ['every time'], whens: ['the whole practice'] },
    { t: 'help a teammate learn {move}', how: ['1 teammate', '2 teammates'], whens: ['during drilling', 'right after practice'] },
    { t: 'help clean the room and put gear away', how: ['all of it'], whens: ['right after practice'] },
  ],
};
export const needsMove = (p) => p.t.includes('{move}');
export const fill = (t, move) => t.replace('{move}', move || 'today\'s move');
// Always offered after today's plan moves, so goals work before the plan is made.
export const FALLBACK_MOVES = ['stance & motion', 'hand fighting', 'single leg', 'double leg', 'high crotch', 'sprawl & go-behind', 'front headlock',
  'stand-up', 'sit-out', 'switch', 'tight waist / breakdown', 'half nelson', 'cradle', 'mat returns'];
// Plan moves first (marked as today's), then the generic ones not already listed.
export const moveChoices = (planMoves = []) => planMoves.map(m => ({ m, today: true }))
  .concat(FALLBACK_MOVES.filter(f => !planMoves.some(p => p.toLowerCase() === f.toLowerCase())).map(m => ({ m, today: false })));

// Moves from today's practice plan(s): drills, series steps and stations, minus warm-up, conditioning and rest.
const SKIP = /warm|condition|cool|stretch|rest|water|break|game|talk|meeting|announce/i;
export async function todayMoves(teamId) {
  const d = new Date(), day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  let ps = []; try { ps = (await store.listPractices()).filter(p => p.date === day && !p.canceled); } catch (e) {}
  const mine = ps.filter(p => teamId && p.site === teamId); if (mine.length) ps = mine;
  const out = [];
  const add = (t, cat) => { t = (t || '').trim(); if (t && !SKIP.test(t) && !/^station \d+$/i.test(t) && !SKIP.test(cat || '') && !out.some(x => x.toLowerCase() === t.toLowerCase())) out.push(t); };
  for (const p of ps) for (const b of (p.blocks || [])) {
    if (b.type === 'series') (b.moves || []).forEach(m => add(m.title, b.category));
    else if (b.type === 'rotation') (b.stations || []).forEach(s => add(s.title || s.name, b.category));
    else if (b.type === 'drill') add(b.title, b.category);
  }
  return out.slice(0, 16);
}
