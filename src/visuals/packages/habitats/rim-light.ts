import type { MeshPhongMaterial } from "three";

// Evaluate the nearest fixtures in drum coordinates. The number of lights
// sampled per fragment stays constant as the ring grows to thousands of bays.
export function rimLighting(
  radius: number,
  bays: number,
  count: number,
  tint: number,
) {
  const layout = new THREE.Vector4(radius, bays, count, 0);
  const color = new THREE.Color(tint);
  return {
    update(spin: number) {
      layout.w = spin;
    },
    apply(surface: MeshPhongMaterial) {
      const base = surface.onBeforeCompile;
      surface.defines = { ...surface.defines, RIM_RECEIVER: 1 };
      surface.onBeforeCompile = function (shader, renderer) {
        base.call(surface, shader, renderer);
        shader.uniforms.rimLayout = { value: layout };
        shader.uniforms.markerColor = { value: color };
        shader.vertexShader =
          "varying vec3 hullPoint;\n" +
          shader.vertexShader.replace(
            "#include <project_vertex>",
            `#include <project_vertex>
          vec4 hullLocal = vec4(transformed,1.);
          #ifdef USE_INSTANCING
            hullLocal = instanceMatrix * hullLocal;
          #endif
          hullPoint = (modelMatrix * hullLocal).xyz / length(modelMatrix[0].xyz);
          hullPoint.z -= originZ;`,
          );
        shader.fragmentShader =
          `
          varying vec3 hullPoint;
          uniform vec4 rimLayout;
          uniform vec3 markerColor;
          // Incident light from a small fixture with a finite emitting area.
          vec3 spill(vec3 sourcePoint, vec3 radiance, vec3 n, vec3 eye, vec3 albedo) {
            vec3 delta = sourcePoint - hullPoint;
            float d2 = dot(delta,delta);
            vec3 l = mat3(viewMatrix) * delta * inversesqrt(max(d2,0.0001));
            float cosine = max(0.,dot(n,l));
            float gloss = pow(max(0.,dot(reflect(-l,n),eye)),36.);
            return radiance * cosine * (albedo + 0.42*gloss) *
              (1.-smoothstep(36.,100.,d2)) / (1.+d2);
          }
        ` +
          shader.fragmentShader.replace(
            "#include <lights_fragment_end>",
            `
          #include <lights_fragment_end>
          float shell = rimLayout.x;
          float radial = length(hullPoint.xy);
          float height = abs(hullPoint.z);
          if (radial > shell - 11.) {
            float angle = mod(atan(hullPoint.y,hullPoint.x)-rimLayout.w, 6.283185307);
            vec3 eye = normalize(vViewPosition);
            if (height < 11. && radial > shell - 0.5) {
              // The two rows are short linear sources. Sample the closest
              // point along each lit bar, including the gap every seventh bay.
              float pitch = 6.283185307 / rimLayout.y;
              float index = floor(angle/pitch + 0.5);
              for (int k=-1; k<=1; k++) {
                float bay = mod(index+float(k),rimLayout.y);
                if (mod(bay,7.) < 0.5) continue;
                float a = bay*pitch + rimLayout.w;
                vec2 axis = vec2(cos(a),sin(a));
                vec2 along = vec2(-axis.y,axis.x);
                float extent = 0.38*shell*pitch;
                vec2 bar = (shell+0.17)*axis + along*clamp(dot(hullPoint.xy,along),-extent,extent);
                for (int row=-1; row<=1; row+=2) {
                  vec3 sourcePoint = vec3(bar,float(row));
                  reflectedLight.indirectDiffuse += spill(sourcePoint,vec3(9.,4.1,1.25),
                    normal,eye,diffuseColor.rgb);
                }
              }
            }
            if (height > 24.8 || (height < 10. && radial > shell-0.5)) {
              float stepAngle = 6.283185307 / rimLayout.z;
              float index = floor(angle/stepAngle+0.5);
              float a = index*stepAngle + rimLayout.w;
              bool side = height > 24.8;
              if (side || mod(index,2.) < 0.5) {
                vec3 lamp = vec3(vec2(cos(a),sin(a))*(side ? shell-1. : shell+1.),
                                 side ? sign(hullPoint.z)*25.8 : 0.);
                vec3 tint = mod(index,4.) < 0.5 ? vec3(1.,0.286,0.14) : markerColor;
                reflectedLight.indirectDiffuse += spill(lamp, 6.*tint*tint, normal,eye,diffuseColor.rgb);
              }
            }
          }`,
          );
      };
      return surface;
    },
  };
}
