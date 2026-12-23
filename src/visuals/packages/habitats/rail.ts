import { batch, release } from "/visuals/shared/parts.js";
import { beacons } from "/visuals/shared/beacons.js";
import type { surfaceLibrary } from "/visuals/shared/materials.js";

type Surfaces = ReturnType<typeof surfaceLibrary>;
const ice = 0x75ebff,
  gold = 0xffbf56,
  slate = 0x40536b,
  white = 0xd3e3ee;

// The forward rail sits above both the drum end plates and storage facade.
// The carrier docks from the aft side, leaving the rail bridge unobstructed.
export function freightRail(surfaces: Surfaces, unit: number, throughSpine = false) {
  const root = new THREE.Group(),
    line = new THREE.Group(),
    carrier = new THREE.Group();
  root.add(line, carrier);
  carrier.visible = !throughSpine;
  const body = batch(carrier, new THREE.BoxGeometry(), surfaces.coatedMetal());
  for (const [r, z, length, color] of [
    [3, -1, 2, ice],
    [4, -4, 5, slate],
    [5, -12, 13, white],
    [5.4, -18, 2, gold],
    [4, -20, 3, slate],
  ] as const) {
    const mat = color === ice ? surfaces.lightStrip() : surfaces.brushedSteel();
    mat.color.setHex(color);
    const module = new THREE.Mesh(
      new THREE.CylinderGeometry(r, r, length, 32).rotateX(Math.PI / 2),
      mat,
    );
    module.position.z = z;
    carrier.add(module);
  }
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    body.add(a, 5.1, -12, 1.5, 3, 9, i % 2 ? 0xc17749 : 0x608caa);
    body.add(a, 3, -22, 1.6, 1.6, 2.8, slate);
    body.add(a, 3, -23.45, 1.2, 1.2, 0.12, ice);
  }
  body.finish();
  const cars = [0, Math.PI].map((a) => {
    const pivot = new THREE.Group(),
      car = new THREE.Group();
    pivot.rotation.z = a;
    pivot.add(car);
    line.add(pivot);
    const boxes = batch(car, new THREE.BoxGeometry(), surfaces.coatedMetal());
    boxes.add(0, 0, 0, 6, 5, 1, slate);
    const load = batch(car, new THREE.BoxGeometry(), surfaces.matte());
    load.add(0, 0, 1.9, 5.2, 4.4, 2.8, 0xc17640);
    for (const x of [-2, 2]) {
      boxes.add(0, x, 1.9, 0.3, 4.5, 3, gold);
      boxes.add(0, x, -0.5, 1.4, 5.2, 0.6, white);
    }
    boxes.add(0, 0, 3.38, 2.9, 3, 0.12, ice);
    const running = beacons(car);
    running.add(0, 3.2, 0.6, ice);
    running.finish();
    // Two short-range lamps illuminate nearby rails without adding
    // a light to the shading loop for every distant navigation marker.
    const lamp = new THREE.PointLight(ice, 0.75, 10 * unit, 2);
    lamp.position.set(3.2, 0, 0.6);
    car.add(lamp);
    load.finish();
    boxes.finish();
    return car;
  });
  let track: import("three").Group | undefined,
    span = 0;
  const signal = new THREE.Group();
  line.add(signal);
  const lamps = batch(signal, new THREE.BoxGeometry(), surfaces.lightStrip());
  lamps.add(0, 0, 31.4, 5, 0.65, 0.45, 0x7bffa2);
  lamps.finish();
  return {
    root,
    update(
      spin: number,
      stops: number[],
      carRadius: number,
      nose: number,
      target: number,
    ) {
      const end = Math.max(...stops);
      if (end !== span) {
        if (track) release(track);
        span = end;
        track = new THREE.Group();
        line.add(track);
        const beams = batch(
          track,
          new THREE.BoxGeometry(),
          surfaces.coatedMetal(),
        );
        const stationLights = batch(track, new THREE.BoxGeometry(), surfaces.lightStrip());
        for (const a of [0, Math.PI]) {
          const start = throughSpine ? 7 : 0;
          for (const offset of [-1.9, 1.9]) {
            const rail = new THREE.Mesh(
              new THREE.BoxGeometry(end + 3 - start, 0.45, 0.6),
              surfaces.brushedSteel(),
            );
            rail.material.color.setHex(ice);
            rail.position.set(((end + 3 + start) / 2) * Math.cos(a), offset, 31);
            track.add(rail);
          }
          for (let r = start + 4; r <= end; r += 4)
            beams.add(a, r, 30.45, 0.52, 5, 0.5, slate);
          for (const r of stops) {
            const base = r === stops[0] ? 14.5 : r < end / 6 - 1 ? 23 : 25;
            beams.add(a, r, (30 + base) / 2, 4.5, 5, 30 - base, slate);
            beams.add(a, r, 30, 7, 11, 0.6, gold);
            for (const sign of [-1, 1]) {
              stationLights.add(a, r, 30.7, 6, 0.55, 1, gold, 0, 0, sign * 5);
            }
          }
        }
        stationLights.finish();
        beams.finish();
      }
      line.rotation.z = spin;
      carrier.position.z = nose;
      for (const car of cars) car.position.set(carRadius, 0, 32);
      signal.position.set(target, 5, 0);
    },
    dispose() {
      release(root);
    },
  };
}
