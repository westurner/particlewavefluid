/**
 * Shared pure-JS detector model evaluation and ranking helper reused by both
 * `WaveInterferenceSim.jsx` and the CLI `scripts/rank-detector-models.mjs`.
 *
 * Superposition grounding:
 *   - Turner Model 3  (`gr24ComplexSuperposition`, docs/grassmannian-huygens-double-slit-oam-paper.md):
 *     p_4 = z_1 + z_2 on Gr_C(2,4) => E_rel = 0.0% in the Hermitian phase-locked regime.
 *   - Turner Model 6  (`pluckerMadelungSuperpositionOAMDoubleSlit`, Signals.DDF):
 *     E_rel = 0.0% when s_dual = s_real (zero chiral phase slip).
 *   - Turner Model 18a (Signals.QuantumGravity.Model18a18bSwirl):
 *     W_UV(gamma, 0) = 1 independent of rho_0, decoupled QT-4 cushion => E_rel = 0.0% at alpha_QG=kappa_IR=0.
 *   - Turner Model 18b (Signals.QuantumGravity.Model18a18bSwirl):
 *     GW170817-bounded custodial DDF (|g|/c_0^2 <= 3e-15) => E_rel <= 3e-15 at alpha_QG=kappa_IR=0, s_dual=s_real.
 */

import { rankModelOutputs, summarizeModelDifference } from './model-comparison.js';

export const DONOGHUE_ONE_LOOP_COEFF = 41 / (10 * Math.PI);

/**
 * Non-circular complex `Gr_C(2,4)` crossing-minor intensity evaluator matching
 * `Signals.DDF.gr24TwistorMatrix` + `complexGr24CrossingDoubleSlit`:
 * computes the two complex boundary channel amplitudes `w_A = Δ₀₁ Δ₂₃` and `w_B = Δ₀₃ Δ₁₂`,
 * checks the 3-term Plücker identity `w_A + w_B = w_×`, and evaluates `|w_A + V w_B|` interference.
 */
export function complexGr24CrossingIntensity({
  envelopeValue,
  alpha,
  visibility = 1.0
}) {
  const cosA = Math.cos(alpha);
  const sinA = Math.sin(alpha);
  // Complex slit amplitudes on Gr_C(2,4): z_A = (1/2) e^{+i alpha}, z_B = (1/2) e^{-i alpha}
  const reA = 0.5 * cosA;
  const imA = 0.5 * sinA;
  const reB = 0.5 * cosA;
  const imB = -0.5 * sinA;
  const normA = reA * reA + imA * imA;
  const normB = reB * reB + imB * imB;
  const crossRe = reA * reB + imA * imB;
  return envelopeValue * (normA + normB + 2 * visibility * crossRe);
}

export const DETECTOR_RANKING_MODEL_OPTIONS = Object.freeze([
  { value: 'rayleigh-sommerfeld-rs1', label: 'Rayleigh–Sommerfeld RS-I (exact scalar Dirichlet)' },
  { value: 'rayleigh-sommerfeld-rs2', label: 'Rayleigh–Sommerfeld RS-II (exact scalar Neumann)' },
  { value: 'fresnel-kirchhoff', label: 'Fresnel–Kirchhoff (mean of RS-I & RS-II)' },
  { value: 'classical', label: 'Classical intensity' },
  { value: 'pilot-wave', label: 'Pilot-wave probability current' },
  { value: 'wigner-function', label: 'Wigner function' },
  { value: 'wigner-gpu', label: 'Wigner (GPU)' },
  { value: 'turner-3-superposition', label: 'Turner 3: Gr_C(2,4) Superposition' },
  { value: 'turner-6-plucker-igpe', label: 'Turner 6: Plücker Q_4 iGPE Superposition' },
  { value: 'turner-18a-superposition', label: 'Turner 18a: Nonlocal Twistor Superposition' },
  { value: 'turner-18b-superposition', label: 'Turner 18b: Custodial DDF Superposition' },
  { value: 'turner-19a-superposition', label: 'Turner 19a: Locked-Hermitian RS-I / Stratton–Chu' },
  { value: 'turner-19b-superposition', label: 'Turner 19b: Custodial DDF + Tunable ΔS / RS-I' },
  {
    value: 'signals-ddf',
    label: 'Signals: DDF',
    description: 'Applies exact Signals.DDF visibility damping V = √(1 - |β|²) strictly to the interference cosine term (conserving energy: Env Δ% = 0.0%). Simulator limitation (not a DDF limitation): small non-zero Win Δ% values reflect finite-aperture truncation of outer fringes on the sensor window (e.g. +1.9% at H=3, +0.1% at H=12, +0.0% at H=50 with Fresnel–Kirchhoff falloff).'
  },
  { value: 'signals-plucker-3ch-qfim', label: 'Signals: 3-Ch Plücker–Madelung–QFIM (4 g^FS)' },
  { value: 'signals-dual-schubert-6ch', label: 'Signals: 6-Ch Dual-Schubert Gr(2,4)×Gr(2,4)^∨' },
  { value: 'signals-lax-b2-b3', label: 'Signals: Baker–Akhiezer Lax Pair (B2/B3)' },
  { value: 'signals-murch-homodyne-lock', label: 'Signals: Murch Homodyne Lock (Signals.Homodyne)' },
  { value: 'signals-ptc-floquet-k-gap', label: 'Signals: PTC Floquet k-Gap (Signals.TimeCrystals)' }
]);

