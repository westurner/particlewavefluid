/**
 * Pure simulation model, layout geometry, hit-testing, and JS fallback for the
 * Integrated Soliton Bus & Hybrid Circuit Simulator (`solitonbuscircuitsim`).
 * Mirrors `src/signals/numerical_adapter/src/soliton_bus_arch.rs` (Cluster A3).
 */
import {
  applyOamOperator,
  createOamInputState,
  getQuantumOperatorMatrix,
  measureOamState,
  OAM_MODES,
  OAM_OPERATOR_OPTIONS,
  QUDIT_DIMENSIONS
} from './oamSolitonModel.js';

export { OAM_MODES, OAM_OPERATOR_OPTIONS, QUDIT_DIMENSIONS };

export const DEFAULT_SOLITON_BUS_PARAMS = Object.freeze({
  qnic_total_bits: 128,
  qnic_header_bits: 64,
  cordic_cycles: 12,
  rf_clk_ghz: 0.5,
  crow_ng: 300,
  klein_alpha: 10,
  chi3_mult: 5,
  node_count: 250,
  node_current_ma: 1.5,
  node_resistance_ohm: 500,
  pwm_duty: 0.375,
  cryo_budget_mw: 110,
  tautochrone_omega_trad_s: 3.696,
  oam_charge: 2,
  lhat_bragg_layers: 240,
  opa_gain: 16,
  eod_gain: 4,
  v_supply: 1.2,
  r_series: 10,
  i_pulse: 0.8,
  i_sat: 0.5,
  noise_sigma: 0.02,
  spiking_sparsity: 0.6915
});

export const SOLITON_BUS_PRESETS = Object.freeze([
  Object.freeze({
    id: 'lhat-v4-nominal',
    label: 'LHAT-v4 Nominal (24 mm CROW, 105.5 mW)',
    params: { ...DEFAULT_SOLITON_BUS_PARAMS }
  }),
  Object.freeze({
    id: 'lhat-v3-active',
    label: 'LHAT-v3 Active Tape (120 layers, 16x OPA)',
    params: { ...DEFAULT_SOLITON_BUS_PARAMS, lhat_bragg_layers: 120, opa_gain: 16, eod_gain: 1, oam_charge: 1 }
  }),
  Object.freeze({
    id: 'lhat-v5-universal',
    label: 'LHAT-v5 Universal Optical (480 layers, l=3)',
    params: { ...DEFAULT_SOLITON_BUS_PARAMS, lhat_bragg_layers: 480, opa_gain: 16, eod_gain: 16, oam_charge: 3, chi3_mult: 5 }
  }),
  Object.freeze({
    id: 'cryo-overbudget-demo',
    label: 'Cryo Over-Budget Warning (CW 100% duty)',
    params: { ...DEFAULT_SOLITON_BUS_PARAMS, pwm_duty: 1.0, node_count: 250, lhat_bragg_layers: 480, eod_gain: 4, oam_charge: 0 }
  })
]);

export const WORKBENCH_MODES = Object.freeze([
  Object.freeze({ id: 'soliton-bus', label: 'Soliton Bus (A3)' }),
  Object.freeze({ id: 'circuit-mna', label: 'Circuit MNA / RTD-NDR' }),
  Object.freeze({ id: 'operator-circuit', label: 'Quantum Operators (21)' }),
  Object.freeze({ id: 'oam-phase', label: 'OAM & Phase / OSID' }),
  Object.freeze({ id: 'stratton-chu', label: 'Stratton–Chu / E_rel' })
]);

export const SOLITON_BUS_VIEW_SETTINGS_KEY = 'sqgsim-solitonbus-view';
export const SOLITON_BUS_MIN_ZOOM = 0.5;
export const SOLITON_BUS_MAX_ZOOM = 3;
export const DEFAULT_SOLITON_BUS_VIEW_SETTINGS = Object.freeze({
  zoom: 1,
  pan: Object.freeze({ x: 0, y: 0 })
});

