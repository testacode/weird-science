import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { conSombra, crearMesada } from '../../escena/estudio'
import { acero } from '../../escena/materiales'
import { cargarPiezas, tejido } from '../../escena/organos'
import urlPulmones from '../../modelos/pulmones.glb?url'
import { AMBAR_HEX, MAGENTA_HEX, colorSangre } from './constantes'
import { ACTIVIDADES, SAO2, type Derivados, type Estado } from './model'
import { tramo, type Zona } from './trayecto'

const MESADA_Y = -3.85
const PULMONES = { escala: 9.4, y: 4.35, separa: 0.35 }
/** Capilares finos que acompañan al camino principal de cada lecho. */
const CAPILARES = 7

/** Tubo que sigue el camino de la sangre, con el radio que da `radio` a lo largo (0 a 1). */
function tubo(zona: Zona, radio: (u: number) => number, material: THREE.Material) {
  const { curva } = tramo(zona)
  const [largo, lados] = [140, 20]
  const g = new THREE.TubeGeometry(curva, largo, 1, lados, false)
  const p = g.attributes.position
  const centro = new THREE.Vector3()
  const q = new THREE.Vector3()
  for (let i = 0; i <= largo; i++) {
    curva.getPointAt(i / largo, centro)
    for (let j = 0; j <= lados; j++) {
      const k = i * (lados + 1) + j
      q.fromBufferAttribute(p, k).sub(centro).multiplyScalar(radio(i / largo)).add(centro)
      p.setXYZ(k, q.x, q.y, q.z)
    }
  }
  return new THREE.Mesh(g, material)
}

/** Los grandes vasos (translúcidos, para ver pasar la sangre), con su color según la saturación. */
function crearVasos(scene: THREE.Scene) {
  const vaso = (zona: Zona, desde: number, hasta: number) => {
    const material = tejido({ color: 0xffffff, grano: 2, relieve: 0.004, opacity: 0.1, canto: 0.8, roughness: 0.3 })
    const malla = tubo(zona, (u) => THREE.MathUtils.lerp(desde, hasta, THREE.MathUtils.smoothstep(u, 0.1, 0.6)), material)
    malla.renderOrder = 2
    scene.add(malla)
    return material
  }
  const vena = vaso('vena', 0.16, 0.24)
  const arteriaPulmonar = vaso('arteriaPulmonar', 0.34, 0.16)
  const venaPulmonar = vaso('venaPulmonar', 0.15, 0.2)
  const aorta = vaso('aorta', 0.34, 0.17)
  const color = new THREE.Color()
  return {
    colorear(svo2: number, satPulmonar: number) {
      vena.color.copy(colorSangre(svo2, color))
      arteriaPulmonar.color.copy(colorSangre(satPulmonar, color))
      venaPulmonar.color.copy(colorSangre(SAO2, color))
      aorta.color.copy(color)
    },
  }
}

/** Lecho de capilares: hilos finos enredados alrededor del camino, que pasan de un color de la sangre al otro. */
function crearLecho(scene: THREE.Scene, zona: Zona, ancho: number) {
  const { curva } = tramo(zona)
  const material = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.35, clearcoat: 0.5 })
  const mallas = Array.from({ length: CAPILARES }, (_, n) => {
    const puntos = Array.from({ length: 41 }, (_, i) => {
      const u = i / 40
      const abre = Math.sin(Math.PI * u) * ancho
      const a = u * (17 + n * 3) + n * 2.4
      return curva.getPointAt(u).add(new THREE.Vector3(0.3 * Math.cos(a * 0.7), Math.sin(a), 0.7 * Math.cos(a)).multiplyScalar(abre))
    })
    const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(puntos), 260, 0.017, 6)
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3), 3))
    const malla = new THREE.Mesh(g, material)
    scene.add(conSombra(malla))
    return malla
  })
  const [desde, hasta, c] = [new THREE.Color(), new THREE.Color(), new THREE.Color()]
  let previo = [-1, -1]
  return (satEntra: number, satSale: number) => {
    // Repintar solo si cambió algo que se note.
    if (Math.abs(satEntra - previo[0]) + Math.abs(satSale - previo[1]) < 0.004) return
    previo = [satEntra, satSale]
    colorSangre(satEntra, desde)
    colorSangre(satSale, hasta)
    for (const { geometry } of mallas) {
      const color = geometry.attributes.color as THREE.BufferAttribute
      for (let i = 0; i < color.count; i++) {
        const u = geometry.attributes.uv.getX(i)
        c.copy(desde).lerp(hasta, THREE.MathUtils.smoothstep(u, 0.2, 0.75)).multiplyScalar(0.75).toArray(color.array, i * 3)
      }
      color.needsUpdate = true
    }
  }
}

