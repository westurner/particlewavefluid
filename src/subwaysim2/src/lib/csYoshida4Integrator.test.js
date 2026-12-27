import assert from 'node:assert/strict';
import test from 'node:test';
import {
  INTEGRATOR_OPTIONS,
  batemanAttenuation,
  YOSHIDA4_C,
  YOSHIDA4_D,
  YOSHIDA4_W0,
  YOSHIDA4_W1,
  borisRotateVelocity,
  integrateNBodyCsYoshida4,
  stepCsYoshida4
} from './csYoshida4Integrator.js';

test('Yoshida4 coefficients satisfy exact 4th-order triple-jump identities', () => {
  assert.equal(INTEGRATOR_OPTIONS.length, 2);
  assert.equal(YOSHIDA4_D.length, 3);
  assert.equal(YOSHIDA4_C.length, 4);
  assert.ok(YOSHIDA4_W0 < -1, 'Hairer–Lubich–Wanner barrier requires w0 < -1');
  assert.ok(Math.abs(YOSHIDA4_W0 + 2 * YOSHIDA4_W1 - 1) < 1e-14);
  assert.ok(Math.abs(YOSHIDA4_W0 ** 3 + 2 * YOSHIDA4_W1 ** 3) < 1e-14);
  assert.ok(Math.abs(YOSHIDA4_C.reduce((a, b) => a + b, 0) - 1) < 1e-14);
  assert.ok(Math.abs(YOSHIDA4_D.reduce((a, b) => a + b, 0) - 1) < 1e-14);
});

test('borisRotateVelocity preserves kinetic energy to machine precision', () => {
  const v0 = [1.3, -2.1, 0.7];
  const e0 = v0[0] ** 2 + v0[1] ** 2 + v0[2] ** 2;
  let v = v0;
  for (let i = 0; i < 200; i += 1) {
    v = borisRotateVelocity(v, [0.4, -0.9, 1.7], 0.15);
  }
  const e1 = v[0] ** 2 + v[1] ** 2 + v[2] ** 2;
  assert.ok(Math.abs(e1 - e0) < 1e-12, `energy drift ${Math.abs(e1 - e0)}`);
  assert.deepEqual(borisRotateVelocity(v0, [0, 0, 0], 0.15), v0);
  // Verify exact rotation sign for dv/dt = +omega x v: (0,0,1) x (1,0,0) = (0,+1,0)
  const vRot = borisRotateVelocity([1, 0, 0], [0, 0, 1], 0.1);
  assert.ok(vRot[1] > 0.09 && vRot[0] < 1.0 && Math.abs(vRot[2]) < 1e-15);
});

test('stepCsYoshida4 achieves 4th-order convergence on a harmonic oscillator', () => {
  const totalT = 1.7;
  const exactQ = Math.cos(totalT);
  const runErr = (steps) => {
    const dt = totalT / steps;
    let state = { q: [1], v: [0] };
    let evals = 0;
    for (let i = 0; i < steps; i += 1) {
      const next = stepCsYoshida4(state, dt, (q) => [-q[0]]);
      evals += next.forceEvals;
      state = { q: next.q, v: next.v };
    }
    return { err: Math.abs(state.q[0] - exactQ), evals };
  };
  const coarse = runErr(10);
  const fine = runErr(20);
  assert.equal(coarse.evals, 30, '3 force evaluations per step (25% fewer than RK4)');
  const ratio = coarse.err / fine.err;
  assert.ok(ratio > 14 && ratio < 18, `expected ~16x (4th-order), got ${ratio.toFixed(2)}x`);
});

test('stepCsYoshida4 stays bounded and accurate under forward-only Bateman damping', () => {
  const gamma = 0.2;
  const omega0 = 2.0;
  const omegaD = Math.sqrt(omega0 ** 2 - gamma ** 2);
  const totalT = 10.0;
  const steps = 400;
  const dt = totalT / steps;
  let state = { q: [1], v: [0] };
  for (let i = 0; i < steps; i += 1) {
    const next = stepCsYoshida4(state, dt, (q) => [-(omega0 ** 2) * q[0]], { gamma });
    state = { q: next.q, v: next.v };
  }
  const exact = Math.exp(-gamma * totalT) * (
    Math.cos(omegaD * totalT) + (gamma / omegaD) * Math.sin(omegaD * totalT)
  );
  assert.ok(Math.abs(state.q[0] - exact) < 1e-4, `damped err ${Math.abs(state.q[0] - exact)}`);
});

