import * as THREE from 'three'
import { conSombra } from '../../escena/estudio'
import { cargarPiezas, deformable, tejido, type Campo } from '../../escena/organos'
import urlCorazon from '../../modelos/corazon-corte.glb?url'
import { MAGENTA_HEX, colorSangre } from './constantes'
import { SAO2, VFS, volumenVentriculo, type Config, type Derivados, type Estado } from './model'
import { AGUJERO, CORAZON, VALVULAS } from './trayecto'

/** Volumen (mL) con el que el modelo queda en su tamaño original: el VFD de reposo. */
const VOLUMEN_BASE = VFS + 70
const VALVULA_HEX = 0xf0dfc8
/** Cuánto tiñe la sangre la cara interna de cada cavidad. */
const TINTE = 0.5
/** Medio largo (X) del túnel del tabique. */
const TUNEL = 0.36

const suave = THREE.MathUtils.smoothstep
const v = (x: number, y: number, z = -0.12) => new THREE.Vector3(x, y, z)

/** La cavidad se achica hacia su eje (de `a` a `b`): fuerte adentro, poco en la cara de afuera, así la pared engrosa. */
function contrae(a: THREE.Vector3, b: THREE.Vector3, adentro: number, afuera: number): Campo {
  const eje = new THREE.Line3(a, b)
  const q = new THREE.Vector3()
  return (p, d) => {
    eje.closestPointToPoint(p, true, q)
    d.copy(q).sub(p).multiplyScalar(1 - suave(p.distanceTo(q), adentro, afuera))
  }
}
const CAVIDADES = [
  contrae(v(0.6, 1.25), v(0.1, -0.35), 0.3, 1.0),
  contrae(v(-0.76, 1.05), v(-0.52, -0.45), 0.35, 0.95),
  contrae(v(0.55, 2.25), v(0.6, 2.5), 0.4, 1.0),
  contrae(v(-0.7, 2.05), v(-0.65, 2.3), 0.4, 1.0),
]

/** Las hojas de una válvula se juntan en su centro: nada en el anillo, todo en el borde libre. */
const cierraHojas = (centro: THREE.Vector3, anillo: number, borde: number): Campo => (p, d) => d.set((centro.x - p.x) * suave(anillo - p.y, 0, anillo - borde) * 0.92, 0, 0)
function cierraCopas(centro: THREE.Vector3, flujo: THREE.Vector3): Campo {
  const eje = flujo.clone().normalize()
  return (p, d) => {
    d.copy(p).sub(centro)
    const avance = d.dot(eje)
    d.addScaledVector(eje, -avance).multiplyScalar(-0.75 * suave(avance, -0.2, 0.3))
  }
}
const CIERRES: Record<string, Campo> = {
  tricuspide: cierraHojas(VALVULAS.tricuspide, 1.5, 1.05),
  mitral: cierraHojas(VALVULAS.mitral, 1.66, 1.24),
  pulmonar: cierraCopas(VALVULAS.pulmonar, new THREE.Vector3(0.05, 1, 0.15)),
  aortica: cierraCopas(VALVULAS.aortica, new THREE.Vector3(0.05, 1, 0.15)),
}

