// Las cuatro superficies que devuelven el sonido, en el sistema del eje: la cara que mira a la fuente está en x = 0.
import * as THREE from 'three'
import { acero, laton } from '../../escena/materiales'
import { roca } from '../../escena/naturaleza'
import { ruido } from '../../escena/ruido'
import type { SuperficieId } from './model'
import { ANCHO_MAR, FONDO_MAR, PISO, Y_FONDO, Y_MAR } from './piezas'

const LARGO_PARED = 6
const ALTO_PARED = 3.6

/** Deforma cada vértice según dónde está (los que comparten lugar se mueven juntos, así no se abren las aristas). */
function esculpir(g: THREE.BufferGeometry, mover: (p: THREE.Vector3) => void) {
  const posicion = g.attributes.position as THREE.BufferAttribute
  const p = new THREE.Vector3()
  for (let i = 0; i < posicion.count; i++) {
    mover(p.fromBufferAttribute(posicion, i))
    posicion.setXYZ(i, p.x, p.y, p.z)
  }
  g.computeVertexNormals()
  return g
}

/** Pared de ladrillos trabados, con la junta hundida y un remate de cemento. */
function pared() {
  const [ALTO, ANCHO, JUNTA] = [0.15, 0.5, 0.016]
  const g = new THREE.Group()
  const cemento = new THREE.MeshStandardMaterial({ color: 0x8e8a82, roughness: 0.95 })
  const relleno = new THREE.Mesh(new THREE.BoxGeometry(0.57, ALTO_PARED - 0.02, LARGO_PARED - 0.03), cemento)
  relleno.position.set(0.3, PISO + ALTO_PARED / 2, 0)
  const remate = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.1, LARGO_PARED + 0.12), cemento)
  remate.position.set(0.3, PISO + ALTO_PARED + 0.05, 0)

  const tramos: [number, number, number][] = []
  for (let fila = 0; fila < ALTO_PARED / ALTO - 0.5; fila++) {
    for (let z = -LARGO_PARED / 2 - (fila % 2 ? ANCHO / 2 : 0); z < LARGO_PARED / 2 - 0.01; z += ANCHO) {
      const desde = Math.max(z, -LARGO_PARED / 2)
      const hasta = Math.min(z + ANCHO, LARGO_PARED / 2)
      tramos.push([PISO + (fila + 0.5) * ALTO, (desde + hasta) / 2, hasta - desde - JUNTA])
    }
  }
  const ladrillos = new THREE.InstancedMesh(new THREE.BoxGeometry(0.6, ALTO - JUNTA, 1), roca({ color: 0xffffff, mancha: 0xb9a79c, grano: 5, relieve: 0.012 }), tramos.length)
  const o = new THREE.Object3D()
  const color = new THREE.Color()
  tramos.forEach(([y, z, largo], i) => {
    const [a, b] = [ruido(i * 1.7, 3), ruido(i * 2.3, 9)]
    o.position.set(0.3 + (a - 0.5) * 0.014, y, z)
    o.scale.z = largo
    o.updateMatrix()
    ladrillos.setMatrixAt(i, o.matrix)
    ladrillos.setColorAt(i, color.setHSL(0.025 + a * 0.02, 0.42, 0.22 + b * 0.14))
  })
  return g.add(relleno, remate, ladrillos)
}

/** Cortinado de terciopelo colgado de un barral. */
function cortina() {
  const g = new THREE.Group()
  const alto = 3.75
  const y1 = PISO + alto + 0.03
  const tela = new THREE.MeshPhysicalMaterial({ color: 0x7d1836, roughness: 0.9, sheen: 1, sheenRoughness: 0.4, sheenColor: new THREE.Color(0xd8658a), side: THREE.DoubleSide })
  const pano = esculpir(new THREE.PlaneGeometry(6.2, alto, 260, 24).rotateY(-Math.PI / 2), (p) => {
    const h = (p.y + alto / 2) / alto
    // Fruncido parejo arriba y pliegues que se abren y se desordenan hacia abajo.
    const pliegue = Math.sin(p.z * 15 + (1 - h) * 1.6 * (ruido(p.z * 1.4, 2) - 0.5))
    p.x = 0.2 + pliegue * (0.08 + 0.1 * (1 - h) * (0.6 + 0.8 * ruido(p.z * 2, 7)))
  })
  const malla = new THREE.Mesh(pano, tela)
  malla.position.y = y1 - alto / 2
  const metal = laton()
  const barral = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 6.7, 24).rotateX(Math.PI / 2), metal)
  barral.position.set(0.2, y1 + 0.1, 0)
  g.add(malla, barral)
  const parante = acero()
  for (const z of [-3.3, 3.3]) {
    const palo = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, alto + 0.15, 24), parante)
    palo.position.set(0.2, PISO + (alto + 0.15) / 2, z)
    const pie = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.3, 0.06, 36), parante)
    pie.position.set(0.2, PISO + 0.03, z)
    const bola = new THREE.Mesh(new THREE.SphereGeometry(0.085, 24, 16), metal)
    bola.position.set(0.2, y1 + 0.1, z)
    g.add(palo, pie, bola)
  }
  const aro = new THREE.TorusGeometry(0.065, 0.011, 8, 24)
  for (let i = 0; i < 15; i++) {
    const argolla = new THREE.Mesh(aro, metal)
    argolla.position.set(0.2, y1 + 0.07, -2.95 + i * 0.42)
    g.add(argolla)
  }
  return g
}

