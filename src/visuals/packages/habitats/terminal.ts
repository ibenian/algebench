import { ceilingStrips } from "/visuals/packages/habitats/strips.js";
import { cargoYard } from "/visuals/packages/habitats/yard.js";
import {
  suitedWalker,
  placeWalker,
} from "/visuals/packages/habitats/walker.js";
import { variantCache } from "/visuals/core/cache.js";
import { batch, release } from "/visuals/shared/parts.js";
import type { surfaceLibrary } from "/visuals/shared/materials.js";

// A covered transfer apron on the aft face of a rotating drum. Local -Z
// leads out to the loading doors. The center aisle circles both sectors.
export function rotatingTerminal(surfaces: ReturnType<typeof surfaceLibrary>) {
  const root = new THREE.Group();

  let yard: ReturnType<typeof cargoYard> | undefined;
  const cache = variantCache(
    3,
    (r: number) => terminal(r, surfaces),
    (model) => release(model.root),
  );
  let shell: ReturnType<typeof terminal> | undefined;
  let radius = 0;
  return {
    root,
    update(
      r: number,
      spin: number,
      workerAngle: number,
      outsideAngle: number,
      walkRadius: number,
      bore: number,
      storageRadius: number,
    ) {
      if (r !== radius) {
        shell?.root.removeFromParent();
        shell = cache.get(r);
        root.add(shell.root);
        if (yard) release(yard.root);
        yard = cargoYard(storageRadius, walkRadius + 0.5, bore, surfaces);
        root.add(yard.root);
        radius = r;
      }
      root.rotation.z = spin;
      shell?.workers.forEach((worker, i) =>
        placeWalker(worker, r, workerAngle + i * Math.PI, -35),
      );
      if (yard) placeWalker(yard.worker, walkRadius, outsideAngle, -7);
    },
    dispose() {
      cache.dispose();
      release(root);
    },
  };
}

function terminal(r: number, surfaces: ReturnType<typeof surfaceLibrary>) {
  const root = new THREE.Group();
  const box = new THREE.BoxGeometry();
  const strips = ceilingStrips(r - 4.42, -35, 0, 0, {
    power: 4.2,
    sideOffset: 5,
  });
  const workers = [0, 1].map(() => suitedWalker(box, strips(surfaces.matte())));
  root.add(...workers);
  const cargo = batch(root, box, strips(surfaces.interior()));
  const lamps = batch(root, box, surfaces.lightStrip());
  const fittings = batch(root, box, strips(surfaces.coatedMetal()));
  const segments = 256;
  const dark = 0x283445,
    steel = 0x647488;
  for (const [radius, z, width, color] of [
    [r, -35, 20, steel],
    [r - 4.5, -35, 20, dark],
    [r - 0.03, -35, 4, dark],
    [r - 4.42, -35, 0.8, 0xfff2cc],
    [r - 4.42, -40, 0.38, 0xffe6ae],
    [r - 4.42, -30, 0.38, 0xffe6ae],
  ] as const) {
    const material =
      width < 1
        ? surfaces.lightStrip()
        : strips(surfaces.interior(width === 4));
    material.color.setHex(width === 4 ? 0x53647a : color);
    const mesh = new THREE.Mesh(
      new THREE.CylinderGeometry(
        radius,
        radius,
        width,
        segments,
        1,
        true,
      ).rotateX(Math.PI / 2),
      material,
    );
    mesh.position.z = z;
    root.add(mesh);
  }
  for (const z of [-25.35, -45]) {
    const wall = strips(surfaces.interior());
    wall.color.setHex(dark);
    const face = new THREE.Mesh(
      new THREE.RingGeometry(r - 4.5, r, segments),
      wall,
    );
    face.position.z = z;
    root.add(face);
  }

  // Equal bay counts and matching stacks on opposite sides. The two
  // chevron directions represent the route of cargo through the doors.
  const bays = 2 * Math.floor((Math.PI * (r - 4.5)) / 8);
  const step = (2 * Math.PI) / bays;
  for (let i = 0; i < bays; i++) {
    const a = (i + 0.5) * step;
    const inbound = i < bays / 2;
    const color = inbound ? 0x48ebdf : 0xff9147;
    const direction = inbound ? 1 : -1;
    const width = (r - 4.5) * step;
    for (const z of [-32.94, -37.06])
      fittings.add(a, r - 0.06, z, 0.08, r * step, 0.15, color);
    // Exterior bay frame, shutter and status strip.
    for (const z of [-45.2, -44.8]) {
      fittings.add(a, r - 2.1, z, 3.8, width * 0.78, 0.25, steel);
      for (let j = 0; j < 5; j++)
        fittings.add(a, r - 0.7 - j * 0.65, z, 0.1, width * 0.74, 0.31, dark);
      lamps.add(a, r - 4.1, z, 0.45, width * 0.87, 0.36, color);
    }
    for (const side of [-1, 1]) {
      const post = a + side * step * 0.41;
      fittings.add(post, r - 2.2, -45, 4, 0.32, 0.92, color);
      fittings.add(post, r - 2.2, -38, 4.4, 0.32, 0.32, steel);
      // Two halves of each directional marking, in the tangent/axial plane.
      for (const z of [-43, -41, -39, -32, -30, -28]) {
        fittings.add(
          a + (side * 0.66) / r,
          r - 0.11,
          z,
          0.08,
          1.7,
          0.29,
          color,
          0,
          -side * direction * 0.55,
        );
      }
      const stack = a + side * step * 0.32;
      for (const z of [-41, -29]) {
        cargo.add(stack, r - 0.16, z, 0.32, 2.2, 5.4, dark);
        cargo.add(stack, r - 1.32, z, 2, 2, 4.8, i % 2 ? 0x8297ac : 0xb99767);
        for (const dz of [-1.6, 1.6])
          cargo.add(stack, r - 1.32, z + dz, 2.08, 2.08, 0.18, color);
      }
    }
    fittings.add(a, r - 4.18, -38, 0.35, width * 0.8, 0.38, color);
    fittings.add(a, r - 4.18, -32, 0.35, width * 0.8, 0.38, color);
  }
  cargo.finish();
  fittings.finish();
  lamps.finish();
  return { root, workers };
}
