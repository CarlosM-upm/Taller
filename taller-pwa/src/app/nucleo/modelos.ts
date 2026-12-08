/**
 * Tipos que reflejan exactamente los DTO del backend.
 * Si cambias un record en Java, cambia también aquí.
 *
 * Las fechas viajan como texto ISO ("2026-09-07"), no como Date: LocalDate
 * de Java no lleva hora ni zona horaria, y convertirlo a Date en el
 * navegador provoca desfases de un día según el huso.
 */

export type Rol = 'TRABAJADOR' | 'JEFE';

export type EstadoTrabajo = 'BORRADOR' | 'ENVIADO';

export interface RespuestaLogin {
  token: string;
  rol: Rol;
}

/** Cuerpo uniforme de error que devuelve el backend (comun/RespuestaError.java). */
export interface RespuestaError {
  momento: string;
  codigo: number;
  error: string;
  mensaje: string;
  ruta: string;
  /** Solo aparece en fallos de validación: campo -> motivo. */
  campos?: Record<string, string>;
}

// --- Maestros: clientes y trabajadores --------------------------------------

/**
 * Los mantiene el jefe desde Ajustes. Pedidos, trabajos y albaranes los
 * referencian por id, así que renombrar uno aquí se refleja en todos.
 */
export interface Cliente {
  id: number;
  nombre: string;
  /**
   * Sin DNI no se puede elegir en ningún documento: el albarán lo lee del
   * cliente. La lista que ven las dos cuentas no trae el DNI en sí.
   */
  tieneDni: boolean;
}

/** Lo que ve el jefe en Ajustes. Nulo solo en clientes de antes del DNI obligatorio. */
export interface ClienteConDni {
  id: number;
  nombre: string;
  dni: string | null;
}

export interface Trabajador {
  id: number;
  nombre: string;
}

// --- Catálogo de materiales ------------------------------------------------

export interface FamiliaMaterial {
  id: number;
  nombre: string;
}

/** Lo que recibe la tablet: sin precios. */
export interface MaterialCatalogo {
  id: number;
  familiaId: number;
  familia: string;
  nombre: string;
  unidad: string;
}

/** Lo que recibe el jefe en Ajustes: con los tres campos y el total ya calculado. */
export interface MaterialCatalogoConPrecio extends MaterialCatalogo {
  precio: number | null;
  porcentajeExtra: number;
  transporte: number;
  /** precio + precio·extra% + transporte, por unidad. Lo calcula el servidor. */
  precioTotal: number | null;
}

export interface DatosMaterialCatalogo {
  familiaId: number;
  nombre: string;
  unidad: string;
  precio: number | null;
  porcentajeExtra: number | null;
  transporte: number | null;
}

// --- Líneas de material de trabajos y albaranes -----------------------------

/**
 * Una línea de material. Se elige del catálogo (catalogoId); nombre y unidad
 * los copia el servidor. Las líneas antiguas, anteriores al catálogo o cuyo
 * material se borró, vienen sin catalogoId y se conservan tal cual.
 *
 * El precio solo se usa en los albaranes; en los trabajos viaja nulo.
 */
export interface MaterialLinea {
  id?: number | null;
  catalogoId?: number | null;
  nombre?: string | null;
  unidad?: string | null;
  /** Decimal con 2 decimales: vale para "5 tornillos" y para "12,5 m". */
  cantidad: number | null;
  precio?: number | null;
}

// --- Pedidos ---------------------------------------------------------------

export interface Pedido {
  id: number;
  fecha: string;
  trabajadorId: number;
  trabajador: string;
  clienteId: number;
  cliente: string;
  descripcion: string;
  fotoIds: number[];
}

/** La fecha no se envía: la pone el servidor al crear. */
export interface PedidoNuevo {
  trabajadorId: number | null;
  clienteId: number | null;
  descripcion: string;
}

export type PedidoCambios = Partial<PedidoNuevo>;

// --- Trabajos --------------------------------------------------------------

