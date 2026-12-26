// Geometrías de los objetos, de tamaño 1 × 1 × 1 y centradas en el origen.
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { ImprovedNoise } from 'three/addons/math/ImprovedNoise.js'
import { mergeVertices, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js'
import { proyectarUV } from '../../escena/texturas'

export const bloque = (radio: number) => new RoundedBoxGeometry(1, 1, 1, 5, radio)

/** Canto rodado: esfera con ruido en varias escalas, llevada a alto 1 para que apoye en el fondo. */
export function piedra() {
  const cruda = new THREE.IcosahedronGeometry(0.5, 28)
  cruda.deleteAttribute('normal')
  cruda.deleteAttribute('uv')
  const g = mergeVertices(cruda)
  const p = g.attributes.position
  const ruido = new ImprovedNoise()
  const v = new THREE.Vector3()
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i)
    let d = 0
    for (const [frecuencia, fuerza] of [[2.6, 0.2], [6, 0.06], [15, 0.018]]) d += fuerza * ruido.noise(v.x * frecuencia + 7, v.y * frecuencia + 3, v.z * frecuencia)
    v.multiplyScalar(1 + d)
    p.setXYZ(i, v.x, v.y, v.z)
  }
  g.computeBoundingBox()
  const { min, max } = g.boundingBox!
  g.translate(0, -(min.y + max.y) / 2, 0).scale(1, 1 / (max.y - min.y), 1)
  g.computeVertexNormals()
  return proyectarUV(g, 0.8)
}

/** Huevo: esfera con la punta de arriba más angosta. */
export function huevo() {
  const g = new THREE.SphereGeometry(0.5, 96, 64)
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    const k = 1 - 0.16 * p.getY(i)
    p.setXYZ(i, p.getX(i) * k, p.getY(i), p.getZ(i) * k)
  }
  g.computeVertexNormals()
  return g
}

/** Cilindro macizo torneado, con el filo matado. */
export function cilindro() {
  const b = 0.025
  const perfil = [[0, -0.5], [0.5 - b, -0.5], [0.5, -0.5 + b], [0.5, 0.5 - b], [0.5 - b, 0.5], [0, 0.5]]
  return toCreasedNormals(new THREE.LatheGeometry(perfil.map(([x, y]) => new THREE.Vector2(x, y)), 128), 0.3)
}

/** Tapita de botella: costado estriado y canto de arriba redondeado. */
export function tapita() {
  const [estrias, bisel] = [48, 0.07]
  const contorno = Array.from({ length: estrias * 8 }, (_, i) => {
    const a = (i / (estrias * 8)) * Math.PI * 2
    const r = 0.5 - bisel - 0.012 + 0.012 * Math.cos(a * estrias)
    return new THREE.Vector2(Math.cos(a) * r, Math.sin(a) * r)
  })
  // El bisel agranda el contorno y suma alto: se descuenta de los dos lados.
  const g = new THREE.ExtrudeGeometry(new THREE.Shape(contorno), { depth: 1 - bisel * 2, bevelSize: bisel, bevelThickness: bisel, bevelSegments: 5 })
  return toCreasedNormals(g.translate(0, 0, -0.5 + bisel).rotateX(-Math.PI / 2), 0.7)
}

// --- Barquito ---
/** Alto del piso del casco por dentro y cuánto se achica la planta por dentro (espesor de la chapa). */
const PISO = -0.44
const DENTRO = 0.92
/** Cuánto se cierra el casco hacia la quilla: 1 en la borda. */
export const cierre = (y: number) => 0.74 + 0.26 * Math.sin((Math.PI / 2) * Math.min((y + 0.5) / 0.75, 1))

/** Planta del casco (proa hacia +x), cerrada y sin repetir el primer punto. */
const PLANTA = (() => {
  const s = new THREE.Shape()
  s.moveTo(-0.5, -0.36)
  s.bezierCurveTo(-0.3, -0.52, 0.12, -0.56, 0.5, 0)
  s.bezierCurveTo(0.12, 0.56, -0.3, 0.52, -0.5, 0.36)
  s.closePath()
  return s.getPoints(40).slice(0, -1)
})()

/** Casco hueco de una sola pieza: sube por fuera, dobla en la borda y baja por dentro hasta el piso. */
export function casco() {
  const anillos: [number, number][] = [[-0.5, 0]]
  for (let i = 0; i <= 12; i++) anillos.push([-0.5 + i / 12, cierre(-0.5 + i / 12)])
  for (let i = 12; i >= 0; i--) {
    const y = PISO + ((0.5 - PISO) * i) / 12
    anillos.push([y, cierre(y) * DENTRO])
  }
  anillos.push([PISO, 0])
  const n = PLANTA.length
  const pos = anillos.flatMap(([y, r]) => PLANTA.flatMap((p) => [p.x * r, y, p.y * r]))
  const indices: number[] = []
  for (let a = 0; a < anillos.length - 1; a++) {
    for (let i = 0; i < n; i++) {
      const [p, q] = [a * n + i, a * n + ((i + 1) % n)]
      indices.push(p, p + n, q, q, p + n, q + n)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setIndex(indices)
  return toCreasedNormals(g, 0.6)
}

/** Superficie horizontal que tapa el interior del casco, a la altura de la borda y mirando hacia arriba. */
export const bocaDelCasco = () => new THREE.ShapeGeometry(new THREE.Shape(PLANTA.map((p) => new THREE.Vector2(p.x * DENTRO, -p.y * DENTRO)))).rotateX(-Math.PI / 2)

/** Altura (−0,5 a 0,5) del líquido de adentro según la fracción llena. */
export const nivelDentro = (lleno: number) => PISO + (0.5 - PISO) * lleno
