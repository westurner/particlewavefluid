import assert from 'node:assert/strict';
import test from 'node:test';
import { chromium } from 'playwright';

const baseUrl = process.env.BASE_URL ?? 'http://localhost:5173/';

test('Soliton Bus canvas pans with mouse drag and Reset restores zoom and position', async (t) => {
  const browser = await chromium.launch({ headless: true });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1365, height: 900 } });
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));

  await page.goto(`${baseUrl}#sim/solitonbuscircuitsim`, { waitUntil: 'domcontentloaded' });
  const canvas = page.locator('canvas');
  await canvas.waitFor();
  const bounds = await canvas.boundingBox();
  assert.ok(bounds);
  const start = { x: bounds.x + bounds.width * 0.45, y: bounds.y + bounds.height * 0.45 };
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(start.x + 82, start.y + 47, { steps: 8 });
  await page.mouse.up();

  await page.waitForFunction(() => {
    const target = document.querySelector('canvas');
    return Number(target?.dataset.panX) > 50 && Number(target?.dataset.panY) > 20;
  });
  await page.mouse.move(start.x + 82, start.y + 47);
  await page.mouse.wheel(0, -180);
  await page.waitForFunction(() => Number(document.querySelector('[role="toolbar"]')?.textContent.match(/\d+(?=%)/)?.[0]) > 100);
  const persistedView = await page.waitForFunction(() => {
    const saved = JSON.parse(localStorage.getItem('sqgsim-solitonbus-view') || 'null');
    return saved?.zoom > 1 && Math.abs(saved?.pan?.x ?? 0) > 0 ? saved : false;
  });
  const savedView = await persistedView.jsonValue();
  await page.reload({ waitUntil: 'domcontentloaded' });
  await canvas.waitFor();
  await page.waitForFunction(({ x, y }) => {
    const target = document.querySelector('canvas');
    return Math.abs(Number(target?.dataset.panX) - x) < 0.1 && Math.abs(Number(target?.dataset.panY) - y) < 0.1;
  }, savedView.pan);
  assert.equal(await page.getByRole('toolbar', { name: 'Canvas zoom controls' }).getByText(`${Math.round(savedView.zoom * 100)}%`).textContent(), `${Math.round(savedView.zoom * 100)}%`);
  await page.getByRole('button', { name: 'Zoom in' }).click();
  assert.equal(await page.getByRole('button', { name: 'Reset zoom' }).isDisabled(), false);
  await page.getByRole('button', { name: 'Reset zoom' }).click();
  assert.equal(await canvas.getAttribute('data-pan-x'), '0');
  assert.equal(await canvas.getAttribute('data-pan-y'), '0');
  assert.equal(await page.getByRole('toolbar', { name: 'Canvas zoom controls' }).getByText('100%').textContent(), '100%');
  assert.equal(await page.getByRole('button', { name: 'Reset zoom' }).isDisabled(), true);
  await page.waitForFunction(() => {
    const saved = JSON.parse(localStorage.getItem('sqgsim-solitonbus-view') || 'null');
    return saved?.zoom === 1 && saved?.pan?.x === 0 && saved?.pan?.y === 0;
  });
  await page.reload({ waitUntil: 'domcontentloaded' });
  await canvas.waitFor();
  assert.equal(await canvas.getAttribute('data-pan-x'), '0');
  assert.equal(await canvas.getAttribute('data-pan-y'), '0');
  assert.equal(await page.getByRole('toolbar', { name: 'Canvas zoom controls' }).getByText('100%').textContent(), '100%');
  assert.deepEqual(pageErrors, [], `canvas pan produced page errors: ${pageErrors.join('; ')}`);
});

test('Soliton Bus canvas pans from touch pointer input', async (t) => {
  const browser = await chromium.launch({ headless: true });
  t.after(() => browser.close());
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true
  });
  const page = await context.newPage();
  t.after(() => context.close());
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));

  await page.goto(`${baseUrl}#sim/solitonbuscircuitsim`, { waitUntil: 'domcontentloaded' });
  const canvas = page.locator('canvas');
  await canvas.waitFor();
  const bounds = await canvas.boundingBox();
  assert.ok(bounds);
  const x = bounds.x + bounds.width * 0.45;
  const y = bounds.y + bounds.height * 0.45;
  const touch = await context.newCDPSession(page);
  await touch.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [{ id: 1, x, y }]
  });
  await touch.send('Input.dispatchTouchEvent', {
    type: 'touchMove',
    touchPoints: [{ id: 1, x: x + 64, y: y + 38 }]
  });
  await touch.send('Input.dispatchTouchEvent', {
    type: 'touchEnd',
    touchPoints: []
  });

  await page.waitForFunction(() => {
    const target = document.querySelector('canvas');
    return Number(target?.dataset.panX) > 40 && Number(target?.dataset.panY) > 20;
  });
  await page.getByRole('button', { name: 'Reset zoom' }).click();
  const firstFinger = { x: x - 30, y };
  const secondFinger = { x: x + 30, y };
  await touch.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [{ id: 2, ...firstFinger }, { id: 3, ...secondFinger }]
  });
  await touch.send('Input.dispatchTouchEvent', {
    type: 'touchMove',
    touchPoints: [{ id: 2, x: x - 60, y }, { id: 3, x: x + 60, y }]
  });
  await touch.send('Input.dispatchTouchEvent', {
    type: 'touchEnd',
    touchPoints: []
  });
  await page.waitForFunction(() => Number(document.querySelector('[role="toolbar"]')?.textContent.match(/\d+(?=%)/)?.[0]) > 100);
  assert.ok(Number((await page.getByRole('toolbar', { name: 'Canvas zoom controls' }).getByText(/\d+%/).textContent()).replace('%', '')) > 100);
  await page.getByRole('button', { name: 'Reset zoom' }).click();
  assert.equal(await canvas.getAttribute('data-pan-x'), '0');
  assert.equal(await canvas.getAttribute('data-pan-y'), '0');
  assert.deepEqual(pageErrors, [], `touch pan produced page errors: ${pageErrors.join('; ')}`);
});
