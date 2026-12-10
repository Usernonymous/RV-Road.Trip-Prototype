import * as THREE from 'three';

export interface Obstacle {
  // Axis-aligned bounding box in world space, built from world geometry.
  min: THREE.Vector3;
  max: THREE.Vector3;
}

export type BreakableKind = 'crate' | 'hay' | 'cone';

/** Roadside object the RV can plow through instead of stopping at. */
export interface Breakable {
  min: THREE.Vector3;
  max: THREE.Vector3;
  group: THREE.Group;
  kind: BreakableKind;
  broken: boolean;
}

const ACCEL = 14; // m/s^2 forward
const BRAKE = 26;
const REVERSE_ACCEL = 7;
const MAX_SPEED = 34; // ~122 km/h
const MAX_REVERSE = 8;
const DRAG = 0.012; // quadratic coefficient (terminal speed ~122 km/h under full throttle)
const ROLL = 0.9; // constant rolling resistance
const OFFROAD_DRAG = 1.3; // extra resistance off the pavement
const STEER_RATE = 2.4; // rad/s at low speed
const GRIP = 6.5; // how quickly velocity aligns to facing
const SLOPE_GRAVITY = 5.6; // downhill pull on gradients; tuned so low gear can climb the peaks
const WATER_DRAG = 7.5; // extra resistance per metre of water depth

export type DriveGear = 'R' | 'N' | 'C' | 'H' | 'F';

// Collision capsule: two circles along the RV's length, so the box follows heading
const COLLISION_RADIUS = 1.35;
const CIRCLE_OFFSET = 1.7; // circle centers at ±offset along forward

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

