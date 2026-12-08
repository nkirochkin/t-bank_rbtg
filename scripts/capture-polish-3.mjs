import { chromium } from 'playwright';
import { mkdir } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { replay, runStep, scenarios, mainScenario, stepUrl } from '../src/demo/scenarios.ts';

const root = 'http://127.0.0.1:4173';
const folder = '/tmp/polish-3-screens';
await mkdir(folder, { recursive: true });
const browser = await chromium.launch();
const button = (page, name) => page.getByRole('button', { name, exact: true });
const first = replay(mainScenario, 4);
const approved = replay(mainScenario, 5);
const second = runStep(mainScenario.steps[3], { ...replay(mainScenario, 3), trip: { ...replay(mainScenario, 3).trip, id: 'another-trip' } });

async function save(page, width, name) {
  await page.evaluate(async () => { await document.fonts.ready; });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true, name + ' overflow');
  await page.screenshot({ path: folder + '/' + name + '-' + width + '.png', fullPage: true, animations: 'disabled' });
  console.log(name, width);
}

async function seed(page, trip, trips) {
  await page.goto(root + '/?manual=1');
  await page.evaluate(({ id, trips }) => sessionStorage.setItem('t-chemodany-demo', JSON.stringify({
    version: 5, state: { trips, id, fields: {}, fixture: 'returned' },
  })), { id: trip.trip.id, trips });
}

try {
  for (const width of [1440, 375]) {
    const page = await browser.newPage({ viewport: { width, height: width === 1440 ? 900 : 812 }, reducedMotion: 'reduce' });
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto(root + '/');
    await page.waitForURL(/scenario=check-prices&step=1$/);
    const role = page.getByRole('button', { name: /Антон · сценарии/ });
    assert.equal(await role.getAttribute('aria-expanded'), 'true');
    await button(page, 'Сценарии демо').click();
    assert.deepEqual(await page.locator('.demo-group h2').allTextContents(), ['Разработчик', 'Продакт', 'Юрист', 'Бриф']);
    await save(page, width, '01-scenarios');

    await page.goto(root + '/?scenario=check-prices&step=2');
    await page.waitForURL(/\/trip\?scenario=check-prices&step=2$/);
    await page.waitForTimeout(1000);
    assert.match(page.url(), /step=2$/);
    const beforeMap = page.url();
    await button(page, 'На карте').click();
    const modal = page.getByRole('dialog', { name: 'Azimut Бауман' });
    await modal.locator('.map-office').waitFor();
    await modal.getByText('Пунктир: 16 мин до офиса', { exact: true }).waitFor();
    await save(page, width, '03-map');
    await page.keyboard.press('Escape');
    await modal.waitFor({ state: 'hidden' });
    assert.equal(page.url(), beforeMap);
    await page.getByRole('button', { name: /^Условия командировки/ }).click();
    await save(page, width, '03-terms');

    await seed(page, first, [first, second]);
    await page.goto(root + '/approvals');
    assert.match(page.url(), /\/approvals$/);
    await page.locator('.workflow-request').first().waitFor();
    assert.equal(await page.locator('.workflow-request').count(), 2);
    assert.equal(await page.locator('.workflow-inbox-item.selected').count(), 1);
    await save(page, width, '08-manager');
    await page.goto(root + '/status');
    await page.getByRole('link', { name: 'Чат с Ириной' }).click();
    await page.waitForURL(/\/thread$/);
    await page.locator('.workflow-request').first().waitFor();
    assert.equal(await page.locator('.workflow-request').count(), 2);
    assert.equal(await button(page, 'Согласовать').count(), 0);
    await save(page, width, '08-employee');
    await page.goto(root + '/status');
    await page.getByRole('link', { name: 'Чат поддержки' }).click();
    await page.waitForURL(/dialog=support/);
    await page.getByRole('heading', { name: 'Поддержка', exact: true }).waitFor();
    assert.equal(await page.getByRole('dialog').count(), 0);
    await save(page, width, '08-support');
 
    await seed(page, approved, [approved]);
    await page.goto(root + '/status');
    await page.getByRole('button', { name: /История заявки/ }).click();
    await page.locator('.history-actor').first().waitFor();
    await page.locator('.workflow-history').getByText('14:32').waitFor();
    await page.locator('.workflow-history').getByText('14:40').waitFor();
    await save(page, width, '10-history');
    await page.goto(root + '/trips');
    await page.locator('.my-trip-stepper').first().waitFor();
    assert.equal(await page.getByRole('heading', { name: 'Черновики', exact: true }).count(), 0);
    await save(page, width, '14-trips');
    assert.deepEqual(errors, []);
    await page.close();
  }
} finally {
  await browser.close();
}
