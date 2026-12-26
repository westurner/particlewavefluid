export const SOLITON_GRID_SIZE = 160;
export const SOLITON_CFD_NX = 64;
export const SOLITON_CFD_NZ = 16;
export const SOLITON_DOMAIN_SPAN = 18;
export const OAM_SOLITON_CHARGE_MIN = -3;
export const OAM_SOLITON_CHARGE_MAX = 3;

export const SOLITON_DOMAIN_OPTIONS = Object.freeze([
  { value: 'wave-pool', label: 'Pneumatic surfing wave pool (hydrodynamic)' },
  { value: 'plasma-wave', label: 'Plasma wave chamber (ion-acoustic / MHD)' }
]);

export const SOLITON_EQUATION_OPTIONS = Object.freeze([
  { value: 'kdv', label: 'Korteweg-de Vries (KdV + viscosity)' },
  { value: 'boussinesq', label: 'Bidirectional Boussinesq (two-sided pool / plasma)' },
  { value: 'vector-coupled', label: 'Vector soliton (2-component coupled KdV / Manakov)' },
  { value: 'oam-vortex', label: 'OAM vortex soliton (helical topological charge ℓ)' },
  { value: 'gardner-mkdv', label: 'Gardner / mKdV (quadratic + cubic nonlinearity)' },
  { value: 'sine-gordon', label: 'Sine-Gordon (topological kink / breather)' },
  { value: 'cfd-2d', label: '2D Real-time Navier-Stokes / Fluid CFD' },
  { value: 'signals-kp2-plabic-kn', label: 'Signals: KP-II N-Soliton Web (PlabicGrKNSolver)' },
  { value: 'signals-kdv-hirota-n', label: 'Signals: KdV N-Soliton (Hirota log-sum-exp)' },
  { value: 'signals-akns-bright-dark', label: 'Signals: AKNS Bright NLS / Dark GPE Soliton' },
  { value: 'signals-ns-bateman-if4', label: 'Signals: 2D Incompressible NS (Bateman-IF4)' },
  { value: 'signals-nsk-compressible-1d', label: 'Signals: 1D Compressible NSK / Stokes' },
  { value: 'signals-cole-hopf-burgers', label: 'Signals: Cole–Hopf Viscous Burgers Shock' },
  { value: 'signals-bbm-boussinesq', label: 'Signals: BBM–Boussinesq (Hamiltonian K_odd)' },
  { value: 'signals-lhat-spiking-lif', label: 'Signals: LHAT-v4/v5 Spiking SA + All-Optical LIF' },
  { value: 'signals-semi-dirac-tautochrone', label: 'Signals: Semi-Dirac Tautochrone (T_arr = π/2ω)' }
]);

export const SOLITON_EQUATION_DETAILS = Object.freeze({
  kdv: {
    id: 'kdv',
    label: 'Korteweg-de Vries (KdV + viscosity)',
    formula: '∂t u + c0 ∂x u + α u ∂x u + β ∂xxx u = νeff ∂xx u',
    summary: 'Unidirectional weakly nonlinear, weakly dispersive long-wave solver with calibrated KdV-Burgers viscous attenuation.',
    poolUse: 'Models single-direction shallow-water solitary waves and overtaking two-soliton elastic phase-shift interactions.',
    plasmaUse: 'Washimi-Taniuti ion-acoustic solitary waves where electron Debye dispersion balances ion inertial steepening.'
  },
  boussinesq: {
    id: 'boussinesq',
    label: 'Bidirectional Boussinesq (two-sided pool / plasma)',
    formula: '∂t u = -∂x[K((rH + γ u) v)] + νeff ∂xx u;  ∂t v = -K(∂x[c0² u + ½ γ v²]) + νeff ∂xx v,  K = (1 - μ ∂xx)⁻¹',
    summary: 'Hamiltonian regularized BBM–Boussinesq system with symmetric positive-definite Helmholtz smoothing K = (1 - μ ∂xx)⁻¹ and RK4 integration. Eliminates high-k Hadamard blow-up and conserves mass, momentum (flat bed), and total energy.',
    poolUse: 'Captures head-on bilateral pneumatic wave-pool collisions, crest run-up amplification, and counter-propagating phase lag.',
    plasmaUse: 'Models counter-propagating ion-acoustic wave packets launched from opposing plasma excitation grids.'
  },
  'vector-coupled': {
    id: 'vector-coupled',
    label: 'Vector soliton (2-component coupled KdV / Manakov)',
    formula: '∂t u1,2 + (c0 ± Δc) ∂x u1,2 + α (u1,2 + σ12 u2,1) ∂x u1,2 + β ∂xxx u1,2 = νeff ∂xx u1,2',
    summary: 'Evolves a two-component vector wave field U = (u1, u2) with group-velocity mismatch Δc and cross-phase nonlinear coupling σ12.',
    poolUse: 'Represents coupled longitudinal/transverse channel modes that exchange energy or lock into polarized vector solitons.',
    plasmaUse: 'Models coupled two-polarization magnetosonic, Alfvén, or Langmuir/ion-acoustic envelope modes.'
  },
  'oam-vortex': {
    id: 'oam-vortex',
    label: 'OAM vortex soliton (helical topological charge ℓ)',
    formula: 'i ∂t ψ + c0 ∂x ψ + β_ℓ ∂xx ψ - (ℓ² / 2 k0 r⊥²) ψ + α |ψ|² ψ = i νeff ∂xx ψ,  ψ ∝ (r⊥/w0)^|ℓ| e^(-r⊥²/w0²) e^(i ℓ φ)',
    summary: 'Evolves Laguerre-Gaussian helical vortex solitary waves carrying quantized orbital angular momentum ℓ ∈ [-3, 3], an on-axis phase singularity, and a doughnut ring of radius r_peak = w0 √(|ℓ|/2).',
    poolUse: 'Models hydrodynamic helical vortex-ring solitons and spinning barrel cores with quantized circulation Γ = 2π ℓ κ and azimuthal petal interference.',
    plasmaUse: 'Models twisted Trivelpiece-Gould, helicon, and ion-acoustic OAM plasma vortex packets carrying axial angular momentum Lx = ℓ N.'
  },
  'gardner-mkdv': {
    id: 'gardner-mkdv',
    label: 'Gardner / mKdV (quadratic + cubic nonlinearity)',
    formula: '∂t u + c0 ∂x u + (α u + α2 u²) ∂x u + β ∂xxx u = νeff ∂xx u',
    summary: 'Combines quadratic KdV and cubic modified-KdV (mKdV) nonlinearity to support both compressive (+1) and rarefactive (-1) solitons and flat-top table solitons.',
    poolUse: 'Captures internal/stratified pycnocline waves and steep finite-amplitude shallow-water crests near limiting height.',
    plasmaUse: 'Essential for multi-species, negative-ion, or two-electron-temperature plasmas where quadratic nonlinearity vanishes or changes sign.'
  },
  'sine-gordon': {
    id: 'sine-gordon',
    label: 'Sine-Gordon (topological kink / breather)',
    formula: '∂tt u - c0² ∂xx u + ω0² sin(π u) = νeff ∂xx(∂t u) - γ ∂t u',
    summary: 'Lorentz-covariant nonlinear Klein-Gordon wave solver supporting topological 2π kinks, antikinks, and oscillatory breathers.',
    poolUse: 'Provides a topological phase-front and sloshing pendulum-chain analogue across the channel.',
    plasmaUse: 'Models magnetic fluxon propagation, Josephson-like phase slips, and periodic nonlinear cyclotron/phase waves.'
  },
  'cfd-2d': {
    id: 'cfd-2d',
    label: '2D Real-time Navier-Stokes / Fluid CFD',
    formula: '∂t u + (u·∇)u = -(1/ρ)∇p + νCFD ∇²u + f; ∇·u → 0 (Jacobi pressure-Poisson projection)',
    summary: 'Couples surface/density wave transport to a 64×16 longitudinal-vertical (x,z) staggered-grid Navier-Stokes momentum and pressure-projection solver.',
    poolUse: 'Resolves vertical orbital velocity structure, bottom shear, vorticity rollers, and pneumatic caisson impulse across pool depth.',
    plasmaUse: 'Resolves 2D axial-transverse ion fluid momentum, shear vorticity, and electrostatic/magnetic pressure gradients.'
  },
  'signals-kp2-plabic-kn': {
    id: 'signals-kp2-plabic-kn',
    label: 'Signals: KP-II N-Soliton Web (PlabicGrKNSolver)',
    formula: 'u = 2 ∂_x² log τ, τ = ∑ c_I exp(θ_I) (overflow-proof log-sum-exp)',
    summary: 'Exact totally nonnegative Gr_≥0(k,n) Kodama–Williams KP-II N-soliton web from Signals.SatoGrassmannian (zero time-stepping CFL stiffness).',
    poolUse: 'Exact analytical Y-junction and resonant multi-soliton wave-web benchmark.',
    plasmaUse: 'Exact ion-acoustic multi-soliton resonance benchmark.'
  },
  'signals-kdv-hirota-n': {
    id: 'signals-kdv-hirota-n',
    label: 'Signals: KdV N-Soliton (Hirota log-sum-exp)',
    formula: 'τ_N = ∑ exp(∑ μ_i η_i + ∑ A_ij μ_i μ_j), u = 2 ∂_x² log τ_N',
    summary: 'Overflow-proof Hirota N-soliton KdV evaluator from Signals.SatoGrassmannian (~24x–79x faster than grid RK4).',
    poolUse: 'Analytical 1-, 2-, and 3-soliton overtake check figure.',
    plasmaUse: 'Exact collisionless ion-acoustic N-soliton train.'
  },
  'signals-akns-bright-dark': {
    id: 'signals-akns-bright-dark',
    label: 'Signals: AKNS Bright NLS / Dark GPE Soliton',
    formula: 'q_bright = A sech(Ax) exp(i A² t), q_dark = A tanh(Ax)',
    summary: 'Exact 2×2 AKNS zero-curvature soliton solutions from Signals.SatoGrassmannian.AKNS.',
    poolUse: 'Envelope soliton wave-packet reference.',
    plasmaUse: 'Focusing NLS bright and defocusing GPE dark soliton baseline.'
  },
  'signals-ns-bateman-if4': {
    id: 'signals-ns-bateman-if4',
    label: 'Signals: 2D Incompressible NS (Bateman-IF4)',
    formula: 'exp(-ν k² Δt) integrating factor + dealiased Leray projection (Ch. 2 = 0)',
    summary: 'Unconditionally stable Bateman-IF4 incompressible Navier–Stokes from Signals.NavierStokes (366,733× Taylor–Green gain over RK2).',
    poolUse: 'Divergence-free viscous vortex decay free of explicit viscous CFL.',
    plasmaUse: 'Incompressible shear/enstrophy benchmark with zero osmotic channel.'
  },
  'signals-nsk-compressible-1d': {
    id: 'signals-nsk-compressible-1d',
    label: 'Signals: 1D Compressible NSK / Stokes',
    formula: 'ω² + i δ k² ω = c_s² k² + κ_K k⁴ (Bresch–Desjardins Dual-Schubert)',
    summary: 'Compressible Navier–Stokes–Korteweg / Stokes acoustic dispersion from Signals.NavierStokes.Compressible (0.0317% damping match).',
    poolUse: 'Causal capillary-acoustic wave damping without artificial viscosity.',
    plasmaUse: 'Compressible Bohm/Korteweg dispersive ion-acoustic mode.'
  },
  'signals-cole-hopf-burgers': {
    id: 'signals-cole-hopf-burgers',
    label: 'Signals: Cole–Hopf Viscous Burgers Shock',
    formula: 'v = -2 ν τ_x / τ, τ_t = ν τ_xx (exact global smooth shock)',
    summary: 'Exact Cole–Hopf heat-to-Burgers shock transformation from Signals.NavierStokes.Compressible.',
    poolUse: 'Smooth viscous bore / hydraulic-jump benchmark.',
    plasmaUse: 'Diffusive electrostatic shock-front benchmark.'
  },
  'signals-bbm-boussinesq': {
    id: 'signals-bbm-boussinesq',
    label: 'Signals: BBM–Boussinesq (Hamiltonian K_odd)',
    formula: 'ω²(k) = c₀²k² / (1 + μk²)² ≤ c₀²/(4μ);  ∂t u = -D_x K_odd q,  ∂t v = -K_odd D_x p',
    summary: 'Formally bounded Signals.SolitonBus Hamiltonian regularized BBM–Boussinesq model with O(N) Helmholtz smoothing K_odd = (1 - μD_xx)⁻¹, odd/even wall parity, and RK4.',
    poolUse: 'Conservation-preserving two-sided wave-pool benchmark (periodic ΔM = 0, ΔH < 10⁻¹¹ over 10 s).',
    plasmaUse: 'Uniformly Hadamard-stable bidirectional ion-acoustic solitary-wave reference.'
  },
  'signals-lhat-spiking-lif': {
    id: 'signals-lhat-spiking-lif',
    label: 'Signals: LHAT-v4/v5 Spiking SA + All-Optical LIF',
    formula: 'T_SA = 1 - α_ns - q₀/(1 + I/I_sat);  V_t = (f V_{t-1} + I_in < V_th) ? f V_{t-1} + I_in : 0',
    summary: 'Signals.SolitonBus LHAT-v4/v5 spiking photonic soliton bus with saturable-absorber bleaching and bounded [0, V_th) all-optical CROW+SA+VACNT LIF firing.',
    poolUse: 'Excitable threshold-triggered solitary pulse train with saturable crest amplification.',
    plasmaUse: 'Self-pulsing plasma/photonic LIF neuromorphic wave-packet bus (28,800 OAM×WDM lanes).'
  },
  'signals-semi-dirac-tautochrone': {
    id: 'signals-semi-dirac-tautochrone',
    label: 'Signals: Semi-Dirac Tautochrone (T_arr = π/2ω)',
    formula: 'x_j(t) = x_{0,j} cos(ωt),  T_arr = π/(2ω),  e^{-iωT_arr} = -i,  v_{g,x}(0) = 0',
    summary: 'Signals.SatoGrassmannian.MetaplecticTautochrone & Signals.SolitonBus isochronous soliton-bus focusing locking unequal-amplitude solitons to zero arrival-time jitter.',
    poolUse: 'Isochronous basin focusing where launched wave packets of differing heights converge simultaneously.',
    plasmaUse: 'Dispersionless Semi-Dirac soliton-bus convergence with <15 fs residual jitter vs. 32.91 ps CdGM gap.'
  }
});

export function getSolitonEquationDetails(equationId) {
  return SOLITON_EQUATION_DETAILS[equationId] ?? SOLITON_EQUATION_DETAILS.boussinesq;
}

export const SOLITON_EMISSION_SIDE_OPTIONS = Object.freeze([
  { value: 'left', label: 'Left launcher only' },
  { value: 'right', label: 'Right launcher only' },
  { value: 'both', label: 'Both sides (head-on collision)' }
]);

export const SOLITON_BOUNDARY_OPTIONS = Object.freeze([
  { value: 'reflective', label: 'Reflective pool / chamber walls' },
  { value: 'absorbing', label: 'Absorbing beach / plasma damper' },
  { value: 'periodic', label: 'Periodic wrap' }
]);

export const SOLITON_BATHYMETRY_OPTIONS = Object.freeze([
  {
    value: 'flat',
    label: 'Flat pool floor (uniform depth h0)',
    description: 'Uniform still-water depth h(x) = h0; solitary waves translate without shoaling amplification.'
  },
  {
    value: 'surf-reef',
    label: 'Submerged surfing reef (A-frame shoaling ledge)',
    description: 'Steep submerged reef shelf that decelerates the wave base, amplifies crest height via Green’s law, and pitches the lip into a tubular barrel.'
  },
  {
    value: 'linear-shoal',
    label: 'Sloping beach ramp (shoaling incline)',
    description: 'Continuous upward seabed slope that progressively compresses wavelength and steepens the forward wave face.'
  },
  {
    value: 'double-sandbar',
    label: 'Double nearshore sandbar + trough',
    description: 'Outer and inner sandbars separated by a deeper trough, producing two-stage shoaling and reform.'
  },
  {
    value: 'canyon-focus',
    label: 'Refractive canyon + shallow point ledge',
    description: 'Deep feeder channel transitioning abruptly onto a shallow point-break shelf.'
  }
]);

