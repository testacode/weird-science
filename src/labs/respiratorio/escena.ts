import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { encuadrarEntreHuds } from '../../escena/encuadre'
import { crearEscenario, FONDO } from '../../escena/escenario'
import { crearMesada, iluminarEstudio } from '../../escena/estudio'
import { crearPildoras, type OpcionesPildora } from '../../escena/pildoras'
import { numero } from '../../ui/formato'
import { crearAire } from './aire'
import { crearAlveolo } from './alveolo'
import { GEO, crearPulmones } from './pulmones'
import { ACTIVIDADES, FICO2, type Config, type Derivados, type Estado } from './model'

/** Lo que tiene que entrar a lo ancho (la maqueta, plinto incluido) y a lo alto, y los px que ocupa el zoom al costado. */
const ANCHO_MAQUETA = 4.8
const ALTO_MUNDO = 7.4
const ANCHO_ZOOM = 250
const CENTRO = new THREE.Vector3(0, 3.2, 0)
/** Fracción del ciclo que dura la inspiración (la espiración es más larga). */
const INSPIRACION = 0.4

/** Volumen relativo (0 vacío, 1 lleno) a lo largo de un ciclo de respiración. */
export function volumenEn(fase: number): number {
  return fase < INSPIRACION ? 0.5 * (1 - Math.cos((Math.PI * fase) / INSPIRACION)) : 0.5 * (1 + Math.cos((Math.PI * (fase - INSPIRACION)) / (1 - INSPIRACION)))
}

export function crearEscena(contenedor: HTMLElement) {
  const { scene, camera, renderer, render } = crearEscenario(contenedor, { bloom: 0.12, niebla: { cerca: 30, lejos: 60 }, realista: true })
  iluminarEstudio(scene, renderer, { luz: 0.85 })
  crearMesada(scene, { ancho: 8, fondo: 4.4 })

  const controles = new OrbitControls(camera, renderer.domElement)
  controles.target.copy(CENTRO)
  controles.enableDamping = true
  controles.enablePan = false
  controles.maxPolarAngle = Math.PI * 0.49
  const alveolo = crearAlveolo(contenedor)
  camera.position.copy(CENTRO).add(new THREE.Vector3(0.2, 0.7, 4))
  encuadrarEntreHuds(camera, contenedor, ({ libre, alto, der }) => {
    const tan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))
    // La maqueta ocupa el hueco menos el zoom, que va a la derecha: se corre el centro para dejarle lugar.
    const util = Math.max(libre - ANCHO_ZOOM, 300)
    const distancia = Math.max((ANCHO_MAQUETA * alto) / (util * 2 * tan), ALTO_MUNDO / (2 * tan)) * 1.04
    const direccion = camera.position.clone().sub(controles.target).normalize()
    controles.target.x = ((ANCHO_ZOOM / 2) * (2 * distancia * tan)) / alto
    camera.position.copy(controles.target).addScaledVector(direccion, distancia)
    controles.minDistance = distancia * 0.6
    controles.maxDistance = distancia * 1.3
    scene.fog = new THREE.Fog(FONDO, distancia + 14, distancia + 34)
    alveolo.el.style.right = `${der + 22}px`
  })

  const pulmones = crearPulmones(scene)
  const aire = crearAire(scene, pulmones.mover)

  const rotulos = crearPildoras(contenedor, camera)
  const fijo = (texto: string, x: number, y: number, z = 0.5, opciones: OpcionesPildora = {}) => rotulos.crear(texto, { ancla: new THREE.Vector3(x, y, z), origen: 'izquierda', dx: 10, ...opciones })
  fijo('Laringe', 0.4, 5.55, 0.6)
  fijo('Tráquea', 0.25, 4.7, 0.2)
  fijo('Pulmón', 1.6, 3.7, 0.3)
  fijo('Bronquios', -0.5, 3.75, 0.2, { origen: 'derecha', dx: -10 })
  rotulos.crear('Diafragma', { ancla: new THREE.Vector3(0, GEO.base, 1.5) })
  rotulos.crear('Corazón', { ancla: new THREE.Vector3(0.35, 2.3, 1.2) })
  // Aire que entra y sale, al costado de la tráquea (a la derecha, lejos del HUD izquierdo).
  const entra = fijo('', 0.4, GEO.traqueaTope + 0.65, 0.5, { clase: 'p-aire' })
  const sale = fijo('', 0.4, GEO.traqueaTope + 0.25, 0.5, { clase: 'p-aire' })

  let fase = 0
  let volumen = 0
  let amplitud = 0.5
  return {
    /** Vuelve al comienzo de una exhalación (al soltar la respiración). */
    exhalar() {
      fase = INSPIRACION
    },
    /** `dt`: segundos reales (0 en pausa). */
    dibujar(c: Config, d: Derivados, e: Estado, dt: number) {
      // El dibujo respira en tiempo real, a la frecuencia elegida; la química del cuerpo va acelerada.
      if (!c.aguanta) fase = (fase + (dt * c.frecuencia) / 60) % 1
      amplitud += ((c.aguanta ? 3 : c.volumen) - amplitud) * Math.min(dt * 4, 1)
      // Al aguantar, los pulmones se llenan y se quedan así.
      const nuevo = c.aguanta ? volumen + (1 - volumen) * Math.min(dt * 2.5, 1) : volumenEn(fase)
      const dv = nuevo - volumen
      volumen = nuevo

      const dy = volumen * (0.1 + 0.2 * amplitud)
      const estiramiento = (GEO.pulmonAlto + dy) / GEO.pulmonAlto
      pulmones.actualizar(dy, 1 + (estiramiento - 1) * 0.9, d.spo2, c.actividad, dt)
      aire.actualizar(dv, 0.9 + 0.5 * amplitud, d.sale ? { o2: d.sale.o2 / 100, co2: d.sale.co2 / 100 } : null)

      entra.texto(`Entra · 21 % O₂ · ${numero(FICO2 * 100, 2)} % CO₂`)
      sale.texto(d.sale ? `Sale · ${numero(d.sale.o2, 0)} % O₂ · ${numero(d.sale.co2, 1)} % CO₂` : 'Sale · nada (aguantando)')

      // Cuántos gases cruzan la pared del alvéolo: crece con lo que pide el cuerpo (el CO₂ producido va con el O₂ gastado).
      const flujo = 0.2 + (0.8 * d.vo2) / ACTIVIDADES.correr.vo2
      alveolo.actualizar({ pao2: e.pao2, paco2: e.paco2, spo2: d.spo2, flujoO2: flujo, flujoCo2: flujo, respira: !c.aguanta }, dt)
      rotulos.ubicar()
      controles.update()
      render()
    },
  }
}
