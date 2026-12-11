import test from "node:test";
import assert from "node:assert/strict";
import { validateCoordinates } from "../services/locationService.js";

test("validateCoordinates accepts valid lat/lng and rejects out-of-range inputs", () => {
  assert.equal(validateCoordinates(17.4483, 78.3915), true);
  assert.equal(validateCoordinates("17.4483", "78.3915"), true);
  assert.equal(validateCoordinates(91, 78), false);
  assert.equal(validateCoordinates(17, 181), false);
  assert.equal(validateCoordinates("abc", "def"), false);
});
