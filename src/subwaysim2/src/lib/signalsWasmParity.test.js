import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { pathToFileURL } from 'node:url';

import { stepIncompressibleBatemanIf4ViaWasm, taylorGreenDecayFactor } from './batemanIfIntegrator.js';
import {
  DONOGHUE_ONE_LOOP_COEFF,
  evalLhatSolitonBusAuditViaWasm,
  evalStrattonChuAuditViaWasm,
  evalERelZeroLadderViaWasm,
  evalTurnerModel19AuditViaWasm,
  evalCircuitPhase23AuditViaWasm,
  solveSpiceDcViaWasm,
  evalSatoAknsSolitonsViaWasm,
  evalSatoKp2KnViaWasm,
  getTurnerModel17BranchMetadata,
  evaluateTurnerModel17Transfer,
  evaluateTurnerModel18AuditViaWasm,
  evaluateSignalsModelForSimulator,
  isSwirlModeAdmissibleViaWasm,
  stepCompressibleNskViaWasm,
  stepOrbitBatchViaWasm
} from './signalsSimultrWasmAdapter.js';
import {
  isSwirlModeAdmissibleForTurnerBranch,
  runJsTangentialSwirlBenchmark
} from '../tangentialSwirlModels.js';

const WASM_JS_PATH = new URL('../../public/wasm/signals-simultr/signals_simultr.js', import.meta.url);
const WASM_BIN_PATH = new URL('../../public/wasm/signals-simultr/signals_simultr_bg.wasm', import.meta.url);

test('signals simulator lookup rejects inherited object-property names', () => {
  assert.throws(() => evaluateSignalsModelForSimulator('toString'), RangeError);
  assert.equal(getTurnerModel17BranchMetadata('unknown'), null);
  const incompleteKp2 = evaluateSignalsModelForSimulator(
    'waveinterferencesim',
    { equation: 'signals-kp2-plabic-kn' },
    { simultr_sato_plabic_kn_kp2_json: () => '{}' }
  );
  assert.equal(incompleteKp2.metrics.kp2U, 0);
  assert.equal(incompleteKp2.metrics.pendingBoundary, 'SatoRiemannSpectralPendingBoundary');
  const completeKp2 = evaluateSignalsModelForSimulator(
    'waveinterferencesim',
    { equation: 'signals-kp2-plabic-kn' },
    {
      simultr_sato_plabic_kn_kp2_json: () => JSON.stringify({
        kp2_gr25: { u: 1.25, kp2_residual: 0.01 },
        kdv_3soliton: { u: 2.5 },
        lax_pair: { b2_residual_abs: 0.002 }
      })
    }
  );
  assert.equal(completeKp2.metrics.kdvU, 2.5);
  assert.equal(completeKp2.metrics.laxB2Residual, 0.002);
});

async function loadRealWasmModule() {
  if (!fs.existsSync(WASM_JS_PATH) || !fs.existsSync(WASM_BIN_PATH)) {
    if (process.env.SIGNALS_WASM_REQUIRED === '1') assert.fail('Signals WASM bundle is missing; run npm run wasm:build');
    return null;
  }
  const nativeTextEncoder = globalThis.TextEncoder;
  const nativeWarn = console.warn;
  globalThis.TextEncoder = class {
    constructor() {
      const encoder = new nativeTextEncoder();
      return { encode: (input) => encoder.encode(input) };
    }
  };
  console.warn = () => {};
  try {
    const mod = await import(pathToFileURL(WASM_JS_PATH.pathname).href);
    mod.initSync(fs.readFileSync(WASM_BIN_PATH));
    return mod;
  } finally {
    globalThis.TextEncoder = nativeTextEncoder;
    console.warn = nativeWarn;
  }
}

