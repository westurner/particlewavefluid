import assert from 'node:assert/strict';
import test from 'node:test';
import { chromium } from 'playwright';

const baseUrl = process.env.BASE_URL ?? 'http://localhost:5173/';

test('quantum intensity bars keep equal width and sample counts fit their own column', async (t) => {
  const browser = await chromium.launch({ headless: true });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1365, height: 900 } });
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));

  await page.goto(`${baseUrl}?e2e=1`, { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: /18 \/ LOAD FIELD/ }).click();
  await page.locator('.qc-panel').waitFor();
  const scrollbarStyles = await page.evaluate(() => ({
    workbench: {
      color: getComputedStyle(document.querySelector('.qc-workbench')).scrollbarColor,
      width: getComputedStyle(document.querySelector('.qc-workbench')).scrollbarWidth
    },
    panel: {
      color: getComputedStyle(document.querySelector('.qc-panel')).scrollbarColor,
      width: getComputedStyle(document.querySelector('.qc-panel')).scrollbarWidth
    }
  }));
  assert.deepEqual(scrollbarStyles.workbench, scrollbarStyles.panel);
  await page.getByRole('button', { name: 'Bell pair' }).click();
  await page.getByRole('button', { name: 'Measure 100 times' }).click();

  for (const viewport of [{ width: 1365, height: 900 }, { width: 760, height: 900 }, { width: 390, height: 844 }]) {
    await page.setViewportSize(viewport);
    const layout = await page.locator('.qc-intensity-section').evaluate((section) => {
      const tracks = [...section.querySelectorAll('.qc-intensity-track')];
      const sampleCounts = [...section.querySelectorAll('.qc-shot-count')];
      const measure = (element) => element.getBoundingClientRect().width;
      return {
        sectionWidth: measure(section),
        outputWidth: measure(section.parentElement),
        barWidths: tracks.map(measure),
        sampleWidths: sampleCounts.map(measure),
        sampleTexts: sampleCounts.map((sample) => sample.textContent.trim())
      };
    });
    assert.ok(Math.abs(layout.sectionWidth - layout.outputWidth) < 1, 'intensity section should span its output parent');
    assert.ok(layout.barWidths.every((width) => Math.abs(width - layout.barWidths[0]) < 1), `bar widths differ at ${viewport.width}px: ${layout.barWidths.join(', ')}`);
    assert.ok(layout.sampleWidths.every((width) => Math.abs(width - layout.sampleWidths[0]) < 1), `sample column widths differ at ${viewport.width}px: ${layout.sampleWidths.join(', ')}`);
    assert.ok(layout.barWidths.every((width, index) => Math.abs(width - layout.sampleWidths[index]) < 1), `bar/sample columns should match at ${viewport.width}px`);
    assert.ok(layout.sampleTexts.every((text) => /samples$/.test(text)), 'shot-count labels should use “samples”');
  }

  await page.goto(`${baseUrl}#sim/solitonbuscircuitsim`, { waitUntil: 'domcontentloaded' });
  await page.getByText('Soliton Bus & Hybrid Circuit Simulator').waitFor();
  const asideScrollbarStyles = await page.locator('main > section > aside').evaluateAll((asides) => asides.map((aside) => {
    const style = getComputedStyle(aside);
    return { color: style.scrollbarColor, width: style.scrollbarWidth };
  }));
  assert.equal(asideScrollbarStyles.length, 2);
  assert.ok(asideScrollbarStyles.every(({ color, width }) => color === asideScrollbarStyles[0].color && width === 'thin'));

  assert.deepEqual(pageErrors, [], `quantum circuit simulator reported page errors: ${pageErrors.join('; ')}`);
});
