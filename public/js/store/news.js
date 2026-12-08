// The news bulletin on the training room's welcome menu (js/game.js, the lobby board's first page). Each item shows from `from`
// until `to` (Toronto time); `full` says who sees it: true only players with the full game, false only demo players, absent everyone.
// Edit the text here. Keep each line under about 60 characters, so it fits the board; the newest goes first.
import { RELEASE_AT } from '../core/level.js';

const T = s => Date.parse(s);
const mapsOut = T(RELEASE_AT.stadium || '2026-12-13T00:00:00-05:00');
export const NEWS = [
  { to: mapsOut, text: 'NEW MISSIONS 13 DEC: Stadium (London), Winery (Mendoza)', more: 'and Bank (New York) join the full game.' },
  { from: mapsOut, to: T('2027-01-31T00:00:00-05:00'), text: 'OUT NOW: three new missions in the full game:', more: 'Stadium (London), Winery (Mendoza), Bank (New York).' },
  { full: false, to: T('2026-12-14T00:00:00-05:00'), text: 'HOLIDAY SALE: the full game 50% off, 14 Dec to 4 Jan.' },
  { full: false, from: T('2026-12-14T00:00:00-05:00'), to: T('2027-01-05T00:00:00-05:00'), text: 'HOLIDAY SALE NOW: the full game 50% off until 4 Jan.' },
  { to: T('2027-01-31T00:00:00-05:00'), text: 'Through the holidays: physics and graphics upgrades', more: 'on every map, with real recorded movement for everyone.' },
];

// the lines for the board: a heading, then each item showing now (at most four lines in all, so the board keeps its room)
export function newsLines(now = Date.now(), full = false) {
  const out = [];
  for (const n of NEWS) {
    if (n.from && now < n.from) continue; if (n.to && now >= n.to) continue; if (n.full === true && !full) continue; if (n.full === false && full) continue;
    out.push('  ' + n.text); if (n.more) out.push('    ' + n.more);
  }
  return out.length ? ['NEWS', ...out.slice(0, 5)] : [];
}
