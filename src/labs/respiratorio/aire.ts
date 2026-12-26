import * as THREE from 'three'
import { AIRE_HEX, CIELO_HEX, MAGENTA_HEX } from './constantes'
import { FICO2 } from './model'
import { GEO, RAMAS } from './pulmones'

const PARTICULAS = 190
const RADIOS = { aire: 0.028, o2: 0.045, co2: 0.055 }
type Gas = keyof typeof RADIOS
const COLORES: Record<Gas, THREE.Color> = {
  aire: new THREE.Color(AIRE_HEX),
  o2: new THREE.Color(CIELO_HEX).multiplyScalar(1.5),
  co2: new THREE.Color(MAGENTA_HEX).multiplyScalar(1.5),
}

/** Fracción de cada gas del aire (0 a 1); el resto es nitrógeno. */
export interface Mezcla {
  o2: number
  co2: number
}
/** El aire que entra: 21 % de O₂ y casi nada de CO₂. */
export const MEZCLA_ENTRADA: Mezcla = { o2: 0.2093, co2: FICO2 }

/** Qué gas es una molécula nueva de una mezcla: el nitrógeno y el resto van en gris. */
function sortear(m: Mezcla): Gas {
  const r = Math.random()
  return r < m.co2 ? 'co2' : r < m.co2 + m.o2 ? 'o2' : 'aire'
}

interface Particula {
  u: number
  /** Camino que sigue (por un bronquio hasta la punta de una rama). */
  camino: number
  gas: Gas
  desvio: THREE.Vector3
}

/** Tope de la tráquea, carina y los puntos de una rama, en la maqueta en reposo. */
const CAMINOS = [...RAMAS['-1'], ...RAMAS['1']].map((rama) => [new THREE.Vector3(-0.05, GEO.traqueaTope, 0.55), new THREE.Vector3(-0.05, 5.2, 0.42), ...rama])
/** Largo acumulado de cada camino en sus puntos. */
const LARGOS = CAMINOS.map((pts) => {
  const acum = [0]
  for (let i = 1; i < pts.length; i++) acum.push(acum[i - 1] + pts[i].distanceTo(pts[i - 1]))
  return acum
})

/**
 * Moléculas de aire que van y vienen por la tráquea y los bronquios. Cada una tiene su gas (O₂ cielo, CO₂ magenta,
 * el resto gris) sorteado con la composición real del aire que entra o que sale: así se ve que se inhala sobre todo
 * nitrógeno y que lo que más aumenta al exhalar es el CO₂. `mover` lleva un punto en reposo al pulmón inflado.
 */
export function crearAire(scene: THREE.Scene, mover: (p: THREE.Vector3) => THREE.Vector3) {
  const malla = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 8), new THREE.MeshBasicMaterial({ toneMapped: false, transparent: true }), PARTICULAS)
  malla.frustumCulled = false
  malla.renderOrder = 1
  scene.add(malla)
  const lista: Particula[] = Array.from({ length: PARTICULAS }, (_, i) => ({
    u: i / PARTICULAS,
    // Salteados, para que las vecinas no vayan juntas por la misma rama.
    camino: (i * 7) % CAMINOS.length,
    gas: sortear(MEZCLA_ENTRADA),
    desvio: new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(0.16),
  }))
  const pos = new THREE.Vector3()
  const m = new THREE.Matrix4()
  const giro = new THREE.Quaternion()
  const escala = new THREE.Vector3()

  return {
    /**
     * `dv`: cambio del volumen del pulmón en este cuadro (positivo al inspirar), `alcance`: cuánto del camino recorre
     * una molécula por inspiración. `salida`: composición del aire que sale; `null` si no hay aire (aguantando).
     */
    actualizar(dv: number, alcance: number, salida: Mezcla | null) {
      lista.forEach((p, i) => {
        p.u += dv * alcance
        if (p.u > 1) {
          p.u -= 1
          p.gas = sortear(MEZCLA_ENTRADA)
        } else if (p.u < 0) {
          p.u += 1
          p.gas = sortear(salida ?? MEZCLA_ENTRADA)
        }
        const pts = CAMINOS[p.camino]
        const acum = LARGOS[p.camino]
        const s = p.u * acum[acum.length - 1]
        let k = 1
        while (k < acum.length - 1 && acum[k] < s) k++
        const f = (s - acum[k - 1]) / (acum[k] - acum[k - 1])
        pos.lerpVectors(pts[k - 1], pts[k], THREE.MathUtils.clamp(f, 0, 1))
        // Más desvío al final de la rama, donde el aire se reparte entre los alvéolos.
        pos.addScaledVector(p.desvio, 1 + 3.5 * THREE.MathUtils.smoothstep(p.u, 0.6, 1))
        malla.setMatrixAt(i, m.compose(mover(pos), giro, escala.setScalar(RADIOS[p.gas])))
        malla.setColorAt(i, COLORES[p.gas])
      })
      malla.instanceMatrix.needsUpdate = true
      if (malla.instanceColor) malla.instanceColor.needsUpdate = true
    },
  }
}
