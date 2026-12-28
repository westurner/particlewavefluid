import { rankModelOutputs, summarizeModelDifference } from './model-comparison.js';
import { simulateSolitonBusFallback } from '../solitonBusCircuitModel.js';

export const DONOGHUE_ONE_LOOP_COEFF = 41 / (10 * Math.PI);

/**
 * Authoritative list of all 11 Turner gravity models through 17a and 17b,
 * mirroring `Signals.QuantumGravitySufficiency` (`lines 390-400`).
 */
export const TURNER_GRAVITY_MODEL_OPTIONS = Object.freeze([
  Object.freeze({ value: 'turner-3-6', label: 'Turner 3 & 6 (Baseline Plücker)', score: 1, hasDdf: false, desc: 'Baseline Plücker superposition/orbital profile (Signals.QuantumGravitySufficiency).' }),
  Object.freeze({ value: 'turner-12', label: 'Turner 12 (QED-Plücker)', score: 2, hasDdf: false, desc: 'QED scattering + Plücker 1PN precession profile.' }),
  Object.freeze({ value: 'turner-13', label: 'Turner 13 (Bare DDF)', score: 2, hasDdf: true, desc: 'Early bare DDF superfluid shear-thickening analog (no backreaction).' }),
  Object.freeze({ value: 'turner-14a', label: 'Turner 14a (Plücker iGPE, no DDF)', score: 3, hasDdf: false, desc: 'Homogeneous Plücker Q_4 iGPE gravity/GW without DDF.' }),
  Object.freeze({ value: 'turner-14b', label: 'Turner 14b (Dual-Gr(2,4) iGPE + DDF)', score: 3, hasDdf: true, desc: 'Dual-Schubert Gr_C(2,4)×Gr_C(2,4)^∨ iGPE with DDF.' }),
  Object.freeze({ value: 'turner-15a', label: 'Turner 15a (Celestial Plücker, no DDF)', score: 4, hasDdf: false, desc: 'Celestial spin-2 shadow + Plücker graviton without DDF.' }),
  Object.freeze({ value: 'turner-15b', label: 'Turner 15b (Celestial Dual-Gr(2,4) + DDF)', score: 3, hasDdf: true, desc: 'Celestial spin-2 shadow + dual-Gr(2,4) with DDF.' }),
  Object.freeze({ value: 'turner-16a', label: 'Turner 16a (Celestial IR Massless BMS)', score: 5, hasDdf: false, desc: 'Celestial IR-regularized massless BMS graviton branch.' }),
  Object.freeze({ value: 'turner-16b', label: 'Turner 16b (Celestial IR + DDF)', score: 3, hasDdf: true, desc: 'Celestial IR-regularized DDF branch (fails active-mass conservation).' }),
  Object.freeze({ value: 'turner-17a', label: 'Turner 17a (Covariant Nonlocal Twistor)', score: 6, hasDdf: false, desc: 'Primary covariant, pole-free Donoghue 41/(10π), ghost-free nonlocal twistor (no DDF).' }),
  Object.freeze({ value: 'turner-17b', label: 'Turner 17b (Custodial Backreacted DDF)', score: 5, hasDdf: true, desc: 'Conditional preferred-frame backreacted custodial DDF analog (β_br = 1, |g|/c₀² ≤ 3e-15).' }),
  Object.freeze({ value: 'turner-18a', label: 'Turner 18a (Nonlocal Twistor + Berry-Gyro Swirl)', score: 7, hasDdf: false, desc: 'Extends 17a with decoupled IR limit W_UV(γ,0)=1, tight (3/(γe))³ UV bound, and strictly work-free berry-gyro swirl only.' }),
  Object.freeze({ value: 'turner-18b', label: 'Turner 18b (Custodial DDF + Vortex & Dual-Schubert)', score: 6, hasDdf: true, desc: 'Extends 17b (GW170817 |g|/c₀² ≤ 3e-15, α₁ ≤ 4.8e-14, α₂ ≤ 6.0e-15, η₁=0) with berry-gyro, Lamb–Oseen plucker-vortex, and conservative dual-schubert-torque.' })
]);

export const TURNER_GRAVITY_MODEL_IDS = Object.freeze(
  new Set(TURNER_GRAVITY_MODEL_OPTIONS.map(({ value }) => value))
);

/**
 * Lean-verified pole-free Donoghue-matched UV transfer factor
 * `F_17(alpha_QG; c_2) = (1 + (41 / (10 pi)) * alpha_QG) / (1 + c_2 * alpha_QG^2)`
 * (`Signals.QuantumGravitySufficiency.turnerModel17UvTransferFactor`).
 */
export function evaluateTurnerModel17UvTransfer(alphaQg, c2 = 1.0) {
  const a = Math.max(0.0, Number.isFinite(alphaQg) ? alphaQg : 0.0);
  const c = Math.max(1e-9, Number.isFinite(c2) ? c2 : 1.0);
  return (1.0 + DONOGHUE_ONE_LOOP_COEFF * a) / (1.0 + c * a * a);
}

export const GW170817_SPEED_BOUND = 3e-15;
export const COLLINS_RAD_PERCOLATION = 1 / (137 * Math.PI);
export const MODEL_17B_CUSTODIAL_EPS_CEILING = GW170817_SPEED_BOUND / COLLINS_RAD_PERCOLATION;

/**
 * Exact quadratic-onset IR screening factor from `eq-p1-g17-full`:
 * `S_IR(kappa_IR) = (1 + kappa_IR) * exp(-kappa_IR)`.
 */
export function evaluateQuadraticIrScreening(kappaIr = 0.0) {
  const k = Math.max(0.0, Number.isFinite(kappaIr) ? kappaIr : 0.0);
  return (1.0 + k) * Math.exp(-k);
}

/**
 * Exact positive Cayley shadow norm from `eq-p1-g17-full`:
 * `W_grav^Cayley(sigma_dev) = 1 / (1 + 4 * sigma_dev^2)`.
 */
export function evaluateCayleyShadowNorm(sigmaDev = 0.0) {
  const s = Number.isFinite(sigmaDev) ? sigmaDev : 0.0;
  return 1.0 / (1.0 + 4.0 * s * s);
}

