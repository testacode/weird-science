// El volcán cortado por la mitad (se ve el conducto) y su erupción: coladas y fuentes de lava, columna de ceniza y bombas.
import * as THREE from 'three'
import { conSombra } from '../../escena/estudio'
import { magma, roca } from '../../escena/naturaleza'
import type { Nube, Particula } from './nube'
import { rampa } from './nube'

const T_LAVA = 11, T_FUENTE = 12, T_CENIZA = 13, T_BOMBA = 14, T_BRASA = 15
const GRAVEDAD = 3.4

export interface Erupcion {
  /** 0 → 1: la erupción llega a su régimen. */
  nivel: number
  /** Explosividad 0 → 1. */
  e: number
  /** Viscosidad normalizada 0 → 1 (fluida → pastosa). */
  eta: number
}

/** Forma del cono según la viscosidad: escudo ancho y bajo si es fluido, cono alto y empinado si es pastoso. */
function perfil(eta: number) {
  const base = 2.2 - 1.0 * eta
  const alto = 0.7 + 0.75 * eta
  const crater = 0.2
  const q = 0.9 + 0.5 * eta
  const radio = (u: number) => crater + u * (base - crater)
  const altura = (u: number) => alto * (1 - u) ** q
  const largo = Math.hypot(base - crater, alto) * 1.05
  return { base, alto, crater, q, radio, altura, largo }
}

/** Cuánto corre la lava por el llano, según la viscosidad normalizada. */
const rodar = (eta: number) => 0.3 + 3.2 * (1 - eta)

/** Surcos de erosión en la falda: nada en el cráter ni en el plano del corte, donde tiene que coincidir con la cara. */
function surcar(g: THREE.BufferGeometry, base: number, crater: number) {
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    const [x, z] = [p.getX(i), p.getZ(i)]
    const r = Math.hypot(x, z)
    if (r <= crater) continue
    const a = Math.atan2(z, x)
    const u = (r - crater) / (base - crater)
    const surco = Math.abs(Math.sin(a * 9 + 1.3 * Math.sin(a * 4))) * 0.6 + Math.abs(Math.sin(a * 23 + u * 3)) * 0.4
    p.setY(i, p.getY(i) - 0.16 * surco * Math.sin(Math.PI * u) * Math.min(1, Math.abs(Math.sin(a)) * 3))
  }
  g.computeVertexNormals()
}

