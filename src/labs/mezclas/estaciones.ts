// Las cinco estaciones de separación. Solo se ve la activa; el vaso de mezcla queda siempre a la izquierda.
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { conSombra } from '../../escena/estudio'
import { acero, laton, pintado, vidrioFino } from '../../escena/materiales'
import { numero } from '../../ui/formato'
import type { MetodoId } from './datos'
import { LUZ_TAMIZ_MM, PORO_FILTRO_MM } from './model'
import { crearLlama, mallaDeAlambre, soporte, torneado, vasoPrecipitados } from './piezas'
import { cilindro, paso, porPerfil, type Estacion, type Region } from './regiones'

export const X_VASO = -3.6
export const VASO: Region = { x: X_VASO, z: 0, y0: 0.07, alto: 1.65, capMl: 190, radio: cilindro(0.72) }
export const BOCA_VASO = paso(X_VASO, 2.4, 0, 0.2)

const donde = (x0: number, r: Omit<Region, 'x' | 'z'> & { x?: number }): Region => ({ ...r, x: x0 + (r.x ?? 0), z: 0 })
const pasoEn = (x0: number, x: number, y: number, d = 0) => paso(x0 + x, y, 0, d)
const at = (x: number, y: number, z = 0) => new THREE.Vector3(x, y, z)

/** Cilindro entre dos puntos. */
function entre(a: THREE.Vector3, b: THREE.Vector3, radio: number, material: THREE.Material) {
  const dir = b.clone().sub(a)
  const m = new THREE.Mesh(new THREE.CylinderGeometry(radio, radio, dir.length(), 32), material)
  m.position.copy(a).addScaledVector(dir, 0.5)
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize())
  return m
}

function tamiz(): Estacion {
  const x0 = 0.9
  const g = new THREE.Group()
  g.position.x = x0
  const vaso = vasoPrecipitados(1.0, 1.45)
  // Bastidor transparente (si fuera de chapa taparía lo que queda retenido) entre dos aros de acero.
  const aros = [1.5, 2.08].map((y) => torneado([[1.2, y - 0.05], [1.27, y - 0.05], [1.29, y], [1.27, y + 0.05], [1.2, y + 0.05], [1.2, y - 0.05]], acero(), 72))
  const pared = torneado([[1.24, 1.5], [1.24, 2.08]], vidrioFino(0.35), 72)
  pared.renderOrder = 3
  const malla = mallaDeAlambre(1.21, 34)
  malla.position.y = 1.52
  g.add(vaso, ...aros, pared, malla)
  return {
    grupo: g,
    origen: donde(x0, { y0: 1.56, alto: 0.55, capMl: 160, radio: cilindro(1.05) }),
    salida: donde(x0, { y0: 0.08, alto: 1.3, capMl: 260, radio: cilindro(0.92) }),
    entrada: [pasoEn(x0, 0, 2.7, 0.3)],
    rutaSalida: [pasoEn(x0, 0, 1.4, 0.35)],
    rotulos: { estacion: 'Tamiz', origen: 'Retenido', salida: 'Pasó' },
    anclas: { estacion: at(x0, 2.9), origen: at(x0 - 1.3, 2.0, 0.4), salida: at(x0, -0.25, 2.2) },
  }
}