/** Pared de roca con salientes; la cara más cercana a la fuente queda en x = 0. */
function acantilado() {
  const [ancho, alto, largo] = [1.7, 5.6, 7]
  const geometria = esculpir(new THREE.BoxGeometry(ancho, alto, largo, 24, 90, 110), (p) => {
    const [x, y, z] = [p.x, p.y, p.z]
    const h = (y + alto / 2) / alto
    // Bloques escalonados y, encima, la rugosidad fina.
    const bloque = Math.floor(ruido(y * 0.9 + 5, z * 1.1) * 5) / 5
    const fino = ruido(y * 5, z * 5) * 0.6 + ruido(y * 11, z * 11) * 0.4
    p.x += (0.5 - x / ancho) * (bloque * 0.55 + fino * 0.22 + h * 0.3)
    p.y += h * (ruido(x * 1.3 + 3, z * 1.1) * 0.9 + ruido(x * 5, z * 5) * 0.14 - 0.6)
    p.z += (z / largo) * (ruido(x * 2 + 8, y * 1.6) + 0.3 * ruido(x * 7, y * 7) - 0.8) * 0.8
  })
  const malla = new THREE.Mesh(geometria, roca({ color: 0x867d6c, mancha: 0x4c463c, grano: 1.3, fibras: [0.5, 2.2, 0.5], relieve: 0.07 }))
  malla.position.set(ancho / 2, PISO + alto / 2 - 0.02, 0)
  return new THREE.Group().add(malla)
}

/** Lecho de arena con ondas y piedras, sobre el sedimento que llega hasta el piso de la pecera. */
function fondo() {
  const g = new THREE.Group()
  const espesor = 5
  const sedimento = roca({ color: 0x8a744f, mancha: 0x655238, grano: 1.1, fibras: [1.8, 0.5, 0.5], relieve: 0.012 })
  const geometria = esculpir(new THREE.BoxGeometry(espesor, ANCHO_MAR, FONDO_MAR, 1, 150, 80), (p) => {
    if (p.x > 0) return
    // `x` apunta hacia abajo: la arena sube restando.
    p.x += 0.1 - 0.1 * ruido(p.y * 0.9, p.z * 0.9) - 0.035 * Math.sin(p.y * 13 + 3 * ruido(p.y, p.z * 1.4)) - 0.02 * ruido(p.y * 9, p.z * 9)
  })
  const lecho = new THREE.Mesh(geometria, sedimento)
  lecho.position.x = espesor / 2
  const vertices = geometria.attributes.position as THREE.BufferAttribute
  const base = Array.from({ length: vertices.count }, (_, i) => i).filter((i) => vertices.getX(i) > 0)
  g.add(lecho)
  const piedra = roca({ color: 0x6b6d66, mancha: 0x3f423d, grano: 5, relieve: 0.06 })
  for (const [y, z, r] of [[-2.9, 0.8, 0.34], [-2.45, 1.1, 0.16], [-0.9, -1.1, 0.24], [1.9, 0.7, 0.32], [2.3, 0.35, 0.15], [3.3, -0.9, 0.22]] as const) {
    const m = new THREE.Mesh(esculpir(new THREE.IcosahedronGeometry(r, 5), (p) => p.multiplyScalar(0.72 + 0.5 * ruido(p.y / r + y, p.z / r + p.x / r))), piedra)
    m.scale.x = 0.7
    m.position.set(0.02, y, z)
    g.add(m)
  }
  return {
    grupo: g,
    /** Con el lecho a `x` de la fuente, lleva la base del sedimento justo hasta el piso de la pecera. */
    apoyar(x: number) {
      for (const i of base) vertices.setX(i, Y_MAR - Y_FONDO - x - espesor / 2)
      vertices.needsUpdate = true
    },
  }
}

/** `mostrar` deja una de las superficies (o todas, con `null`) y `mover` la pone a `x` de la fuente. */
export function crearMuros() {
  const mar = fondo()
  const por: Record<SuperficieId, THREE.Group> = { pared: pared(), cortina: cortina(), acantilado: acantilado(), fondo: mar.grupo }
  const grupo = new THREE.Group()
  grupo.add(...Object.values(por))
  return {
    grupo,
    mostrar(id: SuperficieId | null) {
      for (const [k, v] of Object.entries(por)) v.visible = !id || k === id
    },
    mover(x: number) {
      grupo.position.x = x
      mar.apoyar(x)
    },
  }
}
