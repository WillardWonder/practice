// Teams: separate from buildings. A wrestler can be on several teams (e.g. MS Girls and MS Combined).
//
// No data moves: every building automatically counts as a team (team id = building id), and with no
// buildings there is one "main" team. A wrestler with no `teams` list is on her building's team
// (or "main"), exactly as before. Real teams live in the `teams` collection:
//   { name, site (building id or ''), gender: 'girls' | 'boys' | 'mixed' }
// A teams doc whose id is a building id renames / retypes that building's team.
import { store } from './store.js';
import { TEAM_NAME } from './config.js';

export const MAIN = 'main';
export const GENDERS = [['girls', 'Girls'], ['boys', 'Boys'], ['mixed', 'Boys & girls']];

let cache = null, at = 0, loading = null, gen = 0;
export function clearTeams() { cache = null; loading = null; gen++; }
export async function listTeams(force = false) {
  if (cache && !force && Date.now() - at < 60000) return cache;
  if (loading && !force) return loading;
  const my = ++gen;
  const p = loading = (async () => {
    const [sites, docs] = await Promise.all([store.listSites().catch(() => []), store.list('teams').catch(() => [])]);
    const byId = Object.fromEntries(docs.map(d => [d.id, d]));
    const auto = sites.length ? sites.map(s => ({ id: s.id, name: s.name, site: s.id, gender: 'girls', auto: true }))
      : [{ id: MAIN, name: TEAM_NAME, site: '', gender: 'girls', auto: true }];
    const teams = auto.map(t => ({ ...t, ...(byId[t.id] ? { name: byId[t.id].name || t.name, gender: byId[t.id].gender || t.gender } : {}) }))
      .concat(docs.filter(d => !auto.some(t => t.id === d.id) && !d.deleted).map(d => ({ id: d.id, name: d.name, site: d.site || '', gender: d.gender || 'mixed', auto: false })));
    if (my === gen) { cache = teams; at = Date.now(); }
    return teams;
  })().finally(() => { if (loading === p) loading = null; });
  return p;
}
export const teamById = (teams, id) => (teams || cache || []).find(t => t.id === id) || null;

// The team(s) a wrestler is on. No list = her building's team (or main), like before teams existed.
export const homeTeamOf = (a) => a.site || MAIN;
const homeless = (a) => !(Array.isArray(a.teams) && a.teams.length) && !a.site;
export const teamsOf = (a) => (Array.isArray(a.teams) && a.teams.length ? a.teams : [homeTeamOf(a)]);
export function inTeam(a, teamId) {
  if (!teamId || teamId === 'all') return true;
  if (homeless(a)) { const t = (cache || []).find(x => x.id === teamId); return !t || t.auto; } // old entries with no building show on every building's team, like before
  const ts = teamsOf(a); if (ts.includes(teamId)) return true;
  // Added to the one team before buildings existed: now she's on every building's team.
  if (ts.includes(MAIN) && cache && !cache.some(t => t.id === MAIN)) return !!cache.find(t => t.id === teamId)?.auto;
  return false;
}
// Add / remove a team. The first time, her automatic team is written down so she stays on it.
export function withTeam(a, teamId, on = true) {
  const now = new Set(homeless(a) ? (cache || []).filter(t => t.auto).map(t => t.id).concat(cache ? [] : [MAIN]) : teamsOf(a)); on ? now.add(teamId) : now.delete(teamId);
  return [...now];
}

// Wording for a team: girls / boys / mixed.
export function words(team) {
  const g = team?.gender || 'girls';
  return g === 'boys' ? { one: 'boy', her: 'his', she: 'he', New: 'New boy' }
    : g === 'mixed' ? { one: 'wrestler', her: 'their', she: 'they', New: 'New wrestler' }
    : { one: 'girl', her: 'her', she: 'she', New: 'New girl' };
}
// Is this wrestler a girl? (unknown = follow her team's type)
export const isGirl = (a, team) => a.gender ? a.gender === 'F' : (team?.gender || 'girls') !== 'boys';
export const genderFor = (team) => team?.gender === 'boys' ? 'M' : team?.gender === 'girls' ? 'F' : '';

const changed = () => { if (typeof window !== 'undefined') window.dispatchEvent(new Event('teams-changed')); };
export async function saveTeam(id, data) {
  const clean = { name: (data.name || '').trim(), site: data.site || '', gender: data.gender || 'mixed' };
  const newId = await store.put('teams', id || null, clean); clearTeams(); changed(); return newId;
}
export async function deleteTeam(id) { await store.del('teams', id); clearTeams(); changed(); }
// Fields for a wrestler added while working in a team: she joins that team (and its building).
export function memberFields(teams, teamId) {
  const t = teamById(teams, teamId); if (!t) return { site: '' };
  const out = t.auto ? { site: t.site || '' } : { site: t.site || '', teams: [t.id] };
  const g = genderFor(t); if (g) out.gender = g;
  return out;
}
