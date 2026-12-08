import * as THREE from 'three';
import { World, ROAD_HALF_WIDTH } from './World';
import { RVModel } from './RVModel';
import { Vehicle } from './Vehicle';
import { CameraRig } from './CameraRig';
import { Input } from './Input';
import { initBoxity, loadingEnd, loadingStep, onRespawnRequest, openPortalMenu } from '@/sdk/boxity';

export interface HudSnapshot {
  speedKmh: number;
  gear: 'P' | 'D' | 'R';
  firstPerson: boolean;
}

const FIXED_DT = 1 / 60;

/** Owns the renderer, the fixed-timestep simulation, and the SDK lifecycle. */
export class Game {
  private renderer: THREE.WebGLRenderer;
  private world = new World();
  private rv = new RVModel();
  private vehicle = new Vehicle();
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
    this.vehicle.terrainHeight = (x, z) => this.world.terrain.heightAt(x, z);
    this.placeAtStart();
    this.rv.root.position.copy(this.vehicle.position);
    this.rv.root.rotation.y = this.vehicle.heading;
    this.cameraRig.snap(this.rv.root); // camera starts behind the RV, not at origin

    this.input.onToggleCamera = () => this.cameraRig.toggle();
    this.input.onReset = () => this.reset();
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
    window.removeEventListener('resize', this.onResize);
    if (this.escapeHandler) window.removeEventListener('keydown', this.escapeHandler);
    this.renderer.dispose();
  }

  private escapeHandler: ((e: KeyboardEvent) => void) | undefined;

  private placeAtStart() {
    const p = this.world.roadCurve.getPointAt(0);
    const tan = this.world.roadCurve.getTangentAt(0);
    this.vehicle.position.set(p.x, 0, p.z);
    this.vehicle.heading = Math.atan2(tan.x, tan.z);
    this.vehicle.velocity.set(0, 0, 0);
  }

  reset() {
    this.placeAtStart();
    this.rv.root.position.copy(this.vehicle.position);
    this.rv.root.rotation.y = this.vehicle.heading;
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
    const throttle = this.input.held('accelerate') ? 1 : 0;
    const brake = this.input.held('brake') ? 1 : 0;
    const steer = (this.input.held('left') ? 1 : 0) - (this.input.held('right') ? 1 : 0);
    const handbrake = this.input.held('handbrake');
    this.vehicle.update(
      dt, throttle, brake, steer, handbrake,
      this.world.obstacles, ROAD_HALF_WIDTH, this.world.roadCurve
    );
  }

  private renderFrame(dt: number) {
    const v = this.vehicle;
    this.rv.root.position.copy(v.position);
    this.rv.root.rotation.order = 'YXZ';
    this.rv.root.rotation.set(v.pitch, v.heading, v.roll);
    this.rv.root.updateMatrixWorld(true);
    this.rv.animate(Math.abs(v.velocity.length()), v.steerAngle, dt);
    // keep the shadow camera around the RV instead of the world origin
    this.world.sun.position.set(v.position.x + 60, 90, v.position.z + 40);
    this.world.sun.target.position.copy(v.position);
    this.cameraRig.update(this.rv.root, dt);

    this.hudTimer += dt;
    if (this.hudTimer > 0.1) {
      this.hudTimer = 0;
      const fwd = new THREE.Vector3(Math.sin(v.heading), 0, Math.cos(v.heading));
      const signed = v.velocity.dot(fwd);
      this.hudCallback({
        speedKmh: Math.abs(signed) * 3.6,
        gear: signed < -0.3 ? 'R' : signed > 0.3 ? 'D' : 'P',
        firstPerson: this.cameraRig.mode === 'first',
      });
    }    this.renderer.render(this.world.scene, this.camera);
  }
}
