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
  tripProgress: number;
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
  private sitting = false;
  private seatExit = new THREE.Vector3();
  private walkYaw = 0;
  private walkPitch = 0.18;
  private roadPitch = 0;
  private roadRoll = 0;
  private bodyRoll = 0;
  private checkpointIndex = 0;
  private checkpointT = 0;
  private tripProgress = 0;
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
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.18;

    this.camera = new THREE.PerspectiveCamera(65, 1, 0.1, 900);
    this.cameraRig = new CameraRig(this.camera);

    this.world.scene.add(this.rv.root);
    this.world.scene.add(this.player.root);
    this.placeAtRoadT(0);
    this.walking = false;
    this.player.root.visible = false;
    this.rv.root.position.copy(this.vehicle.position);
    this.rv.root.rotation.set(-this.roadPitch, this.vehicle.heading, this.bodyRoll);
    this.cameraRig.snap(this.rv.root); // camera starts behind the RV, not at origin

    this.input.onToggleCamera = () => this.cameraRig.toggle();
    this.input.onGearUp = () => this.shiftGear(1);
    this.input.onGearDown = () => this.shiftGear(-1);
    this.input.onToggleSeat = () => this.toggleSeat();
    this.input.onInteract = () => this.interactWithCabin();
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
      this.sitting = false;
      this.player.setSitting(false);
      this.walkYaw = this.vehicle.heading;
      this.walkPitch = 0.18;
      return;
    }
    if (this.player.position.distanceTo(this.vehicle.position) <= 10) {
      this.walking = false;
      this.sitting = false;
      this.player.setSitting(false);
      this.player.root.visible = false;
      this.vehicle.velocity.set(0, 0, 0);
      this.rv.root.updateMatrixWorld(true);
      this.cameraRig.snap(this.rv.root);
      if (document.pointerLockElement) document.exitPointerLock();
    }
  }

  private getWalkGroundHeight(x:number,z:number){
    const local = new THREE.Vector3(x,this.player.position.y,z);
    this.rv.root.worldToLocal(local);
    if(Math.abs(local.x)<1.82 && local.z>-6.1 && local.z<5.45){
      return this.vehicle.position.y + 0.84;
    }
    return this.world.getGroundHeight(x,z);
  }

  /** G opens/closes the side door when nearby, otherwise uses the nearest seat. */
  interactWithCabin() {
    if (!this.walking) return;
    if (this.sitting) {
      this.sitting = false;
      this.player.setSitting(false);
      this.player.teleport(this.seatExit);
      return;
    }
    const doorLocal = this.rv.root.worldToLocal(this.player.position.clone());
    const atDoorway = Math.abs(doorLocal.x + 2.1) < 2.1 && Math.abs(doorLocal.z) < 0.85;
    if(atDoorway){
      this.rv.toggleSideDoor();
      return;
    }
    const seats = [
      new THREE.Vector3(0.95, 1.12, 5.2), new THREE.Vector3(-0.95, 1.12, 5.2),
      new THREE.Vector3(-1.12, 1.12, 0.85), new THREE.Vector3(1.12, 1.12, 0.85),
      new THREE.Vector3(-1.12, 1.12, 3.05), new THREE.Vector3(1.12, 1.12, 3.05),
      new THREE.Vector3(-1.18, 1.15, -1.78),
      new THREE.Vector3(-1.12, 1.55, -4.65), new THREE.Vector3(1.12, 1.55, -4.65),
      new THREE.Vector3(-1.12, 2.55, -4.65), new THREE.Vector3(1.12, 2.55, -4.65),
    ];
    let nearest: THREE.Vector3 | null = null;
    let nearestDistance = 2.8;
    for (const local of seats) {
      const world = local.clone().applyMatrix4(this.rv.root.matrixWorld);
      const distance = world.distanceTo(this.player.position);
      if (distance < nearestDistance) { nearest = world; nearestDistance = distance; }
    }
    if (!nearest) return;
    const forward = new THREE.Vector3(0, 0, 1).applyAxisAngle(new THREE.Vector3(0, 1, 0), this.vehicle.heading);
    this.seatExit.copy(nearest).addScaledVector(forward, -1.2);
    this.sitting = true;
    this.player.setSitting(true);
    this.player.teleport(nearest);
    this.player.root.rotation.y = this.vehicle.heading;
  }

  private placeAtRoadT(t: number) {
    const p = this.world.roadCurve.getPointAt(t);
    const tan = this.world.roadCurve.getTangentAt(t);
    this.vehicle.position.set(p.x, p.y + 0.03, p.z);
    this.vehicle.heading = Math.atan2(tan.x, tan.z);
    this.roadPitch = Math.atan2(tan.y, Math.hypot(tan.x, tan.z));
    this.vehicle.velocity.set(0, 0, 0);
  }

  /** Called by Boxity's respawn lifecycle; returns the RV to its latest checkpoint. */
  reset() {
    this.placeAtRoadT(this.checkpointT);
    this.player.root.visible = false;
    this.walking = false;
    this.sitting = false;
    this.player.setSitting(false);
    this.player.teleport(this.vehicle.position.clone());
    this.rv.root.position.copy(this.vehicle.position);
    this.rv.root.rotation.set(-this.roadPitch, this.vehicle.heading, 0);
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
      if (!this.sitting) {
        this.walkYaw -= this.lookX * 0.0025;
      this.walkPitch = THREE.MathUtils.clamp(this.walkPitch - this.lookY * 0.0018, -0.25, 0.85);
      this.lookX = 0;
      this.lookY = 0;
      const forward = (this.input.held('accelerate') ? 1 : 0) - (this.input.held('brake') ? 1 : 0);
      const strafe = (this.input.held('left') ? 1 : 0) - (this.input.held('right') ? 1 : 0);
        this.player.update(dt, forward, strafe, this.input.held('handbrake'), this.walkYaw,
          (x, z) => this.getWalkGroundHeight(x, z), this.input.held('sprint'));
      }
      return;
    }
    const throttle = this.input.held('accelerate') ? 1 : 0;
    const brake = this.input.held('brake') ? 1 : 0;
    const steer = (this.input.held('left') ? 1 : 0) - (this.input.held('right') ? 1 : 0);
    const handbrake = this.input.held('handbrake');
    this.vehicle.update(
      dt, throttle, brake, steer, handbrake, this.gear,
      this.world.obstacles, ROAD_HALF_WIDTH, this.world.roadCurve
    );
    let best = Infinity, nearestT = 0, nearestY = 0;
    for (let i = 0; i <= 500; i++) {
      const t = i / 500, point = this.world.roadCurve.getPointAt(t);
      const dx = point.x - this.vehicle.position.x, dz = point.z - this.vehicle.position.z;
      const d2 = dx * dx + dz * dz;
      if (d2 < best) { best = d2; nearestT = t; nearestY = point.y; }
    }
    this.tripProgress = nearestT;
    // Soft suspension travel filters tiny height changes between route samples.
    this.vehicle.position.y = THREE.MathUtils.damp(this.vehicle.position.y, nearestY + 0.03, 9.0, dt);
    const roadTangent = this.world.roadCurve.getTangentAt(nearestT);
    const targetPitch = Math.atan2(roadTangent.y, Math.hypot(roadTangent.x, roadTangent.z));
    // Estimate cornering bank from the route's changing tangent. The body follows
    // the road with suspension-like smoothing instead of snapping between samples.
    const before = this.world.roadCurve.getTangentAt(Math.max(0, nearestT - 0.002));
    const after = this.world.roadCurve.getTangentAt(Math.min(1, nearestT + 0.002));
    const turn = before.x * after.z - before.z * after.x;
    const targetRoll = THREE.MathUtils.clamp(-turn * 2.8, -0.16, 0.16);
    this.roadPitch = THREE.MathUtils.damp(this.roadPitch, targetPitch, 8.0, dt);
    this.roadRoll = THREE.MathUtils.damp(this.roadRoll, targetRoll, 3.2, dt);
    this.bodyRoll = THREE.MathUtils.damp(this.bodyRoll, this.roadRoll, 4.5, dt);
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
    this.rv.root.rotation.set(-this.roadPitch, v.heading, this.bodyRoll);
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
        tripProgress: this.tripProgress,
      });
    }

    this.renderer.render(this.world.scene, this.camera);
  }
}
