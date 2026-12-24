# `particlewavefluid` Simulation Accuracy & Performance Plan

**Status:** Active roadmap (sourced from `docs/signals-simultr-plan.md` and `docs/grassmannian-unification-applications-roadmap-paper.md` in the parent `sustainablefactory` repo)
**Scope:** `src/subwaysim2/` (React 19 + Vite 7 + Three.js, 19 simulators + `signals-simultr` WASM)

---

## Completed Foundation

- **Default Auto-WASM Backend (`819a9a8`):** `SignalsSimulatorProvider` auto-loads bundled `/wasm/signals-simultr/signals_simultr_bg.wasm` (`223K` `wasm-opt` release) via singleton promise with silent JS fallback, collapsible `Advanced WASM paths`, dynamic `[WASM]` / `[Remote]` / `[JS]` / `[Legacy JS]` model suffixes, and a `Backend` column in `AmplitudeGravitySim` comparison/optimization tables.
- **Turner Models `18a`/`18b` + 3-Mode Geometric Swirl (`3e272b8`, `52ce543`):** `turner-18a` (idx `21`, shader-gated `berry-gyro` only) and `turner-18b` (idx `22`, all 3 geometric modes) plus `effectiveGeometricSwirlModeIndex` across both init and per-frame uniforms.
- **Optional `CS-Yoshida4` + Boris Integrator (`f50cd94`):** Reusable pure-JS `src/lib/csYoshida4Integrator.js` (`3` force evals/step, forward-only symmetric Bateman half-step `exp(-gamma * dt)`, exact energy-preserving `borisRotateVelocity`), wired into `AmplitudeGravitySim` alongside `velocity-verlet` and analytic `keplerian`.

---

## 1. Authoritative Lean 4 `Signals.NavierStokes` Stack (`docs/grass*stokes*.md`)

Replace ad-hoc JS fluid/response approximations in `SubwaySim`, `FtleLabSim`, and `QuantumFluidSim` with our three zero-`sorry` Lean 4 modules and compiled Rust/WASM solvers described across the three `docs/grass*stokes*.md` papers:

| Module / Rust Solver | Exact Verified Capabilities & Check Figures | Target `particlewavefluid` Sim(s) |
| :--- | :--- | :--- |
| **`Signals.NavierStokes.PluckerFrame`** (`navier_stokes.rs`) | $4\times 2$ 1-jet Stiefel frame, Klein quadric $1/p_{01}^2$ cancellation, smooth Schubert chart transition $\Omega_0 \leftrightarrow \Omega_{02}$ across $\Sigma_1 = \{p_{01} = 0\}$, 2-spinor Clebsch Berry vorticity ($\omega_z \ne 0$, `clebsch_berry_curl_eq_vorticityZ`), Riccati tangent orthogonality, and **Bateman doubled anti-Hermitian viscous operator** (replaces Hermitian off-diagonal defect). | `SubwaySim`, `SimpleAttractorSim` (`plucker-vortex`), `QuantumFluidSim` |
| **`Signals.NavierStokes.Incompressible`** + **`IncompressibleDualSchubertSolver2D`** | Annihilates osmotic Channel 2 ($\nabla\rho = \mathbf{0} \implies \mathrm{Ch.\,2} = 0$), separates raw ISF spin-tension from classical NS, proves 2D **Taylor–Green**, 2D **Lamb–Oseen**, plane **Poiseuille**, and 3D **Beltrami/ABC** PDEs. Baseline `step_rk2` reaches $L^2 = 4.27\times 10^{-8}$ (`5.78e-10` TG); **`step_bateman_if4`** reaches **`1.58e-15`** (**`366,733×` gain**), $\max\|\nabla\cdot\mathbf{v}\| = 3.22\times 10^{-15}$, escaping $\nu k_{\max}^2 \Delta t = 2.56 > 2$ CFL (`qfim_fs_ratio_residual = 0.0`). | `SubwaySim` (`dual-schubert-ns`), `FtleLabSim` (`dual-schubert-qfim`), `SimpleAttractorSim` |
| **`Signals.NavierStokes.Compressible`** + **`CompressibleNskDualSchubertSolver1D`** | Proves 3D viscous dissipation positivity ($\Phi_{\mathrm{visc}} \ge 0$), exact **Korteweg capillary stress divergence** ($-\frac{\rho}{m}\partial_x Q = \partial_x K_{xx}$), **Bresch–Desjardins Dual-Schubert QFIM split** ($v_\pm = v \pm \nu\rho_x/\rho$), unified **Bogoliubov–Korteweg–Stokes** dispersion (`Signals.DDF.standardBogoliubovPhaseVelSq` at $\delta = 0$), Rankine–Hugoniot jump, and **Cole–Hopf viscous Burgers tanh shock**. Runtime drifts: mass `8.88e-16` (`7.07e-16` OSID), momentum `2.08e-17`, BD `1.73e-18` (`6.78e-21`), damping match **`0.0317%`**, 3-param `(c_s², κ_K, δ)` weak-form `G-SHP-OSID` **`65.5×`** noisy gain. | `SubwaySim` (compressible/shock modes), `QuantumFluidSim` (`Euler–Korteweg`), `RailHeatSim` |
| **`Signals.SatoNavierStokesYoshida`** (`sato_ns_yoshida.rs`) | Integrates `PlabicGrKNSolver`, `AKNS`, `Bateman-IF4`, `Yoshida4`, and 3D `NormedTensorGaussianSplat3D` curl vortex ($\sigma^2(t) = \sigma_0^2 + 2\nu t$, `1.91e-17` PDE err, exact $\nabla\cdot\mathbf{v}=0$). | `SubwaySim`, `OamSolitonSim`, `FrcFusionSim`, `SpaceTieAcceleratorSim` |