export interface Trabajo {
  id: number;
  estado: EstadoTrabajo;
  /** Vacía mientras es borrador: se estampa al enviar. */
  fecha: string | null;
  clienteId: number | null;
  cliente: string | null;
  trabajadorId: number | null;
  trabajador: string | null;
  descripcion: string | null;
  materiales: MaterialLinea[];
  /** BigDecimal con 2 decimales en el servidor; aquí llega como número. */
  horas: number | null;
  fotoIds: number[];
  /** Si ya está en un albarán: entonces no se puede volver a facturar. */
  enAlbaran: boolean;
  /** Si el cliente ya firmó en la obra. */
  tieneFirma: boolean;
}

/** Todos opcionales: un borrador puede guardarse a medias. */
export interface TrabajoDatos {
  clienteId?: number | null;
  trabajadorId?: number | null;
  descripcion?: string | null;
  materiales?: MaterialLinea[];
  horas?: number | null;
}

// --- Albaranes -------------------------------------------------------------

export interface Albaran {
  id: number;
  numero: number;
  fecha: string;
  clienteId: number;
  cliente: string;
  /** El del cliente: se cambia en Ajustes y cambia en todos sus albaranes. */
  dniCliente: string | null;
  /** Varios, porque puede unificar trabajos de distintas personas. */
  trabajadores: Trabajador[];
  descripcion: string;
  horas: number | null;
  materiales: MaterialLinea[];
  precioHora: number | null;
  /** Materiales + mano de obra. Lo calcula el servidor; no es editable. */
  costeSumado: number;
  importeExtra: number | null;
  /** costeSumado + importeExtra. Lo único que puede salir impreso. */
  costeTotal: number;
  incluirTotal: boolean;
  tieneFirma: boolean;
  /** Información interna: no sale en el PDF. */
  facturado: boolean;
  /** Texto libre y opcional ("F-2026/031"); puede repetirse en varios albaranes. */
  numeroFactura: string | null;
  /** Uno, o varios si se unificó; también los que se han borrado después. */
  trabajoIds: number[];
  /** Los de trabajoIds que ya no existen: el albarán no cambia por ello. */
  trabajosBorrados: number[];
  fotoIds: number[];
}

/** Si el albarán está facturado, y con qué número de factura. */
export interface AlbaranFacturacion {
  facturado: boolean;
  numeroFactura: string | null;
}

export interface AlbaranNuevo {
  fecha?: string | null;
}

/** Varios trabajos del mismo cliente en un solo albarán. */
export interface AlbaranUnificado extends AlbaranNuevo {
  trabajoIds: number[];
}

export interface AlbaranCambios {
  numero?: number;
  fecha?: string;
  clienteId?: number;
  trabajadorIds?: number[];
  descripcion?: string;
  horas?: number | null;
  materiales?: MaterialLinea[];
  precioHora?: number | null;
  importeExtra?: number | null;
  incluirTotal?: boolean;
}

// --- Presupuestos (solo jefe) ----------------------------------------------

/**
 * Lo que podría costar un trabajo. Como un albarán, pero creado desde cero y
 * sin número, trabajador, firma ni fotos (decidido con el taller).
 */
export interface Presupuesto {
  id: number;
  fecha: string;
  clienteId: number;
  cliente: string;
  /** El del cliente, si lo tiene: un presupuesto admite clientes sin DNI. */
  dniCliente: string | null;
  descripcion: string;
  horas: number | null;
  materiales: MaterialLinea[];
  precioHora: number | null;
  /** Materiales + mano de obra. Lo calcula el servidor. */
  costeSumado: number;
  importeExtra: number | null;
  /** costeSumado + importeExtra. Sale siempre en el PDF. */
  costeTotal: number;
}

/** El presupuesto entero: para crearlo y para guardarlo (lo sustituye todo). */
export interface PresupuestoDatos {
  fecha: string;
  clienteId: number | null;
  descripcion: string;
  horas: number | null;
  materiales: MaterialLinea[];
  precioHora: number | null;
  importeExtra: number | null;
}

// --- Configuración ---------------------------------------------------------

export interface ProximoNumero {
  proximoNumeroAlbaran: number;
}
