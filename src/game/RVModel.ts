import * as THREE from 'three';

/**
 * Detailed prototype motorhome assembled from modular primitives. The visual root is `root`
 * (used by the cameras); the physics body is positioned separately and the
 * root follows it in Vehicle.update.
 */
export class RVModel {
  root = new THREE.Group();
  private wheels: THREE.Mesh[] = [];
  private steerWheels: THREE.Group[] = [];
  private steeringWheel: THREE.Group;

  constructor() {
    const paint = new THREE.MeshStandardMaterial({ color: 0xf2f4f7, roughness: 0.35, metalness: 0.05 });
    const accent = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.4 });
    const glass = new THREE.MeshStandardMaterial({
      color: 0x9fd8ef,
      roughness: 0.08,
      metalness: 0.2,
      transparent: true,
      opacity: 0.75,
    });
    const dark = new THREE.MeshStandardMaterial({ color: 0x2a2f3a, roughness: 0.6 });
    const chrome = new THREE.MeshStandardMaterial({ color: 0xd8dde4, roughness: 0.25, metalness: 0.7 });
    const tire = new THREE.MeshStandardMaterial({ color: 0x1c1f26, roughness: 0.9 });
    const rim = new THREE.MeshStandardMaterial({ color: 0xe8eaee, roughness: 0.3, metalness: 0.5 });

    const box = (
      w: number, h: number, d: number, mat: THREE.Material,
      x = 0, y = 0, z = 0
    ) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      m.position.set(x, y, z);
      m.castShadow = true;
      this.root.add(m);
      return m;
    };

    // Main coach body
    box(3.05, 2.55, 9.0, paint, 0, 1.82, 0);
    // Orange skirt along the bottom
    box(3.1, 0.42, 9.05, accent, 0, 0.62, 0);
    // Cab
    box(2.95, 1.35, 2.15, paint, 0, 1.48, 5.35);
    // Windshield
    const windshield = box(2.72, 1.02, 0.12, glass, 0, 1.92, 6.35);
    windshield.rotation.x = -0.13;
    // Side windows
    box(0.1, 0.92, 1.25, glass, -1.54, 2.0, 5.05);
    box(0.1, 0.92, 1.25, glass, 1.54, 2.0, 5.05);
    // Living-area windows
    box(0.1, 0.88, 1.65, glass, -1.54, 2.18, 1.45);
    box(0.1, 0.88, 1.65, glass, 1.54, 2.18, 1.45);
    box(0.1, 0.88, 1.65, glass, -1.54, 2.18, -1.45);
    box(0.1, 0.88, 1.65, glass, 1.54, 2.18, -1.45);
    // Roof cap + marker lights
    box(2.85, 0.22, 8.0, accent, 0, 3.22, -0.25);
    const markerMat = new THREE.MeshStandardMaterial({ color: 0xfff3c4, emissive: 0xffe9a0, emissiveIntensity: 0.6 });
    for (const x of [-0.8, -0.4, 0.4, 0.8]) {
      box(0.14, 0.12, 0.14, markerMat, x * 1.15, 3.36, 4.25);
    }
    // Rear ladder
    for (const x of [-0.55, 0.55]) box(0.07, 2.35, 0.07, chrome, x * 1.35, 1.95, -4.62);
    for (const y of [0.95, 1.45, 1.95, 2.45]) box(1.5, 0.06, 0.06, chrome, 0, y * 1.15, -4.62);

    // Awning over the left living window
    const awning = box(1.3, 0.06, 2.0, new THREE.MeshStandardMaterial({ color: 0x3ba7e0, roughness: 0.5 }), -2.05, 3.0, 1.45);
    awning.rotation.z = 0.28;

    // Headlights & bumpers
    box(3.12, 0.36, 0.3, dark, 0, 0.68, 6.58);
    const lampMat = new THREE.MeshStandardMaterial({ color: 0xfff8dd, emissive: 0xfff2b0, emissiveIntensity: 0.9 });
    box(0.48, 0.3, 0.12, lampMat, -1.05, 1.12, 6.55);
    box(0.48, 0.3, 0.12, lampMat, 1.05, 1.12, 6.55);
    const tailMat = new THREE.MeshStandardMaterial({ color: 0xd23c3c, emissive: 0xa02020, emissiveIntensity: 0.7 });
    box(0.48, 0.28, 0.1, tailMat, -1.05, 1.15, -4.58);
    box(0.48, 0.28, 0.1, tailMat, 1.05, 1.15, -4.58);

    // Interior: dashboard + steering wheel (visible in first person)
    box(2.65, 0.34, 0.9, dark, 0, 1.68, 5.48);
    this.steeringWheel = new THREE.Group();
    this.steeringWheel.position.set(0.48, 1.9, 5.15);
    this.steeringWheel.rotation.x = Math.PI / 2 - 0.45;
    const wheelRim = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.055, 12, 28), dark);
    this.steeringWheel.add(wheelRim);
    this.root.add(this.steeringWheel);
    // simple driver seat
    box(0.82, 0.18, 0.82, accent, 0.48, 1.18, 4.72);
    box(0.82, 0.92, 0.18, accent, 0.48, 1.62, 4.48);

    // Wheels: front pair steers, all roll
    const wheelGeo = new THREE.CylinderGeometry(0.68, 0.68, 0.46, 24);
    wheelGeo.rotateZ(Math.PI / 2);
    const rimGeo = new THREE.CylinderGeometry(0.39, 0.39, 0.48, 16);
    rimGeo.rotateZ(Math.PI / 2);
    for (const [x, z, front] of [
      [-1.48, 3.65, true],
      [1.48, 3.65, true],
      [-1.48, -3.05, false],
      [1.48, -3.05, false],
    ] as const) {
      const steer = new THREE.Group();
      steer.position.set(x, 0.68, z);
      const wheel = new THREE.Mesh(wheelGeo, tire);
      wheel.castShadow = true;
      const hub = new THREE.Mesh(rimGeo, rim);
      wheel.add(hub);
      steer.add(wheel);
      this.root.add(steer);
      this.steerWheels.push(steer);
      this.wheels.push(wheel);
      if (!front) {
        const rear = new THREE.Mesh(wheelGeo, tire);
        rear.position.set(x, 0.68, z - 1.25);
        rear.castShadow = true;
        this.root.add(rear);
        this.wheels.push(rear);
      }
    }

    this.root.traverse((o) => {
      if (o instanceof THREE.Mesh) o.receiveShadow = true;
    });
  }

  /** visual feedback: roll the wheels, turn the steering wheel and front tires */
  animate(speed: number, steerAngle: number, dt: number) {
    const spin = speed * dt * 1.9;
    for (const w of this.wheels) w.rotation.x += spin;
    for (const s of this.steerWheels) s.rotation.y = steerAngle * 1.15;
    this.steeringWheel.rotation.z = -steerAngle * 1.6;
  }
}
