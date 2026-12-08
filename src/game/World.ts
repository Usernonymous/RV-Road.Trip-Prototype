import * as THREE from 'three';
import type { Obstacle } from './Vehicle';

export const ROAD_HALF_WIDTH = 4.5;

/** Countryside scene: sky, light, ground, winding road, trees, barns, fences. */
export class World {
  scene = new THREE.Scene();
  roadCurve: THREE.CatmullRomCurve3;
  obstacles: Obstacle[] = [];
  sun: THREE.DirectionalLight;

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
    this.scene.add(sun.target); // target follows the RV so shadows stay local
    this.scene.add(new THREE.HemisphereLight(0xbfe3ff, 0x7cae5e, 0.9));

    this.buildGround();
    this.roadCurve = this.buildRoad();
    this.buildScenery();
    this.buildClouds();
  }

  private buildGround() {
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(1200, 2400),
      new THREE.MeshStandardMaterial({ color: 0x7cb556, roughness: 1 })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.z = 900;
    ground.receiveShadow = true;
    this.scene.add(ground);

    // scattered grass patches for texture
    const patchMat = new THREE.MeshStandardMaterial({ color: 0x8cc463, roughness: 1 });
    for (let i = 0; i < 180; i++) {
      const r = 20 + Math.random() * 520;
      const z = 40 + Math.random() * 1720;
      const patch = new THREE.Mesh(new THREE.CircleGeometry(2 + Math.random() * 5, 7), patchMat);
      patch.rotation.x = -Math.PI / 2;
      patch.position.set((Math.random() < 0.5 ? -1 : 1) * r, 0.02, z);
      this.scene.add(patch);
    }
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

  private addObstacle(x: number, z: number, w: number, d: number) {
    this.obstacles.push({
      min: new THREE.Vector3(x - w / 2, 0, z - d / 2),
      max: new THREE.Vector3(x + w / 2, 0, z + d / 2),
    });
  }

  private buildScenery() {
    const curve = this.roadCurve;

    // Reusable geometries/materials
    const trunkGeo = new THREE.CylinderGeometry(0.35, 0.5, 2.4, 6);
    const leafGeo = new THREE.IcosahedronGeometry(2.2, 0);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x8a5a33, roughness: 1 });
    const leafMats = [
      new THREE.MeshStandardMaterial({ color: 0x4d9141, roughness: 0.9, flatShading: true }),
      new THREE.MeshStandardMaterial({ color: 0x63a84e, roughness: 0.9, flatShading: true }),
      new THREE.MeshStandardMaterial({ color: 0x3e7f3c, roughness: 0.9, flatShading: true }),
    ];
    const barnMat = new THREE.MeshStandardMaterial({ color: 0xc75446, roughness: 0.8 });
    const barnRoofMat = new THREE.MeshStandardMaterial({ color: 0x8e3b34, roughness: 0.8 });
    const houseMat = new THREE.MeshStandardMaterial({ color: 0xf5e6c8, roughness: 0.8 });
    const houseRoofMat = new THREE.MeshStandardMaterial({ color: 0x6d5a48, roughness: 0.8 });
    const fenceMat = new THREE.MeshStandardMaterial({ color: 0xb98b57, roughness: 0.9 });
    const rockMat = new THREE.MeshStandardMaterial({ color: 0x9aa0a6, roughness: 1, flatShading: true });

    const place = (t: number, side: number, dist: number) => {
      const p = curve.getPointAt(t);
      const tan = curve.getTangentAt(t);
      return { x: p.x + tan.z * side * dist, z: p.z - tan.x * side * dist };
    };

    // Trees lining both sides, denser with distance from the road
    for (let i = 0; i < 90; i++) {
      const t = Math.min(0.98, i / 90 + Math.random() * 0.008);
      const side = Math.random() < 0.5 ? -1 : 1;
      const dist = 9 + Math.random() * 55;
      const { x, z } = place(t, side, dist);
      const tree = new THREE.Group();
      const trunk = new THREE.Mesh(trunkGeo, trunkMat);
      trunk.position.y = 1.2;
      trunk.castShadow = true;
      tree.add(trunk);
      const leaves = new THREE.Mesh(leafGeo, leafMats[i % 3]);
      const s = 0.8 + Math.random() * 0.9;
      leaves.position.y = 2.4 + s;
      leaves.scale.setScalar(s);
      leaves.castShadow = true;
      tree.add(leaves);
      tree.position.set(x, 0, z);
      tree.rotation.y = Math.random() * Math.PI * 2;
      this.scene.add(tree);
      this.addObstacle(x, z, 1.4, 1.4);
    }

    // Barns and farmhouses near the road
    const buildings: Array<[number, number, number]> = [
      [0.08, 1, 20], [0.29, -1, 16], [0.55, 1, 26], [0.82, -1, 22],
    ];
    for (const [t, side, dist] of buildings) {
      const { x, z } = place(t, side, dist);
      const isBarn = Math.random() < 0.5;
      const g = new THREE.Group();
      const baseW = isBarn ? 9 : 7;
      const baseH = isBarn ? 5 : 4;
      const baseD = isBarn ? 7 : 6;
      const base = new THREE.Mesh(new THREE.BoxGeometry(baseW, baseH, baseD), isBarn ? barnMat : houseMat);
      base.position.y = baseH / 2;
      base.castShadow = true;
      g.add(base);
      const roof = new THREE.Mesh(new THREE.ConeGeometry(baseW * 0.78, 3, 4), isBarn ? barnRoofMat : houseRoofMat);
      roof.position.y = baseH + 1.5;
      roof.rotation.y = Math.PI / 4;
      roof.castShadow = true;
      g.add(roof);
      const door = new THREE.Mesh(
        new THREE.BoxGeometry(2.2, 2.8, 0.2),
        new THREE.MeshStandardMaterial({ color: 0x6b4a2f, roughness: 0.9 })
      );
      door.position.set(0, 1.4, baseD / 2 + 0.05);
      g.add(door);
      g.position.set(x, 0, z);
      g.rotation.y = Math.atan2(-side * 0.4, 1);
      this.scene.add(g);
      this.addObstacle(x, z, baseW + 1, baseD + 1);
    }

    // Fence segments along part of the road
    const postGeo = new THREE.BoxGeometry(0.18, 1.1, 0.18);
    const railGeo = new THREE.BoxGeometry(2.2, 0.12, 0.06);
    for (let i = 0; i < 40; i++) {
      const t = 0.35 + (i / 40) * 0.14;
      const { x, z } = place(t, -1, 7.5);
      const post = new THREE.Mesh(postGeo, fenceMat);
      post.position.set(x, 0.55, z);
      post.castShadow = true;
      this.scene.add(post);
      const tan = curve.getTangentAt(t);
      const rail = new THREE.Mesh(railGeo, fenceMat);
      rail.position.set(x + tan.x * 1.1, 0.85, z + tan.z * 1.1);
      rail.rotation.y = Math.atan2(tan.x, tan.z) + Math.PI / 2;
      this.scene.add(rail);
    }

    // Rocks and bushes farther out
    for (let i = 0; i < 30; i++) {
      const r = 45 + Math.random() * 130;
      const x = (Math.random() < 0.5 ? -1 : 1) * r;
      const z = 40 + Math.random() * 1720;
      const rock = new THREE.Mesh(leafGeo, rockMat);
      rock.scale.set(0.5 + Math.random(), 0.35 + Math.random() * 0.4, 0.5 + Math.random());
      rock.position.set(x, 0.2, z);
      rock.castShadow = true;
      this.scene.add(rock);
      if (rock.scale.x > 0.9) this.addObstacle(x, z, 1.2, 1.2);
    }
  }

  private buildClouds() {
    const cloudMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, flatShading: true });
    for (let i = 0; i < 14; i++) {
      const cloud = new THREE.Group();
      for (let j = 0; j < 3 + (i % 3); j++) {
        const puff = new THREE.Mesh(new THREE.IcosahedronGeometry(3 + Math.random() * 3, 1), cloudMat);
        puff.position.set(j * 4 - 4, Math.random() * 1.5, Math.random() * 3);
        cloud.add(puff);
      }
      const a = Math.random() * Math.PI * 2;
      const r = 60 + Math.random() * 220;
      cloud.position.set(Math.cos(a) * r, 55 + Math.random() * 35, Math.sin(a) * r);
      this.scene.add(cloud);
    }
  }
}
