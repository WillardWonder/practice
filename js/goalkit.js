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

// ---------- Shared tap-through screens (tablet and the wrestler's own phone) ----------
const escH = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const cap = (x) => x ? x[0].toUpperCase() + x.slice(1) : x;
export const WORD_SUB = { Consistent: 'same good habit every rep', Persistent: 'keep going when it doesn\'t work', Resilient: 'bounce back after a mistake', Relentless: 'nonstop effort and pace', Respectful: 'partners, coaches, the room' };
export const FACES = ['😫', '🙁', '😐', '🙂', '😄'];
export const goalLine = (g) => g ? `${g.word ? g.word.toUpperCase() + ': ' : ''}${g.what || ''}${g.measure ? ', ' + g.measure : ''}${g.when ? ', ' + g.when : ''}` : '';

// Fuel (+ how she feels). opts: { title, askFeel, rec, onDone(patch), onSkip(), onTap() }
export function mountFuel(el, opts) {
  let f = opts.rec?.feel || 0;
  const on = new Set(Object.entries(opts.rec?.fuel || {}).filter(([, v]) => v).map(([k]) => k));
  el.innerHTML = `<div class="tab-step">
    <h1 class="tab-hi">${opts.title}</h1>
    ${opts.askFeel ? `<div class="tab-sub">How do you feel today?</div><div class="tab-faces">${FACES.map((x, i) => `<button data-f="${i + 1}" class="${f === i + 1 ? 'on' : ''}">${x}</button>`).join('')}</div>` : ''}
    <div class="tab-sub" style="margin-top:${opts.askFeel ? 22 : 4}px">Since last practice, did you have… <b>tap all that apply</b></div>
    <div class="tab-fuel">${FUEL.map(([k, i, l]) => `<button data-fu="${k}" class="${on.has(k) ? 'on' : ''}"><span>${i}</span>${l}</button>`).join('')}</div>
    <div class="tab-actions"><button class="tab-btn ghost" data-skip>Skip</button><button class="tab-btn go" data-done>Next ›</button></div></div>`;
  el.onclick = (e) => {
    opts.onTap?.();
    const fb = e.target.closest('[data-f]'); if (fb) { f = +fb.dataset.f; el.querySelectorAll('[data-f]').forEach(x => x.classList.toggle('on', x === fb)); return; }
    const ub = e.target.closest('[data-fu]'); if (ub) { const k = ub.dataset.fu; on.has(k) ? on.delete(k) : on.add(k); ub.classList.toggle('on', on.has(k)); return; }
    if (e.target.closest('[data-skip]')) return opts.onSkip();
    if (e.target.closest('[data-done]')) opts.onDone({ ...fuelPatch(on), ...(f ? { feel: f } : {}) });
  };
}

