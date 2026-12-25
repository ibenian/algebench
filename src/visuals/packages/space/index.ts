import { release } from "/visuals/shared/parts.js";

// Distant directions live in the fixed world frame.
export function orbitalSky() {
  const background = new THREE.Scene();
  const backdrop = new THREE.WebGLRenderTarget(1, 1);
  // A full sphere in world coordinates, shared by all reflective surfaces.
  const panorama = new THREE.WebGLRenderTarget(1024, 512, {
    depthBuffer: false,
    wrapS: THREE.RepeatWrapping,
    minFilter: THREE.LinearMipmapLinearFilter,
    generateMipmaps: true,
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
 }`,
  });
  const sky = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  sky.frustumCulled = false;
  background.add(sky);
  return {
    texture: backdrop.texture,
    environment: panorama.texture,
    update(
      renderer: import("three").WebGLRenderer,
      camera: import("three").Camera,
      light: import("three").DirectionalLight,
      width: number,
      height: number,
    ) {
      const color = uniforms.sunlightColor.value;
      const power = light.intensity;
      const refresh = !captured || !direction.equals(light.position) ||
        color.r !== light.color.r * power ||
        color.g !== light.color.g * power ||
        color.b !== light.color.b * power;
      nextRotation.extractRotation(camera.matrixWorld);
      // No translation parallax at astronomical distances. Reuse the texture
      // while only the habitat or the camera's distance changes.
      if (
        backdrop.width === width &&
        backdrop.height === height &&
        rotation.equals(nextRotation) &&
        projection.equals(camera.projectionMatrix) &&
        !refresh
      )
        return;
      direction.copy(light.position);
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
    },
  };
}