function filtro(): Estacion {
  const x0 = 0.9
  const g = new THREE.Group()
  g.position.x = x0
  const embudo = torneado([[0.07, 1.9], [0.08, 2.44], [0.14, 2.54], [1.1, 3.55], [1.2, 3.6], [1.21, 3.63]], vidrioFino(0.55), 72)
  embudo.renderOrder = 4
  const papel = torneado([[0.02, 2.52], [1.0, 3.5]], new THREE.MeshStandardMaterial({ color: 0xc9c4b8, transparent: true, opacity: 0.38, side: THREE.DoubleSide, roughness: 0.95, depthWrite: false }), 72)
  papel.renderOrder = 3
  g.add(vasoPrecipitados(0.9, 1.3), embudo, papel, soporte(-1.6, 4.3, 2.75, 0, 0.45))
  return {
    grupo: g,
    origen: donde(x0, { y0: 2.62, alto: 0.85, capMl: 150, radio: (f) => 0.92 * porPerfil([[2.5, 0.07], [3.55, 1.1]], 2.62, 0.85)(f) }),
    salida: donde(x0, { y0: 0.08, alto: 1.15, capMl: 250, radio: cilindro(0.8) }),
    entrada: [pasoEn(x0, 0, 4.2, 0.25)],
    rutaSalida: [pasoEn(x0, 0, 2.5), pasoEn(x0, 0, 1.95), pasoEn(x0, 0, 1.55, 0.1)],
    rotulos: { estacion: 'Embudo con papel de filtro', origen: 'Queda en el papel', salida: 'Filtrado' },
    anclas: { estacion: at(x0, 4.0), origen: at(x0 - 1.4, 3.2, 0.4), salida: at(x0, -0.25, 2.2) },
  }
}

const PERFIL_AMPOLLA = [[1.9, 0.08], [2.25, 0.08], [2.5, 0.4], [2.95, 0.75], [3.35, 0.88], [3.8, 0.7], [4.15, 0.4], [4.4, 0.17], [4.65, 0.15]]

function ampolla(): Estacion {
  const x0 = 0.9
  const g = new THREE.Group()
  g.position.x = x0
  const curva = new THREE.SplineCurve(PERFIL_AMPOLLA.map(([y, r]) => new THREE.Vector2(r, y))).getPoints(70)
  const bulbo = torneado(curva.map((p) => [p.x, p.y]), vidrioFino(0.55), 72)
  bulbo.renderOrder = 3
  const llave = new THREE.Group()
  llave.position.y = 2.1
  llave.add(new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.085, 0.42, 32), pintado(0xd8d6cc)))
  const palanca = new THREE.Mesh(new RoundedBoxGeometry(0.34, 0.09, 0.07, 3, 0.025), pintado(0xc6f35e))
  palanca.position.set(0, 0, 0.2)
  llave.add(palanca)
  llave.rotation.z = Math.PI / 2
  g.add(vasoPrecipitados(0.8, 1.2), bulbo, llave, soporte(-1.6, 4.6, 2.62, 0, 0.6))
  const perfil = porPerfil(PERFIL_AMPOLLA, 2.3, 1.7)
  return {
    grupo: g,
    origen: donde(x0, { y0: 2.3, alto: 1.7, capMl: 230, radio: (f) => 0.94 * perfil(f) }),
    salida: donde(x0, { y0: 0.08, alto: 1.0, capMl: 220, radio: cilindro(0.7) }),
    entrada: [pasoEn(x0, 0, 4.9, 0.1), pasoEn(x0, 0, 4.4, 0.05)],
    rutaSalida: [pasoEn(x0, 0, 2.2, 0.03), pasoEn(x0, 0, 1.7, 0.03), pasoEn(x0, 0, 1.3, 0.1)],
    rotulos: { estacion: 'Ampolla de decantación', origen: 'Queda arriba', salida: 'Sale por la llave' },
    anclas: { estacion: at(x0, 5.1), origen: at(x0 - 1.5, 3.9, 0.4), salida: at(x0, -0.25, 2.2) },
    animar: ({ lectura, iniciado, dt }) => {
      const abierta = iniciado && !!lectura && lectura.asentado >= 1 && !lectura.terminado
      llave.rotation.z += ((abierta ? 0 : Math.PI / 2) - llave.rotation.z) * (1 - Math.exp(-8 * dt))
    },
  }
}

