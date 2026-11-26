const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const src = path.join(__dirname, '../src');
const files = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
  const full = path.join(dir, entry.name);
  return entry.isDirectory() ? files(full) : /\.tsx?$/.test(entry.name) ? [full] : [];
});
const sources = files(src).map((file) => ({ file: path.relative(src, file), text: fs.readFileSync(file, 'utf8') }));
const keysModule = fs.readFileSync(path.join(src, 'lib/query-keys.ts'), 'utf8');
const roots = Object.fromEntries([...keysModule.matchAll(/^\s+(\w+): '([a-z-]+)',$/gm)].map((match) => [match[1], match[2]]));

// Roots that queries actually register, from literals and from queryRoots constants.
const queried = new Set();
for (const { text } of sources) {
  for (const match of text.matchAll(/queryKey:\s*\[\s*(?:(['"])([a-z-]+)\1|queryRoots\.(\w+))/g)) queried.add(match[2] ?? roots[match[3]]);
  // PixPaymentModal builds its keys in variables before passing them to useQuery.
  for (const match of text.matchAll(/const \w*[qQ]ueryKey = \[\s*queryRoots\.(\w+)/g)) queried.add(roots[match[1]]);
}

test('every invalidated or cancelled key root belongs to some query', () => {
  const stale = [];
  for (const { file, text } of sources) {
    for (const match of text.matchAll(/(?:invalidateQueries|cancelQueries|refetchQueries)\(\{\s*queryKey:\s*\[\s*(?:(['"])([a-z-]+)\1|queryRoots\.(\w+))/g)) {
      const root = match[2] ?? roots[match[3]];
      if (!queried.has(root)) stale.push(`${file}: ${root}`);
    }
  }
  assert.deepEqual(stale, []);
});

test('every root in the shared invalidation groups belongs to some query', () => {
  const unused = Object.entries(roots).filter(([, root]) => !queried.has(root)).map(([name]) => name);
  assert.deepEqual(unused, []);
});

test('operational queries use the shared root constants instead of string literals', () => {
  const values = new Set(Object.values(roots));
  const literals = [];
  for (const { file, text } of sources) {
    if (file.endsWith('query-keys.ts')) continue;
    for (const match of text.matchAll(/(?:queryKey:\s*|setQueryData(?:<[^>]*>)?\(\s*)\[\s*(['"])([a-z-]+)\1/g))
      if (values.has(match[2])) literals.push(`${file}: ${match[2]}`);
  }
  assert.deepEqual(literals, []);
});