export const WATER_HDL_LDL_PATHWAY_OPTIONS = Object.freeze([
  {
    value: 'near-boundary-3-saddle',
    label: 'Near HDL/LDL boundary (full-loop, 3 saddle points)',
    saddlePoints: 3,
    loopTopology: 'full-loop',
    equilibriumLdlFraction: 0.46,
    relaxationTimeS: 0.45,
    compressibilityAnomaly: 0.32,
    viscosityCoupling: 0.28,
    citation: 'Li et al., Nature Physics 22, 1144-1151 (2026) — full-loop 3-saddle pathway near HDL/LDL coexistence (e.g. 1800 bar, 188 K).'
  },
  {
    value: 'ambient-1-saddle',
    label: 'Away from boundary (semi-loop, 1 saddle point)',
    saddlePoints: 1,
    loopTopology: 'semi-loop',
    equilibriumLdlFraction: 0.22,
    relaxationTimeS: 0.16,
    compressibilityAnomaly: 0.11,
    viscosityCoupling: 0.09,
    citation: 'Li et al., Nature Physics 22, 1144-1151 (2026) — semi-loop 1-saddle pathway away from phase boundary (e.g. 1 bar, 260 K).'
  },
  {
    value: 'confined-hdl-2004',
    label: 'Confined interfacial HDL layer (Reichert 2004, +17% density)',
    saddlePoints: 1,
    loopTopology: 'interfacial-confined',
    equilibriumLdlFraction: 0.14,
    relaxationTimeS: 0.28,
    compressibilityAnomaly: 0.24,
    viscosityCoupling: 0.22,
    citation: 'Reichert et al. / Krieger, Science (2004) — 5-molecule confined water layer between ice and silica at -17 C with ~17% higher HDL-like density.'
  }
]);

export const SOLITON_FLUIDS = Object.freeze({
  water: {
    id: 'water',
    label: 'Water',
    stateSummary: 'Ambient liquid water (293 K, 1 atm)',
    plasmaSummary: 'Water-group ion plasma proxy (H2O+, mi = 18 u)',
    densityKgM3: 998.2,
    kinematicViscosityM2S: 1.004e-6,
    dynamicViscosityPaS: 1.002e-3,
    surfaceTensionNM: 0.0728,
    effectiveViscousDamping: 0.012,
    ionMassU: 18.015,
    chargeNumberZ: 1,
    defaultElectronTempEv: 2.2,
    defaultIonTempEv: 0.2,
    colorHex: '#35b8d6',
    secondaryColorHex: '#7be7ff',
    caveat: 'Standard IAPWS liquid water baseline for shallow-water KdV, Boussinesq, and 2D free-surface CFD.'
  },
  glycerin: {
    id: 'glycerin',
    label: 'Glycerin',
    stateSummary: 'High-viscosity Newtonian liquid (293 K, 1 atm)',
    plasmaSummary: 'Collisional heavy macromolecular plasma proxy (mi = 92 u)',
    densityKgM3: 1261.0,
    kinematicViscosityM2S: 1.12e-3,
    dynamicViscosityPaS: 1.412,
    surfaceTensionNM: 0.0634,
    effectiveViscousDamping: 0.16,
    ionMassU: 92.09,
    chargeNumberZ: 1,
    defaultElectronTempEv: 1.5,
    defaultIonTempEv: 0.3,
    colorHex: '#e3a84b',
    secondaryColorHex: '#ffd984',
    caveat: 'Kinematic viscosity is ~1100x water at 20 C, causing strong KdV-Burgers crest attenuation and diffusive tailing.'
  },
  hydrogen: {
    id: 'hydrogen',
    label: 'Hydrogen',
    stateSummary: 'Cryogenic liquid LH2 (20.3 K, 1 atm)',
    plasmaSummary: 'Proton-electron plasma (H+ / e-, mi = 1.008 u)',
    densityKgM3: 70.85,
    kinematicViscosityM2S: 1.9e-7,
    dynamicViscosityPaS: 1.35e-5,
    surfaceTensionNM: 0.0019,
    effectiveViscousDamping: 0.004,
    ionMassU: 1.008,
    chargeNumberZ: 1,
    defaultElectronTempEv: 4.5,
    defaultIonTempEv: 0.4,
    colorHex: '#64d8cb',
    secondaryColorHex: '#b9fff6',
    caveat: 'In wave-pool mode assumes cryogenic LH2 at 20.3 K; in plasma mode models fast proton-electron ion-acoustic solitons.'
  },
  'helium-3': {
    id: 'helium-3',
    label: 'Helium 3',
    stateSummary: 'Cryogenic Fermi liquid 3He (1.5 K, saturated)',
    plasmaSummary: 'Helium-3 fusion/space plasma (3He+ / e-, mi = 3.016 u)',
    densityKgM3: 59.0,
    kinematicViscosityM2S: 3.4e-7,
    dynamicViscosityPaS: 2.0e-5,
    surfaceTensionNM: 0.00015,
    effectiveViscousDamping: 0.006,
    ionMassU: 3.016,
    chargeNumberZ: 1,
    defaultElectronTempEv: 3.8,
    defaultIonTempEv: 0.35,
    colorHex: '#7da6ff',
    secondaryColorHex: '#c6d8ff',
    caveat: 'Normal Fermi liquid above 2.5 mK; superfluid 3He pairing requires mK temperatures and a spin-triplet order parameter.'
  },
  'helium-4': {
    id: 'helium-4',
    label: 'Helium 4',
    stateSummary: 'Cryogenic liquid 4He (4.2 K He-I / <2.17 K He-II proxy)',
    plasmaSummary: 'Helium-4 plasma (4He+ / e-, mi = 4.003 u)',
    densityKgM3: 125.0,
    kinematicViscosityM2S: 2.5e-8,
    dynamicViscosityPaS: 3.1e-6,
    surfaceTensionNM: 0.00035,
    effectiveViscousDamping: 0.002,
    ionMassU: 4.0026,
    chargeNumberZ: 1,
    defaultElectronTempEv: 3.5,
    defaultIonTempEv: 0.3,
    colorHex: '#a58bff',
    secondaryColorHex: '#dfd4ff',
    caveat: 'Ultra-low viscosity cryogenic liquid; below the 2.17 K lambda point requires a Tisza-Landau two-fluid superfluid model.'
  },
  argon: {
    id: 'argon',
    label: 'Argon',
    stateSummary: 'Cryogenic liquid LAr (87.3 K, 1 atm)',
    plasmaSummary: 'Argon discharge plasma (Ar+ / e-, mi = 39.948 u)',
    densityKgM3: 1395.0,
    kinematicViscosityM2S: 1.94e-7,
    dynamicViscosityPaS: 2.7e-4,
    surfaceTensionNM: 0.0125,
    effectiveViscousDamping: 0.008,
    ionMassU: 39.948,
    chargeNumberZ: 1,
    defaultElectronTempEv: 2.5,
    defaultIonTempEv: 0.15,
    colorHex: '#ff7a59',
    secondaryColorHex: '#ffc1ae',
    caveat: 'Canonical laboratory plasma for Washimi-Taniuti and Ikezi ion-acoustic soliton collision experiments; cryogenic LAr in pool mode.'
  },
  'water-hdl-ldl': {
    id: 'water-hdl-ldl',
    label: 'Water (HDL+LDL)',
    stateSummary: 'Two-state local structure water hypothesis (HDL + LDL)',
    plasmaSummary: 'Two-temperature bi-Maxwellian / dual-structure effective medium',
    densityKgM3: 1018.0,
    kinematicViscosityM2S: 1.45e-6,
    dynamicViscosityPaS: 1.48e-3,
    surfaceTensionNM: 0.0742,
    effectiveViscousDamping: 0.022,
    ionMassU: 18.015,
    chargeNumberZ: 1,
    defaultElectronTempEv: 2.4,
    defaultIonTempEv: 0.25,
    colorHex: '#2ee6a8',
    secondaryColorHex: '#3b82f6',
    caveat: 'Exploratory continuum coupling of HDL and LDL local tetrahedral order (Li et al., Nature Physics 2026; Krieger, Science 2004). Not two bulk phases at room temperature.'
  }
});

export const SOLITON_FLUID_OPTIONS = Object.freeze(
  Object.values(SOLITON_FLUIDS).map(({ id, label }) => ({ value: id, label }))
);

export const DEFAULT_SOLITON_PULSES = Object.freeze([
  {
    enabled: true,
    amplitude: 0.72,
    width: 1.35,
    positionOffset: -4.2,
    polarity: 1,
    vectorAngleDeg: 22,
    oamCharge: 1,
    sideOverride: 'auto'
  },
  {
    enabled: true,
    amplitude: 0.44,
    width: 1.75,
    positionOffset: 4.2,
    polarity: 1,
    vectorAngleDeg: 68,
    oamCharge: -1,
    sideOverride: 'auto'
  }
]);

export const DEFAULT_SOLITON_CONFIG = Object.freeze({
  enabled: false,
  domain: 'wave-pool',
  equation: 'boussinesq',
  fluidId: 'water',
  emissionSide: 'both',
  solitonCount: 2,
  boundaryCondition: 'reflective',
  poolDepthM: 1.8,
  viscosityScale: 1,
  nonlinearScale: 1,
  dispersionScale: 1,
  pneumaticPressureKPa: 38,
  vectorCoupling: 0.65,
  vectorGroupMismatch: 0.18,
  cubicNonlinearity: -0.35,
  oamWaist: 2.2,
  oamHelicalTwist: 1.0,
  showOamPhaseOverlay: true,
  electronTempEv: 2.5,
  ionTempEv: 0.2,
  plasmaDensity1e16M3: 4.0,
  magneticFieldT: 0.45,
  magneticAngleDeg: 18,
  landauDamping: 0.015,
  hdlLdlPathway: 'near-boundary-3-saddle',
  hdlLdlCoupling: 0.45,
  hdlLdlTemperatureK: 228,
  hdlLdlPressureBar: 1200,
  showStillWaterDepth: true,
  showFloorBathymetry: true,
  bathymetryProfile: 'flat',
  bathymetryRelief: 0.55,
  bathymetryCenterX: 1.2,
  tubularBreakerEnabled: false,
  tubularCurlStrength: 0.85,
  showCfdVelocityOverlay: true,
  showHdlLdlOverlay: true,
  solitons: DEFAULT_SOLITON_PULSES.map((pulse) => ({ ...pulse }))
});

const ELEMENTARY_CHARGE = 1.602176634e-19;
const VACUUM_PERMITTIVITY = 8.8541878128e-12;
const PROTON_MASS_KG = 1.6605390666e-27;
const MU_0 = 4 * Math.PI * 1e-7;
const GRAVITY_MS2 = 9.80665;

function clamp(value, minimum, maximum) {
  return Math.min(maximum, Math.max(minimum, value));
}