function destilacion(): Estacion {
  const x0 = 1.5
  const g = new THREE.Group()
  g.position.x = x0
  const vi = vidrioFino(0.55)
  // Balón y cuello de una sola pieza, con el labio de la boca.
  const perfilBalon = Array.from({ length: 41 }, (_, i) => {
    const a = -Math.PI / 2 + (i / 40) * (Math.PI - 0.24)
    return [Math.max(0.92 * Math.cos(a), 0), 2.6 + 0.92 * Math.sin(a)]
  })
  const balon = torneado([...perfilBalon, [0.215, 3.62], [0.21, 4.3], [0.26, 4.34], [0.25, 4.38]], vi, 72)
  balon.position.x = -0.9
  const tapon = torneado([[0, 4.2], [0.19, 4.2], [0.24, 4.52], [0, 4.52]], pintado(0x7a5638, { roughness: 0.95, clearcoat: 0 }))
  tapon.position.x = -0.9
  // Mechero: base, tubo con su collar de aire y llama (su tamaño sigue a la temperatura).
  const mechero = torneado([[0, 0], [0.5, 0], [0.5, 0.05], [0.4, 0.1], [0.16, 0.16], [0.13, 0.22], [0.13, 0.34], [0.095, 0.36], [0.095, 1.02], [0.11, 1.03], [0.11, 1.06], [0.075, 1.06], [0.075, 0.6]], laton({ color: 0xa9843c }))
  mechero.position.x = -0.9
  const llama = crearLlama()
  llama.malla.position.set(-0.9, 1.06, 0)
  // Refrigerante de Liebig: tubo interior, camisa de agua y las dos bocas de las mangueras.
  const a = at(-0.2, 4.1)
  const b = at(2.3, 2.65)
  const eje = b.clone().sub(a).normalize()
  const arriba = new THREE.Vector3(-eje.y, eje.x, 0)
  const camisa = entre(a, b, 0.24, vi)
  const agua = entre(a.clone().addScaledVector(eje, 0.05), b.clone().addScaledVector(eje, -0.05), 0.225, new THREE.MeshPhysicalMaterial({ color: 0x5ec8ff, transparent: true, opacity: 0.16, roughness: 0.1, depthWrite: false }))
  const bocas = [[0.35, -1], [2.5, 1]].map(([s, lado]) => {
    const p = a.clone().addScaledVector(eje, s).addScaledVector(arriba, lado * 0.23)
    return entre(p, p.clone().addScaledVector(arriba, lado * 0.26), 0.06, vi)
  })
  const interior = entre(a, b, 0.07, vi)
  const codo = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([at(-0.9, 4.3), at(-0.9, 4.62), at(-0.72, 4.72), at(-0.45, 4.4), a]), 40, 0.07, 20), vi)
  const goteo = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([b, at(2.38, 2.56), at(2.4, 2.3)]), 16, 0.07, 20), vi)
  for (const m of [balon, camisa, ...bocas, interior, codo, goteo]) m.renderOrder = 3
  agua.renderOrder = 2
  g.add(vasoColector(2.4), balon, tapon, mechero, llama.malla, llama.luz, camisa, agua, ...bocas, interior, codo, goteo, soporte(-2.2, 4.6, 3.9, -0.9, 0.26))
  const radioBalon = (f: number) => 0.05 + 0.83 * Math.sqrt(Math.max(0, 1 - (2 * f - 1) ** 2))
  return {
    grupo: g,
    origen: donde(x0, { x: -0.9, y0: 1.72, alto: 1.7, capMl: 240, radio: radioBalon }),
    salida: donde(x0, { x: 2.4, y0: 0.08, alto: 0.9, capMl: 120, radio: cilindro(0.48) }),
    entrada: [pasoEn(x0, -0.9, 4.9, 0.1), pasoEn(x0, -0.9, 4.35, 0.05)],
    rutaSalida: [pasoEn(x0, -0.9, 3.9, 0.1), pasoEn(x0, -0.9, 4.6), pasoEn(x0, -0.25, 4.1), pasoEn(x0, 1.0, 3.4), pasoEn(x0, 2.3, 2.65), pasoEn(x0, 2.4, 1.8, 0.05)],
    rotulos: { estacion: 'Equipo de destilación', origen: 'Queda en el balón', salida: 'Destilado' },
    anclas: { estacion: at(x0 + 2.1, 4.5), origen: at(x0 - 0.9, -0.25, 2.2), salida: at(x0 + 1.9, -0.25, 2.2), temp: at(x0 - 1.0, 5.0) },
    animar: ({ lectura, iniciado, ahora, tMechero }) => {
      const prendido = iniciado && !!lectura && !lectura.terminado
      llama.actualizar(prendido, 0.55 + 0.9 * ((tMechero - 60) / 240), ahora / 1000)
    },
  }
}

