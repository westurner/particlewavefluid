# `particlewavefluid` Simulation Accuracy & Performance Plan

**Status:** Active roadmap (sourced from `docs/signals-simultr-plan.md` and `docs/grassmannian-unification-applications-roadmap-paper.md` in the parent `sustainablefactory` repo)
**Scope:** `src/subwaysim2/` (React 19 + Vite 7 + Three.js, 19 simulators + `signals-simultr` WASM)

---

## Completed Foundation

- **Default Auto-WASM Backend (`819a9a8`):** `SignalsSimulatorProvider` auto-loads bundled `/wasm/signals-simultr/signals_simultr_bg.wasm` (`223K` `wasm-opt` release) via singleton promise with silent JS fallback, collapsible `Advanced WASM paths`, dynamic `[WASM]` / `[Remote]` / `[JS]` / `[Legacy JS]` model suffixes, and a `Backend` column in `AmplitudeGravitySim` comparison/optimization tables.
- **Turner Models `18a`/`18b` + 3-Mode Geometric Swirl (`3e272b8`, `52ce543`):** `turner-18a` (idx `21`, shader-gated `berry-gyro` only) and `turner-18b` (idx `22`, all 3 geometric modes) plus `effectiveGeometricSwirlModeIndex` across both init and per-frame uniforms.
- **Optional `CS-Yoshida4` + Boris Integrator (`f50cd94`):** Reusable pure-JS `src/lib/csYoshida4Integrator.js` (`3` force evals/step, forward-only symmetric Bateman half-step `exp(-gamma * dt)`, exact energy-preserving `borisRotateVelocity`), wired into `AmplitudeGravitySim` alongside `velocity-verlet` and analytic `keplerian`.

---

## 1. Time Integrators & Stability (Accuracy + CFL Escape)

| Priority | Improvement | Measured Gain (Parent Benchmarks) | Target Simulator(s) | Caveats / Constraints |
| :- | :--- | :--- | :--- | :--- |
| P0 | **Fused semi-implicit Verlet + Boris rotation + exponential Bateman damping** (replace explicit 1st-order Euler) | Eliminates linear secular energy drift in 1 GPU ping-pong shader pass | `SimpleAttractorSim`, `SqgBlackHoleSim`, `DdfBlackHoleSim` | Avoid 3-stage Yoshida4 on GPU fragment shaders unless fused; keep `berry-gyro` / `LT` work-free via Boris rotation. |
| P1 | **`Bateman-IF` (64-mode spectral exponential integrating factor)** for parabolic/diffusive PDEs | `100,365×`–`208,435×` error reduction vs. single-shape M1 (`2.42e-7` vs. `2.43e-2`); eliminates CFL blow-up & HLW negative-substep blow-up (`1.57e29` → `5.55e-17`) | `SubwaySim` (`dual-schubert-ns`), `ThermalLoopSim`, `RailHeatSim`, `QuantumFluidSim` (`Euler–Korteweg`) | Never apply naive explicit `Yoshida4` to viscous/diffusive terms (Hairer–Lubich–Wanner barrier: `w0 < -1`). |
| P1 | **Incompressible `Bateman-IF4`** (`IncompressibleDualSchubertSolver2D::step_bateman_if4_rust`) | `366,733×` 2D Taylor–Green $L^2$ improvement (to `1.58e-15`); escapes `ν k_max² Δt = 2.56` CFL | `SubwaySim`, `FtleLabSim` | Pair with divergence-free projection (`Ch. 2 = 0`). |
| P2 | **Extend `csYoshida4Integrator.js`** to remaining CPU ODE/wave solvers | `25%` fewer RHS evals than `RK4` (`3` vs `4`), `1,751×` tighter than Verlet on wakefield, `1.28e-6` $L^2$ on damped Turner collapse oscillator | `SpaceTieAcceleratorSim` (wakefield), `OamSolitonSim`, `FrcFusionSim` | Use `borisRotateVelocity` for any `Ω × v` / `B_g × v` terms. |
| P2 | **Unitary FSAL `Yoshida4` (`AKNS`)** | `25%` eval cut; survives `k_max² Δt = 7.11` where `RK4` blows up | `OamSolitonSim`, `QuantumFluidSim` (unitary `GPE` sector only) | Keep dissipative/diffusive terms on `Bateman-IF`. |
| P3 | **Exact Exponential BSSN Lapse (`α ← α exp(-2 Δt K_tr)`)** + Strang–Verlet | `4.00×` stencil reduction vs. 4-stage `RK4` with guaranteed positivity | `SqgBlackHoleSim`, `DdfBlackHoleSim` | Separate horizon visualization proxy from full 3+1D Einstein PDEs. |

---

## 2. Spatial Compression & Basis Reductions (`~100×–500×`)

