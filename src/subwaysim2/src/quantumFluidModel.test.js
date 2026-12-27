import assert from 'node:assert/strict';
import test from 'node:test';
import {
  compareQuantumHydrodynamicDensity,
  createEulerKortewegState,
  createQuantumState,
  quantumDiagnostics,
  quantumObservables,
  stepEulerKorteweg,
  stepGrossPitaevskii
} from './quantumFluidModel.js';

test('plane wave preserves norm and energy under split-step evolution', () => {
  const state = createQuantumState({ size: 16, preset: 'plane-wave', interaction: 0.4 });
  const initial = quantumDiagnostics(state);
  for (let step = 0; step < 40; step += 1) stepGrossPitaevskii(state, 0.01);
  const final = quantumDiagnostics(state, initial);
  assert.ok(Math.abs(final.normDrift) < 1e-11);
  assert.ok(Math.abs(final.energyDrift) < 1e-9);
});

test('stationary vortex carries nonzero integer phase winding', () => {
  const state = createQuantumState({ size: 32, preset: 'vortex' });
  const diagnostics = quantumDiagnostics(state);
  assert.ok(diagnostics.vortices.some(({ charge }) => Math.abs(charge) === 1));
});

test('vortex charge, core radius, and center change the initialized field', () => {
  const defaultVortex = createQuantumState({ size: 32, preset: 'vortex' });
  const doubleVortex = createQuantumState({ size: 32, preset: 'vortex', vortexCharge: 2 });
  const counterVortex = createQuantumState({ size: 32, preset: 'vortex', vortexCharge: -1 });
  const widerCore = createQuantumState({ size: 32, preset: 'vortex', vortexCoreRadius: 1.5 });
  const offsetVortex = createQuantumState({ size: 32, preset: 'vortex', vortexCenterX: 1.5, vortexCenterY: -0.75 });
  const sampleIndex = 18 * defaultVortex.size + 18;
  const phaseAtSample = (state) => Math.atan2(state.imaginary[sampleIndex], state.real[sampleIndex]);

  assert.notEqual(phaseAtSample(doubleVortex), phaseAtSample(defaultVortex));
  assert.notEqual(phaseAtSample(counterVortex), phaseAtSample(defaultVortex));
  assert.notDeepEqual(widerCore.real, defaultVortex.real);
  assert.notDeepEqual(offsetVortex.imaginary, defaultVortex.imaginary);
});

test('free packet disperses while preserving norm', () => {
  const state = createQuantumState({ size: 32, preset: 'packet', interaction: 0 });
  const initial = quantumDiagnostics(state);
  const initialPeak = Math.max(...initial.observables.density);
  for (let step = 0; step < 80; step += 1) stepGrossPitaevskii(state, 0.01);
  const final = quantumDiagnostics(state, initial);
  assert.ok(Math.max(...final.observables.density) < initialPeak);
  assert.ok(Math.abs(final.normDrift) < 1e-10);
});

test('Madelung observables remain finite at vacuum nodes', () => {
  const state = createQuantumState({ size: 16, preset: 'packet' });
  state.real[0] = 0;
  state.imaginary[0] = 0;
  const observables = quantumObservables(state);
  for (const field of [observables.currentX, observables.currentY, observables.quantumPressure]) {
    field.forEach((value) => assert.ok(Number.isFinite(value)));
  }
});

test('Euler-Korteweg reference advances independently from the same initial state', () => {
  const quantum = createQuantumState({ size: 16, preset: 'packet', interaction: 0.3 });
  const hydrodynamic = createEulerKortewegState(quantum);
  stepGrossPitaevskii(quantum, 0.002);
  stepEulerKorteweg(hydrodynamic, 0.002);
  const comparison = compareQuantumHydrodynamicDensity(quantum, hydrodynamic);
  assert.ok(Number.isFinite(comparison.rmsDifference));
  assert.ok(comparison.maximumDifference >= 0);
});

test('Euler-Korteweg reference remains finite around a vortex vacuum core', () => {
  const quantum = createQuantumState({ size: 32, preset: 'vortex', interaction: 0.8 });
  const hydrodynamic = createEulerKortewegState(quantum);
  for (let step = 0; step < 400; step += 1) stepEulerKorteweg(hydrodynamic, 0.002);
  for (const field of [hydrodynamic.density, hydrodynamic.velocityX, hydrodynamic.velocityY]) {
    field.forEach((value) => assert.ok(Number.isFinite(value)));
  }
});

test('Euler-Korteweg acceleration sanitizes a non-finite intermediate velocity', () => {
  const state = createEulerKortewegState(createQuantumState({ size: 8, preset: 'plane-wave' }));
  state.velocityX[0] = Number.NaN;
  state.velocityY[0] = Number.NaN;
  stepEulerKorteweg(state, 0.01);
  assert.ok([...state.velocityX, ...state.velocityY].every(Number.isFinite));
});

test('quantum fluid rejects invalid grid sizes and falls back for non-finite vortex settings', () => {
  assert.throws(() => createQuantumState({ size: 3 }), /power of two/);
  const state = createQuantumState({
    size: 8,
    preset: 'vortex',
    vortexCharge: Number.NaN,
    vortexCoreRadius: Number.NaN,
    vortexCenterX: Number.NaN,
    vortexCenterY: Number.NaN
  });
  assert.ok([...state.real, ...state.imaginary].every(Number.isFinite));
});

test('counter-propagating packet initialization produces a finite collision field', () => {
  const collision = createQuantumState({ size: 16, preset: 'collision' });
  const packet = createQuantumState({ size: 16, preset: 'packet' });
  assert.ok([...collision.real, ...collision.imaginary].every(Number.isFinite));
  assert.notDeepEqual(collision.real, packet.real);
  assert.notDeepEqual(collision.imaginary, packet.imaginary);
});