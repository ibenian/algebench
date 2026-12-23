import type { MeshStandardMaterial } from "three";

// Approximate each circular ceiling light by its local tangent. The shader
// evaluates only the nearest aisle, even in a many-storey warehouse.
export function ceilingStrips(
  radius: number,
  z: number,
  halfGap = 0,
  spacing = 0,
  workLights?: { power: number; sideOffset?: number },
) {
  const layout = new THREE.Vector4(radius, z, halfGap, spacing);
  return function illuminate(material: MeshStandardMaterial) {
    const base = material.onBeforeCompile;
    material.defines.CEILING_STRIPS = 1;
    if (workLights) material.defines.WORK_LIGHTS = 1;
    if (workLights?.sideOffset) material.defines.SIDE_LIGHTS = 1;
    material.onBeforeCompile = function (shader, renderer) {
      base.call(material, shader, renderer);
      shader.uniforms.stripPower = { value: workLights?.power ?? 1 };
      shader.uniforms.sideOffset = { value: workLights?.sideOffset ?? 0 };
      shader.uniforms.stripLayout = { value: layout };
      shader.vertexShader =
        `varying vec3 stripPoint;\n` +
        shader.vertexShader.replace(
          "#include <project_vertex>",
          `#include <project_vertex>
        vec4 stripLocal = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          stripLocal = instanceMatrix * stripLocal;
        #endif
        stripPoint = (modelMatrix * stripLocal).xyz / length(modelMatrix[0].xyz);
          stripPoint.z -= originZ;`,
        );
      shader.fragmentShader =
        `varying vec3 stripPoint;
        uniform vec4 stripLayout; uniform float stripPower, sideOffset;\n` +
        shader.fragmentShader.replace(
          "#include <lights_fragment_end>",
          `#include <lights_fragment_end>
        float height = length(stripPoint.xy) - stripLayout.x;
        float aisle = stripLayout.y;
        if (stripLayout.w > 0.0) {
          height = mod(height, stripLayout.w);
          aisle *= sign(stripPoint.z);
        }
        vec3 up = normalize(mat3(viewMatrix) * vec3(-stripPoint.xy, 0.0));
        vec3 axis = viewMatrix[2].xyz;
        vec3 reflected = reflect(-normalize(vViewPosition), normal);
        float rise = dot(reflected, up);
        vec3 lampColor = vec3(1.0, 0.84, 0.65) * 0.25;
        #ifdef SIDE_LIGHTS
          const int count = 3;
        #else
          const int count = 2;
        #endif
        for (int i = 0; i < count; ++i) {
          float offset = (i == 0 ? -stripLayout.z : stripLayout.z);
          #ifdef SIDE_LIGHTS
            offset = float(i - 1) * sideOffset;
          #else
            if (i == 1 && stripLayout.z == 0.0) break;
          #endif
          float dz = aisle + offset - stripPoint.z;
          vec3 delta = up * height + axis * dz;
          float distance2 = dot(delta, delta);
          float incidence = max(0.0, dot(normal, delta)) * inversesqrt(max(distance2, 0.001));
          float falloff = smoothstep(0.0, 0.6, height) / (1.0 + 0.065 * distance2);
          #ifdef WORK_LIGHTS
            // Low-mounted work lights spill sideways onto people and freight.
            // A long source also lights faces parallel to the nearest ray.
            float tangent = abs(dot(normal, cross(up, axis)));
            incidence = max(incidence, 0.36 * tangent);
            falloff = stripPower / (1.0 + 0.12 * distance2);
          #endif
          float miss = height * dot(reflected, axis) / max(0.04, rise) - dz;
          float width = 0.4 + roughness * abs(height) * 0.32;
          float sheen = exp(-miss * miss / (width * width)) * smoothstep(0.04, 0.32, rise);
          reflectedLight.indirectDiffuse += lampColor * diffuseColor.rgb * (0.32 * incidence * falloff);
          reflectedLight.indirectSpecular += lampColor * (0.12 * sheen * falloff * (1.0 - roughness));
        }`,
        );
    };
    return material;
  };
}
