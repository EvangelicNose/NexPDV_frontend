const { test, expect } = require('@playwright/test');

const ids = { company: '11111111-1111-4111-8111-111111111111', unit: '22222222-2222-4222-8222-222222222222', session: '55555555-5555-4555-8555-555555555555' };
const id = (n) => `aaaaaaaa-aaaa-4aaa-8aaa-${String(n).padStart(12, '0')}`;
const product = (fields) => ({ sku: null, barcode: null, description: null, active: true, variants: [], optionGroups: [], prices: [], category: null, type: 'STANDARD', trackInventory: false, ...fields });
const option = (n, name, price) => ({ id: id(n), name, price, active: true, sortOrder: n });
const bebidas = { id: id(1), name: 'Bebidas' };
const sobremesas = { id: id(2), name: 'Sobremesas' };
const catalog = [
  product({ id: id(10), name: 'Água', basePrice: '5.00', category: bebidas, sku: 'AGUA' }),
  product({
    id: id(20), name: 'Açaí', basePrice: '20.00', category: sobremesas,
    variants: [{ id: id(21), name: 'Médio', priceAdjustment: '0.00', active: true }, { id: id(22), name: 'Grande', priceAdjustment: '8.00', active: true }],
    optionGroups: [
      { id: id(30), name: 'Base', minSelections: 1, maxSelections: 1, required: true, active: true, options: [option(31, 'Banana', '0.00'), option(32, 'Morango', '2.50')] },
      { id: id(40), name: 'Coberturas', minSelections: 0, maxSelections: 2, required: false, active: true, options: [option(41, 'Granola', '1.00'), option(42, 'Leite em pó', '1.50'), option(43, 'Nutella', '4.00')] },
    ],
  }),
  product({
    id: id(50), name: 'Refrigerante', basePrice: '6.00', category: bebidas,
    variants: [{ id: id(51), name: 'Lata', priceAdjustment: '0.00', active: true, barcode: '789000000001' }, { id: id(52), name: '2L', priceAdjustment: '6.00', active: true, barcode: '789000000002' }],
  }),
];

async function installFixture(page, { failFirstSale = false } = {}) {
  const state = { sales: [], keys: [], failFirstSale };
  await page.addInitScript((session) => sessionStorage.setItem('nexpdv.session', JSON.stringify(session)), {
    accessToken: 'browser-test-token', user: { id: ids.company, name: 'Operador de teste', email: 'operator@example.com' },
    company: { id: ids.company, tradeName: 'Estabelecimento de teste' }, establishments: [{ id: ids.unit, name: 'Unidade de teste' }], activeEstablishmentId: ids.unit,
    role: 'CASHIER', permissions: ['order.read', 'sale.create'],
  });
  await page.route('https://fonts.googleapis.com/**', (route) => route.abort());
  await page.route('https://fonts.gstatic.com/**', (route) => route.abort());
  await page.route('**/v1/**', async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    const reply = (data, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify({ data }) });
    if (path === '/v1/products') return reply(catalog);
    if (path === '/v1/cash-registers/sessions') return reply([{ id: ids.session, cashRegisterId: id(90), status: 'OPEN', openingAmount: '100.00', openedAt: '2026-11-26T12:00:00Z', cashRegister: { id: id(90), name: 'Caixa balcão', code: 'CX-01', paymentMethods: [{ method: 'CASH' }, { method: 'PIX' }, { method: 'DEBIT_CARD' }] } }]);
    if (path === '/v1/sales/quick' && request.method() === 'POST') {
      state.keys.push(request.headers()['idempotency-key']);
      if (state.failFirstSale) { state.failFirstSale = false; return route.abort('connectionreset'); }
      const body = request.postDataJSON();
      state.sales.push(body);
      return reply({ id: id(80), orderId: id(81), sequence: 7, status: 'COMPLETED', total: body.payments[0].amount, subtotal: '0', additions: '0', discount: '0.00', fees: '0.00', refundedAmount: '0.00', finalizedAt: '2026-11-26T12:05:00Z', finalizedByUserId: ids.company, createdAt: '2026-11-26T12:05:00Z', payments: [] }, 201);
    }
    return route.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ error: { code: 'TEST_UNEXPECTED_REQUEST', message: `Requisição inesperada ${path}` } }) });
  });
  return state;
}

