import * as THREE from 'three';
import type { Obstacle } from './Vehicle';

export const ROAD_HALF_WIDTH = 4.5;

/** Steep climbable peaks, kept clear of the road corridor (road |x| <= 52). */
const MOUNTAINS = [
  { x: 300, z: 260, r: 210, h: 85 },
  { x: -310, z: 700, r: 230, h: 100 },
  { x: 295, z: 1120, r: 205, h: 80 },
  { x: -300, z: 1560, r: 220, h: 95 },
] as const;

interface Lake {
  x: number;
  z: number;
  r: number;
  waterY: number;
}

export type BreakableKind = 'crate' | 'hay' | 'cone';

/** Roadside object the RV can plow through instead of stopping at. */
export interface Breakable {
  min: THREE.Vector3;
  max: THREE.Vector3;
  group: THREE.Group;
  kind: BreakableKind;
  broken: boolean;
}

/** Countryside scene: sky, light, ground, winding road, mountains, lakes, trees, barns. */
export class World {
  scene = new THREE.Scene();
  roadCurve: THREE.CatmullRomCurve3;
  obstacles: Obstacle[] = [];
  breakables: Breakable[] = [];
  sun: THREE.DirectionalLight;
  private lakes: Lake[];

  constructor() {
    this.scene.background = new THREE.Color(0x8ed4f7);
    this.scene.fog = new THREE.Fog(0xa8ddf5, 180, 750);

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

    // Lake basins carve the ground below a flat water surface derived from the
    // local hill height, so shores always blend into the terrain naturally.
    this.lakes = [
      { x: -140, z: 420, r: 42 },
      { x: 150, z: 860, r: 38 },
      { x: -160, z: 1300, r: 46 },
      { x: 140, z: 1650, r: 36 },
    ].map((l) => ({ ...l, waterY: this.baseHeight(l.x, l.z) - 1.1 }));

    this.buildGround();
    this.buildWater();
    this.roadCurve = this.buildRoad();
    this.buildCheckpointGates();
    this.buildScenery();
    this.buildBreakables();
    this.buildClouds();
  }

  private baseHeight(x: number, z: number): number {
    // Broad hills with sharper shoulders create visible climbs, crests and long descents.
    return Math.sin(z * 0.0031) * 10.5 + Math.sin(z * 0.0072 + x * 0.009) * 2.4 + Math.sin(x * 0.012) * 1.8;
  }

  getGroundHeight(x: number, z: number): number {
    let h = this.baseHeight(x, z);
    for (const m of MOUNTAINS) {
      const d = Math.hypot(x - m.x, z - m.z);
      if (d >= m.r) continue;
      const t = 1 - THREE.MathUtils.smoothstep(d, m.r * 0.35, m.r);
      // Craggy ledges: gentle sin interference breaks up the smooth cone.
      h += m.h * t * (0.86 + 0.14 * Math.sin(x * 0.048 + z * 0.035) * Math.sin(z * 0.055 - x * 0.021));
    }
    for (const l of this.lakes) {
      const d = Math.hypot(x - l.x, z - l.z);
      if (d >= l.r) continue;
      const basin = 1 - THREE.MathUtils.smoothstep(d, l.r * 0.4, l.r);
      h = THREE.MathUtils.lerp(h, l.waterY - 2.6, basin);
    }
    return h;
  }

  /** Water depth at a point, 0 on dry land. The RV wades in and slows down. */
  getWaterDepth(x: number, z: number): number {
    let depth = 0;
    for (const l of this.lakes) {
      const d = Math.hypot(x - l.x, z - l.z);
      if (d < l.r * 0.98) depth = Math.max(depth, l.waterY - this.getGroundHeight(x, z));
    }
    return depth;
  }

