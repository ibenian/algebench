import type { WebGLRenderer } from "three";

// Keep the antialiased canvas intact. Copy its resolved colour once and
// filter only highlights, before the scientific layer and UI are composited.
export function createBloom() {
  const origin = new THREE.Vector2();
  const texel = new THREE.Vector2();
  const direction = new THREE.Vector2();
  const scene = new THREE.Scene();
  const camera = new THREE.Camera();
  const geometry = new THREE.PlaneGeometry(2, 2);
  const target = () =>
    new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false });
  const bright = target(),
    horizontal = target(),
    blurred = target();
  let frame: import("three").FramebufferTexture | undefined;

  const input: { value: import("three").Texture | null } = { value: null };
  function pass(body: string, add = false) {
    return new THREE.ShaderMaterial({
      depthWrite: false,
      depthTest: false,
      transparent: add,
      // Screen blend adds glow in proportion to the remaining headroom.
      blending: add ? THREE.CustomBlending : THREE.NoBlending,
      blendSrc: THREE.OneMinusDstColorFactor,
      blendDst: THREE.OneFactor,
      uniforms: {
        source: input,
        texel: { value: texel },
        direction: { value: direction },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = vec4(position.xy, 0., 1.);
        }`,
      fragmentShader: `
        varying vec2 vUv;
        uniform sampler2D source;
        uniform vec2 texel, direction;
        ${body}`,
    });
  }
  const extract = pass(
    `
    vec3 highlight(vec2 p) {
      vec3 c = texture2D(source,p).rgb;
      float peak = max(c.r,max(c.g,c.b));
      return c*c * smoothstep(0.88, 1.0, peak);
    }
    void main() {
      vec2 d = 0.5 * texel;
      vec3 sum = highlight(vUv+d) + highlight(vUv-d)
        + highlight(vUv+vec2(d.x,-d.y)) + highlight(vUv+vec2(-d.x,d.y));
      gl_FragColor = vec4(0.25*sum,1.);
    }`,
  );
  const blur = pass(
    `
    void main() {
      vec3 sum = texture2D(source,vUv).rgb * 0.227027;
      for (int i=0; i<2; i++) {
        vec2 d = direction * (i == 0 ? 1.384615 : 3.230769);
        sum += (texture2D(source,vUv+d).rgb + texture2D(source,vUv-d).rgb)
          * (i == 0 ? 0.316216 : 0.070270);
      }
      gl_FragColor = vec4(sum,1.);
    }`,
  );
  const composite = pass(
    `
    void main() {
      gl_FragColor = vec4(0.48 * texture2D(source,vUv).rgb, 1.);
    }`,
    true,
  );
  const quad = new THREE.Mesh(geometry, extract);
  quad.frustumCulled = false;
  scene.add(quad);

  return {
    render(renderer: WebGLRenderer, w: number, h: number) {
      if (!frame || frame.image.width !== w || frame.image.height !== h) {
        frame?.dispose();
        frame = new THREE.FramebufferTexture(w, h, THREE.RGBAFormat);
        texel.set(1 / w, 1 / h);
        bright.setSize(Math.ceil(w / 2), Math.ceil(h / 2));
        horizontal.setSize(Math.ceil(w / 4), Math.ceil(h / 4));
        blurred.setSize(horizontal.width, horizontal.height);
      }
      renderer.copyFramebufferToTexture(origin, frame);
      const clear = renderer.autoClear;
      try {
        input.value = frame;
        quad.material = extract;
        renderer.setRenderTarget(bright);
        renderer.render(scene, camera);
        quad.material = blur;
        input.value = bright.texture;
        direction.set(1 / horizontal.width, 0);
        renderer.setRenderTarget(horizontal);
        renderer.render(scene, camera);
        input.value = horizontal.texture;
        direction.set(0, 1 / horizontal.height);
        renderer.setRenderTarget(blurred);
        renderer.render(scene, camera);
        input.value = blurred.texture;
        quad.material = composite;
        renderer.setRenderTarget(null);
        renderer.autoClear = false;
        renderer.render(scene, camera);
      } finally {
        renderer.autoClear = clear;
        renderer.setRenderTarget(null);
      }
    },
    dispose() {
      frame?.dispose();
      for (const resource of [
        geometry,
        extract,
        blur,
        composite,
        bright,
        horizontal,
        blurred,
      ])
        resource.dispose();
    },
  };
}