/** Pulmones y cuerpo (con sus lechos de capilares), los vasos y el soporte de la maqueta. */
export function crearOrganos(scene: THREE.Scene) {
  const vasos = crearVasos(scene)
  const lechoPulmon = crearLecho(scene, 'pulmon', 0.42)
  const lechoCuerpo = crearLecho(scene, 'cuerpo', 0.3)

  const { escala, y, separa } = PULMONES
  void cargarPiezas(urlPulmones, new THREE.Matrix4().makeScale(escala, escala, escala).setPosition(0, y - 0.5 * escala, 0)).then((piezas) => {
    const material = tejido({ color: 0xe59a94, mancha: 0xb4555c, grano: 2.6, relieve: 0.01, opacity: 0.14, canto: 0.7, roughness: 0.38 })
    for (const [nombre, lado] of [['pulmonD', -1], ['pulmonI', 1]] as const) {
      const pulmon = new THREE.Mesh(piezas[nombre], material)
      pulmon.position.x = lado * separa
      pulmon.renderOrder = 3
      scene.add(pulmon)
    }
  })

  // El cuerpo: un bloque de músculo translúcido.
  const cuerpoMaterial = tejido({ color: 0x9a2f2c, mancha: 0xc4615a, grano: 2.4, relieve: 0.02, fibras: [0.6, 1.3, 1.3], emissive: AMBAR_HEX, emissiveIntensity: 0.1, opacity: 0.3, canto: 0.75 })
  const cuerpo = new THREE.Mesh(new RoundedBoxGeometry(6.2, 1.25, 1.1, 6, 0.3), cuerpoMaterial)
  cuerpo.position.set(0, -2.9, 0)
  cuerpo.renderOrder = 3

  const mesada = new THREE.Group()
  mesada.position.y = MESADA_Y
  crearMesada(mesada, { ancho: 8.4, fondo: 3.4 })
  // Varillas de acero que sostienen todo, como en una maqueta de museo.
  const metal = acero()
  const varilla = (x: number, z: number, desde: number, hasta: number) => {
    const v = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, hasta - desde, 16), metal)
    v.position.set(x, (desde + hasta) / 2, z)
    const pie = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.07, 32), metal)
    pie.position.set(x, MESADA_Y + 0.035, z)
    return [v, pie]
  }
  const soporte = [...varilla(0.1, -0.85, MESADA_Y, 2.4), ...varilla(-2.4, 0, MESADA_Y, -3.5), ...varilla(2.4, 0, MESADA_Y, -3.5)]
  scene.add(mesada, cuerpo, ...soporte.map(conSombra))

  const ambar = new THREE.Color(AMBAR_HEX)
  const alerta = new THREE.Color(MAGENTA_HEX)
  return {
    /** `t`: segundos reales (para el parpadeo cuando la sangre no alcanza). */
    actualizar(d: Derivados, e: Estado, t: number) {
      vasos.colorear(e.svo2, d.satPulmonar)
      lechoPulmon(d.satPulmonar, SAO2)
      lechoCuerpo(SAO2, e.svo2)
      // El cuerpo brilla ámbar con lo que pide; si no alcanza (o el corazón no da más), parpadea en magenta.
      const bien = d.alcanza && !d.sobrecarga
      const pide = d.vo2 / ACTIVIDADES.correr.vo2
      cuerpoMaterial.emissive.copy(bien ? ambar : alerta)
      cuerpoMaterial.emissiveIntensity = bien ? 0.5 * pide ** 2 : 0.25 + 0.25 * Math.sin(t * 6)
    },
  }
}