  private buildGround() {
    const width = 1000, depth = 2200, sx = 110, sz = 230;
    const positions: number[] = [], colors: number[] = [], indices: number[] = [];
    const col = new THREE.Color();
    const greenLow = new THREE.Color(0x79a851);
    const greenHigh = new THREE.Color(0x9cc768);
    const rock = new THREE.Color(0x8d9298);
    const snow = new THREE.Color(0xf4f7f9);
    const sand = new THREE.Color(0xd8c78e);
    for (let iz = 0; iz <= sz; iz++) {
      const z = -100 + iz / sz * depth;
      for (let ix = 0; ix <= sx; ix++) {
        const x = -width / 2 + ix / sx * width;
        const h = this.getGroundHeight(x, z) - 0.08;
        positions.push(x, h, z);
        // Meadow green with hash jitter, rock and snow bands up the mountains,
        // sandy shores where the ground meets the water line.
        const jitter = (Math.sin(x * 0.71) * Math.sin(z * 0.83)) * 0.035;
        col.copy(greenLow).lerp(greenHigh, THREE.MathUtils.clamp(0.5 + jitter * 8, 0, 1));
        col.lerp(rock, THREE.MathUtils.smoothstep(h, 22, 40));
        col.lerp(snow, THREE.MathUtils.smoothstep(h, 52, 68));
        for (const l of this.lakes) {
          const d = Math.hypot(x - l.x, z - l.z);
          if (d < l.r * 1.15) {
            const shore = (1 - THREE.MathUtils.smoothstep(d, l.r * 0.85, l.r * 1.15))
              * (1 - THREE.MathUtils.smoothstep(h, l.waterY - 0.2, l.waterY + 1.8));
            col.lerp(sand, shore);
          }
        }
        colors.push(col.r, col.g, col.b);
      }
    }
    for (let iz = 0; iz < sz; iz++) for (let ix = 0; ix < sx; ix++) {
      const a = iz * (sx + 1) + ix, b = a + 1, c = a + sx + 1, d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    const terrain = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
      color: 0xffffff, vertexColors: true, roughness: 1, flatShading: true
    }));
    terrain.receiveShadow = true;
    this.scene.add(terrain);
  }

  private buildWater() {
    const waterMat = new THREE.MeshStandardMaterial({
      color: 0x3f86c9, transparent: true, opacity: 0.74, roughness: 0.15, metalness: 0.05,
    });
    for (const l of this.lakes) {
      const water = new THREE.Mesh(new THREE.CircleGeometry(l.r * 0.98, 40), waterMat);
      water.rotation.x = -Math.PI / 2;
      water.position.set(l.x, l.waterY, l.z);
      this.scene.add(water);
    }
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
      if (this.getWaterDepth(x, z) > 0.15) continue;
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

    // Boulders: a few big ones on the meadows and mountain foothills
    for (let i = 0; i < 30; i++) {
      const r = 45 + Math.random() * 130;
      const x = (Math.random() < 0.5 ? -1 : 1) * r;
      const z = 40 + Math.random() * 1720;
      const rock = new THREE.Mesh(leafGeo, rockMat);
      const s = 0.5 + Math.random();
      rock.scale.set(s, s * 0.7, s);
      rock.position.set(x, this.getGroundHeight(x, z) + 0.2, z);
      rock.castShadow = true;
      this.scene.add(rock);
      if (s > 0.9) this.addObstacle(x, z, 1.2, 1.2);
    }
  }

  /** Crates, hay bales and cones along the shoulder: dodge them or smash through. */
  private buildBreakables() {
    const curve = this.roadCurve;
    const crateMat = new THREE.MeshStandardMaterial({ color: 0x9a6b3f, roughness: 0.85 });
    const crateEdgeMat = new THREE.MeshStandardMaterial({ color: 0x7a5230, roughness: 0.9 });
    const hayMat = new THREE.MeshStandardMaterial({ color: 0xd9b45b, roughness: 1 });
    const coneMat = new THREE.MeshStandardMaterial({ color: 0xe8641e, roughness: 0.6 });
    const coneBaseMat = new THREE.MeshStandardMaterial({ color: 0xcf5a14, roughness: 0.7 });
    const COUNT = 26;

    for (let i = 0; i < COUNT; i++) {
      const t = 0.03 + (i / COUNT) * 0.94;
      if ([0.25, 0.5, 0.75].some((c) => Math.abs(t - c) < 0.015)) continue;
      const side = i % 2 === 0 ? -1 : 1;
      const p = curve.getPointAt(t);
      const tan = curve.getTangentAt(t);
      const sideVec = new THREE.Vector3(tan.z, 0, -tan.x).multiplyScalar(side);
      const dist = 5.6 + Math.random() * 2.2;
      const x = p.x + sideVec.x * dist;
      const z = p.z + sideVec.z * dist;
      const groundY = this.getGroundHeight(x, z);
      const kind: BreakableKind = (['crate', 'hay', 'cone'] as const)[i % 3];
      const g = new THREE.Group();
      g.position.set(x, groundY, z);
      g.rotation.y = Math.atan2(tan.x, tan.z) + (Math.random() - 0.5) * 0.6;

      let halfW = 0.6, halfD = 0.6, halfH = 0.6;
      if (kind === 'crate') {
        const crate = new THREE.Mesh(new THREE.BoxGeometry(1.15, 1.15, 1.15), crateMat);
        crate.position.y = 0.58;
        const band = new THREE.Mesh(new THREE.BoxGeometry(1.19, 0.18, 1.19), crateEdgeMat);
        band.position.y = 0.58;
        crate.castShadow = band.castShadow = true;
        g.add(crate, band);
        halfW = halfD = halfH = 0.6;
      } else if (kind === 'hay') {
        const hay = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, 1.2, 12), hayMat);
        hay.rotation.z = Math.PI / 2;
        hay.rotation.y = Math.PI / 2;
        hay.position.y = 0.75;
        hay.castShadow = true;
        g.add(hay);
        halfW = 0.62; halfD = 0.62; halfH = 0.78;
      } else {
        const cone = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.85, 10), coneMat);
        cone.position.y = 0.5;
        const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.14, 10), coneBaseMat);
        stripe.position.y = 0.42;
        const base = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.07, 0.62), coneBaseMat);
        base.position.y = 0.035;
        cone.castShadow = true;
        g.add(cone, stripe, base);
        halfW = halfD = 0.32; halfH = 0.9;
      }

      this.scene.add(g);
      this.breakables.push({
        min: new THREE.Vector3(x - halfW, groundY, z - halfD),
        max: new THREE.Vector3(x + halfW, groundY + halfH * 2, z + halfD),
        group: g,
        kind,
        broken: false,
      });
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
