// Team setup: each team (building) picks which parts of the system it uses.
// Stored in settings/team-<building id> (or team-all when there are no buildings).
import { store, can } from './store.js';
import { esc, $, toast } from './ui.js';
import { listTeams } from './teams.js';

export const FEATURES = [
  { group: 'Check-in', items: [
    { key: 'weigh', label: 'Weigh in at check-in', sub: 'Girls are checked in by entering their weight. Off: just tap her name.', def: true },
    { key: 'sizes', label: 'Collect gear sizes at check-in', sub: 'Asked once per girl until her sizes are saved.', def: true, kinds: true },
    { key: 'photo', label: 'Tag girls in the team photo at check-in', sub: 'Each girl taps her face once, for the newspaper caption.', def: false },
    { key: 'goals', label: 'Wrestler daily goal + "how I feel"', sub: 'Optional faces, word of the day and goal after she checks in.', def: false },
    { key: 'quickGoals', label: 'Quick goals: tap, don\'t type', sub: 'Goal built from preset choices: focus word → what → how many → when, using moves from today\'s practice.', def: false },
    { key: 'fuel', label: 'Fuel check', sub: 'Quick taps: fruit, vegetable, protein, whole grain, milk, water since last practice.', def: false },
    { key: 'boys', label: 'Ask who also wrestles on the boys team', sub: 'Yes / No / Not sure at check-in until she answers, plus a Boys team list.', def: true },
    { key: 'tablet', label: 'Tablet self check-in', sub: 'A locked tablet where girls check themselves in.', def: true },
  ] },
  { group: 'Practice', items: [
    { key: 'practiceGoal', label: 'Coach goal for each practice', sub: 'A goal line on Today, in the builder and before Start.', def: false },
    { key: 'teamGoals', label: 'Team goals', sub: 'Season and weekly team goals shown at check-in and on the live screen.', def: false },
  ] },
  { group: 'Team tools', items: [
    { key: 'meets', label: 'Meets', sub: 'Meet list, entries and results.', def: true },
    { key: 'paper', label: 'Team photo & newspaper', sub: 'Photo caption page and the newspaper season profile.', def: false },
  ] },
];
export const SIZE_OPTIONS = [['Singlet', 'Singlet'], ['Gear', 'Top (hoodie / shirt)'], ['Shorts', 'Shorts']];
export const DEFAULTS = Object.fromEntries(FEATURES.flatMap(g => g.items.map(i => [i.key, i.def])).concat([['sizeKinds', SIZE_OPTIONS.map(s => s[0])]]));

const docId = (site) => `team-${site && site !== 'all' ? site : 'all'}`;
let cache = null, loading = null, loadedAt = 0;
export async function loadTeamConfigs(force = false) {
  // Re-check every 2 minutes so a change on one coach's phone reaches the tablet and other phones.
  if (cache && !force && Date.now() - loadedAt < 120000) return cache;
  if (loading && !force) return loading;
  loading = store.list('settings').then(all => { cache = {}; loadedAt = Date.now(); all.filter(d => d.id?.startsWith('team-')).forEach(d => { cache[d.id] = d; }); return cache; })
    .catch(() => { cache = cache || {}; return cache; }).finally(() => { loading = null; });
  return loading;
}
// Settings for a building (falls back to the program-wide setup, then defaults). Sync: call loadTeamConfigs() first.
export function teamCfg(site) {
  if (!site || site === 'all') site = store.user?.prefs?.site; // "All buildings" / no building: use my own team's setup
  const d = cache?.[docId(site)] || cache?.[docId('all')];
  const c = { ...DEFAULTS, ...(d || {}), saved: !!d };
  c.goalsOn = !!(c.goals || c.quickGoals); // quick goals are still goals: history, profile and check-in show them
  return c;
}
export const myTeamCfg = (user) => teamCfg(user?.prefs?.site);
export const isSetUp = (user) => !!cache?.[docId(user?.prefs?.site)] || !!cache?.[docId('all')];

export async function saveTeamCfg(site, cfg) {
  const data = { teamName: cfg.teamName || '', site: site || 'all' };
  FEATURES.forEach(g => g.items.forEach(i => { data[i.key] = !!cfg[i.key]; }));
  data.sizeKinds = (cfg.sizeKinds || []).filter(k => SIZE_OPTIONS.some(s => s[0] === k));
  await store.put('settings', docId(site), data);
  await loadTeamConfigs(true);
}

// ---- Setup page ------------------------------------------------------
export async function viewTeamSetup(main, user) {
  if (!can(user, 'edit')) { location.hash = '#/'; return; }
  main.innerHTML = '<div class="muted">Loading…</div>';
  const [all] = await Promise.all([listTeams().catch(() => []), loadTeamConfigs(true)]);
  const sites = all.length > 1 ? all : [];
  let site = sites.some(s => s.id === user.prefs?.site) ? user.prefs.site : (sites.length ? sites[0].id : 'all');
  const draw = () => {
    const c = teamCfg(site), exact = !!cache?.[docId(site)];
    main.innerHTML = `<div class="page-head"><div><h1>Team setup</h1><div class="small muted">Pick what your team uses. You can change it any time.</div></div></div>
      ${sites.length ? `<label class="field" style="margin-bottom:12px"><span class="tiny">Team</span><select class="input" id="tsSite">${sites.map(s => `<option value="${s.id}" ${s.id === site ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select></label>` : ''}
      ${!exact && sites.length ? `<div class="small" style="color:#fde68a;margin:-4px 0 12px">This team hasn't been set up yet. These are the starting choices.</div>` : ''}
      <label class="field" style="margin-bottom:14px"><span class="tiny">Team name (optional)</span><input class="input" id="tsName" value="${esc(c.teamName || '')}" placeholder="e.g. Merrill MS Girls"></label>
      ${FEATURES.map(g => `<div class="section-title">${g.group}</div><div class="stack">${g.items.map(i => `
        <label class="tsopt ${c[i.key] ? 'on' : ''}"><input type="checkbox" data-k="${i.key}" ${c[i.key] ? 'checked' : ''}><span class="grow"><b>${i.label}</b><small>${i.sub}</small>
          ${i.kinds ? `<span class="tskinds">${SIZE_OPTIONS.map(([k, l]) => `<label><input type="checkbox" data-kind="${k}" ${(c.sizeKinds || []).includes(k) ? 'checked' : ''}> ${l}</label>`).join('')}</span>` : ''}</span></label>`).join('')}</div>`).join('')}
      <button class="btn go xl" id="tsSave" style="width:100%;margin-top:18px">✓ Save team setup</button>`;
    $('#tsSite') && ($('#tsSite').onchange = (e) => { site = e.target.value; draw(); });
    main.querySelectorAll('.tsopt > input').forEach(cb => cb.onchange = () => cb.closest('.tsopt').classList.toggle('on', cb.checked));
    $('#tsSave').onclick = async () => {
      const cfg = { teamName: $('#tsName').value.trim(), sizeKinds: [...main.querySelectorAll('[data-kind]:checked')].map(x => x.dataset.kind) };
      main.querySelectorAll('[data-k]').forEach(cb => { cfg[cb.dataset.k] = cb.checked; });
      if (cfg.sizes && !cfg.sizeKinds.length) cfg.sizes = false;
      try { await saveTeamCfg(site, cfg); toast('Team setup saved', 'success'); location.hash = '#/'; }
      catch (e) { toast('Not saved: ' + (e.code || e.message), 'error'); }
    };
  };
  draw();
}
