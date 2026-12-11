// Match reviews: after a match, the wrestler rates herself, talks it through (dictation),
// and links the MatBoss video. Coaches see every review and can add a comment.
import { esc, $, toast, modal, confirmBox } from './ui.js';
import { store, can } from './store.js';
import { listTeams, inTeam } from './teams.js';
import { WORDS } from './roster.js';
import { parseMatchTalk } from './matchtalk.js';

export const RATINGS = [
  ['aggression', 'Aggression', 'Pressure, attacking first, never backing up'],
  ['offense', 'Offense', 'Shots and finishes'],
  ['defense', 'Defense', 'Sprawl, hips, stopping their shots'],
  ['neutral', 'Neutral', 'On your feet: stance, hand fighting, motion'],
  ['top', 'Top', 'Rides, breakdowns, turns'],
  ['bottom', 'Bottom', 'Base, escapes, reversals'],
  ['conditioning', 'Conditioning', 'Still strong in the 3rd period'],
  ['mindset', 'Mindset', 'Focus, composure, bouncing back'],
];
const SCALE = ['', 'Rough', 'Below my level', 'OK', 'Good', 'My best'];
const METHODS = ['Pin', 'Tech fall', 'Major', 'Decision', 'Forfeit', 'Injury / DQ'];
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const fmtDate = (d) => d ? new Date(d + 'T12:00').toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' }) : '';
const full = (a) => a ? `${a.first} ${a.last}`.trim() : '';
const goodUrl = (u) => /^https?:\/\/\S+$/i.test((u || '').trim());
const clean = (r) => { const { id, updatedAt, by, ...rest } = r; return rest; };

async function aiFillMatch(text) {
  const { aiJSON } = await import('./dictate.js');
  return aiJSON(`A high school girl wrestler talked about her match. Pull out the facts and split her words. Reply with JSON only:
{"event":"meet or tournament name or empty","opponent":"opponent's name or empty","oppSchool":"opponent's school or empty","result":"W or L or empty",
"method":"one of Pin, Tech fall, Major, Decision, Forfeit, Injury / DQ, or empty","score":"like 7-3, or pin time like 1:42, or empty",
"wentWell":"what went well, in her own words, first person, 1-3 sentences","workOn":"what she needs to work on, first person, 1-3 sentences"}
Use only what she said. Do not invent names or numbers.
What she said: ${JSON.stringify(text)}`);
}

// The roster entry linked to this login (wrestler accounts only).
export async function myAthlete(user) {
  try { return (await store.list('athletes', ['uid', '==', user.uid]))[0] || null; } catch (e) { return null; }
}
async function loadReviews(user, me) {
  try {
    if (can(user, 'viewAll')) return await store.list('matchreviews');
    return await store.list('matchreviews', ['athleteUid', '==', user.uid]); // a wrestler sees only her own
  } catch (e) { return []; }
}

