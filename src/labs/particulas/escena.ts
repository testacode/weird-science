import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { numero } from '../../ui/formato'
import { encuadrarEntreHuds } from '../../escena/encuadre'
import { crearEscenario } from '../../escena/escenario'
import { conSombra, crearMesada, iluminarEstudio } from '../../escena/estudio'
import { crearPildoras } from '../../escena/pildoras'
import { N, RADIO, Y_BORDE, Y_SALA, crearDinamica } from './dinamica'
import { CERO_ABSOLUTO_C, T_TOPE_CALOR, T_TOPE_FRIO, type Config, type Lectura, type Sustancia } from './model'
import { COLOR_FASE, crearPlaca, crearTapa, crearTermometro, crearVaso } from './piezas'

const AMBAR = 0xffc857
const CIELO = 0x5ec8ff

const X_VASO = -0.3
const X_TERMO = 2.3
/** Altura de la mesada. */
const Y_MESADA = -0.47
const Y_TAPA_CERRADA = Y_BORDE + 0.1
const Y_TAPA_ABIERTA = 4.5
/** Ancho de la maqueta que tiene que entrar en el hueco libre entre los dos HUD. */
const ANCHO_MAQUETA = 6.4

export function crearEscena(contenedor: HTMLElement) {
  const { scene, camera, renderer, render } = crearEscenario(contenedor, { bloom: 0.15, realista: true })
  iluminarEstudio(scene, renderer, { luz: 0.8 })
  const controles = new OrbitControls(camera, renderer.domElement)
  controles.target.set(0.1, 1.5, 0)
  controles.enableDamping = true
  controles.minDistance = 6
  controles.maxDistance = 17
  controles.maxPolarAngle = Math.PI * 0.55

  // Cámara: que la maqueta entre en el hueco entre el HUD izquierdo y la consola derecha.
  encuadrarEntreHuds(camera, contenedor, ({ libre, alto }) => {
    const dist = Math.max(11.5, ANCHO_MAQUETA / ((Math.max(libre, 200) / alto) * 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))))
    camera.position.set(0.1, 2.9, dist)
  })

  const grupo = new THREE.Group()
  grupo.position.x = X_VASO
  scene.add(grupo)

  const mesa = new THREE.Group()
  mesa.position.y = Y_MESADA
  crearMesada(mesa, { ancho: 9.4, fondo: 5.6, x: 0.1 })
  const termo = crearTermometro()
  termo.grupo.position.set(X_TERMO, 0, 0.2)
  mesa.add(termo.grupo)
  scene.add(mesa)

  const placa = crearPlaca()
  const tapa = crearTapa()
  tapa.grupo.position.y = Y_TAPA_ABIERTA
  grupo.add(placa.grupo, tapa.grupo, crearVaso())

  // --- Partículas: una sola InstancedMesh, el color depende de la fase de cada una ---
  const din = crearDinamica()
  const bolitas = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 24, 16), new THREE.MeshPhysicalMaterial({ color: 0xe0e0e0, roughness: 0.4, clearcoat: 0.5, clearcoatRoughness: 0.25 }), N)
  bolitas.frustumCulled = false
  conSombra(bolitas)
  grupo.add(bolitas)
  const colorPorFase = COLOR_FASE.map((c) => new THREE.Color(c))
  const ultimaFase = new Int8Array(N).fill(-1)
  const matriz = new THREE.Matrix4()
  const pos = new THREE.Vector3()
  const giro = new THREE.Quaternion()
  const escala = new THREE.Vector3(RADIO, RADIO, RADIO)

  // --- Etiquetas HTML ancladas ---
  const pildoras = crearPildoras(contenedor, camera)
  const pTermo = pildoras.crear('', { ancla: new THREE.Vector3(X_TERMO, 3.55, 0.2) })
  const pPlaca = pildoras.crear('', { ancla: new THREE.Vector3(X_VASO, -0.62, 2.35) })
  const pTapa = pildoras.crear('', { ancla: new THREE.Vector3(X_VASO, 4.15, 0) })

  let avanceTapa = 0
  let anterior = performance.now()

  return {
    reiniciar: () => {
      din.reiniciar()
      ultimaFase.fill(-1)
    },
    dibujar(l: Lectura, sus: Sustancia, config: Config, potencia: number, ahora: number) {
      const dt = Math.min((ahora - anterior) / 1000, 0.1)
      anterior = ahora
      const s = ahora / 1000

      // Tapa: baja o sube con suavidad y el techo de las partículas la sigue.
      avanceTapa += ((config.tapa ? 1 : 0) - avanceTapa) * (1 - Math.exp(-6 * dt))
      if (Math.abs((config.tapa ? 1 : 0) - avanceTapa) < 0.002) avanceTapa = config.tapa ? 1 : 0
      const yTapa = Y_TAPA_ABIERTA + (Y_TAPA_CERRADA - Y_TAPA_ABIERTA) * avanceTapa
      tapa.grupo.position.y = yTapa
      tapa.grupo.visible = avanceTapa > 0
      const techo = avanceTapa > 0 ? Math.min(Y_SALA, yTapa - 0.05) : Y_SALA

      // Placa: ámbar al calentar, celeste al enfriar.
      placa.calor(potencia >= 0 ? AMBAR : CIELO, potencia === 0 ? 0 : 0.25 + Math.min(Math.abs(potencia) / 1000, 1) * 1.1)
      const ventea = config.tapa && avanceTapa === 1 && l.presion >= 1.98
      tapa.valvula.emissiveIntensity = ventea ? 0.6 + 0.4 * Math.sin(s * 14) : 0

      din.paso(dt, l, l.tempK, sus.tFusion - CERO_ABSOLUTO_C, techo, s)
      for (let i = 0; i < N; i++) {
        const f = din.fase[i]
        if (f !== ultimaFase[i]) {
          bolitas.setColorAt(i, colorPorFase[f])
          ultimaFase[i] = f
        }
        pos.set(din.x[i], din.y[i], din.z[i])
        matriz.compose(pos, giro, escala)
        bolitas.setMatrixAt(i, matriz)
      }
      bolitas.instanceMatrix.needsUpdate = true
      if (bolitas.instanceColor) bolitas.instanceColor.needsUpdate = true

      // Termómetro: la columna sube con la temperatura, entre el tope de frío y el de calor de la placa.
      const tMin = sus.tFusion - T_TOPE_FRIO
      const tMax = sus.tEbullicion + T_TOPE_CALOR
      termo.marcar(THREE.MathUtils.clamp((l.temp - tMin) / (tMax - tMin), 0, 1))

      pTermo.texto(`${numero(l.temp)} °C`)
      pPlaca.texto(potencia === 0 ? 'Placa apagada' : `Placa ${potencia > 0 ? 'calienta' : 'enfría'} · ${Math.abs(potencia)} W`)
      pPlaca.el.classList.toggle('activa', potencia !== 0)
      pTapa.el.hidden = avanceTapa <= 0.9
      pTapa.texto(`Tapa · ${numero(l.presion)} atm`)
      pTapa.el.classList.toggle('activa', ventea)
      pildoras.ubicar()

      controles.update()
      render()
    },
  }
}
