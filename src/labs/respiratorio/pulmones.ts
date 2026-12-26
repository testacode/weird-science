import * as THREE from 'three'
import { conSombra } from '../../escena/estudio'
import { cargarPiezas, deformable, tejido, type Campo } from '../../escena/organos'
import urlCorazon from '../../modelos/corazon.glb?url'
import urlPulmones from '../../modelos/pulmones.glb?url'
import bronquios from './bronquios.json'
import { colorSangre, LATIDOS } from './constantes'
import type { Actividad } from './model'

/** Medidas de la maqueta (1 unidad ≈ 7 cm). */
export const GEO = { plinto: 0.5, base: 0.62, domo: 1.62, pulmonAlto: 3.3, carina: 3.47, traqueaTope: 5.95 }
/** Y del ápice de los pulmones (fijo: al inspirar se estiran hacia abajo, siguiendo al diafragma). */
const APICE = GEO.base + 3.98
/** Unidades por metro del modelo, que está en coordenadas del cuerpo (el ápice, a 0,615 m). */
const ESCALA = 14.5
const UBICAR = new THREE.Matrix4().makeScale(ESCALA, ESCALA, ESCALA).setPosition(0, APICE - 0.615 * ESCALA, 0)
/** Ancho y profundidad del diafragma en reposo. */
const DIAFRAGMA = { x: 1.86, z: 1.3 }

/** De 0 en la carina (la tráquea no se mueve) a 1 en la base de los pulmones. */
const hondura = (y: number) => THREE.MathUtils.clamp((GEO.carina - y) / (GEO.carina - (APICE - GEO.pulmonAlto)), 0, 1.1)
const baja: Campo = (p, d) => d.set(0, -hondura(p.y), 0)
/** El tórax se abre hacia los costados y adelante; cerca del eje, donde entran los bronquios, casi nada. */
const abre: Campo = (p, d) => {
  const lejos = THREE.MathUtils.smoothstep(Math.abs(p.x), 0.3, 1.2)
  d.set(p.x * lejos, 0, p.z * lejos)
}

const enMaqueta = (rama: number[][]) => rama.map((p) => new THREE.Vector3().fromArray(p).applyMatrix4(UBICAR))
/** Caminos del aire (carina, bronquios y punta de cada rama) de un lado, en la maqueta en reposo. */
export const RAMAS: Record<'-1' | '1', THREE.Vector3[][]> = {
  '-1': bronquios.D.map(enMaqueta),
  '1': bronquios.I.map(enMaqueta),
}

const vaso = (puntos: [number, number, number][], radio: number, material: THREE.Material) =>
  new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(puntos.map((p) => new THREE.Vector3(...p))), 40, radio, 14), material)

/** Domo del diafragma: músculo con las fibras hacia el tendón claro del centro, y una cúpula de cada lado. */
function crearDiafragma() {
  const g = new THREE.SphereGeometry(1, 96, 32, 0, Math.PI * 2, 0, Math.PI / 2)
  const p = g.attributes.position
  const colores = new Float32Array(p.count * 3)
  const [musculo, tendon, c] = [new THREE.Color(0xa8443c), new THREE.Color(0xe3bfa8), new THREE.Color()]
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)]
    // Hundido en el medio, donde apoya el corazón.
    p.setY(i, y * (1 - 0.22 * Math.exp(-((x / 0.3) ** 2))))
    const radio = Math.hypot(x, z)
    const fibra = 0.5 + 0.5 * Math.sin(Math.atan2(z, x) * 90)
    c.copy(musculo).multiplyScalar(0.82 + 0.25 * fibra).lerp(tendon, 1 - THREE.MathUtils.smoothstep(radio, 0.3, 0.62))
    c.toArray(colores, i * 3)
  }
  g.setAttribute('color', new THREE.BufferAttribute(colores, 3))
  g.computeVertexNormals()
  return new THREE.Mesh(g, tejido({ color: 0xffffff, vertexColors: true, mancha: 0x7c2a26, grano: 5, relieve: 0.01 }))
}