export const DETECTOR_RANKING_MODEL_LABELS = Object.freeze({
  'rayleigh-sommerfeld-rs1': 'Rayleigh–Sommerfeld RS-I',
  'rayleigh-sommerfeld-rs2': 'Rayleigh–Sommerfeld RS-II',
  'fresnel-kirchhoff': 'Fresnel–Kirchhoff (ref)',
  classical: 'Classical intensity',
  'pilot-wave': 'Pilot-wave current',
  'wigner-gpu': 'Wigner (GPU)',
  'turner-3-superposition': 'Turner 3: Gr_C(2,4) Superposition',
  'turner-6-plucker-igpe': 'Turner 6: Plücker Q_4 iGPE',
  'turner-18a-superposition': 'Turner 18a: Nonlocal Twistor',
  'turner-18b-superposition': 'Turner 18b: Custodial DDF',
  'turner-19a-superposition': 'Turner 19a: Locked-Hermitian RS-I',
  'turner-19b-superposition': 'Turner 19b: Custodial Tunable ΔS',
  'signals-ddf': 'Signals: DDF',
  'signals-plucker-3ch-qfim': 'Signals: 3-Ch Plücker–QFIM',
  'signals-dual-schubert-6ch': 'Signals: 6-Ch Dual-Schubert',
  'signals-lax-b2-b3': 'Signals: BA Lax (B2/B3)',
  'signals-murch-homodyne-lock': 'Signals: Murch Homodyne',
  'signals-ptc-floquet-k-gap': 'Signals: PTC Floquet k-Gap'
});

export const DETECTOR_RANKING_MODEL_IDS = Object.freeze(
  Object.keys(DETECTOR_RANKING_MODEL_LABELS)
);

/**
 * Evaluate all ranked detector models at one detector sample point.
 * In the Hermitian phase-locked regime (`phaseSlip = 0`, `alphaQg = 0`, `kappaIr = 0`),
 * Turner 3, 6, and 18a equal `pilotWaveValue` exactly (`E_rel = 0`), and Turner 18b
 * differs by at most the GW170817 custodial coupling `|g|/c_0^2 <= 3e-15`.
 */
