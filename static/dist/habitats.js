// src/visuals/shared/parts.ts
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
// src/visuals/packages/habitats/drum.ts
var tau = 2 * Math.PI;
function drum(R, surfaces, options = {}) {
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
		if (options.accent !== void 0) {
			const trim = glow.clone();
			trim.color.setHex(options.accent);
			const band = new THREE.Mesh(new THREE.RingGeometry(R + 3, R + 7, segments), trim);
			band.position.z = 25.2 * sign;
			root.add(band);
			ring(R + 10.5, sign * 19, 2, options.accent, true);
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
	const ports = new THREE.Group();
	if (!options.sharedHub) {
		if (options.accent !== void 0) {
			root.add(ports);
			for (const sign of [-1, 1]) {
				ring(5, 24 * sign, 8, white, false, ports);
				ring(5.1, 27 * sign, 1.6, 7339972, true, ports);
			}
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
	}
	panels.finish();
	lights.finish();
	const windows = glass.finish();
	const furniture = batch(deck, box, glow), leaves = batch(deck, new THREE.DodecahedronGeometry(.5), new THREE.MeshLambertMaterial());
	ring(R - .01, 12.5, 6, 12030832, true, deck);
	for (const side of [-1, 1]) {
		ring(R - .05, 12.5 + side * 2.8, .12, options.accent ?? 16768408, true, deck);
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
		windows,
		ports
	};
}
// src/visuals/core/cache.ts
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
// src/visuals/packages/habitats/rotating-drum.ts
function rotatingDrum(surfaces, options) {
	const models = variantCache(3, (radius) => drum(radius, surfaces, options), (model) => release(model.root));
	const root = new THREE.Group();
	let model;
	let radius = 0;
	return {
		root,
		update(R, spin, observerAngle, z, interior, showPorts = false) {
			if (!model || radius !== R) {
				model?.root.removeFromParent();
				radius = R;
				model = models.get(R);
				root.add(model.root);
			}
			const walk = observerAngle - spin;
			model.root.rotation.z = spin;
			model.walker.rotation.z = walk;
			model.walker.position.set(R * Math.cos(walk), R * Math.sin(walk), z);
			model.ports.visible = showPorts;
			model.deck.visible = interior > .35;
			model.windows.visible = interior < .8;
		},
		dispose: models.dispose
	};
}
function promenade(R, angle, z, distance, height = 1.65) {
	const a = angle + distance / R;
	const c = Math.cos(a), b = Math.sin(a);
	return {
		point: new THREE.Vector3(c * (R - height), b * (R - height), z),
		up: new THREE.Vector3(-c, -b, 0),
		forward: new THREE.Vector3(-b, c, 0)
	};
}
// src/visuals/packages/space/index.ts
function orbitalSky() {
	const background = new THREE.Scene();
	const backdrop = new THREE.WebGLRenderTarget(1, 1);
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
		texture: backdrop.texture,
		update(renderer, camera, light, width, height) {
			const color = uniforms.sunlightColor.value;
			const power = light.intensity;
			nextRotation.extractRotation(camera.matrixWorld);
			if (backdrop.width === width && backdrop.height === height && rotation.equals(nextRotation) && projection.equals(camera.projectionMatrix) && direction.equals(light.position) && color.r === light.color.r * power && color.g === light.color.g * power && color.b === light.color.b * power) return;
			direction.copy(light.position);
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
			release(background);
			backdrop.dispose();
		}
	};
}
// src/visuals/adapters/habitats.ts
var rings = {
	single: {
		name: "Habitat",
		prefix: "",
		accent: void 0
	},
	outer: {
		name: "Earth",
		prefix: "",
		accent: 5627903
	},
	middle: {
		name: "Mars",
		prefix: "middle_",
		accent: 16744539
	},
	inner: {
		name: "Moon",
		prefix: "inner_",
		accent: 13545983
	}
};
function drumTemplate() {
	const assets = /* @__PURE__ */ new Map();
	return {
		mount({ declares, mesh, position, trajectory, unit }, surfaces) {
			if (!declares("hull_shell") || !declares("strut_e_top")) return;
			const levels = [];
			for (const level of ["middle", "inner"]) {
				const { prefix } = rings[level];
				if (declares(prefix + "hull_shell") && declares(prefix + "strut_e_top")) levels.push(level);
			}
			levels.unshift(levels.length ? "outer" : "single");
			return levels.map((level) => {
				const { name, prefix, accent } = rings[level];
				const model = assets.get(level) ?? rotatingDrum(surfaces, {
					sharedHub: !!prefix,
					accent
				});
				assets.set(level, model);
				const walker = prefix + "person_walk";
				const preview = trajectory(walker);
				let radius = 0, spin = 0, angle = 0, z = 0;
				return {
					root: model.root,
					sky: orbitalSky,
					xrayHint: "Rotating frame · apparent gravity outward\nInertial frame · centripetal acceleration inward",
					available() {
						const strut = mesh(prefix + "strut_e_top");
						if (!strut || !mesh(prefix + "hull_shell")) return false;
						const { x, y } = strut.position;
						radius = Math.round(Math.hypot(x, y) / unit * 1e6) / 1e6;
						spin = Math.atan2(y, x);
						return radius >= 20 && radius <= 1e3;
					},
					update(interior) {
						const [ox = 0, oy = 0, height = 12.5] = position(walker) ?? position(prefix + "gravity_vec") ?? position(prefix + "person_stat") ?? preview() ?? [];
						angle = Math.atan2(oy, ox);
						z = height;
						model.update(radius, spin, angle, z, interior, level === "outer" && !!mesh("hub_port"));
					},
					bounds: () => new THREE.Sphere(new THREE.Vector3(), Math.hypot(radius + 11, 26)),
					flight: {
						name,
						home: {
							name: "Follow walker",
							distance: -5,
							path: (distance) => promenade(radius, angle, z, distance)
						},
						others: prefix ? [] : [{
							name: "Fixed deck",
							path: (distance) => promenade(radius, spin + Math.PI, 12.5, distance)
						}, {
							name: "High angle",
							distance: -5,
							pitch: -.62,
							path: (distance) => promenade(radius, angle, z, distance, 4.5)
						}]
					},
					dispose: () => model.root.removeFromParent()
				};
			});
		},
		dispose: () => {
			for (const asset of assets.values()) asset.dispose();
			assets.clear();
		}
	};
}
export { drumTemplate };

//# sourceMappingURL=habitats.js.map