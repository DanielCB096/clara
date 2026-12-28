import { test, expect } from '@playwright/test';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const aqui = path.dirname(fileURLToPath(import.meta.url));
const raiz = path.resolve(aqui, '..');

/** La app corre en modo local: interceptamos cloud-config.json sin credenciales. */
async function modoLocal(page) {
  await page.route('**/cloud-config.json*', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ url: '', anonKey: '', docId: 'pareja' }),
    })
  );
}

async function abrirApp(page) {
  await modoLocal(page);
  await page.goto('/');
  await expect(page.locator('#onboarding')).toBeVisible();
  await page.locator('#onboarding-form button[type="submit"]').click();
  await expect(page.locator('#app')).toBeVisible();
  await expect(page.locator('#onboarding')).toBeHidden();
}

test('captura rápida: registra un gasto y se ve en Inicio, Tu semana y Egresos', async ({ page }) => {
  await abrirApp(page);

  await page.locator('#quick-add').click();
  await expect(page.locator('#quick-sheet')).toBeVisible();
  await page.locator('#quick-monto').fill('150');
  await page.locator('#quick-nota').fill('Café e2e');
  await page.locator('#quick-chips .chip').first().click();
  await page.locator('#quick-form button[type="submit"]').click();

  await expect(page.locator('#toast-text')).toContainText('Gasto registrado');
  await expect(page.locator('#quick-sheet')).toBeHidden();
  await expect(page.locator('#balance-egresos')).toHaveText('$150.00');
  await expect(page.locator('#balance-neto')).toContainText('−$150.00');
  await expect(page.locator('#week-egresos')).toHaveText('$150.00');
  await expect(page.locator('#week-top')).toContainText('$150.00');

  await page.locator('[data-view="egresos"]').click();
  await expect(page.locator('#egresos-list')).toContainText('Café e2e');
  await expect(page.locator('#egresos-list')).toContainText('−$150.00');
});

