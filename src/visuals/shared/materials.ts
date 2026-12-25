import type { MeshStandardMaterial } from "three";
import { adaptiveLighting } from "/visuals/core/shadows.js";

// Keep Three's instancing, normal transforms and physical lighting. Add
// object-local surface detail so it stays attached through spin and travel.
const shade: MeshStandardMaterial["onBeforeCompile"] = (shader) => {
  const varyings = "varying vec2 surfaceUV; varying vec3 surfacePoint;\n";
  shader.vertexShader =
    varyings +
    shader.vertexShader.replace(
      "#include <begin_vertex>",
      `#include <begin_vertex>
    surfaceUV = uv;
    surfacePoint = position;`,
    ).replace(
      "#include <shadowmap_vertex>",
      `#include <shadowmap_vertex>
    #if defined(DOUBLE_SIDED) && defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
      // The shadow camera looks away from the Sun. On the inside of a
      // cylinder Three's outward normal pushes the lookup behind the wall.
      // Reverse just the bias when it increases light-space depth.
      vec4 biasStep = directionalShadowMatrix[0] * vec4(
        shadowWorldNormal * directionalLightShadows[0].shadowNormalBias, 0.0);
      if (biasStep.z > 0.0) vDirectionalShadowCoord[0] -= 2.0 * biasStep;
      #if NUM_DIR_LIGHT_SHADOWS > 1
        biasStep = directionalShadowMatrix[1] * vec4(
          shadowWorldNormal * directionalLightShadows[1].shadowNormalBias, 0.0);
        if (biasStep.z > 0.0) vDirectionalShadowCoord[1] -= 2.0 * biasStep;
      #endif
    #endif`,
    );
  shader.fragmentShader =
    varyings +
    "uniform sampler2D reflectionSky;\n" +
    // Use Three's ACES fit only on station surfaces. The procedural sky
    // already produces display colours and shares this renderer.
    "#include <tonemapping_pars_fragment>\n" +
    shader.fragmentShader
      .replace("#include <lights_fragment_begin>", adaptiveLighting(THREE.ShaderChunk.lights_fragment_begin))
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
    // Presets and instance colours are authored in display RGB.
    diffuseColor.rgb = pow(max(diffuseColor.rgb, vec3(0.0)), vec3(2.2));
    vec2 border = min(surfaceUV, 1.0 - surfaceUV);
    float edge = min(border.x, border.y);
    vec2 pixel = fwidth(surfaceUV);
    float aa = max(border.x < border.y ? pixel.x : pixel.y, 0.0001);
    float bevel = (1.0 - smoothstep(0.0, 0.035 + aa, edge))
                 * (1.0 - smoothstep(0.025, 0.15, aa));
    #ifdef WALKWAY
      // Fine anti-slip grooves fixed in deck space, filtered with distance.
      float groove = surfacePoint.z * 90.0;
      float grain = sin(groove) * (1.0 - smoothstep(0.4, 2.7, fwidth(groove)));
      diffuseColor.rgb *= 1.0 + 0.018 * grain;
    #endif
    #ifdef PANEL
      #ifdef USE_INSTANCING
        // Recessed rim and brushed inset on individual painted panels.
        diffuseColor.rgb *= 1.0 - 0.38 * bevel;
      #else
        // Metre-scale seams on large end plates and cylindrical shells.
        float radius = length(surfacePoint.xy);
        float arc = atan(surfacePoint.y, surfacePoint.x) / 6.2831853;
        vec2 tile = vec2(arc * max(8.0, floor(radius / 4.0) * 4.0),
                         (radius + surfacePoint.z) / 4.0);
        vec2 footprint = max(fwidth(tile), vec2(0.0001));
        vec2 seam = (1.0 - smoothstep(vec2(0.0), footprint + 0.012,
                         abs(fract(tile + 0.5) - 0.5)))
                    * (1.0 - smoothstep(vec2(0.02), vec2(0.12), footprint));
        diffuseColor.rgb *= 1.0 - 0.38 * max(seam.x, seam.y);
      #endif
    #endif`,
      )
      .replace(
        "#include <normal_fragment_maps>",
        `#include <normal_fragment_maps>
    #if defined(USE_INSTANCING) && (defined(PANEL) || defined(HULL))
      // Round narrow panel edges in shading. Derivatives follow each
      // instance's UV orientation and fade the bevel below pixel size.
      vec2 inset = min(surfaceUV, 1.0 - surfaceUV);
      vec2 slope = (1.0 - smoothstep(vec2(0.0), vec2(0.024), inset))
                 * sign(surfaceUV - 0.5) * (1.0 - smoothstep(vec2(0.01),vec2(0.06),pixel));
      vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition);
      vec3 t = cross(dy,normal), b = cross(normal,dx);
      vec3 uDir = t * dFdx(surfaceUV.x) + b * dFdy(surfaceUV.x);
      vec3 vDir = t * dFdx(surfaceUV.y) + b * dFdy(surfaceUV.y);
      normal = normalize(normal + 0.34 * (slope.x * uDir / max(length(uDir),1e-12)
                                       + slope.y * vDir / max(length(vDir),1e-12)));
    #endif`,
      )
      .replace(
        "#include <lights_fragment_end>",
        `#include <lights_fragment_end>
    float grazing = 1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0);
    float rim = grazing * grazing * grazing;
    #if NUM_DIR_LIGHTS > 0
      // One stop for sunlit panels, two for glints. Keep values above
      // white until ACES maps the combined radiance to the display.
      // Local lamps and scattered light stay at their original levels.
      reflectedLight.directDiffuse *= 2.0;
      reflectedLight.directSpecular *= 4.0;
      // Approximate scattered sunlight from nearby surfaces. This term
      // follows the same source and disappears at zero brightness.
      vec3 sun = directionalLights[0].color;
      float wrap = 0.5 + 0.5 * dot(normal, directionalLights[0].direction);
      reflectedLight.indirectDiffuse += sun * diffuseColor.rgb *
        (vec3(0.018, 0.024, 0.038) + 0.028 * wrap * wrap);
      #ifndef HULL
      reflectedLight.indirectSpecular += sun * metalness * vec3(0.34, 0.55, 0.76) *
        (rim * (1.0 - roughness) * 0.095 + bevel * metalness * 0.032);
      #endif
      #ifdef INTERIOR
        // Interior exposure preserves the contrast of grazing sunlight.
        reflectedLight.directDiffuse *= 2.1;
        reflectedLight.directSpecular *= 1.45;
        #if defined(USE_SHADOWMAP) && !defined(WINDOWED)
          // No direct sunlight beyond the shadow map in closed bays.
          vec2 mapEdge = abs(2.0 * vDirectionalShadowCoord[0].xy / vDirectionalShadowCoord[0].w - 1.0);
          float coverage = 1.0 - smoothstep(0.88, 1.0, max(mapEdge.x, mapEdge.y));
          reflectedLight.directDiffuse *= coverage;
          reflectedLight.directSpecular *= coverage;
        #endif
      #endif
      #ifdef WALKWAY
        float openness = smoothstep(0.0, 0.31, border.y);
        reflectedLight.indirectDiffuse *= 0.48 + 0.52 * openness;
      #endif
    #endif
    #if defined(HULL) || defined(GLAZING) || (defined(EXPOSED_METAL) && !defined(CEILING_STRIPS))
      // The reflected ray must stay fixed relative to the sky as the
      // camera moves. Rougher finishes sample a wider region of the map.
      vec3 bounce = inverseTransformDirection(reflect(-geometry.viewDir, normal), viewMatrix);
      vec2 skyUV = vec2(atan(bounce.z,bounce.x) / 6.2831853,
                        asin(clamp(bounce.y,-1.,1.)) / 3.14159265) + 0.5;
      float fresnel = pow(1.0 - clamp(dot(normal,geometry.viewDir),0.,1.),5.);
      #if defined(HULL)
        float spread = 3.2;
        vec3 response = vec3(0.32 + 0.55*fresnel);
      #elif defined(GLAZING)
        float spread = 1.0;
        vec3 response = vec3(0.14 + 0.81*fresnel);
      #else
        float spread = 1.0 + 6.0*roughness;
        vec3 response = mix(mix(vec3(0.04), diffuseColor.rgb, metalness),vec3(1.),fresnel);
      #endif
      #if __VERSION__ >= 300
        vec3 environmentLight = textureLod(reflectionSky,skyUV,spread).rgb;
      #else
        vec3 environmentLight = texture2D(reflectionSky,skyUV,spread).rgb;
      #endif
      reflectedLight.indirectSpecular += response * environmentLight;
    #endif
    #ifdef GLAZING
      float pane = smoothstep(0.012, 0.028 + aa, abs(surfaceUV.x - 0.5));
      totalEmissiveRadiance += diffuseColor.rgb * (0.075 + surfaceUV.y * 0.17)
        * pane * (1.0 - bevel) * (1.0 - 0.65 * rim);
    #endif
    #ifdef RIM_LIGHT
      float powered = step(0.5, diffuseColor.r);
      totalEmissiveRadiance += powered * vec3(14.0, 6.0, 1.6) * (1.0 - 0.58 * bevel);
    #elif defined(LAMP)
      totalEmissiveRadiance += diffuseColor.rgb * (0.61 - 0.34 * bevel);
    #endif`,
      )
      .replace(
        "#include <tonemapping_fragment>",
        `vec3 film = ACESFilmicToneMapping(max(gl_FragColor.rgb, vec3(0.0)));
    gl_FragColor.rgb = pow(film, vec3(1.0/2.2));`,
      );
};

