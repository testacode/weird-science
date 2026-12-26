// Texturas dibujadas en canvas: lo que no hace falta bajar como imagen. Siempre iguales (azar con semilla).
import * as THREE from 'three'

function azar(semilla: number) {
  let s = semilla
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646
}

/** Dibuja una sola vez, la primera que se pide. */
function pintada(ancho: number, alto: number, espacio: THREE.ColorSpace, dibujar: (c: CanvasRenderingContext2D, r: () => number) => void) {
  let textura: THREE.CanvasTexture | undefined
  return () => {
    if (textura) return textura
    const lienzo = document.createElement('canvas')
    lienzo.width = ancho
    lienzo.height = alto
    dibujar(lienzo.getContext('2d')!, azar(7))
    textura = new THREE.CanvasTexture(lienzo)
    textura.colorSpace = espacio
    textura.anisotropy = 8
    return textura
  }
}

/** Hielo: claro en los bordes, corazón blanco de aire atrapado, burbujas alargadas y un par de grietas. */
export const texturaHielo = pintada(512, 512, THREE.SRGBColorSpace, (c, r) => {
  c.fillStyle = 'rgba(196, 226, 238, 0.5)'
  c.fillRect(0, 0, 512, 512)
  for (let i = 0; i < 46; i++) {
    const [x, y, radio] = [256 + (r() - 0.5) * 260, 256 + (r() - 0.5) * 260, 40 + r() * 90]
    const g = c.createRadialGradient(x, y, 0, x, y, radio)
    g.addColorStop(0, 'rgba(244, 250, 253, 0.17)')
    g.addColorStop(1, 'rgba(244, 250, 253, 0)')
    c.fillStyle = g
    c.fillRect(0, 0, 512, 512)
  }
  for (let i = 0; i < 260; i++) {
    const a = r() * Math.PI * 2
    const d = 30 + r() * 190
    c.save()
    c.translate(256 + Math.cos(a) * d, 256 + Math.sin(a) * d)
    c.rotate(a)
    c.fillStyle = `rgba(255, 255, 255, ${0.15 + r() * 0.4})`
    c.beginPath()
    c.ellipse(0, 0, 2 + r() * 11, 0.8 + r() * 1.4, 0, 0, Math.PI * 2)
    c.fill()
    c.restore()
  }
  c.lineWidth = 1.2
  for (let i = 0; i < 7; i++) {
    let [x, y, a] = [r() * 512, r() * 512, r() * Math.PI * 2]
    c.strokeStyle = `rgba(255, 255, 255, ${0.25 + r() * 0.35})`
    c.beginPath()
    c.moveTo(x, y)
    for (let k = 0; k < 14; k++) {
      a += (r() - 0.5) * 0.7
      x += Math.cos(a) * 16
      y += Math.sin(a) * 16
      c.lineTo(x, y)
    }
    c.stroke()
  }
})

/** Cáscara de huevo de color: poros y pecas apenas más oscuras. */
export const texturaCascara = pintada(1024, 1024, THREE.SRGBColorSpace, (c, r) => {
  c.fillStyle = '#cf9468'
  c.fillRect(0, 0, 1024, 1024)
  for (let i = 0; i < 9000; i++) {
    c.fillStyle = r() < 0.6 ? `rgba(120, 66, 34, ${r() * 0.16})` : `rgba(255, 226, 198, ${r() * 0.16})`
    c.beginPath()
    c.arc(r() * 1024, r() * 1024, 0.8 + r() * r() * 5, 0, Math.PI * 2)
    c.fill()
  }
})

/** Acero torneado: rayitas finas alrededor del cilindro (varían la rugosidad). */
export const texturaCepillado = pintada(16, 1024, THREE.NoColorSpace, (c, r) => {
  for (let y = 0; y < 1024; y++) {
    const g = 150 + r() * 105
    c.fillStyle = `rgb(${g}, ${g}, ${g})`
    c.fillRect(0, y, 16, 1)
  }
})
