// The news window: its own board hung to the right of the welcome menu in the training room (js/game.js, Panel.drawNews). It only
// shows with the menu's first page, and editing it never moves anything on the menu itself.
// Each item shows from `from` until `to` (Toronto time); `full` says who sees it: true only players with the full game, false only
// demo players, absent everyone. `head` is the bold first line, `text` wraps by itself (no need to break it), `imgs` adds a row of
// mission pictures (ids from img/maps/), `btn` a button [label, action] (link:<id> opens LINKS[id], js/game.js openLink). The newest
// goes first; the window fits about four items.
import { RELEASE_AT } from '../core/level.js';

const T = s => Date.parse(s);
// pages a news button opens (outside the game: the headset leaves VR for the browser)
// store: the game's page on the Meta Horizon Store (reviews are left there); on a Quest it opens in the store
export const LINKS = { discord: 'https://discord.gg/y3xWJghpAd', store: 'https://www.meta.com/experiences/1766163904906396/' };
const mapsOut = T(RELEASE_AT.stadium || '2026-12-13T00:00:00-05:00');
const freeEnds = T('2026-12-11T13:00:00-05:00');
const xmas = T('2026-12-25T00:00:00-05:00');
const upgradeEnds = T('2026-12-15T00:00:00-05:00');
export const NEWS = [
  { to: upgradeEnds, head: 'SERVER UPGRADES TODAY', text: "We're upgrading our servers today, so rooms may reset. If you get dropped, just start or rejoin a room." },
  { to: freeEnds, head: 'FREE TO TRY UNTIL FRIDAY', text: 'Every mission is unlocked for everyone until Friday, December 11 at 1 PM EST. Grab your squad and try them all.' },
  { to: mapsOut, head: 'NEW MISSIONS COMING SOON', text: 'Three missions are coming to the full game soon: the stadium, the winery and the bank.', imgs: ['stadium', 'winery', 'bank'] },
  // q318: Christmas 2026: the missions no longer open one by one (STORE.chain), and the cruise ship joins the full game
  { from: xmas, to: T('2027-01-07T00:00:00-05:00'), head: 'MERRY CHRISTMAS: ALL MISSIONS UNLOCKED', text: 'Full game owners can now play every mission, in any order. And as a thank you, a new one is yours: the cruise ship.', imgs: ['cruise'] },
  { from: mapsOut, to: xmas, head: 'OUT NOW: THREE NEW MISSIONS', text: 'The stadium, the winery and the bank are in the full game.', imgs: ['stadium', 'winery', 'bank'] },
  // q265: answers to the first in-game feedback (it reaches us with no name, so the board is where we answer); it carries the
  // Discord button until it ends, then JOIN US ON DISCORD comes back
  { to: T('2027-01-31T00:00:00-05:00'), head: 'YOU ASKED, WE ANSWERED', text: 'Non-lethal: Assault\'s shotgun, over your shoulder. School map and story: noted. Want a reply? Ask on Discord.', btn: ['JOIN THE DISCORD', 'link:discord'] },
  { from: T('2027-01-31T00:00:00-05:00'), head: 'JOIN US ON DISCORD', text: 'Get help, report bugs, suggest features and find a squad.', btn: ['JOIN THE DISCORD', 'link:discord'] },
  { to: T('2027-03-31T00:00:00-04:00'), head: 'PLEASE LEAVE A REVIEW', text: "Even if you're only playing the demo, a review on the Meta store helps more than you'd think. We're a small team with big ambitions, and every review gets read." , btn: ['REVIEW ON THE META STORE', 'link:store'] },
  { from: upgradeEnds, to: T('2027-01-31T00:00:00-05:00'), head: 'COMING THROUGH THE HOLIDAYS', text: 'Better physics, graphics and animations on every map.' },
];

// the items showing now, for this player
export function newsItems(now = Date.now(), full = false) {
  return NEWS.filter(n => !(n.from && now < n.from) && !(n.to && now >= n.to) && !(n.full === true && !full) && !(n.full === false && full));
}
