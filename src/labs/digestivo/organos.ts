// Órganos reales: el tubo (translúcido, para ver pasar la comida) y sus anexos (hígado, vesícula, páncreas y conductos).
import * as THREE from 'three'
import { conSombra } from '../../escena/estudio'
import { cargarPiezas, tejido, type OpcionesTejido } from '../../escena/organos'
import urlDigestivo from '../../modelos/digestivo.glb?url'
import { DESP_HIGADO, DESP_PANCREAS, DESP_TRAMO } from './explosion'
import { DELGADO } from './model'
import { HIGADO, PANCREAS, PAPILA, TRAMOS, UBICAR, VESICULA, v } from './tubo'

const translucido = (extra: OpcionesTejido) => tejido({ grano: 2.6, relieve: 0.014, roughness: 0.36, clearcoat: 0.7, ...extra })
/** Tejido de cada tramo del tubo; la escena lo tiñe con el pH. */
const TEJIDOS: OpcionesTejido[] = [
  { mancha: 0xc4766c, opacity: 0.5, canto: 0.9 },
  { mancha: 0xa84a40, opacity: 0.4, canto: 0.92, fibras: [1.6, 0.5, 1.6] },
  { mancha: 0xb0382c, opacity: 0.38, canto: 0.92, grano: 2 },
  { mancha: 0xb4564c, opacity: 0.42, canto: 0.92, grano: 4 },
  { mancha: 0xa04a3c, opacity: 0.24, canto: 0.85 },
]
/** Qué piezas del modelo forman cada tramo. */
const PIEZAS = [['encias', 'paladar'], ['esofago'], ['estomago'], ['delgado'], ['grueso']]

export function crearOrganos(scene: THREE.Scene) {
  const tramos = TRAMOS.map((_, i) => {
    const grupo = new THREE.Group()
    const material = translucido(TEJIDOS[i])
    scene.add(grupo)
    return { grupo, material }
  })
  const bilis = tejido({ color: 0x6f9a3c, mancha: 0x3f6424, grano: 5, relieve: 0.008, emissive: 0x4fd67a, emissiveIntensity: 0.15, roughness: 0.32, clearcoat: 0.8 })
  const vesicula = new THREE.Mesh(new THREE.BufferGeometry(), bilis)
  const conductoBilis = new THREE.Mesh(new THREE.BufferGeometry(), bilis)
  const higado = new THREE.Group()
  higado.add(vesicula)
  const materialPancreas = tejido({ color: 0xe0b27a, mancha: 0xb87f4a, grano: 7, relieve: 0.035, emissive: 0xffa43a, emissiveIntensity: 0.05 })
  const pancreas = new THREE.Group()
  const conductoPancreas = new THREE.Mesh(new THREE.BufferGeometry(), materialPancreas)
  scene.add(higado, conductoBilis, pancreas, conductoPancreas)

  void cargarPiezas(urlDigestivo, UBICAR).then((piezas) => {
    const poner = (grupo: THREE.Group, nombre: string, material: THREE.Material, orden = 0) => {
      const pieza = new THREE.Mesh(piezas[nombre], material)
      pieza.renderOrder = orden
      grupo.add(conSombra(pieza))
    }
    // El grueso va adelante del delgado y el estómago, adelante de los dos: se dibujan en ese orden.
    const ORDEN = [1, 1, 4, 2, 3]
    PIEZAS.forEach((nombres, i) => nombres.forEach((n) => poner(tramos[i].grupo, n, tramos[i].material, ORDEN[i])))
    const boca = tramos[0].grupo
    poner(boca, 'dientes', new THREE.MeshPhysicalMaterial({ color: 0xf1e8d4, roughness: 0.22, clearcoat: 0.8, side: THREE.DoubleSide }))
    poner(boca, 'lengua', tejido({ color: 0xc9635f, mancha: 0xe0958c, grano: 9, relieve: 0.03 }))
    poner(boca, 'mandibula', translucido({ color: 0xe6dac2, opacity: 0.2, canto: 0.7 }), 1)
    poner(higado, 'higado', tejido({ color: 0x7d2f24, mancha: 0x5a1d17, grano: 3, relieve: 0.008, roughness: 0.4, clearcoat: 0.65 }))
    poner(higado, 'conductos', bilis)
    poner(pancreas, 'pancreas', materialPancreas)
    vesicula.geometry = piezas.vesicula
    conSombra(vesicula)
  })

  /** Posición actual del hígado (con la explosión): hacia ahí vuelan los nutrientes absorbidos. */
  const centroHigado = HIGADO.clone()
  const conducto = (a: THREE.Vector3, b: THREE.Vector3, radio: number) => {
    const medio = a.clone().lerp(b, 0.5).add(v(-0.08, 0, 0.12))
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3([a, medio, b]), 40, radio, 10)
  }
  let fPrevio = -1

  return {
    tramos,
    vesicula,
    materialPancreas,
    centroHigado,
    actualizar(f: number) {
      tramos.forEach(({ grupo }, i) => grupo.position.copy(DESP_TRAMO[i]).multiplyScalar(f))
      higado.position.copy(DESP_HIGADO).multiplyScalar(f)
      pancreas.position.copy(DESP_PANCREAS).multiplyScalar(f)
      centroHigado.copy(HIGADO).add(higado.position)
      const asentado = f === 0 || f === 1
      if (f === fPrevio || (!asentado && Math.abs(f - fPrevio) < 0.05)) return
      fPrevio = f
      const papila = PAPILA.clone().addScaledVector(DESP_TRAMO[DELGADO], f)
      conductoBilis.geometry.dispose()
      conductoBilis.geometry = conducto(VESICULA.clone().add(higado.position), papila, 0.035)
      conductoPancreas.geometry.dispose()
      conductoPancreas.geometry = conducto(PANCREAS.clone().add(pancreas.position), papila, 0.035)
    },
  }
}
