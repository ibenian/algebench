import { placeWalker } from "/visuals/packages/habitats/walker.js";
import { drum } from "/visuals/packages/habitats/drum.js";
import { release } from "/visuals/shared/parts.js";
import { variantCache } from "/visuals/core/cache.js";
import type { surfaceLibrary } from "/visuals/shared/materials.js";

// All distances are in metres. The spin axis is local Z.
export function rotatingDrum(
  surfaces: ReturnType<typeof surfaceLibrary>,
  options?: Parameters<typeof drum>[2],
) {
  const models = variantCache(
    options?.stacked ? 1 : 3,
    (radius: number) => drum(radius, surfaces, options),
    (model) => release(model.root),
  );

  const root = new THREE.Group();
  let model: ReturnType<typeof drum> | undefined;
  let radius = 0;
  return {
    root,
    update(
      R: number,
      spin: number,
      observerAngle: number,
      z: number,
      interior: number,
      showPorts = false,
    ) {
      if (!model || radius !== R) {
        model?.root.removeFromParent();
        radius = R;
        model = models.get(R);
        root.add(model.root);
      }
      const walk = observerAngle - spin;
      model.root.rotation.z = spin;
      model.daylight.update(spin);
      model.illumination.update(spin);
      placeWalker(model.walker, R, walk, z);
      model.ports.visible = showPorts;
      model.deck.visible = interior > 0.35;
      model.windows.visible = interior < 0.8;
    },
    detail(x: number, y: number, z: number) {
      model?.detail(x, y, z);
    },
    dispose: models.dispose,
  };
}

// Sample the promenade at the requested height. Its inward normal points at the axle.
export function promenade(
  R: number,
  angle: number,
  z: number,
  distance: number,
  height = 1.65,
) {
  const a = angle + distance / R;
  const c = Math.cos(a),
    b = Math.sin(a);
  return {
    point: new THREE.Vector3(c * (R - height), b * (R - height), z),
    up: new THREE.Vector3(-c, -b, 0),
    forward: new THREE.Vector3(-b, c, 0),
  };
}
