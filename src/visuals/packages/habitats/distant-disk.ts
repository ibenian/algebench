import { batch } from "/visuals/shared/parts.js";
import { beacons } from "/visuals/shared/beacons.js";
import type { surfaceLibrary } from "/visuals/shared/materials.js";

// One-metre fittings can be replaced by their silhouette when they occupy
// about one CSS pixel. Hysteresis avoids swapping at the edge while orbiting.
export function useDistantDisk(
  radius: number,
  radial: number,
  axial: number,
  pixelScale: number,
  parallel: boolean,
  distant: boolean,
) {
  const nearest = Math.hypot(
    Math.max(0, radial - radius - 11),
    Math.max(0, Math.abs(axial) - 46),
  );
  const pixelsPerMetre = parallel
    ? pixelScale
    : pixelScale / Math.max(1, nearest);
  return pixelsPerMetre < (distant ? 1.65 : 1.35);
}

// Revolve the actual cross-sections, omitting the concealed floors and
// individual panel fittings. The detailed rail and its cars remain separate.
export function distantDisk(
  radius: number,
  freight: number,
  accent: number,
  surfaces: ReturnType<typeof surfaceLibrary>,
) {
  const root = new THREE.Group();
  const metal = surfaces.coatedMetal();
  const beams = batch(root, new THREE.BoxGeometry(), metal);
  const markers = beacons(root);
  const tau = Math.PI * 2;
  function shell(
    inner: number,
    outer: number,
    lo: number,
    hi: number,
    segments: number,
  ) {
    const profile = [
      new THREE.Vector2(inner, lo),
      new THREE.Vector2(outer, lo),
      new THREE.Vector2(outer, hi),
      new THREE.Vector2(inner, hi),
      new THREE.Vector2(inner, lo),
    ];
    const shape = new THREE.LatheGeometry(profile, segments).rotateX(
      Math.PI / 2,
    );
    // Hard edges at the transitions between the cylinder and its end plates.
    const flat = shape.toNonIndexed();
    shape.dispose();
    flat.computeVertexNormals();
    root.add(new THREE.Mesh(flat, metal));
  }
  for (const [r, color] of [
    [radius, accent],
    [radius / 3, 0xff805b],
    [radius / 6, 0xceb1ff],
  ] as const) {
    const n = Math.max(64, 8 * Math.ceil(Math.sqrt(r) * 1.25));
    shell(r - 6, r + 10, -25, 25, n);
    const trim = surfaces.lightStrip();
    trim.color.setHex(color);
    const band = new THREE.RingGeometry(r + 3, r + 7, n);
    const light = new THREE.CylinderGeometry(
      r + 10.25,
      r + 10.25,
      2,
      n,
      1,
      true,
    ).rotateX(Math.PI / 2);
    const count = 8 * Math.max(1, Math.round(r / 250));
    for (const sign of [-1, 1]) {
      const face = new THREE.Mesh(band, trim);
      face.position.z = 25.2 * sign;
      const strip = new THREE.Mesh(light, trim);
      strip.position.z = 19 * sign;
      root.add(face, strip);
      for (let j = 0; j < count; j++)
        markers.add(
          (tau * j) / count,
          r + 9,
          25.8 * sign,
          j % 4 ? color : 0xff4924,
        );
    }
    for (let j = 0; j < count; j += 2)
      markers.add((tau * j) / count, r + 11, 0, color);
  }
  shell(7, 13, -20, 20, 32);
  shell(19, freight, -23, 23, 96);
  shell(radius / 6 - 5.5, radius / 6 - 1, -45, -25, 96);
  for (let i = 0; i < 8; i++) {
    const a = (i * tau) / 8;
    const span = radius - 19;
    for (const sign of [-1, 1])
      beams.add(a, 13 + span / 2, sign * 2, span, 1.1, 0.65, 0xc2cbd6);
    const bays = Math.ceil(span / 12);
    for (let j = 0; j < bays; j++) {
      beams.add(
        a,
        13 + ((j + 0.5) * span) / bays,
        0,
        Math.hypot(span / bays, 4),
        0.62,
        0.55,
        0x93a8c1,
        (j % 2 ? 1 : -1) * Math.atan2(4, span / bays),
      );
    }
  }
  beams.finish();
  markers.finish();
  return root;
}
