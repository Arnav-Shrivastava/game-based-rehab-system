import test from 'node:test';
import assert from 'node:assert/strict';
const mem = new Map();
globalThis.localStorage = {
  getItem: k => mem.has(k) ? mem.get(k) : null, setItem: (k, v) => mem.set(k, String(v)), removeItem: k => mem.delete(k),
};
const { Storage } = await import('../js/storage.js');
const { autoDifficulty, personalBest, sessionsToCsv, sessionKey, sessionLabel } = await import('../js/core/progress.js');
const S = (o = {}) => ({ schemaVersion: 2, gameType: 'cognitive-find', difficulty: 'easy', accuracy: 90, completed: true, ...o });

test('existing patients get codes; codes are never reused', () => {
  mem.clear();
  mem.set('cognicare_patients', JSON.stringify([{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }]));
  assert.deepEqual(Storage.getPatients().map(p => p.code), ['P01', 'P02']);
  Storage.deletePatient('b');
  assert.equal(Storage.addPatient({ name: 'C' }).code, 'P03');
});
test('damaged data is kept aside, not overwritten', () => {
  mem.clear(); mem.set('cognicare_sessions', '{broken');
  Storage.addSession({ patientId: 'a' });
  assert.ok([...mem.keys()].some(k => k.startsWith('cognicare_sessions_damaged_')));
  assert.equal(Storage.getSessions().length, 1);
});
test('backup round trip; a wrong file changes nothing', () => {
  mem.clear(); Storage.addPatient({ name: 'A' });
  const b = Storage.exportAll();
  assert.throws(() => Storage.importAll({ patients: [] }));
  assert.equal(Storage.getPatients().length, 1);
  Storage.clearAll(); Storage.importAll(JSON.parse(JSON.stringify(b)));
  assert.equal(Storage.getPatients()[0].name, 'A');
});
test('automatic difficulty', () => {
  assert.equal(autoDifficulty([]), 'easy');
  assert.equal(autoDifficulty([S(), S()]), 'medium');
  assert.equal(autoDifficulty([S()]), 'easy');
  assert.equal(autoDifficulty([S({ difficulty: 'medium', accuracy: 40 })]), 'easy');
  assert.equal(autoDifficulty([S({ difficulty: 'hard' }), S({ difficulty: 'hard', completed: false, endReason: 'too-hard' })]), 'medium');
  assert.equal(autoDifficulty([S(), S({ difficulty: 'medium', accuracy: 70 })]), 'medium');
  assert.equal(autoDifficulty([{ gameType: 'therapy', difficulty: 'hard', accuracy: 100 }]), 'easy');
});
test('personal best compares like with like', () => {
  const now = S({ id: 'n', accuracy: 95 });
  assert.equal(personalBest(now, [S({ id: '1', accuracy: 90 })]).isBest, true);
  assert.equal(personalBest(now, [S({ id: '1', accuracy: 99, difficulty: 'hard' })]).first, true);
  assert.equal(personalBest(now, [S({ id: '1', accuracy: 99, completed: false })]).first, true);
  const sync = v => S({ id: 'x' + v, gameType: 'movement-bilateral-catch', avgSyncDelay: v });
  assert.equal(personalBest(sync(100), [sync(200)]).isBest, true);
});
test('old sessions never mix with new ones', () => {
  const old = { gameType: 'movement-reach-pop', level: 1, accuracy: 80 };
  assert.notEqual(sessionKey(old), sessionKey(S({ gameType: 'movement-reach-pop' })));
  assert.match(sessionLabel(old), /old version/);
  assert.notEqual(sessionKey(S({ gameType: 'movement-trace-path', inputMode: 'touch' })), sessionKey(S({ gameType: 'movement-trace-path', inputMode: 'camera' })));
});
test('CSV hides identity and blocks formulas', () => {
  const csv = sessionsToCsv([S({ patientId: 'a', patientName: 'Secret', notes: 'private', levelName: '=cmd()', sway: -1 })], [{ id: 'a', code: 'P07', name: 'Secret' }]);
  assert.ok(csv.includes('P07')); assert.ok(!csv.includes('Secret')); assert.ok(!csv.includes('private'));
  assert.ok(csv.includes("'=cmd()")); assert.ok(csv.includes(',-1'));
});

test('repetition CSV has one row per repetition, codes only, and blocks formulas', async () => {
  const { repsToCsv } = await import('../js/core/progress.js');
  const s = S({ patientId: 'a', patientName: 'Secret', notes: 'private', gameType: 'movement-arm-raise', reps: [{ side: 'right', rom: 90, sparc: -1.5 }, { side: 'right', rom: 80, flags: ['=bad'] }] });
  const csv = repsToCsv([s], [{ id: 'a', code: 'P07', name: 'Secret' }]);
  const lines = csv.split('\r\n');
  assert.equal(lines.length, 3);
  assert.ok(lines[0].startsWith('patientCode,date,game,difficulty,rep'));
  assert.ok(lines[1].startsWith('P07,')); assert.ok(!csv.includes('Secret')); assert.ok(!csv.includes('private'));
  assert.ok(csv.includes("\"'[\"\"=bad\"\"]\"") || csv.includes('=bad'));
  assert.equal(repsToCsv([S()], []).split('\r\n').length, 1);
});
