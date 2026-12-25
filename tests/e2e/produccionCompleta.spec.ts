import { test, expect } from '@playwright/test';

test.describe('E2E Producción La Parada (laparada-26)', () => {
  test('1. Landing Principal: marca, hero, marketplace y vitrina de 4 planes SaaS', async ({ page }) => {
    await page.goto('/');

    // 1.1 Título y Brand
    await expect(page).toHaveTitle(/La Parada/i);

    // 1.2 Banner y encabezado visible
    const banner = page.getByRole('banner');
    await expect(banner).toBeVisible();

    // 1.3 Vitrina de Planes SaaS
    const vitrinaSection = page.getByRole('region', { name: /Planes de suscripción/i });
    await expect(vitrinaSection).toBeVisible();
    await expect(vitrinaSection).toContainText(/¿Tienes un Restaurante o Puesto de Comida\?/i);
    await expect(vitrinaSection).toContainText(/Prueba 3 días/i);
    await expect(vitrinaSection).toContainText(/Semanal \(7 días\)/i);
    await expect(vitrinaSection).toContainText(/Quincenal \(15 días\)/i);
    await expect(vitrinaSection).toContainText(/Mensual \(30 días\)/i);
    await expect(vitrinaSection).toContainText(/Sarin IA/i);

    // 1.4 Directorio Gastronómico / Marketplace
    const marketplaceSection = page.getByRole('region', { name: /Directorio de restaurantes/i });
    await expect(marketplaceSection).toBeVisible();
    await expect(marketplaceSection).toContainText(/Locales y Puestos Aliados/i);
    await expect(marketplaceSection).toContainText(/La Parada/i);

    // 1.5 Enlace al registro de negocio
    const registroLink = page.getByRole('link', { name: /Crear Cuenta de Negocio/i });
    await expect(registroLink).toBeVisible();
  });

  test('2. Registro de Negocio (/registro-negocio): formulario, planes SaaS y validación', async ({ page }) => {
    await page.goto('/registro-negocio');

    // 2.1 Encabezado y título
    await expect(page.getByRole('heading', { name: /Registra tu Restaurante o Puesto/i })).toBeVisible();

    // 2.2 Campos del formulario con atributos obligatorios
    const nameInput = page.getByPlaceholder('Ej: El Punto Fast Food');
    const ownerInput = page.getByPlaceholder('Ej: Carlos Pérez');
    const phoneInput = page.getByPlaceholder('Ej: 300 987 6543');
    const emailInput = page.getByPlaceholder('admin@elpunto.com');
    const passInput = page.getByPlaceholder('Mínimo 6 caracteres');
    const confirmPassInput = page.getByPlaceholder('Repite la contraseña');

    await expect(nameInput).toBeVisible();
    await expect(nameInput).toHaveAttribute('required', '');
    await expect(ownerInput).toHaveAttribute('required', '');
    await expect(phoneInput).toHaveAttribute('required', '');
    await expect(emailInput).toHaveAttribute('required', '');

    // 2.3 Selección de planes SaaS
    const planPrueba = page.getByRole('button', { name: /Prueba 3 días/i });
    const planMensual = page.getByRole('button', { name: /Mensual \(30 días\)/i });
    await expect(planPrueba).toBeVisible();
    await expect(planMensual).toBeVisible();

    // Alternar selección de plan
    await planMensual.click();
    await expect(planMensual).toHaveAttribute('aria-pressed', 'true');

    // 2.4 Validación al intentar registrar contraseñas que no coinciden
    await nameInput.fill('Puesto Don Test');
    await ownerInput.fill('Don Test');
    await phoneInput.fill('3101234567');
    await emailInput.fill('test@laparada-qa.com');
    await passInput.fill('clave1234');
    await confirmPassInput.fill('clave9999');

    const submitBtn = page.getByRole('button', { name: /Solicitar Activación de Cuenta/i });
    await submitBtn.click();
    await expect(page.getByText(/Las contraseñas no coinciden/i)).toBeVisible();
  });

  test('3. Tienda Multi-Tenant por Slug (/tienda/:slug) y manejo de comercio inexistente', async ({ page }) => {
    // 3.1 Tienda canónica /tienda/laparada
    await page.goto('/tienda/laparada');
    await expect(page).toHaveTitle(/La Parada/i);

    // 3.2 Manejo de slug inexistente
    await page.goto('/tienda/slug-inexistente-qa-2026');
    await expect(page.getByRole('heading', { name: /Local no disponible/i })).toBeVisible();
    await expect(page.getByText(/no se encuentra activo o el enlace ingresado no es correcto/i)).toBeVisible();

    // 3.3 Botón de retorno al directorio / tienda
    const returnLink = page.getByRole('link', { name: /Ir a La Parada/i });
    await expect(returnLink).toBeVisible();
  });

  test('4. Carrito, Cupón y Límites Seguros de Pedido en Storefront (Modelo 100% Offline)', async ({ page }) => {
    await page.goto('/');

    // 4.1 Agregar un producto del menú al pedido
    const agregarBtn = page.getByRole('button', { name: /Agregar .* al pedido/i }).first();
    await expect(agregarBtn).toBeVisible({ timeout: 25_000 });
    await agregarBtn.click();

    // 4.2 Abrir carrito en el banner
    const cartButton = page.getByRole('button', { name: /Ver pedido/i });
    await expect(cartButton).toBeVisible();
    await cartButton.click();

    // 4.3 Modal de Carrito con producto agregado
    const cartDialog = page.getByRole('dialog', { name: /Tu Pedido/i });
    await expect(cartDialog).toBeVisible();
    await expect(cartDialog.getByText(/1 producto/i)).toBeVisible();

    // 4.4 Avanzar al paso de datos de entrega y pago
    const continuarBtn = cartDialog.getByRole('button', { name: /Continuar con los Datos de Entrega/i });
    await expect(continuarBtn).toBeVisible();
    await continuarBtn.click();

    // 4.5 Diálogo de Datos de Entrega, cupón promocional y métodos de pago offline
    const deliveryDialog = page.getByRole('dialog', { name: /Datos de Entrega/i });
    await expect(deliveryDialog).toBeVisible();
    await expect(deliveryDialog.getByRole('radio', { name: /Efectivo/i })).toBeVisible();
    await expect(deliveryDialog.getByRole('radio', { name: /Transferencia manual/i })).toBeVisible();

    const couponInput = deliveryDialog.locator('#cupon-storefront-input');
    await expect(couponInput).toBeVisible();
    await couponInput.fill('NOEXISTE99');
    await deliveryDialog.getByRole('button', { name: /^Aplicar$/i }).click();
    await expect(deliveryDialog.getByText(/✗/)).toBeVisible();

    // 4.6 Modelo offline garantizado: ningún gateway en línea
    await expect(page.locator('body')).not.toContainText(/MercadoPago|Stripe|PayU|Tarjeta de crédito online/i);

    // 4.7 Cerrar diálogo de pedido
    const closeBtn = deliveryDialog.getByRole('button', { name: /Cerrar datos de entrega/i });
    await closeBtn.click();
  });

  test('5. Autenticación y Guardas de Seguridad (/login y /admin)', async ({ page }) => {
    // 5.1 Redirección al intentar acceder a rutas protegidas sin sesión
    await page.goto('/admin');
    await expect(page).toHaveURL(/\/login/);

    await page.goto('/pos');
    await expect(page).toHaveURL(/\/login/);

    // 5.2 Elementos de la vista de login
    await expect(page.getByRole('heading', { name: /Panel de Operaciones/i })).toBeVisible();
    await expect(page.getByPlaceholder(/admin@tunegocio.com/i)).toBeVisible();
    await expect(page.getByPlaceholder(/••••••••/i)).toBeVisible();
    await expect(page.getByRole('button', { name: /Ingresar al Panel/i })).toBeVisible();
  });

  test('6. Verificación en Vivo de Cloud Functions: whatsappWebhook en Google Cloud', async ({ request }) => {
    const webhookUrl = 'https://whatsappwebhook-szhnvukupq-uc.a.run.app';

    // 6.1 Desafío GET con token inválido debe retornar 403 Forbidden
    const invalidChallengeResponse = await request.get(webhookUrl, {
      params: {
        'hub.mode': 'subscribe',
        'hub.verify_token': 'token_invalido_de_prueba',
        'hub.challenge': '12345678',
      },
    });
    expect(invalidChallengeResponse.status()).toBe(403);

    // El desafío positivo se verifica en scripts/verify-whatsapp.mjs sin trazas de Playwright.
    // 6.2 POST sin firma criptográfica HMAC SHA-256 debe ser rechazado
    const unauthorizedPost = await request.post(webhookUrl, {
      data: { object: 'whatsapp_business_account' },
    });
    expect([401, 403]).toContain(unauthorizedPost.status());
  });

  test('7. PWA Manifest, Service Worker y soporte Offline en el navegador', async ({ page, request }) => {
    // 7.1 Verificar que el manifest PWA esté enlazado en index.html
    await page.goto('/');
    const manifestLink = page.locator('link[rel="manifest"]');
    await expect(manifestLink).toHaveAttribute('href', '/manifest.webmanifest');

    // 7.2 Descarga y parseo del manifest
    const manifestResponse = await request.get('/manifest.webmanifest');
    expect(manifestResponse.status()).toBe(200);
    const manifest = await manifestResponse.json();
    expect(manifest.name).toBe('La Parada POS · Comida Rápida');
    expect(manifest.display).toBe('standalone');
    expect(manifest.theme_color).toBe('#0A0A0A');

    // 7.3 Verificación del Service Worker actualizado sin referencias rotas
    const swResponse = await request.get('/sw.js');
    expect(swResponse.status()).toBe(200);
    const swText = await swResponse.text();
    expect(swText).toContain('laparada-cache-v2');
    expect(swText).not.toContain('order-chime.mp3');
  });

  test('8. Rastreo en Vivo (/rastreo/:token o /orden/:id): sin fricción de login y visualización de progreso', async ({ page }) => {
    // 8.1 Acceso público a /rastreo con token inexistente muestra EmptyState sin redirigir a /login
    await page.goto('/rastreo/token-inexistente-12345');
    await expect(page).toHaveURL(/rastreo\/token-inexistente-12345/);
    await expect(page.getByText(/Pedido no encontrado/i)).toBeVisible();
    await expect(page.getByRole('button', { name: /Ir al Menú Principal/i })).toBeVisible();

    // 8.2 Alias /orden/:id tampoco redirige a /login
    await page.goto('/orden/LP-TEST999');
    await expect(page).toHaveURL(/orden\/LP-TEST999/);
    await expect(page.getByText(/Pedido no encontrado/i)).toBeVisible();
  });

  test('9. Directorio de Clientes (/clientes): protegido tras login', async ({ page }) => {
    await page.goto('/clientes');
    await expect(page).toHaveURL(/.*login/);
    await expect(page.getByRole('heading', { name: /Iniciar Sesión|Panel de Operaciones/i })).toBeVisible();
  });

  test('10. Pantalla de Cocina KDS (/cocina y /kds): protegida tras login', async ({ page }) => {
    await page.goto('/cocina');
    await expect(page).toHaveURL(/.*login/);
    await expect(page.getByRole('heading', { name: /Iniciar Sesión|Panel de Operaciones/i })).toBeVisible();

    await page.goto('/kds');
    await expect(page).toHaveURL(/.*login/);
  });

  test('11. Módulo de Inventario y Escandallos (/inventario): protegido tras login', async ({ page }) => {
    await page.goto('/inventario');
    await expect(page).toHaveURL(/.*login/);
    await expect(page.getByRole('heading', { name: /Iniciar Sesión|Panel de Operaciones/i })).toBeVisible();
  });

  test('12. Cierre de Caja y Reportes (/reportes y /dashboard): protegidos tras login', async ({ page }) => {
    await page.goto('/reportes');
    await expect(page).toHaveURL(/.*login/);
    await expect(page.getByRole('heading', { name: /Iniciar Sesión|Panel de Operaciones/i })).toBeVisible();

    await page.goto('/dashboard');
    await expect(page).toHaveURL(/.*login/);
  });

  test('13. Modo Mesas y Salón (/mesas y /salon): protegidos tras login', async ({ page }) => {
    await page.goto('/mesas');
    await expect(page).toHaveURL(/.*login/);
    await expect(page.getByRole('heading', { name: /Iniciar Sesión|Panel de Operaciones/i })).toBeVisible();

    await page.goto('/salon');
    await expect(page).toHaveURL(/.*login/);
  });

  test('14. Encuesta de Satisfacción Post-Venta pública (/calificar y /evaluar): interacción táctil y estrellas', async ({ page }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.goto('/calificar?negocio=laparada&mesa=Mesa+1');
    await expect(page).toHaveURL(/\/calificar/);
    await expect(page.getByRole('heading', { name: /LA PARADA/i })).toBeVisible();

    const radioGroup = page.getByRole('radiogroup', { name: /Calificación en estrellas/i });
    await expect(radioGroup).toBeVisible();

    // Seleccionar 2 estrellas -> muestra tags constructivos y botón táctil >= 44px
    const twoStars = radioGroup.getByRole('radio', { name: /2 estrellas/i });
    const box = await twoStars.boundingBox();
    expect(box?.height).toBeGreaterThanOrEqual(44);
    expect(box?.width).toBeGreaterThanOrEqual(44);
    await twoStars.click();
    await expect(twoStars).toHaveAttribute('aria-checked', 'true');
    await expect(page.getByText(/¿En qué podemos mejorar\?/i)).toBeVisible();

    // Volver a 5 estrellas -> muestra tags positivos
    const fiveStars = radioGroup.getByRole('radio', { name: /5 estrellas/i });
    await fiveStars.click();
    await expect(page.getByText(/¿Qué fue lo que más te gustó\?/i)).toBeVisible();

    // Expandir evaluación opcional de dimensiones
    await page.getByRole('button', { name: /Evaluar Comida, Servicio y Rapidez/i }).click();
    await expect(page.getByText(/Calidad de Comida/i)).toBeVisible();
    await expect(page.getByText(/Atención y Servicio/i)).toBeVisible();

    // Alias /evaluar también público sin redirección a /login
    await page.goto('/evaluar');
    await expect(page).toHaveURL(/\/evaluar/);
    await expect(page.getByRole('radiogroup', { name: /Calificación en estrellas/i })).toBeVisible();

    expect(pageErrors).toEqual([]);
  });

  test('15. Menú Digital QR por Mesa (/mesa/:slug/:numeroMesa y /m/:slug/:numeroMesa): acceso público resiliente', async ({ page }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.goto('/mesa/laparada/1');
    await expect(page).toHaveURL(/\/mesa\/laparada\/1/);

    // Debe cargar el menú de la mesa o mostrar el estado resiliente sin redirigir a login
    await expect(
      page.getByRole('heading', { name: /Mesa no disponible|Mesa 1|La Parada/i }).first()
    ).toBeVisible({ timeout: 20_000 });

    await page.goto('/m/laparada/1');
    await expect(page).toHaveURL(/\/m\/laparada\/1/);
    await expect(
      page.getByRole('heading', { name: /Mesa no disponible|Mesa 1|La Parada/i }).first()
    ).toBeVisible({ timeout: 20_000 });

    expect(pageErrors).toEqual([]);
  });

  test('16. Guardas de Seguridad en Módulos Operativos y Financieros (Tareas 28–46)', async ({ page }) => {
    const protectedRoutes = [
      '/tandas',
      '/espera',
      '/meseros',
      '/promociones',
      '/notificaciones',
      '/proveedores',
      '/personal',
      '/kiosco',
      '/turnos',
      '/auditoria',
      '/facturacion',
      '/contabilidad',
      '/ingenieria-menu',
      '/satisfaccion',
      '/super-admin/negocios',
    ];

    for (const route of protectedRoutes) {
      await page.goto(route);
      await expect(page, `La ruta protegida ${route} debe exigir autenticación`).toHaveURL(/\/login/);
    }
  });

  test('17. Experiencia Móvil (390x844), Integridad de Consola y Cero Errores de Permisos Firestore', async ({ page }) => {
    const pageErrors: string[] = [];
    const permissionErrors: string[] = [];

    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        const text = msg.text();
        if (/Missing or insufficient permissions|Error al escuchar promociones/i.test(text)) {
          permissionErrors.push(text);
        }
      }
    });

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');

    // Esperar a que el catálogo termine de renderizar
    await expect(page.getByRole('button', { name: /Agregar .* al pedido/i }).first()).toBeVisible({ timeout: 25_000 });
    await page.waitForTimeout(1500);

    // Verificar ausencia de desbordamiento horizontal excesivo en móvil
    const hasOverflow = await page.evaluate(() => {
      return document.documentElement.scrollWidth > window.innerWidth + 2;
    });
    expect(hasOverflow).toBe(false);

    // Navegar a tienda canónica por slug también en móvil
    await page.goto('/tienda/laparada');
    await expect(page.getByRole('button', { name: /Agregar .* al pedido/i }).first()).toBeVisible({ timeout: 25_000 });
    await page.waitForTimeout(1500);

    expect(pageErrors).toEqual([]);
    expect(permissionErrors).toEqual([]);
  });

  test('18. Recursos Críticos de Producción (robots.txt, llms.txt e íconos PWA)', async ({ request }) => {
    for (const asset of ['/robots.txt', '/llms.txt', '/favicon-32.png', '/logo-96.jpg', '/logo-192.jpg']) {
      const response = await request.get(asset);
      expect(response.status(), `El recurso ${asset} debe responder HTTP 200`).toBe(200);
    }
  });

  test('19. Tarifario de Zonas de Domicilio por Barrio en Storefront y Regla Pública configuraciones_zonas_domicilio', async ({ page }) => {
    const pageErrors: string[] = [];
    const permissionErrors: string[] = [];

    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        const text = msg.text();
        if (/Missing or insufficient permissions/i.test(text)) {
          permissionErrors.push(text);
        }
      }
    });

    await page.goto('/');

    const agregarBtn = page.getByRole('button', { name: /Agregar .* al pedido/i }).first();
    await expect(agregarBtn).toBeVisible({ timeout: 25_000 });
    await agregarBtn.click();

    await page.getByRole('button', { name: /Ver pedido/i }).click();
    const cartDialog = page.getByRole('dialog', { name: /Tu Pedido/i });
    await expect(cartDialog).toBeVisible();
    await cartDialog.getByRole('button', { name: /Continuar con los Datos de Entrega/i }).click();

    const deliveryDialog = page.getByRole('dialog', { name: /Datos de Entrega/i });
    await expect(deliveryDialog).toBeVisible();

    const barrioInput = deliveryDialog.getByLabel('Barrio');
    await expect(barrioInput).toHaveAttribute('list', 'storefront-barrios-datalist');

    const zonaInfo = deliveryDialog.getByTestId('storefront-zona-domicilio-info');
    await expect(zonaInfo).toBeVisible();

    await barrioInput.fill('Caobos');
    await expect(zonaInfo).toContainText(/Cercana \(Centro - Caobos\)/i);
    await expect(zonaInfo).toContainText(/~25 min/i);
    await expect(zonaInfo).toContainText(/\$\s*4\.000/);

    await barrioInput.fill('Los Patios');
    await expect(zonaInfo).toContainText(/Los Patios/i);
    await expect(zonaInfo).toContainText(/~40 min/i);
    await expect(zonaInfo).toContainText(/\$\s*8\.000/);

    await barrioInput.fill('La Parada');
    await expect(zonaInfo).toContainText(/Villa del Rosario \/ La Parada/i);
    await expect(zonaInfo).toContainText(/~40 min/i);
    await expect(zonaInfo).toContainText(/\$\s*8\.000/);

    expect(pageErrors).toEqual([]);
    expect(permissionErrors).toEqual([]);
  });

  test('20. Guardas de Seguridad en Centro de Despacho Logístico (/domicilios) y Portal del Repartidor (/repartidor)', async ({ page }) => {
    await page.goto('/domicilios');
    await expect(page).toHaveURL(/\/login/);
    await expect(page.getByRole('heading', { name: /Panel de Operaciones/i })).toBeVisible();

    await page.goto('/repartidor');
    await expect(page).toHaveURL(/\/login/);
    await expect(page.getByRole('heading', { name: /Panel de Operaciones/i })).toBeVisible();
  });

  test('21. Combos Personalizables y "Arma tu Combo" en Storefront: grupos de elección, cambio de opciones y carrito', async ({ page }) => {
    const pageErrors: string[] = [];
    const permissionErrors: string[] = [];

    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        const text = msg.text();
        if (/Missing or insufficient permissions/i.test(text)) {
          permissionErrors.push(text);
        }
      }
    });

    await page.goto('/');

    // 21.1 Verificar sección de Combos de la Casa y filtro de categoría Combos
    await expect(page.getByRole('heading', { name: /Combos de la Casa/i })).toBeVisible({ timeout: 25_000 });
    await expect(page.getByText(/ARMA TU COMBO/i).first()).toBeVisible();

    const catGroup = page.getByRole('group', { name: /Filtrar el menú por categoría/i });
    const combosCatBtn = catGroup.getByRole('button', { name: /^Combos/i });
    await expect(combosCatBtn).toBeVisible();
    await combosCatBtn.click();
    await expect(combosCatBtn).toHaveAttribute('aria-pressed', 'true');

    // 21.2 Abrir el personalizador "Arma tu Combo" con botón táctil >= 44px
    const personalizarBtn = page.getByRole('button', { name: /Personalizar Combo Arma tu Parada/i });
    await expect(personalizarBtn).toBeVisible();
    const btnBox = await personalizarBtn.boundingBox();
    expect(btnBox?.height).toBeGreaterThanOrEqual(44);
    await personalizarBtn.click();

    // 21.3 Validar estructura del modal, componentes base y los 3 grupos de elección
    const comboDialog = page.getByRole('dialog', { name: /Combo Arma tu Parada/i });
    await expect(comboDialog).toBeVisible();
    await expect(comboDialog.getByText(/1× Panceroti/i)).toBeVisible();
    await expect(comboDialog.getByText(/1× Tequeño/i)).toBeVisible();
    await expect(comboDialog.getByRole('heading', { name: /Elige tu Bebida/i })).toBeVisible();
    await expect(comboDialog.getByRole('heading', { name: /Elige tu Acompañamiento/i })).toBeVisible();
    await expect(comboDialog.getByRole('heading', { name: /Elige tus Salsas/i })).toBeVisible();

    // 21.4 Seleccionar opciones personalizadas y verificar objetivos táctiles
    const jugoBtn = comboDialog.getByRole('button', { name: /Jugo Natural de Maracuyá/i });
    const jugoBox = await jugoBtn.boundingBox();
    expect(jugoBox?.height).toBeGreaterThanOrEqual(44);
    await jugoBtn.click();
    await expect(jugoBtn).toHaveAttribute('aria-pressed', 'true');

    const papasBtn = comboDialog.getByRole('button', { name: /Porción de Papas Doradas/i });
    await papasBtn.click();
    await expect(papasBtn).toHaveAttribute('aria-pressed', 'true');

    const tartaraBtn = comboDialog.getByRole('button', { name: /Salsa Tártara Artesanal/i });
    await tartaraBtn.click();
    await expect(tartaraBtn).toHaveAttribute('aria-pressed', 'true');

    await comboDialog.getByLabel(/Notas de cocina/i).fill('Bebida sin hielo');

    // 21.5 Confirmar agregado y validar resumen en tarjeta
    await comboDialog.getByRole('button', { name: /^Agregar Combo$/i }).click();
    await expect(comboDialog).not.toBeVisible();

    await expect(page.getByText(/Tu selección:/i).first()).toContainText(/Jugo Natural de Maracuyá/i);
    await expect(page.getByText(/Tu selección:/i).first()).toContainText(/Porción de Papas Doradas/i);
    await expect(page.getByText(/Tu selección:/i).first()).toContainText(/Salsa Tártara Artesanal/i);

    // 21.6 Reabrir con "Cambiar opciones", incrementar a 2 unidades ($ 25.000) y actualizar
    const cambiarOpcionesBtn = page.getByRole('button', { name: /Cambiar opciones/i }).first();
    await expect(cambiarOpcionesBtn).toBeVisible();
    await cambiarOpcionesBtn.click();

    await expect(comboDialog).toBeVisible();
    await comboDialog.getByRole('button', { name: /Aumentar cantidad del combo/i }).click();
    await expect(comboDialog).toContainText(/\$\s*25\.000/);
    await comboDialog.getByRole('button', { name: /^Actualizar Combo$/i }).click();
    await expect(comboDialog).not.toBeVisible();

    // 21.7 Validar en Drawer de Pedido y Modal de Datos de Entrega (100% offline)
    await page.getByRole('button', { name: /Ver pedido/i }).click();
    const cartDialog = page.getByRole('dialog', { name: /Tu Pedido/i });
    await expect(cartDialog).toBeVisible();
    await expect(cartDialog).toContainText(/Combo Arma tu Parada/i);
    await expect(cartDialog).toContainText(/Jugo Natural de Maracuyá/i);
    await expect(cartDialog).toContainText(/Porción de Papas Doradas/i);
    await expect(cartDialog).toContainText(/\$\s*25\.000/);

    await cartDialog.getByRole('button', { name: /Continuar con los Datos de Entrega/i }).click();
    const deliveryDialog = page.getByRole('dialog', { name: /Datos de Entrega/i });
    await expect(deliveryDialog).toBeVisible();
    await expect(deliveryDialog).toContainText(/\$\s*25\.000/);
    await expect(deliveryDialog.getByRole('radio', { name: /Efectivo/i })).toBeVisible();
    await expect(deliveryDialog.getByRole('radio', { name: /Transferencia manual/i })).toBeVisible();

    expect(pageErrors).toEqual([]);
    expect(permissionErrors).toEqual([]);
  });

  test('22. Guardas de Seguridad en Catálogo de Productos/Combos (/productos) e Ingeniería de Menú (/ingenieria-menu)', async ({ page }) => {
    await page.goto('/productos');
    await expect(page).toHaveURL(/\/login/);
    await expect(page.getByRole('heading', { name: /Panel de Operaciones/i })).toBeVisible();

    await page.goto('/ingenieria-menu');
    await expect(page).toHaveURL(/\/login/);
    await expect(page.getByRole('heading', { name: /Panel de Operaciones/i })).toBeVisible();
  });

  test('23. Reserva de Mesa en Salón desde Storefront: Mapa de Mesas por Capacidad, Ocasión Especial, Anticipo Offline y WhatsApp', async ({ page }) => {
    const pageErrors: string[] = [];
    const permissionErrors: string[] = [];

    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        const text = msg.text();
        if (/Missing or insufficient permissions/i.test(text)) {
          permissionErrors.push(text);
        }
      }
    });

    await page.goto('/');

    // 23.1 Abrir el asistente de reserva desde el Header del Storefront (botón táctil >= 44px)
    const reservarBtn = page.getByTestId('btn-reservar-mesa-storefront');
    await expect(reservarBtn).toBeVisible({ timeout: 25_000 });
    const btnBox = await reservarBtn.boundingBox();
    expect(btnBox?.height).toBeGreaterThanOrEqual(44);
    await reservarBtn.click();

    const dialog = page.getByRole('dialog', { name: /Reservar Mesa/i });
    await expect(dialog).toBeVisible();

    // 23.2 Verificar Mapa de Mesas y recomendación automática al cambiar a 6 comensales
    const mapaMesas = dialog.getByTestId('storefront-mapa-mesas');
    await expect(mapaMesas).toBeVisible({ timeout: 15_000 });

    const btn6Personas = dialog.getByRole('button', { name: /^6 pers\.$/i });
    await expect(btn6Personas).toBeVisible();
    await btn6Personas.click();
    await expect(btn6Personas).toHaveAttribute('aria-pressed', 'true');

    const mesa4Btn = dialog.getByTestId('btn-mesa-reserva-4');
    await expect(mesa4Btn).toHaveAttribute('aria-pressed', 'true');
    await expect(mesa4Btn).toContainText(/Mesa 4/i);
    await expect(mesa4Btn).toContainText(/Terraza/i);
    await expect(mesa4Btn).toContainText(/Sugerida/i);

    const mesa1Btn = dialog.getByTestId('btn-mesa-reserva-1');
    await expect(mesa1Btn).toBeDisabled();

    // 23.3 Seleccionar Ocasión Especial (Cumpleaños) y Anticipo Offline por Transferencia ($ 50.000)
    const cumpleBtn = dialog.getByRole('button', { name: /Cumpleaños/i });
    await cumpleBtn.click();
    await expect(cumpleBtn).toHaveAttribute('aria-pressed', 'true');

    const anticipo50kBtn = dialog.getByRole('button', { name: /\$\s*50\.000/i });
    await anticipo50kBtn.click();
    await expect(anticipo50kBtn).toHaveAttribute('aria-pressed', 'true');

    const transferenciaBtn = dialog.getByRole('button', { name: /Transferencia manual/i });
    await expect(transferenciaBtn).toHaveAttribute('aria-pressed', 'true');
    await dialog.locator('#storefront-reserva-referencia').fill('NEQUI-998877');

    // Modelo 100% offline garantizado
    await expect(dialog).not.toContainText(/MercadoPago|Stripe|PayU|PayPal/i);

    // 23.4 Completar datos del cliente y confirmar solicitud hacia WhatsApp
    await dialog.locator('#storefront-reserva-nombre').fill('Mariana Duarte');
    await dialog.locator('#storefront-reserva-telefono').fill('3105551234');
    await dialog.getByRole('button', { name: /Confirmar Solicitud de Reserva/i }).click();

    const confirmacion = dialog.getByTestId('storefront-reserva-confirmada');
    await expect(confirmacion).toBeVisible();
    await expect(confirmacion).toContainText(/Mariana Duarte/i);
    await expect(confirmacion).toContainText(/Mesa 4/i);
    await expect(confirmacion).toContainText(/Terraza/i);
    await expect(confirmacion).toContainText(/Cumpleaños/i);
    await expect(confirmacion).toContainText(/\$\s*50\.000/);
    await expect(confirmacion).toContainText(/NEQUI-998877/);

    const waLink = dialog.getByTestId('link-whatsapp-reserva-storefront');
    await expect(waLink).toBeVisible();
    const href = await waLink.getAttribute('href');
    expect(href).toMatch(/^https:\/\/wa\.me\//);
    const decodedHref = decodeURIComponent(href || '');
    expect(decodedHref).toContain('Mesa 4');
    expect(decodedHref).toContain('Cumpleaños');
    expect(decodedHref).toContain('50.000');

    expect(pageErrors).toEqual([]);
    expect(permissionErrors).toEqual([]);
  });

  test('24. Menú Digital QR en Mesa (/mesa/laparada/1) con "Arma tu Combo" Personalizable y Manejo de Mesa Inexistente (/mesa/laparada/99)', async ({ page }) => {
    const pageErrors: string[] = [];
    const permissionErrors: string[] = [];

    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        const text = msg.text();
        if (/Missing or insufficient permissions/i.test(text)) {
          permissionErrors.push(text);
        }
      }
    });

    // 24.1 Cargar menú QR de Mesa 1 en La Parada
    await page.goto('/mesa/laparada/1');
    await expect(page.getByRole('heading', { name: /Mesa 1/i })).toBeVisible({ timeout: 25_000 });
    await expect(page.getByRole('heading', { name: /Combos Especiales/i })).toBeVisible();

    // 24.2 Abrir personalizador "Arma tu Combo" en mesa
    const personalizarBtn = page.getByRole('button', { name: /Personalizar Combo Arma tu Parada/i });
    await expect(personalizarBtn).toBeVisible();
    const btnBox = await personalizarBtn.boundingBox();
    expect(btnBox?.height).toBeGreaterThanOrEqual(44);
    await personalizarBtn.click();

    const comboDialog = page.getByRole('dialog', { name: /Combo Arma tu Parada/i });
    await expect(comboDialog).toBeVisible();

    await comboDialog.getByRole('button', { name: /Jugo Natural de Maracuyá/i }).click();
    await comboDialog.getByRole('button', { name: /Porción de Papas Doradas/i }).click();
    await comboDialog.getByRole('button', { name: /Salsa Tártara Artesanal/i }).click();
    await comboDialog.getByRole('button', { name: /Aumentar cantidad del combo/i }).click();
    await expect(comboDialog).toContainText(/\$\s*25\.000/);

    await comboDialog.getByRole('button', { name: /^Agregar Combo$/i }).click();
    await expect(comboDialog).not.toBeVisible();

    // 24.3 Verificar selección en tarjeta y barra flotante "Ronda a Cocina"
    await expect(page.getByText(/Tu selección:/i).first()).toContainText(/Jugo Natural de Maracuyá/i);
    const rondaAside = page.getByRole('complementary', { name: /Resumen de autopedido/i });
    await expect(rondaAside).toBeVisible();
    await expect(rondaAside).toContainText(/Ronda a Cocina/i);
    await expect(rondaAside).toContainText(/\$\s*25\.000/);

    // 24.4 Validar manejo resiliente de mesa fuera de catálogo (/mesa/laparada/99)
    await page.goto('/mesa/laparada/99');
    await expect(page.getByRole('heading', { name: /Mesa no disponible/i })).toBeVisible({ timeout: 20_000 });
    await expect(page.getByText(/La Mesa 99 no está registrada/i)).toBeVisible();

    expect(pageErrors).toEqual([]);
    expect(permissionErrors).toEqual([]);
  });

  test('25. Guardas de Seguridad en Libro de Reservas (/reservas), Salón (/mesas), Kiosco (/kiosco) y Turnos (/turnos)', async ({ page }) => {
    const protectedRoutes = [
      '/reservas',
      '/mesas',
      '/salon',
      '/kiosco',
      '/turnos',
      '/llamador',
    ];

    for (const route of protectedRoutes) {
      await page.goto(route);
      await expect(page, `La ruta protegida ${route} debe exigir autenticación`).toHaveURL(/\/login/);
      await expect(page.getByRole('heading', { name: /Panel de Operaciones/i })).toBeVisible();
    }
  });

  test('26. Preparaciones de la Casa y Salsas Artesanales por Lotes en Storefront: ficha de frescura, filtro por categoría e inclusión en pedido', async ({ page }) => {
    const pageErrors: string[] = [];
    const permissionErrors: string[] = [];

    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        const text = msg.text();
        if (/Missing or insufficient permissions/i.test(text)) {
          permissionErrors.push(text);
        }
      }
    });

    await page.goto('/');

    // 26.1 Abrir modal de Preparaciones de la Casa & Salsas Artesanales (botón táctil >= 44px)
    const preparacionesBtn = page.getByTestId('btn-preparaciones-casa-storefront');
    await expect(preparacionesBtn).toBeVisible({ timeout: 25_000 });
    const prepBox = await preparacionesBtn.boundingBox();
    expect(prepBox?.height).toBeGreaterThanOrEqual(44);
    await preparacionesBtn.click();

    const dialog = page.getByRole('dialog', {
      name: /Preparaciones de la Casa & Salsas Artesanales/i,
    });
    await expect(dialog).toBeVisible({ timeout: 15_000 });

    // 26.2 Verificar las 4 preparaciones base con ficha de frescura
    const grid = dialog.getByTestId('storefront-preparaciones-grid');
    await expect(grid).toContainText(/Salsa de Ajo de la Casa/i);
    await expect(grid).toContainText(/Carne Desmechada Marinada/i);
    await expect(grid).toContainText(/Masa Artesanal de Tequeños y Pancerotis/i);
    await expect(grid).toContainText(/Mezcla de Quesos Fundidos para Relleno/i);
    await expect(grid).toContainText(/Frescura 72h/i);

    // 26.3 Filtrar por categoría Masas & Panadería y regresar a Todas
    const catGroup = dialog.getByRole('group', {
      name: /Filtrar preparaciones de la casa por categoría/i,
    });
    const masasBtn = catGroup.getByRole('button', { name: /Masas & Panadería/i });
    await masasBtn.click();
    await expect(masasBtn).toHaveAttribute('aria-pressed', 'true');
    await expect(grid).toContainText(/Masa Artesanal de Tequeños y Pancerotis/i);
    await expect(grid).not.toContainText(/Carne Desmechada Marinada/i);

    const todasBtn = catGroup.getByRole('button', { name: /^Todas/i });
    await todasBtn.click();
    await expect(todasBtn).toHaveAttribute('aria-pressed', 'true');

    // 26.4 Seleccionar Salsa de Ajo de la Casa y Salsa Tártara Artesanal
    const salsasGroup = dialog.getByRole('group', {
      name: /Seleccionar salsas de la casa para tu pedido/i,
    });
    const salsaAjoBtn = salsasGroup.getByRole('button', { name: /Salsa de Ajo de la Casa/i });
    const ajoBox = await salsaAjoBtn.boundingBox();
    expect(ajoBox?.height).toBeGreaterThanOrEqual(44);
    await salsaAjoBtn.click();
    await expect(salsaAjoBtn).toHaveAttribute('aria-pressed', 'true');

    const salsaTartaraBtn = salsasGroup.getByRole('button', { name: /Salsa Tártara Artesanal/i });
    await salsaTartaraBtn.click();
    await expect(salsaTartaraBtn).toHaveAttribute('aria-pressed', 'true');

    await dialog.getByTestId('btn-aplicar-salsas-pedido').click();
    await expect(dialog).not.toBeVisible();

    // 26.5 Agregar producto y verificar badge + notas en Datos de Entrega
    const agregarBtn = page.getByRole('button', { name: /Agregar .* al pedido/i }).first();
    await expect(agregarBtn).toBeVisible({ timeout: 25_000 });
    await agregarBtn.click();

    await page.getByRole('button', { name: /Ver pedido/i }).click();
    const cartDialog = page.getByRole('dialog', { name: /Tu Pedido/i });
    await expect(cartDialog).toBeVisible();
    await cartDialog.getByRole('button', { name: /Continuar con los Datos de Entrega/i }).click();

    const deliveryDialog = page.getByRole('dialog', { name: /Datos de Entrega/i });
    await expect(deliveryDialog).toBeVisible();

    const badgeSalsas = deliveryDialog.getByTestId('badge-salsas-casa-checkout');
    await expect(badgeSalsas).toBeVisible();
    await expect(badgeSalsas).toContainText(/Salsa de Ajo de la Casa/i);
    await expect(badgeSalsas).toContainText(/Salsa Tártara Artesanal/i);

    const notasInput = deliveryDialog.getByLabel(/Instrucciones para el domiciliario/i);
    await expect(notasInput).toHaveValue(/Salsa de Ajo de la Casa/i);
    await expect(notasInput).toHaveValue(/Salsa Tártara Artesanal/i);

    expect(pageErrors).toEqual([]);
    expect(permissionErrors).toEqual([]);
  });

  test('27. Guardas de Seguridad en Producción de Cocina, Sub-Recetas y Bodega (/inventario, /produccion-cocina, /sub-recetas y /bodega)', async ({ page }) => {
    const protectedRoutes = [
      '/inventario',
      '/inventario?tab=produccion',
      '/produccion-cocina',
      '/sub-recetas',
      '/bodega',
    ];

    for (const route of protectedRoutes) {
      await page.goto(route);
      await expect(page, `La ruta protegida ${route} debe exigir autenticación`).toHaveURL(/\/login/);
      await expect(page.getByRole('heading', { name: /Panel de Operaciones/i })).toBeVisible();
    }
  });

  test('28. Garantía de Frescura 100%, Reposición y Devolución de Producto en Storefront: pilares de calidad, reporte de plato afectado, compensación 100% offline y enlace a WhatsApp', async ({ page }) => {
    const pageErrors: string[] = [];
    const permissionErrors: string[] = [];

    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        const text = msg.text();
        if (/Missing or insufficient permissions/i.test(text)) {
          permissionErrors.push(text);
        }
      }
    });

    await page.goto('/');

    // 28.1 Abrir modal de Garantía de Frescura 100% con botón táctil >= 44px
    const garantiaBtn = page.getByTestId('btn-garantia-frescura-storefront');
    await expect(garantiaBtn).toBeVisible({ timeout: 25_000 });
    const btnBox = await garantiaBtn.boundingBox();
    expect(btnBox?.height).toBeGreaterThanOrEqual(44);
    await garantiaBtn.click();

    const dialog = page.getByRole('dialog', {
      name: /Garantía de Frescura 100% & Reposición de Producto/i,
    });
    await expect(dialog).toBeVisible({ timeout: 15_000 });

    // 28.2 Verificar los 4 pilares de calidad y frescura
    const pilares = dialog.getByTestId('storefront-garantia-pilares');
    await expect(pilares).toContainText(/Preparación al Instante/i);
    await expect(pilares).toContainText(/Empaque Térmico Sellado/i);
    await expect(pilares).toContainText(/Trazabilidad de Lotes 72h/i);
    await expect(pilares).toContainText(/Reposición 100% Sin Costo/i);

    // 28.3 Seleccionar plato afectado, motivo y compensación 100% offline
    const platosGroup = dialog.getByRole('group', { name: /Seleccionar plato o combo afectado/i });
    const primerPlatoBtn = platosGroup.getByRole('button').first();
    await expect(primerPlatoBtn).toBeVisible();
    const platoText = (await primerPlatoBtn.textContent())?.trim() || '';
    const platoBox = await primerPlatoBtn.boundingBox();
    expect(platoBox?.height).toBeGreaterThanOrEqual(44);
    await primerPlatoBtn.click();
    await expect(primerPlatoBtn).toHaveAttribute('aria-pressed', 'true');

    const motivosGroup = dialog.getByRole('group', {
      name: /Seleccionar motivo de novedad o devolución/i,
    });
    const motivoBtn = motivosGroup.getByRole('button', { name: /Temperatura o textura al llegar/i });
    await motivoBtn.click();
    await expect(motivoBtn).toHaveAttribute('aria-pressed', 'true');

    const modalidadGroup = dialog.getByRole('group', {
      name: /Seleccionar modalidad de solución offline/i,
    });
    const modalidadBtn = modalidadGroup.getByRole('button', {
      name: /Reposición inmediata del plato/i,
    });
    await modalidadBtn.click();
    await expect(modalidadBtn).toHaveAttribute('aria-pressed', 'true');

    // Modelo 100% offline garantizado
    await expect(dialog).not.toContainText(/MercadoPago|Stripe|PayU|PayPal/i);

    // 28.4 Completar datos y confirmar solicitud hacia WhatsApp
    await dialog.locator('#storefront-garantia-codigo').fill('LP-8899');
    await dialog.locator('#storefront-garantia-nombre').fill('Carlos Mendoza');
    await dialog.locator('#storefront-garantia-telefono').fill('3158889900');
    await dialog.getByTestId('btn-confirmar-garantia-storefront').click();

    const confirmacion = dialog.getByTestId('storefront-garantia-confirmada');
    await expect(confirmacion).toBeVisible();
    await expect(confirmacion).toContainText(/Carlos Mendoza/i);
    await expect(confirmacion).toContainText(/LP-8899/i);
    if (platoText) {
      await expect(confirmacion).toContainText(platoText);
    }
    await expect(confirmacion).toContainText(/Temperatura o textura al llegar/i);
    await expect(confirmacion).toContainText(/Reposición inmediata del plato/i);

    const waLink = dialog.getByTestId('link-whatsapp-garantia-storefront');
    await expect(waLink).toBeVisible();
    const href = await waLink.getAttribute('href');
    expect(href).toMatch(/^https:\/\/wa\.me\//);
    const decodedHref = decodeURIComponent(href || '');
    expect(decodedHref).toContain('LP-8899');
    expect(decodedHref).toContain('Carlos Mendoza');
    expect(decodedHref).toContain('Reposición inmediata del plato');

    expect(pageErrors).toEqual([]);
    expect(permissionErrors).toEqual([]);
  });

  test('29. Guardas de Seguridad en Control de Mermas Operativas, Desperdicios de Cocina, Reportes P&L y Auditoría Forense (/mermas, /desperdicios, /inventario?tab=mermas, /cocina, /reportes y /auditoria)', async ({ page }) => {
    const protectedRoutes = [
      '/mermas',
      '/desperdicios',
      '/inventario?tab=mermas',
      '/cocina',
      '/reportes',
      '/auditoria',
    ];

    for (const route of protectedRoutes) {
      await page.goto(route);
      await expect(page, `La ruta protegida ${route} debe exigir autenticación`).toHaveURL(/\/login/);
      await expect(page.getByRole('heading', { name: /Panel de Operaciones/i })).toBeVisible();
    }
  });

  test('30. Asistente Público de Cotización de Eventos & Catering en Storefront: paquetes por invitado, anticipo 50% offline, cero pasarelas en línea y enlace formal a WhatsApp', async ({ page }) => {
    const pageErrors: string[] = [];
    const permissionErrors: string[] = [];

    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        const text = msg.text();
        if (/Missing or insufficient permissions/i.test(text)) {
          permissionErrors.push(text);
        }
      }
    });

    await page.goto('/');

    // 30.1 Abrir asistente de Eventos & Catering desde botón táctil >= 44px
    const cotizarBtn = page.getByTestId('btn-cotizar-evento-storefront');
    await expect(cotizarBtn).toBeVisible({ timeout: 25_000 });
    const btnBox = await cotizarBtn.boundingBox();
    expect(btnBox?.height).toBeGreaterThanOrEqual(44);
    await cotizarBtn.click();

    const dialog = page.getByRole('dialog', {
      name: /Cotización de Eventos & Catering/i,
    });
    await expect(dialog).toBeVisible({ timeout: 15_000 });

    // 30.2 Seleccionar Evento Corporativo, 50 invitados, Domicilio Evento y servicio extra
    const tipoGroup = dialog.getByRole('group', { name: /Seleccionar tipo de evento/i });
    const corpBtn = tipoGroup.getByRole('button', { name: /Evento Corporativo/i });
    await corpBtn.click();
    await expect(corpBtn).toHaveAttribute('aria-pressed', 'true');

    const invitadosGroup = dialog.getByRole('group', { name: /Cantidad rápida de invitados/i });
    const btn50 = invitadosGroup.getByRole('button', { name: '50', exact: true });
    await btn50.click();
    await expect(btn50).toHaveAttribute('aria-pressed', 'true');

    const extrasGroup = dialog.getByRole('group', {
      name: /Seleccionar servicios adicionales de catering/i,
    });
    const empaqueBtn = extrasGroup.getByRole('button', {
      name: /Empaque térmico y menaje desechable/i,
    });
    await empaqueBtn.click();
    await expect(empaqueBtn).toHaveAttribute('aria-pressed', 'true');

    // 30.3 Verificar cálculo en vivo: 50 * $22.000 + $35.000 = $1.135.000, anticipo 50% = $567.500
    const resumenVivo = dialog.getByTestId('storefront-cotizacion-resumen-vivo');
    await expect(resumenVivo).toContainText(/1\.135\.000/);
    await expect(resumenVivo).toContainText(/567\.500/);

    // Garantía 100% offline y cero exposición de costos internos
    await expect(dialog).not.toContainText(/MercadoPago|Stripe|PayU|PayPal/i);
    await expect(dialog).not.toContainText(/18\.000/);

    // 30.4 Diligenciar datos de empresa/contacto y confirmar hacia WhatsApp
    await dialog.locator('#storefront-cotizacion-nombre').fill('Laura Gómez');
    await dialog.locator('#storefront-cotizacion-empresa').fill('Constructora Norte SAS');
    await dialog.locator('#storefront-cotizacion-telefono').fill('3158889900');
    await dialog.locator('#storefront-cotizacion-direccion').fill('Av. Libertadores #12-30, Caobos');
    await dialog.getByTestId('btn-confirmar-cotizacion-storefront').click();

    const confirmacion = dialog.getByTestId('storefront-cotizacion-confirmada');
    await expect(confirmacion).toBeVisible();
    await expect(confirmacion).toContainText(/Constructora Norte SAS/i);
    await expect(confirmacion).toContainText(/50 invitados/i);
    await expect(confirmacion).toContainText(/1\.135\.000/);
    await expect(confirmacion).toContainText(/567\.500/);

    const waLink = dialog.getByTestId('link-whatsapp-cotizacion-storefront');
    await expect(waLink).toBeVisible();
    const href = await waLink.getAttribute('href');
    expect(href).toMatch(/^https:\/\/wa\.me\//);
    const decodedHref = decodeURIComponent(href || '');
    expect(decodedHref).toContain('Constructora Norte SAS');
    expect(decodedHref).toContain('50 personas');
    expect(decodedHref).toContain('Av. Libertadores #12-30, Caobos');

    expect(pageErrors).toEqual([]);
    expect(permissionErrors).toEqual([]);
  });

  test('31. Guardas de Seguridad en Cotizaciones Comerciales, Eventos Corporativos y Catering (/cotizaciones, /catering y /eventos)', async ({ page }) => {
    const protectedRoutes = [
      '/cotizaciones',
      '/catering',
      '/eventos',
    ];

    for (const route of protectedRoutes) {
      await page.goto(route);
      await expect(page, `La ruta protegida ${route} debe exigir autenticación`).toHaveURL(/\/login/);
      await expect(page.getByRole('heading', { name: /Panel de Operaciones/i })).toBeVisible();
    }
  });

  test('32. Asistente Público de Cuenta Corriente & Convenio Corporativo Offline en Storefront: cupo sugerido, plazo de corte, abono 100% offline y enlace a WhatsApp', async ({ page }) => {
    const pageErrors: string[] = [];
    const permissionErrors: string[] = [];

    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        const text = msg.text();
        if (/Missing or insufficient permissions/i.test(text)) {
          permissionErrors.push(text);
        }
      }
    });

    await page.goto('/');

    // 32.1 Abrir asistente de Cuenta Corriente desde botón táctil >= 44px
    const carteraBtn = page.getByTestId('btn-cuenta-corriente-storefront');
    await expect(carteraBtn).toBeVisible({ timeout: 25_000 });
    const btnBox = await carteraBtn.boundingBox();
    expect(btnBox?.height).toBeGreaterThanOrEqual(44);
    await carteraBtn.click();

    const dialog = page.getByRole('dialog', {
      name: /Cuenta Corriente & Convenio Corporativo/i,
    });
    await expect(dialog).toBeVisible({ timeout: 15_000 });

    // 32.2 Seleccionar Convenio Corporativo, cupo $500.000, plazo 15 días y abono por transferencia offline
    const tipoGroup = dialog.getByRole('group', { name: /Seleccionar tipo de cuenta corriente/i });
    const corpBtn = tipoGroup.getByRole('button', { name: /Convenio Corporativo/i });
    await corpBtn.click();
    await expect(corpBtn).toHaveAttribute('aria-pressed', 'true');

    const cupoGroup = dialog.getByRole('group', { name: /Seleccionar cupo sugerido de crédito/i });
    const btn500k = cupoGroup.getByRole('button', { name: /500\.000/i });
    await btn500k.click();
    await expect(btn500k).toHaveAttribute('aria-pressed', 'true');

    const plazoGroup = dialog.getByRole('group', { name: /Seleccionar plazo de corte/i });
    const btn15d = plazoGroup.getByRole('button', { name: /15 días · Quincenal/i });
    await btn15d.click();
    await expect(btn15d).toHaveAttribute('aria-pressed', 'true');

    const resumenVivo = dialog.getByTestId('storefront-cuenta-corriente-resumen-vivo');
    await expect(resumenVivo).toContainText(/500\.000/);
    await expect(resumenVivo).toContainText(/15 días/);

    // Garantía 100% offline: cero pasarelas en línea
    await expect(dialog).not.toContainText(/MercadoPago|Stripe|PayU|PayPal/i);

    // 32.3 Completar formulario de convenio corporativo y confirmar hacia WhatsApp
    await dialog.locator('#storefront-cartera-nombre').fill('Andrés Gómez');
    await dialog.locator('#storefront-cartera-telefono').fill('3158889900');
    await dialog.locator('#storefront-cartera-empresa').fill('Clínica Norte SAS');
    await dialog.locator('#storefront-cartera-nit').fill('901.234.567-8');
    await dialog.getByTestId('btn-confirmar-cuenta-corriente-storefront').click();

    const confirmacion = dialog.getByTestId('storefront-cuenta-corriente-confirmada');
    await expect(confirmacion).toBeVisible();
    await expect(confirmacion).toContainText(/Clínica Norte SAS/i);
    await expect(confirmacion).toContainText(/500\.000/);
    await expect(confirmacion).toContainText(/15 días calendario/i);

    const waLink = dialog.getByTestId('link-whatsapp-cuenta-corriente-storefront');
    await expect(waLink).toBeVisible();
    const href = await waLink.getAttribute('href');
    expect(href).toMatch(/^https:\/\/wa\.me\//);
    const decodedHref = decodeURIComponent(href || '');
    expect(decodedHref).toContain('Clínica Norte SAS');
    expect(decodedHref).toContain('901.234.567-8');
    expect(decodedHref).toContain('15 días');

    expect(pageErrors).toEqual([]);
    expect(permissionErrors).toEqual([]);
  });

  test('33. Guardas de Seguridad en Cuentas Corrientes, Fiado Controlado y Cartera por Cobrar (/cartera, /fiados, /cuentas-corrientes, /creditos y /clientes)', async ({ page }) => {
    const protectedRoutes = [
      '/cartera',
      '/fiados',
      '/cuentas-corrientes',
      '/creditos',
      '/clientes',
    ];

    for (const route of protectedRoutes) {
      await page.goto(route);
      await expect(page, `La ruta protegida ${route} debe exigir autenticación`).toHaveURL(/\/login/);
      await expect(page.getByRole('heading', { name: /Panel de Operaciones/i })).toBeVisible();
    }
  });

  test('34. Asistente Público de Bonos de Regalo & Tarjetas Prepago Offline en Storefront: modalidad, valor sugerido, vigencia, dedicatoria, pago 100% offline y enlace a WhatsApp', async ({ page }) => {
    const pageErrors: string[] = [];
    const permissionErrors: string[] = [];

    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        const text = msg.text();
        if (/Missing or insufficient permissions/i.test(text)) {
          permissionErrors.push(text);
        }
      }
    });

    await page.goto('/');

    // 34.1 Abrir asistente de Bonos de Regalo desde botón táctil >= 44px
    const bonosBtn = page.getByTestId('btn-bonos-regalo-storefront');
    await expect(bonosBtn).toBeVisible({ timeout: 25_000 });
    const btnBox = await bonosBtn.boundingBox();
    expect(btnBox?.height).toBeGreaterThanOrEqual(44);
    await bonosBtn.click();

    const dialog = page.getByRole('dialog', {
      name: /Bonos de Regalo & Tarjetas Prepago/i,
    });
    await expect(dialog).toBeVisible({ timeout: 15_000 });

    // 34.2 Seleccionar modalidad, valor $100.000, vigencia 180 días y ocasión Cumpleaños
    const modalidadGroup = dialog.getByRole('group', { name: /Seleccionar modalidad de bono/i });
    const bonoRegaloBtn = modalidadGroup.getByRole('button', { name: /Bono de Regalo/i });
    await bonoRegaloBtn.click();
    await expect(bonoRegaloBtn).toHaveAttribute('aria-pressed', 'true');

    const valorGroup = dialog.getByRole('group', { name: /Seleccionar valor sugerido del bono/i });
    const btn100k = valorGroup.getByRole('button', { name: /100\.000/i });
    await btn100k.click();
    await expect(btn100k).toHaveAttribute('aria-pressed', 'true');

    const vigenciaGroup = dialog.getByRole('group', { name: /Seleccionar vigencia del bono/i });
    const btn180d = vigenciaGroup.getByRole('button', { name: /180 días/i });
    await btn180d.click();
    await expect(btn180d).toHaveAttribute('aria-pressed', 'true');

    const ocasionGroup = dialog.getByRole('group', { name: /Seleccionar ocasión del regalo/i });
    const btnCumple = ocasionGroup.getByRole('button', { name: /Cumpleaños/i });
    await btnCumple.click();
    await expect(btnCumple).toHaveAttribute('aria-pressed', 'true');

    const resumenVivo = dialog.getByTestId('storefront-bono-resumen-vivo');
    await expect(resumenVivo).toContainText(/100\.000/);
    await expect(resumenVivo).toContainText(/180 días/);

    // Garantía 100% offline: cero pasarelas en línea
    await expect(dialog).not.toContainText(/MercadoPago|Stripe|PayU|PayPal/i);

    // 34.3 Diligenciar beneficiario, solicitante, dedicatoria y confirmar hacia WhatsApp
    await dialog.locator('#storefront-bono-destinatario').fill('Camila Rojas');
    await dialog.locator('#storefront-bono-comprador').fill('Laura Méndez');
    await dialog.locator('#storefront-bono-comprador-tel').fill('3147778899');
    await dialog
      .locator('#storefront-bono-mensaje')
      .fill('¡Feliz cumpleaños! Disfruta tus favoritos en La Parada.');
    await dialog.getByTestId('btn-confirmar-bono-storefront').click();

    const confirmacion = dialog.getByTestId('storefront-bono-confirmado');
    await expect(confirmacion).toBeVisible();
    await expect(confirmacion).toContainText(/Camila Rojas/i);
    await expect(confirmacion).toContainText(/100\.000/);
    await expect(confirmacion).toContainText(/180 días/i);
    await expect(confirmacion).toContainText(/Laura Méndez/i);

    const waLink = dialog.getByTestId('link-whatsapp-bono-storefront');
    await expect(waLink).toBeVisible();
    const href = await waLink.getAttribute('href');
    expect(href).toMatch(/^https:\/\/wa\.me\//);
    const decodedHref = decodeURIComponent(href || '');
    expect(decodedHref).toContain('Camila Rojas');
    expect(decodedHref).toContain('Laura Méndez');
    expect(decodedHref).toContain('100.000');
    expect(decodedHref).toContain('180 días');
    expect(decodedHref).toContain('Feliz cumpleaños');

    expect(pageErrors).toEqual([]);
    expect(permissionErrors).toEqual([]);
  });

  test('35. Guardas de Seguridad en Bonos de Regalo Digitales, Tarjetas Prepago y Vales Offline (/bonos, /tarjetas-prepago, /vales y /gift-cards)', async ({ page }) => {
    const protectedRoutes = [
      '/bonos',
      '/tarjetas-prepago',
      '/vales',
      '/gift-cards',
    ];

    for (const route of protectedRoutes) {
      await page.goto(route);
      await expect(page, `La ruta protegida ${route} debe exigir autenticación`).toHaveURL(/\/login/);
      await expect(page.getByRole('heading', { name: /Panel de Operaciones/i })).toBeVisible();
    }
  });

  test('36. Guardas de Seguridad en Movimientos de Caja en Turno, Sangrías, Caja Menor, Corte X y Dashboard (/caja, /movimientos-caja, /sangrias, /corte-x, /pos y /dashboard)', async ({ page }) => {
    const pageErrors: string[] = [];
    const permissionErrors: string[] = [];

    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        const text = msg.text();
        if (/Missing or insufficient permissions/i.test(text)) {
          permissionErrors.push(text);
        }
      }
    });

    const protectedRoutes = [
      '/caja',
      '/movimientos-caja',
      '/sangrias',
      '/corte-x',
      '/pos',
      '/dashboard',
    ];

    for (const route of protectedRoutes) {
      await page.goto(route);
      await expect(page, `La ruta protegida ${route} debe exigir autenticación`).toHaveURL(/\/login/);
      await expect(page.getByRole('heading', { name: /Panel de Operaciones/i })).toBeVisible();
    }

    expect(pageErrors).toEqual([]);
    expect(permissionErrors).toEqual([]);
  });

  test('37. Guardas de Seguridad en Gastos Operativos Detallados, Control de Caja Menor y Conciliación P&L (/gastos, /caja, /reportes y /dashboard)', async ({ page }) => {
    const pageErrors: string[] = [];
    const permissionErrors: string[] = [];

    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        const text = msg.text();
        if (/Missing or insufficient permissions/i.test(text)) {
          permissionErrors.push(text);
        }
      }
    });

    const protectedRoutes = [
      '/gastos',
      '/caja',
      '/reportes',
      '/dashboard',
    ];

    for (const route of protectedRoutes) {
      await page.goto(route);
      await expect(page, `La ruta protegida ${route} debe exigir autenticación`).toHaveURL(/\/login/);
      await expect(page.getByRole('heading', { name: /Panel de Operaciones/i })).toBeVisible();
    }

    expect(pageErrors).toEqual([]);
    expect(permissionErrors).toEqual([]);
  });

  test('38. Guardas de Seguridad en Horarios & Pausa de Cocina (/admin-settings, /kiosco, /pos) y Storefront sin errores de disponibilidad', async ({ page }) => {
    const pageErrors: string[] = [];
    const permissionErrors: string[] = [];

    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        const text = msg.text();
        if (/Missing or insufficient permissions/i.test(text)) {
          permissionErrors.push(text);
        }
      }
    });

    const protectedRoutes = [
      '/admin-settings',
      '/kiosco',
      '/pos',
    ];

    for (const route of protectedRoutes) {
      await page.goto(route);
      await expect(page, `La ruta protegida ${route} debe exigir autenticación`).toHaveURL(/\/login/);
      await expect(page.getByRole('heading', { name: /Panel de Operaciones/i })).toBeVisible();
    }

    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible({ timeout: 25_000 });
    await expect(page.locator('body')).not.toContainText(/MercadoPago|Stripe|PayU|PayPal/i);

    expect(pageErrors).toEqual([]);
    expect(permissionErrors).toEqual([]);
  });

  test('39. Guardas de Seguridad en Base de Sencillo en Ruta, Liquidación de Domiciliarios y Conciliación con Caja (/repartidor, /domicilios, /caja) y Storefront sin errores', async ({ page }) => {
    const pageErrors: string[] = [];
    const permissionErrors: string[] = [];

    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        const text = msg.text();
        if (/Missing or insufficient permissions/i.test(text)) {
          permissionErrors.push(text);
        }
      }
    });

    const protectedRoutes = [
      '/repartidor',
      '/domicilios',
      '/caja',
    ];

    for (const route of protectedRoutes) {
      await page.goto(route);
      await expect(page, `La ruta protegida ${route} debe exigir autenticación`).toHaveURL(/\/login/);
      await expect(page.getByRole('heading', { name: /Panel de Operaciones/i })).toBeVisible();
    }

    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible({ timeout: 25_000 });
    await expect(page.locator('body')).not.toContainText(/MercadoPago|Stripe|PayU|PayPal/i);

    expect(pageErrors).toEqual([]);
    expect(permissionErrors).toEqual([]);
  });

  test('40. Guardas de Seguridad en Comandas por Estación de Cocina y Tiempos Objetivo (/cocina, /kds, /productos, /pos) y Storefront sin errores', async ({ page }) => {
    const pageErrors: string[] = [];
    const permissionErrors: string[] = [];

    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        const text = msg.text();
        if (/Missing or insufficient permissions/i.test(text)) {
          permissionErrors.push(text);
        }
      }
    });

    const protectedRoutes = [
      '/cocina',
      '/kds',
      '/productos',
      '/pos',
    ];

    for (const route of protectedRoutes) {
      await page.goto(route);
      await expect(page, `La ruta protegida ${route} debe exigir autenticación`).toHaveURL(/\/login/);
      await expect(page.getByRole('heading', { name: /Panel de Operaciones/i })).toBeVisible();
    }

    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible({ timeout: 25_000 });
    await expect(page.locator('body')).not.toContainText(/MercadoPago|Stripe|PayU|PayPal/i);

    expect(pageErrors).toEqual([]);
    expect(permissionErrors).toEqual([]);
  });

  test('41. Guardas de Seguridad en Empaques, Bolsas y Desechables por Canal (/inventario, /productos, /pos, /reportes) y Storefront sin errores', async ({ page }) => {
    const pageErrors: string[] = [];
    const permissionErrors: string[] = [];

    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        const text = msg.text();
        if (/Missing or insufficient permissions/i.test(text)) {
          permissionErrors.push(text);
        }
      }
    });

    const protectedRoutes = [
      '/inventario',
      '/productos',
      '/pos',
      '/reportes',
    ];

    for (const route of protectedRoutes) {
      await page.goto(route);
      await expect(page, `La ruta protegida ${route} debe exigir autenticación`).toHaveURL(/\/login/);
      await expect(page.getByRole('heading', { name: /Panel de Operaciones/i })).toBeVisible();
    }

    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible({ timeout: 25_000 });
    await expect(page.locator('body')).not.toContainText(/MercadoPago|Stripe|PayU|PayPal/i);

    expect(pageErrors).toEqual([]);
    expect(permissionErrors).toEqual([]);
  });

  test('42. Filtros de Dieta y Alérgenos en Storefront (/) y Menú QR (/mesa/laparada/1): objetivos táctiles ≥ 44 px, panel "Tengo alergias", aria-pressed, estado reactivo y limpieza sin errores', async ({ page }) => {
    const pageErrors: string[] = [];
    const permissionErrors: string[] = [];

    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        const text = msg.text();
        if (/Missing or insufficient permissions/i.test(text)) {
          permissionErrors.push(text);
        }
      }
    });

    await page.goto('/');

    const filtroBar = page.getByTestId('filtro-dietetico-bar');
    await expect(filtroBar).toBeVisible({ timeout: 25_000 });

    const dietaGroup = filtroBar.getByRole('group', { name: /Filtrar por dieta/i });
    const veggieBtn = dietaGroup.getByRole('button', { name: /Vegetariano/i });
    await veggieBtn.scrollIntoViewIfNeeded();
    const veggieBox = await veggieBtn.boundingBox();
    expect(veggieBox?.height).toBeGreaterThanOrEqual(44);
    await expect(veggieBtn).toHaveAttribute('aria-pressed', 'false');

    await veggieBtn.click();
    await expect(veggieBtn).toHaveAttribute('aria-pressed', 'true');

    const statusText = filtroBar.getByRole('status');
    await expect(statusText).toBeVisible();
    await expect(statusText).toHaveText(/Ningún plato cumple estos filtros\.|\d+ platos? cumplen? tus filtros\./i);

    const alergiasBtn = dietaGroup.getByRole('button', { name: /Tengo alergias/i });
    const alergiasBox = await alergiasBtn.boundingBox();
    expect(alergiasBox?.height).toBeGreaterThanOrEqual(44);
    await expect(alergiasBtn).toHaveAttribute('aria-expanded', 'false');

    await alergiasBtn.click();
    await expect(alergiasBtn).toHaveAttribute('aria-expanded', 'true');

    const alergenosGroup = filtroBar.getByRole('group', { name: /Excluir alérgenos/i });
    await expect(alergenosGroup).toBeVisible();
    await expect(filtroBar).toContainText(/Solo mostramos platos con alérgenos verificados por la cocina/i);

    const sinGlutenAlergenoBtn = alergenosGroup.getByRole('button', { name: 'Sin Gluten', exact: true });
    const sinGlutenBox = await sinGlutenAlergenoBtn.boundingBox();
    expect(sinGlutenBox?.height).toBeGreaterThanOrEqual(44);
    await sinGlutenAlergenoBtn.click();
    await expect(sinGlutenAlergenoBtn).toHaveAttribute('aria-pressed', 'true');
    await expect(alergiasBtn).toContainText('1');

    const limpiarBtn = filtroBar.getByRole('button', { name: /Quitar todos los filtros de dieta y alergias/i });
    await limpiarBtn.click();
    await expect(veggieBtn).toHaveAttribute('aria-pressed', 'false');
    await expect(sinGlutenAlergenoBtn).toHaveAttribute('aria-pressed', 'false');
    await expect(limpiarBtn).not.toBeVisible();

    await page.goto('/mesa/laparada/1');
    await expect(page.getByRole('heading', { name: /Mesa 1/i })).toBeVisible({ timeout: 25_000 });

    const mesaFiltro = page.getByTestId('filtro-dietetico-bar');
    await expect(mesaFiltro).toBeVisible();

    const mesaDietaGroup = mesaFiltro.getByRole('group', { name: /Filtrar por dieta/i });
    const mesaSinGlutenBtn = mesaDietaGroup.getByRole('button', { name: /Sin gluten/i });
    await mesaSinGlutenBtn.click();
    await expect(mesaSinGlutenBtn).toHaveAttribute('aria-pressed', 'true');
    await expect(mesaFiltro.getByRole('status')).toBeVisible();

    await mesaFiltro.getByRole('button', { name: /Quitar todos los filtros de dieta y alergias/i }).click();
    await expect(mesaSinGlutenBtn).toHaveAttribute('aria-pressed', 'false');

    expect(pageErrors).toEqual([]);
    expect(permissionErrors).toEqual([]);
  });

  test('43. Guardas de Seguridad en Módulo de Alérgenos, Restricciones Alimentarias y Comandas (/productos, /pos, /mesas, /cocina, /kiosco) y Storefront 100% offline sin errores', async ({ page }) => {
    const pageErrors: string[] = [];
    const permissionErrors: string[] = [];

    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        const text = msg.text();
        if (/Missing or insufficient permissions/i.test(text)) {
          permissionErrors.push(text);
        }
      }
    });

    const protectedRoutes = [
      '/productos',
      '/pos',
      '/mesas',
      '/cocina',
      '/kiosco',
    ];

    for (const route of protectedRoutes) {
      await page.goto(route);
      await expect(page, `La ruta protegida ${route} debe exigir autenticación`).toHaveURL(/\/login/);
      await expect(page.getByRole('heading', { name: /Panel de Operaciones/i })).toBeVisible();
    }

    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible({ timeout: 25_000 });
    await expect(page.locator('body')).not.toContainText(/MercadoPago|Stripe|PayU|PayPal/i);

    expect(pageErrors).toEqual([]);
    expect(permissionErrors).toEqual([]);
  });

  test('44. Guardas de Seguridad en Control de Lotes PEPS/FIFO, Semáforo Sanitario y Alertas (/lotes, /vencimientos, /peps, /inventario?tab=lotes, /notificaciones, /alertas, /admin) y Storefront 100% offline sin errores', async ({ page }) => {
    const pageErrors: string[] = [];
    const permissionErrors: string[] = [];

    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        const text = msg.text();
        if (/Missing or insufficient permissions/i.test(text)) {
          permissionErrors.push(text);
        }
      }
    });

    const protectedRoutes = [
      '/lotes',
      '/vencimientos',
      '/peps',
      '/inventario?tab=lotes',
      '/notificaciones',
      '/alertas',
      '/admin',
    ];

    for (const route of protectedRoutes) {
      await page.goto(route);
      await expect(page, `La ruta protegida ${route} debe exigir autenticación`).toHaveURL(/\/login/);
      await expect(page.getByRole('heading', { name: /Panel de Operaciones/i })).toBeVisible();
    }

    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible({ timeout: 25_000 });
    await expect(page.locator('body')).not.toContainText(/MercadoPago|Stripe|PayU|PayPal/i);

    expect(pageErrors).toEqual([]);
    expect(permissionErrors).toEqual([]);
  });

  test('45. Verificación en Vivo de Reglas Firestore en /lotes_inventario (laparada-26): bloqueo de lectura y escritura no autenticada', async ({ request }) => {
    const endpoint = 'https://firestore.googleapis.com/v1/projects/laparada-26/databases/(default)/documents/lotes_inventario';

    const readRes = await request.get(endpoint);
    expect(readRes.status()).toBe(403);

    const writeRes = await request.post(endpoint, {
      data: {
        fields: {
          negocioId: { stringValue: 'laparada' },
          insumoId: { stringValue: 'insumo-qa-test' },
          insumoNombre: { stringValue: 'Insumo QA Test' },
          codigoLote: { stringValue: 'LOT-QA-01' },
          cantidadInicial: { doubleValue: 10 },
          cantidadDisponible: { doubleValue: 10 },
          cantidadConsumida: { doubleValue: 0 },
          costoUnitario: { integerValue: '1000' },
          estado: { stringValue: 'activo' },
        },
      },
    });
    expect(writeRes.status()).toBe(403);
  });

  test('46. Guardas de Seguridad en Módulo de Bitácora Sanitaria BPM, Cadena de Frío, Aceite y Checklists (/bpm, /sanidad, /temperaturas, /checklists, /cocina, /kds, /admin) y Storefront 100% offline sin errores', async ({ page }) => {
    const pageErrors: string[] = [];
    const permissionErrors: string[] = [];

    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        const text = msg.text();
        if (/Missing or insufficient permissions/i.test(text)) {
          permissionErrors.push(text);
        }
      }
    });

    const protectedRoutes = [
      '/bpm',
      '/sanidad',
      '/temperaturas',
      '/checklists',
      '/cocina',
      '/kds',
      '/admin',
    ];

    for (const route of protectedRoutes) {
      await page.goto(route);
      await expect(page, `La ruta protegida ${route} debe exigir autenticación`).toHaveURL(/\/login/);
      await expect(page.getByRole('heading', { name: /Panel de Operaciones/i })).toBeVisible();
    }

    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible({ timeout: 25_000 });
    await expect(page.locator('body')).not.toContainText(/MercadoPago|Stripe|PayU|PayPal/i);

    expect(pageErrors).toEqual([]);
    expect(permissionErrors).toEqual([]);
  });

  test('47. Verificación en Vivo de Reglas Firestore de Bitácora Sanitaria BPM (laparada-26): bloqueo de lectura y escritura no autenticada en las 4 colecciones BPM', async ({ request }) => {
    const base = 'https://firestore.googleapis.com/v1/projects/laparada-26/databases/(default)/documents';

    const configReadRes = await request.get(`${base}/configuraciones_bpm/laparada`);
    expect(configReadRes.status()).toBe(403);

    const configWriteRes = await request.patch(`${base}/configuraciones_bpm/laparada`, {
      data: {
        fields: {
          negocioId: { stringValue: 'laparada' },
        },
      },
    });
    expect(configWriteRes.status()).toBe(403);

    const tempReadRes = await request.get(`${base}/registros_temperatura_bpm`);
    expect(tempReadRes.status()).toBe(403);

    const tempWriteRes = await request.post(`${base}/registros_temperatura_bpm`, {
      data: {
        fields: {
          negocioId: { stringValue: 'laparada' },
          equipoId: { stringValue: 'eq-qa-1' },
          equipoNombre: { stringValue: 'Nevera QA' },
          tipoEquipo: { stringValue: 'nevera_refrigeracion' },
          temperaturaC: { doubleValue: 3.5 },
          estadoConformidad: { stringValue: 'conforme' },
          franja: { stringValue: 'apertura' },
          fechaIso: { stringValue: '2026-11-24' },
          responsableNombre: { stringValue: 'QA Bot' },
        },
      },
    });
    expect(tempWriteRes.status()).toBe(403);

    const aceiteReadRes = await request.get(`${base}/registros_aceite_bpm`);
    expect(aceiteReadRes.status()).toBe(403);

    const aceiteWriteRes = await request.post(`${base}/registros_aceite_bpm`, {
      data: {
        fields: {
          negocioId: { stringValue: 'laparada' },
          freidoraId: { stringValue: 'fr-qa-1' },
          freidoraNombre: { stringValue: 'Freidora QA' },
          tipoEvento: { stringValue: 'inspeccion_calidad' },
          colorAceite: { stringValue: 'claro_optimo' },
          estadoAceite: { stringValue: 'optimo' },
          fechaIso: { stringValue: '2026-11-24' },
          responsableNombre: { stringValue: 'QA Bot' },
        },
      },
    });
    expect(aceiteWriteRes.status()).toBe(403);

    const checklistReadRes = await request.get(`${base}/checklists_bpm`);
    expect(checklistReadRes.status()).toBe(403);

    const checklistWriteRes = await request.post(`${base}/checklists_bpm`, {
      data: {
        fields: {
          negocioId: { stringValue: 'laparada' },
          tipo: { stringValue: 'apertura' },
          estado: { stringValue: 'en_progreso' },
          fechaIso: { stringValue: '2026-11-24' },
          porcentajeCumplimiento: { integerValue: '100' },
          totalItems: { integerValue: '1' },
          responsableNombre: { stringValue: 'QA Bot' },
        },
      },
    });
    expect(checklistWriteRes.status()).toBe(403);
  });

  test('48. Guardas de Seguridad en Módulo de Mantenimiento Preventivo, Hoja de Vida, Extintores/Gas y Fallas KDS (/mantenimiento, /equipos, /activos, /extintores, /cocina, /kds, /admin) y Storefront 100% offline sin errores', async ({ page }) => {
    const pageErrors: string[] = [];
    const permissionErrors: string[] = [];

    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        const text = msg.text();
        if (/Missing or insufficient permissions/i.test(text)) {
          permissionErrors.push(text);
        }
      }
    });

    const protectedRoutes = [
      '/mantenimiento',
      '/equipos',
      '/activos',
      '/extintores',
      '/cocina',
      '/kds',
      '/admin',
    ];

    for (const route of protectedRoutes) {
      await page.goto(route);
      await expect(page, `La ruta protegida ${route} debe exigir autenticación`).toHaveURL(/\/login/);
      await expect(page.getByRole('heading', { name: /Panel de Operaciones/i })).toBeVisible();
    }

    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible({ timeout: 25_000 });
    await expect(page.locator('body')).not.toContainText(/MercadoPago|Stripe|PayU|PayPal/i);

    expect(pageErrors).toEqual([]);
    expect(permissionErrors).toEqual([]);
  });

  test('49. Verificación en Vivo de Reglas Firestore de Mantenimiento Preventivo (laparada-26): bloqueo de lectura y escritura no autenticada en las 3 colecciones', async ({ request }) => {
    const base = 'https://firestore.googleapis.com/v1/projects/laparada-26/databases/(default)/documents';

    const equiposReadRes = await request.get(`${base}/equipos_mantenimiento`);
    expect(equiposReadRes.status()).toBe(403);

    const equiposWriteRes = await request.post(`${base}/equipos_mantenimiento`, {
      data: {
        fields: {
          negocioId: { stringValue: 'laparada' },
          codigoActivo: { stringValue: 'EQ-QA-01' },
          nombre: { stringValue: 'Freidora QA' },
          categoria: { stringValue: 'coccion' },
          ubicacion: { stringValue: 'Cocina Principal' },
          estadoOperativo: { stringValue: 'operativo' },
          frecuenciaPreventivoDias: { integerValue: '30' },
        },
      },
    });
    expect(equiposWriteRes.status()).toBe(403);

    const ordenesReadRes = await request.get(`${base}/ordenes_mantenimiento`);
    expect(ordenesReadRes.status()).toBe(403);

    const ordenesWriteRes = await request.post(`${base}/ordenes_mantenimiento`, {
      data: {
        fields: {
          negocioId: { stringValue: 'laparada' },
          equipoId: { stringValue: 'eq-qa-01' },
          equipoNombre: { stringValue: 'Freidora QA' },
          tipo: { stringValue: 'preventivo' },
          descripcion: { stringValue: 'Mantenimiento QA preventivo' },
          fechaIso: { stringValue: '2026-11-24' },
          costo: { integerValue: '0' },
          metodoPago: { stringValue: 'sin_costo' },
          origenFondo: { stringValue: 'sin_costo' },
          responsableNombre: { stringValue: 'QA Bot' },
        },
      },
    });
    expect(ordenesWriteRes.status()).toBe(403);

    const fallasReadRes = await request.get(`${base}/reportes_falla_equipos`);
    expect(fallasReadRes.status()).toBe(403);

    const fallasWriteRes = await request.post(`${base}/reportes_falla_equipos`, {
      data: {
        fields: {
          negocioId: { stringValue: 'laparada' },
          equipoNombre: { stringValue: 'Freidora QA' },
          severidad: { stringValue: 'media' },
          descripcion: { stringValue: 'Falla de prueba QA' },
          estado: { stringValue: 'abierta' },
          origenReporte: { stringValue: 'cocina_kds' },
          fechaIso: { stringValue: '2026-11-24' },
          reportadoPor: { stringValue: 'QA Bot' },
        },
      },
    });
    expect(fallasWriteRes.status()).toBe(403);
  });

  test('50. Guardas de Seguridad en Módulo de Gestión de Reclamos, PQRS y Garantías (/reclamos, /pqrs, /garantias, /incidentes, /domicilios, /bonos, /caja, /admin) y Storefront 100% offline sin errores', async ({ page }) => {
    const pageErrors: string[] = [];
    const permissionErrors: string[] = [];

    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        const text = msg.text();
        if (/Missing or insufficient permissions/i.test(text)) {
          permissionErrors.push(text);
        }
      }
    });

    const protectedRoutes = [
      '/reclamos',
      '/pqrs',
      '/garantias',
      '/incidentes',
      '/domicilios',
      '/bonos',
      '/caja',
      '/admin',
    ];

    for (const route of protectedRoutes) {
      await page.goto(route);
      await expect(page, `La ruta protegida ${route} debe exigir autenticación`).toHaveURL(/\/login/);
      await expect(page.getByRole('heading', { name: /Panel de Operaciones/i })).toBeVisible();
    }

    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible({ timeout: 25_000 });
    await expect(page.locator('body')).not.toContainText(/MercadoPago|Stripe|PayU|PayPal/i);

    expect(pageErrors).toEqual([]);
    expect(permissionErrors).toEqual([]);
  });

  test('51. Verificación en Vivo de Reglas Firestore de Reclamos y PQRS en /reclamos_pqrs (laparada-26): bloqueo de lectura, escritura y actualización no autenticada', async ({ request }) => {
    const endpoint = 'https://firestore.googleapis.com/v1/projects/laparada-26/databases/(default)/documents/reclamos_pqrs';

    const readRes = await request.get(endpoint);
    expect(readRes.status()).toBe(403);

    const writeRes = await request.post(endpoint, {
      data: {
        fields: {
          negocioId: { stringValue: 'laparada' },
          codigoRadicado: { stringValue: 'PQR-20261125-999' },
          tipo: { stringValue: 'reclamo' },
          canal: { stringValue: 'domicilio' },
          causaRaiz: { stringValue: 'producto_faltante' },
          prioridad: { stringValue: 'alta' },
          estado: { stringValue: 'abierto' },
          slaObjetivoMin: { integerValue: '30' },
          clienteNombre: { stringValue: 'QA Bot' },
          descripcion: { stringValue: 'Prueba de reglas no autenticada' },
          fechaIso: { stringValue: '2026-11-25' },
          registradoPor: { stringValue: 'QA Bot' },
        },
      },
    });
    expect(writeRes.status()).toBe(403);

    const patchRes = await request.patch(`${endpoint}/reclamo-qa-bloqueo`, {
      data: {
        fields: {
          estado: { stringValue: 'resuelto' },
        },
      },
    });
    expect(patchRes.status()).toBe(403);
  });

  test('52. Guardas de Seguridad en Módulo de Comparador de Precios entre Proveedores, Histórico de Costos e Índice de Inflación de Bodega (/comparador-precios, /inflacion-bodega, /precios-proveedores, /proveedores, /proveedores?tab=comparador, /inventario, /ingenieria-menu, /admin) y Storefront 100% offline sin errores', async ({ page }) => {
    const pageErrors: string[] = [];
    const permissionErrors: string[] = [];

    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        const text = msg.text();
        if (/Missing or insufficient permissions/i.test(text)) {
          permissionErrors.push(text);
        }
      }
    });

    const protectedRoutes = [
      '/comparador-precios',
      '/inflacion-bodega',
      '/precios-proveedores',
      '/proveedores',
      '/proveedores?tab=comparador',
      '/inventario',
      '/ingenieria-menu',
      '/admin',
    ];

    for (const route of protectedRoutes) {
      await page.goto(route);
      await expect(page, `La ruta protegida ${route} debe exigir autenticación`).toHaveURL(/\/login/);
      await expect(page.getByRole('heading', { name: /Panel de Operaciones/i })).toBeVisible();
    }

    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible({ timeout: 25_000 });
    await expect(page.locator('body')).not.toContainText(/MercadoPago|Stripe|PayU|PayPal/i);

    expect(pageErrors).toEqual([]);
    expect(permissionErrors).toEqual([]);
  });

  test('53. Verificación en Vivo de Reglas Firestore de Comparador de Precios en /historial_precios_insumos (laparada-26): bloqueo de lectura, escritura, actualización y eliminación no autenticada', async ({ request }) => {
    const endpoint = 'https://firestore.googleapis.com/v1/projects/laparada-26/databases/(default)/documents/historial_precios_insumos';

    const readRes = await request.get(endpoint);
    expect(readRes.status()).toBe(403);

    const writeRes = await request.post(endpoint, {
      data: {
        fields: {
          negocioId: { stringValue: 'laparada' },
          insumoId: { stringValue: 'insumo-qa-01' },
          insumoNombre: { stringValue: 'Queso Mozzarella QA' },
          unidad: { stringValue: 'kg' },
          proveedorNombre: { stringValue: 'Proveedor QA' },
          costoUnitarioCOP: { integerValue: '24500' },
          origen: { stringValue: 'cotizacion_manual' },
          fechaIso: { stringValue: '2026-11-27' },
          registradoPor: { stringValue: 'QA Bot' },
        },
      },
    });
    expect(writeRes.status()).toBe(403);

    const patchRes = await request.patch(`${endpoint}/precio-qa-bloqueo`, {
      data: {
        fields: {
          costoUnitarioCOP: { integerValue: '20000' },
        },
      },
    });
    expect(patchRes.status()).toBe(403);

    const deleteRes = await request.delete(`${endpoint}/precio-qa-bloqueo`);
    expect(deleteRes.status()).toBe(403);
  });

  test('54. Guardas de Seguridad en Módulo de Control "86" en Vivo y Especiales del Día (/control-86, /especiales, /productos, /cocina, /kds, /pos, /kiosco, /admin) + Storefront y Menú QR 100% offline sin errores', async ({ page }) => {
    const pageErrors: string[] = [];
    const permissionErrors: string[] = [];

    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        const text = msg.text();
        if (/Missing or insufficient permissions/i.test(text)) {
          permissionErrors.push(text);
        }
      }
    });

    const protectedRoutes = [
      '/control-86',
      '/especiales',
      '/productos',
      '/cocina',
      '/kds',
      '/pos',
      '/kiosco',
      '/admin',
    ];

    for (const route of protectedRoutes) {
      await page.goto(route);
      await expect(page, `La ruta protegida ${route} debe exigir autenticación`).toHaveURL(/\/login/);
      await expect(page.getByRole('heading', { name: /Panel de Operaciones/i })).toBeVisible();
    }

    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible({ timeout: 25_000 });
    await expect(page.locator('body')).not.toContainText(/MercadoPago|Stripe|PayU|PayPal/i);

    await page.goto('/mesa/laparada/1');
    await expect(page.getByRole('heading', { name: /Mesa 1/i })).toBeVisible({ timeout: 25_000 });
    await expect(page.locator('body')).not.toContainText(/MercadoPago|Stripe|PayU|PayPal/i);

    expect(pageErrors).toEqual([]);
    expect(permissionErrors).toEqual([]);
  });

  test('55. Verificación en Vivo de Reglas Firestore de Control "86" en /productos y /combos (laparada-26) y endpoint crearPedidoPublico', async ({ request }) => {
    const base = 'https://firestore.googleapis.com/v1/projects/laparada-26/databases/(default)/documents';

    const prodReadRes = await request.get(`${base}/productos?pageSize=1`);
    expect(prodReadRes.status()).toBe(200);

    const comboReadRes = await request.get(`${base}/combos?pageSize=1`);
    expect(comboReadRes.status()).toBe(200);

    const prodCreateRes = await request.post(`${base}/productos`, {
      data: {
        fields: {
          negocioId: { stringValue: 'laparada' },
          nombre: { stringValue: 'Producto QA Control 86' },
          precio: { integerValue: '15000' },
          disponible: { booleanValue: true },
        },
      },
    });
    expect(prodCreateRes.status()).toBe(403);

    const prodPatchRes = await request.patch(`${base}/productos/producto-qa-control86`, {
      data: {
        fields: {
          disponible: { booleanValue: false },
          control86: {
            mapValue: {
              fields: {
                agotado86: { booleanValue: true },
                contadorActivo: { booleanValue: false },
              },
            },
          },
        },
      },
    });
    expect(prodPatchRes.status()).toBe(403);

    const prodDeleteRes = await request.delete(`${base}/productos/producto-qa-control86`);
    expect(prodDeleteRes.status()).toBe(403);

    const comboCreateRes = await request.post(`${base}/combos`, {
      data: {
        fields: {
          negocioId: { stringValue: 'laparada' },
          nombre: { stringValue: 'Combo QA Control 86' },
          precioEspecial: { integerValue: '35000' },
          disponible: { booleanValue: true },
        },
      },
    });
    expect(comboCreateRes.status()).toBe(403);

    const comboPatchRes = await request.patch(`${base}/combos/combo-qa-control86`, {
      data: {
        fields: {
          disponible: { booleanValue: false },
          control86: {
            mapValue: {
              fields: {
                agotado86: { booleanValue: true },
                contadorActivo: { booleanValue: false },
              },
            },
          },
        },
      },
    });
    expect(comboPatchRes.status()).toBe(403);

    const comboDeleteRes = await request.delete(`${base}/combos/combo-qa-control86`);
    expect(comboDeleteRes.status()).toBe(403);

    const publicOrderRes = await request.post(
      'https://us-central1-laparada-26.cloudfunctions.net/crearPedidoPublico',
      {
        data: { data: {} },
      }
    );
    expect([400, 401, 403]).toContain(publicOrderRes.status());
  });

  test('56. Guardas de Seguridad en Módulo de Analítica de Tiempos de Servicio, Mapa de Calor de Horas Pico y Rendimiento KDS (/tiempos-servicio, /horas-pico, /rendimiento-cocina, /reportes, /cocina, /kds, /admin) + Storefront y Menú QR 100% offline sin errores', async ({ page }) => {
    const pageErrors: string[] = [];
    const permissionErrors: string[] = [];

    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        const text = msg.text();
        if (/Missing or insufficient permissions/i.test(text)) {
          permissionErrors.push(text);
        }
      }
    });

    const protectedRoutes = [
      '/tiempos-servicio',
      '/horas-pico',
      '/rendimiento-cocina',
      '/reportes',
      '/cocina',
      '/kds',
      '/admin',
    ];

    for (const route of protectedRoutes) {
      await page.goto(route);
      await expect(page, `La ruta protegida ${route} debe exigir autenticación`).toHaveURL(/\/login/);
      await expect(page.getByRole('heading', { name: /Panel de Operaciones/i })).toBeVisible();
    }

    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible({ timeout: 25_000 });
    await expect(page.locator('body')).not.toContainText(/MercadoPago|Stripe|PayU|PayPal/i);

    await page.goto('/mesa/laparada/1');
    await expect(page.getByRole('heading', { name: /Mesa 1/i })).toBeVisible({ timeout: 25_000 });
    await expect(page.locator('body')).not.toContainText(/MercadoPago|Stripe|PayU|PayPal/i);

    expect(pageErrors).toEqual([]);
    expect(permissionErrors).toEqual([]);
  });

  test('57. Verificación en Vivo de Reglas Firestore de Tiempos de Servicio KDS en /domicilios y /ventas (laparada-26) + Disponibilidad Cloudflare Pages y Respaldo Firebase Hosting', async ({ request }) => {
    const base = 'https://firestore.googleapis.com/v1/projects/laparada-26/databases/(default)/documents';

    const domReadRes = await request.get(`${base}/domicilios?pageSize=1`);
    expect(domReadRes.status()).toBe(403);

    const domPatchRes = await request.patch(`${base}/domicilios/domicilio-qa-tiempos`, {
      data: {
        fields: {
          enPreparacionEn: { timestampValue: '2026-11-29T05:00:00Z' },
          listoCocinaEn: { timestampValue: '2026-11-29T05:10:00Z' },
        },
      },
    });
    expect(domPatchRes.status()).toBe(403);

    const domDeleteRes = await request.delete(`${base}/domicilios/domicilio-qa-tiempos`);
    expect(domDeleteRes.status()).toBe(403);

    const ventasReadRes = await request.get(`${base}/ventas?pageSize=1`);
    expect(ventasReadRes.status()).toBe(403);

    const cfRes = await request.get('https://laparada.pages.dev');
    expect(cfRes.status()).toBe(200);
    expect(await cfRes.text()).toContain('id="root"');

    const fbRes = await request.get('https://laparada-26.web.app');
    expect(fbRes.status()).toBe(200);
    expect(await fbRes.text()).toContain('id="root"');
  });

  test('58. Guardas de Seguridad en Módulo de Pronóstico de Demanda Semanal, Planificación de Producción Diaria y Lista de Mercado (/pronostico, /planificacion, /lista-mercado, /inventario, /inventario?tab=pronostico, /proveedores, /proveedores?tab=pronostico, /reportes, /admin) + Storefront y Menú QR 100% offline sin errores', async ({ page }) => {
    const pageErrors: string[] = [];
    const permissionErrors: string[] = [];

    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        const text = msg.text();
        if (/Missing or insufficient permissions/i.test(text)) {
          permissionErrors.push(text);
        }
      }
    });

    const protectedRoutes = [
      '/pronostico',
      '/planificacion',
      '/lista-mercado',
      '/inventario',
      '/inventario?tab=pronostico',
      '/proveedores',
      '/proveedores?tab=pronostico',
      '/reportes',
      '/admin',
    ];

    for (const route of protectedRoutes) {
      await page.goto(route);
      await expect(page, `La ruta protegida ${route} debe exigir autenticación`).toHaveURL(/\/login/);
      await expect(page.getByRole('heading', { name: /Panel de Operaciones/i })).toBeVisible();
    }

    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible({ timeout: 25_000 });
    await expect(page.locator('body')).not.toContainText(/MercadoPago|Stripe|PayU|PayPal/i);

    await page.goto('/mesa/laparada/1');
    await expect(page.getByRole('heading', { name: /Mesa 1/i })).toBeVisible({ timeout: 25_000 });
    await expect(page.locator('body')).not.toContainText(/MercadoPago|Stripe|PayU|PayPal/i);

    expect(pageErrors).toEqual([]);
    expect(permissionErrors).toEqual([]);
  });

  test('59. Verificación en Vivo de Reglas Firestore de Pronóstico de Demanda y Compras en /ventas, /inventario, /proveedores y /ordenes_compra (laparada-26) + Disponibilidad Cloudflare Pages y Respaldo Firebase Hosting', async ({ request }) => {
    const base = 'https://firestore.googleapis.com/v1/projects/laparada-26/databases/(default)/documents';

    const ventasReadRes = await request.get(`${base}/ventas?pageSize=1`);
    expect(ventasReadRes.status()).toBe(403);

    const invReadRes = await request.get(`${base}/inventario?pageSize=1`);
    expect(invReadRes.status()).toBe(403);

    const provReadRes = await request.get(`${base}/proveedores?pageSize=1`);
    expect(provReadRes.status()).toBe(403);

    const ocReadRes = await request.get(`${base}/ordenes_compra?pageSize=1`);
    expect(ocReadRes.status()).toBe(403);

    const ocWriteRes = await request.post(`${base}/ordenes_compra`, {
      data: {
        fields: {
          negocioId: { stringValue: 'laparada' },
          proveedorNombre: { stringValue: 'Proveedor QA' },
          estado: { stringValue: 'borrador' },
          totalEstimado: { integerValue: '15000' },
        },
      },
    });
    expect(ocWriteRes.status()).toBe(403);

    const cfRes = await request.get('https://laparada.pages.dev');
    expect(cfRes.status()).toBe(200);
    expect(await cfRes.text()).toContain('id="root"');

    const fbRes = await request.get('https://laparada-26.web.app');
    expect(fbRes.status()).toBe(200);
    expect(await fbRes.text()).toContain('id="root"');
  });

  test('60. Tablero Digital de Menú para TV en Vivo (/tv/laparada, /tv/laparada?orientacion=vertical, /pantalla-menu y slug inexistente): render 16:9 y 9:16, QR de autopedido offline, cero pasarelas en línea y cero errores de consola/permisos', async ({ page }) => {
    const pageErrors: string[] = [];
    const permissionErrors: string[] = [];

    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        const text = msg.text();
        if (/Missing or insufficient permissions/i.test(text)) {
          permissionErrors.push(text);
        }
      }
    });

    await page.goto('/tv/laparada');
    const board = page.getByTestId('tablero-menu-board');
    await expect(board).toBeVisible({ timeout: 25_000 });
    await expect(board).toHaveAttribute('data-orientacion', 'horizontal_16_9');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.getByTestId('tablero-tv-item').first()).toBeVisible({ timeout: 25_000 });

    const qrAside = page.locator('aside[aria-label="Código QR de autopedido"]');
    await expect(qrAside).toBeVisible();
    await expect(qrAside).toContainText(/Pago offline/i);
    await expect(page.locator('body')).not.toContainText(/MercadoPago|Stripe|PayU|PayPal/i);

    const toggleOrientacionBtn = page.getByRole('button', {
      name: /Cambiar a formato Vertical 9:16/i,
    });
    await expect(toggleOrientacionBtn).toBeVisible();
    const btnBox = await toggleOrientacionBtn.boundingBox();
    expect(btnBox?.height).toBeGreaterThanOrEqual(44);
    await toggleOrientacionBtn.click();
    await expect(board).toHaveAttribute('data-orientacion', 'vertical_9_16');

    await page.goto('/tv/laparada?orientacion=vertical');
    const boardVertical = page.getByTestId('tablero-menu-board');
    await expect(boardVertical).toBeVisible({ timeout: 25_000 });
    await expect(boardVertical).toHaveAttribute('data-orientacion', 'vertical_9_16');

    await page.goto('/pantalla-menu');
    await expect(page.getByTestId('tablero-menu-board')).toBeVisible({ timeout: 25_000 });

    expect(pageErrors).toEqual([]);
    expect(permissionErrors).toEqual([]);

    await page.goto('/tv/negocio-inexistente-qa-96');
    await expect(page.getByText(/Tablero TV no disponible/i)).toBeVisible({ timeout: 25_000 });
    await expect(page.getByRole('link', { name: /Volver a La Parada/i })).toBeVisible();

    expect(pageErrors).toEqual([]);
  });

  test('61. Guardas de Seguridad en Panel de Personalización del Tablero TV (/tablero-tv, /menu-tv, /productos, /control-86, /admin) + Storefront y Menú QR 100% offline sin errores', async ({ page }) => {
    const pageErrors: string[] = [];
    const permissionErrors: string[] = [];

    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        const text = msg.text();
        if (/Missing or insufficient permissions/i.test(text)) {
          permissionErrors.push(text);
        }
      }
    });

    const protectedRoutes = [
      '/tablero-tv',
      '/menu-tv',
      '/productos',
      '/control-86',
      '/admin',
    ];

    for (const route of protectedRoutes) {
      await page.goto(route);
      await expect(page, `La ruta protegida ${route} debe exigir autenticación`).toHaveURL(/\/login/);
      await expect(page.getByRole('heading', { name: /Panel de Operaciones/i })).toBeVisible();
    }

    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible({ timeout: 25_000 });
    await expect(page.locator('body')).not.toContainText(/MercadoPago|Stripe|PayU|PayPal/i);

    await page.goto('/mesa/laparada/1');
    await expect(page.getByRole('heading', { name: /Mesa 1/i })).toBeVisible({ timeout: 25_000 });
    await expect(page.locator('body')).not.toContainText(/MercadoPago|Stripe|PayU|PayPal/i);

    expect(pageErrors).toEqual([]);
    expect(permissionErrors).toEqual([]);
  });

  test('62. Verificación en Vivo de Reglas Firestore de /configuraciones_tablero_tv (laparada-26) + Disponibilidad Cloudflare Pages y Respaldo Firebase Hosting', async ({ request }) => {
    const base = 'https://firestore.googleapis.com/v1/projects/laparada-26/databases/(default)/documents';

    const readActiveRes = await request.get(`${base}/configuraciones_tablero_tv/laparada`);
    expect([200, 404]).toContain(readActiveRes.status());

    const listRes = await request.get(`${base}/configuraciones_tablero_tv?pageSize=1`);
    expect(listRes.status()).toBe(403);

    const readMissingRes = await request.get(`${base}/configuraciones_tablero_tv/negocio-inexistente-qa-96`);
    expect(readMissingRes.status()).toBe(403);

    const createRes = await request.post(`${base}/configuraciones_tablero_tv`, {
      data: {
        fields: {
          negocioId: { stringValue: 'laparada' },
          activo: { booleanValue: true },
          orientacion: { stringValue: 'horizontal_16_9' },
        },
      },
    });
    expect(createRes.status()).toBe(403);

    const patchRes = await request.patch(`${base}/configuraciones_tablero_tv/laparada`, {
      data: {
        fields: {
          negocioId: { stringValue: 'laparada' },
          activo: { booleanValue: false },
          orientacion: { stringValue: 'vertical_9_16' },
        },
      },
    });
    expect(patchRes.status()).toBe(403);

    const deleteRes = await request.delete(`${base}/configuraciones_tablero_tv/laparada`);
    expect(deleteRes.status()).toBe(403);

    const cfRes = await request.get('https://laparada.pages.dev');
    expect(cfRes.status()).toBe(200);
    expect(await cfRes.text()).toContain('id="root"');

    const cfTvRes = await request.get('https://laparada.pages.dev/tv/laparada');
    expect(cfTvRes.status()).toBe(200);
    expect(await cfTvRes.text()).toContain('id="root"');

    const fbRes = await request.get('https://laparada-26.web.app');
    expect(fbRes.status()).toBe(200);
    expect(await fbRes.text()).toContain('id="root"');
  });

  test('63. Guardas de Seguridad en Módulo de Tiqueteras Digitales y Planes de Almuerzos (/tiqueteras, /planes-almuerzo, /almuerzos-prepagados, /comidas-prepagadas, /clientes, /pos, /mesas, /domicilios, /admin) + Storefront y Menú QR 100% offline sin errores', async ({ page }) => {
    const pageErrors: string[] = [];
    const permissionErrors: string[] = [];

    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        const text = msg.text();
        if (/Missing or insufficient permissions/i.test(text)) {
          permissionErrors.push(text);
        }
      }
    });

    const protectedRoutes = [
      '/tiqueteras',
      '/planes-almuerzo',
      '/almuerzos-prepagados',
      '/comidas-prepagadas',
      '/clientes',
      '/pos',
      '/mesas',
      '/domicilios',
      '/admin',
    ];

    for (const route of protectedRoutes) {
      await page.goto(route);
      await expect(page, `La ruta protegida ${route} debe exigir autenticación`).toHaveURL(/\/login/);
      await expect(page.getByRole('heading', { name: /Panel de Operaciones/i })).toBeVisible();
    }

    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible({ timeout: 25_000 });
    await expect(page.locator('body')).not.toContainText(/MercadoPago|Stripe|PayU|PayPal/i);

    await page.goto('/mesa/laparada/1');
    await expect(page.getByRole('heading', { name: /Mesa 1/i })).toBeVisible({ timeout: 25_000 });
    await expect(page.locator('body')).not.toContainText(/MercadoPago|Stripe|PayU|PayPal/i);

    expect(pageErrors).toEqual([]);
    expect(permissionErrors).toEqual([]);
  });

  test('64. Verificación en Vivo de Reglas Firestore de /tiqueteras_comidas y /movimientos_tiqueteras (laparada-26) + Disponibilidad Cloudflare Pages y Respaldo Firebase Hosting', async ({ request }) => {
    const base = 'https://firestore.googleapis.com/v1/projects/laparada-26/databases/(default)/documents';

    const tiqReadRes = await request.get(`${base}/tiqueteras_comidas?pageSize=1`);
    expect(tiqReadRes.status()).toBe(403);

    const tiqCreateRes = await request.post(`${base}/tiqueteras_comidas`, {
      data: {
        fields: {
          negocioId: { stringValue: 'laparada' },
          codigo: { stringValue: 'TIQ-QA98' },
          titularNombre: { stringValue: 'Cliente QA' },
          nombrePlan: { stringValue: 'Plan 10 Almuerzos' },
          modalidad: { stringValue: 'semanal' },
          creditosTotales: { integerValue: '10' },
          creditosDisponibles: { integerValue: '10' },
          creditosConsumidos: { integerValue: '0' },
          precioPlanCOP: { integerValue: '150000' },
          metodoPagoEmision: { stringValue: 'efectivo' },
          estado: { stringValue: 'activa' },
        },
      },
    });
    expect(tiqCreateRes.status()).toBe(403);

    const tiqPatchRes = await request.patch(`${base}/tiqueteras_comidas/tiq-qa-98`, {
      data: {
        fields: {
          creditosDisponibles: { integerValue: '99' },
        },
      },
    });
    expect(tiqPatchRes.status()).toBe(403);

    const tiqDeleteRes = await request.delete(`${base}/tiqueteras_comidas/tiq-qa-98`);
    expect(tiqDeleteRes.status()).toBe(403);

    const movReadRes = await request.get(`${base}/movimientos_tiqueteras?pageSize=1`);
    expect(movReadRes.status()).toBe(403);

    const movCreateRes = await request.post(`${base}/movimientos_tiqueteras`, {
      data: {
        fields: {
          negocioId: { stringValue: 'laparada' },
          tiqueteraId: { stringValue: 'tiq-qa-98' },
          tiqueteraCodigo: { stringValue: 'TIQ-QA98' },
          titularNombre: { stringValue: 'Cliente QA' },
          tipo: { stringValue: 'redencion' },
          creditosCantidad: { integerValue: '1' },
          creditosPrevios: { integerValue: '10' },
          creditosResultantes: { integerValue: '9' },
          montoCOP: { integerValue: '0' },
          codigoComprobante: { stringValue: 'MOV-QA98' },
          fechaIso: { stringValue: '2026-12-01' },
        },
      },
    });
    expect(movCreateRes.status()).toBe(403);

    const movPatchRes = await request.patch(`${base}/movimientos_tiqueteras/mov-qa-98`, {
      data: {
        fields: {
          creditosCantidad: { integerValue: '0' },
        },
      },
    });
    expect(movPatchRes.status()).toBe(403);

    const movDeleteRes = await request.delete(`${base}/movimientos_tiqueteras/mov-qa-98`);
    expect(movDeleteRes.status()).toBe(403);

    const cfRes = await request.get('https://laparada.pages.dev');
    expect(cfRes.status()).toBe(200);
    expect(await cfRes.text()).toContain('id="root"');

    const cfTiqRes = await request.get('https://laparada.pages.dev/tiqueteras');
    expect(cfTiqRes.status()).toBe(200);
    expect(await cfTiqRes.text()).toContain('id="root"');

    const fbRes = await request.get('https://laparada-26.web.app');
    expect(fbRes.status()).toBe(200);
    expect(await fbRes.text()).toContain('id="root"');
  });

  test('65. Guardas de Seguridad en Módulo de Recetario Digital Interactivo, Fichas Técnicas SOP y Consulta Rápida KDS (/recetario, /fichas-tecnicas, /sop-cocina, /recetas-cocina, /productos, /cocina, /kds, /admin) + Storefront y Menú QR 100% offline sin errores', async ({ page }) => {
    const pageErrors: string[] = [];
    const permissionErrors: string[] = [];

    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        const text = msg.text();
        if (/Missing or insufficient permissions/i.test(text)) {
          permissionErrors.push(text);
        }
      }
    });

    const protectedRoutes = [
      '/recetario',
      '/fichas-tecnicas',
      '/sop-cocina',
      '/recetas-cocina',
      '/productos',
      '/cocina',
      '/kds',
      '/admin',
    ];

    for (const route of protectedRoutes) {
      await page.goto(route);
      await expect(page, `La ruta protegida ${route} debe exigir autenticación`).toHaveURL(/\/login/);
      await expect(page.getByRole('heading', { name: /Panel de Operaciones/i })).toBeVisible();
    }

    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible({ timeout: 25_000 });
    await expect(page.locator('body')).not.toContainText(/MercadoPago|Stripe|PayU|PayPal/i);

    await page.goto('/mesa/laparada/1');
    await expect(page.getByRole('heading', { name: /Mesa 1/i })).toBeVisible({ timeout: 25_000 });
    await expect(page.locator('body')).not.toContainText(/MercadoPago|Stripe|PayU|PayPal/i);

    expect(pageErrors).toEqual([]);
    expect(permissionErrors).toEqual([]);
  });

  test('66. Verificación en Vivo de Reglas Firestore de /fichas_tecnicas_cocina (laparada-26) + Disponibilidad Cloudflare Pages y Respaldo Firebase Hosting', async ({ request }) => {
    const base = 'https://firestore.googleapis.com/v1/projects/laparada-26/databases/(default)/documents';

    const listRes = await request.get(`${base}/fichas_tecnicas_cocina?pageSize=1`);
    expect(listRes.status()).toBe(403);

    const readDocRes = await request.get(`${base}/fichas_tecnicas_cocina/laparada__producto__prod-qa-100`);
    expect(readDocRes.status()).toBe(403);

    const createRes = await request.post(`${base}/fichas_tecnicas_cocina`, {
      data: {
        fields: {
          negocioId: { stringValue: 'laparada' },
          tipoEntidad: { stringValue: 'producto' },
          entidadId: { stringValue: 'prod-qa-100' },
          entidadNombre: { stringValue: 'Arepa QA' },
          dificultad: { stringValue: 'basica' },
          porcionesBase: { integerValue: '1' },
          unidadRendimiento: { stringValue: 'porción' },
          tiempoMiseEnPlaceMin: { integerValue: '5' },
          tiempoCoccionMin: { integerValue: '8' },
          equiposUtensilios: { arrayValue: { values: [] } },
          pasos: {
            arrayValue: {
              values: [
                {
                  mapValue: {
                    fields: {
                      orden: { integerValue: '1' },
                      titulo: { stringValue: 'Preparar' },
                      descripcion: { stringValue: 'Paso QA' },
                    },
                  },
                },
              ],
            },
          },
          emplatado: { mapValue: { fields: {} } },
          version: { integerValue: '1' },
        },
      },
    });
    expect(createRes.status()).toBe(403);

    const patchRes = await request.patch(`${base}/fichas_tecnicas_cocina/laparada__producto__prod-qa-100`, {
      data: {
        fields: {
          entidadNombre: { stringValue: 'Arepa QA Modificada' },
        },
      },
    });
    expect(patchRes.status()).toBe(403);

    const deleteRes = await request.delete(`${base}/fichas_tecnicas_cocina/laparada__producto__prod-qa-100`);
    expect(deleteRes.status()).toBe(403);

    const cfRes = await request.get('https://laparada.pages.dev');
    expect(cfRes.status()).toBe(200);
    expect(await cfRes.text()).toContain('id="root"');

    const cfRecetarioRes = await request.get('https://laparada.pages.dev/recetario');
    expect(cfRecetarioRes.status()).toBe(200);
    expect(await cfRecetarioRes.text()).toContain('id="root"');

    const fbRes = await request.get('https://laparada-26.web.app');
    expect(fbRes.status()).toBe(200);
    expect(await fbRes.text()).toContain('id="root"');
  });

  test('67. Guardas de Seguridad en Módulo de Cumplimiento Legal, Control de Plagas y Carnets de Manipulación (/cumplimiento, /permisos, /fumigacion, /carnets-manipulacion, /bpm, /personal, /dashboard, /admin) + Storefront y Menú QR 100% offline sin errores', async ({ page }) => {
    const pageErrors: string[] = [];
    const permissionErrors: string[] = [];

    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        const text = msg.text();
        if (/Missing or insufficient permissions/i.test(text)) {
          permissionErrors.push(text);
        }
      }
    });

    const protectedRoutes = [
      '/cumplimiento',
      '/permisos',
      '/fumigacion',
      '/carnets-manipulacion',
      '/bpm',
      '/personal',
      '/dashboard',
      '/admin',
    ];

    for (const route of protectedRoutes) {
      await page.goto(route);
      await expect(page, `La ruta protegida ${route} debe exigir autenticación`).toHaveURL(/\/login/);
      await expect(page.getByRole('heading', { name: /Panel de Operaciones/i })).toBeVisible();
    }

    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible({ timeout: 25_000 });
    await expect(page.locator('body')).not.toContainText(/MercadoPago|Stripe|PayU|PayPal/i);

    await page.goto('/mesa/laparada/1');
    await expect(page.getByRole('heading', { name: /Mesa 1/i })).toBeVisible({ timeout: 25_000 });
    await expect(page.locator('body')).not.toContainText(/MercadoPago|Stripe|PayU|PayPal/i);

    expect(pageErrors).toEqual([]);
    expect(permissionErrors).toEqual([]);
  });

  test('68. Verificación en Vivo de Reglas Firestore de /documentos_cumplimiento, /certificados_fumigacion y /carnets_manipulacion (laparada-26) + Disponibilidad Cloudflare Pages y Respaldo Firebase Hosting', async ({ request }) => {
    const base = 'https://firestore.googleapis.com/v1/projects/laparada-26/databases/(default)/documents';

    // 1. /documentos_cumplimiento
    const docListRes = await request.get(`${base}/documentos_cumplimiento?pageSize=1`);
    expect(docListRes.status()).toBe(403);

    const docReadRes = await request.get(`${base}/documentos_cumplimiento/doc-qa-102`);
    expect(docReadRes.status()).toBe(403);

    const docCreateRes = await request.post(`${base}/documentos_cumplimiento`, {
      data: {
        fields: {
          negocioId: { stringValue: 'laparada' },
          codigoDocumento: { stringValue: 'DOC-QA-102' },
          nombre: { stringValue: 'Concepto Sanitario QA' },
          categoria: { stringValue: 'sanitario_invima' },
          entidadEmisora: { stringValue: 'Secretaría de Salud' },
          esPermanente: { booleanValue: false },
          obligatorioInspeccion: { booleanValue: true },
          estadoTramite: { stringValue: 'vigente' },
          activo: { booleanValue: true },
        },
      },
    });
    expect(docCreateRes.status()).toBe(403);

    const docPatchRes = await request.patch(`${base}/documentos_cumplimiento/doc-qa-102`, {
      data: {
        fields: {
          nombre: { stringValue: 'Modificado' },
        },
      },
    });
    expect(docPatchRes.status()).toBe(403);

    const docDeleteRes = await request.delete(`${base}/documentos_cumplimiento/doc-qa-102`);
    expect(docDeleteRes.status()).toBe(403);

    // 2. /certificados_fumigacion
    const fumListRes = await request.get(`${base}/certificados_fumigacion?pageSize=1`);
    expect(fumListRes.status()).toBe(403);

    const fumReadRes = await request.get(`${base}/certificados_fumigacion/fum-qa-102`);
    expect(fumReadRes.status()).toBe(403);

    const fumCreateRes = await request.post(`${base}/certificados_fumigacion`, {
      data: {
        fields: {
          negocioId: { stringValue: 'laparada' },
          codigoCertificado: { stringValue: 'FUM-QA-102' },
          empresaFumigadora: { stringValue: 'Fumiga QA' },
          tecnicoAplicador: { stringValue: 'Técnico QA' },
          tipoServicio: { stringValue: 'integral' },
          fechaEjecucionIso: { stringValue: '2026-12-01' },
          proximaFumigacionIso: { stringValue: '2027-03-01' },
          frecuenciaDias: { integerValue: '90' },
          areasTratadas: {
            arrayValue: {
              values: [{ stringValue: 'Cocina' }],
            },
          },
          hallazgosPlagas: { stringValue: 'sin_evidencia' },
          costoCOP: { integerValue: '120000' },
          conciliadoConGasto: { booleanValue: false },
          responsableNombre: { stringValue: 'Admin QA' },
        },
      },
    });
    expect(fumCreateRes.status()).toBe(403);

    const fumPatchRes = await request.patch(`${base}/certificados_fumigacion/fum-qa-102`, {
      data: {
        fields: {
          costoCOP: { integerValue: '0' },
        },
      },
    });
    expect(fumPatchRes.status()).toBe(403);

    const fumDeleteRes = await request.delete(`${base}/certificados_fumigacion/fum-qa-102`);
    expect(fumDeleteRes.status()).toBe(403);

    // 3. /carnets_manipulacion
    const carListRes = await request.get(`${base}/carnets_manipulacion?pageSize=1`);
    expect(carListRes.status()).toBe(403);

    const carReadRes = await request.get(`${base}/carnets_manipulacion/car-qa-102`);
    expect(carReadRes.status()).toBe(403);

    const carCreateRes = await request.post(`${base}/carnets_manipulacion`, {
      data: {
        fields: {
          negocioId: { stringValue: 'laparada' },
          empleadoNombre: { stringValue: 'Cocinero QA' },
          cargo: { stringValue: 'Cocinero' },
          entidadCapacitadora: { stringValue: 'SENA' },
          fechaVencimientoCarnetIso: { stringValue: '2027-12-01' },
          examenesMedicosVigentes: { booleanValue: true },
          aptoManipulacion: { booleanValue: true },
          requiereCarnet: { booleanValue: true },
          activo: { booleanValue: true },
        },
      },
    });
    expect(carCreateRes.status()).toBe(403);

    const carPatchRes = await request.patch(`${base}/carnets_manipulacion/car-qa-102`, {
      data: {
        fields: {
          aptoManipulacion: { booleanValue: false },
        },
      },
    });
    expect(carPatchRes.status()).toBe(403);

    const carDeleteRes = await request.delete(`${base}/carnets_manipulacion/car-qa-102`);
    expect(carDeleteRes.status()).toBe(403);

    // 4. Disponibilidad en producción
    const cfRes = await request.get('https://laparada.pages.dev');
    expect(cfRes.status()).toBe(200);
    expect(await cfRes.text()).toContain('id="root"');

    const cfCumplimientoRes = await request.get('https://laparada.pages.dev/cumplimiento');
    expect(cfCumplimientoRes.status()).toBe(200);
    expect(await cfCumplimientoRes.text()).toContain('id="root"');

    const fbRes = await request.get('https://laparada-26.web.app');
    expect(fbRes.status()).toBe(200);
    expect(await fbRes.text()).toContain('id="root"');
  });
});

