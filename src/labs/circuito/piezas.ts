// Piezas 3D de la maqueta: pila (o portapilas), lamparita con portalámparas e interruptor de cuchilla.
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { conSombra } from '../../escena/estudio'
import { acero, baquelita, cobre, etiqueta, laton, pintado, vidrioFino } from '../../escena/materiales'
import type { Voltaje } from './model'
import { BY, mediaLargoPila } from './trazado'

export const COLOR_MARCA = 0xc6f35e
const torneado = (perfil: number[][], material: THREE.Material, segmentos = 48) =>
  new THREE.Mesh(new THREE.LatheGeometry(perfil.map(([r, y]) => new THREE.Vector2(r, y)), segmentos), material)

function dibujarEtiqueta(c: CanvasRenderingContext2D, texto: string) {
  const { width: w, height: h } = c.canvas
  c.fillStyle = '#14181a'
  c.fillRect(0, 0, w, h)
  c.fillStyle = '#c6f35e'
  c.fillRect(0, 0, w, h * 0.26)
  c.fillStyle = '#f1f4f2'
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.font = `700 ${h * 0.3}px "Space Grotesk", system-ui, sans-serif`
  // Repetida alrededor de la pila: se lee desde cualquier lado.
  const veces = Math.round(w / h / 1.4)
  for (let i = 0; i < veces; i++) c.fillText(texto, ((i + 0.5) * w) / veces, h * 0.62)
}

/** Pila cilíndrica acostada, con el polo + (el botón) hacia −z. */
function crearCelda(forro: THREE.Material) {
  const celda = new THREE.Group()
  const cuerpo = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.78, 48, 1, true), forro)
  const metal = acero()
  const arriba = torneado([[0.34, 0.39], [0.325, 0.41], [0.15, 0.41], [0.13, 0.45], [0, 0.45]], metal)
  const abajo = torneado([[0, -0.43], [0.29, -0.43], [0.32, -0.41], [0.34, -0.39]], metal)
  celda.add(cuerpo, arriba, abajo)
  celda.rotation.x = -Math.PI / 2
  return celda
}

/** Pilas grandes en un portapilas (1,5 / 3 / 4,5 V) o la pila rectangular de 9 V. El polo + mira hacia atrás (−z). */
export function crearPila(voltaje: Voltaje): THREE.Group {
  const g = new THREE.Group()
  const hl = mediaLargoPila(voltaje)
  const negro = pintado(0x101314, { roughness: 0.5, clearcoat: 0.2 })
  const base = new THREE.Mesh(new RoundedBoxGeometry(1.05, 0.14, hl * 2, 4, 0.05), negro)
  base.position.y = 0.07
  g.add(base)
  if (voltaje === 9) {
    const cara = pintado(0xffffff, { map: etiqueta(512, 384, (c) => dibujarEtiqueta(c, '9 V')), roughness: 0.35 })
    const caja = new THREE.Mesh(new RoundedBoxGeometry(0.85, 0.7, hl * 2 - 0.3, 5, 0.07), pintado(0x14181a, { roughness: 0.35 }))
    caja.position.y = 0.49
    const frente = new THREE.Mesh(new THREE.PlaneGeometry(hl * 2 - 0.5, 0.66), cara)
    frente.rotation.set(-Math.PI / 2, 0, Math.PI / 2)
    frente.position.y = 0.842
    g.add(caja, frente)
  } else {
    const forro = pintado(0xffffff, { map: etiqueta(1024, 384, (c) => dibujarEtiqueta(c, '1,5 V')), roughness: 0.3 })
    const celdas = voltaje / 1.5
    for (let i = 0; i < celdas; i++) {
      const celda = crearCelda(forro)
      celda.position.set(0, 0.4, -hl + 0.65 + i * 0.9)
      g.add(celda)
    }
  }
  // Topes del portapilas con sus bornes.
  for (const lado of [-1, 1]) {
    const tope = new THREE.Mesh(new RoundedBoxGeometry(1.05, 0.62, 0.1, 3, 0.04), negro)
    tope.position.set(0, 0.33, lado * (hl - 0.09))
    const borne = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 0.14, 24), laton())
    borne.rotation.x = Math.PI / 2
    borne.position.set(0, BY, lado * (hl + 0.02))
    g.add(tope, borne)
  }
  return conSombra(g)
}

export interface Lamparita {
  grupo: THREE.Group
  bombilla: THREE.Group
  vidrio: THREE.MeshPhysicalMaterial
  filamento: THREE.MeshBasicMaterial
  luz: THREE.PointLight
}

/** Resorte de tungsteno en arco entre los dos soportes. */
const RESORTE = new THREE.CatmullRomCurve3(Array.from({ length: 157 }, (_, i) => {
  const t = i / 156
  const a = t * Math.PI * 2 * 13
  return new THREE.Vector3((t - 0.5) * 0.36, 0.05 * Math.sin(Math.PI * t) + 0.022 * Math.cos(a), 0.022 * Math.sin(a))
}))

