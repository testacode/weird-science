// Materiales de laboratorio que comparten los labs realistas. Cada llamada crea uno nuevo.
import * as THREE from 'three'

const metal = (color: number, roughness: number) => (extra: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color, metalness: 1, roughness, ...extra })

export const acero = metal(0xb4babf, 0.32)
export const laton = metal(0xcda349, 0.28)
export const cobre = metal(0xcf7b4e, 0.3)
export const pintado = (color: number, extra: THREE.MeshPhysicalMaterialParameters = {}) =>
  new THREE.MeshPhysicalMaterial({ color, roughness: 0.42, clearcoat: 0.6, clearcoatRoughness: 0.18, ...extra })
/** Plástico negro de los enchufes y zócalos viejos. */
export const baquelita = () => pintado(0x17120f, { roughness: 0.5, clearcoat: 0.15, specularIntensity: 0.5 })

/**
 * Vidrio fino: solo suma sus reflejos, así lo de adentro se ve nítido (con `transmission` se desenfoca).
 * `reflejo`: cuánto se nota (0 a 1). No escribe profundidad ni da sombra.
 */
export const vidrioFino = (reflejo = 0.5) =>
  new THREE.MeshPhysicalMaterial({
    color: 0x000000, roughness: 0.03, specularIntensity: reflejo, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
  })

const GROSOR = 0.06
/** Pecera de vidrio sin tapa: las caras solo suman reflejos y los cantos llevan el verde del vidrio grueso. Medidas del interior. */
export function cajaDeVidrio(medioX: number, medioZ: number, piso: number, borde: number) {
  const cara = vidrioFino(0.18)
  cara.side = THREE.FrontSide
  cara.roughness = 0.02
  const canto = new THREE.MeshPhysicalMaterial({ color: 0x5fae94, roughness: 0.1, transparent: true, opacity: 0.38, depthWrite: false })
  const alto = borde - piso + GROSOR
  const y = borde - alto / 2
  const ancho = (medioX + GROSOR) * 2
  // Caras de BoxGeometry: +x, -x, +y, -y, +z, -z.
  const frente = [canto, canto, canto, canto, cara, cara]
  const lado = [cara, cara, canto, canto, canto, canto]
  const paredes: [THREE.Material | THREE.Material[], number, number, number, number, number, number][] = [
    [cara, medioX * 2 - 0.01, GROSOR, medioZ * 2 - 0.01, 0, piso - GROSOR / 2, 0],
    [frente, ancho, alto, GROSOR, 0, y, medioZ + GROSOR / 2],
    [frente, ancho, alto, GROSOR, 0, y, -medioZ - GROSOR / 2],
    [lado, GROSOR, alto, medioZ * 2, medioX + GROSOR / 2, y, 0],
    [lado, GROSOR, alto, medioZ * 2, -medioX - GROSOR / 2, y, 0],
  ]
  const caja = new THREE.Group()
  for (const [materiales, w, h, d, x, py, z] of paredes) {
    const pared = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), materiales)
    pared.position.set(x, py, z)
    pared.renderOrder = 3
    caja.add(pared)
  }
  return caja
}

/** Textura dibujada en canvas, para etiquetas y diales. */
export function etiqueta(ancho: number, alto: number, dibujar: (c: CanvasRenderingContext2D) => void) {
  const lienzo = document.createElement('canvas')
  lienzo.width = ancho
  lienzo.height = alto
  const c = lienzo.getContext('2d')!
  dibujar(c)
  const textura = new THREE.CanvasTexture(lienzo)
  textura.colorSpace = THREE.SRGBColorSpace
  textura.anisotropy = 8
  // La fuente del kit puede no estar cargada todavía.
  void document.fonts.load('700 40px "Space Grotesk"').then(() => {
    dibujar(c)
    textura.needsUpdate = true
  })
  return textura
}
