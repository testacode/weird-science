// Los seis materiales como objetos 3D chicos (todo entra en ~3 cm), colgados de un hilo.
import * as THREE from 'three'
import { conSombra } from '../../escena/estudio'
import { pintado, vidrioFino } from '../../escena/materiales'
import type { MatId } from './model'

export interface Pieza {
  grupo: THREE.Group
  /** Distancia del centro al punto más bajo (cm): ahí se pegan los papelitos. */
  bajo: number
  /** Medio espesor en z: sirve para apoyar un objeto contra otro al frotar. */
  semiZ: number
  /** Radio de la cáscara donde se dibujan los signos de carga. */
  cascara: number
}
type Fabricada = Omit<Pieza, 'grupo'> & { malla: THREE.Object3D[] }

const estandar = (color: number, extra: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.5, ...extra })
const torno = (perfil: number[][], segmentos = 64) => new THREE.LatheGeometry(perfil.map(([r, y]) => new THREE.Vector2(r, y)), segmentos)

/** Globo de látex: cuelga del nudo y se afina hacia el cuello. */
function globo(): Fabricada {
  const perfil = Array.from({ length: 41 }, (_, i) => {
    const a = -Math.PI / 2 + (i / 40) * Math.PI
    const y = Math.sin(a)
    return [Math.max(1.4 * Math.cos(a) * (1 - 0.13 * Math.max(y, 0) ** 2), 0), 1.54 * y]
  })
  const latex = pintado(0xc92a20, { roughness: 0.28, clearcoat: 0.7, clearcoatRoughness: 0.12, sheen: 0.5, sheenColor: 0xff7a66, sheenRoughness: 0.4 })
  const cuerpo = new THREE.Mesh(torno(perfil, 72), latex)
  const nudo = new THREE.Mesh(torno([[0.02, 1.48], [0.13, 1.54], [0.08, 1.62], [0.15, 1.68], [0.08, 1.75], [0.2, 1.86], [0.24, 1.9], [0.16, 1.9]], 32), latex)
  return { malla: [cuerpo, nudo], bajo: 1.54, semiZ: 1.4, cascara: 2.1 }
}

/** Mechón: hebras finas atadas arriba que se abren y se curvan hacia abajo. */
function pelo(): Fabricada {
  const hebra = (k: number) =>
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(0, 1.45, 0), new THREE.Vector3(0.05, 0.9, 0), new THREE.Vector3(0.25 + 0.1 * k, 0, 0.06 * k), new THREE.Vector3(0.2 + 0.18 * k, -1.45, 0.1 * k)]), 14, 0.022, 5)
  const material = estandar(0xffffff, { roughness: 0.42 })
  const tono = new THREE.Color()
  const m = new THREE.Object3D()
  const n = 130
  const malla: THREE.Object3D[] = [-1, 0, 1].map((k) => {
    const hebras = new THREE.InstancedMesh(hebra(k), material, n)
    for (let i = 0; i < n; i++) {
      const f = (i * 0.618 + k * 0.21 + 1) % 1
      m.rotation.set(0, i * 2.399963 + k, 0)
      m.scale.set(0.15 + 1.25 * Math.sqrt(f), 0.93 + 0.1 * ((i * 0.37) % 1), 0.15 + 1.25 * Math.sqrt(f))
      m.updateMatrix()
      hebras.setMatrixAt(i, m.matrix)
      hebras.setColorAt(i, tono.setHSL(0.065, 0.5, 0.09 + 0.11 * ((i * 0.77) % 1)))
    }
    return hebras
  })
  const atadura = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.05, 12, 32).rotateX(Math.PI / 2).translate(0, 1.2, 0), estandar(0x22282a))
  return { malla: [...malla, atadura], bajo: 1.5, semiZ: 0.8, cascara: 2 }
}

