import type { surfaceLibrary } from "/visuals/shared/materials.js";
import { batch, release } from "/visuals/shared/parts.js";

export const gates = [-100, 100] as const;

// Stay on the current side of each closed bulkhead, including large wheel
// steps. The route runs inside the pressure tube from the end dock toward C.
export function passageLimit(
  z: number,
  previous: number,
  sealed: readonly boolean[],
) {
  let next = Math.min(258, Math.max(-298, z));
  gates.forEach((gate, i) => {
    if (sealed[i])
      next =
        previous < gate ? Math.min(next, gate - 2) : Math.max(next, gate + 2);
  });
  return next;
}

// Evaluate the eight longitudinal fixtures only on tube surfaces. Work in
// metres so translating the elevator moves it through each pool of light.
function tubeLighting(mat: import("three").MeshStandardMaterial) {
  const base = mat.onBeforeCompile;
  mat.defines.TUBE_LIGHTS = 1;
  mat.onBeforeCompile = (shader, renderer) => {
    base.call(mat, shader, renderer);
    shader.vertexShader =
      "varying vec3 tubePoint;\n" +
      shader.vertexShader.replace(
        "#include <project_vertex>",
        `#include <project_vertex>
      vec4 localTube = vec4(transformed, 1.);
      #ifdef USE_INSTANCING
        localTube = instanceMatrix * localTube;
      #endif
      tubePoint = (modelMatrix * localTube).xyz / length(modelMatrix[0].xyz);`,
      );
    shader.fragmentShader =
      "varying vec3 tubePoint;\n" +
      shader.fragmentShader.replace(
        "#include <lights_fragment_end>",
        `#include <lights_fragment_end>
      float bay = mod(tubePoint.z, 20.) - 10.;
      vec3 tint = tubePoint.z < -100. ? vec3(1.,.76,.46) :
        (tubePoint.z > 100. ? vec3(.79,.67,1.) : vec3(.49,.86,1.));
      vec3 ray = reflect(-normalize(vViewPosition), normal);
      vec2 radial = vec2(1., 0.);
      for (int i=0; i<8; ++i) {
        vec2 xy = radial * 4.48 - tubePoint.xy;
        float dz = clamp(bay, -8., 8.) - bay;
        vec3 delta = mat3(viewMatrix) * vec3(xy,dz);
        float d2 = max(dot(delta,delta), .01);
        vec3 L = delta * inversesqrt(d2);
        float incidence = max(dot(normal,L), 0.);
        float sheen = pow(max(dot(ray,L),0.), 32.);
        vec3 power = tint * (.73 / (1. + .46 * d2));
        reflectedLight.indirectDiffuse += power * diffuseColor.rgb * incidence;
        reflectedLight.indirectSpecular += power * sheen * (1. - roughness);
        radial = .70710678 * vec2(radial.x-radial.y,radial.x+radial.y);
      }`,
      );
  };
  return mat;
}

