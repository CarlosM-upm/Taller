import { expect, test } from '@playwright/test';
import { vigilarErrores, borrarYConfirmar, descargarPdf, elegir, entrar, primerMaterial, sesionLimpia } from './comun/ayudantes';
import { CUENTAS, crearMaestrosDePrueba } from './comun/datos-de-prueba';

/**
 * Presupuestos: se hacen desde cero (no nacen de ningún trabajo), sin número,
 * trabajador, firma ni fotos, y el total sale siempre en el PDF.
 */

test.beforeEach(sesionLimpia);

test('un presupuesto se hace desde cero, con su total, y se edita, se descarga y se borra', async ({ page }) => {
  const errores = vigilarErrores(page);
  await entrar(page, CUENTAS.jefe);
  // El material de prueba cuesta 10 €/m (sin extra ni transporte).
  const { cliente, material } = await crearMaestrosDePrueba(page, 'presupuesto ' + Date.now());

  await page.getByRole('link', { name: 'Presupuestos', exact: true }).click();
  await expect(page).toHaveURL(/\/presupuestos$/);
  await page.getByRole('link', { name: 'Nuevo presupuesto' }).first().click();
  await expect(page.getByRole('heading', { name: 'Nuevo presupuesto' })).toBeVisible();

  // Sin cliente ni descripción no se guarda, y lo dice en cada campo.
  await page.getByRole('button', { name: 'Guardar presupuesto' }).click();
  await expect(page.getByText('Elige el cliente')).toBeVisible();
  await expect(page.getByText('Escribe qué se haría')).toBeVisible();

  await elegir(page, 'Cliente', cliente);
  await page.getByLabel('Descripción').fill('Barandilla de prueba para presupuestar');
  // En cuanto se arreglan, sus avisos se van, sin volver a pulsar Guardar.
  await expect(page.getByText('Elige el cliente')).toHaveCount(0);
  await expect(page.getByText('Escribe qué se haría')).toHaveCount(0);
  // Al elegir el material sale su precio del catálogo, sin esperar a guardar.
  await primerMaterial(page, material, '3');
  await expect(page.locator('input[name="material-precio-0"]')).toHaveValue('10');
  await page.getByLabel('Horas').fill('2,5');
  await page.getByLabel('Precio por hora').fill('30');
  await page.getByLabel('Añadir al coste').fill('-5');
  // 3 m a 10 € = 30 €, más 2,5 h a 30 € = 75 €, menos 5 € = 100 €.
  await expect(page.locator('.linea-coste.total')).toContainText('100,00 €');

  await page.getByRole('button', { name: 'Guardar presupuesto' }).click();
  await expect(page).toHaveURL(/\/presupuestos\/\d+$/, { timeout: 15_000 });
  await expect(page.getByText('Presupuesto guardado')).toBeVisible();
  await expect(page.getByText('100,00 €').first()).toBeVisible();

  await descargarPdf(page, 'Descargar PDF del presupuesto', /^presupuesto-prueba-humo-cliente-presupuesto-.*\.pdf$/);

  // Editar: "Sin cambios" hasta tocar algo; quitar las horas se guarda de verdad.
  await page.getByLabel('Editar', { exact: true }).click();
  await expect(page.getByRole('button', { name: 'Sin cambios' })).toBeDisabled();
  await page.getByLabel('Horas').fill('');
  await page.getByRole('button', { name: 'Guardar', exact: true }).click();
  // El aviso del primer guardado puede seguir en pantalla: se mira el último.
  await expect(page.getByText('Presupuesto guardado').last()).toBeVisible();
  // 30 € de material menos 5 € = 25 €.
  await expect(page.getByText('25,00 €').first()).toBeVisible();

  // En la lista, con su total; y al borrarlo desaparece.
  await page.getByRole('link', { name: 'Volver' }).click();
  const tarjeta = page.locator('mat-card.presupuesto', { hasText: cliente });
  await expect(tarjeta).toContainText('25,00 €');
  await tarjeta.click();
  await borrarYConfirmar(page);
  await expect(page).toHaveURL(/\/presupuestos$/, { timeout: 15_000 });
  await expect(page.locator('mat-card.presupuesto', { hasText: cliente })).toHaveCount(0);

  expect(errores, `Errores en el navegador:\n${errores.join('\n')}`).toEqual([]);
});

test('Cancelar en un presupuesto nuevo vuelve a la lista sin crear nada', async ({ page }) => {
  const errores = vigilarErrores(page);
  await entrar(page, CUENTAS.jefe);
  await page.goto('/presupuestos');
  await expect(page.locator('mat-progress-bar')).toHaveCount(0);
  const antes = await page.locator('mat-card.presupuesto').count();

  await page.getByRole('link', { name: 'Nuevo presupuesto' }).first().click();
  await page.getByLabel('Descripción').fill('Esto no se guarda');
  await page.getByRole('button', { name: 'Cancelar' }).click();

  await expect(page).toHaveURL(/\/presupuestos$/);
  await expect(page.locator('mat-progress-bar')).toHaveCount(0);
  await expect(page.locator('mat-card.presupuesto')).toHaveCount(antes);
  expect(errores, `Errores en el navegador:\n${errores.join('\n')}`).toEqual([]);
});
