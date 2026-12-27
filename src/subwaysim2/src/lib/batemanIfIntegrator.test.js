import assert from 'node:assert/strict';
import test from 'node:test';
import {
  batemanDecayFactor,
  stepBatemanIfModes,
  stepIncompressibleBatemanIf4ViaWasm,
  stokesAcousticAttenuationRate,
  taylorGreenDecayFactor
} from './batemanIfIntegrator.js';

test('Bateman-IF remains strictly bounded past explicit viscous CFL (nu*k^2*dt = 2.56 > 2)', () => {
  const factor = batemanDecayFactor(0.16, 16, 1.0); // 2.56
  assert.ok(factor > 0 && factor < 1, `expected (0, 1), got ${factor}`);
  assert.ok(Math.abs(factor - Math.exp(-2.56)) < 1e-15);

  const out = stepBatemanIfModes([1, 0.5, -0.25], [1, 4, 8], 0.1, 1.0, 3);
  assert.ok(Math.abs(out[0] - Math.exp(-0.3)) < 1e-15);
  assert.ok(Math.abs(out[1] - 0.5 * Math.exp(-4.8)) < 1e-15);
  assert.ok(Math.abs(out[2] - (-0.25 * Math.exp(-19.2))) < 1e-15);
});

test('Taylor-Green Bateman fallback enforces Ch. 2 = 0 and exact enstrophy ratio', () => {
  const res = stepIncompressibleBatemanIf4ViaWasm(null, { u0: 1.2, nu: 0.05, kMode: 2, dt: 0.1, steps: 5 });
  assert.equal(res.backend, 'js-fallback');
  assert.equal(res.ch2_osmotic_energy, 0);
  assert.equal(res.max_divergence, 0);
  assert.ok(Math.abs(res.enstrophy - 2 * 4 * res.kinetic_energy) < 1e-15);
  assert.ok(Math.abs(taylorGreenDecayFactor(0.05, 2, 0.5) - Math.exp(-0.2)) < 1e-15);
  assert.ok(stokesAcousticAttenuationRate(0.04, 3.0) < 0);
});

test('Bateman helpers clamp invalid decay inputs and preserve modes for zero duration', () => {
  assert.equal(batemanDecayFactor(Number.NaN, -1, 0), 1);
  assert.equal(batemanDecayFactor(0.1, Number.NaN, 1), 1);
  assert.equal(Math.abs(stokesAcousticAttenuationRate(Number.NaN, Number.NaN)), 0);
  assert.deepEqual(stepBatemanIfModes([1, -2], [1, 3], 0.2, 0), new Float64Array([1, -2]));
  assert.deepEqual(stepBatemanIfModes([1, -2], [1, 3], 0.2, 1, 0), new Float64Array([1, -2]));
});

test('Bateman WASM adapter uses its available implementation', () => {
  const wasmModule = {
    simultr_ns_incompressible_step_bateman_if4_json: () => JSON.stringify({ backend: 'wasm', time: 1 })
  };
  assert.deepEqual(stepIncompressibleBatemanIf4ViaWasm(wasmModule), { backend: 'wasm', time: 1 });
});
