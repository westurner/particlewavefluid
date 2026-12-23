/**
 * Analytic two-body Keplerian orbital-element solver (elliptic & hyperbolic):
 *   - State vectors (r, v) -> classical elements (a, e, i, Ω, ω, M)
 *   - Kepler's equation M = E - e sin(E) (Newton-Raphson to < 1e-13)
 *   - Exact single-step propagation dt -> (r(t+dt), v(t+dt)) with zero truncation drift
 */

const TAU = Math.PI * 2;

function dot3(a, b) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function cross3(a, b) {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0]
  ];
}

function norm3(a) {
  return Math.hypot(a[0], a[1], a[2]);
}

function wrapAngleTau(rad) {
  let x = rad % TAU;
  if (x < 0) x += TAU;
  return x;
}

/**
 * Solve elliptic Kepler's equation `M = E - e sin(E)` for `0 <= e < 1`.
 */
export function solveKeplerElliptic(meanAnomalyRad, eccentricity, tolerance = 1e-13, maxIter = 50) {
  const M = wrapAngleTau(meanAnomalyRad);
  const e = Math.min(1 - 1e-12, Math.max(0, eccentricity));
  let E = e < 0.8 ? M + e * Math.sin(M) : Math.PI;
  for (let iter = 0; iter < maxIter; iter += 1) {
    const f = E - e * Math.sin(E) - M;
    const fp = 1 - e * Math.cos(E);
    const delta = f / fp;
    E -= delta;
    if (Math.abs(delta) < tolerance) break;
  }
  return E;
}

/**
 * Solve hyperbolic Kepler's equation `M = e sinh(H) - H` for `e > 1`.
 */
export function solveKeplerHyperbolic(meanAnomalyRad, eccentricity, tolerance = 1e-13, maxIter = 60) {
  const M = meanAnomalyRad;
  const e = Math.max(1 + 1e-12, eccentricity);
  let H = Math.asinh(M / e);
  for (let iter = 0; iter < maxIter; iter += 1) {
    const f = e * Math.sinh(H) - H - M;
    const fp = e * Math.cosh(H) - 1;
    const delta = f / fp;
    H -= delta;
    if (Math.abs(delta) < tolerance) break;
  }
  return H;
}

/**
 * Convert relative Cartesian state `(r, v)` with gravitational parameter `mu = G(M+m)`
 * into classical Keplerian elements.
 */
export function stateToKeplerianElements(r, v, mu) {
  const rMag = Math.max(1e-15, norm3(r));
  const vSq = dot3(v, v);
  const h = cross3(r, v);
  const hMag = norm3(h);
  const n = cross3([0, 0, 1], h);
  const nMag = norm3(n);

  const vCrossH = cross3(v, h);
  const eVec = [
    vCrossH[0] / mu - r[0] / rMag,
    vCrossH[1] / mu - r[1] / rMag,
    vCrossH[2] / mu - r[2] / rMag
  ];
  const e = norm3(eVec);
  const energy = 0.5 * vSq - mu / rMag;
  const a = Math.abs(energy) > 1e-18 ? -mu / (2 * energy) : Infinity;

  const inc = hMag > 1e-18 ? Math.acos(Math.max(-1, Math.min(1, h[2] / hMag))) : 0;

  let raan = 0;
  if (nMag > 1e-14) {
    raan = Math.acos(Math.max(-1, Math.min(1, n[0] / nMag)));
    if (n[1] < 0) raan = TAU - raan;
  }

  let argPeri = 0;
  if (e > 1e-12) {
    if (nMag > 1e-14) {
      argPeri = Math.acos(Math.max(-1, Math.min(1, dot3(n, eVec) / (nMag * e))));
      if (eVec[2] < 0) argPeri = TAU - argPeri;
    } else {
      argPeri = Math.atan2(eVec[1], eVec[0]);
      if (h[2] < 0) argPeri = -argPeri;
      argPeri = wrapAngleTau(argPeri);
    }
  }

  let nu = 0;
  if (e > 1e-12) {
    nu = Math.acos(Math.max(-1, Math.min(1, dot3(eVec, r) / (e * rMag))));
    if (dot3(r, v) < 0) nu = TAU - nu;
  } else if (nMag > 1e-14) {
    nu = Math.acos(Math.max(-1, Math.min(1, dot3(n, r) / (nMag * rMag))));
    if (r[2] < 0) nu = TAU - nu;
  } else {
    nu = Math.atan2(r[1], r[0]);
    if (h[2] < 0) nu = -nu;
    nu = wrapAngleTau(nu);
  }

  let meanAnomaly = nu;
  let meanMotion = 0;
  if (e < 1 && Number.isFinite(a) && a > 0) {
    const E = 2 * Math.atan2(Math.sqrt(1 - e) * Math.sin(nu / 2), Math.sqrt(1 + e) * Math.cos(nu / 2));
    meanAnomaly = wrapAngleTau(E - e * Math.sin(E));
    meanMotion = Math.sqrt(mu / (a * a * a));
  } else if (e > 1 && Number.isFinite(a) && a < 0) {
    const absA = -a;
    const tanHalf = Math.tan(nu / 2);
    const H = 2 * Math.atanh(Math.max(-0.999999999999, Math.min(0.999999999999, Math.sqrt((e - 1) / (e + 1)) * tanHalf)));
    meanAnomaly = e * Math.sinh(H) - H;
    meanMotion = Math.sqrt(mu / (absA * absA * absA));
  }

  return {
    semiMajorAxis: a,
    eccentricity: e,
    inclination: inc,
    raan,
    argPeriapsis: argPeri,
    trueAnomaly: nu,
    meanAnomaly,
    meanMotion,
    specificEnergy: energy,
    angularMomentum: h
  };
}

