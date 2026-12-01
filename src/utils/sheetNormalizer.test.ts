import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildConsolidatedMasterMatrix,
  extractGoogleSheetInfo,
  formatClosedDays,
  groupActiveGuideRows,
  groupConsolidatedVenues,
  normalizeAccessLevel,
  parseConsolidatedMasterMatrix,
  parseFixedTextsMatrix,
  parseMasterMatrix,
  toFixedTextsMatrix,
  toMasterSheetMatrix,
  validateVenueInput,
} from './sheetNormalizer';
import { INITIAL_FIXED_TEXTS, MASTER_SEED_ITEMS } from '../data/masterSeed';

test('extractGoogleSheetInfo parses standard Google Sheets URLs and gids', () => {
  const res = extractGoogleSheetInfo(
    'https://docs.google.com/spreadsheets/d/1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms/edit#gid=482910'
  );
  assert.equal(res.spreadsheetId, '1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms');
  assert.equal(res.gid, '482910');
});

test('formatClosedDays prepends CIERRA | CLOSED without duplicating prefix', () => {
  assert.equal(formatClosedDays(''), '');
  assert.equal(formatClosedDays('lun-mon'), 'CIERRA | CLOSED LUN-MON');
  assert.equal(formatClosedDays('CIERRA | CLOSED DOM-SUN'), 'CIERRA | CLOSED DOM-SUN');
});

test('normalizeAccessLevel handles checkmarks, extra cost, and hybrid Beach Club badges', () => {
  assert.equal(normalizeAccessLevel('✓'), '✓');
  assert.equal(normalizeAccessLevel('SI'), '✓');
  assert.equal(normalizeAccessLevel('$'), '$');
  assert.equal(normalizeAccessLevel('$✓'), '$✓');
  assert.equal(normalizeAccessLevel('✓*'), '✓*');
  assert.equal(normalizeAccessLevel('-'), '-');
});

test('Master matrix roundtrip preserves all 49 rows, columns A-P, and active/inactive flags', () => {
  const matrix = toMasterSheetMatrix(MASTER_SEED_ITEMS);
  assert.equal(matrix.length, MASTER_SEED_ITEMS.length + 1);

  const reparsed = parseMasterMatrix(matrix);
  assert.equal(reparsed.length, MASTER_SEED_ITEMS.length);

  const benazuza = reparsed.find((r) => r.name === 'BENAZUZA' && r.subsection === 'CENAS');
  assert.ok(benazuza);
  assert.equal(benazuza.mapNumber, '1');
  assert.equal(benazuza.closedDays, 'LUN-MON');
  assert.equal(benazuza.adultsOnly, true);
  assert.equal(benazuza.reservationRequired, true);
  assert.equal(benazuza.accessGOC, '$');
  assert.equal(benazuza.accessPyramid, '✓');

  const hippie = reparsed.find((r) => r.name === 'HIPPIE CHIC' && r.subsection === 'ALMUERZO');
  assert.ok(hippie);
  assert.equal(hippie.nameTag, 'FAST FOOD');
  assert.equal(hippie.iconType, 'snack');

  const kinky = reparsed.find((r) => r.name === 'KINKY NIGHT CLUB BAR');
  assert.ok(kinky);
  assert.equal(kinky.activeThisWeek, false);
});

test('FixedTexts matrix roundtrip preserves Cell B2 validity text', () => {
  const customFixed = { ...INITIAL_FIXED_TEXTS, validityText: '16 - 22 NOV 2026' };
  const matrix = toFixedTextsMatrix(customFixed);
  assert.equal(matrix[1][1], '16 - 22 NOV 2026'); // Cell B2

  const parsed = parseFixedTextsMatrix(matrix);
  assert.equal(parsed.validityText, '16 - 22 NOV 2026');
});

test('groupActiveGuideRows excludes inactive rows and matches Illustrator section counts', () => {
  const grouped = groupActiveGuideRows(MASTER_SEED_ITEMS);
  assert.equal(grouped.desayunos.length, 4);
  assert.equal(grouped.almuerzo.length, 8);
  assert.equal(grouped.cenas.length, 12);
  assert.equal(grouped.beachClubsAllDay.length, 3);
  assert.equal(grouped.beachClubsTerraza.length, 1);
  assert.equal(grouped.baresPalmar1.length, 6); // Kinky is inactive so 6 active
  assert.equal(grouped.baresPalmar2.length, 5);
  assert.equal(grouped.baresPyramid.length, 9);
});

test('validateVenueInput rejects missing name or mapNumber', () => {
  assert.equal(validateVenueInput({ name: '', mapNumber: '5' }).valid, false);
  assert.equal(validateVenueInput({ name: 'IL FORNO', mapNumber: '' }).valid, false);
  assert.equal(validateVenueInput({ name: 'IL FORNO', mapNumber: '14' }).valid, true);
});

test('groupConsolidatedVenues merges multi-service restaurants without merging TATISH LATE SNACK', () => {
  const groups = groupConsolidatedVenues(MASTER_SEED_ITEMS);
  const leBuffet = groups.filter((g) => g.baseRow.name === 'LE BUFFET');
  assert.equal(leBuffet.length, 1);
  assert.equal(Boolean(leBuffet[0].slots.DESAYUNOS), true);
  assert.equal(Boolean(leBuffet[0].slots.ALMUERZO), false);
  assert.equal(Boolean(leBuffet[0].slots.CENAS), true);

  const miramar = groups.find((g) => g.baseRow.name === 'MIRAMAR RESTAURANT');
  assert.ok(miramar);
  assert.equal(Boolean(miramar.slots.DESAYUNOS), false);
  assert.equal(miramar.slots.ALMUERZO?.schedule, '13:00 - 17:00 h');
  assert.equal(Boolean(miramar.slots.CENAS), false);

  const tatishLate = groups.find((g) => g.baseRow.name === 'TATISH LATE SNACK');
  assert.ok(tatishLate);
  assert.equal(tatishLate.slots.CENAS?.schedule, '23:00 - 05:00 h');
});

test('Consolidated matrix roundtrip preserves independent Desayuno | Comida | Cenas schedules', () => {
  const matrix = buildConsolidatedMasterMatrix(MASTER_SEED_ITEMS);
  const parsed = parseConsolidatedMasterMatrix(matrix);
  assert.equal(parsed.length, MASTER_SEED_ITEMS.length);

  const miramarAlm = parsed.find((r) => r.name === 'MIRAMAR RESTAURANT' && r.subsection === 'ALMUERZO');
  assert.ok(miramarAlm);
  assert.equal(miramarAlm.schedule, '13:00 - 17:00 h');
});