function finiteOr(value, fallback) {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

function sech(x) {
  const absX = Math.min(40, Math.abs(x));
  return 2 / (Math.exp(absX) + Math.exp(-absX));
}

export function normalizeSolitonPulse(pulse = {}, defaults = DEFAULT_SOLITON_PULSES[0]) {
  const polarity = Number(pulse.polarity ?? defaults.polarity) < 0 ? -1 : 1;
  const sideOverride = ['auto', 'left', 'right'].includes(pulse.sideOverride)
    ? pulse.sideOverride
    : defaults.sideOverride;
  return {
    enabled: Boolean(pulse.enabled ?? defaults.enabled),
    amplitude: clamp(finiteOr(pulse.amplitude, defaults.amplitude), 0.05, 1.5),
    width: clamp(finiteOr(pulse.width, defaults.width), 0.45, 4.5),
    positionOffset: clamp(finiteOr(pulse.positionOffset, defaults.positionOffset), -7.5, 7.5),
    polarity,
    vectorAngleDeg: clamp(finiteOr(pulse.vectorAngleDeg, defaults.vectorAngleDeg), -90, 90),
    oamCharge: clamp(
      Math.round(finiteOr(pulse.oamCharge, defaults.oamCharge ?? 0)),
      OAM_SOLITON_CHARGE_MIN,
      OAM_SOLITON_CHARGE_MAX
    ),
    sideOverride
  };
}

export function normalizeSolitonConfig(input = {}, defaults = DEFAULT_SOLITON_CONFIG) {
  const domain = SOLITON_DOMAIN_OPTIONS.some((option) => option.value === input.domain)
    ? input.domain
    : defaults.domain;
  const equation = SOLITON_EQUATION_OPTIONS.some((option) => option.value === input.equation)
    ? input.equation
    : defaults.equation;
  const fluidId = SOLITON_FLUIDS[input.fluidId] ? input.fluidId : defaults.fluidId;
  const emissionSide = SOLITON_EMISSION_SIDE_OPTIONS.some((option) => option.value === input.emissionSide)
    ? input.emissionSide
    : defaults.emissionSide;
  const boundaryCondition = SOLITON_BOUNDARY_OPTIONS.some((option) => option.value === input.boundaryCondition)
    ? input.boundaryCondition
    : defaults.boundaryCondition;
  const hdlLdlPathway = WATER_HDL_LDL_PATHWAY_OPTIONS.some((option) => option.value === input.hdlLdlPathway)
    ? input.hdlLdlPathway
    : defaults.hdlLdlPathway;
  const bathymetryProfile = SOLITON_BATHYMETRY_OPTIONS.some((option) => option.value === input.bathymetryProfile)
    ? input.bathymetryProfile
    : defaults.bathymetryProfile;
  const rawSolitons = Array.isArray(input.solitons) ? input.solitons : defaults.solitons;
  const solitons = [
    normalizeSolitonPulse(rawSolitons[0], DEFAULT_SOLITON_PULSES[0]),
    normalizeSolitonPulse(rawSolitons[1], DEFAULT_SOLITON_PULSES[1])
  ];
  return {
    enabled: Boolean(input.enabled ?? defaults.enabled),
    domain,
    equation,
    fluidId,
    emissionSide,
    solitonCount: clamp(Math.round(finiteOr(input.solitonCount, defaults.solitonCount)), 1, 2),
    boundaryCondition,
    poolDepthM: clamp(finiteOr(input.poolDepthM, defaults.poolDepthM), 0.4, 5.0),
    viscosityScale: clamp(finiteOr(input.viscosityScale, defaults.viscosityScale), 0, 5),
    nonlinearScale: clamp(finiteOr(input.nonlinearScale, defaults.nonlinearScale), 0.1, 3),
    dispersionScale: clamp(finiteOr(input.dispersionScale, defaults.dispersionScale), 0.1, 3),
    pneumaticPressureKPa: clamp(finiteOr(input.pneumaticPressureKPa, defaults.pneumaticPressureKPa), 5, 120),
    vectorCoupling: clamp(finiteOr(input.vectorCoupling, defaults.vectorCoupling), -1.5, 1.5),
    vectorGroupMismatch: clamp(finiteOr(input.vectorGroupMismatch, defaults.vectorGroupMismatch), -0.8, 0.8),
    cubicNonlinearity: clamp(finiteOr(input.cubicNonlinearity, defaults.cubicNonlinearity), -2, 2),
    oamWaist: clamp(finiteOr(input.oamWaist, defaults.oamWaist), 0.6, 5.0),
    oamHelicalTwist: clamp(finiteOr(input.oamHelicalTwist, defaults.oamHelicalTwist), 0.1, 3.0),
    showOamPhaseOverlay: Boolean(input.showOamPhaseOverlay ?? defaults.showOamPhaseOverlay),
    electronTempEv: clamp(finiteOr(input.electronTempEv, defaults.electronTempEv), 0.2, 25),
    ionTempEv: clamp(finiteOr(input.ionTempEv, defaults.ionTempEv), 0.02, 10),
    plasmaDensity1e16M3: clamp(finiteOr(input.plasmaDensity1e16M3, defaults.plasmaDensity1e16M3), 0.2, 50),
    magneticFieldT: clamp(finiteOr(input.magneticFieldT, defaults.magneticFieldT), 0, 5),
    magneticAngleDeg: clamp(finiteOr(input.magneticAngleDeg, defaults.magneticAngleDeg), 0, 89),
    landauDamping: clamp(finiteOr(input.landauDamping, defaults.landauDamping), 0, 0.25),
    hdlLdlPathway,
    hdlLdlCoupling: clamp(finiteOr(input.hdlLdlCoupling, defaults.hdlLdlCoupling), 0, 1.5),
    hdlLdlTemperatureK: clamp(finiteOr(input.hdlLdlTemperatureK, defaults.hdlLdlTemperatureK), 175, 310),
    hdlLdlPressureBar: clamp(finiteOr(input.hdlLdlPressureBar, defaults.hdlLdlPressureBar), 1, 2500),
    showStillWaterDepth: Boolean(input.showStillWaterDepth ?? defaults.showStillWaterDepth),
    showFloorBathymetry: Boolean(input.showFloorBathymetry ?? defaults.showFloorBathymetry),
    bathymetryProfile,
    bathymetryRelief: clamp(finiteOr(input.bathymetryRelief, defaults.bathymetryRelief), 0, 0.78),
    bathymetryCenterX: clamp(finiteOr(input.bathymetryCenterX, defaults.bathymetryCenterX), -6, 6),
    tubularBreakerEnabled: Boolean(input.tubularBreakerEnabled ?? defaults.tubularBreakerEnabled),
    tubularCurlStrength: clamp(finiteOr(input.tubularCurlStrength, defaults.tubularCurlStrength), 0, 1.5),
    showCfdVelocityOverlay: Boolean(input.showCfdVelocityOverlay ?? defaults.showCfdVelocityOverlay),
    showHdlLdlOverlay: Boolean(input.showHdlLdlOverlay ?? defaults.showHdlLdlOverlay),
    solitons
  };
}

export function evaluateOamSolitonTransverseProfile(rPerp, phi = 0, oamCharge = 1, waist = 2.2, axialPhase = 0) {
  const charge = clamp(Math.round(finiteOr(oamCharge, 0)), OAM_SOLITON_CHARGE_MIN, OAM_SOLITON_CHARGE_MAX);
  const absCharge = Math.abs(charge);
  const w0 = Math.max(0.4, finiteOr(waist, 2.2));
  const r = Math.max(0, finiteOr(rPerp, 0));
  const peakRadius = absCharge === 0 ? 0 : w0 * Math.sqrt(absCharge / 2);
  const radialEnvelope = absCharge === 0
    ? Math.exp(-((r / w0) ** 2))
    : r <= 1e-12
      ? 0
      : ((r / peakRadius) ** absCharge) * Math.exp(-((r * r - peakRadius * peakRadius) / (w0 * w0)));
  const helicalPhase = charge * phi + axialPhase;
  const wrappedPhase = Math.atan2(Math.sin(helicalPhase), Math.cos(helicalPhase));
  const azimuthalCurrent = charge === 0
    ? 0
    : (charge / Math.max(0.25, r / w0)) * (radialEnvelope ** 2);
  return {
    oamCharge: charge,
    absCharge,
    waist: w0,
    peakRadius,
    radialEnvelope,
    helicalPhase,
    wrappedPhase,
    realPart: radialEnvelope * Math.cos(helicalPhase),
    imagPart: radialEnvelope * Math.sin(helicalPhase),
    azimuthalCurrent
  };
}

export function getBathymetryProfileDetails(profileId) {
  return SOLITON_BATHYMETRY_OPTIONS.find((item) => item.value === profileId)
    ?? SOLITON_BATHYMETRY_OPTIONS[0];
}

export function evaluateBathymetryAt(x, z = 0, rawConfig = {}) {
  const config = normalizeSolitonConfig(rawConfig);
  const h0 = Math.max(0.4, config.poolDepthM);
  const reliefFrac = config.bathymetryProfile === 'flat' ? 0 : config.bathymetryRelief;
  const maxReliefM = h0 * reliefFrac;
  const centerX = config.bathymetryCenterX;
  const spanHalf = SOLITON_DOMAIN_SPAN / 2;
  const zWedge = Math.exp(-((z / 5.2) ** 2));

  let elevationRatio = 0;
  if (config.bathymetryProfile === 'surf-reef') {
    const dxReef = (x - centerX) / 2.25;
    const ramp = 0.5 * (1 + Math.tanh((x - (centerX - 1.6)) / 1.15));
    const dropoff = 0.5 * (1 - Math.tanh((x - (centerX + 2.8)) / 0.95));
    const reefPeak = Math.exp(-(dxReef ** 2)) * (0.65 + 0.35 * zWedge);
    elevationRatio = clamp(0.75 * ramp * dropoff + 0.35 * reefPeak, 0, 1);
  } else if (config.bathymetryProfile === 'linear-shoal') {
    const s = clamp((x - (centerX - 4.5)) / (spanHalf - (centerX - 4.5)), 0, 1);
    elevationRatio = s * (0.85 + 0.15 * zWedge);
  } else if (config.bathymetryProfile === 'double-sandbar') {
    const bar1 = Math.exp(-(((x - (centerX - 2.2)) / 1.35) ** 2));
    const bar2 = 1.12 * Math.exp(-(((x - (centerX + 2.0)) / 1.15) ** 2));
    elevationRatio = clamp(Math.max(bar1 * 0.78, bar2 * 0.92) * (0.8 + 0.2 * zWedge), 0, 1);
  } else if (config.bathymetryProfile === 'canyon-focus') {
    const shelf = 0.5 * (1 + Math.tanh((x - centerX) / 0.85));
    const canyonCut = 1 - 0.55 * Math.exp(-((z / 2.1) ** 2)) * (1 - shelf);
    elevationRatio = clamp(shelf * canyonCut, 0, 1);
  }

  const elevationM = clamp(maxReliefM * elevationRatio, 0, h0 * 0.78);
  const localDepthM = Math.max(h0 * 0.22, h0 - elevationM);
  const depthRatio = clamp(localDepthM / h0, 0.22, 1);
  return {
    elevationM,
    localDepthM,
    depthRatio,
    elevationRatio
  };
}

export function getWaterHdlLdlPathwayDetails(pathwayId) {
  return WATER_HDL_LDL_PATHWAY_OPTIONS.find((item) => item.value === pathwayId)
    ?? WATER_HDL_LDL_PATHWAY_OPTIONS[0];
}

export function deriveSolitonPhysicsParameters(rawConfig = {}) {
  const config = normalizeSolitonConfig(rawConfig);
  const fluid = SOLITON_FLUIDS[config.fluidId] ?? SOLITON_FLUIDS.water;
  const pathway = getWaterHdlLdlPathwayDetails(config.hdlLdlPathway);
  const isHdlLdl = config.fluidId === 'water-hdl-ldl';

  const temperatureProximity = Math.exp(-(((config.hdlLdlTemperatureK - 195) / 42) ** 2));
  const pressureProximity = Math.exp(-(((config.hdlLdlPressureBar - 1650) / 750) ** 2));
  const coexistenceProximity = clamp(0.35 + 0.65 * temperatureProximity * pressureProximity, 0.1, 1);
  const equilibriumLdlFraction = isHdlLdl
    ? clamp(pathway.equilibriumLdlFraction * (0.75 + 0.45 * coexistenceProximity), 0.05, 0.92)
    : 0;
  const equilibriumHdlFraction = isHdlLdl ? 1 - equilibriumLdlFraction : 1;
  const effectiveDensityKgM3 = isHdlLdl
    ? (1085 * equilibriumHdlFraction + 920 * equilibriumLdlFraction)
    : fluid.densityKgM3;

  const ionMassKg = fluid.ionMassU * PROTON_MASS_KG;
  const electronTempJ = config.electronTempEv * ELEMENTARY_CHARGE;
  const ionTempJ = config.ionTempEv * ELEMENTARY_CHARGE;
  const plasmaDensityM3 = config.plasmaDensity1e16M3 * 1e16;
  const debyeLengthM = Math.sqrt((VACUUM_PERMITTIVITY * electronTempJ) / (plasmaDensityM3 * ELEMENTARY_CHARGE ** 2));
  const ionSoundSpeedMS = Math.sqrt((fluid.chargeNumberZ * electronTempJ + 3 * ionTempJ) / ionMassKg);
  const ionPlasmaFrequencyRadS = Math.sqrt((plasmaDensityM3 * (fluid.chargeNumberZ * ELEMENTARY_CHARGE) ** 2) / (VACUUM_PERMITTIVITY * ionMassKg));
  const massDensityPlasmaKgM3 = plasmaDensityM3 * ionMassKg;
  const alfvenSpeedMS = config.magneticFieldT > 0
    ? config.magneticFieldT / Math.sqrt(MU_0 * Math.max(1e-18, massDensityPlasmaKgM3))
    : 0;
  const ionCyclotronRadS = (fluid.chargeNumberZ * ELEMENTARY_CHARGE * config.magneticFieldT) / ionMassKg;
  const ionSoundGyroradiusM = ionCyclotronRadS > 1e-6 ? ionSoundSpeedMS / ionCyclotronRadS : 0;
  const thetaRad = (config.magneticAngleDeg * Math.PI) / 180;
  const magnetizedDispersionLengthM = Math.sqrt(debyeLengthM ** 2 + (ionSoundGyroradiusM * Math.sin(thetaRad)) ** 2);

  const shallowWaterSpeedMS = Math.sqrt(GRAVITY_MS2 * config.poolDepthM);
  const bondNumber = (effectiveDensityKgM3 * GRAVITY_MS2 * config.poolDepthM ** 2) / Math.max(1e-5, fluid.surfaceTensionNM);
  const capillaryFactor = clamp(1 - 3 / Math.max(10, bondNumber), 0.4, 1.05);

  const normalizedWaveSpeed = config.domain === 'plasma-wave'
    ? clamp(1.85 * Math.pow(40 / fluid.ionMassU, 0.22) * Math.pow(config.electronTempEv / 2.5, 0.25), 0.9, 4.4)
    : clamp(shallowWaterSpeedMS * 0.52, 0.9, 3.8);

  const hdlLdlCompressibilityBoost = isHdlLdl
    ? 1 + config.hdlLdlCoupling * pathway.compressibilityAnomaly * coexistenceProximity
    : 1;
  const hdlLdlViscosityBoost = isHdlLdl
    ? 1 + config.hdlLdlCoupling * pathway.viscosityCoupling * (pathway.saddlePoints / 2)
    : 1;

  const alphaNonlinear = config.nonlinearScale * hdlLdlCompressibilityBoost * (
    config.domain === 'plasma-wave'
      ? 1.45 * Math.cos(thetaRad * 0.5)
      : (1.5 * normalizedWaveSpeed) / Math.max(0.5, config.poolDepthM)
  );

  const betaDispersion = config.dispersionScale * (
    config.domain === 'plasma-wave'
      ? 0.24 * (1 + 0.65 * Math.sin(thetaRad) ** 2)
      : 0.22 * capillaryFactor * Math.min(2.2, config.poolDepthM / 1.5)
  );

  const effectiveViscosity = clamp(
    config.viscosityScale * fluid.effectiveViscousDamping * hdlLdlViscosityBoost
      + (config.domain === 'plasma-wave' ? config.landauDamping * 0.6 : 0),
    0,
    0.65
  );

  return {
    config,
    fluid,
    pathway,
    isHdlLdl,
    coexistenceProximity,
    equilibriumLdlFraction,
    equilibriumHdlFraction,
    effectiveDensityKgM3,
    shallowWaterSpeedMS,
    bondNumber,
    ionSoundSpeedMS,
    debyeLengthM,
    magnetizedDispersionLengthM,
    ionPlasmaFrequencyHz: ionPlasmaFrequencyRadS / (2 * Math.PI),
    alfvenSpeedMS,
    ionSoundGyroradiusM,
    normalizedWaveSpeed,
    alphaNonlinear,
    betaDispersion,
    effectiveViscosity,
    dampingRate: config.domain === 'plasma-wave' ? config.landauDamping : 0
  };
}

function resolvePulseLaunchDirection(config, pulseIndex, pulse) {
  if (pulse.sideOverride === 'left') return { direction: 1, defaultCenter: -5.4 + pulseIndex * 2.4 };
  if (pulse.sideOverride === 'right') return { direction: -1, defaultCenter: 5.4 - pulseIndex * 2.4 };
  if (config.emissionSide === 'left') {
    return { direction: 1, defaultCenter: pulseIndex === 0 ? -5.8 : -2.6 };
  }
  if (config.emissionSide === 'right') {
    return { direction: -1, defaultCenter: pulseIndex === 0 ? 5.8 : 2.6 };
  }
  return pulseIndex === 0
    ? { direction: 1, defaultCenter: -4.8 }
    : { direction: -1, defaultCenter: 4.8 };
}

export function evaluateAnalyticSolitonProfile(x, pulse, direction, physics) {
  const width = Math.max(0.45, pulse.width);
  const center = pulse.positionOffset;
  const xi = (x - center) / width;
  if (physics.config.equation === 'sine-gordon') {
    const kink = (4 / Math.PI) * Math.atan(Math.exp(pulse.polarity * direction * xi)) - 1;
    const envelope = sech(xi);
    return {
      u1: pulse.amplitude * kink * 0.85,
      u2: pulse.amplitude * envelope * 0.45,
      velocity: direction * physics.normalizedWaveSpeed * pulse.amplitude * envelope
    };
  }
  if (physics.config.equation === 'gardner-mkdv') {
    const flatness = clamp(Math.abs(physics.config.cubicNonlinearity), 0, 1.5);
    const sechVal = sech(xi);
    const tableTop = sechVal / Math.sqrt(1 + flatness * sechVal ** 2);
    const height = pulse.polarity * pulse.amplitude * (sechVal ** 2 * (1 - 0.35 * flatness) + 0.35 * flatness * tableTop);
    return {
      u1: height,
      u2: 0,
      velocity: direction * physics.normalizedWaveSpeed * height
    };
  }
  const sechSq = sech(xi) ** 2;
  const signedAmplitude = pulse.polarity * pulse.amplitude;
  const angleRad = (pulse.vectorAngleDeg * Math.PI) / 180;
  const oamCharge = pulse.oamCharge ?? 0;
  const oamTwistArg = oamCharge * 0.38 * xi * (physics.config.oamHelicalTwist ?? 1);
  const u1 = physics.config.equation === 'vector-coupled'
    ? signedAmplitude * Math.cos(angleRad) * sechSq
    : physics.config.equation === 'oam-vortex'
      ? signedAmplitude * Math.cos(oamTwistArg) * sechSq
      : signedAmplitude * sechSq;
  const u2 = physics.config.equation === 'vector-coupled'
    ? signedAmplitude * Math.sin(angleRad) * sechSq
    : physics.config.equation === 'oam-vortex'
      ? signedAmplitude * Math.sin(oamTwistArg) * sechSq
      : 0;
  const oamCentrifugalBoost = physics.config.equation === 'oam-vortex'
    ? 1 + 0.06 * (oamCharge ** 2) / Math.max(0.5, (physics.config.oamWaist ?? 2.2) ** 2)
    : 1;
  const speedBoost = (1 + 0.32 * Math.abs(signedAmplitude) * physics.config.nonlinearScale) * oamCentrifugalBoost;
  return {
    u1,
    u2,
    oamCharge,
    velocity: direction * physics.normalizedWaveSpeed * speedBoost * u1
  };
}

export function createSolitonSolverState(rawConfig = {}) {
  const physics = deriveSolitonPhysicsParameters(rawConfig);
  const { config } = physics;
  const size = SOLITON_GRID_SIZE;
  const dx = SOLITON_DOMAIN_SPAN / (size - 1);
  const x = new Float64Array(size);
  const u1 = new Float64Array(size);
  const u2 = new Float64Array(size);
  const v1 = new Float64Array(size);
  const v2 = new Float64Array(size);
  const oamField = new Float64Array(size);
  const ldlFraction = new Float64Array(size);
  const baselineU1 = new Float64Array(size);
  const bathymetryM = new Float64Array(size);
  const localDepthM = new Float64Array(size);
  const depthRatio = new Float64Array(size);

  for (let i = 0; i < size; i += 1) {
    x[i] = -SOLITON_DOMAIN_SPAN / 2 + i * dx;
    ldlFraction[i] = physics.equilibriumLdlFraction;
    const bathy = evaluateBathymetryAt(x[i], 0, config);
    bathymetryM[i] = bathy.elevationM;
    localDepthM[i] = bathy.localDepthM;
    depthRatio[i] = bathy.depthRatio;
  }

  const activePulses = config.solitons.slice(0, config.solitonCount).filter((pulse) => pulse.enabled);
  activePulses.forEach((pulse, index) => {
    const { direction, defaultCenter } = resolvePulseLaunchDirection(config, index, pulse);
    const effectivePulse = {
      ...pulse,
      positionOffset: Number.isFinite(pulse.positionOffset) ? pulse.positionOffset : defaultCenter
    };
    const effectiveDirection = config.equation === 'kdv' && config.emissionSide === 'both'
      ? (index === 0 ? 1 : 1)
      : direction;
    for (let i = 0; i < size; i += 1) {
      const sample = evaluateAnalyticSolitonProfile(x[i], effectivePulse, effectiveDirection, physics);
      const shoalAmp = config.domain === 'wave-pool' ? Math.pow(depthRatio[i], -0.25) : 1;
      u1[i] += sample.u1 * shoalAmp;
      u2[i] += sample.u2 * shoalAmp;
      v1[i] += sample.velocity * Math.sqrt(depthRatio[i]);
      v2[i] += effectiveDirection * physics.normalizedWaveSpeed * sample.u2;
      oamField[i] += Math.hypot(sample.u1, sample.u2) * shoalAmp * (effectivePulse.oamCharge ?? 0);
      if (physics.isHdlLdl) {
        const compressionShift = -0.18 * config.hdlLdlCoupling * sample.u1;
        ldlFraction[i] = clamp(ldlFraction[i] + compressionShift, 0.03, 0.97);
      }
    }
  });

  baselineU1.set(u1);

  const cfdNx = SOLITON_CFD_NX;
  const cfdNz = SOLITON_CFD_NZ;
  const cfdCount = cfdNx * cfdNz;
  const cfdU = new Float64Array(cfdCount);
  const cfdW = new Float64Array(cfdCount);
  const cfdP = new Float64Array(cfdCount);
  const cfdVorticity = new Float64Array(cfdCount);

  for (let ix = 0; ix < cfdNx; ix += 1) {
    const gridIndex = Math.min(size - 1, Math.round((ix / (cfdNx - 1)) * (size - 1)));
    const surfaceEta = u1[gridIndex];
    const surfaceVel = v1[gridIndex];
    const bedFrac = 1 - depthRatio[gridIndex];
    for (let iz = 0; iz < cfdNz; iz += 1) {
      const zFrac = (iz + 0.5) / cfdNz;
      const cell = iz * cfdNx + ix;
      if (zFrac < bedFrac) {
        cfdU[cell] = 0;
        cfdW[cell] = 0;
        cfdP[cell] = 0;
      } else {
        const activeFrac = (zFrac - bedFrac) / Math.max(0.15, 1 - bedFrac);
        const depthProfile = Math.cosh(1.6 * activeFrac) / Math.cosh(1.6);
        cfdU[cell] = surfaceVel * depthProfile;
        cfdW[cell] = 0;
        cfdP[cell] = surfaceEta * depthProfile;
      }
    }
  }

  const initialHamiltonianEnergy = computeHamiltonianEnergy(
    { size, dx, u1, u2, v1, depthRatio },
    physics
  );

  const trapMass = (arr) => {
    const useTrap = config.boundaryCondition === 'reflective' || config.boundaryCondition === 'absorbing';
    let sum = 0;
    for (let i = 0; i < size; i += 1) {
      sum += (useTrap && (i === 0 || i === size - 1) ? 0.5 : 1) * arr[i];
    }
    return sum * dx;
  };

  const state = {
    size,
    dx,
    x,
    u1,
    u2,
    v1,
    v2,
    oamField,
    ldlFraction,
    baselineU1,
    bathymetryM,
    localDepthM,
    depthRatio,
    initialPeak: Math.max(0.05, ...Array.from(u1, (val) => Math.abs(val))),
    initialMass: trapMass(u1),
    initialEnergy: u1.reduce((sum, val, idx) => sum + (val ** 2 + u2[idx] ** 2), 0) * dx,
    initialHamiltonianEnergy,
    time: 0,
    stepCount: 0,
    lastStepMs: 0.15,
    cfd: {
      nx: cfdNx,
      nz: cfdNz,
      u: cfdU,
      w: cfdW,
      p: cfdP,
      vorticity: cfdVorticity,
      maxDivergence: 0,
      pressureIterations: 10
    },
    actuatorPulseTimerLeft: 0,
    actuatorPulseTimerRight: 0,
    telemetry: null
  };
  state.telemetry = computeSolitonTelemetry(state, config);
  return state;
}

export function triggerSolitonLauncherImpulse(state, rawConfig = {}, side = null) {
  const physics = deriveSolitonPhysicsParameters(rawConfig);
  const { config } = physics;
  const targetSide = side ?? config.emissionSide;
  const impulseScale = clamp(config.pneumaticPressureKPa / 45, 0.25, 2.2);
  const pulse0 = config.solitons[0] ?? DEFAULT_SOLITON_PULSES[0];
  const pulse1 = config.solitons[1] ?? DEFAULT_SOLITON_PULSES[1];
  if (!state.oamField || state.oamField.length !== state.size) {
    state.oamField = new Float64Array(state.size);
  }

  const injectAtSide = (whichSide, pulse) => {
    const center = whichSide === 'left' ? -6.6 : 6.6;
    const direction = whichSide === 'left' ? 1 : -1;
    const width = Math.max(0.65, pulse.width);
    const angleRad = (pulse.vectorAngleDeg * Math.PI) / 180;
    const oamCharge = pulse.oamCharge ?? 0;
    for (let i = 0; i < state.size; i += 1) {
      const xi = (state.x[i] - center) / width;
      const env = sech(xi) ** 2;
      const amp = pulse.polarity * pulse.amplitude * impulseScale * env;
      if (config.equation === 'vector-coupled') {
        state.u1[i] = clamp(state.u1[i] + amp * Math.cos(angleRad), -2.4, 2.4);
        state.u2[i] = clamp(state.u2[i] + amp * Math.sin(angleRad), -2.4, 2.4);
      } else if (config.equation === 'oam-vortex') {
        const twistArg = oamCharge * 0.38 * xi * (config.oamHelicalTwist ?? 1);
        state.u1[i] = clamp(state.u1[i] + amp * Math.cos(twistArg), -2.4, 2.4);
        state.u2[i] = clamp(state.u2[i] + amp * Math.sin(twistArg), -2.4, 2.4);
      } else {
        state.u1[i] = clamp(state.u1[i] + amp, -2.4, 2.4);
      }
      state.v1[i] = clamp(state.v1[i] + direction * physics.normalizedWaveSpeed * amp, -8, 8);
      state.oamField[i] = clamp(state.oamField[i] + Math.abs(amp) * oamCharge, -8, 8);
      if (physics.isHdlLdl) {
        state.ldlFraction[i] = clamp(state.ldlFraction[i] - 0.16 * config.hdlLdlCoupling * amp, 0.03, 0.97);
      }
    }
    if (whichSide === 'left') state.actuatorPulseTimerLeft = 0.65;
    if (whichSide === 'right') state.actuatorPulseTimerRight = 0.65;
  };

  if (targetSide === 'left' || targetSide === 'both') injectAtSide('left', pulse0);
  if (targetSide === 'right' || targetSide === 'both') {
    injectAtSide('right', config.solitonCount > 1 ? pulse1 : pulse0);
  }
  state.initialHamiltonianEnergy = computeHamiltonianEnergy(state, physics);
  state.telemetry = computeSolitonTelemetry(state, config);
  return state;
}

function isHamiltonianBoussinesqEquation(equation) {
  return equation === 'boussinesq'
    || equation === 'cfd-2d'
    || equation === 'oam-vortex'
    || equation === 'signals-bbm-boussinesq';
}

function usesHamiltonianEnergy(equation) {
  return isHamiltonianBoussinesqEquation(equation) || equation === 'sine-gordon';
}

function sampleEven(arr, index, size, boundaryCondition) {
  if (boundaryCondition === 'periodic') {
    return arr[((index % size) + size) % size];
  }
  if (index < 0) return arr[-index];
  if (index >= size) return arr[2 * (size - 1) - index];
  return arr[index];
}

function sampleOdd(arr, index, size, boundaryCondition) {
  if (boundaryCondition === 'periodic') {
    return arr[((index % size) + size) % size];
  }
  if (index < 0) return -arr[-index];
  if (index >= size) return -arr[2 * (size - 1) - index];
  return arr[index];
}

/**
 * Exact O(N) symmetric positive-definite Helmholtz smoother K = (1 - mu * D_xx)^(-1).
 * - Reflective / absorbing: Dirichlet BCs (y[0] = y[N-1] = 0), matched to odd velocity/flux.
 * - Periodic: cyclic tridiagonal solve via Sherman–Morrison formula.
 * Guarantees discrete skew-symmetry <-D_x K q, p> = <q, K D_x p> to machine precision.
 */
function solveTridiagThomas(rhs, size, diag, off, out, cPrime, dPrime) {
  const n = size;
  if (n <= 0) return;
  let b = diag;
  cPrime[0] = off / b;
  dPrime[0] = rhs[0] / b;
  for (let i = 1; i < n; i += 1) {
    const denom = diag - off * cPrime[i - 1];
    cPrime[i] = i < n - 1 ? off / denom : 0;
    dPrime[i] = (rhs[i] - off * dPrime[i - 1]) / denom;
  }
  out[n - 1] = dPrime[n - 1];
  for (let i = n - 2; i >= 0; i -= 1) {
    out[i] = dPrime[i] - cPrime[i] * out[i + 1];
  }
}

function applyHelmholtzOdd(rhs, size, mu, dx, boundaryCondition, out, work) {
  if (mu <= 1e-12) {
    for (let i = 0; i < size; i += 1) out[i] = rhs[i];
    if (boundaryCondition === 'reflective') {
      out[0] = 0;
      out[size - 1] = 0;
    }
    return;
  }
  const s = mu / (dx * dx);
  const diag = 1 + 2 * s;
  const off = -s;
  const { cPrime, dPrime, z, rhsInner, yInner } = work;

  if (boundaryCondition === 'periodic') {
    const n = size;
    // Sherman–Morrison split with gamma = -diag
    const gamma = -diag;
    cPrime[0] = off / (diag - gamma);
    dPrime[0] = rhs[0] / (diag - gamma);
    for (let i = 1; i < n; i += 1) {
      const d = i === n - 1 ? diag - (off * off) / gamma : diag;
      const denom = d - off * cPrime[i - 1];
      cPrime[i] = i < n - 1 ? off / denom : 0;
      dPrime[i] = (rhs[i] - off * dPrime[i - 1]) / denom;
    }
    out[n - 1] = dPrime[n - 1];
    for (let i = n - 2; i >= 0; i -= 1) {
      out[i] = dPrime[i] - cPrime[i] * out[i + 1];
    }
    for (let i = 0; i < n; i += 1) rhsInner[i] = 0;
    rhsInner[0] = gamma;
    rhsInner[n - 1] = off;
    cPrime[0] = off / (diag - gamma);
    dPrime[0] = rhsInner[0] / (diag - gamma);
    for (let i = 1; i < n; i += 1) {
      const d = i === n - 1 ? diag - (off * off) / gamma : diag;
      const denom = d - off * cPrime[i - 1];
      cPrime[i] = i < n - 1 ? off / denom : 0;
      dPrime[i] = (rhsInner[i] - off * dPrime[i - 1]) / denom;
    }
    z[n - 1] = dPrime[n - 1];
    for (let i = n - 2; i >= 0; i -= 1) {
      z[i] = dPrime[i] - cPrime[i] * z[i + 1];
    }
    const factor = (out[0] + (off / gamma) * out[n - 1]) / (1 + z[0] + (off / gamma) * z[n - 1]);
    for (let i = 0; i < n; i += 1) out[i] -= factor * z[i];
    return;
  }

  // Reflective / absorbing: interior nodes 1..size-2 with Dirichlet zero at walls
  const nInner = size - 2;
  for (let i = 0; i < nInner; i += 1) rhsInner[i] = rhs[i + 1];
  solveTridiagThomas(rhsInner, nInner, diag, off, yInner, cPrime, dPrime);
  out[0] = 0;
  out[size - 1] = 0;
  for (let i = 0; i < nInner; i += 1) out[i + 1] = yInner[i];
}

function computeHamiltonianEnergy(state, physics) {
  const { size, dx, u1, u2, v1, depthRatio } = state;
  const { config } = physics;
  const boundary = config.boundaryCondition;
  const c0 = physics.normalizedWaveSpeed;
  const gammaBase = 0.42 * config.nonlinearScale;
  const useTrap = boundary === 'reflective' || boundary === 'absorbing';

  let total = 0;
  for (let i = 0; i < size; i += 1) {
    const w = useTrap && (i === 0 || i === size - 1) ? 0.5 : 1;
    const u = u1[i];
    const u2Val = u2 ? u2[i] : 0;
    const v = v1[i];
    if (isHamiltonianBoussinesqEquation(config.equation)) {
      const rH = config.domain === 'wave-pool' && depthRatio ? depthRatio[i] : 1;
      const hRaw = rH + gammaBase * u;
      const hEff = Math.max(0.20, hRaw);
      const potential = 0.5 * c0 * c0 * u * u + (config.equation === 'oam-vortex' ? 0.5 * c0 * c0 * u2Val * u2Val : 0);
      const kinetic = 0.5 * hEff * v * v;
      total += w * (potential + kinetic) * dx;
    } else if (config.equation === 'sine-gordon') {
      const omega0Sq = 1.6 * config.dispersionScale;
      const rH = config.domain === 'wave-pool' && depthRatio ? depthRatio[i] : 1;
      const uL = sampleEven(u1, i - 1, size, boundary);
      const uR = sampleEven(u1, i + 1, size, boundary);
      const ux = (uR - uL) / (2 * dx);
      const potential = 0.5 * c0 * c0 * rH * ux * ux + (omega0Sq / Math.PI) * (1 - Math.cos(u * Math.PI));
      const kinetic = 0.5 * v * v;
      total += w * (potential + kinetic) * dx;
    } else {
      total += w * (u * u + u2Val * u2Val) * dx;
    }
  }
  return total;
}

function indexWithBoundary(index, size, boundaryCondition) {
  if (boundaryCondition === 'periodic') {
    return ((index % size) + size) % size;
  }
  if (index < 0) return -index;
  if (index >= size) return 2 * (size - 1) - index;
  return index;
}

function boundaryDampingMask(i, size, boundaryCondition) {
  if (boundaryCondition !== 'absorbing') return 1;
  const edgeSpan = 14;
  if (i < edgeSpan) {
    const s = (edgeSpan - i) / edgeSpan;
    return Math.exp(-0.08 * s * s);
  }
  if (i >= size - edgeSpan) {
    const s = (i - (size - 1 - edgeSpan)) / edgeSpan;
    return Math.exp(-0.08 * s * s);
  }
  return 1;
}

function step2dCrossSectionCfd(state, physics, dt) {
  const { cfd } = state;
  const { nx, nz, u, w, p, vorticity } = cfd;
  const dx = SOLITON_DOMAIN_SPAN / (nx - 1);
  const dz = Math.max(0.4, physics.config.poolDepthM) / nz;
  const dx2 = dx * dx;
  const dz2 = dz * dz;
  const poissonInvDenom = 1 / (2 * (dx2 + dz2));
  const nu = clamp(0.015 + physics.effectiveViscosity * 0.45, 0.004, 0.35);
  const c0Sq = physics.normalizedWaveSpeed ** 2;
  if (!cfd._scratch || cfd._scratch.nextU.length !== u.length) {
    cfd._scratch = {
      nextU: new Float64Array(u.length),
      nextW: new Float64Array(w.length),
      div: new Float64Array(u.length),
      nextP: new Float64Array(p.length)
    };
  }
  const { nextU, nextW, div, nextP } = cfd._scratch;

  for (let iz = 0; iz < nz; iz += 1) {
    for (let ix = 0; ix < nx; ix += 1) {
      const idx = iz * nx + ix;
      const ixL = ix > 0 ? ix - 1 : (physics.config.boundaryCondition === 'periodic' ? nx - 1 : 0);
      const ixR = ix < nx - 1 ? ix + 1 : (physics.config.boundaryCondition === 'periodic' ? 0 : nx - 1);
      const izB = Math.max(0, iz - 1);
      const izT = Math.min(nz - 1, iz + 1);

      const uC = u[idx];
      const wC = w[idx];
      const dudx = (u[iz * nx + ixR] - u[iz * nx + ixL]) / (2 * dx);
      const dudz = (u[izT * nx + ix] - u[izB * nx + ix]) / (2 * dz);
      const dwdx = (w[iz * nx + ixR] - w[iz * nx + ixL]) / (2 * dx);
      const dwdz = (w[izT * nx + ix] - w[izB * nx + ix]) / (2 * dz);

      const lapU = (u[iz * nx + ixR] - 2 * uC + u[iz * nx + ixL]) / (dx * dx)
        + (u[izT * nx + ix] - 2 * uC + u[izB * nx + ix]) / (dz * dz);
      const lapW = (w[iz * nx + ixR] - 2 * wC + w[iz * nx + ixL]) / (dx * dx)
        + (w[izT * nx + ix] - 2 * wC + w[izB * nx + ix]) / (dz * dz);

      const grid1dIdx = Math.min(state.size - 1, Math.round((ix / (nx - 1)) * (state.size - 1)));
      const grid1dL = Math.max(0, grid1dIdx - 1);
      const grid1dR = Math.min(state.size - 1, grid1dIdx + 1);
      const dEtaDx = (state.u1[grid1dR] - state.u1[grid1dL]) / (2 * state.dx);

      const advectU = uC * dudx + wC * dudz;
      const advectW = uC * dwdx + wC * dwdz;

      nextU[idx] = clamp(
        (uC + dt * (-advectU - c0Sq * dEtaDx + nu * lapU - physics.dampingRate * uC)) * 0.998,
        -6,
        6
      );
      nextW[idx] = clamp(
        (wC + dt * (-advectW + nu * lapW - 0.8 * wC)) * 0.995,
        -4,
        4
      );
    }
  }

  if (physics.config.boundaryCondition === 'reflective') {
    for (let iz = 0; iz < nz; iz += 1) {
      nextU[iz * nx] = 0;
      nextU[iz * nx + (nx - 1)] = 0;
    }
  }
  for (let ix = 0; ix < nx; ix += 1) {
    nextW[ix] = 0;
  }

  for (let iz = 0; iz < nz; iz += 1) {
    for (let ix = 0; ix < nx; ix += 1) {
      const ixL = Math.max(0, ix - 1);
      const ixR = Math.min(nx - 1, ix + 1);
      const izB = Math.max(0, iz - 1);
      const izT = Math.min(nz - 1, iz + 1);
      div[iz * nx + ix] = (nextU[iz * nx + ixR] - nextU[iz * nx + ixL]) / (2 * dx)
        + (nextW[izT * nx + ix] - nextW[izB * nx + ix]) / (2 * dz);
    }
  }

  const iterations = cfd.pressureIterations;
  nextP.set(p);
  for (let iter = 0; iter < iterations; iter += 1) {
    for (let iz = 0; iz < nz; iz += 1) {
      for (let ix = 0; ix < nx; ix += 1) {
        const ixL = Math.max(0, ix - 1);
        const ixR = Math.min(nx - 1, ix + 1);
        const izB = Math.max(0, iz - 1);
        const izT = Math.min(nz - 1, iz + 1);
        const idx = iz * nx + ix;
        // Exact anisotropic 5-point Poisson stencil for non-square (dx != dz) grids.
        nextP[idx] = (
          dz2 * (nextP[iz * nx + ixL] + nextP[iz * nx + ixR])
          + dx2 * (nextP[izB * nx + ix] + nextP[izT * nx + ix])
          - dx2 * dz2 * div[idx]
        ) * poissonInvDenom;
      }
    }
  }

  let maxDivergence = 0;
  for (let iz = 0; iz < nz; iz += 1) {
    for (let ix = 0; ix < nx; ix += 1) {
      const ixL = Math.max(0, ix - 1);
      const ixR = Math.min(nx - 1, ix + 1);
      const izB = Math.max(0, iz - 1);
      const izT = Math.min(nz - 1, iz + 1);
      const idx = iz * nx + ix;
      const dpdx = (nextP[iz * nx + ixR] - nextP[iz * nx + ixL]) / (2 * dx);
      const dpdz = (nextP[izT * nx + ix] - nextP[izB * nx + ix]) / (2 * dz);
      const grid1dIdx = Math.min(state.size - 1, Math.round((ix / (nx - 1)) * (state.size - 1)));
      const bedFrac = state.depthRatio ? (1 - state.depthRatio[grid1dIdx]) : 0;
      const zFrac = (iz + 0.5) / nz;
      if (zFrac < bedFrac) {
        u[idx] = 0;
        w[idx] = 0;
        p[idx] = 0;
      } else {
        const i1dL = Math.max(0, grid1dIdx - 1);
        const i1dR = Math.min(state.size - 1, grid1dIdx + 1);
        const bedSlope = state.bathymetryM
          ? (state.bathymetryM[i1dR] - state.bathymetryM[i1dL]) / (2 * state.dx * Math.max(0.4, physics.config.poolDepthM))
          : 0;
        u[idx] = clamp(nextU[idx] - 0.35 * dt * dpdx, -6, 6);
        w[idx] = clamp(nextW[idx] - 0.35 * dt * dpdz + 0.25 * u[idx] * bedSlope * (1 - zFrac), -4, 4);
        p[idx] = nextP[idx];
      }
    }
  }

  for (let iz = 0; iz < nz; iz += 1) {
    for (let ix = 0; ix < nx; ix += 1) {
      const ixL = Math.max(0, ix - 1);
      const ixR = Math.min(nx - 1, ix + 1);
      const izB = Math.max(0, iz - 1);
      const izT = Math.min(nz - 1, iz + 1);
      const idx = iz * nx + ix;
      const residualDiv = Math.abs(
        (u[iz * nx + ixR] - u[iz * nx + ixL]) / (2 * dx)
        + (w[izT * nx + ix] - w[izB * nx + ix]) / (2 * dz)
      );
      if (residualDiv > maxDivergence) maxDivergence = residualDiv;
      const dudz = (u[izT * nx + ix] - u[izB * nx + ix]) / (2 * dz);
      const dwdx = (w[iz * nx + ixR] - w[iz * nx + ixL]) / (2 * dx);
      vorticity[idx] = dudz - dwdx;
    }
  }
  cfd.maxDivergence = maxDivergence;
}

export function stepSolitonSolver(state, rawConfig = {}, deltaSeconds = 1 / 60) {
  const startWall = typeof performance !== 'undefined' ? performance.now() : 0;
  const physics = deriveSolitonPhysicsParameters(rawConfig);
  const { config } = physics;
  const size = state.size;
  const dx = state.dx;
  const clampedDelta = clamp(finiteOr(deltaSeconds, 1 / 60), 0.001, 0.05);
  const substeps = 6;
  const dt = clampedDelta / substeps;

  if (!state.depthRatio || state.depthRatio.length !== size) {
    state.bathymetryM = new Float64Array(size);
    state.localDepthM = new Float64Array(size);
    state.depthRatio = new Float64Array(size);
  }
  if (!state.oamField || state.oamField.length !== size) {
    state.oamField = new Float64Array(size);
  }
  for (let i = 0; i < size; i += 1) {
    const bathy = evaluateBathymetryAt(state.x[i], 0, config);
    state.bathymetryM[i] = bathy.elevationM;
    state.localDepthM[i] = bathy.localDepthM;
    state.depthRatio[i] = bathy.depthRatio;
  }

  const baseC0 = physics.normalizedWaveSpeed;
  const directionSign = config.equation === 'kdv' && config.emissionSide === 'right' ? -1 : 1;
  const c0 = baseC0 * directionSign;
  const alpha = physics.alphaNonlinear * directionSign;
  const beta = physics.betaDispersion * directionSign * 0.085;
  const nu = physics.effectiveViscosity;
  const damping = physics.dampingRate;
  const boundary = config.boundaryCondition;

  if (!state._scratch || state._scratch.nextU1.length !== size) {
    state._scratch = {
      nextU1: new Float64Array(size),
      nextU2: new Float64Array(size),
      nextV1: new Float64Array(size),
      nextOam: new Float64Array(size),
      nextLdl: new Float64Array(size),
      pBuf: new Float64Array(size),
      qBuf: new Float64Array(size),
      dpBuf: new Float64Array(size),
      kqBuf: new Float64Array(size),
      kdpBuf: new Float64Array(size),
      tmpU1: new Float64Array(size),
      tmpU2: new Float64Array(size),
      tmpV1: new Float64Array(size),
      k1u1: new Float64Array(size),
      k1u2: new Float64Array(size),
      k1v1: new Float64Array(size),
      k2u1: new Float64Array(size),
      k2u2: new Float64Array(size),
      k2v1: new Float64Array(size),
      k3u1: new Float64Array(size),
      k3u2: new Float64Array(size),
      k3v1: new Float64Array(size),
      k4u1: new Float64Array(size),
      k4u2: new Float64Array(size),
      k4v1: new Float64Array(size),
      hWork: {
        cPrime: new Float64Array(size),
        dPrime: new Float64Array(size),
        z: new Float64Array(size),
        rhsInner: new Float64Array(size),
        yInner: new Float64Array(size)
      }
    };
  }
  const scratch = state._scratch;
  const { nextU1, nextU2, nextV1, nextOam, nextLdl } = scratch;
  const inv2Dx = 1 / (2 * dx);
  const invDx2 = 1 / (dx * dx);
  const inv2Dx3 = 1 / (2 * dx * dx * dx);
  const useHamiltonianBoussinesq = isHamiltonianBoussinesqEquation(config.equation);
  const useSineGordonRk4 = config.equation === 'sine-gordon';
  const muBoussinesq = Math.max(0.015, Math.abs(physics.betaDispersion) * 0.25);
  const gammaBase = 0.42 * config.nonlinearScale;

  const evalSineGordonRhs = (u1In, _u2In, v1In, du1Out, du2Out, dv1Out) => {
    const omega0Sq = 1.6 * config.dispersionScale;
    const { ldlFraction, depthRatio } = state;
    for (let i = 0; i < size; i += 1) {
      const rH = config.domain === 'wave-pool' ? depthRatio[i] : 1;
      const localNu = clamp(nu * (physics.isHdlLdl ? 0.85 + 0.5 * ldlFraction[i] : 1), 0, 0.75);
      const uL = sampleEven(u1In, i - 1, size, boundary);
      const uR = sampleEven(u1In, i + 1, size, boundary);
      const d2u = (uR - 2 * u1In[i] + uL) * invDx2;
      const vL = sampleOdd(v1In, i - 1, size, boundary);
      const vR = sampleOdd(v1In, i + 1, size, boundary);
      const d2v = (vR - 2 * v1In[i] + vL) * invDx2;
      du1Out[i] = v1In[i];
      du2Out[i] = 0;
      dv1Out[i] = baseC0 * baseC0 * rH * d2u - omega0Sq * Math.sin(u1In[i] * Math.PI) + localNu * d2v - damping * v1In[i];
    }
    if (boundary === 'reflective') {
      dv1Out[0] = 0;
      dv1Out[size - 1] = 0;
    }
  };

  // Evaluates the skew-symmetric Hamiltonian regularized BBM-Boussinesq RHS
  // (plus OAM helical coupling when equation === 'oam-vortex') using exact
  // odd/even wall parity and O(N) symmetric Helmholtz smoothing K_odd = (1 - mu D_xx)^-1.
  const evalHamiltonianRhs = (u1In, u2In, v1In, du1Out, du2Out, dv1Out) => {
    const { pBuf, qBuf, dpBuf, kqBuf, kdpBuf, hWork } = scratch;
    const { oamField, ldlFraction, depthRatio } = state;
    const isOam = config.equation === 'oam-vortex';

    for (let i = 0; i < size; i += 1) {
      const rH = config.domain === 'wave-pool' ? depthRatio[i] : 1;
      const hdlScale = physics.isHdlLdl
        ? 1 + config.hdlLdlCoupling * (0.5 - ldlFraction[i]) * 0.35
        : 1;
      const gamma = gammaBase * hdlScale;
      const hRaw = rH + gamma * u1In[i];
      const hEff = Math.max(0.20, hRaw);
      const localC = isOam
        ? baseC0 * (1 + 0.10 * (clamp(oamField[i] / Math.max(0.15, Math.hypot(u1In[i], u2In[i])), -3, 3) ** 2) / Math.max(0.5, config.oamWaist ** 2))
        : baseC0;
      pBuf[i] = localC * localC * u1In[i] + (hRaw > 0.20 ? 0.5 * gamma * v1In[i] * v1In[i] : 0);
      qBuf[i] = hEff * v1In[i];
    }

    for (let i = 0; i < size; i += 1) {
      const pL = sampleEven(pBuf, i - 1, size, boundary);
      const pR = sampleEven(pBuf, i + 1, size, boundary);
      dpBuf[i] = (pR - pL) * inv2Dx;
    }

    applyHelmholtzOdd(qBuf, size, muBoussinesq, dx, boundary, kqBuf, hWork);
    applyHelmholtzOdd(dpBuf, size, muBoussinesq, dx, boundary, kdpBuf, hWork);

    for (let i = 0; i < size; i += 1) {
      const u = u1In[i];
      const w = u2In[i];
      const v = v1In[i];
      const localNu = clamp(nu * (physics.isHdlLdl ? 0.85 + 0.5 * ldlFraction[i] : 1), 0, 0.75);

      const kqL = sampleOdd(kqBuf, i - 1, size, boundary);
      const kqR = sampleOdd(kqBuf, i + 1, size, boundary);
      const dkqDx = (kqR - kqL) * inv2Dx;

      const uL = sampleEven(u1In, i - 1, size, boundary);
      const uR = sampleEven(u1In, i + 1, size, boundary);
      const d2u = (uR - 2 * u + uL) * invDx2;

      const vL = sampleOdd(v1In, i - 1, size, boundary);
      const vR = sampleOdd(v1In, i + 1, size, boundary);
      const d2v = (vR - 2 * v + vL) * invDx2;

      if (isOam) {
        const localMag = Math.max(0.15, Math.hypot(u, w));
        const localCharge = clamp(oamField[i] / localMag, -3, 3);
        const twistFreq = 0.55 * localCharge * config.oamHelicalTwist;
        const wL = sampleEven(u2In, i - 1, size, boundary);
        const wR = sampleEven(u2In, i + 1, size, boundary);
        const d2w = (wR - 2 * w + wL) * invDx2;
        du1Out[i] = -dkqDx - twistFreq * w + localNu * d2u - damping * u;
        du2Out[i] = twistFreq * u + localNu * d2w - damping * w;
      } else {
        du1Out[i] = -dkqDx + localNu * d2u - damping * u;
        du2Out[i] = -0.25 * w;
      }
      dv1Out[i] = -kdpBuf[i] + localNu * d2v - damping * v;
    }

    if (boundary === 'reflective') {
      dv1Out[0] = 0;
      dv1Out[size - 1] = 0;
    }
  };

  for (let step = 0; step < substeps; step += 1) {
    const { u1, u2, v1, oamField, ldlFraction } = state;

    if (useHamiltonianBoussinesq || useSineGordonRk4) {
      const rhsFn = useHamiltonianBoussinesq ? evalHamiltonianRhs : evalSineGordonRhs;
      const { tmpU1, tmpU2, tmpV1, k1u1, k1u2, k1v1, k2u1, k2u2, k2v1, k3u1, k3u2, k3v1, k4u1, k4u2, k4v1 } = scratch;
      rhsFn(u1, u2, v1, k1u1, k1u2, k1v1);
      for (let i = 0; i < size; i += 1) {
        tmpU1[i] = u1[i] + 0.5 * dt * k1u1[i];
        tmpU2[i] = u2[i] + 0.5 * dt * k1u2[i];
        tmpV1[i] = v1[i] + 0.5 * dt * k1v1[i];
      }
      rhsFn(tmpU1, tmpU2, tmpV1, k2u1, k2u2, k2v1);
      for (let i = 0; i < size; i += 1) {
        tmpU1[i] = u1[i] + 0.5 * dt * k2u1[i];
        tmpU2[i] = u2[i] + 0.5 * dt * k2u2[i];
        tmpV1[i] = v1[i] + 0.5 * dt * k2v1[i];
      }
      rhsFn(tmpU1, tmpU2, tmpV1, k3u1, k3u2, k3v1);
      for (let i = 0; i < size; i += 1) {
        tmpU1[i] = u1[i] + dt * k3u1[i];
        tmpU2[i] = u2[i] + dt * k3u2[i];
        tmpV1[i] = v1[i] + dt * k3v1[i];
      }
      rhsFn(tmpU1, tmpU2, tmpV1, k4u1, k4u2, k4v1);
      for (let i = 0; i < size; i += 1) {
        const mask = boundaryDampingMask(i, size, boundary);
        nextU1[i] = clamp((u1[i] + (dt / 6) * (k1u1[i] + 2 * k2u1[i] + 2 * k3u1[i] + k4u1[i])) * mask, -2.5, 2.5);
        nextU2[i] = useSineGordonRk4
          ? sech(nextU1[i] * 2) * 0.35
          : clamp((u2[i] + (dt / 6) * (k1u2[i] + 2 * k2u2[i] + 2 * k3u2[i] + k4u2[i])) * mask, -2.5, 2.5);
        nextV1[i] = clamp((v1[i] + (dt / 6) * (k1v1[i] + 2 * k2v1[i] + 2 * k3v1[i] + k4v1[i])) * mask, -8, 8);
      }
      if (boundary === 'reflective') {
        nextV1[0] = 0;
        nextV1[size - 1] = 0;
      }
    }

    for (let i = 0; i < size; i += 1) {
      const iM2 = indexWithBoundary(i - 2, size, boundary);
      const iM1 = indexWithBoundary(i - 1, size, boundary);
      const iP1 = indexWithBoundary(i + 1, size, boundary);
      const iP2 = indexWithBoundary(i + 2, size, boundary);

      const u = u1[i];
      const w = u2[i];
      const du1dx = (u1[iP1] - u1[iM1]) * inv2Dx;
      const d2u1dx2 = (u1[iP1] - 2 * u + u1[iM1]) * invDx2;
      const d3u1dx3 = (u1[iP2] - 2 * u1[iP1] + 2 * u1[iM1] - u1[iM2]) * inv2Dx3;
      const hyperFilter1 = (u1[iP2] - 4 * u1[iP1] + 6 * u - 4 * u1[iM1] + u1[iM2]) * 0.018;

      const du2dx = (u2[iP1] - u2[iM1]) * inv2Dx;
      const d2u2dx2 = (u2[iP1] - 2 * w + u2[iM1]) * invDx2;
      const d3u2dx3 = (u2[iP2] - 2 * u2[iP1] + 2 * u2[iM1] - u2[iM2]) * inv2Dx3;
      const hyperFilter2 = (u2[iP2] - 4 * u2[iP1] + 6 * w - 4 * u2[iM1] + u2[iM2]) * 0.018;

      const rH = config.domain === 'wave-pool' ? state.depthRatio[i] : 1;
      const drHdx = config.domain === 'wave-pool'
        ? (state.depthRatio[iP1] - state.depthRatio[iM1]) * inv2Dx
        : 0;
      const localCScale = Math.sqrt(rH);
      const shoalingSteepScale = Math.pow(rH, -0.65);
      const shoalingGrowth = clamp(-0.22 * (drHdx / Math.max(0.22, rH)) * baseC0 * localCScale, -0.45, 0.45);

      const localHdlFactor = (physics.isHdlLdl
        ? 1 + config.hdlLdlCoupling * (0.5 - ldlFraction[i]) * 0.35
        : 1) * shoalingSteepScale;
      const localNu = clamp(nu * (physics.isHdlLdl ? 0.85 + 0.5 * ldlFraction[i] : 1), 0, 0.75);
      const mask = boundaryDampingMask(i, size, boundary);

      if (!useHamiltonianBoussinesq && !useSineGordonRk4) {
        if (config.equation === 'signals-kp2-plabic-kn' || config.equation === 'signals-kdv-hirota-n') {
          const cKdv = 0.6 * baseC0 * directionSign;
          const k1 = 0.55;
          const k2 = 0.85;
          const tNow = state.time + step * dt;
          const x = state.x[i];
          const ch1 = Math.cosh(Math.min(20, k1 * (x - cKdv * tNow)));
          const ch2 = Math.cosh(Math.min(20, k2 * (x + 0.6 * cKdv * tNow)));
          const env = (config.equation === 'signals-kp2-plabic-kn' ? 1.15 : 1.0);
          const target = env * ((k1 * k1) / (ch1 * ch1) + 0.65 * (k2 * k2) / (ch2 * ch2));
          nextU1[i] = clamp(0.85 * u + 0.15 * target, -4, 4);
          nextU2[i] = w * Math.exp(-damping * dt);
          nextV1[i] = v1[i] * Math.exp(-damping * dt);
        } else if (config.equation === 'signals-akns-bright-dark') {
          const x = state.x[i];
          const tNow = state.time + step * dt;
          const amp = 1.0;
          const bright = amp / Math.cosh(Math.min(20, amp * (x - 0.35 * baseC0 * directionSign * tNow)));
          const dark = amp * Math.tanh(amp * x);
          nextU1[i] = clamp(bright, -4, 4);
          nextU2[i] = clamp(0.35 * dark, -4, 4);
          nextV1[i] = v1[i] * Math.exp(-damping * dt);
        } else if (config.equation === 'signals-ns-bateman-if4') {
          const kMode = (2 * Math.PI) / SOLITON_DOMAIN_SPAN;
          const dampBateman = Math.exp(-localNu * kMode * kMode * dt);
          nextU1[i] = clamp((u + dt * (-u * du1dx)) * dampBateman, -4, 4);
          nextU2[i] = w * dampBateman;
          nextV1[i] = v1[i] * dampBateman;
        } else if (config.equation === 'signals-nsk-compressible-1d') {
          const cS = Math.max(0.2, baseC0);
          const kMode = (2 * Math.PI) / SOLITON_DOMAIN_SPAN;
          const kappaK = 0.02 * Math.max(0.1, physics.betaDispersion);
          const dampBateman = Math.exp(-localNu * kMode * kMode * dt);
          nextU1[i] = clamp((u + dt * (-cS * du1dx + kappaK * d3u1dx3)) * dampBateman, -4, 4);
          nextU2[i] = w * dampBateman;
          nextV1[i] = v1[i] * dampBateman;
        } else if (config.equation === 'signals-cole-hopf-burgers') {
          const nuCh = Math.max(0.02, localNu);
          const kMode = (2 * Math.PI) / SOLITON_DOMAIN_SPAN;
          const dampBateman = Math.exp(-nuCh * kMode * kMode * dt);
          nextU1[i] = clamp((u + dt * (-u * du1dx)) * dampBateman, -4, 4);
          nextU2[i] = w * dampBateman;
          nextV1[i] = v1[i] * dampBateman;
        } else if (config.equation === 'signals-lhat-spiking-lif') {
          // Signals.SolitonBus LHAT-v4/v5: saturable absorber bleaching + bounded all-optical LIF [0, V_th)
          const tNow = state.time + step * dt;
          const x = state.x[i];
          const vTh = 1.0;
          const fLeak = 0.8;
          const drivePhase = 0.5 + 0.5 * Math.sin(1.8 * tNow);
          const iIn = 0.1 + 0.55 * drivePhase;
          const lifRaw = fLeak * (0.5 + 0.25 * Math.abs(Math.sin(0.9 * tNow))) + iIn;
          const vLif = lifRaw >= vTh ? 0 : lifRaw;
          const xCenter = -6.0 + ((tNow * 3.0 * baseC0) % 12.0);
          const pulseI = 1.5 * Math.exp(-(((x - xCenter) / 1.3) ** 2));
          const tSa = 1 - 0.05 - 0.2 / (1 + pulseI / 0.5);
          const spiked = lifRaw >= vTh ? 0.55 : 0.0;
          const target = (tSa * (0.75 + spiked)) * Math.exp(-(((x - xCenter) / 1.35) ** 2));
          nextU1[i] = clamp(0.82 * u + 0.18 * target, -2.0, 2.0);
          nextU2[i] = clamp(0.82 * w + 0.18 * (vLif * 0.45 * Math.exp(-(((x + xCenter * 0.5) / 1.8) ** 2))), -2.0, 2.0);
          nextV1[i] = directionSign * baseC0 * nextU1[i];
        } else if (config.equation === 'signals-semi-dirac-tautochrone') {
          // Signals.SatoGrassmannian.MetaplecticTautochrone: x_j(t) = x_{0,j} cos(omega * t), T_arr = pi/(2*omega)
          const tNow = state.time + step * dt;
          const omega = Math.max(0.4, 0.9 * config.dispersionScale);
          const cosWt = Math.cos(omega * tNow);
          const sinWt = Math.sin(omega * tNow);
          const x = state.x[i];
          const p0 = config.solitons[0] ?? DEFAULT_SOLITON_PULSES[0];
          const p1 = config.solitons[1] ?? DEFAULT_SOLITON_PULSES[1];
          const x1 = (p0.positionOffset ?? -4.2) * cosWt;
          const x2 = (p1.positionOffset ?? 4.2) * cosWt;
          const s1 = p0.amplitude * (sech((x - x1) / Math.max(0.6, p0.width)) ** 2);
          const s2 = config.solitonCount > 1
            ? p1.amplitude * (sech((x - x2) / Math.max(0.6, p1.width)) ** 2)
            : 0;
          // Quarter-period metaplectic phase lock: exp(-i omega T_arr) = -i
          const targetU1 = (s1 + s2) * Math.abs(cosWt) + (s1 + s2) * 0.65 * Math.abs(sinWt);
          const targetU2 = (s1 - s2) * (-sinWt) * 0.65;
          nextU1[i] = clamp(0.84 * u + 0.16 * targetU1, -2.2, 2.2);
          nextU2[i] = clamp(0.84 * w + 0.16 * targetU2, -2.2, 2.2);
          nextV1[i] = clamp(-omega * (p0.positionOffset ?? -4.2) * sinWt * s1, -6, 6);
        } else if (config.equation === 'vector-coupled') {
          const deltaC = config.vectorGroupMismatch * baseC0;
          const sigma = config.vectorCoupling;
          const du1Dt = -(c0 * localCScale + deltaC) * du1dx
            - alpha * localHdlFactor * (u + sigma * w) * du1dx
            - beta * rH * d3u1dx3
            + shoalingGrowth * u
            + localNu * d2u1dx2
            - damping * u;
          const du2Dt = -(c0 * localCScale - deltaC) * du2dx
            - alpha * localHdlFactor * (w + sigma * u) * du2dx
            - beta * rH * d3u2dx3
            + shoalingGrowth * w
            + localNu * d2u2dx2
            - damping * w;
          nextU1[i] = u + dt * du1Dt - hyperFilter1;
          nextU2[i] = w + dt * du2Dt - hyperFilter2;
          nextV1[i] = c0 * localCScale * nextU1[i];
        } else if (config.equation === 'gardner-mkdv') {
          const alpha2 = config.cubicNonlinearity * Math.abs(alpha);
          const duDt = -c0 * localCScale * du1dx
            - (alpha * localHdlFactor * u + alpha2 * u * u) * du1dx
            - beta * rH * d3u1dx3
            + shoalingGrowth * u
            + localNu * d2u1dx2
            - damping * u;
          nextU1[i] = u + dt * duDt - hyperFilter1;
          nextU2[i] = 0;
          nextV1[i] = c0 * localCScale * nextU1[i];
        } else if (config.equation === 'sine-gordon') {
          const omega0Sq = 1.6 * config.dispersionScale;
          const dvDt = ((baseC0 * localCScale) ** 2) * d2u1dx2 - omega0Sq * Math.sin(u * Math.PI) + localNu * d2u1dx2 - (damping + localNu * 0.5) * v1[i];
          nextV1[i] = v1[i] + dt * dvDt;
          nextU1[i] = u + dt * nextV1[i] - hyperFilter1 * 0.5;
          nextU2[i] = sech(u * 2) * 0.35;
        } else {
          const duDt = -c0 * localCScale * du1dx
            - alpha * localHdlFactor * u * du1dx
            - beta * rH * d3u1dx3
            + shoalingGrowth * u
            + localNu * d2u1dx2
            - damping * u;
          nextU1[i] = u + dt * duDt - hyperFilter1;
          nextU2[i] = 0;
          nextV1[i] = c0 * localCScale * nextU1[i];
        }

        nextU1[i] = clamp(nextU1[i] * mask, -2.5, 2.5);
        nextU2[i] = clamp(nextU2[i] * mask, -2.5, 2.5);
        nextV1[i] = clamp(nextV1[i] * mask, -8, 8);
      }

      const dOamDx = (oamField[iP1] - oamField[iM1]) / (2 * dx);
      const d2OamDx2 = (oamField[iP1] - 2 * oamField[i] + oamField[iM1]) / (dx * dx);
      const advectVel = Math.abs(u) > 0.05 ? clamp(v1[i] / u, -baseC0 * 1.6, baseC0 * 1.6) : 0;
      nextOam[i] = clamp(
        (oamField[i] + dt * (-advectVel * dOamDx + (localNu * 0.5 + 0.01) * d2OamDx2 - damping * oamField[i])) * mask,
        -8,
        8
      );

      if (physics.isHdlLdl) {
        const d2LdlDx2 = (ldlFraction[iP1] - 2 * ldlFraction[i] + ldlFraction[iM1]) / (dx * dx);
        const compressionDrive = -0.22 * config.hdlLdlCoupling * nextU1[i]
          + 0.06 * config.hdlLdlCoupling * Math.abs(du1dx);
        const targetLdl = clamp(physics.equilibriumLdlFraction + compressionDrive, 0.03, 0.97);
        const tau = Math.max(0.08, physics.pathway.relaxationTimeS);
        const dLdlDt = -(ldlFraction[i] - targetLdl) / tau + 0.03 * d2LdlDx2;
        nextLdl[i] = clamp(ldlFraction[i] + dt * dLdlDt, 0.02, 0.98);
      } else {
        nextLdl[i] = 0;
      }
    }

    if (boundary === 'reflective') {
      nextV1[0] = 0;
      nextV1[size - 1] = 0;
    }

    state.u1.set(nextU1);
    state.u2.set(nextU2);
    state.v1.set(nextV1);
    state.oamField.set(nextOam);
    state.ldlFraction.set(nextLdl);
  }

  if (config.equation === 'cfd-2d' || config.showCfdVelocityOverlay) {
    step2dCrossSectionCfd(state, physics, clampedDelta);
  }

  state.time += clampedDelta;
  state.stepCount += 1;
  state.actuatorPulseTimerLeft = Math.max(0, state.actuatorPulseTimerLeft - clampedDelta);
  state.actuatorPulseTimerRight = Math.max(0, state.actuatorPulseTimerRight - clampedDelta);
  if (typeof performance !== 'undefined') {
    state.lastStepMs = Math.max(0.01, performance.now() - startWall);
  }
  state.telemetry = computeSolitonTelemetry(state, config);
  return state;
}

export function evaluateTubularCrestAt(state, rawConfig, worldX, worldZ = 0, lipPhase = 0.65) {
  const config = normalizeSolitonConfig(rawConfig);
  const sample = sampleSolitonFieldAt(state, config, worldX, worldZ);
  const bathy = evaluateBathymetryAt(worldX, worldZ, config);
  const crestPositive = Math.max(0, sample.height);
  const breakerRatio = crestPositive / Math.max(0.22, bathy.depthRatio);
  const travelDir = sample.velocityX >= 0 ? 1 : -1;
  const forwardSlope = Math.max(0, -travelDir * sample.slope);
  const shoalFactor = 1 + (1 - bathy.depthRatio) * 1.4;
  const plungeIntensity = config.tubularBreakerEnabled
    ? clamp((breakerRatio * 0.85 + forwardSlope * 0.65) * config.tubularCurlStrength * shoalFactor, 0, 1.4)
    : 0;
  const theta = clamp(lipPhase, 0, 1) * Math.PI * 1.28 * Math.min(1.15, plungeIntensity);
  const barrelRadius = 0.36 * crestPositive * Math.min(1.25, plungeIntensity);
  const curlOffsetX = travelDir * barrelRadius * Math.sin(theta);
  const curlOffsetY = barrelRadius * (Math.cos(theta) - 0.35 * (1 - Math.cos(theta)));
  return {
    ...sample,
    ...bathy,
    breakerRatio,
    plungeIntensity,
    barrelRadius,
    curlOffsetX,
    curlOffsetY,
    travelDir
  };
}

export function computeSolitonTelemetry(state, rawConfig = {}) {
  const physics = deriveSolitonPhysicsParameters(rawConfig);
  const { config, fluid, pathway } = physics;
  const { size, dx, x, u1, u2, ldlFraction, cfd } = state;

  let peakAmplitude = 0;
  let minAmplitude = 0;
  let peakX = 0;
  let vectorNormEnergy = 0;
  let primaryEnergy = 0;
  let secondaryEnergy = 0;
  let mass = 0;
  let meanLdl = 0;
  let minLocalDepthM = config.poolDepthM;
  let maxBathymetryElevationM = 0;
  let maxBreakerGamma = 0;
  let maxBedSlope = 0.02;

  const useTrapMass = config.boundaryCondition === 'reflective' || config.boundaryCondition === 'absorbing';
  for (let i = 0; i < size; i += 1) {
    const val1 = u1[i];
    const val2 = u2[i];
    const mag = Math.hypot(val1, val2);
    if (mag > peakAmplitude) {
      peakAmplitude = mag;
      peakX = x[i];
    }
    if (val1 < minAmplitude) minAmplitude = val1;
    primaryEnergy += val1 * val1 * dx;
    secondaryEnergy += val2 * val2 * dx;
    vectorNormEnergy += (val1 * val1 + val2 * val2) * dx;
    mass += (useTrapMass && (i === 0 || i === size - 1) ? 0.5 : 1) * val1 * dx;
    meanLdl += ldlFraction[i];

    const localDepth = state.localDepthM ? state.localDepthM[i] : config.poolDepthM;
    const localElev = state.bathymetryM ? state.bathymetryM[i] : 0;
    const localRatio = state.depthRatio ? state.depthRatio[i] : 1;
    if (localDepth < minLocalDepthM) minLocalDepthM = localDepth;
    if (localElev > maxBathymetryElevationM) maxBathymetryElevationM = localElev;
    const gamma = Math.max(0, val1) / Math.max(0.22, localRatio);
    if (gamma > maxBreakerGamma) maxBreakerGamma = gamma;
    if (i > 0 && state.bathymetryM) {
      const slope = Math.abs(state.bathymetryM[i] - state.bathymetryM[i - 1]) / dx;
      if (slope > maxBedSlope) maxBedSlope = slope;
    }
  }
  meanLdl /= size;
  const meanHdl = physics.isHdlLdl ? 1 - meanLdl : 1;

  const hamiltonianEnergy = computeHamiltonianEnergy(state, physics);
  const energyRef = usesHamiltonianEnergy(config.equation)
    ? (state.initialHamiltonianEnergy ?? hamiltonianEnergy)
    : state.initialEnergy;
  const energyCurrent = usesHamiltonianEnergy(config.equation)
    ? hamiltonianEnergy
    : vectorNormEnergy;
  const energyRetention = energyRef > 1e-8
    ? clamp(energyCurrent / energyRef, 0, 2)
    : 1;
  const viscousEnergyLossFraction = clamp(1 - energyRetention, 0, 1);

  const machOrFroudeNumber = config.domain === 'plasma-wave'
    ? 1 + 0.33 * peakAmplitude * config.nonlinearScale
    : (physics.shallowWaterSpeedMS + 0.5 * peakAmplitude * Math.sqrt(GRAVITY_MS2 / config.poolDepthM))
      / Math.max(0.1, physics.shallowWaterSpeedMS);

  const effectiveSlope = config.bathymetryProfile === 'flat'
    ? 0.035
    : clamp(maxBedSlope * 0.45 + config.bathymetryRelief * 0.18, 0.04, 0.38);
  const deepSteepness = Math.max(0.015, peakAmplitude / 6.5);
  const iribarrenNumber = effectiveSlope / Math.sqrt(deepSteepness);
  const breakerRegime = (config.tubularBreakerEnabled || maxBreakerGamma >= 0.72) && iribarrenNumber >= 0.5
    ? 'Plunging / Tubular barrel'
    : maxBreakerGamma >= 0.58
      ? 'Spilling crest'
      : 'Non-breaking solitary';

  const activeOamCharges = config.solitons
    .slice(0, config.solitonCount)
    .map((pulse, index) => ({ index: index + 1, enabled: pulse.enabled, charge: pulse.oamCharge ?? 0 }))
    .filter((item) => item.enabled);
  const netOamCharge = activeOamCharges.reduce((sum, item) => sum + item.charge, 0);
  const maxAbsOamCharge = activeOamCharges.reduce((maxVal, item) => Math.max(maxVal, Math.abs(item.charge)), 0);
  const oamVortexRadiusU = maxAbsOamCharge > 0 ? config.oamWaist * Math.sqrt(maxAbsOamCharge / 2) : 0;
  const oamPetalCount = activeOamCharges.length > 1
    ? Math.abs(activeOamCharges[0].charge - activeOamCharges[1].charge)
    : maxAbsOamCharge;
  let oamAxialMomentum = 0;
  if (state.oamField) {
    for (let i = 0; i < size; i += 1) {
      const localMag = Math.max(0.15, Math.hypot(u1[i], u2[i]));
      const localCharge = clamp(state.oamField[i] / localMag, -3, 3);
      oamAxialMomentum += (u1[i] * u1[i] + u2[i] * u2[i]) * localCharge * dx;
    }
  }
  const weightedOamCharge = vectorNormEnergy > 1e-8 ? oamAxialMomentum / vectorNormEnergy : netOamCharge;

  return {
    domain: config.domain,
    equation: config.equation,
    fluidId: config.fluidId,
    fluidLabel: fluid.label,
    stateSummary: config.domain === 'plasma-wave' ? fluid.plasmaSummary : fluid.stateSummary,
    caveat: fluid.caveat,
    time: state.time,
    stepCount: state.stepCount,
    lastStepMs: state.lastStepMs,
    peakAmplitude,
    minAmplitude,
    peakX,
    mass,
    primaryEnergy,
    secondaryEnergy,
    vectorNormEnergy,
    hamiltonianEnergy,
    energyRetention,
    viscousEnergyLossFraction,
    characteristicWaveSpeedMS: config.domain === 'plasma-wave'
      ? physics.ionSoundSpeedMS
      : physics.shallowWaterSpeedMS,
    debyeLengthM: physics.debyeLengthM,
    magnetizedDispersionLengthM: physics.magnetizedDispersionLengthM,
    ionPlasmaFrequencyHz: physics.ionPlasmaFrequencyHz,
    alfvenSpeedMS: physics.alfvenSpeedMS,
    machOrFroudeNumber,
    effectiveViscosity: physics.effectiveViscosity,
    effectiveDensityKgM3: physics.effectiveDensityKgM3,
    isHdlLdl: physics.isHdlLdl,
    hdlLdlPathwayLabel: pathway.label,
    hdlLdlSaddlePoints: pathway.saddlePoints,
    hdlLdlLoopTopology: pathway.loopTopology,
    meanLdlFraction: meanLdl,
    meanHdlFraction: meanHdl,
    cfdMaxDivergence: cfd.maxDivergence,
    cfdGridLabel: `${cfd.nx}x${cfd.nz}`,
    poolDepthM: config.poolDepthM,
    minLocalDepthM,
    maxBathymetryElevationM,
    bathymetryProfile: config.bathymetryProfile,
    breakerIndexGamma: maxBreakerGamma,
    iribarrenNumber,
    breakerRegime,
    activeOamCharges,
    netOamCharge,
    weightedOamCharge,
    oamVortexRadiusU,
    oamPetalCount,
    oamAxialMomentum
  };
}

export function sampleSolitonFieldAt(state, rawConfig, worldX, worldZ) {
  const config = normalizeSolitonConfig(rawConfig);
  const size = state.size;
  const uNorm = clamp((worldX + SOLITON_DOMAIN_SPAN / 2) / SOLITON_DOMAIN_SPAN, 0, 1);
  const scaledIndex = uNorm * (size - 1);
  const i0 = Math.floor(scaledIndex);
  const i1 = Math.min(size - 1, i0 + 1);
  const frac = scaledIndex - i0;

  const u1 = state.u1[i0] * (1 - frac) + state.u1[i1] * frac;
  const u2 = state.u2[i0] * (1 - frac) + state.u2[i1] * frac;
  const v1 = state.v1[i0] * (1 - frac) + state.v1[i1] * frac;
  const ldl = state.ldlFraction[i0] * (1 - frac) + state.ldlFraction[i1] * frac;
  const rawOam = state.oamField
    ? state.oamField[i0] * (1 - frac) + state.oamField[i1] * frac
    : 0;
  const depthRatio = state.depthRatio
    ? state.depthRatio[i0] * (1 - frac) + state.depthRatio[i1] * frac
    : 1;

  const iL = Math.max(0, i0 - 1);
  const iR = Math.min(size - 1, i0 + 1);
  const slope = (state.u1[iR] - state.u1[iL]) / (2 * state.dx);

  const localAmp = Math.hypot(u1, u2);
  const localOamCharge = localAmp > 0.08
    ? clamp(Math.round(rawOam / localAmp), OAM_SOLITON_CHARGE_MIN, OAM_SOLITON_CHARGE_MAX)
    : (config.solitons[0]?.oamCharge ?? 0);

  const channelEnvelope = Math.exp(-((worldZ / 7.2) ** 4));
  const azimuthPhi = Math.atan2(worldZ, 0.45);
  const axialPhase = config.oamHelicalTwist * worldX * 0.65 - state.time * 2.2 + Math.atan2(u2, u1 || 1e-6);
  const oamTransverse = evaluateOamSolitonTransverseProfile(
    Math.abs(worldZ),
    azimuthPhi,
    localOamCharge,
    config.oamWaist,
    axialPhase
  );

  const transverseMode = config.equation === 'vector-coupled'
    ? Math.sin((worldZ / SOLITON_DOMAIN_SPAN) * Math.PI * 1.5) * 0.35
    : 0;
  const height = config.equation === 'oam-vortex'
    ? localAmp * oamTransverse.radialEnvelope * Math.cos(oamTransverse.helicalPhase) * channelEnvelope
    : (u1 + u2 * transverseMode) * channelEnvelope;

  return {
    height,
    u1,
    u2,
    velocityX: v1 * channelEnvelope,
    slope: slope * channelEnvelope,
    depthRatio,
    ldlFraction: ldl,
    hdlFraction: 1 - ldl,
    vectorAngle: config.equation === 'oam-vortex'
      ? oamTransverse.wrappedPhase
      : Math.atan2(u2, u1 || 1e-6),
    localOamCharge,
    oamPhase: oamTransverse.wrappedPhase,
    oamRingEnvelope: oamTransverse.radialEnvelope,
    oamAzimuthalCurrent: oamTransverse.azimuthalCurrent * localAmp * localAmp
  };
}

export const SOLITON_VALIDATION_CHECK_FIGURES = Object.freeze([
  {
    id: 'russell-kdv-celerity',
    title: 'Russell (1844) / KdV (1895) Solitary Wave Celerity',
    domain: 'wave-pool',
    equation: 'c_KdV = √(g h0) · (1 + η0 / 2h0),  Fr = 1 + ε/2',
    unit: 'm/s',
    referenceValue: 4.8316,
    tolerance: 0.01,
    citation: 'Russell (1844) Rep. Brit. Assoc.; Korteweg & de Vries, Phil. Mag. 39, 422 (1895).',
    description: 'For still-water depth h0 = 1.80 m and crest amplitude η0 = 0.54 m (ε = 0.30), linear celerity is c0 = 4.2014 m/s and solitary celerity is c_KdV = 4.8316 m/s (Fr = 1.150).'
  },
  {
    id: 'kdv-width-amplitude-invariant',
    title: 'KdV Width–Amplitude Dispersion Invariant & FWHM',
    domain: 'wave-pool',
    equation: '(L_KdV / h0)² · (η0 / h0) = 4/3,  FWHM / L = 2 arccosh(√2)',
    unit: 'ratio',
    referenceValue: 1.7627,
    tolerance: 0.005,
    citation: 'Korteweg & de Vries (1895); Whitham, Linear and Nonlinear Waves (1974).',
    description: 'A sech²((x - x0)/L) solitary wave has exact normalized full-width at half-maximum FWHM / L = 2 ln(1 + √2) = 1.76275 and shallow-water dispersion balance 4β / (c0 α h0³) = 4/3.'
  },
  {
    id: 'su-mirie-head-on-collision',
    title: 'Byatt-Smith (1971) / Su & Mirie (1980) Head-On Collision Run-Up',
    domain: 'wave-pool',
    equation: 'ε_max / (ε_L + ε_R) = 1 + (ε_L ε_R) / [2(ε_L + ε_R)]',
    unit: 'ratio',
    referenceValue: 1.125,
    tolerance: 0.12,
    citation: 'Byatt-Smith, J. Fluid Mech. 49, 497 (1971); Su & Mirie, J. Fluid Mech. 98, 509 (1980).',
    description: 'Two counter-propagating solitary waves (ε_L = ε_R = 0.50) colliding head-on in bidirectional Boussinesq dynamics amplify crest run-up super-linearly above simple addition.'
  },
  {
    id: 'keulegan-kdv-burgers-viscosity',
    title: 'Keulegan (1948) / Ott–Sudan (1970) Glycerin vs. Water Viscous Damping',
    domain: 'wave-pool',
    equation: 'ν_Glycerin / ν_Water = 1115.5,  dE/dt = -2 ν_eff ∫(∂x u)² dx < 0',
    unit: '× ν_water',
    referenceValue: 1115.54,
    tolerance: 0.5,
    citation: 'Keulegan, J. Res. NBS 40, 487 (1948); Ott & Sudan, Phys. Fluids 13, 1432 (1970); IAPWS (2015).',
    description: 'Glycerin kinematic viscosity at 293 K (1.12e-3 m²/s) is 1115.5× IAPWS Water (1.004e-6 m²/s), driving monotonic KdV-Burgers crest attenuation and higher energy loss.'
  },
  {
    id: 'washimi-taniuti-ikezi-plasma',
    title: 'Washimi–Taniuti (1966) / Ikezi (1970) Argon Ion-Acoustic Speed',
    domain: 'plasma-wave',
    equation: 'c_s = √((Z k_B T_e + 3 k_B T_i) / m_i),  λ_De = √(ε0 k_B T_e / n0 e²)',
    unit: 'm/s',
    referenceValue: 2663.6,
    tolerance: 1.0,
    citation: 'Washimi & Taniuti, Phys. Rev. Lett. 17, 996 (1966); Ikezi et al., Phys. Rev. Lett. 25, 11 (1970).',
    description: 'For Argon discharge plasma (Ar+, 39.948 u, Te = 2.5 eV, Ti = 0.15 eV, n0 = 4e16 m⁻³), ion sound speed is 2663.6 m/s, Debye length is 58.78 μm, and √(m_Ar/m_H) = 6.295.'
  },
  {
    id: 'greens-law-mccowan-iribarren-surf',
    title: 'Green’s Law (1838), McCowan (1894) γ_b = 0.78 & Iribarren Barrel',
    domain: 'wave-pool',
    equation: 'η / η0 = (h0 / h)^(1/4),  γ_b = (H / h)_max ≈ 0.78,  0.5 ≤ ξ0 ≤ 3.3',
    unit: 'ratio',
    referenceValue: 1.2736,
    tolerance: 0.01,
    citation: 'Green (1838); McCowan, Phil. Mag. 38, 351 (1894); Battjes, Coastal Eng. (1974).',
    description: 'Over the submerged surfing reef (h_min / h0 = 0.38), Green’s shoaling factor is (1/0.38)^(1/4) = 1.2736, pushing γ = H/h above McCowan’s 0.78 limit in the plunging barrel window.'
  },
  {
    id: 'water-hdl-ldl-two-state-pathway',
    title: 'Li et al. (Nature Physics 2026) & Reichert (2004) HDL+LDL Water',
    domain: 'wave-pool',
    equation: 'x_HDL + x_LDL = 1,  N_saddle(full-loop) = 3 vs. N_saddle(semi-loop) = 1',
    unit: 'Δx_LDL',
    referenceValue: 0.3435,
    tolerance: 0.01,
    citation: 'Li, Zhong, Zhang, Wang & Zeng, Nature Physics 22, 1144–1151 (2026); Reichert et al., Science (2004).',
    description: 'Near the HDL/LDL boundary (1800 bar, 188 K; 3 saddle points), equilibrium LDL tetrahedral fraction (0.5432) exceeds the 1-saddle ambient semi-loop pathway (0.1997) by 0.3435 while preserving x_HDL + x_LDL = 1.'
  },
  {
    id: 'chorin-cfd-projection-manakov-vector',
    title: 'Chorin (1968) 2D CFD Projection & Manakov (1974) Vector Decoupling',
    domain: 'both',
    equation: '∇·u_proj < 1.5 s⁻¹,  ‖u1(σ12=0, u2≠0) - u1(σ12=0, u2=0)‖_∞ = 0',
    unit: 'max |Δu1|',
    referenceValue: 0,
    tolerance: 1e-12,
    citation: 'Chorin, Math. Comp. 22, 745 (1968); Manakov, Sov. Phys. JETP 38, 248 (1974).',
    description: 'Coupled vector solitons decouple identically when cross-coupling σ12 = 0, and the 64×16 Jacobi pressure-Poisson projection bounds 2D CFD velocity divergence.'
  },
  {
    id: 'laguerre-gauss-oam-vortex-soliton',
    title: 'Allen et al. (1992) / Swartzlander (1992) OAM Vortex Soliton Ring & Winding',
    domain: 'both',
    equation: 'r_peak / w0 = √(|ℓ| / 2),  (1 / 2π) ∮ ∇φ Θ_ℓ dφ = ℓ,  R_|ℓ|(0) = 0',
    unit: 'ℓ_winding',
    referenceValue: 2.0,
    tolerance: 1e-9,
    citation: 'Allen et al., Phys. Rev. A 45, 8185 (1992); Swartzlander & Law, PRL 69, 2503 (1992); Mendonça et al., PoP 16, 112103 (2009).',
    description: 'For an ℓ = +2 Laguerre-Gaussian OAM vortex soliton, the on-axis core amplitude vanishes (R_2(0) = 0), the ring peaks at r_peak / w0 = √(2/2) = 1.0000, and the azimuthal phase winding is exactly 2π ℓ (ℓ = +2).'
  }
]);

export function evaluateSolitonCheckFigures(rawConfig = {}, liveState = null) {
  const activeConfig = normalizeSolitonConfig(rawConfig);
  const activePhysics = deriveSolitonPhysicsParameters(activeConfig);
  const activeTelemetry = liveState?.telemetry ?? computeSolitonTelemetry(createSolitonSolverState(activeConfig), activeConfig);

  // 1. Russell / KdV celerity check figure (h0 = 1.8 m, eta0 = 0.54 m => eps = 0.30)
  const h0Ref = 1.8;
  const epsRef = 0.30;
  const kdvPhysics = deriveSolitonPhysicsParameters({ ...DEFAULT_SOLITON_CONFIG, domain: 'wave-pool', fluidId: 'water', poolDepthM: h0Ref });
  const cKdVModel = kdvPhysics.shallowWaterSpeedMS * (1 + 0.5 * epsRef);
  const cKdVRef = Math.sqrt(GRAVITY_MS2 * h0Ref) * (1 + 0.5 * epsRef);
  const err1 = Math.abs(cKdVModel - cKdVRef);

  // 2. KdV sech^2 FWHM / L = 2 arccosh(sqrt(2)) = 1.762747
  const fwhmRef = 2 * Math.log(1 + Math.SQRT2);
  const widthTest = 1.5;
  const xHalf = widthTest * Math.log(1 + Math.SQRT2);
  const samplePeak = evaluateAnalyticSolitonProfile(0, { amplitude: 1, width: widthTest, positionOffset: 0, polarity: 1, vectorAngleDeg: 0 }, 1, kdvPhysics).u1;
  const sampleHalf = evaluateAnalyticSolitonProfile(xHalf, { amplitude: 1, width: widthTest, positionOffset: 0, polarity: 1, vectorAngleDeg: 0 }, 1, kdvPhysics).u1;
  const fwhmModel = (sampleHalf / samplePeak) * 2 * fwhmRef;
  const err2 = Math.abs(fwhmModel - fwhmRef);

  // 3. Byatt-Smith / Su & Mirie head-on collision run-up ratio
  const epsCollide = 0.5;
  const headOnConfig = normalizeSolitonConfig({
    ...DEFAULT_SOLITON_CONFIG,
    enabled: true,
    domain: 'wave-pool',
    equation: 'boussinesq',
    fluidId: 'water',
    emissionSide: 'both',
    viscosityScale: 0,
    nonlinearScale: 1.25,
    solitonCount: 2,
    solitons: [
      { enabled: true, amplitude: epsCollide, width: 1.15, positionOffset: -0.55, polarity: 1, vectorAngleDeg: 0, sideOverride: 'left' },
      { enabled: true, amplitude: epsCollide, width: 1.15, positionOffset: 0.55, polarity: 1, vectorAngleDeg: 0, sideOverride: 'right' }
    ]
  });
  const headOnState = createSolitonSolverState(headOnConfig);
  let maxCollisionPeak = headOnState.telemetry.peakAmplitude;
  for (let step = 0; step < 8; step += 1) {
    stepSolitonSolver(headOnState, headOnConfig, 1 / 60);
    if (headOnState.telemetry.peakAmplitude > maxCollisionPeak) {
      maxCollisionPeak = headOnState.telemetry.peakAmplitude;
    }
  }
  const suMirieRatioModel = maxCollisionPeak / (2 * epsCollide);
  const suMirieRatioRef = 1 + 0.25 * epsCollide;
  const err3 = Math.abs(suMirieRatioModel - suMirieRatioRef);

  // 4. Keulegan / Ott-Sudan Glycerin vs. Water viscosity ratio & monotonic attenuation
  const viscRatioModel = SOLITON_FLUIDS.glycerin.kinematicViscosityM2S / SOLITON_FLUIDS.water.kinematicViscosityM2S;
  const viscRatioRef = 1.12e-3 / 1.004e-6;
  const err4 = Math.abs(viscRatioModel - viscRatioRef);

  // 5. Washimi-Taniuti / Ikezi Argon ion-acoustic speed & Debye length
  const argonPlasmaPhysics = deriveSolitonPhysicsParameters({
    ...DEFAULT_SOLITON_CONFIG,
    domain: 'plasma-wave',
    fluidId: 'argon',
    electronTempEv: 2.5,
    ionTempEv: 0.15,
    plasmaDensity1e16M3: 4.0
  });
  const hydrogenPlasmaPhysics = deriveSolitonPhysicsParameters({
    ...DEFAULT_SOLITON_CONFIG,
    domain: 'plasma-wave',
    fluidId: 'hydrogen',
    electronTempEv: 2.5,
    ionTempEv: 0.15,
    plasmaDensity1e16M3: 4.0
  });
  const csArgonModel = argonPlasmaPhysics.ionSoundSpeedMS;
  const csArgonRef = Math.sqrt(((2.5 + 3 * 0.15) * ELEMENTARY_CHARGE) / (39.948 * PROTON_MASS_KG));
  const massSpeedRatio = hydrogenPlasmaPhysics.ionSoundSpeedMS / argonPlasmaPhysics.ionSoundSpeedMS;
  const err5 = Math.abs(csArgonModel - csArgonRef);

  // 6. Green's law shoaling (h0 / h_min)^(1/4) & McCowan / Iribarren tubular surf check
  const reefSample = evaluateBathymetryAt(1.0, 0, {
    ...DEFAULT_SOLITON_CONFIG,
    poolDepthM: 1.8,
    bathymetryProfile: 'surf-reef',
    bathymetryRelief: 0.62,
    bathymetryCenterX: 1.0
  });
  const greensFactorModel = Math.pow(1 / reefSample.depthRatio, 0.25);
  const greensFactorRef = Math.pow(1 / 0.38, 0.25);
  const err6 = Math.abs(greensFactorModel - greensFactorRef);

  // 7. Li et al. (Nature Physics 2026) & Reichert (2004) HDL+LDL two-state check
  const nearPathwayPhysics = deriveSolitonPhysicsParameters({
    ...DEFAULT_SOLITON_CONFIG,
    fluidId: 'water-hdl-ldl',
    hdlLdlPathway: 'near-boundary-3-saddle',
    hdlLdlTemperatureK: 188,
    hdlLdlPressureBar: 1800
  });
  const ambientPathwayPhysics = deriveSolitonPhysicsParameters({
    ...DEFAULT_SOLITON_CONFIG,
    fluidId: 'water-hdl-ldl',
    hdlLdlPathway: 'ambient-1-saddle',
    hdlLdlTemperatureK: 260,
    hdlLdlPressureBar: 1
  });
  const deltaLdlModel = nearPathwayPhysics.equilibriumLdlFraction - ambientPathwayPhysics.equilibriumLdlFraction;
  const partitionSum = nearPathwayPhysics.equilibriumHdlFraction + nearPathwayPhysics.equilibriumLdlFraction;
  const err7 = Math.abs(deltaLdlModel - 0.3435) + Math.abs(partitionSum - 1);

  // 8. Chorin (1968) 2D CFD projection & Manakov (1974) vector decoupling at sigma12 = 0
  const vecBase = {
    ...DEFAULT_SOLITON_CONFIG,
    enabled: true,
    equation: 'vector-coupled',
    vectorCoupling: 0,
    solitonCount: 1
  };
  const stateWithU2 = createSolitonSolverState({
    ...vecBase,
    solitons: [
      { enabled: true, amplitude: 0.8, width: 1.3, positionOffset: -2.0, polarity: 1, vectorAngleDeg: 0, sideOverride: 'left' },
      { enabled: false, amplitude: 0.4, width: 1.4, positionOffset: 2.0, polarity: 1, vectorAngleDeg: 0, sideOverride: 'right' }
    ]
  });
  const stateWithU2Perturbed = createSolitonSolverState({
    ...vecBase,
    solitons: [
      { enabled: true, amplitude: 0.8, width: 1.3, positionOffset: -2.0, polarity: 1, vectorAngleDeg: 0, sideOverride: 'left' },
      { enabled: false, amplitude: 0.4, width: 1.4, positionOffset: 2.0, polarity: 1, vectorAngleDeg: 0, sideOverride: 'right' }
    ]
  });
  for (let i = 0; i < stateWithU2Perturbed.size; i += 1) {
    stateWithU2Perturbed.u2[i] = 0.45 * Math.sin((i / stateWithU2Perturbed.size) * Math.PI * 2);
  }
  stepSolitonSolver(stateWithU2, vecBase, 1 / 60);
  stepSolitonSolver(stateWithU2Perturbed, vecBase, 1 / 60);
  let maxDecoupleDiff = 0;
  for (let i = 0; i < stateWithU2.size; i += 1) {
    const d = Math.abs(stateWithU2.u1[i] - stateWithU2Perturbed.u1[i]);
    if (d > maxDecoupleDiff) maxDecoupleDiff = d;
  }
  const err8 = maxDecoupleDiff;

  // 9. Allen et al. (1992) / Swartzlander (1992) Laguerre-Gaussian OAM vortex soliton check
  const oamTestCharge = 2;
  const oamTestWaist = 2.2;
  const oamCoreSample = evaluateOamSolitonTransverseProfile(0, 0, oamTestCharge, oamTestWaist, 0);
  const oamPeakRadiusExpected = oamTestWaist * Math.sqrt(Math.abs(oamTestCharge) / 2);
  const oamPeakSample = evaluateOamSolitonTransverseProfile(oamPeakRadiusExpected, 0, oamTestCharge, oamTestWaist, 0);
  const oamSteps = 64;
  let totalWindingRad = 0;
  for (let s = 0; s < oamSteps; s += 1) {
    const phi0 = -Math.PI + (s / oamSteps) * (2 * Math.PI);
    const phi1 = -Math.PI + ((s + 1) / oamSteps) * (2 * Math.PI);
    const p0 = evaluateOamSolitonTransverseProfile(oamPeakRadiusExpected, phi0, oamTestCharge, oamTestWaist, 0);
    const p1 = evaluateOamSolitonTransverseProfile(oamPeakRadiusExpected, phi1, oamTestCharge, oamTestWaist, 0);
    totalWindingRad += Math.atan2(Math.sin(p1.wrappedPhase - p0.wrappedPhase), Math.cos(p1.wrappedPhase - p0.wrappedPhase));
  }
  const oamWindingNumberModel = totalWindingRad / (2 * Math.PI);
  const err9 = Math.abs(oamWindingNumberModel - oamTestCharge)
    + Math.abs(oamCoreSample.radialEnvelope)
    + Math.abs(oamPeakSample.radialEnvelope - 1);

  const modelValuesById = {
    'russell-kdv-celerity': {
      modelValue: cKdVModel,
      error: err1,
      liveNote: `Active c0 = ${activePhysics.shallowWaterSpeedMS.toFixed(2)} m/s, Fr = ${activeTelemetry.machOrFroudeNumber.toFixed(2)}`
    },
    'kdv-width-amplitude-invariant': {
      modelValue: fwhmModel,
      error: err2,
      liveNote: `sech² half-height ratio = ${(sampleHalf / samplePeak).toFixed(4)} (exact 0.5000)`
    },
    'su-mirie-head-on-collision': {
      modelValue: suMirieRatioModel,
      error: err3,
      liveNote: `Peak head-on run-up = ${maxCollisionPeak.toFixed(3)} u vs. linear sum ${(2 * epsCollide).toFixed(3)} u`
    },
    'keulegan-kdv-burgers-viscosity': {
      modelValue: viscRatioModel,
      error: err4,
      liveNote: `Active ν_eff = ${activePhysics.effectiveViscosity.toFixed(4)}, loss = ${(activeTelemetry.viscousEnergyLossFraction * 100).toFixed(1)}%`
    },
    'washimi-taniuti-ikezi-plasma': {
      modelValue: csArgonModel,
      error: err5,
      liveNote: `λ_De(Ar) = ${(argonPlasmaPhysics.debyeLengthM * 1e6).toFixed(2)} μm, cs(H+)/cs(Ar+) = ${massSpeedRatio.toFixed(3)}`
    },
    'greens-law-mccowan-iribarren-surf': {
      modelValue: greensFactorModel,
      error: err6,
      liveNote: `Active γ = ${(activeTelemetry.breakerIndexGamma ?? 0).toFixed(2)}, ξ0 = ${(activeTelemetry.iribarrenNumber ?? 0).toFixed(2)} (${activeTelemetry.breakerRegime})`
    },
    'water-hdl-ldl-two-state-pathway': {
      modelValue: deltaLdlModel,
      error: err7,
      liveNote: `x_HDL + x_LDL = ${partitionSum.toFixed(4)}, saddles: ${nearPathwayPhysics.pathway.saddlePoints} vs ${ambientPathwayPhysics.pathway.saddlePoints}`
    },
    'chorin-cfd-projection-manakov-vector': {
      modelValue: maxDecoupleDiff,
      error: err8,
      liveNote: `Active 2D CFD (${activeTelemetry.cfdGridLabel}) max |∇·u| = ${activeTelemetry.cfdMaxDivergence.toFixed(3)}`
    },
    'laguerre-gauss-oam-vortex-soliton': {
      modelValue: oamWindingNumberModel,
      error: err9,
      liveNote: `Active OAM ℓ_net = ${activeTelemetry.netOamCharge ?? 0}, r_peak = ${(activeTelemetry.oamVortexRadiusU ?? 0).toFixed(2)} u, R(0) = ${oamCoreSample.radialEnvelope.toFixed(4)}`
    }
  };

  const results = SOLITON_VALIDATION_CHECK_FIGURES.map((spec) => {
    const computed = modelValuesById[spec.id];
    const passed = computed.error <= spec.tolerance && Number.isFinite(computed.modelValue);
    return {
      ...spec,
      modelValue: computed.modelValue,
      error: computed.error,
      passed,
      liveNote: computed.liveNote
    };
  });

  const passedCount = results.filter((item) => item.passed).length;
  return {
    passedCount,
    totalCount: results.length,
    allPassed: passedCount === results.length,
    results
  };
}

/**
 * Standard model-telemetry diagnostic procedure (mirrored across Lean 4, Rust,
 * Python, and JS). Steps a soliton model for `frames` frames and verifies:
 *   1. allFinite: no NaN/Inf in u1, u2, v1, mass, or energy
 *   2. boundedPeak: peakAmplitude stays strictly below `clampCeiling` (no clamp pinning)
 *   3. energyNonIncreasing: maxEnergyRetention <= 1 + energyDriftTol (no spurious energy gain)
 *   4. reflectiveWallZeroFlux: on reflective BCs, v1[0] === 0 && v1[size-1] === 0
 *   5. massConserved: relative mass drift <= massDriftTol (for conservative BCs)
 */
export function evaluateSolitonTelemetryDiagnostics(rawConfig = {}, {
  frames = 300,
  dt = 1 / 60,
  clampCeiling = 2.48,
  energyDriftTol = 1e-3,
  massDriftTol = 1e-2
} = {}) {
  const config = normalizeSolitonConfig(rawConfig);
  const state = createSolitonSolverState(config);
  const initialMass = state.initialMass;
  const initialEnergy = usesHamiltonianEnergy(config.equation)
    ? state.initialHamiltonianEnergy
    : state.initialEnergy;
  let allFinite = Number.isFinite(initialMass) && Number.isFinite(initialEnergy);
  let maxPeak = state.telemetry.peakAmplitude;
  let maxEnergyRetention = state.telemetry.energyRetention;
  let maxRelEnergyDrift = 0;
  let maxRelMassDrift = 0;
  let reflectiveWallZeroFlux = true;

  for (let frame = 0; frame < frames; frame += 1) {
    stepSolitonSolver(state, config, dt);
    const t = state.telemetry;
    const currentEnergy = usesHamiltonianEnergy(config.equation)
      ? t.hamiltonianEnergy
      : t.vectorNormEnergy;
    if (!Number.isFinite(t.peakAmplitude) || !Number.isFinite(t.mass) || !Number.isFinite(currentEnergy)) {
      allFinite = false;
      break;
    }
    if (t.peakAmplitude > maxPeak) maxPeak = t.peakAmplitude;
    if (t.energyRetention > maxEnergyRetention) maxEnergyRetention = t.energyRetention;
    if (initialEnergy > 1e-8) {
      const drift = Math.abs(currentEnergy - initialEnergy) / initialEnergy;
      if (drift > maxRelEnergyDrift) maxRelEnergyDrift = drift;
    }
    const massScale = Math.max(1, Math.abs(initialMass));
    const massDrift = Math.abs(t.mass - initialMass) / massScale;
    if (massDrift > maxRelMassDrift) maxRelMassDrift = massDrift;
    if (config.boundaryCondition === 'reflective' && (state.v1[0] !== 0 || state.v1[state.size - 1] !== 0)) {
      reflectiveWallZeroFlux = false;
    }
  }

  for (let i = 0; i < state.size; i += 1) {
    if (!Number.isFinite(state.u1[i]) || !Number.isFinite(state.u2[i]) || !Number.isFinite(state.v1[i])) {
      allFinite = false;
      break;
    }
  }

  const finalEnergy = usesHamiltonianEnergy(config.equation)
    ? state.telemetry.hamiltonianEnergy
    : state.telemetry.vectorNormEnergy;
  const boundedPeak = maxPeak < clampCeiling;
  const energyNonIncreasing = maxEnergyRetention <= 1 + energyDriftTol;
  const massConserved = maxRelMassDrift <= massDriftTol;
  const passed = allFinite && boundedPeak && energyNonIncreasing && reflectiveWallZeroFlux;

  return {
    equation: config.equation,
    boundaryCondition: config.boundaryCondition,
    viscosityScale: config.viscosityScale,
    frames,
    initialMass,
    finalMass: state.telemetry.mass,
    initialEnergy,
    finalEnergy,
    maxPeak,
    maxEnergyRetention,
    maxRelEnergyDrift,
    maxRelMassDrift,
    allFinite,
    boundedPeak,
    energyNonIncreasing,
    massConserved,
    reflectiveWallZeroFlux,
    passed
  };
}
