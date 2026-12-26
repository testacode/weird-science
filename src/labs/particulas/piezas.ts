// El instrumental: placa calefactora, vaso de precipitados, tapa de olla a presión y termómetro de laboratorio.
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { conSombra } from '../../escena/estudio'
import { acero, baquelita, etiqueta, laton, pintado, vidrioFino } from '../../escena/materiales'
import { pieza } from '../../escena/pieza'
import { GAS, R_INT, Y_BORDE } from './dinamica'

/** Un color por estado, el mismo en la escena, el texto, el gráfico y la leyenda. */
export const COLOR_FASE = [0x5ec8ff, 0xc6f35e, 0xff5fa2]

/** Altura de la vitrocerámica (el vaso se apoya ahí). */
const Y_VITRO = -0.12
const AMBAR = 0xffc857

const torneado = (perfil: number[][], material: THREE.Material, lados = 80) =>
  new THREE.Mesh(new THREE.LatheGeometry(perfil.map(([r, y]) => new THREE.Vector2(r, y)), lados), material)

/** La resistencia en espiral que se trasluce bajo la vitrocerámica. */
const espiral = () => etiqueta(512, 512, (c) => {
  c.fillStyle = '#000'
  c.fillRect(0, 0, 512, 512)
  c.translate(256, 256)
  const halo = c.createRadialGradient(0, 0, 40, 0, 0, 250)
  halo.addColorStop(0, '#3a3a3a')
  halo.addColorStop(0.85, '#2c2c2c')
  halo.addColorStop(1, '#000')
  c.fillStyle = halo
  c.fillRect(-256, -256, 512, 512)
  c.strokeStyle = '#fff'
  c.lineWidth = 9
  c.beginPath()
  for (let a = 0; a < Math.PI * 2 * 8; a += 0.05) c.lineTo((26 + a * 4) * Math.cos(a), (26 + a * 4) * Math.sin(a))
  c.stroke()
  c.setTransform(1, 0, 0, 1, 0, 0)
})

export function crearPlaca() {
  const grupo = new THREE.Group()
  const carcasa = pintado(0xc9cdc8)
  const vitro = new THREE.MeshPhysicalMaterial({ color: 0x0b0d0e, roughness: 0.16, specularIntensity: 0.5, emissive: AMBAR, emissiveIntensity: 0, emissiveMap: espiral() })
  const disco = pieza(new THREE.CircleGeometry(1.9, 72).rotateX(-Math.PI / 2), vitro, 0, Y_VITRO + 0.003)
  const luz = new THREE.MeshStandardMaterial({ color: 0x1a1a1a, emissive: AMBAR, emissiveIntensity: 0 })
  const perilla = pieza(new THREE.CylinderGeometry(0.11, 0.125, 0.12, 32).rotateX(Math.PI / 2), baquelita(), 1.45, -0.29, 2.16)
  const marca = pieza(new THREE.BoxGeometry(0.018, 0.09, 0.01), pintado(0xf2f2ee), 1.45, -0.255, 2.222)
  grupo.add(
    pieza(new RoundedBoxGeometry(4.2, 0.28, 4.2, 5, 0.09), carcasa, 0, -0.29),
    pieza(new THREE.CylinderGeometry(1.98, 1.98, 0.05, 80), acero(), 0, -0.146),
    disco, perilla, marca,
    pieza(new THREE.SphereGeometry(0.035, 16, 12), luz, 1.12, -0.29, 2.1),
  )
  for (const x of [-1.7, 1.7]) for (const z of [-1.7, 1.7]) grupo.add(pieza(new THREE.CylinderGeometry(0.14, 0.16, 0.05, 24), baquelita(), x, -0.445, z))
  conSombra(grupo)
  return {
    grupo,
    calor(color: number, brillo: number) {
      vitro.emissive.setHex(color)
      vitro.emissiveIntensity = brillo
      luz.emissive.setHex(color)
      luz.emissiveIntensity = brillo ? 2 : 0
    },
  }
}

/** Vaso de precipitados, con la escala serigrafiada. */
export function crearVaso() {
  const grupo = new THREE.Group()
  const vidrio = torneado([
    [0, Y_VITRO + 0.01], [1.42, Y_VITRO + 0.01], [1.53, -0.06], [1.56, 0.04], [1.56, Y_BORDE], [1.63, Y_BORDE + 0.05], [1.61, Y_BORDE + 0.08], [1.52, Y_BORDE + 0.04],
    [R_INT + 0.02, Y_BORDE - 0.06], [R_INT + 0.02, 0.14], [1.36, 0.02], [0, 0.02],
  ], vidrioFino(0.42), 96)
  vidrio.renderOrder = 3
  const escala = etiqueta(256, 512, (c) => {
    c.clearRect(0, 0, 256, 512)
    c.fillStyle = '#eef3ee'
    for (let i = 0; i <= 16; i++) c.fillRect(60, 20 + i * 29, i % 4 ? 46 : 92, 5)
  })
  // Pegada al vidrio, un poco a la izquierda del frente.
  const marcas = pieza(new THREE.CylinderGeometry(1.567, 1.567, 2.6, 24, 1, true, -0.62, 0.5), new THREE.MeshStandardMaterial({ map: escala, transparent: true, opacity: 0.75, depthWrite: false, roughness: 0.7 }), 0, 1.75)
  marcas.renderOrder = 4
  grupo.add(vidrio, marcas)
  return grupo
}