/** La cara cortada del cono: coladas y cenizas de erupciones viejas, en capas paralelas a la falda. */
function materialCorte() {
  /** Radio de la base, alto, radio del cráter y exponente de la falda (los de `perfil`). */
  const medidas = { value: new THREE.Vector4(1, 1, 0.2, 1) }
  const material = roca({ color: 0xffffff, grano: 5, relieve: 0.04 })
  const previo = material.onBeforeCompile
  material.onBeforeCompile = (s, renderer) => {
    previo.call(material, s, renderer)
    s.uniforms.uMedidas = medidas
    s.fragmentShader = s.fragmentShader.replace('void main() {', 'uniform vec4 uMedidas;\nvoid main() {').replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      {
        float u = clamp((abs(vTejido.x) - uMedidas.z) / (uMedidas.x - uMedidas.z), 0.0, 1.0);
        float hondo = uMedidas.y * pow(1.0 - u, uMedidas.w) - vTejido.y;
        float capa = hondo * 6.5 + (mantoTej - 0.5) * 1.1;
        float cual = floor(capa), f = fract(capa);
        vec3 ceniza = mix(vec3(0.33, 0.25, 0.18), vec3(0.44, 0.33, 0.22), azarT(vec3(cual, 3.0, 1.0)));
        vec3 lava = mix(vec3(0.075, 0.062, 0.06), vec3(0.17, 0.075, 0.05), azarT(vec3(cual, 7.0, 2.0)));
        diffuseColor.rgb = mix(ceniza, lava, smoothstep(0.42, 0.5, f) * (1.0 - smoothstep(0.92, 1.0, f))) * (0.65 + 0.6 * mantoTej);
      }`)
  }
  material.customProgramCacheKey = () => 'corte-volcan'
  return { material, medidas }
}

export function crearVolcan(scene: THREE.Scene, brillo: Nube, humo: Nube) {
  const grupo = new THREE.Group()
  scene.add(grupo)
  let forma = perfil(0)
  let etaForma = -1
  let activo = false
  let mostrando = true
  let limites = { izq: -Infinity, der: Infinity }
  let fraccion = { lava: 0, fuente: 0, ceniza: 0, bomba: 0 }
  const material = roca({ color: 0x4b413b, mancha: 0x2c2624, grano: 3.5, relieve: 0.06, side: THREE.DoubleSide })
  const { material: corte, medidas } = materialCorte()
  const dentro = magma({ costra: 0, grano: 5 })
  /** Las dos coladas que bajan por el borde del corte. */
  const colada = magma({ costra: 0.25, grano: 4 })
  const cuerpo = new THREE.Group()
  grupo.add(cuerpo)

  function reconstruir(eta: number) {
    cuerpo.children.forEach((o) => o instanceof THREE.Mesh && o.geometry.dispose())
    cuerpo.clear()
    forma = perfil(eta)
    const { base, alto, crater, q, radio, altura } = forma
    const flanco = Array.from({ length: 41 }, (_, i) => new THREE.Vector2(radio(1 - i / 40), altura(1 - i / 40)))
    // La mitad de atrás del cono: el plano del corte (z = 0) queda de frente.
    const falda = new THREE.LatheGeometry([...flanco, new THREE.Vector2(crater * 0.55, alto - 0.12), new THREE.Vector2(0, alto - 0.15)], 140, Math.PI / 2, Math.PI)
    surcar(falda, base, crater)
    const lateral = conSombra(new THREE.Mesh(falda, material))
    const izq = flanco.map((v) => new THREE.Vector2(-v.x, v.y))
    const cara = new THREE.Mesh(
      new THREE.ShapeGeometry(new THREE.Shape([new THREE.Vector2(-base, 0), ...izq, new THREE.Vector2(0, alto - 0.15), ...[...flanco].reverse(), new THREE.Vector2(base, 0)])),
      corte,
    )
    medidas.value.set(base, alto, crater, q)
    cara.position.z = 0.025
    cara.receiveShadow = true
    const conducto = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, alto - 0.1, 14, 12), dentro)
    conducto.position.set(0, (alto - 0.1) / 2, 0.03)
    conducto.renderOrder = 1
    cuerpo.add(lateral, cara, conducto)
    for (const lado of [-1, 1] as const) {
      const tope = lado < 0 ? cx() - limites.izq : limites.der - cx()
      const lejos = Math.min(base + rodar(eta) * 0.9, tope)
      const ruta = [...flanco].reverse().map((v) => new THREE.Vector3(lado * v.x, v.y + 0.015, 0.03))
      if (lejos > base + 0.1) for (let i = 1; i <= 12; i++) ruta.push(new THREE.Vector3(lado * (base + ((lejos - base) * i) / 12), 0.025, 0.03))
      const malla = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(ruta), 120, 0.045, 10), colada)
      malla.renderOrder = 1
      cuerpo.add(malla)
    }
  }

  const cx = () => grupo.position.x
  const base = () => grupo.position.y
  const azar = () => Math.random() - 0.5

  return {
    colocar(volcan: { x: number; base: number; izq: number; der: number } | null) {
      activo = volcan !== null
      grupo.visible = activo && mostrando
      if (volcan) {
        grupo.position.set(volcan.x, volcan.base, 0)
        limites = { izq: volcan.izq, der: volcan.der }
        // Lo que corre la colada depende de los límites: rehacerla.
        etaForma = -1
      }
    },
    /** Esconde o muestra el volcán (mientras una pregunta espera, el borde sin volcán no tiene que delatarse). */
    mostrar(si: boolean) {
      mostrando = si
      grupo.visible = activo && si
    },
    /** Cuánto del conducto se ve prendido (0 → 1) mientras el magma sube. */
    conducto(v: number) {
      dentro.uniforms.nivel.value = v
    },
    emitir(dt: number, { nivel, e, eta }: Erupcion) {
      if (!activo || dt <= 0) return
      const etaQ = Math.round(eta * 20) / 20
      if (etaQ !== etaForma) {
        etaForma = etaQ
        reconstruir(etaQ)
      }
      const I = rampa(nivel, 0, 0.5)
      // Con el magma explosivo no hay colada: sale todo por el aire.
      const lava = 1 - rampa(e, 0.25, 0.7)
      colada.uniforms.nivel.value = lava
      colada.uniforms.avance.value = nivel * 1.06
      colada.uniforms.costra.value = 0.1 + 0.5 * eta
      const cima = base() + forma.alto
      const sale = { x: cx(), y: cima - 0.05 }
      if (I > 0) brillo.emitir({ tipo: T_BRASA, ...sale, z: 0.06, vida: dt * 1.6, tam: 0.9 + 0.5 * I, r: 1, g: 0.5, b: 0.15, a: 0.22 * I })
      const ritmos = {
        lava: 26 * I * lava,
        fuente: 22 * I * (0.35 + 0.65 * Math.min(1, e / 0.4)) * (1 - rampa(e, 0.55, 0.9)),
        ceniza: 70 * I * rampa(e, 0.3, 0.6),
        bomba: 7 * I * rampa(e, 0.45, 0.9),
      }
      for (const k of ['lava', 'fuente', 'ceniza', 'bomba'] as const) {
        fraccion[k] += ritmos[k] * dt
        for (; fraccion[k] >= 1; fraccion[k]--) {
          if (k === 'lava') {
            const velocidad = 0.5 + 1.1 * (1 - eta)
            brillo.emitir({ tipo: T_LAVA, x: sale.x, y: sale.y, z: 0.05 + Math.random() * 0.06, v: Math.random() < 0.5 ? -1 : 1, vx: velocidad, u: 0, vida: (forma.largo + rodar(eta)) / velocidad })
          } else if (k === 'fuente') {
            brillo.emitir({ tipo: T_FUENTE, ...sale, z: 0.05 + azar() * 0.1, vx: azar() * 0.7, vy: 1.4 + 1.8 * e + Math.random() * 0.6, vida: 1.8, tam: 0.13, r: 1, g: 0.62, b: 0.2 })
          } else if (k === 'ceniza') {
            humo.emitir({ tipo: T_CENIZA, ...sale, z: azar() * 0.5, vx: azar() * 0.6, vy: 1 + 1.6 * e + Math.random() * 0.4, vida: 3.6 + Math.random(), tam: 0.3 })
          } else {
            brillo.emitir({ tipo: T_BOMBA, ...sale, z: azar() * 0.4, vx: azar() * 3.2, vy: 2.4 + Math.random() * 2.2, vida: 2.6, tam: 0.1, r: 1, g: 0.5, b: 0.18 })
          }
        }
      }
    },
    mover(p: Particula, dt: number): boolean {
      const k = p.edad / p.vida
      switch (p.tipo) {
        case T_LAVA: {
          p.u += p.vx * dt
          const d = p.u
          if (d < forma.largo) {
            const t = d / forma.largo
            p.x = cx() + p.v * forma.radio(t)
            p.y = base() + forma.altura(t)
          } else {
            p.x = cx() + p.v * (forma.base + (d - forma.largo) * 0.9)
            p.y = base() + 0.02
            // La colada se frena en el borde del continente o del bloque.
            if (p.x < limites.izq || p.x > limites.der) p.vida = 0
          }
          p.tam = 0.17 - 0.06 * k
          p.r = 1
          p.g = 0.55 - 0.35 * k
          p.b = 0.12
          p.a = 0.6 - 0.4 * k
          return true
        }
        case T_FUENTE:
        case T_BOMBA: {
          p.vy -= (p.tipo === T_BOMBA ? GRAVEDAD * 1.3 : GRAVEDAD) * dt
          p.x += p.vx * dt
          p.y += p.vy * dt
          p.a = 1 - rampa(k, 0.6, 1)
          p.g = 0.62 - 0.3 * k
          return true
        }
        case T_CENIZA: {
          p.vy *= Math.exp(-0.6 * dt)
          p.vx += (p.x - cx()) * 0.45 * rampa(k, 0.35, 1) * dt + azar() * 1.2 * dt
          p.x += p.vx * dt
          p.y += p.vy * dt
          p.tam = 0.42 + 1.35 * k
          // Al salir la ilumina la lava; arriba se aclara.
          const gris = 0.13 + 0.17 * k
          const fuego = Math.exp(-k * 16)
          p.r = gris + 0.012 + 0.9 * fuego
          p.g = gris + 0.22 * fuego
          p.b = gris - 0.01
          p.a = 0.85 * rampa(k, 0, 0.04) * (1 - rampa(k, 0.55, 1))
          return true
        }
        default:
          return false
      }
    },
    /** Rebobina la erupción (cambió el borde o el magma). */
    reiniciar() {
      fraccion = { lava: 0, fuente: 0, ceniza: 0, bomba: 0 }
    },
  }
}
export type Volcan = ReturnType<typeof crearVolcan>
