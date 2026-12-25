import { drumDaylight } from "/visuals/packages/habitats/daylight.js";
import { ceilingStrips } from "/visuals/packages/habitats/strips.js";
import { suitedWalker } from "/visuals/packages/habitats/walker.js";
import { batch } from "/visuals/shared/parts.js";
import { beacons } from "/visuals/shared/beacons.js";
import { rimLighting } from "/visuals/packages/habitats/rim-light.js";
const tau = 2 * Math.PI;
export function drum(
  R: number,
  surfaces: ReturnType<
    typeof import("/visuals/shared/materials.js").surfaceLibrary
  >,
  options: { sharedHub?: boolean; accent?: number; stacked?: boolean } = {},
) {
  const root = new THREE.Group(),
    deck = new THREE.Group();
  const fineTrim = new THREE.Group();
  root.add(deck, fineTrim);
  const metal = surfaces.paintedMetal(),
    glow = surfaces.lightStrip();
  const box = new THREE.BoxGeometry();
  // Flush details on the stacked drums need only the exposed face. Their
  // backing cylinders and end plates still occlude light and cast shadows.
  const endFace = options.stacked ? new THREE.PlaneGeometry() : box;
  const radialFace = options.stacked
    ? new THREE.PlaneGeometry().rotateY(Math.PI / 2) : box;
  // Boxes are closed solids. Keep the thin rim panels double-sided.
  const solid = surfaces.paintedMetal();
  solid.side = THREE.FrontSide;
  const glass = batch(root, endFace, surfaces.warmGlass()),
    panels = batch(root, box, solid),
    lights = batch(root, box, glow);
  const skin = options.stacked ? batch(root, radialFace, metal) : panels;
  const trim = options.stacked ? batch(root, endFace, metal) : panels;
  const bars = options.stacked ? batch(root, radialFace, glow) : lights;
  const white = 0xc2cbd6,
    dark = 0x273447,
    gold = 0xffb454;
  const N = Math.ceil((R * tau) / (options.stacked ? 10 : 5) / 8) * 8,
    da = tau / N;
  const segments = Math.max(256, N);
  const markers = beacons(root);
  const count = 8 * Math.max(1, Math.round(R / 250));
  for (let i = 0; i < count; i++) {
    const a = (tau * i) / count;
    const color = i % 4 === 0 ? 0xff4924 : options.accent ?? 0xb6eaff;
    for (const side of [-1, 1])
      markers.add(a, R + 9, 25.8 * side, color);
    if (i % 2 === 0) markers.add(a, R + 11, 0, color);
  }
  markers.finish();
  const illumination = rimLighting(R + 10, N, count, options.accent ?? 0xb6eaff);
  illumination.apply(metal);
  illumination.apply(solid);
  glow.defines.RIM_LIGHT = 1;
  const daylight = drumDaylight(R, N);
  const strips = ceilingStrips(R - 5.70, 12.5, 2);
  const indoor = (floor = false) =>
    daylight.apply(strips(surfaces.interior(floor)));
  function ring(
    r: number,
    z: number,
    w: number,
    c: number,
    lit = false,
    parent = root,
  ) {
    const geo = new THREE.CylinderGeometry(r, r, w, segments, 1, true).rotateX(
      Math.PI / 2,
    );
    const mat = lit
      ? surfaces.lightStrip()
      : parent === deck
        ? indoor(r > R - 1)
        : r === R
          ? indoor()
          : r >= R + 10 ? illumination.apply(surfaces.paintedMetal()) : surfaces.paintedMetal();
    // The solid floor blocks light from outside. Keep its sun-facing
    // interior out of the depth pass to prevent grazing-angle self-shadow.
    if (r === R || (parent === deck && r > R - 0.1)) mat.shadowSide = THREE.FrontSide;
    mat.color.setHex(c);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.z = z;
    parent.add(mesh);
  }
  ring(R + 10, 0, 50, dark);
  ring(R, 0, 50, 0x787e86);
  ring(R - 6, 0, 50, 0x8792a2);
  for (const sign of [-1, 1]) {
    for (const [inner, outer] of [
      [R - 6, R - 4],
      [R - 0.7, R + 10],
    ] as const) {
      const face = new THREE.Mesh(
        new THREE.RingGeometry(inner, outer, segments),
        metal,
      );
      face.position.z = 25 * sign;
      root.add(face);
    }
    if (options.accent !== undefined) {
      const trim = surfaces.lightStrip();
      trim.color.setHex(options.accent);
      const band = new THREE.Mesh(
        new THREE.RingGeometry(R + 3, R + 7, segments),
        trim,
      );
      band.position.z = 25.2 * sign;
      root.add(band);
      ring(R + 10.5, sign * 19, 2, options.accent, true);
    }
    for (const z of [2, 21, 24.6])
      ring(R + 10.04, z * sign, 0.46, z === 21 ? 0xb37632 : dark, false, fineTrim);
  }
  for (let i = 0; i < N; i++) {
    const a = i * da,
      w = (R + 10) * da;
    for (const side of [-1, 1]) {
      for (const z of [5, 14, 23])
        skin.add(
          a,
          options.stacked ? R + 10.015 : R + 9.84,
          z * side,
          0.35,
          w * 0.979,
          z === 23 ? 3.8 : 8.85,
          i % 5 === 0 ? 0x8994a4 : white,
        );
      trim.add(
        a,
        R + 4.6,
        (options.stacked ? 25.16 : 25) * side,
        9.7,
        w * 0.9,
        0.32,
        i % 4 === 0 ? 0x8192a5 : white,
      );
      panels.add(a, R - 2.5, 25 * side, 5, 0.38, 0.6, dark);
      if (i % 6 !== 0)
        glass.add(
          a + da / 2,
          R - 2.4,
          24.98 * side,
          2.85,
          (R - 2.5) * da * 0.84,
          0.08,
          i % 3 ? gold : 0xce7832,
        );
      skin.add(a, options.stacked ? R - 6.12 : R - 5.94, 13 * side, 0.28, (R - 6) * da * 0.96, 23, white);
      if (i % 3 === 0)
        panels.add(a, R + 10.1, side * 16, 0.65, w * 0.6, 3, dark);
    }
    skin.add(a, options.stacked ? R + 10.06 : R + 10.01, 0, 0.1, w, 5, dark);
    for (const z of [-1, 1])
      bars.add(
        a,
        R + 10.11,
        z,
        0.12,
        w * 0.76,
        1.35,
        i % 7 === 0 ? 0x694a37 : gold,
      );
  }
  const ports = new THREE.Group();
  if (!options.sharedHub) {
    if (options.accent !== undefined && !options.stacked) {
      root.add(ports);
      const guides = beacons(ports);
      for (const sign of [-1, 1]) {
        for (let i = 0; i < 4; i++)
          guides.add(i * tau / 4, 5.2, 28 * sign, 0x57ffcc);
        ring(5, 24 * sign, 8, white, false, ports);
        ring(5.1, 27 * sign, 1.6, 0x6fffc4, true, ports);
      }
      guides.finish();
    }
    // Eight triangular lattice spans, with longitudinal rails and alternating braces.
    const hub = Math.min(13, R * 0.27),
      length = R - 6 - hub,
      bays = Math.ceil(length / 6);
    for (let i = 0; i < 8; i++) {
      const a = (i * tau) / 8;
      for (const side of [-1, 1]) {
        panels.add(a, hub + length / 2, side * 2, length, 1.1, 0.65, white);
        for (let j = 0; j < bays; j++) {
          const r = hub + ((j + 0.5) * length) / bays;
          panels.add(
            a,
            r,
            0,
            Math.hypot(length / bays, 4),
            0.42,
            0.38,
            0x93a8c1,
            side * Math.atan2(4, length / bays),
          );
          if (side === 1) lights.add(a, r, 2.4, 0.5, 0.48, 0.1, gold);
        }
        panels.add(a, R - 6, 0, 4, 4, 6, dark);
      }
    }
    // Only the exposed steps of the collar need shading. Continuous nested
    // cylinders would shade the same pixels repeatedly with logarithmic depth.
    const bore = options.stacked ? 7 : 0;
    const steps = [
      [hub, 14.5, white],
      [hub * 0.88, 17, dark],
      [hub * 0.72, 18, white],
      [hub * 0.56, 19.5, dark],
      [hub * 0.38, 20, 0x526179],
    ] as const;
    let previous = 0;
    for (const [i, [radius, half, color]] of steps.entries()) {
      if (radius <= bore) break;
      const inner = Math.max(bore, steps[i + 1]?.[0] ?? 0);
      const mat = surfaces.paintedMetal();
      mat.color.setHex(color);
      mat.side = THREE.FrontSide;
      const height = previous ? half - previous : 2 * half;
      const wall = new THREE.CylinderGeometry(radius, radius, height, 64, 1, true)
        .rotateX(Math.PI / 2);
      const cap = new THREE.RingGeometry(inner, radius, 64);
      for (const sign of [-1, 1]) {
        if (previous || sign === 1) {
          const band = new THREE.Mesh(wall, mat);
          band.position.z = previous ? sign * (half + previous) / 2 : 0;
          root.add(band);
        }
        const end = new THREE.Mesh(cap, mat);
        end.position.z = sign * half;
        if (sign < 0) end.rotation.x = Math.PI;
        root.add(end);
      }
      previous = half;
    }
    if (bore && previous) {
      const lining = surfaces.paintedMetal();
      lining.side = THREE.BackSide;
      lining.color.setHex(dark);
      root.add(new THREE.Mesh(
        new THREE.CylinderGeometry(bore, bore, 2 * previous, 64, 1, true)
          .rotateX(Math.PI / 2), lining,
      ));
    }
    for (let j = 0; j < 32; j++)
      panels.add(
        (j * tau) / 32,
        hub,
        0,
        1,
        hub * 0.16,
        24,
        j % 4 ? white : dark,
      );
  }
  panels.finish();
  if (options.stacked) {
    for (const layer of [skin, trim, bars]) layer.finish().userData.castShadow = false;
  }
  if (!options.sharedHub || !options.stacked) lights.finish();
  const windows = glass.finish();

  // Promenade on the walker's +Z deck. The hull glazing is replaced with
  // open sight lines when aboard.
  const wood = indoor(), foliage = indoor();
  const crown = new THREE.DodecahedronGeometry(0.5);
  const sections: { group: typeof deck; angle: number; halfArc: number }[] = [];
  ring(R - 5.78, 12.5, 24, 0x8792a2, false, deck);
  ring(R - 0.01, 12.5, 6, 0xb79370, false, deck);
  for (const side of [-1, 1]) {
    ring(
      R - 0.05,
      12.5 + side * 2.8,
      0.12,
      options.accent ?? 0xffdd98,
      true,
      deck,
    );
    ring(R - 5.70, 12.5 + side * 2, 1, 0xffedcb, true, deck);
    ring(R - 1.05, 12.5 + side * 3, 0.11, 0xd2a772, true, deck);
  }
  const span = options.stacked ? 16 : N;
  for (let start = 0; start < N; start += span) {
    const end = Math.min(start + span, N);
    const group = new THREE.Group();
    deck.add(group);
    sections.push({ group, angle: (start + end - 1) * da / 2, halfArc: (end - start) * da / 2 });
    const furniture = batch(group, box, wood);
    const leaves = batch(group, crown, foliage);
    for (let i = start; i < end; i++) {
      const a = i * da;
      furniture.add(a, R - 0.025, 12.5, 0.018, 0.035, 5.52, 0x654c40);
      furniture.add(a, R - 5.62, 12.5, 0.12, 0.27, 24.8, 0x42485a);
      furniture.add(a, R - 3, 24.4, 6, 0.5, 1, 0x747989);
      for (const s of [-1, 1])
        furniture.add(a, R - 0.54, 12.5 + s * 3, 1.08, 0.08, 0.08, 0x423e3c);
      furniture.add(a, R - 0.3, 8, 0.6, 3.6, 2, 0x563c32);
      furniture.add(a, R - 1.55, 8, 2.7, 0.18, 0.22, 0x66442b);
      for (let j = 0; j < 9; j++)
        leaves.add(
          a + (Math.cos(j * 4) * 1.1) / R,
          R - 2.9 - 0.55 * Math.sin(j * 2),
          8 + Math.sin(j * 4),
          1.7,
          2,
          1.7,
          j % 2 ? 0x80ac44 : 0x327453,
        );
      furniture.add(a, R - 0.38, 16.5, 0.75, 2, 0.78, 0x734932);
      furniture.add(a, R - 0.81, 16.5, 0.16, 2.1, 0.86, 0xeab577);
    }
    furniture.finish();
    leaves.finish();
  }
  const walker = suitedWalker(box, indoor());
  deck.add(walker);
  return {
    root,
    deck,
    walker,
    daylight,
    illumination,
    windows,
    detail(x: number, y: number, z: number) {
      const radial = Math.hypot(x, y);
      // Sub-metre seams disappear at station scale.
      fineTrim.visible = Math.hypot(radial - R, z) < 1000;
      if (!deck.visible) return;
      // A sight line beyond two tangents to the ceiling crosses the roof.
      // Keep an extra bay at either end and all sections during approach.
      const aboard = radial >= R - 6 && radial <= R && Math.abs(z) < 25;
      const horizon = 2 * Math.acos((R - 6) / R) + da;
      const local = Math.atan2(y, x) - root.rotation.z;
      for (const { group, angle, halfArc } of sections)
        group.visible = !aboard || Math.cos(angle - local) >= Math.cos(horizon + halfArc);
    },
    ports,
  };
}
