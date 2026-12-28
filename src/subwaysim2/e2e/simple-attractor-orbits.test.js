import test from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const baseUrl = process.env.BASE_URL ?? 'http://localhost:5173/';

test('SimpleAttractorSim Solar System presets load orbital parameters and path history', async (t) => {
  const browser = await chromium.launch({ headless: true });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 });
  const url = new URL(baseUrl);
  url.pathname = '/sim/simpleattractorsim';
  url.searchParams.set('e2e', '1');

  await page.goto(url.toString(), { waitUntil: 'domcontentloaded' });
  await page.locator('.attractor-panel').waitFor({ state: 'visible' });

  await page.getByRole('combobox', { name: 'Saved snapshot' }).click();
  await page.getByRole('option', { name: 'Solar System (GR 1.5PN)', exact: true }).click();
  assert.match(await page.getByRole('combobox', { name: 'Attractor orbital dynamics' }).textContent(), /GR 1PN \+ 1\.5PN spin-PN/);
  assert.match(await page.locator('.attractor-status').textContent(), /10 attractors/);
  assert.equal(await page.getByRole('checkbox', { name: 'Keep attractors fixed in place' }).isChecked(), false);
  assert.equal(await page.getByRole('checkbox', { name: 'Show attractor paths' }).isChecked(), true);
  assert.equal(await page.getByRole('slider', { name: /^Attractor path duration/ }).inputValue(), '100');
  assert.equal(await page.getByRole('slider', { name: /^Attractor path duration/ }).getAttribute('max'), '100');
  assert.equal(await page.getByRole('slider', { name: 'Orbital time scale' }).inputValue(), '0.42');
  const sunEditor = page.locator('.attractor-editor').filter({ hasText: 'Sun / Simple attractor' });
  await sunEditor.locator('summary').click();
  const sunSpinAxis = await Promise.all([0, 1, 2].map((axis) => sunEditor.getByRole('spinbutton', { name: `Sun spinAxis ${axis}` }).inputValue()));
  assert.notDeepEqual(sunSpinAxis.map(Number), [0, 1, 0]);
  assert.ok(Math.abs(Math.hypot(...sunSpinAxis.map(Number)) - 1) < 0.02);
  const sunX = sunEditor.getByRole('spinbutton', { name: 'Sun position 0' });
  const initialSunX = await sunX.inputValue();
  await sunX.fill('123');
  await page.getByRole('button', { name: 'Reset attractors' }).click();
  assert.equal(await sunX.inputValue(), initialSunX);

  await page.getByRole('combobox', { name: 'Saved snapshot' }).click();
  await page.getByRole('option', { name: 'Solar System (Newtonian)', exact: true }).click();
  assert.match(await page.getByRole('combobox', { name: 'Attractor orbital dynamics' }).textContent(), /Newtonian N-body/);

  const assertTurnerPreset = async (presetName, modelLabel, swirlLabel) => {
    await page.getByRole('combobox', { name: 'Saved snapshot' }).click();
    await page.getByRole('option', { name: presetName, exact: true }).click();
    assert.match(await page.getByRole('combobox', { name: 'Active model' }).textContent(), new RegExp(modelLabel));
    assert.match(await page.getByRole('combobox', { name: 'Geometric swirl mode (Gr(2,4) / QFIM / iGPE)' }).textContent(), new RegExp(swirlLabel));
    assert.equal(await page.getByRole('checkbox', { name: 'Synthetic tangential swirl (legacy)' }).isChecked(), false);
    assert.equal(await page.getByRole('checkbox', { name: '1.5PN Lense-Thirring frame dragging' }).isChecked(), false);
    assert.equal(await page.getByRole('slider', { name: 'Spinning strength' }).inputValue(), '0');
    assert.equal(await page.getByRole('slider', { name: 'Synthetic swirl scale' }).inputValue(), '0');
    assert.equal(await page.getByRole('slider', { name: 'Kerr spin a* (Lense-Thirring)' }).inputValue(), '0');
    assert.equal(await page.getByRole('slider', { name: 'Geometric swirl strength' }).first().inputValue(), '1');
  };
  await assertTurnerPreset('Solar System (Turner Model 18a)', 'Turner 18a', 'Berry-Gyro');
  await assertTurnerPreset('Solar System (Turner Model 18b)', 'Turner 18b', 'Plücker Vortex');
});
