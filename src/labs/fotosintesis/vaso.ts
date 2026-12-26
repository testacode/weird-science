import * as THREE from 'three'
import { vidrioFino } from '../../escena/materiales'
import { ALTA } from '../../ui/calidad'
import { VASO } from './constantes'

const AGUA_POCO = new THREE.Color(0x4f9fbe)
const AGUA_MUCHO = new THREE.Color(0x35b2f0)

const torneado = (perfil: number[][], material: THREE.Material) =>
  new THREE.Mesh(new THREE.LatheGeometry(perfil.map(([r, y]) => new THREE.Vector2(r, y)), 96), material)

/** Vaso de vidrio con agua. */
export function crearVaso(scene: THREE.Scene) {
  const { radio: r, alto: h, nivel } = VASO
  const vidrio = torneado([[0, 0], [r - 0.06, 0], [r, 0.03], [r + 0.03, 0.12], [r + 0.03, h - 0.02], [r + 0.015, h + 0.02], [r - 0.01, h - 0.02], [r - 0.01, 0.16], [r - 0.08, 0.1], [0, 0.09]], vidrioFino(0.45))
  vidrio.renderOrder = 3

  // Espesor casi nulo: con el real, la planta se vería corrida respecto de las burbujas que salen del corte.
  const aguaMat = new THREE.MeshPhysicalMaterial(
    ALTA
      ? { transmission: 0.95, roughness: 0.02, ior: 1.33, thickness: 0.02, attenuationDistance: 0.06, specularIntensity: 0.25 }
      : { transparent: true, opacity: 0.22, roughness: 0.05, depthWrite: false },
  )
  const s = nivel + 0.1
  // El agua trepa un poco por el vidrio (menisco).
  const agua = torneado([[0, 0.1], [r - 0.09, 0.105], [r - 0.02, 0.17], [r - 0.02, s + 0.045], [r - 0.05, s + 0.015], [r - 0.12, s], [0, s]], aguaMat)
  agua.renderOrder = 1
  scene.add(vidrio, agua)

  const tinte = ALTA ? aguaMat.attenuationColor : aguaMat.color
  return {
    /** Con más CO₂ disuelto el agua se ve un poco más celeste (sutil, solo ayuda a la lectura). */
    actualizar(co2: number) {
      tinte.lerpColors(AGUA_POCO, AGUA_MUCHO, co2 / 100)
    },
  }
}