export async function viewMatches(main, user, id) {
  main.innerHTML = '<div class="muted">Loading…</div>';
  const coach = can(user, 'edit');
  const me = coach ? null : await myAthlete(user);
  const [athletes, teams, reviews] = await Promise.all([coach ? store.list('athletes').catch(() => []) : Promise.resolve(me ? [me] : []), coach ? listTeams().catch(() => []) : Promise.resolve([]), loadReviews(user, me)]);
  reviews.sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.updatedAt || 0) - (a.updatedAt || 0));
  const athOf = (aid) => athletes.find(a => a.id === aid);

  if (!coach && !me) {
    main.innerHTML = `<div class="page-head"><div><h1>My matches</h1></div></div>
      <div class="empty">Your login isn't connected to your name on the roster yet.<br>Ask your coach to connect it (Roster → your name → Wrestler's login).</div>`;
    return;
  }
  if (id === 'new') return editReview(main, user, null, me, athletes, teams);
  if (id) { const r = reviews.find(x => x.id === id); if (!r) { main.innerHTML = '<div class="empty">Review not found.</div>'; return; } return editReview(main, user, r, athOf(r.athleteId), athletes, teams); }

  let who = sessionStorage.getItem('mr-who') || 'all', team = user.prefs?.site && teams.some(t => t.id === user.prefs.site) ? user.prefs.site : 'all';
  const draw = () => {
    const L = reviews.filter(r => (!coach || who === 'all' || r.athleteId === who) && (!coach || team === 'all' || (athOf(r.athleteId) && inTeam(athOf(r.athleteId), team))));
    const w = L.filter(r => r.result === 'W').length, l = L.filter(r => r.result === 'L').length;
    const avg = (k) => { const v = L.map(r => r.ratings?.[k]).filter(Boolean); return v.length ? v.reduce((s, x) => s + x, 0) / v.length : 0; };
    const roster = athletes.filter(a => a.active !== false && (team === 'all' || inTeam(a, team))).sort((a, b) => full(a).localeCompare(full(b)));
    main.innerHTML = `<div class="page-head"><div><h1>${coach ? 'Match reviews' : 'My matches'}</h1><div class="muted small">${coach ? 'Wrestlers rate and reflect on each match. Add your comment on any review.' : 'After each match: rate yourself, talk it through, and add the video link.'}</div></div>
        <a class="btn primary" href="#/matches/new">＋ Review a match</a></div>
      ${coach ? `<div class="row wrap" style="gap:8px;margin-bottom:10px">
        ${teams.length > 1 ? `<select class="input" id="mrt" style="width:auto"><option value="all">All teams</option>${teams.map(t => `<option value="${t.id}" ${team === t.id ? 'selected' : ''}>${esc(t.name)}</option>`).join('')}</select>` : ''}
        <select class="input" id="mrw" style="width:auto"><option value="all">Every wrestler</option>${roster.map(a => `<option value="${a.id}" ${who === a.id ? 'selected' : ''}>${esc(full(a))}</option>`).join('')}</select></div>` : ''}
      ${L.length ? `<div class="card mrsum"><div class="mrrec"><b>${w}-${l}</b><span>record in ${L.length} review${L.length === 1 ? '' : 's'}</span></div>
        <div class="mrbars">${RATINGS.map(([k, label]) => { const v = avg(k); return `<div class="mrbar"><span>${label}</span><i><b style="width:${v * 20}%"></b></i><em>${v ? v.toFixed(1) : '–'}</em></div>`; }).join('')}</div></div>` : ''}
      <div class="plist" style="margin-top:10px">${L.map(r => { const a = athOf(r.athleteId);
        return `<a class="prow" href="#/matches/${r.id}" style="text-decoration:none;color:inherit">
          <span class="mrres ${r.result === 'W' ? 'w' : r.result === 'L' ? 'l' : ''}">${r.result || '?'}</span>
          <div class="grow" style="min-width:0"><div class="pr-t">${coach ? esc(full(a) || 'Wrestler') + ' vs ' : 'vs '}${esc(r.opponent || 'opponent')}${r.oppSchool ? ` <span class="muted">(${esc(r.oppSchool)})</span>` : ''}</div>
            <div class="pr-s">${fmtDate(r.date)}${r.event ? ' · ' + esc(r.event) : ''}${r.method ? ' · ' + esc(r.method) : ''}${r.score ? ' ' + esc(r.score) : ''}${r.video ? ' · 🎥' : ''}${r.coachComment ? ' · 💬 coach' : coach ? ' · <b style="color:var(--gold)">needs your comment</b>' : ''}</div></div><span class="dr-plus">›</span></a>`; }).join('') || `<div class="empty">${coach ? 'No match reviews yet.' : 'No matches yet. After your next match, tap ＋ Review a match.'}</div>`}</div>`;
    $('#mrw') && ($('#mrw').onchange = (e) => { who = e.target.value; sessionStorage.setItem('mr-who', who); draw(); });
    $('#mrt') && ($('#mrt').onchange = (e) => { team = e.target.value; draw(); });
  };
  draw();
}