test('vende produtos com variação e adicionais e conclui a venda em dinheiro com troco', async ({ page }) => {
  const state = await installFixture(page);
  await page.goto('/venda-rapida');
  await expect(page.getByRole('heading', { name: 'Venda rápida' })).toBeVisible();

  // Simple product: straight to the cart; tapping again merges the line.
  await page.locator('.quick-sale-grid').getByRole('button', { name: /Água/ }).click();
  await page.locator('.quick-sale-grid').getByRole('button', { name: /Água/ }).click();
  const cart = page.locator('.quick-sale-cart');
  await expect(cart.getByText('Água')).toBeVisible();
  await expect(cart.locator('li')).toHaveCount(1);

  // Configurable product: the required add-on and the variant must be chosen.
  await page.getByRole('group', { name: 'Filtrar por categoria' }).getByRole('button', { name: 'Sobremesas' }).click();
  await page.locator('.quick-sale-grid').getByRole('button', { name: /Açaí/ }).click();
  const dialog = page.getByRole('dialog', { name: 'Configurar item' });
  await dialog.getByRole('button', { name: 'Adicionar à venda' }).click();
  await expect(dialog.getByRole('alert')).toHaveText('Selecione uma variação disponível.');
  await dialog.getByLabel('Variação').selectOption(id(22));
  await dialog.getByRole('button', { name: 'Adicionar à venda' }).click();
  await expect(dialog.getByRole('alert')).toHaveText('Escolha uma opção em Base.');
  await dialog.getByRole('radio', { name: /Morango/ }).check();
  await dialog.getByRole('checkbox', { name: /Granola/ }).check();
  await dialog.getByRole('checkbox', { name: /Leite em pó/ }).check();
  await expect(dialog.getByRole('checkbox', { name: /Nutella/ })).toBeDisabled();
  await dialog.getByRole('checkbox', { name: /Leite em pó/ }).uncheck();
  await expect(dialog.locator('.product-picker-line-total')).toContainText('31,50');
  await dialog.getByRole('button', { name: 'Adicionar à venda' }).click();
  await expect(dialog).toBeHidden();
  await expect(cart.getByText('Grande · + Morango · + Granola')).toBeVisible();

  // 2 × 5,00 + (28,00 + 2,50 + 1,00) = 41,50
  await expect(page.locator('.pos-total')).toContainText('41,50');
  await page.getByRole('radio', { name: 'Dinheiro' }).check();
  await page.getByLabel('Valor recebido').fill('5000');
  await expect(page.getByLabel('Valor recebido')).toHaveValue('50,00');
  await expect(page.locator('.quick-sale-cash')).toContainText('8,50');
  await page.getByRole('button', { name: 'Finalizar venda' }).click();

  await expect(page.getByRole('status').filter({ hasText: 'Venda #0007 concluída' })).toContainText('troco');
  await expect(cart).toBeHidden();
  expect(state.sales).toHaveLength(1);
  const [sale] = state.sales;
  expect(sale.payments).toEqual([{ method: 'CASH', amount: '41.50', cashRegisterSessionId: ids.session }]);
  expect(sale.items).toEqual([
    { productId: id(10), quantity: 2, options: [], discount: 0 },
    { productId: id(20), productVariantId: id(22), quantity: 1, options: [{ optionId: id(32), quantity: 1 }, { optionId: id(41), quantity: 1 }], discount: 0 },
  ]);
  expect(state.keys[0]).toMatch(/^[0-9a-f-]{36}$/);
});

test('código de barras de uma variação adiciona direto ao carrinho', async ({ page }) => {
  await installFixture(page);
  await page.goto('/venda-rapida');
  const search = page.getByRole('textbox', { name: 'Buscar produtos' });
  await search.fill('789000000002');
  await search.press('Enter');
  await expect(page.locator('.quick-sale-cart')).toContainText('Refrigerante');
  await expect(page.locator('.quick-sale-cart')).toContainText('2L');
  await expect(page.locator('.pos-total')).toContainText('12,00');
  await expect(search).toHaveValue('');
});

test('nova tentativa após falha de conexão reutiliza a mesma chave e registra uma única venda', async ({ page }) => {
  const state = await installFixture(page, { failFirstSale: true });
  await page.goto('/venda-rapida');
  await page.locator('.quick-sale-grid').getByRole('button', { name: /Água/ }).click();
  await page.getByRole('radio', { name: 'Cartão de débito' }).check();
  await page.getByRole('button', { name: 'Finalizar venda' }).click();
  await expect(page.locator('.pos-error')).toContainText('não será registrada duas vezes');
  await page.getByRole('button', { name: 'Finalizar venda' }).click();
  await expect(page.getByText('Venda #0007 concluída')).toBeVisible();
  expect(state.keys).toHaveLength(2);
  expect(state.keys[1]).toBe(state.keys[0]);
  expect(state.sales).toHaveLength(1);
});

test('valor recebido entra em centavos pela direita e apaga até ficar vazio', async ({ page }) => {
  await installFixture(page);
  await page.goto('/venda-rapida');
  await page.locator('.quick-sale-grid').getByRole('button', { name: /Água/ }).click();
  await page.getByRole('radio', { name: 'Dinheiro' }).check();
  const received = page.getByLabel('Valor recebido');
  await received.pressSequentially('123456');
  await expect(received).toHaveValue('1.234,56');
  await received.press('Backspace');
  await expect(received).toHaveValue('123,45');
  await expect(page.locator('.quick-sale-cash')).toContainText('118,45');
  for (let i = 0; i < 5; i += 1) await received.press('Backspace');
  await expect(received).toHaveValue('');
  await received.pressSequentially('abc7');
  await expect(received).toHaveValue('0,07');
});
