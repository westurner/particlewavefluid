/**
 * Pure-JS `Bateman-IF` exponential integrating-factor helpers mirroring
 * `Signals.NavierStokes` (`step_bateman_if4_rust`) and `Signals.DissipativeSymplectic`.
 *
 * Eliminates both parabolic CFL blow-up (`nu * k^2 * dt > 2`) and the
 * Hairer–Lubich–Wanner negative-substep diffusion barrier by integrating
 * linear viscous/diffusive decay `exp(-nu * k^2 * dt)` analytically.
 */

export function batemanDecayFactor(nu, kSq, dt) {
  const rate = Math.max(0, Number(nu) || 0) * Math.max(0, Number(kSq) || 0) * Math.max(0, Number(dt) || 0);
  return Math.exp(-rate);
}

/** Exact 2D Taylor–Green decaying vortex velocity amplitude factor `exp(-2 * nu * k^2 * t)`. */
export function taylorGreenDecayFactor(nu, kMode, time) {
  return batemanDecayFactor(nu, 2 * kMode * kMode, time);
}

/**
 * Advance a 1D spectral diffusion mode vector `coeffs` analytically over `steps`
 * steps of size `dt` with zero CFL restriction.
 */
export function stepBatemanIfModes(coeffs, wavenumbers, nu, dt, steps = 1) {
  const out = Float64Array.from(coeffs);
  const totalT = Math.max(0, Number(dt) || 0) * Math.max(0, Math.floor(Number(steps) || 0));
  if (totalT === 0) return out;
  for (let i = 0; i < out.length; i += 1) {
    const k = wavenumbers[i];
    out[i] *= batemanDecayFactor(nu, k * k, totalT);
  }
  return out;
}

/** Exact Stokes causal acoustic attenuation rate `Im(omega) = -0.5 * delta * k^2 <= 0`. */
export function stokesAcousticAttenuationRate(delta, k) {
  return -0.5 * Math.max(0, Number(delta) || 0) * (Number(k) || 0) ** 2;
}

/**
 * Advance a 2D periodic Taylor–Green amplitude via WASM `Bateman-IF4` when loaded,
 * or exact analytic Bateman decay as JS fallback.
 */
export function stepIncompressibleBatemanIf4ViaWasm(wasmModule = null, {
  n = 16,
  u0 = 1.0,
  nu = 0.05,
  kMode = 1.0,
  dt = 0.02,
  steps = 5
} = {}) {
  if (wasmModule && typeof wasmModule.simultr_ns_incompressible_step_bateman_if4_json === 'function') {
    return JSON.parse(wasmModule.simultr_ns_incompressible_step_bateman_if4_json(n, u0, nu, kMode, dt, steps));
  }
  const time = dt * steps;
  const decay = taylorGreenDecayFactor(nu, kMode, time);
  const kineticEnergy = 0.25 * u0 * u0 * decay * decay;
  return {
    backend: 'js-fallback',
    solver: 'Bateman-IF (exact analytic Taylor-Green)',
    time,
    kinetic_energy: kineticEnergy,
    enstrophy: 2 * kMode * kMode * kineticEnergy,
    max_divergence: 0,
    ch1_hydro_energy: kineticEnergy,
    ch2_osmotic_energy: 0,
    taylor_green_l2_err: 0
  };
}
