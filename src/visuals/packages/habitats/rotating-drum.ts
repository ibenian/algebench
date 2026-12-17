import { surfaceLibrary } from "/visuals/shared/materials.js";
import { drum } from "/visuals/packages/habitats/drum.js";
import { orbitalLighting } from "/visuals/packages/space/index.js";
import { release } from "/visuals/shared/parts.js";

import { variantCache } from "/visuals/core/cache.js";
import type { VisualBindings } from "/visuals/core/bindings.js";

// A scene owns its controls and animation hooks. The lesson owns GPU assets.
function createAssets() {
  const surfaces = surfaceLibrary();
  const world = new THREE.Scene();
  const lighting = orbitalLighting(world);
  const models = variantCache(
    3,
    (radius: number) => drum(radius, surfaces),
    (model) => release(model.root),
  );
  let renderer: import("three").WebGLRenderer | undefined;
  return {
    world,
    lighting,
    models,
    renderer() {
      return (renderer ??= new THREE.WebGLRenderer({ antialias: true }));
    },
    dispose() {
      models.dispose();
      lighting.dispose();
      surfaces.dispose();
      renderer?.dispose();
    },
  };
}

export function rotatingDrum() {
  let assets: ReturnType<typeof createAssets> | undefined;
  return {
    mount(bindings: VisualBindings) {
      if (!bindings.declares("hull_shell") || !bindings.declares("strut_e_top"))
        return;
      return mount(bindings, (assets ??= createAssets()));
    },
    dispose() {
      assets?.dispose();
      assets = undefined;
    },
  };
}

