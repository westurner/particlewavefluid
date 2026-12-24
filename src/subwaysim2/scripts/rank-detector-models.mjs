#!/usr/bin/env node
/**
 * CLI interface for ranking `WaveInterferenceSim` detector models
 * (including Turner Models 3, 6, 18a, 18b and Signals detector baselines).
 *
 * Usage:
 *   node src/subwaysim2/scripts/rank-detector-models.mjs [options]
 *
 * Options:
 *   --reference <id>     Reference model id (default: pilot-wave)
 *   --candidate <id>     Candidate model id (default: turner-18a-superposition)
 *   --format <fmt>       Output format: markdown | json (default: markdown)
 *   --grid <n>           Detector transverse sample count (default: 64)
 *   --half-span <val>    Detector half-span H for [-H, +H] (default: 12)
 *   --phase-slip <rad>   Chiral phase slip for Turner 6/18a/18b (default: 0)
 *   --alpha-qg <val>     Turner 18a/18b UV coupling (default: 0)
 *   --kappa-ir <val>     Turner 18a/18b IR screening (default: 0)
 *   --custodial-g <val>  Turner 18b GW170817 coupling |g|/c0^2 (default: 3e-15)
 *   --ddf-beta <0..0.99> Signals: DDF MovingSheath v/c beta (default: 0)
 *   --oam-delta-l <int>  OAM topological charge difference Δℓ (default: 0)
 *   --oam-phi <rad>      OAM azimuthal angle φ in radians (default: 0)
 *   --list               List all supported model ids
 *   -h, --help           Show this help text
 */

import {
  DETECTOR_RANKING_MODEL_IDS,
  DETECTOR_RANKING_MODEL_LABELS,
  OPTICAL_REGIME_SWEEP_PRESETS,
  formatRankingMarkdown,
  rankDetectorModelsSynthetic
} from '../src/lib/detectorModelRanking.js';

function parseArgs(argv) {
  const opts = {
    referenceModel: 'fresnel-kirchhoff',
    candidateModel: 'turner-18a-superposition',
    format: 'markdown',
    grid: 64,
    halfSpan: 12.0,
    wavelength: 0.5,
    slitSeparation: 2.0,
    slitWidth: 0.35,
    screenDistance: 6.0,
    phaseSlip: 0,
    alphaQg: 0,
    kappaIr: 0,
    custodialG: 3e-15,
    ddfBeta: 0,
    oamDeltaL: 0,
    oamPhi: 0,
    sweep: false,
    list: false,
    help: false
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '-h' || arg === '--help') opts.help = true;
    else if (arg === '--list') opts.list = true;
    else if (arg === '--sweep') opts.sweep = true;
    else if (arg === '--reference') opts.referenceModel = argv[++i];
    else if (arg === '--candidate') opts.candidateModel = argv[++i];
    else if (arg === '--format') opts.format = argv[++i];
    else if (arg === '--json') opts.format = 'json';
    else if (arg === '--grid') opts.grid = Math.max(4, Number(argv[++i]) || 64);
    else if (arg === '--half-span') opts.halfSpan = Math.max(0.5, Number(argv[++i]) || 12.0);
    else if (arg === '--wavelength') opts.wavelength = Math.max(0.01, Number(argv[++i]) || 0.5);
    else if (arg === '--slit-separation') opts.slitSeparation = Math.max(0.1, Number(argv[++i]) || 2.0);
    else if (arg === '--slit-width') opts.slitWidth = Math.max(0.01, Number(argv[++i]) || 0.35);
    else if (arg === '--screen-distance') opts.screenDistance = Math.max(0.1, Number(argv[++i]) || 6.0);
    else if (arg === '--phase-slip') opts.phaseSlip = Number(argv[++i]) || 0;
    else if (arg === '--alpha-qg') opts.alphaQg = Number(argv[++i]) || 0;
    else if (arg === '--kappa-ir') opts.kappaIr = Number(argv[++i]) || 0;
    else if (arg === '--custodial-g') opts.custodialG = Number(argv[++i]) || 0;
    else if (arg === '--ddf-beta') opts.ddfBeta = Number(argv[++i]) || 0;
    else if (arg === '--oam-delta-l') opts.oamDeltaL = Math.trunc(Number(argv[++i]) || 0);
    else if (arg === '--oam-phi') opts.oamPhi = Number(argv[++i]) || 0;
  }
  return opts;
}

const opts = parseArgs(process.argv.slice(2));
if (opts.help) {
  console.log([
    'Usage: node scripts/rank-detector-models.mjs [options]',
    '  --reference <id>         Reference model id (default: fresnel-kirchhoff)',
    '  --candidate <id>         Candidate model id (default: turner-18a-superposition)',
    '  --format <fmt>           markdown | json (default: markdown)',
    '  --json                   Alias for --format json',
    '  --sweep                  Run all 6 optical regime presets (short/mid/long λ, Fresnel, OAM, chiral slip)',
    '  --grid <n>               Sample count (default: 64)',
    '  --half-span <val>        Detector half-span H for [-H, +H] (default: 12)',
    '  --wavelength <val>       Wavelength λ (default: 0.5)',
    '  --slit-separation <val>  Slit separation d (default: 2.0)',
    '  --slit-width <val>       Slit width a (default: 0.35)',
    '  --screen-distance <val>  Screen distance L (default: 6.0)',
    '  --phase-slip <rad>       Chiral phase slip ΔS (default: 0)',
    '  --alpha-qg <val>         Turner UV coupling α_QG (default: 0)',
    '  --kappa-ir <val>         Turner IR screening κ_IR (default: 0)',
    '  --custodial-g <val>      Turner 18b |g|/c0^2 (default: 3e-15)',
    '  --ddf-beta <0..0.99>     Signals: DDF MovingSheath v/c beta (default: 0)',
    '  --oam-delta-l <int>      OAM charge difference Δℓ (default: 0)',
    '  --oam-phi <rad>          OAM azimuthal angle φ rad (default: 0)',
    '  --list                   List model ids',
    '  -h, --help               Show help'
  ].join('\n'));
  process.exit(0);
}
if (opts.list) {
  for (const id of DETECTOR_RANKING_MODEL_IDS) {
    console.log(`${id}\t${DETECTOR_RANKING_MODEL_LABELS[id]}`);
  }
  process.exit(0);
}

const backendSuffix = (modelId) => (
  modelId.startsWith('signals-') || modelId.startsWith('turner-') ? '[JS]' : '[Legacy JS]'
);

if (opts.sweep) {
  const reports = OPTICAL_REGIME_SWEEP_PRESETS.map((preset) => ({
    preset: preset.label,
    ...rankDetectorModelsSynthetic({ ...opts, ...preset })
  }));
  if (opts.format === 'json') {
    console.log(JSON.stringify(reports, null, 2));
  } else {
    for (const r of reports) {
      console.log(`\n### ${r.preset}\n`);
      console.log(formatRankingMarkdown(r, backendSuffix));
    }
  }
} else {
  const report = rankDetectorModelsSynthetic(opts);
  if (opts.format === 'json') {
    console.log(JSON.stringify(report, null, 2));
  } else {
    console.log(formatRankingMarkdown(report, backendSuffix));
  }
}
