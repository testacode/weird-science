// Órganos reales (Human Reference Atlas y BodyParts3D, ver docs/fuentes.md): carga, material de tejido y deformación.
import * as THREE from 'three'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

type Piezas = Record<string, THREE.BufferGeometry>

/**
 * Carga un modelo de `src/modelos/` y devuelve sus piezas por nombre, en metros y en las coordenadas del cuerpo
 * (Y arriba, el lado izquierdo de la persona en +X, el frente en +Z) pasadas por `ubicar`.
 */
export async function cargarPiezas(url: string, ubicar: THREE.Matrix4): Promise<Piezas> {
  const { scene } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(url)
  scene.updateMatrixWorld(true)
  const piezas: Piezas = {}
  scene.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return
    // El archivo guarda enteros comprimidos: acá hacen falta posiciones reales, para poder deformarlas.
    const origen = o.geometry.attributes.position
    const puntos = new Float32Array(origen.count * 3)
    const p = new THREE.Vector3()
    const matriz = ubicar.clone().multiply(o.matrixWorld)
    for (let i = 0; i < origen.count; i++) p.fromBufferAttribute(origen, i).applyMatrix4(matriz).toArray(puntos, i * 3)
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(puntos, 3))
    g.setIndex(o.geometry.index)
    g.computeVertexNormals()
    piezas[o.name] = g
  })
  return piezas
}

/** Escribe en `destino` cuánto se corre el punto `p` cuando el campo vale 1. */
export type Campo = (p: THREE.Vector3, destino: THREE.Vector3) => void

/** Deforma una geometría como suma de campos: devuelve la función que recibe cuánto vale cada uno. */
export function deformable(geometria: THREE.BufferGeometry, campos: Campo[]) {
  const posicion = geometria.attributes.position as THREE.BufferAttribute
  posicion.setUsage(THREE.DynamicDrawUsage)
  const base = Float32Array.from(posicion.array)
  const p = new THREE.Vector3()
  const d = new THREE.Vector3()
  const corridas = campos.map((campo) => {
    const salida = new Float32Array(base.length)
    for (let i = 0; i < base.length; i += 3) {
      campo(p.fromArray(base, i), d.set(0, 0, 0))
      d.toArray(salida, i)
    }
    return salida
  })
  return (valores: number[]) => {
    const destino = posicion.array
    destino.set(base)
    corridas.forEach((corrida, c) => {
      const k = valores[c]
      if (k !== 0) for (let i = 0; i < destino.length; i++) destino[i] += k * corrida[i]
    })
    posicion.needsUpdate = true
  }
}

export interface OpcionesTejido extends THREE.MeshPhysicalMaterialParameters {
  /** Color de las manchas (sin él, el color es parejo). */
  mancha?: number
  /** Manchas por unidad. */
  grano?: number
  /** Cuánto se nota el relieve. */
  relieve?: number
  /** Estira las manchas en fibras: cuánto se comprime el ruido en cada eje. */
  fibras?: [number, number, number]
  /** Opacidad en los bordes (donde la superficie se ve de canto): da volumen a lo translúcido. */
  canto?: number
}

const RUIDO = `
varying vec3 vTejido;
uniform vec3 uMancha; uniform vec3 uFibras; uniform float uGrano; uniform float uRelieve; uniform float uCanto; uniform float uMezcla;
float azarT(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float ruidoT(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(azarT(i), azarT(i + vec3(1,0,0)), f.x), mix(azarT(i + vec3(0,1,0)), azarT(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(azarT(i + vec3(0,0,1)), azarT(i + vec3(1,0,1)), f.x), mix(azarT(i + vec3(0,1,1)), azarT(i + vec3(1,1,1)), f.x), f.y), f.z);
}
float mantoT(vec3 p) { return ruidoT(p) * 0.55 + ruidoT(p * 2.7) * 0.3 + ruidoT(p * 7.3) * 0.15; }`

/** Tejido húmedo: color con manchas, relieve fino y una película brillante. Todo sale de la posición, sin texturas. */
export function tejido({ mancha, grano = 3, relieve = 0.02, fibras = [1, 1, 1], canto, ...resto }: OpcionesTejido) {
  const material = new THREE.MeshPhysicalMaterial({ roughness: 0.5, clearcoat: 0.45, clearcoatRoughness: 0.32, specularIntensity: 0.6, side: THREE.DoubleSide, ...resto })
  if (canto !== undefined) Object.assign(material, { transparent: true, depthWrite: false })
  material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, {
      uMancha: { value: new THREE.Color(mancha) }, uMezcla: { value: mancha === undefined ? 0 : 0.7 }, uFibras: { value: new THREE.Vector3(...fibras) }, uGrano: { value: grano },
      uRelieve: { value: relieve }, uCanto: { value: canto ?? 0 },
    })
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vTejido;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvTejido = position;')
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\n${RUIDO}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float mantoTej = mantoT(vTejido * uFibras * uGrano);
        diffuseColor.rgb = mix(diffuseColor.rgb, uMancha, smoothstep(0.42, 0.78, mantoTej) * uMezcla);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor + (mantoTej - 0.5) * 0.35, 0.08, 1.0);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        {
          float altoTej = mantoT(vTejido * uFibras * uGrano * 4.0) * uRelieve;
          vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition);
          vec3 r1 = cross(py, normal), r2 = cross(normal, px);
          float det = dot(px, r1);
          normal = normalize(abs(det) * normal - sign(det) * (dFdx(altoTej) * r1 + dFdy(altoTej) * r2));
        }
        ${canto === undefined ? '' : 'diffuseColor.a = mix(diffuseColor.a, uCanto, pow(1.0 - abs(dot(normal, normalize(vViewPosition))), 2.0));'}`)
  }
  material.customProgramCacheKey = () => `tejido${canto === undefined ? '' : '-canto'}`
  return material
}