test('fondos: abonar y retirar se reflejan en Inicio; egreso/ingreso vinculado no se edita desde la lista y se elimina desde Historial', async ({ page }) => {
  await abrirApp(page);

  // Crear fondo
  await page.locator('[data-view="fondos"]').click();
  await page.locator('#fondos-empty-add').click();
  await expect(page.locator('#fondo-form')).toBeVisible();
  await page.locator('#fondo-nombre').fill('Fondo E2E');
  await page.locator('#fondo-objetivo').fill('10000');
  await page.locator('#fondo-form button[type="submit"]').click();
  await expect(page.locator('#toast-text')).toContainText('Fondo creado');
  await expect(page.locator('#fondos-list')).toContainText('Fondo E2E');
  await expect(page.locator('#fondos-list')).toContainText('$0.00 de $10,000.00');

  // + Abonar $500
  await page.locator('#fondos-list [data-fondo-abonar]').click();
  await expect(page.locator('#fondo-mov-dialog')).toBeVisible();
  await expect(page.locator('#fondo-mov-resumen')).toContainText('egreso en');
  await page.locator('#fondo-mov-monto').fill('500');
  await page.locator('#fondo-mov-nota').fill('Aporte e2e');
  await page.locator('#fondo-mov-form button[type="submit"]').click();
  await expect(page.locator('#toast-text')).toContainText('Abono registrado');
  await expect(page.locator('#fondos-list')).toContainText('$500.00 de $10,000.00');
  await expect(page.locator('#fondos-list')).toContainText('Abonos $500.00');
  await expect(page.locator('#fondos-list [data-fondo-hist]')).toContainText('Historial (1)');

  // En Inicio se ve como egreso
  await page.locator('[data-view="dashboard"]').click();
  await expect(page.locator('#balance-egresos')).toHaveText('$500.00');
  await expect(page.locator('#balance-neto')).toContainText('−$500.00');
  await expect(page.locator('#fondos-dashboard-list')).toContainText('$500.00');

  // En Egresos aparece con distintivo Fondo y no se edita desde la lista
  await page.locator('[data-view="egresos"]').click();
  const egreso = page.locator('#egresos-list .entry-item').first();
  await expect(egreso).toContainText('Aporte e2e');
  await expect(egreso).toContainText('Fondo');
  await page.locator('[data-egreso-menu]').first().click();
  await page.locator('.options-menu-item[data-action="edit"]').click();
  await expect(page.locator('#toast-text')).toContainText('Este egreso viene de un abono al fondo');
  await expect(page.locator('#egreso-form')).toBeHidden();

  // − Retirar $100
  await page.locator('[data-view="fondos"]').click();
  await page.locator('#fondos-list [data-fondo-retirar]').click();
  await expect(page.locator('#fondo-mov-resumen')).toContainText('Retiro de fondos');
  await page.locator('#fondo-mov-monto').fill('100');
  await page.locator('#fondo-mov-form button[type="submit"]').click();
  await expect(page.locator('#toast-text')).toContainText('Retiro registrado');
  await expect(page.locator('#fondos-list')).toContainText('$400.00 de $10,000.00');
  await expect(page.locator('#fondos-list')).toContainText('Retiros $100.00');

  await page.locator('[data-view="dashboard"]').click();
  await expect(page.locator('#balance-ingresos')).toHaveText('$100.00');
  await expect(page.locator('#balance-egresos')).toHaveText('$500.00');
  await expect(page.locator('#balance-neto')).toContainText('−$400.00');

  await page.locator('[data-view="ingresos"]').click();
  const ingreso = page.locator('#ingresos-list .entry-item').first();
  await expect(ingreso).toContainText('Retiro de fondos');
  await expect(ingreso).toContainText('Fondo');
  await expect(ingreso).toContainText('+$100.00');

  // Historial: eliminar el retiro quita también su ingreso vinculado
  await page.locator('[data-view="fondos"]').click();
  await page.locator('#fondos-list [data-fondo-hist]').click();
  await expect(page.locator('#fondo-hist-dialog')).toBeVisible();
  const itemRetiro = page.locator('#fondo-hist-list .fondo-hist-item').filter({ hasText: 'Retiro de fondos' });
  await expect(itemRetiro).toContainText('Se ve en Ingresos como «Retiro de fondos»');
  await itemRetiro.locator('[data-fondo-mov-delete]').click();
  await expect(page.locator('#confirm-dialog')).toBeVisible();
  await page.locator('#confirm-yes').click();
  await expect(page.locator('#fondo-hist-list .fondo-hist-item')).toHaveCount(1);
  await expect(page.locator('#fondo-hist-resumen')).toContainText('Saldo actual: $500.00');
  await page.locator('#fondo-hist-close').click();
  await expect(page.locator('#fondos-list')).toContainText('$500.00 de $10,000.00');

  // Al quitar el abono desaparece el egreso vinculado y el saldo queda en 0
  await page.locator('#fondos-list [data-fondo-hist]').click();
  const itemAbono = page.locator('#fondo-hist-list .fondo-hist-item').filter({ hasText: 'Aporte e2e' });
  await expect(itemAbono).toContainText('Se ve en Egresos como');
  await itemAbono.locator('[data-fondo-mov-delete]').click();
  await page.locator('#confirm-yes').click();
  await expect(page.locator('#fondo-hist-list .fondo-hist-item')).toHaveCount(0);
  await page.locator('#fondo-hist-close').click();
  await expect(page.locator('#fondos-list')).toContainText('$0.00 de $10,000.00');

  await page.locator('[data-view="dashboard"]').click();
  await expect(page.locator('#balance-ingresos')).toHaveText('$0.00');
  await expect(page.locator('#balance-egresos')).toHaveText('$0.00');
  await expect(page.locator('#balance-neto')).toContainText('$0.00');
  await page.locator('[data-view="egresos"]').click();
  await expect(page.locator('#egresos-list .entry-item')).toHaveCount(0);
});

