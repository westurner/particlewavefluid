import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { pathToFileURL } from 'node:url';

const WASM_JS_PATH = new URL('../../public/wasm/signals-simultr/signals_simultr.js', import.meta.url);
const WASM_BIN_PATH = new URL('../../public/wasm/signals-simultr/signals_simultr_bg.wasm', import.meta.url);

test('wasm-bindgen synchronous initialization accepts both module argument forms', async () => {
  const nativeTextEncoder = globalThis.TextEncoder;
  globalThis.TextEncoder = class {
    constructor() {
      const encoder = new nativeTextEncoder();
      return { encode: (input) => encoder.encode(input) };
    }
  };
  let mod;
  try {
    mod = await import(pathToFileURL(WASM_JS_PATH.pathname).href);
  } finally {
    globalThis.TextEncoder = nativeTextEncoder;
  }
  const nativeWarn = console.warn;
  console.warn = () => {};
  try {
    assert.throws(() => mod.initSync(new Uint8Array([0])));
    const wasm = mod.initSync({ module: fs.readFileSync(WASM_BIN_PATH) });
    assert.equal(typeof wasm.simultr_admissible_swirl, 'function');
    assert.equal(mod.simultr_admissible_swirl('model18a', 'unsupported🌊'), false);
  } finally {
    console.warn = nativeWarn;
  }
});
