import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readScenario, replay, scenarios, stepUrl } from '../src/demo/scenarios.ts';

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

test('direct links restore intermediate states for both roles', () => {
  const scenario = (id) => scenarios.find((item) => item.id === id);
  assert.equal(replay(scenario('in-limit'), 4).trip.status, 'pending_approval');
  assert.equal(replay(scenario('in-limit'), 5).trip.status, 'approved');
  assert.equal(replay(scenario('in-limit'), 6).trip.status, 'in_trip');
  assert.equal(replay(scenario('returned'), 3).trip.status, 'returned');
  assert.equal(replay(scenario('no-hotel'), 3).trip.noHotelReason, undefined);
  assert.equal(replay(scenario('no-hotel'), 5).trip.noHotelReason, 'other');
  assert.equal(replay(scenario('check-prices'), 4).trip.alternatives.length, 1);
  assert.equal(replay(scenario('approve-price-diff'), 2).trip.pending.kind, 'approve_price_diff');
  assert.equal(replay(scenario('replace-hotel'), 3).trip.pending.kind, 'approve_change');
});
