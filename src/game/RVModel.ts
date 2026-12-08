import * as THREE from 'three';

/**
 * Cartoon RV assembled from primitives. The visual root is `root`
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
    box(2.4, 1.9, 6.4, paint, 0, 1.55, 0);
    // Orange skirt along the bottom
    box(2.44, 0.45, 6.44, accent, 0, 0.78, 0);
    // Cab
    box(2.3, 0.95, 1.7, paint, 0, 1.05, 3.7);
    // Windshield
    const windshield = box(2.14, 0.72, 0.12, glass, 0, 1.32, 4.42);
    windshield.rotation.x = -0.13;
    // Side windows
    box(0.1, 0.62, 1.1, glass, -1.21, 1.62, 3.35);
    box(0.1, 0.62, 1.1, glass, 1.21, 1.62, 3.35);
    // Living-area windows
    box(0.1, 0.66, 1.5, glass, -1.21, 1.95, 0.7);
    box(0.1, 0.66, 1.5, glass, 1.21, 1.95, 0.7);
    box(0.1, 0.66, 1.5, glass, -1.21, 1.95, -1.6);
    box(0.1, 0.66, 1.5, glass, 1.21, 1.95, -1.6);
    // Roof cap + marker lights
    box(2.1, 0.28, 5.4, accent, 0, 2.62, -0.3);
    const markerMat = new THREE.MeshStandardMaterial({ color: 0xfff3c4, emissive: 0xffe9a0, emissiveIntensity: 0.6 });
    for (const x of [-0.8, -0.4, 0.4, 0.8]) {
      box(0.12, 0.1, 0.12, markerMat, x, 2.8, 2.35);
    }
    // Rear ladder
    for (const x of [-0.55, 0.55]) box(0.06, 1.8, 0.06, chrome, x, 1.7, -3.25);
    for (const y of [0.95, 1.45, 1.95, 2.45]) box(1.16, 0.05, 0.05, chrome, 0, y, -3.25);

    // Awning over the left living window
    const awning = box(1.3, 0.06, 2.0, new THREE.MeshStandardMaterial({ color: 0x3ba7e0, roughness: 0.5 }), -1.75, 2.5, 0.7);
    awning.rotation.z = 0.28;

    // Headlights & bumpers
    box(2.5, 0.32, 0.25, dark, 0, 0.72, 4.62);
    const lampMat = new THREE.MeshStandardMaterial({ color: 0xfff8dd, emissive: 0xfff2b0, emissiveIntensity: 0.9 });
    box(0.42, 0.24, 0.1, lampMat, -0.85, 1.0, 4.6);
    box(0.42, 0.24, 0.1, lampMat, 0.85, 1.0, 4.6);
    const tailMat = new THREE.MeshStandardMaterial({ color: 0xd23c3c, emissive: 0xa02020, emissiveIntensity: 0.7 });
    box(0.4, 0.2, 0.08, tailMat, -0.85, 1.0, -3.23);
    box(0.4, 0.2, 0.08, tailMat, 0.85, 1.0, -3.23);

    // Interior: dashboard + steering wheel (visible in first person)
    box(2.1, 0.3, 0.7, dark, 0, 1.35, 3.75);
    this.steeringWheel = new THREE.Group();
    this.steeringWheel.position.set(0.37, 1.5, 3.55);
    this.steeringWheel.rotation.x = Math.PI / 2 - 0.45;
    const wheelRim = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.045, 10, 24), dark);
    this.steeringWheel.add(wheelRim);
    this.root.add(this.steeringWheel);
    // simple driver seat
    box(0.62, 0.14, 0.62, accent, 0.37, 0.98, 3.25);
    box(0.62, 0.7, 0.14, accent, 0.37, 1.3, 2.96);

    // Wheels: front pair steers, all roll
    const wheelGeo = new THREE.CylinderGeometry(0.52, 0.52, 0.36, 20);
    wheelGeo.rotateZ(Math.PI / 2);
    const rimGeo = new THREE.CylinderGeometry(0.3, 0.3, 0.38, 12);
    rimGeo.rotateZ(Math.PI / 2);
    for (const [x, z, front] of [
      [-1.15, 2.45, true],
      [1.15, 2.45, true],
      [-1.15, -2.1, false],
      [1.15, -2.1, false],
    ] as const) {
      const steer = new THREE.Group();
      steer.position.set(x, 0.52, z);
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
        rear.position.set(x, 0.52, z - 1.05);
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
