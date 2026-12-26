import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';

import {
  PARTICLEWAVEFLUID_TO_SIGNALS_CLUSTER_MAP,
  PARTICLEWAVEFLUID_TO_SIGNALS_SPEC,
  SIGNALS_MODEL_OPTIONS_BY_SIMULATOR,
  createSignalsSimultrAdapter,
  evaluateCayleyShadowNorm,
  evaluateDualSchubertGr24Pairing,
  evaluateQuadraticIrScreening,
  evaluateSignalsModelForSimulator,
  evaluateTurnerModel17Transfer,
  evaluateTurnerModel18AuditViaWasm,
  getTurnerModel17BranchMetadata,
  isSwirlModeAdmissibleViaWasm
} from './signalsSimultrWasmAdapter.js';

const SIMULATORS_DEFAULTS = JSON.parse(
  fs.readFileSync(new URL('../../docs/schemas/simulators.defaults.json', import.meta.url), 'utf8')
);

test('all 19 particlewavefluid simulators map to verified Signals Rust/Lean modules', () => {
  const schemaKeys = Object.keys(SIMULATORS_DEFAULTS);
  assert.equal(schemaKeys.length, 19);
  for (const key of schemaKeys) {
    assert.ok(key in PARTICLEWAVEFLUID_TO_SIGNALS_SPEC, `missing Signals mapping for ${key}`);
    const out = evaluateSignalsModelForSimulator(key, SIMULATORS_DEFAULTS[key]);
    assert.equal(out.simulatorId, key);
    assert.equal(out.backend, 'signals-js-fallback');
    assert.ok(out.rustModule.endsWith('.rs'));
    assert.ok(out.leanModule.startsWith('Signals.'));
    assert.ok(out.summaryVector.length >= 2, `expected >= 2 numeric metrics for ${key}`);
    for (const v of out.summaryVector) {
      assert.ok(Number.isFinite(v), `non-finite metric for ${key}: ${v}`);
    }
  }
  assert.throws(() => evaluateSignalsModelForSimulator('nonexistent_sim'), RangeError);
});

test('signalsSimultrWasmAdapter fallback matches Lean-verified Signals check figures', () => {
  const adapter = createSignalsSimultrAdapter(null);
  assert.equal(adapter.backend, 'signals-js-fallback');

  assert.ok(Math.abs(adapter.mnaDividerDc(5.0, 1000.0, 1000.0) - 2.5) < 1e-12);

  const passive = adapter.mnaRtdSaNode({ gPos: 0.3, gNdr: 0.1, iPulse: 0.0 });
  const ndr = adapter.mnaRtdSaNode({ gPos: 0.1, gNdr: 0.3, iPulse: 2.0 });
  assert.ok(passive.g_rtd_eff > 0 && ndr.g_rtd_eff < 0);
  assert.ok(ndr.t_sa > passive.t_sa);
  assert.ok(ndr.v_node2 > passive.v_node2);

  const plan = adapter.cncRepeaterPlan(10_000, 0.005, 0.05);
  assert.ok(Math.abs(plan.maxSpacingM - 10.0) < 1e-12);
  assert.equal(plan.stationCountCeil, 1000);
  assert.ok(Math.abs(plan.netLinkGainDb) < 1e-12);

  const laser = adapter.runSimulatorModel('longitudinallasersim');
  assert.ok(laser.metrics.stedLinewidthNm < 20.0);
  const qc = adapter.runSimulatorModel('quantumcircuitsim');
  assert.equal(qc.metrics.qfimOverGfs, 4.0);
  const ddf = adapter.runSimulatorModel('ddfblackholesim');
  assert.equal(ddf.metrics.activeGamma, 0.0);
  const tw = adapter.runSimulatorModel('twistorspinortrainer');
  assert.equal(tw.metrics.qfim, 1.0);
});

