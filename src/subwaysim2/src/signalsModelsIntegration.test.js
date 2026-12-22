import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  DEFAULT_FIELD_MECHANICS,
  FIELD_MODEL_OPTIONS,
  FLUID_MODEL_OPTIONS,
  QUANTUM_TRANSPORT_OPTIONS,
  WAVE_EVOLUTION_OPTIONS,
  evaluateFieldModel,
} from './mechanicsModels.js';
import { AMPLITUDE_GRAVITY_MODES } from './amplitudeGravityModel.js';
import { QUANTUM_CIRCUIT_MODELS } from './quantumCircuitModel.js';
import { OAM_OPERATOR_OPTIONS, getQuantumOperatorMatrix } from './oamSolitonModel.js';
import { FRC_CONFIGURATIONS, calculateFrcModel } from './frcModel.js';
import { THERMAL_FLUID_OPTIONS, calculateThermalLoop } from './thermalLoopModel.js';
import { RAIL_HEAT_MODELS, createRailHeatState, stepRailHeatState } from './railHeatModel.js';
import { RAIL_TIE_FORMULATIONS, estimateRailTieResponse } from './railTieModel.js';
import { HALBACH_ARRANGEMENT_OPTIONS, calculateHalbachMotorState } from './halbachMotorModel.js';
import { WAVE_SIGNALS_MODELS, PHASE_MODES } from './waveModel.js';
import { FTLE_FLOW_PRESETS, velocityAt } from './ftleModel.js';
import { SIGNAL_EVENT_PRESETS, generateIqSignal, demodulateIq } from './phaseSignalModel.js';
import { TWISTOR_MODEL_OPTIONS } from './twistorModel.js';
import {
  PARTICLEWAVEFLUID_TO_SIGNALS_SPEC,
  SIGNALS_MODEL_OPTIONS_BY_SIMULATOR,
  TURNER_GRAVITY_MODEL_OPTIONS,
} from './lib/signalsSimultrWasmAdapter.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const defaultsPath = path.resolve(__dirname, '../docs/schemas/simulators.defaults.json');

test('all 19 simulator schema keys match PARTICLEWAVEFLUID_TO_SIGNALS_SPEC and have unique options', () => {
  const defaults = JSON.parse(fs.readFileSync(defaultsPath, 'utf8'));
  const schemaKeys = Object.keys(defaults).sort();
  assert.equal(schemaKeys.length, 19);
  assert.deepEqual(Object.keys(PARTICLEWAVEFLUID_TO_SIGNALS_SPEC).sort(), schemaKeys);
  assert.deepEqual(Object.keys(SIGNALS_MODEL_OPTIONS_BY_SIMULATOR).sort(), schemaKeys);

  for (const [name, list] of [
    ['FIELD_MODEL_OPTIONS', FIELD_MODEL_OPTIONS],
    ['AMPLITUDE_GRAVITY_MODES', AMPLITUDE_GRAVITY_MODES],
    ['FLUID_MODEL_OPTIONS', FLUID_MODEL_OPTIONS],
    ['QUANTUM_TRANSPORT_OPTIONS', QUANTUM_TRANSPORT_OPTIONS],
    ['WAVE_EVOLUTION_OPTIONS', WAVE_EVOLUTION_OPTIONS],
    ['QUANTUM_CIRCUIT_MODELS', QUANTUM_CIRCUIT_MODELS],
    ['OAM_OPERATOR_OPTIONS', OAM_OPERATOR_OPTIONS],
    ['THERMAL_FLUID_OPTIONS', THERMAL_FLUID_OPTIONS],
    ['RAIL_HEAT_MODELS', RAIL_HEAT_MODELS],
    ['RAIL_TIE_FORMULATIONS', RAIL_TIE_FORMULATIONS],
    ['HALBACH_ARRANGEMENT_OPTIONS', HALBACH_ARRANGEMENT_OPTIONS],
    ['WAVE_SIGNALS_MODELS', WAVE_SIGNALS_MODELS],
    ['FTLE_FLOW_PRESETS', FTLE_FLOW_PRESETS],
    ['SIGNAL_EVENT_PRESETS', SIGNAL_EVENT_PRESETS],
    ['TWISTOR_MODEL_OPTIONS', TWISTOR_MODEL_OPTIONS],
  ]) {
    const values = list.map((item) => item.value);
    assert.equal(new Set(values).size, values.length, `Duplicate value in ${name}`);
  }
  assert.equal(PHASE_MODES.length, 8);
});

test('Signals.DDF MovingSheath jamming is monotone and reciprocal to mobility', () => {
  const slow = evaluateFieldModel('signals-ddf', { radius: 2, speed: 1.0, magnitude: 4 }, { ...DEFAULT_FIELD_MECHANICS, speedLimit: 8 });
  const fast = evaluateFieldModel('signals-ddf', { radius: 2, speed: 6.4, magnitude: 4 }, { ...DEFAULT_FIELD_MECHANICS, speedLimit: 8 });
  assert.ok(fast.gammaPhi > slow.gammaPhi);
  assert.ok(fast.mobility < slow.mobility);
  assert.ok(Math.abs(fast.gammaPhi * fast.mobility - 1) < 1e-12);
  assert.equal(slow.activeRadiationEta, 0);
  assert.equal(fast.activeRadiationEta, 0);
  assert.equal(TURNER_GRAVITY_MODEL_OPTIONS.length, 11);
});

