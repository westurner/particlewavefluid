import test from 'node:test';
import assert from 'node:assert/strict';
import { createWignerGpuProcessor, WIGNER_GPU_RESOLUTION, WIGNER_GPU_WGSL } from './wignerGpu.js';

test('Wigner GPU kernel evaluates the detector slice in WGSL without duplicating offset=0', () => {
  assert.match(WIGNER_GPU_WGSL, /@compute @workgroup_size\(8, 8\)/);
  assert.match(WIGNER_GPU_WGSL, /let center = sampleWave\(y, z\);/);
  assert.match(WIGNER_GPU_WGSL, /sampleWave\(y \+ offset, z\)/);
  assert.match(WIGNER_GPU_WGSL, /sampleWave\(y - offset, z\)/);
  assert.match(WIGNER_GPU_WGSL, /for \(var sampleIndex = 1u; sampleIndex <= 8u;/);
  assert.match(WIGNER_GPU_WGSL, /outputValues\[outputIndex\]/);
  assert.equal(WIGNER_GPU_RESOLUTION, 64);
});

test('Wigner GPU processor cleanly reports unavailable adapters', async () => {
  assert.equal(await createWignerGpuProcessor(undefined), null);
  assert.equal(await createWignerGpuProcessor({}), null);
  assert.equal(await createWignerGpuProcessor({ requestAdapter: async () => null }), null);
});

test('Wigner GPU processor dispatches, prevents concurrent work, and releases GPU resources', async () => {
  const usageDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'GPUBufferUsage');
  const mapModeDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'GPUMapMode');
  Object.defineProperty(globalThis, 'GPUBufferUsage', {
    configurable: true,
    value: { STORAGE: 1, COPY_DST: 2, UNIFORM: 4, COPY_SRC: 8, MAP_READ: 16 }
  });
  Object.defineProperty(globalThis, 'GPUMapMode', { configurable: true, value: { READ: 1 } });

  let releaseMap;
  const buffers = [];
  let destroyedDevice = false;
  const device = {
    createShaderModule: () => ({ getCompilationInfo: async () => ({ messages: [] }) }),
    createComputePipelineAsync: async () => ({ getBindGroupLayout: () => ({}) }),
    createBuffer: () => {
      const buffer = {
        destroy() {},
        mapAsync: () => new Promise((resolve) => { releaseMap = resolve; }),
        getMappedRange: () => new Float32Array([1, 2, 3, 4]).buffer,
        unmap() {}
      };
      buffers.push(buffer);
      return buffer;
    },
    createBindGroup: () => ({}),
    createCommandEncoder: () => ({
      beginComputePass: () => ({
        setPipeline() {},
        setBindGroup() {},
        dispatchWorkgroups() {},
        end() {}
      }),
      copyBufferToBuffer() {},
      finish: () => ({})
    }),
    queue: { writeBuffer() {}, submit() {} },
    destroy() { destroyedDevice = true; }
  };

  try {
    const processor = await createWignerGpuProcessor({
      requestAdapter: async () => ({ requestDevice: async () => device })
    }, 1, 1);
    const parameters = {
      emitters: [{
        x: 0,
        y: 0,
        z: 0,
        waveNumber: 1,
        phase: 0,
        phaseRate: 1,
        amplitude: 1,
        transverse: { x: 1, y: 0, z: 0 },
        side: { x: 0, y: 1, z: 0 }
      }],
      detectorX: 1,
      detectorSpan: 2,
      time: 0,
      intensityScale: 1
    };
    assert.equal(await processor.compute({ ...parameters, emitters: [] }), null);
    assert.equal(await processor.compute({ ...parameters, emitters: null }), null);
    const pending = processor.compute(parameters);
    assert.equal(await processor.compute(parameters), null);
    releaseMap();
    assert.deepEqual(Array.from(await pending), [1, 2, 3, 4]);
    processor.dispose();
    assert.ok(destroyedDevice);
    assert.equal(buffers.length, 4);
    assert.equal(await processor.compute(parameters), null);
  } finally {
    if (usageDescriptor) Object.defineProperty(globalThis, 'GPUBufferUsage', usageDescriptor);
    else delete globalThis.GPUBufferUsage;
    if (mapModeDescriptor) Object.defineProperty(globalThis, 'GPUMapMode', mapModeDescriptor);
    else delete globalThis.GPUMapMode;
  }
});

test('Wigner GPU processor destroys the device when shader compilation fails', async () => {
  let destroyedDevice = false;
  const device = {
    createShaderModule: () => ({
      getCompilationInfo: async () => ({ messages: [{ type: 'error', message: 'invalid test shader' }] })
    }),
    destroy() { destroyedDevice = true; }
  };
  await assert.rejects(
    createWignerGpuProcessor({ requestAdapter: async () => ({ requestDevice: async () => device }) }),
    /invalid test shader/
  );
  assert.equal(destroyedDevice, true);
});
