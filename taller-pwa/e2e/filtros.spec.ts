import { expect, test } from '@playwright/test';
import { vigilarErrores, elegir, entrar, sesionLimpia } from './comun/ayudantes';
import { CUENTAS, apiDeJefe, dniDePrueba, preparadoParaEnviar } from './comun/datos-de-prueba';

/**
 * Filtrar por cliente, en Trabajos y en Albaranes: solo se ofrecen los clientes
 * que tienen algo que enseñar, y se comprueba con datos creados por la API.
 */

test.beforeEach(sesionLimpia);

/**
 * Por la API: un cliente con un trabajo a medias, otro con uno enviado y otro
 * sin trabajos, más lo necesario para poder enviar. Los clientes, el
 * trabajador y el catálogo los borra la limpieza final; los trabajos, borrar().
 */
async function clientesConTrabajos(marca: number) {
  const { api, h } = await apiDeJefe();
  const { crear, clienteConEnviado } = await preparadoParaEnviar(api, h, marca);
  const nombres = {
    aMedias: `PRUEBA-HUMO Filtro a medias ${marca}`,
    enviado: `PRUEBA-HUMO Filtro enviado ${marca}`,
    sinTrabajos: `PRUEBA-HUMO Filtro sin trabajos ${marca}`,
  };
  const conBorrador = await crear('/api/clientes', { nombre: nombres.aMedias, dni: dniDePrueba() });
  await crear('/api/clientes', { nombre: nombres.sinTrabajos, dni: dniDePrueba() });
  const borrador = await crear('/api/trabajos', { clienteId: conBorrador.id, descripcion: 'A medias' });
  const { trabajo: enviado } = await clienteConEnviado(nombres.enviado);
  const borrar = async () => {
    for (const t of [borrador, enviado]) await api.delete(`/api/trabajos/${t.id}`, { headers: h });
    await api.dispose();
  };
  return { nombres, borrar };
}

test('el filtro por cliente solo ofrece los clientes con trabajos en cada pestaña', async ({ page }) => {
  const errores = vigilarErrores(page);
  const { nombres, borrar } = await clientesConTrabajos(Date.now());
  const pestana = (texto: string) => page.locator('mat-button-toggle', { hasText: texto }).click();
  const ofrecidos = async () => {
    await page.getByLabel('Ver todos los clientes').click();
    const textos = await page.getByRole('option').allInnerTexts();
    await page.keyboard.press('Escape');
    return textos;
  };
  try {
    // También en la tablet (decidido con el taller), y en las tres pestañas.
    await entrar(page, CUENTAS.tablet);
    await page.getByRole('link', { name: 'Trabajos' }).click();
    let lista = await ofrecidos();
    expect(lista).toEqual(expect.arrayContaining([nombres.aMedias, nombres.enviado]));
    expect(lista).not.toContain(nombres.sinTrabajos);
    await pestana('Sin terminar');
    lista = await ofrecidos();
    expect(lista).toContain(nombres.aMedias);
    expect(lista).not.toContain(nombres.enviado);
    await pestana('Enviados');
    // El aviso del albarán unificado es solo para el jefe.
    await expect(page.getByText('Para generar un albarán unificado es necesario filtrar por cliente.')).toHaveCount(0);
    lista = await ofrecidos();
    expect(lista).toContain(nombres.enviado);
    expect(lista).not.toContain(nombres.aMedias);

    // Al cambiar de pestaña el cliente se queda si tiene trabajos en ella; si no, se quita.
    await pestana('Todos');
    await elegir(page, 'Filtrar por cliente', nombres.aMedias);
    await pestana('Sin terminar');
    await expect(page.getByLabel('Filtrar por cliente')).toHaveValue(nombres.aMedias);
    await pestana('Enviados');
    await expect(page.getByLabel('Filtrar por cliente')).toHaveValue('');
  } finally {
    await borrar();
  }
  expect(errores, `Errores en el navegador:\n${errores.join('\n')}`).toEqual([]);
});

/**
 * Por la API: dos clientes con un trabajo enviado cada uno, y un albarán solo
 * del primero. El albarán y los trabajos los borra borrar(); el resto, la
 * limpieza final.
 */
async function clientesConAlbaran(marca: number) {
  const { api, h } = await apiDeJefe();
  const { crear, clienteConEnviado } = await preparadoParaEnviar(api, h, marca);
  const nombres = {
    conAlbaran: `PRUEBA-HUMO Con albarán ${marca}`,
    sinAlbaran: `PRUEBA-HUMO Sin albarán ${marca}`,
  };
  const { trabajo: facturado } = await clienteConEnviado(nombres.conAlbaran);
  const { trabajo: suelto } = await clienteConEnviado(nombres.sinAlbaran);
  const albaran = await crear(`/api/trabajos/${facturado.id}/albaran`, {});
  const borrar = async () => {
    await api.delete(`/api/albaranes/${albaran.id}`, { headers: h });
    for (const t of [facturado, suelto]) await api.delete(`/api/trabajos/${t.id}`, { headers: h });
    await api.dispose();
  };
  return { nombres, borrar };
}

test('el filtro por cliente de Albaranes solo ofrece los clientes con albaranes', async ({ page }) => {
  const errores = vigilarErrores(page);
  const { nombres, borrar } = await clientesConAlbaran(Date.now());
  try {
    await entrar(page, CUENTAS.jefe);
    await page.getByRole('link', { name: 'Albaranes' }).click();

    // Como en Trabajos: solo los clientes que tienen algún albarán.
    await page.getByLabel('Ver todos los clientes').click();
    const ofrecidos = await page.getByRole('option').allInnerTexts();
    await page.keyboard.press('Escape');
    expect(ofrecidos).toContain(nombres.conAlbaran);
    expect(ofrecidos).not.toContain(nombres.sinAlbaran);

    // Con el cliente elegido, solo sus albaranes; "Todos los clientes" quita el filtro.
    await elegir(page, 'Filtrar por cliente', nombres.conAlbaran);
    const tarjetas = page.locator('mat-card.albaran');
    await expect(tarjetas).toHaveCount(1);
    await expect(tarjetas.first()).toContainText(nombres.conAlbaran);
    await elegir(page, 'Filtrar por cliente', 'Todos los clientes');
    await expect(page.getByLabel('Filtrar por cliente')).toHaveValue('');
  } finally {
    await borrar();
  }
  expect(errores, `Errores en el navegador:\n${errores.join('\n')}`).toEqual([]);
});