function mount(
  { state, unit, mesh, position, trajectory }: VisualBindings,
  assets: ReturnType<typeof createAssets>,
) {
  const preview = trajectory("person_walk");
  const host = document.getElementById("mathbox-wrapper"),
    scene = state.three?.scene;
  const projection = document.getElementById("projection-toggle");
  const toolbar = projection?.parentElement;
  if (!host || !scene || !projection || !toolbar) return;
  const modes = document.createElement("div");
  modes.id = "habitat-modes";
  modes.hidden = true;
  let rendererFailed = false;
  modes.setAttribute("role", "group");
  modes.setAttribute("aria-label", "Habitat rendering");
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
  bar.id = "habitat";
  bar.innerHTML = `<label>X-Ray <input type="range" min="0" max="100" value="0"></label><button type="button">Fit</button><button type="button">Fly-through</button>`;
  bar.hidden = true;
  modes.after(bar);
  // Board width can change independently of the window when resizing panels.
  const layout = new ResizeObserver(() => {
    host.style.setProperty(
      "--habitat-controls-bottom",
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
  hint.id = "habitat-hint";
  const { world, lighting, models } = assets;
  let renderer: import("three").WebGLRenderer | undefined,
    model: ReturnType<typeof drum> | undefined;
  let radius = 0,
    flight = false,
    progress = 0,
    last = 0,
    offset = 0,
    yaw = 0,
    pitch = 0;
  const camera = new THREE.PerspectiveCamera(),
    saved = new THREE.Camera();
  const keys = new Set<string>();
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
    flight = !flight;
    keys.clear();
    if (flight) {
      offset = 0;
      yaw = 0;
      pitch = 0;
    }
    fly.textContent = flight ? "Exit flight" : "Fly-through";
    if (renderer)
      renderer.domElement.style.pointerEvents = flight ? "auto" : "none";
  };
  fit.onclick = () => {
    const cam = state.camera;
    if (cam && !flight) {
      cam.position
        .set(0.46, -0.35, 1)
        .normalize()
        .multiplyScalar((radius + 15) * unit * 2.25);
      state.controls?.target.set(0, 0, 0);
      cam.lookAt(0, 0, 0);
    }
  };
  const before = scene.onBeforeRender,
    after = scene.onAfterRender;
  let changed = false;
  // Render both passes with identical matrices. Restore the lesson camera
  // before OrbitControls, follow cameras or any other consumers see it.
  scene.onBeforeRender = function (...args) {
    before.apply(this, args);
    state.visualCamera = null;
    const strut = mesh("strut_e_top");
    // A package import alone does not make every step renderable.
    const R = strut
      ? Math.round(
          (Math.hypot(strut.position.x, strut.position.y) / unit) * 1e6,
        ) / 1e6
      : NaN;
    const ready =
      !!strut &&
      !!mesh("hull_shell") &&
      R >= 20 &&
      R <= 1000 &&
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
      labels?.style.removeProperty("--habitat-label-opacity");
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
      "--habitat-label-opacity",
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
    // The existing cylinder transform and marker positions already include
    // math.js time, slider values and any changes to the lesson expressions.
    const { x, y } = strut.position;
    const spin = Math.atan2(y, x);
    const observer =
      position("person_walk") ??
      position("gravity_vec") ??
      position("person_stat") ??
      preview();
    const [ox = 0, oy = 0, z = 12.5] = observer ?? [];
    const walk = Math.atan2(oy, ox) - spin;
    if (!model || radius !== R) {
      model?.root.removeFromParent();
      radius = R;
      model = models.get(R);
      world.add(model.root);
      model.root.scale.setScalar(unit);
    }
    model.root.rotation.z = spin;
    model.walker.rotation.z = walk;
    model.walker.position.set(R * Math.cos(walk), R * Math.sin(walk), z);
    progress = !realistic
      ? exitProgress * blend
      : THREE.MathUtils.clamp(progress + dt * (flight ? 1 : -1) * 0.55, 0, 1);
    model.deck.visible = progress > 0.35;
    model.windows.visible = progress < 0.8;
    fit.disabled = progress > 0;
    const message = flight
      ? "W/S or scroll · Drag to look · Esc to exit"
      : preferredXRay
        ? "Rotating frame · apparent gravity outward\nInertial frame · centripetal acceleration inward"
        : "";
    if (hint.textContent !== message) hint.textContent = message;
    if (progress > 0) {
      offset += (Number(keys.has("w")) - Number(keys.has("s"))) * dt * 6;
      yaw += (Number(keys.has("d")) - Number(keys.has("a"))) * dt;
      const a = spin + walk + (offset - 5) / R,
        c = Math.cos(a),
        b = Math.sin(a);
      const eye = new THREE.Vector3(c * (R - 1.65), b * (R - 1.65), z);
      const up = new THREE.Vector3(-c, -b, 0);
      camera.up.copy(up);
      const dir = new THREE.Vector3(
        -b * Math.cos(yaw),
        c * Math.cos(yaw),
        Math.sin(yaw),
      )
        .multiplyScalar(Math.cos(pitch))
        .addScaledVector(up, Math.sin(pitch));
      camera.position.copy(eye).multiplyScalar(unit);
      camera.lookAt(camera.position.clone().add(dir));
      const u = progress * progress * (3 - 2 * progress);
      camera.position.lerp(source.position, 1 - u);
      camera.quaternion.slerp(source.quaternion, 1 - u);
      camera.aspect = w / h;
      camera.fov = 72;
      camera.near = 0.035 * unit;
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
    camera.matrixAutoUpdate = false;
    camera.matrix.copy(source.matrixWorld);
    camera.matrixWorldNeedsUpdate = true;
    camera.projectionMatrix.copy(source.projectionMatrix);
    if (state.mainDirLight)
      lighting.update(renderer, source, state.mainDirLight, w, h);
    renderer.render(world, camera);
    camera.matrixAutoUpdate = true;
  };
  scene.onAfterRender = function (...args) {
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
    labels?.style.removeProperty("--habitat-label-opacity");
    layout.disconnect();
    host.style.removeProperty("--habitat-controls-bottom");
    modes.remove();
    bar.remove();
    hint.remove();
    model?.root.removeFromParent();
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