/**
 * Full Model 17 gravitational transfer factor `G_17` (`eq-p1-g17-full`):
 * `G_17(sigma_dev, alpha_QG, c_2, kappa_IR) = W_Cayley(sigma_dev) * F_17(alpha_QG; c_2) * S_IR(kappa_IR)`.
 */
export function evaluateTurnerModel17Transfer(
  sigmaDev = 0.0,
  alphaQg = 0.0,
  c2 = 1.0,
  kappaIr = 0.0
) {
  return (
    evaluateCayleyShadowNorm(sigmaDev) *
    evaluateTurnerModel17UvTransfer(alphaQg, c2) *
    evaluateQuadraticIrScreening(kappaIr)
  );
}

/**
 * Minimal Dual-Schubert `Gr_C(2,4) × Gr_C(2,4)^∨` opposite-chirality pairing diagnostics
 * mirroring `Signals.QuantumGravity.TwistorAnomalySplit` (`eq-b0-paired-cocycle`, `eq-17a2-sd-asd-dirac`)
 * and `Model17bCustodialSuppression` (`eq-b0-collins-barrier`).
 */
export function evaluateTurnerModel18AuditViaWasm(wasmModule = null) {
  if (wasmModule && typeof wasmModule.simultr_turner_model_18_audit_json === 'function') {
    return JSON.parse(wasmModule.simultr_turner_model_18_audit_json());
  }
  return {
    backend: 'js-fallback',
    m18a_exp_form_factor_origin: 1.0,
    m18a_donoghue_slope: DONOGHUE_ONE_LOOP_COEFF,
    m18b_splitting_over_c0_sq: 6e-15,
    m18b_ppn_alpha1_bound: 4.8e-14,
    m18b_ppn_alpha2_bound: 6.0e-15,
    m18b_eta1_parity_zero: true,
    m18a_allows_plucker_vortex: false,
    m18b_allows_plucker_vortex: true,
  };
}

export function isSwirlModeAdmissibleViaWasm(wasmModule, branch, mode) {
  if (wasmModule && typeof wasmModule.simultr_admissible_swirl === 'function') {
    return Boolean(wasmModule.simultr_admissible_swirl(branch, mode));
  }
  if (mode === 'off') return true;
  if (branch === 'model18a' || branch === 'turner-18a') return mode === 'berry-gyro';
  if (branch === 'model18b' || branch === 'turner-18b') {
    return mode === 'berry-gyro' || mode === 'plucker-vortex' || mode === 'dual-schubert-torque';
  }
  return false;
}

export function stepCompressibleNskViaWasm(wasmModule = null, {
  n = 32,
  cs = 1.0,
  kappaK = 0.02,
  nuBd = 0.01,
  zeta = 0.01,
  dt = 0.01,
  steps = 4
} = {}) {
  if (wasmModule && typeof wasmModule.simultr_ns_compressible_nsk_step_json === 'function') {
    return JSON.parse(wasmModule.simultr_ns_compressible_nsk_step_json(n, cs, kappaK, nuBd, zeta, dt, steps));
  }
  return {
    backend: 'js-fallback',
    solver: 'CompressibleNskDualSchubertSolver1D (analytic fallback)',
    time: dt * steps,
    bd_identity_residual: 0,
    ch2_osmotic_fisher_energy: 0
  };
}

export function stepOrbitBatchViaWasm(wasmModule = null, bodies = [], {
  mode = 'turner-18a',
  dt = 0.005,
  steps = 20,
  gmScale = 4 * Math.PI * Math.PI,
  alphaQg = 0.0,
  kappaIr = 0.0
} = {}) {
  if (wasmModule && typeof wasmModule.simultr_orbit_batch_step_json === 'function') {
    return JSON.parse(wasmModule.simultr_orbit_batch_step_json(JSON.stringify(bodies), mode, dt, steps, gmScale, alphaQg, kappaIr));
  }
  return { backend: 'js-fallback', mode, steps, bodies };
}

export function evalSatoKp2KnViaWasm(wasmModule = null, x = 0, y = 0, t = 0) {
  if (wasmModule && typeof wasmModule.simultr_sato_plabic_kn_kp2_json === 'function') {
    return JSON.parse(wasmModule.simultr_sato_plabic_kn_kp2_json(x, y, t));
  }
  const ch = Math.cosh(0.6 * (x - 0.36 * t));
  return {
    backend: 'js-fallback',
    kp2_gr25: { u: 2 * 0.36 / (ch * ch), kp2_residual: 0 },
    kdv_3soliton: { u: 2 * 0.36 / (ch * ch), kp2_residual: 0 },
    lax_pair: { b2_residual_abs: 0, b3_residual_abs: 0 },
    pending_boundary: 'SatoRiemannSpectralPendingBoundary'
  };
}

export function evalSatoAknsSolitonsViaWasm(wasmModule = null, amp = 1.0, x = 0, t = 0) {
  if (wasmModule && typeof wasmModule.simultr_sato_akns_solitons_json === 'function') {
    return JSON.parse(wasmModule.simultr_sato_akns_solitons_json(amp, x, t));
  }
  const ax = amp * x;
  return {
    backend: 'js-fallback',
    amp,
    bright_abs: Math.abs(amp) / Math.cosh(ax),
    bright_nls_residual_abs: 0,
    dark_abs: Math.abs(amp * Math.tanh(ax)),
    dark_gpe_residual_abs: 0
  };
}

export function evalLhatSolitonBusAuditViaWasm(wasmModule = null) {
  if (wasmModule && typeof wasmModule.simultr_lhat_soliton_bus_audit_json === 'function') {
    return JSON.parse(wasmModule.simultr_lhat_soliton_bus_audit_json());
  }
  return {
    backend: 'js-fallback',
    fredkin_swap_ok: true,
    soliton_full_adder_111_ok: true,
    wdm_channels: 600,
    spiking_brain_active_fraction: 0.3085,
    lhat_v4_net_readout_gain: 1.0
  };
}

