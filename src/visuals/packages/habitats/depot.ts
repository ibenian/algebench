import { ceilingStrips } from "/visuals/packages/habitats/strips.js";
import {
  suitedWalker,
  placeWalker,
} from "/visuals/packages/habitats/walker.js";
import { variantCache } from "/visuals/core/cache.js";
import { batch, release } from "/visuals/shared/parts.js";
import type { surfaceLibrary } from "/visuals/shared/materials.js";

type Layout = { inner: number; outer: number; levels: number };

export function rotatingDepot(surfaces: ReturnType<typeof surfaceLibrary>, enclosed = false) {
  const root = new THREE.Group();
  const worker = suitedWalker(new THREE.BoxGeometry(), surfaces.matte());
  root.add(worker);
  const cache = variantCache(
    2,
    (key: string) => depot(JSON.parse(key), surfaces, enclosed),
    (model) => release(model.root),
  );
  let current: ReturnType<typeof depot> | undefined;
  let lastKey = "";
  return {
    root,
    update(layout: Layout, spin: number, selected: number, angle: number) {
      const key = JSON.stringify(layout);
      if (!current || key !== lastKey) {
        current?.root.removeFromParent();
        current = cache.get(key);
        lastKey = key;
        root.add(current.root);
      }
      placeWalker(worker, selected, angle, 12.5);
      current.root.rotation.z = spin;
      current.marker.scale.set(selected, selected, 1);
    },
    dispose() {
      cache.dispose();
      release(worker);
    },
  };
}

