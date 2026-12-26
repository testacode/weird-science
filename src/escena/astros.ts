// Astros que comparten luna y estaciones: la Tierra con su mapa y su atmósfera, el Sol y el cielo estrellado.
import * as THREE from 'three'
import tierraColor from '../texturas/tierra-color.webp'
import tierraRugosidad from '../texturas/tierra-rugosidad.webp'

const RAD = Math.PI / 180
const COLOR_ESPACIO = 0x020507
const cargador = new THREE.TextureLoader()

/** Punto de una esfera de radio `radio`: longitud 0 en +z, este hacia +x, norte en +y. */
export const posicionEnTierra = (lat: number, lon: number, radio = 1) =>
  new THREE.Vector3(Math.cos(lat * RAD) * Math.sin(lon * RAD), Math.sin(lat * RAD), Math.cos(lat * RAD) * Math.cos(lon * RAD)).multiplyScalar(radio)

/** Esfera de radio 1 para mapas de 360° × 180° centrados en la longitud 0 (que queda en +z, como en `posicionEnTierra`). */
export const esferaDeMapa = () => new THREE.SphereGeometry(1, 128, 80).rotateY(-Math.PI / 2)

export function cargarMapaAstro(url: string, espacio: THREE.ColorSpace) {
  const t = cargador.load(url)
  t.colorSpace = espacio
  t.anisotropy = 8
  return t
}

/** Globo terrestre de radio 1 con meridianos y paralelos cada 30°. */
export function crearGlobo() {
  const map = cargarMapaAstro(tierraColor, THREE.SRGBColorSpace)
  const globo = new THREE.Mesh(
    esferaDeMapa(),
    new THREE.MeshStandardMaterial({
      map, roughnessMap: cargarMapaAstro(tierraRugosidad, THREE.NoColorSpace),
      // Deja ver apenas el lado de noche: si no, de espaldas al Sol la Tierra sería una mancha negra.
      emissive: 0x2c4763, emissiveMap: map, emissiveIntensity: 0.35,
    }),
  )
  const puntos: THREE.Vector3[] = []
  const tramo = (lat: number, lon: number, dLat: number, dLon: number) => puntos.push(posicionEnTierra(lat, lon, 1.004), posicionEnTierra(lat + dLat, lon + dLon, 1.004))
  for (let lon = 0; lon < 360; lon += 30) for (let lat = -90; lat < 90; lat += 6) tramo(lat, lon, 6, 0)
  for (let lat = -60; lat <= 60; lat += 30) for (let lon = 0; lon < 360; lon += 6) tramo(lat, lon, 0, 6)
  globo.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(puntos), new THREE.LineBasicMaterial({ color: 0xbfe8ff, transparent: true, opacity: 0.13 })))
  return globo
}

/** Halo azul del borde de la Tierra (radio 1), solo del lado iluminado. `sol`: posición del Sol en el mundo. */
export function crearAtmosfera(sol: THREE.Vector3) {
  return new THREE.Mesh(
    new THREE.SphereGeometry(1.045, 96, 64),
    new THREE.ShaderMaterial({
      uniforms: { sol: { value: sol } },
      vertexShader: `varying vec3 vNormal; varying vec3 vPos;
        void main() {
          vec4 p = modelMatrix * vec4(position, 1.0);
          vPos = p.xyz; vNormal = normalize(mat3(modelMatrix) * normal);
          gl_Position = projectionMatrix * viewMatrix * p;
        }`,
      fragmentShader: `uniform vec3 sol; varying vec3 vNormal; varying vec3 vPos;
        void main() {
          vec3 n = normalize(vNormal);
          float borde = 1.0 - max(dot(n, normalize(cameraPosition - vPos)), 0.0);
          // Crece hacia el borde del globo y se apaga en el de la atmósfera.
          float aire = pow(borde, 3.0) * smoothstep(1.0, 0.72, borde);
          float dia = smoothstep(-0.25, 0.5, dot(n, normalize(sol - vPos)));
          gl_FragColor = vec4(vec3(0.25, 0.55, 1.0) * aire * dia * 2.6, 1.0);
        }`,
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
    }),
  )
}

