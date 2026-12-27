import assert from 'node:assert/strict';
import test from 'node:test';
import {
  evalSplat3dCurlVortex,
  evalSplat3dViscousKernel,
  pruneVoxelsMahalanobis,
  splat3dViscousVariance
} from './splat3dPruning.js';

test('3D curl-vortex kernel diffuses via sigma^2(t) = sigma0^2 + 2*nu*t and is divergence-free', () => {
  const sigma0 = 0.8;
  const nu = 0.15;
  const t = 0.5;
  assert.ok(Math.abs(splat3dViscousVariance(sigma0, nu, t) - (0.64 + 0.15)) < 1e-15);

  const [vx, vy, vz] = evalSplat3dCurlVortex(0.4, -0.3, 0.2, sigma0, nu, t);
  assert.equal(vz, 0);
  // Finite-difference check of div(v) = d_x vx + d_y vy = 0
  const h = 1e-5;
  const dvxdx = (
    evalSplat3dCurlVortex(0.4 + h, -0.3, 0.2, sigma0, nu, t)[0]
    - evalSplat3dCurlVortex(0.4 - h, -0.3, 0.2, sigma0, nu, t)[0]
  ) / (2 * h);
  const dvydy = (
    evalSplat3dCurlVortex(0.4, -0.3 + h, 0.2, sigma0, nu, t)[1]
    - evalSplat3dCurlVortex(0.4, -0.3 - h, 0.2, sigma0, nu, t)[1]
  ) / (2 * h);
  assert.ok(Math.abs(dvxdx + dvydy) < 1e-9, `div(v) = ${dvxdx + dvydy}`);
  assert.ok(evalSplat3dViscousKernel(0, 0, 0, sigma0, nu, t) > evalSplat3dViscousKernel(1, 0, 0, sigma0, nu, t));
});

test('Mahalanobis pruning achieves >2x voxel reduction on a 3D cubic domain', () => {
  const xs = [];
  const ys = [];
  const zs = [];
  const n = 11;
  for (let iz = 0; iz < n; iz += 1) {
    for (let iy = 0; iy < n; iy += 1) {
      for (let ix = 0; ix < n; ix += 1) {
        xs.push(-4 + (8 * ix) / (n - 1));
        ys.push(-4 + (8 * iy) / (n - 1));
        zs.push(-4 + (8 * iz) / (n - 1));
      }
    }
  }
  const pruned = pruneVoxelsMahalanobis(xs, ys, zs, [0, 0, 0], 1 / 0.64, 3.0);
  assert.ok(pruned.activeIndices.length > 0);
  assert.ok(pruned.pruningFactor > 2.5, `expected >2.5x pruning, got ${pruned.pruningFactor.toFixed(2)}x`);
});

test('splat diffusion falls back safely for invalid physical inputs', () => {
  assert.equal(splat3dViscousVariance(Number.NaN, Number.NaN, Number.NaN), 1);
});

test('Mahalanobis pruning reports zero active voxels without division by zero', () => {
  assert.deepEqual(pruneVoxelsMahalanobis([], [], [], [0, 0, 0], 1), {
    activeIndices: [],
    totalCount: 0,
    pruningFactor: 0
  });
});
