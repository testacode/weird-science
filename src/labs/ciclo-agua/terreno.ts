import * as THREE from 'three'
import { conSombra } from '../../escena/estudio'
import { roca } from '../../escena/naturaleza'
import { MEDIO_X, MEDIO_Z } from './constantes'

const NX = 180
const NZ = 76
const ARENA = new THREE.Color(0xa8916a)
const TIERRA = new THREE.Color(0x6a4c33)
const PASTO = new THREE.Color(0x4a5f28)
const ROCA = new THREE.Color(0x77706a)

const paso = THREE.MathUtils.smoothstep

/** Altura del terreno en (x, z): costa que sube del fondo del mar, llanura en pendiente suave y, con `m` = 1, una montaña. */
export function alturaTerreno(x: number, z: number, m: number): number {
  const base = 0.15 + 1.1 * paso(x, -2.4, -0.7) + 0.1 * Math.max(0, x + 0.7)
  const monte = 1.9 * m * Math.exp(-(((x - 1.9) / 1.15) ** 2)) * (0.9 + 0.1 * Math.cos(z * 1.3))
  return base + monte + (x > -0.8 ? 0.03 * Math.sin(x * 2.3 + z * 1.7) : 0)
}

/** Corte del suelo: humus con raíces, tierra, subsuelo con piedras y roca. El atributo `hondo` va de 0 (superficie) a 1 (fondo). */
function materialCorte() {
  const material = roca({ color: 0xffffff, grano: 6, relieve: 0.05, side: THREE.DoubleSide })
  const previo = material.onBeforeCompile
  material.onBeforeCompile = (s, renderer) => {
    previo.call(material, s, renderer)
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float hondo; varying float vHondo;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvHondo = hondo;')
    s.fragmentShader = s.fragmentShader.replace('void main() {', `varying float vHondo;
      // Piedras: la distancia al centro más cercano de una grilla desordenada.
      float piedraT(vec3 p) {
        vec3 i = floor(p), f = fract(p); float d = 1.0;
        for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) {
          vec3 o = vec3(float(x), float(y), float(z)), q = i + o;
          d = min(d, length(o + vec3(azarT(q), azarT(q + 7.0), azarT(q + 13.0)) - f));
        }
        return d;
      }
      void main() {`).replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      {
        float h = vHondo + (mantoTej - 0.5) * 0.16;
        vec3 capa = mix(vec3(0.032, 0.02, 0.012), vec3(0.13, 0.072, 0.036), smoothstep(0.08, 0.16, h));
        capa = mix(capa, vec3(0.21, 0.14, 0.08), smoothstep(0.38, 0.48, h));
        capa = mix(capa, vec3(0.1, 0.1, 0.105), smoothstep(0.74, 0.8, h));
        float piedra = 1.0 - smoothstep(0.24, 0.3, piedraT(vTejido * 5.5));
        capa = mix(capa, vec3(0.27, 0.25, 0.23) * (0.6 + 0.6 * mantoTej), piedra * smoothstep(0.2, 0.4, h) * (1.0 - smoothstep(0.72, 0.78, h)));
        diffuseColor.rgb = capa * (0.6 + 0.8 * mantoTej);
      }`)
  }
  material.customProgramCacheKey = () => 'corte-suelo'
  return material
}

/** Suelo de la maqueta: superficie con relieve, y un "corte" por los costados (el frente deja ver el subsuelo). */
export function crearTerreno(scene: THREE.Scene) {
  let m = 0
  let verde = 0
  let humedad = 0

  const plano = new THREE.PlaneGeometry(MEDIO_X * 2, MEDIO_Z * 2, NX, NZ).rotateX(-Math.PI / 2)
  const pos = plano.getAttribute('position')
  const colores = new Float32Array(pos.count * 3)
  plano.setAttribute('color', new THREE.BufferAttribute(colores, 3))
  const suelo = new THREE.Mesh(plano, roca({ color: 0xffffff, vertexColors: true, grano: 8, relieve: 0.03 }))
  scene.add(conSombra(suelo))

  // Costados: un anillo de puntos alrededor del suelo, de la superficie al fondo.
  const borde: [number, number][] = []
  for (let i = 0; i <= NX; i++) borde.push([-MEDIO_X + (i * 2 * MEDIO_X) / NX, MEDIO_Z])
  for (let k = 1; k <= NZ; k++) borde.push([MEDIO_X, MEDIO_Z - (k * 2 * MEDIO_Z) / NZ])
  for (let i = NX - 1; i >= 0; i--) borde.push([-MEDIO_X + (i * 2 * MEDIO_X) / NX, -MEDIO_Z])
  for (let k = NZ - 1; k >= 1; k--) borde.push([-MEDIO_X, -MEDIO_Z + (k * 2 * MEDIO_Z) / NZ])
  const n = borde.length
  const costado = new THREE.BufferGeometry()
  const cPos = new Float32Array(n * 2 * 3)
  borde.forEach(([x, z], i) => cPos.set([x, 0, z, x, 0, z], i * 6))
  costado.setAttribute('position', new THREE.BufferAttribute(cPos, 3))
  costado.setAttribute('hondo', new THREE.BufferAttribute(Float32Array.from({ length: n * 2 }, (_, i) => i % 2), 1))
  costado.setIndex(borde.flatMap((_, i) => {
    const [a, b] = [i * 2, ((i + 1) % n) * 2]
    return [a, a + 1, b, b, a + 1, b + 1]
  }))
  scene.add(conSombra(new THREE.Mesh(costado, materialCorte())))

  const altura = (x: number, z: number) => alturaTerreno(x, z, m)

  function dibujarRelieve() {
    for (let i = 0; i < pos.count; i++) pos.setY(i, altura(pos.getX(i), pos.getZ(i)))
    pos.needsUpdate = true
    plano.computeVertexNormals()
    borde.forEach(([x, z], i) => (cPos[i * 6 + 1] = altura(x, z)))
    costado.getAttribute('position').needsUpdate = true
    costado.computeVertexNormals()
  }

  const c = new THREE.Color()
  function pintar() {
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i)
      const h = pos.getY(i)
      const pasto = verde * (1 - paso(h, 1.8, 2.5)) * paso(x, -1.2, -0.7)
      c.copy(TIERRA).lerp(PASTO, pasto * 0.85).lerp(ROCA, paso(h, 2.1, 2.9))
      c.lerp(ARENA, 1 - paso(h, 0.6, 1.3))
      c.multiplyScalar(1 - 0.3 * humedad)
      c.toArray(colores, i * 3)
    }
    plano.getAttribute('color').needsUpdate = true
  }

  dibujarRelieve()
  pintar()

  return {
    altura,
    /** `relieve` de 0 a 1; `pasto` (plantas) y `mojado` (suelo) de 0 a 1. Solo recalcula lo que cambió. */
    actualizar(relieve: number, pasto: number, mojado: number) {
      const cambioRelieve = Math.abs(relieve - m) > 1e-4
      const cambioColor = Math.abs(pasto - verde) > 0.02 || Math.abs(mojado - humedad) > 0.02
      if (cambioRelieve) {
        m = relieve
        dibujarRelieve()
      }
      if (cambioColor || cambioRelieve) {
        verde = pasto
        humedad = mojado
        pintar()
      }
    },
  }
}