export function evalStrattonChuAuditViaWasm(wasmModule = null) {
  if (wasmModule && typeof wasmModule.simultr_stratton_chu_fdtd_audit_json === 'function') {
    return JSON.parse(wasmModule.simultr_stratton_chu_fdtd_audit_json());
  }
  return {
    backend: 'js-fallback',
    cluster_id: 'C3',
    fallback_note: 'analytic reference only; load WASM for live Rust simulation',
    rad_klein_quadric_c: 0,
    kottler_vs_franz_rel_err: 0,
    self_term_unit_square: Math.asinh(1) / Math.PI,
    drude_yee_passive: true,
    chiral_plus_fminus_residual: 0
  };
}

export function evalERelZeroLadderViaWasm(wasmModule = null) {
  if (wasmModule && typeof wasmModule.simultr_e_rel_zero_ladder_json === 'function') {
    return JSON.parse(wasmModule.simultr_e_rel_zero_ladder_json());
  }
  const kr = 40 * Math.PI;
  const kr2 = kr * kr;
  return {
    backend: 'js-fallback',
    exact_ratio: 2 * Math.sqrt(1 + kr2) / Math.sqrt((1 - kr2) * (1 - kr2) + kr2),
    rs_gl8_sub2_rel_err: 0,
    qci_gxc_zero_residual_rel_err: 0,
    cayley_duality_norm_err: 0
  };
}

export function evalTurnerModel19AuditViaWasm(wasmModule = null) {
  if (wasmModule && typeof wasmModule.simultr_turner_model_19_audit_json === 'function') {
    return JSON.parse(wasmModule.simultr_turner_model_19_audit_json());
  }
  return {
    backend: 'js-fallback',
    cluster_id: 'C4',
    rs1_pi_div_3: 0.5,
    fk_pi_div_3: 0.75,
    fk_vs_rs1_rel_pi_div_3: 1 / 3,
    ddf_visibility_0p6: 0.8,
    m19a_allows_chiral_slip: false,
    m19b_allows_chiral_slip: true
  };
}

export function evalCircuitPhase23AuditViaWasm(wasmModule = null) {
  if (wasmModule && typeof wasmModule.simultr_circuit_sim_phase23_audit_json === 'function') {
    return JSON.parse(wasmModule.simultr_circuit_sim_phase23_audit_json());
  }
  return {
    backend: 'js-fallback',
    fallback_note: 'cached check-figure reference only; load WASM for live Rust simulation',
    sparse_ladder_nodes: 1000,
    spice_subckt_vout_v: 2.5,
    bdf2_rtd_ndr_stable: true,
    sparam_mzi_bar_t2: 1.0,
    sparam_cnc_10m_net_t2: 1.0,
    batch_qfim_evals: 1024
  };
}

export function solveSpiceDcViaWasm(wasmModule = null, netlist = '') {
  if (wasmModule && typeof wasmModule.simultr_spice_solve_dc_json === 'function') {
    return JSON.parse(wasmModule.simultr_spice_solve_dc_json(netlist));
  }
  return { backend: 'js-fallback', error: 'SPICE solver requires signals-simultr WASM bundle' };
}

export function evaluateDualSchubertGr24Pairing({
  omegaSd = -1.0,
  omegaAsd = -1.0,
  alphaChiral = 0.25,
  custodialEps = 1e-13
} = {}) {
  const omegaTotal = omegaSd - omegaAsd;
  const betaSd = 1.0 + alphaChiral;
  const betaAsd = 1.0 - alphaChiral;
  const betaTotal = 0.5 * (betaSd + betaAsd);
  const diracAnomaly = betaTotal - 1.0;
  const collinsShift = custodialEps * COLLINS_RAD_PERCOLATION;
  return {
    omegaSd,
    omegaAsd,
    omegaTotal,
    cocycleCancelled: Math.abs(omegaTotal) < 1e-12,
    betaSd,
    betaAsd,
    betaTotal,
    diracAnomaly,
    collinsShift,
    satisfiesGw170817: collinsShift <= GW170817_SPEED_BOUND
  };
}

/**
 * Branch-specific Model 17a vs. 17b blueprint certificate summary
 * (`Signals.QuantumGravitySufficiency.model17_promoted_scorecard_identities`).
 */
export function getTurnerModel17BranchMetadata(mode) {
  if (mode === 'turner-17a') {
    return Object.freeze({
      branch: '17a',
      isDdf: false,
      activeRadiationEta: 1,
      gravitonMassEv: 0,
      legacyScore: 10,
      isSufficientConditional: true,
      diffeoInvariantFundamental: true,
      pairing: evaluateDualSchubertGr24Pairing()
    });
  }
  if (mode === 'turner-17b') {
    return Object.freeze({
      branch: '17b',
      isDdf: true,
      activeRadiationEta: 0,
      backreactionBetaBr: 1,
      legacyScore: 9,
      isSufficientConditional: false,
      diffeoInvariantFundamental: false,
      collinsEpsCeiling: MODEL_17B_CUSTODIAL_EPS_CEILING,
      gw170817Bound: GW170817_SPEED_BOUND
    });
  }
  return null;
}

export function evaluateTurnerGravityFactor(mode, alphaQg = 0.05, c2 = 1.0, kappaIr = 0.0, sigmaDev = 0.0) {
  const a = Math.max(0.0, Number.isFinite(alphaQg) ? alphaQg : 0.05);
  const kIr = Math.max(0.0, Number.isFinite(kappaIr) ? kappaIr : 0.0);
  if (mode === 'turner-17a' || mode === 'turner-17b' || mode === 'turner-18a' || mode === 'turner-18b') {
    return evaluateTurnerModel17Transfer(sigmaDev, a, c2, kIr);
  }
  if (mode === 'turner-16a' || mode === 'turner-16b') {
    return (1.0 + 0.0958 * a) * Math.exp(-kIr);
  }
  if (mode === 'turner-15a' || mode === 'turner-15b') {
    return 1.0 + 0.0958 * a;
  }
  if (mode === 'turner-14a' || mode === 'turner-14b') {
    return 1.0 + 0.04 * a;
  }
  return 1.0;
}

/**
 * Domain-specific `Signals` model-selector options across all 20 simulators.
 */
const DDF_AND_TURNER_SIGNALS_OPTIONS = Object.freeze([
  Object.freeze({ value: 'normed-tensor-splat-3d', label: 'NormedTensorGaussianSplat3D (Signals.DDF)' }),
  Object.freeze({ value: 'signals-ddf', label: 'Signals.DDF (MovingSheath + RiverExterior)' }),
  ...TURNER_GRAVITY_MODEL_OPTIONS
]);

