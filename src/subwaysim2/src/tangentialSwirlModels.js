/**
 * Pure-JS implementations and literature check-figure constants for the six
 * real physical correlates of synthetic tangential swirl forces and flows.
 *
 * Parity targets:
 *   - Lean 4:  src/signals/Signals/TangentialSwirl.lean
 *   - Rust:    src/signals/numerical_adapter/src/tangential_swirl.rs
 *   - Python:  sustainablefactory/tangential_swirl.py
 */

export const TANGENTIAL_SWIRL_CONSTANTS = Object.freeze({
  C_LIGHT_M_S: 299_792_458.0,
  H_PLANCK_J_S: 6.626_070_15e-34,
  G_NEWTON: 6.674_30e-11,
  M_HE4_KG: 6.646_476_4e-27,
  GM_SUN_M3_S2: 1.327_124_4e20,
  AU_M: 1.495_978_707e11,
  JULIAN_YEAR_S: 365.25 * 86_400.0,
  OMEGA_EARTH_RAD_S: 7.292_115e-5,
  J_EARTH_KG_M2_S: 5.86e33, // PREM I_E ≈ 0.3308 M_E R_E^2
  GPB_ORBIT_RADIUS_M: 6_371_000.0 + 642_000.0,
});

export const PHYSICAL_SWIRL_CORRELATE_OPTIONS = Object.freeze([
  {
    id: 'faraday-betatron',
    label: 'Faraday / Betatron E_φ (1/r)',
    workFree: false,
    scaling: 'r^-1',
    citation: 'Kerst (1941), Phys. Rev. 60, 47',
  },
  {
    id: 'superfluid-vortex',
    label: 'Quantized Superfluid Vortex (κ = h/m)',
    workFree: true,
    scaling: 'r^-1 (velocity)',
    citation: 'Onsager (1949); Vinen (1961), Proc. R. Soc. A 260, 218',
  },
  {
    id: 'oam-poynting-robertson',
    label: 'OAM Torque & Poynting–Robertson Drag',
    workFree: false,
    scaling: 'r^-2',
    citation: 'Allen et al. (1992); Burns, Lamy & Soter (1979), Icarus 40, 1',
  },
  {
    id: 'lense-thirring-15pn',
    label: '1.5PN Lense–Thirring Frame Dragging',
    workFree: true,
    scaling: 'r^-3',
    citation: 'Lense & Thirring (1918); Everitt et al. (2011), PRL 106, 221101',
  },
  {
    id: 'coriolis',
    label: 'Coriolis Force (-2 Ω × v)',
    workFree: true,
    scaling: 'r^0 (velocity)',
    citation: 'Coriolis (1835); Holton & Hakim (2013)',
  },
  {
    id: 'shakura-sunyaev-alpha',
    label: 'Shakura–Sunyaev α-Disk Shear',
    workFree: false,
    scaling: 'r^-1 (drift)',
    citation: 'Shakura & Sunyaev (1973), A&A 24, 337',
  },
]);

export function faradayAzimuthalE(phiDotWbS, radiusM) {
  return -phiDotWbS / (2.0 * Math.PI * radiusM);
}

export function betatronFluxResidual(bAvgT, bOrbitT) {
  return bAvgT - 2.0 * bOrbitT;
}

export function superfluidVortexCirculation(nQuanta, particleMassKg) {
  return (nQuanta * TANGENTIAL_SWIRL_CONSTANTS.H_PLANCK_J_S) / particleMassKg;
}

export function superfluidVortexSpeed(nQuanta, particleMassKg, radiusM) {
  return superfluidVortexCirculation(nQuanta, particleMassKg) / (2.0 * Math.PI * radiusM);
}

export function oamJzOverEnergy(ell, omegaRadS) {
  return ell / omegaRadS;
}

export function poyntingRobertsonLifetimeYr(r0Au, betaRad) {
  const { C_LIGHT_M_S, AU_M, GM_SUN_M3_S2, JULIAN_YEAR_S } = TANGENTIAL_SWIRL_CONSTANTS;
  const r0M = r0Au * AU_M;
  return (C_LIGHT_M_S * r0M * r0M) / (4.0 * betaRad * GM_SUN_M3_S2) / JULIAN_YEAR_S;
}

