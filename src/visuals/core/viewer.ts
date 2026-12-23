import type { VisualBindings } from "/visuals/core/bindings.js";
import { createBloom } from "/visuals/core/bloom.js";
import { detailRadius, shadowCamera, shadowSize } from "/visuals/core/shadows.js";
import type {
  Camera,
  DirectionalLight,
  Object3D,
  Texture,
  Sphere,
  WebGLRenderer,
} from "three";

import {
  detailPixelScale,
  flightPanel,
  fitDistance,
  enclosingBounds,
  type FlightCamera,
  type FlightSet,
} from "/visuals/core/flight.js";

type Sky = () => {
  texture: Texture;
  environment?: Texture;
  update(
    renderer: WebGLRenderer,
    camera: Camera,
    light: DirectionalLight,
    width: number,
    height: number,
  ): void;
  dispose(): void;
};

export type VisualObject = {
  root: Object3D;
  available(): boolean;
  update(interior: number): void;
  // Eye position in model coordinates, after flight and orbit controls.
  detail?(x: number, y: number, z: number, pixelScale: number, parallel: boolean): void;
  bounds(): Sphere;
  flight?: FlightSet;
  sky?: Sky;
  xrayHint?: string;
  dispose(): void;
};

// One canvas, light and toolbar for all visible models in the scene.
export function createViewer(environment: { value: Texture | null }) {
  const world = new THREE.Scene();
  const light = new THREE.DirectionalLight();
  const target = new THREE.Vector3();
  // Three associates a shadow camera with a light. The second camera
  // supplies depth only and never adds illumination.
  const wide = new THREE.DirectionalLight(0xffffff, 0);
  const sun = new THREE.Vector3();
  const project = shadowCamera();
  for (const source of [light, wide]) {
    world.add(source, source.target);
    source.castShadow = true;
    source.shadow.mapSize.set(shadowSize, shadowSize);
    source.shadow.bias = -0.000004;
  }
  let renderer: WebGLRenderer | undefined;
  let bloom: ReturnType<typeof createBloom> | undefined;
  const skies = new Map<Sky, ReturnType<Sky>>();
  return {
    world,
    renderer() {
      if (!renderer) {
        // A walker sees centimetre-scale trim across a kilometre-wide drum.
        // Perspective depth with a 35 mm near plane loses metres at that range.
        renderer = new THREE.WebGLRenderer({
          antialias: true,
          logarithmicDepthBuffer: true,
        });
        renderer.shadowMap.enabled = true;
        renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      }
      return renderer;
    },
    illuminate(
      sky: Sky | undefined,
      renderer: WebGLRenderer,
      source: Camera,
      main: DirectionalLight | undefined,
      w: number,
      h: number,
    ) {
      light.intensity = main?.visible ? main.intensity : 0;
      if (main) {
        main.getWorldPosition(light.position);
        light.position.sub(main.target.getWorldPosition(target)).normalize();
        light.color.copy(main.color);
      }
      world.background = null;
      environment.value = null;
      if (sky) {
        const background = skies.get(sky) ?? sky();
        skies.set(sky, background);
        background.update(renderer, source, light, w, h);
        world.background = background.texture;
        environment.value = background.environment ?? null;
      }
    },
    // Move both ends together after the sky samples the unit sun direction.
    focusShadows(
      center: import("three").Vector3,
      radius: number,
      bounds: import("three").Vector3,
      extent: number,
    ) {
      sun.copy(light.position);
      project(light, sun, center, radius, 2 * extent + center.distanceTo(bounds));
      project(wide, sun, bounds, extent * 1.01, 2 * extent);
    },
    bloom(w: number, h: number) {
      if (renderer && THREE.FramebufferTexture)
        (bloom ??= createBloom()).render(renderer, w, h);
    },
    dispose() {
      bloom?.dispose();
      skies.forEach((sky) => sky.dispose());
      light.shadow.dispose();
      wide.shadow.dispose();
      renderer?.dispose();
    },
  };
}

