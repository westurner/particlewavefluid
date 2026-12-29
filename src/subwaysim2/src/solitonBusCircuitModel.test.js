import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildCircuitMnaNodes,
  buildStrattonChuLadderPoints,
  DEFAULT_OAM_OPERATOR_SETTINGS,
  DEFAULT_SOLITON_BUS_PARAMS,
  DEFAULT_SOLITON_BUS_VIEW_SETTINGS,
  evalOamAndNoisyOsidViaWasm,
  findNearestPoint,
  OAM_OPERATOR_OPTIONS,
  readSolitonBusViewSettings,
  simulateOamOperatorCircuit,
  simulateSolitonBusFallback,
  simulateSolitonBusViaWasm,
  SOLITON_BUS_VIEW_SETTINGS_KEY,
  writeSolitonBusViewSettings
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

  it('uses fallback defaults for zero-valued physical parameters and covers the integrating LIF path', () => {
    const s = simulateSolitonBusFallback({
      crow_ng: 0,
      rf_clk_ghz: 0,
      klein_alpha: 0,
      chi3_mult: 0,
      pwm_duty: 0,
      tautochrone_omega_trad_s: 0,
      oam_charge: 0,
      lhat_bragg_layers: 0,
      opa_gain: 0,
      eod_gain: 0,
      noise_sigma: 0,
      spiking_sparsity: 0,
      node_current_ma: 0,
      node_count: 0,
      i_pulse: 0,
      cryo_budget_mw: 1
    });

    assert.equal(s.params.crow_ng, 300);
    assert.equal(s.hud.decode_latency_ns, 24);
    assert.equal(s.params.klein_alpha, 0);
    assert.equal(s.hud.cphase_length_scale, 0.2);
    assert.equal(s.params.pwm_duty, 0.375);
    assert.equal(s.hud.osid_tie_gain_hint, 1);
    assert.equal(s.hud.osid_igpe_gain_hint, 1);
    assert.equal(s.hud.lif_fired, false);
    assert.equal(s.hud.lif_v_next, 0.4);
    assert.equal(s.nodes.find((node) => node.id === 'rtd_lif').phase_rad, 0.3);
    assert.equal(s.links.find((link) => link.from === 'rtd_lif').label, 'leak');
    assert.equal(s.links.find((link) => link.from === 'rtd_lif').active, false);
    const circuitNodes = buildCircuitMnaNodes(s);
    assert.equal(circuitNodes.find((node) => node.id === 'n2').phase_rad, 0.4);
    assert.match(circuitNodes.find((node) => node.id === 'sa_tap').tap_metric, /INTEGRATE/);
    assert.equal(findNearestPoint([], 0, 0, 100, 100), null);
  });

  it('dispatches to available WebAssembly JSON exports', () => {
    const wasm = {
      simultr_soliton_bus_json: (input) => JSON.stringify({ backend: 'wasm', input: JSON.parse(input) }),
      simultr_oam_and_noisy_osid_audit_json: () => JSON.stringify({ backend: 'wasm-audit' })
    };
    assert.equal(simulateSolitonBusViaWasm(wasm).backend, 'wasm');
    assert.equal(simulateSolitonBusViaWasm(null).backend, 'js-fallback');
    assert.equal(evalOamAndNoisyOsidViaWasm(wasm).backend, 'wasm-audit');
  });

  it('exposes and simulates every OAM operator in the soliton-bus workbench', () => {
    assert.equal(OAM_OPERATOR_OPTIONS.length, 21);
    for (const operator of OAM_OPERATOR_OPTIONS) {
      const result = simulateOamOperatorCircuit({
        ...DEFAULT_OAM_OPERATOR_SETTINGS,
        operator: operator.value,
        quditDimension: Math.max(4, operator.minimumQuditDimension)
      });
      assert.equal(result.metadata.value, operator.value);
      assert.equal(result.matrix.length, operator.type === 'unary' ? 2 : 2 * Math.max(4, operator.minimumQuditDimension));
      assert.ok(result.measurement.totalIntensity > 0, `${operator.value} produced no output`);
      assert.ok(result.output.flat().every(({ re, im }) => Number.isFinite(re) && Number.isFinite(im)), `${operator.value} produced non-finite amplitudes`);
    }
  });

  it('rejects unknown operators and dimensions below the selected operator minimum', () => {
    assert.throws(() => simulateOamOperatorCircuit({ operator: 'unknown' }), RangeError);
    assert.throws(() => simulateOamOperatorCircuit({ operator: 'toffoli', quditDimension: 3 }), RangeError);
  });

  it('persists normalized canvas zoom and pan settings through local storage', () => {
    let stored = null;
    const storage = {
      getItem: (key) => key === SOLITON_BUS_VIEW_SETTINGS_KEY ? stored : null,
      setItem: (key, value) => {
        if (key === SOLITON_BUS_VIEW_SETTINGS_KEY) stored = value;
      }
    };
    assert.deepEqual(readSolitonBusViewSettings(storage), DEFAULT_SOLITON_BUS_VIEW_SETTINGS);
    assert.equal(writeSolitonBusViewSettings(storage, { zoom: 99, pan: { x: 125, y: -42 } }), true);
    assert.deepEqual(readSolitonBusViewSettings(storage), { zoom: 3, pan: { x: 125, y: -42 } });
    stored = '{invalid';
    assert.deepEqual(readSolitonBusViewSettings(storage), DEFAULT_SOLITON_BUS_VIEW_SETTINGS);
    assert.equal(writeSolitonBusViewSettings({ setItem: () => { throw new Error('storage blocked'); } }, {}), false);
  });
});
