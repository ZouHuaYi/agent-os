import test from "node:test";
import assert from "node:assert/strict";
import { AppError, toAppError } from "../src/errors/appError";

test("toAppError should preserve AppError", () => {
  const original = new AppError("MODEL_TIMEOUT", "timeout", { retriable: true });
  const next = toAppError(original, "UNKNOWN_ERROR", "fallback");
  assert.equal(next, original);
});

test("toAppError should wrap native error", () => {
  const wrapped = toAppError(new Error("boom"), "NETWORK_ERROR", "request failed");
  assert.equal(wrapped.code, "NETWORK_ERROR");
  assert.ok(wrapped.message.includes("request failed"));
  assert.ok(wrapped.message.includes("boom"));
});

