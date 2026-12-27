import test from 'node:test';
import assert from 'node:assert/strict';
import { appendJournalEntry, buildParameterReplayJournal, CAMERA_WHEEL_MODE_OPTIONS, createCameraViews, createOrbitCameraParams, DEFAULT_ORBIT_CAMERA_PARAMS, DEFAULT_SIMULATOR_CAMERA_CONFIGURATION, deletePresetLibrary, easeCameraFocus, getCameraFocusPose, parameterLogCategory, parseParameterEditLogYaml, parseSimulatorJson, readPresetLibrary, rewindJournal, serializeParameterEditLog, snapshotAtJournalTime, writePresetLibrary } from './simulator-base.js';

function createStorage() {
  const values = new Map();
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: (key) => values.delete(key)
  };
}

test('shared camera helpers retain presets, targets, and overrideable orbit parameters', () => {
  const attractorViews = createCameraViews();
  assert.deepEqual(attractorViews.find((view) => view.id === 'ortho1').position, [12, 12, 20]);
  assert.deepEqual(attractorViews.find((view) => view.id === 'top').position, [0, 24, 0]);
  assert.deepEqual(attractorViews.find((view) => view.id === 'top').up, [0, 0, -1]);
  assert.deepEqual(attractorViews.find((view) => view.id === 'bottom').position, [0, -24, 0]);
  assert.deepEqual(attractorViews.find((view) => view.id === 'bottom').up, [0, 0, 1]);
  const subwayViews = createCameraViews({ target: [0, 3, 0], distance: 61, frontDistance: 72, frontDirection: -1, ortho1Offset: [41, 35, 48], ortho2Offset: [-41, 35, -48] });
  assert.deepEqual(subwayViews.find((view) => view.id === 'front').position, [0, 3, -72]);
  assert.deepEqual(subwayViews.find((view) => view.id === 'left').position, [-61, 3, 0]);
  assert.deepEqual(subwayViews.find((view) => view.id === 'top').position, [0, 64, 0]);
  assert.deepEqual(createOrbitCameraParams().target, DEFAULT_ORBIT_CAMERA_PARAMS.target);
  assert.deepEqual(createOrbitCameraParams({ minDistance: 5, target: [1, 2, 3] }), { ...DEFAULT_ORBIT_CAMERA_PARAMS, minDistance: 5, target: [1, 2, 3] });
  assert.equal(DEFAULT_SIMULATOR_CAMERA_CONFIGURATION.cameraFov, 25);
  assert.deepEqual(CAMERA_WHEEL_MODE_OPTIONS.map(({ value, label }) => [value, label]), [['zoom', 'Zoom'], ['dolly', 'Move camera']]);
});

test('camera focus pose preserves viewing direction and uses eased endpoints', () => {
  const pose = getCameraFocusPose([0, 0, 10], [0, 0, 0], [1, 2, 3], 2);
  assert.deepEqual(pose, { target: [1, 2, 3], position: [1, 2, 5] });
  assert.equal(easeCameraFocus(0), 0);
  assert.equal(easeCameraFocus(1), 1);
  assert.equal(easeCameraFocus(0.5), 0.875);
});

test('camera focus falls back for coincident poses and clamps progress and distance', () => {
  const pose = getCameraFocusPose([1, 1, 1], [1, 1, 1], [2, 3, 4], Number.NaN);
  assert.ok(Math.abs(Math.hypot(
    pose.position[0] - pose.target[0],
    pose.position[1] - pose.target[1],
    pose.position[2] - pose.target[2]
  ) - 1) < 1e-12);
  assert.deepEqual(getCameraFocusPose([0, 0, 2], [0, 0, 0], [0, 0, 0], 0).position, [0, 0, 1]);
  assert.equal(easeCameraFocus(-1), 0);
  assert.equal(easeCameraFocus(2), 1);
});

test('preset storage preserves defaults and round-trips simulator snapshots', () => {
  const storage = createStorage();
  const defaults = { Default: { value: 1 } };
  assert.deepEqual(readPresetLibrary(storage, 'presets', defaults), defaults);
  assert.equal(writePresetLibrary(storage, 'presets', { ...defaults, Saved: { value: 2 } }), true);
  assert.deepEqual(readPresetLibrary(storage, 'presets', defaults), { ...defaults, Saved: { value: 2 } });
  assert.equal(deletePresetLibrary(storage, 'presets'), true);
  assert.deepEqual(readPresetLibrary(storage, 'presets', defaults), defaults);
});

test('preset storage safely falls back on malformed data and storage exceptions', () => {
  const defaults = { Default: { value: 1 } };
  assert.deepEqual(readPresetLibrary({ getItem: () => '[]' }, 'presets', defaults), defaults);
  assert.deepEqual(readPresetLibrary({ getItem: () => '{invalid' }, 'presets', defaults), defaults);
  assert.deepEqual(readPresetLibrary({ getItem: () => { throw new Error('unavailable'); } }, 'presets', defaults), defaults);
  assert.equal(writePresetLibrary({ setItem: () => { throw new Error('full'); } }, 'presets', {}), false);
  assert.equal(deletePresetLibrary({ removeItem: () => { throw new Error('unavailable'); } }, 'presets'), false);
  assert.equal(writePresetLibrary(undefined, 'presets', {}), true);
  assert.equal(deletePresetLibrary(undefined, 'presets'), true);
});

test('preset JSON accepts objects and rejects invalid simulator shapes', () => {
  assert.deepEqual(parseSimulatorJson('{"waves":[]}'), { waves: [] });
  assert.throws(() => parseSimulatorJson(''), SyntaxError);
  assert.throws(() => parseSimulatorJson('[]'), /JSON object/);
  assert.throws(() => parseSimulatorJson('null'), /JSON object/);
});

