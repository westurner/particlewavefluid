import assert from 'node:assert/strict';
import test from 'node:test';
import {
  keplerianElementsToState,
  propagateKeplerianTwoBody,
  solveKeplerElliptic,
  solveKeplerHyperbolic,
  stateToKeplerianElements
} from './keplerianModel.js';

test('elliptic and hyperbolic Kepler solvers converge across their eccentricity regimes', () => {
  const ellipticMeanAnomaly = 5.2;
  const eccentricAnomaly = solveKeplerElliptic(ellipticMeanAnomaly, 0.95);
  assert.ok(Math.abs(eccentricAnomaly - 0.95 * Math.sin(eccentricAnomaly) - ellipticMeanAnomaly) < 1e-12);
  const highEccentricityAnomaly = solveKeplerElliptic(0.7, 0.2);
  assert.ok(Math.abs(highEccentricityAnomaly - 0.2 * Math.sin(highEccentricityAnomaly) - 0.7) < 1e-12);
  const wrappedNegativeAnomaly = solveKeplerElliptic(-0.3, 0.2);
  assert.ok(wrappedNegativeAnomaly >= 0 && wrappedNegativeAnomaly < 2 * Math.PI);

  const hyperbolicMeanAnomaly = 1.4;
  const hyperbolicAnomaly = solveKeplerHyperbolic(hyperbolicMeanAnomaly, 1.7);
  assert.ok(Math.abs(1.7 * Math.sinh(hyperbolicAnomaly) - hyperbolicAnomaly - hyperbolicMeanAnomaly) < 1e-12);
});

test('elliptic and hyperbolic elements round-trip through Cartesian state vectors', () => {
  const elliptic = {
    semiMajorAxis: 2,
    eccentricity: 0.6,
    inclination: 0.8,
    raan: 4.2,
    argPeriapsis: 5.1,
    meanAnomaly: 4.4
  };
  const ellipseState = keplerianElementsToState(elliptic, 1);
  const recoveredEllipse = stateToKeplerianElements(ellipseState.position, ellipseState.velocity, 1);
  assert.ok(Math.abs(recoveredEllipse.semiMajorAxis - elliptic.semiMajorAxis) < 1e-12);
  assert.ok(Math.abs(recoveredEllipse.eccentricity - elliptic.eccentricity) < 1e-12);
  assert.ok(Math.abs(recoveredEllipse.meanAnomaly - elliptic.meanAnomaly) < 1e-12);
  const alternateNode = keplerianElementsToState({ ...elliptic, raan: 1 }, 1);
  assert.ok(Number.isFinite(stateToKeplerianElements(alternateNode.position, alternateNode.velocity, 1).raan));

  const hyperbolic = { ...elliptic, semiMajorAxis: -2, eccentricity: 1.4, meanAnomaly: 0.7 };
  const hyperbolaState = keplerianElementsToState(hyperbolic, 1);
  const recoveredHyperbola = stateToKeplerianElements(hyperbolaState.position, hyperbolaState.velocity, 1);
  assert.ok(Math.abs(recoveredHyperbola.semiMajorAxis - hyperbolic.semiMajorAxis) < 1e-12);
  assert.ok(Math.abs(recoveredHyperbola.eccentricity - hyperbolic.eccentricity) < 1e-12);
  assert.ok(Math.abs(recoveredHyperbola.meanAnomaly - hyperbolic.meanAnomaly) < 1e-12);
  const inboundHyperbola = keplerianElementsToState({ ...hyperbolic, meanAnomaly: -0.7 }, 1);
  assert.ok(Number.isFinite(stateToKeplerianElements(inboundHyperbola.position, inboundHyperbola.velocity, 1).meanAnomaly));
  assert.equal(keplerianElementsToState({ ...elliptic, eccentricity: 1 }, 1), null);
});

test('Keplerian singularities and invalid propagation steps use documented safe outcomes', () => {
  const circularEquatorial = stateToKeplerianElements([1, 0, 0], [0, -1, 0], 1);
  assert.equal(circularEquatorial.eccentricity, 0);
  assert.equal(circularEquatorial.raan, 0);
  assert.ok(Number.isFinite(circularEquatorial.trueAnomaly));

  const circularInclined = stateToKeplerianElements([1, 0, 0], [0, 0.8, 0.6], 1);
  assert.equal(circularInclined.eccentricity, 0);
  assert.ok(circularInclined.inclination > 0);

  const initialPosition = [1, 0, 0];
  const initialVelocity = [0, 1, 0];
  const unchanged = propagateKeplerianTwoBody(initialPosition, initialVelocity, 1, 0);
  assert.deepEqual(unchanged, { position: initialPosition, velocity: initialVelocity });
  assert.deepEqual(propagateKeplerianTwoBody(initialPosition, initialVelocity, 0, 1), unchanged);
  assert.equal(propagateKeplerianTwoBody([2, 0, 0], [1, 0, 0], 1, 1), null);
  assert.deepEqual(propagateKeplerianTwoBody(initialPosition, initialVelocity, Number.NaN, 1), unchanged);
});
