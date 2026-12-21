// src/visuals/shared/parts.ts
function batch(parent, geometry, material) {
	const matrices = [], colors = [];
	const part = new THREE.Object3D();
	return {
		add(angle, r, z, x, y, depth, color, tilt = 0, roll = 0) {
			part.position.set(r * Math.cos(angle), r * Math.sin(angle), z);
			part.rotation.set(0, 0, angle);
			part.rotateY(tilt);
			if (roll) part.rotateX(roll);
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
// src/visuals/packages/habitats/walker.ts
function suitedWalker(box, material) {
	const walker = new THREE.Group();
	const suit = batch(walker, box, material);
	suit.add(0, -1, 0, .66, .36, .55, 15199734);
	suit.add(0, -1.56, 0, .43, .4, .4, 3754080);
	suit.add(0, -1, -.19, .43, .26, .35, 14128962);
	for (const side of [-1, 1]) suit.add(0, -.36, side * .15, .72, .2, .21, 2438480);
	suit.finish();
	const contact = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 1.6).rotateY(-Math.PI / 2), new THREE.ShaderMaterial({
		transparent: true,
		depthWrite: false,
		vertexShader: `
        varying vec2 foot;
        void main() {
          foot = uv - 0.5;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
        }`,
		fragmentShader: `
        varying vec2 foot;
        void main() {
          vec2 p = vec2(foot.x, abs(foot.y) - 0.094);
          float shade = 0.54 * exp(-82. * dot(p,p)) + 0.28 * exp(-24. * dot(foot,foot));
          gl_FragColor = vec4(0.,0.,0.,shade);
        }`
	}));
	contact.position.x = -.055;
	walker.add(contact);
	return walker;
}
function placeWalker(walker, radius, angle, z) {
	walker.rotation.z = angle;
	walker.position.set(radius * Math.cos(angle), radius * Math.sin(angle), z);
}
// src/visuals/packages/habitats/daylight.ts
function drumDaylight(radius, bays) {
	const opening = new THREE.Vector3(radius, bays, 0);
	return {
		update(spin) {
			opening.z = spin;
		},
		apply(material) {
			material.defines.WINDOWED = 1;
			const base = material.onBeforeCompile;
			material.onBeforeCompile = function(shader, renderer) {
				base.call(material, shader, renderer);
				shader.uniforms.drumOpening = { value: opening };
				shader.vertexShader = `varying vec3 drumPoint;\n` + shader.vertexShader.replace("#include <project_vertex>", `#include <project_vertex>
          vec4 local = vec4(transformed, 1.0);
          #ifdef USE_INSTANCING
            local = instanceMatrix * local;
          #endif
          drumPoint = (modelMatrix * local).xyz / length(modelMatrix[0].xyz);`);
				shader.fragmentShader = `varying vec3 drumPoint;
        uniform vec3 drumOpening;\n` + shader.fragmentShader.replace("#include <lights_fragment_end>", `#include <lights_fragment_end>
          #if NUM_DIR_LIGHTS > 0 && defined(USE_SHADOWMAP)
            vec2 uvShadow = vDirectionalShadowCoord[0].xy / vDirectionalShadowCoord[0].w;
            vec2 edgeShadow = abs(uvShadow * 2.0 - 1.0);
            float distant = smoothstep(0.96, 1.0, max(edgeShadow.x,edgeShadow.y));
            if (distant > 0.0) {
              vec3 dir = inverseTransformDirection(directionalLights[0].direction, viewMatrix);
              // Intersect the ray with the sunward end plate, then check the
              // nearest approach to the cylindrical ceiling along the segment.
              float travel = (25.0 - sign(dir.z) * drumPoint.z) / max(abs(dir.z), 0.0001);
              vec2 hit = drumPoint.xy + travel * dir.xy;
              float nearest = clamp(-dot(drumPoint.xy, dir.xy) /
                max(dot(dir.xy, dir.xy), 0.000001), 0.0, travel);
              float gap = length(drumPoint.xy + nearest * dir.xy) - (drumOpening.x - 6.0);
              float inset = drumOpening.x - length(hit);
              // Round the penumbra over the Sun's approximate angular radius.
              float blur = clamp(0.00465 * travel, 0.025, 0.48);
              float clear = smoothstep(-blur, blur, min(min(inset - 0.7, 4.0 - inset), gap));
              float section = (atan(hit.y, hit.x) - drumOpening.z) * drumOpening.y / 6.2831853;
              float post = abs(fract(section + 0.5) - 0.5) * 6.2831853 * length(hit) / drumOpening.y;
              clear *= smoothstep(0.25 - blur, 0.25 + blur, post);
              // Outside the local map, test the same openings analytically.
              reflectedLight.directDiffuse *= mix(1.0, clear, distant);
              reflectedLight.directSpecular *= mix(1.0, clear, distant);
            }
          #endif`);
			};
			return material;
		}
	};
}
// src/visuals/packages/habitats/strips.ts
function ceilingStrips(radius, z, halfGap = 0, spacing = 0, workLights) {
	const layout = new THREE.Vector4(radius, z, halfGap, spacing);
	return function illuminate(material) {
		const base = material.onBeforeCompile;
		material.defines.CEILING_STRIPS = 1;
		if (workLights) material.defines.WORK_LIGHTS = 1;
		if (workLights?.sideOffset) material.defines.SIDE_LIGHTS = 1;
		material.onBeforeCompile = function(shader, renderer) {
			base.call(material, shader, renderer);
			shader.uniforms.stripPower = { value: workLights?.power ?? 1 };
			shader.uniforms.sideOffset = { value: workLights?.sideOffset ?? 0 };
			shader.uniforms.stripLayout = { value: layout };
			shader.vertexShader = `varying vec3 stripPoint;\n` + shader.vertexShader.replace("#include <project_vertex>", `#include <project_vertex>
        vec4 stripLocal = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          stripLocal = instanceMatrix * stripLocal;
        #endif
        stripPoint = (modelMatrix * stripLocal).xyz / length(modelMatrix[0].xyz);`);
			shader.fragmentShader = `varying vec3 stripPoint;
        uniform vec4 stripLayout; uniform float stripPower, sideOffset;\n` + shader.fragmentShader.replace("#include <lights_fragment_end>", `#include <lights_fragment_end>
        float height = length(stripPoint.xy) - stripLayout.x;
        float aisle = stripLayout.y;
        if (stripLayout.w > 0.0) {
          height = mod(height, stripLayout.w);
          aisle *= sign(stripPoint.z);
        }
        vec3 up = normalize(mat3(viewMatrix) * vec3(-stripPoint.xy, 0.0));
        vec3 axis = viewMatrix[2].xyz;
        vec3 reflected = reflect(-normalize(vViewPosition), normal);
        float rise = dot(reflected, up);
        vec3 lampColor = vec3(1.0, 0.84, 0.65) * 0.25;
        #ifdef SIDE_LIGHTS
          const int count = 3;
        #else
          const int count = 2;
        #endif
        for (int i = 0; i < count; ++i) {
          float offset = (i == 0 ? -stripLayout.z : stripLayout.z);
          #ifdef SIDE_LIGHTS
            offset = float(i - 1) * sideOffset;
          #else
            if (i == 1 && stripLayout.z == 0.0) break;
          #endif
          float dz = aisle + offset - stripPoint.z;
          vec3 delta = up * height + axis * dz;
          float distance2 = dot(delta, delta);
          float incidence = max(0.0, dot(normal, delta)) * inversesqrt(max(distance2, 0.001));
          float falloff = smoothstep(0.0, 0.6, height) / (1.0 + 0.065 * distance2);
          #ifdef WORK_LIGHTS
            // Low-mounted work lights spill sideways onto people and freight.
            // A long source also lights faces parallel to the nearest ray.
            float tangent = abs(dot(normal, cross(up, axis)));
            incidence = max(incidence, 0.36 * tangent);
            falloff = stripPower / (1.0 + 0.12 * distance2);
          #endif
          float miss = height * dot(reflected, axis) / max(0.04, rise) - dz;
          float width = 0.4 + roughness * abs(height) * 0.32;
          float sheen = exp(-miss * miss / (width * width)) * smoothstep(0.04, 0.32, rise);
          reflectedLight.indirectDiffuse += lampColor * diffuseColor.rgb * (0.32 * incidence * falloff);
          reflectedLight.indirectSpecular += lampColor * (0.12 * sheen * falloff * (1.0 - roughness));
        }`);
		};
		return material;
	};
}
// src/visuals/shared/beacons.ts
function beacons(parent) {
	const fixtures = [];
	return {
		add(angle, radius, z, tint) {
			fixtures.push([
				radius * Math.cos(angle),
				radius * Math.sin(angle),
				z,
				tint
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
          uniform vec2 viewportSize;
          varying vec3 glow;
          varying vec2 offset;
          void main() {
            offset = position.xy;
            vec4 center = modelViewMatrix * instanceMatrix[3];
            gl_Position = projectionMatrix * center;
            float pixelsPerMeter = 0.5 * viewportSize.y * length(modelMatrix[0].xyz)
              * projectionMatrix[1][1] / max(gl_Position.w, 0.00001);
            float radius = clamp(0.26 * pixelsPerMeter, 1.35, 18.0);
            glow = instanceColor;
            gl_Position.xy += offset * (2.0 * radius / viewportSize) * gl_Position.w;
          }`,
				fragmentShader: `
          varying vec3 glow;
          varying vec2 offset;
          void main() {
            float r2 = dot(offset,offset);
            vec3 light = (glow + vec3(0.22)) * (1.0 - smoothstep(0.15,1.0,r2));
            gl_FragColor = vec4(light, 1.0);
          }`
			});
			const mesh = new THREE.InstancedMesh(geometry, material, fixtures.length);
			const translation = new THREE.Matrix4(), color = new THREE.Color();
			fixtures.forEach(([x, y, z, tint], i) => {
				mesh.setMatrixAt(i, translation.makeTranslation(x, y, z));
				mesh.setColorAt(i, color.setHex(tint));
			});
			mesh.onBeforeRender = (renderer) => {
				renderer.getDrawingBufferSize(size);
			};
			parent.add(mesh);
		}
	};
}
// src/visuals/packages/habitats/rim-light.ts
function rimLighting(radius, bays, count, tint) {
	const layout = new THREE.Vector4(radius, bays, count, 0);
	const color = new THREE.Color(tint);
	return {
		update(spin) {
			layout.w = spin;
		},
		apply(surface) {
			const base = surface.onBeforeCompile;
			surface.defines = {
				...surface.defines,
				RIM_RECEIVER: 1
			};
			surface.onBeforeCompile = function(shader, renderer) {
				base.call(surface, shader, renderer);
				shader.uniforms.rimLayout = { value: layout };
				shader.uniforms.markerColor = { value: color };
				shader.vertexShader = "varying vec3 hullPoint;\n" + shader.vertexShader.replace("#include <project_vertex>", `#include <project_vertex>
          vec4 hullLocal = vec4(transformed,1.);
          #ifdef USE_INSTANCING
            hullLocal = instanceMatrix * hullLocal;
          #endif
          hullPoint = (modelMatrix * hullLocal).xyz / length(modelMatrix[0].xyz);`);
				shader.fragmentShader = `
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
        ` + shader.fragmentShader.replace("#include <lights_fragment_end>", `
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
          }`);
			};
			return surface;
		}
	};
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
	const markers = beacons(root);
	const count = 8 * Math.max(1, Math.round(R / 250));
	for (let i = 0; i < count; i++) {
		const a = tau * i / count;
		const color = i % 4 === 0 ? 16730404 : options.accent ?? 11987711;
		for (const side of [-1, 1]) markers.add(a, R + 9, 25.8 * side, color);
		if (i % 2 === 0) markers.add(a, R + 11, 0, color);
	}
	markers.finish();
	const illumination = rimLighting(R + 10, N, count, options.accent ?? 11987711);
	illumination.apply(metal);
	glow.defines.RIM_LIGHT = 1;
	const daylight = drumDaylight(R, N);
	const strips = ceilingStrips(R - 5.88, 12.5, 2);
	const indoor = (floor = false) => daylight.apply(strips(surfaces.interior(floor)));
	function ring(r, z, w, c, lit = false, parent = root) {
		const geo = new THREE.CylinderGeometry(r, r, w, segments, 1, true).rotateX(Math.PI / 2);
		const mat = lit ? surfaces.lightStrip() : parent === deck ? indoor(r > R - 1) : r === R ? indoor() : r >= R + 10 ? illumination.apply(surfaces.paintedMetal()) : surfaces.paintedMetal();
		if (r === R || parent === deck && r > R - .1) mat.shadowSide = THREE.FrontSide;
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
			const trim = surfaces.lightStrip();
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
			const guides = beacons(ports);
			for (const sign of [-1, 1]) {
				for (let i = 0; i < 4; i++) guides.add(i * tau / 4, 5.2, 28 * sign, 5767116);
				ring(5, 24 * sign, 8, white, false, ports);
				ring(5.1, 27 * sign, 1.6, 7339972, true, ports);
			}
			guides.finish();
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
			const mat = surfaces.paintedMetal();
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
	const furniture = batch(deck, box, indoor()), leaves = batch(deck, new THREE.DodecahedronGeometry(.5), indoor());
	ring(R - 5.96, 12.5, 24, 8884898, false, deck);
	ring(R - .01, 12.5, 6, 12030832, false, deck);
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
	const walker = suitedWalker(box, indoor());
	deck.add(walker);
	return {
		root,
		deck,
		walker,
		daylight,
		illumination,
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
			model.daylight.update(spin);
			model.illumination.update(spin);
			placeWalker(model.walker, R, walk, z);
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
// src/visuals/packages/habitats/depot.ts
function rotatingDepot(surfaces) {
	const root = new THREE.Group();
	const worker = suitedWalker(new THREE.BoxGeometry(), surfaces.matte());
	root.add(worker);
	const cache = variantCache(2, (key) => depot(JSON.parse(key), surfaces), (model) => release(model.root));
	let current;
	let lastKey = "";
	return {
		root,
		update(layout, spin, selected, angle) {
			const key = JSON.stringify(layout);
			if (!current || key !== lastKey) {
				current?.root.removeFromParent();
				current = cache.get(key);
				lastKey = key;
				root.add(current.root);
			}
			placeWalker(worker, selected, angle, 12.5);
			current.root.rotation.z = spin;
			current.marker.scale.set(selected, selected, 1);
		},
		dispose() {
			cache.dispose();
			release(worker);
		}
	};
}
function depot({ inner, outer, levels }, surfaces) {
	const root = new THREE.Group();
	const metal = surfaces.paintedMetal();
	metal.side = THREE.FrontSide;
	const spacing = (outer - inner) / levels;
	const strips = ceilingStrips(inner + .06, 12.5, 0, spacing, { power: 5 });
	const lining = strips(surfaces.interior());
	lining.side = THREE.BackSide;
	lining.color.setHex(4740971);
	const amber = 16760392, steel = 9413556, graphite = 3424338;
	const box = new THREE.BoxGeometry();
	const parts = batch(root, box, strips(surfaces.interior()));
	const lights = batch(root, box, surfaces.lightStrip());
	const coils = batch(root, new THREE.CylinderGeometry(.5, .5, 1, 12), strips(surfaces.brushedSteel()));
	const segments = 192;
	function belt(radius, z, width, color, lit = false) {
		const mat = lit ? surfaces.lightStrip() : radius === outer || radius === inner ? surfaces.paintedMetal() : strips(surfaces.interior(width === 4));
		mat.color.setHex(color);
		const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, width, segments, 1, true).rotateX(Math.PI / 2), mat);
		mesh.position.z = z;
		root.add(mesh);
	}
	const marker = new THREE.Group();
	root.add(marker);
	for (const side of [-1, 1]) {
		const face = new THREE.Mesh(new THREE.RingGeometry(inner, outer, segments), metal);
		if (side < 0) face.geometry.rotateY(Math.PI);
		face.position.z = 23 * side;
		root.add(face);
		const liner = new THREE.Mesh(face.geometry, lining);
		liner.position.z = face.position.z;
		root.add(liner);
		const highlight = surfaces.lightStrip();
		highlight.color.setHex(8185087);
		const band = new THREE.Mesh(new THREE.RingGeometry(.98, 1, segments), highlight);
		band.position.z = 23.22 * side;
		marker.add(band);
	}
	belt(inner, 0, 46, graphite);
	for (let level = 1; level <= levels; level++) {
		const R = inner + spacing * level;
		belt(level === levels ? R - .01 : R, 0, 46, 5398641);
		if (level === levels) belt(R, 0, 46, graphite);
		for (const side of [-1, 1]) {
			const trim = surfaces.lightStrip();
			trim.color.setHex(amber);
			const edge = new THREE.Mesh(new THREE.RingGeometry(R - .45, R, segments), trim);
			edge.position.z = 23.1 * side;
			root.add(edge);
			belt(R - .02, side * 12.5, 4, graphite);
			for (const lane of [10.6, 14.4]) belt(R - .04, side * lane, .12, amber, true);
			belt(R - spacing + .06, side * 12.5, 1.6, 16772281, true);
			const wall = new THREE.Mesh(new THREE.RingGeometry(R - spacing, R, segments), strips(surfaces.interior()));
			wall.material.color.setHex(3688024);
			wall.position.z = 3 * side;
			root.add(wall);
		}
		const count = 8 * Math.max(1, Math.floor(2 * Math.PI * (R - 6) / 56));
		for (let i = 0; i < count; i++) {
			const a = i * 2 * Math.PI / count;
			for (const side of [-1, 1]) {
				parts.add(a, R - spacing / 2, side * 23.04, spacing - 1.2, .34, .12, steel);
				lights.add(a, R - 2, side * 23.06, .6, 3.6, .1, i % 4 ? 16768419 : 7242905);
				const z = side * 19;
				parts.add(a, R - .18, z, .36, 5, 7, graphite);
				if (i % (count / 2) % 3 === 1) {
					coils.add(a, R - 2, z, 3.3, 4, 3.3, steel);
					coils.add(a, R - 2, z, 1.5, 4.1, 1.5, graphite);
				} else {
					parts.add(a, R - 2, z, 3.3, 4.6, 6.5, i % 2 ? 13198137 : 4226976);
					for (const dz of [-2, 2]) parts.add(a, R - 2, z + dz, 3.4, 4.7, .2, amber);
				}
				const base = side * 6.8;
				parts.add(a, R - .5, base, 1, 5, 5, graphite);
				parts.add(a, R - 2, base, 2, 3.8, 3.5, amber);
				coils.add(a, R - 3.2, base, 2, 3.2, 2, steel);
				coils.add(a, R - 3.2, base, .9, 5, .9, graphite);
				lights.add(a, R - 2, side * 8.6, .5, 1.2, .12, 6553567);
				if (i % 2 === 0) {
					for (const post of [3.8, 22.6]) parts.add(a, R - 3, side * post, 6, .6, .55, amber);
					parts.add(a, R - 6, side * 13.2, .6, .8, 19.4, amber);
					parts.add(a, R - 5.35, z, .85, 1.5, 1.8, graphite);
					lights.add(a, R - 5.65, side * 12.5, .1, .5, 5, 16772543);
				}
			}
		}
	}
	parts.finish();
	lights.finish();
	coils.finish();
	return {
		root,
		marker
	};
}
// src/visuals/packages/habitats/yard.ts
function cargoYard(inner, outer, bore, surfaces) {
	const root = new THREE.Group();
	const box = new THREE.BoxGeometry();
	const steel = 8952750, dark = 3491161, yellow = 16762189;
	const gap = outer - inner, walk = outer - .5;
	const segments = 384;
	const handrail = ceilingStrips(walk - .96, -7, 1.38, 0, { power: 1.35 });
	const cargo = batch(root, box, ceilingStrips(walk - 3.12, -10.3, 0, 0, { power: 2.8 })(surfaces.matte()));
	const parts = batch(root, box, handrail(surfaces.coatedMetal()));
	const lamps = batch(root, box, surfaces.lightStrip());
	const worker = suitedWalker(box, handrail(surfaces.matte()));
	root.add(worker);
	function rail(r, z, w, color, lit = false) {
		const mat = lit ? surfaces.lightStrip() : handrail(r === walk ? surfaces.matte() : surfaces.brushedSteel());
		mat.color.setHex(color);
		const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r, w, segments, 1, true).rotateX(Math.PI / 2), mat);
		mesh.position.z = z;
		root.add(mesh);
	}
	rail(walk, -7, 3, dark);
	for (const z of [-8.38, -5.62]) {
		rail(walk - .03, z, .14, yellow);
		rail(walk - .96, z, .075, 16768410, true);
		rail(walk - 1.05, z, .09, steel);
		rail(walk - .52, z, .055, steel);
	}
	const n = 8 * Math.ceil(2 * Math.PI * walk / 32);
	for (let j = 0; j < n; j++) {
		const a = 2 * Math.PI * j / n;
		parts.add(a, walk - .015, -7, .03, .07, 2.65, steel);
		for (const z of [-8.38, -5.62]) parts.add(a, walk - .53, z, 1.06, .08, .08, steel);
		if (j % 4 === 0) parts.add(a, walk + .23, -7, .52, .48, 3, steel);
	}
	const approach = beacons(root);
	for (let i = 0; i < 4; i++) {
		const a = 3 * Math.PI / 8 + i * Math.PI / 2;
		const size = bore * (i + 1);
		const center = (inner + outer) / 2;
		parts.add(a, center, -10, gap, 1.8, 1.6, steel);
		for (const side of [-1, 1]) {
			const r = center + side * gap / 4;
			const color = side < 0 ? 4778975 : 16748871;
			approach.add(a, r, -22.3, color);
			const collar = new THREE.Group();
			collar.position.set(r * Math.cos(a), r * Math.sin(a), 0);
			root.add(collar);
			for (const [radius, z, length, tint] of [
				[
					size * .545,
					-16,
					11,
					steel
				],
				[
					size * .575,
					-21.5,
					1,
					color
				],
				[
					size * .5,
					-21.95,
					.12,
					1055532
				]
			]) {
				const mat = surfaces.brushedSteel();
				const base = mat.onBeforeCompile;
				mat.onBeforeCompile = function(shader, renderer) {
					base.call(mat, shader, renderer);
					shader.uniforms.collarTint = { value: new THREE.Color(color) };
					shader.uniforms.rimRadius = { value: size * .5 };
					shader.fragmentShader = "uniform vec3 collarTint; uniform float rimRadius;\n" + shader.fragmentShader.replace("#include <lights_fragment_end>", `#include <lights_fragment_end>
            float inset = abs(length(surfacePoint.xy) / rimRadius - 1.0);
            float spill = 0.055 + 0.38 * exp(-4.0 * inset);
            reflectedLight.indirectDiffuse += collarTint * (diffuseColor.rgb + 0.15) * spill;`);
				};
				mat.color.setHex(tint);
				const tube = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, length, 48).rotateX(Math.PI / 2), mat);
				tube.position.z = z;
				collar.add(tube);
			}
			const rim = surfaces.lightStrip();
			rim.color.setHex(color);
			const lip = new THREE.Mesh(new THREE.RingGeometry(size * .5, size * .575, 48), rim);
			lip.position.z = -22.08;
			collar.add(lip);
			for (const sign of [-1, 1]) lamps.add(a, r + sign * size * .28, -22.04, .035 * size, size * .65, .04, color);
			const crane = a + side * (size * .62 + 2.6) / r;
			parts.add(crane, center, -11, gap - .55, .65, .76, yellow);
			parts.add(crane, r, -15, .85, .88, 9, yellow);
			parts.add(crane, r, -19, 1.2, 1.15, 1.7, steel);
			parts.add(crane, r + 1, -19, 1.2, .2, .2, dark);
			lamps.add(crane, r + 1.55, -19, .28, 1, .4, color);
		}
		const stacks = Math.max(2, Math.floor(walk * Math.PI / 2 / 10) - 2);
		for (let j = 0; j < stacks; j++) {
			const b = a + Math.PI / 4 + (j - (stacks - 1) / 2) * 8 / walk;
			const color = j % 2 ? 13397056 : 4554147;
			parts.add(b, walk, -15, .42, 6.7, 13, steel);
			cargo.add(b, walk - 1.6, -15, 2.8, 5.4, 9, color);
			for (const dz of [-3, 3]) cargo.add(b, walk - 1.6, -15 + dz, 2.9, 5.55, .29, yellow);
			for (const dz of [
				-1.9,
				0,
				1.9
			]) cargo.add(b, walk - 3.03, -15 + dz, .12, 5.3, .14, dark);
			parts.add(b, walk - 3.05, -10.49, .28, 4, .36, dark);
			lamps.add(b, walk - 3.12, -10.3, .14, 3.7, .08, 16772539);
		}
	}
	approach.finish();
	cargo.finish();
	parts.finish();
	lamps.finish();
	return {
		root,
		worker
	};
}
// src/visuals/packages/habitats/terminal.ts
function rotatingTerminal(surfaces) {
	const root = new THREE.Group();
	let yard;
	const cache = variantCache(3, (r) => terminal(r, surfaces), (model) => release(model.root));
	let shell;
	let radius = 0;
	return {
		root,
		update(r, spin, workerAngle, outsideAngle, walkRadius, bore, storageRadius) {
			if (r !== radius) {
				shell?.root.removeFromParent();
				shell = cache.get(r);
				root.add(shell.root);
				if (yard) release(yard.root);
				yard = cargoYard(storageRadius, walkRadius + .5, bore, surfaces);
				root.add(yard.root);
				radius = r;
			}
			root.rotation.z = spin;
			shell?.workers.forEach((worker, i) => placeWalker(worker, r, workerAngle + i * Math.PI, -35));
			if (yard) placeWalker(yard.worker, walkRadius, outsideAngle, -7);
		},
		dispose() {
			cache.dispose();
			release(root);
		}
	};
}
function terminal(r, surfaces) {
	const root = new THREE.Group();
	const box = new THREE.BoxGeometry();
	const strips = ceilingStrips(r - 4.42, -35, 0, 0, {
		power: 4.2,
		sideOffset: 5
	});
	const workers = [0, 1].map(() => suitedWalker(box, strips(surfaces.matte())));
	root.add(...workers);
	const cargo = batch(root, box, strips(surfaces.interior()));
	const lamps = batch(root, box, surfaces.lightStrip());
	const fittings = batch(root, box, strips(surfaces.coatedMetal()));
	const segments = 256;
	const dark = 2634821, steel = 6583432;
	for (const [radius, z, width, color] of [
		[
			r,
			-35,
			20,
			steel
		],
		[
			r - 4.5,
			-35,
			20,
			dark
		],
		[
			r - .03,
			-35,
			4,
			dark
		],
		[
			r - 4.42,
			-35,
			.8,
			16773836
		],
		[
			r - 4.42,
			-40,
			.38,
			16770734
		],
		[
			r - 4.42,
			-30,
			.38,
			16770734
		]
	]) {
		const material = width < 1 ? surfaces.lightStrip() : strips(surfaces.interior(width === 4));
		material.color.setHex(width === 4 ? 5465210 : color);
		const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, width, segments, 1, true).rotateX(Math.PI / 2), material);
		mesh.position.z = z;
		root.add(mesh);
	}
	for (const z of [-25.35, -45]) {
		const wall = strips(surfaces.interior());
		wall.color.setHex(dark);
		const face = new THREE.Mesh(new THREE.RingGeometry(r - 4.5, r, segments), wall);
		face.position.z = z;
		root.add(face);
	}
	const bays = 2 * Math.floor(Math.PI * (r - 4.5) / 8);
	const step = 2 * Math.PI / bays;
	for (let i = 0; i < bays; i++) {
		const a = (i + .5) * step;
		const inbound = i < bays / 2;
		const color = inbound ? 4778975 : 16748871;
		const direction = inbound ? 1 : -1;
		const width = (r - 4.5) * step;
		for (const z of [-32.94, -37.06]) fittings.add(a, r - .06, z, .08, r * step, .15, color);
		for (const z of [-45.2, -44.8]) {
			fittings.add(a, r - 2.1, z, 3.8, width * .78, .25, steel);
			for (let j = 0; j < 5; j++) fittings.add(a, r - .7 - j * .65, z, .1, width * .74, .31, dark);
			lamps.add(a, r - 4.1, z, .45, width * .87, .36, color);
		}
		for (const side of [-1, 1]) {
			const post = a + side * step * .41;
			fittings.add(post, r - 2.2, -45, 4, .32, .92, color);
			fittings.add(post, r - 2.2, -38, 4.4, .32, .32, steel);
			for (const z of [
				-43,
				-41,
				-39,
				-32,
				-30,
				-28
			]) fittings.add(a + side * .66 / r, r - .11, z, .08, 1.7, .29, color, 0, -side * direction * .55);
			const stack = a + side * step * .32;
			for (const z of [-41, -29]) {
				cargo.add(stack, r - .16, z, .32, 2.2, 5.4, dark);
				cargo.add(stack, r - 1.32, z, 2, 2, 4.8, i % 2 ? 8558508 : 12162919);
				for (const dz of [-1.6, 1.6]) cargo.add(stack, r - 1.32, z + dz, 2.08, 2.08, .18, color);
			}
		}
		fittings.add(a, r - 4.18, -38, .35, width * .8, .38, color);
		fittings.add(a, r - 4.18, -32, .35, width * .8, .38, color);
	}
	cargo.finish();
	fittings.finish();
	lamps.finish();
	return {
		root,
		workers
	};
}
// src/visuals/packages/habitats/rail.ts
var ice = 7728127;
var gold = 16760662;
var slate = 4215659;
var white = 13886446;
function freightRail(surfaces, unit) {
	const root = new THREE.Group(), line = new THREE.Group(), carrier = new THREE.Group();
	root.add(line, carrier);
	const body = batch(carrier, new THREE.BoxGeometry(), surfaces.coatedMetal());
	for (const [r, z, length, color] of [
		[
			3,
			-1,
			2,
			ice
		],
		[
			4,
			-4,
			5,
			slate
		],
		[
			5,
			-12,
			13,
			white
		],
		[
			5.4,
			-18,
			2,
			gold
		],
		[
			4,
			-20,
			3,
			slate
		]
	]) {
		const mat = color === ice ? surfaces.lightStrip() : surfaces.brushedSteel();
		mat.color.setHex(color);
		const module = new THREE.Mesh(new THREE.CylinderGeometry(r, r, length, 32).rotateX(Math.PI / 2), mat);
		module.position.z = z;
		carrier.add(module);
	}
	for (let i = 0; i < 6; i++) {
		const a = i * Math.PI / 3;
		body.add(a, 5.1, -12, 1.5, 3, 9, i % 2 ? 12678985 : 6327466);
		body.add(a, 3, -22, 1.6, 1.6, 2.8, slate);
		body.add(a, 3, -23.45, 1.2, 1.2, .12, ice);
	}
	body.finish();
	const cars = [0, Math.PI].map((a) => {
		const pivot = new THREE.Group(), car = new THREE.Group();
		pivot.rotation.z = a;
		pivot.add(car);
		line.add(pivot);
		const boxes = batch(car, new THREE.BoxGeometry(), surfaces.coatedMetal());
		boxes.add(0, 0, 0, 6, 5, 1, slate);
		const load = batch(car, new THREE.BoxGeometry(), surfaces.matte());
		load.add(0, 0, 1.9, 5.2, 4.4, 2.8, 12678720);
		for (const x of [-2, 2]) {
			boxes.add(0, x, 1.9, .3, 4.5, 3, gold);
			boxes.add(0, x, -.5, 1.4, 5.2, .6, white);
		}
		boxes.add(0, 0, 3.38, 2.9, 3, .12, ice);
		const running = beacons(car);
		running.add(0, 3.2, .6, ice);
		running.finish();
		const lamp = new THREE.PointLight(ice, .75, 10 * unit, 2);
		lamp.position.set(3.2, 0, .6);
		car.add(lamp);
		load.finish();
		boxes.finish();
		return car;
	});
	let track, span = 0;
	const signal = new THREE.Group();
	line.add(signal);
	const lamps = batch(signal, new THREE.BoxGeometry(), surfaces.lightStrip());
	lamps.add(0, 0, 31.4, 5, .65, .45, 8126370);
	lamps.finish();
	return {
		root,
		update(spin, stops, carRadius, nose, target) {
			const end = Math.max(...stops);
			if (end !== span) {
				if (track) release(track);
				span = end;
				track = new THREE.Group();
				line.add(track);
				const beams = batch(track, new THREE.BoxGeometry(), surfaces.coatedMetal());
				for (const a of [0, Math.PI]) {
					for (const offset of [-1.9, 1.9]) {
						const rail = new THREE.Mesh(new THREE.BoxGeometry(end + 3, .45, .6), surfaces.brushedSteel());
						rail.material.color.setHex(ice);
						rail.position.set((end + 3) / 2 * Math.cos(a), offset, 31);
						track.add(rail);
					}
					for (let r = 4; r <= end; r += 4) beams.add(a, r, 30.45, .52, 5, .5, slate);
					for (const r of stops) {
						const base = r === stops[0] ? 14.5 : r < end / 6 - 1 ? 23 : 25;
						beams.add(a, r, (30 + base) / 2, 4.5, 5, 30 - base, slate);
						beams.add(a, r, 30, 7, 11, .6, gold);
						for (const sign of [-1, 1]) {
							const lamp = new THREE.Mesh(new THREE.BoxGeometry(6, .55, 1), surfaces.lightStrip());
							lamp.material.color.setHex(gold);
							lamp.position.set(r * Math.cos(a), sign * 5, 30.7);
							track.add(lamp);
						}
					}
				}
				beams.finish();
			}
			line.rotation.z = spin;
			carrier.position.z = nose;
			for (const car of cars) car.position.set(carRadius, 0, 32);
			signal.position.set(target, 5, 0);
		},
		dispose() {
			release(root);
		}
	};
}
// src/visuals/packages/space/index.ts
function orbitalSky() {
	const background = new THREE.Scene();
	const backdrop = new THREE.WebGLRenderTarget(1, 1);
	const panorama = new THREE.WebGLRenderTarget(1024, 512, {
		depthBuffer: false,
		wrapS: THREE.RepeatWrapping,
		minFilter: THREE.LinearMipmapLinearFilter,
		generateMipmaps: true
	});
	let captured = false;
	const direction = new THREE.Vector3();
	const radiance = new THREE.Color();
	const rotation = new THREE.Matrix4();
	const projection = new THREE.Matrix4();
	const nextRotation = new THREE.Matrix4();
	const skyCamera = new THREE.Camera();
	const uniforms = {
		capture: { value: false },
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
      varying vec2 sphereAngle;
      uniform mat4 skyRotation, inverseProjection;
      void main(){
        vec4 view = inverseProjection * vec4(position.xy, 0., 1.);
        ray = mat3(skyRotation) * view.xyz;
        sphereAngle = position.xy * vec2(3.14159265,1.57079633);
        gl_Position = vec4(position.xy, 1., 1.);
      }`,
		fragmentShader: `
 uniform vec3 sunDirection, sunlightColor, earthCenter;
 uniform float earthRadius;
 varying vec3 ray;
 varying vec2 sphereAngle;
 uniform bool capture;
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
   if(capture) {
     vec2 a=sphereAngle;
     d=vec3(cos(a.x)*cos(a.y),sin(a.y),sin(a.x)*cos(a.y));
   }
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
   // Store linear light so rough reflections average radiance.
   gl_FragColor=vec4(capture ? pow(max(c,vec3(0.)),vec3(2.2)) : c,1.);
 }`
	});
	const sky = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
	sky.frustumCulled = false;
	background.add(sky);
	return {
		texture: backdrop.texture,
		environment: panorama.texture,
		update(renderer, camera, light, width, height) {
			const color = uniforms.sunlightColor.value;
			const power = light.intensity;
			const refresh = !captured || !direction.equals(light.position) || color.r !== light.color.r * power || color.g !== light.color.g * power || color.b !== light.color.b * power;
			nextRotation.extractRotation(camera.matrixWorld);
			if (backdrop.width === width && backdrop.height === height && rotation.equals(nextRotation) && projection.equals(camera.projectionMatrix) && !refresh) return;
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
			try {
				if (refresh) {
					uniforms.capture.value = true;
					renderer.setRenderTarget(panorama);
					renderer.render(background, skyCamera);
					captured = true;
				}
				uniforms.capture.value = false;
				renderer.setRenderTarget(backdrop);
				renderer.render(background, skyCamera);
			} finally {
				uniforms.capture.value = false;
				renderer.setRenderTarget(previous);
			}
		},
		dispose() {
			release(background);
			backdrop.dispose();
			panorama.dispose();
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
	let railway;
	let terminal;
	let cargo;
	return {
		mount({ declares, mesh, position, trajectory, unit }, surfaces) {
			if (!declares("hull_shell") || !declares("strut_e_top")) return;
			const levels = [];
			for (const level of ["middle", "inner"]) {
				const { prefix } = rings[level];
				if (declares(prefix + "hull_shell") && declares(prefix + "strut_e_top")) levels.push(level);
			}
			levels.unshift(levels.length ? "outer" : "single");
			const objects = levels.map((level) => {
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
							interior: true,
							follow: true,
							distance: -5,
							path: (distance) => promenade(radius, angle, z, distance)
						},
						others: prefix ? [] : [{
							name: "Fixed deck",
							interior: true,
							path: (distance) => promenade(radius, spin + Math.PI, 12.5, distance)
						}, {
							name: "High angle",
							interior: true,
							distance: -5,
							pitch: -.62,
							path: (distance) => promenade(radius, angle, z, distance, 4.5)
						}]
					},
					dispose: () => model.root.removeFromParent()
				};
			});
			const polar = (role) => {
				const [x = 0, y = 0] = position(role) ?? [];
				return {
					radius: Math.hypot(x, y),
					angle: Math.atan2(y, x)
				};
			};
			if (declares("depot_hull_shell")) {
				const model = cargo ??= rotatingDepot(surfaces);
				let spin = 0, selected = 0, workerAngle = 0;
				const layout = {
					inner: 0,
					outer: 0,
					levels: 0
				};
				const distance = (role) => {
					const p = mesh(role)?.position;
					return p ? Math.round(Math.hypot(p.x, p.y) / unit * 1e6) / 1e6 : 0;
				};
				objects.push({
					root: model.root,
					available() {
						const strut = mesh("depot_strut_e_top");
						if (!strut || !mesh("depot_hull_shell")) return false;
						layout.inner = distance("depot_inner");
						layout.outer = distance("depot_strut_e_top");
						const pitch = distance("depot_first") - layout.inner;
						layout.levels = Math.round((layout.outer - layout.inner) / pitch);
						spin = Math.atan2(strut.position.y, strut.position.x);
						return layout.inner >= 16 && layout.outer <= 1e3 && pitch >= 8 && layout.levels >= 1 && layout.levels <= 32;
					},
					update() {
						const [x = 0, y = 0] = position("depot_marker") ?? position("depot_walker") ?? [];
						selected = Math.hypot(x, y) || layout.outer;
						workerAngle = polar("depot_walker").angle;
						model.update(layout, spin, selected, workerAngle);
					},
					bounds: () => new THREE.Sphere(new THREE.Vector3(), Math.hypot(layout.outer + 1, 24)),
					flight: {
						name: "Storage",
						home: {
							name: "Follow walker",
							interior: true,
							follow: true,
							distance: -5,
							path: (distance) => promenade(selected, workerAngle, 12.5, distance)
						},
						others: [{
							name: "Cargo aisle",
							interior: true,
							path: (distance) => promenade(selected, spin, 12.5, distance, 2.2)
						}]
					},
					dispose: () => model.root.removeFromParent()
				});
			}
			if (declares("terminal_floor") && declares("terminal_strut")) {
				const model = terminal ??= rotatingTerminal(surfaces);
				let radius = 0, spin = 0, workerAngle = 0, portAngle = 0, portRadius = 0, exitRadius = 0, outsideAngle = 0, walkRadius = 0;
				const approach = (outbound) => (d) => {
					const c = Math.cos(portAngle), s = Math.sin(portAngle);
					const r = outbound ? exitRadius : portRadius;
					return {
						point: new THREE.Vector3(c * r, s * r, Math.min(-23, -58 + d)),
						up: new THREE.Vector3(-c, -s, 0),
						forward: new THREE.Vector3(0, 0, 1)
					};
				};
				const aisle = (start) => (distance) => promenade(radius, start, -35, distance, 1.8);
				objects.push({
					root: model.root,
					available() {
						const p = mesh("terminal_strut")?.position;
						if (!p || !mesh("terminal_floor")) return false;
						radius = Math.round(Math.hypot(p.x, p.y) / unit * 1e6) / 1e6;
						spin = Math.atan2(p.y, p.x);
						return radius >= 30 && radius <= 1e3;
					},
					update() {
						workerAngle = polar("receiving_walker").angle - spin;
						const dock = polar("receiving_port");
						portAngle = dock.angle - spin;
						portRadius = dock.radius;
						exitRadius = polar("dispatch_port").radius;
						const outside = polar("yard_walker");
						outsideAngle = outside.angle - spin;
						walkRadius = outside.radius;
						const storage = mesh("depot_strut_e_top")?.position;
						if (storage) model.update(radius, spin, workerAngle, outsideAngle, walkRadius, (exitRadius - portRadius) / 6, Math.hypot(storage.x, storage.y) / unit);
					},
					bounds: () => new THREE.Sphere(new THREE.Vector3(0, 0, -35), Math.hypot(radius + 1, 11)),
					flight: {
						name: "Cargo",
						home: {
							name: "Receiving walker",
							interior: true,
							follow: true,
							distance: -5,
							path: (d) => aisle(workerAngle)(d)
						},
						others: [
							{
								name: "Dispatch walker",
								interior: true,
								follow: true,
								distance: -5,
								path: (d) => aisle(workerAngle + Math.PI)(d)
							},
							{
								name: "Catwalk walker",
								follow: true,
								distance: -5,
								path: (d) => promenade(walkRadius, outsideAngle, -7, d)
							},
							{
								name: "Entry approach",
								path: approach(false)
							},
							{
								name: "Exit approach",
								path: approach(true)
							},
							{
								name: "Receiving",
								interior: true,
								path: aisle(Math.PI / 2)
							},
							{
								name: "Dispatch",
								interior: true,
								path: aisle(-Math.PI / 2)
							}
						]
					},
					dispose: () => model.root.removeFromParent()
				});
			}
			if (declares("rail_track_0")) {
				const model = railway ??= freightRail(surfaces, unit);
				let car = 10, angle = 0, span = 0;
				const radiusOf = (id) => {
					const p = mesh(id)?.position;
					return p ? Math.round(Math.hypot(p.x, p.y) / unit * 1e6) / 1e6 : 0;
				};
				let stops = [];
				objects.push({
					root: model.root,
					available() {
						if (!mesh("rail_track_0")) return false;
						const end = radiusOf("rail_stop_4");
						if (!end || end > 1e3) return false;
						if (end !== span) {
							const inner = radiusOf("depot_inner"), outer = radiusOf("depot_strut_e_top");
							const pitch = radiusOf("depot_first") - inner;
							if (pitch < 8 || outer <= inner) return false;
							const count = Math.round((outer - inner) / pitch);
							if (count < 1 || count > 32) return false;
							stops = [
								radiusOf("rail_stop_0"),
								...Array.from({ length: count }, (_, i) => inner + (outer - inner) * (i + 1) / count),
								radiusOf("rail_stop_2"),
								radiusOf("rail_stop_3"),
								end
							];
							span = end;
						}
						return true;
					},
					update() {
						const shuttle = polar("rail_car_0");
						car = shuttle.radius;
						angle = shuttle.angle;
						model.update(angle, stops, car, position("carrier_nose")?.[2] ?? -118, polar("rail_destination").radius);
					},
					bounds: () => new THREE.Sphere(new THREE.Vector3(), Math.hypot(span + 5, 35)),
					flight: {
						name: "Rail",
						home: {
							name: "Ride shuttle",
							near: 5,
							path: (d) => {
								const c = Math.cos(angle), s = Math.sin(angle);
								return {
									point: new THREE.Vector3(c * (car - 15 + d), s * (car - 15 + d), 45),
									up: new THREE.Vector3(0, 0, 1),
									forward: new THREE.Vector3(c, s, -.5).normalize()
								};
							}
						},
						others: [{
							name: "Center dock",
							near: 3,
							path: (d) => ({
								point: new THREE.Vector3(43, 0, Math.min(-30, -70 + d)),
								up: new THREE.Vector3(0, 1, 0),
								forward: new THREE.Vector3(-1, 0, .42).normalize()
							})
						}]
					},
					dispose: () => model.root.removeFromParent()
				});
			}
			return objects;
		},
		dispose: () => {
			for (const asset of assets.values()) asset.dispose();
			assets.clear();
			railway?.dispose();
			railway = void 0;
			cargo?.dispose();
			cargo = void 0;
			terminal?.dispose();
			terminal = void 0;
		}
	};
}
export { drumTemplate };

//# sourceMappingURL=habitats.js.map