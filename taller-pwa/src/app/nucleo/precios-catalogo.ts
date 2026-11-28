import { Injectable, inject, signal } from '@angular/core';
import { ApiTaller } from './api';

/**
 * El precio total por unidad de cada material del catálogo, para rellenarlo al
 * elegir un material en una línea con precio (albarán y presupuesto). Así el
 * total se ve mientras se prepara, y no solo después de guardar.
 *
 * Va aparte de Maestros a propósito: el catálogo de Maestros es SIN precios
 * porque es el que recibe la tablet. Este sale de /api/catalogo/precios, que es
 * solo del jefe, y solo lo piden las pantallas del jefe.
 */
@Injectable({ providedIn: 'root' })
export class PreciosCatalogo {
  private readonly api = inject(ApiTaller);
  private readonly porId = signal(new Map<number, number | null>());

  /**
   * Se pide cada vez que se abre un formulario con precios: si el jefe acaba de
   * cambiar uno en Ajustes, ya sale el nuevo. Si falla, no pasa nada grave: el
   * servidor pone el precio del catálogo al guardar una línea que no lo trae.
   */
  cargar(): void {
    this.api.catalogoConPrecios().subscribe({
      next: (lista) => this.porId.set(new Map(lista.map((m) => [m.id, m.precioTotal]))),
      error: () => undefined,
    });
  }

  /** El precio total por unidad, o null si no lo tiene o aún no ha llegado. */
  de(id: number): number | null {
    return this.porId().get(id) ?? null;
  }
}