function editReview(main, user, r, athlete, athletes, teams) {
  const coach = can(user, 'edit');
  const mine = !coach;
  const R = r ? { ...r, ratings: { ...(r.ratings || {}) } } : { date: today(), result: '', method: '', ratings: {}, athleteId: athlete?.id || '' };
  let rec = null; // active dictation
  const roster = athletes.filter(a => a.active !== false).sort((a, b) => full(a).localeCompare(full(b)));
  const stars = (k) => `<div class="mrstars" data-k="${k}">${[1, 2, 3, 4, 5].map(n => `<button type="button" data-n="${n}" class="${(R.ratings[k] || 0) >= n ? 'on' : ''}">${n}</button>`).join('')}<em>${SCALE[R.ratings[k] || 0] || ''}</em></div>`;
  const mic = (f) => `<button type="button" class="btn sm mrmic" data-mic="${f}">🎤 Talk</button>`;
  const area = (f, label, ph, rows = 3) => `<label class="field"><span class="tiny row between" style="display:flex">${label}${mic(f)}</span><textarea class="input" data-f="${f}" rows="${rows}" placeholder="${ph}">${esc(R[f] || '')}</textarea></label>`;
  main.innerHTML = `<div class="page-head"><div><h1>${r ? 'Match review' : 'Review a match'}</h1>${athlete ? `<div class="muted small">${esc(full(athlete))}</div>` : ''}</div><a class="btn ghost sm" href="#/matches">← Back</a></div>
    <div class="stack mrform">
      ${coach && !r ? `<label class="field"><span class="tiny">Wrestler</span><select class="input" data-f="athleteId"><option value="">Pick a wrestler</option>${roster.map(a => `<option value="${a.id}" ${R.athleteId === a.id ? 'selected' : ''}>${esc(full(a))}</option>`).join('')}</select></label>` : ''}
      <div class="card stack mrtalk">
        <div class="row between" style="gap:10px;flex-wrap:wrap;align-items:center"><div><b>🎤 Just tell me about the match</b><div class="small muted">Who, where, how it went, what went well, what to fix. I'll fill in the form.</div></div>
          <button type="button" class="btn primary" data-talk>🎤 Talk</button></div>
        <textarea class="input hidden" id="mrsay" rows="4" placeholder="e.g. I beat Jane Doe from Wausau East 7-3 at the Merrill Invite. My high crotch was working but I got stuck on bottom in the second."></textarea>
        <button type="button" class="btn go hidden" data-fill>✨ Fill in the form</button>
      </div>
      <div class="card stack">
        <div class="tiny" style="color:var(--gold)">1. The match</div>
        <div class="grid2">
          <label class="field"><span class="tiny">Date</span><input type="date" class="input" data-f="date" value="${esc(R.date || '')}"></label>
          <label class="field"><span class="tiny">Meet / event</span><input class="input" data-f="event" value="${esc(R.event || '')}" placeholder="e.g. Merrill Invite"></label>
          <label class="field"><span class="tiny">Opponent</span><input class="input" data-f="opponent" value="${esc(R.opponent || '')}" placeholder="Name"></label>
          <label class="field"><span class="tiny">Their school</span><input class="input" data-f="oppSchool" value="${esc(R.oppSchool || '')}" placeholder="School"></label>
        </div>
        <div><div class="tiny" style="margin-bottom:6px">Result</div><div class="seg mrseg" data-pick="result">${[['W', 'Win'], ['L', 'Loss']].map(([v, l]) => `<button type="button" data-v="${v}" class="${R.result === v ? 'on' : ''}">${l}</button>`).join('')}</div></div>
        <div><div class="tiny" style="margin-bottom:6px">How</div><div class="row wrap" style="gap:6px" data-pick="method">${METHODS.map(m => `<button type="button" class="chip ${R.method === m ? 'on' : ''}" data-v="${m}">${m}</button>`).join('')}</div></div>
        <div class="grid2">
          <label class="field"><span class="tiny">Score or time (optional)</span><input class="input" data-f="score" value="${esc(R.score || '')}" placeholder="e.g. 8-3 or 1:42"></label>
          <label class="field"><span class="tiny">Video link (MatBoss, Hudl, YouTube…)</span><div class="row" style="gap:6px"><input class="input" data-f="video" value="${esc(R.video || '')}" placeholder="Paste the link" inputmode="url"><a class="btn sm ${goodUrl(R.video) ? '' : 'hidden'}" id="mrvid" href="${goodUrl(R.video) ? esc(R.video.trim()) : '#'}" target="_blank" rel="noopener">▶ Open</a></div></label>
        </div>
      </div>
      <div class="card stack">
        <div class="tiny" style="color:var(--gold)">2. Rate yourself <span class="muted" style="text-transform:none;letter-spacing:0">1 = rough · 5 = your best</span></div>
        ${RATINGS.map(([k, label, sub]) => `<div class="mrrate"><div><b>${label}</b><small>${sub}</small></div>${stars(k)}</div>`).join('')}
      </div>
      <div class="card stack">
        <div class="tiny" style="color:var(--gold)">3. Reflect <span class="muted" style="text-transform:none;letter-spacing:0">tap 🎤 Talk and just say it</span></div>
        ${area('wentWell', 'What went well?', 'e.g. My first shot was fast and I finished it.')}
        ${area('workOn', 'What do I need to work on?', 'e.g. I got stuck on bottom in the 2nd period.')}
        ${area('reflection', 'Talk it through: the whole match', 'What happened, period by period. What were you thinking? What would you do differently?', 5)}
        <div><div class="tiny" style="margin-bottom:6px">My word for next match</div><div class="row wrap" style="gap:6px" data-pick="nextWord">${WORDS.map(w => `<button type="button" class="chip ${R.nextWord === w ? 'on' : ''}" data-v="${w}">${w}</button>`).join('')}</div></div>
        <label class="field"><span class="tiny">One thing I'll fix in practice this week</span><input class="input" data-f="nextFix" value="${esc(R.nextFix || '')}" placeholder="e.g. 10 extra stand-ups every practice"></label>
      </div>
      <div class="card stack">
        <div class="tiny" style="color:var(--gold)">💬 Coach's comment</div>
        ${coach ? `${area('coachComment', '', 'What you saw, what to work on next.', 3)}` : (R.coachComment ? `<div class="mrcoach">${esc(R.coachComment)}<div class="tiny muted" style="margin-top:6px">${esc(R.coachBy || 'Coach')}</div></div>` : '<div class="small muted">Your coach can add a comment here after you save.</div>')}
      </div>
      <div class="row between mrsave" style="gap:8px">${r && (coach || r.uid === user.uid) ? '<button class="btn danger ghost" data-act="del">Delete</button>' : '<span></span>'}<button class="btn primary lg" data-act="save">Save review</button></div>
    </div>`;

  const stopMic = () => { if (rec) { rec.stop(); rec = null; } main.querySelectorAll('[data-mic]').forEach(b => { b.classList.remove('on'); b.textContent = '🎤 Talk'; }); };
  main.onclick = async (e) => {
    const st = e.target.closest('.mrstars [data-n]');
    if (st) { const box = st.parentElement, k = box.dataset.k, n = +st.dataset.n; R.ratings[k] = R.ratings[k] === n ? 0 : n; box.outerHTML = stars(k); return; }
    const pk = e.target.closest('[data-pick] [data-v]');
    if (pk) { const box = pk.closest('[data-pick]'), f = box.dataset.pick; R[f] = R[f] === pk.dataset.v ? '' : pk.dataset.v; box.querySelectorAll('[data-v]').forEach(b => b.classList.toggle('on', b.dataset.v === R[f])); return; }
    if (e.target.closest('[data-talk]')) {
      const b = e.target.closest('[data-talk]'), ta = main.querySelector('#mrsay');
      ta.classList.remove('hidden'); main.querySelector('[data-fill]').classList.remove('hidden');
      if (b.classList.contains('on')) { stopMic(); b.classList.remove('on'); b.textContent = '🎤 Talk'; return; }
      const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (!SR) { ta.focus(); return toast('Type it here, or use the mic key on your keyboard', 'info'); }
      stopMic(); const before = ta.value.trim(); const { listen } = await import('./voicecheck.js');
      b.classList.add('on'); b.textContent = '■ Done talking';
      rec = listen({ onText: (t) => { ta.value = (before ? before + ' ' : '') + t; }, onEnd: () => { b.classList.remove('on'); b.textContent = '🎤 Talk'; rec = null; } });
      return;
    }
    if (e.target.closest('[data-fill]')) {
      stopMic(); const fb = e.target.closest('[data-fill]'), text = main.querySelector('#mrsay').value.trim();
      if (!text) return toast('Talk or type about the match first', 'error');
      fb.disabled = true; fb.textContent = '✨ Filling in…';
      let got = null; try { got = await aiFillMatch(text); } catch (err) { got = null; }
      got = { ...parseMatchTalk(text), ...Object.fromEntries(Object.entries(got || {}).filter(([, v]) => typeof v === 'string' && v.trim())) };
      if (got.result && !['W', 'L'].includes(got.result)) delete got.result;
      if (got.method && !METHODS.includes(got.method)) delete got.method;
      ['event', 'opponent', 'oppSchool', 'result', 'method', 'score', 'wentWell', 'workOn'].forEach(k => { if (got[k] && !R[k]) R[k] = String(got[k]).slice(0, 600); });
      if (!R.reflection) R.reflection = text;
      main.querySelectorAll('[data-f]').forEach(i => { if (R[i.dataset.f] && !i.value) i.value = R[i.dataset.f]; });
      ['result', 'method'].forEach(f => main.querySelectorAll(`[data-pick="${f}"] [data-v]`).forEach(x => x.classList.toggle('on', x.dataset.v === R[f])));
      fb.disabled = false; fb.textContent = '✨ Fill in the form';
      toast('Filled in. Check it, then rate yourself below.', 'success');
      main.querySelector('.mrrate')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    const mb = e.target.closest('[data-mic]');
    if (mb) {
      if (mb.classList.contains('on')) return stopMic();
      stopMic();
      const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (!SR) return toast('Talking isn\'t supported in this browser. Use the mic key on your keyboard instead.', 'error');
      const ta = main.querySelector(`textarea[data-f="${mb.dataset.mic}"]`); const before = ta.value.trim();
      const { listen } = await import('./voicecheck.js');
      mb.classList.add('on'); mb.textContent = '■ Stop';
      rec = listen({ onText: (t) => { ta.value = (before ? before + ' ' : '') + t; R[mb.dataset.mic] = ta.value; }, onEnd: (err) => { if (err === 'not-allowed') toast('Allow the microphone to talk your answer', 'error'); mb.classList.remove('on'); mb.textContent = '🎤 Talk'; rec = null; } });
      return;
    }
    const act = e.target.closest('[data-act]')?.dataset.act;
    if (act === 'del') {
      if (!(await confirmBox('Delete this review?', 'This can\'t be undone.', 'Delete'))) return;
      try { await store.del('matchreviews', r.id); toast('Deleted', 'success'); location.hash = '#/matches'; } catch (err) { toast(err.code || err.message, 'error'); }
    }
    if (act === 'save') {
      stopMic();
      main.querySelectorAll('[data-f]').forEach(i => { R[i.dataset.f] = i.value.trim(); });
      if (!R.athleteId) return toast('Pick the wrestler', 'error');
      if (!R.opponent && !R.event) return toast('Add the opponent or the meet', 'error');
      if (R.video && !goodUrl(R.video)) return toast('The video link should start with https://', 'error');
      const data = clean(R);
      data.ratings = Object.fromEntries(Object.entries(R.ratings).filter(([, v]) => v));
      if (!r) data.uid = user.uid;
      data.athleteUid = coach ? (athletes.find(a => a.id === R.athleteId)?.uid || '') : user.uid;
      if (coach && R.coachComment && R.coachComment !== (r?.coachComment || '')) data.coachBy = user.name || 'Coach';
      if (!coach) { data.coachComment = r?.coachComment || ''; data.coachBy = r?.coachBy || ''; }
      e.target.closest('[data-act]').disabled = true;
      try { await store.put('matchreviews', r?.id || null, data); toast('Review saved', 'success'); location.hash = '#/matches'; }
      catch (err) { e.target.closest('[data-act]').disabled = false; toast(err.code === 'permission-denied' ? 'Not allowed yet: ask your coach to connect your login, or the database rules need updating.' : (err.code || err.message), 'error'); }
    }
  };
  main.oninput = (e) => {
    const f = e.target.dataset?.f; if (!f) return; R[f] = e.target.value;
    if (f === 'video') { const a = $('#mrvid'); const ok = goodUrl(e.target.value); a.classList.toggle('hidden', !ok); if (ok) a.href = e.target.value.trim(); }
  };
  window.addEventListener('hashchange', stopMic, { once: true });
}

// Coach: connect a wrestler's login to her name on the roster.
export async function linkLogin(athlete, done) {
  let users = []; try { users = (await store.listUsers()).filter(u => u.role === 'athlete'); } catch (e) {}
  const all = await store.list('athletes').catch(() => []);
  const taken = (uid) => all.find(a => a.uid === uid && a.id !== athlete.id);
  modal({ title: `${athlete.first}'s login`, body: `<div class="stack">
      <div class="small muted">Pick the account ${esc(athlete.first)} signed up with. Then she can review her matches and see her coach's comments.</div>
      ${users.length ? `<select class="input" id="llu"><option value="">Not connected</option>${users.map(u => `<option value="${u.uid}" ${athlete.uid === u.uid ? 'selected' : ''}>${esc(u.name || u.email)} · ${esc(u.email || '')}${taken(u.uid) ? ` (now: ${esc(full(taken(u.uid)))})` : ''}</option>`).join('')}</select>`
        : '<div class="small">No wrestler accounts yet. Have her sign up and pick “Wrestler”, then approve her under Admin.</div>'}</div>`,
    footer: `<button class="btn primary" data-act="save">Save</button>`,
    onAction: async (act, el, w, close) => {
      if (act !== 'save') return;
      const uid = w.querySelector('#llu')?.value || '';
      try {
        const other = uid && taken(uid); if (other) await store.put('athletes', other.id, { ...clean(other), uid: '' });
        await store.put('athletes', athlete.id, { ...clean(athlete), uid }); athlete.uid = uid;
        // Her reviews (including ones a coach entered) follow the login so she can see them.
        for (const rv of (await store.list('matchreviews').catch(() => [])).filter(x => x.athleteId === athlete.id && x.athleteUid !== uid)) await store.put('matchreviews', rv.id, { ...clean(rv), athleteUid: uid });
        close(); toast(uid ? 'Connected' : 'Disconnected', 'success'); done && done();
      } catch (e) { toast(e.code || e.message, 'error'); }
    } });
}

// Admin just approved a wrestler account: connect it to her name on the roster.
export async function connectNewLogin(u, done) {
  const all = (await store.list('athletes').catch(() => [])).filter(a => a.active !== false).sort((a, b) => full(a).localeCompare(full(b)));
  const guess = all.find(a => (u.name || '').toLowerCase().includes((a.first || '').toLowerCase()) && (u.name || '').toLowerCase().includes((a.last || '').toLowerCase()));
  modal({ title: 'Which wrestler is this?', body: `<div class="stack">
      <div class="small muted">${esc(u.name || '')} · ${esc(u.email || '')}<br>Connect her login to her name so she can review her matches.</div>
      <select class="input" id="cnl"><option value="">Not now</option>${all.map(a => `<option value="${a.id}" ${guess?.id === a.id ? 'selected' : ''}>${esc(full(a))}${a.uid ? ' (has a login)' : ''}</option>`).join('')}</select></div>`,
    footer: `<button class="btn primary" data-act="save">Save</button>`,
    onAction: async (act, el, w, close) => {
      if (act !== 'save') return;
      const a = all.find(x => x.id === w.querySelector('#cnl').value);
      try { if (a) { await store.put('athletes', a.id, { ...clean(a), uid: u.uid }); toast(`Connected to ${full(a)}`, 'success'); } close(); done && done(); }
      catch (e) { toast(e.code || e.message, 'error'); }
    } });
}
