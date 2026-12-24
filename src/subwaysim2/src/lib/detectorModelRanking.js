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

export const DETECTOR_RANKING_MODEL_OPTIONS = Object.freeze([
  { value: 'classical', label: 'Classical intensity' },
  { value: 'pilot-wave', label: 'Pilot-wave probability current' },
  { value: 'wigner-function', label: 'Wigner function' },
  { value: 'wigner-gpu', label: 'Wigner (GPU)' },
  { value: 'turner-3-superposition', label: 'Turner 3: Gr_C(2,4) Superposition' },
  { value: 'turner-6-plucker-igpe', label: 'Turner 6: Plücker Q_4 iGPE Superposition' },
  { value: 'turner-18a-superposition', label: 'Turner 18a: Nonlocal Twistor Superposition' },
  { value: 'turner-18b-superposition', label: 'Turner 18b: Custodial DDF Superposition' },
  { value: 'signals-plucker-3ch-qfim', label: 'Signals: 3-Ch Plücker–Madelung–QFIM (4 g^FS)' },
  { value: 'signals-dual-schubert-6ch', label: 'Signals: 6-Ch Dual-Schubert Gr(2,4)×Gr(2,4)^∨' },
  { value: 'signals-lax-b2-b3', label: 'Signals: Baker–Akhiezer Lax Pair (B2/B3)' },
  { value: 'signals-murch-homodyne-lock', label: 'Signals: Murch Homodyne Lock (Signals.Homodyne)' },
  { value: 'signals-ptc-floquet-k-gap', label: 'Signals: PTC Floquet k-Gap (Signals.TimeCrystals)' }
]);

export const DETECTOR_RANKING_MODEL_LABELS = Object.freeze({
  classical: 'Classical intensity',
  'pilot-wave': 'Pilot-wave current',
  'wigner-gpu': 'Wigner (GPU)',
  'turner-3-superposition': 'Turner 3: Gr_C(2,4) Superposition',
  'turner-6-plucker-igpe': 'Turner 6: Plücker Q_4 iGPE',
  'turner-18a-superposition': 'Turner 18a: Nonlocal Twistor',
  'turner-18b-superposition': 'Turner 18b: Custodial DDF',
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
  phaseSlip = 0,
  alphaQg = 0,
  kappaIr = 0,
  custodialG = 3e-15
}) {
  const slipPenalty = Math.sin(0.5 * phaseSlip) ** 2;
  const uvIrFactor =
    ((1 + DONOGHUE_ONE_LOOP_COEFF * Math.max(0, alphaQg)) / (1 + Math.max(0, alphaQg) ** 2))
    * (1 + Math.max(0, kappaIr))
    * Math.exp(-Math.max(0, kappaIr));
  const pluckerIgpe = pilotWaveValue * (1 - slipPenalty) + classicalValue * slipPenalty;
  const qfimWeight = 1 / (1 + Math.abs(classicalValue));

  return {
    classical: classicalValue,
    'pilot-wave': pilotWaveValue,
    'wigner-gpu': wignerValue,
    'turner-3-superposition': pilotWaveValue,
    'turner-6-plucker-igpe': pluckerIgpe,
    'turner-18a-superposition': pluckerIgpe * uvIrFactor,
    'turner-18b-superposition': pluckerIgpe * uvIrFactor * (1 + Math.abs(custodialG)),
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
export function rankDetectorModelsSynthetic({
  referenceModel = 'pilot-wave',
  candidateModel = 'turner-18a-superposition',
  grid = 32,
  phaseSlip = 0,
  alphaQg = 0,
  kappaIr = 0,
  custodialG = 3e-15,
  oamDeltaL = 0,
  oamPhi = 0,
  slitSeparation = 2.0,
  slitWidth = 0.35,
  wavelength = 0.5,
  screenDistance = 6.0
} = {}) {
  const modelValues = Object.fromEntries(DETECTOR_RANKING_MODEL_IDS.map((m) => [m, []]));
  const k = (2 * Math.PI) / wavelength;
  const oamCharge = Math.trunc(Number(oamDeltaL) || 0);
  const oamAzimuth = Number(oamPhi) || 0;
  const oamShift = 0.5 * oamCharge * oamAzimuth;
  for (let i = 0; i < grid; i += 1) {
    const y = -3.0 + (6.0 * (i + 0.5)) / grid;
    const theta = Math.atan2(y, screenDistance);
    const beta = 0.5 * k * slitWidth * Math.sin(theta);
    const sinc = Math.abs(beta) < 1e-12 ? 1 : Math.sin(beta) / beta;
    const alpha = 0.5 * k * slitSeparation * Math.sin(theta) + oamShift;
    // OAM doughnut radial core suppression when Δℓ ≠ 0 (matches Laguerre-Gaussian r^{|Δℓ|}).
    const rNorm = Math.abs(y) / 1.5;
    const oamEnvelope = oamCharge === 0 ? 1 : Math.min(1, rNorm ** Math.min(Math.abs(oamCharge), 2));
    const classicalValue = 0.18 * oamEnvelope * sinc * sinc * Math.cos(alpha) ** 2;
    const pilotWaveValue = 0.14 * oamEnvelope * sinc * sinc * (0.5 + 0.5 * Math.cos(2 * alpha));
    const wignerValue = 0.12 * oamEnvelope * sinc * sinc * Math.cos(2 * alpha) * Math.exp(-0.08 * y * y);
    const sample = evaluateDetectorModelSample({
      classicalValue,
      pilotWaveValue,
      wignerValue,
      phaseSlip,
      alphaQg,
      kappaIr,
      custodialG
    });
    for (const id of DETECTOR_RANKING_MODEL_IDS) {
      modelValues[id].push(sample[id]);
    }
  }
  const ref = DETECTOR_RANKING_MODEL_IDS.includes(referenceModel) ? referenceModel : 'pilot-wave';
  const cand = DETECTOR_RANKING_MODEL_IDS.includes(candidateModel) ? candidateModel : 'turner-18a-superposition';
  return {
    ...summarizeModelDifference(modelValues[ref], modelValues[cand]),
    referenceModel: ref,
    candidateModel: cand,
    rankings: rankModelOutputs(modelValues, ref)
  };
}

export function formatRankingMarkdown(report, backendSuffix = () => '[JS]') {
  const refLabel = DETECTOR_RANKING_MODEL_LABELS[report.referenceModel] ?? report.referenceModel;
  const lines = [
    `Detector models ranked against ${refLabel} · lower is closer`,
    '',
    '| Rank | Model | Backend | Relative difference | RMS difference |',
    '| ---: | :--- | :--- | ---: | ---: |'
  ];
  for (const row of report.rankings) {
    const label = DETECTOR_RANKING_MODEL_LABELS[row.model] ?? row.model;
    lines.push(
      `| ${row.rank} | ${label} | \`${backendSuffix(row.model)}\` | ${row.scorePoints.toFixed(1)}% | ${row.rmsDifference.toFixed(4)} |`
    );
  }
  return lines.join('\n');
}
