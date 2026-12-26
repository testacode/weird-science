// Partículas con tamaño y color propios. Una `Nube` simula su pool a mano:
// el dueño de cada tipo de partícula decide cómo se mueve en `mover`.
import * as THREE from 'three'
import { crearBocanadas } from '../../escena/bocanadas'

export interface Particula {
  x: number; y: number; z: number
  vx: number; vy: number
  edad: number; vida: number
  tam: number
  r: number; g: number; b: number; a: number
  /** Qué clase de partícula es (lo interpreta el dueño). */
  tipo: number
  /** Parámetros libres del tipo (posición a lo largo de un camino, lado, etc.). */
  u: number; v: number
}

const nueva = (): Particula => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, edad: 0, vida: 0, tam: 0, r: 1, g: 1, b: 1, a: 1, tipo: 0, u: 0, v: 0 })

/** `aditiva`: suma luz (brasas, lava, magma; el bloom las hace brillar). Sin ella, mezcla normal (humo y ceniza). */
export function crearNube(scene: THREE.Scene, max: number, aditiva: boolean) {
  const pool = Array.from({ length: max }, nueva)
  const puntos = crearBocanadas(scene, max, aditiva)
  let cursor = 0

  return {
    /** Una partícula nueva (o `null` si el pool está lleno). Los campos que no se pasan quedan en blanco. */
    emitir(datos: Partial<Particula>): Particula | null {
      for (let k = 0; k < max; k++) {
        const p = pool[(cursor + k) % max]
        if (p.edad < p.vida) continue
        cursor = (cursor + k + 1) % max
        Object.assign(p, nueva(), datos)
        return p
      }
      return null
    },
    /** Avanza todas las vivas con `mover` y vuelca el resultado a la GPU. */
    paso(dt: number, camara: THREE.Camera, mover: (p: Particula, dt: number) => void) {
      pool.forEach((p, i) => {
        if (p.edad < p.vida) {
          p.edad += dt
          if (p.edad < p.vida) mover(p, dt)
        }
        const viva = p.edad < p.vida
        puntos.poner(i, p.x, p.y, p.z, viva ? p.tam : 0, p.r, p.g, p.b, viva ? p.a : 0)
      })
      puntos.volcar(camara)
    },
    escala: puntos.escala,
    limpiar() {
      pool.forEach((p) => (p.edad = p.vida))
    },
  }
}
export type Nube = ReturnType<typeof crearNube>

/** Rampa 0 → 1 entre a y b. */
export const rampa = (v: number, a: number, b: number) => THREE.MathUtils.smoothstep(v, a, b)
