import { fila, segmentado } from './componentes'

const CLAVE = 'ws-calidad'
export type Calidad = 'alta' | 'baja'

function leer(): Calidad {
  try {
    return localStorage.getItem(CLAVE) === 'baja' ? 'baja' : 'alta'
  } catch {
    return 'alta'
  }
}

/** Calidad gráfica con la que se abrió la página. No cambia sin recargar: decide materiales, sombras y postprocesado. */
export const CALIDAD = leer()
export const ALTA = CALIDAD === 'alta'

/** Selector "Calidad gráfica: Alta/Baja" para la consola. Se guarda en localStorage y recarga el lab. */
export function selectorCalidad(): HTMLElement {
  const s = segmentado<Calidad>([{ valor: 'alta', texto: 'Alta' }, { valor: 'baja', texto: 'Baja' }], CALIDAD, (v) => {
    try {
      localStorage.setItem(CLAVE, v)
      location.reload()
    } catch {
      // Sin localStorage la recarga volvería a Alta: queda como estaba.
      s.set(CALIDAD)
    }
  })
  return fila('Calidad gráfica', s.el)
}
