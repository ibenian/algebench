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
  options: { sharedHub?: boolean; accent?: number } = {},
) {
  const root = new THREE.Group(),
    deck = new THREE.Group();
  root.add(deck);
  const metal = surfaces.paintedMetal(),
    glow = surfaces.lightStrip();
  const box = new THREE.BoxGeometry();
  const glass = batch(root, box, surfaces.warmGlass()),
    panels = batch(root, box, metal),
    lights = batch(root, box, glow);
  const white = 0xc2cbd6,
    dark = 0x273447,
    gold = 0xffb454;
  const N = Math.ceil((R * tau) / 5 / 8) * 8,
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
  glow.defines.RIM_LIGHT = 1;
  const daylight = drumDaylight(R, N);
  const strips = ceilingStrips(R - 5.88, 12.5, 2);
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
      ring(R + 10.04, z * sign, 0.46, z === 21 ? 0xb37632 : dark);
  }
  for (let i = 0; i < N; i++) {
    const a = i * da,
      w = (R + 10) * da;
    for (const side of [-1, 1]) {
      for (const z of [5, 14, 23])
        panels.add(
          a,
          R + 9.84,
          z * side,
          0.35,
          w * 0.979,
          z === 23 ? 3.8 : 8.85,
          i % 5 === 0 ? 0x8994a4 : white,
        );
      panels.add(
        a,
        R + 4.6,
        25 * side,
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
      panels.add(a, R - 5.94, 13 * side, 0.28, (R - 6) * da * 0.96, 23, white);
      if (i % 3 === 0)
        panels.add(a, R + 10.1, side * 16, 0.65, w * 0.6, 3, dark);
    }
    panels.add(a, R + 10.01, 0, 0.1, w, 5, dark);
    for (const z of [-1, 1])
      lights.add(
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
    if (options.accent !== undefined) {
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
    for (const [r, z, w, c] of [
      [1, 0, 29, white],
      [0.88, 0, 34, dark],
      [0.72, 0, 36, white],
      [0.56, 0, 39, dark],
      [0.38, 0, 40, 0x526179],
    ] as const) {
      const geo = new THREE.CylinderGeometry(hub * r, hub * r, w, 64).rotateX(
        Math.PI / 2,
      );
      const mat = surfaces.paintedMetal();
      mat.color.setHex(c);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.z = z;
      root.add(mesh);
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
  lights.finish();
  const windows = glass.finish();

  // Promenade on the walker's +Z deck. The hull glazing is replaced with
  // open sight lines when aboard.
  const furniture = batch(deck, box, indoor()),
    leaves = batch(deck, new THREE.DodecahedronGeometry(0.5), indoor());
  ring(R - 5.96, 12.5, 24, 0x8792a2, false, deck);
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
    ring(R - 5.88, 12.5 + side * 2, 1, 0xffedcb, true, deck);
    ring(R - 1.05, 12.5 + side * 3, 0.11, 0xd2a772, true, deck);
  }
  for (let i = 0; i < N; i++) {
    const a = i * da;
    furniture.add(a, R - 0.03, 12.5, 0.04, 0.035, 6, 0x654c40);
    furniture.add(a, R - 5.75, 12.5, 0.24, 0.27, 25, 0x42485a);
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
  const walker = suitedWalker(box, indoor());
  deck.add(walker);
  return {
    root,
    deck,
    walker,
    daylight,
    illumination,
    windows,
    ports,
  };
}