test('semilla: importar, ver Plan y Vuelos de referencia, comparar cotizaciones con captura y editar recurrente', async ({ page }) => {
  await abrirApp(page);

  // Importar semilla con "Reemplazar todo" (1)
  page.once('dialog', (dialog) => dialog.accept('1'));
  await page.setInputFiles('#import-file', path.join(raiz, 'semilla', 'plan-2027.json'));
  await expect(page.locator('#confirm-dialog')).toBeVisible();
  await page.locator('#confirm-yes').click();
  await expect(page.locator('#toast-text')).toContainText('Datos reemplazados');

  // Plan y Vuelos de referencia
  await page.locator('[data-view="pendientes"]').click();
  await expect(page.locator('#plan-seccion')).toContainText('Plan 2027');
  await expect(page.locator('#vuelos-referencia-list .vuelo-ref-card')).toHaveCount(2);
  await expect(page.locator('#vuelos-referencia-list')).toContainText('$12,391.00');
  await expect(page.locator('#vuelos-referencia-list')).toContainText('$37,369.00');
  await expect(page.locator('.vuelo-ref-total')).toContainText('$49,760.00');
  await expect(page.locator('#vuelos-cot-empty')).toBeVisible();

  const imagenesRef = await page.locator('#vuelos-referencia-list img').evaluateAll((imgs) =>
    imgs.map((img) => ({ src: img.getAttribute('src'), ok: img.complete && img.naturalWidth > 0 }))
  );
  expect(imagenesRef.length).toBe(2);
  for (const img of imagenesRef) {
    expect(img.src).toMatch(/^vuelos\//);
    expect(img.ok).toBe(true);
  }

  // Visor de imagen de referencia
  await page.locator('[data-vuelo-ref]').first().click();
  await expect(page.locator('#vuelo-img-dialog')).toBeVisible();
  await expect(page.locator('#vuelo-img-caption')).toContainText('GDL ⇄ LAX');
  await page.locator('#vuelo-img-close').click();
  await expect(page.locator('#vuelo-img-dialog')).toBeHidden();

  // Nueva cotización más barata que la referencia, con captura
  await page.locator('#add-vuelo-btn').click();
  await expect(page.locator('#vuelo-cot-dialog')).toBeVisible();
  await page.locator('#vuelo-ambito').selectOption('total');
  await page.locator('#vuelo-monto').fill('45000');
  await expect(page.locator('#vuelo-comparacion')).toContainText('menos que la referencia');
  await expect(page.locator('#vuelo-comparacion')).toContainText('−9.6%');
  await page.locator('#vuelo-fecha-viaje').fill('may-jun 2028');
  await page.locator('#vuelo-aerolinea').fill('Volaris + ZIPAIR');
  await page.locator('#vuelo-nota').fill('prueba con captura');
  await page.setInputFiles('#vuelo-imagen', path.join(raiz, 'vuelos', 'gdl-lax-volaris-2pax.png'));
  await expect(page.locator('#vuelo-imagen-preview-wrap')).toBeVisible();
  await expect(page.locator('#vuelo-imagen-preview')).toHaveAttribute('src', /^data:image\/jpeg;base64,/);
  await page.locator('#vuelo-cot-form button[type="submit"]').click();
  await expect(page.locator('#toast-text')).toContainText('Cotización guardada');
  await expect(page.locator('#vuelos-cot-list .vuelo-cot-card')).toHaveCount(1);
  const primera = page.locator('#vuelos-cot-list .vuelo-cot-card').first();
  await expect(primera).toContainText('$45,000.00');
  await expect(primera).toContainText('menos que la referencia');
  await expect(primera).toContainText('Volaris + ZIPAIR');
  const thumb = primera.locator('.vuelo-cot-thumb img');
  await expect(thumb).toHaveAttribute('src', /^data:image\/jpeg;base64,/);

  // Segunda cotización más cara que la anterior
  await page.locator('#add-vuelo-btn').click();
  await page.locator('#vuelo-monto').fill('47000');
  await page.locator('#vuelo-cot-form button[type="submit"]').click();
  await expect(page.locator('#vuelos-cot-list .vuelo-cot-card')).toHaveCount(2);
  const nueva = page.locator('#vuelos-cot-list .vuelo-cot-card').first();
  await expect(nueva).toContainText('$47,000.00');
  await expect(nueva).toContainText('más que la anterior');
  await expect(nueva).toContainText('+4.4%');
  await expect(nueva).toContainText('menos que la referencia');

  // Ver captura de la cotización y eliminarla
  await nueva.locator('[data-vuelo-cot-delete]').click();
  await expect(page.locator('#confirm-dialog')).toBeVisible();
  await page.locator('#confirm-yes').click();
  await expect(page.locator('#vuelos-cot-list .vuelo-cot-card')).toHaveCount(1);
  await page.locator('.vuelo-cot-thumb').click();
  await expect(page.locator('#vuelo-img-dialog')).toBeVisible();
  await expect(page.locator('#vuelo-img-caption')).toContainText('$45,000.00');
  await page.locator('#vuelo-img-close').click();

  // Editar una regla recurrente (renta sube de 11,200 a 12,000)
  await page.locator('[data-view="dashboard"]').click();
  await page.locator('#recurrentes-manage-btn').click();
  await expect(page.locator('#recurrentes-dialog')).toBeVisible();
  await page.locator('[data-regla-edit="regla-renta"]').click();
  await expect(page.locator('#regla-form')).toBeVisible();
  await expect(page.locator('#regla-monto')).toHaveValue('11200');
  await page.locator('#regla-monto').fill('12000');
  await page.locator('#regla-nota').fill('Renta 2028');
  await page.locator('#regla-form button[type="submit"]').click();
  await expect(page.locator('#toast-text')).toContainText('Regla actualizada');
  await expect(page.locator('#regla-form')).toBeHidden();
  const reglaRenta = page.locator('#recurrentes-list .regla-item').filter({ hasText: 'Renta casa' });
  await expect(reglaRenta).toContainText('−$12,000.00');
  await expect(reglaRenta).toContainText('Renta 2028');
  await page.locator('#recurrentes-close').click();
});

test('recuperación de contraseña: solicitud desde Cuenta y restablecimiento con enlace del correo', async ({ page }) => {
  // Configuración de nube simulada (sin tocar Supabase real).
  await page.route('**/cloud-config.json*', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ url: 'https://demo.supabase.co', anonKey: 'anon-demo', docId: 'pareja' }),
    })
  );
  let recoverBody = null;
  await page.route('**/auth/v1/recover*', async (route) => {
    recoverBody = JSON.parse(route.request().postData() || '{}');
    await route.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
  });

  await page.goto('/');
  await expect(page.locator('#onboarding')).toBeVisible();
  await page.locator('#onboarding-form button[type="submit"]').click();
  await expect(page.locator('#app')).toBeVisible();

  // Abrir Cuenta y sincronización → ¿Olvidaste tu contraseña?
  await page.locator('#settings-btn').click();
  await page.locator('[data-action="cuenta"]').click();
  await expect(page.locator('#cuenta-login')).toBeVisible();
  await page.locator('#cuenta-email').fill('daniel@example.com');
  await page.locator('#cuenta-olvide').click();
  await expect(page.locator('#cuenta-recuperar')).toBeVisible();
  await expect(page.locator('#cuenta-login')).toBeHidden();
  await expect(page.locator('#recuperar-email')).toHaveValue('daniel@example.com');
  await page.locator('#recuperar-form button[type="submit"]').click();
  await expect(page.locator('#recuperar-msg')).toContainText('Si el correo está registrado');
  expect(recoverBody).toEqual({ email: 'daniel@example.com' });

  // Volver al login
  await page.locator('#recuperar-volver').click();
  await expect(page.locator('#cuenta-login')).toBeVisible();
  await page.locator('#cuenta-cancel').click();
  await expect(page.locator('#cuenta-dialog')).toBeHidden();

  // Enlace de recuperación: la app detecta los tokens del hash y permite cambiar la contraseña.
  let resetBody = null;
  let resetAuth = '';
  await page.route('**/auth/v1/user', async (route) => {
    if (route.request().method() === 'PUT') {
      resetAuth = route.request().headers()['authorization'] || '';
      resetBody = JSON.parse(route.request().postData() || '{}');
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ id: 'u-1', email: 'daniel@example.com' }) });
    } else {
      await route.continue();
    }
  });

  await page.goto('/#access_token=token-recovery&refresh_token=refresh-recovery&expires_in=3600&token_type=bearer&type=recovery');
  await expect(page.locator('#reset-dialog')).toBeVisible();
  await expect(page.locator('#reset-form')).toBeVisible();

  // Validaciones locales
  await page.locator('#reset-password').fill('NuevaClave123');
  await page.locator('#reset-password2').fill('OtraClave123');
  await page.locator('#reset-form button[type="submit"]').click();
  await expect(page.locator('#reset-error')).toContainText('no coinciden');
  expect(resetBody).toBeNull();

  await page.locator('#reset-password').fill('NuevaClave123');
  await page.locator('#reset-password2').fill('NuevaClave123');
  await page.locator('#reset-form button[type="submit"]').click();
  await expect(page.locator('#toast-text')).toContainText('Contraseña actualizada');
  expect(resetAuth).toBe('Bearer token-recovery');
  expect(resetBody).toEqual({ password: 'NuevaClave123' });
  await expect(page.locator('#reset-intro')).toContainText('Contraseña actualizada');
  expect(page.url()).not.toContain('access_token');
  await page.locator('#reset-cerrar').click();
  await expect(page.locator('#reset-dialog')).toBeHidden();
});
