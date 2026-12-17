//#region src/visuals/shared/materials.ts
function surfaceLibrary() {
	const textures = /* @__PURE__ */ new Map();
	function map(name, paint) {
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
	return {
		paintedMetal: () => new THREE.MeshPhongMaterial({
			shininess: 36,
			specular: 8879218,
			side: THREE.DoubleSide,
			map: map("painted-metal", (ctx) => {
				ctx.fillStyle = "#eeeef1";
				ctx.fillRect(0, 0, 128, 128);
				ctx.strokeStyle = "#747882";
				ctx.lineWidth = 2;
				ctx.strokeRect(1, 1, 126, 126);
				ctx.fillStyle = "#636873";
				for (const x of [6, 120]) for (const y of [6, 120]) ctx.fillRect(x, y, 2, 2);
			})
		}),
		warmGlass: () => new THREE.MeshBasicMaterial({
			transparent: true,
			opacity: .92,
			map: map("warm-glass", (ctx) => {
				const g = ctx.createLinearGradient(0, 0, 0, 128);
				g.addColorStop(0, "#735444");
				g.addColorStop(.5, "#ffffef");
				g.addColorStop(1, "#ffaca1");
				ctx.fillStyle = g;
				ctx.fillRect(0, 0, 128, 128);
				ctx.fillStyle = "#373942";
				ctx.fillRect(62, 0, 4, 128);
			})
		}),
		lightStrip: () => new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }),
		dispose() {
			textures.forEach((t) => t.dispose());
			textures.clear();
		}
	};
}
//#endregion
//#region src/visuals/shared/parts.ts
function batch(parent, geometry, material) {
	const matrices = [], colors = [];
	const part = new THREE.Object3D();
	return {
		add(angle, r, z, x, y, depth, color, tilt = 0) {
			part.position.set(r * Math.cos(angle), r * Math.sin(angle), z);
			part.rotation.set(0, 0, angle);
			part.rotateY(tilt);
			part.scale.set(x, y, depth);
			part.updateMatrix();
			matrices.push(part.matrix.clone());
			colors.push(color);
		},
		finish() {
			const mesh = new THREE.InstancedMesh(geometry, material, matrices.length);
			matrices.forEach((matrix, i) => {
				mesh.setMatrixAt(i, matrix);
				mesh.setColorAt(i, new THREE.Color(colors[i]));
			});
			parent.add(mesh);
			return mesh;
		}
	};
}
function release(root) {
	const resources = /* @__PURE__ */ new Set();
	root.traverse((obj) => {
		if (obj instanceof THREE.Mesh) {
			resources.add(obj.geometry);
			for (const m of [obj.material].flat()) resources.add(m);
			if (obj instanceof THREE.InstancedMesh) resources.add(obj);
		}
	});
	resources.forEach((resource) => resource.dispose());
	root.removeFromParent();
}
//#endregion
//#region src/visuals/packages/habitats/drum.ts
var tau = 2 * Math.PI;
function drum(R, surfaces) {
	const root = new THREE.Group(), deck = new THREE.Group();
	root.add(deck);
	const metal = surfaces.paintedMetal(), glow = surfaces.lightStrip();
	const box = new THREE.BoxGeometry();
	const glass = batch(root, box, surfaces.warmGlass()), panels = batch(root, box, metal), lights = batch(root, box, glow);
	const white = 12766166, dark = 2569287, gold = 16757844;
	const N = Math.ceil(R * tau / 5 / 8) * 8, da = tau / N;
	const segments = Math.max(256, N);
	function ring(r, z, w, c, lit = false, parent = root) {
		const geo = new THREE.CylinderGeometry(r, r, w, segments, 1, true).rotateX(Math.PI / 2);
		const mat = (lit ? glow : metal).clone();
		mat.color.setHex(c);
		const mesh = new THREE.Mesh(geo, mat);
		mesh.position.z = z;
		parent.add(mesh);
	}
	ring(R + 10, 0, 50, dark);
	ring(R, 0, 50, 7896710);
	ring(R - 6, 0, 50, 8884898);
	for (const sign of [-1, 1]) {
		for (const [inner, outer] of [[R - 6, R - 4], [R - .7, R + 10]]) {
			const face = new THREE.Mesh(new THREE.RingGeometry(inner, outer, segments), metal);
			face.position.z = 25 * sign;
			root.add(face);
		}
		for (const z of [
			2,
			21,
			24.6
		]) ring(R + 10.04, z * sign, .46, z === 21 ? 11761202 : dark);
	}
	for (let i = 0; i < N; i++) {
		const a = i * da, w = (R + 10) * da;
		for (const side of [-1, 1]) {
			for (const z of [
				5,
				14,
				23
			]) panels.add(a, R + 9.84, z * side, .35, w * .979, z === 23 ? 3.8 : 8.85, i % 5 === 0 ? 9016484 : white);
			panels.add(a, R + 4.6, 25 * side, 9.7, w * .9, .32, i % 4 === 0 ? 8491685 : white);
			panels.add(a, R - 2.5, 25 * side, 5, .38, .6, dark);
			if (i % 6 !== 0) glass.add(a + da / 2, R - 2.4, 24.98 * side, 2.85, (R - 2.5) * da * .84, .08, i % 3 ? gold : 13531186);
			panels.add(a, R - 5.94, 13 * side, .28, (R - 6) * da * .96, 23, white);
			if (i % 3 === 0) panels.add(a, R + 10.1, side * 16, .65, w * .6, 3, dark);
		}
		panels.add(a, R + 10.01, 0, .1, w, 5, dark);
		for (const z of [-1, 1]) lights.add(a, R + 10.11, z, .12, w * .76, 1.35, i % 7 === 0 ? 6900279 : gold);
	}
	const hub = Math.min(13, R * .27), length = R - 6 - hub, bays = Math.ceil(length / 6);
	for (let i = 0; i < 8; i++) {
		const a = i * tau / 8;
		for (const side of [-1, 1]) {
			panels.add(a, hub + length / 2, side * 2, length, 1.1, .65, white);
			for (let j = 0; j < bays; j++) {
				const r = hub + (j + .5) * length / bays;
				panels.add(a, r, 0, Math.hypot(length / bays, 4), .42, .38, 9676993, side * Math.atan2(4, length / bays));
				if (side === 1) lights.add(a, r, 2.4, .5, .48, .1, gold);
			}
			panels.add(a, R - 6, 0, 4, 4, 6, dark);
		}
	}
	for (const [r, z, w, c] of [
		[
			1,
			0,
			29,
			white
		],
		[
			.88,
			0,
			34,
			dark
		],
		[
			.72,
			0,
			36,
			white
		],
		[
			.56,
			0,
			39,
			dark
		],
		[
			.38,
			0,
			40,
			5398905
		]
	]) {
		const geo = new THREE.CylinderGeometry(hub * r, hub * r, w, 64).rotateX(Math.PI / 2);
		const mat = metal.clone();
		mat.color.setHex(c);
		const mesh = new THREE.Mesh(geo, mat);
		mesh.position.z = z;
		root.add(mesh);
	}
	for (let j = 0; j < 32; j++) panels.add(j * tau / 32, hub, 0, 1, hub * .16, 24, j % 4 ? white : dark);
	panels.finish();
	lights.finish();
	const windows = glass.finish();
	const furniture = batch(deck, box, glow), leaves = batch(deck, new THREE.DodecahedronGeometry(.5), new THREE.MeshLambertMaterial());
	ring(R - .01, 12.5, 6, 12030832, true, deck);
	for (const side of [-1, 1]) {
		ring(R - .05, 12.5 + side * 2.8, .12, 16768408, true, deck);
		ring(R - 5.88, 12.5 + side * 2, 1, 16772555, true, deck);
		ring(R - 1.05, 12.5 + side * 3, .11, 13805426, true, deck);
	}
	for (let i = 0; i < N; i++) {
		const a = i * da;
		furniture.add(a, R - .03, 12.5, .04, .035, 6, 6638656);
		furniture.add(a, R - 5.75, 12.5, .24, .27, 25, 4343898);
		furniture.add(a, R - 3, 24.4, 6, .5, 1, 7633289);
		for (const s of [-1, 1]) furniture.add(a, R - .54, 12.5 + s * 3, 1.08, .08, .08, 4341308);
		furniture.add(a, R - .3, 8, .6, 3.6, 2, 5651506);
		furniture.add(a, R - 1.55, 8, 2.7, .18, .22, 6702123);
		for (let j = 0; j < 9; j++) leaves.add(a + Math.cos(j * 4) * 1.1 / R, R - 2.9 - .55 * Math.sin(j * 2), 8 + Math.sin(j * 4), 1.7, 2, 1.7, j % 2 ? 8432708 : 3306579);
		furniture.add(a, R - .38, 16.5, .75, 2, .78, 7555378);
		furniture.add(a, R - .81, 16.5, .16, 2.1, .86, 15381879);
	}
	furniture.finish();
	leaves.finish();
	const walker = new THREE.Group();
	const suit = batch(walker, box, glow);
	suit.add(0, -1, 0, .66, .36, .55, 15199734);
	suit.add(0, -1.56, 0, .43, .4, .4, 3754080);
	suit.add(0, -1, -.19, .43, .26, .35, 14128962);
	for (const side of [-1, 1]) suit.add(0, -.36, side * .15, .72, .2, .21, 2438480);
	suit.finish();
	deck.add(walker);
	return {
		root,
		deck,
		walker,
		windows
	};
}
//#endregion
//#region src/visuals/packages/space/index.ts
function orbitalLighting(world) {
	const sunlight = new THREE.DirectionalLight();
	world.add(sunlight);
	const target = new THREE.Vector3();
	const background = new THREE.Scene();
	const backdrop = new THREE.WebGLRenderTarget(1, 1);
	world.background = backdrop.texture;
	const direction = new THREE.Vector3();
	const radiance = new THREE.Color();
	const rotation = new THREE.Matrix4();
	const projection = new THREE.Matrix4();
	const nextRotation = new THREE.Matrix4();
	const skyCamera = new THREE.Camera();
	const uniforms = {
		skyRotation: { value: rotation },
		inverseProjection: { value: new THREE.Matrix4() },
		sunDirection: { value: direction },
		sunlightColor: { value: radiance },
		earthCenter: { value: new THREE.Vector3(.04, -.53, -.85).normalize() },
		earthRadius: { value: .54 }
	};
	const material = new THREE.ShaderMaterial({
		depthWrite: false,
		depthTest: false,
		uniforms,
		vertexShader: `
      varying vec3 ray;
      uniform mat4 skyRotation, inverseProjection;
      void main(){
        vec4 view = inverseProjection * vec4(position.xy, 0., 1.);
        ray = mat3(skyRotation) * view.xyz;
        gl_Position = vec4(position.xy, 1., 1.);
      }`,
		fragmentShader: `
 uniform vec3 sunDirection, sunlightColor, earthCenter;
 uniform float earthRadius;
 varying vec3 ray;
 float hash(vec2 p){vec3 q=fract(p.xyx*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
 float noise(vec2 p){
 vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
 float clouds(vec2 p){
 float a=.52,s=0.;
 for(int i=0;i<7;i++){s+=a*noise(p);p=mat2(1.6,1.3,-1.3,1.6)*p;a*=.53;}return s;}

 // Dominant-axis projection keeps stars attached to directions, even at poles.
 vec2 starUV(vec3 d){
   vec3 a=abs(d);
   if(a.x>max(a.y,a.z))return d.yz/a.x+sign(d.x)*3.;
   if(a.y>a.z)return d.zx/a.y+sign(d.y)*6.;
   return d.xy/a.z+sign(d.z)*9.;
 }
 void main(){
   vec3 d=normalize(ray);
   // Chord distance distinguishes a source ahead from its antipode.
   float sun=length(d-sunDirection);
   vec3 c=vec3(.012,.022,.048);
   c+=sunlightColor*(vec3(1.,.80,.58)*(.012/(sun+.007)+.75*exp(-36.*sun))
                     +vec3(2.)*(1.-smoothstep(.004,.006,sun)));
   vec2 g=starUV(d)*132.;
   c+=vec3(.78,.9,1.)*smoothstep(.968,1.,hash(floor(g)))*exp(-50.*dot(fract(g)-.5,fract(g)-.5));

   // Intersect a forward ray with Earth. Use the near surface normal for
   // both diffuse sunlight and the atmospheric limb, occluding stars and Sun.
   float along=dot(d,earthCenter);
   float disc=along*along+earthRadius*earthRadius-1.;
   if(along>0.){
     vec3 normal=normalize(d*(along-sqrt(max(0.,disc)))-earthCenter);
     float cosine=dot(normal,sunDirection);
     vec3 daylight=sunlightColor*sqrt(max(cosine,0.));
     if(disc>=0.){
       vec2 q=vec2(atan(normal.x,normal.z),asin(clamp(normal.y,-1.,1.)))*6.;
       float n=clouds(q*2.2+clouds(q*1.6));
       vec3 ocean=mix(vec3(.024,.13,.32),vec3(.21,.49,.81),exp(-disc*18.));
       c=vec3(.008,.014,.035)+daylight*mix(ocean,vec3(.92,.94,1.),smoothstep(.47,.73,n)*.9);
     }
     vec3 air=vec3(.24,.54,1.)*exp(-abs(disc)*75.)+vec3(.6,.8,1.)*exp(-abs(disc)*380.);
     c+=air*(.055+sunlightColor*smoothstep(-.15,.45,cosine));
   }
   gl_FragColor=vec4(c,1.);
 }`
	});
	const sky = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
	sky.frustumCulled = false;
	background.add(sky);
	return {
		update(renderer, camera, light, width, height) {
			light.getWorldPosition(sunlight.position);
			sunlight.position.sub(light.target.getWorldPosition(target)).normalize();
			sunlight.color.copy(light.color);
			sunlight.intensity = light.visible ? light.intensity : 0;
			const color = uniforms.sunlightColor.value;
			const power = sunlight.intensity;
			nextRotation.extractRotation(camera.matrixWorld);
			if (backdrop.width === width && backdrop.height === height && rotation.equals(nextRotation) && projection.equals(camera.projectionMatrix) && direction.equals(sunlight.position) && color.r === light.color.r * power && color.g === light.color.g * power && color.b === light.color.b * power) return;
			direction.copy(sunlight.position);
			radiance.copy(light.color).multiplyScalar(power);
			rotation.copy(nextRotation);
			projection.copy(camera.projectionMatrix);
			const inverse = uniforms.inverseProjection.value;
			if (projection.elements[15] === 1) {
				const top = Math.tan(75 * Math.PI / 360), right = top * width / height;
				inverse.makePerspective(-right, right, top, -top, 1, 10).invert();
			} else inverse.copy(projection).invert();
			backdrop.setSize(width, height);
			const previous = renderer.getRenderTarget();
			renderer.setRenderTarget(backdrop);
			try {
				renderer.render(background, skyCamera);
			} finally {
				renderer.setRenderTarget(previous);
			}
		},
		dispose() {
			world.remove(sunlight);
			world.background = null;
			release(background);
			backdrop.dispose();
		}
	};
}
//#endregion
//#region src/visuals/core/cache.ts
/** Bound memory for procedural variants driven by continuously changing sliders. */
function variantCache(limit, build, release) {
	const entries = /* @__PURE__ */ new Map();
	return {
		get(key) {
			const value = entries.get(key) ?? build(key);
			entries.delete(key);
			entries.set(key, value);
			if (entries.size > limit) {
				const oldest = entries.entries().next();
				if (!oldest.done) {
					entries.delete(oldest.value[0]);
					release(oldest.value[1]);
				}
			}
			return value;
		},
		dispose() {
			entries.forEach(release);
			entries.clear();
		}
	};
}
//#endregion
//#region src/visuals/packages/habitats/rotating-drum.ts
function createAssets() {
	const surfaces = surfaceLibrary();
	const world = new THREE.Scene();
	const lighting = orbitalLighting(world);
	const models = variantCache(3, (radius) => drum(radius, surfaces), (model) => release(model.root));
	let renderer;
	return {
		world,
		lighting,
		models,
		renderer() {
			return renderer ??= new THREE.WebGLRenderer({ antialias: true });
		},
		dispose() {
			models.dispose();
			lighting.dispose();
			surfaces.dispose();
			renderer?.dispose();
		}
	};
}
function rotatingDrum() {
	let assets;
	return {
		mount(bindings) {
			if (!bindings.declares("hull_shell") || !bindings.declares("strut_e_top")) return;
			return mount(bindings, assets ??= createAssets());
		},
		dispose() {
			assets?.dispose();
			assets = void 0;
		}
	};
}
function mount({ state, unit, mesh, position, trajectory }, assets) {
	const preview = trajectory("person_walk");
	const host = document.getElementById("mathbox-wrapper"), scene = state.three?.scene;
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
	function modeButton(label, pressed) {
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
	let phase = 0, exitProgress = 0;
	const bar = document.createElement("div");
	bar.id = "habitat";
	bar.innerHTML = `<label>X-Ray <input type="range" min="0" max="100" value="0"></label><button type="button">Fit</button><button type="button">Fly-through</button>`;
	bar.hidden = true;
	modes.after(bar);
	const layout = new ResizeObserver(() => {
		host.style.setProperty("--habitat-controls-bottom", toolbar.offsetTop + toolbar.offsetHeight + 8 + "px");
	});
	layout.observe(toolbar);
	const [fit, fly] = Array.from(bar.querySelectorAll("button"));
	const slider = bar.querySelector("input");
	let preferredXRay = slider.valueAsNumber;
	slider.oninput = () => {
		preferredXRay = slider.valueAsNumber;
		phase = 1;
	};
	const hint = document.createElement("small");
	host.append(hint);
	hint.id = "habitat-hint";
	const { world, lighting, models } = assets;
	let renderer, model;
	let radius = 0, flight = false, progress = 0, last = 0, offset = 0, yaw = 0, pitch = 0;
	const camera = new THREE.PerspectiveCamera(), saved = new THREE.Camera();
	const keys = /* @__PURE__ */ new Set();
	function key(e) {
		if (!flight || e.target instanceof HTMLInputElement && e.target.type !== "range" || e.metaKey || e.ctrlKey) return;
		if (e.key === "Escape") {
			fly.click();
			return;
		}
		const k = e.key.toLowerCase();
		if (![
			"w",
			"s",
			"a",
			"d"
		].includes(k)) return;
		if (e.type === "keydown") keys.add(k);
		else keys.delete(k);
	}
	function blur() {
		keys.clear();
	}
	window.addEventListener("keydown", key);
	window.addEventListener("keyup", key);
	window.addEventListener("blur", blur);
	function mode(active) {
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
			canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;opacity:0;pointer-events:none;touch-action:none;z-index:39";
			host?.append(canvas);
			canvas.tabIndex = 0;
			let lastX = 0, lastY = 0;
			canvas.onpointerdown = (e) => {
				if (!e.isPrimary) return;
				canvas.focus();
				canvas.setPointerCapture(e.pointerId);
				lastX = e.clientX;
				lastY = e.clientY;
			};
			canvas.onpointermove = (e) => {
				if (!canvas.hasPointerCapture(e.pointerId)) return;
				yaw += (e.clientX - lastX) * .006;
				pitch = THREE.MathUtils.clamp(pitch + (lastY - e.clientY) * .006, -1.5, 1.5);
				lastX = e.clientX;
				lastY = e.clientY;
			};
			canvas.onwheel = (e) => {
				e.preventDefault();
				offset -= e.deltaY * .035;
			};
		}
		flight = false;
		last = performance.now();
		exitProgress = phase > 0 ? progress / THREE.MathUtils.smoothstep(phase, 0, 1) : 0;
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
		if (renderer) renderer.domElement.style.pointerEvents = flight ? "auto" : "none";
	};
	fit.onclick = () => {
		const cam = state.camera;
		if (cam && !flight) {
			cam.position.set(.46, -.35, 1).normalize().multiplyScalar((radius + 15) * unit * 2.25);
			state.controls?.target.set(0, 0, 0);
			cam.lookAt(0, 0, 0);
		}
	};
	const before = scene.onBeforeRender, after = scene.onAfterRender;
	let changed = false;
	scene.onBeforeRender = function(...args) {
		before.apply(this, args);
		state.visualCamera = null;
		const strut = mesh("strut_e_top");
		const R = strut ? Math.round(Math.hypot(strut.position.x, strut.position.y) / unit * 1e6) / 1e6 : NaN;
		const ready = !!strut && !!mesh("hull_shell") && R >= 20 && R <= 1e3 && !rendererFailed && !renderer?.getContext().isContextLost();
		modes.hidden = !ready;
		if (!ready && realistic) mode(false);
		hint.hidden = !realistic || !ready;
		if (!ready) {
			phase = 0;
			progress = 0;
		}
		if (!renderer || !ready || !realistic && phase === 0) {
			bar.hidden = true;
			if (renderer) renderer.domElement.hidden = true;
			labels?.style.removeProperty("--habitat-label-opacity");
			return;
		}
		const canvas = renderer.domElement;
		const now = performance.now(), dt = Math.min(.1, (now - last) / 1e3);
		last = now;
		phase = THREE.MathUtils.clamp(phase + (realistic ? 1 : -1) * dt * 1e3 / fadeMs, 0, 1);
		const blend = THREE.MathUtils.smoothstep(phase, 0, 1);
		const opacity = blend * (1 - preferredXRay / 100);
		bar.style.opacity = String(blend);
		bar.hidden = !realistic && phase === 0;
		slider.valueAsNumber = bar.hidden ? preferredXRay : Math.round(100 * (1 - opacity));
		canvas.style.opacity = String(opacity);
		labels?.style.setProperty("--habitat-label-opacity", String(1 - opacity ** 4));
		if (!realistic && phase === 0) {
			canvas.hidden = true;
			progress = 0;
			return;
		}
		canvas.hidden = false;
		const source = args[2];
		const w = state.renderer?.domElement.width ?? host.clientWidth, h = state.renderer?.domElement.height ?? host.clientHeight;
		if (!w || !h) return;
		if (canvas.width !== w || canvas.height !== h) renderer.setSize(w, h, false);
		const { x, y } = strut.position;
		const spin = Math.atan2(y, x);
		const [ox = 0, oy = 0, z = 12.5] = position("person_walk") ?? position("gravity_vec") ?? position("person_stat") ?? preview() ?? [];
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
		progress = !realistic ? exitProgress * blend : THREE.MathUtils.clamp(progress + dt * (flight ? 1 : -1) * .55, 0, 1);
		model.deck.visible = progress > .35;
		model.windows.visible = progress < .8;
		fit.disabled = progress > 0;
		const message = flight ? "W/S or scroll · Drag to look · Esc to exit" : preferredXRay ? "Rotating frame · apparent gravity outward\nInertial frame · centripetal acceleration inward" : "";
		if (hint.textContent !== message) hint.textContent = message;
		if (progress > 0) {
			offset += (Number(keys.has("w")) - Number(keys.has("s"))) * dt * 6;
			yaw += (Number(keys.has("d")) - Number(keys.has("a"))) * dt;
			const a = spin + walk + (offset - 5) / R, c = Math.cos(a), b = Math.sin(a);
			const eye = new THREE.Vector3(c * (R - 1.65), b * (R - 1.65), z);
			const up = new THREE.Vector3(-c, -b, 0);
			camera.up.copy(up);
			const dir = new THREE.Vector3(-b * Math.cos(yaw), c * Math.cos(yaw), Math.sin(yaw)).multiplyScalar(Math.cos(pitch)).addScaledVector(up, Math.sin(pitch));
			camera.position.copy(eye).multiplyScalar(unit);
			camera.lookAt(camera.position.clone().add(dir));
			const u = progress * progress * (3 - 2 * progress);
			camera.position.lerp(source.position, 1 - u);
			camera.quaternion.slerp(source.quaternion, 1 - u);
			camera.aspect = w / h;
			camera.fov = 72;
			camera.near = .035 * unit;
			camera.far = 5e3 * unit;
			camera.updateProjectionMatrix();
			camera.projectionMatrix.elements.forEach((v, i) => camera.projectionMatrix.elements[i] = v * u + (source.projectionMatrix.elements[i] ?? 0) * (1 - u));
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
		if (state.mainDirLight) lighting.update(renderer, source, state.mainDirLight, w, h);
		renderer.render(world, camera);
		camera.matrixAutoUpdate = true;
	};
	scene.onAfterRender = function(...args) {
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
//#endregion
export { rotatingDrum };

//# sourceMappingURL=habitats.js.map