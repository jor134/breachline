// Room host: wraps the simulation behind a message protocol. Runs in the Durable Object, or in the browser for solo practice.
import { Sim, MAP_IDS } from './sim.js';
export const TICK = 1 / 15;
// what nobody can do while the squad waits for everyone to load the map
const HOLD = new Set(['shot', 'shout', 'cuff', 'heal', 'medheal', 'hack', 'laptop', 'smash', 'throw', 'disarm', 'breaker', 'revive', 'door', 'pick', 'kick', 'cut', 'snip', 'hold', 'lockdoor', 'trapdoor', 'order']);
export class RoomHost {
  constructor(send) { this.send = send; this.sim = new Sim('training'); }   // send(idOrNull, object)
  get count() { let n = 0; for (const p of this.sim.players.values()) if (!p.bot) n++; return n; }   // humans: bots give their place up
  join(id, name) {
    if (!this.sim.canJoin()) { this.send(id, { t: 'full' }); return false; }   // four a side
    const p = this.sim.addPlayer(id, name);
    this.send(id, { t: 'welcome', id, slot: p.slot, init: this.sim.init(), n: this.count, ph: this.sim.phase });
    return true;
  }
  leave(id) { this.sim.removePlayer(id); if (!this.count) this.sim.reset(1); }
  message(id, m) {
    if (!m || typeof m !== 'object') return; const s = this.sim;
    if (s.wait > 0 && HOLD.has(m.t)) return;
    switch (m.t) {
      case 'pose': s.pose(id, m); break;
      case 'loaded': s.loaded(id); break;
      case 'shot': s.shot(id, m); break;
      case 'shout': s.shout(id); break;
      case 'cuff': s.cuff(id, m.n); break;
      case 'heal': s.heal(id); break;
      case 'role': s.setRole(id, m.r); break;
      case 'medheal': s.medheal(id, m.p); break;
      case 'hack': s.hack(id, m.b); break;
      case 'laptop': s.laptop(id); break;
      case 'smash': s.smash(id, m.d); break;
      case 'end': s.endMission(id, 'radio'); break;
      case 'throw': s.throw(id, m); break;
      case 'disarm': s.disarm(id, m.d); break;
      case 'breaker': s.breaker(id); break;
      case 'revive': s.revive(id, m.p); break;
      case 'drag': s.drag(id, m); break;
      case 'door': s.door(id, m.d); break;
      case 'pick': s.pick(id, m.d); break;
      case 'kick': s.kick(id, m.d); break;
      case 'butt': s.butt(id, m.n); break;
      case 'cut': s.cut(id, m.b, m.w); break;
      case 'snip': s.snip(id, m.d); break;
      case 'choose': s.choose(m); break;
      case 'team': s.setTeam(id, m.team); break;
      case 'hold': s.hold(id, m.n); break;
      case 'release': s.release(id); break;
      case 'lockdoor': s.lockdoor(id, m.d); break;
      case 'trapdoor': s.trapdoor(id, m.d); break;
      case 'order': s.order(id, m); break;
      case 'map': if ((s.phase !== 'active' || s.M.training) && MAP_IDS.includes(m.m) && m.m !== s.mapId) { s.setMap(m.m); s.reset(s.seed); this.send(null, { t: 'init', init: s.init() }); } break;   // lobby only: everyone loads the same map
      case 'restart':
      case 'start': if (m.t === 'restart' || s.phase !== 'active' || s.M.training) { s.start((Date.now() ^ (Math.random() * 1e9)) >>> 0, false, m.wx, MAP_IDS.includes(m.map) ? m.map : s.M.training ? s.nextMap : s.mapId, m.tod); this.send(null, { t: 'init', init: s.init() }); } break;
    }
  }
  tick(dt = TICK) { this.sim.tick(dt); this.send(null, this.sim.snapshot()); }
}
