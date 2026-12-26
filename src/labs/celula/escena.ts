import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { encuadrarEntreHuds } from '../../escena/encuadre'
import { crearEscenario } from '../../escena/escenario'
import { conSombra, crearMesada, iluminarEstudio } from '../../escena/estudio'
import { correr } from '../../escena/naturaleza'
import { crearPildoras } from '../../escena/pildoras'
import { numero } from '../../ui/formato'
import { VASO } from './cuerpo'
import { crearGlobulo } from './globulo'
import { CELULAS, relativa, type Entorno, type Lectura } from './model'
import { crearParticulas } from './particulas'
import { crearMesaDeLuz, crearVaso } from './vaso'
import { crearVegetal } from './vegetal'

/** Partículas de maqueta por unidad de concentración / de volumen de agua / de soluto que entró. */
const SAL_POR_R = 34
const AGUA_DENTRO = 60
const SAL_DENTRO_POR_S = 22
/** Cruces por segundo de agua en cada sentido cuando está en equilibrio. */
const INTERCAMBIO = 5
/** Flujo (1/s) por encima del cual se dice "entra" o "sale". */
const UMBRAL_FLUJO = 0.02
const ANCHO_MAQUETA = 5.2
const ALTO_MAQUETA = 4.6

export function crearEscena(contenedor: HTMLElement) {
  const { scene, camera, renderer, render } = crearEscenario(contenedor, { bloom: 0.06, niebla: { cerca: 20, lejos: 45 }, realista: true })
  iluminarEstudio(scene, renderer, { luz: 0.8, alcance: 4 })
  const centro = new THREE.Vector3(0, VASO.centroY, 0)
  const controles = new OrbitControls(camera, renderer.domElement)
  controles.target.copy(centro)
  controles.enableDamping = true
  controles.enablePan = false
  controles.maxPolarAngle = Math.PI * 0.52
  camera.position.set(0.4, 5.2, 6.6)
  encuadrarEntreHuds(camera, contenedor, ({ libre, alto }) => {
    const tan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))
    const distancia = Math.max((ANCHO_MAQUETA * alto) / (Math.max(libre, 300) * 2 * tan), ALTO_MAQUETA / (2 * tan)) * 1.05
    const direccion = camera.position.clone().sub(controles.target).normalize()
    camera.position.copy(controles.target).addScaledVector(direccion, distancia)
    controles.minDistance = distancia * 0.5
    controles.maxDistance = distancia * 1.4
  })

  crearMesada(scene, { ancho: 8.4, fondo: 5.4 })
  const vaso = crearVaso()
  scene.add(conSombra(crearMesaDeLuz()), vaso.grupo)

  // --- Célula y partículas (en un grupo centrado en la célula) ---
  const mundo = new THREE.Group()
  mundo.position.copy(centro)
  const globulo = crearGlobulo()
  const vegetal = crearVegetal()
  mundo.add(globulo.grupo, vegetal.grupo)
  const particulas = crearParticulas(mundo)
  scene.add(mundo)

  const pildoras = crearPildoras(contenedor, camera)
  const pVaso = pildoras.crear('', { ancla: new THREE.Vector3(0, VASO.tope + 0.3, 0) })
  const pCelula = pildoras.crear('', { ancla: new THREE.Vector3(0, VASO.centroY - 1.25, 0) })
  const pFlujo = pildoras.crear('', { ancla: new THREE.Vector3(0, VASO.centroY + 1.25, 0) })

  let celula = CELULAS.globulo
  let rojo = 0
  // La malla del glóbulo se rehace solo si cambió el volumen o la rotura.
  let ultimo = { v: NaN, rota: false }
  const cuerpoActual = (ent: Entorno) => (ent.celula === 'globulo' ? globulo.cuerpo : vegetal.cuerpo)

  return {
    /** Célula nueva en reposo (v = 1), con la solución y la membrana que haya en `ent`. */
    reiniciar(ent: Entorno) {
      celula = CELULAS[ent.celula]
      globulo.grupo.visible = ent.celula === 'globulo'
      vegetal.grupo.visible = ent.celula === 'vegetal'
      globulo.actualizar(1, false)
      ultimo = { v: 1, rota: false }
      vegetal.actualizar(1, ent.pared, false)
      rojo = 0
      particulas.reiniciar(cuerpoActual(ent), AGUA_DENTRO)
    },
    dibujar(ent: Entorno, l: Lectura, dt: number) {
      if (ent.celula === 'globulo') {
        if (l.v !== ultimo.v || l.rota !== ultimo.rota) globulo.actualizar(l.v, l.rota)
        ultimo = { v: l.v, rota: l.rota }
      } else vegetal.actualizar(l.v, ent.pared, l.rota)
      particulas.actualizar(dt, {
        cuerpo: l.rota ? null : cuerpoActual(ent),
        aguaDentro: AGUA_DENTRO * l.agua,
        salFuera: relativa(ent) * SAL_POR_R,
        salDentro: l.s * SAL_DENTRO_POR_S,
        intercambio: INTERCAMBIO,
      })
      // La hemoglobina que se escapa tiñe el líquido.
      rojo += ((l.rota && ent.celula === 'globulo' ? 1 : 0) - rojo) * Math.min(1, dt * 0.6)
      vaso.tenir(rojo)
      correr(dt)

      pVaso.texto(`Solución · ${numero(ent.pct, 2)} % de sal`)
      pCelula.texto(l.rota ? `${celula.nombre} · estalló` : `${celula.nombre} · ${numero(l.v, 2)}×`)
      const sentido = l.rota ? '' : l.flujo > UMBRAL_FLUJO ? 'El agua entra' : l.flujo < -UMBRAL_FLUJO ? 'El agua sale' : 'Agua en equilibrio'
      pFlujo.texto(sentido)
      pFlujo.el.hidden = !sentido
      pFlujo.el.classList.toggle('activa', Math.abs(l.flujo) > UMBRAL_FLUJO)
      pildoras.ubicar()
      controles.update()
      render()
    },
  }
}
