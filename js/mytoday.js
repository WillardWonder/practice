// A wrestler's own phone: do fuel + goal before practice, so the scale line only takes her weight.
// She only counts as HERE once her weight is entered at the scale (coach or tablet).
import { esc, toast } from './ui.js';
import { store } from './store.js';
import { teamsOf } from './teams.js';
import { myAthlete } from './matches.js';
import { mountFuel, mountQuickGoal, goalLine, todayMoves } from './goalkit.js';

const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const strip = (r) => { const { id, updatedAt, by, ...rest } = r; return rest; };

// Her team's check-in setup (fuel / goals). Wrestlers can read team setup docs one at a time.
async function myCfg(me) {
  for (const t of [...teamsOf(me), 'all']) { const d = await store.getOne('settings', `team-${t}`); if (d) return { ...d, teamId: t === 'all' ? '' : t }; }
  return { teamId: '' };
}
const todayRec = (me) => store.getOne('weighins', `${today()}_${me.id}`);
async function saveMine(me, user, patch) {
  const docId = `${today()}_${me.id}`;
  const cur = (await store.getOne('weighins', docId)) || {};
  const next = { ...strip(cur), ...patch, athleteId: me.id, date: today(), athleteUid: user.uid };
  Object.keys(next).forEach(k => next[k] === undefined && delete next[k]);
  await store.put('weighins', docId, next);
}

// The card at the top of her home screen.
export async function todayCard(el, user) {
  const me = await myAthlete(user);
  if (!me) { el.innerHTML = `<div class="mycard"><b>Connect your login</b><div class="small muted">Ask your coach to connect your login to your name on the roster. Then you can check in and review matches from your phone.</div></div>`; return; }
  const [r, cfg] = await Promise.all([todayRec(me), myCfg(me)]);
  const weighed = typeof r?.weight === 'number' || r?.here === true;
  const pre = !!(r?.fuel || r?.goal?.date === today());
  const wantsSomething = cfg.fuel || cfg.goals || cfg.quickGoals;
  let html = `<div class="mycard"><div class="mycard-h">Today, ${new Date().toLocaleDateString([], { weekday: 'long' })}</div>`;
  if (!pre && wantsSomething) html += `<a class="mybig" href="#/checkin"><span>✓</span><div><b>Check in now</b><small>Fuel + your goal. Then just step on the scale at practice.</small></div></a>`;
  if (pre) html += `<div class="myrow ok">✓ Checked in on your phone${r.goal?.what ? `<div class="mygoal">${esc(goalLine(r.goal))}</div>` : ''}<a class="small" href="#/checkin">Change</a></div>`;
  html += `<div class="myrow ${weighed ? 'ok' : ''}">${weighed ? `✓ Weighed in${typeof r.weight === 'number' ? ` · ${r.weight} lbs` : ''} · you're here` : '⚖️ Step on the scale at practice. That\'s what marks you here.'}</div>`;
  if (weighed && r?.goal?.what && r.met === undefined) html += `<div class="myrow"><b>After practice: did you hit your goal?</b><div class="mygoal">${esc(goalLine(r.goal))}</div>
      <div class="tab-yn"><button data-mymet="1">✓ Yes</button><button data-mymet="0">Not yet</button></div></div>`;
  if (r?.met !== undefined && r?.goal?.what) html += `<div class="myrow ok">${r.met ? '🏆 You hit today\'s goal!' : '💪 Not yet. Go after it again next practice.'}</div>`;
  el.innerHTML = html + '</div>';
  el.onclick = async (e) => {
    const b = e.target.closest('[data-mymet]'); if (!b) return;
    try { await saveMine(me, user, { met: b.dataset.mymet === '1' }); toast(b.dataset.mymet === '1' ? 'Nice work! 🏆' : 'Saved. Next time!', 'success'); todayCard(el, user); }
    catch (err) { toast(err.code || err.message, 'error'); }
  };
}

// #/checkin: fuel → goal on her own phone.
export async function viewMyCheckin(main, user) {
  main.innerHTML = '<div class="muted">Loading…</div>';
  const me = await myAthlete(user);
  if (!me) { location.replace('#/'); return; }
  const [r, cfg] = await Promise.all([todayRec(me), myCfg(me)]);
  main.innerHTML = '<div class="myflow" id="myflow"></div>';
  const box = main.querySelector('#myflow');
  const finish = () => { toast('You\'re checked in. Step on the scale at practice!', 'success'); location.hash = '#/'; };
  const fail = (err) => toast(err.code === 'permission-denied' ? 'Couldn\'t save. Ask your coach to update the app\'s database rules.' : (err.code || err.message), 'error');
  const goal = async () => {
    if (!(cfg.goals || cfg.quickGoals)) return finish();
    let last = null, moves = [];
    try { last = (await store.list('weighins', ['athleteUid', '==', user.uid])).filter(x => x.athleteId === me.id && x.date < today() && x.goal?.what).sort((x, y) => y.date.localeCompare(x.date))[0] || null; } catch (e) {}
    moves = await todayMoves(cfg.teamId).catch(() => []);
    mountQuickGoal(box, { first: me.first, last, moves, onSkip: finish,
      onMet: (met) => { if (last) store.put('weighins', last.id, { ...strip(last), met }).catch(() => {}); },
      onSave: async (g) => { try { await saveMine(me, user, { goal: { ...g, date: today() } }); finish(); } catch (err) { fail(err); } } });
  };
  if (cfg.fuel) mountFuel(box, { title: `Hi ${esc(me.first)}!`, askFeel: cfg.goals || cfg.quickGoals, rec: r, onSkip: goal,
    onDone: async (patch) => { try { await saveMine(me, user, patch); goal(); } catch (err) { fail(err); } } });
  else goal();
}