/** Maqueta del tórax: pulmones translúcidos con sus bronquios, tráquea, laringe, diafragma y corazón. */
export function crearPulmones(scene: THREE.Scene) {
  const plinto = new THREE.Mesh(new THREE.CylinderGeometry(1, 1.03, GEO.plinto, 96), new THREE.MeshPhysicalMaterial({ color: 0x14201e, roughness: 0.35, clearcoat: 0.6, clearcoatRoughness: 0.25 }))
  plinto.scale.set(2.5, 1, 1.75)
  plinto.position.y = GEO.plinto / 2
  const borde = new THREE.Mesh(new THREE.TorusGeometry(1, 0.008, 6, 96), new THREE.MeshBasicMaterial({ color: 0xc6f35e }))
  borde.rotation.x = Math.PI / 2
  borde.scale.set(2.5, 1.75, 1)
  borde.position.y = GEO.plinto
  const diafragma = crearDiafragma()
  diafragma.position.y = GEO.base - 0.1
  scene.add(conSombra(plinto), borde, conSombra(diafragma))

  // Vasos entre el corazón y cada pulmón: la sangre oscura va al pulmón y la viva vuelve.
  const oscura = tejido({ color: 0x5a1428, mancha: 0x3a0a18, relieve: 0.004 })
  const viva = tejido({ color: 0xff4a4a, mancha: 0x8a1616, relieve: 0.004 })
  const vasos = [
    vaso([[0.25, 3.0, 0.55], [0.22, 3.3, 0.35], [-0.2, 3.22, 0.12], [-0.72, 3.05, -0.05]], 0.1, oscura),
    vaso([[0.25, 3.0, 0.55], [0.3, 3.34, 0.32], [0.55, 3.36, 0.05], [0.85, 3.2, -0.15]], 0.1, oscura),
    vaso([[0.15, 2.65, 0], [-0.25, 2.72, 0.05], [-0.72, 2.72, 0]], 0.08, viva),
    vaso([[0.3, 2.7, 0], [0.6, 2.75, -0.05], [0.95, 2.72, -0.1]], 0.08, viva),
  ]
  scene.add(...vasos.map(conSombra))

  const corazon = new THREE.Group()
  const mover: ((k: number[]) => void)[] = []
  void cargarPiezas(urlPulmones, UBICAR).then((piezas) => {
    const pulmon = tejido({ color: 0xe59a94, mancha: 0xb4555c, grano: 2.2, relieve: 0.012, opacity: 0.2, canto: 0.78, roughness: 0.38, clearcoat: 0.8 })
    const bronquio = tejido({ color: 0xe3a596, mancha: 0xb9645c, grano: 4, relieve: 0.006 })
    const cartilago = tejido({ color: 0xf0e6d6, mancha: 0xd8c4ac, grano: 3, relieve: 0.004, clearcoat: 0.25 })
    const materiales: Record<string, THREE.Material> = { pulmonI: pulmon, pulmonD: pulmon, bronquiosI: bronquio, bronquiosD: bronquio, traquea: bronquio, cartilagoI: cartilago, cartilagoD: cartilago, anillos: cartilago, laringe: cartilago }
    for (const [nombre, geometria] of Object.entries(piezas)) {
      const pieza = new THREE.Mesh(geometria, materiales[nombre])
      pieza.frustumCulled = false
      if (materiales[nombre] === pulmon) pieza.renderOrder = 2
      scene.add(conSombra(pieza))
      if (!['traquea', 'anillos', 'laringe'].includes(nombre)) mover.push(deformable(geometria, [baja, abre]))
    }
  })
  void cargarPiezas(urlCorazon, UBICAR).then((piezas) => {
    const musculo = tejido({ color: 0xa63a34, mancha: 0xd9a27c, grano: 2.4, relieve: 0.014 })
    const auricula = tejido({ color: 0xb85a52, mancha: 0x8a332f, grano: 3, relieve: 0.014 })
    // Late alrededor de su centro.
    const centro = new THREE.Vector3(0.02, 0.476, 0.037).applyMatrix4(UBICAR)
    corazon.position.copy(centro)
    for (const nombre of ['ai', 'ad', 'vd', 'vi']) {
      piezas[nombre].translate(-centro.x, -centro.y, -centro.z)
      corazon.add(new THREE.Mesh(piezas[nombre], nombre.startsWith('a') ? auricula : musculo))
    }
    scene.add(conSombra(corazon))
  })

  let latido = 0
  let valores = [0, 0]
  const corrida = new THREE.Vector3()
  return {
    /**
     * `dy`: cuánto baja el diafragma (unidades). `ensancha`: cuánto se abre el tórax (1 = nada).
     * `spo2` tiñe la sangre; `dt` en segundos y 0 si está en pausa.
     */
    actualizar(dy: number, ensancha: number, spo2: number, actividad: Actividad, dt: number) {
      diafragma.scale.set(DIAFRAGMA.x * ensancha, Math.max(GEO.domo - dy, 0.2), DIAFRAGMA.z * ensancha)
      valores = [dy, ensancha - 1]
      mover.forEach((f) => f(valores))
      latido += (dt * LATIDOS[actividad] * Math.PI * 2) / 60
      corazon.scale.setScalar(1 - 0.06 * Math.max(0, Math.sin(latido)) ** 3)
      colorSangre(spo2, viva.color)
    },
    /** Lleva un punto de la maqueta en reposo a donde está ahora, con el pulmón inflado. */
    mover(p: THREE.Vector3) {
      const { x, y, z } = p
      baja(p, corrida)
      p.addScaledVector(corrida, valores[0])
      abre(corrida.set(x, y, z), corrida)
      return p.addScaledVector(corrida, valores[1])
    },
  }
}