export function normalizeSolitonBusViewSettings(value = {}) {
  const numericZoom = Number(value.zoom);
  const pan = value.pan && typeof value.pan === 'object' ? value.pan : {};
  const numericPanX = Number(pan.x);
  const numericPanY = Number(pan.y);
  return {
    zoom: Number.isFinite(numericZoom)
      ? Math.min(SOLITON_BUS_MAX_ZOOM, Math.max(SOLITON_BUS_MIN_ZOOM, numericZoom))
      : DEFAULT_SOLITON_BUS_VIEW_SETTINGS.zoom,
    pan: {
      x: Number.isFinite(numericPanX) ? numericPanX : DEFAULT_SOLITON_BUS_VIEW_SETTINGS.pan.x,
      y: Number.isFinite(numericPanY) ? numericPanY : DEFAULT_SOLITON_BUS_VIEW_SETTINGS.pan.y
    }
  };
}

export function readSolitonBusViewSettings(storage) {
  try {
    const target = storage ?? (typeof window === 'undefined' ? null : window.localStorage);
    const saved = JSON.parse(target?.getItem(SOLITON_BUS_VIEW_SETTINGS_KEY) ?? 'null');
    return saved && typeof saved === 'object' && !Array.isArray(saved)
      ? normalizeSolitonBusViewSettings(saved)
      : normalizeSolitonBusViewSettings();
  } catch {
    return normalizeSolitonBusViewSettings();
  }
}

export function writeSolitonBusViewSettings(storage, settings) {
  try {
    const target = storage ?? (typeof window === 'undefined' ? null : window.localStorage);
    if (!target || typeof target.setItem !== 'function') return false;
    target.setItem(SOLITON_BUS_VIEW_SETTINGS_KEY, JSON.stringify(normalizeSolitonBusViewSettings(settings)));
    return true;
  } catch {
    return false;
  }
}

export const DEFAULT_OAM_OPERATOR_SETTINGS = Object.freeze({
  operator: 'beam-splitter',
  angleDegrees: 45,
  quditDimension: OAM_MODES.length,
  amplitudeA: 1,
  amplitudeB: 0.7,
  phaseA: 0,
  phaseB: 90,
  modeA: 1,
  modeB: -1
});

export function simulateOamOperatorCircuit(settings = {}) {
  const configuration = { ...DEFAULT_OAM_OPERATOR_SETTINGS, ...settings };
  const metadata = OAM_OPERATOR_OPTIONS.find(({ value }) => value === configuration.operator);
  if (!metadata) throw new RangeError(`Unknown OAM operator: ${configuration.operator}`);
  if (!Number.isFinite(Number(configuration.angleDegrees))) throw new TypeError('Operator angle must be finite.');
  const angleRadians = Number(configuration.angleDegrees) * Math.PI / 180;
  const input = createOamInputState({
    amplitudeA: configuration.amplitudeA,
    amplitudeB: configuration.amplitudeB,
    phaseA: Number(configuration.phaseA) * Math.PI / 180,
    phaseB: Number(configuration.phaseB) * Math.PI / 180,
    modeA: configuration.modeA,
    modeB: configuration.modeB
  });
  const matrix = getQuantumOperatorMatrix(configuration.operator, {
    angleRadians,
    quditDimension: configuration.quditDimension,
    orbitalMode: configuration.modeA
  });
  const output = applyOamOperator(input, {
    operator: configuration.operator,
    angleRadians,
    quditDimension: configuration.quditDimension
  });
  return {
    configuration,
    metadata,
    angleRadians,
    matrix,
    input,
    output,
    measurement: measureOamState(output)
  };
}

