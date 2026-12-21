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
      roll = 0,
    ) {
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
