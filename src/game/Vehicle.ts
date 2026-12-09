import * as THREE from 'three';

export interface Obstacle {
  // Axis-aligned bounding box in world space, built from world geometry.
  min: THREE.Vector3;
  max: THREE.Vector3;
}

const ACCEL = 15; // m/s^2 forward
const BRAKE = 26;
const REVERSE_ACCEL = 7;
const MAX_SPEED = 34; // ~122 km/h
const MAX_REVERSE = 8;
const DRAG = 0.012; // quadratic coefficient (terminal speed ~122 km/h under full throttle)
const ROLL = 0.9; // constant rolling resistance
const OFFROAD_DRAG = 2.0; // extra resistance off the pavement
const STEER_RATE = 1.65; // steering input range; actual yaw rate is speed-limited
const GRIP = 6.5; // how quickly velocity aligns to facing

export type DriveGear = 'R' | 'P' | 'N' | 'D' | 'C';

// Collision capsule: two circles along the RV's length, so the box follows heading
const COLLISION_RADIUS = 2.05;
const CIRCLE_OFFSET = 4.35; // two broad contact zones cover nearly the full coach length

// Road samples cached per curve for the off-road check
const roadCache = new WeakMap<THREE.CatmullRomCurve3, THREE.Vector3[]>();
function roadSamples(curve: THREE.CatmullRomCurve3): THREE.Vector3[] {
  let s = roadCache.get(curve);
  if (!s) {
    s = [];
    for (let i = 0; i <= 400; i++) s.push(curve.getPointAt(i / 400));
    roadCache.set(curve, s);
  }
  return s;
}

/** Arcade RV physics: acceleration, braking, steering, drag, collision response. */
export class Vehicle {
  position = new THREE.Vector3(0, 0, 0);
  heading = 0; // yaw, radians; forward is (sin h, 0, cos h) — the model's cab points +z
  velocity = new THREE.Vector3(); // horizontal
  steerAngle = 0;
  private bumpCooldown = 0;
  onImpact: ((strength: number) => void) | null = null;

