import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  DETECTOR_RANKING_MODEL_IDS,
  OPTICAL_REGIME_SWEEP_PRESETS,
  attachRankingDiagnostics,
  complexGr24CrossingIntensity,
  evaluateDetectorModelSample,
  formatRankingMarkdown,
  rankDetectorModelsSynthetic
} from './detectorModelRanking.js';

const CLI_PATH = fileURLToPath(new URL('../../scripts/rank-detector-models.mjs', import.meta.url));

test('Turner 3, 6, 18a, and 18b achieve exact superposition (E_rel = 0) against pilot-wave', () => {
  const report = rankDetectorModelsSynthetic({ referenceModel: 'pilot-wave', phaseSlip: 0, alphaQg: 0, kappaIr: 0 });
  const byId = Object.fromEntries(report.rankings.map((r) => [r.model, r]));

  assert.equal(byId['pilot-wave'].scorePoints, 0);
  // Non-circular complex Gr_C(2,4) crossing minor matches pilot-wave to float64 rounding (< 1e-12%)
  assert.ok(byId['turner-3-superposition'].scorePoints < 1e-12);
  assert.ok(byId['turner-6-plucker-igpe'].scorePoints < 1e-12);
  assert.ok(byId['turner-18a-superposition'].scorePoints < 1e-12);
  assert.ok(byId['turner-18b-superposition'].scorePoints < 1e-11, `18b=${byId['turner-18b-superposition'].scorePoints}`);
  assert.ok(byId['signals-ddf'].scorePoints < 1e-12);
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
  assert.ok(byId['turner-3-superposition'].scorePoints < 1e-12);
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

  const help = execFileSync(process.execPath, [CLI_PATH, '-h'], { encoding: 'utf8' });
  assert.match(help, /Usage: node scripts\/rank-detector-models\.mjs/);
  const list = execFileSync(process.execPath, [CLI_PATH, '--list'], { encoding: 'utf8' });
  assert.match(list, /fresnel-kirchhoff\t/);
  const markdownSweep = execFileSync(process.execPath, [
    CLI_PATH, '--sweep', '--format', 'markdown', '--candidate', 'turner-3-superposition',
    '--grid', '4', '--half-span', '1', '--wavelength', '0.5',
    '--slit-separation', '2', '--slit-width', '0.35', '--screen-distance', '6',
    '--phase-slip', '0.2', '--alpha-qg', '0.1', '--kappa-ir', '0.2',
    '--custodial-g', '1e-15', '--ddf-beta', '0.2', '--oam-delta-l', '1', '--oam-phi', '0.3'
  ], { encoding: 'utf8' });
  assert.match(markdownSweep, /### /);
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
    assert.ok(byId['turner-3-superposition'].scorePoints < 1e-12);
    assert.ok(byId['turner-6-plucker-igpe'].scorePoints < 1e-12);
    assert.ok(byId['turner-18a-superposition'].scorePoints < 1e-12);
    assert.ok(byId['turner-18b-superposition'].scorePoints < 1e-11);
  }
  const jsonOam = execFileSync(
    process.execPath,
    [CLI_PATH, '--reference', 'pilot-wave', '--oam-delta-l', '2', '--oam-phi', '1.0472', '--json'],
    { encoding: 'utf8' }
  );
  const parsedOam = JSON.parse(jsonOam);
  const oamById = Object.fromEntries(parsedOam.rankings.map((r) => [r.model, r]));
  assert.ok(oamById['turner-6-plucker-igpe'].scorePoints < 1e-12);
  assert.ok(oamById['signals-ptc-floquet-k-gap'].rmsDifference > 0);
  // Confirm non-zero OAM shifts the fringe pattern relative to Δℓ = 0
  const baseReport = rankDetectorModelsSynthetic({ referenceModel: 'pilot-wave', oamDeltaL: 0, oamPhi: 0 });
  const baseClassical = baseReport.rankings.find((r) => r.model === 'classical').rmsDifference;
  assert.notEqual(oamById.classical.rmsDifference, baseClassical);
});

