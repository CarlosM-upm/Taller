import { expect, test } from '@playwright/test';
import { vigilarErrores, imagenCargada, borrarYConfirmar, elegir, primerMaterial, entrar, cambiarA, firmarEnLienzo, etiquetaDeFirmaEnLista, sesionLimpia } from './comun/ayudantes';
import { CUENTAS, apiDeJefe, dniDePrueba, anadirCliente, crearMaestrosDePrueba } from './comun/datos-de-prueba';

/**
 * Trabajos: de borrador a enviado, la firma en la obra, el filtro de enviados
 * y que un trabajo ya facturado no se pueda volver a seleccionar.
 */

test.beforeEach(sesionLimpia);

test('un trabajo pasa de borrador a enviado y avisa de lo que falta', async ({ page }) => {
  const errores = vigilarErrores(page);
  await entrar(page, CUENTAS.jefe);

  const { cliente, trabajador, material } = await crearMaestrosDePrueba(page, 'trabajo ' + Date.now());
  await page.getByRole('link', { name: 'Trabajos' }).click();
  await expect(page).toHaveURL(/\/trabajos$/);

  // Empezar uno a medias: solo el cliente.
  await page.getByRole('link', { name: 'Nuevo trabajo' }).click();
  await elegir(page, 'Cliente', cliente);
  await page.getByRole('button', { name: 'Guardar borrador' }).click();

  await expect(page).toHaveURL(/\/trabajos\/\d+$/, { timeout: 15_000 });
  await expect(page.getByText('Sin terminar')).toBeVisible();

  // Debe decir qué falta para poder enviarlo.
  await expect(page.getByText('Para poder enviarlo falta:')).toBeVisible();

  // Completarlo
  await elegir(page, 'Trabajador', trabajador);
  await page.getByLabel('Qué se ha hecho').fill('Trabajo de prueba automática');
  await primerMaterial(page, material, '3');
  await page.getByLabel('Horas').fill('2.5');
  await expect(page.getByText('Para poder enviarlo falta:')).toHaveCount(0);

  await page.getByRole('button', { name: 'Guardar', exact: true }).click();
  await expect(page.getByText('Cambios guardados')).toBeVisible({ timeout: 10_000 });
  await expect(page.getByRole('button', { name: 'Sin cambios' })).toBeDisabled();

  // Al tocar algo salen Cancelar y Guardar; Cancelar lo deja como estaba,
  // también las líneas de material.
  await page.locator('input[name="material-cantidad-0"]').fill('7');
  await page.getByLabel('Qué se ha hecho').fill('Cambio que se descarta');
  await expect(page.getByRole('button', { name: 'Guardar', exact: true })).toBeEnabled();
  await page.getByRole('button', { name: 'Cancelar' }).click();
  await expect(page.locator('input[name="material-cantidad-0"]')).toHaveValue('3');
  await expect(page.getByLabel('Qué se ha hecho')).toHaveValue('Trabajo de prueba automática');
  await expect(page.getByRole('button', { name: 'Sin cambios' })).toBeDisabled();

  // Enviar, con su confirmación
  await page.getByRole('button', { name: 'Enviar', exact: true }).click();
  await page.getByRole('button', { name: 'Enviar', exact: true }).last().click();
  await expect(page.getByText(/Enviado el/)).toBeVisible({ timeout: 15_000 });

  // Al volver a abrirlo, las horas salen con coma aunque se tecleara "2.5".
  await page.reload();
  await expect(page.getByLabel('Horas')).toHaveValue('2,5');

  // Limpieza
  await borrarYConfirmar(page);
  await expect(page).toHaveURL(/\/trabajos$/, { timeout: 15_000 });

  expect(errores, `Errores en el navegador:\n${errores.join('\n')}`).toEqual([]);
});

