import * as THREE from 'three';
import type { Terrain } from './Terrain';
import type { Obstacle } from './Vehicle';

/** Deterministic pseudo-random scatter, stable across reloads. */
function rand(seed: number, x: number, z: number): number {
  const s = Math.sin(x * 127.1 + z * 311.7 + seed * 74.7) * 43758.5453;
  return s - Math.floor(s);
}

interface Placement {
  x: number;
  z: number;
  h: number;
  s: number;
  r1: number; // rotation
  r2: number; // extra variety roll
}

function scatter(
  count: number,
  seed: number,
  terrain: Terrain,
  minDist: number,
  maxDist: number,
  areaW: number,
  areaZ: [number, number],
  scaleMin: number,
  scaleMax: number
): Placement[] {
  const out: Placement[] = [];
  for (let i = 0; i < count * 3 && out.length < count; i++) {
    const x = (rand(seed, i, 1) - 0.5) * areaW;
    const z = areaZ[0] + rand(seed, i, 2) * (areaZ[1] - areaZ[0]);
    const d = terrain.roadDistance(x, z);
    if (d < minDist || d > maxDist) continue;
    const h = terrain.heightAt(x, z);
    out.push({
      x, z, h,
      s: scaleMin + rand(seed, i, 3) * (scaleMax - scaleMin),
      r1: rand(seed, i, 4) * Math.PI * 2,
      r2: rand(seed, i, 5),
    });
  }
  return out;
}

function makeInstanced(
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  placements: Placement[],
  compose: (p: Placement, m: THREE.Matrix4) => void
): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(geo, mat, placements.length);
  const m = new THREE.Matrix4();
  placements.forEach((p, i) => {
    compose(p, m);
    mesh.setMatrixAt(i, m);
  });
  mesh.castShadow = true;
  return mesh;
}

const Y_AXIS = new THREE.Vector3(0, 1, 0);

/** Instanced cartoon vegetation and rocks scattered over the terrain. */
export class Vegetation {
  obstacles: Obstacle[] = [];

  constructor(scene: THREE.Scene, terrain: Terrain) {
    this.buildPines(scene, terrain);
    this.buildLeafyTrees(scene, terrain);
    this.buildBushes(scene, terrain);
    this.buildGrassAndFlowers(scene, terrain);
    this.buildRocks(scene, terrain);
  }

