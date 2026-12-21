import type { DirectionalLight, Vector3 } from "three";

export const shadowSize = 2048;

// Half the width in world units at the orbit target. Quantize upward in
// half stops so a small camera movement doesn't rescale every shadow texel.
export function detailRadius(
  extent: number,
  unit: number,
  distance: number,
  projectionX: number,
  projectionY: number,
  parallel: boolean,
) {
  const half =
    (parallel ? 1 : distance) /
    Math.min(Math.abs(projectionX), Math.abs(projectionY));
  const step = Math.ceil(2 * Math.log2(Math.max(1, half / (32 * unit))));
  return Math.min(extent, unit * Math.min(208, 32 * 2 ** (step / 2)));
}

// Both cameras look along the same rays. Snap only their transverse
// coordinates, keeping the sampling grid stationary while panning.
export function shadowCamera() {
  const x = new THREE.Vector3(),
    y = new THREE.Vector3();
  return (
    light: DirectionalLight,
    sun: Vector3,
    center: Vector3,
    radius: number,
    depth: number,
  ) => {
    const cam = light.shadow.camera;
    const texel = (2 * radius) / shadowSize;
    x.crossVectors(cam.up, sun);
    if (x.lengthSq() === 0) x.set(1, 0, 0);
    x.normalize();
    y.crossVectors(sun, x);
    const target = light.target.position.copy(center);
    for (const axis of [x, y]) {
      const value = center.dot(axis);
      target.addScaledVector(axis, Math.round(value / texel) * texel - value);
    }
    light.position.copy(target).addScaledVector(sun, depth);
    cam.left = cam.bottom = -radius;
    cam.right = cam.top = radius;
    cam.near = depth * 0.001;
    cam.far = depth * 2;
    light.shadow.normalBias = 1.65 * texel;
    cam.updateProjectionMatrix();
  };
}

// Replace just the directional lookup in Three r137's unrolled lighting
// loop. Point lights keep their own shadow code. Enclosed decks retain
// their window/ceiling tests outside the local map.
export function adaptiveLighting(chunk: string) {
  return chunk.replace(
    /directLight\.color \*= [^;]*getShadow\( directionalShadowMap\[ i \][^;]*;/,
    (original) => `
      #if NUM_DIR_LIGHT_SHADOWS == 2 && !defined(INTERIOR)
        #if UNROLLED_LOOP_INDEX == 0
          if (receiveShadow && directLight.visible) {
            vec2 edge = abs(2.0 * vDirectionalShadowCoord[0].xy - 1.0);
            float blend = smoothstep(0.78, 0.98, max(edge.x,edge.y));
            float detail = 1.0;
            float wide = 1.0;
            if (blend < 1.0) {
              detail = getShadow(directionalShadowMap[0], directionalLightShadows[0].shadowMapSize,
                directionalLightShadows[0].shadowBias, directionalLightShadows[0].shadowRadius,
                vDirectionalShadowCoord[0]);
            }
            if (blend > 0.0) {
              wide = getShadow(directionalShadowMap[1], directionalLightShadows[1].shadowMapSize,
                directionalLightShadows[1].shadowBias, directionalLightShadows[1].shadowRadius,
                vDirectionalShadowCoord[1]);
            }
            directLight.color *= mix(detail,wide,blend);
          }
        #endif
      #else
        ${original}
      #endif`,
  );
}