test('live Rust-in-WASM <-> JS parity: Turner Models 18a/18b, swirl correlates, and 6-pair admissibility', async (t) => {
  const wasm = await loadRealWasmModule();
  if (!wasm) return t.skip('public/wasm/signals-simultr bundle not built');

  const wAudit = evaluateTurnerModel18AuditViaWasm(wasm);
  const jsSwirl = runJsTangentialSwirlBenchmark();

  assert.equal(wAudit.m18b_eta1_parity_zero, true);
  assert.equal(wAudit.m18a_allows_plucker_vortex, false);
  assert.equal(wAudit.m18b_allows_plucker_vortex, true);
  assert.ok(Math.abs(wAudit.m18a_donoghue_slope - DONOGHUE_ONE_LOOP_COEFF) < 1e-12);
  assert.ok(Math.abs(wAudit.m18a_gpb_lt_mas_yr - jsSwirl.gpbLtPredictedMasYr) < 1e-12);
  assert.ok(Math.abs(wAudit.m18b_he4_kappa_m2_s - jsSwirl.he4KappaM2S) < 1e-18);
  assert.ok(Math.abs(wAudit.m18b_pr_lifetime_1au_yr - jsSwirl.prLifetime1AuBeta1Yr) < 1e-10);
  assert.ok(Math.abs(wAudit.m18b_drori_kerr_rel_err - 0.5) < 1e-12);
  assert.ok(Math.abs(wAudit.m18b_drori_mcguire_rel_err - 1 / 3) < 1e-12);
  assert.ok(Math.abs(wAudit.m18b_drori_te_lambda_boost - 4.0) < 1e-12);
  assert.ok(wAudit.m18b_ppn_alpha1_bound < 4e-5);
  assert.ok(wAudit.m18b_ppn_alpha2_bound < 2e-9);
  assert.ok(wAudit.m18b_custodial_vortex_ratio > 0 && wAudit.m18b_custodial_vortex_ratio < 1 + 3e-15);

  for (const branch of ['model18a', 'model18b']) {
    for (const mode of ['off', 'berry-gyro', 'plucker-vortex', 'dual-schubert-torque']) {
      assert.equal(
        isSwirlModeAdmissibleViaWasm(wasm, branch, mode),
        isSwirlModeAdmissibleForTurnerBranch(branch, mode),
        `admissibility mismatch for (${branch}, ${mode})`
      );
    }
  }
});

test('wasm-bindgen wrapper handles Unicode strings, invalid arguments, and legacy initialization', async (t) => {
  const wasm = await loadRealWasmModule();
  if (!wasm) return t.skip('public/wasm/signals-simultr bundle not built');
  assert.equal(wasm.simultr_admissible_swirl('model18a', 'unsupported🌊'), false);
  assert.throws(() => wasm.simultr_admissible_swirl('model18a', null), TypeError);
  assert.throws(
    () => wasm.simultr_orbit_batch_step_json('[]', null, 0.01, 1, 1, 0, 0),
    TypeError
  );
});

test('live Rust-in-WASM <-> JS parity: Signals.NavierStokes Bateman-IF4 and Compressible NSK', async (t) => {
  const wasm = await loadRealWasmModule();
  if (!wasm) return t.skip('public/wasm/signals-simultr bundle not built');

  const u0 = 1.0;
  const nu = 0.05;
  const kMode = 1.0;
  const dt = 0.02;
  const steps = 10;
  const ns = stepIncompressibleBatemanIf4ViaWasm(wasm, { n: 16, u0, nu, kMode, dt, steps });
  assert.equal(ns.backend, 'signals-simultr-wasm');
  assert.ok(ns.taylor_green_l2_err < 1e-10, `TG L2 err ${ns.taylor_green_l2_err}`);
  assert.ok(ns.max_divergence < 1e-12, `div ${ns.max_divergence}`);
  assert.equal(ns.ch2_osmotic_energy, 0);
  const expectedDecay = taylorGreenDecayFactor(nu, kMode, dt * steps);
  const expectedKe = 0.25 * u0 * u0 * expectedDecay * expectedDecay;
  assert.ok(Math.abs(ns.kinetic_energy - expectedKe) / expectedKe < 1e-9);

  const nsk = stepCompressibleNskViaWasm(wasm, { n: 32, cs: 1.0, kappaK: 0.02, nuBd: 0.01, zeta: 0.01, dt: 0.01, steps: 6 });
  assert.equal(nsk.backend, 'signals-simultr-wasm');
  assert.ok(Math.abs(nsk.bd_identity_residual) < 1e-12, `BD res ${nsk.bd_identity_residual}`);
  assert.ok(nsk.min_density > 0.5);
  assert.ok(Math.abs(nsk.total_mass - 2 * Math.PI) < 1e-10);
});

