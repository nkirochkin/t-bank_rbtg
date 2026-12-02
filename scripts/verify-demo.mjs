import { chromium } from 'playwright';
import assert from 'node:assert/strict';

const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  const errors = [];
  page.setDefaultTimeout(12000);
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('response', (response) => {
    if (response.status() >= 400) errors.push(response.status() + ' ' + response.url());
  });

  await page.goto('http://127.0.0.1:4173/');
  await page.getByRole('heading', { name: 'Куда поедем?' }).waitFor();
  await page.getByRole('button', { name: 'Конференция' }).click();
  await page.getByRole('button', { name: 'Собрать поездку' }).click();
  await page.getByRole('heading', { name: 'Поездка в Казань собрана' }).waitFor();
  await page.getByRole('checkbox', { name: 'Ознакомлен с условиями командировки' }).check();
  await page.getByRole('button', { name: 'Отправить на согласование' }).click();
  await page.getByRole('heading', { name: 'Проверьте и отправьте' }).waitFor();
  await page.getByRole('button', { name: 'Отправить на согласование' }).click();
  await page.getByRole('link', { name: 'Ирина' }).click();
  await page.getByRole('heading', { name: 'Поездка Антона в Казань' }).waitFor();
  await page.getByText('Конференция', { exact: true }).waitFor();
  await page.getByRole('button', { name: 'Согласовать поездку', exact: true }).click();
  await page.getByRole('link', { name: 'Антон' }).click();
  await page.getByRole('heading', { name: 'Поездка согласована', exact: true }).waitFor();
  await page.getByRole('button', { name: 'Изменить даты поездки' }).click();
  await page.getByRole('button', { name: 'Отправить запрос' }).click();
  await page.getByRole('link', { name: 'Ирина' }).click();
  await page.getByRole('button', { name: 'Согласовать перенос' }).click();
  await page.getByRole('link', { name: 'Антон' }).click();
  await page.getByRole('heading', { name: 'Даты перенесли', exact: true }).waitFor();
  assert.match(await page.locator('.itinerary-total').innerText(), /27\s000\s₽/u);
  await page.getByRole('link', { name: 'Мои поездки' }).click();
  await page.getByRole('heading', { name: 'Санкт-Петербург' }).waitFor();
  await page.getByText('3–5 декабря, конференция', { exact: true }).waitFor();
  await page.reload();
  await page.getByText('3–5 декабря, конференция', { exact: true }).waitFor();
  await page.getByRole('link', { name: 'Правила', exact: true }).click();
  await page.getByRole('heading', { name: 'Правила поездок' }).waitFor();
  assert.equal(await page.getByRole('table').count(), 2);

  await page.getByRole('link', { name: 'Новая поездка', exact: true }).click();
  assert.equal(await page.locator('.hero-flight').count(), 0);
  await page.getByRole('button', { name: /^Даты / }).click();
  await page.getByRole('button', { name: '6 декабря 2026 г.', exact: true }).click();
  await page.getByRole('button', { name: '9 декабря 2026 г.', exact: true }).click();
  await page.getByRole('button', { name: 'Подтвердить даты' }).click();
  await page.getByRole('button', { name: 'Собрать поездку' }).click();
  await page.getByRole('heading', { name: 'Поездка в Казань собрана' }).waitFor();
  await page.getByText('6–9 декабря, встреча с командой', { exact: true }).waitFor();
  assert.match(await page.locator('.summary-price').innerText(), /30\s700\s₽/u);
  const terms = page.getByRole('button', { name: /^Условия командировки/ });
  await terms.click();
  assert.equal(await terms.getAttribute('aria-expanded'), 'true');
  await terms.click();
  assert.equal(await terms.getAttribute('aria-expanded'), 'false');
  assert.deepEqual(errors, []);
  console.log('Employee, manager, approval and date-change screens verified.');
} finally {
  await browser.close();
}
