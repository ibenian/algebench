import type { BufferGeometry, Group, Matrix4, Material, Object3D } from "three";

// Local X is radial, Y prograde, Z parallel to the axle.
export function batch(
  parent: Group,
  geometry: BufferGeometry,
  material: Material,
) {
  const matrices: Matrix4[] = [],
    colors: number[] = [];
  const part = new THREE.Object3D();
  return {
    add(
      angle: number,
      r: number,
      z: number,
      x: number,
      y: number,
      depth: number,
      color: number,
      tilt = 0,
    ) {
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
    },
  };
}

export function release(root: Object3D) {
  const resources = new Set<{ dispose(): void }>();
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

// Directions live in the lesson's world frame. Only the drum spins.
// In a separate render scene a light needs its own Object3D parent. This
// proxy mirrors the shared light without reparenting it or storing settings.
export function orbitalLighting(world: import("three").Scene) {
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
    // Illustrative distant sphere, about 33 degrees in angular radius.
    earthCenter: { value: new THREE.Vector3(0.04, -0.53, -0.85).normalize() },
    earthRadius: { value: 0.54 },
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
 }`,
  });
  const sky = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  sky.frustumCulled = false;
  background.add(sky);
  return {
    update(
      renderer: import("three").WebGLRenderer,
      camera: import("three").Camera,
      light: import("three").DirectionalLight,
      width: number,
      height: number,
    ) {
      light.getWorldPosition(sunlight.position);
      sunlight.position.sub(light.target.getWorldPosition(target)).normalize();
      sunlight.color.copy(light.color);
      sunlight.intensity = light.visible ? light.intensity : 0;
      const color = uniforms.sunlightColor.value;
      const power = sunlight.intensity;
      nextRotation.extractRotation(camera.matrixWorld);
      // No translation parallax at astronomical distances. Reuse the texture
      // while only the habitat or the camera's distance changes.
      if (
        backdrop.width === width &&
        backdrop.height === height &&
        rotation.equals(nextRotation) &&
        projection.equals(camera.projectionMatrix) &&
        direction.equals(sunlight.position) &&
        color.r === light.color.r * power &&
        color.g === light.color.g * power &&
        color.b === light.color.b * power
      )
        return;
      direction.copy(sunlight.position);
      radiance.copy(light.color).multiplyScalar(power);
      rotation.copy(nextRotation);
      projection.copy(camera.projectionMatrix);
      const inverse = uniforms.inverseProjection.value;
      if (projection.elements[15] === 1) {
        // Parallel rays would sample a single sky pixel. Retain the lesson's
        // perspective sky at infinity for orthographic diagrams.
        const top = Math.tan((75 * Math.PI) / 360),
          right = (top * width) / height;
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
    },
  };
}
