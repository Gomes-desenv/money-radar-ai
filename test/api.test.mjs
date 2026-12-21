import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { createApiHandler } from "../server/handler.mjs";
import { generateReport } from "../server/gemini.mjs";

const root = resolve(import.meta.dirname, "..");
const silentLogger = { warn() {} };

const VALID_INPUT = {
  goalTitle: "Quitar cartão",
  goalAmount: 8000,
  goalMonths: 12,
  income: 4200,
  reserve: 600,
  fixedCosts: 2100,
  variableSpending: 1450,
  debtPayments: 480,
  scenarioTitle: "Celular",
  scenarioAmount: 3600,
  scenarioMode: "parcelado",
  scenarioInstallments: 10,
  notes: "Uso o limite no fim do mês.",
};

async function withServer(handler, fn) {
  const server = createServer(async (req, res) => {
    if (!(await handler(req, res))) {
      res.statusCode = 404;
      res.end("not found");
    }
  });
  await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
  const { port } = server.address();
  try {
    await fn(`http://127.0.0.1:${port}`);
  } finally {
    await new Promise((ok) => server.close(ok));
  }
}

const post = (url, body, headers = {}) =>
  fetch(url, { method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify(body) });

async function demoJson() {
  return JSON.parse(await readFile(resolve(root, "server/demo-report.json"), "utf8"));
}

function aiPayloadFromDemo(demo) {
  const copy = structuredClone(demo);
  delete copy.snapshot; delete copy.demoInput; delete copy.meta;
  return copy;
}

function okGeminiResponse(aiJson) {
  return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(aiJson) }] }, finishReason: "STOP" }], usageMetadata: { promptTokenCount: 100, candidatesTokenCount: 200 } }), { status: 200, headers: { "Content-Type": "application/json" } });
}

test("API em modo demo: health, analyze normalizado, validação e segurança", async () => {
  const handle = createApiHandler({ env: {}, analyzeLimit: 100, logger: silentLogger });
  await withServer(handle, async (base) => {
    const health = await (await fetch(`${base}/api/health`)).json();
    assert.equal(health.ok, true);
    assert.equal(health.aiConfigured, false);
    assert.equal(health.mode, "demo");
    assert.equal(health.demoAvailable, true);

    const bad = await post(`${base}/api/analyze`, { input: { goalTitle: "" } });
    assert.equal(bad.status, 400);

    for (const income of ["", null, -5000, 0, true, "4200"]) {
      const res = await post(`${base}/api/analyze`, { input: { ...VALID_INPUT, income } });
      assert.equal(res.status, 400, `income=${JSON.stringify(income)}`);
    }
    const badMode = await post(`${base}/api/analyze`, { input: { ...VALID_INPUT, scenarioMode: "xyz" } });
    assert.equal(badMode.status, 400);

    const plain = await fetch(`${base}/api/analyze`, { method: "POST", headers: { "Content-Type": "text/plain" }, body: JSON.stringify({ input: VALID_INPUT }) });
    assert.equal(plain.status, 415);
    const evil = await post(`${base}/api/analyze`, { input: VALID_INPUT }, { Origin: "https://evil.example" });
    assert.equal(evil.status, 403);

    const good = await post(`${base}/api/analyze`, { input: VALID_INPUT });
    assert.equal(good.status, 200);
    const payload = await good.json();
    assert.equal(payload.meta.mode, "demo");
    assert.equal(payload.meta.example, true);
    assert.equal(payload.report.routes.length, 4);
    assert.equal(payload.report.snapshot.monthlySurplus, 170);
    assert.equal(payload.meta.snapshot.monthlySurplus, 170);
    assert.equal(payload.report.demoInput, undefined);
    assert.equal(payload.report.meta, undefined);
    assert.equal(payload.report.disclaimer.includes("educativo"), true);
  });
});

