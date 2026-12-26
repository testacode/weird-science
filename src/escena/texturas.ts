import * as THREE from 'three'

export interface Mapas {
  map: THREE.Texture
  normalMap: THREE.Texture
  roughnessMap: THREE.Texture
}

const cargador = new THREE.TextureLoader()

/** Color, relieve y rugosidad de un material de `src/texturas/`. Se repite: la escala la da el UV (`proyectarUV`). */
export function cargarMapas(color: string, normal: string, rugosidad: string): Mapas {
  const abrir = (url: string, espacio: THREE.ColorSpace) => {
    const t = cargador.load(url)
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.colorSpace = espacio
    t.anisotropy = 8
    return t
  }
  return {
    map: abrir(color, THREE.SRGBColorSpace),
    normalMap: abrir(normal, THREE.NoColorSpace),
    roughnessMap: abrir(rugosidad, THREE.NoColorSpace),
  }
}

/**
 * UV proyectado desde los tres ejes, según hacia dónde mira cada triángulo: la textura no se estira en los costados.
 * `escala` es cuántas veces se repite por unidad. La veta (eje U) corre a lo largo de X, o de Z en los costados ±X.
 */
export function proyectarUV(geometria: THREE.BufferGeometry, escala: number): THREE.BufferGeometry {
  const g = geometria.index ? geometria.toNonIndexed() : geometria
  const p = g.attributes.position
  const uv = new Float32Array(p.count * 2)
  const [a, b, c, n] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]
  for (let i = 0; i < p.count; i += 3) {
    a.fromBufferAttribute(p, i)
    b.fromBufferAttribute(p, i + 1)
    c.fromBufferAttribute(p, i + 2)
    n.subVectors(b, a).cross(c.clone().sub(a))
    const [x, y, z] = [Math.abs(n.x), Math.abs(n.y), Math.abs(n.z)]
    ;[a, b, c].forEach((v, k) => {
      const [s, t] = y >= x && y >= z ? [v.x, -v.z] : z >= x ? [v.x, v.y] : [v.z, v.y]
      uv[(i + k) * 2] = s * escala
      uv[(i + k) * 2 + 1] = t * escala
    })
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  return g
}
