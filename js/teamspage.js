// Teams: each coach's own team (girls, boys) plus shared teams like an all-middle-school team.
// A wrestler can be on more than one team; one check-in counts for every team she's on.
import { esc, $, toast, modal, confirmBox } from './ui.js';
import { store, can } from './store.js';
import { listTeams, saveTeam, deleteTeam, inTeam, withTeam, teamsOf, isGirl, GENDERS, clearTeams } from './teams.js';

const KIND = Object.fromEntries(GENDERS);
const full = (a) => `${a.first} ${a.last}`.trim();
const clean = (a) => { const { id, updatedAt, by, ...rest } = a; return rest; };

export async function viewTeams(main, user) {
  main.innerHTML = '<div class="muted">Loading…</div>';
  clearTeams();
  const [teams, athletes, sites] = await Promise.all([listTeams(true).catch(() => []), store.list('athletes').catch(() => []), store.listSites().catch(() => [])]);
  const active = athletes.filter(a => a.active !== false).sort((a, b) => full(a).localeCompare(full(b)));
  const count = (t) => active.filter(a => inTeam(a, t.id)).length;
  const bName = (id) => sites.find(s => s.id === id)?.name || '';

  main.innerHTML = `<div class="page-head"><div><h1>Teams</h1><div class="muted small">Each team has its own check-in, practices and setup. A wrestler can be on more than one team, and one check-in counts for all of them.</div></div>
      <button class="btn primary" data-act="new">＋ New team</button></div>
    <div class="stack">${teams.map(t => `<div class="card teamcard">
        <div class="row between" style="gap:10px;flex-wrap:wrap"><div class="grow" style="min-width:180px"><div style="font-weight:900;font-size:17px">${esc(t.name)}</div>
          <div class="small muted">${KIND[t.gender] || 'Girls'}${t.site && bName(t.site) && bName(t.site) !== t.name ? ' · ' + esc(bName(t.site)) : ''} · ${count(t)} wrestler${count(t) === 1 ? '' : 's'}${user.prefs?.site === t.id ? ' · <b style="color:var(--gold)">your team</b>' : ''}</div></div>
          <div class="row" style="gap:6px;flex-wrap:wrap">
            <button class="btn sm" data-act="add" data-id="${t.id}">＋ Add wrestlers</button>
            <button class="btn sm ghost" data-act="edit" data-id="${t.id}">Edit</button>
            ${user.prefs?.site !== t.id ? `<button class="btn sm ghost" data-act="mine" data-id="${t.id}">Make it mine</button>` : ''}
          </div></div></div>`).join('')}</div>
    <div class="small muted" style="margin-top:14px">Tip: for a combined middle school team, make a new “Boys &amp; girls” team, then use <b>＋ Add wrestlers</b> to pull in kids from the girls and boys teams. They stay on their own teams too.</div>`;

  main.onclick = async (e) => {
    const b = e.target.closest('[data-act]'); if (!b) return;
    const t = teams.find(x => x.id === b.dataset.id);
    if (b.dataset.act === 'new' || b.dataset.act === 'edit') return editTeam(t, sites, user, () => viewTeams(main, user), active);
    if (b.dataset.act === 'mine') { await store.setMyPrefs({ site: t.id }); toast(`${t.name} is now your team`, 'success'); return viewTeams(main, user); }
    if (b.dataset.act === 'add') return addWrestlers(t, teams, active, () => viewTeams(main, user));
  };
}

