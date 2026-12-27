/**
 * Reusable pure-JS, zero-dependency Conformal-Symplectic Bateman–Yoshida4
 * (`CS-Yoshida4`) integrator with exact Boris gyroscopic rotation.
 *
 * Parity reference:
 *   - docs/grassmannian-dissipative-symplectic-navier-stokes-gddftem-paper.md
 *   - src/signals/Signals/DissipativeSymplectic.lean
 *   - src/signals/numerical_adapter/src/dissipative_symplectic.rs
 *
 * Order & stability notes:
 *   - Exact 4th-order triple-jump splitting (Yoshida 1990): 3 force evals/step
 *     (25% fewer RHS evaluations than explicit RK4) when acceleration depends
 *     only on position. Velocity-dependent forces require a different method.
 *   - Handles linear damping strictly via forward-only Bateman attenuation
 *     `exp(-gamma * dt) in (0, 1]` so negative sub-step `w0 < -1` never runs
 *     diffusion/damping backwards (Hairer–Lubich–Wanner barrier).
 *   - Handles work-free gyroscopic forces `Omega x v` via exact Rodrigues/Boris
 *     rotation preserving `|v|^2` to machine precision.
 *   - Do NOT apply naive Yoshida4 to parabolic/diffusive PDE terms; use
 *     `Bateman-IF` exponential integrating factors for viscosity/diffusion.
 */

const CBRT_2 = Math.cbrt(2);
export const YOSHIDA4_W1 = 1 / (2 - CBRT_2);
export const YOSHIDA4_W0 = -CBRT_2 / (2 - CBRT_2);
export const YOSHIDA4_C = Object.freeze([
  YOSHIDA4_W1 / 2,
  (YOSHIDA4_W0 + YOSHIDA4_W1) / 2,
  (YOSHIDA4_W0 + YOSHIDA4_W1) / 2,
  YOSHIDA4_W1 / 2
]);
export const YOSHIDA4_D = Object.freeze([YOSHIDA4_W1, YOSHIDA4_W0, YOSHIDA4_W1]);

export const INTEGRATOR_OPTIONS = Object.freeze([
  { value: 'velocity-verlet', label: 'Velocity-Verlet (2nd-order symplectic)' },
  { value: 'cs-yoshida4', label: 'CS-Yoshida4 (3 evals/step; RK4 fallback for velocity-dependent forces)' }
]);

/** Forward-only Bateman exponential attenuation factor `exp(-gamma * dt)`. */
export function batemanAttenuation(gamma, dt) {
  if (!Number.isFinite(gamma) || gamma <= 0 || !Number.isFinite(dt) || dt === 0) return 1;
  return Math.exp(-gamma * dt);
}

/**
 * Exact energy-preserving Boris/Rodrigues rotation for `dv/dt = omega x v`.
 * Preserves `|v|^2` to machine precision for arbitrary `omega` and `dt`.
 */
export function borisRotateVelocity(v, omega, dt) {
  const tx = 0.5 * omega[0] * dt;
  const ty = 0.5 * omega[1] * dt;
  const tz = 0.5 * omega[2] * dt;
  const t2 = tx * tx + ty * ty + tz * tz;
  if (t2 === 0) return [v[0], v[1], v[2]];
  const sx = (2 * tx) / (1 + t2);
  const sy = (2 * ty) / (1 + t2);
  const sz = (2 * tz) / (1 + t2);
  // Solve dv/dt = +omega x v (exact sign: t x v, s x vPrime).
  const vpx = v[0] + (ty * v[2] - tz * v[1]);
  const vpy = v[1] + (tz * v[0] - tx * v[2]);
  const vpz = v[2] + (tx * v[1] - ty * v[0]);
  return [
    v[0] + (sy * vpz - sz * vpy),
    v[1] + (sz * vpx - sx * vpz),
    v[2] + (sx * vpy - sy * vpx)
  ];
}

/**
 * N-body / vector-state `CS-Yoshida4` step for position-dependent acceleration.
 * Uses 3 evaluations of `computeAccel(q, v)` per step (25% fewer than RK4).
 * The kick subflow is exact only when acceleration is independent of velocity.
 *
 * When `gamma > 0`, applies symmetric forward-only Bateman half-steps
 * `exp(-gamma * dt)` outside the conservative Yoshida4 core (so both outer
 * half-steps combine to `exp(-2 * gamma * dt)` for `q'' + 2*gamma*q' + V'(q) = 0`)
 * ensuring the negative sub-step `w0 < -1` never runs linear damping backwards.
 */