  update(
    dt: number,
    throttle: number,
    brake: number,
    steerInput: number,
    handbrake: boolean,
    gear: DriveGear,
    obstacles: Obstacle[],
    roadHalfWidth: number,
    roadCurve: THREE.CatmullRomCurve3
  ) {
    const forward = new THREE.Vector3(Math.sin(this.heading), 0, Math.cos(this.heading));
    const right = new THREE.Vector3(forward.z, 0, -forward.x);

    // Off-road check against a cached arc-length sampling of the road.
    // The centerline check is paired with a wider body collision capsule below.
    let bestDist = Infinity;
    let nearestRoadT = 0;
    const samples = roadSamples(roadCurve);
    for (let i = 0; i < samples.length; i++) {
      const d = samples[i].distanceToSquared(this.position);
      if (d < bestDist) { bestDist = d; nearestRoadT = i / (samples.length - 1); }
    }
    const offRoad = Math.sqrt(bestDist) > roadHalfWidth;
    const roadTangent = roadCurve.getTangentAt(nearestRoadT);
    // Park holds the RV completely still, including on steep grades.
    if (gear === 'P') {
      this.velocity.set(0, 0, 0);
      this.steerAngle += (0 - this.steerAngle) * Math.min(7 * dt, 1);
      return;
    }

    // Gravity only affects an RV that is already rolling, preventing unwanted
    // movement from a complete stop on a hill.
    const currentForwardSpeed = this.velocity.dot(forward);
    if (Math.abs(currentForwardSpeed) > 0.35) {
      const gradeGravity = -9.81 * roadTangent.y;
      this.velocity.addScaledVector(forward, gradeGravity * dt);
    }

    // Gear-specific drivetrain: reverse, neutral, hill-climb, handling and fast.
    const fwdSpeed = this.velocity.dot(forward);
    const settings = {
      R: { acceleration: REVERSE_ACCEL, maxSpeed: MAX_REVERSE, grip: GRIP, steering: STEER_RATE },
      P: { acceleration: 0, maxSpeed: 0, grip: GRIP, steering: STEER_RATE },
      N: { acceleration: 0, maxSpeed: Infinity, grip: GRIP, steering: STEER_RATE },
      D: { acceleration: ACCEL, maxSpeed: MAX_SPEED, grip: 7.2, steering: STEER_RATE },
      C: { acceleration: 11.5, maxSpeed: 28, grip: 8.2, steering: 1.35 },
    }[gear];
    let accel = 0;
    if (gear === 'R' && throttle > 0) accel -= settings.acceleration * throttle;
    else if ((gear === 'D' || gear === 'C') && throttle > 0) accel += settings.acceleration * throttle;
    if (brake > 0 && Math.abs(fwdSpeed) > 0.35) {
      accel -= Math.sign(fwdSpeed) * BRAKE * brake;
    }
    this.velocity.addScaledVector(forward, accel * dt);

    // Resistance (quadratic drag + rolling + off-road), applied along velocity
    const sp = this.velocity.length();
    if (sp > 0.0001) {
      const decel = DRAG * sp * sp + ROLL + (offRoad ? OFFROAD_DRAG * sp * 0.4 : 0);
      this.velocity.addScaledVector(this.velocity, -Math.min((decel * dt) / sp, 0.95));
    }

    // Clamp speeds
    const fwd = this.velocity.dot(forward);
    const maxForward = gear === 'N' ? MAX_SPEED : settings.maxSpeed;
    const maxReverse = gear === 'R' ? MAX_REVERSE : 0;
    if (fwd > maxForward) this.velocity.addScaledVector(forward, maxForward - fwd);
    if (fwd < -maxReverse) this.velocity.addScaledVector(forward, -maxReverse - fwd);

    // Handbrake: strong decel + reduced grip
    if (handbrake) this.velocity.multiplyScalar(1 - Math.min(3.5 * dt, 0.95));

    // Steering: speed-sensitive
    const speedFactor = 1 / (1 + sp * 0.075);
    const targetSteer = steerInput * settings.steering * speedFactor;
    this.steerAngle += (targetSteer - this.steerAngle) * Math.min(7 * dt, 1);

    // Keep yaw changes gradual: steering is strongest at road speed, but never
    // snaps the RV around from a quick key tap at low speed.
    if (sp > 0.8) {
      const speedSteer = Math.min(sp / 10, 1);
      const turnRate = this.steerAngle * (0.12 + speedSteer * 0.48);
      this.heading += turnRate * (fwd >= 0 ? 1 : -1) * dt;
    }

    // Grip: use a fresh basis after turning so lateral velocity is measured
    // against the RV's current heading, not the heading from the prior frame.
    const newForward = new THREE.Vector3(Math.sin(this.heading), 0, Math.cos(this.heading));
    const newRight = new THREE.Vector3(newForward.z, 0, -newForward.x);
    const grip = handbrake ? settings.grip * 0.25 : settings.grip;
    const fwdComponent = this.velocity.dot(newForward);
    const latComponent = this.velocity.dot(newRight);
    const latDamped = latComponent * Math.exp(-grip * dt);
    this.velocity.copy(newForward).multiplyScalar(fwdComponent).addScaledVector(newRight, latDamped);

    // Integrate position
    this.position.addScaledVector(this.velocity, dt);

    // Collisions: two circles along the RV's length vs each obstacle AABB
    this.bumpCooldown = Math.max(0, this.bumpCooldown - dt);
    for (const obs of obstacles) {
      for (const s of [-1, 1]) {
        const cx = this.position.x + newForward.x * CIRCLE_OFFSET * s;
        const cz = this.position.z + newForward.z * CIRCLE_OFFSET * s;
        const qx = THREE.MathUtils.clamp(cx, obs.min.x, obs.max.x);
        const qz = THREE.MathUtils.clamp(cz, obs.min.z, obs.max.z);
        const dx = cx - qx;
        const dz = cz - qz;
        const d2 = dx * dx + dz * dz;
        if (d2 >= COLLISION_RADIUS * COLLISION_RADIUS) continue;

        let nx: number, nz: number, pen: number;
        if (d2 < 1e-6) {
          // circle center inside the box: push out along the shallowest face
          const px = Math.min(cx - obs.min.x, obs.max.x - cx);
          const pz = Math.min(cz - obs.min.z, obs.max.z - cz);
          if (px < pz) {
            nx = cx < (obs.min.x + obs.max.x) / 2 ? -1 : 1;
            nz = 0;
            pen = px + COLLISION_RADIUS;
          } else {
            nx = 0;
            nz = cz < (obs.min.z + obs.max.z) / 2 ? -1 : 1;
            pen = pz + COLLISION_RADIUS;
          }
        } else {
          const d = Math.sqrt(d2);
          nx = dx / d;
          nz = dz / d;
          pen = COLLISION_RADIUS - d;
        }
        this.position.x += nx * pen;
        this.position.z += nz * pen;
        const vn = this.velocity.x * nx + this.velocity.z * nz;
        if (vn < 0) {
          this.reportImpact(Math.abs(vn));
          this.velocity.x -= vn * nx;
          this.velocity.z -= vn * nz;
        }
      }
    }

    // World bounds
    // Keep the prototype route open for a long drive instead of trapping the RV
    // inside the old circular-world bounds. A later streaming system can extend this.
    this.position.x = THREE.MathUtils.clamp(this.position.x, -260, 260);
    this.position.z = THREE.MathUtils.clamp(this.position.z, -120, 2100);
  }

  private reportImpact(strength: number) {
    if (this.bumpCooldown <= 0 && strength > 1.5) {
      this.bumpCooldown = 0.4;
      this.onImpact?.(Math.min(strength / 10, 1));
    }
  }
}
