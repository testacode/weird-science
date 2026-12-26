import * as THREE from 'three'
import { conSombra, crearMesada } from '../../escena/estudio'
import { cajaDeVidrio, laton, pintado, vidrioFino } from '../../escena/materiales'
import { ALTA } from '../../ui/calidad'
import { ALTO, COLOR, MEDIO_X, MEDIO_Z } from './constantes'

const X_LAMPARA = 0.25
const Y_FOCO = 5.5

/** Mesada, terrario de vidrio cerrado con su tapa, lámpara-Sol y luces de acento. */
export function crearTerrario(scene: THREE.Scene) {
  const mesada = new THREE.Group()
  mesada.position.y = -0.12
  crearMesada(mesada, { ancho: 12.5, fondo: 5, x: 0.4, z: 0.1 })
  const base = conSombra(new THREE.Mesh(new THREE.BoxGeometry(MEDIO_X * 2 + 0.3, 0.12, MEDIO_Z * 2 + 0.3), pintado(0x1a2523)))
  base.position.y = -0.06
  const caja = cajaDeVidrio(MEDIO_X + 0.03, MEDIO_Z + 0.03, 0, ALTO)
  // Tapa: el terrario está cerrado.
  const canto = new THREE.MeshPhysicalMaterial({ color: 0x5fae94, roughness: 0.1, transparent: true, opacity: 0.4, depthWrite: false })
  const cara = vidrioFino(0.12)
  const tapa = new THREE.Mesh(new THREE.BoxGeometry(MEDIO_X * 2 + 0.3, 0.08, MEDIO_Z * 2 + 0.3), [canto, canto, cara, cara, canto, canto])
  tapa.position.y = ALTO + 0.04
  tapa.renderOrder = 4
  scene.add(mesada, base, caja, tapa)

  // Lámpara-Sol: columna, brazo, pantalla, foco y haz de luz.
  const metal = laton()
  const poste = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 5.9, 12), metal)
  poste.position.set(4.9, 2.95, -0.6)
  const largoBrazo = 4.9 - X_LAMPARA
  const brazo = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, largoBrazo, 12), metal)
  brazo.rotation.z = Math.PI / 2
  brazo.position.set(X_LAMPARA + largoBrazo / 2, 5.9, -0.6)
  const pantalla = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.55, 0.3, 32, 1, true), pintado(0x1c2a28, { side: THREE.DoubleSide }))
  pantalla.position.set(X_LAMPARA, 5.78, 0)
  const soporte = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.9, 8), metal)
  soporte.position.set(X_LAMPARA, 5.95, -0.3)
  soporte.rotation.x = 0.9
  const pie = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.46, 0.1, 48), metal)
  pie.position.set(4.9, -0.07, -0.6)
  scene.add(...[poste, brazo, pantalla, soporte, pie].map(conSombra))

  const apagado = new THREE.Color(0x2a2218)
  const encendido = new THREE.Color(COLOR.sol)
  const focoMat = new THREE.MeshBasicMaterial({ color: encendido, toneMapped: false })
  const foco = new THREE.Mesh(new THREE.SphereGeometry(0.26, 24, 16), focoMat)
  foco.position.set(X_LAMPARA, Y_FOCO, 0)
  const haz = new THREE.Mesh(new THREE.ConeGeometry(2.6, 4.7, 40, 1, true), new THREE.MeshBasicMaterial({
    color: COLOR.sol, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
  }))
  haz.position.set(X_LAMPARA, Y_FOCO - 2.35, 0)
  // Direccional: ilumina parejo (una luz puntual a pocas unidades quema las nubes).
  const luzSol = new THREE.DirectionalLight(0xffe2b0, 0)
  luzSol.position.set(1.6, 9, 3.4)
  luzSol.castShadow = ALTA
  luzSol.shadow.mapSize.set(2048, 2048)
  luzSol.shadow.radius = 4
  luzSol.shadow.bias = -0.0004
  luzSol.shadow.normalBias = 0.02
  Object.assign(luzSol.shadow.camera, { left: -5, right: 5, top: 4, bottom: -4, near: 3, far: 14 })
  scene.add(foco, haz, luzSol)

  return {
    /** Posición del foco, para anclar la pastilla. */
    foco: foco.position,
    /** `sol` de 0 a 1 (ya suavizado). Apagar baja la intensidad a 0: `visible = false` recompila los shaders. */
    actualizar(sol: number) {
      focoMat.color.copy(apagado).lerp(encendido, sol).multiplyScalar(0.4 + 1.2 * sol)
      ;(haz.material as THREE.MeshBasicMaterial).opacity = 0.025 * sol
      luzSol.intensity = 3 * sol
      scene.environmentIntensity = 0.22 + 0.3 * sol
    },
  }
}
