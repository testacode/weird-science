// Objetos de la maqueta: pecera con el medio, espejo con su pie, lápiz y ojo.
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { Reflector } from 'three/addons/objects/Reflector.js'
import { conSombra } from '../../escena/estudio'
import { acero, cajaDeVidrio, etiqueta, laton, pintado } from '../../escena/materiales'
import { ALTA } from '../../ui/calidad'
import { segmento } from './rayos'
import {
  N_AIRE, O_ESPEJO, O_PECERA, PECERA_X, PISO_Y, SUPERFICIE_Y, indice, sinEngano,
  type Config, type Punto, type ResLapiz,
} from './model'

const PECERA_Z = 1.2
const BLANCO = new THREE.Color(0xffffff)
export const COLOR_MEDIO = { aire: 0xffffff, agua: 0x4fb8ff, aceite: 0xf2c04a, vidrio: 0x8fe3c8, diamante: 0xdff3ff, inventado: 0xc08cff } as const
/** Mitad del ancho del espejo. */
export const ESPEJO_X = 2.2

/** El medio: un líquido en su pecera de vidrio o un bloque macizo. Cuanto más parecido al aire, más invisible. */
export function crearPecera(scene: THREE.Scene) {
  const grupo = new THREE.Group()
  const alto = SUPERFICIE_Y - PISO_Y
  // Espesor casi nulo: el corrimiento de lo que se ve adentro lo calcula el modelo, no el material.
  const material = new THREE.MeshPhysicalMaterial(
    ALTA ? { roughness: 0.04, thickness: 0.02 } : { transparent: true, roughness: 0.05, depthWrite: false },
  )
  const crear = (radio: number) => {
    const m = new THREE.Mesh(new RoundedBoxGeometry(PECERA_X * 2 - 0.01, alto, PECERA_Z * 2 - 0.01, 4, radio), material)
    m.position.y = PISO_Y + alto / 2
    m.renderOrder = 1
    grupo.add(m)
    return m
  }
  const liquido = crear(0.012)
  const bloque = crear(0.06)
  const vidrio = cajaDeVidrio(PECERA_X, PECERA_Z, PISO_Y, SUPERFICIE_Y + 0.45)
  grupo.add(vidrio)
  scene.add(grupo)
  return {
    grupo,
    actualizar(c: Config) {
      const n = indice(c)
      // Parecido al aire = invisible: el tinte y el reflejo crecen con la diferencia de índice (decisión de dibujo, no física).
      const presencia = THREE.MathUtils.clamp((n - N_AIRE) / 0.3, 0, 1)
      const macizo = c.medio === 'vidrio' || c.medio === 'diamante'
      liquido.visible = !macizo && presencia > 0.01
      bloque.visible = macizo
      vidrio.visible = !macizo
      material.color.set(COLOR_MEDIO[c.medio])
      // En Alta el tinte ya lo pone la atenuación: con el color entero encima, el agua sale casi negra.
      if (ALTA) material.color.lerp(BLANCO, 0.4)
      material.ior = THREE.MathUtils.clamp(n, 1, 2.333)
      material.specularIntensity = (macizo ? 0.5 : 0.08) * presencia
      if (ALTA) {
        material.attenuationColor.set(COLOR_MEDIO[c.medio])
        material.transmission = 1 - (macizo ? 0.04 : 0.05) * presencia
        material.attenuationDistance = (macizo ? 0.16 : 0.13) / Math.max(presencia, 0.01)
      } else {
        material.opacity = 0.25 * presencia
      }
    },
  }
}

/** Espejo plano sobre un pie, con una marca punteada de dónde estaba antes de girarlo. */
export function crearEspejo(scene: THREE.Scene) {
  const grupo = new THREE.Group()
  const metal = acero({ color: 0x8d9396 })
  const pie = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, O_ESPEJO[1] - 0.05, 32), metal)
  pie.position.set(0, (O_ESPEJO[1] - 0.05) / 2, 0)
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.8, 0.1, 64), pintado(0x15191a))
  base.position.y = 0.05
  const bisagra = new THREE.Mesh(new THREE.SphereGeometry(0.12, 32, 24), laton())
  bisagra.position.set(O_ESPEJO[0], O_ESPEJO[1] - 0.06, 0)
  // Reflejo real de la escena (se ven el láser y su rayo adentro del espejo).
  const vidrio = new Reflector(new THREE.PlaneGeometry(ESPEJO_X * 2, 2.2), { color: 0xd5dcdc, textureWidth: 1280, textureHeight: 720 })
  vidrio.rotation.x = -Math.PI / 2
  vidrio.position.y = 0.002
  // Transparente solo para que la oclusión ambiental lo saltee: si no, volvería a dibujar todo el reflejo.
  ;(vidrio.material as THREE.ShaderMaterial).transparent = true
  const marco = new THREE.Mesh(new RoundedBoxGeometry(ESPEJO_X * 2 + 0.1, 0.06, 2.3, 3, 0.02), pintado(0x15191a))
  marco.position.y = -0.03
  const espejo = new THREE.Group()
  espejo.position.set(O_ESPEJO[0], O_ESPEJO[1], 0)
  espejo.add(vidrio, marco)
  const antes = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-ESPEJO_X, 0, 0), new THREE.Vector3(ESPEJO_X, 0, 0)]),
    new THREE.LineDashedMaterial({ color: 0xecf5f0, dashSize: 0.1, gapSize: 0.1, transparent: true, opacity: 0.4 }),
  )
  antes.computeLineDistances()
  antes.position.set(O_ESPEJO[0], O_ESPEJO[1], 0.9)
  for (const pieza of [pie, base, bisagra, espejo]) conSombra(pieza)
  grupo.add(pie, base, bisagra, espejo, antes)
  scene.add(grupo)
  return {
    grupo,
    girar(grados: number) {
      espejo.rotation.z = THREE.MathUtils.degToRad(grados)
      antes.visible = grados > 0.05
    },
  }
}