export function lenseThirringAccel(r, v, jVec, gConst, cLight) {
  const rMag = Math.max(1e-12, Math.hypot(r[0], r[1], r[2]));
  const rx = r[0] / rMag;
  const ry = r[1] / rMag;
  const rz = r[2] / rMag;
  const jDotR = jVec[0] * rx + jVec[1] * ry + jVec[2] * rz;
  const pref = (2.0 * gConst) / (cLight * cLight * rMag * rMag * rMag);
  const bx = pref * (3.0 * jDotR * rx - jVec[0]);
  const by = pref * (3.0 * jDotR * ry - jVec[1]);
  const bz = pref * (3.0 * jDotR * rz - jVec[2]);
  return [by * v[2] - bz * v[1], bz * v[0] - bx * v[2], bx * v[1] - by * v[0]];
}

export function gpbLenseThirringMasPerYr(
  orbitRadiusM = TANGENTIAL_SWIRL_CONSTANTS.GPB_ORBIT_RADIUS_M
) {
  const { G_NEWTON, J_EARTH_KG_M2_S, C_LIGHT_M_S, JULIAN_YEAR_S } = TANGENTIAL_SWIRL_CONSTANTS;
  const radPerS =
    (G_NEWTON * J_EARTH_KG_M2_S) / (2.0 * C_LIGHT_M_S * C_LIGHT_M_S * orbitRadiusM ** 3);
  const masPerRad = (180.0 / Math.PI) * 3600.0 * 1000.0;
  return radPerS * JULIAN_YEAR_S * masPerRad;
}

export function coriolisAccel(omega, v) {
  return [
    -2.0 * (omega[1] * v[2] - omega[2] * v[1]),
    -2.0 * (omega[2] * v[0] - omega[0] * v[2]),
    -2.0 * (omega[0] * v[1] - omega[1] * v[0]),
  ];
}

export function coriolisParameterF(omegaRadS, latitudeDeg) {
  return 2.0 * omegaRadS * Math.sin((latitudeDeg * Math.PI) / 180.0);
}

export function shakuraSunyaevViscosity(alphaSs, cS, hScale) {
  return alphaSs * cS * hScale;
}

export function shakuraSunyaevMdot(nu, sigma) {
  return 3.0 * Math.PI * nu * sigma;
}

export function shakuraSunyaevRadialDrift(nu, r) {
  return -(3.0 * nu) / (2.0 * r);
}

export const GEOMETRIC_SWIRL_MODE_OPTIONS = Object.freeze([
  { value: 'off', index: 0, label: 'Off (pure gravity / ephemeris)' },
  { value: 'berry-gyro', index: 1, label: 'Berry-Gyro (Ω × v, work-free)' },
  { value: 'plucker-vortex', index: 2, label: 'Plücker Vortex (Lamb–Oseen core)' },
  { value: 'dual-schubert-torque', index: 3, label: 'Dual-Schubert Torque (L_z + L_z∨ = const)' },
]);

export function geometricSwirlModeIndex(mode) {
  const found = GEOMETRIC_SWIRL_MODE_OPTIONS.find((o) => o.value === mode);
  return found ? found.index : 0;
}

export const TURNER_MODEL_18_BRANCH_OPTIONS = Object.freeze([
  { value: 'model18a', label: 'Turner 18a (covariant nonlocal twistor, berry-gyro only)' },
  { value: 'model18b', label: 'Turner 18b (custodial DDF analog, all 3 geometric modes)' },
]);

/**
 * Mirror Lean 4 `Signals.QuantumGravity.Model18.admissibleSwirl`.
 * Model 18a admits only strictly work-free `berry-gyro` (plus `off`).
 * Model 18b admits `berry-gyro`, `plucker-vortex`, and `dual-schubert-torque` (plus `off`).
 */
export function isSwirlModeAdmissibleForTurnerBranch(branch, mode) {
  if (mode === 'off') return true;
  if (branch === 'model18a') return mode === 'berry-gyro';
  if (branch === 'model18b') {
    return mode === 'berry-gyro' || mode === 'plucker-vortex' || mode === 'dual-schubert-torque';
  }
  return false;
}

export function qfimFromFubiniStudy(gFs) {
  return 4.0 * gFs;
}

export function berryGyroAccel(omegaBerry, v) {
  return [
    omegaBerry[1] * v[2] - omegaBerry[2] * v[1],
    omegaBerry[2] * v[0] - omegaBerry[0] * v[2],
    omegaBerry[0] * v[1] - omegaBerry[1] * v[0],
  ];
}