function editTeam(t, sites, user, done, active = []) {
  const isNew = !t;
  modal({ title: isNew ? 'New team' : 'Edit team', body: `<div class="stack">
      <label class="field"><span class="tiny">Name</span><input class="input" id="tmn" value="${esc(t?.name || '')}" placeholder="e.g. Merrill Middle School Wrestling"></label>
      <label class="field"><span class="tiny">Who's on it</span><select class="input" id="tmg">${GENDERS.map(([k, l]) => `<option value="${k}" ${(t?.gender || (isNew ? 'boys' : 'girls')) === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      ${sites.length > 1 ? `<label class="field"><span class="tiny">Building (optional)</span><select class="input" id="tms"><option value="">Any / more than one</option>${sites.map(s => `<option value="${s.id}" ${t?.site === s.id ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select></label>` : ''}
      ${isNew ? `<label class="row" style="gap:8px;font-weight:700"><input type="checkbox" id="tmmine" ${user.prefs?.site ? '' : 'checked'}> This is the team I coach</label>` : ''}
    </div>`,
    footer: `${!isNew && !t.auto && can(user, 'admin') ? '<button class="btn danger ghost" data-act="del">Delete team</button>' : ''}<button class="btn primary" data-act="save">Save</button>`,
    onAction: async (act, el, w, close) => {
      if (act === 'del') {
        if (!(await confirmBox('Delete this team?', 'Wrestlers stay on their other teams. Nobody is deleted.', 'Delete'))) return;
        try {
          // Take the team off its wrestlers first so nobody is left on a team that no longer exists.
          for (const a of active.filter(a => Array.isArray(a.teams) && a.teams.includes(t.id))) await store.put('athletes', a.id, { ...clean(a), teams: a.teams.filter(x => x !== t.id) });
          await deleteTeam(t.id); close(); toast('Team deleted', 'success'); done(); } catch (e) { toast(e.code || e.message, 'error'); }
        return;
      }
      if (act !== 'save') return;
      const name = w.querySelector('#tmn').value.trim(); if (!name) return toast('Give the team a name', 'error');
      const gender = w.querySelector('#tmg').value, site = w.querySelector('#tms')?.value ?? (t?.site || '');
      el.disabled = true;
      try {
        const id = await saveTeam(t?.id || null, { name, gender, site: t?.auto ? t.site : site });
        if (isNew && w.querySelector('#tmmine')?.checked) await store.setMyPrefs({ site: id });
        close(); toast('Saved', 'success'); done();
      } catch (e) { el.disabled = false; toast(e.code === 'permission-denied' ? 'Not allowed yet: the database rules need updating (see Admin).' : (e.code || e.message), 'error'); }
    } });
}

function addWrestlers(team, teams, active, done) {
  const others = teams.filter(x => x.id !== team.id);
  let from = others[0]?.id || 'all';
  const pool = () => active.filter(a => from === 'all' || inTeam(a, from));
  const on = new Set(active.filter(a => inTeam(a, team.id)).map(a => a.id));
  const start = new Set(on);
  const draw = (w) => {
    const L = pool();
    w.querySelector('#awl').innerHTML = L.map(a => `<label class="awr"><input type="checkbox" data-id="${a.id}" ${on.has(a.id) ? 'checked' : ''}><span class="grow">${esc(full(a))}</span><span class="tiny muted">${a.grade ? 'Gr ' + esc(a.grade) : ''}${a.boysTeam === 'yes' ? ' · 🤼' : ''}</span></label>`).join('') || '<div class="small muted">No wrestlers there.</div>';
    w.querySelector('#awn').textContent = `${on.size} on ${team.name}`;
  };
  const m = modal({ title: `Add wrestlers to ${team.name}`, wide: true, body: `<div class="stack">
      <div class="row" style="gap:8px;flex-wrap:wrap;align-items:end">
        <label class="field"><span class="tiny">From</span><select class="input" id="awf" style="width:auto">${others.map(x => `<option value="${x.id}">${esc(x.name)}</option>`).join('')}<option value="all">Everyone</option></select></label>
        <button class="btn sm" data-act="all">All of these</button>
        <button class="btn sm" data-act="boysyes">Girls who said yes to boys</button>
        <button class="btn sm" data-act="boys">Boys</button>
        <button class="btn sm ghost" data-act="none">Clear these</button>
      </div>
      <div class="small muted" id="awn"></div>
      <div id="awl" class="awl"></div></div>`,
    footer: `<button class="btn primary" data-act="save">Save</button>`,
    onAction: async (act, el, w, close) => {
      const L = pool();
      if (act === 'all') L.forEach(a => on.add(a.id));
      if (act === 'none') L.forEach(a => on.delete(a.id));
      if (act === 'boysyes') L.filter(a => isGirl(a) && a.boysTeam === 'yes').forEach(a => on.add(a.id));
      if (act === 'boys') L.filter(a => !isGirl(a, teams.find(t => t.id === teamsOf(a)[0]))).forEach(a => on.add(a.id));
      if (act !== 'save') return draw(w);
      const changed = active.filter(a => on.has(a.id) !== start.has(a.id));
      if (!changed.length) { close(); return; }
      el.disabled = true;
      try {
        for (const a of changed) { const teamsNow = withTeam(a, team.id, on.has(a.id)); await store.put('athletes', a.id, { ...clean(a), teams: teamsNow }); a.teams = teamsNow; }
        close(); toast(`Saved ${changed.length} change${changed.length === 1 ? '' : 's'}`, 'success'); done();
      } catch (e) { el.disabled = false; toast(e.code || e.message, 'error'); }
    } });
  const w = m.el || document.querySelector('.overlay:last-of-type');
  w.querySelector('#awf').value = from;
  w.querySelector('#awf').onchange = (e) => { from = e.target.value; draw(w); };
  w.querySelector('#awl').onchange = (e) => { const c = e.target.closest('[data-id]'); if (!c) return; c.checked ? on.add(c.dataset.id) : on.delete(c.dataset.id); w.querySelector('#awn').textContent = `${on.size} on ${team.name}`; };
  draw(w);
}
