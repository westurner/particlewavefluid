import { lazy, Suspense, useEffect, useState } from 'react';
import { getHomeUrl, getSimulationRoute, getSimulationUrl } from './lib/app-routing.js';
import { ParameterDescriptionsProvider } from './lib/parameterDescriptions.jsx';
import { SignalsSimulatorProvider } from './lib/SignalsBackendControl.jsx';

const WaveInterferenceSim = lazy(() => import('./WaveInterferenceSim.jsx'));
const LongitudinalLaserArraySim = lazy(() => import('./LongitudinalLaserArraySim.jsx'));
const SimpleAttractorSim = lazy(() => import('./SimpleAttractorSim.jsx').then(({ SimpleAttractorSim: component }) => ({ default: component })));
const SqgBlackHoleSim = lazy(() => import('./SqgBlackHoleSim.jsx'));
const DdfBlackHoleSim = lazy(() => import('./DdfBlackHoleSim.jsx'));
const AmplitudeGravitySim = lazy(() => import('./AmplitudeGravitySim.jsx'));
const FtleLabSim = lazy(() => import('./FtleLabSim.jsx'));
const QuantumFluidSim = lazy(() => import('./QuantumFluidSim.jsx'));
const ThermalLoopSim = lazy(() => import('./ThermalLoopSim.jsx'));
const PhaseSignalSim = lazy(() => import('./PhaseSignalSim.jsx'));
const OamSolitonSim = lazy(() => import('./OamSolitonSim.jsx'));
const QuantumCircuitSim = lazy(() => import('./QuantumCircuitSim.jsx'));
const SolitonBusCircuitSim = lazy(() => import('./SolitonBusCircuitSim.jsx'));
const TwistorSpinorTrainer = lazy(() => import('./TwistorSpinorTrainer.jsx'));
const FrcFusionSim = lazy(() => import('./FrcFusionSim.jsx'));
const SubwaySim = lazy(() => import('./SubwaySim.jsx').then(({ SubwaySim: component }) => ({ default: component })));
const RailTieMaterialSim = lazy(() => import('./RailTieMaterialSim.jsx'));
const RailHeatSim = lazy(() => import('./RailHeatSim.jsx'));
const SpaceTieAcceleratorSim = lazy(() => import('./SpaceTieAcceleratorSim.jsx'));
const HalbachLinearMotorSim = lazy(() => import('./HalbachLinearMotorSim.jsx'));

