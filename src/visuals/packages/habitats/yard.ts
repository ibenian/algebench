import { ceilingStrips } from "/visuals/packages/habitats/strips.js";
import { suitedWalker } from "/visuals/packages/habitats/walker.js";
import { batch } from "/visuals/shared/parts.js";
import { beacons } from "/visuals/shared/beacons.js";
import type { surfaceLibrary } from "/visuals/shared/materials.js";

// The aft approach is clear up to the dock mouths at z = -22. The
// crew lane passes behind them, between the freight beds and the spokes.
export function cargoYard(
  inner: number,
  outer: number,
  bore: number,
  surfaces: ReturnType<typeof surfaceLibrary>,
) {
  const root = new THREE.Group();
  const box = new THREE.BoxGeometry();

  const steel = 0x889bae,
    dark = 0x354559,
    yellow = 0xffc54d;
  const gap = outer - inner,
    walk = outer - 0.5;
  const segments = 384;
  const handrail = ceilingStrips(walk - 0.96, -7, 1.38, 0, { power: 1.35 });
  const loading = ceilingStrips(walk - 3.12, -10.3, 0, 0, { power: 2.8 });
  const cargo = batch(root, box, loading(surfaces.matte()));
  const parts = batch(root, box, handrail(surfaces.coatedMetal()));
  const lamps = batch(root, box, surfaces.lightStrip());
  const worker = suitedWalker(box, handrail(surfaces.matte()));
  root.add(worker);
  function rail(r: number, z: number, w: number, color: number, lit = false) {
    const mat = lit
      ? surfaces.lightStrip()
      : handrail(r === walk ? surfaces.matte() : surfaces.brushedSteel());
    mat.color.setHex(color);
    const mesh = new THREE.Mesh(
      new THREE.CylinderGeometry(r, r, w, segments, 1, true).rotateX(
        Math.PI / 2,
      ),
      mat,
    );
    mesh.position.z = z;
    root.add(mesh);
  }
  rail(walk, -7, 3, dark);
  for (const z of [-8.38, -5.62]) {
    rail(walk - 0.03, z, 0.14, yellow);
    rail(walk - 0.96, z, 0.075, 0xffdd9a, true);
    rail(walk - 1.05, z, 0.09, steel);
    rail(walk - 0.52, z, 0.055, steel);
  }
  const n = 8 * Math.ceil((2 * Math.PI * walk) / 32);
  for (let j = 0; j < n; j++) {
    const a = (2 * Math.PI * j) / n;
    parts.add(a, walk - 0.015, -7, 0.03, 0.07, 2.65, steel);
    for (const z of [-8.38, -5.62])
      parts.add(a, walk - 0.53, z, 1.06, 0.08, 0.08, steel);
    if (j % 4 === 0) parts.add(a, walk + 0.23, -7, 0.52, 0.48, 3, steel);
  }

  // One matched pair of axial airlocks per size, fed by a radial lift.
  const approach = beacons(root);
  for (let i = 0; i < 4; i++) {
    const a = (3 * Math.PI) / 8 + (i * Math.PI) / 2;
    const size = bore * (i + 1);
    const center = (inner + outer) / 2;
    parts.add(a, center, -10, gap, 1.8, 1.6, steel);
    for (const side of [-1, 1]) {
      const r = center + (side * gap) / 4;
      const color = side < 0 ? 0x48ebdf : 0xff9147;
      approach.add(a, r, -22.3, color);
      const collar = new THREE.Group();
      collar.position.set(r * Math.cos(a), r * Math.sin(a), 0);
      root.add(collar);
      for (const [radius, z, length, tint] of [
        [size * 0.545, -16, 11, steel],
        [size * 0.575, -21.5, 1, color],
        [size * 0.5, -21.95, 0.12, 0x101b2c],
      ] as const) {
        const mat = surfaces.brushedSteel();
        // The collar light spills across the shutter from its circumference.
        const base = mat.onBeforeCompile;
        mat.onBeforeCompile = function (shader, renderer) {
          base.call(mat, shader, renderer);
          shader.uniforms.collarTint = { value: new THREE.Color(color) };
          shader.uniforms.rimRadius = { value: size * 0.5 };
          shader.fragmentShader =
            "uniform vec3 collarTint; uniform float rimRadius;\n" +
            shader.fragmentShader.replace(
              "#include <lights_fragment_end>",
              `#include <lights_fragment_end>
            float inset = abs(length(surfacePoint.xy) / rimRadius - 1.0);
            float spill = 0.055 + 0.38 * exp(-4.0 * inset);
            reflectedLight.indirectDiffuse += collarTint * (diffuseColor.rgb + 0.15) * spill;`,
            );
        };
        mat.color.setHex(tint);
        const tube = new THREE.Mesh(
          new THREE.CylinderGeometry(radius, radius, length, 48).rotateX(
            Math.PI / 2,
          ),
          mat,
        );
        tube.position.z = z;
        collar.add(tube);
      }
      // Recessed shutter and illuminated markings inside the lip.
      const rim = surfaces.lightStrip();
      rim.color.setHex(color);
      const lip = new THREE.Mesh(
        new THREE.RingGeometry(size * 0.5, size * 0.575, 48),
        rim,
      );
      lip.position.z = -22.08;
      collar.add(lip);
      for (const sign of [-1, 1]) {
        lamps.add(
          a,
          r + sign * size * 0.28,
          -22.04,
          0.035 * size,
          size * 0.65,
          0.04,
          color,
        );
      }
      // A hoist at the side of the dock keeps the approach unobstructed.
      const crane = a + (side * (size * 0.62 + 2.6)) / r;
      parts.add(crane, center, -11, gap - 0.55, 0.65, 0.76, yellow);
      parts.add(crane, r, -15, 0.85, 0.88, 9, yellow);
      parts.add(crane, r, -19, 1.2, 1.15, 1.7, steel);
      parts.add(crane, r + 1, -19, 1.2, 0.2, 0.2, dark);
      lamps.add(crane, r + 1.55, -19, 0.28, 1, 0.4, color);
    }
    // Tie-down platforms and exposed freight pods between docking pairs.
    const stacks = Math.max(2, Math.floor((walk * Math.PI) / 2 / 10) - 2);
    for (let j = 0; j < stacks; j++) {
      const b = a + Math.PI / 4 + ((j - (stacks - 1) / 2) * 8) / walk;
      const color = j % 2 ? 0xcc6c40 : 0x457da3;
      parts.add(b, walk, -15, 0.42, 6.7, 13, steel);
      cargo.add(b, walk - 1.6, -15, 2.8, 5.4, 9, color);
      for (const dz of [-3, 3])
        cargo.add(b, walk - 1.6, -15 + dz, 2.9, 5.55, 0.29, yellow);
      for (const dz of [-1.9, 0, 1.9])
        cargo.add(b, walk - 3.03, -15 + dz, 0.12, 5.3, 0.14, dark);
      parts.add(b, walk - 3.05, -10.49, 0.28, 4, 0.36, dark);
      lamps.add(b, walk - 3.12, -10.3, 0.14, 3.7, 0.08, 0xffedbb);
    }
  }
  approach.finish();
  cargo.finish();
  parts.finish();
  lamps.finish();
  return { root, worker };
}
