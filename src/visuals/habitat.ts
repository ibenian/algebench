import { surfaceLibrary } from "/visuals/materials.js";
import { drum } from "/visuals/drum.js";
import { orbitalLighting, release } from "/visuals/parts.js";

export function mount({
  state,
  unit,
  mesh,
  position,
  trajectory,
}: import("/visuals/registry.js").VisualBindings) {
  const preview = trajectory("person_walk");
  const host = document.getElementById("mathbox-wrapper"),
    scene = state.three?.scene;
  if (!host || !scene) return;
  const bar = document.createElement("div");
  bar.id = "habitat";
  bar.innerHTML = `<button aria-pressed="true">Scientific</button><button>Realistic</button><span hidden><label>X-Ray <input type="range" min="0" max="100" value="0"></label><button>Fit</button><button>Fly-through</button></span><small></small>`;
  host.append(bar);
  const [science, real, fit, fly] = Array.from(
    bar.querySelectorAll("button"),
  ) as [
    HTMLButtonElement,
    HTMLButtonElement,
    HTMLButtonElement,
    HTMLButtonElement,
  ];
  const slider = bar.querySelector("input") as HTMLInputElement;
  const extra = bar.querySelector("span") as HTMLElement;
  const hint = bar.querySelector("small") as HTMLElement;
  host.append(hint);
  hint.id = "habitat-hint";
  const surfaces = surfaceLibrary();
  const world = new THREE.Scene();
  const lighting = orbitalLighting(world);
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
    if (active && !renderer) {
      try {
        renderer = new THREE.WebGLRenderer({ antialias: true });
      } catch (error) {
        console.warn("Realistic view unavailable", error);
        real.disabled = true;
        real.title = "WebGL context unavailable";
        return;
      }
      const canvas = renderer.domElement;
      canvas.style.cssText =
        "position:absolute;inset:0;width:100%;height:100%;pointer-events:none;touch-action:none;z-index:39";
      host?.append(canvas);
      canvas.tabIndex = 0;
      canvas.onpointerdown = (e) => {
        canvas.focus();
        canvas.setPointerCapture(e.pointerId);
      };
      canvas.onpointermove = (e) => {
        if (!canvas.hasPointerCapture(e.pointerId)) return;
        yaw -= e.movementX * 0.006;
        pitch = THREE.MathUtils.clamp(pitch - e.movementY * 0.006, -1.5, 1.5);
      };
      canvas.onwheel = (e) => {
        e.preventDefault();
        offset += e.deltaY * 0.035;
      };
    }
    flight = false;
    progress = 0;
    keys.clear();
    fly.textContent = "Fly-through";
    extra.hidden = !active;
    real.setAttribute("aria-pressed", String(active));
    science.setAttribute("aria-pressed", String(!active));
    if (renderer) {
      renderer.domElement.hidden = !active;
      renderer.domElement.style.pointerEvents = "none";
    }
    host?.classList.toggle("habitat-solid", active && !+slider.value);
    hint.textContent = "";
  }
  science.onclick = () => mode(false);
  real.onclick = () => {
    if (extra.hidden) mode(true);
  };
  slider.oninput = () => host.classList.toggle("habitat-solid", !+slider.value);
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
    bar.hidden = !strut || !mesh("hull_shell");
    hint.hidden = bar.hidden;
    host.classList.toggle(
      "habitat-solid",
      !bar.hidden && !extra.hidden && !+slider.value,
    );
    if (!renderer || extra.hidden || bar.hidden || !strut) {
      if (renderer) renderer.domElement.hidden = true;
      return;
    }
    const canvas = renderer.domElement;
    canvas.hidden = false;
    const source = args[2];
    const w = state.renderer?.domElement.width ?? host.clientWidth,
      h = state.renderer?.domElement.height ?? host.clientHeight;
    if (!w || !h) return;
    if (canvas.width !== w || canvas.height !== h)
      renderer.setSize(w, h, false);
    canvas.style.opacity = String(1 - Number(slider.value) / 100);
    const now = performance.now(),
      dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    // The existing cylinder transform and marker positions already include
    // math.js time, slider values and any changes to the lesson expressions.
    const { x, y } = strut.position;
    const R = Math.round((Math.hypot(x, y) / unit) * 1e6) / 1e6;
    const spin = Math.atan2(y, x);
    const observer =
      position("person_walk") ??
      position("gravity_vec") ??
      position("person_stat") ??
      preview();
    const [ox = 0, oy = 0, z = 12.5] = observer ?? [];
    const walk = Math.atan2(oy, ox) - spin;
    if (!Number.isFinite(R) || R < 20 || R > 1000) {
      mode(false);
      return;
    }
    if (!model || radius !== R) {
      if (model) release(model.root);
      radius = R;
      model = drum(R, surfaces);
      world.add(model.root);
      model.root.scale.setScalar(unit);
    }
    model.root.rotation.z = spin;
    model.walker.rotation.z = walk;
    model.walker.position.set(R * Math.cos(walk), R * Math.sin(walk), z);
    progress = THREE.MathUtils.clamp(
      progress + dt * (flight ? 1 : -1) * 0.55,
      0,
      1,
    );
    model.deck.visible = progress > 0.35;
    model.windows.visible = progress < 0.8;
    fit.disabled = progress > 0;
    const message = flight
      ? "W/S or scroll · Drag to look · Esc to exit"
      : +slider.value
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
    host.classList.remove("habitat-solid");
    bar.remove();
    hint.remove();
    release(world);
    lighting.dispose();
    surfaces.dispose();
    state.visualCamera = null;
    renderer?.domElement.remove();
    renderer?.dispose();
  };
}