/** Perfil [radio, y] del vidrio: cuello angosto que se abre en una esfera. */
const AMPOLLA = (() => {
  const puntos = [[0.23, 0.12], [0.235, 0.2], [0.27, 0.32], [0.36, 0.46]]
  for (let i = 0; i <= 20; i++) {
    const a = -0.72 + (i / 20) * (Math.PI / 2 + 0.72)
    puntos.push([0.5 * Math.cos(a), 0.86 + 0.5 * Math.sin(a)])
  }
  return puntos
})()

export function crearLamparita(): Lamparita {
  const grupo = new THREE.Group()
  const zocalo = torneado([[0, 0], [0.55, 0], [0.56, 0.05], [0.53, 0.1], [0.36, 0.13], [0.33, 0.17], [0.33, 0.36], [0.3, 0.38], [0.27, 0.36], [0.27, 0.2], [0, 0.2]], baquelita(), 56)
  grupo.add(zocalo)
  for (const lado of [-1, 1]) {
    const borne = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.1, 20), laton())
    borne.position.set(lado * 0.46, 0.12, 0)
    grupo.add(borne)
  }

  const bombilla = new THREE.Group()
  bombilla.position.y = 0.3
  // Casquillo con la rosca marcada.
  const rosca: number[][] = [[0, -0.1], [0.1, -0.08], [0.2, -0.02]]
  for (let i = 0; i <= 40; i++) rosca.push([0.232 + 0.014 * Math.cos((i / 40) * Math.PI * 8), i * 0.0055])
  bombilla.add(torneado(rosca, laton()))
  const vidrio = vidrioFino(0.75)
  const ampolla = torneado(AMPOLLA, vidrio, 64)
  ampolla.renderOrder = 3
  const varilla = torneado([[0.11, 0.2], [0.05, 0.34], [0.035, 0.58], [0, 0.6]], vidrioFino(0.5), 24)
  varilla.renderOrder = 2
  const alambre = acero({ color: 0x8b8f92 })
  for (const lado of [-1, 1]) {
    const curva = new THREE.CatmullRomCurve3([new THREE.Vector3(lado * 0.04, 0.36, 0), new THREE.Vector3(lado * 0.09, 0.6, 0), new THREE.Vector3(lado * 0.18, 0.84, 0)])
    bombilla.add(new THREE.Mesh(new THREE.TubeGeometry(curva, 12, 0.009, 6), alambre))
  }
  const filamento = new THREE.MeshBasicMaterial({ color: 0x3a2a20, toneMapped: false })
  const resorte = new THREE.Mesh(new THREE.TubeGeometry(RESORTE, 260, 0.009, 5), filamento)
  resorte.position.y = 0.82
  bombilla.add(ampolla, varilla, resorte)
  grupo.add(bombilla)

  const luz = new THREE.PointLight(0xffc857, 0, 9, 2)
  luz.position.y = 1.1
  grupo.add(luz)
  conSombra(grupo)
  return { grupo, bombilla, vidrio, filamento, luz }
}

export interface InterruptorPieza {
  grupo: THREE.Group
  palanca: THREE.Group
}

/** Interruptor de cuchilla: cerrado (la hoja de cobre entra en la pinza) o abierto (hoja levantada). */
export function crearInterruptor(): InterruptorPieza {
  const grupo = new THREE.Group()
  const base = new THREE.Mesh(new RoundedBoxGeometry(1.7, 0.16, 0.75, 4, 0.05), baquelita())
  base.position.y = 0.08
  grupo.add(base)
  const metal = laton()
  for (const x of [-0.6, 0.6]) {
    const asiento = new THREE.Mesh(new RoundedBoxGeometry(0.3, 0.05, 0.34, 3, 0.015), metal)
    asiento.position.set(x, 0.18, 0)
    grupo.add(asiento)
    // Pinza: dos chapas que abrazan la hoja.
    for (const z of [-0.055, 0.055]) {
      const chapa = new THREE.Mesh(new RoundedBoxGeometry(0.2, 0.36, 0.03, 3, 0.012), metal)
      chapa.position.set(x, 0.37, z)
      grupo.add(chapa)
    }
    for (const z of [-0.12, 0.12]) {
      const tornillo = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.03, 16), acero())
      tornillo.position.set(x, 0.215, z)
      grupo.add(tornillo)
    }
  }
  const palanca = new THREE.Group()
  palanca.position.set(-0.6, 0.47, 0)
  const hoja = new THREE.Mesh(new RoundedBoxGeometry(1.34, 0.17, 0.05, 3, 0.02), cobre())
  hoja.position.x = 0.6
  const mango = new THREE.Mesh(new THREE.CapsuleGeometry(0.1, 0.24, 8, 24), pintado(COLOR_MARCA, { roughness: 0.3 }))
  mango.rotation.z = Math.PI / 2
  mango.position.x = 1.44
  const eje = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.2, 20), acero())
  eje.rotation.x = Math.PI / 2
  palanca.add(hoja, mango, eje)
  grupo.add(palanca)
  conSombra(grupo)
  return { grupo, palanca }
}