test('live Rust-in-WASM <-> JS parity: Sato PlabicGrKNSolver KP-II (incl. far-field), Lax B2/B3, AKNS, and LHAT', async (t) => {
  const wasm = await loadRealWasmModule();
  if (!wasm) return t.skip('public/wasm/signals-simultr bundle not built');

  const near = evalSatoKp2KnViaWasm(wasm, 1.2, -0.4, 0.3);
  assert.equal(near.backend, 'signals-simultr-wasm');
  assert.ok(Math.abs(near.kp2_gr25.kp2_residual) < 1e-11, `kp2 res ${near.kp2_gr25.kp2_residual}`);
  assert.ok(Math.abs(near.kdv_3soliton.kp2_residual) < 1e-11, `kdv res ${near.kdv_3soliton.kp2_residual}`);
  assert.ok(near.lax_pair.b2_residual_abs < 1e-13);
  assert.ok(near.lax_pair.b3_residual_abs < 1e-13);

  // Overflow-proof log-sum-exp far-field check matching sato_grassmannian.rs
  const far = evalSatoKp2KnViaWasm(wasm, 100.0, -50.0, 20.0);
  assert.ok(Number.isFinite(far.kp2_gr25.u) && Number.isFinite(far.kp2_gr25.log_tau));
  assert.ok(Math.abs(far.kp2_gr25.kp2_residual) < 1e-10);

  const aknsWasm = evalSatoAknsSolitonsViaWasm(wasm, 1.2, 0.5, 0.3);
  const aknsJs = evalSatoAknsSolitonsViaWasm(null, 1.2, 0.5, 0.3);
  assert.equal(aknsWasm.backend, 'signals-simultr-wasm');
  assert.ok(Math.abs(aknsWasm.bright_abs - aknsJs.bright_abs) < 1e-12);
  assert.ok(Math.abs(aknsWasm.dark_abs - aknsJs.dark_abs) < 1e-12);
  assert.ok(aknsWasm.bright_nls_residual_abs < 1e-13);
  assert.ok(aknsWasm.dark_gpe_residual_abs < 1e-13);

  const lhat = evalLhatSolitonBusAuditViaWasm(wasm);
  assert.equal(lhat.backend, 'signals-simultr-wasm');
  assert.equal(lhat.fredkin_swap_ok, true);
  assert.equal(lhat.soliton_full_adder_111_ok, true);
  assert.equal(lhat.wdm_channels, 600);
  assert.ok(Math.abs(lhat.spiking_brain_active_fraction - 0.3085) < 1e-12);
  assert.ok(Math.abs(lhat.lhat_v4_net_readout_gain - 1.0) < 1e-12);
});

