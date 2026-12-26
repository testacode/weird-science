import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { encuadrarEntreHuds } from '../../escena/encuadre'
import { crearEscenario } from '../../escena/escenario'
import { conSombra, crearMesada, iluminarEstudio } from '../../escena/estudio'
import { cobre, pintado } from '../../escena/materiales'
import { crearPildoras } from '../../escena/pildoras'
import { MAX_LAMPARAS, type Config, type Resultado } from './model'
import { crearInterruptor, crearLamparita, crearPila } from './piezas'
import { BY, X_CORTO, X_INTERRUPTOR, XB, ZB, ZF, mediaLargoPila, trazado, xLampara, type Arista } from './trazado'

const COLOR_ELECTRON = new THREE.Color(0x3fb4ff)
const COLOR_MAGENTA = 0xff5fa2
const MAX_ELECTRONES = 400
const ELECTRONES_POR_UNIDAD = 2.6
/** Unidades por segundo por amperio, con tope: el corto no puede ser una mancha. */
const VELOCIDAD_POR_AMPERIO = 6
const VELOCIDAD_MAX = 16
/** Ancho (en unidades de la mesada) que tiene que entrar entre los dos HUD. */
const ANCHO_MAQUETA = 9.8
/** Aire (px) entre la maqueta y los HUD. */
const MARGEN_HUECO = 20
const ELEVACION = (46 * Math.PI) / 180

const FILAMENTO_FRIO = new THREE.Color(0x3a2a20)
const LUZ_BAJA = new THREE.Color(0xff5a1a)
const LUZ_ALTA = new THREE.Color(0xffc566)
const LUZ_BLANCA = new THREE.Color(0xfff2d0)

export type Accion = { tipo: 'lampara'; indice: number } | { tipo: 'interruptor' }