test('signalsSimultrWasmAdapter delegates to wasm module and compares via model-comparison.js', () => {
  const mockWasm = {
    simultr_mna_divider_dc: (v, r1, r2) => (v * r2) / (r1 + r2),
    simultr_mna_rtd_sa_node_json: () => JSON.stringify({ v_node2: 0.52, g_rtd_eff: -0.2, t_sa: 0.88 })
  };
  const adapter = createSignalsSimultrAdapter(mockWasm);
  assert.equal(adapter.backend, 'signals-simultr-wasm');
  assert.equal(adapter.mnaDividerDc(10, 100, 100), 5);
  assert.equal(adapter.mnaRtdSaNode({}).g_rtd_eff, -0.2);
  assert.equal(adapter.runSimulatorModel('oamsolitonsim').metrics.g_rtd_eff, -0.2);

  const diff = adapter.compareAgainstLegacyJs([2.5, 5.0], [2.5, 5.0]);
  assert.equal(diff.rmsDifference, 0);
  const ranked = adapter.rankModels({
    'signals-simultr': [1.0, 2.0],
    'legacy-js': [1.1, 1.9]
  });
  assert.equal(ranked[0].model, 'signals-simultr');
  assert.equal(ranked[0].rank, 1);
  assert.equal(PARTICLEWAVEFLUID_TO_SIGNALS_CLUSTER_MAP.frcfusionsim, 'B2');
});

test('SIGNALS_MODEL_OPTIONS_BY_SIMULATOR covers all 19 simulators and includes Turner 17a/17b', async () => {
  const { SIGNALS_MODEL_OPTIONS_BY_SIMULATOR, TURNER_GRAVITY_MODEL_OPTIONS, evaluateTurnerModel17UvTransfer } = await import('./signalsSimultrWasmAdapter.js');
  for (const key of Object.keys(SIMULATORS_DEFAULTS)) {
    const opts = SIGNALS_MODEL_OPTIONS_BY_SIMULATOR[key];
    assert.ok(Array.isArray(opts) && opts.length >= 1, `missing model dropdown options for ${key}`);
  }
  assert.equal(TURNER_GRAVITY_MODEL_OPTIONS.length, 13);
  assert.equal(SIGNALS_MODEL_OPTIONS_BY_SIMULATOR.amplitudegravitysim.length, 15);
  assert.ok(Math.abs(evaluateTurnerModel17UvTransfer(0.0, 1.0) - 1.0) < 1e-12);
  assert.ok(evaluateTurnerModel17UvTransfer(0.5, 1.0) > 1.0);
});

test('Model 17a/17b blueprint eq-p1-g17-full, Dual-Schubert pairing, and Collins GW170817 gate', () => {
  assert.ok(Math.abs(evaluateCayleyShadowNorm(0.5) - 0.5) < 1e-12);
  assert.ok(Math.abs(evaluateQuadraticIrScreening(0.1) - 1.1 * Math.exp(-0.1)) < 1e-12);
  assert.ok(Math.abs(evaluateTurnerModel17Transfer(0.0, 0.0, 1.0, 0.0) - 1.0) < 1e-12);

  const okPair = evaluateDualSchubertGr24Pairing({ omegaSd: -1, omegaAsd: -1, alphaChiral: 0.3, custodialEps: 1e-13 });
  assert.equal(okPair.cocycleCancelled, true);
  assert.equal(okPair.betaTotal, 1.0);
  assert.equal(okPair.diracAnomaly, 0.0);
  assert.equal(okPair.satisfiesGw170817, true);

  const badPair = evaluateDualSchubertGr24Pairing({ custodialEps: 1.0 });
  assert.equal(badPair.satisfiesGw170817, false);

  const m17a = getTurnerModel17BranchMetadata('turner-17a');
  const m17b = getTurnerModel17BranchMetadata('turner-17b');
  assert.equal(m17a.legacyScore, 10);
  assert.equal(m17a.isSufficientConditional, true);
  assert.equal(m17a.activeRadiationEta, 1);
  assert.equal(m17b.legacyScore, 9);
  assert.equal(m17b.isSufficientConditional, false);
  assert.equal(m17b.activeRadiationEta, 0);
  assert.ok(m17b.collinsEpsCeiling < 1.3e-12);
});

