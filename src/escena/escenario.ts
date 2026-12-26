// Base compartida por todos los labs: renderer, cámara, bloom y resize.
import * as THREE from 'three'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { ALTA } from '../ui/calidad'
import '../ui/captura'
import { Oclusion } from './oclusion'

export const FONDO = 0x07100f

export interface OpcionesEscenario {
  /** Intensidad del bloom (0 lo apaga). Bajarla si el brillo lava los colores. */
  bloom?: number
  /** Distancias (desde la cámara) donde empieza y termina la niebla. Alejarlas si la cámara queda lejos de la maqueta. */
  niebla?: { cerca: number; lejos: number }
  /** Lab con el selector de calidad gráfica: sombras, oclusión ambiental y antialias real en Alta; resolución reducida en Baja. */
  realista?: boolean
  /** Solo con `realista`: tamaño de la maqueta respecto de una mesada de ~11 unidades (electrostática trabaja en cm: 4). */
  escala?: number
  /** Solo con `realista`: sombra de contacto en Alta. Apagarla si nada se apoya en nada (los labs del espacio). */
  oclusion?: boolean
}

export function crearEscenario(contenedor: HTMLElement, { bloom: fuerzaBloom = 0.35, niebla = { cerca: 16, lejos: 34 }, realista = false, escala = 1, oclusion = true }: OpcionesEscenario = {}) {
  const renderer = new THREE.WebGLRenderer({ antialias: true })
  renderer.setPixelRatio(realista && !ALTA ? 1 : Math.min(window.devicePixelRatio, 2))
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.shadowMap.enabled = realista && ALTA
  // La maqueta es dibujo puro: se anuncia como imagen con el nombre del lab (el título de la página sin el sitio).
  renderer.domElement.setAttribute('role', 'img')
  renderer.domElement.setAttribute('aria-label', `Maqueta 3D: ${document.title.split(' · ')[0]}`)
  contenedor.prepend(renderer.domElement)

  const scene = new THREE.Scene()
  scene.background = new THREE.Color(FONDO)
  scene.fog = new THREE.Fog(FONDO, niebla.cerca, niebla.lejos)
  const camera = new THREE.PerspectiveCamera(40, 1, 0.1 * escala, 100 * escala)

  // OutputPass va último: aplica tone mapping y espacio de color.
  const composer = new EffectComposer(renderer)
  // El `antialias` del renderer no alcanza al buffer del composer: las muestras se piden acá.
  if (realista) composer.renderTarget1.samples = composer.renderTarget2.samples = ALTA ? 4 : 2
  composer.addPass(new RenderPass(scene, camera))
  if (realista && oclusion && ALTA) composer.addPass(new Oclusion(scene, camera, escala))
  const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), fuerzaBloom, 0.4, 0.85)
  composer.addPass(bloom)
  composer.addPass(new OutputPass())

  function ajustar() {
    const { clientWidth: w, clientHeight: h } = contenedor
    renderer.setSize(w, h)
    composer.setSize(w, h)
    bloom.resolution.set(w, h)
    camera.aspect = w / h
    camera.updateProjectionMatrix()
  }
  ajustar()
  window.addEventListener('resize', ajustar)

  return { scene, camera, renderer, render: () => composer.render() }
}
