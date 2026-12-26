// Recorrido de la comida por los órganos reales: un camino por segmento, en el mismo orden que SEGMENTOS.
import * as THREE from 'three'
import recorridos from './recorridos.json'

export const v = (x: number, y: number, z = 0) => new THREE.Vector3(x, y, z)

/** Unidades por metro del modelo, y dónde cae su origen: la maqueta va de y ≈ -4,4 (recto) a 5,4 (boca). */
const ESCALA = 15
export const UBICAR = new THREE.Matrix4().makeScale(ESCALA, ESCALA, ESCALA).setPosition(-0.08, -3.75, 0)
const delModelo = ([x, y, z]: number[]) => v(x, y, z).applyMatrix4(UBICAR)

export interface Tramo {
  curva: THREE.CatmullRomCurve3
  /** Cuánto se abren las partículas alrededor del camino. */
  radio: number
  /** Punto donde se ancla la etiqueta HTML. */
  ancla: THREE.Vector3
}

/** Cada camino empieza donde termina el anterior. */
function camino(puntos: number[][], previo?: number[][]) {
  const curva = new THREE.CatmullRomCurve3([...(previo ? [previo[previo.length - 1]] : []), ...puntos].map(delModelo), false, 'centripetal')
  // El intestino delgado tiene muchas vueltas: con las divisiones de fábrica la comida iría a los saltos.
  curva.arcLengthDivisions = 1500
  return curva
}

/** Por encima de la lengua y hacia la garganta. */
const boca = [[-0.002, 0.573, 0.125], [-0.002, 0.581, 0.085], [-0.002, 0.576, 0.05], [-0.002, 0.545, 0.028], recorridos.esofago[0]]
export const TRAMOS: Tramo[] = [
  { curva: camino(boca), radio: 0.12, ancla: v(-1.15, 5.2, 0.5) },
  { curva: camino(recorridos.esofago), radio: 0.08, ancla: v(-0.9, 3.35) },
  { curva: camino(recorridos.estomago, recorridos.esofago), radio: 0.5, ancla: v(1.45, 2.95, 0.6) },
  { curva: camino(recorridos.delgado, recorridos.estomago), radio: 0.1, ancla: v(0.4, -1.8, 1.7) },
  { curva: camino(recorridos.grueso, recorridos.delgado), radio: 0.2, ancla: v(2.55, -1.2, 0.4) },
]

export const HIGADO = v(-0.95, 2.0, 0.2)
/** Salida de la vesícula y desembocadura de los conductos en el duodeno. */
export const VESICULA = delModelo([-0.036, 0.372, 0.075])
export const PAPILA = delModelo([-0.034, 0.311, 0.024])
export const PANCREAS = delModelo([-0.016, 0.322, 0.026])

/** Punto sobre todo el tubo para una posición global 0..1 (cada tramo ocupa 1/5). */
export function puntoEnTubo(posicion: number, destino = new THREE.Vector3()): THREE.Vector3 {
  const escalada = Math.min(Math.max(posicion, 0), 0.9999) * TRAMOS.length
  const indice = Math.floor(escalada)
  return TRAMOS[indice].curva.getPointAt(escalada - indice, destino)
}

export function radioEnTubo(posicion: number): number {
  const indice = Math.min(Math.floor(Math.max(posicion, 0) * TRAMOS.length), TRAMOS.length - 1)
  return TRAMOS[indice].radio
}