/** Ovillo de lana: vueltas de hilo sobre una esfera achatada. */
function lana(): Fabricada {
  const vuelta = new THREE.TorusGeometry(1.08, 0.075, 8, 64)
  const material = estandar(0xffffff, { roughness: 1 })
  const n = 150
  const hilos = new THREE.InstancedMesh(vuelta, material, n)
  const m = new THREE.Object3D()
  const tono = new THREE.Color()
  for (let i = 0; i < n; i++) {
    // Grupos de vueltas paralelas en direcciones distintas, como sale un ovillo de verdad.
    const grupo = Math.floor(i / 15)
    const paso = (i % 15) - 7
    m.rotation.set(grupo * 1.9, grupo * 2.7, grupo * 0.8)
    const corrimiento = paso * 0.1
    const radio = Math.sqrt(Math.max(1 - (corrimiento / 1.12) ** 2, 0.05))
    m.scale.set(radio, radio, 1)
    m.position.set(0, 0, corrimiento).applyEuler(m.rotation)
    m.updateMatrix()
    hilos.setMatrixAt(i, m.matrix)
    hilos.setColorAt(i, tono.set(0xb4621f).multiplyScalar(0.75 + 0.4 * ((i * 0.618) % 1)))
  }
  const nucleo = new THREE.Mesh(new THREE.SphereGeometry(1.06, 32, 24), estandar(0x6e3a12, { roughness: 1 }))
  return { malla: [nucleo, hilos], bajo: 1.2, semiZ: 1.1, cascara: 2.2 }
}

/** Pañuelo de seda colgado del medio: pliegues que nacen en la punta y se abren. */
function seda(): Fabricada {
  const g = new THREE.PlaneGeometry(1, 1, 120, 50)
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) + 0.5
    const v = 0.5 - p.getY(i)
    const a = u * Math.PI * 2
    const abre = v ** 0.8
    const radio = 0.07 + 1.05 * abre * (1 + 0.32 * Math.sin(a * 7 + 1.2 * v) * abre)
    p.setXYZ(i, Math.cos(a) * radio, 1.25 - 2.45 * v - 0.12 * Math.sin(a * 4) * v, Math.sin(a) * radio * 0.55)
  }
  g.computeVertexNormals()
  const tela = new THREE.MeshPhysicalMaterial({ color: 0x7a55c8, roughness: 0.34, sheen: 1, sheenColor: 0xd9c6ff, sheenRoughness: 0.25, side: THREE.DoubleSide })
  return { malla: [new THREE.Mesh(g, tela)], bajo: 1.2, semiZ: 0.6, cascara: 2.2 }
}

/** Varilla maciza de vidrio: puntas redondeadas y un alma apenas verdosa. */
function vidrio(): Fabricada {
  const varilla = new THREE.Mesh(new THREE.CapsuleGeometry(0.6, 1.8, 16, 48), vidrioFino(0.8))
  varilla.renderOrder = 2
  const alma = new THREE.Mesh(new THREE.CapsuleGeometry(0.56, 1.78, 12, 40), new THREE.MeshPhysicalMaterial({ color: 0x8fd6c2, transparent: true, opacity: 0.2, roughness: 0.05, depthWrite: false }))
  alma.renderOrder = 1
  return { malla: [alma, varilla], bajo: 1.5, semiZ: 0.6, cascara: 2 }
}

/** Trozo de caño de PVC, hueco. */
function pvc(): Fabricada {
  const perfil = [[0.48, -1.5], [0.58, -1.5], [0.6, -1.48], [0.6, 1.48], [0.58, 1.5], [0.48, 1.5], [0.46, 1.48], [0.46, -1.48], [0.48, -1.5]]
  return { malla: [new THREE.Mesh(torno(perfil), pintado(0x9aa3a6, { roughness: 0.4, clearcoat: 0.2 }))], bajo: 1.5, semiZ: 0.6, cascara: 2 }
}

const FABRICAS: Record<MatId, () => Fabricada> = { globo, pelo, lana, seda, vidrio, pvc }

export function crearPieza(id: MatId): Pieza {
  const { malla, ...medidas } = FABRICAS[id]()
  const grupo = new THREE.Group()
  grupo.add(...malla)
  return { grupo: conSombra(grupo), ...medidas }
}