test('69. Transferencias exige sesión en los dos sitios publicados', async ({ page }) => {
  for (const sitio of ['https://laparada.pages.dev', 'https://laparada-26.web.app']) {
    await page.goto(sitio + '/transferencias');
    await expect(page).toHaveURL(/\/login/);
    await expect(page.getByRole('heading', { name: /Panel de Operaciones/i })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Exportar CSV' })).toHaveCount(0);
  }
});

test('70. Cloudflare y Firebase sirven la misma compilación con conciliación bancaria', async ({ request }) => {
  const entradas = [];
  for (const sitio of ['https://laparada.pages.dev', 'https://laparada-26.web.app']) {
    const respuesta = await request.get(sitio + '/transferencias');
    expect(respuesta.status()).toBe(200);
    const html = await respuesta.text();
    const ruta = html.match(/src="(\/assets\/index-[\w-]+\.js)"/)?.[1];
    expect(ruta).toBeTruthy();
    entradas.push(ruta);
    const entrada = await request.get(sitio + ruta);
    expect(entrada.status()).toBe(200);
    const admin = (await entrada.text()).match(/ProtectedApp-[\w-]+\.js/)?.[0];
    expect(admin).toBeTruthy();
    const codigo = await request.get(sitio + '/assets/' + admin);
    expect(await codigo.text()).toContain('TransferenciasPage-');
  }
  expect(entradas[0]).toBe(entradas[1]);
});
