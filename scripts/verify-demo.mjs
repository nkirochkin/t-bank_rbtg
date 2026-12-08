import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { scenarios, stepUrl } from '../src/demo/scenarios.ts';

const browser = await chromium.launch({ ...(process.env.TBANK_SINGLE_PROCESS ? { args: ['--single-process', '--no-zygote'] } : {}), ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}) });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
const root = 'http://127.0.0.1:4173';
const errors = [];
page.setDefaultTimeout(10000);
page.on('pageerror', (error) => errors.push(error.message));
page.on('response', (response) => {
  if (response.status() >= 400 && response.url().startsWith(root)) errors.push(response.status() + ' ' + response.url());
});

const heading = (name) => page.getByRole('heading', { name, exact: true });
const button = (name) => page.getByRole('button', { name, exact: true });
const link = (name) => page.getByRole('link', { name, exact: true });
const go = (path) => page.goto(root + path);

async function start(scenario) {
  await go('/');
  await page.evaluate(() => sessionStorage.clear());
  await go(scenario ? '/?scenario=' + scenario : '/?manual=1');
  if (!scenario) {
    await page.getByRole('combobox', { name: 'Куда' }).fill('Каз');
    await page.getByRole('option', { name: /Казань/ }).click();
    await button('2 декабря 2026 г.').click();
    await button('11:00').click();
    await heading('Казань, 2 декабря, к 11:00').waitFor();
  }
  await page.getByRole('main').getByRole('button', { name: 'Собрать поездку', exact: true }).click();
  await heading('Собираем поездку').waitFor();
  await heading('Поездка в Казань собрана').waitFor();
}

async function submit() {
  await button('Отправить на согласование').click();
  await heading('Проверьте и отправьте').waitFor();
  await button('Отправить на согласование').click();
  await heading('На согласовании').waitFor();
}
async function actAsIrina() {
  const role = page.getByRole('button', { name: 'Антон · сценарии и шаги' });
  if (await role.getAttribute('aria-expanded') === 'false') await role.click();
  await button('Сценарии демо').click();
  await page.getByRole('region', { name: 'Сценарии демо' }).getByRole('button', { name: 'Ответить за Ирину', exact: true }).click();
}
async function approve() {
  await actAsIrina();
  await page.locator('.workflow-thread').getByRole('button', { name: 'Согласовать', exact: true }).click();
  await page.getByText('Поездка согласована', { exact: true }).waitFor();
  await go('/status');
}
async function editAndApproveDates() {
  await button('Изменить даты поездки').click();
  await page.getByRole('button', { name: /^Даты / }).click();
  await button('3 декабря 2026 г.').click();
  await button('5 декабря 2026 г.').click();
  await button('Подтвердить даты').click();
  await page.getByLabel('Причина для руководителя').fill('Встречу перенесли на четверг');
  assert.match(await page.locator('.workflow-journey-totals').innerText(), /27\s000\s₽/u);
  await button('Отправить заявку').click();
  await page.waitForURL(/\/status$/);
  await page.locator('.workflow-date-edit').waitFor({ state: 'hidden' });
  await heading('На согласовании').waitFor();
  assert.match(await page.locator('.workflow-journey-totals').innerText(), /25\s200\s₽/u);
  await actAsIrina();
  await button('Согласовать перенос').click();
  await go('/status');
  await heading('Даты перенесли').waitFor();
  assert.match(await page.locator('.workflow-journey-totals').innerText(), /27\s000\s₽/u);
}

