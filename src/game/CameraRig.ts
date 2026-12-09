import * as THREE from 'three';

export type CameraMode = 'third' | 'first';

// The RV's cab points +Z in local space.
const THIRD_OFFSET = new THREE.Vector3(0, 8.0, -20.0);
const THIRD_LOOK = new THREE.Vector3(0, 2.1, 5.0);
const FIRST_LOCAL = new THREE.Vector3(0.95, 2.08, 6.25);

export class CameraRig {
  mode: CameraMode = 'third';
  private camera: THREE.PerspectiveCamera;
  private targetQuat = new THREE.Quaternion();
  private desiredQuat = new THREE.Quaternion();
  private lookCamera = new THREE.PerspectiveCamera();
  private lookTarget = new THREE.Vector3();
  private initialized = false;

  constructor(camera: THREE.PerspectiveCamera) {
    this.camera = camera;
  }

  toggle() {
    this.mode = this.mode === 'third' ? 'first' : 'third';
    this.initialized = false;
  }

  update(rvRoot: THREE.Object3D, dt: number) {
    const alpha = 1 - Math.exp(-(this.mode === 'first' ? 18 : 7) * Math.min(dt, 0.05));
    const worldQuat = rvRoot.getWorldQuaternion(this.targetQuat);
    if (this.mode === 'first') {
      const pos = FIRST_LOCAL.clone().applyMatrix4(rvRoot.matrixWorld);
      this.camera.position.lerp(pos, 1 - Math.exp(-22 * Math.min(dt, 0.05)));
      this.camera.quaternion.slerp(worldQuat, 1 - Math.exp(-18 * Math.min(dt, 0.05)));
      this.initialized = true;
      return;
    }

    // Both chase-camera position AND aim are transformed by the RV's full
    // pitch/yaw/roll, so the horizon follows climbs, drops and banked corners.
    const desiredPosition = THIRD_OFFSET.clone().applyMatrix4(rvRoot.matrixWorld);
    const desiredTarget = THIRD_LOOK.clone().applyMatrix4(rvRoot.matrixWorld);
    if (!this.initialized) {
      this.camera.position.copy(desiredPosition);
      this.lookTarget.copy(desiredTarget);
      this.initialized = true;
    } else {
      this.camera.position.lerp(desiredPosition, alpha);
      this.lookTarget.lerp(desiredTarget, 1 - Math.exp(-10 * Math.min(dt, 0.05)));
    }
    // Use a Camera, not a plain Object3D: cameras look down local -Z,
    // while a generic Object3D's lookAt orientation faces the opposite way.
    this.lookCamera.position.copy(this.camera.position);
    this.lookCamera.lookAt(this.lookTarget);
    this.desiredQuat.copy(this.lookCamera.quaternion);
    this.camera.quaternion.slerp(this.desiredQuat, 1 - Math.exp(-12 * Math.min(dt, 0.05)));
  }

  snap(rvRoot: THREE.Object3D) {
    rvRoot.updateMatrixWorld(true);
    if (this.mode === 'first') {
      this.camera.position.copy(FIRST_LOCAL).applyMatrix4(rvRoot.matrixWorld);
      this.camera.quaternion.copy(rvRoot.getWorldQuaternion(this.targetQuat));
    } else {
      this.camera.position.copy(THIRD_OFFSET).applyMatrix4(rvRoot.matrixWorld);
      this.lookTarget.copy(THIRD_LOOK).applyMatrix4(rvRoot.matrixWorld);
      this.camera.lookAt(this.lookTarget);
    }
    this.initialized = true;
  }
}
