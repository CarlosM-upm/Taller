import { Albaran } from '../nucleo/modelos';

/** "Facturado · F-2026/031", o solo "Facturado" si aún no tiene número. */
export function etiquetaFacturado(a: Albaran): string {
  return a.numeroFactura ? `Facturado · ${a.numeroFactura}` : 'Facturado';
}

/**
 * El aviso antes de editar o borrar un albarán ya facturado: se puede, pero
 * preguntando (decidido con el taller), para que no se haga sin querer.
 * Vacío si no está facturado.
 */
export function avisoFacturado(a: Albaran): string {
  if (!a.facturado) return '';
  return a.numeroFactura
    ? `Este albarán ya está facturado (factura ${a.numeroFactura}).`
    : 'Este albarán ya está marcado como facturado.';
}
