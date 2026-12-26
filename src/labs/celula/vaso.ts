// El vaso con la solución y la mesa de luz que lo ilumina desde abajo, como en un microscopio.
import * as THREE from 'three'
import { acero, pintado, vidrioFino } from '../../escena/materiales'
import { aguaViva } from '../../escena/naturaleza'
import { VASO } from './cuerpo'

const LIQUIDO = new THREE.Color(0x3f9dbb)
const SANGRE = new THREE.Color(0xc2202a)

const torneado = (perfil: number[][], material: THREE.Material) => new THREE.Mesh(new THREE.LatheGeometry(perfil.map(([r, y]) => new THREE.Vector2(r, y)), 96), material)

export function crearMesaDeLuz() {
  const grupo = new THREE.Group()
  const alto = VASO.base - 0.06
  const cuerpo = torneado([[0, 0], [2.28, 0], [2.32, 0.04], [2.32, alto - 0.05], [2.28, alto - 0.01], [2.12, alto], [0, alto]], pintado(0x2a3431))
  const aro = new THREE.Mesh(new THREE.TorusGeometry(2.08, 0.022, 12, 120).rotateX(Math.PI / 2), acero())
  aro.position.y = alto
  const difusor = new THREE.Mesh(new THREE.CircleGeometry(2.06, 80).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x5f706c, emissive: 0xbfe0d8, emissiveIntensity: 0.1, roughness: 0.75 }))
  difusor.position.y = alto + 0.004
  grupo.add(cuerpo, aro, difusor)
  return grupo
}

export function crearVaso() {
  const grupo = new THREE.Group()
  const { radio: r, base, tope, liquido } = VASO
  const vidrio = torneado([
    [0, base - 0.05], [r - 0.08, base - 0.05], [r + 0.01, base - 0.01], [r + 0.03, base + 0.08], [r + 0.03, tope - 0.05], [r + 0.09, tope], [r + 0.06, tope + 0.03], [r, tope - 0.02],
    [r, base + 0.1], [r - 0.06, base + 0.03], [0, base + 0.02],
  ], vidrioFino(0.4))
  vidrio.renderOrder = 4
  const agua = new THREE.MeshPhysicalMaterial({ color: LIQUIDO, roughness: 0.1, specularIntensity: 0.3, transparent: true, opacity: 0.16, depthWrite: false })
  const cuerpo = torneado([[r - 0.08, base + 0.03], [r - 0.02, base + 0.1], [r - 0.02, liquido]], agua)
  const espejo = aguaViva({ color: LIQUIDO, opacity: 0.2, olas: 4, marejada: 0.012, side: THREE.DoubleSide })
  // El agua trepa un poco por el vidrio (menisco).
  const superficie = torneado([[0, liquido], [r - 0.12, liquido], [r - 0.05, liquido + 0.015], [r - 0.01, liquido + 0.05]], espejo)
  cuerpo.renderOrder = superficie.renderOrder = 1
  grupo.add(vidrio, cuerpo, superficie)
  return {
    grupo,
    /** `sangre` de 0 a 1: cuánta hemoglobina se escapó al agua. */
    tenir(sangre: number) {
      agua.color.copy(LIQUIDO).lerp(SANGRE, sangre * 0.8)
      agua.opacity = 0.16 + 0.12 * sangre
      espejo.color.copy(agua.color)
    },
  }
}
