import { Sailboat } from 'lucide';
import * as THREE from 'three';
import './sea.css';
import * as B from '../boats';
import { DEFAULT_BOAT, type BoatSpec } from '../crime';
import type { Feature } from '../feature';
import type { Game } from '../game';
import type { Mats } from '../materials';
import { money } from '../util';
import { speedboat } from '../vehicles';

interface Entry { id: string; name: string; note: string; cost: number; spec: BoatSpec; make: (m: Mats) => THREE.Group }
const FLEET: Entry[] = [
  { id: 'runabout', name: 'Runabout', note: 'The boat you started with. Decent at everything.', cost: 0, spec: DEFAULT_BOAT, make: (m) => speedboat(m) },
  { id: 'rib', name: 'Sandpiper RIB', note: 'Light inflatable that turns on the spot.', cost: 5000, spec: { speed: 17, accel: 13, turn: 1.45, hold: 4, len: 6.6, beam: 1.9, seat: [0, 0.75, -0.85], stealth: 1 }, make: B.rib },
  { id: 'hauler', name: 'Mule launch', note: 'Slow working boat with a deep hold.', cost: 9500, spec: { speed: 13.5, accel: 7.4, turn: 0.8, hold: 11, len: 11, beam: 2.8, seat: [0, 1.05, 1.7], stealth: 1 }, make: B.hauler },
  { id: 'racer', name: 'Hammerhead', note: 'Offshore racer. Fastest on the coast, wide turns.', cost: 15000, spec: { speed: 23, accel: 15.5, turn: 0.86, hold: 5, len: 11.6, beam: 2.1, seat: [0.45, 0.35, -0.8], stealth: 1 }, make: B.racer },
  { id: 'stealth', name: 'Night Heron', note: 'Matt black and low. It can sit in the searchlight about three times as long before the Coast Guard reacts.', cost: 22000, spec: { speed: 19.5, accel: 13, turn: 1.1, hold: 6, len: 9.6, beam: 2.2, seat: [0, -0.75, -0.2], stealth: 3 }, make: B.stealth },
];

/** Photographs a boat for its card, reusing the game renderer once per model at boot. */
function shoot(g: Game, m: THREE.Group) {
  const r = g.env.renderer, s = new THREE.Scene(), cam = new THREE.OrthographicCamera(-7.6, 7.6, 2.55, -2.55, 1, 100), sun = new THREE.DirectionalLight(0xfff0d8, 3.4);
  s.background = new THREE.Color(0x24313b);
  s.environment = g.env.scene.environment;
  s.environmentIntensity = 0.6;
  sun.position.set(-3, 9, 7);
  s.add(sun, new THREE.HemisphereLight(0xcfe2f6, 0x6a7a84, 1.1), m);
  m.rotation.y = 0.6;
  cam.position.set(-26, 20, 12);
  cam.lookAt(0, 0.9, 0);
  r.setPixelRatio(1);
  r.setSize(456, 153, false);
  r.render(s, cam);
  const url = r.domElement.toDataURL('image/png');
  s.remove(m);
  m.rotation.y = 0;
  return url;
}

export function fleet(g: Game): Feature {
  let owned = ['runabout'], active = 'runabout';
  const thumbs = new Map<string, string>(), models = new Map<string, THREE.Group>([['runabout', g.crime.boat.m]]);
  for (const e of FLEET) {
    const m = e.make(g.mats);
    thumbs.set(e.id, shoot(g, m));
    if (e.id === 'runabout') m.traverse((o) => (o as THREE.Mesh).geometry?.dispose()); else models.set(e.id, m);
  }
  const use = (id: string) => { active = id; g.crime.setBoat(models.get(id)!, FLEET.find((e) => e.id === id)!.spec); g.hooks.changed(); };
  const bar = (v: number) => `<i style="--v:${Math.round(v * 100)}%"></i>`;
  return {
    id: 'fleet',
    save: () => ({ owned, active }),
    load(d) { owned = d.owned.filter((id: string) => models.has(id)); use(owned.includes(d.active) ? d.active : 'runabout'); },
    panel: {
      title: 'Boats',
      icon: Sailboat,
      html: () => FLEET.map((e) => {
        const has = owned.includes(e.id), on = active === e.id;
        return `<div class="opt${on ? ' on' : ''}"><img src="${thumbs.get(e.id)}" alt=""><header><b>${e.name}</b>${on ? '<em>In use</em>' : has ? '<em>Owned</em>' : ''}</header><p>${e.note}</p>
          <div class="bars"><span>Speed</span>${bar(e.spec.speed / 23)}<span>Handling</span>${bar(e.spec.turn / 1.45)}<span>Throttle</span>${bar(e.spec.accel / 15.5)}<span>Hold: ${e.spec.hold}</span>${bar(e.spec.hold / 11)}</div>
          ${on ? '' : has ? `<button data-act="f:fleet:${e.id}">Use this boat</button>` : `<button class="go" data-act="f:fleet:${e.id}" data-d="${e.cost}">Buy for ${money(e.cost)} dirty</button>`}</div>`;
      }).join(''),
      act(id) {
        const e = FLEET.find((q) => q.id === id);
        if (!e) return;
        if (g.crime.piloting) return void g.hooks.toast('Dock your boat before switching.', 'warn');
        if (!owned.includes(id)) {
          if (!g.spend(0, e.cost)) return;
          owned.push(id);
          g.sfx.play('fanfare');
          g.hooks.toast(`${e.name} is yours. It is waiting at the boathouse.`, 'good');
        }
        use(id);
      },
    },
  };
}