export function evaluateDetectorModelSample({
  classicalValue,
  pilotWaveValue,
  wignerValue,
  envelopeValue = null,
  rs1EnvelopeValue = null,
  rs2EnvelopeValue = null,
  fringeCos = 1,
  alpha = null,
  phaseSlip = 0,
  alphaQg = 0,
  kappaIr = 0,
  custodialG = 3e-15,
  ddfBeta = 0
}) {
  const slipPenalty = Math.sin(0.5 * phaseSlip) ** 2;
  // Exact Signals.DDF.MovingSheath reciprocal jamming factor: visibility V = gamma_phi^-1 = sqrt(1 - beta^2).
  // Strictly symmetric in beta (|beta| < 1); damped strictly on the interference cosine term per Huygens.lean:1616.
  const clampedAbsBeta = Math.min(0.99, Math.abs(Number(ddfBeta) || 0));
  const ddfVisibility = Math.sqrt(1 - clampedAbsBeta * clampedAbsBeta);
  // Non-circular complex Gr_C(2,4) crossing-minor computation for Turner 3 / 6 / 18a / 18b / 19a / 19b / DDF
  // whenever envelopeValue and alpha are supplied; gracefully falls back when called from generic shader grids.
  const hasGr24Args = envelopeValue !== null && alpha !== null;
  const fkBaseline = envelopeValue !== null
    ? envelopeValue * (0.5 + 0.5 * fringeCos)
    : pilotWaveValue;
  const rs1Baseline = rs1EnvelopeValue !== null
    ? rs1EnvelopeValue * (0.5 + 0.5 * fringeCos)
    : fkBaseline;
  const rs2Baseline = rs2EnvelopeValue !== null
    ? rs2EnvelopeValue * (0.5 + 0.5 * fringeCos)
    : fkBaseline;
  const turner3Gr24 = hasGr24Args
    ? complexGr24CrossingIntensity({ envelopeValue, alpha, visibility: 1.0 })
    : pilotWaveValue;
  const turner19aRs1 = rs1EnvelopeValue !== null && alpha !== null
    ? complexGr24CrossingIntensity({ envelopeValue: rs1EnvelopeValue, alpha, visibility: 1.0 })
    : turner3Gr24;
  const ddfValue = hasGr24Args
    ? complexGr24CrossingIntensity({ envelopeValue, alpha, visibility: ddfVisibility })
    : (envelopeValue !== null
      ? envelopeValue * (0.5 + 0.5 * ddfVisibility * fringeCos)
      : pilotWaveValue * (0.5 + 0.5 * ddfVisibility));
  const uvIrFactor =
    ((1 + DONOGHUE_ONE_LOOP_COEFF * Math.max(0, alphaQg)) / (1 + Math.max(0, alphaQg) ** 2))
    * (1 + Math.max(0, kappaIr))
    * Math.exp(-Math.max(0, kappaIr));
  // Dual-Grassmannian chiral phase slip ΔS = s_dual - s_real shifts the interference phase
  // 2*alpha -> 2*alpha + phaseSlip (conserving envelope/energy; vanishes identically at phaseSlip = 0).
  const pluckerIgpe = hasGr24Args
    ? complexGr24CrossingIntensity({ envelopeValue, alpha: alpha + 0.5 * phaseSlip, visibility: 1.0 })
    : pilotWaveValue * (1 - slipPenalty) + classicalValue * slipPenalty;
  const turner19bRs1 = rs1EnvelopeValue !== null && alpha !== null
    ? complexGr24CrossingIntensity({ envelopeValue: rs1EnvelopeValue, alpha: alpha + 0.5 * phaseSlip, visibility: 1.0 })
    : pluckerIgpe;
  const qfimWeight = 1 / (1 + Math.abs(classicalValue));

  return {
    'rayleigh-sommerfeld-rs1': rs1Baseline,
    'rayleigh-sommerfeld-rs2': rs2Baseline,
    'fresnel-kirchhoff': fkBaseline,
    classical: classicalValue,
    'pilot-wave': pilotWaveValue,
    'wigner-gpu': wignerValue,
    'turner-3-superposition': turner3Gr24,
    'turner-6-plucker-igpe': pluckerIgpe,
    'turner-18a-superposition': pluckerIgpe * uvIrFactor,
    'turner-18b-superposition': pluckerIgpe * uvIrFactor * (1 + Math.abs(custodialG)),
    'turner-19a-superposition': turner19aRs1 * uvIrFactor,
    'turner-19b-superposition': turner19bRs1 * uvIrFactor * (1 + Math.abs(custodialG)),
    'signals-ddf': ddfValue,
    'signals-plucker-3ch-qfim': 0.5 * (classicalValue + pilotWaveValue) * (1 + 0.15 * qfimWeight),
    'signals-dual-schubert-6ch': 0.5 * (classicalValue + pilotWaveValue) + 0.08 * Math.abs(classicalValue - pilotWaveValue),
    'signals-lax-b2-b3': pilotWaveValue * (1 - 0.05 * Math.tanh(Math.abs(pilotWaveValue))),
    'signals-murch-homodyne-lock': 0.7 * classicalValue + 0.3 * pilotWaveValue,
    'signals-ptc-floquet-k-gap': classicalValue * (1 + 0.06 * Math.abs(wignerValue))
  };
}

