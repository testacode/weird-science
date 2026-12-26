// Humo, nubes y vapor: puntos con volumen propio (una bocanada con relieve, iluminada desde arriba), y puntos de luz para brasas.
import * as THREE from 'three'

const LADO = 128
const VARIANTES = 4

/** Ruido de valores suave en 2D, sumado en octavas (0 a 1). */
function manto(x: number, y: number, semilla: number) {
  const azar = (i: number, j: number) => {
    const n = Math.sin(i * 127.1 + j * 311.7 + semilla * 74.7) * 43758.5453
    return n - Math.floor(n)
  }
  let suma = 0
  let peso = 0.5
  for (let o = 0; o < 5; o++) {
    const [i, j] = [Math.floor(x), Math.floor(y)]
    const [fx, fy] = [x - i, y - j].map((f) => f * f * (3 - 2 * f))
    const arriba = azar(i, j) + (azar(i + 1, j) - azar(i, j)) * fx
    const abajo = azar(i, j + 1) + (azar(i + 1, j + 1) - azar(i, j + 1)) * fx
    suma += peso * (arriba + (abajo - arriba) * fy)
    peso /= 2
    x *= 2.03
    y *= 2.03
  }
  return suma / 0.97
}

/** Cuatro bocanadas en fila: en rojo, cuánta luz les da; en alfa, cuánto tapan. */
function texturaBocanadas() {
  const ancho = LADO * VARIANTES
  const datos = new Uint8Array(ancho * LADO * 4)
  for (let v = 0; v < VARIANTES; v++) {
    const alto = (i: number, j: number) => {
      const [x, y] = [(i / LADO) * 2 - 1, (j / LADO) * 2 - 1]
      return Math.sqrt(Math.max(0, 1 - x * x - y * y)) * 0.75 + (manto(x * 2.6 + 9, y * 2.6 + 9, v) - 0.5) * 0.95
    }
    for (let j = 0; j < LADO; j++) {
      for (let i = 0; i < LADO; i++) {
        const h = alto(i, j)
        const r = Math.hypot((i / LADO) * 2 - 1, (j / LADO) * 2 - 1)
        // El origen de la textura está abajo: la luz viene de arriba y de la izquierda.
        const luz = 0.62 + (h - alto(i - 3, j + 6)) * 1.9
        const tapa = THREE.MathUtils.smoothstep(h, 0.12, 0.72) * (1 - THREE.MathUtils.smoothstep(r, 0.72, 0.98))
        datos.set([THREE.MathUtils.clamp(luz, 0, 1) * 255, 0, 0, tapa * 255], (j * ancho + v * LADO + i) * 4)
      }
    }
  }
  const textura = new THREE.DataTexture(datos, ancho, LADO)
  textura.magFilter = textura.minFilter = THREE.LinearFilter
  textura.needsUpdate = true
  return textura
}

const VERTEX = `
attribute float aTam; attribute vec4 aColor; attribute float aCual; uniform float escala; varying vec4 vColor; varying float vCual;
void main() {
  vColor = aColor; vCual = aCual;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = aTam * escala / -mv.z;
  gl_Position = projectionMatrix * mv;
}`
const HUMO = `
uniform sampler2D mapa; varying vec4 vColor; varying float vCual;
void main() {
  vec2 uv = vec2(gl_PointCoord.x, 1.0 - gl_PointCoord.y);
  vec4 b = texture2D(mapa, vec2((clamp(uv.x, 0.01, 0.99) + floor(vCual)) / ${VARIANTES}.0, uv.y));
  gl_FragColor = vec4(vColor.rgb * mix(0.35, 1.25, b.r), vColor.a * b.a);
}`
const BRASA = `
varying vec4 vColor; varying float vCual;
void main() {
  float r = length(gl_PointCoord - 0.5) * 2.0;
  gl_FragColor = vec4(vColor.rgb, vColor.a * (exp(-r * r * 5.0) - 0.0067));
}`

/** `aditiva`: suma luz (brasas, magma). Sin ella, bocanadas de humo o nube que tapan lo de atrás. */
export function crearBocanadas(scene: THREE.Scene, max: number, aditiva = false) {
  const geometria = new THREE.BufferGeometry()
  const atributo = (nombre: string, medida: number) => {
    const a = new THREE.BufferAttribute(new Float32Array(max * medida), medida)
    geometria.setAttribute(nombre, a.setUsage(THREE.DynamicDrawUsage))
    return a
  }
  const [posicion, color, tamano, cual] = [atributo('position', 3), atributo('aColor', 4), atributo('aTam', 1), atributo('aCual', 1)]
  const material = new THREE.ShaderMaterial({
    uniforms: { mapa: { value: aditiva ? null : texturaBocanadas() }, escala: { value: 800 } },
    vertexShader: VERTEX,
    fragmentShader: aditiva ? BRASA : HUMO,
    transparent: true,
    depthWrite: false,
    blending: aditiva ? THREE.AdditiveBlending : THREE.NormalBlending,
  })
  const puntos = new THREE.Points(geometria, material)
  puntos.frustumCulled = false
  puntos.renderOrder = aditiva ? 6 : 5
  scene.add(puntos)

  interface Punto { x: number; y: number; z: number; tam: number; r: number; g: number; b: number; a: number; cual: number; lejos: number }
  const lista: Punto[] = Array.from({ length: max }, (_, i) => ({ x: 0, y: 0, z: 0, tam: 0, r: 1, g: 1, b: 1, a: 0, cual: i % VARIANTES, lejos: 0 }))
  const orden = [...lista]
  const mirada = new THREE.Vector3()

  return {
    poner(i: number, x: number, y: number, z: number, tam: number, r: number, g: number, b: number, a: number) {
      Object.assign(lista[i], { x, y, z, tam, r, g, b, a })
    },
    /** Manda todo a la GPU. El humo se dibuja de atrás para adelante, visto desde `camara`. */
    volcar(camara: THREE.Camera) {
      if (!aditiva) {
        camara.getWorldDirection(mirada)
        for (const p of lista) p.lejos = p.x * mirada.x + p.y * mirada.y + p.z * mirada.z
        orden.sort((a, b) => b.lejos - a.lejos)
      }
      orden.forEach((p, i) => {
        posicion.setXYZ(i, p.x, p.y, p.z)
        color.setXYZW(i, p.r, p.g, p.b, p.a)
        tamano.setX(i, p.tam)
        cual.setX(i, p.cual)
      })
      for (const a of [posicion, color, tamano, cual]) a.needsUpdate = true
    },
    /** Píxeles por unidad a distancia 1, para que el tamaño sea en unidades de la escena (se recalcula al cambiar la ventana). */
    escala: (valor: number) => void (material.uniforms.escala.value = valor),
  }
}
export type Bocanadas = ReturnType<typeof crearBocanadas>
