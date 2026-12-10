import * as THREE from 'three';
import { World, ROAD_HALF_WIDTH } from './World';
import { RVModel } from './RVModel';
import { Vehicle } from './Vehicle';
import { CameraRig } from './CameraRig';
import { Input } from './Input';
import { Player } from './Player';
import type { DriveGear } from './Vehicle';
import { initBoxity, loadingEnd, loadingStep, onRespawnRequest, openPortalMenu } from '@/sdk/boxity';

export interface HudSnapshot {
  speedKmh: number;
  gear: DriveGear;
  firstPerson: boolean;
  walking: boolean;
  nearVehicle: boolean;
}

const FIXED_DT = 1 / 60;

/** Owns the renderer, the fixed-timestep simulation, and the SDK lifecycle. */
export class Game {
  private renderer: THREE.WebGLRenderer;
  private world = new World();
  private rv = new RVModel();
  private vehicle = new Vehicle();
  private player = new Player();
  private gear: DriveGear = 'H';
  private walking = false;
  private walkYaw = 0;
  private walkPitch = 0.18;
  private roadPitch = 0;
  private roll = 0;
  private checkpointIndex = 0;
  private checkpointT = 0;
  private lookX = 0;
  private lookY = 0;
  private cameraRig: CameraRig;
  private input = new Input();
  private clock = new THREE.Clock();
  private accumulator = 0;
  private hudCallback: (s: HudSnapshot) => void;
  private hudTimer = 0;
  private running = false;
  private disposed = false;
  private camera: THREE.PerspectiveCamera;

  constructor(canvas: HTMLCanvasElement, hudCallback: (s: HudSnapshot) => void) {
    this.hudCallback = hudCallback;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.camera = new THREE.PerspectiveCamera(65, 1, 0.1, 900);
    this.cameraRig = new CameraRig(this.camera);

    this.world.scene.add(this.rv.root);
    this.world.scene.add(this.player.root);
    this.placeAtRoadT(0);
    this.walking = false;
    this.player.root.visible = false;
    this.rv.root.position.copy(this.vehicle.position);
    this.rv.root.rotation.set(-this.roadPitch, this.vehicle.heading, 0);
    this.cameraRig.snap(this.rv.root); // camera starts behind the RV, not at origin

    this.input.onToggleCamera = () => this.cameraRig.toggle();
    this.input.onGearUp = () => this.shiftGear(1);
    this.input.onGearDown = () => this.shiftGear(-1);
    this.input.onToggleSeat = () => this.toggleSeat();
    this.canvasClickHandler = () => {
      if (this.walking && document.pointerLockElement !== canvas) void canvas.requestPointerLock?.();
    };
    this.mouseMoveHandler = (event: MouseEvent) => {
      if (this.walking && document.pointerLockElement === canvas) {
        this.lookX += event.movementX;
        this.lookY += event.movementY;
      }
    };
    canvas.addEventListener('click', this.canvasClickHandler);
    window.addEventListener('mousemove', this.mouseMoveHandler);
    this.input.attach();
    window.addEventListener('resize', this.onResize);
    this.onResize();

    // Escape opens the portal's own pause menu when embedded in Boxity
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') openPortalMenu();
    };
    window.addEventListener('keydown', escape);
    this.escapeHandler = escape;

    void initBoxity().then(() => {
      onRespawnRequest(() => this.reset());
    });

