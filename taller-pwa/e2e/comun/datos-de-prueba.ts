import { APIRequestContext, expect, Page, request as peticionApi } from '@playwright/test';
import { join } from 'node:path';
import { elegir } from './ayudantes';

/** Cuentas, ficheros y altas en Ajustes que necesitan las pruebas para crear documentos. */

/** Imagen real (PNG de 64x64) para las pruebas de subida. */
export const FOTO = join(__dirname, '..', 'ficheros', 'foto-prueba.png');

/**
 * Contexto de API con la sesión del jefe, y sus cabeceras. Para crear por la API
 * los datos de una prueba cuando lo que se prueba no son las altas.
 */
export async function apiDeJefe(): Promise<{ api: APIRequestContext; h: Record<string, string> }> {
  const api = await peticionApi.newContext({ baseURL: 'http://127.0.0.1:8080' });
  const { token } = await (await api.post('/api/login', {
    data: { usuario: CUENTAS.jefe.usuario, contrasena: CUENTAS.jefe.contrasena },
  })).json();
  return { api, h: { Authorization: `Bearer ${token}` } };
}

/**
 * Por la API, lo necesario para que un trabajo se pueda enviar (un trabajador y
 * un material del catálogo); clienteConEnviado(), que da de alta un cliente
 * con un trabajo ya enviado, y enviado(), otro trabajo enviado de un cliente que
 * ya existe. Todo lleva PRUEBA-HUMO: clientes, trabajador y catálogo los borra
 * la limpieza final; los trabajos (y sus albaranes), cada prueba.
 */
export async function preparadoParaEnviar(api: APIRequestContext, h: Record<string, string>, marca: number) {
  const crear = async (url: string, data: object) => (await api.post(url, { headers: h, data })).json();
  const trabajador = await crear('/api/trabajadores', { nombre: `PRUEBA-HUMO Ana ${marca}` });
  const familia = await crear('/api/familias-material', { nombre: `PRUEBA-HUMO Familia ${marca}` });
  const material = await crear('/api/catalogo', {
    familiaId: familia.id, nombre: `PRUEBA-HUMO Material ${marca}`, unidad: 'm',
    precio: 1, porcentajeExtra: 0, transporte: 0,
  });
  const enviado = async (clienteId: number) => {
    const trabajo = await crear('/api/trabajos', {
      clienteId, trabajadorId: trabajador.id, descripcion: 'Enviado',
      materiales: [{ catalogoId: material.id, cantidad: 1 }], horas: 1,
    });
    await api.post(`/api/trabajos/${trabajo.id}/enviar`, { headers: h });
    return trabajo;
  };
  const clienteConEnviado = async (nombre: string) => {
    const cliente = await crear('/api/clientes', { nombre, dni: dniDePrueba() });
    return { cliente, trabajo: await enviado(cliente.id) };
  };
  return { crear, clienteConEnviado, enviado };
}

export const CUENTAS = {
  jefe: { usuario: 'jefe', contrasena: 'jefe123' },
  tablet: { usuario: 'tablet', contrasena: 'tablet123' },
};

/**
 * Un DNI válido (con su letra bien calculada) y distinto en cada llamada: dos
 * clientes no pueden compartir DNI, y los de una ejecución fallida pueden
 * seguir en la base.
 */
export function dniDePrueba(): string {
  const numero = Math.floor(10_000_000 + Math.random() * 89_999_999);
  return `${numero}${'TRWAGMYFPDXBNJZSQVHLCKE'[numero % 23]}`;
}

/**
 * Escribe un nombre en una de las listas de Ajustes y pulsa su "Añadir".
 * Los clientes no: llevan DNI y tienen su propio ayudante, anadirCliente().
 *
 * Hay tres listas con el mismo botón (clientes, trabajadores y familias), así
 * que se pulsa el del propio formulario y no el primero o el último de la
 * página: con una lista más, "el último" dejaba de ser el que se creía.
 */