/** El Sol: granulado y más oscuro hacia el borde, como en las fotos con filtro, con un resplandor suave alrededor. */
export function crearSol(radio: number) {
  const bola = new THREE.Mesh(
    new THREE.SphereGeometry(radio, 64, 48),
    new THREE.ShaderMaterial({
      vertexShader: `varying vec3 vLocal; varying vec3 vNormal; varying vec3 vVista;
        void main() {
          vec4 p = modelViewMatrix * vec4(position, 1.0);
          vLocal = normalize(position); vNormal = normalMatrix * normal; vVista = -p.xyz;
          gl_Position = projectionMatrix * p;
        }`,
      fragmentShader: `varying vec3 vLocal; varying vec3 vNormal; varying vec3 vVista;
        float azar(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
        float ruido(vec3 p) {
          vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          vec2 e = vec2(0.0, 1.0);
          return mix(mix(mix(azar(i), azar(i + e.yxx), f.x), mix(azar(i + e.xyx), azar(i + e.yyx), f.x), f.y),
                     mix(mix(azar(i + e.xxy), azar(i + e.yxy), f.x), mix(azar(i + e.xyy), azar(i + e.yyy), f.x), f.y), f.z);
        }
        void main() {
          float centro = max(dot(normalize(vNormal), normalize(vVista)), 0.0);
          float grano = 0.55 * ruido(vLocal * 9.0) + 0.3 * ruido(vLocal * 22.0) + 0.15 * ruido(vLocal * 48.0);
          vec3 color = mix(vec3(0.85, 0.16, 0.02), vec3(1.0, 0.42, 0.08), pow(centro, 0.6));
          gl_FragColor = vec4(color * (0.25 + 1.1 * grano * grano * 1.6) * (0.55 + 0.75 * centro), 1.0);
        }`,
    }),
  )
  const lienzo = document.createElement('canvas')
  lienzo.width = lienzo.height = 256
  const c = lienzo.getContext('2d')!
  const degrade = c.createRadialGradient(128, 128, 0, 128, 128, 128)
  for (const [en, fuerza] of [[0, 0.3], [0.32, 0.26], [0.42, 0.1], [0.65, 0.03], [1, 0]]) degrade.addColorStop(en, `rgba(255, 170, 70, ${fuerza})`)
  c.fillStyle = degrade
  c.fillRect(0, 0, 256, 256)
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(lienzo), blending: THREE.AdditiveBlending, depthWrite: false }))
  halo.scale.setScalar(radio * 6)
  const grupo = new THREE.Group()
  grupo.add(bola, halo)
  return grupo
}

/** Grilla circular que marca el plano de una órbita. */
export function crearPlanoOrbita(radio: number) {
  const grilla = new THREE.PolarGridHelper(radio, 16, 6, 64, 0x3d625a, 0x2c4640)
  Object.assign(grilla.material, { transparent: true, opacity: 0.45, depthWrite: false })
  return grilla
}

/** Fondo de espacio con estrellas al azar (no son constelaciones de verdad). Devuelve los puntos. */
export function crearEstrellas(scene: THREE.Scene) {
  scene.background = new THREE.Color(COLOR_ESPACIO)
  scene.fog = null
  const N = 2200
  const pos = new Float32Array(N * 3)
  const color = new Float32Array(N * 3)
  const v = new THREE.Vector3()
  const tinte = new THREE.Color()
  for (let i = 0; i < N; i++) {
    v.randomDirection().multiplyScalar(70).toArray(pos, i * 3)
    // Muchas débiles y pocas brillantes; de azuladas a anaranjadas.
    tinte.setHSL(Math.random() < 0.5 ? 0.6 : 0.09, 0.35, 0.75).multiplyScalar(0.08 + 0.75 * Math.random() ** 5).toArray(color, i * 3)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  g.setAttribute('color', new THREE.BufferAttribute(color, 3))
  const estrellas = new THREE.Points(g, new THREE.PointsMaterial({ size: 2, sizeAttenuation: false, vertexColors: true, depthWrite: false }))
  scene.add(estrellas)
  return estrellas
}
