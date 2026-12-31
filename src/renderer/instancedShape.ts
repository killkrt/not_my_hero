import * as THREE from 'three';

/**
 * One shape drawn many times, in one draw call: for what stands all over the
 * map in numbers. It makes room for more of them when it needs to.
 */
export class InstancedShape {
  private mesh: THREE.InstancedMesh | null = null;
  private capacity = 0;
  private readonly material: THREE.Material;

  /** With no colour of its own, the shape takes the one set for each instance. */
  constructor(
    private readonly parent: THREE.Object3D,
    private readonly geometry: THREE.BufferGeometry,
    color = 0xffffff,
  ) {
    this.material = new THREE.MeshStandardMaterial({ color, roughness: 1, metalness: 0, flatShading: true });
  }

  /** The mesh, about to draw `count` instances. The caller writes where each of them is, every time. */
  drawn(count: number): THREE.InstancedMesh {
    if (!this.mesh || count > this.capacity) {
      if (this.mesh) {
        this.parent.remove(this.mesh);
        this.mesh.dispose();
      }
      this.capacity = Math.max(16, Math.ceil(count * 1.25));
      this.mesh = new THREE.InstancedMesh(this.geometry, this.material, this.capacity);
      // Instances are spread over the whole map, so the shape's own bounds say nothing useful.
      this.mesh.frustumCulled = false;
      this.parent.add(this.mesh);
    }
    this.mesh.count = count;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    return this.mesh;
  }
}
