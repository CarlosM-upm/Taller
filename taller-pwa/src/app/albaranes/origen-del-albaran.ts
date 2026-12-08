import { Albaran } from '../nucleo/modelos';

/**
 * De qué trabajos salió el albarán, para su ficha: "Salió del trabajo nº 12."
 * o "Unifica 3 trabajos (nº 12, 15, 18).".
 *
 * Un trabajo se puede borrar aunque esté en un albarán, y su número se sigue
 * enseñando, marcado (decidido con el taller): "Salió del trabajo nº 12 (ya
 * borrado)." o "Unifica 3 trabajos (nº 12 ya borrado, 15, 18).". Así se sabe
 * de dónde salió aunque ya no se pueda abrir.
 */
export function textoOrigen(a: Albaran): string {
  const borrado = (id: number) => a.trabajosBorrados.includes(id);
  if (a.trabajoIds.length === 1) {
    const id = a.trabajoIds[0];
    return `Salió del trabajo nº ${id}${borrado(id) ? ' (ya borrado)' : ''}.`;
  }
  const numeros = a.trabajoIds.map((id) => (borrado(id) ? `${id} ya borrado` : `${id}`));
  return `Unifica ${a.trabajoIds.length} trabajos (nº ${numeros.join(', ')}).`;
}
