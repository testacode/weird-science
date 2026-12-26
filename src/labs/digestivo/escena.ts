import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { encuadrarEntreHuds } from '../../escena/encuadre'
import { crearEscenario } from '../../escena/escenario'
import { crearMesada, iluminarEstudio } from '../../escena/estudio'
import { MAX_BOCADOS } from './bocados'
import { DESP_HIGADO, DESP_PANCREAS, DESP_TRAMO, despEnTubo } from './explosion'
import { DELGADO, MACROS, phSegmento, posicionEnTubo, type Config, type Estado, type Macro } from './model'
import { crearOrganos } from './organos'
import { crearParticulas } from './particulas'
import { colorPh } from './ph'
import { crearRotulos } from './rotulos'
import { TRAMOS, puntoEnTubo } from './tubo'
import { crearVellosidades } from './vellosidades'

/** Cuánto se aleja la cámara con la vista explotada, para que entre todo. */
const ALEJAR_EXPLOTADA = 0.14
/** Color natural del tubo, sin el tinte del pH. */
const TEJIDO = new THREE.Color(0xcf4f43)
/** Qué tanto manda el pH sobre el color del órgano (0 = color natural, 1 = color puro), y cuánto donde está la comida. */
const FUERZA_PH = 0.16
const FUERZA_PH_ACTIVO = 0.42
/** Los órganos también emiten un poco de su color de pH, si no el tinte se pierde contra el fondo oscuro. */
const BRILLO_PH = 0.05
const BRILLO_ACTIVO = 0.12
const suavizar = (dt: number, ritmo: number) => 1 - Math.exp(-dt * ritmo)

