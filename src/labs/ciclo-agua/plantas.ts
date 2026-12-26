import * as THREE from 'three'
import { crearBocanadas } from '../../escena/bocanadas'
import { conSombra } from '../../escena/estudio'
import { MEDIO_X, MEDIO_Z, puntoRio, semilla } from './constantes'
import { arbolAncho, mata, pino } from './vegetacion'

const N = 24
const VAPORES = 36
const MATAS = 5200

type Altura = (x: number, z: number) => number

/** Z por donde pasa el río en `x` (para no plantar encima), o `null` si el río no llega a ese x. */
function zDelRio(x: number): number | null {
  const t = (1.9 - x) / 3.1
  return t < 0 || t > 1 ? null : puntoRio(t).z
}

/** Hojas: las dos caras se iluminan igual, con la normal de la copa y no la de cada hoja. */
function verdor(color: number) {
  const material = new THREE.MeshStandardMaterial({ color, vertexColors: true, roughness: 0.75, side: THREE.DoubleSide })
  material.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0'))
  }
  return material
}

/** Pasto que crece con la cobertura, salvo en la playa, el río y la cima. */
function crearPasto(scene: THREE.Scene, altura: Altura) {
  const azar = semilla(17)
  const malla = new THREE.InstancedMesh(mata(), verdor(0x6f8f38), MATAS)
  malla.frustumCulled = false
  malla.receiveShadow = true
  scene.add(malla)
  const color = new THREE.Color()
  const matas = Array.from({ length: MATAS }, (_, i) => {
    malla.setColorAt(i, color.setHSL(0.2 + azar() * 0.07, 0.35 + azar() * 0.25, 0.5 + azar() * 0.35))
    return { x: -1 + azar() * (MEDIO_X + 0.97), z: (azar() * 2 - 1) * (MEDIO_Z - 0.03), giro: azar() * 6.28, tam: 0.6 + azar() * 0.8, umbral: azar() }
  })
  const o = new THREE.Object3D()
  let previo = ''
  return (cobertura: number) => {
    // Rehacerlo solo si cambió la cobertura o el relieve (la altura de la cima lo delata).
    const ahora = `${cobertura.toFixed(2)} ${altura(1.9, 0).toFixed(3)}`
    if (ahora === previo) return
    previo = ahora
    matas.forEach(({ x, z, giro, tam, umbral }, i) => {
      const h = altura(x, z)
      const rio = zDelRio(x)
      const lugar = THREE.MathUtils.smoothstep(x, -1.05, -0.5) * (1 - THREE.MathUtils.smoothstep(h, 1.7, 2.4)) * (rio === null ? 1 : THREE.MathUtils.smoothstep(Math.abs(z - rio), 0.16, 0.34))
      const crece = THREE.MathUtils.smoothstep(cobertura * 1.5 * lugar, umbral * 0.8, umbral * 0.8 + 0.25)
      o.position.set(x, h - 0.005, z)
      o.rotation.y = giro
      o.scale.setScalar(Math.max(tam * crece, 1e-4))
      o.updateMatrix()
      malla.setMatrixAt(i, o.matrix)
    })
    malla.instanceMatrix.needsUpdate = true
  }
}