const PUNTAS = { madera: 0xb98b55, grafito: 0x2b2b2b, cuerpo: 0xe0980f, goma: 0xc9566f }

/** Lápiz: la parte de afuera, la sumergida como se ve (con el factor aparente) y la sumergida de verdad (fantasma). */
export function crearLapiz(scene: THREE.Scene) {
  const grupo = new THREE.Group()
  const cil = new THREE.CylinderGeometry(1, 1, 1, 32, 1)
  // Seis caras planas, como un lápiz de verdad.
  const hexagono = new THREE.CylinderGeometry(1.06, 1.06, 1, 6, 1).toNonIndexed()
  hexagono.computeVertexNormals()
  const cono = new THREE.ConeGeometry(1, 1, 32)
  const solido = (color: number) => new THREE.MeshStandardMaterial({ color, roughness: 0.75 })
  const pintura = pintado(PUNTAS.cuerpo)
  const fuera = new THREE.Mesh(hexagono, pintura)
  const virola = new THREE.Mesh(cil, laton())
  const goma = new THREE.Mesh(cil, solido(PUNTAS.goma))
  const visto = new THREE.Mesh(hexagono, pintura)
  const puntaMadera = new THREE.Mesh(cono, solido(PUNTAS.madera))
  const puntaGrafito = new THREE.Mesh(cono, solido(PUNTAS.grafito))
  const fantasmaMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.18, depthWrite: false, depthTest: false })
  const fantasma = new THREE.Mesh(cil, fantasmaMat)
  fantasma.renderOrder = 8
  const ancho = 0.075
  grupo.add(fuera, virola, goma, visto, puntaMadera, puntaGrafito, fantasma)
  conSombra(grupo)
  scene.add(grupo)

  return {
    grupo,
    actualizar(r: ResLapiz) {
      const entre = (a: Punto, b: Punto, t: number): Punto => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
      const finCuerpo = entre(O_PECERA, r.extremo, 0.87)
      const finVirola = entre(O_PECERA, r.extremo, 0.93)
      segmento(fuera, O_PECERA, finCuerpo, ancho)
      segmento(virola, finCuerpo, finVirola, ancho * 1.08)
      segmento(goma, finVirola, r.extremo, ancho)
      // Lo que se ve de lo sumergido: del límite hasta la punta aparente (cuerpo + punta de madera con grafito).
      const corte = entre(O_PECERA, r.puntaAparente, 0.86)
      segmento(visto, O_PECERA, corte, ancho)
      segmento(puntaMadera, corte, r.puntaAparente, ancho)
      segmento(puntaGrafito, entre(corte, r.puntaAparente, 0.7), r.puntaAparente, ancho * 0.32)
      // Dónde está de verdad (solo se muestra si no coincide con lo que se ve).
      segmento(fantasma, O_PECERA, r.puntaReal, ancho * 1.25)
      fantasma.visible = !sinEngano(r)
    },
  }
}

/** Textura del ojo desarrollada desde la pupila (arriba) hacia atrás (abajo). */
function dibujarOjo(c: CanvasRenderingContext2D) {
  const { width: w, height: h } = c.canvas
  c.fillStyle = '#d9d4cc'
  c.fillRect(0, 0, w, h)
  c.fillStyle = '#1d4a68'
  c.fillRect(0, 0, w, h * 0.2)
  for (let i = 0; i < 260; i++) {
    c.fillStyle = i % 3 ? 'rgba(96, 170, 214, 0.5)' : 'rgba(12, 34, 52, 0.55)'
    c.fillRect(((i * 97) % 260) * (w / 260), h * 0.08, w / 420, h * (0.05 + 0.06 * ((i * 37) % 11) / 11))
  }
  c.fillStyle = '#0b1d2a'
  c.fillRect(0, h * 0.19, w, h * 0.012)
  c.fillStyle = '#030404'
  c.fillRect(0, 0, w, h * 0.085)
}

/** El ojo: un globo con la pupila mirando hacia `mira`. */
export function crearOjo(scene: THREE.Scene) {
  const globo = new THREE.Mesh(
    new THREE.SphereGeometry(0.26, 48, 32).rotateX(Math.PI / 2),
    new THREE.MeshPhysicalMaterial({ map: etiqueta(1024, 512, dibujarOjo), roughness: 0.35, clearcoat: 1, clearcoatRoughness: 0.03 }),
  )
  const grupo = new THREE.Group()
  grupo.add(conSombra(globo))
  scene.add(grupo)
  return {
    grupo,
    poner(pos: Punto, mira: Punto) {
      grupo.position.set(pos[0], pos[1], 0)
      grupo.lookAt(mira[0], mira[1], 0)
    },
  }
}
