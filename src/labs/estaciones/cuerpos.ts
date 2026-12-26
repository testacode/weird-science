// La Tierra con su eje, la ciudad y el plano del horizonte.
import * as THREE from 'three'
import { crearAtmosfera, crearGlobo, posicionEnTierra } from '../../escena/astros'

const RAD = Math.PI / 180

const AUX = { x: new THREE.Vector3(), m: new THREE.Matrix4() }

/**
 * Tierra de radio 1 escalada a `radio`. `orientar` apunta el eje (norte) y gira el globo para que la ciudad
 * quede mirando al Sol (siempre es mediodía en la ciudad: lo que importa es a qué altura ve al Sol).
 */
export function crearTierra(radio: number) {
  const esfera = crearGlobo()

  // La ciudad: un punto lima y su horizonte (un disco tangente al suelo).
  const punto = new THREE.Mesh(new THREE.SphereGeometry(0.055, 16, 12), new THREE.MeshBasicMaterial({ color: 0xc6f35e, toneMapped: false, depthTest: false }))
  const horizonte = new THREE.Mesh(
    new THREE.CircleGeometry(0.34, 40),
    new THREE.MeshBasicMaterial({ color: 0xc6f35e, transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthWrite: false, depthTest: false, toneMapped: false }),
  )
  // Se ven "a través" del globo: cuando la Tierra está de espaldas al observador, la ciudad mira al Sol, del otro lado.
  punto.renderOrder = horizonte.renderOrder = 10
  esfera.add(punto, horizonte)

  const grupo = new THREE.Group()
  // El Sol está en el origen de la escena.
  grupo.add(esfera, crearAtmosfera(new THREE.Vector3()))
  // Eje de rotación: atraviesa los polos y sobresale; es de la Tierra, así que se inclina con ella.
  const eje = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, -1.55, 0), new THREE.Vector3(0, 1.55, 0)]),
    new THREE.LineBasicMaterial({ color: 0x5ec8ff, transparent: true, opacity: 0.8 }),
  )
  grupo.add(eje)
  grupo.scale.setScalar(radio)

  const polo = new THREE.Vector3(0, 1.55, 0)
  return {
    grupo,
    /** `eje`: dirección del polo norte. `haciaSol`: dirección unitaria Tierra→Sol. */
    orientar(eje: THREE.Vector3, haciaSol: THREE.Vector3, lat: number, lon: number) {
      // Meridiano que mira al Sol: la proyección de la dirección del Sol sobre el plano del ecuador.
      const p = haciaSol.clone().addScaledVector(eje, -haciaSol.dot(eje)).normalize()
      AUX.x.crossVectors(eje, p)
      grupo.quaternion.setFromRotationMatrix(AUX.m.makeBasis(AUX.x, eje, p))
      esfera.rotation.y = -lon * RAD
      const c = posicionEnTierra(lat, lon)
      punto.position.copy(c).multiplyScalar(1.01)
      horizonte.position.copy(c).multiplyScalar(1.012)
      horizonte.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), c.clone().normalize())
    },
    /** Posición del punto de la ciudad en el mundo. */
    ciudadEnMundo: (salida: THREE.Vector3) => punto.getWorldPosition(salida),
    poloEnMundo: (salida: THREE.Vector3) => grupo.localToWorld(salida.copy(polo)),
  }
}
