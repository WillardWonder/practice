// Talk-first: pull the facts out of what she said. AI when it's available, simple rules otherwise.
export function parseMatchTalk(text) {
  const t = ' ' + (text || '').replace(/\s+/g, ' ') + ' ', low = t.toLowerCase(), out = {};
  if (/\b(lost|loss|got pinned|was pinned|fell to|dropped)\b/.test(low)) out.result = 'L';
  else if (/\b(won|win|beat|pinned|majored|teched)\b/.test(low)) out.result = 'W';
  if (/\btech(ed| fall)?\b/.test(low)) out.method = 'Tech fall';
  else if (/\bmajor(ed)?\b/.test(low)) out.method = 'Major';
  else if (/\bforfeit\b/.test(low)) out.method = 'Forfeit';
  else if (/\b(injury|dq|disqualif)/.test(low)) out.method = 'Injury / DQ';
  else if (/\bpin(ned)?\b|\bby fall\b/.test(low)) out.method = 'Pin';
  else if (/\bdecision\b|\b\d{1,2}\s*(-|to)\s*\d{1,2}\b/.test(low)) out.method = 'Decision';
  const sc = low.match(/\b(\d{1,2})\s*(?:-|to)\s*(\d{1,2})\b/); if (sc) out.score = `${sc[1]}-${sc[2]}`;
  const tm = low.match(/\b(\d):(\d{2})\b/); if (tm && out.method === 'Pin') out.score = `${tm[1]}:${tm[2]}`;
  const opp = t.match(/\b(?:beat|against|vs\.?|versus|lost to|wrestled|pinned|fell to)\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)/);
  if (opp) out.opponent = opp[1];
  const sch = t.match(/\bfrom\s+([A-Z][\w.]*(?:\s+[A-Z][\w.]*){0,3})/); if (sch) out.oppSchool = sch[1];
  const ev = t.match(/\bat (?:the )?([A-Z][\w']*(?:\s+[A-Z][\w']*){0,3}\s+(?:Invite|Invitational|Tournament|Duals?|Classic|Open|Meet|Quad|Triangular))/); if (ev) out.event = ev[1];
  return out;
}
