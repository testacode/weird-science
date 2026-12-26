// Cuerpo de un líquido adentro de un recipiente: sigue el perfil de la región entre dos alturas.
import * as THREE from 'three'
import { ALTA } from '../../ui/calidad'
import type { Region } from './regiones'

const ANILLOS = 22
const LADOS = 56

export interface Cuerpo {
  color: THREE.Color
  /** Llena la región desde la fracción `desde` hasta `hasta` de su altura (0 a 1). */
  llenar: (desde: number, hasta: number) => void
  ocultar: () => void
}

export function crearCuerpo(scene: THREE.Scene, region: Region): Cuerpo {
  // Filas de vértices: centro y borde de abajo, el costado, borde y centro de arriba.
  const filas = ANILLOS + 5
  const pos = new Float32Array(filas * (LADOS + 1) * 3)
  const nor = new Float32Array(pos.length)
  const indices: number[] = []
  for (let f = 0; f < filas - 1; f++) {
    for (let k = 0; k < LADOS; k++) {
      const a = f * (LADOS + 1) + k
      indices.push(a, a + LADOS + 1, a + 1, a + 1, a + LADOS + 1, a + LADOS + 2)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3))
  g.setIndex(indices)
  // Espesor casi nulo: con el real, los granos del fondo se verían corridos de lugar.
  const material = new THREE.MeshPhysicalMaterial(
    ALTA
      ? { transmission: 0.9, roughness: 0.02, ior: 1.33, thickness: 0.02, attenuationDistance: 0.035, specularIntensity: 0.25 }
      : { transparent: true, opacity: 0.3, roughness: 0.05, depthWrite: false },
  )
  const malla = new THREE.Mesh(g, material)
  malla.position.set(region.x, 0, region.z)
  malla.renderOrder = 1
  malla.frustumCulled = false
  malla.visible = false
  scene.add(malla)

  function fila(f: number, r: number, y: number, nr: number, ny: number) {
    for (let k = 0; k <= LADOS; k++) {
      const a = (k / LADOS) * Math.PI * 2
      const i = (f * (LADOS + 1) + k) * 3
      pos[i] = Math.cos(a) * r
      pos[i + 1] = y
      pos[i + 2] = Math.sin(a) * r
      nor[i] = Math.cos(a) * nr
      nor[i + 1] = ny
      nor[i + 2] = Math.sin(a) * nr
    }
  }

  let previo = [NaN, NaN]
  return {
    color: ALTA ? material.attenuationColor : material.color,
    llenar(desde, hasta) {
      malla.visible = (hasta - desde) * region.alto > 0.02
      if (!malla.visible || (Math.abs(desde - previo[0]) < 1e-4 && Math.abs(hasta - previo[1]) < 1e-4)) return
      previo = [desde, hasta]
      const en = (t: number) => {
        const h = desde + (hasta - desde) * t
        return { y: region.y0 + h * region.alto, r: region.radio(h) }
      }
      const [abajo, arriba] = [en(0), en(1)]
      fila(0, 0, abajo.y, 0, -1)
      fila(1, abajo.r, abajo.y, 0, -1)
      for (let i = 0; i <= ANILLOS; i++) {
        const { y, r } = en(i / ANILLOS)
        const [p, q] = [en(Math.max(i - 1, 0) / ANILLOS), en(Math.min(i + 1, ANILLOS) / ANILLOS)]
        const l = Math.hypot(q.r - p.r, q.y - p.y) || 1
        fila(2 + i, r, y, (q.y - p.y) / l, -(q.r - p.r) / l)
      }
      fila(ANILLOS + 3, arriba.r, arriba.y, 0, 1)
      fila(ANILLOS + 4, 0, arriba.y, 0, 1)
      g.attributes.position.needsUpdate = g.attributes.normal.needsUpdate = true
    },
    ocultar: () => (malla.visible = false),
  }
}
