import * as THREE from 'three';

export interface FlatSpot {
  x: number;
  z: number;
  r: number; // fully flat inside, blends out to 1.5r
}

// The road corridor sits at y=0; the road ribbon itself is drawn at y=0.05.
const FLAT_LEVEL = 0;
const TERRAIN_W = 1100;
const TERRAIN_D = 2400;
const TERRAIN_CZ = 1000; // covers z from -200 to 2200
const ROAD_SAMPLES = 220;

function noiseH(x: number, z: number): number {
  return (
    Math.sin(x * 0.0075 + 1.3) * Math.cos(z * 0.0062 + 0.7) * 8.5 +
    Math.sin(x * 0.019 + 2.1) * Math.cos(z * 0.016 + 1.2) * 3.5 +
    Math.sin(x * 0.041 + 0.5) * Math.cos(z * 0.048 + 2.7) * 1.4 +
    Math.sin((x + z) * 0.0105 + 4.0) * 2.6
  );
}

function jitter(x: number, z: number): number {
  const s = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453;
  return s - Math.floor(s);
}

/**
 * Rolling heightfield terrain. Flat along the road corridor and around
 * farm spots, rising into hills farther out. Also scatters large distant
 * hill mounds so the horizon has layered depth.
 */
export class Terrain {
  private roadPts: THREE.Vector3[] = [];
  private flatSpots: FlatSpot[];

  constructor(scene: THREE.Scene, roadCurve: THREE.CatmullRomCurve3, flatSpots: FlatSpot[]) {
    this.flatSpots = flatSpots;
    for (let i = 0; i < ROAD_SAMPLES; i++) {
      this.roadPts.push(roadCurve.getPointAt(i / (ROAD_SAMPLES - 1)));
    }
    this.buildMesh(scene);
    this.buildDistantHills(scene);
  }

  roadDistance(x: number, z: number): number {
    let best = Infinity;
    for (const p of this.roadPts) {
      const dx = p.x - x;
      const dz = p.z - z;
      const d = dx * dx + dz * dz;
      if (d < best) best = d;
    }
    return Math.sqrt(best);
  }

  heightAt(x: number, z: number): number {
    // 0 inside the flat corridor / farm spots, 1 out in the hills
    let m = THREE.MathUtils.smoothstep(this.roadDistance(x, z), 11, 70);
    if (m > 0) {
      for (const s of this.flatSpots) {
        const ds = Math.hypot(x - s.x, z - s.z);
        m = Math.min(m, THREE.MathUtils.smoothstep(ds, s.r * 0.7, s.r * 1.5));
        if (m <= 0) break;
      }
    }
    if (m <= 0.001) return FLAT_LEVEL;
    const d = this.roadDistance(x, z);
    const far = THREE.MathUtils.smoothstep(d, 260, 480);
    const h = noiseH(x, z) * 0.9 + 2 + far * 20;
    return FLAT_LEVEL + (h - FLAT_LEVEL) * m;
  }

  private buildMesh(scene: THREE.Scene) {
    const geo = new THREE.PlaneGeometry(TERRAIN_W, TERRAIN_D, 128, 288);
    geo.rotateX(-Math.PI / 2);
    geo.translate(0, 0, TERRAIN_CZ);
    const pos = geo.getAttribute('position') as THREE.BufferAttribute;
    const colors = new Float32Array(pos.count * 3);
    const c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const h = this.heightAt(x, z);
      pos.setY(i, h);
      if (h < 1.2) c.setHex(0x64a247);
      else if (h < 4) c.setHex(0x6fae4e);
      else if (h < 9) c.setHex(0x83bf5c);
      else c.setHex(0x9cc768);
      c.multiplyScalar(0.92 + jitter(x, z) * 0.16);
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(
      geo,
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true })
    );
    mesh.receiveShadow = true;
    scene.add(mesh);
  }

  private buildDistantHills(scene: THREE.Scene) {
    const mats = [
      new THREE.MeshStandardMaterial({ color: 0x7fae63, roughness: 1, flatShading: true }),
      new THREE.MeshStandardMaterial({ color: 0x8fbc6e, roughness: 1, flatShading: true }),
    ];
    const dome = new THREE.SphereGeometry(1, 10, 7, 0, Math.PI * 2, 0, Math.PI / 2);
    for (let i = 0; i < 26; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const hill = new THREE.Mesh(dome, mats[i % 2]);
      const r = 90 + Math.random() * 140;
      hill.scale.set(r, r * (0.3 + Math.random() * 0.15), r * (0.7 + Math.random() * 0.5));
      hill.position.set(
        side * (470 + Math.random() * 250),
        -10,
        -100 + Math.random() * 2200
      );
      hill.rotation.y = Math.random() * Math.PI;
      scene.add(hill);
    }
  }
}
