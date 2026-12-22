import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';

import {
  PARTICLEWAVEFLUID_TO_SIGNALS_CLUSTER_MAP,
  PARTICLEWAVEFLUID_TO_SIGNALS_SPEC,
  createSignalsSimultrAdapter,
  evaluateSignalsModelForSimulator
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
  assert.equal(TURNER_GRAVITY_MODEL_OPTIONS.length, 11);
  assert.equal(SIGNALS_MODEL_OPTIONS_BY_SIMULATOR.amplitudegravitysim.length, 11);
  assert.ok(Math.abs(evaluateTurnerModel17UvTransfer(0.0, 1.0) - 1.0) < 1e-12);
  assert.ok(evaluateTurnerModel17UvTransfer(0.5, 1.0) > 1.0);
});
