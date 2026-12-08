import * as THREE from 'three';

export interface Obstacle {
  // Axis-aligned bounding box in world space, built from world geometry.
  min: THREE.Vector3;
  max: THREE.Vector3;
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

/** Arcade RV physics: acceleration, braking, steering, drag, collision response. */
export class Vehicle {
  position = new THREE.Vector3(0, 0, 0);
  heading = 0; // yaw, radians; forward is (sin h, 0, cos h) — the model's cab points +z
  velocity = new THREE.Vector3(); // horizontal
  steerAngle = 0;
  pitch = 0; // from terrain slope
  roll = 0;
  private bumpCooldown = 0;
  onImpact: ((strength: number) => void) | null = null;
  terrainHeight: ((x: number, z: number) => number) | null = null;

  update(
    dt: number,
    throttle: number,
    brake: number,
    steerInput: number,
    handbrake: boolean,
    obstacles: Obstacle[],
    roadHalfWidth: number,
    roadCurve: THREE.CatmullRomCurve3
  ) {
    const forward = new THREE.Vector3(Math.sin(this.heading), 0, Math.cos(this.heading));
    const right = new THREE.Vector3(forward.z, 0, -forward.x);

    // Off-road check against a cached arc-length sampling of the road
    let bestDist = Infinity;
    for (const p of roadSamples(roadCurve)) {
      const d = p.distanceToSquared(this.position);
      if (d < bestDist) bestDist = d;
    }
    const offRoad = Math.sqrt(bestDist) > roadHalfWidth;

    // Longitudinal forces
    const fwdSpeed = this.velocity.dot(forward);
    let accel = 0;
    if (throttle > 0) accel += ACCEL * throttle * (fwdSpeed < 0 ? 1.4 : 1);
    if (brake > 0) {
      if (fwdSpeed > 0.5) accel -= BRAKE * brake;
      else accel -= REVERSE_ACCEL * brake;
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
    if (fwd > MAX_SPEED) this.velocity.addScaledVector(forward, MAX_SPEED - fwd);
    if (fwd < -MAX_REVERSE) this.velocity.addScaledVector(forward, -MAX_REVERSE - fwd);

    // Handbrake: strong decel + reduced grip
    if (handbrake) this.velocity.multiplyScalar(1 - Math.min(3.5 * dt, 0.95));

    // Steering: speed-sensitive
    const speedFactor = 1 / (1 + sp * 0.055);
    const targetSteer = steerInput * STEER_RATE * speedFactor;
    this.steerAngle += (targetSteer - this.steerAngle) * Math.min(10 * dt, 1);

    if (sp > 0.3) {
      const turn = this.steerAngle * (fwd >= 0 ? 1 : -1) * Math.min(sp / 4, 1.6);
      this.heading += turn * dt;
    }

    // Grip: align velocity with the new heading
    const newForward = new THREE.Vector3(Math.sin(this.heading), 0, Math.cos(this.heading));
    const grip = handbrake ? GRIP * 0.25 : GRIP;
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

    // World bounds
    // Keep the prototype route open for a long drive instead of trapping the RV
    // inside the old circular-world bounds. A later streaming system can extend this.
    this.position.x = THREE.MathUtils.clamp(this.position.x, -260, 260);
    this.position.z = THREE.MathUtils.clamp(this.position.z, -120, 2100);

    // Terrain follow: ride at the road-corridor level on pavement, sample the
    // heightfield off road. Smoothed so bumps read as body roll, not jitter.
    if (this.terrainHeight) {
      const hAt = this.terrainHeight;
      const rideY = offRoad ? hAt(this.position.x, this.position.z) : Math.max(hAt(this.position.x, this.position.z), 0);
      this.position.y += (rideY - this.position.y) * Math.min(12 * dt, 1);
      const sample = (dx: number, dz: number) => {
        const wx = this.position.x + newForward.x * dx + right.x * dz;
        const wz = this.position.z + newForward.z * dx + right.z * dz;
        return Math.max(hAt(wx, wz), 0);
      };
      const front = sample(2.4, 0);
      const back = sample(-2.4, 0);
      const left = sample(0, 1.3);
      const rightH = sample(0, -1.3);
      const targetPitch = Math.atan2(back - front, 4.8);
      const targetRoll = Math.atan2(left - rightH, 2.6);
      this.pitch += (targetPitch - this.pitch) * Math.min(8 * dt, 1);
      this.roll += (targetRoll - this.roll) * Math.min(8 * dt, 1);
    }
  }

  private reportImpact(strength: number) {
    if (this.bumpCooldown <= 0 && strength > 1.5) {
      this.bumpCooldown = 0.4;
      this.onImpact?.(Math.min(strength / 10, 1));
    }
  }
}
