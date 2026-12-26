// La superficie de cada borde: cordillera con nieve, fondo del mar o llanura cortada por la falla. Es decorativa.
import * as THREE from 'three'
import { roca } from '../../escena/naturaleza'
import { D, FONDO_MAR, TOPE, W, XT } from './geometria'
import type { Borde } from './model'

const suave = THREE.MathUtils.smoothstep

function azar(i: number, j: number) {
  const n = Math.sin(i * 127.1 + j * 311.7) * 43758.5453
  return n - Math.floor(n)
}
function ruido(x: number, z: number) {
  const [i, j] = [Math.floor(x), Math.floor(z)]
  const [u, v] = [suave(x - i, 0, 1), suave(z - j, 0, 1)]
  return THREE.MathUtils.lerp(THREE.MathUtils.lerp(azar(i, j), azar(i + 1, j), u), THREE.MathUtils.lerp(azar(i, j + 1), azar(i + 1, j + 1), u), v)
}
/** Cumbres con filo: ruido doblado sobre sí mismo, en octavas (0 a 1). */
function crestas(x: number, z: number) {
  let suma = 0
  let peso = 0.55
  for (let o = 0; o < 5; o++) {
    suma += peso * (1 - Math.abs(ruido(x, z) * 2 - 1))
    peso *= 0.45
    x = x * 2.07 + 3.1
    z = z * 2.07 + 1.7
  }
  return suma
}

interface Parche {
  x0: number
  x1: number
  base: number
  /** Alto sobre la base en (x, fondo): `fondo` va de 0 en el corte a D atrás. Tiene que dar 0 en el corte. */
  alto: (x: number, fondo: number) => number
  color: (alto: number, pendiente: number, x: number, z: number) => THREE.Color
}

const c = new THREE.Color()
const PASTO = new THREE.Color(0x55613a)
const SECO = new THREE.Color(0x85714f)
const PIEDRA = new THREE.Color(0x5d554e)
const NIEVE = new THREE.Color(0xa9b2bb)
const LECHO = new THREE.Color(0x3a4142)
const SEDIMENTO = new THREE.Color(0x6d6a58)

const mar = (x0: number, x1: number, eje: boolean): Parche => ({
  x0, x1, base: FONDO_MAR,
  // En la dorsal, el fondo se levanta hacia el eje.
  alto: (x, f) => suave(f, 0.05, 0.6) * (0.1 * crestas(x * 2.2, f * 2.2) + (eje ? 0.3 * Math.exp(-((x / 0.9) ** 2)) * crestas(x * 1.7, f * 1.1) : 0)),
  color: (h, _, x, z) => c.copy(LECHO).lerp(SEDIMENTO, (eje ? suave(Math.abs(x), 0.6, 4) : 0.8) * (0.5 + 0.5 * ruido(x * 3, z * 3))).lerp(PIEDRA, suave(h, 0.1, 0.4)),
})

const PARCHES: Record<Borde, Parche[]> = {
  divergente: [mar(-W, W, true)],
  convergente: [
    mar(-W, XT, false),
    {
      x0: -1.7, x1: W, base: TOPE,
      // Baja en la costa y en el corte; la cordillera crece hacia atrás, a los lados del volcán.
      alto: (x, f) => {
        const costa = suave(x, -1.7, 0.2)
        const lomas = 0.09 * suave(f, 0.02, 0.5) * ruido(x * 2.3, f * 2.3)
        return costa * (lomas + 1.75 * suave(f, 0.6, 1.9) * crestas(x * 0.85 + 5, f * 0.85) ** 2.2)
      },
      color: (h, pendiente, x, z) => c.copy(PASTO).lerp(SECO, 0.75 * ruido(x * 1.8, z * 1.8 + 9)).lerp(PIEDRA, Math.max(suave(h, 0.2, 0.45), suave(pendiente, 0.25, 0.5))).lerp(NIEVE, suave(h + 0.18 * ruido(x * 5, z * 5) - 0.35 * pendiente, 0.62, 0.74)),
    },
  ],
  transformante: ([-1, 1] as const).map((s) => ({
    x0: s < 0 ? -W : 0.04, x1: s < 0 ? -0.04 : W, base: 0,
    // Llanura seca con lomadas; contra la falla se hunde un poco. Cada placa trae otro relieve: no encajan.
    alto: (x: number, f: number) => suave(f, 0, 0.35) * (0.26 * suave(Math.abs(x), 0.1, 0.9) * crestas(x * 0.8 + s * 4, f * 0.8 + s * 2) ** 1.6 + 0.03 * ruido(x * 6, f * 6)),
    color: (h: number, _: number, x: number, z: number) => c.copy(SECO).lerp(PASTO, 0.45 * ruido(x * 1.6 + s, z * 1.6)).lerp(PIEDRA, 0.8 * suave(h, 0.1, 0.24)),
  })),
}

/** Una malla por parche. El último anillo de puntos cae a pique hasta la base: tapa el hueco de los costados. */
export function crearRelieve(borde: Borde): THREE.Group {
  const grupo = new THREE.Group()
  for (const { x0, x1, base, alto, color } of PARCHES[borde]) {
    const nx = Math.round((x1 - x0) * 26)
    const nz = 70
    const g = new THREE.PlaneGeometry(1, 1, nx, nz).rotateX(-Math.PI / 2)
    const p = g.attributes.position
    for (let i = 0; i < p.count; i++) {
      const [ix, iz] = [i % (nx + 1), Math.floor(i / (nx + 1))]
      const dentro = (k: number, n: number) => (Math.min(Math.max(k, 1), n - 1) - 1) / (n - 2)
      const x = THREE.MathUtils.lerp(x0, x1, dentro(ix, nx))
      const fondo = D * (1 - dentro(iz, nz))
      const orilla = ix === 0 || iz === 0 || ix === nx || iz === nz
      p.setXYZ(i, x, base + (orilla ? -0.02 : 0.004 + alto(x, fondo)), -fondo)
    }
    g.computeVertexNormals()
    const n = g.attributes.normal
    const colores = new Float32Array(p.count * 3)
    for (let i = 0; i < p.count; i++) color(p.getY(i) - base, 1 - n.getY(i), p.getX(i), p.getZ(i)).toArray(colores, i * 3)
    g.setAttribute('color', new THREE.BufferAttribute(colores, 3))
    grupo.add(new THREE.Mesh(g, roca({ color: 0xffffff, vertexColors: true, grano: 7, relieve: 0.03 })))
  }
  return grupo
}
