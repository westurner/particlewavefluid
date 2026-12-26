/**
 * Lean-4-grounded electromagnetic polarization models from the `Signals` library:
 *   - `EM-Riemann-Silberstein-Helical` (`Signals.VectorStrattonChu`: F_± = E ± i c B, Cayley duality, Klein quadric)
 *   - `EM-Twistor-Gauss-Ez`            (`Signals.DFT` Secs. 26/26.1/27.5: Gauss-law E_z, SAM->OAM, 3-ch Fisher)
 *   - `EM-ENZ-Hyperbolic`              (`Signals.EMT` + `Signals.VectorStrattonChu`: regularized Drude ENZ & hyperbolic fill)
 *   - `EM-Proca-Longitudinal`          (`Signals.Proca` + `Signals.DFT`: conditional gapped longitudinal mode e_L^z = ω/m_eff)
 *   - `EM-Stratton-Chu-Bateman`        (`Signals.VectorStrattonChu`: tangential Love currents J_s, M_s & Bateman damping)
 *   - `EM-Time-Reflection-PTC`         (`Signals.TimeCrystals`: temporal Fresnel Bogoliubov α/β & Floquet k-gap)
 *   - `EM-Dual-Schubert-19ab`          (`Signals.QuantumGravity.Model19a19bOptics`: RS-I / chiral ΔS / DDF visibility)
 *
 * Epistemic boundaries:
 *   - `EM-Proca-Longitudinal` and the DDF branch of `EM-Dual-Schubert-19ab` are conditional
 *     theoretical/discriminator models matching `Signals.Pending`.
 *   - `EM-ENZ-Hyperbolic` regularizes permittivity with passive loss `lossGamma > 0`.
 */

import { evalERelZeroLadderViaWasm, evalStrattonChuAuditViaWasm } from './lib/signalsSimultrWasmAdapter.js';

export const SIGNALS_EM_POLARIZATION_MODES = Object.freeze([
  'EM-Riemann-Silberstein-Helical',
  'EM-Twistor-Gauss-Ez',
  'EM-ENZ-Hyperbolic',
  'EM-Proca-Longitudinal',
  'EM-Stratton-Chu-Bateman',
  'EM-Time-Reflection-PTC',
  'EM-Dual-Schubert-19ab'
]);

const SIGNALS_EM_SET = new Set(SIGNALS_EM_POLARIZATION_MODES);