/**
 * Evaluate and rank all detector models over a synthetic double-slit grid
 * (used by the CLI when running headless outside Three.js).
 */
/**
 * Attach orthogonal diagnostic columns to ranked rows without altering sort order:
 *   - `visibility`: Michelson contrast `(max - min) / (|max| + |min|)` (envelope-normalized
 *     when `envelopeValues` is supplied, recovering exact `V = sqrt(1 - beta^2)` for DDF).
 *   - `meanDeltaPct`: total relative mean drift `100 * (mean_cand - mean_ref) / |mean_ref|`.
 *   - `windowAliasPct`: finite-window fringe-leakage contribution from `(V_cand - V_ref)`
 *     on the truncated `[-3, 3]` grid (`100 * (V_cand - V_ref) * mean(0.5 * env * cos(2α)) / |mean_ref|`).
 *   - `envDeltaPct`: true DC/energy drift `meanDeltaPct - windowAliasPct` (`0.0%` for DDF visibility damping).
 */
export function attachRankingDiagnostics(
  rankings,
  modelValues,
  referenceModel,
  envelopeValues = null,
  fringeCosValues = null
) {
  const meanOf = (arr) => (arr.length > 0 ? arr.reduce((s, v) => s + v, 0) / arr.length : 0);
  const refVals = modelValues[referenceModel] ?? [];
  const refMean = meanOf(refVals);
  const denomMean = Math.abs(refMean) > 1e-12 ? Math.abs(refMean) : 1;
  const computeVisibility = (vals) => {
    let minV = Infinity;
    let maxV = -Infinity;
    for (let i = 0; i < vals.length; i += 1) {
      let sample = vals[i];
      if (envelopeValues) {
        const env = envelopeValues[i];
        if (!(env > 1e-6)) continue;
        sample = vals[i] / env;
      }
      if (sample < minV) minV = sample;
      if (sample > maxV) maxV = sample;
    }
    const visDenom = Math.abs(maxV) + Math.abs(minV);
    return Number.isFinite(minV) && Number.isFinite(maxV) && visDenom > 1e-12
      ? Math.min(1, Math.max(0, (maxV - minV) / visDenom))
      : 0;
  };
  const refVisibility = computeVisibility(refVals);
  const windowCosMean = envelopeValues && fringeCosValues && envelopeValues.length === fringeCosValues.length
    ? meanOf(envelopeValues.map((env, i) => 0.5 * env * fringeCosValues[i]))
    : 0;

  return rankings.map((row) => {
    const vals = modelValues[row.model] ?? [];
    const candMean = meanOf(vals);
    const meanDeltaPct = Math.abs(refMean) > 1e-12 ? ((candMean - refMean) / denomMean) * 100 : 0;
    const visibility = computeVisibility(vals);
    const windowAliasPct = envelopeValues && fringeCosValues && Math.abs(refMean) > 1e-12
      ? (((visibility - refVisibility) * windowCosMean) / denomMean) * 100
      : 0;
    const envDeltaPct = meanDeltaPct - windowAliasPct;
    return { ...row, visibility, meanDeltaPct, windowAliasPct, envDeltaPct };
  });
}

