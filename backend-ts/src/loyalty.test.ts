import test from "node:test";
import assert from "node:assert/strict";

import { createCouponBatchCode, createCouponCode, freeAvailable, freeGenerated, pointsToNext } from "./loyalty.js";

test("freeGenerated follows floor blocks of 10", () => {
  assert.equal(freeGenerated(0), 0);
  assert.equal(freeGenerated(9), 0);
  assert.equal(freeGenerated(10), 1);
  assert.equal(freeGenerated(27), 2);
});

test("pointsToNext returns modulo progress", () => {
  assert.equal(pointsToNext(0), 0);
  assert.equal(pointsToNext(7), 7);
  assert.equal(pointsToNext(10), 0);
  assert.equal(pointsToNext(27), 7);
});

test("freeAvailable never drops below zero", () => {
  assert.equal(freeAvailable(27, 0), 2);
  assert.equal(freeAvailable(27, 1), 1);
  assert.equal(freeAvailable(27, 4), 0);
});

test("coupon codes follow public format", () => {
  assert.match(createCouponCode(), /^CCP-[A-Z0-9]{10}$/);
  assert.match(createCouponBatchCode(), /^LOTE-[A-Z0-9]{8}$/);
});