// Quick goal. opts: { first, last (her last record with a goal), moves (today's plan), onMet(met), onSave(goal), onSkip(), onTap() }
// One screen per choice; a step with one choice fills itself in. "Same goal" repeats the last one in one tap.
export function mountQuickGoal(el, opts) {
  const g = { word: '', what: '', measure: '', when: '' };
  let preset = null, move = '', step = 'word';
  const last = opts.last?.goal?.what ? opts.last : null;
  let askMet = !!last && last.met === undefined, lastMet = last?.met;
  const moves = moveChoices(opts.moves || []);
  const hist = [];
  const big = (items, attr) => `<div class="tab-pick">${items.map(([v, l, sub]) => `<button data-${attr}="${escH(v)}"><b>${l}</b>${sub ? `<small>${sub}</small>` : ''}</button>`).join('')}</div>`;
  const sentence = () => {
    if (!g.word) return 'Today I will…';
    const what = preset ? fill(preset.t, move || (needsMove(preset) ? '___' : '')) : (g.what || '___');
    return `Today I will be <b>${g.word.toLowerCase()}</b>: I will ${escH(what)}${g.measure ? ', ' + escH(g.measure) : ''}${g.when ? ', ' + escH(g.when) : ''}.`;
  };
  const go = (next) => { hist.push(step); step = next; draw(); };
  const afterMove = () => { if (preset.how.length === 1) { g.measure = preset.how[0]; return afterHow(); } go('how'); };
  const afterHow = () => { if (preset.whens.length === 1) { g.when = preset.whens[0]; return go('done'); } go('when'); };
  const reset = (from) => {
    if (from === 'word' || from === 'what') { preset = null; move = ''; g.what = ''; g.measure = ''; g.when = ''; }
    if (from === 'move') { move = ''; g.measure = ''; g.when = ''; }
    if (from === 'how') { g.measure = ''; g.when = ''; }
    if (from === 'when') g.when = '';
  };
  const back = () => { step = hist.pop() || 'word'; reset(step); draw(); };
  const draw = () => {
    let body = '';
    if (step === 'word') {
      const metBox = askMet ? `<div class="tab-lastbox"><div class="tab-sub" style="margin:0 0 6px">Your last goal: <b>did you hit it?</b></div><div class="tab-last">${escH(goalLine(last.goal))}</div>
          <div class="tab-yn"><button data-met="1">✓ Yes</button><button data-met="0">Not yet</button></div></div>` : '';
      const again = last ? `<button class="tab-again" data-again><b>↻ ${lastMet === false ? 'Try that goal again' : 'Same goal as last time'}</b><small>${escH(goalLine(last.goal))}</small></button>` : '';
      body = `${metBox}${again}<div class="tab-sub">${last ? 'Or pick' : 'Pick'} your word for today</div>${big(Object.keys(PRESETS).map(w => [w, w, WORD_SUB[w]]), 'w')}`;
    }
    if (step === 'what') body = `<div class="tab-sub">What will you do?</div>${big(PRESETS[g.word].map((p, i) => [i, needsMove(p) ? escH(fill(p.t, '\u0001')).replace('\u0001', '<i>a move</i>') : escH(p.t)]), 'p')}`;
    if (step === 'move') body = `<div class="tab-sub">Which move?${opts.moves?.length ? ' <span class="muted">⭐ = in today\'s practice</span>' : ''}</div>${big(moves.map(({ m, today: t }) => [m, (t ? '⭐ ' : '') + escH(m)]), 'mv')}`;
    if (step === 'how') body = `<div class="tab-sub">How many / how often?</div>${big(preset.how.map(h => [h, escH(cap(h))]), 'h')}`;
    if (step === 'when') body = `<div class="tab-sub">When?</div>${big(preset.whens.map(w => [w, escH(cap(w))]), 'wh')}`;
    if (step === 'done') body = `<div class="tab-sub">That's your goal. Go get it! 💪</div>`;
    el.innerHTML = `<div class="tab-step tab-goalstep">
      <h1 class="tab-hi">${step === 'word' ? `${escH(opts.first)}, your goal today` : 'Your goal today'}</h1>
      <div class="tab-sentence">${sentence()}</div>
      ${body}
      <div class="tab-actions">${hist.length ? '<button class="tab-btn ghost" data-back>‹ Back</button>' : ''}<button class="tab-btn ghost" data-skip>Skip</button>${step === 'done' ? '<button class="tab-btn go" data-done>Done ✓</button>' : ''}</div></div>`;
  };
  draw();
  el.onclick = (e) => {
    opts.onTap?.();
    const t = (sel) => e.target.closest(sel);
    if (t('[data-skip]')) return opts.onSkip();
    if (t('[data-back]')) return back();
    if (t('[data-met]')) { lastMet = t('[data-met]').dataset.met === '1'; askMet = false; opts.onMet?.(lastMet); return draw(); }
    if (t('[data-again]')) { Object.assign(g, { word: last.goal.word || '', what: last.goal.what, measure: last.goal.measure || '', when: last.goal.when || '' }); preset = null; return go('done'); }
    if (t('[data-w]')) { g.word = t('[data-w]').dataset.w; return go('what'); }
    if (t('[data-p]')) { preset = PRESETS[g.word][+t('[data-p]').dataset.p]; if (needsMove(preset)) return go('move'); return afterMove(); }
    if (t('[data-mv]')) { move = t('[data-mv]').dataset.mv; return afterMove(); }
    if (t('[data-h]')) { g.measure = t('[data-h]').dataset.h; return afterHow(); }
    if (t('[data-wh]')) { g.when = t('[data-wh]').dataset.wh; return go('done'); }
    if (t('[data-done]')) opts.onSave({ word: g.word, what: preset ? fill(preset.t, move) : g.what, measure: g.measure, when: g.when, quick: true });
  };
}
