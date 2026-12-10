const { test, expect } = require('@playwright/test');

const unit = '22222222-2222-4222-8222-222222222222';
const id = (n) => `aaaaaaaa-aaaa-4aaa-8aaa-${String(n).padStart(12, '0')}`;
const item = (n, fields) => ({ id: id(n), productId: id(n), productVariantId: null, variantName: null, quantity: '1.000', additions: '0.00', discount: '0.00', options: [], ...fields });
const payment = (n, fields) => ({ id: id(n), status: 'APPROVED', operationFee: '0.00', netAmount: fields.amount, cashRegisterSessionId: id(90), ...fields });

async function installFixture(page, { permissions = ['report.read', 'order.read', 'sale.refund'], failSale = false } = {}) {
  const state = { cancelled: [], failSale, status: 'COMPLETED' };
  const row = (n) => ({ id: id(n), sequence: n, createdAt: '2026-11-26T15:05:00Z', operator: 'Operador', status: 'COMPLETED', paymentMethods: ['DEBIT_CARD'], total: '5.00', items: [item(1000 + n, { name: 'Água', unitPrice: '5.00', total: '5.00' })] });
  const sale = () => ({ ...row(50), createdAt: '2026-11-26T18:05:00Z', status: state.status, paymentMethods: ['CASH', 'PIX'], total: '31.50', items: [item(20, { name: 'Açaí', variantName: 'Grande', unitPrice: '28.00', additions: '3.50', total: '31.50', options: [{ optionId: id(32), name: 'Morango', unitPrice: '2.50', quantity: 1 }, { optionId: id(41), name: 'Granola', unitPrice: '0.50', quantity: 2 }] })] });
  const zero = { count: 0, gross: '0.00', refunded: '0.00', net: '0.00', averageTicket: '0.00' };
  await page.addInitScript((session) => sessionStorage.setItem('nexpdv.session', JSON.stringify(session)), {
    accessToken: 'browser-test-token', user: { id: id(1), name: 'Gerente de teste', email: 'manager@example.com' }, company: { id: id(2), tradeName: 'Teste' },
    establishments: [{ id: unit, name: 'Unidade de teste' }], activeEstablishmentId: unit, role: 'MANAGER', permissions,
  });
  await page.route(/fonts\.(googleapis|gstatic)\.com/, (route) => route.abort());
  await page.route('**/v1/**', async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    const reply = (data) => route.fulfill({ contentType: 'application/json', body: JSON.stringify({ data }) });
    const fail = (status, message) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify({ error: { code: 'TEST', message } }) });
    if (path === '/v1/reports/overview') return reply({
      categories: [], categoryId: null, period: { from: '2026-11-01', to: '2026-11-30', timezone: 'America/Sao_Paulo' }, establishment: { id: unit, name: 'Unidade de teste' }, sales: zero,
      salesList: [sale(), ...Array.from({ length: 11 }, (_, index) => row(index + 1))], salesByPeriod: [], salesByPaymentMethod: [], topProducts: [], salesByOperator: [], salesByCashRegister: [],
      cancellations: { count: 0, total: '0.00', items: [] }, cashDifferences: [], lowStock: [], stockMovements: [],
    });
    if (path === '/v1/cash-registers/sessions') return reply([{ id: id(90), status: 'OPEN', cashRegister: { id: id(91), name: 'Caixa balcão', code: 'CX-01' } }]);
    if (path === `/v1/sales/${id(50)}/cancel`) {
      state.cancelled.push({ body: request.postDataJSON(), key: request.headers()['idempotency-key'] });
      state.status = 'REFUNDED';
      return reply({ id: id(50), status: 'REFUNDED', payments: [] });
    }
    if (path === `/v1/sales/${id(50)}`) {
      if (state.failSale) return fail(403, 'Acesso negado');
      return reply({ id: id(50), orderId: id(51), sequence: 50, status: state.status, subtotal: '28.00', additions: '3.50', discount: '0.00', fees: '0.00', total: '31.50', refundedAmount: '0.00', createdAt: '2026-11-26T18:05:00Z',
        payments: [payment(60, { method: 'CASH', amount: '11.50' }), payment(61, { method: 'PIX', amount: '20.00', pixTxid: 'tx1' }), payment(62, { method: 'PIX', amount: '99.00', status: 'CANCELLED' })] });
    }
    return fail(404, `Requisição inesperada ${path}`);
  });
  return state;
}

const openActions = (page) => page.getByRole('button', { name: 'Ações da venda #50' }).click();

const expectCentered = async (page, dialog) => {
  const box = await dialog.boundingBox();
  const { width, height } = page.viewportSize();
  expect(Math.abs(box.x + box.width / 2 - width / 2)).toBeLessThan(12);
  expect(Math.abs(box.y + box.height / 2 - height / 2)).toBeLessThan(12);
};

