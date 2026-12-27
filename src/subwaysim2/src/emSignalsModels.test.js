import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applySignalsEmPolarization,
  batemanYeeDamping,
  cayleyDualityRotate,
  computeWaveLongitudinalFraction,
  drudeEpsR,
  emLorentzInvariant1,
  emtEnzWindow,
  kleinQuadricEM,
  maxwellGaussLongitudinalEz,
  model19abOpticsFactors,
  procaLongitudinalPolarizationZ,
  regularizedEnzEnhancement,
  riemannSilberstein,
  riemannSilbersteinPhasorNorms,
  runStrattonChuWasmParity,
  samToOamLongitudinalCharge,
  SIGNALS_EM_MODE_METADATA,
  SIGNALS_EM_POLARIZATION_MODES,
  strattonChuSurfaceCurrents,
  timeInterfaceBogoliubov,
  vectorialEzThreeChannelFisher
} from './emSignalsModels.js';
import { calculateElectromagneticField } from './waveModel.js';

test('Klein quadric, Lorentz invariant, and Cayley duality preserve null plane-wave structure', () => {
  const e = { x: 0, y: 1.2, z: 0 };
  const b = { x: 0, y: 0, z: 1.2 };
  assert.ok(Math.abs(kleinQuadricEM(e, b, 1)) < 1e-15);
  assert.ok(Math.abs(emLorentzInvariant1(e, b, 1)) < 1e-15);

  const rs = riemannSilberstein(e, b, 1);
  assert.ok(Math.abs(rs.fPlusSqReal) < 1e-15);
  assert.ok(Math.abs(rs.fPlusSqImag) < 1e-15);

  const rot = cayleyDualityRotate(e, b, 0.73, 1);
  assert.ok(Math.abs(kleinQuadricEM(rot.electric, rot.magnetic, 1)) < 1e-14);
  assert.ok(Math.abs(emLorentzInvariant1(rot.electric, rot.magnetic, 1)) < 1e-14);

  const plusPhasor = riemannSilbersteinPhasorNorms(1.5, 1, 1);
  assert.equal(plusPhasor.fMinusNormSq, 0);
  assert.ok(plusPhasor.fPlusNormSq > 0);
  assert.equal(plusPhasor.helicityPurity, 1);
  const minusPhasor = riemannSilbersteinPhasorNorms(1.5, -1, 1);
  assert.equal(minusPhasor.fPlusNormSq, 0);
  assert.ok(minusPhasor.fMinusNormSq > 0);
  assert.equal(minusPhasor.helicityPurity, 1);
});

test('Gauss-law longitudinal E_z, SAM->OAM conservation, and 3-channel Fisher satisfy Signals.DFT identities', () => {
  const kx = 0.6;
  const ky = 0.0;
  const kz = 0.8;
  const ex = 1.1;
  const ey = 0.0;
  const ez = maxwellGaussLongitudinalEz(kx, ex, ky, ey, kz);
  assert.ok(Math.abs(kx * ex + ky * ey + kz * ez) < 1e-15);
  assert.equal(maxwellGaussLongitudinalEz(0, ex, 0, ey, kz), 0);
  assert.equal(samToOamLongitudinalCharge(2, 1), 3);
  assert.equal(samToOamLongitudinalCharge(2, -1), 1);
  const f3 = vectorialEzThreeChannelFisher(0.5, 0.3, 0.2);
  assert.ok(f3 > 0 && Number.isFinite(f3));
});

test('loss-regularized Drude ENZ permittivity stays finite and peaks near plasma frequency', () => {
  const atPlasma = drudeEpsR(1.0, 0.1);
  const offPlasma = drudeEpsR(2.0, 0.1);
  const gAt = regularizedEnzEnhancement(atPlasma.re, atPlasma.im);
  const gOff = regularizedEnzEnhancement(offPlasma.re, offPlasma.im);
  assert.ok(Number.isFinite(gAt) && gAt > 10);
  assert.ok(gAt > gOff);
  const win = emtEnzWindow(2.0, 2.0);
  assert.ok(Math.abs(win.fEnz - 0.5) < 1e-12);
  assert.ok(Math.abs(win.fEnz + win.fPerpPole - 1.0) < 1e-12);

  const dielectric = calculateElectromagneticField({
    wavelength: 2, amplitude: 1, phaseMode: 'Standard', phaseOffset: 0.4, phaseRate: 0,
    polarization: 'EM-ENZ-Hyperbolic', emParams: { omegaRatio: 2.0, lossGamma: 0.1, fillFraction: 0.5 }
  }, 0.5, 0, 0);
  assert.equal(dielectric.invariants.meta.inHyperbolicWindow, false);
  assert.equal(dielectric.invariants.meta.regime, 'Dielectric');
});