test('all 4 gravity/attractor simulators expose full Signals.DDF + Turner 17a/17b/18a/18b list in Local WASM dropdown', () => {
  for (const simId of ['simpleattractorsim', 'amplitudegravitysim', 'sqgblackholesim', 'ddfblackholesim']) {
    const opts = SIGNALS_MODEL_OPTIONS_BY_SIMULATOR[simId].map((o) => o.value);
    assert.ok(opts.length >= 15, `${simId} should expose >= 15 models, got ${opts.length}`);
    assert.ok(opts.includes('normed-tensor-splat-3d'));
    assert.ok(opts.includes('signals-ddf'));
    assert.ok(opts.includes('turner-17a'));
    assert.ok(opts.includes('turner-17b'));
    assert.ok(opts.includes('turner-18a'));
    assert.ok(opts.includes('turner-18b'));
  }
});

test('Turner 18a/18b WASM adapter wrappers delegate cleanly and match fallback', () => {
  const fb = evaluateTurnerModel18AuditViaWasm(null);
  assert.equal(fb.backend, 'js-fallback');
  assert.equal(fb.m18b_eta1_parity_zero, true);
  assert.equal(fb.m18a_allows_plucker_vortex, false);
  assert.equal(fb.m18b_allows_plucker_vortex, true);
  assert.equal(isSwirlModeAdmissibleViaWasm(null, 'turner-18a', 'berry-gyro'), true);
  assert.equal(isSwirlModeAdmissibleViaWasm(null, 'turner-18a', 'plucker-vortex'), false);
  assert.equal(isSwirlModeAdmissibleViaWasm(null, 'turner-18b', 'dual-schubert-torque'), true);

  const mockWasm = {
    simultr_turner_model_18_audit_json: () => JSON.stringify({ m18b_eta1_parity_zero: true, m18a_allows_plucker_vortex: false, m18b_allows_plucker_vortex: true }),
    simultr_admissible_swirl: (branch, mode) => branch === 'turner-18b' && mode === 'plucker-vortex',
  };
  assert.equal(evaluateTurnerModel18AuditViaWasm(mockWasm).m18b_allows_plucker_vortex, true);
  assert.equal(isSwirlModeAdmissibleViaWasm(mockWasm, 'turner-18b', 'plucker-vortex'), true);
  assert.equal(isSwirlModeAdmissibleViaWasm(mockWasm, 'turner-18a', 'plucker-vortex'), false);
});

test('waveinterferencesim Signals model selector dispatches all 9 Signals soliton/NS models', async () => {
  const { createSignalsSimultrAdapter, SIGNALS_MODEL_OPTIONS_BY_SIMULATOR } = await import('./signalsSimultrWasmAdapter.js');
  const ids = SIGNALS_MODEL_OPTIONS_BY_SIMULATOR.waveinterferencesim.map((o) => o.value);
  for (const eq of [
    'signals-bbm-boussinesq',
    'signals-kp2-plabic-kn',
    'signals-kdv-hirota-n',
    'signals-akns-bright-dark',
    'signals-ns-bateman-if4',
    'signals-nsk-compressible-1d',
    'signals-cole-hopf-burgers',
    'signals-lhat-spiking-lif',
    'signals-semi-dirac-tautochrone'
  ]) {
    assert.ok(ids.includes(eq), `missing ${eq} in waveinterferencesim options`);
  }
  const adapter = createSignalsSimultrAdapter(null);
  const bbm = adapter.runSimulatorModel('waveinterferencesim', { equation: 'signals-bbm-boussinesq', c0: 2, mu: 0.1 });
  assert.equal(bbm.metrics.bbmDispersionUpperBound, 10);
  const lhat = adapter.runSimulatorModel('waveinterferencesim', { equation: 'signals-lhat-spiking-lif' });
  assert.equal(lhat.metrics.concurrentLanes, 28800);
  const taut = adapter.runSimulatorModel('waveinterferencesim', { equation: 'signals-semi-dirac-tautochrone', omega: Math.PI / 2 });
  assert.ok(Math.abs(taut.metrics.tArrPs - 1.0) < 1e-12);
});