/** Tapa de acero con manija y la válvula que ventea. Cuelga desde la altura del borde del vaso. */
export function crearTapa() {
  const grupo = new THREE.Group()
  const metal = acero({ roughness: 0.26 })
  const valvula = laton({ emissive: COLOR_FASE[GAS], emissiveIntensity: 0 })
  const goma = new THREE.MeshStandardMaterial({ color: 0x1c1c1c, roughness: 0.8 })
  grupo.add(
    torneado([[0, -0.05], [1.6, -0.05], [1.7, -0.05], [1.7, 0], [1.62, 0.04], [1.2, 0.1], [0.5, 0.185], [0, 0.2]], metal, 96),
    pieza(new THREE.TorusGeometry(1.53, 0.035, 12, 96).rotateX(Math.PI / 2), goma, 0, -0.055),
    pieza(new THREE.CylinderGeometry(0.1, 0.13, 0.22, 32), valvula, 0, 0.29),
    pieza(new THREE.CylinderGeometry(0.16, 0.16, 0.07, 32), valvula, 0, 0.42),
  )
  for (const x of [-1, 1]) grupo.add(pieza(new THREE.CylinderGeometry(0.04, 0.04, 0.22, 16), metal, x * 0.75, 0.24))
  for (const x of [-1, 1]) grupo.add(pieza(new THREE.CapsuleGeometry(0.075, 0.42, 6, 20).rotateX(Math.PI / 2), baquelita(), x * 0.75, 0.37))
  conSombra(grupo)
  return { grupo, valvula }
}

/** Termómetro de vidrio sobre una regla de madera pintada, en un pie de acero. Se apoya en y = 0. */
export function crearTermometro() {
  const grupo = new THREE.Group()
  const regla = etiqueta(160, 1024, (c) => {
    c.fillStyle = '#e9e6da'
    c.fillRect(0, 0, 160, 1024)
    c.fillStyle = '#23302c'
    // La columna va de y = 0,35 a 3,25 en una regla que va de 0,2 a 3,6.
    for (let i = 0; i <= 50; i++) {
      const y = 1024 * (1 - (0.75 + (i / 50) * 2.5 - 0.2) / 3.4)
      c.fillRect(104, y - 1.5, i % 5 ? 18 : 36, i % 5 ? 2 : 4)
    }
  })
  const liquido = new THREE.MeshPhysicalMaterial({ color: AMBAR, emissive: AMBAR, emissiveIntensity: 0.35, roughness: 0.2, clearcoat: 1 })
  const tubo = pieza(new THREE.CapsuleGeometry(0.075, 3.1, 8, 24), vidrioFino(0.6), 0, 1.93, 0.09)
  tubo.renderOrder = 3
  const columna = pieza(new THREE.CylinderGeometry(0.036, 0.036, 1, 16), liquido, 0, 0, 0.09)
  const cara = pieza(new THREE.PlaneGeometry(0.52, 3.4), new THREE.MeshStandardMaterial({ map: regla, roughness: 0.6 }), 0, 1.9, 0.011)
  grupo.add(
    pieza(new THREE.CylinderGeometry(0.46, 0.5, 0.1, 48), pintado(0x24322d), 0, 0.05),
    pieza(new RoundedBoxGeometry(0.58, 3.5, 0.06, 4, 0.025), pintado(0x8a6a45), 0, 1.86, -0.022),
    cara, tubo, columna,
    pieza(new THREE.SphereGeometry(0.115, 32, 24), liquido, 0, 0.33, 0.1),
  )
  for (const y of [0.85, 3.35]) grupo.add(pieza(new THREE.TorusGeometry(0.085, 0.016, 10, 28).rotateX(Math.PI / 2), laton(), 0, y, 0.09))
  conSombra(grupo)
  return {
    grupo,
    /** `fraccion` de 0 (tope de frío) a 1 (tope de calor). */
    marcar(fraccion: number) {
      const alto = 0.05 + fraccion * 2.9
      columna.scale.y = alto
      columna.position.y = 0.3 + alto / 2
    },
  }
}
