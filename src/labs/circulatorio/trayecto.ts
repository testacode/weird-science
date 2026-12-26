import * as THREE from 'three'

/**
 * El corazón es un modelo real cortado por las cuatro cavidades, a unas 28 unidades por metro; los pulmones, el cuerpo y
 * los vasos son esquemáticos. El lado derecho de la persona queda a la izquierda de la pantalla, como si te mirara.
 * El corte cae en z = 0: la mitad de adelante no está.
 */
export const CORAZON = { escala: 28, y: 1.55 }
/** Agujero del tabique: un túnel a lo largo de X. */
export const AGUJERO = new THREE.Vector3(-0.1, 0.72, -0.12)
export const VALVULAS = {
  tricuspide: new THREE.Vector3(-0.69, 1.33, -0.2),
  mitral: new THREE.Vector3(0.62, 1.48, -0.2),
  pulmonar: new THREE.Vector3(0.27, 1.59, 1.2),
  aortica: new THREE.Vector3(0.24, 1.93, 0.72),
}

/** Cada tramo del camino de la sangre, en el orden en que lo recorre. */
export type Zona = 'ad' | 'vd' | 'arteriaPulmonar' | 'pulmon' | 'venaPulmonar' | 'ai' | 'vi' | 'aorta' | 'cuerpo' | 'vena'
const ORDEN: Zona[] = ['ad', 'vd', 'arteriaPulmonar', 'pulmon', 'venaPulmonar', 'ai', 'vi', 'aorta', 'cuerpo', 'vena']

const v = (x: number, y: number, z = 0) => new THREE.Vector3(x, y, z)

/** Lecho de capilares: un zigzag entre dos puntos (el pulmón y el cuerpo se dibujan cada uno como un solo lecho). */
function zigzag(desde: THREE.Vector3, hasta: THREE.Vector3, tramos: number, amplitud: number): THREE.Vector3[] {
  return Array.from({ length: tramos + 1 }, (_, i) => {
    const p = desde.clone().lerp(hasta, i / tramos)
    if (i > 0 && i < tramos) {
      const lado = i % 2 ? 1 : -1
      p.y += lado * amplitud
      p.z += lado * 0.2
    }
    return p
  })
}

const PUNTOS: Record<Zona, THREE.Vector3[]> = {
  // Las venas cavas entran por atrás de la aurícula derecha.
  ad: [v(-0.45, 2.15, -0.95), v(-0.7, 2.1, -0.3), v(-0.72, 1.75, -0.2), VALVULAS.tricuspide],
  vd: [VALVULAS.tricuspide, v(-0.72, 0.8, -0.2), v(-0.56, 0.0, -0.2), v(-0.5, 0.45, -0.02), v(-0.36, 0.75, 0.15)],
  arteriaPulmonar: [v(-0.36, 0.75, 0.15), v(-0.05, 1.2, 0.8), VALVULAS.pulmonar, v(0.2, 2.35, 1.2), v(-0.3, 3.1, 0.95), v(-1.2, 3.75, 0.5), v(-1.9, 4.3, 0.1)],
  pulmon: zigzag(v(-1.9, 4.3, 0.1), v(1.9, 4.3, 0.1), 8, 0.4),
  venaPulmonar: [v(1.9, 4.3, 0.1), v(2.05, 3.5, -0.3), v(1.7, 2.65, -0.55), v(0.95, 2.2, -0.45)],
  ai: [v(0.95, 2.2, -0.45), v(0.66, 2.15, -0.25), v(0.6, 1.85, -0.2), VALVULAS.mitral],
  vi: [VALVULAS.mitral, v(0.5, 0.75, -0.2), v(0.14, -0.1, -0.2), v(0.2, 0.6, -0.05), v(0.3, 1.2, 0.12)],
  aorta: [v(0.3, 1.2, 0.12), VALVULAS.aortica, v(0.3, 2.65, 0.8), v(1.0, 3.2, 0.45), v(2.1, 2.75, 0.2), v(2.8, 1.5, 0), v(2.85, -1.6, 0), v(2.45, -2.9)],
  cuerpo: zigzag(v(2.45, -2.9), v(-2.45, -2.9), 10, 0.4),
  vena: [v(-2.45, -2.9), v(-2.85, -1.6), v(-2.8, 1.0), v(-2.2, 1.95, -0.7), v(-1.2, 2.2, -1.25), v(-0.45, 2.15, -0.95)],
}

export interface Tramo {
  zona: Zona
  curva: THREE.CatmullRomCurve3
  largo: number
  /** Distancia recorrida hasta el principio del tramo. */
  inicio: number
}

let acumulado = 0
const TRAMOS: Tramo[] = ORDEN.map((zona) => {
  const curva = new THREE.CatmullRomCurve3(PUNTOS[zona], false, 'centripetal')
  const tramo = { zona, curva, largo: curva.getLength(), inicio: acumulado }
  acumulado += tramo.largo
  return tramo
})
export const LARGO = acumulado
export const tramo = (z: Zona) => TRAMOS.find((t) => t.zona === z)!

/** Tramo en que está una distancia `s` del recorrido y la posición en él (0 a 1). */
export function ubicar(s: number): { tramo: Tramo; u: number } {
  let t = TRAMOS[TRAMOS.length - 1]
  for (const candidato of TRAMOS) if (s >= candidato.inicio) t = candidato
  return { tramo: t, u: THREE.MathUtils.clamp((s - t.inicio) / t.largo, 0, 1) }
}

export function posicion(s: number, destino = new THREE.Vector3()): THREE.Vector3 {
  const { tramo: t, u } = ubicar(s)
  return t.curva.getPointAt(u, destino)
}
