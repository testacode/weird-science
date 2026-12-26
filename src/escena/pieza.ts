import * as THREE from 'three'

/** Malla ya ubicada, para armar instrumental de muchas partes. */
export function pieza(geometria: THREE.BufferGeometry, material: THREE.Material | THREE.Material[], x = 0, y = 0, z = 0) {
  const malla = new THREE.Mesh(geometria, material)
  malla.position.set(x, y, z)
  return malla
}
