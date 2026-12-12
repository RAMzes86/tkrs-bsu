const assert = require('node:assert/strict');
const fs = require('node:fs');
const { test } = require('node:test');
const vm = require('node:vm');

const html = fs.readFileSync(require.resolve('../index.html'), 'utf8');
const code = html.slice(html.indexOf('    function recalculateAll()'), html.indexOf('    const checklistData'));
const initial = { lkr: 1850, ppl: 16.5, rho: 1040, hfact: 180, dk: 130 };

function calculate(inputs) {
  const elements = new Map(Object.entries({ ...initial, ...inputs }).map(([id, value]) => ['inp-' + id, { value }]));
  const get = id => {
    if (!elements.has(id)) elements.set(id, { setAttribute(key, value) { this[key] = value; } });
    return elements.get(id);
  };
  vm.runInNewContext(code + '\nrecalculateAll();', { document: { getElementById: get } });
  return ['calc-verdict-box', 'calc-metrics-list', 'wellbore-svg', 'calc-pressure-gauges'].map(id => get(id).innerHTML);
}

for (const hfact of [0, 180]) {
  test('unreachable BSU has no top-up recommendation at level ' + hfact, () => {
    const [verdict, metrics, diagram, gauges] = calculate({ ppl: 20, hfact });
    assert.match(verdict, /БСУ не обеспечивается при заданных исходных данных/);
    assert.doesNotMatch(verdict, /Необходимо немедленно долить/);
    assert.match(metrics, /Недостижим/);
    assert.match(metrics, /Неприменимо/);
    assert.doesNotMatch(metrics, /0\.00 м³/);
    assert.doesNotMatch(diagram, /БСУ \d/);
    assert.match(diagram, new RegExp('Факт ' + hfact + ' м'));
    assert.match(gauges, /21,00 МПа/);
    if (hfact === 0) assert.match(gauges, /18,87 МПа/);
  });
}

test('feasible but deficient level keeps the calculated volume and line', () => {
  const [verdict, metrics, diagram] = calculate({});
  assert.match(verdict, /Необходимо немедленно долить <strong>0\.38 м³/);
  assert.match(metrics, /151\.3 м/);
  assert.match(diagram, /БСУ 151,3 м/);
});

test('feasible safe level retains a genuine zero top-up', () => {
  const [verdict, metrics, diagram] = calculate({ hfact: 0 });
  assert.match(verdict, /Долив для выравнивания БСУ не требуется/);
  assert.match(metrics, /0\.00 м³/);
  assert.match(diagram, /БСУ 151,3 м/);
});

test('the pressure gauges are proportional on the same zero-based scale', () => {
  const [, , , gauges] = calculate({});
  const fills = [...gauges.matchAll(/style="width:([\d.]+)%"/g)].map(m => Number(m[1]));
  assert.equal(fills.length, 2);
  assert(fills[0] < fills[1]);
  assert(fills[1] - fills[0] < 2);
});

test('the illustration never opts out of proportional scaling', () => {
  assert.match(html, /viewBox="0 0 600 520" preserveAspectRatio="xMidYMid meet"/);
  assert.match(html, /aspect-ratio:600 \/ 520/);
});
test('bubble decoration is confined to the actual liquid column', () => {
  const [, , full] = calculate({hfact: 0});
  assert.match(full, /<g clip-path="url\(#sea-column-clip\)">/);
  assert.match(full, /<g class="sea-bubbles" aria-hidden="true"><circle/);
  const [, , empty] = calculate({lkr: 600, hfact: 600});
  assert.match(empty, /<g class="sea-bubbles" aria-hidden="true"><\/g>/);
  assert.doesNotMatch(empty, /sea-liquid-sheen[^>]*ry="0"/);
});