try {
  await start();
  const summary = page.locator('.workflow-summary');
  assert.match(await summary.locator('.workflow-summary-total').innerText(), /25\s200\s₽/u);
  assert.equal(await summary.getByText('Бронь', { exact: true }).count(), 0);
  await summary.getByText('по норме', { exact: true }).waitFor();
  assert.equal(await page.getByRole('checkbox').count(), 0);
  await submit();
  await approve();
  await editAndApproveDates();
  await button('Перейти к поездке').click();
  await heading('Вы в поездке').waitFor();
  await button('Билеты').click();
  await page.getByRole('dialog', { name: 'Билеты' }).waitFor();
  await page.keyboard.press('Escape');
  await link('Мои поездки').click();
  await heading('Мои поездки').waitFor();
  await page.getByText('3–5 декабря, встреча с командой', { exact: true }).waitFor();

  await start('returned');
  await submit();
  await actAsIrina();
  await page.locator('.workflow-request').getByRole('button', { name: 'Вернуть с комментарием' }).click();
  assert.equal(await page.locator('.workflow-composer strong').count(), 0);
  await page.getByRole('textbox', { name: 'Комментарий к возврату' }).fill('Возьми Azimut Бауман, остальное ок');
  await button('Вернуть заявку').click();
  await go('/status');
  await heading('Заявку вернули с комментарием').waitFor();
  await page.waitForFunction(() => [...document.querySelectorAll('button')].some((item) => item.textContent === 'Отправить снова' && item.disabled));
  await link('Заменить отель').click();
  await page.locator('.hotel-card').filter({ hasText: 'Azimut' }).getByRole('button', { name: 'Выбрать', exact: true }).click();
  await button('Отправить снова').click();
  await heading('На согласовании').waitFor();

  await start('no-hotel');
  await button('Отель не нужен').click();
  assert.equal(await page.getByText('Выберите причину, чтобы отправить заявку').count(), 0);
  await button('Отправить на согласование').click();
  await page.getByRole('alert').getByText('Выберите причину, чтобы отправить заявку').waitFor();
  await button('Другое').click();
  await page.getByLabel('Причина', { exact: true }).fill('Остановлюсь у коллеги');
  await button('Сохранить причину').click();
  await submit();
  await actAsIrina();
  await page.locator('.workflow-request').getByText('Остановлюсь у коллеги', { exact: true }).waitFor();
  assert.match(await page.locator('.workflow-request').innerText(), /15\s600\s₽/u);
  await page.locator('.workflow-thread').getByRole('button', { name: 'Согласовать', exact: true }).click();
  await go('/status');
  await link('Добавить отель').click();
  await page.locator('.hotel-card').filter({ hasText: 'Azimut' }).getByRole('button', { name: 'Выбрать', exact: true }).click();
  await button('Отправить заявку Ирине').click();
  await page.getByText('Отель на согласовании', { exact: true }).waitFor();
  await go('/manager');
  await button('Согласовать отель').click();
  await go('/status');
  await page.getByText(/Azimut Бауман/).waitFor();

  await start('check-prices');
  await button('Отправить на согласование').click();
  await page.getByText('Проверяем цены и места…', { exact: true }).waitFor();
  await page.getByText('Цена изменилась', { exact: true }).waitFor();
  await button('Проверить и отправить').click();
  await page.getByText('Рейс 07:40 закончился', { exact: true }).waitFor();
  const flights = page.getByRole('heading', { name: 'Перелёты', exact: true }).locator('../..');
  assert.equal(await flights.locator('.workflow-ticket').count(), 2);
  assert.equal(await flights.getByText('08:05', { exact: true }).count(), 0);
  await flights.getByRole('button', { name: 'Заменить', exact: true }).click();
  const replacement = page.getByRole('dialog', { name: 'Выберите рейс' });
  await replacement.getByText('08:05', { exact: true }).waitFor();
  await replacement.getByRole('button', { name: 'Выбрать', exact: true }).click();
  await replacement.waitFor({ state: 'hidden' });
  await flights.getByText('08:05', { exact: true }).waitFor();
  await submit();

  await start('approve-price-diff');
  await submit();
  await approve();
  await page.getByText('Цена изменилась при бронировании', { exact: true }).waitFor();
  await go('/manager');
  await button('Согласовать доплату').click();
  await go('/status');
  await button('Перейти к поездке').waitFor();

  await start('booking-changed');
  await submit();
  await approve();
  await page.getByText('В Azimut Бауман закончились номера', { exact: true }).waitFor();
  await button('Забронировать').click();
  await button('Перейти к поездке').waitFor();

  await start('flight-cancelled');
  await submit();
  await approve();
  await page.getByText('Рейс отменили', { exact: true }).waitFor();
  await button('Взять').click();

  await start('replace-hotel');
  await submit();
  await approve();
  await link('Изменить отель').click();
  await page.locator('.hotel-card').filter({ hasText: 'Татарстан' }).getByRole('button', { name: 'Выбрать', exact: true }).click();
  await button('Отправить заявку Ирине').click();
  await heading('На согласовании').waitFor();
  await page.locator('.workflow-journey-totals').getByText(/Azimut Бауман/).waitFor();
  await actAsIrina();
  await button('Согласовать изменение').click();
  await go('/status');
  await page.locator('.workflow-journey-totals').getByText(/Татарстан/).waitFor();

  for (const width of [1440, 1024, 768, 375]) {
    await page.setViewportSize({ width, height: 820 });
    for (const path of ['/', '/status', '/manager', '/trips', '/rules']) {
      await go(path);
      await page.locator('main').waitFor();
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      assert.ok(overflow <= 1, path + ' overflows by ' + overflow + ' px at ' + width + ' px');
    }
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.evaluate(() => sessionStorage.clear());
  await go('/?scenario=in-limit&step=5');
  await page.waitForURL(/\/status\?scenario=in-limit&step=5/);
  const roleChip = page.getByRole('button', { name: /сценарии и шаги/i });
  // In a guided scenario the bar opens expanded so the next action is visible.
  assert.equal(await roleChip.getAttribute('aria-expanded'), 'true');
  await button('Пропустить').click();
  await page.waitForURL(/\/approvals\?scenario=in-limit&step=6/);
  await page.getByRole('status').getByText(/Теперь вы Ирина/).waitFor();
  await page.reload();
  await page.getByText('Поездка согласована', { exact: true }).waitFor();
  await button('К поездке').click();
  await heading('Вы в поездке').waitFor();
  await button('Следующий сценарий').waitFor();
  await button('Предыдущий шаг').click();
  await page.waitForURL(/step=6$/);

  await page.setViewportSize({ width: 375, height: 812 });
  await button('Сценарии демо').click();
  await page.getByRole('region', { name: 'Сценарии демо' }).getByText('Поездка без отеля').click();
  await page.waitForURL(/scenario=no-hotel&step=1/);
  await go('/?scenario=no-hotel&step=4');
  await page.getByText('Выберите причину, чтобы отправить заявку', { exact: true }).waitFor();
  const bar = await page.locator('.demo-bar').boundingBox();
  assert.ok(bar && Math.abs(bar.x - 12) < 1 && Math.abs(bar.width - 351) < 1);
  await button('Сценарии демо').click();
  await button('Сбросить демо').click();
  await page.waitForURL(/scenario=check-prices&step=1$/);

  let verifiedLinks = 0;
  for (const width of [1440, 375]) {
    await page.setViewportSize({ width, height: 900 });
    for (const scenario of scenarios) {
      for (const [index] of scenario.steps.entries()) {
        const path = stepUrl(scenario, index);
        await go(path);
        await page.locator('main').waitFor();
        assert.equal(page.url(), root + path);
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
        assert.ok(overflow <= 1, path + ' overflows by ' + overflow + ' px at ' + width + ' px');
        verifiedLinks++;
      }
    }
  }

  await page.setViewportSize({ width: 1440, height: 900 });
  await go('/trip?scenario=in-limit&step=3');
  await button('Ещё фото').click();
  const gallery = page.getByRole('dialog', { name: 'Azimut Бауман' });
  await gallery.getByText('2 / 5', { exact: true }).waitFor();
  await page.keyboard.press('ArrowRight');
  await gallery.getByText('3 / 5', { exact: true }).waitFor();
  await gallery.getByRole('button', { name: 'Фото 1', exact: true }).click();
  await gallery.getByText('1 / 5', { exact: true }).waitFor();
  await page.keyboard.press('Escape');
  await gallery.waitFor({ state: 'hidden' });
  const beforeMap = page.url();
  await button('На карте').click();
  const map = page.getByRole('dialog', { name: 'Azimut Бауман' });
  await map.getByText('Пунктир: 16 мин до офиса').waitFor();
  await page.keyboard.press('Escape');
  await map.waitFor({ state: 'hidden' });
  assert.equal(page.url(), beforeMap);
  await go('/hotels');
  await heading('Выберите отель').waitFor();
  await page.getByRole('button', { name: 'Фото отеля «Suvar Studio»' }).click();
  await page.getByRole('dialog', { name: 'Suvar Studio' }).getByText('1 / 1', { exact: true }).waitFor();
  await page.keyboard.press('Escape');

  assert.deepEqual(errors, []);
  console.log('Employee and manager flows verified. Opened ' + verifiedLinks + ' scenario link and viewport combinations.');
} finally {
  await browser.close();
}
