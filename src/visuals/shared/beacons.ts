import type { Object3D } from "three";

// One draw per rigid assembly. Expand in screen space so a light remains
// visible when its fixture is smaller than a pixel. Depth test against hulls.
export function beacons(parent: Object3D) {
  const fixtures: [number, number, number, number][] = [];
  return {
    add(angle: number, radius: number, z: number, tint: number) {
      fixtures.push([
        radius * Math.cos(angle),
        radius * Math.sin(angle),
        z,
        tint,
      ]);
    },
    finish() {
      const size = new THREE.Vector2();
      const geometry = new THREE.PlaneGeometry(2, 2);
      const material = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: { viewportSize: { value: size } },
        vertexShader: `
          #include <common>
          #include <logdepthbuf_pars_vertex>
          uniform vec2 viewportSize;
          varying vec3 glow;
          varying vec2 offset;
          void main() {
            offset = position.xy;
            vec4 center = modelViewMatrix * instanceMatrix[3];
            gl_Position = projectionMatrix * center;
            #include <logdepthbuf_vertex>
            float pixelsPerMeter = 0.5 * viewportSize.y * length(modelMatrix[0].xyz)
              * projectionMatrix[1][1] / max(gl_Position.w, 0.00001);
            float radius = clamp(0.26 * pixelsPerMeter, 1.35, 18.0);
            glow = instanceColor;
            gl_Position.xy += offset * (2.0 * radius / viewportSize) * gl_Position.w;
          }`,
        fragmentShader: `
          #include <logdepthbuf_pars_fragment>
          varying vec3 glow;
          varying vec2 offset;
          void main() {
            float r2 = dot(offset,offset);
            vec3 light = (glow + vec3(0.22)) * (1.0 - smoothstep(0.15,1.0,r2));
            #include <logdepthbuf_fragment>
            gl_FragColor = vec4(light, 1.0);
          }`,
      });
      const mesh = new THREE.InstancedMesh(geometry, material, fixtures.length);
      const translation = new THREE.Matrix4(),
        color = new THREE.Color();
      fixtures.forEach(([x, y, z, tint], i) => {
        mesh.setMatrixAt(i, translation.makeTranslation(x, y, z));
        mesh.setColorAt(i, color.setHex(tint));
      });
      mesh.onBeforeRender = (renderer) => {
        renderer.getDrawingBufferSize(size);
      };
      parent.add(mesh);
    },
  };
}
