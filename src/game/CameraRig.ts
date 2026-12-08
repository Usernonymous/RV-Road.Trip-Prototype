import * as THREE from 'three';

export type CameraMode = 'third' | 'first';

// Behind the RV: the model's cab points +z in local space
const THIRD_OFFSET = new THREE.Vector3(0, 6.5, -14.5);
const FIRST_LOCAL = new THREE.Vector3(0.48, 1.95, 4.65); // driver's seat

/** Chase camera (smoothed) and driver's-seat first-person camera. */
export class CameraRig {
  mode: CameraMode = 'third';
  private camera: THREE.PerspectiveCamera;
  private targetQuat = new THREE.Quaternion();

  constructor(camera: THREE.PerspectiveCamera) {
    this.camera = camera;
  }

  toggle() {
    this.mode = this.mode === 'third' ? 'first' : 'third';
  }

  /** Call every frame with the RV's world transform (body root, not the physics box). */
  update(rvRoot: THREE.Object3D, dt: number) {
    const pos = new THREE.Vector3();
    const quat = new THREE.Quaternion();

    if (this.mode === 'first') {
      pos.copy(FIRST_LOCAL).applyMatrix4(rvRoot.matrixWorld);
      quat.copy(rvRoot.getWorldQuaternion(this.targetQuat));
      this.camera.position.lerp(pos, 1 - Math.exp(-40 * dt));
      this.camera.quaternion.slerp(quat, 1 - Math.exp(-40 * dt));
    } else {
      pos.copy(THIRD_OFFSET).applyMatrix4(rvRoot.matrixWorld);
      this.camera.position.lerp(pos, 1 - Math.exp(-5 * dt));
      // keep the RV in frame rather than rigidly locked
      this.camera.lookAt(rvRoot.getWorldPosition(new THREE.Vector3()));
    }
  }

  snap(rvRoot: THREE.Object3D) {
    const pos = new THREE.Vector3();
    if (this.mode === 'first') {
      pos.copy(FIRST_LOCAL).applyMatrix4(rvRoot.matrixWorld);
      this.camera.position.copy(pos);
      this.camera.quaternion.copy(rvRoot.getWorldQuaternion(this.targetQuat));
    } else {
      pos.copy(THIRD_OFFSET).applyMatrix4(rvRoot.matrixWorld);
      this.camera.position.copy(pos);
      this.camera.lookAt(rvRoot.getWorldPosition(new THREE.Vector3()));
    }
  }
}