export function stepCsYoshida4(state, dt, computeAccel, {
  gamma = 0,
  computeGyroOmega = null
} = {}) {
  const n = state.q.length;
  const q = Float64Array.from(state.q);
  const v = Float64Array.from(state.v);
  const halfDamp = batemanAttenuation(gamma, dt);
  if (halfDamp !== 1) {
    for (let i = 0; i < n; i += 1) v[i] *= halfDamp;
  }

  let forceEvals = 0;
  for (let stage = 0; stage < 3; stage += 1) {
    const c = YOSHIDA4_C[stage] * dt;
    const d = YOSHIDA4_D[stage] * dt;
    for (let i = 0; i < n; i += 1) q[i] += c * v[i];
    const a = computeAccel(q, v);
    forceEvals += 1;
    for (let i = 0; i < n; i += 1) v[i] += d * a[i];
    if (computeGyroOmega && n === 3) {
      const omega = computeGyroOmega(q);
      const rotated = borisRotateVelocity(v, omega, d);
      v[0] = rotated[0];
      v[1] = rotated[1];
      v[2] = rotated[2];
    }
  }

  const cLast = YOSHIDA4_C[3] * dt;
  for (let i = 0; i < n; i += 1) q[i] += cLast * v[i];
  if (halfDamp !== 1) {
    for (let i = 0; i < n; i += 1) v[i] *= halfDamp;
  }
  return { q, v, forceEvals };
}

/**
 * Reusable N-body `CS-Yoshida4` integrator matching `integrateNBodyVelocityVerlet`'s
 * mutation contract (`bodies[i].position`, `bodies[i].velocity`) and return shape.
 */
export function integrateNBodyCsYoshida4(bodies, elapsedYears, computeAccelerations, {
  fixedBodyIndices = new Set(),
  afterDrift = () => {},
  maximumStepYears = 1 / 144,
  linearDamping = 0
} = {}) {
  if (!Number.isFinite(elapsedYears) || elapsedYears === 0 || bodies.length === 0) {
    return { substeps: 0, forceEvals: 0, accelerations: [] };
  }
  const safeMax = Number.isFinite(maximumStepYears) && maximumStepYears > 0 ? maximumStepYears : 1 / 144;
  const stepCount = Math.max(1, Math.ceil(Math.abs(elapsedYears) / safeMax));
  const step = elapsedYears / stepCount;
  const halfDamp = batemanAttenuation(linearDamping, step);
  let forceEvals = 0;
  let lastAccelerations = null;

  for (let stepIndex = 0; stepIndex < stepCount; stepIndex += 1) {
    if (halfDamp !== 1) {
      for (let i = 0; i < bodies.length; i += 1) {
        if (fixedBodyIndices.has(i)) continue;
        for (let axis = 0; axis < 3; axis += 1) bodies[i].velocity[axis] *= halfDamp;
      }
    }

    for (let stage = 0; stage < 3; stage += 1) {
      const c = YOSHIDA4_C[stage] * step;
      const d = YOSHIDA4_D[stage] * step;
      for (let i = 0; i < bodies.length; i += 1) {
        if (fixedBodyIndices.has(i)) continue;
        for (let axis = 0; axis < 3; axis += 1) bodies[i].position[axis] += c * bodies[i].velocity[axis];
      }
      const accelerations = computeAccelerations(bodies);
      forceEvals += 1;
      lastAccelerations = accelerations;
      for (let i = 0; i < bodies.length; i += 1) {
        if (fixedBodyIndices.has(i)) continue;
        for (let axis = 0; axis < 3; axis += 1) bodies[i].velocity[axis] += d * accelerations[i][axis];
      }
    }

    const cLast = YOSHIDA4_C[3] * step;
    for (let i = 0; i < bodies.length; i += 1) {
      if (fixedBodyIndices.has(i)) continue;
      for (let axis = 0; axis < 3; axis += 1) bodies[i].position[axis] += cLast * bodies[i].velocity[axis];
    }
    if (halfDamp !== 1) {
      for (let i = 0; i < bodies.length; i += 1) {
        if (fixedBodyIndices.has(i)) continue;
        for (let axis = 0; axis < 3; axis += 1) bodies[i].velocity[axis] *= halfDamp;
      }
    }
    afterDrift(step * (stepIndex + 1), stepIndex);
  }

  return {
    substeps: stepCount,
    forceEvals,
    accelerations: lastAccelerations ?? computeAccelerations(bodies)
  };
}
