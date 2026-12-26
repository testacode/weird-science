// Formas de las plantas de la maqueta: un árbol de hoja ancha, un pino y una mata de pasto.
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { semilla } from './constantes'

const ARRIBA = new THREE.Vector3(0, 1, 0)

/** Hojas sueltas: cada una es un rombo doblado, con la normal hacia afuera de la copa (así la luz la modela como un volumen). */
function follaje(n: number, tam: number, azar: () => number, lugar: (afuera: THREE.Vector3) => THREE.Vector3) {
  const [pos, nor, col]: number[][] = [[], [], []]
  const giro = new THREE.Quaternion()
  const [afuera, v] = [new THREE.Vector3(), new THREE.Vector3()]
  const eje = () => new THREE.Vector3(azar() - 0.5, azar() - 0.5, azar() - 0.5).normalize()
  for (let i = 0; i < n; i++) {
    const p = lugar(afuera)
    giro.setFromAxisAngle(eje(), azar() * 6.28)
    const t = tam * (0.7 + azar() * 0.6)
    const tono = 0.65 + azar() * 0.6
    for (const [x, y, z] of [[0, -1, 0], [0.5, 0, 0.18], [0, 1, 0], [0, -1, 0], [0, 1, 0], [-0.5, 0, 0.18]]) {
      v.set(x * t, y * t, z * t).applyQuaternion(giro).add(p)
      pos.push(v.x, v.y, v.z)
      nor.push(afuera.x, afuera.y, afuera.z)
      col.push(tono, tono, tono * (0.7 + 0.3 * azar()))
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  return g
}

/** Rama recta y afinada de `a` a `b`. */
function rama(a: THREE.Vector3, b: THREE.Vector3, r0: number, r1: number) {
  const d = b.clone().sub(a)
  const g = new THREE.CylinderGeometry(r1, r0, d.length(), 7).translate(0, d.length() / 2, 0)
  return g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(ARRIBA, d.normalize())).translate(a.x, a.y, a.z)
}
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)

/** Medidas con el pie en el origen; la copa, centrada en su altura para que crezca y se achique en el lugar. */
export function arbolAncho() {
  const azar = semilla(23)
  const bolas = [[0, 0.02, 0, 0.23], [0.15, -0.05, 0.06, 0.17], [-0.14, -0.03, -0.07, 0.18], [0.03, 0.14, -0.05, 0.17], [-0.05, -0.02, 0.15, 0.16], [0.06, 0.03, -0.16, 0.15]]
  const copa = follaje(1100, 0.03, azar, (afuera) => {
    const [x, y, z, r] = bolas[Math.floor(azar() * bolas.length)]
    afuera.set(azar() - 0.5, azar() - 0.5, azar() - 0.5).normalize()
    return v(x, y, z).addScaledVector(afuera, r * (0.75 + 0.3 * azar()))
  })
  const tronco = mergeGeometries([rama(v(0, -0.17, 0), v(0.01, 0.1, 0), 0.035, 0.022), rama(v(0.01, 0.06, 0), v(0.12, 0.24, 0.05), 0.017, 0.008), rama(v(0, 0.08, 0), v(-0.11, 0.26, -0.05), 0.017, 0.008), rama(v(0.01, 0.1, 0), v(0.02, 0.3, -0.03), 0.02, 0.008)])
  return { copa, tronco }
}

export function pino() {
  const azar = semilla(31)
  const copa = follaje(1000, 0.026, azar, (afuera) => {
    // Pisos de ramas: el radio cae hacia arriba, con dientes.
    const h = azar() ** 1.3
    const piso = 1 - ((h * 7) % 1)
    const r = 0.23 * (1 - h) * (0.55 + 0.45 * piso)
    const a = azar() * 6.28
    afuera.set(Math.cos(a), 0.35, Math.sin(a)).normalize()
    return v(Math.cos(a) * r * (0.6 + 0.4 * azar()), -0.2 + 0.72 * h, Math.sin(a) * r * (0.6 + 0.4 * azar()))
  })
  return { copa, tronco: rama(v(0, -0.17, 0), v(0, 0.42, 0), 0.028, 0.008) }
}

/** Mata de pasto: hojas finas que se abren, con la punta más clara. */
export function mata() {
  const azar = semilla(41)
  const [pos, col]: number[][] = [[], []]
  for (let i = 0; i < 9; i++) {
    const a = azar() * 6.28
    const [dx, dz] = [Math.cos(a), Math.sin(a)]
    const [x, z] = [(azar() - 0.5) * 0.07, (azar() - 0.5) * 0.07]
    const alto = 0.05 + azar() * 0.05
    const abre = 0.015 + azar() * 0.03
    pos.push(x - dz * 0.004, 0, z + dx * 0.004, x + dz * 0.004, 0, z - dx * 0.004, x + dx * abre, alto, z + dz * abre)
    col.push(0.45, 0.45, 0.4, 0.45, 0.45, 0.4, 1.2, 1.2, 0.85)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  return g
}