test('el trabajador recoge la firma en la obra y el albarán la hereda', async ({ page }) => {
  const errores = vigilarErrores(page);
  await entrar(page, CUENTAS.jefe);
  const { cliente, trabajador, material } = await crearMaestrosDePrueba(page, 'firma ' + Date.now());

  // La tablet empieza el trabajo y el cliente firma en la obra.
  await cambiarA(page, CUENTAS.tablet);
  await page.getByRole('link', { name: 'Trabajos' }).click();
  await page.getByRole('link', { name: 'Nuevo trabajo' }).click();
  await elegir(page, 'Cliente', cliente);
  await elegir(page, 'Trabajador', trabajador);
  await page.getByLabel('Qué se ha hecho').fill('Trabajo firmado en la obra');
  await primerMaterial(page, material, '3');
  await page.getByLabel('Horas').fill('2');
  await page.getByRole('button', { name: 'Guardar borrador' }).click();
  await expect(page).toHaveURL(/\/trabajos\/\d+$/, { timeout: 15_000 });
  const urlTrabajo = page.url();

  // En la lista se ve si falta la firma, sin abrir el trabajo.
  await etiquetaDeFirmaEnLista(page, 'Trabajo firmado en la obra', 'Sin terminar', 'Sin firmar');
  await page.goto(urlTrabajo);

  await page.getByRole('button', { name: 'Recoger firma' }).click();
  await firmarEnLienzo(page);
  await expect(page.getByText('Firma del cliente guardada')).toBeVisible({ timeout: 15_000 });
  expect(await imagenCargada(page, 'img.firma'), 'la firma del trabajo no se ve').toBe(true);
  await etiquetaDeFirmaEnLista(page, 'Trabajo firmado en la obra', 'Todos', 'Firmado');
  await page.goto(urlTrabajo);

  await page.getByRole('button', { name: 'Enviar', exact: true }).click();
  await page.getByRole('button', { name: 'Enviar', exact: true }).last().click();
  await expect(page.getByText('Enviado').first()).toBeVisible({ timeout: 15_000 });

  // Enviado y firmado: la tablet ya NO puede sustituir la firma.
  await expect(page.getByRole('button', { name: 'Volver a firmar' })).toHaveCount(0);
  await etiquetaDeFirmaEnLista(page, 'Trabajo firmado en la obra', 'Enviados', 'Firmado');

  // El jefe genera el albarán de ESE trabajo, y sale ya firmado.
  await cambiarA(page, CUENTAS.jefe);
  await page.goto(urlTrabajo);
  await page.getByRole('button', { name: 'Generar albarán' }).click();
  await page.getByRole('button', { name: 'Generar', exact: true }).click();
  await expect(page).toHaveURL(/\/albaranes\/\d+$/, { timeout: 20_000 });
  const urlAlbaran = page.url();
  await expect(page.locator('img.firma')).toBeVisible({ timeout: 15_000 });
  await expect.poll(() => imagenCargada(page, 'img.firma'), { timeout: 15_000 }).toBe(true);

  await page.goto(urlAlbaran);
  await borrarYConfirmar(page);
  await expect(page).toHaveURL(/\/albaranes$/, { timeout: 15_000 });
  await page.goto(urlTrabajo);
  await borrarYConfirmar(page);
  await expect(page).toHaveURL(/\/trabajos$/, { timeout: 15_000 });

  expect(errores, `Errores en el navegador:\n${errores.join('\n')}`).toEqual([]);
});

