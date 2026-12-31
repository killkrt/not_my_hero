import * as THREE from 'three';

/**
 * One shape drawn many times, in one draw call: for what stands all over the
 * map in numbers. It makes room for more of them when it needs to.
 */
export class InstancedShape {
  private mesh: THREE.InstancedMesh | null = null;
  private capacity = 0;

  constructor(
    private readonly parent: THREE.Object3D,
    private readonly geometry: THREE.BufferGeometry,
    private readonly material: THREE.Material,
    private readonly options: {
      readonly castShadow?: boolean;
      /** Names of numbers that the material wants for each instance: attributes of one float, see `numbers`. */
      readonly numbers?: readonly string[];
    } = {},
  ) {}

  /**
   * The mesh, about to draw `count` instances. The caller writes where each of them is, every time, and also its
   * colour, which starts out white.
   */
  drawn(count: number): THREE.InstancedMesh {
    if (!this.mesh || count > this.capacity) {
      if (this.mesh) {
        this.parent.remove(this.mesh);
        this.mesh.dispose();
      }
      this.capacity = Math.max(16, Math.ceil(count * 1.25));
      this.mesh = new THREE.InstancedMesh(this.geometry, this.material, this.capacity);
      this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(this.capacity * 3).fill(1), 3);
      for (const name of this.options.numbers ?? []) {
        this.geometry.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(this.capacity), 1));
      }
      // Instances are spread over the whole map, so the shape's own bounds say nothing useful.
      this.mesh.frustumCulled = false;
      this.mesh.castShadow = this.options.castShadow ?? true;
      this.mesh.receiveShadow = true;
      this.parent.add(this.mesh);
    }
    this.mesh.count = count;
    this.mesh.visible = count > 0;
    send(this.mesh.instanceMatrix, count);
    if (this.mesh.instanceColor) send(this.mesh.instanceColor, count);
    for (const name of this.options.numbers ?? []) send(this.numbers(name), count);
    return this.mesh;
  }

  /** One of the numbers asked for in the options, to be written for each instance after `drawn`. */
  numbers(name: string): THREE.InstancedBufferAttribute {
    return this.geometry.getAttribute(name) as THREE.InstancedBufferAttribute;
  }
}

/** Send only what is in use to the graphics card. */
function send(attribute: THREE.InstancedBufferAttribute, count: number): void {
  attribute.clearUpdateRanges();
  attribute.addUpdateRange(0, count * attribute.itemSize);
  attribute.needsUpdate = true;
}