const SIMULATION_MODES = [
  {
    id: 'waveinterferencesim',
    index: '01',
    name: 'waveinterferencesim',
    label: 'Wave interference',
    description: 'Compose one or more animated waves with independent wavelength, amplitude, phase modes, and phase parameters.',
    detail: 'WAVES / PHASE / SUPERPOSITION',
    accent: 'violet'
  },
  {
    id: 'simpleattractorsim',
    index: '02',
    name: 'simpleattractorsim',
    label: 'Attractor particles',
    description: 'A direct React port of the Three.js attractor lab with spinning masses, transform rigs, presets, and playback.',
    detail: 'N-BODY / PRESETS / JOURNAL',
    accent: 'blue'
  },
  {
    id: 'sqgblackholesim',
    index: '03',
    name: 'sqgblackholesim',
    label: 'Black-hole sandbox',
    description: 'Compare compressible and incompressible NS response fields with explicitly hypothetical SQG and DDF sink models.',
    detail: 'NS / SQG / MODEL DELTA',
    accent: 'orange'
  },
  {
    id: 'frcfusionsim',
    index: '04',
    name: 'frcfusionsim',
    label: 'FRC + Argon MHD device',
    description: 'A transparent field-reversed device with independent Argon MHD, piezo-modulated RMF, and longitudinal ion-acoustic experiments.',
    detail: 'DEVICE / HIGH-BETA / MHD',
    accent: 'orange'
  },
  {
    id: 'ddfblackholesim',
    index: '05',
    name: 'ddfblackholesim',
    label: 'Dilatant dark fluid',
    description: 'A bounded hypothesis model adding speed-limited shear thickening to the SQG sink-flow experiment.',
    detail: 'DDF / DILATANCY / MODEL DELTA',
    accent: 'teal'
  },
  {
    id: 'subwaysim2',
    index: '06',
    name: 'subwaysim2',
    label: 'Transit thermodynamics',
    description: 'A GPU airflow chamber where trains, shafts, stairs, and thermal sources shape a living station field.',
    detail: 'FLUID / SPH / INFRASTRUCTURE',
    accent: 'teal'
  },
  {
    id: 'amplitudegravitysim',
    index: '07',
    name: 'amplitudegravitysim',
    label: 'Amplitude geometry gravity',
    description: 'Compare Newtonian motion with spin-2 EFT and positive-Grassmannian geometric correction proxies.',
    detail: 'GR(2,4) / SPIN-2 / N-BODY',
    accent: 'blue'
  },
  {
    id: 'ftlelabsim',
    index: '08',
    name: 'ftlelabsim',
    label: 'FTLE / coherent structures',
    description: 'Integrate trajectories and inspect deformation, volume change, and attracting or repelling transport structures.',
    detail: 'FLOW MAP / C-G TENSOR / LCS',
    accent: 'teal'
  },
  {
    id: 'quantumfluidsim',
    index: '09',
    name: 'quantumfluidsim',
    label: 'Quantum fluid',
    description: 'Evolve a complex Gross-Pitaevskii field beside an Euler-Korteweg hydrodynamic reference.',
    detail: 'GPE / PHASE / QUANTUM PRESSURE',
    accent: 'violet'
  },
  {
    id: 'thermalloopsim',
    index: '10',
    name: 'thermalloopsim',
    label: 'Datacenter thermal loop',
    description: 'Balance heat capacity, pressure drop, pump work, chiller load, economizer hours, and PUE uncertainty.',
    detail: 'ENERGY / HYDRAULICS / PUE',
    accent: 'orange'
  },
  {
    id: 'phasesignalsim',
    index: '11',
    name: 'phasesignalsim',
    label: 'Fracture / phase-slip signals',
    description: 'Demodulate synthetic I/Q data, unwrap phase, detect discontinuities, and compare event timing.',
    detail: 'I/Q / EVENTS / PHASE UNWRAP',
    accent: 'blue'
  },
  {
    id: 'longitudinallasersim',
    index: '12',
    name: 'longitudinallasersim',
    label: 'Longitudinal laser array',
    description: 'Phase 4–8 continuous-wave laser modules to converge a vectorial exposure field and write circuits on a block, wafer, or reel-to-reel web.',
    detail: 'CW ARRAY / HOLOGRAPHY / NANOWRITE',
    accent: 'orange'
  },
  {
    id: 'oamsolitonsim',
    index: '13',
    name: 'oamsolitonsim',
    label: 'OAM soliton operator lab',
    description: 'Combine coherent orbital-angular-momentum solitons with dual-rail quantum operators and inspect mode-resolved output.',
    detail: 'OAM / UNITARIES / PHOTONIC BUS',
    accent: 'teal'
  },
  {
    id: 'railtiesim',
    index: '14',
    name: 'railtiesim',
    label: 'Sustainable rail ties',
    description: 'Explore lignin-vitrimer and alternative sleeper concepts with wheel loading, particle telemetry, and lifecycle assumptions.',
    detail: 'LVH / MECHANICS / CIRCULARITY',
    accent: 'orange'
  },
  {
    id: 'railheatsim',
    index: '15',
    name: 'railheatsim',
    label: 'Rail heat transfer',
    description: 'Compare Fourier diffusion, finite-speed conduction, and a bounded DDF hypothesis with normalized tensor-Gaussian heat splatters.',
    detail: 'FOURIER / CATANNEO / DDF',
    accent: 'teal'
  },
  {
    id: 'spacetieaccelerator',
    index: '16',
    name: 'spacetieaccelerator',
    label: 'Space tie accelerator',
    description: 'Explore a moving double/triple-helical tie formation, energy-bounded coilgun pulses, solar input, and bounded field hypotheses.',
    detail: 'ORBITAL / COILGUN / ENERGY',
    accent: 'blue'
  },
  {
    id: 'halbachlinearmotor',
    index: '17',
    name: 'halbachlinearmotor',
    label: 'Halbach array + linear motor',
    description: 'Compare alternating and Halbach magnet rows against a phase-driven linear synchronous motor coil array.',
    detail: 'FLUX / COIL PHASE / LSM',
    accent: 'orange'
  },
  {
    id: 'quantumcircuitsim',
    index: '18',
    name: 'quantumcircuitsim',
    label: 'Quantum circuit intensity lab',
    description: 'Build one- and two-qubit gate sequences and inspect complex amplitudes, output intensities, and measurement shots.',
    detail: 'QUBITS / GATES / INTENSITY',
    accent: 'teal'
  },
  {
    id: 'twistorspinortrainer',
    index: '19',
    name: 'twistorspinortrainer',
    label: 'Twistor + spinor trainer',
    description: 'Construct one null twistor from a spacetime point and spinor, then inspect its expression, tensor, projective, and 3D forms.',
    detail: 'INCIDENCE / SPINORS / AMPLITUDE GEOMETRY',
    accent: 'orange'
  },
  {
    id: 'solitonbuscircuitsim',
    index: '20',
    name: 'solitonbuscircuitsim',
    label: 'Soliton bus + circuit workbench',
    description: 'Interactive 7-stage Soliton Bus (QNIC, CORDIC, CROW, Semi-Dirac Tautochrone, CO₂-XPM, LHAT+LIF), RTD-NDR MNA, OAM fork holography, and Stratton–Chu with HUD and point tooltips.',
    detail: 'SOLITON BUS / MNA / OAM / OSID',
    accent: 'teal'
  }
];

