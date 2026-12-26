// El corte de la Tierra de un borde: capas, agua, zona de fusión, conducto y flechas de las placas.
import * as THREE from 'three'
import { conSombra } from '../../escena/estudio'
import { aguaViva, magma, mancha, roca } from '../../escena/naturaleza'
import { pintado } from '../../escena/materiales'
import { D, elipse, type Capa, type Geo, type Pt } from './geometria'
import { FUSION, type Borde } from './model'
import { rampa } from './nube'
import { crearRelieve } from './relieve'

const shape = (puntos: Pt[]) => new THREE.Shape(puntos.map(([x, y]) => new THREE.Vector2(x, y)))

function disponer(g: THREE.Object3D) {
  g.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return
    o.geometry.dispose()
    ;(Array.isArray(o.material) ? o.material : [o.material]).forEach((m: THREE.Material) => m.dispose())
  })
}

function flecha(largo: number): THREE.Group {
  const material = pintado(0xb4e04c, { emissive: 0xc6f35e, emissiveIntensity: 0.25 })
  const eje = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, largo, 10), material)
  eje.position.y = largo / 2
  const punta = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.4, 14), material)
  punta.position.y = largo + 0.2
  return new THREE.Group().add(eje, punta)
}

/** Cada capa en estratos; la astenósfera, además, con un resplandor sordo: está caliente pero es sólida. */
function materialCapa({ color, brillo = 0 }: Capa) {
  const [grano, estirado] = brillo ? [1.9, 1.1] : [1.5, 1.3]
  const material = roca({ color, mancha: new THREE.Color(color).multiplyScalar(0.68).getHex(), grano, fibras: [0.7, estirado, 0.7], relieve: 0.06, emissive: 0xff4a12, emissiveIntensity: brillo })
  if (!brillo) return material
  const previo = material.onBeforeCompile
  material.onBeforeCompile = (s, renderer) => {
    previo.call(material, s, renderer)
    // Más caliente cuanto más hondo, y a manchones.
    s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= smoothstep(-1.5, -6.5, vTejido.y) * smoothstep(0.75, 0.25, mantoTej);')
  }
  material.customProgramCacheKey = () => 'roca-caliente'
  return material
}

export function crearBloque(scene: THREE.Scene, borde: Borde, geo: Geo) {
  const grupo = new THREE.Group()
  scene.add(grupo)

  geo.capas.forEach((capa, i) => {
    const malla = new THREE.Mesh(new THREE.ExtrudeGeometry(shape(capa.puntos), { depth: D, bevelEnabled: false }), materialCapa(capa))
    // Cada capa un poco más adelante que la anterior: si no, las caras del corte pelean por el mismo plano.
    malla.position.z = -D + i * 0.004
    grupo.add(conSombra(malla))
  })
  grupo.add(conSombra(crearRelieve(borde)))
  if (geo.agua) {
    const { x0, x1, y0 } = geo.agua
    const costado = new THREE.MeshPhysicalMaterial({ color: 0x2f86a3, transparent: true, opacity: 0.5, roughness: 0.15, depthWrite: false })
    const arriba = aguaViva({ olas: 7, marejada: 0.03 })
    const agua = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, -y0, D), [costado, costado, arriba, costado, costado, costado])
    agua.position.set((x0 + x1) / 2, y0 / 2, -D / 2 + 0.03)
    grupo.add(agua)
  }

  // Todo lo que se "pinta" sobre el corte va apenas adelante del plano z = 0.
  const pintar = (geometria: THREE.BufferGeometry, material: THREE.ShaderMaterial, z: number) => {
    const malla = new THREE.Mesh(geometria, material)
    malla.position.z = z
    malla.renderOrder = 1
    grupo.add(malla)
    return material.uniforms.nivel
  }
  const zona = geo.fusion.length ? pintar(mancha(geo.fusion), magma({ vetas: true, grano: 2.6 }), 0.026) : null
  const conducto = geo.conducto.length
    ? pintar(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(geo.conducto.map(([x, y]) => new THREE.Vector3(x, y, 0))), 60, 0.055, 10), magma({ costra: 0, grano: 4 }), 0.03)
    : null
  const camara = geo.camara ? pintar(mancha(elipse(geo.camara.x, geo.camara.y, geo.camara.rx * 1.25, geo.camara.ry * 1.35, 40)), magma({ costra: 0.1, grano: 3.4 }), 0.09) : null

  const largo = 0.5 + FUSION[borde].velocidad * 0.2
  for (const f of geo.flechas) {
    const a = flecha(largo)
    const dir = new THREE.Vector3(...f.dir)
    a.position.set(...f.p).addScaledVector(dir, -largo / 2)
    a.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir)
    grupo.add(a)
  }

  return {
    /** `fusion` (0 → 1): la zona se prende primero, el conducto después y la cámara cuando llega el magma. */
    actualizar(fusion: number) {
      const produccion = FUSION[borde].produccion
      if (zona) zona.value = 0.95 * rampa(fusion, 0.05, 0.5) * Math.min(1, 0.6 + produccion)
      if (conducto) conducto.value = rampa(fusion, 0.35, 0.7)
      if (camara) camara.value = rampa(fusion, 0.6, 0.95)
    },
    quitar() {
      scene.remove(grupo)
      disponer(grupo)
    },
  }
}
export type Bloque = ReturnType<typeof crearBloque>