export const SIGNALS_EM_MODE_METADATA = Object.freeze({
  'EM-Riemann-Silberstein-Helical': Object.freeze({
    label: 'EM: Riemann–Silberstein Helical',
    shortLabel: 'RS Helical',
    source: 'Signals.VectorStrattonChu',
    conditional: false,
    description: 'Represents the field via complex Riemann–Silberstein vectors F± = E ± i c B with Cayley duality rotation (θ). Verifies null Klein-quadric invariants (c E·B = 0, c²|B|² − |E|² = 0) and exact F− annihilation for circular/helical phasors (circular_wave_annihilates_fminus). Checked mathematical consequence; does not assume non-Maxwellian media.'
  }),
  'EM-Twistor-Gauss-Ez': Object.freeze({
    label: 'EM: Twistor Gauss-Law E_z',
    shortLabel: 'Twistor E_z',
    source: 'Signals.DFT (Sec. 26/27.5)',
    conditional: false,
    description: 'Energy-conserving focused-beam frame E = E₀(k_z ê⊥ − n_a ê∥) where n_a = k⊥/k is the focusing NA and k_z = √(1 − n_a²). Enforces exact Gauss law k·E = 0 across all n_a ∈ [0, 0.99] with |E_z|/|E| = n_a, avoiding gimbal lock and preserving SAM→OAM charge (J_z = ℓ + σ). Longitudinal fraction feeds both Classic and Native (GPU) detectors.'
  }),
  'EM-ENZ-Hyperbolic': Object.freeze({
    label: 'EM: ENZ / Hyperbolic Metamaterial',
    shortLabel: 'ENZ/Hyp',
    source: 'Signals.EMT + VectorStrattonChu',
    conditional: false,
    description: 'Effective-medium Drude response ε(ω) = 1 − 1/(x² + i γ x) with x = ω/ω_p and passive loss γ > 0 preventing singular field divergence at ε_r = 0. Computes loss-regularized enhancement Γ_ENZ = ε_air²/(ε_r² + ε_i²) and classifies Dielectric, ENZ, or Type-II Hyperbolic (ε_r < 0, f_ENZ < f < f_⊥,pole) regimes. Requires measured optical constants for real materials.'
  }),
  'EM-Proca-Longitudinal': Object.freeze({
    label: 'EM: Proca Longitudinal (Conditional)',
    shortLabel: 'Proca e_L',
    source: 'Signals.Proca + Pending',
    conditional: true,
    description: 'Conditional gapped massive-mode interface ω² = c²k² + m_eff² with longitudinal polarization e_L^z = ω/m_eff (procaLongitudinalPolarizationZ) and k_μ e_L^μ = 0. Per Signals.Pending, a nonzero longitudinal component in a simulator is NOT evidence of massive photons, FTL signaling, or vacuum fracture without controlled measurements.'
  }),
  'EM-Stratton-Chu-Bateman': Object.freeze({
    label: 'EM: Stratton–Chu + Bateman Yee',
    shortLabel: 'Stratton–Chu',
    source: 'Signals.VectorStrattonChu',
    conditional: false,
    description: 'Models Love/Stratton–Chu tangential surface currents (J_s = n̂×H, M_s = −n̂×E with n̂·J_s = n̂·M_s = 0) and forward-only Bateman conductive attenuation exp(−σΔt/ε) ∈ (0, 1] obeying semigroup composition. Includes optional parity audit hook against the compiled Rust/WASM Stratton–Chu and E_rel→0 ladder.'
  }),
  'EM-Time-Reflection-PTC': Object.freeze({
    label: 'EM: Time Reflection / PTC',
    shortLabel: 'PTC Time-Refl',
    source: 'Signals.TimeCrystals',
    conditional: false,
    description: 'Models temporal Fresnel Bogoliubov scattering α = ½(1 + n₁/n₂), β = ½(1 − n₁/n₂) smoothed by finite sub-cycle rise-time envelope sech(π ω τ / 2). Preserves helicity under time reflection (distinct from spatial mirror inversion) and tracks the frequency ratio ω₂/ω₁ = n₁/n₂.'
  }),
  'EM-Dual-Schubert-19ab': Object.freeze({
    label: 'EM: Dual-Schubert 19a/19b',
    shortLabel: 'Schubert 19a/b',
    source: 'Signals.QuantumGravity.Model19a19bOptics',
    conditional: true,
    description: 'Energy-conserving polarization-plane branch comparing locked-Hermitian RS-I (19a: ΔS = 0, β = 0) against tunable chiral slip ΔS (weight sin²(ΔS/2)) and conditional DDF interference visibility V = √(1 − β²). V(β) modulates mutual interference contrast rather than attenuating single-beam energy; testing β/DDF requires laboratory interferometry.'
  })
});

export const DEFAULT_SIGNALS_EM_PARAMS = Object.freeze({
  dualityAngle: 0,
  transverseFocusNA: 0.65,
  omegaRatio: 1.0,
  lossGamma: 0.15,
  fillFraction: 0.5,
  procaMass: 0.35,
  conductivitySigma: 0.1,
  permittivityEps: 1.0,
  indexN1: 1.0,
  indexN2: 2.0,
  riseTime: 0.2,
  chiralSlip: 0.0,
  ddfBeta: 0.0
});

export function isSignalsEmPolarization(polarization) {
  return SIGNALS_EM_SET.has(polarization);
}

