import { makeBody, type Body, type Look } from './people';
import { walkY } from './layout';
import { damp, wrapAngle } from './util';
import type { Nav, Pt } from './nav';

/** A person who can follow walk-grid paths. */
export class Agent {
  body: Body;
  path: Pt[] = [];
  gait = 1.35;
  run = false;
  /** Height override while sitting, lying or standing on furniture. */
  fixedY: number | null = null;
  wait = 0;
  gone = false;
  /** Seconds without getting closer to the next waypoint. */
  stuck = 0;
  private near = Infinity;
  jitter = (Math.random() - 0.5) * 1.1;

  constructor(look: Look, x: number, z: number, public nav: Nav) {
    this.body = makeBody(look, x, z);
    this.body.y = walkY(x, z);
    this.gait *= 0.88 + Math.random() * 0.26;
  }
  get x() { return this.body.x; }
  get z() { return this.body.z; }
  get moving() { return this.path.length > 0; }

  goTo(x: number, z: number) {
    const p = this.nav.path(this.x, this.z, x, z);
    this.path = p ?? [];
    if (p) this.fixedY = null;
    return !!p;
  }
  /** Straight walk that ignores the grid, for the last steps onto furniture. */
  slide(x: number, z: number) { this.path = [[x, z]]; }
  face(x: number, z: number) { this.body.ry = Math.atan2(x - this.x, z - this.z); }

  /** Advances along the path; returns true once there is nowhere left to go. */
  step(dt: number) {
    const b = this.body;
    if (this.path.length) {
      const [tx, tz] = this.path[0], dx = tx - b.x, dz = tz - b.z, d = Math.hypot(dx, dz);
      const v = this.gait * (this.run ? 2.9 : 1), mv = v * dt;
      b.speed = v;
      if (d < this.near - 0.02 || d > this.near + 1.5) { this.near = d; this.stuck = Math.max(0, this.stuck - dt * 2); } else this.stuck += dt;
      if (this.path.length > 1 && d < 0.75) this.path.shift();
      else if (d <= mv + 0.05) { b.x = tx; b.z = tz; this.path.shift(); }
      else {
        b.x += (dx / d) * mv;
        b.z += (dz / d) * mv;
        const a = Math.atan2(dx, dz);
        b.ry += wrapAngle(a - b.ry) * Math.min(1, dt * 9);
      }
      b.pose = this.run ? (b.pose === 'panic' ? 'panic' : 'run') : 'walk';
    }
    b.y = damp(b.y, this.fixedY ?? walkY(b.x, b.z), 14, dt);
    return !this.path.length;
  }
}