export function crearEscena(contenedor: HTMLElement) {
  // La cámara queda más lejos que en el digestivo: la niebla por defecto apagaría la maqueta.
  const { scene, camera, renderer, render } = crearEscenario(contenedor, { realista: true, bloom: 0.3, niebla: { cerca: 32, lejos: 70 } })
  // Estudio a media luz: se tiene que notar cuánto alumbra cada lamparita.
  iluminarEstudio(scene, renderer, { alcance: 8, luz: 0.62 })
  crearMesada(scene, { ancho: 15, fondo: 8.6, x: -0.4 })

  const objetivo = new THREE.Vector3(-0.9, 0.5, 0.2)
  const controles = new OrbitControls(camera, renderer.domElement)
  controles.target.copy(objetivo)
  controles.enableDamping = true
  controles.enablePan = false
  controles.minDistance = 7
  controles.maxDistance = 30
  controles.maxPolarAngle = Math.PI * 0.46
  let movida = false
  controles.addEventListener('start', () => (movida = true))
  // Con la cámara movida por el usuario, solo se recentra el cuadro (sin pisarle el zoom).
  encuadrarEntreHuds(camera, contenedor, ({ libre, alto }) => {
    if (movida) return
    const tan = Math.tan((camera.fov * Math.PI) / 360)
    const d = Math.max((ANCHO_MAQUETA * alto) / (Math.max(libre - MARGEN_HUECO, 380) * 2 * tan), 12)
    camera.position.copy(objetivo).add(new THREE.Vector3(0, Math.sin(ELEVACION), Math.cos(ELEVACION)).multiplyScalar(d))
  })

  // --- Piezas ---
  let voltajePila: number | null = null
  let pila = new THREE.Group()
  scene.add(pila)
  const interruptor = crearInterruptor()
  interruptor.grupo.position.set(X_INTERRUPTOR, 0, ZF)
  interruptor.grupo.userData.accion = { tipo: 'interruptor' } satisfies Accion
  scene.add(interruptor.grupo)
  const lamparas = Array.from({ length: MAX_LAMPARAS }, (_, i) => {
    const l = crearLamparita()
    l.grupo.userData.accion = { tipo: 'lampara', indice: i } satisfies Accion
    scene.add(l.grupo)
    return { ...l, presente: true, brillo: 0, objetivo: 0, quita: 0, quitaObjetivo: 0 }
  })
  const clickeables = [interruptor.grupo, ...lamparas.map((l) => l.grupo)]

  // --- Cables y electrones (una InstancedMesh para todos) ---
  const cables = new THREE.Group()
  scene.add(cables)
  const materialCable = cobre()
  const materialCorto = pintado(COLOR_MAGENTA, { emissive: COLOR_MAGENTA, emissiveIntensity: 0.25 })
  const electrones = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 16, 12), new THREE.MeshBasicMaterial({ toneMapped: false }), MAX_ELECTRONES)
  electrones.frustumCulled = false
  scene.add(electrones)
  let aristas: Arista[] = []
  let velocidades: number[] = []
  let arista: number[] = []
  let avance: number[] = []
  let claveTrazado = ''

  function reconstruirCables(config: Config) {
    cables.children.forEach((m) => (m as THREE.Mesh).geometry.dispose())
    cables.clear()
    aristas = trazado(config.conexion, config.cantidad, config.voltaje, config.corto)
    arista = []
    avance = []
    aristas.forEach((a, k) => {
      const m = new THREE.Mesh(new THREE.TubeGeometry(a.curva, Math.ceil(a.curva.largo * 10), 0.05, 14, false), a.peligro ? materialCorto : materialCable)
      cables.add(conSombra(m))
      const n = Math.max(2, Math.round(a.curva.largo * ELECTRONES_POR_UNIDAD))
      for (let i = 0; i < n && arista.length < MAX_ELECTRONES; i++) {
        arista.push(k)
        avance.push(((i + Math.random() * 0.3) / n) * a.curva.largo)
      }
    })
    electrones.count = arista.length
    for (let i = 0; i < arista.length; i++) electrones.setColorAt(i, COLOR_ELECTRON)
    if (electrones.instanceColor) electrones.instanceColor.needsUpdate = true
  }

  // --- Etiquetas HTML ancladas a las piezas ---
  const rotulos = crearPildoras(contenedor, camera)
  const pildoras = {
    pila: rotulos.crear('', { ancla: new THREE.Vector3(XB, 1.35, 0) }),
    mas: rotulos.crear('+'),
    menos: rotulos.crear('−'),
    interruptor: rotulos.crear('', { ancla: new THREE.Vector3(X_INTERRUPTOR, 1.1, ZF) }),
    lamparas: lamparas.map(() => rotulos.crear('', { clase: 'luz' })),
    corto: rotulos.crear('Sin carga', { clase: 'peligro', ancla: new THREE.Vector3(X_CORTO + 0.5, 0.5, 0) }),
  }

  // --- Click sobre el interruptor y las lamparitas (sin confundirlo con arrastrar la cámara) ---
  const rayo = new THREE.Raycaster()
  const puntero = new THREE.Vector2()
  let alTocar: (a: Accion) => void = () => {}
  let inicio = { x: 0, y: 0 }
  function accionEn(e: PointerEvent): Accion | null {
    puntero.set((e.offsetX / contenedor.clientWidth) * 2 - 1, -(e.offsetY / contenedor.clientHeight) * 2 + 1)
    rayo.setFromCamera(puntero, camera)
    const hit = rayo.intersectObjects(clickeables, true)[0]
    for (let o: THREE.Object3D | null = hit?.object ?? null; o; o = o.parent) if (o.userData.accion) return o.userData.accion as Accion
    return null
  }
  renderer.domElement.addEventListener('pointerdown', (e) => (inicio = { x: e.clientX, y: e.clientY }))
  renderer.domElement.addEventListener('pointerup', (e) => {
    const a = Math.hypot(e.clientX - inicio.x, e.clientY - inicio.y) < 5 ? accionEn(e) : null
    if (a) alTocar(a)
  })
  renderer.domElement.addEventListener('pointermove', (e) => {
    renderer.domElement.style.cursor = accionEn(e) ? 'pointer' : ''
  })

  let anguloPalanca = 0
  let anguloObjetivo = 0
  const matriz = new THREE.Matrix4()
  const pos = new THREE.Vector3()
  const giro = new THREE.Quaternion()
  const escala = new THREE.Vector3()
  const colorLuz = new THREE.Color()
  let previo = 0

  return {
    onTocar: (cb: (a: Accion) => void) => (alTocar = cb),
    /** Aplica un cambio de configuración: reconstruye lo que haga falta y fija los objetivos de animación. */
    aplicar(config: Config, r: Resultado, textos: { pila: string; lamparas: string[]; interruptor: string }) {
      if (config.voltaje !== voltajePila) {
        scene.remove(pila)
        pila.traverse((o) => o instanceof THREE.Mesh && o.geometry.dispose())
        pila = crearPila(config.voltaje)
        pila.position.x = XB
        scene.add(pila)
        voltajePila = config.voltaje
        const hl = mediaLargoPila(config.voltaje)
        pildoras.mas.ancla.set(XB, BY + 0.6, -hl - 0.1)
        pildoras.menos.ancla.set(XB, BY + 0.6, hl + 0.1)
      }
      const clave = `${config.conexion}-${config.cantidad}-${config.voltaje}-${config.corto}`
      if (clave !== claveTrazado) {
        reconstruirCables(config)
        claveTrazado = clave
      }
      velocidades = aristas.map((a) => Math.min(a.corriente(r) * VELOCIDAD_POR_AMPERIO, VELOCIDAD_MAX))
      lamparas.forEach((l, i) => {
        // El grupo siempre queda visible: sacar una PointLight de la escena recompilaría los shaders.
        l.presente = i < config.cantidad
        l.grupo.children.forEach((c) => c !== l.luz && (c.visible = l.presente))
        const x = xLampara(i, config.cantidad)
        const z = config.conexion === 'serie' ? ZB : 0
        l.grupo.position.set(x, 0, z)
        const p = pildoras.lamparas[i]
        p.ancla.set(x, (config.conexion === 'serie' ? 2.15 : 2.5) + (i % 2) * 0.75, z)
        l.objetivo = r.lamparas[i].brillo
        l.quitaObjetivo = config.sacadas[i] ? 1 : 0
        p.texto(textos.lamparas[i])
        p.el.classList.toggle('activa', r.lamparas[i].brillo > 0.02)
        p.el.hidden = i >= config.cantidad
      })
      anguloObjetivo = config.cerrado ? 0 : 0.75
      pildoras.pila.texto(textos.pila)
      pildoras.interruptor.texto(textos.interruptor)
      pildoras.corto.el.hidden = !config.corto
    },
    dibujar(ahora: number) {
      const dt = Math.min(ahora - previo, 0.1)
      previo = ahora
      const suavizar = (tau: number) => 1 - Math.exp(-dt / tau)

      lamparas.forEach((l) => {
        l.brillo += (l.objetivo - l.brillo) * suavizar(0.18)
        l.quita += (l.quitaObjetivo - l.quita) * suavizar(0.12)
        const b = Math.min(l.brillo, 4)
        const t = Math.min(b / 1.2, 1)
        colorLuz.copy(LUZ_BAJA).lerp(LUZ_ALTA, t).lerp(LUZ_BLANCA, Math.min(Math.max(b - 1.3, 0) / 1.5, 1))
        l.vidrio.emissive.copy(colorLuz)
        l.vidrio.emissiveIntensity = Math.pow(b, 0.75) * 0.47
        l.filamento.color.copy(FILAMENTO_FRIO).lerp(colorLuz, Math.min(b * 3, 1)).multiplyScalar(1 + b)
        l.luz.color.copy(colorLuz)
        l.luz.intensity = Math.pow(b, 0.8) * 9 * (1 - l.quita)
        l.bombilla.visible = l.presente && l.quita < 0.98
        l.bombilla.position.y = 0.3 + l.quita * 1.2
        l.bombilla.scale.setScalar(Math.max(1 - l.quita, 0.001))
      })

      anguloPalanca += (anguloObjetivo - anguloPalanca) * suavizar(0.08)
      interruptor.palanca.rotation.z = anguloPalanca

      for (let i = 0; i < arista.length; i++) {
        const a = aristas[arista[i]]
        avance[i] = (avance[i] + velocidades[arista[i]] * dt) % a.curva.largo
        a.curva.getPoint(avance[i] / a.curva.largo, pos)
        matriz.compose(pos, giro, escala.setScalar(0.075))
        electrones.setMatrixAt(i, matriz)
      }
      electrones.instanceMatrix.needsUpdate = true

      rotulos.ubicar()
      controles.update()
      render()
    },
  }
}