test('parameter edit log serialization always produces parseable YAML', () => {
  const emptyYaml = serializeParameterEditLog(undefined);
  assert.deepEqual(parseParameterEditLogYaml(emptyYaml), []);
  const log = [{ sequence: 1, type: 'parameter-edit', path: 'waves[0].amplitude', value: 0.8 }];
  assert.deepEqual(parseParameterEditLogYaml(serializeParameterEditLog(log)), log);
  assert.throws(() => parseParameterEditLogYaml('key: value'), /YAML sequence/);
});

test('journal helpers append entries and resolve the latest snapshot at a time', () => {
  const initial = [{ time: 0, snapshot: { value: 1 } }];
  const journal = appendJournalEntry(initial, { time: 25, path: 'value', value: 2, snapshot: { value: 2 } });
  assert.deepEqual(rewindJournal(journal), initial);
  assert.equal(rewindJournal(initial), initial);
  assert.equal(snapshotAtJournalTime(journal, 24), initial[0].snapshot);
  assert.equal(snapshotAtJournalTime(journal, 25), journal[1].snapshot);
  assert.equal(snapshotAtJournalTime(journal, -1), null);
});

test('parameter log replay builds a time-ordered complete journal and filters categories', () => {
  const initial = { physics: { strength: 1 }, particleSize: 0.1, cameraPosX: 0 };
  const log = [
    { sequence: 1, type: 'parameter-edit', path: 'physics.strength', oldValue: 1, newValue: 2, offsetMs: 45 },
    { sequence: 2, type: 'parameter-edit', path: 'particleSize', oldValue: 0.1, newValue: 0.2, offsetMs: 20 },
    { sequence: 3, type: 'parameter-edit', path: 'cameraPosX', oldValue: 0, newValue: 5, offsetMs: 30 }
  ];
  const all = buildParameterReplayJournal(initial, log);
  assert.deepEqual(all.map(({ time }) => time), [0, 20, 30, 45]);
  assert.deepEqual(all.at(-1).snapshot, { physics: { strength: 2 }, particleSize: 0.2, cameraPosX: 5 });
  const filtered = buildParameterReplayJournal(initial, log, { ignoreVisualization: true, ignoreCamera: true });
  assert.deepEqual(filtered.map(({ time }) => time), [0, 45]);
  assert.deepEqual(filtered.at(-1).snapshot, { physics: { strength: 2 }, particleSize: 0.1, cameraPosX: 0 });
  assert.equal(parameterLogCategory('detectorBrightness'), 'visualization');
  assert.equal(parameterLogCategory('cameraTargetX'), 'camera');
});

test('parameter replay applies added and removed fields with explicit existence metadata', () => {
  const journal = buildParameterReplayJournal({ a: 1, b: 2 }, [
    { type: 'parameter-edit', path: 'a', oldValue: 1, newValue: null, newExists: false, offsetMs: 5 },
    { type: 'parameter-edit', path: 'c', oldValue: null, newValue: 3, newExists: true, offsetMs: 10 }
  ]);
  assert.deepEqual(journal.at(-1).snapshot, { b: 2, c: 3 });
});

test('parameter replay seeds its initial state from the first old value for each path', () => {
  const journal = buildParameterReplayJournal({ strength: 99 }, [
    { type: 'parameter-edit', path: 'strength', oldValue: 3, newValue: 4, oldExists: true, newExists: true, offsetMs: 8 }
  ]);
  assert.equal(journal[0].snapshot.strength, 3);
  assert.equal(journal.at(-1).snapshot.strength, 4);
});

test('parameter replay accepts older value-only logs and derives offsets from timestamps', () => {
  const journal = buildParameterReplayJournal({ value: 0 }, [
    { type: 'parameter-edit', sequence: 2, path: 'value', value: 3, at: '2026-10-02T00:00:00.025Z' },
    { type: 'parameter-edit', sequence: 1, path: 'value', value: 2, at: '2026-10-02T00:00:00.010Z' }
  ]);
  assert.deepEqual(journal.map(({ time }) => time), [0, 0, 15]);
  assert.equal(journal.at(-1).snapshot.value, 3);
});

test('parameter replay supports additions without sequence numbers at equal timestamps', () => {
  const journal = buildParameterReplayJournal({}, [
    { type: 'parameter-edit', path: 'first', oldValue: 1, oldExists: false, newValue: 2, newExists: true, offsetMs: 0 },
    { type: 'parameter-edit', path: 'second', oldValue: 3, oldExists: false, newValue: 4, newExists: true, offsetMs: 0 }
  ]);
  assert.deepEqual(journal[0].snapshot, {});
  assert.deepEqual(journal.at(-1).snapshot, { first: 2, second: 4 });
});

test('parameter replay uses sequence ordering when edits share a timestamp', () => {
  const journal = buildParameterReplayJournal({}, [
    { type: 'parameter-edit', path: 'second', value: 2, offsetMs: 0, sequence: 2 },
    { type: 'parameter-edit', path: 'first', value: 1, offsetMs: 0, sequence: 1 }
  ]);
  assert.deepEqual(journal.at(-1).snapshot, { first: 1, second: 2 });
});

test('parameter replay ignores malformed records and replays valid changes without timestamps', () => {
  const journal = buildParameterReplayJournal({ value: 0 }, [
    null,
    { type: 'other', path: 'value', value: 1 },
    { type: 'parameter-edit', path: 3, value: 2 },
    { type: 'parameter-edit', path: 'value', value: 4, at: 'invalid-date' }
  ]);
  assert.deepEqual(journal.map(({ time }) => time), [0, 0]);
  assert.equal(journal.at(-1).snapshot.value, 4);
});