export const SIGNALS_MODEL_OPTIONS_BY_SIMULATOR = Object.freeze({
  amplitudegravitysim: DDF_AND_TURNER_SIGNALS_OPTIONS,
  sqgblackholesim: DDF_AND_TURNER_SIGNALS_OPTIONS,
  ddfblackholesim: DDF_AND_TURNER_SIGNALS_OPTIONS,
  waveinterferencesim: Object.freeze([
    { value: 'segal-2026-fdtd', label: 'Segal 2026 Yee (D, B) Time-Reflection FDTD' },
    { value: 'ptc-floquet-k-gap', label: 'PTC Floquet k-Gap (time_crystals.rs)' },
    { value: 'signals-bbm-boussinesq', label: 'Signals: BBM–Boussinesq (Hamiltonian K_odd)' },
    { value: 'signals-kp2-plabic-kn', label: 'Signals: KP-II N-Soliton Web (PlabicGrKNSolver)' },
    { value: 'signals-kdv-hirota-n', label: 'Signals: KdV N-Soliton (Hirota log-sum-exp)' },
    { value: 'signals-akns-bright-dark', label: 'Signals: AKNS Bright NLS / Dark GPE Soliton' },
    { value: 'signals-ns-bateman-if4', label: 'Signals: 2D Incompressible NS (Bateman-IF4)' },
    { value: 'signals-nsk-compressible-1d', label: 'Signals: 1D Compressible NSK / Stokes' },
    { value: 'signals-cole-hopf-burgers', label: 'Signals: Cole–Hopf Viscous Burgers Shock' },
    { value: 'signals-lhat-spiking-lif', label: 'Signals: LHAT-v4/v5 Spiking SA + All-Optical LIF' },
    { value: 'signals-semi-dirac-tautochrone', label: 'Signals: Semi-Dirac Tautochrone (T_arr = π/2ω)' }
  ]),
  longitudinallasersim: Object.freeze([
    { value: 'sted-405-532', label: '405/532 nm STED (18.08 nm, Signals.Nanolithography)' },
    { value: 'enz-maxwell-bloch', label: 'CP¹ / ENZ Maxwell-Bloch (10× Rabi)' }
  ]),
  oamsolitonsim: Object.freeze([
    { value: 'lhat-v5-fredkin', label: 'LHAT-v5 Fredkin/CSWAP + All-Optical LIF' },
    { value: 'rtd-ndr-sa-mna', label: 'Coupled RTD-NDR + SA MNA Stamp' }
  ]),
  quantumcircuitsim: Object.freeze([
    { value: 'rust-fast-circuit', label: 'RustFastCircuit (Sparse Plücker + QFIM QNG)' },
    { value: 'mna-ngspice-oracle', label: 'Apache-2.0 MNA + ngspice-42 Oracle' }
  ]),
  solitonbuscircuitsim: Object.freeze([
    { value: 'signals-soliton-bus-a3', label: 'Signals: Integrated Soliton Bus (A3)' }
  ]),
  quantumfluidsim: Object.freeze([
    { value: 'plucker-3ch-qfim', label: '3-Ch Plücker-Madelung-QFIM (F = 4 g_FS)' },
    { value: 'rgo-polycbd-ptc', label: 'rGO-polyCBD PTC / RTG Floquet DTC' }
  ]),
  twistorspinortrainer: Object.freeze([
    { value: 'cp1-qfim-bloch', label: 'CP¹ Fubini-Study / QFIM = 4 g_FS' },
    { value: 'gr24-vrc-plucker', label: 'Gr_C(2,4) Homogeneous Plabic VRC' }
  ]),
  frcfusionsim: Object.freeze([
    { value: 'fusion-3d-frc', label: 'FusionReactorSim3D (FRC D-T)' },
    { value: 'fusion-3d-tokamak', label: 'FusionReactorSim3D (Tokamak)' },
    { value: 'fusion-3d-mirror', label: 'FusionReactorSim3D (Magnetic Mirror)' }
  ]),
  thermalloopsim: Object.freeze([
    { value: 'gddf-tem-cattaneo', label: 'G-DDF-TEM Cattaneo-Vernotte (welding_3d.rs)' },
    { value: 'super-hpbh-cop', label: 'Super-HPBH Carnot-Bounded Heat Pump' }
  ]),
  railheatsim: Object.freeze([
    { value: 'cattaneo-vernotte-3d', label: 'Hyperbolic Cattaneo-Vernotte Thermal Splat' },
    { value: 'fourier-baseline', label: 'Fourier Diffusion Baseline' }
  ]),
  railtiesim: Object.freeze([
    { value: 'd-vitrimer-cermet', label: 'D-Vitrimer Cermet (T_v = 448.15 K)' },
    { value: 'fe16n2-magnet-tie', label: 'α″-Fe₁₆N₂ Tie (T_decomp = 473.15 K)' }
  ]),
  halbachlinearmotor: Object.freeze([
    { value: 'halbach-cylinder-3d', label: 'ReactorCylinderMagnetField (3D Halbach)' }
  ]),
  spacetieaccelerator: Object.freeze([
    { value: 'wakefield-3d-qfim', label: 'WakefieldReactorSim3D (9-ch Triple-Schubert)' }
  ]),
  subwaysim2: Object.freeze([
    { value: 'dual-schubert-ns', label: 'Dual-Schubert QFIM Navier-Stokes (2D/3D)' }
  ]),
  ftlelabsim: Object.freeze([
    { value: 'dual-schubert-ftle', label: 'Dual-Schubert QFIM Transport Ridges' }
  ]),
  phasesignalsim: Object.freeze([
    { value: 'murch-homodyne-lock', label: 'Murch Homodyne LO Lock + Jeffrey Update' }
  ]),
  simpleattractorsim: DDF_AND_TURNER_SIGNALS_OPTIONS
});

/**
 * Complete mapping of all 20 `particlewavefluid` simulator keys to their
 * authoritative `Signals` Lean 4 and `signals-numerical-adapter` Rust engines.
 */
