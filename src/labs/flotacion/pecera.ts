import * as THREE from 'three'
import { iluminarEstudio, crearMesada } from '../../escena/estudio'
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
const VIDRIO = 0.06

/** Altura en el mundo de una altura sobre el fondo de la pecera (m). */
export const mundoY = (metros: number) => FONDO_Y + metros * ESCALA
export const SUPERFICIE_Y = mundoY(NIVEL)
export const BORDE_Y = mundoY(ALTO_PECERA)

function colorLiquido(c: Pick<Config, 'liquido' | 'sal'>): THREE.Color {
  if (c.liquido !== 'agua') return new THREE.Color(COLOR_LIQUIDO[c.liquido])
  return new THREE.Color(COLOR_LIQUIDO.agua).lerp(new THREE.Color(COLOR_AGUA_SALADA), Math.min(c.sal / SAL_MAX, 1))
}

/** Pecera de vidrio: las caras solo suman reflejos y los cantos llevan el verde del vidrio grueso. */
function crearVidrio(scene: THREE.Scene) {
  const cara = new THREE.MeshPhysicalMaterial({
    color: 0x000000, roughness: 0.02, specularIntensity: 0.18, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
  })
  const canto = new THREE.MeshPhysicalMaterial({ color: 0x5fae94, roughness: 0.1, transparent: true, opacity: 0.38, depthWrite: false })
  const alto = BORDE_Y - FONDO_Y + VIDRIO
  const y = BORDE_Y - alto / 2
  const ancho = (MEDIO_X + VIDRIO) * 2
  // Caras de BoxGeometry: +x, -x, +y, -y, +z, -z.
  const frente = [canto, canto, canto, canto, cara, cara]
  const lado = [cara, cara, canto, canto, canto, canto]
  const paredes: [THREE.Material | THREE.Material[], number, number, number, number, number, number][] = [
    [cara, MEDIO_X * 2 - 0.01, VIDRIO, MEDIO_Z * 2 - 0.01, 0, FONDO_Y - VIDRIO / 2, 0],
    [frente, ancho, alto, VIDRIO, 0, y, MEDIO_Z + VIDRIO / 2],
    [frente, ancho, alto, VIDRIO, 0, y, -MEDIO_Z - VIDRIO / 2],
    [lado, VIDRIO, alto, MEDIO_Z * 2, MEDIO_X + VIDRIO / 2, y, 0],
    [lado, VIDRIO, alto, MEDIO_Z * 2, -MEDIO_X - VIDRIO / 2, y, 0],
  ]
  for (const [materiales, w, h, d, x, py, z] of paredes) {
    const pared = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), materiales)
    pared.position.set(x, py, z)
    pared.renderOrder = 3
    scene.add(pared)
  }
}

/** Estudio, mesada y pecera de vidrio con el líquido. */
export function crearPecera(scene: THREE.Scene, renderer: THREE.WebGLRenderer) {
  iluminarEstudio(scene, renderer)
  crearMesada(scene, { z: 0.3 })
  crearVidrio(scene)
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
