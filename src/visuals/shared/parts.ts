import type { BufferGeometry, Matrix4, Material, Object3D } from "three";

// Local X is radial, Y prograde, Z parallel to the axle.
export function batch(
  parent: Object3D,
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
      lateral = 0,
    ) {
      const c = Math.cos(angle), s = Math.sin(angle);
      part.position.set(r * c - lateral * s, r * s + lateral * c, z);
      part.rotation.set(0, 0, angle);
      part.rotateY(tilt);
      if (roll) part.rotateX(roll);
      part.scale.set(x, y, depth);
      part.updateMatrix();
      matrices.push(part.matrix.clone());
      colors.push(color);
    },
    finish() {
      // Three r137 disables culling for instanced draws. Bound the whole
      // group in local space so a camera inside one disk can skip other
      // bays. Each batch needs its own bounds even when the box is shared.
      const shape = geometry.clone();
      shape.computeBoundingBox();
      const bounds = new THREE.Box3(), partBounds = new THREE.Box3();
      if (shape.boundingBox) {
        for (const matrix of matrices)
          bounds.union(partBounds.copy(shape.boundingBox).applyMatrix4(matrix));
      }
      shape.boundingSphere = bounds.getBoundingSphere(new THREE.Sphere());
      const mesh = new THREE.InstancedMesh(shape, material, matrices.length);
      mesh.frustumCulled = true;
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
