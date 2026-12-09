import * as THREE from 'three';

/** Lightweight on-foot controller. The ground is sampled at y=0 in this prototype. */
export class Player {
  root = new THREE.Group();
  position = new THREE.Vector3();
  velocity = new THREE.Vector3();
  private verticalSpeed = 0;
  private grounded = true;
  private body: THREE.Group;

  constructor() {
    this.body = new THREE.Group();
    const shirt = new THREE.MeshStandardMaterial({ color: 0x2f86c9, roughness: 0.9 });
    const pants = new THREE.MeshStandardMaterial({ color: 0x303c52, roughness: 0.95 });
    const skin = new THREE.MeshStandardMaterial({ color: 0xe7b98d, roughness: 0.9 });
    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.34, 0.72, 4, 8), shirt);
    torso.position.y = 1.12;
    torso.castShadow = true;
    this.body.add(torso);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.27, 12, 10), skin);
    head.position.y = 1.82;
    head.castShadow = true;
    this.body.add(head);
    const legGeo = new THREE.CapsuleGeometry(0.13, 0.48, 3, 7);
    for (const x of [-0.17, 0.17]) {
      const leg = new THREE.Mesh(legGeo, pants);
      leg.position.set(x, 0.48, 0);
      leg.castShadow = true;
      this.body.add(leg);
    }
    this.root.add(this.body);
    this.root.visible = false;
  }

  teleport(position: THREE.Vector3) {
    this.position.copy(position);
    this.velocity.set(0, 0, 0);
    this.verticalSpeed = 0;
    this.grounded = true;
    this.sync();
  }

  update(dt: number, forwardInput: number, strafeInput: number, jump: boolean, yaw: number, groundHeightAt: (x: number, z: number) => number) {
    const forward = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
    const right = new THREE.Vector3(forward.z, 0, -forward.x);
    const wish = forward.multiplyScalar(forwardInput).addScaledVector(right, strafeInput);
    if (wish.lengthSq() > 1) wish.normalize();
    const target = wish.multiplyScalar(6.2);
    this.velocity.x += (target.x - this.velocity.x) * Math.min(12 * dt, 1);
    this.velocity.z += (target.z - this.velocity.z) * Math.min(12 * dt, 1);

    if (jump && this.grounded) {
      this.verticalSpeed = 7.2;
      this.grounded = false;
    }
    this.verticalSpeed -= 19 * dt;
    this.position.x += this.velocity.x * dt;
    this.position.z += this.velocity.z * dt;
    this.position.y += this.verticalSpeed * dt;
    const groundHeight = groundHeightAt(this.position.x, this.position.z);
    if (this.position.y <= groundHeight) {
      this.position.y = groundHeight;
      this.verticalSpeed = 0;
      this.grounded = true;
    }
    this.root.rotation.y = yaw;
    this.sync();
  }

  private sync() {
    this.root.position.copy(this.position);
  }
}