export function crearEscena(contenedor: HTMLElement, nombres: string[]) {
  const { scene, camera, renderer, render } = crearEscenario(contenedor, { bloom: 0.12, niebla: { cerca: 26, lejos: 50 }, realista: true })
  iluminarEstudio(scene, renderer, { luz: 0.9 })
  camera.position.set(0.8, 0.4, 15.5)
  const controles = new OrbitControls(camera, renderer.domElement)
  controles.target.set(0.8, 0.4, 0)
  controles.enableDamping = true
  const DISTANCIA = { min: 6, max: 18 }
  controles.minDistance = DISTANCIA.min
  controles.maxDistance = DISTANCIA.max
  controles.maxPolarAngle = Math.PI * 0.62
  // La burbuja de zoom queda a la izquierda de la consola: ancho real de la columna, no un número fijo.
  encuadrarEntreHuds(camera, contenedor, ({ der }) => contenedor.style.setProperty('--hud-der', `${der}px`))

  // En la vista explotada, una línea tenue une el final de cada órgano con el principio del siguiente.
  const uniones = new THREE.LineSegments(
    new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array((TRAMOS.length - 1) * 6), 3)),
    new THREE.LineBasicMaterial({ color: 0xc6f35e, transparent: true }),
  )
  uniones.frustumCulled = false
  scene.add(uniones)

  const organos = crearOrganos(scene)

  const mesada = new THREE.Group()
  mesada.position.y = -4.6
  crearMesada(mesada, { ancho: 7.5, fondo: 3.4 })
  scene.add(mesada)

  const particulas = crearParticulas(scene, organos.centroHigado)
  const vellosidades = crearVellosidades(contenedor)

  // Etiquetas: primero los tramos del tubo, después los anexos.
  const iPancreas = TRAMOS.length + 2
  const rotulos = crearRotulos(contenedor, camera, [
    ...TRAMOS.map((t, i) => ({ texto: nombres[i], ancla: t.ancla, desp: DESP_TRAMO[i] })),
    { texto: 'Hígado', ancla: new THREE.Vector3(-1.9, 2.95, 0), desp: DESP_HIGADO },
    { texto: 'Vesícula · tocala', ancla: new THREE.Vector3(-1.25, 0.95, 2.2), desp: DESP_HIGADO },
    { texto: 'Páncreas', ancla: new THREE.Vector3(0.1, 1.0, 0.9), desp: DESP_PANCREAS },
  ], MAX_BOCADOS)

  // Click sobre la vesícula (sin confundirlo con arrastrar la cámara).
  const rayo = new THREE.Raycaster()
  const puntero = new THREE.Vector2()
  let alTocarVesicula = () => {}
  let inicio = { x: 0, y: 0 }
  const tocaVesicula = (e: PointerEvent) => {
    puntero.set((e.offsetX / contenedor.clientWidth) * 2 - 1, -(e.offsetY / contenedor.clientHeight) * 2 + 1)
    rayo.setFromCamera(puntero, camera)
    return rayo.intersectObject(organos.vesicula).length > 0
  }
  renderer.domElement.addEventListener('pointerdown', (e) => (inicio = { x: e.clientX, y: e.clientY }))
  renderer.domElement.addEventListener('pointerup', (e) => {
    if (Math.hypot(e.clientX - inicio.x, e.clientY - inicio.y) < 5 && tocaVesicula(e)) alTocarVesicula()
  })
  renderer.domElement.addEventListener('pointermove', (e) => {
    renderer.domElement.style.cursor = tocaVesicula(e) ? 'pointer' : ''
  })

  // Vista explotada: `f` va de 0 (normal) a 1 (explotada) con suavizado exponencial.
  let f = 0
  let objetivo = 0
  let alejado = 1
  let relojPrevio = performance.now()
  let brillo = 0.05
  let primerCuadro = true
  let gramos: Record<Macro, number> = { carbos: 1, proteinas: 1, grasas: 1 }
  const destino = new THREE.Color()
  const base = new THREE.Vector3()
  const fin = new THREE.Vector3()

  function ubicarUniones() {
    const a = uniones.geometry.getAttribute('position') as THREE.BufferAttribute
    for (let i = 0; i < TRAMOS.length - 1; i++) {
      TRAMOS[i].curva.getPointAt(1, base).addScaledVector(DESP_TRAMO[i], f)
      TRAMOS[i + 1].curva.getPointAt(0, fin).addScaledVector(DESP_TRAMO[i + 1], f)
      a.setXYZ(i * 2, base.x, base.y, base.z)
      a.setXYZ(i * 2 + 1, fin.x, fin.y, fin.z)
    }
    a.needsUpdate = true
    ;(uniones.material as THREE.LineBasicMaterial).opacity = 0.5 * f
    uniones.visible = f > 0.01
  }

  return {
    setComida(g: Record<Macro, number>, cantidad: number) {
      gramos = g
      particulas.setComida(g, cantidad)
      vellosidades.setComida(g)
    },
    setVista: (explotada: boolean) => (objetivo = explotada ? 1 : 0),
    onVesicula: (cb: () => void) => (alTocarVesicula = cb),
    /** `estados[i]` es el bocado i (solo los que ya entraron). `ahora` es el reloj de animación (se frena en pausa). */
    dibujar(estados: Estado[], config: Config, ahora: number) {
      const ahoraReal = performance.now()
      const dt = Math.min((ahoraReal - relojPrevio) / 1000, 0.1)
      relojPrevio = ahoraReal
      f += (objetivo - f) * suavizar(dt, 5)
      if (Math.abs(objetivo - f) < 0.001) f = objetivo
      const k = 1 + ALEJAR_EXPLOTADA * f
      // Los límites del zoom escalan igual que la cámara: así OrbitControls no recorta el alejamiento y la vuelta es exacta.
      controles.minDistance = DISTANCIA.min * k
      controles.maxDistance = DISTANCIA.max * k
      camera.position.sub(controles.target).multiplyScalar(k / alejado).add(controles.target)
      alejado = k

      const viajando = estados.filter((e) => !e.terminado)
      const activos = new Set(viajando.map((e) => e.segmento))
      const enDelgado = activos.has(DELGADO)
      organos.tramos.forEach(({ material }, i) => {
        colorPh(phSegmento(i, config), destino)
        const paso = primerCuadro ? 1 : suavizar(dt, 4)
        material.emissive.lerp(destino, paso)
        material.emissiveIntensity = BRILLO_PH + (activos.has(i) ? BRILLO_ACTIVO : 0)
        material.color.lerp(destino.lerp(TEJIDO, 1 - (activos.has(i) ? FUERZA_PH_ACTIVO : FUERZA_PH)), paso)
      })
      primerCuadro = false
      ubicarUniones()

      organos.actualizar(f)
      organos.vesicula.material.emissiveIntensity = config.bilis ? 0.15 : 0
      organos.vesicula.material.color.set(config.bilis ? 0x6f9a3c : 0x4a4a40)
      brillo += ((enDelgado ? 0.5 : 0.05) - brillo) * suavizar(dt, 4)
      organos.materialPancreas.emissiveIntensity = brillo

      particulas.ubicar(estados, f, ahora)
      rotulos.etiquetas(new Set<number>([...activos, ...(enDelgado ? [iPancreas] : [])]), f)
      rotulos.enzimas(
        Array.from({ length: MAX_BOCADOS }, (_, i) => {
          const e = estados[i]
          if (!e || e.terminado) return null
          const posicion = posicionEnTubo(e)
          return { segmento: e.segmento, punto: puntoEnTubo(posicion).add(despEnTubo(posicion, f)) }
        }),
        config,
      )
      rotulos.ubicar()
      const actividad = {} as Record<Macro, number>
      for (const m of MACROS) {
        // Solo lo digerido de los bocados que están en el delgado: es lo que pasa por las vellosidades.
        const digerido = viajando.filter((e) => e.segmento === DELGADO).reduce((s, e) => s + e.nutrientes[m].digerido, 0)
        actividad[m] = Math.min(1, (digerido / gramos[m]) * 4)
      }
      vellosidades.actualizar(enDelgado, actividad, ahora)
      controles.update()
      render()
    },
  }
}