export function lambOseenSpeed(gamma, radius, fourNuT) {
  const safeR = Math.max(1e-12, radius);
  const safeT = Math.max(1e-12, fourNuT);
  return (gamma / (2.0 * Math.PI * safeR)) * (1.0 - Math.exp(-(safeR * safeR) / safeT));
}

export function kahlerRegularizedBohmCushion(nIm, rho0) {
  return nIm / (1.0 + rho0 * rho0);
}

export function dualSchubertSectorTorque(tauCross) {
  return [tauCross, -tauCross];
}

export function pairwiseKerrPhase(nPhotons, phi2) {
  return 0.5 * nPhotons * (nPhotons - 1) * phi2;
}

export function saturatedBlockadePhase(nPhotons, phi2) {
  return Math.max(0, nPhotons - 1) * phi2;
}

export function runJsTangentialSwirlBenchmark() {
  const phiDot = 12.5;
  const rB = 0.4;
  const ePhi = faradayAzimuthalE(phiDot, rB);
  const he4Kappa = superfluidVortexCirculation(1, TANGENTIAL_SWIRL_CONSTANTS.M_HE4_KG);
  const prYr = poyntingRobertsonLifetimeYr(1.0, 1.0);
  const gpbMasYr = gpbLenseThirringMasPerYr();
  const f45 = coriolisParameterF(TANGENTIAL_SWIRL_CONSTANTS.OMEGA_EARTH_RAD_S, 45.0);
  const v = [1.2, -0.7, 2.3];
  const a1 = lenseThirringAccel([1.0, 0.5, 0.25], v, [0.0, 0.9, 0.0], 1.0, 20.0);
  const a2 = lenseThirringAccel([2.0, 1.0, 0.5], v, [0.0, 0.9, 0.0], 1.0, 20.0);
  const aCor = coriolisAccel([0, 0, TANGENTIAL_SWIRL_CONSTANTS.OMEGA_EARTH_RAD_S], [15, -8, 0.5]);
  const aBg = berryGyroAccel([0.1, -0.3, 0.7], v);
  const rLo = 1.5e-3;
  const lambOseenCircRatio = (2.0 * Math.PI * rLo * lambOseenSpeed(he4Kappa, rLo, 1.0e-6)) / he4Kappa;
  const [tp, tpDual] = dualSchubertSectorTorque(0.42);
  const phiSat3 = saturatedBlockadePhase(3, -Math.PI);
  const phiKerr3 = pairwiseKerrPhase(3, -Math.PI);
  const nu = shakuraSunyaevViscosity(0.1, 1200.0, 5.0e9);
  const sigma = 100.0;
  const rDisk = 1.0e11;
  const mdot = shakuraSunyaevMdot(nu, sigma);
  const mdotCont = -(2.0 * Math.PI * rDisk * sigma * shakuraSunyaevRadialDrift(nu, rDisk));

  return {
    faradayCirculationErr: Math.abs(2.0 * Math.PI * rB * ePhi + phiDot),
    betatronResidual: betatronFluxResidual(1.6, 0.8),
    he4KappaM2S: he4Kappa,
    prLifetime1AuBeta1Yr: prYr,
    gpbLtPredictedMasYr: gpbMasYr,
    ltWorkDotProduct: v[0] * a1[0] + v[1] * a1[1] + v[2] * a1[2],
    ltDoubleRadiusRatio: Math.hypot(...a1) / Math.hypot(...a2),
    coriolisF45NSInv: f45,
    coriolisWorkDotProduct: 15 * aCor[0] + -8 * aCor[1] + 0.5 * aCor[2],
    ss73ContinuityRelErr: Math.abs(mdotCont - mdot) / mdot,
    berryGyroWorkDotProduct: v[0] * aBg[0] + v[1] * aBg[1] + v[2] * aBg[2],
    lambOseenCircRatio,
    kahlerCushionAtNode: kahlerRegularizedBohmCushion(2.5, 0.0),
    dualSchubertTorqueSum: tp + tpDual,
    droriKerrThreePhotonRelErr: Math.abs(phiKerr3 - phiSat3) / Math.abs(phiSat3),
    droriMcGuireThreeBodyRelErr: Math.abs(-4.0 - -3.0) / 3.0,
    droriTeLambdaBoostRatio: 4.0,
  };
}