test('non-circular Gr_C(2,4) crossing minor matches Fresnel-Kirchhoff independently and --sweep covers all 6 optical regimes', () => {
  const env = 0.25;
  const alpha = 0.7;
  const gr24 = complexGr24CrossingIntensity({ envelopeValue: env, alpha, visibility: 1.0 });
  const fk = env * (0.5 + 0.5 * Math.cos(2 * alpha));
  assert.ok(Math.abs(gr24 - fk) < 1e-15);

  const sweepJson = execFileSync(process.execPath, [CLI_PATH, '--sweep', '--ddf-beta', '0.6', '--json'], { encoding: 'utf8' });
  const reports = JSON.parse(sweepJson);
  assert.equal(reports.length, OPTICAL_REGIME_SWEEP_PRESETS.length);
  for (const r of reports) {
    assert.equal(r.referenceModel, 'fresnel-kirchhoff');
    assert.ok(r.regime.dOverLambda > 0 && r.regime.fresnelNumber > 0);
    const t3 = r.rankings.find((x) => x.model === 'turner-3-superposition');
    assert.ok(t3.scorePoints < 1e-11, `expected Turner 3 == FK in ${r.preset}, got ${t3.scorePoints}`);
  }
  const chiral = reports.find((r) => r.preset.includes('Chiral slip'));
  assert.ok(chiral.rankings.find((x) => x.model === 'turner-6-plucker-igpe').scorePoints > 1.0);
  assert.ok(chiral.rankings.find((x) => x.model === 'turner-3-superposition').scorePoints < 1e-11);
});

test('detector model sampling falls back to generic shader inputs when optical envelopes are absent', () => {
  const sample = evaluateDetectorModelSample({
    classicalValue: 0.2,
    pilotWaveValue: 0.4,
    wignerValue: 0.1,
    fringeCos: 0.5,
    phaseSlip: Math.PI / 2,
    ddfBeta: 2
  });
  assert.equal(sample['fresnel-kirchhoff'], 0.4);
  assert.equal(sample['rayleigh-sommerfeld-rs1'], 0.4);
  assert.equal(sample['rayleigh-sommerfeld-rs2'], 0.4);
  assert.equal(sample['turner-3-superposition'], 0.4);
  assert.ok(Math.abs(sample['turner-6-plucker-igpe'] - 0.3) < 1e-12);
  assert.ok(Number.isFinite(sample['signals-ddf']));

  const optical = evaluateDetectorModelSample({
    classicalValue: 0.2,
    pilotWaveValue: 0.4,
    wignerValue: 0.1,
    envelopeValue: 0.8,
    rs1EnvelopeValue: 0.6,
    rs2EnvelopeValue: 0.7,
    alpha: 0.3,
    fringeCos: 0.5,
    phaseSlip: 0.2
  });
  assert.ok(Math.abs(optical['rayleigh-sommerfeld-rs1'] - 0.45) < 1e-12);
  assert.ok(Math.abs(optical['rayleigh-sommerfeld-rs2'] - 0.525) < 1e-12);
  assert.ok(Number.isFinite(optical['turner-19b-superposition']));
});

test('ranking diagnostics remain finite for empty, zero-reference, and unilluminated samples', () => {
  const rows = [
    { model: 'reference', rank: 1 },
    { model: 'missing', rank: 2 }
  ];
  const withoutEnvelope = attachRankingDiagnostics(rows, { reference: [], missing: [] }, 'reference');
  assert.ok(withoutEnvelope.every((row) => row.visibility === 0 && row.meanDeltaPct === 0 && row.windowAliasPct === 0));
  const withDarkEnvelope = attachRankingDiagnostics(
    rows,
    { reference: [0, 0], missing: [0, 0] },
    'reference',
    [0, 0],
    [1, -1]
  );
  assert.ok(withDarkEnvelope.every((row) => Number.isFinite(row.envDeltaPct)));
  const missingModels = attachRankingDiagnostics(rows, {}, 'missing-reference');
  assert.ok(missingModels.every((row) => row.visibility === 0 && row.envDeltaPct === 0));

  const fallbackReport = rankDetectorModelsSynthetic({
    referenceModel: 'unsupported-reference',
    candidateModel: 'unsupported-candidate',
    grid: 1,
    halfSpan: 0
  });
  assert.equal(fallbackReport.referenceModel, 'fresnel-kirchhoff');
  assert.equal(fallbackReport.candidateModel, 'turner-18a-superposition');
});

test('markdown formatter handles missing regime metadata, labels, and non-finite visibility', () => {
  const markdown = formatRankingMarkdown({
    referenceModel: 'unknown-reference',
    rankings: [{
      rank: 1,
      model: 'unknown-model',
      scorePoints: 0,
      rmsDifference: 0,
      visibility: Number.NaN,
      meanDeltaPct: Number.NaN,
      envDeltaPct: Number.NaN,
      windowAliasPct: Number.NaN
    }]
  });
  assert.match(markdown, /unknown-reference/);
  assert.match(markdown, /unknown-model/);
  assert.match(markdown, /N\/A/);
});
