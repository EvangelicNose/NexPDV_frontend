// Loads a TypeScript/TSX module from src for tests that evaluate page sources directly.
// Relative imports of the loaded module are resolved and compiled the same way; packages use require.
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

const cache = new Map();

function resolve(file) {
  for (const candidate of [file, `${file}.tsx`, `${file}.ts`, path.join(file, 'index.tsx'), path.join(file, 'index.ts')])
    if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) return candidate;
  throw new Error(`Cannot resolve ${file}`);
}

function loadModule(file) {
  const resolved = resolve(file);
  if (cache.has(resolved)) return cache.get(resolved).exports;
  const source = ts.transpileModule(fs.readFileSync(resolved, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 },
    fileName: resolved,
  }).outputText;
  const mod = { exports: {} };
  cache.set(resolved, mod);
  const localRequire = (name) => (name.startsWith('.') ? loadModule(path.resolve(path.dirname(resolved), name)) : require(name));
  new Function('module', 'exports', 'require', source)(mod, mod.exports, localRequire);
  return mod.exports;
}

/** Require hook for page harnesses: loads shared `components/` modules imported by `fromFile`. */
function componentRequire(fromFile, name) {
  if (!name.includes('/components/')) return undefined;
  return loadModule(path.resolve(path.dirname(fromFile), name));
}

module.exports = { loadModule, componentRequire };