test('OAM Fredkin swaps encoded bits 1<->2 and all-optical-lif stays strictly unitary', () => {
  const fredkin = getQuantumOperatorMatrix('fredkin-cswap', { quditDimension: 4 });
  // Control rail = 1 (offset 4): level 1 (idx 5) <-> level 2 (idx 6), level 0 (idx 4) & 3 (idx 7) fixed
  assert.equal(fredkin[6][5].re, 1);
  assert.equal(fredkin[5][6].re, 1);
  assert.equal(fredkin[4][4].re, 1);
  assert.equal(fredkin[7][7].re, 1);

  const lif = getQuantumOperatorMatrix('all-optical-lif', { angleRadians: 1.2 });
  assert.ok(Math.abs(lif[0][0].re ** 2 + lif[0][0].im ** 2 - 1) < 1e-12);
  assert.ok(Math.abs(lif[1][1].re ** 2 + lif[1][1].im ** 2 - 1) < 1e-12);
  assert.ok(Math.abs(lif[1][1].im) > 0.1);
});

test('FRC Signals 3D reactor configs obey field reversal vs tokamak guide field', () => {
  const frc = calculateFrcModel({ configuration: 'signalsFusionFrc3d' });
  const tok = calculateFrcModel({ configuration: 'signalsFusionTokamak3d' });
  const mir = calculateFrcModel({ configuration: 'signalsFusionMirror3d' });
  assert.equal(frc.reversedField, true);
  assert.ok(frc.axialField < 0);
  assert.equal(tok.reversedField, false);
  assert.ok(tok.axialField > 0);
  assert.equal(mir.reversedField, true);
  for (const m of [frc, tok, mir]) {
    assert.ok(m.confinement >= 0 && m.confinement <= 1);
    assert.ok(m.stability >= 0 && m.stability <= 1);
  }
});

test('ThermalLoop, RailHeat hyperbolic G-DDF-TEM, RailTie, and Halbach cylinder deliver distinct physics', () => {
  const gddfLoop = calculateThermalLoop({ fluidId: 'gddfTemCattaneo', itLoadMW: 1, temperatureRiseC: 10 });
  const hpbhLoop = calculateThermalLoop({ fluidId: 'superHpbhCop', itLoadMW: 1, temperatureRiseC: 10 });
  assert.ok(Number.isFinite(gddfLoop.pumpPowerW) && gddfLoop.pumpPowerW > 0);
  assert.ok(Number.isFinite(hpbhLoop.pumpPowerW) && hpbhLoop.pumpPowerW > 0);

  const sDdf = createRailHeatState({ nodes: 21, length: 4 });
  const sHyp = createRailHeatState({ nodes: 21, length: 4 });
  stepRailHeatState(sDdf, 1.5, { model: 'ddf', heatPower: 25000, relaxationTime: 2.0 });
  stepRailHeatState(sDdf, 1.5, { model: 'ddf', heatPower: 25000, relaxationTime: 2.0 });
  stepRailHeatState(sHyp, 1.5, { model: 'signals-cattaneo-gddf-tem', heatPower: 25000, relaxationTime: 2.0 });
  stepRailHeatState(sHyp, 1.5, { model: 'signals-cattaneo-gddf-tem', heatPower: 25000, relaxationTime: 2.0 });
  const maxTempDdf = Math.max(...sDdf.temperatures);
  const maxTempHyp = Math.max(...sHyp.temperatures);
  assert.ok(Number.isFinite(maxTempHyp) && maxTempHyp > 20);
  assert.ok(Math.abs(maxTempHyp - maxTempDdf) > 1e-6);

  const vitrimer = estimateRailTieResponse({ material: 'd-vitrimer-cermet' });
  const fe16n2 = estimateRailTieResponse({ material: 'fe16n2-magnet-tie' });
  assert.ok(fe16n2.deflectionMm < vitrimer.deflectionMm);

  const halbachStd = calculateHalbachMotorState({ arrangement: 'halbach' }, 0);
  const halbachCyl = calculateHalbachMotorState({ arrangement: 'halbach-cylinder-3d' }, 0);
  assert.ok(Math.abs(halbachCyl.coilSideFluxT / halbachStd.coilSideFluxT - Math.SQRT2) < 1e-9);
});

test('FTLE dual-schubert-qfim scales by 4/(1+r^2) and PhaseSignal murch-homodyne-lock shifts phase', () => {
  const vOrigin = velocityAt('dual-schubert-qfim', [0.001, 0], 0, { rate: 1.0 });
  const vSaddle = velocityAt('saddle', [0.001, 0], 0, { rate: 1.0 });
  assert.ok(Math.abs(vOrigin[0] / vSaddle[0] - 4.0) < 1e-4);
  const vFar = velocityAt('dual-schubert-qfim', [2, 0], 0, { rate: 1.0 });
  const vFarSaddle = velocityAt('saddle', [2, 0], 0, { rate: 1.0 });
  assert.ok(Math.abs(vFar[0] / vFarSaddle[0] - 0.8) < 1e-9);

  const clean = demodulateIq(generateIqSignal({ preset: 'clean', noise: 0, sampleRate: 200, duration: 1 }));
  const murch = demodulateIq(generateIqSignal({ preset: 'murch-homodyne-lock', noise: 0, sampleRate: 200, duration: 1 }));
  assert.ok(Math.abs(murch.residualPhase[0] - clean.residualPhase[0]) > 1.0);
});