test('en Enviados se puede volver a ver los trabajos de todos los clientes', async ({ page }) => {
  const errores = vigilarErrores(page);
  await entrar(page, CUENTAS.jefe);
  const { cliente, trabajador, material } = await crearMaestrosDePrueba(page, 'todos ' + Date.now());

  const otro = `${cliente} OTRO`;
  await page.goto('/configuracion');
  await anadirCliente(page, otro, dniDePrueba());

  // Con la hora dentro, como todos los datos de prueba: si una ejecución falla
  // a medias y deja trabajos, la siguiente no los confunde con los suyos.
  const marca = Date.now();
  const delPrimero = `Trabajo del primero ${marca}`;
  const delSegundo = `Trabajo del segundo ${marca}`;

  const urls: string[] = [];
  for (const [quien, texto] of [[cliente, delPrimero], [otro, delSegundo]]) {
    await page.getByRole('link', { name: 'Trabajos' }).click();
    await page.getByRole('link', { name: 'Nuevo trabajo' }).click();
    await elegir(page, 'Cliente', quien);
    await elegir(page, 'Trabajador', trabajador);
    await page.getByLabel('Qué se ha hecho').fill(texto);
    await primerMaterial(page, material, '1');
    await page.getByLabel('Horas').fill('1');
    await page.getByRole('button', { name: 'Guardar borrador' }).click();
    await expect(page).toHaveURL(/\/trabajos\/\d+$/, { timeout: 15_000 });
    urls.push(page.url());
    await page.getByRole('button', { name: 'Enviar', exact: true }).click();
    await page.getByRole('button', { name: 'Enviar', exact: true }).last().click();
    await expect(page.getByText('Enviado').first()).toBeVisible({ timeout: 15_000 });
  }

  await page.getByRole('link', { name: 'Trabajos' }).click();
  await page.locator('mat-button-toggle', { hasText: 'Enviados' }).click();

  // Con un cliente elegido solo salen los suyos…
  await elegir(page, 'Filtrar por cliente', cliente);
  await expect(page.getByText(delPrimero)).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText(delSegundo)).toHaveCount(0);

  // …y "Todos los clientes" quita el filtro: vuelven a salir los dos.
  await elegir(page, 'Filtrar por cliente', 'Todos los clientes');
  await expect(page.getByText(delPrimero)).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText(delSegundo)).toBeVisible();

  for (const url of urls) {
    await page.goto(url);
    await borrarYConfirmar(page);
    await expect(page).toHaveURL(/\/trabajos$/, { timeout: 15_000 });
  }

  expect(errores, `Errores en el navegador:\n${errores.join('\n')}`).toEqual([]);
});

test('un trabajo ya facturado no se puede volver a seleccionar', async ({ page }) => {
  const errores = vigilarErrores(page);
  await entrar(page, CUENTAS.jefe);

  const { cliente, trabajador, material } = await crearMaestrosDePrueba(page, 'facturado ' + Date.now());

  await page.getByRole('link', { name: 'Trabajos' }).click();
  await page.getByRole('link', { name: 'Nuevo trabajo' }).click();
  await elegir(page, 'Cliente', cliente);
  await elegir(page, 'Trabajador', trabajador);
  await page.getByLabel('Qué se ha hecho').fill('Trabajo que se factura');
  await primerMaterial(page, material, '4');
  await page.getByLabel('Horas').fill('2');
  await page.getByRole('button', { name: 'Guardar borrador' }).click();
  await expect(page).toHaveURL(/\/trabajos\/\d+$/, { timeout: 15_000 });
  await page.getByRole('button', { name: 'Enviar', exact: true }).click();
  await page.getByRole('button', { name: 'Enviar', exact: true }).last().click();
  await expect(page.getByText('Enviado').first()).toBeVisible({ timeout: 15_000 });

  await page.getByRole('button', { name: 'Generar albarán' }).click();
  await page.getByRole('button', { name: 'Generar', exact: true }).click();
  await expect(page).toHaveURL(/\/albaranes\/\d+$/, { timeout: 20_000 });
  const urlAlbaran = page.url();

  // En el listado filtrado ya aparece como facturado, y su casilla no deja
  // marcarlo: es lo que impide meterlo en un segundo albarán.
  await page.getByRole('link', { name: 'Trabajos' }).click();
  await page.locator('mat-button-toggle', { hasText: 'Enviados' }).click();
  await elegir(page, 'Filtrar por cliente', cliente);

  await expect(page.getByText('Ya en un albarán')).toBeVisible({ timeout: 15_000 });
  await expect(page.locator('mat-checkbox input[type="checkbox"]').first()).toBeDisabled();

  // Con el filtro puesto, tocar la tarjeta abre el trabajo para editarlo, como
  // sin filtro: lo que marca para el albarán es solo la casilla.
  await page.locator('mat-card.trabajo').getByText('Trabajo que se factura').click();
  await expect(page).toHaveURL(/\/trabajos\/\d+$/, { timeout: 10_000 });
  await expect(page.getByRole('button', { name: 'Sin cambios' })).toBeDisabled();

  // La tablet ve el trabajo, pero no que ya está en un albarán: eso es solo
  // del jefe (decidido con el taller).
  await cambiarA(page, CUENTAS.tablet);
  await page.getByRole('link', { name: 'Trabajos' }).click();
  await page.locator('mat-button-toggle', { hasText: 'Enviados' }).click();
  const tarjeta = page.locator('mat-card.trabajo', { hasText: 'Trabajo que se factura' });
  await expect(tarjeta).toBeVisible({ timeout: 15_000 });
  await expect(tarjeta.getByText('Ya en un albarán')).toHaveCount(0);
  await cambiarA(page, CUENTAS.jefe);

  await page.goto(urlAlbaran);
  await borrarYConfirmar(page);
  await expect(page).toHaveURL(/\/albaranes$/, { timeout: 15_000 });
  await page.getByRole('link', { name: 'Trabajos' }).click();
  await page.getByText(cliente).first().click();
  await borrarYConfirmar(page);
  await expect(page).toHaveURL(/\/trabajos$/, { timeout: 15_000 });

  expect(errores, `Errores en el navegador:\n${errores.join('\n')}`).toEqual([]);
});

