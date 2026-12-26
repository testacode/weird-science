import * as THREE from 'three'
import { cargarMapas, proyectarUV } from '../../escena/texturas'
import maderaColor from '../../texturas/madera-color.webp'
import maderaNormal from '../../texturas/madera-normal.webp'
import maderaRugosidad from '../../texturas/madera-rugosidad.webp'
import piedraColor from '../../texturas/piedra-color.webp'
import piedraNormal from '../../texturas/piedra-normal.webp'
import piedraRugosidad from '../../texturas/piedra-rugosidad.webp'
import { COLOR_OBJETO } from './constantes'
import { bloque, bocaDelCasco, casco, cierre, cilindro, huevo, nivelDentro, piedra, tapita } from './formas'
import { ORDEN_OBJETOS, dimensiones, type Config, type Estado, type IdObjeto } from './model'
import { ESCALA, SUPERFICIE_Y, mundoY } from './pecera'
import { texturaCascara, texturaCepillado, texturaHielo } from './pintadas'

// Cada objeto se modela de tamaño 1 × 1 × 1 centrado en el origen; `actualizar` lo escala a sus dimensiones reales.

/**
 * Mezcla con lo de atrás sin pasar a la lista de transparentes: el líquido solo refracta lo que está en la de opacos,
 * así que con `transparent: true` el hielo desaparecería bajo el agua. Se dibuja al final de esa lista (`renderOrder`).
 */
const TRASLUCIDO: THREE.MaterialParameters = {
  blending: THREE.CustomBlending, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
}

function crearBarco() {
  const pintura = new THREE.MeshPhysicalMaterial({ color: COLOR_OBJETO.barco, metalness: 0.55, roughness: 0.38, clearcoat: 0.7, clearcoatRoughness: 0.15 })
  const grupo = new THREE.Group()
  const cuerpo = new THREE.Mesh(casco(), pintura)

  // Solo se ve la superficie del líquido que entró: los costados los tapa la chapa.
  const dentro = new THREE.Mesh(bocaDelCasco(), new THREE.MeshPhysicalMaterial({ ...TRASLUCIDO, opacity: 0.72, roughness: 0.04 }))
  dentro.renderOrder = 2
  // Tapa invisible en la borda: escribe profundidad para que el agua de la pecera no se dibuje dentro del casco.
  const tapa = new THREE.Mesh(bocaDelCasco(), new THREE.MeshBasicMaterial({ colorWrite: false }))
  tapa.position.y = 0.499
  tapa.renderOrder = 3

  // Agujero, con aro magenta (el color del peso que se agrega).
  const agujero = new THREE.Group()
  agujero.add(
    new THREE.Mesh(new THREE.CircleGeometry(0.05, 32), new THREE.MeshBasicMaterial({ color: 0x030606 })),
    new THREE.Mesh(new THREE.RingGeometry(0.05, 0.072, 32), new THREE.MeshBasicMaterial({ color: 0xff5fa2, toneMapped: false })),
  )
  agujero.scale.y = 1 / 0.55
  grupo.add(cuerpo, dentro, tapa, agujero)
  // Se apoya sobre la chapa buscando el punto del casco con un rayo, con la inclinación del costado.
  const rayo = new THREE.Raycaster(new THREE.Vector3(-0.05, -0.28, 2), new THREE.Vector3(0, 0, -1))
  const toque = rayo.intersectObject(cuerpo)[0]
  if (toque?.face) {
    agujero.position.copy(toque.point).addScaledVector(toque.face.normal, 0.012)
    agujero.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), toque.face.normal)
  }
  return { grupo, dentro, tapa, agujero }
}

export function crearObjetos(scene: THREE.Scene) {
  const malla = (g: THREE.BufferGeometry, m: THREE.Material) => new THREE.Mesh(g, m)
  const barco = crearBarco()
  const hielo = malla(bloque(0.07), new THREE.MeshPhysicalMaterial({
    ...TRASLUCIDO, map: texturaHielo(), roughness: 0.12, bumpMap: texturaHielo(), bumpScale: 0.6, clearcoat: 1, clearcoatRoughness: 0.04, ior: 1.31,
  }))
  hielo.renderOrder = 2
  const grupos: Record<IdObjeto, THREE.Object3D> = {
    madera: malla(proyectarUV(bloque(0.025), 0.55), new THREE.MeshStandardMaterial({ ...cargarMapas(maderaColor, maderaNormal, maderaRugosidad), color: 0xe8b984, normalScale: new THREE.Vector2(1.6, 1.6) })),
    hielo,
    plastico: malla(tapita(), new THREE.MeshPhysicalMaterial({ color: 0xc9211c, roughness: 0.36, sheen: 0.4, sheenColor: 0xff8a7a, sheenRoughness: 0.5 })),
    piedra: malla(piedra(), new THREE.MeshStandardMaterial({ ...cargarMapas(piedraColor, piedraNormal, piedraRugosidad), color: 0xd8dcda, normalScale: new THREE.Vector2(1.4, 1.4) })),
    metal: malla(cilindro(), new THREE.MeshPhysicalMaterial({ color: 0x9ea3a8, metalness: 1, roughness: 0.34, roughnessMap: texturaCepillado(), anisotropy: 0.6 })),
    huevo: malla(huevo(), new THREE.MeshPhysicalMaterial({ map: texturaCascara(), roughness: 0.55, bumpMap: texturaCascara(), bumpScale: 0.25, sheen: 0.3, sheenColor: 0xffd9b8 })),
    barco: barco.grupo,
  }
  for (const id of ORDEN_OBJETOS) {
    grupos[id].visible = false
    grupos[id].traverse((o) => (o.castShadow = o.receiveShadow = true))
    scene.add(grupos[id])
  }
  // El líquido de adentro, la tapa invisible y el agujero no dan sombra propia.
  for (const o of [barco.dentro, barco.tapa, ...barco.agujero.children]) o.castShadow = false

  return {
    actualizar(c: Config, e: Estado, colorLiquido: THREE.Color) {
      const dim = dimensiones(c)
      for (const id of ORDEN_OBJETOS) grupos[id].visible = id === c.objeto
      const g = grupos[c.objeto]
      g.position.set(0, mundoY(e.y), 0)
      g.scale.set(dim.ancho * ESCALA, dim.alto * ESCALA, dim.ancho * ESCALA)
      g.rotation.y = c.objeto === 'barco' ? -0.5 : c.objeto === 'madera' || c.objeto === 'hielo' ? 0.4 : 0
      if (c.objeto !== 'barco') return
      const y = nivelDentro(e.lleno)
      barco.dentro.visible = e.lleno > 0.005
      barco.dentro.position.y = y - 0.003
      barco.dentro.scale.set(cierre(y), 1, cierre(y))
      barco.dentro.material.color.copy(colorLiquido)
      barco.tapa.visible = mundoY(e.y + dim.alto / 2) > SUPERFICIE_Y
      barco.agujero.visible = c.agujero
    },
  }
}
