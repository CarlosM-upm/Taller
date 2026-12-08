import { expect, test } from '@playwright/test';
import { vigilarErrores, elegir, entrar, responderDialogo, sesionLimpia } from './comun/ayudantes';
import { CUENTAS, apiDeJefe, preparadoParaEnviar } from './comun/datos-de-prueba';

/**
 * Facturación del albarán: el interruptor "Facturado" y el número de factura de
 * la ficha, las pestañas Todos / Sin facturar / Facturados y el aviso antes de
 * editar o borrar uno ya facturado, o uno de sus trabajos. Nada de esto sale en
 * el PDF.
 */

test.beforeEach(sesionLimpia);

/**
 * Por la API: un cliente con un trabajo enviado y su albarán; si se pasa un
 * número de factura, el albarán ya sale facturado. borrar() quita el albarán y
 * el trabajo; el resto, la limpieza final.
 */
async function albaranDePrueba(marca: number, factura?: string) {
  const { api, h } = await apiDeJefe();
  const { crear, clienteConEnviado } = await preparadoParaEnviar(api, h, marca);
  const cliente = `PRUEBA-HUMO Facturación ${marca}`;
  const { trabajo } = await clienteConEnviado(cliente);
  const albaran = await crear(`/api/trabajos/${trabajo.id}/albaran`, {});
  if (factura) {
    await api.put(`/api/albaranes/${albaran.id}/facturacion`, {
      headers: h, data: { facturado: true, numeroFactura: factura },
    });
  }
  const borrar = async () => {
    await api.delete(`/api/albaranes/${albaran.id}`, { headers: h });
    await api.delete(`/api/trabajos/${trabajo.id}`, { headers: h });
    await api.dispose();
  };
  return { cliente, id: albaran.id as number, borrar };
}

test('un albarán se marca como facturado con su número y pasa a Facturados', async ({ page }) => {
  const errores = vigilarErrores(page);
  const { cliente, borrar } = await albaranDePrueba(Date.now());
  const pestana = (texto: string) => page.locator('mat-button-toggle', { hasText: texto }).click();
  const tarjetas = page.locator('mat-card.albaran', { hasText: cliente });
  try {
    await entrar(page, CUENTAS.jefe);
    await page.getByRole('link', { name: 'Albaranes' }).click();

    // Recién hecho, está en Sin facturar.
    await pestana('Sin facturar');
    await elegir(page, 'Filtrar por cliente', cliente);
    await expect(tarjetas).toHaveCount(1);

    // En la ficha, sin pasar por el lápiz: "Sin cambios" hasta tocar algo.
    await tarjetas.click();
    await expect(page.getByRole('button', { name: 'Sin cambios' })).toBeDisabled();
    await page.getByRole('switch', { name: 'Facturado' }).click();
    await page.getByLabel('Nº de factura').fill('F-PRUEBA/7');
    await page.getByRole('button', { name: 'Guardar', exact: true }).click();
    await expect(page.getByText('Facturación guardada')).toBeVisible();

    // En la lista ya no está en Sin facturar, y en Facturados lleva su número.
    await page.getByRole('link', { name: 'Volver' }).click();
    await pestana('Sin facturar');
    await expect(tarjetas).toHaveCount(0);
    await pestana('Facturados');
    await expect(tarjetas).toHaveCount(1);
    await expect(tarjetas).toContainText('Facturado · F-PRUEBA/7');
  } finally {
    await borrar();
  }
  expect(errores, `Errores en el navegador:\n${errores.join('\n')}`).toEqual([]);
});

test('editar o borrar un albarán ya facturado pregunta antes', async ({ page }) => {
  const errores = vigilarErrores(page);
  const { id, borrar } = await albaranDePrueba(Date.now(), 'F-PRUEBA/8');
  try {
    await entrar(page, CUENTAS.jefe);
    await page.goto(`/albaranes/${id}`);

    // Editar: se puede, pero avisa diciendo la factura.
    await page.getByLabel('Editar', { exact: true }).click();
    await page.getByLabel('Descripción').fill('Cambiada después de facturar');
    await page.getByRole('button', { name: 'Guardar', exact: true }).click();
    await expect(page.getByText(/ya está facturado \(factura F-PRUEBA\/8\)/)).toBeVisible();
    await responderDialogo(page, 'Guardar');
    await expect(page.getByText('Albarán actualizado')).toBeVisible();

    // Borrar: el aviso va en el mismo diálogo de borrar. Se cancela.
    await page.getByLabel('Borrar', { exact: true }).click();
    await expect(page.getByText(/ya está facturado/)).toBeVisible();
    await responderDialogo(page, 'Cancelar');
    await expect(page).toHaveURL(new RegExp(`/albaranes/${id}$`));
  } finally {
    await borrar();
  }
  expect(errores, `Errores en el navegador:\n${errores.join('\n')}`).toEqual([]);
});

test('borrar un trabajo de un albarán facturado avisa, y el albarán lo recuerda', async ({ page }) => {
  const errores = vigilarErrores(page);
  const marca = Date.now();
  const { api, h } = await apiDeJefe();
  const { crear, clienteConEnviado, enviado } = await preparadoParaEnviar(api, h, marca);
  const { cliente, trabajo: primero } = await clienteConEnviado(`PRUEBA-HUMO Facturación ${marca}`);
  const segundo = await enviado(cliente.id);
  const albaran = await crear('/api/albaranes/unificado', { trabajoIds: [primero.id, segundo.id] });
  await api.put(`/api/albaranes/${albaran.id}/facturacion`, {
    headers: h, data: { facturado: true, numeroFactura: 'F-PRUEBA/9' },
  });
  try {
    await entrar(page, CUENTAS.jefe);
    await page.goto(`/trabajos/${primero.id}`);

    // El aviso dice en qué albarán está y con qué factura, y que el albarán no cambia.
    await page.getByLabel('Borrar', { exact: true }).click();
    await expect(page.getByRole('dialog')).toContainText(
      `Este trabajo está en el albarán nº ${albaran.numero}, ya facturado (factura F-PRUEBA/9). El albarán no cambia`
    );
    await responderDialogo(page, 'Borrar');
    await expect(page.getByText('Trabajo borrado')).toBeVisible();

    // El albarán sigue unificando los dos, con el borrado marcado.
    await page.goto(`/albaranes/${albaran.id}`);
    await expect(page.getByText(`Unifica 2 trabajos (nº ${primero.id} ya borrado, ${segundo.id}).`)).toBeVisible();
  } finally {
    await api.delete(`/api/albaranes/${albaran.id}`, { headers: h });
    for (const t of [primero, segundo]) await api.delete(`/api/trabajos/${t.id}`, { headers: h });
    await api.dispose();
  }
  expect(errores, `Errores en el navegador:\n${errores.join('\n')}`).toEqual([]);
});