    this.escapeHandler = escape;
  }
  start() {
    if (this.running) return;
    this.running = true;
    loadingStep('Building the countryside…');
    // First frame first, then lift the portal loading overlay.
    this.renderer.compile(this.world.scene, this.camera);
    this.renderFrame(0);
    loadingEnd();
    this.clock.start();
    this.loop();
  }

  dispose() {
    this.disposed = true;
    this.running = false;
    this.input.detach();
    this.renderer.domElement.removeEventListener('click', this.canvasClickHandler);
    window.removeEventListener('mousemove', this.mouseMoveHandler);
    if (document.pointerLockElement === this.renderer.domElement) document.exitPointerLock();
    window.removeEventListener('resize', this.onResize);
    if (this.escapeHandler) window.removeEventListener('keydown', this.escapeHandler);
    this.renderer.dispose();
  }

  private escapeHandler: ((e: KeyboardEvent) => void) | undefined;
  private canvasClickHandler: (() => void) = () => {};
  private mouseMoveHandler: ((e: MouseEvent) => void) = () => {};

  shiftGear(direction: 1 | -1) {
    const gears: DriveGear[] = ['R', 'N', 'C', 'H', 'F'];
    const index = gears.indexOf(this.gear);
    this.gear = gears[Math.max(0, Math.min(gears.length - 1, index + direction))];
  }

  toggleSeat() {
    if (!this.walking) {
      this.vehicle.velocity.set(0, 0, 0);
      const offset = new THREE.Vector3(-3.8, 0, -0.2).applyAxisAngle(new THREE.Vector3(0, 1, 0), this.vehicle.heading);
      const spawn = this.vehicle.position.clone().add(offset);
      spawn.y = this.world.getGroundHeight(spawn.x, spawn.z);
      this.player.teleport(spawn);
      this.player.root.visible = true;
      this.walking = true;
      this.walkYaw = this.vehicle.heading;
      this.walkPitch = 0.18;
      return;
    }
    if (this.player.position.distanceTo(this.vehicle.position) <= 10) {
      this.walking = false;
      this.player.root.visible = false;
      this.vehicle.velocity.set(0, 0, 0);
      this.rv.root.updateMatrixWorld(true);
      this.cameraRig.snap(this.rv.root);
      if (document.pointerLockElement) document.exitPointerLock();
    }
  }

  private placeAtRoadT(t: number) {
    const p = this.world.roadCurve.getPointAt(t);
    const tan = this.world.roadCurve.getTangentAt(t);
    this.vehicle.position.set(p.x, p.y - 0.16, p.z);
    this.vehicle.heading = Math.atan2(tan.x, tan.z);
    this.roadPitch = Math.atan2(tan.y, Math.hypot(tan.x, tan.z));
    this.vehicle.velocity.set(0, 0, 0);
  }

  /** Called by Boxity's respawn lifecycle; returns the RV to its latest checkpoint. */
  reset() {
    this.placeAtRoadT(this.checkpointT);
    this.player.root.visible = false;
    this.walking = false;
    this.player.teleport(this.vehicle.position.clone());
    this.rv.root.position.copy(this.vehicle.position);
    this.rv.root.rotation.set(-this.roadPitch, this.vehicle.heading, this.roll);
    this.rv.root.updateMatrixWorld(true);
    this.cameraRig.snap(this.rv.root);
  }

  private onResize = () => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  };

  private loop = () => {
    if (this.disposed) return;
    requestAnimationFrame(this.loop);
    if (!this.running) return;

    const frame = Math.min(this.clock.getDelta(), 0.1);
    this.accumulator += frame;
    while (this.accumulator >= FIXED_DT) {
      this.step(FIXED_DT);
      this.accumulator -= FIXED_DT;
    }
    this.renderFrame(frame);
  };

  private step(dt: number) {
    if (this.walking) {
      this.walkYaw -= this.lookX * 0.0025;
      this.walkPitch = THREE.MathUtils.clamp(this.walkPitch - this.lookY * 0.0018, -0.25, 0.85);
      this.lookX = 0;
      this.lookY = 0;
      const forward = (this.input.held('accelerate') ? 1 : 0) - (this.input.held('brake') ? 1 : 0);
      const strafe = (this.input.held('left') ? 1 : 0) - (this.input.held('right') ? 1 : 0);
      this.player.update(dt, forward, strafe, this.input.held('handbrake'), this.walkYaw,
        (x, z) => this.world.getGroundHeight(x, z));
      return;
    }
    const throttle = this.input.held('accelerate') ? 1 : 0;
    const brake = this.input.held('brake') ? 1 : 0;
    const steer = (this.input.held('left') ? 1 : 0) - (this.input.held('right') ? 1 : 0);
    const handbrake = this.input.held('handbrake');
    this.vehicle.update(
      dt, throttle, brake, steer, handbrake, this.gear,
      this.world.obstacles, ROAD_HALF_WIDTH, this.world.roadCurve,
      (x, z) => this.world.getGroundHeight(x, z),
      (x, z) => this.world.getWaterDepth(x, z),
      this.world.breakables
    );
    // The RV hugs the terrain everywhere now: the road, the meadows, the lake
    // beds and the mountain faces all come from the same height field.
    this.vehicle.position.y = this.world.getGroundHeight(this.vehicle.position.x, this.vehicle.position.z) - 0.16;
    let best = Infinity, nearestT = 0;
    for (let i = 0; i <= 500; i++) {
      const t = i / 500, point = this.world.roadCurve.getPointAt(t);
      const dx = point.x - this.vehicle.position.x, dz = point.z - this.vehicle.position.z;
      const d2 = dx * dx + dz * dz;
      if (d2 < best) { best = d2; nearestT = t; }
    }
    // Pitch and roll come from the terrain slope under the four wheel corners,
    // so the RV leans into the mountain grades it climbs.
    const e = 1.6;
    const px = this.vehicle.position.x, pz = this.vehicle.position.z;
    const fwd = new THREE.Vector3(Math.sin(this.vehicle.heading), 0, Math.cos(this.vehicle.heading));
    const rightV = new THREE.Vector3(fwd.z, 0, -fwd.x);
    const hF = this.world.getGroundHeight(px + fwd.x * e, pz + fwd.z * e);
    const hB = this.world.getGroundHeight(px - fwd.x * e, pz - fwd.z * e);
    const hL = this.world.getGroundHeight(px + rightV.x * e, pz + rightV.z * e);
    const hR = this.world.getGroundHeight(px - rightV.x * e, pz - rightV.z * e);
    const targetPitch = Math.atan2(hF - hB, e * 2);
    const targetRoll = Math.atan2(hR - hL, e * 2);
    this.roadPitch = THREE.MathUtils.damp(this.roadPitch, targetPitch, 7, dt);
    this.roll = THREE.MathUtils.damp(this.roll, targetRoll, 7, dt);
    // Save progress at quarter-route checkpoint gates; respawns never restart the whole trip.
    const reachedCheckpoint = Math.min(3, Math.floor(nearestT * 4));
    if (reachedCheckpoint > this.checkpointIndex) {
      this.checkpointIndex = reachedCheckpoint;
      this.checkpointT = reachedCheckpoint / 4;
    }
  }

  private renderFrame(dt: number) {
    const v = this.vehicle;
    this.rv.root.position.copy(v.position);
    this.rv.root.rotation.set(-this.roadPitch, v.heading, this.roll);
    this.rv.root.updateMatrixWorld(true);
    this.rv.animate(Math.abs(v.velocity.length()), v.steerAngle, dt);
    // keep the shadow camera around the RV instead of the world origin
    this.world.sun.position.set(v.position.x + 60, 90, v.position.z + 40);
    this.world.sun.target.position.copy(v.position);
    if (this.walking) {
      const target = this.player.position.clone().add(new THREE.Vector3(0, 1.45, 0));
      const distance = 7.5;
      const horizontal = Math.cos(this.walkPitch) * distance;
      const offset = new THREE.Vector3(-Math.sin(this.walkYaw) * horizontal, 2.2 + Math.sin(this.walkPitch) * distance, -Math.cos(this.walkYaw) * horizontal);
      this.camera.position.lerp(target.clone().add(offset), 1 - Math.exp(-10 * dt));
      this.camera.lookAt(target);
    } else {
      this.cameraRig.update(this.rv.root, dt);
    }

    this.hudTimer += dt;
    if (this.hudTimer > 0.1) {
      this.hudTimer = 0;
      const fwd = new THREE.Vector3(Math.sin(v.heading), 0, Math.cos(v.heading));
      const signed = v.velocity.dot(fwd);
      this.hudCallback({
        speedKmh: Math.abs(signed) * 3.6,
        gear: this.gear,
        firstPerson: this.cameraRig.mode === 'first',
        walking: this.walking,
        nearVehicle: this.walking && this.player.position.distanceTo(this.vehicle.position) <= 10,
      });
    }

    this.renderer.render(this.world.scene, this.camera);
  }
}
