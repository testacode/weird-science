import * as THREE from 'three'
import { iluminarEstudio, crearMesada } from '../../escena/estudio'
import { cajaDeVidrio } from '../../escena/materiales'
import { crearAgua, type Golpe } from './agua'
import { COLOR_AGUA_SALADA, COLOR_LIQUIDO } from './constantes'
import { ALTO_PECERA, NIVEL, PLANETAS, SAL_MAX, type Config } from './model'

/** Unidades del mundo por metro: 1 unidad = 10 cm. */
export const ESCALA = 10
/** Altura del fondo interior de la pecera sobre la mesada. */
export const FONDO_Y = 0.08
/** Medio ancho y medio fondo del interior. */
export const MEDIO_X = 1.7
export const MEDIO_Z = 1.1

/** Altura en el mundo de una altura sobre el fondo de la pecera (m). */
export const mundoY = (metros: number) => FONDO_Y + metros * ESCALA
export const SUPERFICIE_Y = mundoY(NIVEL)
export const BORDE_Y = mundoY(ALTO_PECERA)

function colorLiquido(c: Pick<Config, 'liquido' | 'sal'>): THREE.Color {
  if (c.liquido !== 'agua') return new THREE.Color(COLOR_LIQUIDO[c.liquido])
  return new THREE.Color(COLOR_LIQUIDO.agua).lerp(new THREE.Color(COLOR_AGUA_SALADA), Math.min(c.sal / SAL_MAX, 1))
}

/** Estudio, mesada y pecera de vidrio con el líquido. */
export function crearPecera(scene: THREE.Scene, renderer: THREE.WebGLRenderer) {
  iluminarEstudio(scene, renderer)
  crearMesada(scene, { z: 0.3 })
  scene.add(cajaDeVidrio(MEDIO_X, MEDIO_Z, FONDO_Y, BORDE_Y))
  // Un pelo de aire contra el vidrio para que las caras no se pisen.
  const agua = crearAgua(scene, MEDIO_X - 0.004, MEDIO_Z - 0.004, FONDO_Y + 0.002, SUPERFICIE_Y)

  const objetivo = colorLiquido({ liquido: 'agua', sal: 0 })
  const actual = objetivo.clone()
  return {
    /** Color actual del líquido (pasa suave al nuevo). */
    color: actual,
    /** `dt`: segundos reales (color). `dtModelo`: segundos de la simulación (ondas: se frenan con la pausa). */
    actualizar(c: Config, dt: number, dtModelo: number, golpe: Golpe) {
      objetivo.copy(colorLiquido(c))
      actual.lerp(objetivo, 1 - Math.exp(-dt * 6))
      agua.pintar(actual)
      agua.actualizar(dtModelo, PLANETAS[c.planeta].g, golpe)
    },
  }
}