/** Arcade RV physics: acceleration, braking, steering, drag, slope pull, collision response. */
export class Vehicle {
  position = new THREE.Vector3(0, 0, 0);
  heading = 0; // yaw, radians; forward is (sin h, 0, cos h) — the model's cab points +z
  velocity = new THREE.Vector3(); // horizontal
  steerAngle = 0;
  offRoad = false;
  waterDepth = 0;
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
    roadCurve: THREE.CatmullRomCurve3,
    groundHeightAt?: (x: number, z: number) => number,
    waterDepthAt?: (x: number, z: number) => number,
    breakables?: Breakable[]
  ) {
    const forward = new THREE.Vector3(Math.sin(this.heading), 0, Math.cos(this.heading));
    const right = new THREE.Vector3(forward.z, 0, -forward.x);

    // Off-road check against a cached arc-length sampling of the road
    let bestDist = Infinity;
    for (const p of roadSamples(roadCurve)) {
      const d = p.distanceToSquared(this.position);
      if (d < bestDist) bestDist = d;
    }
    this.offRoad = Math.sqrt(bestDist) > roadHalfWidth;

    // Gear-specific drivetrain: reverse, neutral, hill-climb, handling and fast.
    const fwdSpeed = this.velocity.dot(forward);
    const settings = {
      R: { acceleration: REVERSE_ACCEL, maxSpeed: MAX_REVERSE, grip: GRIP, steering: STEER_RATE },
      N: { acceleration: 0, maxSpeed: Infinity, grip: GRIP, steering: STEER_RATE },
      C: { acceleration: 19, maxSpeed: 12, grip: 9.5, steering: 2.8 },
      H: { acceleration: ACCEL, maxSpeed: 25, grip: 7.5, steering: STEER_RATE },
      F: { acceleration: 12, maxSpeed: 38, grip: 4.8, steering: 2.0 },
    }[gear];
    let accel = 0;
    if (gear === 'R' && throttle > 0) accel -= settings.acceleration * throttle;
    else if (gear !== 'N' && gear !== 'R' && throttle > 0) accel += settings.acceleration * throttle;
    if (brake > 0 && Math.abs(fwdSpeed) > 0.35) {
      accel -= Math.sign(fwdSpeed) * BRAKE * brake;
    }
    this.velocity.addScaledVector(forward, accel * dt);

    // Gravity along the terrain gradient pulls the RV downhill; the low gears
    // must out-accelerate it on the steep mountain faces.
    if (groundHeightAt) {
      const e = 1.6;
      const gx = (groundHeightAt(this.position.x + e, this.position.z) - groundHeightAt(this.position.x - e, this.position.z)) / (2 * e);
      const gz = (groundHeightAt(this.position.x, this.position.z + e) - groundHeightAt(this.position.x, this.position.z - e)) / (2 * e);
      this.velocity.x -= gx * SLOPE_GRAVITY * dt;
      this.velocity.z -= gz * SLOPE_GRAVITY * dt;
    }

    this.waterDepth = waterDepthAt ? waterDepthAt(this.position.x, this.position.z) : 0;
    const inWater = this.waterDepth > 0.12;

    // Resistance (quadratic drag + rolling + off-road + water), applied along velocity
    const sp = this.velocity.length();
    if (sp > 0.0001) {
      const waterDrag = inWater ? WATER_DRAG * Math.min(this.waterDepth, 1.4) : 0;
      const decel = DRAG * sp * sp + ROLL + (this.offRoad ? OFFROAD_DRAG * sp * 0.4 : 0) + waterDrag;
      this.velocity.addScaledVector(this.velocity, -Math.min((decel * dt) / sp, 0.95));
    }

    // Clamp speeds (water is a soft speed cap on top of the gear limit)
    const fwd = this.velocity.dot(forward);
    const maxForward = gear === 'N' || gear === 'R' ? MAX_SPEED : settings.maxSpeed;
    const maxReverse = gear === 'R' ? MAX_REVERSE : 8;
    if (fwd > maxForward) this.velocity.addScaledVector(forward, maxForward - fwd);
    if (fwd < -maxReverse) this.velocity.addScaledVector(forward, -maxReverse - fwd);

    // Handbrake: strong decel + reduced grip
    if (handbrake) this.velocity.multiplyScalar(1 - Math.min(3.5 * dt, 0.95));

    // Steering: speed-sensitive
    const speedFactor = 1 / (1 + sp * 0.055);
    const targetSteer = steerInput * settings.steering * speedFactor;
    this.steerAngle += (targetSteer - this.steerAngle) * Math.min(10 * dt, 1);

    if (sp > 0.3) {
      const turn = this.steerAngle * (fwd >= 0 ? 1 : -1) * Math.min(sp / 4, 1.6);
      this.heading += turn * dt;
    }

    // Grip: align velocity with the new heading
    const newForward = new THREE.Vector3(Math.sin(this.heading), 0, Math.cos(this.heading));
    const grip = handbrake ? settings.grip * 0.25 : settings.grip;
    const fwdComponent = this.velocity.dot(newForward);
    const latComponent = this.velocity.dot(right);
    const latDamped = latComponent * Math.exp(-grip * dt);
    this.velocity.copy(newForward).multiplyScalar(fwdComponent).addScaledVector(right, latDamped);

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

    // Breakables: crates, hay bales and cones burst apart when the RV drives
    // into them, costing a little speed instead of stopping the vehicle.
    if (breakables) {
      for (const b of breakables) {
        if (b.broken) continue;
        let hit = false;
        for (const s of [-1, 1]) {
          const cx = this.position.x + newForward.x * CIRCLE_OFFSET * s;
          const cz = this.position.z + newForward.z * CIRCLE_OFFSET * s;
          const qx = THREE.MathUtils.clamp(cx, b.min.x, b.max.x);
          const qz = THREE.MathUtils.clamp(cz, b.min.z, b.max.z);
          if ((cx - qx) ** 2 + (cz - qz) ** 2 < COLLISION_RADIUS * COLLISION_RADIUS) {
            hit = true;
            break;
          }
        }
        if (!hit) continue;
        b.broken = true;
        b.group.visible = false;
        const cost = b.kind === 'cone' ? 0.03 : b.kind === 'hay' ? 0.1 : 0.16;
        this.velocity.multiplyScalar(1 - cost);
        this.reportImpact(b.kind === 'cone' ? 1.2 : 2.4);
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