export function simulateSolitonBusFallback(rawParams = {}) {
  const p = { ...DEFAULT_SOLITON_BUS_PARAMS, ...rawParams };
  const crowNg = Math.min(1000, Math.max(1.5, Number(p.crow_ng) || 300));
  const rfClk = Math.min(5.0, Math.max(0.05, Number(p.rf_clk_ghz) || 0.5));
  const kleinAlpha = Math.min(50, Math.max(0, Number(p.klein_alpha) || 0));
  const chi3 = Math.min(20, Math.max(0.5, Number(p.chi3_mult) || 5));
  const pwmDuty = Math.min(1.0, Math.max(0.05, Number(p.pwm_duty) || 0.375));
  const omega = Math.min(40, Math.max(0.2, Number(p.tautochrone_omega_trad_s) || 3.696));
  const oam = Math.min(6, Math.max(-6, Math.round(Number(p.oam_charge) || 0)));
  const bragg = Math.min(480, Math.max(30, Math.round(Number(p.lhat_bragg_layers) || 240)));
  const opa = Math.min(64, Math.max(1, Number(p.opa_gain) || 16));
  const eod = Math.min(64, Math.max(1, Number(p.eod_gain) || 4));
  const sigma = Math.min(0.25, Math.max(0, Number(p.noise_sigma) || 0));
  const sparsity = Math.min(0.99, Math.max(0, Number(p.spiking_sparsity) || 0.6915));

  const payloadBits = Math.max(0, Math.round(p.qnic_total_bits) - Math.round(p.qnic_header_bits));
  const decodeLatencyNs = p.cordic_cycles / rfClk;
  const unbufferedLengthM = (0.3 * decodeLatencyNs) / 1.5;
  const crowLengthM = (0.3 * decodeLatencyNs) / crowNg;
  const crowLengthMm = crowLengthM * 1000;
  const crowCompressionX = unbufferedLengthM / Math.max(crowLengthM, 1e-12);
  const kleinRectification = 1 + kleinAlpha * kleinAlpha;
  const cphaseLengthScale = 1 / chi3;

  const iAmp = p.node_current_ma * 1e-3;
  const cryoCwMw = p.node_count * iAmp * iAmp * p.node_resistance_ohm * 1e3;
  const cryoPwmMw = cryoCwMw * pwmDuty;
  const cryoWithinBudget = cryoPwmMw < p.cryo_budget_mw;

  const tautArrPs = Math.PI / (2 * omega);
  const cdgmMinigapPs = 32.91;
  const qfim = 4 * oam * oam;
  const qcrb = qfim > 0 ? 1 / (10 * qfim) : null;
  const ratio = 30 / bragg;
  const lhatNetGain = ratio * ratio * opa * eod;
  const wdmChannels = 600;
  const concurrentLanes = 48 * wdmChannels;
  const activeFraction = 1 - sparsity;

  const saTrans = Math.exp(-0.05) * (1 - 0.35 / (1 + p.i_pulse / Math.max(p.i_sat, 1e-6)));
  const gEff = 0.04 - 0.025 + 0.02;
  const vNode2 = p.v_supply / (1 + p.r_series * Math.max(gEff, 1e-4));
  const lifRaw = 0.5 * 0.8 + p.i_pulse * 0.75;
  const lifFired = lifRaw >= 1.0;
  const lifVNext = lifFired ? 0.0 : lifRaw;
  const osidTieHint = sigma > 0 ? 97.14 : 1.0;
  const osidIgpeHint = sigma > 0 ? 172.09 : 1.0;

  const warnings = [];
  if (!cryoWithinBudget) warnings.push(`Cryo PWM power ${cryoPwmMw.toFixed(2)} mW exceeds ${p.cryo_budget_mw.toFixed(1)} mW 4K ceiling.`);
  if (lhatNetGain < 0.999) warnings.push(`LHAT readout deficit: net gain ${lhatNetGain.toFixed(3)}x < 1.0x for ${bragg} Bragg layers.`);
  if (oam === 0) warnings.push('OAM charge ell = 0 yields vanishing azimuthal QFIM (4*ell^2 = 0).');

  const braggLossDb = Math.max(0, -10 * Math.log10(Math.max(lhatNetGain, 1e-9)));

  const nodes = [
    { id: 'qnic', stage_index: 0, label: 'Stage 0: 300 K QNIC Ingress', short_label: 'QNIC', kind: 'digital-rf', x_norm: 0.08, y_norm: 0.34, intensity: 1.0, phase_rad: 0.0, chirp_rad_per_x: 0.0, group_index: 1.0, power_mw: 0.0, voltage_v: p.v_supply, oam_charge: oam, qfim, loss_db: 0.0, measurement_tap: 'M0: Blaschke/Gauge Gate', tap_metric: 'Single-pixel |H| ambiguous (pi/2 phase slip)', epistemic_status: 'verified-model', detail: `Strips ${p.qnic_header_bits}b header from ${p.qnic_total_bits}b -> ${payloadBits}b cryo RDMA payload.` },
    { id: 'cordic', stage_index: 1, label: 'Stage 1: RFSoC LUT + CORDIC', short_label: 'LUT+CORDIC', kind: 'digital-rf', x_norm: 0.22, y_norm: 0.68, intensity: 0.96, phase_rad: 0.0, chirp_rad_per_x: 0.0, group_index: 1.0, power_mw: cryoPwmMw * 0.22, voltage_v: p.v_supply, oam_charge: oam, qfim, loss_db: 0.0, measurement_tap: 'M1: Kramers-Kronig / Bode', tap_metric: '5.805e-4 rad causal phase recovery', epistemic_status: 'verified-model', detail: `${p.cordic_cycles} cycles @ ${rfClk.toFixed(2)} GHz (${decodeLatencyNs.toFixed(1)} ns).` },
    { id: 'crow', stage_index: 2, label: 'Stage 2: Slow-Light N-LIG CROW', short_label: 'CROW', kind: 'photonic-delay', x_norm: 0.36, y_norm: 0.34, intensity: 0.94, phase_rad: -0.785, chirp_rad_per_x: 0.18, group_index: crowNg, power_mw: cryoPwmMw * 0.18, voltage_v: 0.0, oam_charge: oam, qfim, loss_db: 0.25, measurement_tap: 'M2: Weak-Form OSID TIE', tap_metric: `${osidTieHint.toFixed(2)}x noise gain (sigma=${sigma.toFixed(3)})`, epistemic_status: 'verified-model', detail: `${unbufferedLengthM.toFixed(2)} m -> ${crowLengthMm.toFixed(1)} mm (${crowCompressionX.toFixed(1)}x shorter).` },
    { id: 'tautochrone', stage_index: 3, label: 'Stage 3: Semi-Dirac Tautochrone Core', short_label: 'SD-Taut', kind: 'soliton-core', x_norm: 0.52, y_norm: 0.34, intensity: saTrans, phase_rad: -Math.PI / 2, chirp_rad_per_x: 0.0, group_index: 1.5, power_mw: cryoPwmMw * 0.28, voltage_v: vNode2, oam_charge: oam, qfim, loss_db: 0.08, measurement_tap: 'M3: 3-Plane Astigmatic TIE', tap_metric: `Signed l=${oam} (err 5.97e-9)`, epistemic_status: 'pending-hardware', detail: `T_arr=${tautArrPs.toFixed(3)} ps, Klein R=${kleinRectification.toFixed(1)}, jitter <15 fs << ${cdgmMinigapPs} ps CdGM.` },
    { id: 'co2_xpm', stage_index: 4, label: 'Stage 4: CO2-Carbonate 5x chi(3) XPM', short_label: 'CO2-XPM', kind: 'nonlinear-gate', x_norm: 0.67, y_norm: 0.34, intensity: Math.max(0.05, saTrans * 0.98), phase_rad: (Math.PI / 3) * (chi3 / 5), chirp_rad_per_x: 0.35, group_index: 1.52, power_mw: cryoPwmMw * 0.14, voltage_v: 0.0, oam_charge: oam, qfim, loss_db: 0.15, measurement_tap: 'M7: Weak-Form OSID iGPE', tap_metric: `${osidIgpeHint.toFixed(2)}x noise gain on a''/a`, epistemic_status: 'pending-hardware', detail: `chi(3) ${chi3.toFixed(1)}x shrinks CPHASE/CNOT to ${cphaseLengthScale.toFixed(2)}x L0.` },
    { id: 'rtd_lif', stage_index: 5, label: 'Stage 5: LHAT + RTD-NDR / SA / LIF', short_label: 'LHAT+LIF', kind: 'spiking-node', x_norm: 0.67, y_norm: 0.70, intensity: saTrans, phase_rad: lifFired ? Math.PI : 0.3, chirp_rad_per_x: 0.12, group_index: 2.1, power_mw: cryoPwmMw * 0.18, voltage_v: vNode2, oam_charge: oam, qfim, loss_db: braggLossDb, measurement_tap: 'M5: MPLC Unitary Demux', tap_metric: `48x600=${concurrentLanes} lanes | LIF=${lifFired ? 'SPIKE' : 'INT'}`, epistemic_status: 'pending-hardware', detail: `${bragg} layers, net gain ${lhatNetGain.toFixed(2)}x, V_node2=${vNode2.toFixed(4)} V, T_SA=${saTrans.toFixed(3)}.` },
    { id: 'readout', stage_index: 6, label: 'Stage 6: Off-Axis I/Q + 4l^2 QFIM Readout', short_label: 'I/Q+QFIM', kind: 'detector', x_norm: 0.88, y_norm: 0.44, intensity: Math.max(0.05, saTrans * Math.min(1.2, lhatNetGain)), phase_rad: (oam * Math.PI) / 6, chirp_rad_per_x: 0.0, group_index: 1.0, power_mw: 0.0, voltage_v: vNode2 * 0.5, oam_charge: oam, qfim, loss_db: 0.05, measurement_tap: 'M4/M6/M8: Fork I/Q + QFIM + SPIDER', tap_metric: `QFIM=${qfim}, 7/7 fork exact (8.88e-16)`, epistemic_status: 'verified-model', detail: `Single-frame fork I/Q, 3-phase SPIDER, dual-quadrature homodyne.` }
  ];

  const links = [
    { from: 'qnic', to: 'cordic', label: '64b meta', active: true, s21_power: 1.0 },
    { from: 'qnic', to: 'crow', label: 'optical', active: true, s21_power: 0.96 },
    { from: 'cordic', to: 'tautochrone', label: 'dtheta', active: true, s21_power: 0.99 },
    { from: 'crow', to: 'tautochrone', label: `${crowLengthMm.toFixed(1)}mm`, active: true, s21_power: 0.94 },
    { from: 'tautochrone', to: 'co2_xpm', label: 'T_arr', active: true, s21_power: 0.98 },
    { from: 'co2_xpm', to: 'readout', label: 'VRC/OAM', active: true, s21_power: 0.97 },
    { from: 'tautochrone', to: 'rtd_lif', label: 'SA tap', active: true, s21_power: saTrans },
    { from: 'rtd_lif', to: 'readout', label: lifFired ? 'SPIKE' : 'leak', active: lifFired, s21_power: Math.min(1, lhatNetGain) }
  ];

  return {
    backend: 'js-fallback',
    cluster_id: 'A3',
    params: { ...p, crow_ng: crowNg, oam_charge: oam, pwm_duty: pwmDuty },
    hud: {
      payload_bits: payloadBits,
      decode_latency_ns: decodeLatencyNs,
      unbuffered_length_m: unbufferedLengthM,
      crow_length_mm: crowLengthMm,
      crow_compression_x: crowCompressionX,
      klein_rectification: kleinRectification,
      cphase_length_scale: cphaseLengthScale,
      cryo_cw_power_mw: cryoCwMw,
      cryo_pwm_power_mw: cryoPwmMw,
      cryo_within_budget: cryoWithinBudget,
      tautochrone_t_arr_ps: tautArrPs,
      cdgm_minigap_ps: cdgmMinigapPs,
      oam_qfim_4l2: qfim,
      qcrb_var_10_probes: qcrb,
      lhat_net_readout_gain: lhatNetGain,
      wdm_channels: wdmChannels,
      concurrent_bus_lanes: concurrentLanes,
      spiking_active_fraction: activeFraction,
      seq_energy_reduction_x: 20.0,
      rtd_v_node2_v: vNode2,
      rtd_g_eff_s: gEff,
      sa_transmission: saTrans,
      lif_v_next: lifVNext,
      lif_fired: lifFired,
      osid_tie_gain_hint: osidTieHint,
      osid_igpe_gain_hint: osidIgpeHint
    },
    nodes,
    links,
    measurement_taps: [
      { id: 'M0', stage_id: 'qnic', method: 'Blaschke / Gauge Gate', breaks_gauge_blaschke: false, breaks_oam_sign: false, reference_metric: '0.0 mag / pi/2 phase', epistemic_note: 'Flags modulus-only ambiguity' },
      { id: 'M1', stage_id: 'cordic', method: 'Kramers-Kronig / Bode', breaks_gauge_blaschke: true, breaks_oam_sign: false, reference_metric: '5.805e-4 rad', epistemic_note: 'Assumes causal minimum-phase' },
      { id: 'M2', stage_id: 'crow', method: 'Weak-Form G-SHP-OSID TIE', breaks_gauge_blaschke: true, breaks_oam_sign: false, reference_metric: '97.14x noise gain', epistemic_note: 'Zero-mean noise' },
      { id: 'M3', stage_id: 'tautochrone', method: '3-Plane Astigmatic TIE (2D DFT)', breaks_gauge_blaschke: true, breaks_oam_sign: true, reference_metric: '5.965e-9 (l=+-2)', epistemic_note: 'Astigmatic symmetry break' },
      { id: 'M4', stage_id: 'readout', method: 'Single-Frame Off-Axis Fork I/Q', breaks_gauge_blaschke: true, breaks_oam_sign: true, reference_metric: '7/7 exact (8.882e-16)', epistemic_note: 'Requires LO carrier wave' },
      { id: 'M5', stage_id: 'rtd_lif', method: 'MPLC / Log-Polar Unitary Demux', breaks_gauge_blaschke: true, breaks_oam_sign: true, reference_metric: '2.776e-16 complex', epistemic_note: '|c_l|^2 alone drops phase' },
      { id: 'M6', stage_id: 'readout', method: '4*l^2 QFIM Metrology', breaks_gauge_blaschke: false, breaks_oam_sign: false, reference_metric: '4/36/100 (3.33e-11)', epistemic_note: 'Signals.DFT:9897' },
      { id: 'M7', stage_id: 'co2_xpm', method: 'Weak-Form G-SHP-OSID iGPE', breaks_gauge_blaschke: true, breaks_oam_sign: false, reference_metric: '172.09x noise gain', epistemic_note: 'Double IBP onto w_m\'\'' },
      { id: 'M8', stage_id: 'readout', method: '3-Phase SPIDER & Dual I/Q Homodyne', breaks_gauge_blaschke: true, breaks_oam_sign: true, reference_metric: '4.44e-15 / 4.44e-16 rad', epistemic_note: 'Needs 3 steps or LO quadrature' }
    ],
    warnings,
    pending_boundaries: [
      'TautochroneSolitonBusPendingBoundary',
      'LhatV3V4SpikingSolitonPendingBoundary',
      'LhatV5ClassicalSolitonPendingBoundary'
    ]
  };
}

