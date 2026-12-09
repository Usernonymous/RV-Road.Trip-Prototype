import * as THREE from 'three';
import type { Obstacle } from './Vehicle';

export const ROAD_HALF_WIDTH = 4.5;

/** Countryside scene: sky, light, ground, winding road, trees, barns, fences. */
export class World {
  scene = new THREE.Scene();
  roadCurve: THREE.CatmullRomCurve3;
  obstacles: Obstacle[] = [];
  sun: THREE.DirectionalLight;
  private roadSamples: THREE.Vector3[] = [];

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
    this.buildCheckpointGates();
    this.buildScenery();
    this.buildClouds();
  }

  getGroundHeight(x: number, z: number): number {
    // Broad hills with sharper shoulders create visible climbs, crests and long descents.
    return Math.sin(z * 0.0031) * 10.5 + Math.sin(z * 0.0072 + x * 0.009) * 2.4 + Math.sin(x * 0.012) * 1.8;
  }

  private buildGround() {
    const width = 1000, depth = 2200, sx = 90, sz = 190;
    const positions: number[] = [], indices: number[] = [];
    for (let iz = 0; iz <= sz; iz++) {
      const z = -100 + iz / sz * depth;
      for (let ix = 0; ix <= sx; ix++) {
        const x = -width / 2 + ix / sx * width;
        positions.push(x, this.getGroundHeight(x, z) - 0.08, z);
      }
    }
    for (let iz = 0; iz < sz; iz++) for (let ix = 0; ix < sx; ix++) {
      const a = iz * (sx + 1) + ix, b = a + 1, c = a + sx + 1, d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    const terrain = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
      color: 0x78a94f, roughness: 1, flatShading: true
    }));
    terrain.receiveShadow = true;
    this.scene.add(terrain);
  }

  private buildRoad(): THREE.CatmullRomCurve3 {
    const pts: THREE.Vector3[] = [];
    const N = 46;
    for (let i = 0; i < N; i++) {
      const z = i * 42;
      const x = Math.sin(i * 0.31) * 34 + Math.sin(i * 0.11) * 18;
      pts.push(new THREE.Vector3(x, this.getGroundHeight(x, z) + 0.16, z));
    }
    const curve = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.45);
    const SEGMENTS = 1100;
    const positions: number[] = [], uvs: number[] = [], indices: number[] = [];
    const up = new THREE.Vector3(0, 1, 0), tangent = new THREE.Vector3();
    const side = new THREE.Vector3(), p = new THREE.Vector3();
    for (let i = 0; i <= SEGMENTS; i++) {
      const t = i / SEGMENTS;
      curve.getPointAt(t, p); curve.getTangentAt(t, tangent);
      side.crossVectors(up, tangent).normalize().multiplyScalar(ROAD_HALF_WIDTH);
      positions.push(p.x - side.x, p.y - side.y, p.z - side.z, p.x + side.x, p.y + side.y, p.z + side.z);
      uvs.push(0, t * 85, 1, t * 85);
    }
    for (let i = 0; i < SEGMENTS; i++) {
      const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
      indices.push(a, c, b, b, c, d);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices); geo.computeVertexNormals();
    const road = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
      color: 0x987044, roughness: 1, flatShading: true, side: THREE.DoubleSide
    }));
    road.receiveShadow = true; this.scene.add(road);

    const rutMat = new THREE.MeshStandardMaterial({ color: 0x725333, roughness: 1, side: THREE.DoubleSide });
    for (const offset of [-1.15, 1.15]) {
      const rp: number[] = [], ri: number[] = [];
      for (let i = 0; i <= SEGMENTS; i++) {
        const t = i / SEGMENTS;
        curve.getPointAt(t, p); curve.getTangentAt(t, tangent);
        side.crossVectors(up, tangent).normalize();
        const cx = p.x + side.x * offset, cy = p.y + side.y * offset + 0.018, cz = p.z + side.z * offset;
        rp.push(cx - side.x * 0.13, cy - side.y * 0.13, cz - side.z * 0.13);
        rp.push(cx + side.x * 0.13, cy + side.y * 0.13, cz + side.z * 0.13);
        if (i < SEGMENTS) { const n = i * 2; ri.push(n, n + 2, n + 1, n + 1, n + 2, n + 3); }
      }
      const rg = new THREE.BufferGeometry();
      rg.setAttribute('position', new THREE.Float32BufferAttribute(rp, 3));
      rg.setIndex(ri); rg.computeVertexNormals();
      this.scene.add(new THREE.Mesh(rg, rutMat));
    }
    return curve;
  }

  /** Bright roadside arches make the three automatic progress checkpoints easy to spot. */
  private buildCheckpointGates() {
    const postMaterial = new THREE.MeshStandardMaterial({
      color: 0x36c8c2, roughness: 0.55, metalness: 0.12,
      emissive: 0x073d3a, emissiveIntensity: 0.35,
    });
    const beamMaterial = new THREE.MeshStandardMaterial({
      color: 0xf3d27a, roughness: 0.65, emissive: 0x4a2c08, emissiveIntensity: 0.18,
    });
    const postGeometry = new THREE.BoxGeometry(0.55, 5.2, 0.55);
    const beamGeometry = new THREE.BoxGeometry(10.2, 0.55, 0.65);
    for (const t of [0.25, 0.5, 0.75]) {
      const point = this.roadCurve.getPointAt(t);
      const tangent = this.roadCurve.getTangentAt(t);
      const gate = new THREE.Group();
      for (const side of [-1, 1]) {
        const post = new THREE.Mesh(postGeometry, postMaterial);
        post.position.set(side * (ROAD_HALF_WIDTH + 0.7), 2.6, 0);
        post.castShadow = true;
        gate.add(post);
      }
      const beam = new THREE.Mesh(beamGeometry, beamMaterial);
      beam.position.y = 5.2;
      beam.castShadow = true;
      gate.add(beam);
      gate.position.set(point.x, point.y, point.z);
      gate.rotation.y = Math.atan2(tangent.x, tangent.z);
      this.scene.add(gate);
    }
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
    for (let i = 0; i < 280; i++) {
      const t = Math.min(0.985, i / 280 + Math.random() * 0.003);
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
      tree.position.set(x, this.getGroundHeight(x, z), z);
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
      g.position.set(x, this.getGroundHeight(x, z), z);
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
      post.position.set(x, this.getGroundHeight(x, z) + 0.55, z);
      post.castShadow = true;
      this.scene.add(post);
      const tan = curve.getTangentAt(t);
      const rail = new THREE.Mesh(railGeo, fenceMat);
      rail.position.set(x + tan.x * 1.1, this.getGroundHeight(x, z) + 0.85, z + tan.z * 1.1);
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
      rock.position.set(x, this.getGroundHeight(x, z) + 0.2, z);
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
