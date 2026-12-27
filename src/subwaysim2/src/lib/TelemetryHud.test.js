import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeTelemetryHudConfig,
  normalizeTelemetryTone,
  validateTelemetryHudItems
} from './telemetry-hud.js';

test('normalizeTelemetryTone maps ok/warn/error aliases and drops unknown tones', () => {
  assert.equal(normalizeTelemetryTone('safe'), 'safe');
  assert.equal(normalizeTelemetryTone('ok'), 'safe');
  assert.equal(normalizeTelemetryTone('warning'), 'warning');
  assert.equal(normalizeTelemetryTone('warn'), 'warning');
  assert.equal(normalizeTelemetryTone('danger'), 'danger');
  assert.equal(normalizeTelemetryTone('error'), 'danger');
  assert.equal(normalizeTelemetryTone('unknown'), undefined);
  assert.equal(normalizeTelemetryTone(undefined), undefined);
});

test('normalizeTelemetryHudConfig clamps opacity and normalizes layout/dock flags', () => {
  assert.deepEqual(normalizeTelemetryHudConfig(), {
    layout: 'overlay',
    visible: true,
    compact: false,
    opacity: 1,
    dock: 'top'
  });
  assert.deepEqual(
    normalizeTelemetryHudConfig({ layout: 'inline', visible: false, compact: true, opacity: 0.05, dock: 'bottom' }),
    { layout: 'inline', visible: false, compact: true, opacity: 0.2, dock: 'bottom' }
  );
  assert.equal(normalizeTelemetryHudConfig({ opacity: 2.5 }).opacity, 1);
  assert.equal(normalizeTelemetryHudConfig({ opacity: Number.NaN }).opacity, 1);
  assert.equal(normalizeTelemetryHudConfig({ layout: 'floating' }).layout, 'overlay');
});

test('validateTelemetryHudItems filters invalid entries and normalizes fields', () => {
  const result = validateTelemetryHudItems([
    null,
    { label: 'Missing value' },
    { id: 'crow', label: 'CROW Length', value: '24.0 mm', tone: 'ok' },
    { label: 'Power', value: 105.5, tone: 'warn' }
  ]);
  assert.deepEqual(result, [
    { id: 'crow', label: 'CROW Length', value: '24.0 mm', tone: 'safe' },
    { id: 'Power', label: 'Power', value: '105.5', tone: 'warning' }
  ]);
  assert.deepEqual(validateTelemetryHudItems(null), []);
});