/**
 * Rotate perifocal vector `(xp, yp, 0)` into inertial Cartesian frame via
 * `R_z(Omega) R_x(i) R_z(omega)`.
 */
function perifocalToInertial(xp, yp, raan, inc, argPeri) {
  const cO = Math.cos(raan);
  const sO = Math.sin(raan);
  const ci = Math.cos(inc);
  const si = Math.sin(inc);
  const cw = Math.cos(argPeri);
  const sw = Math.sin(argPeri);

  const px = cO * cw - sO * sw * ci;
  const py = sO * cw + cO * sw * ci;
  const pz = sw * si;
  const qx = -cO * sw - sO * cw * ci;
  const qy = -sO * sw + cO * cw * ci;
  const qz = cw * si;

  return [
    xp * px + yp * qx,
    xp * py + yp * qy,
    xp * pz + yp * qz
  ];
}

/**
 * Convert classical Keplerian elements back to relative Cartesian `(r, v)`.
 */
export function keplerianElementsToState(elements, mu) {
  const { semiMajorAxis: a, eccentricity: e, inclination: inc, raan, argPeriapsis: argPeri, meanAnomaly: M } = elements;
  if (e < 1 && Number.isFinite(a) && a > 0) {
    const E = solveKeplerElliptic(M, e);
    const cosE = Math.cos(E);
    const sinE = Math.sin(E);
    const sqrtOneMinusESq = Math.sqrt(1 - e * e);
    const rMag = a * (1 - e * cosE);
    const xp = a * (cosE - e);
    const yp = a * sqrtOneMinusESq * sinE;
    const vScale = Math.sqrt(mu * a) / rMag;
    const vxp = -vScale * sinE;
    const vyp = vScale * sqrtOneMinusESq * cosE;
    return {
      position: perifocalToInertial(xp, yp, raan, inc, argPeri),
      velocity: perifocalToInertial(vxp, vyp, raan, inc, argPeri)
    };
  }
  if (e > 1 && Number.isFinite(a) && a < 0) {
    const absA = -a;
    const H = solveKeplerHyperbolic(M, e);
    const coshH = Math.cosh(H);
    const sinhH = Math.sinh(H);
    const sqrtESqMinusOne = Math.sqrt(e * e - 1);
    const rMag = absA * (e * coshH - 1);
    const xp = absA * (e - coshH);
    const yp = absA * sqrtESqMinusOne * sinhH;
    const vScale = Math.sqrt(mu * absA) / rMag;
    const vxp = -vScale * sinhH;
    const vyp = vScale * sqrtESqMinusOne * coshH;
    return {
      position: perifocalToInertial(xp, yp, raan, inc, argPeri),
      velocity: perifocalToInertial(vxp, vyp, raan, inc, argPeri)
    };
  }
  return null;
}

/**
 * Propagate relative two-body state `(r, v)` analytically forward by `dt` under Kepler's law.
 * Falls back to returning the unchanged state only for degenerate parabolic/collinear orbits.
 */
export function propagateKeplerianTwoBody(r, v, mu, dt) {
  if (!Number.isFinite(mu) || mu <= 0 || !Number.isFinite(dt) || dt === 0) {
    return { position: [...r], velocity: [...v] };
  }
  const elements = stateToKeplerianElements(r, v, mu);
  if (!(elements.meanMotion > 0) || !Number.isFinite(elements.meanMotion)) {
    return null;
  }
  const next = keplerianElementsToState(
    { ...elements, meanAnomaly: elements.meanAnomaly + elements.meanMotion * dt },
    mu
  );
  return next;
}
