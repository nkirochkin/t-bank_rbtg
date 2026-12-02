import { chromium } from 'playwright';
import assert from 'node:assert/strict';

const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  const errors = [];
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
  assert.deepEqual(errors, []);
  console.log('Employee, manager, approval and date-change screens verified.');
} finally {
  await browser.close();
}