// Per-lesson cache. Radius changes replace geometry and materials but keep
// their maps alive until the lesson is unloaded.
// Shift local lighting into a disk's frame without duplicating its textures.
export function surfaceLibrary(originZ = 0, shared = {
  environment: { value: null as import("three").Texture | null },
  textures: new Map<string, import("three").CanvasTexture>(),
}) {
  const {environment, textures} = shared;
  const compile: MeshStandardMaterial["onBeforeCompile"] = (shader, renderer) => {
    shader.uniforms.reflectionSky = environment;
    shader.uniforms.originZ = { value: originZ };
    shader.vertexShader = "uniform float originZ;\n" + shader.vertexShader;
    shade(shader, renderer);
  };
  function map(name: string, paint: (ctx: CanvasRenderingContext2D) => void) {
    const existing = textures.get(name);
    if (existing) return existing;
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 128;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    paint(ctx);
    const texture = new THREE.CanvasTexture(canvas);
    textures.set(name, texture);
    return texture;
  }
  function finish(roughness: number, metalness: number, feature?: string) {
    const material = new THREE.MeshStandardMaterial({
      roughness,
      metalness,
      side: THREE.DoubleSide,
    });
    if (feature) material.defines[feature] = 1;
    if (metalness > 0.5) material.defines.EXPOSED_METAL = 1;
    material.onBeforeCompile = compile;
    return material;
  }
  return {
    atZ: (z: number) => surfaceLibrary(z, shared),
    environment,
    paintedMetal: () => {
      const material = new THREE.MeshPhongMaterial({
        shininess: 36,
        specular: 0x877c72,
        side: THREE.DoubleSide,
        map: map("painted-metal", (ctx) => {
          ctx.fillStyle = "#eeeef1";
          ctx.fillRect(0, 0, 128, 128);
          ctx.strokeStyle = "#747882";
          ctx.lineWidth = 2;
          ctx.strokeRect(1, 1, 126, 126);
          ctx.fillStyle = "#636873";
          for (const x of [6, 120])
            for (const y of [6, 120]) ctx.fillRect(x, y, 2, 2);
        }),
      });
      material.onBeforeCompile = compile;
      material.defines = { ...material.defines, HULL: 1 };
      return material;
    },
    coatedMetal: () => finish(0.29, 0.73, "PANEL"),
    brushedSteel: () => finish(0.23, 0.84),
    matte: () => finish(0.89, 0.01),
    interior: (walkway = false) => {
      const mat = finish(walkway ? 0.32 : 0.66, walkway ? 0.12 : 0.01);
      mat.defines.INTERIOR = 1;
      if (walkway) mat.defines.WALKWAY = 1;
      return mat;
    },
    warmGlass: () => {
      const glass = finish(0.16, 0.24, "GLAZING");
      glass.transparent = true;
      glass.opacity = 0.92;
      return glass;
    },
    lightStrip: () => {
      const strip = finish(0.6, 0.05, "LAMP");
      // Flush trim is thinner than a shadow texel in exterior views.
      strip.userData.castShadow = false;
      return strip;
    },
    dispose() {
      textures.forEach((t) => t.dispose());
      textures.clear();
    },
  };
}
