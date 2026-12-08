import { MatDialog } from '@angular/material/dialog';
import { firstValueFrom } from 'rxjs';
import { ApiTaller } from '../nucleo/api';
import { Albaran, Trabajo } from '../nucleo/modelos';
import { confirmar } from '../comun/dialogo-confirmar';

/**
 * La pregunta antes de descartar un borrador o borrar un trabajo enviado.
 *
 * Un trabajo que está en un albarán se puede borrar igual (decidido con el
 * taller; antes el servidor lo impedía), pero el aviso dice en qué albarán
 * está, si ya está facturado y que el albarán no cambia. Un trabajo en un
 * albarán siempre está enviado, así que quien lo borra es el jefe: el único al
 * que /api/albaranes responde.
 */
export async function confirmarBorrado(
  dialogo: MatDialog,
  api: ApiTaller,
  trabajo: Trabajo,
  esBorrador: boolean
): Promise<boolean> {
  if (esBorrador) {
    return confirmar(dialogo, {
      titulo: 'Descartar el borrador',
      mensaje: 'Se perderá lo apuntado hasta ahora, junto con sus fotos.',
      aceptar: 'Descartar',
      peligroso: true,
    });
  }
  const aviso = trabajo.enAlbaran ? avisoDelAlbaran(await albaranDe(api, trabajo.id)) : '';
  return confirmar(dialogo, {
    titulo: 'Borrar el trabajo',
    mensaje: `${aviso} Se borrará el trabajo y sus fotos. No se puede deshacer.`.trim(),
    aceptar: 'Borrar',
    peligroso: true,
  });
}

/**
 * "Este trabajo está en el albarán nº 31, ya facturado (factura F-2026/031).
 * El albarán no cambia: …". Sin el albarán (si no se ha podido pedir), el
 * aviso sale igual, sin su número.
 */
export function avisoDelAlbaran(albaran: Albaran | null): string {
  const cual = albaran ? `en el albarán nº ${albaran.numero}${facturacion(albaran)}` : 'en un albarán';
  return `Este trabajo está ${cual}. El albarán no cambia: guarda su propia copia de los datos, materiales, fotos y firma.`;
}

function facturacion(albaran: Albaran): string {
  if (!albaran.facturado) return '';
  return albaran.numeroFactura ? `, ya facturado (factura ${albaran.numeroFactura})` : ', ya facturado';
}

/**
 * El albarán que contiene el trabajo. La API no lo dice en el trabajo (la
 * tablet no debe ver albaranes), así que se busca en la lista, como hace la
 * tarjeta del albarán en la ficha. Se pide al pulsar Borrar, no antes: así la
 * facturación es la de ese momento.
 */
async function albaranDe(api: ApiTaller, trabajoId: number): Promise<Albaran | null> {
  try {
    const lista = await firstValueFrom(api.albaranes());
    return lista.find((a) => a.trabajoIds.includes(trabajoId)) ?? null;
  } catch {
    return null;
  }
}