function LoadingScreen() {
  return <main className="sqg-loader"><section className="sqg-loader-intro"><span className="sqg-loader-kicker">LOADING FIELD</span><h1>Preparing the simulation</h1></section></main>;
}

function SimulationLoader() {
  const basePath = import.meta.env.BASE_URL;
  const [routeHash, setRouteHash] = useState(() => window.location.hash);
  useEffect(() => {
    const syncRouteHash = () => setRouteHash(window.location.hash);
    window.addEventListener('hashchange', syncRouteHash);
    window.addEventListener('popstate', syncRouteHash);
    return () => {
      window.removeEventListener('hashchange', syncRouteHash);
      window.removeEventListener('popstate', syncRouteHash);
    };
  }, []);
  const route = getSimulationRoute(window.location.pathname, SIMULATION_MODES.map(({ id }) => id), basePath, routeHash);
  const selectedSimulation = route.type === 'simulation' ? route.id : null;
  const navigate = (path) => {
    const target = new URL(path, window.location.href);
    target.search = window.location.search;
    window.history.pushState(null, '', target);
    setRouteHash(target.hash);
  };
  const onBack = () => navigate(getHomeUrl(basePath));
  let simulation = null;
  if (selectedSimulation === 'waveinterferencesim') simulation = <WaveInterferenceSim onBack={onBack} />;
  if (selectedSimulation === 'longitudinallasersim') simulation = <LongitudinalLaserArraySim onBack={onBack} />;
  if (selectedSimulation === 'simpleattractorsim') simulation = <SimpleAttractorSim onBack={onBack} />;
  if (selectedSimulation === 'sqgblackholesim') simulation = <SqgBlackHoleSim onBack={onBack} />;
  if (selectedSimulation === 'ddfblackholesim') simulation = <DdfBlackHoleSim onBack={onBack} />;
  if (selectedSimulation === 'frcfusionsim') simulation = <FrcFusionSim onBack={onBack} />;
  if (selectedSimulation === 'subwaysim2') simulation = <SubwaySim onBack={onBack} />;
  if (selectedSimulation === 'amplitudegravitysim') simulation = <AmplitudeGravitySim onBack={onBack} />;
  if (selectedSimulation === 'ftlelabsim') simulation = <FtleLabSim onBack={onBack} />;
  if (selectedSimulation === 'quantumfluidsim') simulation = <QuantumFluidSim onBack={onBack} />;
  if (selectedSimulation === 'thermalloopsim') simulation = <ThermalLoopSim onBack={onBack} />;
  if (selectedSimulation === 'phasesignalsim') simulation = <PhaseSignalSim onBack={onBack} />;
  if (selectedSimulation === 'oamsolitonsim') simulation = <OamSolitonSim onBack={onBack} />;
  if (selectedSimulation === 'railtiesim') simulation = <RailTieMaterialSim onBack={onBack} />;
  if (selectedSimulation === 'railheatsim') simulation = <RailHeatSim onBack={onBack} />;
  if (selectedSimulation === 'spacetieaccelerator') simulation = <SpaceTieAcceleratorSim onBack={onBack} />;
  if (selectedSimulation === 'halbachlinearmotor') simulation = <HalbachLinearMotorSim onBack={onBack} />;
  if (selectedSimulation === 'quantumcircuitsim') simulation = <QuantumCircuitSim onBack={onBack} />;
  if (selectedSimulation === 'solitonbuscircuitsim') simulation = <SolitonBusCircuitSim onBack={onBack} />;
  if (selectedSimulation === 'twistorspinortrainer') simulation = <TwistorSpinorTrainer onBack={onBack} />;
  if (simulation) return <ParameterDescriptionsProvider simulationId={selectedSimulation}><SignalsSimulatorProvider simulatorId={selectedSimulation}><Suspense fallback={<LoadingScreen />}>{simulation}</Suspense></SignalsSimulatorProvider></ParameterDescriptionsProvider>;

  return (
    <main className="sqg-loader">
      <header className="sqg-loader-header">
        <div className="sqg-loader-brand"><span className="sqg-loader-mark">PAS</span><span><b>PARTICLEWAVEFLUID</b><em>Field simulation experiments</em></span></div>
        <span className="sqg-loader-meta">00 / SIM LOADER</span>
      </header>
      <section className="sqg-loader-intro">
        <span className="sqg-loader-kicker">SELECT A SIMULATION</span>
        <h1>particlewavefluid</h1>
        <h2>Simulators for all of the things.</h2>
        <h3>Particle, Wave, Fluid, Superfluid, Plasma, Gravity, Heat, Laser, and Photonic and Electronic Circuit<br />simulation</h3>
      </section>
        <h2><a id="simulators" href="#simulators">Simulators</a></h2>
      <section className="sqg-mode-grid" aria-label="Available simulations">
        {SIMULATION_MODES.map((mode) => (
          <button key={mode.id} type="button" className={`sqg-mode-card ${mode.accent}`} onClick={() => navigate(getSimulationUrl(mode.id, basePath))}>
            <span className="sqg-mode-index">{mode.index} / LOAD FIELD</span>
            <span className="sqg-mode-name">{mode.name}</span>
            <span className="sqg-mode-label">{mode.label}</span>
            <span className="sqg-mode-description">{mode.description}</span>
            <span className="sqg-mode-footer"><span>{mode.detail}</span><strong>Enter <span aria-hidden="true">↗</span></strong></span>
          </button>
        ))}
      </section>
      <section className="sqg-about-text">
        <h1><a href="#about" id="about">About</a></h1>
        <h2>History</h2>
        <p>particlewavefluid started as as quick rewrite of the Three.JS demo example particle sim.<br/>
           Then waveinterferencesim through quantumcircuitsim in JS.<br/>
           Then the soliton simulator in waveinterferencesim in JS was vibe-y and probably wrong due to prompt insufficiency at least;<br/>
           so I started building the signals library in the sustainablefactory project
           with Lean 4, Rust+O3, Python+NumPy, and Python+SymPy.<br/>
           Then signals-simultr to build WASM (WebAssembly) to call into from <strong>particlewavefluid</strong>&nbsp;
           and Tauri with WGPU and also WGSL (WebGL Shader Language).
        </p>
        <h2>Simulator Error</h2>
        <p>All simulators are wrong. In particlewavefluid, the <span>signals</span> models are more likely to have lower error because they are grounded in Lean 4 and Rust to WASM with more of a model engineering workflow. The signals simulators are not yet selected by default, so you have to find the param to change to change the simulator model.</p>
        <h2>Feedback</h2>
        <p><a href="https://github.com/westurner/particlewavefluid/issues">Create a New Issue</a> on the <a href="https://github.com/westurner/particlewavefluid">westurner/particlewavefluid project on GitHub</a></p>

      </section>
      <footer className="sqg-loader-footer"><span>THREE.JS / REACT / WEBGL / WASM / <a href="https://github.com/westurner/sustainablefactory/tree/main/src/signals-simultr">SIMULTR</a></span><span>Choose a field to begin</span></footer>
    </main>
  );
}

export default SimulationLoader;
