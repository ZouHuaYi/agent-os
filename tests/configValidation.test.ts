import test from "node:test";
import assert from "node:assert/strict";
import { getAppConfig } from "../src/config/appConfig";
import { validateConfig } from "../src/config/validateConfig";

test("validateConfig should pass default merged config", () => {
  const result = validateConfig(getAppConfig());
  assert.equal(result.ok, true);
});

test("validateConfig should fail invalid model url and threshold", () => {
  const cfg = getAppConfig();
  const bad = {
    ...cfg,
    models: {
      ...cfg.models,
      llm: {
        ...cfg.models.llm,
        provider: "openai_compatible",
        baseUrl: "not-a-url"
      }
    },
    drift: {
      ...cfg.drift,
      semanticThreshold: 0.2,
      tolerableSemanticThreshold: 0.5
    }
  };

  const result = validateConfig(bad);
  assert.equal(result.ok, false);
  assert.ok(result.errors.some((e) => e.includes("models.llm.baseUrl")));
  assert.ok(result.errors.some((e) => e.includes("drift.semanticThreshold")));
});

