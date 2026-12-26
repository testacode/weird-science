import * as THREE from 'three'
import { conSombra } from '../../escena/estudio'
import { CLOROFILA_HEX, PLANTA } from './constantes'

const HOJAS_POR_VERTICILO = 4
const VERTICILOS = 46

/** Hoja de Elodea, a lo largo de X (de −1 a 1): lanceolada, con el nervio marcado y la punta que se curva hacia abajo. */
function crearHoja() {
  const g = new THREE.PlaneGeometry(2, 1, 14, 4).rotateX(-Math.PI / 2)
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    const t = (p.getX(i) + 1) / 2
    const medio = 0.27 * Math.sin(Math.PI * Math.min(0.1 + 0.9 * t, 1)) ** 0.7
    const lado = p.getZ(i) * 2
    p.setXYZ(i, p.getX(i) - 0.25 * t ** 3, 0.12 * Math.abs(lado) * medio * 2 - 0.5 * t ** 2.4, lado * medio)
  }
  g.computeVertexNormals()
  return g
}

/** Piedrita rodada, distinta según `semilla`. */
function crearPiedrita(r: number, semilla: number) {
  const g = new THREE.SphereGeometry(r, 24, 16)
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i) / r, p.getY(i) / r, p.getZ(i) / r]
    const k = 1 + 0.12 * Math.sin(x * 2.6 + semilla) + 0.1 * Math.sin(z * 3.1 + semilla * 2) + 0.06 * Math.sin(y * 4 + x * 3 + semilla)
    p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * 0.65, p.getZ(i) * k)
  }
  g.computeVertexNormals()
  return g
}

/** Rama de Elodea: tallo curvo con hojas en verticilos (una sola InstancedMesh) y piedritas de peso. */
export function crearPlanta(scene: THREE.Scene) {
  const curva = new THREE.CatmullRomCurve3([
    PLANTA.base, new THREE.Vector3(0.07, 0.95, 0.04), new THREE.Vector3(-0.05, 1.6, -0.03), PLANTA.corte,
  ])
  const tallo = new THREE.Mesh(new THREE.TubeGeometry(curva, 60, 0.03, 14), new THREE.MeshStandardMaterial({ color: 0x3f8f3a, roughness: 0.6 }))
  scene.add(conSombra(tallo))

  const hojaMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.42, emissive: CLOROFILA_HEX, emissiveIntensity: 0, side: THREE.DoubleSide })
  const hojas = new THREE.InstancedMesh(crearHoja(), hojaMat, VERTICILOS * HOJAS_POR_VERTICILO)
  const m = new THREE.Matrix4()
  const q = new THREE.Quaternion()
  const dir = new THREE.Vector3()
  const pos = new THREE.Vector3()
  const verde = new THREE.Color()
  let i = 0
  for (let w = 0; w < VERTICILOS; w++) {
    const t = 0.04 + (w / (VERTICILOS - 1)) * 0.96
    const punto = curva.getPointAt(t)
    for (let k = 0; k < HOJAS_POR_VERTICILO; k++) {
      const ang = w * 0.9 + (k * Math.PI * 2) / HOJAS_POR_VERTICILO
      const elev = 0.3 + Math.random() * 0.35
      dir.set(Math.cos(ang) * Math.cos(elev), Math.sin(elev), Math.sin(ang) * Math.cos(elev)).normalize()
      const largo = 0.15 + Math.random() * 0.07 + (1 - t) * 0.04
      pos.copy(punto).addScaledVector(dir, largo)
      q.setFromUnitVectors(new THREE.Vector3(1, 0, 0), dir)
      m.compose(pos, q, new THREE.Vector3(largo, largo, largo))
      hojas.setMatrixAt(i, m)
      hojas.setColorAt(i, verde.setHSL(0.26 + Math.random() * 0.05, 0.62, 0.13 + Math.random() * 0.09 + t * 0.06))
      i++
    }
  }
  scene.add(conSombra(hojas))

  const N_PIEDRAS = 26
  for (let p = 0; p < N_PIEDRAS; p++) {
    const r = 0.1 + Math.random() * 0.09
    const material = new THREE.MeshStandardMaterial({ color: verde.setHSL(0.08 + Math.random() * 0.04, 0.12, 0.16 + Math.random() * 0.2).clone(), roughness: 0.8 })
    const piedrita = conSombra(new THREE.Mesh(crearPiedrita(r, p * 1.7), material))
    const lejos = 0.95 * Math.sqrt(p / N_PIEDRAS)
    piedrita.position.set(Math.cos(p * 2.4) * lejos, 0.13 + r * 0.55, Math.sin(p * 2.4) * lejos)
    piedrita.rotation.y = p
    scene.add(piedrita)
  }

  return {
    /** Brillo de las hojas según qué tan activa está la fotosíntesis (0 a 1). */
    brillar(actividad: number) {
      hojaMat.emissiveIntensity = actividad * 0.22
    },
  }
}