test("API de leads exige consentimento, não guarda objetivo financeiro e deduplica", async () => {
  const dir = await mkdtemp(join(tmpdir(), "money-radar-leads-"));
  try {
    const handle = createApiHandler({ env: {}, dataDir: dir, leadLimit: 100, logger: silentLogger });
    await withServer(handle, async (base) => {
      const bad = await post(`${base}/api/leads`, { email: "invalido", consent: true });
      assert.equal(bad.status, 400);
      const noConsent = await post(`${base}/api/leads`, { email: "pessoa@exemplo.com", goal: "Quitar R$ 8.000" });
      assert.equal(noConsent.status, 400);
      assert.equal((await noConsent.json()).error, "consent_required");

      const good = await post(`${base}/api/leads`, { email: "Pessoa@Exemplo.com", goal: "Quitar cartão", source: "pro-modal", interest: "pro", consent: true });
      assert.equal(good.status, 201);
      const again = await post(`${base}/api/leads`, { email: "pessoa@exemplo.com", source: "pro-modal", consent: true });
      assert.equal(again.status, 200);
      assert.equal((await again.json()).alreadyRegistered, true);

      const lines = (await readFile(join(dir, "leads.jsonl"), "utf8")).trim().split("\n");
      assert.equal(lines.length, 1);
      const saved = JSON.parse(lines[0]);
      assert.equal(saved.email, "pessoa@exemplo.com");
      assert.equal(saved.source, "pro-modal");
      assert.equal(saved.interest, "pro");
      assert.equal(saved.consent, true);
      assert.equal(typeof saved.consentVersion, "string");
      assert.equal("goal" in saved, false);
      assert.deepEqual(Object.keys(saved).sort(), ["consent", "consentVersion", "createdAt", "email", "id", "interest", "source"]);
    });
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("rate limit devolve 429 com Retry-After", async () => {
  const dir = await mkdtemp(join(tmpdir(), "money-radar-limit-"));
  try {
    const handle = createApiHandler({ env: { AI_RATE_LIMIT_MAX: "1", AI_RATE_LIMIT_WINDOW_MS: "60000" }, dataDir: dir, logger: silentLogger });
    await withServer(handle, async (base) => {
      const first = await post(`${base}/api/analyze`, { input: VALID_INPUT });
      assert.equal(first.status, 200);
      const second = await post(`${base}/api/analyze`, { input: VALID_INPUT });
      assert.equal(second.status, 429);
      assert.ok(Number(second.headers.get("retry-after")) >= 1);
    });
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("generateReport usa Gemini com chave no cabeçalho, JSON validado e métricas", async () => {
  const demo = await demoJson();
  const aiJson = aiPayloadFromDemo(demo);
  let calls = 0;
  const fakeFetch = async (url, opts) => {
    calls += 1;
    assert.match(String(url), /gemini-3\.1-flash-lite:generateContent/);
    assert.equal(String(url).includes("key="), false);
    assert.equal(opts.headers["x-goog-api-key"], "test-key");
    const body = JSON.parse(opts.body);
    assert.equal(body.generationConfig.responseMimeType, "application/json");
    assert.equal(body.generationConfig.maxOutputTokens, 8000);
    assert.match(body.contents[0].parts[0].text, /Quitar/);
    assert.match(body.contents[0].parts[0].text, /meta_necessaria_por_mes_reais/);
    assert.match(body.contents[0].parts[0].text, /666\.67/);
    return okGeminiResponse(aiJson);
  };
  const { report, model, attempts, tokensIn, tokensOut } = await generateReport(demo.demoInput, { env: { GEMINI_API_KEY: "test-key" }, fetchImpl: fakeFetch });
  assert.equal(calls, 1);
  assert.equal(attempts, 1);
  assert.equal(tokensIn, 100);
  assert.equal(tokensOut, 200);
  assert.equal(model, "gemini-3.1-flash-lite");
  assert.equal(report.snapshot.monthlySurplus, 170);
  assert.deepEqual(report.routes.map((r) => r.quality), ["melhor", "equilibrado", "arriscado", "pior"]);
});

test("generateReport redige PII das observações antes de enviar à IA", async () => {
  const demo = await demoJson();
  const aiJson = aiPayloadFromDemo(demo);
  let sentPrompt = "";
  const fakeFetch = async (url, opts) => {
    sentPrompt = JSON.parse(opts.body).contents[0].parts[0].text;
    return okGeminiResponse(aiJson);
  };
  await generateReport({ ...demo.demoInput, notes: "Meu CPF é 123.456.789-00 e meu email é ana@exemplo.com" }, { env: { GEMINI_API_KEY: "test-key" }, fetchImpl: fakeFetch });
  assert.equal(sentPrompt.includes("123.456.789-00"), false);
  assert.equal(sentPrompt.includes("ana@exemplo.com"), false);
  assert.match(sentPrompt, /\[removido\]/);
});

test("generateReport repete uma vez em 503 e respeita o Retry-After em 429", async () => {
  const demo = await demoJson();
  const aiJson = aiPayloadFromDemo(demo);
  let calls = 0;
  const waits = [];
  const fakeFetch = async () => {
    calls += 1;
    if (calls === 1) return new Response(JSON.stringify({ error: { message: "high demand" } }), { status: 503, headers: { "Content-Type": "application/json" } });
    return okGeminiResponse(aiJson);
  };
  const result = await generateReport(demo.demoInput, { env: { GEMINI_API_KEY: "test-key" }, fetchImpl: fakeFetch, sleepImpl: async (ms) => { waits.push(ms); } });
  assert.equal(calls, 2);
  assert.equal(result.attempts, 2);
  assert.equal(waits.length, 1);

  let calls429 = 0;
  const waits429 = [];
  const fakeFetch429 = async () => {
    calls429 += 1;
    if (calls429 === 1) return new Response(JSON.stringify({ error: { message: "quota" } }), { status: 429, headers: { "Content-Type": "application/json", "Retry-After": "2" } });
    return okGeminiResponse(aiJson);
  };
  const r2 = await generateReport(demo.demoInput, { env: { GEMINI_API_KEY: "test-key" }, fetchImpl: fakeFetch429, sleepImpl: async (ms) => { waits429.push(ms); } });
  assert.equal(calls429, 2);
  assert.equal(waits429[0], 2000);
  assert.equal(r2.attempts, 2);
});

test("generateReport não repete timeout e preserva o código ai_timeout", async () => {
  let calls = 0;
  const fakeFetch = async () => {
    calls += 1;
    const err = new Error("timed out");
    err.name = "TimeoutError";
    throw err;
  };
  await assert.rejects(
    () => generateReport(VALID_INPUT, { env: { GEMINI_API_KEY: "test-key" }, fetchImpl: fakeFetch, sleepImpl: async () => {} }),
    (err) => err.code === "ai_timeout",
  );
  assert.equal(calls, 1);
});

test("generateReport refaz uma vez quando a IA devolve relatório inválido ou termo proibido", async () => {
  const demo = await demoJson();
  const aiJson = aiPayloadFromDemo(demo);
  let calls = 0;
  const fakeFetch = async () => {
    calls += 1;
    if (calls === 1) return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: "isto não é json" }] }, finishReason: "STOP" }] }), { status: 200, headers: { "Content-Type": "application/json" } });
    return okGeminiResponse(aiJson);
  };
  const result = await generateReport(demo.demoInput, { env: { GEMINI_API_KEY: "test-key" }, fetchImpl: fakeFetch });
  assert.equal(calls, 2);
  assert.equal(result.attempts, 2);

  let callsSchema = 0;
  const broken = structuredClone(aiJson);
  broken.routes = broken.routes.slice(0, 2);
  const fakeBroken = async () => {
    callsSchema += 1;
    return okGeminiResponse(callsSchema === 1 ? broken : aiJson);
  };
  const r1 = await generateReport(demo.demoInput, { env: { GEMINI_API_KEY: "test-key" }, fetchImpl: fakeBroken });
  assert.equal(callsSchema, 2);
  assert.equal(r1.report.routes.length, 4);

  let callsBanned = 0;
  const banned = structuredClone(aiJson);
  banned.verdict.headline = "Seu orçamento sai de controle agora";
  const fakeBanned = async () => {
    callsBanned += 1;
    return okGeminiResponse(callsBanned === 1 ? banned : aiJson);
  };
  const r2 = await generateReport(demo.demoInput, { env: { GEMINI_API_KEY: "test-key" }, fetchImpl: fakeBanned });
  assert.equal(callsBanned, 2);
  assert.notEqual(r2.report.verdict.headline, banned.verdict.headline);
});

test("handler mapeia timeout para 504 e limita a uma chamada", async () => {
  let calls = 0;
  const fakeFetch = async () => {
    calls += 1;
    const err = new Error("timed out");
    err.name = "TimeoutError";
    throw err;
  };
  const handle = createApiHandler({ env: { GEMINI_API_KEY: "test-key" }, fetchImpl: fakeFetch, analyzeLimit: 100, logger: silentLogger });
  await withServer(handle, async (base) => {
    const res = await post(`${base}/api/analyze`, { input: VALID_INPUT });
    assert.equal(res.status, 504);
    const payload = await res.json();
    assert.equal(payload.error, "ai_timeout");
    assert.equal(calls, 1);
  });
});

test("generateReport sem chave devolve erro ai_not_configured", async () => {
  await assert.rejects(() => generateReport({ goalTitle: "x", income: 1 }, { env: {} }), (err) => err.code === "ai_not_configured");
});
