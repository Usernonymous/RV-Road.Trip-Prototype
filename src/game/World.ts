import * as THREE from 'three';
import type { Obstacle } from './Vehicle';
import { Terrain, type FlatSpot } from './Terrain';
import { Vegetation } from './Vegetation';
import { Details } from './Details';

export const ROAD_HALF_WIDTH = 4.5;

/**
 * Countryside scene: sky, light, terrain, winding road, vegetation, farms.
 * The road is built first; terrain and everything else are placed around it.
 */
export class World {
  scene = new THREE.Scene();
  roadCurve: THREE.CatmullRomCurve3;
  obstacles: Obstacle[] = [];
  sun: THREE.DirectionalLight;
  terrain: Terrain;

  constructor() {
    this.scene.background = new THREE.Color(0x8ed4f7);
    this.scene.fog = new THREE.Fog(0xa8ddf5, 180, 650);

    const sun = new THREE.DirectionalLight(0xfff3d6, 2.2);
    sun.position.set(60, 90, 40);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.left = -60;
    sun.shadow.camera.right = 60;
    sun.shadow.camera.top = 60;
    sun.shadow.camera.bottom = -60;
    sun.shadow.camera.far = 300;
    this.sun = sun;
    this.scene.add(sun);
    this.scene.add(sun.target);
    this.scene.add(new THREE.HemisphereLight(0xbfe3ff, 0x7cae5e, 0.9));

    this.roadCurve = this.buildRoad();
    const flatSpots: FlatSpot[] = [];
    this.terrain = new Terrain(this.scene, this.roadCurve, flatSpots);
    const vegetation = new Vegetation(this.scene, this.terrain);
    const details = new Details(this.scene, this.terrain, this.roadCurve, flatSpots);
    this.obstacles.push(...vegetation.obstacles, ...details.obstacles);
  }

  private buildRoad(): THREE.CatmullRomCurve3 {
    // An open, forward-moving country route. The curve is deliberately not closed:
    // the first playable stretch is long enough to feel like a journey, not a loop.
    const pts: THREE.Vector3[] = [];
    const N = 46;
    for (let i = 0; i < N; i++) {
      const z = i * 42;
      const x = Math.sin(i * 0.31) * 34 + Math.sin(i * 0.11) * 18;
      pts.push(new THREE.Vector3(x, 0, z));
    }
    const curve = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.45);

    const SEGMENTS = 900;
    const positions: number[] = [];
    const uvs: number[] = [];
    const up = new THREE.Vector3(0, 1, 0);
    const tangent = new THREE.Vector3();
    const side = new THREE.Vector3();
    const p = new THREE.Vector3();
    for (let i = 0; i <= SEGMENTS; i++) {
      const t = i / SEGMENTS;
      curve.getPointAt(t, p);
      curve.getTangentAt(t, tangent);
      side.crossVectors(up, tangent).normalize().multiplyScalar(ROAD_HALF_WIDTH);
      positions.push(p.x - side.x, 0.05, p.z - side.z);
      positions.push(p.x + side.x, 0.05, p.z + side.z);
      uvs.push(0, t * 120, 1, t * 120);
    }
    const indices: number[] = [];
    for (let i = 0; i < SEGMENTS; i++) {
      const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
      indices.push(a, c, b, b, c, d);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    const road = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0x393d43, roughness: 0.88 }));
    road.receiveShadow = true;
    this.scene.add(road);

    // Use narrow 3D strips aligned to each road tangent; this avoids the
    // diagonal/sideways dash rotation problem from the old plane-based markings.
    const dashMat = new THREE.MeshStandardMaterial({ color: 0xf4e7a2, roughness: 0.75 });
    const dashGeo = new THREE.BoxGeometry(0.16, 0.035, 2.7);
    const forward = new THREE.Vector3(0, 0, 1);
    for (let i = 0; i < 360; i++) {
      const t = (i + 0.5) / 360;
      curve.getPointAt(t, p);
      curve.getTangentAt(t, tangent).setY(0).normalize();
      const dash = new THREE.Mesh(dashGeo, dashMat);
      dash.position.set(p.x, 0.085, p.z);
      dash.quaternion.setFromUnitVectors(forward, tangent);
      this.scene.add(dash);
    }

    // Subtle road-edge lines improve readability at speed.
    const edgeMat = new THREE.MeshStandardMaterial({ color: 0xd7d2bd, roughness: 0.8 });
    for (const sideSign of [-1, 1]) {
      const edgeGeo = new THREE.BufferGeometry();
      const edgePositions: number[] = [];
      for (let i = 0; i <= SEGMENTS; i++) {
        const t = i / SEGMENTS;
        curve.getPointAt(t, p);
        curve.getTangentAt(t, tangent);
        side.crossVectors(up, tangent).normalize().multiplyScalar(ROAD_HALF_WIDTH - 0.22);
        edgePositions.push(p.x + side.x * sideSign, 0.075, p.z + side.z * sideSign);
      }
      edgeGeo.setAttribute('position', new THREE.Float32BufferAttribute(edgePositions, 3));
      const edge = new THREE.Line(edgeGeo, edgeMat);
      this.scene.add(edge);
    }
    return curve;
  }
}
