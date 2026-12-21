import type { Object3D } from "three";

// One draw per rigid assembly. Expand in screen space so a light remains
// visible when its fixture is smaller than a pixel. Depth test against hulls.
export function beacons(parent: Object3D, strip = false) {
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
        uniforms: { viewportSize: { value: size }, strip: { value: strip } },
        vertexShader: `
          uniform vec2 viewportSize;
          uniform bool strip;
          varying vec3 glow;
          varying vec2 offset;
          void main() {
            offset = position.xy;
            vec4 center = modelViewMatrix * instanceMatrix[3];
            gl_Position = projectionMatrix * center;
            float pixelsPerMeter = 0.5 * viewportSize.y * length(modelMatrix[0].xyz)
              * projectionMatrix[1][1] / max(gl_Position.w, 0.00001);
            float radius = clamp(14.0 + pixelsPerMeter, 14.0, 42.0);
            glow = instanceColor;
            if (strip) {
              // Neighboring emitters merge in the distance. Reduce the
              // individual halo in proportion to projected panel spacing.
              radius = clamp(4.8 * pixelsPerMeter, 5.0, 110.0);
              glow *= min(1.0, 4.8 * pixelsPerMeter / radius);
            }
            gl_Position.xy += offset * (2.0 * radius / viewportSize) * gl_Position.w;
          }`,
        fragmentShader: `
          uniform bool strip;
          varying vec3 glow;
          varying vec2 offset;
          void main() {
            float r2 = dot(offset,offset);
            vec3 light = strip
              ? glow * (0.44*exp(-4.0*r2) + 0.6*exp(-16.0*r2))
              : glow * (0.62*exp(-4.0*r2) + 1.5*exp(-23.0*r2)) + vec3(exp(-55.0*r2));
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
