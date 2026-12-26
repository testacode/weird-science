import * as THREE from 'three'
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js'

/** Fracción de la resolución a la que se calcula la oclusión (es suave: a la mitad no se nota y cuesta un cuarto). */
const ESCALA = 0.5

/** Materiales que no deben tapar: vidrio, líquidos, flechas y luces sumadas (no escriben profundidad). */
const dejaVer = (m: THREE.Material) => m.transparent || !m.depthWrite || (m instanceof THREE.MeshPhysicalMaterial && m.transmission > 0)

export function esTransparente(o: THREE.Object3D) {
  // Los carteles (`Sprite`) también: la oclusión los dibujaría como cuadrados negros.
  if (!(o instanceof THREE.Mesh || o instanceof THREE.Sprite)) return false
  const materiales: THREE.Material[] = Array.isArray(o.material) ? o.material : [o.material]
  return materiales.some(dejaVer)
}

/**
 * Oclusión ambiental (sombra de contacto en rincones y apoyos). GTAOPass solo descarta puntos y líneas al armar
 * su mapa de profundidad: acá se ocultan también los transparentes, que si no oscurecen lo que tienen detrás.
 */
export class Oclusion extends GTAOPass {
  /** `escala`: tamaño de la maqueta respecto de las demás (ver `OpcionesEscenario`). */
  constructor(private escena: THREE.Scene, camara: THREE.Camera, escala: number) {
    super(escena, camara, 1, 1)
    this.updateGtaoMaterial({ radius: 0.45 * escala, distanceExponent: 1.4, thickness: 0.8 * escala, samples: 16 })
    this.updatePdMaterial({ radius: 6, samples: 16 })
  }

  override setSize(ancho: number, alto: number) {
    super.setSize(Math.ceil(ancho * ESCALA), Math.ceil(alto * ESCALA))
  }

  override render(...args: Parameters<GTAOPass['render']>) {
    const ocultos: THREE.Object3D[] = []
    this.escena.traverseVisible((o) => {
      if (esTransparente(o)) ocultos.push(o)
    })
    // Por capas y no por `visible`, así no se ocultan los hijos.
    const capas = ocultos.map((o) => o.layers.mask)
    for (const o of ocultos) o.layers.mask = 0
    super.render(...args)
    ocultos.forEach((o, i) => (o.layers.mask = capas[i]))
  }
}
