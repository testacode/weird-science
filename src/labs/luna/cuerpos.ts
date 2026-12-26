// La Luna (con su mapa y su relieve) y la Tierra con quien mira.
import * as THREE from 'three'
import { cargarMapaAstro, crearAtmosfera, crearGlobo, esferaDeMapa, posicionEnTierra } from '../../escena/astros'
import lunaColor from '../../texturas/luna-color.webp'
import lunaNormal from '../../texturas/luna-normal.webp'
import { UMBRA_EN_LUNAS } from './model'

const RAD = Math.PI / 180

/**
 * Luna con una sombra "de la Tierra" opcional, hecha en el shader: un círculo (de radio `UMBRA_EN_LUNAS`)
 * proyectado a lo largo del eje Tierra-Luna. Se usa para los eclipses (cobre) y para la idea errónea (negro).
 * La escala didáctica de la maqueta haría que la sombra real tape a la Luna todos los meses, por eso la
 * sombra no sale del shadow map sino de los ángulos reales del modelo.
 */
export function crearLuna(radio: number) {
  const uSombra = { value: new THREE.Vector4(0, 0, UMBRA_EN_LUNAS, 0.08) }
  const uModo = { value: new THREE.Vector2(0, 1) }
  const mat = new THREE.MeshStandardMaterial({
    map: cargarMapaAstro(lunaColor, THREE.SRGBColorSpace), normalMap: cargarMapaAstro(lunaNormal, THREE.NoColorSpace), roughness: 1,
  })
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uSombra = uSombra
    sh.uniforms.uModo = uModo
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vLocal;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLocal = position;')
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vLocal;\nuniform vec4 uSombra;\nuniform vec2 uModo;')
      .replace('#include <opaque_fragment>', `#include <opaque_fragment>
        if (uModo.x > 0.0 && vLocal.z > 0.0) {
          float d = length(vLocal.xy - uSombra.xy);
          float s = (1.0 - smoothstep(uSombra.z - uSombra.w, uSombra.z + uSombra.w, d)) * uModo.x;
          // Tiñe el mapa (se siguen viendo los mares) y es más oscura hacia el centro de la sombra.
          vec3 cobre = vec3(0.62, 0.13, 0.045) * diffuseColor.rgb * mix(0.45, 1.5, smoothstep(0.0, uSombra.z, d)) * uModo.y;
          gl_FragColor.rgb = mix(gl_FragColor.rgb, cobre + gl_FragColor.rgb * 0.04, s);
        }`)
  }
  const mesh = new THREE.Mesh(esferaDeMapa(), mat)
  mesh.scale.setScalar(radio)
  return {
    mesh,
    /** `fuerza` 0-1 (0 = sin sombra), `cobre` 0-1 (0 = negra), `suavidad` del borde en radios lunares. */
    setSombra(dx: number, dy: number, fuerza: number, cobre = 1, suavidad = 0.08) {
      uSombra.value.set(dx, dy, UMBRA_EN_LUNAS, suavidad)
      uModo.value.set(fuerza, cobre)
    },
  }
}

/** `sol`: posición del Sol en el mundo. */
export function crearTierra(radio: number, sol: THREE.Vector3) {
  const esfera = crearGlobo()

  // El observador: un punto que gira con la Tierra y cambia de hemisferio.
  const observador = new THREE.Mesh(new THREE.SphereGeometry(0.07, 16, 12), new THREE.MeshBasicMaterial({ color: 0xc6f35e, toneMapped: false }))
  esfera.add(observador)

  const inclinada = new THREE.Group()
  inclinada.rotation.z = 23.4 * RAD
  inclinada.add(esfera, crearAtmosfera(sol))
  inclinada.scale.setScalar(radio)
  return {
    grupo: inclinada,
    girar: (angulo: number) => (esfera.rotation.y = angulo),
    ponerObservador(sur: boolean) {
      observador.position.copy(sur ? posicionEnTierra(-34.6, -58.4, 1.02) : posicionEnTierra(40.4, -3.7, 1.02))
    },
    /** Posición del observador en el mundo (para anclar una etiqueta). */
    posicionObservador: (salida: THREE.Vector3) => observador.getWorldPosition(salida),
  }
}
