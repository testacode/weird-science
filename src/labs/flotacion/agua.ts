// Líquido de la pecera: un prisma cuya cara de arriba ondula cuando el objeto la atraviesa.
// Las ondas son una ecuación de ondas amortiguada en una grilla; son vista, no cambian las cuentas del modelo.
import * as THREE from 'three'
import { ALTA } from '../../ui/calidad'

const NX = 84
const NZ = 54
/** Velocidad de las ondas en la Tierra (unidades por segundo del modelo); va con √g. */
const VELOCIDAD = 4
const ROCE = 2.2
/** Apaga primero las ondas más cortas (si no, queda un rizado del tamaño de la grilla). */
const VISCOSIDAD = 0.05
const ALTURA_MAX = 0.12
const PASO = 1 / 240

export interface Golpe {
  /** Velocidad vertical del objeto (unidades por segundo del modelo); 0 si no está cruzando la superficie. */
  v: number
  radio: number
}

/** `medioX`, `medioZ`: interior de la pecera. `base` y `nivel`: alturas del fondo y de la superficie en reposo. */
export function crearAgua(scene: THREE.Scene, medioX: number, medioZ: number, base: number, nivel: number) {
  const n = (NX + 1) * (NZ + 1)
  const alto = new Float32Array(n)
  const vel = new Float32Array(n)
  const dx = (medioX * 2) / NX
  const dz = (medioZ * 2) / NZ
  const en = (i: number, j: number) => j * (NX + 1) + i

  // En Alta el líquido refracta lo que tiene detrás; en Baja es un transparente común.
  // Los reflejos van tenues: la superficie tiene que dejar ver lo que hay abajo desde cualquier ángulo.
  // El espesor va corto a propósito: con el real, la parte sumergida se vería despegada de la que asoma.
  const crearMaterial = (thickness: number, roughness: number, specularIntensity: number) => new THREE.MeshPhysicalMaterial(
    ALTA
      ? { transmission: 1, roughness, ior: 1.33, thickness, attenuationDistance: thickness * 7, specularIntensity }
      : { transparent: true, opacity: 0.32, roughness: 0.05, depthWrite: false },
  )
  const materiales = [crearMaterial(0.02, 0.08, 0.22), crearMaterial(0.04, 0, 0.08)]

  const tapa = new THREE.PlaneGeometry(medioX * 2, medioZ * 2, NX, NZ).rotateX(-Math.PI / 2).translate(0, nivel, 0)
  // Contorno de la grilla en orden: cada punto da un vértice arriba (sigue la onda) y uno abajo.
  const contorno: number[] = []
  for (let i = 0; i <= NX; i++) contorno.push(en(i, NZ))
  for (let j = NZ; j >= 0; j--) contorno.push(en(NX, j))
  for (let i = NX; i >= 0; i--) contorno.push(en(i, 0))
  for (let j = 0; j <= NZ; j++) contorno.push(en(0, j))
  const normales = [[0, 0, 1], [1, 0, 0], [0, 0, -1], [-1, 0, 0]]
  const largos = [NX + 1, NZ + 1, NX + 1, NZ + 1]
  const pTapa = tapa.attributes.position
  const nTapa = tapa.attributes.normal
  const pos: number[] = []
  const nor: number[] = []
  const indices: number[] = []
  let k = 0
  largos.forEach((largo, lado) => {
    for (let s = 0; s < largo; s++, k++) {
      const v = contorno[k]
      pos.push(pTapa.getX(v), nivel, pTapa.getZ(v), pTapa.getX(v), base, pTapa.getZ(v))
      nor.push(...normales[lado], ...normales[lado])
      if (s < largo - 1) indices.push(2 * k, 2 * k + 1, 2 * k + 2, 2 * k + 1, 2 * k + 3, 2 * k + 2)
    }
  })
  const costados = new THREE.BufferGeometry()
  costados.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  costados.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
  costados.setIndex(indices)
  const pCostados = costados.attributes.position
  ;[tapa, costados].forEach((g, i) => {
    const malla = new THREE.Mesh(g, materiales[i])
    malla.renderOrder = 1
    malla.frustumCulled = false
    scene.add(malla)
  })

  // Cáusticas: donde la superficie se curva como una lupa, la luz se junta sobre el fondo.
  const curvatura = new Uint8Array(n)
  const mapa = new THREE.DataTexture(curvatura, NX + 1, NZ + 1, THREE.RedFormat)
  mapa.magFilter = mapa.minFilter = THREE.LinearFilter
  mapa.unpackAlignment = 1
  if (ALTA) {
    const material = new THREE.ShaderMaterial({
      uniforms: { mapa: { value: mapa } },
      vertexShader: 'varying vec2 vUv; void main() { vUv = vec2(uv.x, 1.0 - uv.y); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform sampler2D mapa; varying vec2 vUv; void main() { float c = texture2D(mapa, vUv).r; gl_FragColor = vec4(vec3(1.0, 0.95, 0.85) * min(c * c, 0.4), 1.0); }',
      // Suma luz desde la lista de opacos: si fuera `transparent`, el líquido no la refractaría.
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
    const fondo = new THREE.Mesh(new THREE.PlaneGeometry(medioX * 2, medioZ * 2).rotateX(-Math.PI / 2), material)
    fondo.position.y = base + 0.004
    fondo.renderOrder = 1
    scene.add(fondo)
  }

  /** Diferencia con los vecinos (0 en una superficie plana). Los vidrios reflejan: afuera de la grilla vale lo del borde. */
  function laplaciano(f: Float32Array, i: number, j: number) {
    const k = en(i, j)
    const h = f[k]
    return (
      ((i > 0 ? f[k - 1] : h) + (i < NX ? f[k + 1] : h) - 2 * h) / (dx * dx) +
      ((j > 0 ? f[k - NX - 1] : h) + (j < NZ ? f[k + NX + 1] : h) - 2 * h) / (dz * dz)
    )
  }

  const acel = new Float32Array(n)
  function avanzar(dt: number, g: number, golpe: Golpe) {
    const c2 = VELOCIDAD * VELOCIDAD * (g / 9.8)
    for (let j = 0; j <= NZ; j++) {
      for (let i = 0; i <= NX; i++) {
        const k = en(i, j)
        let a = c2 * laplaciano(alto, i, j) + VISCOSIDAD * laplaciano(vel, i, j) - ROCE * vel[k]
        if (golpe.v) {
          const r = Math.hypot(i * dx - medioX, j * dz - medioZ) - golpe.radio
          a -= golpe.v * 8 * Math.exp(-(r * r) / 0.012)
        }
        acel[k] = a
      }
    }
    for (let k = 0; k < n; k++) vel[k] += acel[k] * dt
    let media = 0
    for (let k = 0; k < n; k++) media += alto[k] = THREE.MathUtils.clamp(alto[k] + vel[k] * dt, -ALTURA_MAX, ALTURA_MAX)
    // El volumen no cambia: la altura media queda en el nivel.
    media /= n
    for (let k = 0; k < n; k++) alto[k] -= media
  }

  function volcar() {
    for (let j = 0; j <= NZ; j++) {
      for (let i = 0; i <= NX; i++) {
        const k = en(i, j)
        const px = (alto[en(Math.min(i + 1, NX), j)] - alto[en(Math.max(i - 1, 0), j)]) / (2 * dx)
        const pz = (alto[en(i, Math.min(j + 1, NZ))] - alto[en(i, Math.max(j - 1, 0))]) / (2 * dz)
        const l = Math.hypot(px, 1, pz)
        pTapa.setY(k, nivel + alto[k])
        nTapa.setXYZ(k, -px / l, 1 / l, -pz / l)
        curvatura[k] = THREE.MathUtils.clamp(-laplaciano(alto, i, j) * 80, 0, 255)
      }
    }
    contorno.forEach((v, k) => pCostados.setY(2 * k, nivel + alto[v]))
    pTapa.needsUpdate = nTapa.needsUpdate = pCostados.needsUpdate = mapa.needsUpdate = true
  }

  let resto = 0
  return {
    /** Tiñe el líquido. */
    pintar(color: THREE.Color) {
      for (const m of materiales) (ALTA ? m.attenuationColor : m.color).copy(color)
    },
    /** Avanza las ondas `dt` segundos del modelo. */
    actualizar(dt: number, g: number, golpe: Golpe) {
      if (dt <= 0) return
      resto = Math.min(resto + dt, 0.06)
      for (; resto >= PASO; resto -= PASO) avanzar(PASO, g, golpe)
      volcar()
    },
  }
}
