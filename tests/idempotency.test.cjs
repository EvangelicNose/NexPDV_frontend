const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const { JSDOM } = require('jsdom');

const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'http://localhost' });
global.window = dom.window; global.document = dom.window.document;
Object.defineProperty(global, 'navigator', { configurable: true, value: dom.window.navigator });
global.IS_REACT_ACT_ENVIRONMENT = true;
after(() => dom.window.close());

const React = require('react');
const { renderHook } = require('@testing-library/react');
const source = ts.transpileModule(fs.readFileSync(path.join(__dirname, '../src/lib/idempotency.ts'), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const mod = { exports: {} };
new Function('module', 'exports', 'require', source)(mod, mod.exports, (name) => (name === 'react' ? React : require(name)));
const { useIdempotencyKey } = mod.exports;

test('reuses the key while the payload is unchanged, so retries are deduplicated', () => {
  const { result } = renderHook(() => useIdempotencyKey());
  const first = result.current.keyFor({ sessionId: 's1', amount: '10.00' });
  assert.equal(result.current.keyFor({ sessionId: 's1', amount: '10.00' }), first);
});

test('issues a new key when the payload changes', () => {
  const { result } = renderHook(() => useIdempotencyKey());
  const first = result.current.keyFor({ amount: '10.00' });
  assert.notEqual(result.current.keyFor({ amount: '12.00' }), first);
});

test('issues a new key after reset, so a deliberate repeat is a new operation', () => {
  const { result } = renderHook(() => useIdempotencyKey());
  const first = result.current.keyFor({ amount: '10.00' });
  result.current.reset();
  assert.notEqual(result.current.keyFor({ amount: '10.00' }), first);
});

test('keeps the same helper and key across re-renders', () => {
  const { result, rerender } = renderHook(() => useIdempotencyKey());
  const helper = result.current;
  const first = helper.keyFor({ amount: '10.00' });
  rerender();
  assert.equal(result.current, helper);
  assert.equal(result.current.keyFor({ amount: '10.00' }), first);
});
