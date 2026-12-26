// Piezas de la maqueta del eco. La persona y el barco van en el sistema del eje del sonido: x = hacia la superficie,
// y = hacia arriba (hacia un costado en el sonar), z = profundidad. El piso de la maqueta de aire queda en y = −1,6.
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { acero, cajaDeVidrio, pintado } from '../../escena/materiales'
import { aguaViva, roca } from '../../escena/naturaleza'
import { pieza } from '../../escena/pieza'

/** Altura (mundo) de la fuente en el sonar: el agua llega un poco más arriba. */
export const Y_MAR = 3.3
/** Piso de la pecera (mundo). */
export const Y_FONDO = -3.3
export const PISO = -1.6
export const ANCHO_MAR = 8.6
export const FONDO_MAR = 4.2
const ARRIBA = Y_MAR + 0.35

/** Terreno de la maqueta de aire (mundo): pasto sobre un bloque de tierra. La cara de arriba está en y = −1,3. */
export function crearSuelo() {
  const tierra = roca({ color: 0x5b4633, mancha: 0x3a2c20, grano: 2.4, relieve: 0.06 })
  const pasto = roca({ color: 0x5c6e35, mancha: 0x39491f, grano: 3.2, relieve: 0.16 })
  // Caras de BoxGeometry: +x, -x, +y, -y, +z, -z.
  return pieza(new THREE.BoxGeometry(14.4, 0.3, 7.6), [tierra, tierra, pasto, tierra, tierra, tierra], 0, -1.45)
}

/** Figura de maqueta con las manos en bocina. La boca está en el origen: de ahí sale el grito. */
export function crearPersona() {
  const g = new THREE.Group()
  const piel = pintado(0xc58c68, { clearcoat: 0.2, roughness: 0.55 })
  const remera = pintado(0x3b86ad, { clearcoat: 0.15, roughness: 0.65 })
  const pantalon = pintado(0x2b3242, { clearcoat: 0.15, roughness: 0.7 })
  const oscuro = pintado(0x2a1d15, { clearcoat: 0.2, roughness: 0.6 })
  const tramo = (a: [number, number, number], b: [number, number, number], r: number, material: THREE.Material) => {
    const [p, q] = [new THREE.Vector3(...a), new THREE.Vector3(...b)]
    const m = pieza(new THREE.CapsuleGeometry(r, p.distanceTo(q), 8, 24), material)
    m.position.copy(p).lerp(q, 0.5)
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), q.sub(p).normalize())
    g.add(m)
    return m
  }
  for (const lado of [-1, 1]) {
    tramo([-0.1, -0.82, lado * 0.1], [-0.12 + lado * 0.03, -1.18, lado * 0.12], 0.095, pantalon)
    tramo([-0.12 + lado * 0.03, -1.18, lado * 0.12], [-0.14 + lado * 0.05, -1.5, lado * 0.13], 0.075, pantalon)
    tramo([-0.15 + lado * 0.05, -1.55, lado * 0.13], [0 + lado * 0.05, -1.555, lado * 0.14], 0.055, oscuro)
    tramo([-0.12, -0.32, lado * 0.21], [0.02, -0.5, lado * 0.33], 0.07, remera)
    tramo([0.02, -0.5, lado * 0.33], [0.1, -0.08, lado * 0.13], 0.052, piel)
    const mano = pieza(new THREE.SphereGeometry(0.075, 24, 16), piel, 0.1, -0.02, lado * 0.1)
    mano.scale.set(1.15, 1.1, 0.45)
    g.add(mano)
  }
  tramo([-0.13, -0.42, 0], [-0.1, -0.72, 0], 0.17, remera).scale.z = 1.3
  tramo([-0.12, -0.25, 0], [-0.12, -0.1, 0], 0.065, piel)
  const cabeza = pieza(new THREE.SphereGeometry(0.17, 40, 28), piel, -0.12, 0.05)
  cabeza.scale.set(1, 1.2, 0.88)
  const pelo = pieza(new THREE.SphereGeometry(0.182, 40, 20, 0, Math.PI * 2, 0, Math.PI * 0.52), oscuro, -0.14, 0.08)
  pelo.scale.set(1, 1.15, 0.92)
  pelo.rotation.z = 0.45
  const nariz = pieza(new THREE.SphereGeometry(0.03, 16, 12), piel, 0.05, 0.06)
  g.add(cabeza, pelo, nariz)
  return g
}