test('separa os relatórios em Geral e Vendas e mantém os filtros entre as abas', async ({ page }) => {
  await installFixture(page);
  await page.goto('/relatorios');
  await expect(page.getByRole('heading', { name: 'Indicadores operacionais' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Histórico de vendas' })).toHaveCount(0);
  await page.getByRole('button', { name: '7 dias' }).click();
  await page.getByRole('navigation', { name: 'Áreas de relatórios' }).getByRole('link', { name: 'Vendas' }).click();
  await expect(page).toHaveURL(/\/relatorios\/vendas$/);
  await expect(page.getByRole('heading', { name: 'Histórico de vendas' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Indicadores operacionais' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: '7 dias' })).toHaveClass('active');
});

test('ver detalhes mostra momento, valor, itens com variação e adicionais e pagamentos', async ({ page }, info) => {
  await installFixture(page);
  await page.goto('/relatorios/vendas');
  await openActions(page);
  const popover = page.locator('.sale-actions-popover:popover-open');
  await expect(popover).toBeInViewport({ ratio: 1 });
  await page.screenshot({ path: info.outputPath('popover.png') });
  await popover.getByRole('button', { name: 'Ver detalhes' }).click();
  await expect(popover).toHaveCount(0);
  const dialog = page.getByRole('dialog', { name: 'Venda #50' });
  for (const text of ['26/11/2026, 15:05', 'Açaí · Grande', '+ 1× Morango', '+ 2× Granola', 'Dinheiro', 'Pix']) await expect(dialog.getByText(text, { exact: false }).first()).toBeVisible();
  await expect(dialog.getByText(/11,50/)).toBeVisible();
  await expect(dialog.getByText(/20,00/)).toBeVisible();
  await expect(dialog.getByText(/99,00/)).toHaveCount(0);
  await expectCentered(page, dialog);
  await page.screenshot({ path: info.outputPath('details.png') });
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
});

test('cancelar venda exige confirmação e atualiza a linha sem voltar para a primeira página', async ({ page }, info) => {
  const state = await installFixture(page);
  await page.goto('/relatorios/vendas');
  // Numeric columns sort descending first, so the second click puts #50 last.
  await page.getByRole('button', { name: 'Venda', exact: true }).click();
  await page.getByRole('button', { name: 'Venda', exact: true }).click();
  await page.getByRole('button', { name: 'Próxima' }).click();
  await expect(page.getByText('Página 2 de 2')).toBeVisible();
  await openActions(page);
  await page.getByRole('button', { name: 'Cancelar venda' }).click();
  const dialog = page.getByRole('dialog', { name: 'Cancelar venda #50' });
  const confirm = dialog.getByRole('button', { name: 'Confirmar cancelamento' });
  await expect(confirm).toBeDisabled();
  expect(state.cancelled).toHaveLength(0);
  await dialog.getByLabel(/^Motivo/).fill('Cliente desistiu');
  await dialog.getByLabel(/^Caixa para devolução/).selectOption(id(90));
  await dialog.getByRole('checkbox').check();
  await expectCentered(page, dialog);
  await page.screenshot({ path: info.outputPath('cancel.png') });
  await confirm.click();
  await expect(dialog).toHaveCount(0);
  expect(state.cancelled).toEqual([{ body: { reason: 'Cliente desistiu', cashRegisterSessionId: id(90), pixRefundConfirmed: true }, key: expect.stringMatching(/^[0-9a-f-]{36}$/) }]);
  await expect(page.getByRole('row', { name: /#50/ })).toContainText('Estornada');
  await expect(page.getByText('Página 2 de 2')).toBeVisible();
  await openActions(page);
  await expect(page.getByRole('button', { name: 'Venda já estornada' })).toBeDisabled();
});

test('sem permissão de estorno a opção de cancelar não aparece', async ({ page }) => {
  await installFixture(page, { permissions: ['report.read', 'order.read'] });
  await page.goto('/relatorios/vendas');
  await openActions(page);
  await expect(page.getByRole('button', { name: 'Ver detalhes' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Cancelar venda' })).toHaveCount(0);
});

test('falha ao carregar a venda mantém os itens visíveis e informa o erro', async ({ page }) => {
  await installFixture(page, { failSale: true });
  await page.goto('/relatorios/vendas');
  await openActions(page);
  await page.getByRole('button', { name: 'Ver detalhes' }).click();
  const dialog = page.getByRole('dialog', { name: 'Venda #50' });
  await expect(dialog.getByRole('alert')).toContainText('Acesso negado');
  await expect(dialog.getByText('Açaí · Grande')).toBeVisible();
});