> **Epistemic Boundary (`Signals.Pending.DualSchubertNavierStokesPendingBoundary`):** Formal Schubert chart transitions, exact 2D/3D analytical flows, Korteweg/Bresch–Desjardins identities, and 1D Cole–Hopf linearization do **not** claim Clay Millennium 3D global regularity, 3D Hirota linearization, turbulence closure validation, or laboratory PIV/DDF calibration. Expose all `particlewavefluid` NS modes with clear analytical/benchmark provenance.

### WASM Integration Target (`src/signals-simultr/src/wasm_api.rs`)

Wrap the existing pure-Rust solvers directly (zero reimplementation in JS):
- `simultr_ns_incompressible_step_bateman_if4(...)` → `IncompressibleDualSchubertSolver2D::step_bateman_if4`
- `simultr_ns_compressible_nsk_step(...)` → `CompressibleNskDualSchubertSolver1D`
- `simultr_ns_dual_schubert_audit_json()` → parity check against `Signals.NavierStokes` (`14/14` Rust tests, `20/20` SymPy proofs)

---

## 2. Authoritative Lean 4 N-Soliton Implementations (`Signals.SatoGrassmannian` & `Signals.SolitonBus`)

Replace ad-hoc JS wave/soliton approximations in `OamSolitonSim`, `QuantumFluidSim`, `WaveInterferenceSim`, `SubwaySim`, and `QuantumCircuitSim` with our two machine-checked N-soliton families (zero `sorry` in Lean 4, compiled Rust/WASM cores):

### 2A. Integrable Continuum N-Soliton Solvers (`Signals.SatoGrassmannian`, `sato_grassmannian.rs`)

11 Lean 4 modules (`Base`, `RieszSchauder`, `CircleL2`, `Gr24Truncation`, `KPFlow`, `HirotaKP`, `KP2Nonlinear`, `PDESolver`, `LaxPair`, `AKNS`, `SchubertQFIM`), `8/8` Rust unit tests, `9/9` `pytest`, and `17` exact SymPy proofs:

