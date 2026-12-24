import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  DETECTOR_RANKING_MODEL_IDS,
  formatRankingMarkdown,
  rankDetectorModelsSynthetic
} from './detectorModelRanking.js';

const CLI_PATH = fileURLToPath(new URL('../../scripts/rank-detector-models.mjs', import.meta.url));

test('Turner 3, 6, 18a, and 18b achieve exact superposition (E_rel = 0) against pilot-wave', () => {
  const report = rankDetectorModelsSynthetic({ referenceModel: 'pilot-wave', phaseSlip: 0, alphaQg: 0, kappaIr: 0 });
  const byId = Object.fromEntries(report.rankings.map((r) => [r.model, r]));

  assert.equal(byId['pilot-wave'].scorePoints, 0);
  assert.equal(byId['turner-3-superposition'].scorePoints, 0);
  assert.equal(byId['turner-6-plucker-igpe'].scorePoints, 0);
  assert.equal(byId['turner-18a-superposition'].scorePoints, 0);
  assert.ok(byId['turner-18b-superposition'].scorePoints < 1e-11, `18b=${byId['turner-18b-superposition'].scorePoints}`);
  assert.equal(byId['signals-ddf'].scorePoints, 0);
  assert.ok(DETECTOR_RANKING_MODEL_IDS.length >= 13);

  // Non-zero DDF beta=0.6 => fringe visibility V = sqrt(1 - 0.36) = 0.8 on cosine term ONLY
  // (conserves envelope mean intensity per Signals.DDF / Huygens.lean:1616).
  const ddfRel = rankDetectorModelsSynthetic({ referenceModel: 'pilot-wave', ddfBeta: 0.6, grid: 256, halfSpan: 12 });
  const ddfRow = ddfRel.rankings.find((r) => r.model === 'signals-ddf');
  const pwRow = ddfRel.rankings.find((r) => r.model === 'pilot-wave');
  assert.ok(ddfRow.scorePoints > 5 && ddfRow.scorePoints < 20, `expected visibility-only diff (5-20%), got ${ddfRow.scorePoints}`);
  // Envelope-normalized Michelson contrast reflects exact V = sqrt(1 - 0.6^2) = 0.8 while conserving mean intensity
  assert.ok(ddfRow.visibility < pwRow.visibility, `expected DDF visibility < pilot-wave (${ddfRow.visibility} vs ${pwRow.visibility})`);
  assert.ok(Math.abs(ddfRow.visibility - 0.8) < 0.005, `expected V ≈ 0.8, got ${ddfRow.visibility}`);
  assert.ok(Math.abs(ddfRow.meanDeltaPct) < 0.5, `expected widened Win Δ% < 0.5%, got ${ddfRow.meanDeltaPct}`);
  // Exact additive split: Mean Δ% = Env Δ% (true DC/energy drift ≈ 0%) + Win Δ% (truncated-window aliasing)
  assert.ok(Math.abs(ddfRow.envDeltaPct) < 0.05, `expected Env Δ% ≈ 0%, got ${ddfRow.envDeltaPct}`);
  assert.ok(Math.abs(ddfRow.meanDeltaPct - (ddfRow.envDeltaPct + ddfRow.windowAliasPct)) < 1e-12);
  // Signed symmetry: -beta produces identical visibility V = sqrt(1 - beta^2)
  const ddfNeg = rankDetectorModelsSynthetic({ referenceModel: 'pilot-wave', ddfBeta: -0.6, grid: 256, halfSpan: 12 });
  const ddfNegRow = ddfNeg.rankings.find((r) => r.model === 'signals-ddf');
  assert.ok(Math.abs(ddfRow.rmsDifference - ddfNegRow.rmsDifference) < 1e-15);
  // Ultra-wide Fresnel-Kirchhoff detector (H = 50) drives Win Δ% below 0.05%
  const ddfWide = rankDetectorModelsSynthetic({ referenceModel: 'pilot-wave', ddfBeta: 0.6, grid: 1024, halfSpan: 50 });
  const wideRow = ddfWide.rankings.find((r) => r.model === 'signals-ddf');
  assert.ok(Math.abs(wideRow.windowAliasPct) < 0.05, `expected wide Win Δ% < 0.05%, got ${wideRow.windowAliasPct}`);
});

