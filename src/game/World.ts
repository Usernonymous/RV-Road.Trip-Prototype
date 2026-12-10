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
    this.scene.fog = new THREE.Fog(0xa8ddf5, 260, 1050);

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
    this.buildWaterFeatures();
    this.buildMountains();
    this.buildClouds();
  }

  getGroundHeight(x: number, z: number): number {
    // Layered foothills, long mountain shoulders and sharper ridge crossings.
    // The route deliberately climbs and drops rather than staying on a flat plane.
    // Broad landforms create long climbs, bowls and ridgelines.
    const rolling = Math.sin(z * 0.0027) * 26 + Math.sin((z + x * 0.42) * 0.0048) * 12;
    const crossHills = Math.sin(x * 0.008) * 12 + Math.sin((x + z) * 0.0055) * 7;
    const foothillRidges = Math.sin(z * 0.0105 + x * 0.007) * 5.5;
    const passOne = 50 * Math.exp(-Math.pow((z - 470) / 180, 2));
    const passTwo = 72 * Math.exp(-Math.pow((z - 1050) / 210, 2));
    const passThree = 58 * Math.exp(-Math.pow((z - 1590) / 190, 2));
    const valleyOne = -22 * Math.exp(-Math.pow((z - 790) / 125, 2));
    const valleyTwo = -18 * Math.exp(-Math.pow((z - 1370) / 150, 2));
    // Fine undulations keep the ground from reading as a smooth mathematical wave.
    const detail = Math.sin(x * 0.022 + z * 0.017) * 1.35 + Math.cos(x * 0.019 - z * 0.014) * 1.1;
    return rolling + crossHills + foothillRidges + passOne + passTwo + passThree + valleyOne + valleyTwo + detail;
  }

  private buildGround() {
    const width = 1600, depth = 2500, sx = 320, sz = 650;
    const positions: number[] = [], colors: number[] = [], indices: number[] = [];
    const grassA = new THREE.Color(0x6f9d49), grassB = new THREE.Color(0x89ad58), dryEarth = new THREE.Color(0xb69a68), stone = new THREE.Color(0x8b8b78);
    for (let iz = 0; iz <= sz; iz++) {
      const z = -250 + iz / sz * depth;
      for (let ix = 0; ix <= sx; ix++) {
        const x = -width / 2 + ix / sx * width;
        const height = this.getGroundHeight(x, z);
        positions.push(x, height - 0.08, z);
        const patch = Math.sin(x * 0.027 + z * 0.013) * Math.cos(z * 0.021 - x * 0.009);
        const slopeX = this.getGroundHeight(x + 3, z) - this.getGroundHeight(x - 3, z);
        const slopeZ = this.getGroundHeight(x, z + 3) - this.getGroundHeight(x, z - 3);
        const slope = Math.hypot(slopeX, slopeZ) / 6;
        const tint = slope > 0.62 || height > 92
          ? stone
          : patch > 0.58
            ? dryEarth
            : (patch < -0.28 ? grassA : grassB);
        colors.push(tint.r, tint.g, tint.b);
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

  private buildRoad(): THREE.CatmullRomCurve3 {
    const pts: THREE.Vector3[] = [];
    const N = 58;
    for (let i = 0; i < N; i++) {
      const t = i / (N - 1);
      const z = i * 34;
      // Alternating tighter bends create linked left/right corners instead of
      // one gentle sine-wave road.
      const x = Math.sin(i * 0.39) * 52 + Math.sin(i * 0.17) * 30
        + Math.sin(i * 0.73) * 14 + Math.sin(i * 0.095) * 20
        + Math.sin(i * 1.07) * 7;
      // The road follows the terrain exactly, so climbs and drops are part of the
      // actual route rather than a floating mesh laid over a flat world.
      const roadElevation = this.getGroundHeight(x, z) + 0.16;
      pts.push(new THREE.Vector3(x, roadElevation, z));
    }
    const curve = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.5);
    const SEGMENTS = 1400;
    const positions: number[] = [], uvs: number[] = [], indices: number[] = [];
    const shoulderPositions: number[] = [], shoulderIndices: number[] = [];
    const up = new THREE.Vector3(0, 1, 0), tangent = new THREE.Vector3();
    const side = new THREE.Vector3(), p = new THREE.Vector3();
    for (let i = 0; i <= SEGMENTS; i++) {
      const t = i / SEGMENTS;
      curve.getPointAt(t, p); curve.getTangentAt(t, tangent);
      side.crossVectors(up, tangent).normalize();
      // Subtle changing cross-slope gives the road camber and slanted sections.
      const bank = Math.sin(t * Math.PI * 18) * 0.085 + Math.sin(t * Math.PI * 6) * 0.045;
      positions.push(p.x - side.x * ROAD_HALF_WIDTH, p.y - side.y * ROAD_HALF_WIDTH - bank * ROAD_HALF_WIDTH, p.z - side.z * ROAD_HALF_WIDTH);
      positions.push(p.x + side.x * ROAD_HALF_WIDTH, p.y + side.y * ROAD_HALF_WIDTH + bank * ROAD_HALF_WIDTH, p.z + side.z * ROAD_HALF_WIDTH);
      // Narrow gravel shoulders give the road a believable transition into the grass.
      for (const sign of [-1, 1]) {
        const inner = ROAD_HALF_WIDTH - 0.03;
        const outer = ROAD_HALF_WIDTH + 2.0;
        const innerY = p.y + sign * (side.y * inner + bank * inner);
        const outerY = p.y + sign * (side.y * outer + bank * outer);
        shoulderPositions.push(
          p.x + side.x * sign * inner, innerY + 0.025, p.z + side.z * sign * inner,
          p.x + side.x * sign * outer, outerY + 0.025, p.z + side.z * sign * outer
        );
      }
      uvs.push(0, t * 105, 1, t * 105);
    }
    for (let i = 0; i < SEGMENTS; i++) {
      const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
      indices.push(a, c, b, b, c, d);
    }
    for (let i = 0; i < SEGMENTS; i++) {
      for (let sideIndex = 0; sideIndex < 2; sideIndex++) {
        const n = i * 4 + sideIndex * 2;
        shoulderIndices.push(n, n + 2, n + 1, n + 1, n + 2, n + 3);
      }
    }
    const shoulderGeo = new THREE.BufferGeometry();
    shoulderGeo.setAttribute('position', new THREE.Float32BufferAttribute(shoulderPositions, 3));
    shoulderGeo.setIndex(shoulderIndices);
    shoulderGeo.computeVertexNormals();
    const shoulder = new THREE.Mesh(shoulderGeo, new THREE.MeshStandardMaterial({
      color: 0x786c59, roughness: 1, side: THREE.DoubleSide
    }));
    shoulder.receiveShadow = true;
    this.scene.add(shoulder);

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices); geo.computeVertexNormals();
    const road = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
      color: 0x987044, roughness: 1, flatShading: true, side: THREE.DoubleSide
    }));
    road.receiveShadow = true; this.scene.add(road);

    // Shallow creek crossings sit across the road as visible water hazards.
    const waterMat = new THREE.MeshStandardMaterial({
      color: 0x168fc4, roughness: 0.08, metalness: 0.04,
      transparent: true, opacity: 0.92, depthWrite: false, side: THREE.DoubleSide
    });
    for (const t of [0.235, 0.575, 0.865]) {
      const point = curve.getPointAt(t);
      const tangent = curve.getTangentAt(t).normalize();
      const water = new THREE.Mesh(new THREE.BoxGeometry(ROAD_HALF_WIDTH * 2.05, 0.045, 7.5), waterMat);
      water.position.copy(point).add(new THREE.Vector3(0, 0.045, 0));
      water.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), tangent);
      water.receiveShadow = true;
      this.scene.add(water);
    }

    // Clear turquoise creek pools and sturdy timber bridges at each crossing.
    const bridgeWood = new THREE.MeshStandardMaterial({ color: 0x9b7048, roughness: 0.92 });
    const bridgeRail = new THREE.MeshStandardMaterial({ color: 0x68482f, roughness: 0.86 });
    for (const t of [0.235, 0.575, 0.865]) {
      const point = curve.getPointAt(t);
      const tangent = curve.getTangentAt(t).normalize();
      const bridge = new THREE.Group();
      const deck = new THREE.Mesh(new THREE.BoxGeometry(12.4, 0.42, 12.5), bridgeWood);
      deck.position.y = 0.2; deck.receiveShadow = true; deck.castShadow = true; bridge.add(deck);
      for (let i = 0; i < 13; i++) {
        const plank = new THREE.Mesh(new THREE.BoxGeometry(12.25, 0.035, 0.82), bridgeRail);
        plank.position.set(0, 0.43, -5.8 + i * 0.96); bridge.add(plank);
      }
      for (const side of [-1, 1]) {
        for (const z of [-5.4, 0, 5.4]) {
          const post = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.05, 0.22), bridgeRail);
          post.position.set(side * 5.75, 0.88, z); post.castShadow = true; bridge.add(post);
        }
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 11.4), bridgeRail);
        rail.position.set(side * 5.75, 1.24, 0); bridge.add(rail);
      }
      bridge.position.set(point.x, point.y + 0.05, point.z);
      bridge.rotation.y = Math.atan2(tangent.x, tangent.z);
      this.scene.add(bridge);
      const pool = new THREE.Mesh(new THREE.CircleGeometry(10.5, 40), waterMat);
      pool.rotation.x = -Math.PI / 2;
      pool.scale.set(1.25, 0.8, 1);
      pool.position.set(point.x, point.y - 0.38, point.z);
      this.scene.add(pool);
    }

    // Two worn wheel ruts make the road surface read as a travelled dirt track.
    const rutMat = new THREE.MeshStandardMaterial({ color: 0x725333, roughness: 1, side: THREE.DoubleSide });
    for (const offset of [-1.15, 1.15]) {
      const rp: number[] = [], ri: number[] = [];
      for (let i = 0; i <= SEGMENTS; i++) {
        const t = i / SEGMENTS;
        curve.getPointAt(t, p); curve.getTangentAt(t, tangent);
        side.crossVectors(up, tangent).normalize();
        const cx = p.x + side.x * offset, cy = p.y + side.y * offset + 0.035, cz = p.z + side.z * offset;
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
    for (let i = 0; i < 720; i++) {
      const t = Math.min(0.985, i / 720 + Math.random() * 0.002);
      const side = Math.random() < 0.5 ? -1 : 1;
      const dist = 10 + Math.random() * 72;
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

    // Instanced pines and shrubs add dense forest depth without thousands of draw calls.
    const pineCount = 280;
    const pineTrunk = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.22, 0.34, 2.8, 7),
      new THREE.MeshStandardMaterial({ color: 0x765039, roughness: 1 }),
      pineCount
    );
    const pineLower = new THREE.InstancedMesh(
      new THREE.ConeGeometry(2.15, 4.8, 7),
      new THREE.MeshStandardMaterial({ color: 0x285c3e, roughness: 0.96, flatShading: true }),
      pineCount
    );
    const pineUpper = new THREE.InstancedMesh(
      new THREE.ConeGeometry(1.65, 4.0, 7),
      new THREE.MeshStandardMaterial({ color: 0x39784a, roughness: 0.96, flatShading: true }),
      pineCount
    );
    const pineDummy = new THREE.Object3D();
    for (let i = 0; i < pineCount; i++) {
      const t = Math.random() * 0.98;
      const side = Math.random() < 0.5 ? -1 : 1;
      const dist = 22 + Math.random() * 105;
      const { x, z } = place(t, side, dist);
      const y = this.getGroundHeight(x, z);
      const scale = 0.85 + Math.random() * 1.0;
      const rotation = Math.random() * Math.PI * 2;
      pineDummy.rotation.set(0, rotation, 0);
      pineDummy.scale.setScalar(scale);
      pineDummy.position.set(x, y + 1.35 * scale, z);
      pineDummy.updateMatrix();
      pineTrunk.setMatrixAt(i, pineDummy.matrix);
      pineDummy.position.set(x, y + 3.0 * scale, z);
      pineDummy.updateMatrix();
      pineLower.setMatrixAt(i, pineDummy.matrix);
      pineDummy.position.set(x, y + 5.45 * scale, z);
      pineDummy.updateMatrix();
      pineUpper.setMatrixAt(i, pineDummy.matrix);
    }
    pineTrunk.instanceMatrix.needsUpdate = true;
    pineLower.instanceMatrix.needsUpdate = true;
    pineUpper.instanceMatrix.needsUpdate = true;
    pineTrunk.castShadow = true;
    pineLower.castShadow = true;
    pineUpper.castShadow = true;
    this.scene.add(pineTrunk, pineLower, pineUpper);

    const shrubCount = 520;
    const shrubs = new THREE.InstancedMesh(
      new THREE.IcosahedronGeometry(1.0, 1),
      new THREE.MeshStandardMaterial({ color: 0x5b9149, roughness: 1, flatShading: true }),
      shrubCount
    );
    for (let i = 0; i < shrubCount; i++) {
      const t = Math.random() * 0.99;
      const side = Math.random() < 0.5 ? -1 : 1;
      const dist = 8 + Math.random() * 58;
      const { x, z } = place(t, side, dist);
      const scale = 0.45 + Math.random() * 1.15;
      pineDummy.position.set(x, this.getGroundHeight(x, z) + scale * 0.45, z);
      pineDummy.rotation.set(Math.random() * 0.18, Math.random() * Math.PI * 2, Math.random() * 0.18);
      pineDummy.scale.set(scale * 1.35, scale * 0.8, scale);
      pineDummy.updateMatrix();
      shrubs.setMatrixAt(i, pineDummy.matrix);
    }
    shrubs.instanceMatrix.needsUpdate = true;
    shrubs.receiveShadow = true;
    this.scene.add(shrubs);

    // Fallen timber and boulders sit partly on the shoulder as hazards to steer around.
    const hazardRockMat = new THREE.MeshStandardMaterial({ color: 0x777d7e, roughness: 1, flatShading: true });
    const logMat = new THREE.MeshStandardMaterial({ color: 0x765033, roughness: 1 });
    for (const [t, side, offset] of [[0.14, 1, 3.7], [0.38, -1, 3.5], [0.69, 1, 3.8], [0.93, -1, 3.6]] as Array<[number, number, number]>) {
      const p = curve.getPointAt(t);
      const tan = curve.getTangentAt(t);
      const x = p.x + tan.z * side * offset;
      const z = p.z - tan.x * side * offset;
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(1.15, 0), hazardRockMat);
      rock.position.set(x, this.getGroundHeight(x, z) + 0.72, z);
      rock.scale.set(1.25, 0.8, 1.15);
      rock.castShadow = true;
      this.scene.add(rock);
      this.addObstacle(x, z, 1.8, 1.8);
    }
    for (const [t, side] of [[0.27, -1], [0.52, 1], [0.77, -1]] as Array<[number, number]>) {
      const p = curve.getPointAt(t);
      const tan = curve.getTangentAt(t);
      const x = p.x + tan.z * side * 2.4;
      const z = p.z - tan.x * side * 2.4;
      const log = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 5.2, 8), logMat);
      log.position.set(x, this.getGroundHeight(x, z) + 0.3, z);
      log.rotation.set(0, Math.atan2(tan.x, tan.z), Math.PI / 2);
      log.castShadow = true;
      this.scene.add(log);
      this.addObstacle(x, z, 4.8, 0.8);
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
    for (let i = 0; i < 115; i++) {
      const r = 48 + Math.random() * 190;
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


  /** A winding mountain stream adds a strong visual landmark beside the road. */
  private buildWaterFeatures() {
    const points: THREE.Vector3[] = [];
    const count = 96;
    for (let i = 0; i <= count; i++) {
      const t = i / count;
      const roadPoint = this.roadCurve.getPointAt(t);
      const tangent = this.roadCurve.getTangentAt(t);
      const side = new THREE.Vector3(tangent.z, 0, -tangent.x).normalize();
      const distance = 58 + Math.sin(t * Math.PI * 5.5) * 13 + Math.sin(t * Math.PI * 13) * 5;
      const x = roadPoint.x + side.x * distance;
      const z = roadPoint.z + side.z * distance;
      points.push(new THREE.Vector3(x, this.getGroundHeight(x, z) + 0.06, z));
    }
    const streamCurve = new THREE.CatmullRomCurve3(points, false, 'catmullrom', 0.45);
    const streamSegments = 1100;
    const streamPositions: number[] = [];
    const streamIndices: number[] = [];
    const tangent = new THREE.Vector3();
    const side = new THREE.Vector3();
    const point = new THREE.Vector3();
    for (let i = 0; i <= streamSegments; i++) {
      const t = i / streamSegments;
      streamCurve.getPointAt(t, point);
      streamCurve.getTangentAt(t, tangent);
      side.set(tangent.z, 0, -tangent.x).normalize();
      const leftX = point.x - side.x * 2.4;
      const leftZ = point.z - side.z * 2.4;
      const rightX = point.x + side.x * 2.4;
      const rightZ = point.z + side.z * 2.4;
      streamPositions.push(
        leftX, this.getGroundHeight(leftX, leftZ) + 0.045, leftZ,
        rightX, this.getGroundHeight(rightX, rightZ) + 0.045, rightZ
      );
      if (i < streamSegments) {
        const n = i * 2;
        streamIndices.push(n, n + 2, n + 1, n + 1, n + 2, n + 3);
      }
    }
    const streamGeometry = new THREE.BufferGeometry();
    streamGeometry.setAttribute('position', new THREE.Float32BufferAttribute(streamPositions, 3));
    streamGeometry.setIndex(streamIndices);
    streamGeometry.computeVertexNormals();
    const stream = new THREE.Mesh(
      streamGeometry,
      new THREE.MeshStandardMaterial({
        color: 0x36b9d1,
        roughness: 0.2,
        metalness: 0.08,
        emissive: 0x06313b,
        emissiveIntensity: 0.12,
        side: THREE.DoubleSide,
      })
    );
    stream.receiveShadow = true;
    this.scene.add(stream);

    // Pale gravel bars and boulders break up the banks so the stream feels natural.
    const bankRock = new THREE.MeshStandardMaterial({ color: 0x9b9b88, roughness: 1, flatShading: true });
    for (let i = 0; i < 54; i++) {
      const t = (i + 0.5) / 54;
      const p = streamCurve.getPointAt(t);
      const streamTangent = streamCurve.getTangentAt(t);
      const bankSide = i % 2 === 0 ? -1 : 1;
      const rock = new THREE.Mesh(
        new THREE.DodecahedronGeometry(0.7 + (i % 4) * 0.22, 0),
        bankRock
      );
      const x = p.x + streamTangent.z * bankSide * (2.8 + (i % 3) * 0.7);
      const z = p.z - streamTangent.x * bankSide * (2.8 + (i % 3) * 0.7);
      rock.position.set(x, this.getGroundHeight(x, z) + 0.25, z);
      rock.scale.set(1.2, 0.75, 1.05);
      rock.castShadow = true;
      this.scene.add(rock);
    }
  }

  /** Large stylized mountain ranges frame the road and remain visible above the hills. */
  private buildMountains() {
    const mountainMats = [
      new THREE.MeshStandardMaterial({ color: 0x667b70, roughness: 1, flatShading: true }),
      new THREE.MeshStandardMaterial({ color: 0x7e8b83, roughness: 1, flatShading: true }),
      new THREE.MeshStandardMaterial({ color: 0x536b62, roughness: 1, flatShading: true }),
    ];
    const snowMat = new THREE.MeshStandardMaterial({ color: 0xe8f0ed, roughness: 1, flatShading: true });
    const curve = this.roadCurve;

    // Stagger peaks along both sides of the full drive so the landscape has a clear horizon.
    for (let i = 0; i < 76; i++) {
      const t = Math.min(0.985, (i / 76) + Math.random() * 0.006);
      const side = i % 2 === 0 ? -1 : 1;
      const point = curve.getPointAt(t);
      const tangent = curve.getTangentAt(t);
      const distance = 105 + Math.random() * 205;
      const x = point.x + tangent.z * side * distance;
      const z = point.z - tangent.x * side * distance;
      const height = 48 + Math.random() * 92;
      const radius = 34 + Math.random() * 42;
      const mountain = new THREE.Mesh(
        new THREE.ConeGeometry(radius, height, 7 + (i % 3), 2),
        mountainMats[i % mountainMats.length]
      );
      mountain.position.set(x, this.getGroundHeight(x, z) + height * 0.48, z);
      mountain.rotation.y = Math.random() * Math.PI * 2;
      mountain.scale.set(1, 1, 0.82 + Math.random() * 0.45);
      mountain.castShadow = true;
      mountain.receiveShadow = true;
      this.scene.add(mountain);

      if (height > 112) {
        const capHeight = height * 0.2;
        const cap = new THREE.Mesh(
          new THREE.ConeGeometry(radius * 0.25, capHeight, 7),
          snowMat
        );
        cap.position.set(x, mountain.position.y + height * 0.36, z);
        cap.rotation.y = mountain.rotation.y;
        this.scene.add(cap);
      }
    }

    // A few nearer foothills add layered depth between the road and the distant peaks.
    for (let i = 0; i < 42; i++) {
      const t = Math.min(0.98, i / 42 + Math.random() * 0.01);
      const side = i % 2 === 0 ? 1 : -1;
      const point = curve.getPointAt(t);
      const tangent = curve.getTangentAt(t);
      const distance = 72 + Math.random() * 48;
      const x = point.x + tangent.z * side * distance;
      const z = point.z - tangent.x * side * distance;
      const height = 18 + Math.random() * 30;
      const hill = new THREE.Mesh(
        new THREE.ConeGeometry(24 + Math.random() * 24, height, 8),
        mountainMats[(i + 1) % mountainMats.length]
      );
      hill.position.set(x, this.getGroundHeight(x, z) + height * 0.45, z);
      hill.rotation.y = Math.random() * Math.PI * 2;
      hill.scale.z = 1.35;
      hill.castShadow = true;
      this.scene.add(hill);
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
