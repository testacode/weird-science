// Lo que rodea a los tubos: los soportes de laboratorio y la bomba de vacío con su manómetro.
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { acero, baquelita, etiqueta, laton, pintado } from '../../escena/materiales'
import { pieza } from '../../escena/pieza'
import { R_TUBO } from './tubo'

/** Pie con una varilla por detrás de los tubos y una abrazadera en cada altura de `ys`. */
export function crearSoporte(x: number, piso: number, ys: number[]) {
  const grupo = new THREE.Group()
  grupo.position.x = x
  const metal = acero()
  const z = -R_TUBO - 0.28
  const tope = Math.max(...ys) + 0.75
  grupo.add(
    pieza(new RoundedBoxGeometry(1, 0.12, 1.7, 4, 0.05), pintado(0x24322d), 0, piso + 0.06, -0.35),
    pieza(new THREE.CylinderGeometry(0.06, 0.06, tope - piso, 28), metal, 0, (tope + piso) / 2, z),
    pieza(new THREE.SphereGeometry(0.06, 24, 12), metal, 0, tope, z),
  )
  for (const y of ys) {
    grupo.add(
      pieza(new RoundedBoxGeometry(0.2, 0.22, 0.24, 3, 0.03), baquelita(), 0, y, z),
      pieza(new THREE.CylinderGeometry(0.035, 0.035, 0.2, 16).rotateX(Math.PI / 2), metal, 0, y, z + 0.18),
      pieza(new THREE.TorusGeometry(R_TUBO + 0.025, 0.028, 12, 72).rotateY(Math.PI / 2), metal, 0, y),
      pieza(new THREE.CylinderGeometry(0.05, 0.05, 0.16, 20).rotateZ(Math.PI / 2), laton(), 0.16, y, z),
    )
  }
  return grupo
}

/** Escala del manómetro: de vacío (izquierda) a la presión de afuera, con la zona baja en ámbar. */
const dial = () => etiqueta(256, 256, (c) => {
  c.fillStyle = '#f1f0e8'
  c.fillRect(0, 0, 256, 256)
  c.translate(128, 128)
  c.lineWidth = 12
  c.strokeStyle = '#d99a1c'
  c.beginPath()
  c.arc(0, 0, 92, Math.PI * 0.75, Math.PI * 1.25)
  c.stroke()
  c.fillStyle = '#1c2422'
  // La aguja recorre 270°: de abajo a la izquierda a abajo a la derecha.
  for (let i = 0; i <= 20; i++) {
    c.save()
    c.rotate(-Math.PI * 0.75 + (i / 20) * Math.PI * 1.5)
    c.fillRect(-2, -112, i % 5 ? 3 : 6, i % 5 ? 14 : 26)
    c.restore()
  }
  c.setTransform(1, 0, 0, 1, 0, 0)
})

/** Bomba de vacío sobre una columna de `alto` (hasta el eje del tubo). El origen es el centro de la cabeza. */
export function crearBomba(alto: number) {
  const grupo = new THREE.Group()
  const azul = pintado(0x2b5d78)
  const metal = acero()
  const negro = baquelita()
  grupo.add(
    pieza(new RoundedBoxGeometry(0.92, 0.9, 0.86, 5, 0.09), azul),
    pieza(new THREE.CylinderGeometry(0.1, 0.1, 0.4, 28).rotateZ(Math.PI / 2), laton(), -0.62),
    pieza(new THREE.CylinderGeometry(0.17, 0.17, 0.08, 6).rotateZ(Math.PI / 2), laton(), -0.55),
    // Columna y base que la llevan hasta la mesada.
    pieza(new THREE.CylinderGeometry(0.17, 0.17, alto - 0.5, 36), metal, 0, -0.45 - (alto - 0.5) / 2),
    pieza(new RoundedBoxGeometry(1.15, 0.12, 1.3, 4, 0.05), pintado(0x24322d), 0, -alto + 0.06),
    // Escape y motor, con sus aletas.
    pieza(new THREE.CylinderGeometry(0.07, 0.07, 0.22, 24), negro, -0.22, 0.54, -0.15),
    pieza(new THREE.CylinderGeometry(0.34, 0.34, 0.5, 48).rotateX(Math.PI / 2), azul, 0, 0, -0.62),
  )
  for (let i = 0; i < 6; i++) grupo.add(pieza(new THREE.TorusGeometry(0.35, 0.018, 8, 48), metal, 0, 0, -0.48 - i * 0.07))

  const piloto = new THREE.MeshStandardMaterial({ color: 0x3a2c10, emissive: 0xffc857, emissiveIntensity: 0, roughness: 0.3 })
  grupo.add(pieza(new THREE.SphereGeometry(0.055, 24, 16), piloto, 0.31, 0.31, 0.44), pieza(new THREE.TorusGeometry(0.06, 0.014, 10, 28), metal, 0.31, 0.31, 0.44))

  const reloj = new THREE.Group()
  reloj.position.set(-0.06, -0.06, 0.43)
  const aguja = new THREE.Group()
  aguja.position.z = 0.055
  aguja.add(pieza(new THREE.BoxGeometry(0.02, 0.22, 0.008), pintado(0xb8261c), 0, 0.09))
  reloj.add(
    pieza(new THREE.CylinderGeometry(0.3, 0.3, 0.08, 56).rotateX(Math.PI / 2), laton()),
    pieza(new THREE.CircleGeometry(0.265, 56), new THREE.MeshStandardMaterial({ map: dial(), roughness: 0.6 }), 0, 0, 0.042),
    aguja,
    pieza(new THREE.CylinderGeometry(0.028, 0.028, 0.03, 20).rotateX(Math.PI / 2), laton(), 0, 0, 0.065),
  )
  grupo.add(reloj)
  return { grupo, piloto, aguja }
}