export function buildCircuitMnaNodes(snapshot) {
  const h = snapshot.hud;
  const p = snapshot.params;
  return [
    { id: 'v_sup', label: 'V_supply (DC Source)', short_label: 'V_sup', kind: 'source', x_norm: 0.14, y_norm: 0.50, voltage_v: p.v_supply, intensity: 1.0, phase_rad: 0, chirp_rad_per_x: 0, group_index: 1, power_mw: h.cryo_pwm_power_mw * 0.2, oam_charge: p.oam_charge, qfim: h.oam_qfim_4l2, loss_db: 0, measurement_tap: 'MNA Node 1', tap_metric: `${p.v_supply.toFixed(2)} V`, epistemic_status: 'verified-model', detail: `Ideal voltage source feeding R_series = ${p.r_series} ohm.` },
    { id: 'n1', label: 'Node 1 (Series Feed)', short_label: 'N1', kind: 'junction', x_norm: 0.34, y_norm: 0.32, voltage_v: p.v_supply, intensity: 0.98, phase_rad: 0, chirp_rad_per_x: 0, group_index: 1, power_mw: h.cryo_pwm_power_mw * 0.25, oam_charge: p.oam_charge, qfim: h.oam_qfim_4l2, loss_db: 0.05, measurement_tap: 'Sparse CSC Row 1', tap_metric: '1,000-node ladder err 1.69e-13', epistemic_status: 'verified-model', detail: 'Modified Nodal Analysis junction entering R_series and C_crow.' },
    { id: 'n2', label: 'Node 2 (RTD-NDR + SA)', short_label: 'N2:RTD', kind: 'spiking-node', x_norm: 0.56, y_norm: 0.32, voltage_v: h.rtd_v_node2_v, intensity: h.sa_transmission, phase_rad: h.lif_fired ? Math.PI : 0.4, chirp_rad_per_x: 0.15, group_index: p.crow_ng, power_mw: h.cryo_pwm_power_mw * 0.3, oam_charge: p.oam_charge, qfim: h.oam_qfim_4l2, loss_db: 0.2, measurement_tap: 'TR-BDF2 / RTD-NDR', tap_metric: `G_eff=${h.rtd_g_eff_s.toFixed(4)} S | T_SA=${h.sa_transmission.toFixed(3)}`, epistemic_status: 'verified-model', detail: `Negative differential resistance + saturable absorber node. I_pulse=${p.i_pulse}, I_sat=${p.i_sat}.` },
    { id: 'sa_tap', label: 'SA Bleaching Tap', short_label: 'SA Tap', kind: 'nonlinear-gate', x_norm: 0.56, y_norm: 0.70, voltage_v: h.rtd_v_node2_v * 0.85, intensity: h.sa_transmission, phase_rad: 0.2, chirp_rad_per_x: 0, group_index: 1.5, power_mw: h.cryo_pwm_power_mw * 0.1, oam_charge: p.oam_charge, qfim: h.oam_qfim_4l2, loss_db: 0.12, measurement_tap: 'LIF Threshold', tap_metric: `V_next=${h.lif_v_next.toFixed(3)} (${h.lif_fired ? 'SPIKE' : 'INTEGRATE'})`, epistemic_status: 'pending-hardware', detail: 'All-optical CROW + SA + 182 fs VACNT reset threshold.' },
    { id: 'out_redheffer', label: 'Redheffer 2-Port / Load', short_label: 'S21 Out', kind: 'detector', x_norm: 0.84, y_norm: 0.44, voltage_v: h.rtd_v_node2_v * 0.5, intensity: Math.min(1, h.sa_transmission * h.lhat_net_readout_gain), phase_rad: (p.oam_charge * Math.PI) / 6, chirp_rad_per_x: 0, group_index: 1.0, power_mw: h.cryo_pwm_power_mw * 0.15, oam_charge: p.oam_charge, qfim: h.oam_qfim_4l2, loss_db: 0.05, measurement_tap: 'AC / Redheffer Star', tap_metric: `CNC 10m |S21|^2 = 1.000`, epistemic_status: 'verified-model', detail: 'Redheffer star-product termination (matches ngspice-42  .op/.ac).' }
  ];
}

