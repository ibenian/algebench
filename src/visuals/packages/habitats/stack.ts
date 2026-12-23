import {
  distantDisk,
  useDistantDisk,
} from "/visuals/packages/habitats/distant-disk.js";
import { release } from "/visuals/shared/parts.js";
import { rotatingDrum } from "/visuals/packages/habitats/rotating-drum.js";
import { rotatingDepot } from "/visuals/packages/habitats/depot.js";
import { rotatingTerminal } from "/visuals/packages/habitats/terminal.js";
import { freightRail } from "/visuals/packages/habitats/rail.js";
import type { surfaceLibrary } from "/visuals/shared/materials.js";

type Surfaces = ReturnType<typeof surfaceLibrary>;

export const catwalkRadius = (radius: number) => radius / 6 - 6.5;

export function habitatDisk(
  library: Surfaces,
  unit: number,
  z: number,
  accent: number,
) {
  const surfaces = library.atZ(z);
  const root = new THREE.Group();
  const floors = [accent, 0xff805b, 0xceb1ff].map((color, index) =>
    rotatingDrum(surfaces, {
      accent: color,
      sharedHub: index > 0,
      stacked: true,
    }),
  );
  const depot = rotatingDepot(surfaces, true),
    terminal = rotatingTerminal(surfaces);
  const rail = freightRail(surfaces, unit, true);
  const parts = [...floors, depot, terminal, rail];
  const close = new THREE.Group();
  close.add(...floors.map((f) => f.root), depot.root, terminal.root);
  root.add(rail.root, close);
  let far: ReturnType<typeof distantDisk> | undefined;
  let lastRadius = 0,
    lastFreight = 0;
  let frame: {
    radius: number;
    spin: number;
    observer: number;
    freight: number;
    interior: number;
  };
  return {
    root,
    originZ: z,
    update(
      radius: number,
      spin: number,
      observer: number,
      freight: number,
      car: number,
      interior: number,
    ) {
      const inner = radius / 6;
      frame = { radius, spin, observer, freight, interior };
      rail.update(
        spin,
        [10, freight, inner, radius / 3, radius],
        car,
        0,
        radius,
      );
    },
    detail(
      x: number,
      y: number,
      eyeZ: number,
      pixelScale: number,
      parallel: boolean,
    ) {
      const { radius, spin, observer, freight, interior } = frame;
      const inner = radius / 6;
      const distant =
        interior === 0 &&
        useDistantDisk(
          radius,
          Math.hypot(x, y),
          eyeZ - z,
          pixelScale,
          parallel,
          !!far?.parent,
        );
      if (distant) {
        close.removeFromParent();
        if (!far || lastRadius !== radius || lastFreight !== freight) {
          if (far) release(far);
          far = distantDisk(radius, freight, accent, surfaces);
          lastRadius = radius;
          lastFreight = freight;
        }
        if (!far.parent) root.add(far);
        far.rotation.z = spin;
        return;
      }
      far?.removeFromParent();
      if (!close.parent) root.add(close);
      floors.forEach((floor, i) =>
        floor.update(
          [radius, radius / 3, inner][i] as number,
          spin,
          i === 0 ? observer : spin,
          12.5,
          i === 0 ? interior : 0,
        ),
      );
      const levels = Math.max(1, Math.floor((freight - 19) / 9));
      depot.update({ inner: 19, outer: freight, levels }, spin, freight, spin);
      terminal.update(
        inner - 1,
        spin,
        0,
        0,
        catwalkRadius(radius),
        (inner - 6 - freight) / 3,
        freight,
      );
      for (const floor of floors) floor.detail(x, y, eyeZ - z);
    },
    dispose() {
      if (far) release(far);
      parts.forEach((p) => p.dispose());
      root.removeFromParent();
    },
  };
}