export function serviceSpine(surfaces: ReturnType<typeof surfaceLibrary>) {
  const root = new THREE.Group(),
    capsule = new THREE.Group();
  root.add(capsule);
  const box = new THREE.BoxGeometry();
  // Closed frame and capsule boxes only expose their outward faces.
  // Glass still needs both sides for views from inside the tube.
  const steel = tubeLighting(surfaces.brushedSteel());
  const paint = tubeLighting(surfaces.coatedMetal());
  steel.side = paint.side = THREE.FrontSide;
  const frame = batch(root, box, steel);
  const lamps = batch(root, box, surfaces.lightStrip());
  const pod = batch(capsule, box, paint);
  const signals = batch(capsule, box, surfaces.lightStrip());
  // Eight transparent strips alternate with opaque, load-bearing ribs.
  // Each pane spans one bay between the transverse pressure frames.
  const pitch = Math.PI / 4,
    rib = 0.24;
  function arc(r: number, angle: number) {
    return new THREE.CylinderGeometry(
      r,
      r,
      1,
      8,
      1,
      true,
      Math.PI / 2 - angle / 2,
      angle,
    ).rotateX(Math.PI / 2);
  }
  const glass = new THREE.MeshStandardMaterial({
    color: 0x82ceff,
    roughness: 0.15,
    metalness: 0.22,
    transparent: true,
    opacity: 0.12,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const panes = batch(root, arc(5, pitch - rib), glass);
  const outer = surfaces.paintedMetal();
  const inner = tubeLighting(surfaces.interior());
  outer.side = THREE.FrontSide;
  inner.side = THREE.BackSide;
  const shell = batch(root, arc(5.1, rib), outer);
  const lining = batch(root, arc(4.95, rib), inner);
  function bulkhead(z: number) {
    const panel = tubeLighting(surfaces.coatedMetal());
    panel.color.setHex(0x8995a6);

    const door = new THREE.Mesh(
      new THREE.CylinderGeometry(5, 5, 0.6, 64).rotateX(Math.PI / 2),
      panel,
    );
    door.position.z = z;
    root.add(door);
    const bars = batch(door, box, surfaces.lightStrip());
    for (const side of [-1, 1]) {
      for (const turn of [-1, 1])
        bars.add((turn * Math.PI) / 4, 0, side * 0.33, 8, 0.16, 0.04, 0xff3624);
    }
    bars.finish();
    return door;
  }
  const doors = gates.map((z) => {
    const panel = bulkhead(z);
    const signal = surfaces.lightStrip();
    for (const side of [-1, 1]) {
      const band = new THREE.Mesh(new THREE.RingGeometry(4.3, 5, 64), signal);
      band.position.z = z + side * 0.42;
      root.add(band);
    }
    return { panel, signal };
  });
  for (const z of [-300, 260]) bulkhead(z);
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    shell.add(a, 0, -20, 1, 1, 560, 0xbcc8dc);
    lining.add(a, 0, -20, 1, 1, 560, 0x8194aa);
    for (const side of [-1, 1])
      frame.add(a + (side * rib) / 2, 5, -20, 0.24, 0.1, 560, 0x54697e);
    frame.add(a, 5.56, -20, 0.9, 1.1, 560, 0xb3c6d4);
    for (let z = -300; z <= 260; z += 20) {
      frame.add(a, 5.55, z, 0.7, 4.6, 1, 0x597489);
      if (z === 260) continue;
      panes.add(a + pitch / 2, 0, z + 10, 1, 1, 19.7, 0xffffff);
      frame.add(a + pitch / 2, 4.94, z, 0.46, 3.1, 0.36, 0x71859b);
      // Interrupted rails leave space for the hatch seals.
      frame.add(a, 4.56, z + 10, 0.12, 0.16, 18.6, 0xcadbea);
      const tint = z < -100 ? 0xffb85e : z < 100 ? 0x55dfff : 0xcb9aff;
      lamps.add(a, 4.48, z + 10, 0.08, 0.23, 16, tint);
      lamps.add(a, 4.58, z + 1, 0.12, 3.8, 0.12, tint);
    }
    for (const z of [-300, 260]) {
      frame.add(a, 8, z, 6, 6.9, 10, 0x7792a3);
      lamps.add(a, 11, z, 0.6, 6.8, 1.4, 0x60ffdb);
    }
    // Reserve the annulus outside the 2.5 m cargo envelope for crew.
    pod.add(a, 1.92, 0, 0.65, 1.85, 11, 0xffac31);
    for (const z of [-4, 4]) signals.add(a, 2.28, z, 0.25, 1.9, 1.5, 0xffed88);
  }
  // Observation platform on the elevator, aligned with a window strip.
  const top = Math.PI / 2 - pitch / 2;
  pod.add(top, 2.47, 2, 0.16, 2.6, 6, 0x455568);
  for (const side of [-1, 1]) {
    for (const z of [-0.9, 2, 4.9])
      pod.add(top, 2.96, z, 0.9, 0.07, 0.07, 0xffb64a, 0, 0, 1.24 * side);
    signals.add(top, 3.42, 2, 0.055, 0.08, 6, 0x73dbff, 0, 0, 1.24 * side);
  }
  pod.add(top, 3.38, 4.9, 0.08, 2.55, 0.08, 0xffb64a);
  for (const group of [frame, lamps, pod, signals, panes, shell, lining])
    group.finish();
  const up = new THREE.Vector3(Math.cos(top), Math.sin(top), 0);
  return {
    root,
    carZ: () => capsule.position.z,
    ride() {
      return {
        point: capsule.position.clone().addScaledVector(up, 4.1),
        up,
        forward: new THREE.Vector3(0, 0, 1)
          .addScaledVector(up, -0.08)
          .normalize(),
      };
    },
    update(z: number | undefined, sealed: readonly boolean[]) {
      capsule.visible = z !== undefined;
      capsule.position.z = z ?? 0;
      doors.forEach(({ panel, signal }, i) => {
        panel.visible = !!sealed[i];
        signal.color.setHex(sealed[i] ? 0xff4023 : 0x5affae);
      });
    },
    dispose: () => release(root),
  };
}
