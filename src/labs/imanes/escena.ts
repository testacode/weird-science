import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { encuadrarEntreHuds } from '../../escena/encuadre'
import { crearEscenario } from '../../escena/escenario'
import { conSombra, crearMesada, iluminarEstudio } from '../../escena/estudio'
import { acero } from '../../escena/materiales'
import { crearPildoras } from '../../escena/pildoras'
import { crearCampo } from './campo'
import { aX, aZ } from './geometria'
import { crearImanes } from './imanes3d'
import { crearMuestra } from './muestra'
import type { Config } from './model'

/** Ancho (unidades de escena) que tiene que entrar entre los dos HUD: de A partido y separado a B lejos. */
const ANCHO_MAQUETA = 11.4
const MARGEN_HUECO = 20
const ELEVACION = (54 * Math.PI) / 180

export function crearEscena(contenedor: HTMLElement) {
  const { scene, camera, renderer, render } = crearEscenario(contenedor, { realista: true, bloom: 0.12, niebla: { cerca: 32, lejos: 70 } })
  iluminarEstudio(scene, renderer, { alcance: 8, luz: 0.85 })
  crearMesada(scene, { ancho: 15, fondo: 8.4 })

  const objetivo = new THREE.Vector3(0, 0, 0.15)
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

  // Regla de acero: una marca por cm sobre el borde de adelante, con 0 en el extremo derecho del imán A.
  const zRegla = aZ(-7.6)
  const chapa = conSombra(new THREE.Mesh(new RoundedBoxGeometry(12, 0.03, 0.62, 2, 0.012), acero({ roughness: 0.75, color: 0x6f7474 })))
  chapa.position.set(aX(2), 0.015, zRegla + 0.12)
  const marcas = Array.from({ length: 29 }, (_, i) => -12 + i)
  const regla = new THREE.InstancedMesh(new THREE.BoxGeometry(0.02, 0.01, 1), new THREE.MeshBasicMaterial({ color: 0x0b0f0e }), marcas.length)
  const m4 = new THREE.Matrix4()
  marcas.forEach((cm, i) => {
    const grande = cm % 5 === 0
    m4.compose(new THREE.Vector3(aX(cm), 0.028, zRegla - 0.19 + (grande ? 0.15 : 0.07)), new THREE.Quaternion(), new THREE.Vector3(1, 1, grande ? 0.3 : 0.14))
    regla.setMatrixAt(i, m4)
  })
  scene.add(chapa, regla)

  // --- Piezas, campo y rótulos ---
  const rotulos = crearPildoras(contenedor, camera)
  for (const cm of [0, 5, 10, 15]) rotulos.crear(`${cm} cm`, { ancla: new THREE.Vector3(aX(cm), 0.02, zRegla + 0.45), clase: 'regla' })
  const imanes = crearImanes(scene, rotulos)
  const muestra = crearMuestra(scene, (t) => rotulos.crear(t, { clase: 'muestra' }))
  const campo = crearCampo(scene)

  let previo = 0
  return {
    aplicar(c: Config) {
      imanes.actualizar(c)
      muestra.actualizar(c)
      campo.actualizar(c)
    },
    dibujar(ahora: number) {
      const dt = Math.min(Math.max(ahora - previo, 0), 0.1)
      previo = ahora
      campo.animar(dt)
      rotulos.ubicar()
      controles.update()
      render()
    },
  }
}
