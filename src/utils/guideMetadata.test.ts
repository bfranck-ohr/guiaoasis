import test from 'node:test';
import assert from 'node:assert/strict';
import { parseGuideDateInfo } from './guideMetadata.ts';

test('formats standard weekly validity into exact GOC_GUÍA DE CONSUMO filename', () => {
  const meta = parseGuideDateInfo('09 - 15 NOV 2026');
  assert.equal(meta.year, '2026');
  assert.equal(meta.monthNumber2, '11');
  assert.equal(meta.monthAbbr3, 'NOV');
  assert.equal(meta.startDay2, '09');
  assert.equal(meta.endDay2, '15');
  assert.equal(meta.filename, 'GOC_GUÍA DE CONSUMO_2026_11_09-15_NOV.pdf');
});

test('uses start month when week crosses two months (30 NOV - 06 DIC 2026)', () => {
  const meta = parseGuideDateInfo('30 NOV - 06 DIC 2026');
  assert.equal(meta.year, '2026');
  assert.equal(meta.monthNumber2, '11');
  assert.equal(meta.monthAbbr3, 'NOV');
  assert.equal(meta.startDay2, '30');
  assert.equal(meta.endDay2, '06');
  assert.equal(meta.filename, 'GOC_GUÍA DE CONSUMO_2026_11_30-06_NOV.pdf');
});

test('uses start month & start year across December-January transition', () => {
  const meta = parseGuideDateInfo('28 DIC 2026 - 03 ENE 2027');
  assert.equal(meta.year, '2026');
  assert.equal(meta.monthNumber2, '12');
  assert.equal(meta.monthAbbr3, 'DIC');
  assert.equal(meta.filename, 'GOC_GUÍA DE CONSUMO_2026_12_28-03_DIC.pdf');
});
