import assert from 'node:assert/strict';
import test from 'node:test';
import { compareModelVectors, rankModelOutputs, rootMeanSquare, scoreWeightedNormalizedMetrics, summarizeModelDifference } from './model-comparison.js';

test('model comparison summarizes signed and absolute residuals', () => {
  assert.equal(rootMeanSquare([3, 4]), Math.sqrt(12.5));
  assert.deepEqual(summarizeModelDifference([1, 2], [2, 0]), {
    sampleCount: 2,
    meanDifference: -0.5,
    meanAbsoluteDifference: 1.5,
    rmsDifference: Math.sqrt(2.5),
    maximumAbsoluteDifference: 2,
    referenceRms: Math.sqrt(2.5),
    candidateRms: Math.sqrt(2),
    scorePoints: 100
  });
});

test('weighted normalized score renormalizes when a metric is unsupported', () => {
  assert.deepEqual(scoreWeightedNormalizedMetrics([
    { value: 10, tolerance: 10, weight: 0.5 },
    { value: 5, tolerance: 10, weight: 0.25 },
    { value: null, tolerance: 1, weight: 0.25 }
  ]), { scorePoints: 83.33333333333333, availableWeight: 0.75 });
});

test('vector model comparison reports per-sample absolute and relative deltas', () => {
  assert.deepEqual(compareModelVectors([[3, 4], [0, 3]], [[0, 0], [1, 3]]), [
    { absoluteDifference: 5, relativeDifference: 1 },
    { absoluteDifference: 1, relativeDifference: 1 / 3 }
  ]);
});

test('model comparison rejects incompatible or non-finite samples', () => {
  assert.throws(() => summarizeModelDifference([1], []), RangeError);
  assert.throws(() => summarizeModelDifference([NaN], [0]), TypeError);
  assert.throws(() => compareModelVectors([[1]], [[1, 2]]), RangeError);
});

test('model ranking sorts every sampled output by normalized residual from a reference', () => {
  const ranking = rankModelOutputs({
    classical: [1, 2, 3],
    'pilot-wave': [1, 2.1, 2.9],
    'wigner-gpu': [3, 4, 5]
  }, 'classical');
  assert.deepEqual(ranking.map(({ rank, model }) => ({ rank, model })), [
    { rank: 1, model: 'classical' },
    { rank: 2, model: 'pilot-wave' },
    { rank: 3, model: 'wigner-gpu' }
  ]);
  assert.equal(ranking[0].scorePoints, 0);
  assert.ok(ranking[1].scorePoints < ranking[2].scorePoints);
  assert.throws(() => rankModelOutputs({ classical: [1] }, 'missing'), RangeError);
});

test('model comparison handles empty samples and unsupported metric sets', () => {
  assert.equal(rootMeanSquare([]), 0);
  assert.equal(rootMeanSquare(null), 0);
  assert.deepEqual(scoreWeightedNormalizedMetrics([
    { value: Number.NaN, tolerance: 1, weight: 1 },
    { value: 1, tolerance: Number.NaN, weight: 1 },
    { value: 1, tolerance: 0, weight: 1 },
    { value: 1, tolerance: 1, weight: Number.NaN },
    { value: 1, tolerance: 1, weight: 0 }
  ]), { scorePoints: 0, availableWeight: 0 });
  assert.deepEqual(summarizeModelDifference([], []), {
    sampleCount: 0,
    meanDifference: 0,
    meanAbsoluteDifference: 0,
    rmsDifference: 0,
    maximumAbsoluteDifference: 0,
    referenceRms: 0,
    candidateRms: 0,
    scorePoints: 0
  });
});

test('model ranking breaks score ties deterministically with the reference first', () => {
  const ranking = rankModelOutputs({ zeta: [1], alpha: [1], reference: [1] }, 'reference');
  assert.deepEqual(ranking.map(({ model }) => model), ['reference', 'alpha', 'zeta']);
});

test('zero reference vectors use the configured floor for relative residuals', () => {
  assert.deepEqual(compareModelVectors([[0, 0]], [[0, 0]]), [{
    absoluteDifference: 0,
    relativeDifference: 0
  }]);
  assert.throws(() => compareModelVectors(null, []), RangeError);
  assert.throws(() => compareModelVectors([], null), RangeError);
});