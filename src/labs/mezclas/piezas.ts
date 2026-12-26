// Piezas de vidrio y soportes de laboratorio que comparten las estaciones.
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { acero, pintado, vidrioFino } from '../../escena/materiales'

/** Pieza de revolución a partir de un perfil [radio, y]. */
export function torneado(perfil: number[][], material: THREE.Material, segmentos = 48) {
  return new THREE.Mesh(new THREE.LatheGeometry(perfil.map(([r, y]) => new THREE.Vector2(r, y)), segmentos), material)
}

/** Vaso de precipitados: radio interior `r`, alto `h`, apoyado en y = 0, con el labio volcado hacia afuera. */
export function vasoPrecipitados(r: number, h: number) {
  const perfil = [[0, 0], [r - 0.08, 0], [r - 0.01, 0.03], [r + 0.03, 0.1], [r + 0.03, h - 0.04], [r + 0.06, h + 0.02], [r + 0.12, h + 0.05], [r + 0.11, h + 0.07], [r + 0.03, h + 0.04], [r - 0.01, h - 0.03], [r - 0.01, 0.12], [r - 0.06, 0.06], [0, 0.05]]
  const vaso = torneado(perfil, vidrioFino(0.4), 80)
  vaso.renderOrder = 3
  return vaso
}

/** Aro de soporte y brazo que sale de un pie de soporte universal en `xPie`. */
export function soporte(xPie: number, altoVarilla: number, yAro: number, xAro: number, radioAro: number) {
  const g = new THREE.Group()
  const metal = acero()
  const base = new THREE.Mesh(new RoundedBoxGeometry(1.5, 0.12, 0.9, 4, 0.05), pintado(0x15191a))
  base.position.set(xPie, 0.06, -0.2)
  const varilla = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, altoVarilla, 32), metal)
  varilla.position.set(xPie, altoVarilla / 2, -0.2)
  const largo = xAro - radioAro - xPie
  const brazo = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, Math.abs(largo), 24), metal)
  brazo.rotation.z = Math.PI / 2
  brazo.position.set(xPie + largo / 2, yAro, -0.1)
  // Nuez: la pieza que ajusta el brazo a la varilla con un tornillo.
  const nuez = new THREE.Mesh(new RoundedBoxGeometry(0.2, 0.22, 0.24, 3, 0.04), pintado(0x2c3233))
  nuez.position.set(xPie, yAro, -0.17)
  const tornillo = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.2, 20), metal)
  tornillo.rotation.x = Math.PI / 2
  tornillo.position.set(xPie, yAro, 0.03)
  const aro = new THREE.Mesh(new THREE.TorusGeometry(radioAro, 0.04, 16, 64), metal)
  aro.rotation.x = Math.PI / 2
  aro.position.set(xAro, yAro, 0)
  g.add(base, varilla, brazo, nuez, tornillo, aro)
  return g
}

/** Disco de tela metálica: `hilos` alambres por lado, con los agujeros calados. */
export function mallaDeAlambre(radio: number, hilos: number) {
  const lienzo = document.createElement('canvas')
  lienzo.width = lienzo.height = 1024
  const c = lienzo.getContext('2d')!
  c.fillStyle = '#000'
  c.fillRect(0, 0, 1024, 1024)
  c.fillStyle = '#fff'
  const paso = 1024 / hilos
  for (let i = 0; i <= hilos; i++) {
    c.fillRect(i * paso - paso * 0.14, 0, paso * 0.28, 1024)
    c.fillRect(0, i * paso - paso * 0.14, 1024, paso * 0.28)
  }
  const calado = new THREE.CanvasTexture(lienzo)
  calado.anisotropy = 8
  const disco = new THREE.Mesh(new THREE.CircleGeometry(radio, 64), acero({ alphaMap: calado, alphaTest: 0.35, side: THREE.DoubleSide }))
  disco.rotation.x = -Math.PI / 2
  return disco
}

/** Llama de mechero: cono azul adentro, punta ámbar que flamea. Solo suma luz. */
export function crearLlama() {
  const perfil = Array.from({ length: 33 }, (_, i) => {
    const t = i / 32
    return [0.09 * (1 - t) + 0.13 * Math.sin(Math.PI * t ** 0.7) * (1 - 0.35 * t), t]
  })
  const material = new THREE.ShaderMaterial({
    uniforms: { t: { value: 0 } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: `uniform float t; varying float h; varying vec3 n; varying vec3 v;
      void main() { h = position.y; vec3 p = position;
        p.x += h * h * 0.07 * sin(t * 9.0 + h * 5.0); p.z += h * h * 0.07 * cos(t * 7.3 + h * 4.0);
        vec4 m = modelViewMatrix * vec4(p, 1.0); n = normalize(normalMatrix * normal); v = normalize(-m.xyz); gl_Position = projectionMatrix * m; }`,
    fragmentShader: `varying float h; varying vec3 n; varying vec3 v;
      void main() { float centro = abs(dot(normalize(n), normalize(v)));
        vec3 azul = vec3(0.04, 0.16, 0.7); vec3 ambar = vec3(0.9, 0.36, 0.06);
        vec3 c = mix(azul, ambar, smoothstep(0.2, 0.6, h));
        gl_FragColor = vec4(c * mix(0.35, 1.0, centro) * (1.0 - smoothstep(0.7, 1.0, h)) * 0.6, 1.0); }`,
  })
  const malla = torneado(perfil, material, 32)
  malla.renderOrder = 4
  // Siempre en la escena (apagada en 0): prenderla y sacarla recompilaría los materiales.
  const luz = new THREE.PointLight(0xffb060, 0, 7, 2)
  luz.position.set(-0.9, 1.6, 0.35)
  return {
    malla,
    luz,
    /** `tamano`: alto de la llama. `t` en segundos. */
    actualizar(prendida: boolean, tamano: number, t: number) {
      malla.visible = prendida
      material.uniforms.t.value = t
      malla.scale.set(1, tamano * (1 + 0.05 * Math.sin(t * 14)), 1)
      luz.intensity = prendida ? 5 * tamano * (1 + 0.08 * Math.sin(t * 23)) : 0
    },
  }
}