test('live Rust-in-WASM <-> JS parity: batch orbit stepper matches Turner 18a transfer factor & MNA divider', async (t) => {
  const wasm = await loadRealWasmModule();
  if (!wasm) return t.skip('public/wasm/signals-simultr bundle not built');

  const bodies = [
    { mass: 1.0, position: [0, 0, 0], velocity: [0, 0, 0] },
    { mass: 1e-6, position: [1, 0, 0], velocity: [0, 2 * Math.PI, 0] }
  ];
  const res = stepOrbitBatchViaWasm(wasm, bodies, {
    mode: 'turner-18a',
    dt: 0.005,
    steps: 200,
    gmScale: 4 * Math.PI * Math.PI,
    alphaQg: 0.0,
    kappaIr: 0.0
  });
  assert.equal(res.backend, 'signals-simultr-wasm');
  assert.ok(Math.abs(res.transfer_factor - 1.0) < 1e-12);
  const rEnd = Math.hypot(...res.bodies[1].position);
  assert.ok(Math.abs(rEnd - 1.0) < 1e-4, `circular orbit radius drift ${rEnd - 1}`);

  const uvRes = stepOrbitBatchViaWasm(wasm, bodies, {
    mode: 'turner-18a',
    dt: 0.001,
    steps: 1,
    gmScale: 4 * Math.PI * Math.PI,
    alphaQg: 0.15,
    kappaIr: 0.25
  });
  const jsTransfer = evaluateTurnerModel17Transfer(0, 0.15, 1.0, 0.25);
  assert.ok(Math.abs(uvRes.transfer_factor - jsTransfer) < 1e-12);

  // Exact MNA voltage divider check: 5V across 1k/1k = 2.5V
  assert.ok(Math.abs(wasm.simultr_mna_divider_dc(5.0, 1000.0, 1000.0) - 2.5) < 1e-12);
});

test('live Rust-in-WASM <-> JS parity: C3 (Stratton-Chu/Kottler/Franz/Drude), C4 (Turner -19a-19b-), E_rel->0 ladder, and Phase 2/3 circuit sim', async (t) => {
  const wasm = await loadRealWasmModule();
  if (!wasm) return t.skip('public/wasm/signals-simultr bundle not built');

  const vsc = evalStrattonChuAuditViaWasm(wasm);
  assert.equal(vsc.backend, 'signals-simultr-wasm');
  assert.equal(vsc.cluster_id, 'C3');
  assert.ok(vsc.kottler_vs_franz_rel_err < 1e-14);
  assert.ok(vsc.sc_no_rim_vs_franz_rel_err > 0.05);
  assert.equal(vsc.drude_yee_passive, true);
  assert.equal(vsc.chiral_plus_fminus_residual, 0);

  const lad = evalERelZeroLadderViaWasm(wasm);
  assert.equal(lad.backend, 'signals-simultr-wasm');
  assert.ok(lad.rs_gl8_sub2_rel_err < 1e-11);
  assert.ok(lad.qci_gxc_zero_residual_rel_err < 1e-15);

  const m19 = evalTurnerModel19AuditViaWasm(wasm);
  assert.equal(m19.backend, 'signals-simultr-wasm');
  assert.equal(m19.cluster_id, 'C4');
  assert.equal(m19.m19a_allows_chiral_slip, false);
  assert.equal(m19.m19b_allows_chiral_slip, true);
  assert.ok(Math.abs(m19.ddf_visibility_0p6 - 0.8) < 1e-15);

  const p23 = evalCircuitPhase23AuditViaWasm(wasm);
  assert.equal(p23.backend, 'signals-simultr-wasm');
  assert.equal(p23.sparse_ladder_nodes, 1000);
  assert.ok(p23.sparse_ladder_max_err < 1e-8);
  assert.ok(Math.abs(p23.spice_subckt_vout_v - 2.5) < 1e-12);
  assert.ok(p23.sparam_mzi_unitarity_err < 1e-13);
  assert.ok(Math.abs(p23.sparam_cnc_10m_net_t2 - 1.0) < 1e-13);
  assert.equal(p23.batch_qfim_evals, 1024);

  const sp = solveSpiceDcViaWasm(
    wasm,
    '* wasm divider\nV1 in 0 DC 10\nR1 in mid 2k\nR2 mid 0 2k\n.op\n.end\n'
  );
  assert.equal(sp.backend, 'signals-simultr-wasm');
  assert.ok(Math.abs(sp.nodes.mid - 5.0) < 1e-12);
});