/** Árboles sobre la tierra (se achican y se talan con la cobertura) y el vapor de la transpiración que sube de sus hojas. */
export function crearPlantas(scene: THREE.Scene, altura: Altura) {
  const azar = semilla(11)
  const lugares: { x: number; z: number; tam: number }[] = []
  while (lugares.length < N) {
    const x = -0.5 + azar() * 4.2
    const z = (azar() - 0.5) * 2.9
    const rio = zDelRio(x)
    if (rio !== null && Math.abs(z - rio) < 0.4) continue
    lugares.push({ x, z, tam: 0.8 + azar() * 0.5 })
  }

  // Dos especies, intercaladas: hoja ancha y pinos.
  const corteza = new THREE.MeshStandardMaterial({ color: 0x4c3a2a, roughness: 0.95 })
  const verde = new THREE.Color()
  const especies = [arbolAncho(), pino()].map(({ copa, tronco }, e) => {
    const troncos = new THREE.InstancedMesh(tronco, corteza, N / 2)
    const copas = new THREE.InstancedMesh(copa, verdor(0xffffff), N / 2)
    for (let i = 0; i < N / 2; i++) copas.setColorAt(i, e ? verde.setHSL(0.3 + azar() * 0.06, 0.32, 0.17 + azar() * 0.07) : verde.setHSL(0.23 + azar() * 0.06, 0.45, 0.22 + azar() * 0.1))
    for (const malla of [troncos, copas]) {
      malla.frustumCulled = false
      scene.add(conSombra(malla))
    }
    return { troncos, copas }
  })
  const giros = lugares.map(() => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), azar() * 6.28))
  const pasto = crearPasto(scene, altura)
  const vapor = crearBocanadas(scene, VAPORES)

  const crecimiento = new Array<number>(N).fill(0)
  let iniciado = false
  const fase = Array.from({ length: VAPORES }, (_, i) => i / VAPORES)
  const m4 = new THREE.Matrix4()
  const p = new THREE.Vector3()
  const s = new THREE.Vector3()
  const ancla = new THREE.Vector3(2.6, 2, 0)

  return {
    /** Dónde anclar la pastilla "Plantas": la copa de una planta viva. */
    ancla,
    escala: vapor.escala,
    /** `cobertura` y `sol` de 0 a 1, `trans` en mm/h. `dtCrece` (siempre corre) y `dt` (se frena en pausa) en segundos. */
    actualizar(cobertura: number, trans: number, sol: number, dtCrece: number, dt: number, t: number, camara: THREE.Camera) {
      const visibles = Math.round(cobertura * N)
      const vivas: number[] = []
      let crecidas = 0
      lugares.forEach((l, i) => {
        const h = altura(l.x, l.z)
        // En la cima de la montaña no crece nada.
        const meta = i < visibles ? 1 - THREE.MathUtils.smoothstep(h, 2.1, 2.6) : 0
        crecimiento[i] = iniciado ? crecimiento[i] + (meta - crecimiento[i]) * (1 - Math.exp(-dtCrece * 3)) : meta
        const g = crecimiento[i]
        crecidas += g
        const tronco = 0.2 + 0.8 * g
        const { troncos, copas } = especies[i % 2]
        const cual = i >> 1
        const q = giros[i]
        troncos.setMatrixAt(cual, m4.compose(p.set(l.x, h + 0.15 * tronco * l.tam, l.z), q, s.set(l.tam, tronco * l.tam, l.tam)))
        const tamCopa = Math.max(l.tam * g, 1e-3)
        copas.setMatrixAt(cual, m4.compose(p.set(l.x, h + 0.3 * tronco * l.tam + 0.2 * tamCopa, l.z), q, s.set(tamCopa, tamCopa * 1.15, tamCopa)))
        if (g > 0.5) vivas.push(i)
      })
      for (const { troncos, copas } of especies) troncos.instanceMatrix.needsUpdate = copas.instanceMatrix.needsUpdate = true
      pasto(crecidas / N)
      iniciado = true

      if (vivas.length) {
        const l = lugares[vivas[vivas.length - 1]]
        ancla.set(l.x, altura(l.x, l.z) + 0.85 * l.tam, l.z)
      }
      const luz = 0.3 + 0.7 * sol
      const n = vivas.length ? Math.round(VAPORES * Math.min(1, trans / 0.5)) : 0
      for (let i = 0; i < VAPORES; i++) {
        fase[i] = (fase[i] + dt * 0.25) % 1
        if (i >= n) {
          vapor.poner(i, 0, 0, 0, 0, 0, 0, 0, 0)
          continue
        }
        const l = lugares[vivas[i % vivas.length]]
        const y = altura(l.x, l.z) + 0.55 * l.tam + fase[i]
        vapor.poner(i, l.x + 0.08 * Math.sin(t * 1.3 + i), y, l.z + 0.08 * Math.cos(t + i), 0.2 + 0.45 * fase[i], 0.8 * luz, 0.84 * luz, 0.88 * luz, 0.08 * Math.sin(Math.PI * fase[i]))
      }
      vapor.volcar(camara)
    },
  }
}
