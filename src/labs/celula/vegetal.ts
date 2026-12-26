// Célula vegetal: pared celular (verde) con el protoplasto adentro. Con poca agua el protoplasto se despega de la pared (plasmólisis).
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { tejido } from '../../escena/organos'
import type { Cuerpo } from './cuerpo'

/** Medidas del protoplasto en reposo (v = 1) y de la pared que lo envuelve. */
const TAMANO = 0.85
const PROTOPLASTO = new THREE.Vector3(2.3, 1.5, 1.5).multiplyScalar(TAMANO)
const PARED = new THREE.Vector3(2.46, 1.66, 1.66).multiplyScalar(TAMANO)

export function crearVegetal() {
  const grupo = new THREE.Group()
  const caja = (v: THREE.Vector3, radio: number, material: THREE.Material) => {
    const malla = new THREE.Mesh(new RoundedBoxGeometry(v.x, v.y, v.z, 10, radio), material)
    malla.renderOrder = 2
    return malla
  }

  const protoplasto = new THREE.Group()
  const membrana = caja(PROTOPLASTO, 0.3, tejido({ color: 0x4fb58f, mancha: 0x2c8a78, grano: 3.5, relieve: 0.008, opacity: 0.22, canto: 0.8, side: THREE.FrontSide }))
  const vacuola = caja(new THREE.Vector3(1.55, 0.78, 0.78).multiplyScalar(TAMANO), 0.3, tejido({ color: 0x3f74d8, mancha: 0x5b9be8, grano: 1.6, relieve: 0.006, roughness: 0.25, opacity: 0.32, canto: 0.8, side: THREE.FrontSide }))
  // El núcleo va contra la pared: la vacuola ocupa el centro.
  const nucleo = new THREE.Mesh(new THREE.SphereGeometry(0.18, 40, 28), tejido({ color: 0xd9a441, mancha: 0xa86f22, grano: 9, relieve: 0.015 }))
  nucleo.position.set(-0.78, 0.38, 0.32).multiplyScalar(TAMANO)
  protoplasto.add(vacuola, nucleo, membrana)
  const verde = tejido({ color: 0x4f9e35, mancha: 0x24661f, grano: 14, relieve: 0.012 })
  const lenteja = new THREE.SphereGeometry(0.105, 28, 20).scale(1.35, 0.5, 1)
  for (let i = 0; i < 16; i++) {
    const cloroplasto = new THREE.Mesh(lenteja, verde)
    // Repartidos alrededor de la vacuola, apoyados contra la membrana.
    const giro = i * 2.4
    cloroplasto.position.set(-0.98 + (i / 15) * 1.96, 0.56 * Math.cos(giro), 0.56 * Math.sin(giro)).multiplyScalar(TAMANO)
    cloroplasto.rotation.set(giro, i * 1.7, 0)
    protoplasto.add(cloroplasto)
  }

  // Pared de celulosa: casi transparente de frente y firme en los cantos, para que se vea el hueco cuando el protoplasto se despega.
  const celulosa = (side: THREE.Side, opacity: number) => tejido({ color: 0xa9cf7a, mancha: 0x7fae52, grano: 2.2, fibras: [0.6, 1.6, 1.6], relieve: 0.008, roughness: 0.6, opacity, canto: 0.7, side })
  const pared = new THREE.Group()
  pared.add(caja(PARED, 0.3, celulosa(THREE.BackSide, 0.16)), caja(PARED, 0.3, celulosa(THREE.FrontSide, 0.05)))
  grupo.add(pared, protoplasto)

  let s = 1
  const cuerpo: Cuerpo = {
    hx: PROTOPLASTO.x, hy: PROTOPLASTO.y, hz: PROTOPLASTO.z,
    f: (x, y, z) => Math.max(Math.abs(x) / (PROTOPLASTO.x / 2 * s), Math.abs(y) / (PROTOPLASTO.y / 2 * s), Math.abs(z) / (PROTOPLASTO.z / 2 * s)) ** 2,
  }

  /** `v` es el volumen relativo del protoplasto. La pared solo se estira al hincharse (v > 1). */
  function actualizar(v: number, conPared: boolean, rota: boolean) {
    s = Math.cbrt(v)
    protoplasto.scale.setScalar(s)
    pared.visible = conPared
    pared.scale.setScalar(Math.cbrt(Math.max(1, v)))
    protoplasto.visible = !rota
  }
  actualizar(1, true, false)
  return { grupo, cuerpo, actualizar }
}
