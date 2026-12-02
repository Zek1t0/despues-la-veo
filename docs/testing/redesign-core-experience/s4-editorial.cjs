const assert = require('node:assert/strict');
const fs = require('node:fs');
const Module = require('node:module');
const ts = require('typescript');

const originalLoad = Module._load;
const originalTsx = require.extensions['.tsx'];
const originalTs = require.extensions['.ts'];
let viewport = { width: 1100, fontScale: 1 };
const react = { createElement(type, props, ...children) { return { type, props, children }; } };
Module._load = function (request, parent, isMain) {
  if (request === 'react') return react;
  if (request === 'react-native') return { Text: 'Text', View: 'View', useWindowDimensions: () => viewport };
  if (request.endsWith('/AppThemeProvider')) return { useAppTheme: () => ({ theme: { global: {} } }) };
  if (request.endsWith('/OrganizationUI')) return { OrganizationCard: 'Card', OrganizationText: 'Label' };
  return originalLoad.call(this, request, parent, isMain);
};
require.extensions['.ts'] = require.extensions['.tsx'] = (module, filename) => {
  module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.React, esModuleInterop: true }
  }).outputText, filename);
};
function flatten(node) {
  if (Array.isArray(node)) return node.flatMap(flatten);
  return node?.children ? [node, ...node.children.flatMap(flatten)] : [node];
}
try {
  const { EditorialDetails } = require('../../../src/components/browsing/EditorialDetails.tsx');
  assert.equal(EditorialDetails({ rows: [] }), null);
  const rows = [
    { label: 'Estreno / publicación', value: '2024 (solo año conocido)', source: 'TMDB' },
    { label: 'Géneros narrativos', value: 'Drama', source: 'TMDB' },
    { label: 'Formato / clasificación', value: 'Serie', source: 'Kitsu' },
    { label: 'Sinopsis', value: 'Sinopsis de prueba\nIdioma: es', source: 'Kitsu' },
  ];
  const nodes = flatten(EditorialDetails({ rows, summary: 'Sinopsis de prueba' }));
  const values = nodes.filter(node => typeof node === 'string');
  assert.equal(values.filter(value => value === 'TMDB').length, 1);
  assert.equal(values.filter(value => value === 'Kitsu').length, 2);
  assert.ok(values.includes('2024 (solo año conocido)'));
  assert.ok(values.includes('Idioma: es'));
  assert.ok(!values.some(value => value.includes('Sinopsis de prueba')));
  assert.ok(!values.includes('Títulos e idiomas'));
  assert.ok(nodes.some(node => node?.props?.style?.flexBasis === '44%'));
  for (const viewportWidth of [320, 390, 700]) {
    viewport = { width: viewportWidth, fontScale: 2 };
    const fields = flatten(EditorialDetails({ rows })).filter(node => node?.props?.style?.flexBasis);
    assert.ok(fields.length && fields.every(node => node.props.style.flexBasis === '100%'));
  }
  console.log('PASS EditorialDetails: procedencia mixta, datos ausentes, sinopsis, precisión de fecha y layout ampliado.');
} finally {
  Module._load = originalLoad;
  if (originalTs) require.extensions['.ts'] = originalTs;
  else delete require.extensions['.ts'];
  if (originalTsx) require.extensions['.tsx'] = originalTsx;
  else delete require.extensions['.tsx'];
}
