// Electroscopio de hojas: base, frasco de vidrio, varilla con perilla y dos hojas de oro que se abren.
import * as THREE from 'three'
import { conSombra } from '../../escena/estudio'
import { laton, pintado, vidrioFino } from '../../escena/materiales'

/** Posición (cm) de la perilla en la escena. */
export const PERILLA = new THREE.Vector3(-10, 11.6, 0)
const PIVOTE_Y = 5.4
const LARGO_HOJA = 3.4

export function crearElectroscopio(scene: THREE.Scene) {
  const grupo = new THREE.Group()
  grupo.position.set(PERILLA.x, 0, 0)
  const metal = laton()
  const torneado = (perfil: number[][], material: THREE.Material) => new THREE.Mesh(new THREE.LatheGeometry(perfil.map(([r, y]) => new THREE.Vector2(r, y)), 72), material)
  const base = torneado([[0, 0], [3.9, 0], [4, 0.12], [3.9, 0.4], [3.5, 0.6], [0, 0.6]], pintado(0x3a2114))
  // Frasco de vidrio con hombros y boca angosta, y el tapón aislante que sostiene la varilla.
  const frasco = torneado([[0, 0.62], [3.1, 0.62], [3.25, 0.8], [3.25, 6.9], [3, 7.9], [2.2, 8.6], [1.15, 9], [1, 9.2], [1, 9.7], [1.12, 9.8]], vidrioFino(0.55))
  frasco.renderOrder = 3
  const tapon = torneado([[0, 9.1], [0.85, 9.1], [0.95, 9.7], [1.05, 9.75], [1.05, 10.1], [0.95, 10.2], [0, 10.2]], pintado(0x17120f, { roughness: 0.6, clearcoat: 0 }))
  const varilla = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, PERILLA.y - PIVOTE_Y, 24), metal)
  varilla.position.y = (PERILLA.y + PIVOTE_Y) / 2
  const perilla = new THREE.Mesh(new THREE.SphereGeometry(1.1, 48, 32), metal)
  perilla.position.y = PERILLA.y
  const oro = laton({ color: 0xffc64a, emissive: 0x5a3f08, roughness: 0.35, side: THREE.DoubleSide })
  // Cada hoja se dibuja de frente (un rectángulo que cuelga del pivote); la de la izquierda es el espejo de la otra.
  const hojas = [0.55, -0.55].map((x) => new THREE.Mesh(new THREE.BoxGeometry(1.1, LARGO_HOJA, 0.05).translate(x, -LARGO_HOJA / 2, 0), oro))
  hojas.forEach((h) => h.position.set(0, PIVOTE_Y, 0))
  grupo.add(base, frasco, tapon, varilla, perilla, ...hojas)
  scene.add(conSombra(grupo))

  let angulo = 0
  const punta = new THREE.Vector3()
  return {
    grupo,
    /** Apertura actual de cada hoja (grados). */
    get angulo() {
      return angulo
    },
    /** Acerca la apertura a `objetivo` (grados) con un suavizado. */
    actualizar(objetivo: number, dt: number) {
      angulo += (objetivo - angulo) * (1 - Math.exp(-dt * 7))
      const rad = (angulo * Math.PI) / 180
      hojas[0].rotation.z = rad
      hojas[1].rotation.z = -rad
    },
    /** Punto de la hoja (0: derecha, 1: izquierda) a la altura `t` (0 pivote, 1 punta), en coordenadas de la escena. */
    puntoHoja(i: 0 | 1, t: number): THREE.Vector3 {
      const rad = ((i === 0 ? angulo : -angulo) * Math.PI) / 180
      return punta.set(PERILLA.x + Math.sin(rad) * LARGO_HOJA * t, PIVOTE_Y - Math.cos(rad) * LARGO_HOJA * t, 0.8)
    },
  }
}