function vasoColector(x: number) {
  const v = vasoPrecipitados(0.6, 1.0)
  v.position.x = x
  return v
}

function iman(): Estacion {
  const g = new THREE.Group()
  g.position.x = X_VASO
  const pie = new THREE.Mesh(new RoundedBoxGeometry(1.4, 0.12, 0.9, 4, 0.05), pintado(0x15191a))
  pie.position.set(1.9, 0.06, -0.3)
  const varilla = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 4.1, 32), acero())
  varilla.position.set(1.9, 2.05, -0.3)
  const brazo = entre(at(1.9, 4.05, -0.3), at(-0.1, 4.12, 0), 0.04, acero())
  // Imán de barra: mitad N (magenta) y mitad S (cielo), como en el lab de imanes.
  const barra = new THREE.Group()
  for (const [y, color] of [[0.25, 0x2b7ea8], [-0.25, 0xb03468]]) {
    const mitad = new THREE.Mesh(new RoundedBoxGeometry(0.3, 0.5, 0.3, 4, 0.025), pintado(color))
    mitad.position.y = y
    barra.add(mitad)
  }
  const hilo = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 1, 8), new THREE.MeshStandardMaterial({ color: 0xb8b2a4, roughness: 1 }))
  g.add(pie, varilla, brazo, barra, hilo)
  const salida: Region = { x: X_VASO, z: 0, y0: 2.5, alto: 0.3, capMl: 40, radio: cilindro(0.3), pegado: true }
  const ancla = at(X_VASO, 3.3)
  let y = 3.0
  return {
    grupo: g,
    origen: VASO,
    salida,
    entrada: [],
    rutaSalida: [],
    rotulos: { estacion: 'Imán', origen: 'Queda en el vaso', salida: 'Pegado al imán' },
    anclas: { estacion: at(X_VASO + 1.9, 4.4), origen: at(X_VASO, -0.25, 2.2), salida: ancla },
    animar: ({ lectura, iniciado, dt }) => {
      const sube = !!lectura && lectura.progreso > 0.75
      const objetivo = !iniciado ? 3.0 : sube ? 2.8 : 0.95
      y += (objetivo - y) * (1 - Math.exp(-3 * dt))
      barra.position.set(0, y, 0)
      hilo.scale.y = 4.1 - (y + 0.5)
      hilo.position.set(0, (4.1 + y + 0.5) / 2, 0)
      salida.y0 = y - 0.5
      ancla.y = y + 0.9
    },
  }
}

export function crearEstaciones(): Record<MetodoId, Estacion> {
  const estaciones = { tamiz: tamiz(), filtro: filtro(), decantacion: ampolla(), destilacion: destilacion(), iman: iman() }
  for (const e of Object.values(estaciones)) conSombra(e.grupo)
  return estaciones
}

/** Detalle técnico de la propiedad que usa cada método, para la pastilla y la métrica avanzada. */
export const DETALLE: Record<MetodoId, string> = {
  tamiz: `por tamaño · malla de ${numero(LUZ_TAMIZ_MM, 1)} mm`,
  filtro: `por tamaño · poro de ${numero(PORO_FILTRO_MM, 2)} mm`,
  decantacion: 'por densidad',
  destilacion: 'por punto de ebullición',
  iman: 'por magnetismo',
}
