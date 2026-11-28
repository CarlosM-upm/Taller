import { MaterialLinea, Presupuesto, PresupuestoDatos } from '../nucleo/modelos';
import { normalizar } from '../nucleo/busqueda';
import { aTexto } from '../nucleo/numeros';

/**
 * Piezas sueltas de la ficha del presupuesto, sin estado: se prueban y se leen
 * mejor fuera del componente.
 */

/**
 * La fecha de hoy como "2026-11-28", en hora LOCAL. Con toISOString() saldría
 * en hora UTC, y pasada la medianoche en verano daría la fecha de ayer.
 */
export function hoy(): string {
  const ahora = new Date();
  const dos = (n: number) => String(n).padStart(2, '0');
  return `${ahora.getFullYear()}-${dos(ahora.getMonth() + 1)}-${dos(ahora.getDate())}`;
}

/** El formulario tal como se teclea: los números, como texto con coma. */
export interface FormularioPresupuesto {
  fecha: string;
  clienteId: number | null;
  descripcion: string;
  horas: string;
  materiales: MaterialLinea[];
  precioHora: string;
  importeExtra: string;
}

/** Lo que va en cada campo: lo guardado, o vacío y con la fecha de hoy si es nuevo. */
export function formularioDe(p: Presupuesto | null): FormularioPresupuesto {
  if (!p) {
    return { fecha: hoy(), clienteId: null, descripcion: '', horas: '', materiales: [], precioHora: '', importeExtra: '' };
  }
  return {
    fecha: p.fecha,
    clienteId: p.clienteId,
    descripcion: p.descripcion,
    horas: aTexto(p.horas),
    materiales: p.materiales,
    precioHora: aTexto(p.precioHora),
    importeExtra: aTexto(p.importeExtra),
  };
}

/**
 * Lo que falta para poder guardar. Lo comprueba también el servidor; aquí se
 * mira antes para avisar en el propio campo, sin esperar la respuesta.
 */
export function validar(datos: PresupuestoDatos): Record<string, string> {
  const errores: Record<string, string> = {};
  if (datos.clienteId === null) errores['clienteId'] = 'Elige el cliente';
  if (datos.descripcion.length === 0) errores['descripcion'] = 'Escribe qué se haría';
  return errores;
}

/**
 * "presupuesto-ferreteria-perez-2026-11-28.pdf", igual que el que pone el
 * servidor: sin número, que no tiene, y sin tildes ni espacios.
 */
export function nombreDelPdf(p: Presupuesto): string {
  const cliente = normalizar(p.cliente)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-+|-+$)/g, '');
  return `presupuesto-${cliente}-${p.fecha}.pdf`;
}
