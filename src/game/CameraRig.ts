import * as THREE from 'three';

export type CameraMode = 'third' | 'first';

// Behind the RV: the model's cab points +z in local space
const THIRD_OFFSET = new THREE.Vector3(0, 8.0, -20.0);
const FIRST_LOCAL = new THREE.Vector3(0.95, 2.08, 6.25); // driver's seat

/** Chase camera (smoothed) and driver's-seat first-person camera. */
export class CameraRig {
  mode: CameraMode = 'third';
  private camera: THREE.PerspectiveCamera;
  private targetQuat = new THREE.Quaternion();
  private lookTarget = new THREE.Vector3();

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
      // Smooth both camera position and look target to avoid tiny road-following jitters.
      const target = rvRoot.getWorldPosition(new THREE.Vector3());
      this.lookTarget.lerp(target, 1 - Math.exp(-7 * dt));
      this.camera.lookAt(this.lookTarget);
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
      this.lookTarget.copy(rvRoot.getWorldPosition(new THREE.Vector3()));
      this.camera.lookAt(this.lookTarget);
    }
  }
}