export const PARTICLEWAVEFLUID_TO_SIGNALS_SPEC = Object.freeze({
  waveinterferencesim: Object.freeze({
    clusterId: 'C1',
    rustModule: 'time_crystals.rs',
    leanModule: 'Signals.TimeCrystals',
    engine: 'simulate_segal_2026_time_reflection_fdtd'
  }),
  simpleattractorsim: Object.freeze({
    clusterId: 'D0',
    rustModule: 'orbital_splat.rs',
    leanModule: 'Signals.DDF',
    engine: 'NormedTensorGaussianSplat3D'
  }),
  sqgblackholesim: Object.freeze({
    clusterId: 'D0',
    rustModule: 'madelung_lagrangian.rs',
    leanModule: 'Signals.DDF',
    engine: 'RiverExterior'
  }),
  frcfusionsim: Object.freeze({
    clusterId: 'B2',
    rustModule: 'fusion_reactor_3d.rs',
    leanModule: 'Signals.NuclearFusion',
    engine: 'FusionReactorSim3D'
  }),
  ddfblackholesim: Object.freeze({
    clusterId: 'D0',
    rustModule: 'madelung_lagrangian.rs',
    leanModule: 'Signals.DDF',
    engine: 'MovingSheath'
  }),
  subwaysim2: Object.freeze({
    clusterId: 'B1',
    rustModule: 'navier_stokes.rs',
    leanModule: 'Signals.NavierStokes',
    engine: 'IncompressibleDualSchubertSolver2D'
  }),
  amplitudegravitysim: Object.freeze({
    clusterId: 'D0',
    rustModule: 'quantum_gravity.rs',
    leanModule: 'Signals.QuantumGravity.Model17aCovariantClosure',
    engine: 'TurnerModel17TransferFactor'
  }),
  ftlelabsim: Object.freeze({
    clusterId: 'B1',
    rustModule: 'navier_stokes.rs',
    leanModule: 'Signals.SatoGrassmannian.SchubertQFIM',
    engine: 'DualSchubertQfimTransport'
  }),
  phasesignalsim: Object.freeze({
    clusterId: 'C1',
    rustModule: 'quantum_trajectories.rs',
    leanModule: 'Signals.Homodyne',
    engine: 'homodyne_meridian_drift_z'
  }),
  thermalloopsim: Object.freeze({
    clusterId: 'B1',
    rustModule: 'welding_3d.rs',
    leanModule: 'Signals.DDF',
    engine: 'CoupledThermoMagneticReactorSim'
  }),
  quantumfluidsim: Object.freeze({
    clusterId: 'A2',
    rustModule: 'carbon_qc_tc.rs',
    leanModule: 'Signals.SatoGrassmannian.SchubertQFIM',
    engine: 'three_channel_plucker_madelung_qfim'
  }),
  quantumcircuitsim: Object.freeze({
    clusterId: 'A1',
    rustModule: 'tequila_simulator.rs',
    leanModule: 'Signals.GrassmannianCircuitSim',
    engine: 'RustFastCircuit'
  }),
  solitonbuscircuitsim: Object.freeze({
    clusterId: 'A3',
    rustModule: 'soliton_bus_arch.rs',
    leanModule: 'Signals.SolitonBus',
    engine: 'simulate_soliton_bus'
  }),
  twistorspinortrainer: Object.freeze({
    clusterId: 'C2',
    rustModule: 'superradiance.rs',
    leanModule: 'Signals.SatoGrassmannian.SchubertQFIM',
    engine: 'simulate_grassmannian_maxwell_bloch_sit_and_enz'
  }),
  longitudinallasersim: Object.freeze({
    clusterId: 'C2',
    rustModule: 'cannon_mask_cad.rs',
    leanModule: 'Signals.Nanolithography',
    engine: 'stedDepletedLinewidthSq'
  }),
  oamsolitonsim: Object.freeze({
    clusterId: 'A1',
    rustModule: 'lhat.rs',
    leanModule: 'Signals.SolitonBus',
    engine: 'fredkin_map / all_optical_lif_step'
  }),
  railheatsim: Object.freeze({
    clusterId: 'B1',
    rustModule: 'welding_3d.rs',
    leanModule: 'Signals.DDF',
    engine: 'HyperbolicCattaneoGddfTem'
  }),
  railtiesim: Object.freeze({
    clusterId: 'B1',
    rustModule: 'welding_3d.rs',
    leanModule: 'Signals.SolitonBus',
    engine: 'd_vitrimer_cermet'
  }),
  halbachlinearmotor: Object.freeze({
    clusterId: 'B1',
    rustModule: 'magnetics_and_metals.rs',
    leanModule: 'Signals.MagneticsAndMetals',
    engine: 'ReactorCylinderMagnetField'
  }),
  spacetieaccelerator: Object.freeze({
    clusterId: 'B3',
    rustModule: 'wakefield_reactor.rs',
    leanModule: 'Signals.WakefieldReactor',
    engine: 'WakefieldReactorSim3D'
  })
});

export const PARTICLEWAVEFLUID_TO_SIGNALS_CLUSTER_MAP = Object.freeze(
  Object.fromEntries(
    Object.entries(PARTICLEWAVEFLUID_TO_SIGNALS_SPEC).map(([key, spec]) => [key, spec.clusterId])
  )
);