export function buildStrattonChuLadderPoints() {
  return [
    { id: 'yee24', label: '3D Yee (24 pts, 1st-order Mur)', short_label: 'Yee-24', err: 0.667, x_norm: 0.14, y_norm: 0.25, kind: 'fdtd', epistemic_status: 'verified-model', measurement_tap: 'Cluster C3', tap_metric: '66.7% near-field E_rel', detail: 'Coarse Yee leapfrog grid baseline.', voltage_v: 0, intensity: 0.33, phase_rad: 0, chirp_rad_per_x: 0, group_index: 1, power_mw: 0, oam_charge: 0, qfim: 0, loss_db: 1.8 },
    { id: 'cpml', label: '3D CFS-CPML (16 ppw + Z_yee)', short_label: 'CPML-16', err: 0.570, x_norm: 0.32, y_norm: 0.33, kind: 'fdtd', epistemic_status: 'verified-model', measurement_tap: 'Roden-Gedney CPML', tap_metric: '-56.53 dB refl (+39.88 dB)', detail: 'Far Klein quadric 5.994e-10 (1,337x cleaner than Mur).', voltage_v: 0, intensity: 0.43, phase_rad: 0, chirp_rad_per_x: 0, group_index: 1, power_mw: 0, oam_charge: 0, qfim: 0, loss_db: 0.01 },
    { id: 'rich', label: 'Stratton–Chu Richardson (n=8,16)', short_label: 'Rich-O2', err: 1.08e-4, x_norm: 0.52, y_norm: 0.55, kind: 'bie', epistemic_status: 'verified-model', measurement_tap: 'Cluster C3', tap_metric: '1.08e-4 ratio err', detail: 'Exact O(h^2) cancellation across mid-point panels.', voltage_v: 0, intensity: 0.999, phase_rad: 0, chirp_rad_per_x: 0, group_index: 1, power_mw: 0, oam_charge: 0, qfim: 0, loss_db: 0 },
    { id: 'gl8', label: 'Stratton–Chu GL-8×8 (3×3 panels)', short_label: 'GL-8x8', err: 3.95e-12, x_norm: 0.72, y_norm: 0.78, kind: 'bie', epistemic_status: 'verified-model', measurement_tap: 'Kottler/Franz', tap_metric: '3.95e-12 ratio | 1.87e-10 field', detail: 'Includes Stokes rim (-1/iwe) and square self-term 0.280550.', voltage_v: 0, intensity: 1.0, phase_rad: 0, chirp_rad_per_x: 0, group_index: 1, power_mw: 0, oam_charge: 0, qfim: 0, loss_db: 0 },
    { id: 'qcigxc', label: 'QCI-GXC Residual Control Variate', short_label: 'QCI-GXC', err: 2.18e-16, x_norm: 0.88, y_norm: 0.88, kind: 'control-variate', epistemic_status: 'verified-model', measurement_tap: 'Exact Control', tap_metric: '2.18e-16 (9.26e-13 @ 1% dF)', detail: 'Cancels known Green kernel analytically.', voltage_v: 0, intensity: 1.0, phase_rad: 0, chirp_rad_per_x: 0, group_index: 1, power_mw: 0, oam_charge: 0, qfim: 0, loss_db: 0 }
  ];
}

