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
  assert.ok(DETECTOR_RANKING_MODEL_IDS.length >= 12);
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
  assert.match(mdDirect, /\| Rank \| Model \| Backend \| Relative difference \| RMS difference \|/);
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