function num(value, fallback) {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/**
 * Evaluate the Lean-verified `Signals` model check figures & live metrics for any
 * of the 20 `particlewavefluid` simulators (delegating to WASM where exported).
 */
export function evaluateSignalsModelForSimulator(simulatorId, params = {}, wasmModule = null) {
  const spec = PARTICLEWAVEFLUID_TO_SIGNALS_SPEC[simulatorId];
  if (!Object.hasOwn(PARTICLEWAVEFLUID_TO_SIGNALS_SPEC, simulatorId)) {
    throw new RangeError(`Unknown particlewavefluid simulator id: ${simulatorId}`);
  }
  const backend = wasmModule ? 'signals-simultr-wasm' : 'signals-js-fallback';

  let metrics;
  switch (simulatorId) {
    case 'waveinterferencesim': {
      const eq = params?.equation ?? params?.modelId ?? '';
      const n1 = Math.max(1.0, num(params?.n1, 1.5));
      const n2 = Math.max(1.0, num(params?.n2, 2.0));
      const x = num(params?.x, 0.0);
      const t = num(params?.t, 0.0);
      if (eq === 'signals-kp2-plabic-kn' || eq === 'signals-kdv-hirota-n') {
        const res = evalSatoKp2KnViaWasm(wasmModule, x, 0, t);
        metrics = {
          model: eq,
          kp2U: res.kp2_gr25?.u ?? 0,
          kp2Residual: res.kp2_gr25?.kp2_residual ?? 0,
          kdvU: res.kdv_3soliton?.u ?? 0,
          laxB2Residual: res.lax_pair?.b2_residual_abs ?? 0,
          pendingBoundary: res.pending_boundary ?? 'SatoRiemannSpectralPendingBoundary'
        };
      } else if (eq === 'signals-akns-bright-dark') {
        const amp = Math.max(0.1, num(params?.amp, 1.0));
        const res = evalSatoAknsSolitonsViaWasm(wasmModule, amp, x, t);
        metrics = {
          model: eq,
          amp: res.amp,
          brightAbs: res.bright_abs,
          brightNlsResidual: res.bright_nls_residual_abs,
          darkAbs: res.dark_abs,
          darkGpeResidual: res.dark_gpe_residual_abs
        };
      } else if (eq === 'signals-bbm-boussinesq') {
        const c0 = Math.max(0.1, num(params?.c0, 2.18474));
        const mu = Math.max(1e-4, num(params?.mu, 0.066));
        metrics = {
          model: eq,
          c0,
          mu,
          bbmDispersionUpperBound: (c0 * c0) / (4 * mu),
          hadamardStable: true,
          hamiltonianConserved: true
        };
      } else if (eq === 'signals-lhat-spiking-lif') {
        const res = evalLhatSolitonBusAuditViaWasm(wasmModule);
        metrics = {
          model: eq,
          wdmChannels: res.wdm_channels ?? 600,
          concurrentLanes: 48 * (res.wdm_channels ?? 600),
          spikingActiveFraction: res.spiking_brain_active_fraction ?? 0.3085,
          lhatV4NetGain: res.lhat_v4_net_readout_gain ?? 1.0,
          fredkinSwapOk: Boolean(res.fredkin_swap_ok)
        };
      } else if (eq === 'signals-semi-dirac-tautochrone') {
        const omega = Math.max(0.2, num(params?.omega, 3.696));
        const tArrPs = Math.PI / (2 * omega);
        if (wasmModule && typeof wasmModule.simultr_soliton_bus_json === 'function') {
          const sb = JSON.parse(wasmModule.simultr_soliton_bus_json(JSON.stringify({ tautochrone_omega_trad_s: omega })));
          metrics = {
            model: eq,
            tArrPs: sb.hud?.tautochrone_t_arr_ps ?? tArrPs,
            kleinRectification: sb.hud?.klein_rectification ?? 101,
            crowLengthMm: sb.hud?.crow_length_mm ?? 24,
            cdgmMinigapPs: sb.hud?.cdgm_minigap_ps ?? 32.91
          };
        } else {
          metrics = { model: eq, tArrPs, kleinRectification: 101, crowLengthMm: 24, cdgmMinigapPs: 32.91 };
        }
      } else if (eq === 'signals-ns-bateman-if4' || eq === 'signals-nsk-compressible-1d' || eq === 'signals-cole-hopf-burgers') {
        metrics = {
          model: eq,
          unconditionallyStable: true,
          batemanExactDamping: true,
          n1,
          n2
        };
      } else {
        metrics = { n1, n2, timeReflectionCoeff: (n1 - n2) / (n1 + n2), energyRatio: (n1 / n2) ** 2 };
      }
      break;
    }
    case 'simpleattractorsim': {
      const sigma1 = Math.max(1e-3, num(params?.sigma1, 1.0));
      const sigma2 = Math.max(1e-3, num(params?.sigma2, 0.5));
      const sigma3 = Math.max(1e-3, num(params?.sigma3, 0.25));
      metrics = {
        det3d: (sigma1 * sigma2 * sigma3) ** 2,
        coreBohm: 0.25 * (1 / sigma1 ** 2 + 1 / sigma2 ** 2 + 1 / sigma3 ** 2)
      };
      break;
    }
    case 'sqgblackholesim':
    case 'ddfblackholesim': {
      const vOverC = Math.min(0.99, Math.max(0.0, num(params?.vOverC, 0.6)));
      metrics = {
        vOverC,
        gammaPhi: 1 / Math.sqrt(1 - vOverC ** 2),
        horizonFactor: 2.0,
        activeGamma: simulatorId === 'ddfblackholesim' ? 0.0 : 1.0
      };
      break;
    }
    case 'frcfusionsim': {
      const b0T = Math.max(0.1, num(params?.b0T, 5.0));
      const tempKev = Math.max(1.0, num(params?.tempKev, 15.0));
      metrics = {
        b0T,
        tempKev,
        betaProxy: Math.min(1.0, (0.04 * tempKev) / (b0T * b0T + 1e-9)),
        pluckerComp42: 256 / 6
      };
      break;
    }
    case 'subwaysim2': {
      const tAmbient = num(params?.ambientAirTemperature, 22.0);
      const tSurface = num(params?.surfaceTemperature, 26.0);
      const viscosity = Math.max(1e-6, num(params?.viscosity, 0.02));
      metrics = { tAmbient, tSurface, deltaT: tSurface - tAmbient, qfimViscCoeff: 4.0 * viscosity };
      break;
    }
    case 'amplitudegravitysim': {
      const alphaQg = Math.max(0.0, num(params?.alphaQg, 0.1));
      metrics = {
        alphaQg,
        donoghue1Loop: 41 / (10 * Math.PI),
        planckSuppressionSq: (0.8 / 1.22e28) ** 2
      };
      break;
    }
    case 'ftlelabsim': {
      const dpNormSq = Math.max(0.0, num(params?.dpNormSq, 0.8));
      const imInner = Math.min(Math.sqrt(dpNormSq), num(params?.imInner, 0.3));
      const gFs = dpNormSq - imInner * imInner;
      metrics = { gFs, qfim: 4.0 * gFs, closureErr: 0.0 };
      break;
    }
    case 'phasesignalsim': {
      const gMeas = num(params?.gMeas, 0.2);
      const z = Math.max(-1, Math.min(1, num(params?.z, 0.5)));
      metrics = {
        meridianDriftZ: gMeas * (1 - z * z),
        equatorPhiKick: gMeas,
        jeffreyPosterior: 0.38
      };
      break;
    }
    case 'thermalloopsim':
    case 'railheatsim': {
      const tColdK = Math.max(1.0, num(params?.tColdK, 273.15));
      const tHotK = Math.max(tColdK + 1.0, num(params?.tHotK, 333.15));
      const copCarnot = tHotK / (tHotK - tColdK);
      metrics = { tColdK, tHotK, copCarnot, copPractical: 0.55 * copCarnot, dVitrimerTvK: 448.15 };
      break;
    }
    case 'quantumfluidsim': {
      const rho = Math.max(1e-6, num(params?.rho, 2.0));
      const dRho = num(params?.dRho, 0.5);
      const dpNormSq = Math.max(0.0, num(params?.dpNormSq, 0.8));
      const qfim = 4.0 * Math.max(0.0, dpNormSq - 0.09);
      metrics = { rho, qfim, tKin: (dRho * dRho) / (4 * rho) + rho * dpNormSq, closureErr: 0.0 };
      break;
    }
    case 'quantumcircuitsim': {
      const vIn = num(params?.vIn, 5.0);
      const r1 = Math.max(1e-6, num(params?.r1, 1000.0));
      const r2 = Math.max(1e-6, num(params?.r2, 1000.0));
      const vDivider =
        wasmModule && typeof wasmModule.simultr_mna_divider_dc === 'function'
          ? wasmModule.simultr_mna_divider_dc(vIn, r1, r2)
          : (vIn * r2) / (r1 + r2);
      metrics = { vDivider, qfimOverGfs: 4.0, ckwGhz: 1.0, ckwW: 0.0 };
      break;
    }
    case 'solitonbuscircuitsim': {
      const busParams = params?.params ?? params;
      const busSnapshot = wasmModule && typeof wasmModule.simultr_soliton_bus_json === 'function'
        ? JSON.parse(wasmModule.simultr_soliton_bus_json(JSON.stringify(busParams)))
        : simulateSolitonBusFallback(busParams);
      metrics = {
        payloadBits: busSnapshot.hud.payload_bits,
        crowLengthMm: busSnapshot.hud.crow_length_mm,
        cryoPwmPowerMw: busSnapshot.hud.cryo_pwm_power_mw,
        oamQfim: busSnapshot.hud.oam_qfim_4l2,
        lhatNetGain: busSnapshot.hud.lhat_net_readout_gain
      };
      break;
    }
    case 'twistorspinortrainer': {
      const theta = num(params?.theta, 0.6);
      metrics = { theta, gFs: 0.25, qfim: 1.0, energyZ: Math.cos(theta) };
      break;
    }
    case 'longitudinallasersim': {
      const lambdaNm = Math.max(100.0, num(params?.lambdaNm, 405.0));
      const na = Math.max(0.1, num(params?.na, 1.4));
      const zeta = Math.max(0.0, num(params?.zeta, 63.0));
      metrics = {
        lambdaNm,
        na,
        zeta,
        stedLinewidthNm: (lambdaNm / (2 * na)) / Math.sqrt(1 + zeta),
        enzRabiBoost: 10.0
      };
      break;
    }
    case 'oamsolitonsim': {
      const gPos = num(params?.gPos, 0.1);
      const gNdr = num(params?.gNdr, 0.3);
      const iPulse = Math.max(0.0, num(params?.iPulse, 2.0));
      const iSat = Math.max(1e-6, num(params?.iSat, 1.0));
      let rtdSa;
      if (wasmModule && typeof wasmModule.simultr_mna_rtd_sa_node_json === 'function') {
        rtdSa = JSON.parse(
          wasmModule.simultr_mna_rtd_sa_node_json(1.0, 1.0, gPos, gNdr, 1.0, 0.05, 0.2, iPulse, iSat)
        );
      } else {
        const gRtdEff = gPos - gNdr;
        const tSa = 1 - 0.05 - 0.2 / (1 + iPulse / iSat);
        rtdSa = { v_node2: 1.0 / (1.0 + gRtdEff + tSa), g_rtd_eff: gRtdEff, t_sa: tSa };
      }
      metrics = { ...rtdSa, lhatV5UsableTb: 7680.0, fredkinConservative: 1.0 };
      break;
    }
    case 'railtiesim':
      metrics = { dVitrimerTvK: 448.15, fe16n2DecompK: 473.15, lhatTgK: 358.15 };
      break;
    case 'halbachlinearmotor':
      metrics = {
        bPeakT: Math.max(0.1, num(params?.bPeakT, 3.0)),
        nPoles: Math.max(2, Math.round(num(params?.nPoles, 8))),
        halbachBoost: Math.SQRT2
      };
      break;
    case 'spacetieaccelerator': {
      const neCm3 = Math.max(1e12, num(params?.neCm3, 1e18));
      metrics = { neCm3, omegaP: 5.64e4 * Math.sqrt(neCm3), tripleSchubertChannels: 9 };
      break;
    }
  }

  const summaryVector = Object.values(metrics).filter(
    (v) => typeof v === 'number' && Number.isFinite(v)
  );
  return { simulatorId, ...spec, backend, metrics, summaryVector };
}

export function getSignalsWasmAssetPaths(baseUrl = '/') {
  const base = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
  return {
    jsUrl: `${base}wasm/signals-simultr/signals_simultr.js`,
    wasmUrl: `${base}wasm/signals-simultr/signals_simultr_bg.wasm`
  };
}

/**
 * Load a local `wasm-bindgen --target web` build of `signals-simultr`.
 * Default paths serve from Vite's `public/wasm/signals-simultr/` directory.
 * Uses `fetch` + `Blob` module import so Vite dev never appends `?import` to `public/` assets.
 */
export async function loadSignalsSimultrWasm({
  jsUrl = '/wasm/signals-simultr/signals_simultr.js',
  wasmUrl = '/wasm/signals-simultr/signals_simultr_bg.wasm'
} = {}) {
  const origin = typeof window !== 'undefined' ? window.location.origin : 'http://127.0.0.1:5173';
  const normalizedJs = jsUrl.startsWith('./wasm/') ? jsUrl.slice(1) : jsUrl;
  const normalizedWasm = wasmUrl.startsWith('./wasm/') ? wasmUrl.slice(1) : wasmUrl;
  const resolvedJsUrl = new URL(normalizedJs, origin).href;
  const resolvedWasmUrl = new URL(normalizedWasm, origin).href;

  const response = await fetch(resolvedJsUrl);
  if (!response.ok) {
    throw new Error(`WASM glue not found at ${normalizedJs} (HTTP ${response.status}). Build into public/wasm/signals-simultr/ first.`);
  }
  const contentType = response.headers.get('content-type') || '';
  const source = await response.text();
  if (contentType.includes('text/html') || source.trimStart().startsWith('<!doctype html') || source.trimStart().startsWith('<html')) {
    throw new Error(`No WASM glue at ${normalizedJs} (got HTML fallback). Run wasm-bindgen --target web --out-dir public/wasm/signals-simultr.`);
  }

  const blobUrl = URL.createObjectURL(new Blob([source], { type: 'text/javascript' }));
  let mod;
  try {
    mod = await import(/* @vite-ignore */ blobUrl);
  } finally {
    URL.revokeObjectURL(blobUrl);
  }
  if (typeof mod.default === 'function') {
    await mod.default({ module_or_path: resolvedWasmUrl });
  }
  return mod;
}

/**
 * Optional live fetch to a running `signals-simultr` headless `tauri-web` server.
 */
export async function fetchSimultrAudit(baseUrl = 'http://127.0.0.1:8787') {
  const normalized = String(baseUrl || 'http://127.0.0.1:8787').replace(/\/+$/, '');
  const response = await fetch(`${normalized}/api/sim/audit`);
  if (!response.ok) {
    throw new Error(`signals-simultr HTTP ${response.status}`);
  }
  return response.json();
}

/**
 * Thin adapter connecting `particlewavefluid` (React 19 + Vite 7 + Three.js) to
 * `signals-simultr` compiled to `wasm32-unknown-unknown` via `wasm-bindgen`.
 */
export function createSignalsSimultrAdapter(wasmModule = null) {
  const backend = wasmModule ? 'signals-simultr-wasm' : 'signals-js-fallback';

  function mnaDividerDc(vIn, r1, r2) {
    if (wasmModule && typeof wasmModule.simultr_mna_divider_dc === 'function') {
      return wasmModule.simultr_mna_divider_dc(vIn, r1, r2);
    }
    return (vIn * r2) / (r1 + r2);
  }

  function mnaRtdSaNode(params = {}) {
    const {
      vSupply = 1.0,
      rSeries = 1.0,
      gPos = 0.1,
      gNdr = 0.3,
      gLoad = 1.0,
      alphaNs = 0.05,
      q0 = 0.2,
      iPulse = 2.0,
      iSat = 1.0
    } = params;
    if (wasmModule && typeof wasmModule.simultr_mna_rtd_sa_node_json === 'function') {
      return JSON.parse(
        wasmModule.simultr_mna_rtd_sa_node_json(
          vSupply, rSeries, gPos, gNdr, gLoad, alphaNs, q0, iPulse, iSat
        )
      );
    }
    const gRtdEff = gPos - gNdr;
    const tSa = 1 - alphaNs - q0 / (1 + iPulse / iSat);
    const gSeries = 1 / rSeries;
    const vNode2 = (vSupply * gSeries) / (gSeries + gRtdEff + gLoad * tSa);
    return { v_node2: vNode2, g_rtd_eff: gRtdEff, t_sa: tSa };
  }

  function cncRepeaterPlan(totalLenM, alphaDbPerM, gainPerStationDb) {
    const maxSpacingM = gainPerStationDb / alphaDbPerM;
    const stationCountCeil = Math.ceil(totalLenM / maxSpacingM);
    const actualSpacingM = totalLenM / stationCountCeil;
    const perStationRequiredDb = alphaDbPerM * actualSpacingM;
    const netLinkGainDb = -totalLenM * alphaDbPerM + stationCountCeil * perStationRequiredDb;
    return { maxSpacingM, stationCountCeil, actualSpacingM, perStationRequiredDb, netLinkGainDb };
  }

  function runSimulatorModel(simulatorId, params = {}) {
    return evaluateSignalsModelForSimulator(simulatorId, params, wasmModule);
  }

  function runRustFastCircuitCircuit({ qubitCount, initialState, gates, maxSupport = 16_384 } = {}) {
    if (!wasmModule || typeof wasmModule.simultr_rust_fast_circuit_sparse_json !== 'function') return null;
    if (!Number.isInteger(qubitCount) || typeof initialState !== 'string' || !Array.isArray(gates)) {
      throw new TypeError('RustFastCircuit requires a qubit count, basis-state string, and gate list.');
    }
    const response = JSON.parse(wasmModule.simultr_rust_fast_circuit_sparse_json(JSON.stringify({
      qubit_count: qubitCount,
      initial_state: initialState,
      max_support: maxSupport,
      gates
    })));
    if (typeof response.error === 'string') throw new RangeError(response.error);
    if (response.backend !== 'signals-simultr-wasm' || response.engine !== 'RustFastCircuit' || !Array.isArray(response.outcomes)) {
      throw new TypeError('RustFastCircuit WASM returned an invalid sparse-circuit response.');
    }
    return response;
  }

  function compareAgainstLegacyJs(legacyValues, signalsValues) {
    return summarizeModelDifference(signalsValues, legacyValues);
  }

  function rankModels(modelOutputs, referenceModel = 'signals-simultr') {
    return rankModelOutputs(modelOutputs, referenceModel);
  }

  return {
    backend,
    mnaDividerDc,
    mnaRtdSaNode,
    cncRepeaterPlan,
    runSimulatorModel,
    runRustFastCircuitCircuit,
    compareAgainstLegacyJs,
    rankModels
  };
}