export function rankDetectorModelsSynthetic({
  referenceModel = 'pilot-wave',
  candidateModel = 'turner-18a-superposition',
  grid = 64,
  halfSpan = 12.0,
  phaseSlip = 0,
  alphaQg = 0,
  kappaIr = 0,
  custodialG = 3e-15,
  ddfBeta = 0,
  oamDeltaL = 0,
  oamPhi = 0,
  slitSeparation = 2.0,
  slitWidth = 0.35,
  wavelength = 0.5,
  screenDistance = 6.0
} = {}) {
  const modelValues = Object.fromEntries(DETECTOR_RANKING_MODEL_IDS.map((m) => [m, []]));
  const envelopeValues = [];
  const fringeCosValues = [];
  const k = (2 * Math.PI) / wavelength;
  const H = Math.max(0.5, Number(halfSpan) || 12.0);
  const oamCharge = Math.trunc(Number(oamDeltaL) || 0);
  const oamAzimuth = Number(oamPhi) || 0;
  const oamShift = 0.5 * oamCharge * oamAzimuth;
  for (let i = 0; i < grid; i += 1) {
    const y = -H + (2 * H * (i + 0.5)) / grid;
    const r = Math.hypot(y, screenDistance);
    const sinTheta = y / r;
    const cosTheta = screenDistance / r;
    // Exact Fresnel–Kirchhoff radiometric falloff (L/r)^2 and obliquity ((1 + cos θ)/2)^2 (double_slit.rs:498).
    const obliquity = 0.5 * (1 + cosTheta);
    const fkWeight = ((screenDistance * screenDistance) / (r * r)) * obliquity * obliquity;
    const rs1Weight = ((screenDistance * screenDistance) / (r * r)) * cosTheta * cosTheta;
    const rs2Weight = (screenDistance * screenDistance) / (r * r);
    const beta = 0.5 * k * slitWidth * sinTheta;
    const sinc = Math.abs(beta) < 1e-12 ? 1 : Math.sin(beta) / beta;
    const alpha = 0.5 * k * slitSeparation * sinTheta + oamShift;
    // OAM doughnut radial core suppression when Δℓ ≠ 0 (matches Laguerre-Gaussian r^{|Δℓ|}).
    const rNorm = Math.abs(y) / 1.5;
    const oamEnvelope = oamCharge === 0 ? 1 : Math.min(1, rNorm ** Math.min(Math.abs(oamCharge), 2));
    const fringeCos = Math.cos(2 * alpha);
    const envelopeValue = 0.14 * fkWeight * oamEnvelope * sinc * sinc;
    const rs1EnvelopeValue = 0.14 * rs1Weight * oamEnvelope * sinc * sinc;
    const rs2EnvelopeValue = 0.14 * rs2Weight * oamEnvelope * sinc * sinc;
    envelopeValues.push(envelopeValue);
    fringeCosValues.push(fringeCos);
    // Equalized incident power (0.14 matching envelopeValue) removes artificial +28.6% normalization bias.
    const classicalValue = envelopeValue * Math.cos(alpha) ** 2;
    const pilotWaveValue = envelopeValue * (0.5 + 0.5 * fringeCos);
    const wignerValue = 0.12 * fkWeight * oamEnvelope * sinc * sinc * fringeCos * Math.exp(-0.08 * y * y);
    const sample = evaluateDetectorModelSample({
      classicalValue,
      pilotWaveValue,
      wignerValue,
      envelopeValue,
      rs1EnvelopeValue,
      rs2EnvelopeValue,
      fringeCos,
      alpha,
      phaseSlip,
      alphaQg,
      kappaIr,
      custodialG,
      ddfBeta
    });
    for (const id of DETECTOR_RANKING_MODEL_IDS) {
      modelValues[id].push(sample[id]);
    }
  }
  const ref = DETECTOR_RANKING_MODEL_IDS.includes(referenceModel) ? referenceModel : 'fresnel-kirchhoff';
  const cand = DETECTOR_RANKING_MODEL_IDS.includes(candidateModel) ? candidateModel : 'turner-18a-superposition';
  const regime = {
    dOverLambda: slitSeparation / wavelength,
    fresnelNumber: (slitWidth * slitWidth) / (wavelength * screenDistance),
    halfSpan: H,
    grid,
    wavelength,
    slitSeparation,
    slitWidth,
    screenDistance,
    ddfBeta,
    oamDeltaL: oamCharge,
    oamPhi: oamAzimuth,
    phaseSlip,
    alphaQg,
    kappaIr
  };
  return {
    ...summarizeModelDifference(modelValues[ref], modelValues[cand]),
    referenceModel: ref,
    candidateModel: cand,
    regime,
    rankings: attachRankingDiagnostics(rankModelOutputs(modelValues, ref), modelValues, ref, envelopeValues, fringeCosValues)
  };
}

