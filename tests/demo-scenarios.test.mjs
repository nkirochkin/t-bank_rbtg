import { test } from 'node:test';
import assert from 'node:assert/strict';
import { manualMainStep, readScenario, replay, runStep, scenarios, stepUrl } from '../src/demo/scenarios.ts';

test('every one-based URL restores its exact step and every sequence can be replayed', () => {
  for (const scenario of scenarios) {
    for (const [index, step] of scenario.steps.entries()) {
      const url = new URL(stepUrl(scenario, index), 'https://example.test');
      assert.equal(readScenario(url.search).step, step);
      assert.equal(readScenario(url.search).index, index);
      const state = replay(scenario, index);
      if (index > 0) assert.ok(state?.trip);
      assert.deepEqual(replay(scenario, index), state);
    }
  }
  assert.equal(readScenario('?scenario=no-hotel&step=999').index, 8);
  assert.equal(readScenario('?scenario=invalid&step=1'), undefined);
});

test('every pending manager decision has a 12-second demo answer', () => {
  for (const scenario of scenarios) {
    for (const [index, step] of scenario.steps.entries()) {
      const state = replay(scenario, index);
      if (!state?.trip.pending) continue;
      assert.equal(step.ms, 12000, scenario.id + ':' + index);
      assert.match(step.hint, /^Через 12 секунд Ирина /);
      assert.equal(step.showHintWhenCollapsed, true);
      const decision = step.waitForManager ? scenario.steps[index + 1] : step;
      assert.equal(decision.commands[0][1], 'irina');
      assert.equal(runStep(decision, state).trip.pending, undefined);
    }
  }
});

test('direct links restore intermediate states for both roles', () => {
  const scenario = (id) => scenarios.find((item) => item.id === id);
  assert.equal(replay(scenario('in-limit'), 4).trip.status, 'pending_approval');
  assert.equal(replay(scenario('in-limit'), 5).trip.status, 'approved');
  assert.equal(replay(scenario('in-limit'), 6).trip.status, 'in_trip');
  assert.equal(replay(scenario('returned'), 3).trip.status, 'returned');
  assert.equal(replay(scenario('no-hotel'), 3).trip.noHotelReason, undefined);
  assert.equal(replay(scenario('no-hotel'), 5).trip.noHotelReason, 'other');
  const priceCheck = replay(scenario('check-prices'), 4).trip;
  assert.equal(priceCheck.alternatives.length, 3);
  assert.ok(priceCheck.alternatives.every((option) => option.flightBack === priceCheck.flightBack && option.hotel === priceCheck.hotel));
  assert.equal(new Set(priceCheck.alternatives.map((option) => option.flightOut.departAt)).size, 3);
  assert.deepEqual(priceCheck.alternatives.map((option) => option.flightOut.number), ['SU 1192', 'SU 1194', 'SU 1196']);
  assert.equal(priceCheck.alternatives[1].flightOut.price, priceCheck.flightOut.price);
  assert.equal(priceCheck.flightBack.number, 'SU 1191');
  assert.equal(replay(scenario('approve-price-diff'), 2).trip.pending.kind, 'approve_price_diff');
  assert.equal(replay(scenario('replace-hotel'), 3).trip.pending.kind, 'approve_change');
});

test('the demo bar follows manually assembled and submitted trips', () => {
  const scenario = scenarios.find(({ id }) => id === 'in-limit');
  const draft = replay(scenario, 2).trip;
  const waiting = replay(scenario, 4).trip;
  const approved = replay(scenario, 5);
  const purchasing = runStep({ commands: [[{ type: 'beginPurchase' }, 'bot']] }, approved).trip;

  assert.equal(manualMainStep('/', undefined, false), undefined);
  assert.equal(manualMainStep('/', undefined, true), 0);
  assert.equal(manualMainStep('/loading', draft, true), 1);
  assert.equal(manualMainStep('/trip', draft, true), 2);
  assert.equal(manualMainStep('/review', draft, true), 3);
  assert.equal(manualMainStep('/status', waiting, true), 4);
  assert.equal(manualMainStep('/status', approved.trip, true), 5);
  assert.equal(manualMainStep('/status', purchasing, true), 5);
  assert.equal(manualMainStep('/approvals', waiting, true), 5);
  assert.equal(manualMainStep('/in-trip', replay(scenario, 6).trip, true), 6);
  assert.equal(manualMainStep('/rules', purchasing, true), undefined);
});

test('developer scenarios lead and untimed links land on the requested step', () => {
  assert.deepEqual([...new Set(scenarios.map(({ group }) => group))], ['Разработчик', 'Продакт', 'Юрист', 'Бриф']);
  assert.equal(scenarios[0].id, 'check-prices');
  assert.equal(readScenario('?scenario=check-prices&step=2').step.ms, undefined);
  assert.equal(readScenario('?scenario=check-prices&step=3').step.ms, 850);
});

test('applications share a participant thread and have distinct message identities', () => {
  const scenario = scenarios.find(({ id }) => id === 'in-limit');
  const draft = replay(scenario, 3);
  const submit = scenario.steps[3];
  const first = runStep(submit, draft);
  const second = runStep(submit, { ...draft, trip: { ...draft.trip, id: 'another-trip' } });
  assert.equal(first.trip.threadId, 'anton-irina');
  assert.equal(second.trip.threadId, first.trip.threadId);
  assert.notEqual(first.messages[0].id, second.messages[0].id);
  assert.equal(first.messages[0].at, first.trip.sentAt);
  assert.match(first.trip.sentAt, /11:32:00/);
});
