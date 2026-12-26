// Roca, agua y magma para las maquetas de la Tierra. Todo sale de la posición y del tiempo, sin texturas.
import * as THREE from 'three'
import { tejido, type OpcionesTejido } from './organos'
import { RUIDO_GLSL } from './ruido'

/** Roca o tierra seca: mate, con vetas y relieve. `fibras` con mucho en Y la muestra en estratos. */
export const roca = (extra: OpcionesTejido) =>
  tejido({ roughness: 0.94, clearcoat: 0, specularIntensity: 0.25, relieve: 0.05, grano: 2.5, side: THREE.FrontSide, ...extra })

/** Hora de todo lo que fluye (segundos); la mueve cada lab con `correr`. */
const reloj = { value: 0 }
export const correr = (dt: number) => void (reloj.value += dt)

export interface OpcionesAgua extends THREE.MeshPhysicalMaterialParameters {
  /** Olas por unidad. */
  olas?: number
  /** Alto de las olas (solo se ve en los reflejos). */
  marejada?: number
  /** Hacia dónde corre, en unidades por segundo sobre X y Z. */
  corriente?: [number, number]
}

/** Superficie de agua: reflejos que se mueven con olas chicas. */
export function aguaViva({ olas = 5, marejada = 0.02, corriente = [0.12, 0.05], ...resto }: OpcionesAgua = {}) {
  const material = new THREE.MeshPhysicalMaterial({ color: 0x1f6f8c, roughness: 0.12, specularIntensity: 0.8, transparent: true, opacity: 0.62, depthWrite: false, ...resto })
  material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uReloj: reloj, uOlas: { value: new THREE.Vector4(olas, marejada, ...corriente) } })
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAgua;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAgua = (modelMatrix * vec4(position, 1.0)).xyz;')
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vAgua; uniform float uReloj; uniform vec4 uOlas;\n${RUIDO_GLSL}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        {
          vec2 corrida = vAgua.xz - uOlas.zw * uReloj;
          float ola = (ruidoT(vec3(corrida * uOlas.x, uReloj * 0.7)) + 0.5 * ruidoT(vec3(corrida.yx * uOlas.x * 2.3, 4.0 - uReloj * 0.9))) * uOlas.y;
          vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition);
          vec3 r1 = cross(py, normal), r2 = cross(normal, px);
          float det = dot(px, r1);
          normal = normalize(abs(det) * normal - sign(det) * (dFdx(ola) * r1 + dFdy(ola) * r2));
        }`)
  }
  material.customProgramCacheKey = () => 'agua-viva'
  return material
}

/**
 * Magma o lava: costra oscura con el fuego asomando, que se mueve. Uniforms: `nivel` (0 a 1, cuánto se ve), `avance` (hasta
 * qué parte del largo llegó, con el UV de un tubo) y `costra` (0 fluida, 1 casi apagada). Con `vetas` solo se ven hilos:
 * roca sólida con un poco de fundido. El atributo opcional `borde` (0 adentro, 1 en la orilla) la esfuma.
 */
export function magma({ costra = 0.2, vetas = false, grano = 3 } = {}) {
  return new THREE.ShaderMaterial({
    uniforms: { uReloj: reloj, nivel: { value: 0 }, avance: { value: 1 }, costra: { value: costra } },
    vertexShader: 'attribute float borde; varying float vBorde; varying vec3 vP; varying float vLargo; void main() { vBorde = borde; vP = position; vLargo = uv.x; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
      uniform float uReloj; uniform float nivel; uniform float avance; uniform float costra; varying float vBorde; varying vec3 vP; varying float vLargo;
      ${RUIDO_GLSL}
      void main() {
        vec3 p = vP * ${grano.toFixed(2)};
        float n = mantoT(p + vec3(0.0, -uReloj * 0.25, uReloj * 0.05));
        float f = mantoT(p * 2.2 + n * 2.5 - vec3(0.0, uReloj * 0.4, 0.0));
        float calor = clamp((n * 0.4 + f * 0.6 - 0.22 - costra * 0.25) * 2.4, 0.0, 1.0);
        vec3 color = mix(vec3(0.09, 0.014, 0.006), vec3(1.25, 0.17, 0.015), smoothstep(0.0, 0.45, calor));
        color = mix(color, vec3(2.1, 0.95, 0.2), smoothstep(0.45, 1.0, calor));
        float a = nivel * (1.0 - smoothstep(0.62, 1.0, vBorde + (n - 0.5) * 0.7)) * (1.0 - smoothstep(avance - 0.06, avance, vLargo * 0.94));
        ${vetas ? 'float hilo = 1.0 - smoothstep(0.0, 0.07, abs(f - 0.5)); color = mix(vec3(0.75, 0.13, 0.02), vec3(2.0, 0.8, 0.14), hilo); a *= 0.3 + 0.7 * hilo;' : ''}
        gl_FragColor = vec4(color, a);
      }`,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  })
}

/** Polígono convexo (en el plano XY) con el atributo `borde` que usa `magma` para esfumarse. */
export function mancha(contorno: [number, number][]) {
  const n = contorno.length
  const [cx, cy] = [0, 1].map((k) => contorno.reduce((s, p) => s + p[k], 0) / n)
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute([cx, cy, 0, ...contorno.flatMap(([x, y]) => [x, y, 0])], 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((n + 1) * 2), 2))
  g.setAttribute('borde', new THREE.Float32BufferAttribute([0, ...contorno.map(() => 1)], 1))
  g.setIndex(contorno.flatMap((_, i) => [0, i + 1, ((i + 1) % n) + 1]))
  return g
}