/** Casco de lancha pesquera: se afina hacia la proa (+x) y hacia abajo, con la obra viva en rojo. */
function casco() {
  const [largo, alto, manga] = [2, 0.46, 0.8]
  const g = new THREE.BoxGeometry(largo, alto, manga, 48, 16, 20)
  const posicion = g.attributes.position as THREE.BufferAttribute
  const colores = new Float32Array(posicion.count * 3)
  const c = new THREE.Color()
  for (let i = 0; i < posicion.count; i++) {
    const [x, y, z] = [posicion.getX(i), posicion.getY(i), posicion.getZ(i)]
    const proa = Math.max(0, (x + 0.1) / (largo / 2 + 0.1))
    const h = Math.max(0, (y + alto / 2) / alto)
    posicion.setXYZ(i, x + (h - 0.6) * 0.3 * proa ** 2, y + 0.16 * proa ** 2 * h + 0.1 * proa ** 4, z * (1 - 0.96 * proa ** 2.4) * (0.45 + 0.55 * Math.sqrt(h)))
    c.set(h < 0.42 ? 0x9a2a1f : h < 0.48 ? 0xf0efe8 : h > 0.88 ? 0xf0efe8 : 0x1f4f73).toArray(colores, i * 3)
  }
  g.setAttribute('color', new THREE.BufferAttribute(colores, 3))
  g.computeVertexNormals()
  return new THREE.Mesh(g, pintado(0xffffff, { vertexColors: true }))
}

/** El barco se arma "parado" y se contragira para que quede derecho aunque el eje del sonar apunte hacia abajo. */
export function crearBarco() {
  const g = new THREE.Group()
  const blanco = pintado(0xe9e7dc)
  const metal = acero()
  const vidrio = new THREE.MeshPhysicalMaterial({ color: 0x101c22, roughness: 0.08 })
  g.add(
    casco(),
    pieza(new RoundedBoxGeometry(0.62, 0.4, 0.5, 4, 0.04), blanco, -0.3, 0.42),
    pieza(new RoundedBoxGeometry(0.74, 0.05, 0.6, 3, 0.02), pintado(0x1f4f73), -0.28, 0.64),
    pieza(new THREE.BoxGeometry(0.02, 0.15, 0.38), vidrio, 0.012, 0.48),
    pieza(new THREE.BoxGeometry(0.4, 0.15, 0.51), vidrio, -0.28, 0.48),
    pieza(new THREE.CylinderGeometry(0.016, 0.022, 0.75, 16), metal, -0.45, 1),
    pieza(new THREE.CylinderGeometry(0.012, 0.012, 0.4, 12).rotateZ(Math.PI / 2), metal, -0.45, 1.15),
    pieza(new THREE.SphereGeometry(0.035, 16, 12), pintado(0xc6f35e), -0.45, 1.39),
    // El transductor del sonar, bajo el casco.
    pieza(new THREE.CylinderGeometry(0.05, 0.05, 0.14, 24), metal, 0, -0.29),
    pieza(new THREE.CylinderGeometry(0.06, 0.11, 0.09, 32), metal, 0, -0.38),
  )
  g.rotation.z = Math.PI / 2
  g.position.x = -0.43
  return g
}

/** Pecera con el mar: `ajustar` estira el agua hasta el fondo, que está a `largo` de la fuente. */
export function crearMar() {
  const grupo = new THREE.Group()
  const agua = pieza(
    new THREE.BoxGeometry(ANCHO_MAR, 1, FONDO_MAR),
    new THREE.MeshPhysicalMaterial({ color: 0x1f7296, transparent: true, opacity: 0.24, depthWrite: false, roughness: 0.2, specularIntensity: 0.2 }),
  )
  const superficie = pieza(new THREE.PlaneGeometry(ANCHO_MAR, FONDO_MAR).rotateX(-Math.PI / 2), aguaViva({ opacity: 0.55, roughness: 0.3, olas: 3, marejada: 0.012, side: THREE.DoubleSide }), 0, ARRIBA)
  grupo.add(agua, superficie, cajaDeVidrio(ANCHO_MAR / 2 + 0.01, FONDO_MAR / 2 + 0.01, Y_FONDO, ARRIBA + 0.3))
  grupo.visible = false
  return {
    grupo,
    ajustar(largo: number) {
      const abajo = Y_MAR - largo
      agua.scale.y = ARRIBA - abajo
      agua.position.y = (ARRIBA + abajo) / 2
    },
  }
}