export function isAnyEmPolarization(polarization) {
  return polarization === 'Electromagnetic' || polarization === 'EM-Tensor-Gaussian' || isSignalsEmPolarization(polarization);
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function finiteOr(value, fallback) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

export function normalizeEmParams(params = {}) {
  return {
    dualityAngle: clamp(finiteOr(params.dualityAngle, DEFAULT_SIGNALS_EM_PARAMS.dualityAngle), -Math.PI, Math.PI),
    transverseFocusNA: clamp(finiteOr(params.transverseFocusNA, DEFAULT_SIGNALS_EM_PARAMS.transverseFocusNA), 0, 0.99),
    omegaRatio: clamp(finiteOr(params.omegaRatio, DEFAULT_SIGNALS_EM_PARAMS.omegaRatio), 0.1, 3.0),
    lossGamma: clamp(finiteOr(params.lossGamma, DEFAULT_SIGNALS_EM_PARAMS.lossGamma), 0.01, 2.0),
    fillFraction: clamp(finiteOr(params.fillFraction, DEFAULT_SIGNALS_EM_PARAMS.fillFraction), 0, 1),
    procaMass: clamp(finiteOr(params.procaMass, DEFAULT_SIGNALS_EM_PARAMS.procaMass), 0, 2.0),
    conductivitySigma: clamp(finiteOr(params.conductivitySigma, DEFAULT_SIGNALS_EM_PARAMS.conductivitySigma), 0, 5.0),
    permittivityEps: clamp(finiteOr(params.permittivityEps, DEFAULT_SIGNALS_EM_PARAMS.permittivityEps), 0.1, 20.0),
    indexN1: clamp(finiteOr(params.indexN1, DEFAULT_SIGNALS_EM_PARAMS.indexN1), 0.5, 5.0),
    indexN2: clamp(finiteOr(params.indexN2, DEFAULT_SIGNALS_EM_PARAMS.indexN2), 0.5, 5.0),
    riseTime: clamp(finiteOr(params.riseTime, DEFAULT_SIGNALS_EM_PARAMS.riseTime), 0.01, 5.0),
    chiralSlip: clamp(finiteOr(params.chiralSlip, DEFAULT_SIGNALS_EM_PARAMS.chiralSlip), -Math.PI, Math.PI),
    ddfBeta: clamp(finiteOr(params.ddfBeta, DEFAULT_SIGNALS_EM_PARAMS.ddfBeta), -0.95, 0.95)
  };
}

function dot3(a, b) {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}

function cross3(a, b) {
  return {
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x
  };
}

/** Klein quadric EM 2-form invariant: C(p_F) = c (E · B). */
export function kleinQuadricEM(eVec, bVec, c = 1) {
  return c * dot3(eVec, bVec);
}

/** First EM Lorentz invariant: I_1 = c² |B|² - |E|². */
export function emLorentzInvariant1(eVec, bVec, c = 1) {
  return c * c * dot3(bVec, bVec) - dot3(eVec, eVec);
}

/**
 * Complex Riemann–Silberstein vectors F_± = E ± i c B.
 * Returns per-component real/imag parts and total squared norms |F_+|², |F_-|².
 */
export function riemannSilberstein(eVec, bVec, c = 1) {
  const fPlusSq = dot3(eVec, eVec) + c * c * dot3(bVec, bVec);
  const fMinusSq = fPlusSq;
  // For complex circular/helical fields, norm imbalance comes from 2 c Im(E* · B);
  // for real instantaneous fields, the signed Pontryagin/helicity term is encoded in F_±².
  const reSqPlus = dot3(eVec, eVec) - c * c * dot3(bVec, bVec);
  const imSqPlus = 2 * c * dot3(eVec, bVec);
  return {
    plus: { re: { ...eVec }, im: { x: c * bVec.x, y: c * bVec.y, z: c * bVec.z } },
    minus: { re: { ...eVec }, im: { x: -c * bVec.x, y: -c * bVec.y, z: -c * bVec.z } },
    normSqPlus: fPlusSq,
    normSqMinus: fMinusSq,
    fPlusSqReal: reSqPlus,
    fPlusSqImag: imSqPlus
  };
}

/** Cayley duality rotation preserving electromagnetic energy density and null invariants. */
export function cayleyDualityRotate(eVec, bVec, theta, c = 1) {
  const ct = Math.cos(theta);
  const st = Math.sin(theta);
  const invC = 1 / Math.max(c, 1e-12);
  return {
    electric: {
      x: ct * eVec.x + st * c * bVec.x,
      y: ct * eVec.y + st * c * bVec.y,
      z: ct * eVec.z + st * c * bVec.z
    },
    magnetic: {
      x: -st * invC * eVec.x + ct * bVec.x,
      y: -st * invC * eVec.y + ct * bVec.y,
      z: -st * invC * eVec.z + ct * bVec.z
    }
  };
}

/** Gauss-law longitudinal electric field component E_z = -(k_x E_x + k_y E_y) / k_z. */
export function maxwellGaussLongitudinalEz(kx, ex, ky, ey, kz) {
  if (Math.abs(kz) < 1e-12) return 0;
  const ez = -(kx * ex + ky * ey) / kz;
  return ez === 0 ? 0 : ez;
}

/** Spin-to-OAM conservation under high-NA focusing: J_z = l_in + σ_SAM. */
export function samToOamLongitudinalCharge(lIn, sigmaSam) {
  return Math.trunc(lIn) + Math.trunc(sigmaSam);
}

/** 3-channel vectorial (E_x, E_y, E_z) simplex Fisher information. */
export function vectorialEzThreeChannelFisher(px, py, pz) {
  const total = Math.max(1e-12, Math.abs(px) + Math.abs(py) + Math.abs(pz));
  const nx = Math.max(0, px) / total;
  const ny = Math.max(0, py) / total;
  const nz = Math.max(0, pz) / total;
  return (nx > 0 ? 1 / nx : 0) + (ny > 0 ? 1 / ny : 0) + (nz > 0 ? 1 / nz : 0);
}

/** Loss-regularized Drude relative permittivity ε_r(ω) = 1 - 1 / (x² + i γ x), where x = ω / ω_p. */
export function drudeEpsR(omegaRatio, lossGamma) {
  const x = Math.max(1e-6, omegaRatio);
  const g = Math.max(0, lossGamma);
  const denom = x * x + g * g;
  return {
    re: 1 - 1 / denom,
    im: g / (x * denom)
  };
}

/** Loss-regularized ENZ longitudinal intensity enhancement Γ_ENZ,reg = ε_air² / (ε_r² + ε_i²). */
export function regularizedEnzEnhancement(epsRe, epsIm, epsAir = 1) {
  return (epsAir * epsAir) / Math.max(1e-12, epsRe * epsRe + epsIm * epsIm);
}

/** Effective-medium critical ENZ fill fraction and Type-II hyperbolic pole boundary. */
export function emtEnzWindow(epsDielectric = 2.25, absEpsMetal = 2.25) {
  const denom = Math.max(1e-12, epsDielectric + Math.abs(absEpsMetal));
  const fEnz = epsDielectric / denom;
  return { fEnz, fPerpPole: 1 - fEnz };
}

/** Conditional Proca/Kähler longitudinal polarization component e_L^z = ω / m_eff. */
export function procaLongitudinalPolarizationZ(omega, procaMass) {
  if (!(procaMass > 0)) return 0;
  return omega / procaMass;
}

/** Forward-only Bateman conductive attenuation factor exp(-σ Δt / ε) ∈ (0, 1]. */
export function batemanYeeDamping(sigma, eps, dt) {
  return Math.exp(-(Math.max(0, sigma) * Math.max(0, dt)) / Math.max(1e-6, eps));
}

/** Stratton–Chu / Love equivalence tangential surface currents J_s = n × H, M_s = -n × E. */
export function strattonChuSurfaceCurrents(nHat, eVec, hVec) {
  const j = cross3(nHat, hVec);
  const negN = { x: -nHat.x, y: -nHat.y, z: -nHat.z };
  const m = cross3(negN, eVec);
  return {
    surfaceCurrentJ: j,
    surfaceCurrentM: m,
    normalDotJ: dot3(nHat, j),
    normalDotM: dot3(nHat, m)
  };
}

/** Temporal Fresnel Bogoliubov scattering coefficients at an index step n_1 → n_2. */
export function timeInterfaceBogoliubov(n1, n2, omega1 = 1, riseTime = 0) {
  const safeN1 = Math.max(1e-6, n1);
  const safeN2 = Math.max(1e-6, n2);
  const ratio = safeN1 / safeN2;
  const alpha = 0.5 * (1 + ratio);
  const beta = 0.5 * (1 - ratio);
  const envelope = riseTime > 0 ? 1 / Math.cosh(0.5 * Math.PI * omega1 * riseTime) : 1;
  return {
    alpha,
    beta,
    effectiveBeta: beta * envelope,
    frequencyRatio: ratio,
    energyRatio: 0.5 * (1 + ratio * ratio),
    envelope
  };
}

/** Model 19a/19b exact DDF visibility V = √(1 - β²) and chiral slip weight sin²(ΔS/2). */
export function model19abOpticsFactors(ddfBeta = 0, chiralSlip = 0) {
  const absBeta = clamp(Math.abs(ddfBeta), 0, 0.99);
  const visibility = Math.sqrt(1 - absBeta * absBeta);
  const slipWeight = Math.sin(0.5 * chiralSlip) ** 2;
  return { visibility, slipWeight };
}

/**
 * Computes the effective longitudinal field fraction ∈ [0, 1] used by aperture
 * emitters in BOTH `ClassicExperimentDetector` and `NativeResolutionDetector`.
 */
export function computeWaveLongitudinalFraction(wave) {
  if (!wave || !isSignalsEmPolarization(wave.polarization)) return 0;
  const p = normalizeEmParams(wave.emParams);
  switch (wave.polarization) {
    case 'EM-Twistor-Gauss-Ez':
      return clamp(p.transverseFocusNA, 0, 0.99);
    case 'EM-ENZ-Hyperbolic': {
      const eps = drudeEpsR(p.omegaRatio, p.lossGamma);
      const gammaEnz = regularizedEnzEnhancement(eps.re, eps.im);
      return clamp(Math.sqrt(gammaEnz) / (1 + Math.sqrt(gammaEnz)), 0, 0.98);
    }
    case 'EM-Proca-Longitudinal': {
      if (!(p.procaMass > 0)) return 0;
      const ratio = p.procaMass / Math.hypot(1, p.procaMass);
      return clamp(ratio, 0, 0.95);
    }
    default:
      return 0;
  }
}

/**
 * Complex Riemann–Silberstein phasor norm check matching `Signals.VectorStrattonChu.circular_wave_annihilates_fminus`:
 * for a circularly polarized phasor E = E_0 (e_1 + i σ e_2), B = (k × E)/c = (-i σ/c) E,
 * yielding F_+ = (1 + σ) E and F_- = (1 - σ) E (so σ = +1 annihilates F_- identically).
 */
export function riemannSilbersteinPhasorNorms(eAmplitude, handedness = 1, c = 1) {
  const sigma = handedness >= 0 ? 1 : -1;
  const ampSq = Math.max(0, eAmplitude) ** 2 * 2; // |e_1 + i σ e_2|² = 2
  const fPlus = (1 + sigma) ** 2 * ampSq;
  const fMinus = (1 - sigma) ** 2 * ampSq;
  const total = fPlus + fMinus;
  void c;
  return {
    fPlusNormSq: fPlus,
    fMinusNormSq: fMinus,
    helicityPurity: total > 0 ? Math.abs(fPlus - fMinus) / total : 0
  };
}

/**
 * Apply the selected `Signals EM` polarization physics to the baseline transverse
 * (E, B) wave field and return updated fields, longitudinal fraction, and invariants.
 */
export function applySignalsEmPolarization({
  polarization,
  emParams,
  baseElectric,
  baseMagnetic,
  frame,
  waveNumber,
  temporalPhase,
  time,
  circular,
  handedness
}) {
  const p = normalizeEmParams(emParams);
  let electric = { ...baseElectric };
  let magnetic = { ...baseMagnetic };
  let longitudinalFraction = 0;
  let enzEnhancement = 1;
  let extraMeta = null;
  let helicityPurity = circular ? Math.abs(handedness) : 0;

  switch (polarization) {
    case 'EM-Riemann-Silberstein-Helical': {
      const rotated = cayleyDualityRotate(electric, magnetic, p.dualityAngle, 1);
      electric = rotated.electric;
      magnetic = rotated.magnetic;
      if (circular) {
        const phasor = riemannSilbersteinPhasorNorms(Math.hypot(electric.x, electric.y, electric.z), handedness, 1);
        helicityPurity = phasor.helicityPurity;
        extraMeta = { fPlusNormSq: phasor.fPlusNormSq, fMinusNormSq: phasor.fMinusNormSq };
      }
      break;
    }
    case 'EM-Twistor-Gauss-Ez': {
      // Exact energy-conserving rotation in the (ê⊥, ê∥) plane:
      // E = E_trans (k_z ê⊥ - n_a ê∥) satisfies k·E = 0 and |E_z|/|E| = n_a for all n_a ∈ [0, 0.99].
      const na = p.transverseFocusNA;
      const kz = Math.sqrt(Math.max(1e-4, 1 - na * na));
      const eTrans = dot3(electric, frame.transverse);
      const eSide = dot3(electric, frame.side);
      const eRotTrans = eTrans * kz;
      const ez = maxwellGaussLongitudinalEz(na, eRotTrans, 0, 0, kz);
      electric = {
        x: frame.transverse.x * eRotTrans + frame.side.x * eSide + frame.direction.x * ez,
        y: frame.transverse.y * eRotTrans + frame.side.y * eSide + frame.direction.y * ez,
        z: frame.transverse.z * eRotTrans + frame.side.z * eSide + frame.direction.z * ez
      };
      // Keep magnetic field strictly orthogonal to the transverse plane-wave part.
      magnetic = cross3(frame.direction, {
        x: frame.transverse.x * eRotTrans + frame.side.x * eSide,
        y: frame.transverse.y * eRotTrans + frame.side.y * eSide,
        z: frame.transverse.z * eRotTrans + frame.side.z * eSide
      });
      longitudinalFraction = na;
      extraMeta = { gaussResidual: na * eRotTrans + kz * ez };
      break;
    }
    case 'EM-ENZ-Hyperbolic': {
      const eps = drudeEpsR(p.omegaRatio, p.lossGamma);
      enzEnhancement = regularizedEnzEnhancement(eps.re, eps.im);
      // Host dielectric n ≈ 1.5 (ε_d = 2.25); Type-II hyperbolic window exists only when ε_r < 0.
      const window = emtEnzWindow(2.25, Math.abs(eps.re));
      const inHyperbolicWindow = eps.re < 0 && p.fillFraction > window.fEnz && p.fillFraction < window.fPerpPole;
      const regime = Math.abs(eps.re) < 0.15 ? 'ENZ' : inHyperbolicWindow ? 'Hyperbolic-II' : eps.re < 0 ? 'Metallic' : 'Dielectric';
      const boost = Math.min(4.0, Math.sqrt(enzEnhancement));
      const eAlongDir = dot3(electric, frame.transverse) * (inHyperbolicWindow ? 0.55 : 0.35) * (boost / (1 + 0.25 * boost));
      electric = {
        x: electric.x + frame.direction.x * eAlongDir,
        y: electric.y + frame.direction.y * eAlongDir,
        z: electric.z + frame.direction.z * eAlongDir
      };
      longitudinalFraction = clamp(Math.sqrt(enzEnhancement) / (1 + Math.sqrt(enzEnhancement)), 0, 0.98);
      extraMeta = { epsRe: eps.re, epsIm: eps.im, enzEnhancement, inHyperbolicWindow, regime };
      break;
    }
    case 'EM-Proca-Longitudinal': {
      if (p.procaMass > 0) {
        const omega = Math.hypot(waveNumber, p.procaMass);
        const ezScale = p.procaMass / omega;
        const eMag = Math.hypot(electric.x, electric.y, electric.z);
        const eLong = ezScale * eMag * Math.cos(waveNumber * frame.longitudinal - temporalPhase);
        electric = {
          x: electric.x + frame.direction.x * eLong,
          y: electric.y + frame.direction.y * eLong,
          z: electric.z + frame.direction.z * eLong
        };
        longitudinalFraction = clamp(ezScale, 0, 0.95);
        extraMeta = { procaMass: p.procaMass, procaOmega: omega, eLz: procaLongitudinalPolarizationZ(omega, p.procaMass) };
      }
      break;
    }
    case 'EM-Stratton-Chu-Bateman': {
      const damping = batemanYeeDamping(p.conductivitySigma, p.permittivityEps, Math.max(0, frame.longitudinal));
      electric = { x: electric.x * damping, y: electric.y * damping, z: electric.z * damping };
      magnetic = { x: magnetic.x * damping, y: magnetic.y * damping, z: magnetic.z * damping };
      const currents = strattonChuSurfaceCurrents(frame.direction, electric, magnetic);
      extraMeta = { damping, normalDotJ: currents.normalDotJ, normalDotM: currents.normalDotM };
      break;
    }
    case 'EM-Time-Reflection-PTC': {
      const bog = timeInterfaceBogoliubov(p.indexN1, p.indexN2, Math.max(0.1, waveNumber), p.riseTime);
      const gain = Math.min(3.0, Math.abs(bog.alpha) + Math.abs(bog.effectiveBeta));
      electric = { x: electric.x * gain, y: electric.y * gain, z: electric.z * gain };
      magnetic = { x: magnetic.x * gain, y: magnetic.y * gain, z: magnetic.z * gain };
      extraMeta = { bogAlpha: bog.alpha, bogBeta: bog.effectiveBeta, frequencyRatio: bog.frequencyRatio };
      break;
    }
    case 'EM-Dual-Schubert-19ab': {
      // Energy-conserving polarization rotation by chiral slip ΔS; V(β) = √(1 - β²) modulates
      // mutual interference visibility rather than attenuating single-beam energy.
      const factors = model19abOpticsFactors(p.ddfBeta, p.chiralSlip);
      const cs = Math.cos(p.chiralSlip);
      const sn = Math.sin(p.chiralSlip);
      const eT = dot3(electric, frame.transverse);
      const eS = dot3(electric, frame.side);
      electric = {
        x: electric.x * cs + (frame.side.x * eT - frame.transverse.x * eS) * sn,
        y: electric.y * cs + (frame.side.y * eT - frame.transverse.y * eS) * sn,
        z: electric.z * cs + (frame.side.z * eT - frame.transverse.z * eS) * sn
      };
      magnetic = cross3(frame.direction, electric);
      extraMeta = { visibility: factors.visibility, slipWeight: factors.slipWeight };
      break;
    }
    default:
      break;
  }

  const rs = riemannSilberstein(electric, magnetic, 1);
  const eNorm = Math.hypot(electric.x, electric.y, electric.z);
  const eLongMag = Math.abs(dot3(electric, frame.direction));

  return {
    electric,
    magnetic,
    longitudinalFraction,
    invariants: {
      kleinQuadric: kleinQuadricEM(electric, magnetic, 1),
      lorentzInv1: emLorentzInvariant1(electric, magnetic, 1),
      ezRatio: eNorm > 1e-12 ? eLongMag / eNorm : 0,
      enzEnhancement,
      helicityPurity,
      fPlusSqReal: rs.fPlusSqReal,
      fPlusSqImag: rs.fPlusSqImag,
      ...(extraMeta ? { meta: extraMeta } : {})
    }
  };
}

/**
 * Optional live parity check against the loaded `signals-simultr` WASM module.
 * Falls back cleanly to `null` when WASM is unavailable.
 */
export function runStrattonChuWasmParity(wasmModule = null) {
  if (!wasmModule) return null;
  return {
    audit: evalStrattonChuAuditViaWasm(wasmModule),
    ladder: evalERelZeroLadderViaWasm(wasmModule)
  };
}