| Priority | Improvement | Measured Gain (Parent Benchmarks) | Target Simulator(s) |
| :- | :--- | :--- | :--- |
| P1 | **`NormedTensorGaussianSplat3D` Bulk + 6-Mode Galerkin–`Yoshida4`** | `280×–342×` bulk (`~1e-18` err); `~487×` at $33^3$ (`2.69%` rel. err); `407×–529×` on 3D curl vortex (`1.91e-17` PDE err, exact $\nabla\cdot\mathbf{v}=0$) | `SubwaySim`, `SimpleAttractorSim`, `FrcFusionSim`, `SpaceTieAcceleratorSim` |
| P2 | **Mahalanobis-Pruned `Splat3D` + Weak-Form `G-SHP-OSID`** ($\sin^4$ / $C^1$ B-spline IBP) | `1.88×–4.57×` voxel pruning, `31.3×–824×` noise gain vs. strong FD, `37.4×–53.3×` sweep speedup | `FtleLabSim`, `RailHeatSim`, `ThermalLoopSim`, `PhaseSignalSim` |
| P2 | **Exact `PlabicGrKNSolver` + Cole–Hopf Log-Sum-Exp** | `~42×–74×` on `KP-II`, `~314×–388×` on Burgers shocks vs. `RK4` (`3.47e-18` residual) | `SubwaySim` (compressible/shock modes), `WaveInterferenceSim` |
| P3 | **$O(1)$ Inversion-Free Schur–Plücker Determinants** | Eliminates $O(N^2)$ matrix inversion in tensor-Gaussian splat updates | `SimpleAttractorSim`, `AmplitudeGravitySim` (`gr-normed-tensor-gaussian`), `TwistorSpinorTrainer` |

---

## 3. WASM / GPU Offload & Columnar Telemetry

| Priority | Improvement | Expected Benefit | Target Simulator(s) |
| :- | :--- | :--- | :--- |
| P1 | **WASM Batch Orbit Stepper (`signals-simultr` + `signals-astrolaber` `wgpu_orbit.rs`)** | Zero-alloc `model_has_ddf()`, eliminates JS GC pauses during DE441 `Run all model tests` sweeps; native/desktop builds can dispatch `wgpu` + `cubecl-wgpu` (`cubecl 0.11.4`, zero LLVM dependency) | `AmplitudeGravitySim`, `SimpleAttractorSim`, `SqgBlackHoleSim`, `DdfBlackHoleSim` |
| P2 | **`RustFastCircuit` WASM Backend** (`tequila_simulator.rs`) | Compiled Rust/WASM statevector + butterfly Plücker evaluation; cuts JS heap growth on larger qubit/sector counts | `QuantumCircuitSim`, `OamSolitonSim` |
| P2 | **Chebyshev `C₀..C₄` + `Jet2` Auto-Diff Evaluators** | `2.87e7×` error drop on spectral/phase derivatives vs. noisy finite differences | `PhaseSignalSim`, `FtleLabSim`, `WaveInterferenceSim` |
| P3 | **Remote Columnar/Binary Telemetry (`arrow` / `vortex` / `sqlite` / `hdf5`)** | Offloads large DE441 validation reports, replay logs, and `oxideav` frame captures out of browser `localStorage` / JSON | `AmplitudeGravitySim`, `SubwaySim`, `FrcFusionSim` |

---

## Recommended Implementation Sequence

1. **Phase A (GPU Stability):** Upgrade `SimpleAttractorSim` fragment shader from explicit Euler to fused semi-implicit Verlet + exact Boris gyro rotation + forward exponential damping (`1` pass).
2. **Phase B (Diffusion Accuracy):** Add a reusable pure-JS `batemanIfIntegrator.js` mirroring `Bateman-IF` / `Bateman-IF4` and wire it into `QuantumFluidSim` (`Euler–Korteweg`) and `SubwaySim` (`dual-schubert-ns`) with parity tests against Rust.
3. **Phase C (WASM Batch Sweeps):** Export a batch DE441 orbit stepper from `signals-simultr` WASM (`wasm_api.rs`) and call it inside `AmplitudeGravitySim`'s `Run all model tests` runner (with automatic JS fallback).
4. **Phase D (3D Field Speedup):** Port `NormedTensorGaussianSplat3D` Mahalanobis pruning and 6-mode Galerkin stepping into `FrcFusionSim` and `SpaceTieAcceleratorSim`.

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

- `docs/signals-simultr-plan.md` — `signals-simultr` + `signals-astrolaber` (`wgpu_orbit.rs`, `cubecl-wgpu`, `sqlite`/`hdf5`/`vortex`/`arrow`/`media`) architecture plan
- `docs/grassmannian-unification-applications-roadmap-paper.md` — Sec. 2.27 (`QG-ENG-7`–`13`, `Splat3D` Galerkin, `G-SHP-OSID`), Sec. 2.28 (`Bateman-IF`, `Bateman-IF4`, `CS-Yoshida4`, `PlabicGrKNSolver`, `AKNS`), Sec. 2.29 (`Chebyshev C₀..C₄`, `Jet2`)
- `docs/grassmannian-dissipative-symplectic-navier-stokes-gddftem-paper.md` — `CS-Yoshida4`, HLW barrier, and `Bateman-IF` proofs and benchmarks