export function mountViewer(
  { state, unit }: VisualBindings,
  objects: VisualObject[],
  assets: ReturnType<typeof createViewer>,
) {
  const host = document.getElementById("mathbox-wrapper"),
    scene = state.three?.scene;
  const projection = document.getElementById("projection-toggle");
  const toolbar = projection?.parentElement;
  const panel = document.getElementById("camera-buttons");
  if (!panel || !host || !scene || !projection || !toolbar) return;
  const modes = document.createElement("div");
  modes.id = "visual-modes";
  modes.hidden = true;
  let rendererFailed = false;
  modes.setAttribute("role", "group");
  modes.setAttribute("aria-label", "Rendering mode");
  projection.after(modes);
  function modeButton(label: string, pressed: boolean) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "visual-mode-btn";
    button.textContent = label;
    button.setAttribute("aria-pressed", String(pressed));
    modes.append(button);
    return button;
  }
  const science = modeButton("Scientific", true);
  const real = modeButton("Realistic", false);
  let realistic = false;
  const labels = document.getElementById("labels-container");
  const fadeMs = 900;
  let phase = 0,
    exitProgress = 0;
  const bar = document.createElement("div");
  bar.id = "visual-tools";
  bar.innerHTML = `<label>X-Ray <input type="range" min="0" max="100" value="0"></label><button type="button">Fit</button><button type="button">Fly-through</button>`;
  bar.hidden = true;
  modes.after(bar);
  // Board width can change independently of the window when resizing panels.
  const layout = new ResizeObserver(() => {
    host.style.setProperty(
      "--visual-controls-bottom",
      toolbar.offsetTop + toolbar.offsetHeight + 8 + "px",
    );
  });
  layout.observe(toolbar);
  const [fit, fly] = Array.from(bar.querySelectorAll("button")) as [
    HTMLButtonElement,
    HTMLButtonElement,
  ];
  const slider = bar.querySelector("input") as HTMLInputElement;
  // Only a user's input changes the saved Realistic endpoint. During the
  // transition the thumb reports the X-Ray level currently on screen.
  let preferredXRay = slider.valueAsNumber;
  slider.oninput = () => {
    preferredXRay = slider.valueAsNumber;
    phase = 1;
  };
  const hint = document.createElement("small");
  host.append(hint);
  hint.id = "visual-hint";
  const { world } = assets;
  function modelBounds(active: VisualObject[]) {
    const { x, y, z, radius } = enclosingBounds(
      active.map((o) => o.bounds().clone().applyMatrix4(o.root.matrixWorld)),
    );
    return { center: new THREE.Vector3(x, y, z), radius };
  }
  const focus = new THREE.Vector3();
  const eye = new THREE.Vector3();
  const models = new THREE.Group();
  models.scale.setScalar(unit);
  world.add(models);
  for (const object of objects) models.add(object.root);
  let renderer: WebGLRenderer | undefined;
  let candidates: VisualObject[] = [];
  let route: VisualObject | undefined;
  let preset: FlightCamera | undefined;
  let flight = false,
    progress = 0,
    last = 0,
    offset = 0,
    previousOffset = 0,
    yaw = 0,
    pitch = 0;
  const camera = new THREE.PerspectiveCamera(),
    saved = new THREE.Camera();
  const keys = new Set<string>();
  const cameras = flightPanel<VisualObject>(panel, (owner, view) => {
    route = owner;
    preset = view;
    keys.clear();
    previousOffset = offset = view.distance ?? 0;
    yaw = view.yaw ?? 0;
    pitch = view.pitch ?? 0;
  });
  function key(e: KeyboardEvent) {
    if (
      !flight ||
      (e.target instanceof HTMLInputElement && e.target.type !== "range") ||
      e.metaKey ||
      e.ctrlKey
    )
      return;
    if (e.key === "Escape") {
      fly.click();
      return;
    }
    const k = e.key.toLowerCase();
    if (!["w", "s", "a", "d"].includes(k)) return;
    if (e.type === "keydown") keys.add(k);
    else keys.delete(k);
  }
  function blur() {
    keys.clear();
  }
  window.addEventListener("keydown", key);
  window.addEventListener("keyup", key);
  window.addEventListener("blur", blur);
  function mode(active: boolean) {
    if (active === realistic) return;
    if (active && !renderer) {
      try {
        renderer = assets.renderer();
      } catch (error) {
        console.warn("Realistic view unavailable", error);
        rendererFailed = true;
        modes.hidden = true;
        return;
      }
      const canvas = renderer.domElement;
      canvas.style.cssText =
        "position:absolute;inset:0;width:100%;height:100%;opacity:0;pointer-events:none;touch-action:none;z-index:39";
      host?.append(canvas);
      canvas.tabIndex = 0;
      let lastX = 0,
        lastY = 0;
      canvas.onpointerdown = (e) => {
        if (!e.isPrimary) return;
        canvas.focus();
        canvas.setPointerCapture(e.pointerId);
        lastX = e.clientX;
        lastY = e.clientY;
      };
      canvas.onpointermove = (e) => {
        if (!canvas.hasPointerCapture(e.pointerId)) return;
        // Positive yaw looks right like D. Screen Y increases downward.
        yaw += (e.clientX - lastX) * 0.006;
        pitch = THREE.MathUtils.clamp(
          pitch + (lastY - e.clientY) * 0.006,
          -1.5,
          1.5,
        );
        lastX = e.clientX;
        lastY = e.clientY;
      };
      canvas.onwheel = (e) => {
        e.preventDefault();
        offset -= e.deltaY * 0.035;
      };
    }
    cameras.hide();
    flight = false;
    last = performance.now();
    exitProgress =
      phase > 0 ? progress / THREE.MathUtils.smoothstep(phase, 0, 1) : 0;
    keys.clear();
    fly.textContent = "Fly-through";
    realistic = active;
    bar.inert = !active;
    real.setAttribute("aria-pressed", String(active));
    science.setAttribute("aria-pressed", String(!active));
    if (renderer) renderer.domElement.style.pointerEvents = "none";
    hint.textContent = "";
  }
  science.onclick = () => mode(false);
  real.onclick = () => mode(true);
  fly.onclick = () => {
    if (!flight && !candidates.length) return;
    flight = !flight;
    keys.clear();
    if (flight) cameras.show(candidates);
    else cameras.hide();
    fly.textContent = flight ? "Exit flight" : "Fly-through";
    if (renderer)
      renderer.domElement.style.pointerEvents = flight ? "auto" : "none";
  };
  fit.onclick = () => {
    const cam = state.camera;
    if (!cam || flight) return;
    models.updateMatrixWorld(true);
    const active = objects.filter((o) => o.root.visible);
    if (!active.length) return;
    const { center, radius } = modelBounds(active);
    if (!(radius > 0 && Number.isFinite(radius))) return;
    let distance = radius * 2;
    if (cam instanceof THREE.OrthographicCamera) {
      cam.zoom =
        Math.min(cam.right - cam.left, cam.top - cam.bottom) / (2.2 * radius);
      cam.updateProjectionMatrix();
    } else if (cam instanceof THREE.PerspectiveCamera) {
      distance = fitDistance(radius, cam.getEffectiveFOV(), cam.aspect);
    }
    const direction = cam.getWorldDirection(new THREE.Vector3());
    cam.position.copy(center).addScaledVector(direction, -distance);
    state.controls?.target.copy(center);
    cam.lookAt(center);
  };
  const before = scene.onBeforeRender,
    after = scene.onAfterRender;
  let changed = false;
  let scienceLayers: number | undefined;
  // Render both passes with identical matrices. Restore the lesson camera
  // before OrbitControls, follow cameras or any other consumers see it.
  scene.onBeforeRender = function (...args) {
    before.apply(this, args);
    state.visualCamera = null;
    for (const object of objects) object.root.visible = object.available();
    const visible = objects.filter((o) => o.root.visible);
    const next = visible.filter((o) => o.flight);
    if (
      next.length !== candidates.length ||
      next.some((o, i) => o !== candidates[i])
    ) {
      candidates = next;
      if (flight && candidates.length) cameras.show(candidates);
      if (route && !candidates.includes(route)) {
        if (flight) fly.click();
        progress = exitProgress = 0;
        route = preset = undefined;
      }
    }
    fly.hidden = !candidates.length;
    const ready =
      visible.length > 0 &&
      !rendererFailed &&
      !renderer?.getContext().isContextLost();
    modes.hidden = !ready;
    if (!ready && realistic) mode(false);
    hint.hidden = !realistic || !ready;
    if (!ready) {
      phase = 0;
      progress = 0;
    }
    if (!renderer || !ready || (!realistic && phase === 0)) {
      bar.hidden = true;
      if (renderer) renderer.domElement.hidden = true;
      labels?.style.removeProperty("--visual-label-opacity");
      return;
    }
    const canvas = renderer.domElement;
    const now = performance.now(),
      dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    // Reverse along the same ease curve without changing the user's X-Ray setting.
    phase = THREE.MathUtils.clamp(
      phase + ((realistic ? 1 : -1) * dt * 1000) / fadeMs,
      0,
      1,
    );
    const blend = THREE.MathUtils.smoothstep(phase, 0, 1);
    const opacity = blend * (1 - preferredXRay / 100);
    bar.style.opacity = String(blend);
    bar.hidden = !realistic && phase === 0;
    slider.valueAsNumber = bar.hidden
      ? preferredXRay
      : Math.round(100 * (1 - opacity));
    canvas.style.opacity = String(opacity);
    labels?.style.setProperty(
      "--visual-label-opacity",
      String(1 - opacity ** 4),
    );
    if (!realistic && phase === 0) {
      canvas.hidden = true;
      progress = 0;
      return;
    }
    canvas.hidden = false;
    const source = args[2];
    const w = state.renderer?.domElement.width ?? host.clientWidth,
      h = state.renderer?.domElement.height ?? host.clientHeight;
    if (!w || !h) return;
    if (canvas.width !== w || canvas.height !== h)
      renderer.setSize(w, h, false);
    progress = !realistic
      ? exitProgress * blend
      : THREE.MathUtils.clamp(progress + dt * (flight ? 1 : -1) * 0.55, 0, 1);
    for (const object of visible)
      object.update(object === route ? progress : 0);
    fit.disabled = progress > 0;
    const message = flight
      ? preset?.hint?.() ?? "W/S or scroll · Drag to look · Esc to exit"
      : preferredXRay
        ? (visible.find((o) => o.xrayHint)?.xrayHint ?? "")
        : "";
    if (hint.textContent !== message) hint.textContent = message;
    if (progress > 0 && route && preset) {
      offset += (Number(keys.has("w")) - Number(keys.has("s"))) * dt * 6;
      yaw += (Number(keys.has("d")) - Number(keys.has("a"))) * dt;
      if (preset.constrain) offset = preset.constrain(offset, previousOffset);
      previousOffset = offset;
      const frame = preset.path(offset);
      route.root.updateWorldMatrix(true, false);
      const matrix = route.root.matrixWorld;
      const point = frame.point.clone().applyMatrix4(matrix);
      const up = frame.up.clone().transformDirection(matrix);
      const forward = frame.forward.clone().transformDirection(matrix);
      camera.up.copy(up);
      const right = new THREE.Vector3().crossVectors(forward, up);
      const dir = forward
        .clone()
        .multiplyScalar(Math.cos(yaw))
        .addScaledVector(right, Math.sin(yaw))
        .multiplyScalar(Math.cos(pitch))
        .addScaledVector(up, Math.sin(pitch));
      camera.position.copy(point);
      camera.lookAt(camera.position.clone().add(dir));
      const u = progress * progress * (3 - 2 * progress);
      camera.position.lerp(source.position, 1 - u);
      camera.quaternion.slerp(source.quaternion, 1 - u);
      camera.aspect = w / h;
      camera.fov = 72;
      camera.near = (preset.near ?? 0.035) * unit;
      camera.far = 5000 * unit;
      camera.updateProjectionMatrix();
      camera.projectionMatrix.elements.forEach(
        (v, i) =>
          (camera.projectionMatrix.elements[i] =
            v * u + (source.projectionMatrix.elements[i] ?? 0) * (1 - u)),
      );
      camera.updateMatrixWorld();
      state.visualCamera = camera;
      saved.copy(source, false);
      changed = true;
      source.matrixWorld.copy(camera.matrixWorld);
      source.matrixWorldInverse.copy(camera.matrixWorldInverse);
      source.projectionMatrix.copy(camera.projectionMatrix);
    }
    // Even at full X-Ray, the scientific scene needs the current flight pose.
    if (opacity === 0) return;
    camera.matrixAutoUpdate = false;
    camera.matrix.copy(source.matrixWorld);
    camera.matrixWorldNeedsUpdate = true;
    camera.projectionMatrix.copy(source.projectionMatrix);
    assets.illuminate(
      visible.find((o) => o.sky)?.sky,
      renderer,
      source,
      state.mainDirLight ?? undefined,
      w,
      h,
    );
    // Cached variants and rebuilt batches can enter the scene at any frame.
    eye.setFromMatrixPosition(source.matrixWorld).divideScalar(unit);
    const projection = source.projectionMatrix.elements;
    const parallel = projection[15] === 1;
    const pixelScale = detailPixelScale(
      h, state.renderer?.getPixelRatio() ?? 1, projection[5] ?? 1, parallel, unit,
    );
    for (const object of visible) object.detail?.(eye.x, eye.y, eye.z, pixelScale, parallel);
    models.updateMatrixWorld(true);
    // Keep the hull in the shadow pass. Gaps in the end plates admit
    // sunlight only when the rotating windows face the shared light.
    const interior = progress > 0.95 && preset?.interior;
    models.traverseVisible((mesh) => {
      if (!(mesh instanceof THREE.Mesh)) return;
      mesh.receiveShadow = true;
      mesh.castShadow = !mesh.material.transparent && mesh.material.userData?.castShadow !== false;
    });
    const shadowBounds = modelBounds(visible);
    const extent = Math.max(unit, shadowBounds.radius);
    focus.copy(state.controls?.target ?? shadowBounds.center);
    let radius = detailRadius(extent, unit, source.position.distanceTo(focus),
      projection[0] ?? 1, projection[5] ?? 1, projection[15] === 1);
    if (radius >= extent) focus.copy(shadowBounds.center);
    const reach = interior ? 32 : 90;
    if (progress > 0) {
      // Resolve sub-metre rail details without allocating a station-sized map.
      const zoom = THREE.MathUtils.smoothstep(progress, 0.7, 1);
      const orbitFocus = focus.clone();
      focus
        .set(0, 0, -(interior ? 12 : 40) * unit)
        .applyMatrix4(source.matrixWorld)
        .lerp(orbitFocus, 1 - zoom);
      radius = THREE.MathUtils.lerp(radius, Math.min(extent, reach * unit), zoom);
    }
    assets.focusShadows(
      focus,
      radius,
      shadowBounds.center, extent,
    );
    renderer.render(world, camera);
    assets.bloom(w, h);

    camera.matrixAutoUpdate = true;
    // The second canvas is opaque only once the mode transition has ended.
    // Keep the scientific animation running but omit its hidden draw calls.
    if (opacity === 1) {
      scienceLayers = source.layers.mask;
      source.layers.disableAll();
    }
  };
  scene.onAfterRender = function (...args) {
    if (scienceLayers !== undefined) {
      args[2].layers.mask = scienceLayers;
      scienceLayers = undefined;
    }
    if (changed) {
      const source = args[2];
      source.matrixWorld.copy(saved.matrixWorld);
      source.matrixWorldInverse.copy(saved.matrixWorldInverse);
      source.projectionMatrix.copy(saved.projectionMatrix);
      changed = false;
    }
    after.apply(this, args);
  };
  return () => {
    window.removeEventListener("keydown", key);
    window.removeEventListener("keyup", key);
    window.removeEventListener("blur", blur);
    scene.onBeforeRender = before;
    scene.onAfterRender = after;
    labels?.style.removeProperty("--visual-label-opacity");
    layout.disconnect();
    host.style.removeProperty("--visual-controls-bottom");
    cameras.hide();
    models.removeFromParent();
    modes.remove();
    bar.remove();
    hint.remove();
    for (const object of objects) object.root.removeFromParent();
    state.visualCamera = null;
    if (renderer) {
      const canvas = renderer.domElement;
      canvas.onpointerdown = null;
      canvas.onpointermove = null;
      canvas.onwheel = null;
      canvas.remove();
    }
  };
}
