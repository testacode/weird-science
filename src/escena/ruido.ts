/** Ruido 3D para los shaders: `ruidoT` (una capa) y `mantoT` (tres), los dos de 0 a 1. */
export const RUIDO_GLSL = `
float azarT(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float ruidoT(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(azarT(i), azarT(i + vec3(1,0,0)), f.x), mix(azarT(i + vec3(0,1,0)), azarT(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(azarT(i + vec3(0,0,1)), azarT(i + vec3(1,0,1)), f.x), mix(azarT(i + vec3(0,1,1)), azarT(i + vec3(1,1,1)), f.x), f.y), f.z);
}
float mantoT(vec3 p) { return ruidoT(p) * 0.55 + ruidoT(p * 2.7) * 0.3 + ruidoT(p * 7.3) * 0.15; }`