// Each cylindrical partition serves as one level's floor and the next
// level's ceiling. Keep the trusses in a separate central service chase.
function depot(
  { inner, outer, levels }: Layout,
  surfaces: ReturnType<typeof surfaceLibrary>,
  enclosed: boolean,
) {
  const root = new THREE.Group();
  const metal = surfaces.paintedMetal();
  // A single boundary with opposite-facing finishes prevents the inner
  // lining from competing with the hull at distant, grazing angles.
  metal.side = THREE.FrontSide;
  const spacing = (outer - inner) / levels;
  const strips = ceilingStrips(inner + 0.06, 12.5, 0, spacing, { power: 5 });
  const lining = strips(surfaces.interior());
  lining.side = THREE.BackSide;
  lining.color.setHex(0x48576b);
  const amber = 0xffbe48,
    steel = 0x8fa3b4,
    graphite = 0x344052;
  const box = new THREE.BoxGeometry();
  const parts = batch(root, box, enclosed ? surfaces.coatedMetal() : strips(surfaces.interior()));
  const lights = batch(root, box, surfaces.lightStrip());
  const coils = enclosed ? undefined : batch(
    root,
    new THREE.CylinderGeometry(0.5, 0.5, 1, 12),
    strips(surfaces.brushedSteel()),
  );
  const segments = 192;
  function belt(
    radius: number,
    z: number,
    width: number,
    color: number,
    lit = false,
  ) {
    const mat = lit
      ? surfaces.lightStrip()
      : radius === outer || radius === inner
        ? surfaces.paintedMetal()
        : strips(surfaces.interior(width === 4));
    mat.color.setHex(color);
    const mesh = new THREE.Mesh(
      new THREE.CylinderGeometry(
        radius,
        radius,
        width,
        segments,
        1,
        true,
      ).rotateX(Math.PI / 2),
      mat,
    );
    mesh.position.z = z;
    root.add(mesh);
  }
  const marker = new THREE.Group();
  root.add(marker);
  for (const side of [-1, 1]) {
    const face = new THREE.Mesh(
      new THREE.RingGeometry(inner, outer, segments),
      metal,
    );
    if (side < 0) face.geometry.rotateY(Math.PI);
    face.position.z = 23 * side;
    root.add(face);
    const liner = new THREE.Mesh(face.geometry, lining);
    liner.position.z = face.position.z;
    root.add(liner);
    const highlight = surfaces.lightStrip();
    highlight.color.setHex(0x7ce4ff);
    const band = new THREE.Mesh(
      new THREE.RingGeometry(0.98, 1, segments),
      highlight,
    );
    band.position.z = 23.22 * side;
    marker.add(band);
  }
  belt(inner, 0, 46, graphite);
  for (let level = 1; level <= levels; level++) {
    const R = inner + spacing * level;
    if (!enclosed) belt(level === levels ? R - 0.01 : R, 0, 46, 0x526071);
    if (level === levels) belt(R, 0, 46, graphite);
    for (const side of [-1, 1]) {
      const trim = surfaces.lightStrip();
      trim.color.setHex(amber);
      const edge = new THREE.Mesh(
        new THREE.RingGeometry(R - 0.45, R, segments),
        trim,
      );
      edge.position.z = 23.1 * side;
      root.add(edge);
      if (enclosed) continue;
      belt(R - 0.02, side * 12.5, 4, graphite);
      for (const lane of [10.6, 14.4])
        belt(R - 0.04, side * lane, 0.12, amber, true);
      belt(R - spacing + 0.06, side * 12.5, 1.6, 0xffecb9, true);
      const wall = new THREE.Mesh(
        new THREE.RingGeometry(R - spacing, R, segments),
        strips(surfaces.interior()),
      );
      wall.material.color.setHex(0x384658);
      wall.position.z = 3 * side;
      root.add(wall);
    }
    // Opposite sectors carry matching equipment so the nominal load balances.
    const count =
      8 * Math.max(1, Math.floor((2 * Math.PI * (R - 6)) / (8 * 7)));
    for (let i = 0; i < count; i++) {
      const a = (i * 2 * Math.PI) / count;
      for (const side of [-1, 1]) {
        // Exterior service panels and lights identify each story.
        parts.add(
          a,
          R - spacing / 2,
          side * 23.04,
          spacing - 1.2,
          0.34,
          0.12,
          steel,
        );
        lights.add(
          a,
          R - 2,
          side * 23.06,
          0.6,
          3.6,
          0.1,
          i % 4 ? 0xffdda3 : 0x6e8499,
        );
        // Stacked disks have no interior depot route. The opaque exterior
        // covers all machinery, including during the X-Ray crossfade.
        if (!coils) continue;
        // Strapped cargo containers and rolls of raw stock.
        const z = side * 19;
        parts.add(a, R - 0.18, z, 0.36, 5, 7, graphite);
        if ((i % (count / 2)) % 3 === 1) {
          coils.add(a, R - 2, z, 3.3, 4, 3.3, steel);
          coils.add(a, R - 2, z, 1.5, 4.1, 1.5, graphite);
        } else {
          parts.add(a, R - 2, z, 3.3, 4.6, 6.5, i % 2 ? 0xc96339 : 0x407fa0);
          for (const dz of [-2, 2])
            parts.add(a, R - 2, z + dz, 3.4, 4.7, 0.2, amber);
        }
        // Machine bed, motor, spindle and control panel across the lane.
        const base = side * 6.8;
        parts.add(a, R - 0.5, base, 1, 5, 5, graphite);
        parts.add(a, R - 2, base, 2, 3.8, 3.5, amber);
        coils.add(a, R - 3.2, base, 2, 3.2, 2, steel);
        coils.add(a, R - 3.2, base, 0.9, 5, 0.9, graphite);
        lights.add(a, R - 2, side * 8.6, 0.5, 1.2, 0.12, 0x63ffdf);
        if (i % 2 === 0) {
          // Bridge crane over the lane, with the hoist parked over cargo.
          for (const post of [3.8, 22.6])
            parts.add(a, R - 3, side * post, 6, 0.6, 0.55, amber);
          parts.add(a, R - 6, side * 13.2, 0.6, 0.8, 19.4, amber);
          parts.add(a, R - 5.35, z, 0.85, 1.5, 1.8, graphite);
          lights.add(a, R - 5.65, side * 12.5, 0.1, 0.5, 5, 0xffedbf);
        }
      }
    }
  }
  parts.finish();
  lights.finish();
  coils?.finish();
  return { root, marker };
}
