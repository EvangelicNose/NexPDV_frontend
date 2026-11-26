const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadModule } = require('./helpers/load-component.cjs');

const money = loadModule(path.join(__dirname, '../src/lib/money.ts'));
// Intl separates "R$" from the amount with a no-break space.
const plain = (text) => text.replace(/\s/g, ' ');

test('formats cents as BRL', () => {
  assert.equal(plain(money.formatCents(4150)), 'R$ 41,50');
  assert.equal(plain(money.formatCents(123456789)), 'R$ 1.234.567,89');
  assert.equal(money.formatCentsAmount(5), '0,05');
  assert.equal(money.formatCentsAmount(-150), '-1,50');
});

test('converts cents to the API decimal without floating point drift', () => {
  assert.equal(money.centsToDecimal(4150), '41.50');
  assert.equal(money.centsToDecimal(7), '0.07');
  assert.equal(money.centsToDecimal(0), '0.00');
  assert.equal(money.centsToDecimal(-1205), '-12.05');
  assert.equal(money.centsToDecimal(999999999999), '9999999999.99');
});

test('converts API decimals to cents', () => {
  assert.equal(money.decimalToCents('41.50'), 4150);
  assert.equal(money.decimalToCents('0.29'), 29);
  assert.equal(money.decimalToCents(19.99), 1999);
  assert.equal(money.decimalToCents(null), null);
  assert.equal(money.decimalToCents(''), null);
  assert.equal(money.decimalToCents('abc'), null);
});

test('reads amounts typed or pasted in Brazilian or plain format', () => {
  assert.equal(money.parseMoneyText('R$ 1.234,56'), 123456);
  assert.equal(money.parseMoneyText('41,5'), 4150);
  assert.equal(money.parseMoneyText('41.50'), 4150);
  assert.equal(money.parseMoneyText('1.234'), 123400);
  assert.equal(money.parseMoneyText('-3,00'), -300);
  assert.equal(money.parseMoneyText('12'), 1200);
  assert.equal(money.parseMoneyText('1,234'), null);
  assert.equal(money.parseMoneyText('abc'), null);
  assert.equal(money.parseMoneyText(''), null);
});
