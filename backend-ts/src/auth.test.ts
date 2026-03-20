import test from "node:test";
import assert from "node:assert/strict";

import { normalizePhone } from "./auth.js";

test("normalizePhone removes formatting", () => {
  assert.equal(normalizePhone("(55) 99999-1111"), "55999991111");
});