test('non-zero chiral phase slip breaks Turner 6/18a/18b away from E_rel = 0', () => {
  const report = rankDetectorModelsSynthetic({ referenceModel: 'pilot-wave', phaseSlip: Math.PI / 2 });
  const byId = Object.fromEntries(report.rankings.map((r) => [r.model, r]));
  assert.equal(byId['turner-3-superposition'].scorePoints, 0);
  assert.ok(byId['turner-6-plucker-igpe'].scorePoints > 1.0);
  assert.ok(byId['turner-18a-superposition'].scorePoints > 1.0);
  assert.ok(byId['turner-18b-superposition'].scorePoints > 1.0);
});

test('CLI rank-detector-models outputs valid markdown and JSON rankings', () => {
  const md = execFileSync(process.execPath, [CLI_PATH, '--reference', 'pilot-wave'], { encoding: 'utf8' });
  assert.match(md, /Turner 3: Gr_C\(2,4\) Superposition/);
  assert.match(md, /Turner 6: Plücker Q_4 iGPE/);
  assert.match(md, /Turner 18a: Nonlocal Twistor/);
  assert.match(md, /Turner 18b: Custodial DDF/);

  const jsonOut = execFileSync(process.execPath, [CLI_PATH, '--reference', 'pilot-wave', '--json'], { encoding: 'utf8' });
  const parsed = JSON.parse(jsonOut);
  assert.equal(parsed.referenceModel, 'pilot-wave');
  assert.equal(parsed.rankings.length, DETECTOR_RANKING_MODEL_IDS.length);

  const mdDirect = formatRankingMarkdown(parsed);
  assert.match(mdDirect, /\| Rank \| Model \| Backend \| Relative difference \| RMS difference \| Visibility V \| Mean Δ% \| Env Δ% \| Win Δ% \|/);
});

test('OAM double-slit mode preserves E_rel = 0 for Turner 3/6/18a/18b across non-zero Δℓ and shifts fringes', () => {
  for (const oamDeltaL of [-2, -1, 1, 2, 3]) {
    const oamReport = rankDetectorModelsSynthetic({
      referenceModel: 'pilot-wave',
      oamDeltaL,
      oamPhi: Math.PI / 3,
      phaseSlip: 0
    });
    const byId = Object.fromEntries(oamReport.rankings.map((r) => [r.model, r]));
    assert.equal(byId['turner-3-superposition'].scorePoints, 0);
    assert.equal(byId['turner-6-plucker-igpe'].scorePoints, 0);
    assert.equal(byId['turner-18a-superposition'].scorePoints, 0);
    assert.ok(byId['turner-18b-superposition'].scorePoints < 1e-11);
  }
  const jsonOam = execFileSync(
    process.execPath,
    [CLI_PATH, '--reference', 'pilot-wave', '--oam-delta-l', '2', '--oam-phi', '1.0472', '--json'],
    { encoding: 'utf8' }
  );
  const parsedOam = JSON.parse(jsonOam);
  const oamById = Object.fromEntries(parsedOam.rankings.map((r) => [r.model, r]));
  assert.equal(oamById['turner-6-plucker-igpe'].scorePoints, 0);
  assert.ok(oamById['signals-ptc-floquet-k-gap'].rmsDifference > 0);
  // Confirm non-zero OAM shifts the fringe pattern relative to Δℓ = 0
  const baseReport = rankDetectorModelsSynthetic({ referenceModel: 'pilot-wave', oamDeltaL: 0, oamPhi: 0 });
  const baseClassical = baseReport.rankings.find((r) => r.model === 'classical').rmsDifference;
  assert.notEqual(oamById.classical.rmsDifference, baseClassical);
});
