import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { encuadrarEntreHuds } from '../../escena/encuadre'
import { crearEscenario } from '../../escena/escenario'
import { conSombra, crearMesada, iluminarEstudio } from '../../escena/estudio'
import { crearPildoras } from '../../escena/pildoras'
import { numero } from '../../ui/formato'
import { AIRE_MIN, MEDIOS, T_EMISION, formatoAire, llegada, longitudOnda, vacioLogrado, type Config, type Estado, type MedioId } from './model'
import { F_VISUAL } from './onda'
import { crearBomba, crearSoporte } from './piezas'
import { L_U, crearTubo } from './tubo'

/** Ancho de la maqueta que tiene que entrar en el hueco libre entre los dos HUD. */
const ANCHO_MAQUETA = 11.4
const Y: Record<MedioId, number> = { aire: 3.4, agua: 1.7, acero: 0 }
const num = numero
const Y_MESADA = -1.6
/** Corrimiento del banco a la izquierda: a la derecha del tubo va la bomba, que pesa más que la caja de la fuente. */
const BANCO_X = 0.35
/** Dónde cae en la escena el extremo izquierdo de los tubos. */
const X0 = -L_U / 2 - BANCO_X

export function crearEscena(contenedor: HTMLElement) {
  const { scene, camera, renderer, render } = crearEscenario(contenedor, { bloom: 0.15, niebla: { cerca: 24, lejos: 55 }, realista: true })
  iluminarEstudio(scene, renderer, { luz: 0.75, alcance: 7.5 })
  const controles = new OrbitControls(camera, renderer.domElement)
  controles.target.set(0, 1.7, 0)
  controles.enableDamping = true
  controles.minDistance = 7
  controles.maxDistance = 26
  controles.maxPolarAngle = Math.PI * 0.55
  encuadrarEntreHuds(camera, contenedor, ({ libre, alto }) => {
    const dist = Math.max(13, ANCHO_MAQUETA / ((Math.max(libre, 200) / alto) * 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))))
    camera.position.set(0, 4, dist)
  })

  // Todo el banco queda centrado: el tubo va de −L/2 a L/2.
  const banco = new THREE.Group()
  banco.position.x = X0
  scene.add(banco)

  const mesa = new THREE.Group()
  mesa.position.y = Y_MESADA
  crearMesada(mesa, { ancho: 13, fondo: 4.6, x: L_U / 2 })
  banco.add(mesa)

  const tubos = MEDIOS.map((m) => crearTubo(m.id, Y[m.id]))
  banco.add(...tubos.map((t) => t.grupo))
  for (const x of [L_U * 0.12, L_U * 0.88]) banco.add(conSombra(crearSoporte(x, Y_MESADA, Object.values(Y))))

  // Bomba de vacío conectada al tubo de aire (la aguja del manómetro sigue el logaritmo de la presión).
  const bomba = crearBomba(Y.aire - Y_MESADA)
  bomba.grupo.position.set(L_U + 0.95, Y.aire, 0)
  banco.add(conSombra(bomba.grupo))

  // --- Pastillas ancladas ---
  const pildoras = crearPildoras(contenedor, camera)
  const rotulos = Object.fromEntries(MEDIOS.map((m) => [m.id, pildoras.crear('', { ancla: new THREE.Vector3(X0 - 0.2, Y[m.id] + 0.95, 0), origen: 'izquierda' })])) as Record<MedioId, ReturnType<typeof pildoras.crear>>
  const micros = Object.fromEntries(MEDIOS.map((m) => [m.id, pildoras.crear('', { ancla: new THREE.Vector3(0, Y[m.id] - 0.95, 0), clase: 'p-mic' })])) as Record<MedioId, ReturnType<typeof pildoras.crear>>
  const pBomba = pildoras.crear('', { ancla: new THREE.Vector3(X0 + L_U + 0.95, Y.aire + 0.95, 0) })

  let fase = 0
  let anterior = performance.now()
  return {
    /** `corriendo` congela la fase del tono; la agitación sigue (las partículas no se paran nunca). */
    dibujar(c: Config, e: Estado, corriendo: boolean, ahora: number) {
      const dt = Math.min((ahora - anterior) / 1000, 0.1)
      anterior = ahora
      if (corriendo) fase += 2 * Math.PI * F_VISUAL * dt
      for (const t of tubos) t.dibujar(c, e, fase, ahora / 1000)

      for (const m of MEDIOS) {
        const lambda = longitudOnda(m.id, c.frecuencia)
        rotulos[m.id].texto(`${m.nombre} · ${num(m.v, 0)} m/s${c.modo === 'tono' ? ` · λ ${num(lambda, lambda < 1 ? 2 : 1)} m` : ''}`)
        const mic = micros[m.id]
        mic.ancla.set(tubos.find((t) => t.id === m.id)!.micX() + X0, Y[m.id] - 0.95, 0)
        const tLleg = llegada(m.id, c.distancia)
        const llego = e.golpe !== null && e.golpe >= T_EMISION + tLleg
        mic.texto(c.modo === 'tono' ? `${num(c.distancia, 1)} m` : `${num(c.distancia, 1)} m · ${llego ? 'llegó a' : 'llega a'} ${num(tLleg * 1000, 1)} ms`)
      }
      pBomba.el.hidden = !c.bomba && e.aire > 0.9999
      const { valor, unidad } = formatoAire(e.aire)
      pBomba.texto(`Aire ${valor} ${unidad}`)
      pBomba.el.classList.toggle('activa', c.bomba)
      bomba.piloto.emissiveIntensity = c.bomba && !vacioLogrado(e) ? 2 : 0
      const marca = Math.log10(Math.max(e.aire, AIRE_MIN) / AIRE_MIN) / Math.log10(1 / AIRE_MIN)
      bomba.aguja.rotation.z = 0.75 * Math.PI - 1.5 * Math.PI * marca
      pildoras.ubicar()
      controles.update()
      render()
    },
  }
}