/** Un corazón real abierto por la mitad: cavidades que se llenan y vacían, cuatro válvulas y el tabique (con su agujero, si lo hay). */
export function crearCorazon(scene: THREE.Scene) {
  /** Centro (y, z), radio y medio largo del túnel; compartido por todo lo que el agujero atraviesa. */
  const hueco = { value: new THREE.Vector4(AGUJERO.y, AGUJERO.z, 0, TUNEL) }
  const perforado = (material: THREE.Material) => {
    const previo = material.onBeforeCompile
    material.onBeforeCompile = (s, renderer) => {
      previo.call(material, s, renderer)
      s.uniforms.uHueco = hueco
      s.fragmentShader = s.fragmentShader
        .replace('void main() {', 'uniform vec4 uHueco;\nvoid main() {')
        .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\nif (abs(vTejido.x - (${AGUJERO.x.toFixed(2)})) < uHueco.w && distance(vTejido.yz, uHueco.xy) < uHueco.z) discard;`)
    }
    material.customProgramCacheKey = () => 'tejido-hueco'
    return material
  }

  const auricula = { color: 0xc98078, mancha: 0x9a4a44, grano: 3.2, relieve: 0.016 }
  const ventriculo = { color: 0xb04a42, mancha: 0x8a302b, grano: 4.5, relieve: 0.02, fibras: [1, 0.6, 1] as [number, number, number] }
  const cavidad = { ad: tejido(auricula), ai: tejido(auricula), vd: tejido(ventriculo), vi: tejido(ventriculo) }
  const base = { ad: new THREE.Color(auricula.color), ai: new THREE.Color(auricula.color), vd: new THREE.Color(ventriculo.color), vi: new THREE.Color(ventriculo.color) }
  // La cara del corte: carne con las fibras a la vista.
  const corte = tejido({ color: 0xa23530, mancha: 0xb9524a, grano: 9, relieve: 0.012, fibras: [1, 0.45, 1], roughness: 0.45 })
  const corteAuricula = tejido({ color: 0xb9564f, mancha: 0xc97468, grano: 7, relieve: 0.01, roughness: 0.45 })
  const valvula = tejido({ color: VALVULA_HEX, mancha: 0xdcbfa2, grano: 4, relieve: 0.006, roughness: 0.4 })
  const mitral = tejido({ color: VALVULA_HEX, mancha: 0xdcbfa2, grano: 4, relieve: 0.006, roughness: 0.4 })
  const papilar = tejido({ color: 0xcf8a78, mancha: 0x9a4a40, grano: 4, relieve: 0.014, fibras: [1, 0.3, 1] })
  const materiales: Record<string, THREE.Material> = {
    ...cavidad, tabique: perforado(tejido(ventriculo)), papilares: papilar, papilaresCorte: corte, viCorte: corte, vdCorte: corte, tabiqueCorte: corte,
    adCorte: corteAuricula, aiCorte: corteAuricula, mitral, mitralCorte: mitral, tricuspide: valvula, tricuspideCorte: valvula, aortica: valvula, pulmonar: valvula,
  }
  for (const m of [cavidad.vd, cavidad.vi, corte]) perforado(m)

  const mover: { f: (k: number[]) => void; valvula?: string }[] = []
  void cargarPiezas(urlCorazon, new THREE.Matrix4().makeScale(CORAZON.escala, CORAZON.escala, CORAZON.escala).setPosition(0, CORAZON.y, 0)).then((piezas) => {
    for (const [nombre, geometria] of Object.entries(piezas)) {
      const pieza = new THREE.Mesh(geometria, materiales[nombre])
      pieza.frustumCulled = false
      scene.add(conSombra(pieza))
      const cierre = nombre.replace('Corte', '')
      mover.push(cierre in CIERRES ? { f: deformable(geometria, [...CAVIDADES, CIERRES[cierre]]), valvula: cierre } : { f: deformable(geometria, CAVIDADES) })
    }
  })

  // El túnel del agujero, con su borde marcado.
  const defecto = new THREE.Group()
  const pared = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, TUNEL * 1.1, 40, 1, true), tejido({ color: 0xc4527e, mancha: 0x8c2c50, grano: 4, relieve: 0.01 }))
  pared.rotation.z = Math.PI / 2
  const aros = [-1, 1].map((lado) => {
    const aro = new THREE.Mesh(new THREE.TorusGeometry(1, 0.09, 12, 48), new THREE.MeshBasicMaterial({ color: MAGENTA_HEX, toneMapped: false }))
    aro.rotation.y = Math.PI / 2
    aro.position.x = lado * TUNEL * 0.55
    return aro
  })
  defecto.position.copy(AGUJERO)
  defecto.add(pared, ...aros)
  scene.add(defecto)

  /** Cuánto está abierta cada válvula (0 a 1). */
  const abierta: Record<string, number> = { tricuspide: 0, mitral: 0, pulmonar: 0, aortica: 0 }
  const color = new THREE.Color()
  const tenir = (cual: keyof typeof cavidad, sangre: THREE.Color) => cavidad[cual].color.copy(base[cual]).lerp(sangre, TINTE)

  return {
    /** `fase`: del latido (0 a 1); `dt`: segundos reales (0 en pausa). */
    actualizar(c: Config, d: Derivados, e: Estado, fase: number, dt: number) {
      const fs = (d.sistole * c.frecuencia) / 60
      const sistole = fase < fs
      // Un ventrículo muy agrandado (por un defecto grave) no se dibuja más grande que esto.
      const cubo = (volumen: number) => Math.min(Math.cbrt(volumen / VOLUMEN_BASE), 1.4)
      const vi = cubo(volumenVentriculo(fase, c.frecuencia, d.expulsa))
      const vd = cubo(volumenVentriculo(fase, c.frecuencia, (d.pulmones * 1000) / c.frecuencia))
      // La aurícula se contrae justo antes de la sístole.
      const x = (fase - fs) / (1 - fs)
      const patada = 0.16 * (x > 0.8 ? Math.sin((Math.PI * (x - 0.8)) / 0.2) : 0)

      const fuga = c.defecto === 'valvula' ? Math.min(0.85, c.gravedad * 1.4) : 0
      const objetivo: Record<string, number> = { tricuspide: sistole ? 0 : 1, mitral: sistole ? fuga : 1, pulmonar: sistole ? 1 : 0, aortica: sistole ? 1 : 0 }
      for (const k in abierta) abierta[k] += (objetivo[k] - abierta[k]) * Math.min(dt * 18, 1)
      const valores = [1 - vi, 1 - vd, patada, patada]
      for (const { f, valvula: cual } of mover) f(cual ? [...valores, 1 - abierta[cual]] : valores)
      mitral.color.set(c.defecto === 'valvula' ? MAGENTA_HEX : VALVULA_HEX)

      const radio = c.defecto === 'tabique' ? 0.07 + 0.2 * c.gravedad : 0
      hueco.value.z = radio
      defecto.visible = radio > 0
      if (radio > 0) {
        pared.scale.set(radio, 1, radio)
        aros.forEach((a) => a.scale.setScalar(radio))
      }

      tenir('ad', colorSangre(e.svo2, color))
      tenir('vd', colorSangre(d.satPulmonar, color))
      tenir('ai', colorSangre(SAO2, color))
      tenir('vi', color)
    },
  }
}
