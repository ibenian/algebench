import type { MeshStandardMaterial } from "three";

// The drum is centred on the lesson's Z axis. Share the aperture and rotation
// across every interior batch, including the independently moving walker.
export function drumDaylight(radius: number, bays: number) {
  const opening = new THREE.Vector3(radius, bays, 0);
  return {
    update(spin: number) {
      opening.z = spin;
    },
    apply(material: MeshStandardMaterial) {
      material.defines.WINDOWED = 1;
      const base = material.onBeforeCompile;
      material.onBeforeCompile = function (shader, renderer) {
        base.call(material, shader, renderer);
        shader.uniforms.drumOpening = { value: opening };
        shader.vertexShader =
          `varying vec3 drumPoint;\n` +
          shader.vertexShader.replace(
            "#include <project_vertex>",
            `#include <project_vertex>
          vec4 local = vec4(transformed, 1.0);
          #ifdef USE_INSTANCING
            local = instanceMatrix * local;
          #endif
          drumPoint = (modelMatrix * local).xyz / length(modelMatrix[0].xyz);
          drumPoint.z -= originZ;`,
          );
        shader.fragmentShader =
          `varying vec3 drumPoint;
        uniform vec3 drumOpening;\n` +
          shader.fragmentShader.replace(
            "#include <lights_fragment_end>",
            `#include <lights_fragment_end>
          #if NUM_DIR_LIGHTS > 0 && defined(USE_SHADOWMAP)
            vec2 uvShadow = vDirectionalShadowCoord[0].xy / vDirectionalShadowCoord[0].w;
            vec2 edgeShadow = abs(uvShadow * 2.0 - 1.0);
            float distant = smoothstep(0.96, 1.0, max(edgeShadow.x,edgeShadow.y));
            if (distant > 0.0) {
              vec3 dir = inverseTransformDirection(directionalLights[0].direction, viewMatrix);
              // Intersect the ray with the sunward end plate, then check the
              // nearest approach to the cylindrical ceiling along the segment.
              float travel = (25.0 - sign(dir.z) * drumPoint.z) / max(abs(dir.z), 0.0001);
              vec2 hit = drumPoint.xy + travel * dir.xy;
              float nearest = clamp(-dot(drumPoint.xy, dir.xy) /
                max(dot(dir.xy, dir.xy), 0.000001), 0.0, travel);
              float gap = length(drumPoint.xy + nearest * dir.xy) - (drumOpening.x - 6.0);
              float inset = drumOpening.x - length(hit);
              // Round the penumbra over the Sun's approximate angular radius.
              float blur = clamp(0.00465 * travel, 0.025, 0.48);
              float clear = smoothstep(-blur, blur, min(min(inset - 0.7, 4.0 - inset), gap));
              float section = (atan(hit.y, hit.x) - drumOpening.z) * drumOpening.y / 6.2831853;
              float post = abs(fract(section + 0.5) - 0.5) * 6.2831853 * length(hit) / drumOpening.y;
              clear *= smoothstep(0.25 - blur, 0.25 + blur, post);
              // Outside the local map, test the same openings analytically.
              reflectedLight.directDiffuse *= mix(1.0, clear, distant);
              reflectedLight.directSpecular *= mix(1.0, clear, distant);
            }
          #endif`,
          );
      };
      return material;
    },
  };
}