| Solver / Module | Exact Verified Capabilities & Check Figures | Target `particlewavefluid` Sim(s) |
| :--- | :--- | :--- |
| **`PlabicGr24Solver` & `PlabicGrKNSolver`** (`sato_grassmannian.rs`) | Overflow-proof Boltzmann log-sum-exp cumulants (up to 6th order; finite at `(100, -50, 20)`). Exact Kodama–Williams $\mathrm{Gr}_{\ge 0}(k,n)$ **`KP-II` N-soliton webs** (`kp2_residual = 3.11e-15`, `< 5e-15` for $\mathrm{Gr}_{>0}(2,5)$ / $\mathrm{Gr}_{>0}(3,6)$, **`~27×–80×` speedup** vs. 600-step 2D `RK4`) and Hirota **`KdV` 1-, 2-, 3-, & arbitrary N-soliton trains** (`kdvNSolitonTau_pos_and_y_invariant`, **`~24×–79×`** vs. `RK4`). | `WaveInterferenceSim`, `SubwaySim` (analytic shock/soliton benchmarks), `OamSolitonSim` |
| **Baker–Akhiezer Lax Pair (`LaxPair.lean`)** | Exact $B_2$/$B_3$ Lax equations (fixing the chat's `+6 z k³ S₂ T - 4 k⁴ S₂ T²` $\partial_x^3\psi$ coefficient): `lax_b2 = 1.11e-16`, `lax_b3 = 4.97e-16`. | `OamSolitonSim`, `WaveInterferenceSim` |
| **`AKNS` Solitons (`AKNS.lean`)** | Exact $2\times 2$ zero-curvature equivalence (`akns_zero_curvature_iff`), focusing **`NLS` bright soliton** (`akns_bright = 2.48e-16`), and defocusing **`GPE` dark soliton** (`akns_dark = 2.29e-16`) — ideal exact analytical reference beside `QuantumFluidSim`'s split-step Fourier `GPE`. | `QuantumFluidSim`, `OamSolitonSim` |
| **6-Channel Dual-Schubert `QFIM` (`SchubertQFIM.lean`)** | Proves $F_Q = 4\,g_{\mathrm{FS}}$ (`qfim_res = 0.0`), 3-channel Plücker–Madelung split, and additive 6-channel $\mathrm{Gr}_{\mathbb{C}}(2,4)\times\mathrm{Gr}_{\mathbb{C}}(2,4)^\vee$ decomposition. | `FtleLabSim`, `QuantumFluidSim`, `TwistorSpinorTrainer` |

> **Epistemic Boundary (`Signals.Pending.SatoRiemannSpectralPendingBoundary`):** Checked integrable PDE and `QFIM` identities prove exact mathematical consequences; they do **not** experimentally validate Sharoglazova–Klaers tunneling speeds, Proca photons, or lab realizations.

### 2B. Spiking & Classical Reversible Soliton Bus (`Signals.SolitonBus`, `lhat.rs` — `LHAT-v3`–`v5`)

From `docs/grassmannian-lhat-v3-v4-v5-spiking-photonic-soliton-bus-paper.md`:

| Primitive / Theorem | Verified Properties & Bounds | Target `particlewavefluid` Sim(s) |
| :--- | :--- | :--- |
| **`Fredkin` (`CSWAP`) & 8-Input Soliton Full Adder** (`LHAT-v5`) | `fredkinMap_hamming_weight_conserved` (photon/soliton count conservation); `solitonFullAdder_correct` proved across all 8 binary input triples. | `OamSolitonSim` (`fredkin-cswap`), `QuantumCircuitSim` |
| **Bounded All-Optical `CROW` + `SA` + `VACNT` `LIF`** (`LHAT-v5`) | `allOpticalLifStep_bounded` strictly in $[0, V_{\mathrm{th}})$; avoids mandatory silicon `O-E-O` conversion. | `OamSolitonSim` (`all-optical-lif`), `PhaseSignalSim` |
| **Seven Photonic Spiking Primitives + `SpikingBrain`** (`LHAT-v4`) | `SA`, `RTD`/`NDR`, `PCM` synapses, metasurfaces, clamped rogue waves, `600`-ch `WDM` × `48` `OAM` = `28,800` bus lanes, Dicke $N^2$ superradiance; `30.85%` firing sparsity × `QCI-NCM` yields `20×` sequence-energy cut. | `OamSolitonSim`, `LongitudinalLaserArraySim`, `QuantumCircuitSim` |
| **Metadata-Aware `LHAT` Capacity Accounting** (`LHAT-v3`–`v5`) | `120`/`240`/`480` Bragg layers (`1,920`/`3,840`/`7,680 TB` usable); `1b`-bitmap `Base-3` avoids conflating dynamic activation sparsity with static weight metadata. | `OamSolitonSim`, telemetry budget display |

> **Epistemic Boundaries (`LhatV3V4SpikingSolitonPendingBoundary`, `LhatV5ClassicalSolitonPendingBoundary`):** Unmeasured hardware crosstalk, jitter, and volumetric diffraction-loss recovery (`OPA` + `EOD`) remain isolated in `Signals.Pending`.

### WASM Integration Targets (`src/signals-simultr/src/wasm_api.rs`)

Expose the existing pure-Rust N-soliton kernels directly (zero reimplementation in JS):
- `simultr_sato_plabic_kn_kp2_json(...)` → `PlabicGrKNSolver` (log-sum-exp `KP-II` / `KdV` N-soliton webs)
- `simultr_sato_akns_solitons_json(...)` → `evaluate_akns_solitons` (bright `NLS` / dark `GPE` exact reference)
- `simultr_lhat_soliton_bus_audit_json()` → `lhat.rs` (`LHAT-v3`–`v5`, `Fredkin`, all-optical `LIF`)

---

## 3. Time Integrators & Stability (Accuracy + CFL Escape)

| Priority | Improvement | Measured Gain (Parent Benchmarks) | Target Simulator(s) | Caveats / Constraints |
| :- | :--- | :--- | :--- | :--- |
| P0 | **Fused semi-implicit Verlet + Boris rotation + exponential Bateman damping** (replace explicit 1st-order Euler) | Eliminates linear secular energy drift in 1 GPU ping-pong shader pass | `SimpleAttractorSim`, `SqgBlackHoleSim`, `DdfBlackHoleSim` | Avoid 3-stage Yoshida4 on GPU fragment shaders unless fused; keep `berry-gyro` / `LT` work-free via Boris rotation. |
| P1 | **`Bateman-IF` (64-mode spectral exponential integrating factor)** for parabolic/diffusive PDEs | `100,365×`–`208,435×` error reduction vs. single-shape M1 (`2.42e-7` vs. `2.43e-2`); eliminates CFL blow-up & HLW negative-substep blow-up (`1.57e29` → `5.55e-17`) | `SubwaySim` (`dual-schubert-ns`), `ThermalLoopSim`, `RailHeatSim`, `QuantumFluidSim` (`Euler–Korteweg`) | Never apply naive explicit `Yoshida4` to viscous/diffusive terms (Hairer–Lubich–Wanner barrier: `w0 < -1`). |
| P1 | **Incompressible `Bateman-IF4`** (`IncompressibleDualSchubertSolver2D::step_bateman_if4_rust`) | `366,733×` 2D Taylor–Green $L^2$ improvement (to `1.58e-15`); escapes `ν k_max² Δt = 2.56` CFL | `SubwaySim`, `FtleLabSim` | Pair with divergence-free projection (`Ch. 2 = 0`). |
| P2 | **Extend `csYoshida4Integrator.js`** to remaining CPU ODE/wave solvers | `25%` fewer RHS evals than `RK4` (`3` vs `4`), `1,751×` tighter than Verlet on wakefield, `1.28e-6` $L^2$ on damped Turner collapse oscillator | `SpaceTieAcceleratorSim` (wakefield), `OamSolitonSim`, `FrcFusionSim` | Use `borisRotateVelocity` for any `Ω × v` / `B_g × v` terms. |
| P2 | **Unitary FSAL `Yoshida4` (`AKNS`)** | `25%` eval cut; survives `k_max² Δt = 7.11` where `RK4` blows up | `OamSolitonSim`, `QuantumFluidSim` (unitary `GPE` sector only) | Keep dissipative/diffusive terms on `Bateman-IF`. |
| P3 | **Exact Exponential BSSN Lapse (`α ← α exp(-2 Δt K_tr)`)** + Strang–Verlet | `4.00×` stencil reduction vs. 4-stage `RK4` with guaranteed positivity | `SqgBlackHoleSim`, `DdfBlackHoleSim` | Separate horizon visualization proxy from full 3+1D Einstein PDEs. |

---

## 4. Spatial Compression & Basis Reductions (`~100×–500×`)

| Priority | Improvement | Measured Gain (Parent Benchmarks) | Target Simulator(s) |
| :- | :--- | :--- | :--- |
| P1 | **`NormedTensorGaussianSplat3D` Bulk + 6-Mode Galerkin–`Yoshida4`** | `280×–342×` bulk (`~1e-18` err); `~487×` at $33^3$ (`2.69%` rel. err); `407×–529×` on 3D curl vortex (`1.91e-17` PDE err, exact $\nabla\cdot\mathbf{v}=0$) | `SubwaySim`, `SimpleAttractorSim`, `FrcFusionSim`, `SpaceTieAcceleratorSim` |
| P2 | **Mahalanobis-Pruned `Splat3D` + Weak-Form `G-SHP-OSID`** ($\sin^4$ / $C^1$ B-spline IBP) | `1.88×–4.57×` voxel pruning, `31.3×–824×` noise gain vs. strong FD, `37.4×–53.3×` sweep speedup | `FtleLabSim`, `RailHeatSim`, `ThermalLoopSim`, `PhaseSignalSim` |
| P2 | **Exact `PlabicGrKNSolver` + Cole–Hopf Log-Sum-Exp** | `~42×–74×` on `KP-II`, `~314×–388×` on Burgers shocks vs. `RK4` (`3.47e-18` residual) | `SubwaySim` (compressible/shock modes), `WaveInterferenceSim` |
| P3 | **$O(1)$ Inversion-Free Schur–Plücker Determinants** | Eliminates $O(N^2)$ matrix inversion in tensor-Gaussian splat updates | `SimpleAttractorSim`, `AmplitudeGravitySim` (`gr-normed-tensor-gaussian`), `TwistorSpinorTrainer` |

---

## 5. WASM / GPU Offload & Columnar Telemetry

| Priority | Improvement | Expected Benefit | Target Simulator(s) |
| :- | :--- | :--- | :--- |
| P1 | **WASM Batch Orbit Stepper (`signals-simultr` + `signals-astrolaber` `wgpu_orbit.rs`)** | Zero-alloc `model_has_ddf()`, eliminates JS GC pauses during DE441 `Run all model tests` sweeps; native/desktop builds can dispatch `wgpu` + `cubecl-wgpu` (`cubecl 0.11.4`, zero LLVM dependency) | `AmplitudeGravitySim`, `SimpleAttractorSim`, `SqgBlackHoleSim`, `DdfBlackHoleSim` |
| P2 | **`RustFastCircuit` WASM Backend** (`tequila_simulator.rs`) | Compiled Rust/WASM statevector + butterfly Plücker evaluation; cuts JS heap growth on larger qubit/sector counts | `QuantumCircuitSim`, `OamSolitonSim` |
| P2 | **Chebyshev `C₀..C₄` + `Jet2` Auto-Diff Evaluators** | `2.87e7×` error drop on spectral/phase derivatives vs. noisy finite differences | `PhaseSignalSim`, `FtleLabSim`, `WaveInterferenceSim` |
| P3 | **Remote Columnar/Binary Telemetry (`arrow` / `vortex` / `sqlite` / `hdf5`)** | Offloads large DE441 validation reports, replay logs, and `oxideav` frame captures out of browser `localStorage` / JSON | `AmplitudeGravitySim`, `SubwaySim`, `FrcFusionSim` |

---

## 6. `WaveInterferenceSim`, Stokes, & `solitonWaveModel.js` Optimizations

### Completed Immediate Fixes

- **`solitonWaveModel.js` zero-allocation scratch buffers (`stepCfd2d` & `stepSolitonSolver`):** Eliminated all **9 per-frame `new Float64Array(...)` allocations** (`nextU`, `nextW`, `div`, `nextP`, `nextU1`, `nextU2`, `nextV1`, `nextOam`, `nextLdl`) by caching `cfd._scratch` and `state._scratch`, and hoisted `inv2Dx`, `invDx2`, `inv2Dx3` out of the `size × substeps` hot loop.
- **`solitonWaveModel.js` exact anisotropic 5-point Poisson stencil (`stepCfd2d`):** Replaced the inaccurate isotropic `0.25 * (... - dx * dz * div)` update with `(dz² (p_L + p_R) + dx² (p_B + p_T) - dx² dz² div) / (2 (dx² + dz²))` for non-square `dx ≠ dz` pool/plasma grids.
- **`waveModel.js` $O(n+1)$ binomial central-difference stencil (`calculateWaveDerivative`):** Replaced exponential $O(2^n)$ recursion (coarse `step = 0.05`) with an exact binomial stencil and adaptive step (`0.01` / `0.02` / `0.04`), reducing `order = 4` from `16` to `5` evaluations while tightening truncation error.

### Next `WaveInterferenceSim` / Stokes / Soliton Upgrades

| Priority | Target | Upgrade | Expected Gain |
| :- | :--- | :--- | :--- |
| P1 | `solitonWaveModel.js` (`cfd-2d`) | Replace explicit Euler + Gauss–Seidel loop with **`IncompressibleDualSchubertSolver2D::step_bateman_if4`** (WASM) | **`366,733×`** Taylor–Green $L^2$ gain; escapes viscous CFL |
| P1 | `solitonWaveModel.js` (`kdv`, `gardner-mkdv`) | Add **`PlabicGrKNSolver`** (WASM) analytic N-soliton presets alongside explicit `substeps = 6` FD | **`24×–80×`** vs. `RK4`; zero $\Delta t \propto \Delta x^3$ CFL stiffness; overflow-proof |
| P2 | `waveModel.js` (`sampleTransverseWignerFunction`) | Replace fixed uniform transverse quadrature with Gauss–Legendre / Chebyshev `C₀..C₄` + cache `prepareApertureField` | Eliminates redundant aperture rebuilds & cuts quadrature error orders of magnitude |
| P2 | `solitonWaveModel.js` (bathymetry cache) | Skip recomputing `evaluateBathymetryAt` across the grid when `poolDepthM` and bathymetry profile key are unchanged | Removes redundant trig/branching on every 60 fps frame |
| P2 | Stokes / compressible acoustic waves | Route `stokes_acoustic_attenuation_dispersion` & `CompressibleNskDualSchubertSolver1D` (`0.0317%` damping match) through WASM | Exact causal damping $\operatorname{Im}(\omega) = -\frac{1}{2}\delta k^2 \le 0$ without artificial numerical viscosity |

### `WaveInterferenceSim` Selector & Ranking-Table Integration (`Signals` WASM + JS)

Wire our Lean-verified `Signals` models (with dynamic `[WASM]` / `[Remote]` / `[JS]` / `[Legacy JS]` suffixes via `formatModelBackendSuffix` from `lib/SignalsBackendControl.jsx`) directly into all four `WaveInterferenceSim` dropdowns and the detector ranking table, reusing the same `Backend` column pattern shipped in `AmplitudeGravitySim` (`819a9a8`):

| UI Control (`WaveInterferenceSim.jsx`) | Owning Constant | `Signals` Models to Add (WASM + JS Fallback) | Authoritative Lean / Rust Source |
| :--- | :--- | :--- | :--- |
| **`Soliton equation`** (line `2156`) | `SOLITON_EQUATION_OPTIONS` (`solitonWaveModel.js`) | `signals-kp2-plabic-kn` (`KP-II` N-soliton web), `signals-kdv-hirota-n` (Hirota `KdV` N-soliton), `signals-akns-bright-dark` (`NLS` bright / `GPE` dark), `signals-ns-bateman-if4` (2D incompressible NS), `signals-nsk-compressible-1d` (1D compressible NSK / Stokes), `signals-cole-hopf-burgers` (viscous Burgers shock) | `Signals.SatoGrassmannian` (`sato_grassmannian.rs`), `Signals.NavierStokes` (`navier_stokes.rs`), `Signals.SatoNavierStokesYoshida` (`sato_ns_yoshida.rs`) |
| **`Detector mechanics`** (line `2537`) | `DETECTOR_MECHANICS_OPTIONS` | `signals-plucker-3ch-qfim` (3-channel Plücker–Madelung–QFIM, $F_{\mu\nu}=4g_{\mu\nu}^{\mathrm{FS}}$), `signals-dual-schubert-6ch` (6-channel $\mathrm{Gr}_{\mathbb{C}}(2,4)\times\mathrm{Gr}_{\mathbb{C}}(2,4)^\vee$), `signals-lax-b2-b3` (Baker–Akhiezer $B_2$/$B_3$), `signals-murch-homodyne-lock` (`Signals.Homodyne` readout), `signals-ptc-floquet-k-gap` (`Signals.TimeCrystals`) | `Signals.SatoGrassmannian.SchubertQFIM`, `LaxPair`, `Signals.Homodyne`, `Signals.TimeCrystals` |
| **`Comparison reference model`** (line `2544`) | `DETECTOR_COMPARISON_MODEL_OPTIONS` / `DETECTOR_COMPARISON_MODELS` | Mirror the same `Signals` detector models above (with dynamic backend suffix) so users can score legacy JS vs. `Signals` `[WASM]`/`[JS]` baselines | `Signals.SatoGrassmannian`, `Signals.QuantumTrajectories`, `Signals.Homodyne` |
| **`Comparison candidate model`** (line `2545`) | `DETECTOR_COMPARISON_MODEL_OPTIONS` / `DETECTOR_COMPARISON_MODELS` | Same shared list as reference selector (auto-avoiding identical reference/candidate pair) | Same as above |
| **Model rankings table** (lines `648`, `2566–2571`) | `wave-detector-ranking-table` (`rankModelOutputs` + `DETECTOR_MODEL_LABELS`) | Include all added `Signals` models and add a **`Backend`** column showing `formatModelBackendSuffix(model, backendState)` (`[WASM]`, `[Remote]`, `[JS]`, or `[Legacy JS]`) on every ranked row | `lib/SignalsBackendControl.jsx`, `lib/model-comparison.js` |

---

## Recommended Implementation Sequence

1. **Phase A (GPU Stability):** Upgrade `SimpleAttractorSim` fragment shader from explicit Euler to fused semi-implicit Verlet + exact Boris gyro rotation + forward exponential damping (`1` pass).
2. **Phase B (`Signals.NavierStokes` WASM + `Bateman-IF4`):** Export `IncompressibleDualSchubertSolver2D::step_bateman_if4`, `CompressibleNskDualSchubertSolver1D`, and `simultr_ns_dual_schubert_audit_json()` from `src/signals-simultr/src/wasm_api.rs`; wire into `SubwaySim` (`dual-schubert-ns`, compressible/shock modes), `FtleLabSim` (`dual-schubert-qfim`), and `QuantumFluidSim` (`Euler–Korteweg`) with automatic JS fallback (`Bateman-IF` for diffusive substeps, `366,733×` Taylor–Green gain, `0.0317%` NSK damping match).
3. **Phase C (WASM Batch Orbit Sweeps):** Export a batch DE441 orbit stepper from `signals-simultr` WASM (`wasm_api.rs`) and call it inside `AmplitudeGravitySim`'s `Run all model tests` runner (with automatic JS fallback).
4. **Phase D (3D Field Speedup):** Port `NormedTensorGaussianSplat3D` Mahalanobis pruning and 6-mode Galerkin stepping (plus 3D curl-vortex $\sigma^2(t) = \sigma_0^2 + 2\nu t$) into `FrcFusionSim` and `SpaceTieAcceleratorSim`.
5. **Phase E (`Signals.SatoGrassmannian` + `Signals.SolitonBus` WASM):** Export `PlabicGrKNSolver`, `evaluate_akns_solitons`, and `lhat.rs` audits from `src/signals-simultr/src/wasm_api.rs`; add exact `AKNS` bright/dark soliton validation baselines in `QuantumFluidSim` and `OamSolitonSim`, overflow-proof `KP-II`/`KdV` N-soliton presets in `WaveInterferenceSim`/`SubwaySim`, and `LHAT-v3`–`v5` `Fredkin`/all-optical-`LIF` routing in `OamSolitonSim`/`QuantumCircuitSim`.

---

## Verification Checklist for Each Phase

```bash
# Unit & parity tests (zero-dependency Node runner)
node --test src/subwaysim2/src/lib/*.test.js src/subwaysim2/src/*.test.js

# Production bundle check
npm --prefix src/subwaysim2 run build

# Rebuild WASM after any signals-simultr/src/wasm_api.rs change
wasm-pack build --target web --release \
  --out-dir /workspaces/sustainablefactory/src/particlewavefluid/src/subwaysim2/public/wasm/signals-simultr \
  ../signals-simultr --no-default-features --features wasm

# Whitespace / diff hygiene
git diff --check
```

### Related Sources (Parent `sustainablefactory` Repo)

- `docs/grassmannian-dual-schubert-qfim-navier-stokes-compressible-incompressible-paper.md` — `Signals.NavierStokes` (`PluckerFrame`, `Incompressible`, `Compressible`), `IncompressibleDualSchubertSolver2D`, `CompressibleNskDualSchubertSolver1D`, `DualSchubertNavierStokesPendingBoundary`
- `docs/grassmannian-sato-kp2-akns-navier-stokes-yoshida-splat-osid-paper.md` — `Signals.SatoNavierStokesYoshida`, `step_bateman_if4`, `AKNS` FSAL `Yoshida4`, 3D `Splat3D` curl vortex, and `G-SHP-OSID`
- `docs/grassmannian-dissipative-symplectic-navier-stokes-gddftem-paper.md` — `CS-Yoshida4`, HLW barrier, and `Bateman-IF` proofs and benchmarks
- `docs/grassmannian-sato-hilbert-space-kp-pde-solver-akns-qfim-paper.md` — `Signals.SatoGrassmannian.*` (11 Lean 4 modules), `PlabicGr24Solver` / `PlabicGrKNSolver` (overflow-proof log-sum-exp `KP-II`/`KdV`), `LaxPair`, `AKNS` bright/dark solitons, `SchubertQFIM`, `SatoRiemannSpectralPendingBoundary`
- `docs/grassmannian-lhat-v3-v4-v5-spiking-photonic-soliton-bus-paper.md` — `Signals.SolitonBus` (`lhat.rs`), `LHAT-v3`–`v5`, `Fredkin`/full-adder, bounded all-optical `CROW`+`SA`+`VACNT` `LIF`, `SpikingBrain`, `LhatV3V4SpikingSolitonPendingBoundary`, `LhatV5ClassicalSolitonPendingBoundary`
- `docs/signals-simultr-plan.md` — `signals-simultr` + `signals-astrolaber` (`wgpu_orbit.rs`, `cubecl-wgpu`, `sqlite`/`hdf5`/`vortex`/`arrow`/`media`) architecture plan
- `docs/grassmannian-unification-applications-roadmap-paper.md` — Sec. 2.27 (`QG-ENG-7`–`13`, `Splat3D` Galerkin, `G-SHP-OSID`), Sec. 2.28 (`Bateman-IF`, `Bateman-IF4`, `CS-Yoshida4`, `PlabicGrKNSolver`, `AKNS`), Sec. 2.29 (`Chebyshev C₀..C₄`, `Jet2`)
