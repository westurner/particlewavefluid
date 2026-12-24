import { describe, expect, it } from 'vitest';
import {
  buildCircuitMnaNodes,
  buildStrattonChuLadderPoints,
  DEFAULT_SOLITON_BUS_PARAMS,
  evalOamAndNoisyOsidViaWasm,
  findNearestPoint,
  simulateSolitonBusFallback
} from './solitonBusCircuitModel.js';

describe('solitonBusCircuitModel', () => {
  it('reproduces all Lean 4 / Rust Cluster A3 check figures in fallback mode', () => {
    const s = simulateSolitonBusFallback(DEFAULT_SOLITON_BUS_PARAMS);
    expect(s.hud.payload_bits).toBe(64);
    expect(s.hud.decode_latency_ns).toBeCloseTo(24.0, 10);
    expect(s.hud.crow_length_mm).toBeCloseTo(24.0, 10);
    expect(s.hud.crow_compression_x).toBeCloseTo(200.0, 8);
    expect(s.hud.klein_rectification).toBeCloseTo(101.0, 10);
    expect(s.hud.cryo_pwm_power_mw).toBeCloseTo(105.46875, 8);
    expect(s.hud.cryo_within_budget).toBe(true);
    expect(s.hud.oam_qfim_4l2).toBeCloseTo(16.0, 10);
    expect(s.nodes.length).toBe(7);
    expect(s.measurement_taps.length).toBe(9);
    expect(s.warnings.length).toBe(0);
  });

  it('flags cryo over-budget, LHAT deficit, and zero-QFIM warnings', () => {
    const s = simulateSolitonBusFallback({
      pwm_duty: 1.0,
      lhat_bragg_layers: 480,
      eod_gain: 4,
      oam_charge: 0
    });
    expect(s.hud.cryo_within_budget).toBe(false);
    expect(s.hud.lhat_net_readout_gain).toBeLessThan(0.3);
    expect(s.warnings.length).toBe(3);
  });

  it('supports tooltip hit-testing and secondary mode node topologies', () => {
    const s = simulateSolitonBusFallback(DEFAULT_SOLITON_BUS_PARAMS);
    const hit = findNearestPoint(s.nodes, 0.52 * 800, 0.34 * 500, 800, 500, 30);
    expect(hit).not.toBeNull();
    expect(hit.node.id).toBe('tautochrone');
    expect(buildCircuitMnaNodes(s).length).toBe(5);
    expect(buildStrattonChuLadderPoints().length).toBe(5);
    expect(evalOamAndNoisyOsidViaWasm(null).oam_holo_all_7_exact).toBe(true);
  });
});
