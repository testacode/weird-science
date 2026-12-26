// Estudio de fotos para los labs realistas: iluminación de un estudio real (HDRI), luz principal con sombra y mesada de nogal.
import * as THREE from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js'
import urlEstudio from '../texturas/estudio.hdr?url'
import nogalColor from '../texturas/nogal-color.webp'
import nogalNormal from '../texturas/nogal-normal.webp'
import nogalRugosidad from '../texturas/nogal-rugosidad.webp'
import { ALTA } from '../ui/calidad'
import { FONDO } from './escenario'
import { esTransparente } from './oclusion'
import { cargarMapas, proyectarUV } from './texturas'

/** Brillo máximo de los focos del HDRI (1 = blanco). */
const TOPE_FOCO = 3

export interface OpcionesLuz {
  /** Medio ancho (unidades) de la zona con sombras. */
  alcance?: number
  /** La misma `escala` de `crearEscenario`. */
  escala?: number
  /** Intensidad de todo el estudio: bajarla si en el lab brilla algo propio (una lamparita, un láser). */
  luz?: number
}

/** Reflejos e iluminación ambiente, más la luz principal. */
export function iluminarEstudio(scene: THREE.Scene, renderer: THREE.WebGLRenderer, { escala = 1, alcance = 6 * escala, luz = 1 }: OpcionesLuz = {}) {
  const pmrem = new THREE.PMREMGenerator(renderer)
  scene.environmentIntensity = 0.75 * luz
  scene.environmentRotation.y = 3.3
  new HDRLoader().load(
    urlEstudio,
    (hdr) => {
      // Los focos del estudio llegan a miles: sin tope, su reflejo en el agua o el vidrio quema la imagen.
      const datos = hdr.image.data as Uint16Array
      const tope = THREE.DataUtils.toHalfFloat(TOPE_FOCO)
      for (let i = 0; i < datos.length; i++) if (i % 4 !== 3 && datos[i] > tope) datos[i] = tope
      scene.environment = pmrem.fromEquirectangular(hdr).texture
      hdr.dispose()
      pmrem.dispose()
    },
    undefined,
    () => {
      scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
    },
  )

  const principal = new THREE.DirectionalLight(0xfff1df, 3.4 * luz)
  principal.position.set(-2.6, 10, 2.6).multiplyScalar(escala)
  principal.castShadow = ALTA
  principal.shadow.mapSize.set(2048, 2048)
  principal.shadow.radius = 5
  principal.shadow.bias = -0.0004
  principal.shadow.normalBias = 0.02 * escala
  Object.assign(principal.shadow.camera, { left: -alcance, right: alcance, top: alcance, bottom: -alcance, near: escala, far: 26 * escala })
  // Hemisférica y no direccional: rellena las sombras sin dejar un destello en el agua y el vidrio.
  const relleno = new THREE.HemisphereLight(0xcfe4ff, 0x4a3a2c, 0.7 * luz)
  scene.add(principal, relleno)
}

/** Mesada de nogal con el filo lima de la marca. La tapa queda en y = 0. */
export function crearMesada(scene: THREE.Object3D, { ancho = 11, fondo = 5, x = 0, z = 0, escala = 1 } = {}) {
  const grueso = 0.4 * escala
  const madera = new THREE.MeshStandardMaterial({ ...cargarMapas(nogalColor, nogalNormal, nogalRugosidad), color: 0x7c7466 })
  const tapa = new THREE.Mesh(proyectarUV(new RoundedBoxGeometry(ancho, grueso, fondo, 5, 0.07 * escala), 0.28 / escala), madera)
  tapa.position.set(x, -grueso / 2, z)
  tapa.castShadow = tapa.receiveShadow = true
  const filo = new THREE.Mesh(new THREE.BoxGeometry(ancho - 0.3 * escala, 0.025 * escala, 0.02 * escala), new THREE.MeshBasicMaterial({ color: 0xc6f35e }))
  filo.position.set(x, -grueso / 2, z + fondo / 2)
  // Fondo de estudio: un resplandor suave a la altura de la maqueta, igual desde cualquier lado. Le da algo que
  // refractar al vidrio y al agua.
  const telon = new THREE.Mesh(
    new THREE.SphereGeometry(40 * escala, 48, 32),
    new THREE.ShaderMaterial({
      uniforms: { centro: { value: new THREE.Color(0x3f5553) }, borde: { value: new THREE.Color(FONDO) } },
      vertexShader: 'varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform vec3 centro; uniform vec3 borde; varying vec3 vDir; void main() { float h = normalize(vDir).y; gl_FragColor = vec4(mix(borde, centro, exp(-h * h * 9.0)), 1.0); }',
      side: THREE.BackSide,
      depthWrite: false,
    }),
  )
  telon.renderOrder = -1
  scene.add(tapa, filo, telon)
}

/** Todo lo macizo de `objeto` da y recibe sombra; el vidrio y lo que solo suma luz, no. */
export function conSombra<T extends THREE.Object3D>(objeto: T): T {
  objeto.traverse((o) => {
    if (o instanceof THREE.Mesh) o.castShadow = o.receiveShadow = !esTransparente(o)
  })
  return objeto
}