  private buildPines(scene: THREE.Scene, terrain: Terrain) {
    // Pines prefer higher ground; gentler min scale so hills read as forest
    const spots = scatter(150, 1, terrain, 13, 460, 1000, [-200, 2200], 0.9, 2.2)
      .filter((p) => p.h > 0.5);
    const trunkGeo = new THREE.CylinderGeometry(0.22, 0.32, 1.8, 6);
    trunkGeo.translate(0, 0.9, 0);
    const coneGeo = new THREE.ConeGeometry(1.5, 3.6, 7);
    coneGeo.translate(0, 3.1, 0);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x7a5230, roughness: 1, flatShading: true });
    const coneMats = [
      new THREE.MeshStandardMaterial({ color: 0x2f6b3a, roughness: 0.9, flatShading: true }),
      new THREE.MeshStandardMaterial({ color: 0x3a7d44, roughness: 0.9, flatShading: true }),
    ];
    const trunks = makeInstanced(trunkGeo, trunkMat, spots, (p, m) => {
      m.makeRotationY(p.r1);
      m.scale(new THREE.Vector3(p.s, p.s * (0.9 + p.r2 * 0.5), p.s));
      m.setPosition(p.x, p.h - 0.15, p.z);
    });
    const conesA = makeInstanced(coneGeo, coneMats[0], spots.filter((p) => p.r2 < 0.5), (p, m) => {
      m.makeRotationY(p.r1);
      m.scale(new THREE.Vector3(p.s, p.s * (0.9 + p.r2 * 0.5), p.s));
      m.setPosition(p.x, p.h - 0.15, p.z);
    });
    const conesB = makeInstanced(coneGeo, coneMats[1], spots.filter((p) => p.r2 >= 0.5), (p, m) => {
      m.makeRotationY(p.r1);
      m.scale(new THREE.Vector3(p.s, p.s * (0.9 + p.r2 * 0.5), p.s));
      m.setPosition(p.x, p.h - 0.15, p.z);
    });
    scene.add(trunks, conesA, conesB);
    for (const p of spots) {
      if (terrain.roadDistance(p.x, p.z) < 45) this.obstacles.push(aabb(p.x, p.z, 0.9 * p.s));
    }
  }

  private buildLeafyTrees(scene: THREE.Scene, terrain: Terrain) {
    const spots = scatter(140, 2, terrain, 12, 430, 1000, [-200, 2200], 0.75, 1.9)
      .filter((p) => p.h < 12); // leafy trees prefer lower ground
    const trunkGeo = new THREE.CylinderGeometry(0.3, 0.45, 2.6, 6);
    trunkGeo.translate(0, 1.3, 0);
    const blobGeo = new THREE.IcosahedronGeometry(2.1, 0);
    blobGeo.translate(0, 3.9, 0);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x8a5a33, roughness: 1, flatShading: true });
    const blobMats = [
      new THREE.MeshStandardMaterial({ color: 0x4d9141, roughness: 0.9, flatShading: true }),
      new THREE.MeshStandardMaterial({ color: 0x63a84e, roughness: 0.9, flatShading: true }),
      new THREE.MeshStandardMaterial({ color: 0x3e7f3c, roughness: 0.9, flatShading: true }),
    ];
    const trunks = makeInstanced(trunkGeo, trunkMat, spots, (p, m) => {
      m.makeRotationY(p.r1);
      m.scale(new THREE.Vector3(p.s * (0.9 + p.r2 * 0.3), p.s, p.s));
      m.setPosition(p.x, p.h - 0.15, p.z);
    });
    const blobs = blobMats.map((mat, b) =>
      makeInstanced(
        blobGeo,
        mat,
        spots.filter((p) => Math.floor(p.r2 * 3) === b),
        (p, m) => {
          m.makeRotationY(p.r1);
          m.scale(new THREE.Vector3(p.s * (0.9 + p.r2 * 0.3), p.s, p.s));
          m.setPosition(p.x, p.h - 0.15, p.z);
        }
      )
    );
    scene.add(trunks, ...blobs);
    for (const p of spots) {
      if (terrain.roadDistance(p.x, p.z) < 45) this.obstacles.push(aabb(p.x, p.z, 1.0 * p.s));
    }
  }

  private buildBushes(scene: THREE.Scene, terrain: Terrain) {
    const spots = scatter(260, 3, terrain, 7, 320, 900, [-150, 2150], 0.6, 1.6);
    const geo = new THREE.IcosahedronGeometry(0.75, 0);
    geo.translate(0, 0.5, 0);
    const mats = [
      new THREE.MeshStandardMaterial({ color: 0x54943d, roughness: 1, flatShading: true }),
      new THREE.MeshStandardMaterial({ color: 0x67a84b, roughness: 1, flatShading: true }),
    ];
    const meshes = mats.map((mat, b) =>
      makeInstanced(geo, mat, spots.filter((p) => (p.r2 < 0.5 ? 0 : 1) === b), (p, m) => {
        m.makeRotationY(p.r1);
        m.scale(new THREE.Vector3(p.s * 1.25, p.s * 0.85, p.s));
        m.setPosition(p.x, p.h - 0.1, p.z);
      })
    );
    scene.add(...meshes);
    for (const p of spots) {
      if (terrain.roadDistance(p.x, p.z) < 28 && p.s > 1.15) this.obstacles.push(aabb(p.x, p.z, 0.8 * p.s));
    }
  }

  private buildGrassAndFlowers(scene: THREE.Scene, terrain: Terrain) {
    const grassSpots = scatter(420, 4, terrain, 6, 280, 820, [-100, 2100], 0.7, 1.9);
    const geo = new THREE.ConeGeometry(0.28, 0.85, 4);
    geo.translate(0, 0.4, 0);
    const mat = new THREE.MeshStandardMaterial({ color: 0x74b54e, roughness: 1, flatShading: true });
    const grass = makeInstanced(geo, mat, grassSpots, (p, m) => {
      m.makeRotationY(p.r1);
      m.scale(new THREE.Vector3(p.s, p.s * (0.8 + p.r2 * 0.8), p.s));
      m.setPosition(p.x, p.h - 0.05, p.z);
    });
    grass.castShadow = false;
    scene.add(grass);

    // flowers split by color; the white variant is a small ball on a stem look
    const flowerSpots = scatter(180, 5, terrain, 6, 220, 700, [-80, 2050], 0.7, 1.6);
    const stemGeo = new THREE.CylinderGeometry(0.045, 0.05, 0.55, 4);
    stemGeo.translate(0, 0.27, 0);
    const headGeo = new THREE.IcosahedronGeometry(0.17, 0);
    headGeo.translate(0, 0.6, 0);
    const stemMat = new THREE.MeshStandardMaterial({ color: 0x4e8a3a, roughness: 1 });
    const stems = makeInstanced(stemGeo, stemMat, flowerSpots, (p, m) => {
      m.makeRotationY(p.r1);
      m.scale(new THREE.Vector3(p.s, p.s, p.s));
      m.setPosition(p.x, p.h, p.z);
    });
    stems.castShadow = false;
    const headMats = [
      new THREE.MeshStandardMaterial({ color: 0xf2d43c, roughness: 0.8, flatShading: true }),
      new THREE.MeshStandardMaterial({ color: 0xe86a8a, roughness: 0.8, flatShading: true }),
      new THREE.MeshStandardMaterial({ color: 0xf7f4ea, roughness: 0.8, flatShading: true }),
    ];
    const heads = headMats.map((m2, b) =>
      makeInstanced(headGeo, m2, flowerSpots.filter((p) => Math.floor(p.r2 * 3) === b), (p, m) => {
        m.makeRotationY(p.r1);
        m.scale(new THREE.Vector3(p.s, p.s, p.s));
        m.setPosition(p.x, p.h, p.z);
      })
    );
    for (const h of heads) h.castShadow = false;
    scene.add(stems, ...heads);
  }

  private buildRocks(scene: THREE.Scene, terrain: Terrain) {
    const bigSpots = scatter(70, 6, terrain, 9, 380, 950, [-150, 2150], 0.6, 2.4);
    const rockGeo = new THREE.IcosahedronGeometry(1, 0);
    const rockMat = new THREE.MeshStandardMaterial({ color: 0x9aa0a6, roughness: 1, flatShading: true });
    const rocks = makeInstanced(rockGeo, rockMat, bigSpots, (p, m) => {
      m.makeRotationY(p.r1);
      m.scale(new THREE.Vector3(p.s, p.s * 0.7, p.s * (0.8 + p.r2 * 0.4)));
      m.setPosition(p.x, p.h + p.s * 0.2, p.z);
    });
    scene.add(rocks);
    for (const p of bigSpots) {
      if (terrain.roadDistance(p.x, p.z) < 45 && p.s > 1.0) this.obstacles.push(aabb(p.x, p.z, p.s));
    }

    const smallSpots = scatter(90, 7, terrain, 6, 300, 850, [-100, 2100], 0.5, 1.5);
    const stoneGeo = new THREE.IcosahedronGeometry(0.35, 0);
    const stoneMat = new THREE.MeshStandardMaterial({ color: 0xa8adb3, roughness: 1, flatShading: true });
    const stones = makeInstanced(stoneGeo, stoneMat, smallSpots, (p, m) => {
      m.makeRotationY(p.r1);
      m.scale(new THREE.Vector3(p.s, p.s * 0.6, p.s));
      m.setPosition(p.x, p.h + 0.08, p.z);
    });
    stones.castShadow = false;
    scene.add(stones);
  }
}

function aabb(x: number, z: number, r: number): Obstacle {
  return {
    min: new THREE.Vector3(x - r, 0, z - r),
    max: new THREE.Vector3(x + r, 0, z + r),
  };
}