export async function anadirEnAjustes(page: Page, etiqueta: string, nombre: string) {
  const campo = page.getByLabel(etiqueta, { exact: true });
  await campo.fill(nombre);
  await campo.locator('xpath=ancestor::form').getByRole('button', { name: 'Añadir', exact: true }).click();
  await expect(page.getByText(nombre, { exact: true })).toBeVisible({ timeout: 10_000 });
}

/** Da de alta un cliente en Ajustes, con su DNI, que ya es obligatorio. */
export async function anadirCliente(page: Page, nombre: string, dni: string) {
  await page.getByLabel('Añadir cliente', { exact: true }).fill(nombre);
  const campoDni = page.locator('input[name="nuevo-dni"]');
  await campoDni.fill(dni);
  await campoDni.locator('xpath=ancestor::form').getByRole('button', { name: 'Añadir', exact: true }).click();
  // Se busca: con más de 20 clientes, el nuevo puede caer en otra página.
  await page.getByLabel('Buscar cliente').fill(nombre);
  await expect(page.getByText(nombre, { exact: true })).toBeVisible({ timeout: 10_000 });
}

/** Como anadirCliente(), pero sin esperar a que salga: para los casos que fallan. */
export async function anadirClienteSinEsperar(page: Page, nombre: string, dni: string) {
  await page.getByLabel('Añadir cliente', { exact: true }).fill(nombre);
  const campoDni = page.locator('input[name="nuevo-dni"]');
  await campoDni.fill(dni);
  await campoDni.locator('xpath=ancestor::form').getByRole('button', { name: 'Añadir', exact: true }).click();
}

/**
 * Da de alta en Ajustes lo que las pruebas necesitan para crear documentos:
 * un cliente, un trabajador y un material del catálogo (con su familia).
 *
 * Hace falta porque nada de eso se teclea ya: se elige de listas que mantiene
 * el jefe. De paso, esto recorre la pantalla de Ajustes.
 */
export async function crearMaestrosDePrueba(page: Page, sufijo: string) {
  const cliente = `PRUEBA-HUMO Cliente ${sufijo}`;
  const trabajador = `PRUEBA-HUMO Ana ${sufijo}`;
  const familia = `PRUEBA-HUMO Familia ${sufijo}`;
  const material = `PRUEBA-HUMO Material ${sufijo}`;
  const dni = dniDePrueba();

  await page.goto('/configuracion');
  await anadirCliente(page, cliente, dni);
  await anadirEnAjustes(page, 'Añadir trabajador', trabajador);
  await anadirEnAjustes(page, 'Añadir familia', familia);
  await crearMaterialEnAjustes(page, familia, material, { precio: '10', extra: '0', transporte: '0' });

  // Se vuelve a pedidos, que es donde las pruebas esperan estar: desde aquí
  // está tanto el enlace de "Nuevo pedido" como la navegación de abajo.
  await page.getByRole('link', { name: 'Pedidos', exact: true }).click();
  await expect(page).toHaveURL(/\/pedidos$/, { timeout: 10_000 });

  return { cliente, dni, trabajador, familia, material };
}

/** Elige la familia en Ajustes y da de alta un material dentro, en metros. */
export async function crearMaterialEnAjustes(
  page: Page,
  familia: string,
  material: string,
  precio: { precio: string; extra: string; transporte: string },
) {
  await elegir(page, 'Familia', familia);
  await page.getByRole('button', { name: 'Añadir material' }).click();
  await page.getByLabel('Nombre', { exact: true }).fill(material);
  await page.getByLabel('Unidad', { exact: true }).fill('m');
  await page.getByLabel('Precio del material').fill(precio.precio);
  await page.getByLabel('Extra sobre el material').fill(precio.extra);
  await page.getByLabel('Transporte').fill(precio.transporte);
  await page.getByRole('button', { name: 'Guardar material' }).click();
  await expect(page.getByText(material)).toBeVisible({ timeout: 10_000 });
}