test('Stratton-Chu surface currents are tangential and Bateman damping forms a semigroup', () => {
  const n = { x: 1, y: 0, z: 0 };
  const e = { x: 0.3, y: 1.0, z: -0.4 };
  const h = { x: -0.2, y: 0.5, z: 0.9 };
  const sc = strattonChuSurfaceCurrents(n, e, h);
  assert.ok(Math.abs(sc.normalDotJ) < 1e-15);
  assert.ok(Math.abs(sc.normalDotM) < 1e-15);
  assert.equal(batemanYeeDamping(0, 1, 0.5), 1);
  const d12 = batemanYeeDamping(0.4, 2.0, 0.3 + 0.7);
  const d1d2 = batemanYeeDamping(0.4, 2.0, 0.3) * batemanYeeDamping(0.4, 2.0, 0.7);
  assert.ok(Math.abs(d12 - d1d2) < 1e-15);
});

test('Proca, time-reflection Bogoliubov, and Model 19a/19b factors obey Lean identities', () => {
  assert.equal(procaLongitudinalPolarizationZ(2.0, 0), 0);
  assert.equal(procaLongitudinalPolarizationZ(2.0, 0.5), 4.0);

  const bog = timeInterfaceBogoliubov(1.0, 2.0, 1.0, 0.0);
  assert.ok(Math.abs(bog.alpha - 0.75) < 1e-15);
  assert.ok(Math.abs(bog.beta - 0.25) < 1e-15);
  assert.ok(Math.abs(bog.alpha + bog.beta - 1.0) < 1e-15);
  const bogSmooth = timeInterfaceBogoliubov(1.0, 2.0, 2.0, 0.5);
  assert.ok(Math.abs(bogSmooth.effectiveBeta) < Math.abs(bog.beta));

  const m19 = model19abOpticsFactors(0.6, Math.PI / 2);
  assert.ok(Math.abs(m19.visibility - 0.8) < 1e-15);
  assert.ok(Math.abs(m19.slipWeight - 0.5) < 1e-15);

  // Verify energy conservation in EM-Dual-Schubert-19ab single-beam field
  const base = calculateElectromagneticField({ wavelength: 2, amplitude: 1, phaseMode: 'Standard', phaseOffset: 0.4, phaseRate: 0, polarization: 'Electromagnetic' }, 0.5, 0, 0);
  const s19 = calculateElectromagneticField({ wavelength: 2, amplitude: 1, phaseMode: 'Standard', phaseOffset: 0.4, phaseRate: 0, polarization: 'EM-Dual-Schubert-19ab', emParams: { ddfBeta: 0.6, chiralSlip: 0.5 } }, 0.5, 0, 0);
  assert.ok(Math.abs(s19.intensity - base.intensity) < 1e-12);
  assert.ok(Math.abs(s19.invariants.meta.visibility - 0.8) < 1e-12);
});

test('high-NA EM-Twistor-Gauss-Ez preserves exact k.E = 0 and |E_z|/|E| = NA', () => {
  const field = calculateElectromagneticField({
    wavelength: 2,
    amplitude: 1,
    phaseMode: 'Standard',
    phaseOffset: 0.7,
    phaseRate: 0,
    polarization: 'EM-Twistor-Gauss-Ez',
    emParams: { transverseFocusNA: 0.97 }
  }, 0.5, 0, 0);
  assert.ok(Math.abs(field.invariants.meta.gaussResidual) < 1e-12);
  assert.ok(Math.abs(field.invariants.ezRatio - 0.97) < 1e-12);
});

test('EM zero and default branches remain finite for degenerate inputs', () => {
  assert.equal(maxwellGaussLongitudinalEz(1, 2, 1, 3, 0), 0);
  assert.equal(vectorialEzThreeChannelFisher(0, 0, 0), 0);
  assert.equal(vectorialEzThreeChannelFisher(-1, 0, 0), 0);
  assert.equal(riemannSilbersteinPhasorNorms(0, -1).helicityPurity, 0);
  assert.equal(computeWaveLongitudinalFraction({ polarization: 'EM-Riemann-Silberstein-Helical' }), 0);
  assert.equal(computeWaveLongitudinalFraction({ polarization: 'EM-Proca-Longitudinal', emParams: { procaMass: 0 } }), 0);
  assert.equal(runStrattonChuWasmParity(), null);
  const parity = runStrattonChuWasmParity({
    simultr_stratton_chu_fdtd_audit_json: () => JSON.stringify({ backend: 'wasm-audit' }),
    simultr_e_rel_zero_ladder_json: () => JSON.stringify({ backend: 'wasm-ladder' })
  });
  assert.equal(parity.audit.backend, 'wasm-audit');
  assert.equal(parity.ladder.backend, 'wasm-ladder');

  const electric = { x: 0, y: 1, z: 0 };
  const magnetic = { x: 0, y: 0, z: 1 };
  const frame = {
    direction: { x: 1, y: 0, z: 0 },
    transverse: { x: 0, y: 1, z: 0 },
    side: { x: 0, y: 0, z: 1 },
    longitudinal: 0
  };
  const unchanged = applySignalsEmPolarization({
    polarization: 'unsupported-test-mode',
    emParams: {},
    baseElectric: electric,
    baseMagnetic: magnetic,
    frame,
    waveNumber: 1,
    temporalPhase: 0,
    time: 0,
    circular: false,
    handedness: 0
  });
  assert.deepEqual(unchanged.electric, electric);
  assert.deepEqual(unchanged.magnetic, magnetic);
  const zeroField = applySignalsEmPolarization({
    polarization: 'unsupported-test-mode',
    emParams: {},
    baseElectric: { x: 0, y: 0, z: 0 },
    baseMagnetic: { x: 0, y: 0, z: 0 },
    frame,
    waveNumber: 1,
    temporalPhase: 0,
    time: 0,
    circular: false,
    handedness: 0
  });
  assert.equal(zeroField.invariants.ezRatio, 0);
});