test('integrateNBodyCsYoshida4 preserves fixed bodies and uses 3 evals/step', () => {
  const bodies = [
    { mass: 1, position: [0, 0, 0], velocity: [0, 0, 0] },
    { mass: 1e-6, position: [1, 0, 0], velocity: [0, 2 * Math.PI, 0] }
  ];
  const mu = 4 * Math.PI ** 2;
  const res = integrateNBodyCsYoshida4(
    bodies,
    1.0,
    (bs) => {
      const dx = bs[1].position[0] - bs[0].position[0];
      const dy = bs[1].position[1] - bs[0].position[1];
      const dz = bs[1].position[2] - bs[0].position[2];
      const r3 = Math.max(1e-12, (dx * dx + dy * dy + dz * dz) ** 1.5);
      return [
        [0, 0, 0],
        [(-mu * dx) / r3, (-mu * dy) / r3, (-mu * dz) / r3]
      ];
    },
    { fixedBodyIndices: new Set([0]), maximumStepYears: 1 / 40 }
  );
  assert.equal(res.substeps, 40);
  assert.equal(res.forceEvals, 120);
  assert.deepEqual(bodies[0].position, [0, 0, 0]);
  assert.ok(Math.abs(bodies[1].position[0] - 1) < 1e-5, `orbit x err ${Math.abs(bodies[1].position[0] - 1)}`);
});

test('Bateman attenuation leaves invalid or zero damping steps unchanged', () => {
  assert.equal(batemanAttenuation(Number.NaN, 1), 1);
  assert.equal(batemanAttenuation(0, 1), 1);
  assert.equal(batemanAttenuation(1, 0), 1);
  assert.equal(batemanAttenuation(0.5, 2), Math.exp(-1));
});

test('Yoshida4 applies gyro rotation only to three-component states', () => {
  let gyroCalls = 0;
  const vectorState = stepCsYoshida4(
    { q: [0, 0, 0], v: [1, 0, 0] },
    0.1,
    () => [0, 0, 0],
    { computeGyroOmega: () => { gyroCalls += 1; return [0, 0, 1]; } }
  );
  assert.equal(gyroCalls, 3);
  assert.notEqual(vectorState.v[1], 0);

  const scalarState = stepCsYoshida4(
    { q: [0], v: [1] },
    0.1,
    () => [0],
    { computeGyroOmega: () => { throw new Error('gyro callback should not run'); } }
  );
  assert.ok(Number.isFinite(scalarState.q[0]));
});

test('N-body Yoshida4 treats empty, zero-duration, and non-finite steps as no-ops', () => {
  const computeAccelerations = () => { throw new Error('no-op must not evaluate forces'); };
  assert.deepEqual(integrateNBodyCsYoshida4([], 1, computeAccelerations), {
    substeps: 0, forceEvals: 0, accelerations: []
  });
  const bodies = [{ position: [1, 2, 3], velocity: [0, 0, 0] }];
  assert.deepEqual(integrateNBodyCsYoshida4(bodies, 0, computeAccelerations), {
    substeps: 0, forceEvals: 0, accelerations: []
  });
  assert.deepEqual(integrateNBodyCsYoshida4(bodies, Number.NaN, computeAccelerations), {
    substeps: 0, forceEvals: 0, accelerations: []
  });
});

test('N-body Yoshida4 bounds invalid maximum step sizes with its default', () => {
  const bodies = [{ position: [0, 0, 0], velocity: [1, 0, 0] }];
  const result = integrateNBodyCsYoshida4(bodies, 0.001, () => [[0, 0, 0]], {
    maximumStepYears: 0
  });
  assert.equal(result.substeps, 1);
  assert.equal(result.forceEvals, 3);
  assert.deepEqual(result.accelerations, [[0, 0, 0]]);
});

test('N-body Yoshida4 applies Bateman damping on both sides of each step', () => {
  const bodies = [{ position: [0, 0, 0], velocity: [1, 0, 0] }];
  const result = integrateNBodyCsYoshida4(bodies, 0.1, () => [[0, 0, 0]], {
    linearDamping: 0.2,
    maximumStepYears: 0.1
  });
  assert.equal(result.substeps, 1);
  assert.ok(bodies[0].velocity[0] > 0 && bodies[0].velocity[0] < 1);
});
