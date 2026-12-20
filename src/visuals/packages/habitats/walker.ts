import { batch } from "/visuals/shared/parts.js";
import type { Material, BufferGeometry, Group } from "three";

export function suitedWalker(box: BufferGeometry, glow: Material) {
  const walker = new THREE.Group();
  const suit = batch(walker, box, glow);
  suit.add(0, -1, 0, 0.66, 0.36, 0.55, 0xe7edf6);
  suit.add(0, -1.56, 0, 0.43, 0.4, 0.4, 0x394860);
  suit.add(0, -1, -0.19, 0.43, 0.26, 0.35, 0xd79742);
  for (const side of [-1, 1])
    suit.add(0, -0.36, side * 0.15, 0.72, 0.2, 0.21, 0x253550);
  suit.finish();
  return walker;
}

export function placeWalker(
  walker: Group,
  radius: number,
  angle: number,
  z: number,
) {
  walker.rotation.z = angle;
  walker.position.set(radius * Math.cos(angle), radius * Math.sin(angle), z);
}
