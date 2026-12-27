import assert from 'node:assert/strict';
import test from 'node:test';
import { getFlowParticleVisibility, getInputParticleVisibility } from './flowParticles.js';

test('flow particles independently respect cabling, flow, and output visibility controls', () => {
  assert.deepEqual(getFlowParticleVisibility({}), {
    gas: true,
    charge: true,
    helium: true,
    neutrons: true
  });
  assert.deepEqual(getFlowParticleVisibility({ showGasFlow: false, showChargeFlow: false }), {
    gas: false,
    charge: false,
    helium: true,
    neutrons: true
  });
  assert.deepEqual(getFlowParticleVisibility({ showOutputManifold: false }), {
    gas: true,
    charge: true,
    helium: false,
    neutrons: false
  });
  assert.deepEqual(getFlowParticleVisibility({ showCabling: false }), {
    gas: false,
    charge: false,
    helium: false,
    neutrons: false
  });
});

test('input particle visibility follows the active input and per-species toggles', () => {
  assert.deepEqual(getInputParticleVisibility({ activeInput: 'DHe_3' }), {
    DT: false,
    DHe_3: true,
    Argon: false
  });
  assert.deepEqual(getInputParticleVisibility({ showInputParticles: false }), {
    DT: false,
    DHe_3: false,
    Argon: false
  });
});