test('los filtros de Trabajos miden 48px de alto, como el resto de botones', async ({ page }) => {
  await entrar(page, CUENTAS.jefe);
  await page.goto('/trabajos');
  // Es lo que más se pulsa en esta pantalla, y a veces con guantes.
  for (const filtro of ['Todos', 'Sin terminar', 'Enviados']) {
    const caja = await page.getByRole('radio', { name: filtro }).boundingBox();
    expect(caja!.height, filtro).toBeGreaterThanOrEqual(48);
  }
});

test('el ejemplo de dentro de un campo no parece un dato escrito', async ({ page }) => {
  await entrar(page, CUENTAS.jefe);
  await page.goto('/trabajos/nuevo');
  // Con "2,5" a secas, al pulsar en Horas parecía que ya estaban puestas.
  const horas = page.getByLabel('Horas');
  await expect(horas).toHaveAttribute('placeholder', /^p\. ej\. /);
  const estilo = await horas.evaluate((campo) => getComputedStyle(campo, '::placeholder').fontStyle);
  expect(estilo).toBe('italic');
});

/**
 * Por la API: un cliente con un trabajo a medias, otro con uno enviado y otro
 * sin trabajos, más lo necesario para poder enviar. Los clientes, el
 * trabajador y el catálogo los borra la limpieza final; los trabajos, borrar().
 */
async function clientesConTrabajos(marca: number) {
  const { api, h } = await apiDeJefe();
  const crear = async (url: string, data: object) => (await api.post(url, { headers: h, data })).json();
  const nombres = {
    aMedias: `PRUEBA-HUMO Filtro a medias ${marca}`,
    enviado: `PRUEBA-HUMO Filtro enviado ${marca}`,
    sinTrabajos: `PRUEBA-HUMO Filtro sin trabajos ${marca}`,
  };
  const conBorrador = await crear('/api/clientes', { nombre: nombres.aMedias, dni: dniDePrueba() });
  const conEnviado = await crear('/api/clientes', { nombre: nombres.enviado, dni: dniDePrueba() });
  await crear('/api/clientes', { nombre: nombres.sinTrabajos, dni: dniDePrueba() });
  const trabajador = await crear('/api/trabajadores', { nombre: `PRUEBA-HUMO Ana filtro ${marca}` });
  const familia = await crear('/api/familias-material', { nombre: `PRUEBA-HUMO Familia filtro ${marca}` });
  const material = await crear('/api/catalogo', {
    familiaId: familia.id, nombre: `PRUEBA-HUMO Material filtro ${marca}`, unidad: 'm',
    precio: 1, porcentajeExtra: 0, transporte: 0,
  });
  const borrador = await crear('/api/trabajos', { clienteId: conBorrador.id, descripcion: 'A medias' });
  const enviado = await crear('/api/trabajos', {
    clienteId: conEnviado.id, trabajadorId: trabajador.id, descripcion: 'Enviado',
    materiales: [{ catalogoId: material.id, cantidad: 1 }], horas: 1,
  });
  await api.post(`/api/trabajos/${enviado.id}/enviar`, { headers: h });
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