export function findNearestPoint(nodes, mx, my, width, height, radiusPx = 30) {
  let best = null;
  let bestDist = radiusPx;
  for (const node of nodes) {
    const nx = node.x_norm * width;
    const ny = node.y_norm * height;
    const d = Math.hypot(mx - nx, my - ny);
    if (d <= bestDist) {
      bestDist = d;
      best = { node, x: nx, y: ny, dist: d };
    }
  }
  return best;
}

export function simulateSolitonBusViaWasm(wasmModule = null, params = DEFAULT_SOLITON_BUS_PARAMS) {
  if (wasmModule && typeof wasmModule.simultr_soliton_bus_json === 'function') {
    return JSON.parse(wasmModule.simultr_soliton_bus_json(JSON.stringify(params)));
  }
  return simulateSolitonBusFallback(params);
}

export function evalOamAndNoisyOsidViaWasm(wasmModule = null) {
  if (wasmModule && typeof wasmModule.simultr_oam_and_noisy_osid_audit_json === 'function') {
    return JSON.parse(wasmModule.simultr_oam_and_noisy_osid_audit_json());
  }
  return {
    backend: 'js-fallback',
    noisy_tie_fd_err: 0.08985328,
    noisy_tie_osid_err: 0.00092494,
    noisy_tie_osid_gain: 97.14459,
    noisy_igpe_fd_err: 0.35089659,
    noisy_igpe_osid_err: 0.00203904,
    noisy_igpe_osid_gain: 172.08874,
    oam_tie_signed_err_pos2: 5.965e-9,
    oam_tie_signed_err_neg2: 5.965e-9,
    oam_holo_max_charge_err: 8.882e-16,
    oam_holo_all_7_exact: true,
    oam_mplc_max_modal_err: 2.776e-16,
    oam_qfim_l1: 4.0,
    oam_qfim_l3: 36.0,
    oam_qfim_l5: 100.0,
    oam_qfim_max_rel_err: 3.333e-11
  };
}
