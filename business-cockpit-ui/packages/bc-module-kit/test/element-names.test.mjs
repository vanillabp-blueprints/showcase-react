// The names of the web components: the prefix of the module, the build id and a short name whose
// segments are split by '--'. The examples are the ones of the description of the cockpit.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createElementNames, elementPrefix } from '@acme/bc-module-kit';

test('PKG-051 elementPrefix turns a module id into the prefix of its web components', () => {
  assert.equal(elementPrefix('taxi-ride'), 'taxi-ride');
  assert.equal(elementPrefix('TaxiRide'), 'taxi-ride');
  assert.equal(elementPrefix('loan_approval.2'), 'loan-approval-2');
  assert.equal(elementPrefix('4711'), 'wm-4711');
});

test('PKG-053 createElementNames puts -- between two segments of the short name', () => {
  const names = createElementNames('TaxiRide', 'mvaro4w0');
  assert.equal(names.userTask('TaxiRide', 'assessRisk', 'form'), 'taxi-ride-mvaro4w0-taxi-ride--assess-risk--form');
  assert.equal(names.workflow('TaxiRide', 'page'), 'taxi-ride-mvaro4w0-taxi-ride--page');
  assert.equal(names.custom('price-chart'), 'taxi-ride-mvaro4w0-price-chart');
  assert.equal(names.userTask('taxi__ride', 'assess_risk', 'information'), 'taxi-ride-mvaro4w0-taxi-ride--assess-risk--information');
});

test('PKG-053 a part or a custom short name with -- is refused, and so is a BPMN id with neither a letter nor a digit', () => {
  const names = createElementNames('TaxiRide', 'mvaro4w0');
  assert.throws(() => names.workflow('TaxiRide', 'page--two'), TypeError);
  assert.throws(() => names.custom('price--chart'), TypeError);
  assert.throws(() => names.custom('PriceChart'), TypeError);
  assert.throws(() => names.workflow('__', 'page'), TypeError);
  assert.throws(() => names.userTask('TaxiRide', '-.-', 'form'), TypeError);
});
