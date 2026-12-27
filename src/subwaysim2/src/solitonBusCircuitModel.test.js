import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildCircuitMnaNodes,
  buildStrattonChuLadderPoints,
  DEFAULT_SOLITON_BUS_PARAMS,
  evalOamAndNoisyOsidViaWasm,
  findNearestPoint,
  simulateSolitonBusFallback
} from './solitonBusCircuitModel.js';

function assertCloseTo(actual, expected, precision) {
  assert.ok(Math.abs(actual - expected) < 0.5 * 10 ** -precision, `${actual} should be close to ${expected}`);
}

describe('solitonBusCircuitModel', () => {
  it('reproduces all Lean 4 / Rust Cluster A3 check figures in fallback mode', () => {
    const s = simulateSolitonBusFallback(DEFAULT_SOLITON_BUS_PARAMS);
    assert.equal(s.hud.payload_bits, 64);
    assertCloseTo(s.hud.decode_latency_ns, 24.0, 10);
    assertCloseTo(s.hud.crow_length_mm, 24.0, 10);
    assertCloseTo(s.hud.crow_compression_x, 200.0, 8);
    assertCloseTo(s.hud.klein_rectification, 101.0, 10);
    assertCloseTo(s.hud.cryo_pwm_power_mw, 105.46875, 8);
    assert.equal(s.hud.cryo_within_budget, true);
    assertCloseTo(s.hud.oam_qfim_4l2, 16.0, 10);
    assert.equal(s.nodes.length, 7);
    assert.equal(s.measurement_taps.length, 9);
    assert.equal(s.warnings.length, 0);
  });

  it('flags cryo over-budget, LHAT deficit, and zero-QFIM warnings', () => {
    const s = simulateSolitonBusFallback({
      pwm_duty: 1.0,
      lhat_bragg_layers: 480,
      eod_gain: 4,
      oam_charge: 0
    });
    assert.equal(s.hud.cryo_within_budget, false);
    assert.ok(s.hud.lhat_net_readout_gain < 0.3);
    assert.equal(s.warnings.length, 3);
  });

  it('supports tooltip hit-testing and secondary mode node topologies', () => {
    const s = simulateSolitonBusFallback(DEFAULT_SOLITON_BUS_PARAMS);
    const hit = findNearestPoint(s.nodes, 0.52 * 800, 0.34 * 500, 800, 500, 30);
    assert.notEqual(hit, null);
    assert.equal(hit.node.id, 'tautochrone');
    assert.equal(buildCircuitMnaNodes(s).length, 5);
    assert.equal(buildStrattonChuLadderPoints().length, 5);
    assert.equal(evalOamAndNoisyOsidViaWasm(null).oam_holo_all_7_exact, true);
  });
});
