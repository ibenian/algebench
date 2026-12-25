import { batch } from "/visuals/shared/parts.js";
import type { Material, BufferGeometry, Group } from "three";

export function suitedWalker(box: BufferGeometry, material: Material) {
  const walker = new THREE.Group();
  const suit = batch(walker, box, material);
  suit.add(0, -1, 0, 0.66, 0.36, 0.55, 0xe7edf6);
  suit.add(0, -1.56, 0, 0.43, 0.4, 0.4, 0x394860);
  suit.add(0, -1, -0.19, 0.43, 0.26, 0.35, 0xd79742);
  for (const side of [-1, 1])
    suit.add(0, -0.36, side * 0.15, 0.72, 0.2, 0.21, 0x253550);
  suit.finish();
  // Local contact occlusion remains visible even inside a sunless cabin.
  // The patch rides just above the aisle overlay and never writes depth.
  const contact = new THREE.Mesh(
    new THREE.PlaneGeometry(1.4, 1.6).rotateY(-Math.PI / 2),
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      vertexShader: `
        #include <common>
        #include <logdepthbuf_pars_vertex>
        varying vec2 foot;
        void main() {
          foot = uv - 0.5;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
          #include <logdepthbuf_vertex>
        }`,
      fragmentShader: `
        #include <logdepthbuf_pars_fragment>
        varying vec2 foot;
        void main() {
          vec2 p = vec2(foot.x, abs(foot.y) - 0.094);
          float shade = 0.54 * exp(-82. * dot(p,p)) + 0.28 * exp(-24. * dot(foot,foot));
          #include <logdepthbuf_fragment>
          gl_FragColor = vec4(0.,0.,0.,shade);
        }`,
    }),
  );
  contact.position.x = -0.055;
  walker.add(contact);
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