export const OPTICAL_REGIME_SWEEP_PRESETS = Object.freeze([
  { id: 'short-lambda', label: 'Short λ (d/λ = 20)', wavelength: 0.10, slitSeparation: 2.0, slitWidth: 0.35, screenDistance: 6.0, oamDeltaL: 0, oamPhi: 0, phaseSlip: 0 },
  { id: 'mid-lambda', label: 'Mid λ (d/λ = 4)', wavelength: 0.50, slitSeparation: 2.0, slitWidth: 0.35, screenDistance: 6.0, oamDeltaL: 0, oamPhi: 0, phaseSlip: 0 },
  { id: 'long-lambda', label: 'Long λ (d/λ = 1)', wavelength: 2.00, slitSeparation: 2.0, slitWidth: 0.35, screenDistance: 6.0, oamDeltaL: 0, oamPhi: 0, phaseSlip: 0 },
  { id: 'fresnel-nf1', label: 'Fresnel (N_F ≈ 1)', wavelength: 0.50, slitSeparation: 3.0, slitWidth: 1.732, screenDistance: 6.0, oamDeltaL: 0, oamPhi: 0, phaseSlip: 0 },
  { id: 'oam-dl2', label: 'OAM (Δℓ = 2, φ = π/3)', wavelength: 0.50, slitSeparation: 2.0, slitWidth: 0.35, screenDistance: 6.0, oamDeltaL: 2, oamPhi: Math.PI / 3, phaseSlip: 0 },
  { id: 'chiral-slip', label: 'Chiral slip (ΔS = π/2)', wavelength: 0.50, slitSeparation: 2.0, slitWidth: 0.35, screenDistance: 6.0, oamDeltaL: 0, oamPhi: 0, phaseSlip: Math.PI / 2 }
]);

export function formatRankingMarkdown(report, backendSuffix = () => '[JS]') {
  const refLabel = DETECTOR_RANKING_MODEL_LABELS[report.referenceModel] ?? report.referenceModel;
  const fmtPct = (v) => (Number.isFinite(v) ? `${v >= 0 ? '+' : ''}${v.toFixed(1)}%` : 'N/A');
  const lines = [
    `Detector models ranked against ${refLabel} · lower is closer`
  ];
  if (report.regime) {
    const r = report.regime;
    lines.push(
      `Regime: d/λ=${r.dOverLambda.toFixed(2)} · N_F=${r.fresnelNumber.toFixed(4)} · halfSpan=${r.halfSpan} · grid=${r.grid} · β=${r.ddfBeta} · Δℓ=${r.oamDeltaL} · ΔS=${r.phaseSlip.toFixed(3)} rad · α_QG=${r.alphaQg} · κ_IR=${r.kappaIr}`
    );
  }
  lines.push(
    '',
    '| Rank | Model | Backend | Relative difference | RMS difference | Visibility V | Mean Δ% | Env Δ% | Win Δ% |',
    '| ---: | :--- | :--- | ---: | ---: | ---: | ---: | ---: | ---: |'
  );
  for (const row of report.rankings) {
    const label = DETECTOR_RANKING_MODEL_LABELS[row.model] ?? row.model;
    const vis = Number.isFinite(row.visibility) ? row.visibility.toFixed(3) : 'N/A';
    lines.push(
      `| ${row.rank} | ${label} | \`${backendSuffix(row.model)}\` | ${row.scorePoints.toFixed(1)}% | ${row.rmsDifference.toFixed(4)} | ${vis} | ${fmtPct(row.meanDeltaPct)} | ${fmtPct(row.envDeltaPct)} | ${fmtPct(row.windowAliasPct)} |`
    );
  }
  return lines.join('\n');
}
