import * as THREE from 'three'

/** Ruido 3D para los shaders: `ruidoT` (una capa) y `mantoT` (tres), los dos de 0 a 1. */
export const RUIDO_GLSL = `
float azarT(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float ruidoT(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(azarT(i), azarT(i + vec3(1,0,0)), f.x), mix(azarT(i + vec3(0,1,0)), azarT(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(azarT(i + vec3(0,0,1)), azarT(i + vec3(1,0,1)), f.x), mix(azarT(i + vec3(0,1,1)), azarT(i + vec3(1,1,1)), f.x), f.y), f.z);
}
float mantoT(vec3 p) { return ruidoT(p) * 0.55 + ruidoT(p * 2.7) * 0.3 + ruidoT(p * 7.3) * 0.15; }`

function azar(i: number, j: number) {
  const n = Math.sin(i * 127.1 + j * 311.7) * 43758.5453
  return n - Math.floor(n)
}
/** Ruido suave de 0 a 1, para dar relieve a una geometría. */
export function ruido(x: number, z: number) {
  const [i, j] = [Math.floor(x), Math.floor(z)]
  const [u, v] = [THREE.MathUtils.smoothstep(x - i, 0, 1), THREE.MathUtils.smoothstep(z - j, 0, 1)]
  return THREE.MathUtils.lerp(THREE.MathUtils.lerp(azar(i, j), azar(i + 1, j), u), THREE.MathUtils.lerp(azar(i, j + 1), azar(i + 1, j + 1), u), v)
}
