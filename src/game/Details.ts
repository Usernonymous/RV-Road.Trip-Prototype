import * as THREE from 'three';
import type { Terrain, FlatSpot } from './Terrain';
import type { Obstacle } from './Vehicle';

/** Farms, fences, signs, logs, clouds — the countryside's man-made details. */
export class Details {
  obstacles: Obstacle[] = [];

  constructor(scene: THREE.Scene, terrain: Terrain, roadCurve: THREE.CatmullRomCurve3, flatSpots: FlatSpot[]) {
    const place = (t: number, side: number, dist: number) => {
      const p = roadCurve.getPointAt(t);
      const tan = roadCurve.getTangentAt(t);
      return { x: p.x + tan.z * side * dist, z: p.z - tan.x * side * dist };
    };

    this.buildFarms(scene, terrain, roadCurve, flatSpots, place);
    this.buildFences(scene, roadCurve, place);
    this.buildSigns(scene, terrain, place);
    this.buildLogs(scene, terrain);
    this.buildClouds(scene);
  }

  private buildFarms(
    scene: THREE.Scene,
    terrain: Terrain,
    roadCurve: THREE.CatmullRomCurve3,
    flatSpots: FlatSpot[],
    place: (t: number, side: number, dist: number) => { x: number; z: number }
  ) {
    const barnMat = new THREE.MeshStandardMaterial({ color: 0xc75446, roughness: 0.8 });
    const barnRoofMat = new THREE.MeshStandardMaterial({ color: 0x8e3b34, roughness: 0.8 });
    const houseMat = new THREE.MeshStandardMaterial({ color: 0xf5e6c8, roughness: 0.8 });
    const houseRoofMat = new THREE.MeshStandardMaterial({ color: 0x6d5a48, roughness: 0.8 });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0x6b4a2f, roughness: 0.9 });
    const siloMat = new THREE.MeshStandardMaterial({ color: 0xb9c2c9, roughness: 0.6, metalness: 0.3 });

    const farms: Array<[number, number, number]> = [
      [0.07, 1, 26], [0.2, -1, 22], [0.34, 1, 30], [0.48, -1, 24], [0.62, 1, 28], [0.78, -1, 25], [0.9, 1, 27],
    ];
    farms.forEach(([t, side, dist], idx) => {
      const { x, z } = place(t, side, dist);
      const y = terrain.heightAt(x, z);
      flatSpots.push({ x, z, r: 16 });
      const isBarn = idx % 2 === 0;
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
      const door = new THREE.Mesh(new THREE.BoxGeometry(2.2, 2.8, 0.2), trimMat);
      door.position.set(0, 1.4, baseD / 2 + 0.05);
      g.add(door);
      // silo on barn farms
      if (isBarn) {
        const silo = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.6, 8, 10), siloMat);
        silo.position.set(baseW / 2 + 2.5, 4, 0);
        silo.castShadow = true;
        g.add(silo);
        const cap = new THREE.Mesh(new THREE.SphereGeometry(1.6, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), barnRoofMat);
        cap.position.set(baseW / 2 + 2.5, 8, 0);
        g.add(cap);
      }
      g.position.set(x, y, z);
      g.rotation.y = Math.atan2(-side * 0.4, 1);
      scene.add(g);
      this.obstacles.push({
        min: new THREE.Vector3(x - baseW / 2 - 1, 0, z - baseD / 2 - 1),
        max: new THREE.Vector3(x + baseW / 2 + 1, 0, z + baseD / 2 + 1),
      });
      // field patch beside the farm
      const fieldMat = new THREE.MeshStandardMaterial({ color: 0x9b7f4e, roughness: 1 });
      const field = new THREE.Mesh(new THREE.CircleGeometry(7, 8), fieldMat);
      field.rotation.x = -Math.PI / 2;
      field.position.set(x - side * 16, y + 0.06, z + 8);
      const fdx = x - side * 16, fdz = z + 8;
      void fdx; void fdz;
      scene.add(field);
    });
  }

  private buildFences(
    scene: THREE.Scene,
    roadCurve: THREE.CatmullRomCurve3,
    place: (t: number, side: number, dist: number) => { x: number; z: number }
  ) {
    const fenceMat = new THREE.MeshStandardMaterial({ color: 0xb98b57, roughness: 0.9 });
    const postGeo = new THREE.BoxGeometry(0.18, 1.1, 0.18);
    const railGeo = new THREE.BoxGeometry(2.3, 0.12, 0.06);
    // three field runs, each a stretch of fence following the road
    const runs: Array<[number, number, number]> = [
      [0.04, 0.12, -1], [0.36, 0.46, 1], [0.64, 0.74, -1], [0.85, 0.93, 1],
    ];
    for (const [t0, t1, side] of runs) {
      const steps = 30;
      for (let i = 0; i <= steps; i++) {
        const t = t0 + (i / steps) * (t1 - t0);
        const { x, z } = place(t, side, 8.2);
        const post = new THREE.Mesh(postGeo, fenceMat);
        post.position.set(x, 0.55, z);
        post.castShadow = true;
        scene.add(post);
        const tan = roadCurve.getTangentAt(t);
        const rail = new THREE.Mesh(railGeo, fenceMat);
        rail.position.set(x + tan.x * 1.15, 0.85, z + tan.z * 1.15);
        rail.rotation.y = Math.atan2(tan.x, tan.z) + Math.PI / 2;
        scene.add(rail);
      }
    }
  }

  private buildSigns(scene: THREE.Scene, terrain: Terrain, place: (t: number, side: number, dist: number) => { x: number; z: number }) {
    const postMat = new THREE.MeshStandardMaterial({ color: 0x8a6a48, roughness: 0.9 });
    const signMats = [
      new THREE.MeshStandardMaterial({ color: 0xf3d34a, roughness: 0.7 }),
      new THREE.MeshStandardMaterial({ color: 0x4a9fe3, roughness: 0.7 }),
      new THREE.MeshStandardMaterial({ color: 0xe35d4a, roughness: 0.7 }),
    ];
    const spots: Array<[number, number]> = [
      [0.05, 1], [0.18, -1], [0.31, 1], [0.45, -1], [0.58, 1], [0.71, -1], [0.84, 1], [0.95, -1],
    ];
    spots.forEach(([t, side], i) => {
      const { x, z } = place(t, side, 6.2);
      const y = terrain.heightAt(x, z);
      const g = new THREE.Group();
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.2, 0.12), postMat);
      post.position.y = 1.1;
      post.castShadow = true;
      g.add(post);
      const board = new THREE.Mesh(new THREE.BoxGeometry(1.7, 1.0, 0.08), signMats[i % 3]);
      board.position.y = 2.0;
      board.castShadow = true;
      g.add(board);
      g.position.set(x, y, z);
      g.rotation.y = -side * 0.5 + Math.PI; // angle toward oncoming traffic
      scene.add(g);
      if (Math.abs(x) < 60) this.obstacles.push({
        min: new THREE.Vector3(x - 0.4, 0, z - 0.4),
        max: new THREE.Vector3(x + 0.4, 0, z + 0.4),
      });
    });
  }

  private buildLogs(scene: THREE.Scene, terrain: Terrain) {
    const logMat = new THREE.MeshStandardMaterial({ color: 0x6f4e2f, roughness: 1 });
    const cutMat = new THREE.MeshStandardMaterial({ color: 0xd9b98a, roughness: 1 });
    const logGeo = new THREE.CylinderGeometry(0.45, 0.5, 3.4, 8);
    logGeo.rotateZ(Math.PI / 2);
    for (let i = 0; i < 14; i++) {
      const seed = i * 37.3;
      const x = (Math.sin(seed) * 43758.5453 % 1) * 500 - 250;
      const z = (Math.sin(seed * 1.7) * 12345.6789 % 1) * 1800 + 100;
      const d = terrain.roadDistance(x, z);
      if (d < 10 || d > 200) continue;
      const y = terrain.heightAt(x, z);
      const g = new THREE.Group();
      const log = new THREE.Mesh(logGeo, logMat);
      log.castShadow = true;
      g.add(log);
      for (const s of [-1, 1]) {
        const cut = new THREE.Mesh(new THREE.CircleGeometry(0.48, 8), cutMat);
        cut.position.set(s * 1.71, 0, 0);
        cut.rotation.y = s * Math.PI / 2;
        g.add(cut);
      }
      g.position.set(x, y + 0.45, z);
      g.rotation.y = Math.random() * Math.PI;
      scene.add(g);
      this.obstacles.push({
        min: new THREE.Vector3(x - 1.9, 0, z - 0.7),
        max: new THREE.Vector3(x + 1.9, 0, z + 0.7),
      });
    }
  }

  private buildClouds(scene: THREE.Scene) {
    const cloudMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, flatShading: true });
    for (let i = 0; i < 22; i++) {
      const cloud = new THREE.Group();
      const puffs = 3 + (i % 3);
      for (let j = 0; j < puffs; j++) {
        const puff = new THREE.Mesh(new THREE.IcosahedronGeometry(3 + ((i * 7 + j * 13) % 10) / 3, 1), cloudMat);
        puff.position.set(j * 4.2 - puffs * 2, ((i + j) % 3) * 0.8, ((j * i) % 4) - 2);
        cloud.add(puff);
      }
      cloud.position.set(
        ((i * 97) % 800) - 400,
        60 + ((i * 53) % 40),
        ((i * 211) % 2400) - 200
      );
      scene.add(cloud);
    }
  }
}