test('ENZ response distinguishes hyperbolic, metallic, and dielectric parameter regions', () => {
  const base = {
    wavelength: 2,
    amplitude: 1,
    phaseMode: 'Standard',
    phaseOffset: 0,
    phaseRate: 0,
    polarization: 'EM-ENZ-Hyperbolic'
  };
  const hyperbolic = calculateElectromagneticField({
    ...base,
    emParams: { omegaRatio: 0.1, lossGamma: 0.01, fillFraction: 0.5 }
  }, 0.5, 0, 0);
  const metallic = calculateElectromagneticField({
    ...base,
    emParams: { omegaRatio: 0.1, lossGamma: 0.01, fillFraction: 0 }
  }, 0.5, 0, 0);
  const dielectric = calculateElectromagneticField({
    ...base,
    emParams: { omegaRatio: 2, lossGamma: 0.01, fillFraction: 0.5 }
  }, 0.5, 0, 0);
  assert.equal(hyperbolic.invariants.meta.regime, 'Hyperbolic-II');
  assert.equal(hyperbolic.invariants.meta.inHyperbolicWindow, true);
  assert.equal(metallic.invariants.meta.regime, 'Metallic');
  assert.equal(metallic.invariants.meta.inHyperbolicWindow, false);
  assert.equal(dielectric.invariants.meta.regime, 'Dielectric');
});

test('all 7 Signals EM polarization modes evaluate cleanly through calculateElectromagneticField', () => {
  assert.equal(SIGNALS_EM_POLARIZATION_MODES.length, 7);
  for (const mode of SIGNALS_EM_POLARIZATION_MODES) {
    assert.ok(SIGNALS_EM_MODE_METADATA[mode]);
    const wave = {
      wavelength: 2.0,
      amplitude: 1.0,
      phaseMode: 'Standard',
      phaseOffset: 0.3,
      phaseRate: 1.0,
      beamWaist: 3.0,
      polarization: mode,
      emParams: {}
    };
    const field = calculateElectromagneticField(wave, 1.0, 0.2, 0.5, 0.1, true, true);
    assert.ok(Number.isFinite(field.intensity) && field.intensity >= 0, `${mode} intensity should be finite`);
    assert.ok(field.invariants && Number.isFinite(field.invariants.kleinQuadric), `${mode} invariants missing`);
    const lf = computeWaveLongitudinalFraction(wave);
    assert.ok(lf >= 0 && lf < 1, `${mode} longitudinalFraction out of range: ${lf}`);
    if (mode === 'EM-Twistor-Gauss-Ez') {
      assert.ok(lf > 0);
      assert.ok(Math.abs(field.invariants.meta.gaussResidual) < 1e-12);
    }
    if (mode === 'EM-Proca-Longitudinal') {
      assert.equal(SIGNALS_EM_MODE_METADATA[mode].conditional, true);
      assert.ok(lf > 0);
    }
  }
  const direct = applySignalsEmPolarization({
    polarization: 'EM-Riemann-Silberstein-Helical',
    emParams: { dualityAngle: 0 },
    baseElectric: { x: 0, y: 1, z: 0 },
    baseMagnetic: { x: 0, y: 0, z: 1 },
    frame: { direction: { x: 1, y: 0, z: 0 }, transverse: { x: 0, y: 1, z: 0 }, side: { x: 0, y: 0, z: 1 }, longitudinal: 0 },
    waveNumber: Math.PI,
    temporalPhase: 0,
    time: 0,
    circular: true,
    handedness: 1
  });
  assert.ok(Math.abs(direct.invariants.kleinQuadric) < 1e-15);
  assert.equal(direct.invariants.helicityPurity, 1);
});
