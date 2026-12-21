import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import {
  computeSnapshot,
  DISCLAIMER,
  findForbiddenCopy,
  normalizeInput,
  normalizeReport,
  parseNumber,
  redactSensitive,
  softenCopy,
  ROUTE_QUALITIES,
  ROUTE_IDS,
  validateInput,
} from "../server/report-contract.mjs";

const root = resolve(import.meta.dirname, "..");

const VALID_INPUT = {
  goalTitle: "Quitar R$ 8.000 do cartão",
  goalAmount: 8000,
  goalMonths: 12,
  income: 4200,
  reserve: 600,
  fixedCosts: 2100,
  variableSpending: 1450,
  debtPayments: 480,
  scenarioTitle: "Parcelar um celular novo de R$ 3.600 em 10x",
  scenarioAmount: 3600,
  scenarioMode: "parcelado",
  scenarioInstallments: 10,
  notes: "Uso o limite do cartão no fim do mês.",
};

test("parseNumber entende decimais com ponto, vírgula e formato brasileiro", () => {
  assert.equal(parseNumber("72.5"), 72.5);
  assert.equal(parseNumber("6,5"), 6.5);
  assert.equal(parseNumber("1.234,56"), 1234.56);
  assert.equal(parseNumber("1,234.56"), 1234.56);
  assert.equal(parseNumber("89"), 89);
  assert.equal(parseNumber(10.25), 10.25);
  for (const bad of ["", "   ", null, undefined, true, false, [], {}, "abc"]) {
    assert.equal(Number.isNaN(parseNumber(bad)), true, `deveria rejeitar ${JSON.stringify(bad)}`);
  }
});

test("normalizeInput limita dados e calcula o retrato com âncoras do objetivo", () => {
  const input = normalizeInput({ ...VALID_INPUT, goalTitle: "  Quitar cartão  ", goalAmount: "8000" });
  assert.equal(input.goalTitle, "Quitar cartão");
  assert.equal(input.scenarioInstallments, 10);
  const snap = computeSnapshot(input);
  assert.equal(snap.monthlySurplus, 170);
  assert.equal(snap.savingsRate, 0.0405);
  assert.equal(snap.debtShare, 0.1143);
  assert.equal(snap.reserveMonths, 0.1);
  assert.equal(snap.scenarioMonthlyCost, 360);
  assert.equal(snap.scenarioEffect, "mensal");
  assert.equal(snap.scenarioSignedMonthly, -360);
  assert.equal(snap.postScenarioMonthlySurplus, -190);
  assert.equal(snap.goalMonthlyNeeded, 666.67);
  assert.equal(snap.goalMonthsAtCurrentPace, 47.1);
  assert.equal(snap.goalMonthlyShortfall, 496.67);
  assert.equal(snap.goalMonthsAfterScenario, null);
});

test("computeSnapshot trata corte como economia e à vista como impacto único", () => {
  const avista = computeSnapshot(normalizeInput({ ...VALID_INPUT, scenarioMode: "avista", scenarioAmount: 1200 }));
  assert.equal(avista.scenarioEffect, "unico");
  assert.equal(avista.scenarioSignedMonthly, 0);
  assert.equal(avista.postScenarioMonthlySurplus, 170);
  assert.equal(avista.scenarioMonthlyCost, 1200);
  const corte = computeSnapshot(normalizeInput({ ...VALID_INPUT, scenarioMode: "corte", scenarioAmount: 150 }));
  assert.equal(corte.scenarioEffect, "economia_mensal");
  assert.equal(corte.scenarioSignedMonthly, 150);
  assert.equal(corte.postScenarioMonthlySurplus, 320);
  const negativo = computeSnapshot(normalizeInput({ goalTitle: "Sair do vermelho", income: 3000, fixedCosts: 2000, variableSpending: 900, debtPayments: 300, scenarioTitle: "Curso", scenarioAmount: 1200, scenarioMode: "avista" }));
  assert.equal(negativo.monthlySurplus, -200);
  assert.equal(negativo.savingsRate, -0.0667);
  assert.equal(normalizeInput({ scenarioMode: "parcelado", scenarioInstallments: 0 }).scenarioInstallments, 1);
});

test("validateInput rejeita vazios, negativos, texto e modo inválido", () => {
  assert.equal(validateInput(VALID_INPUT).ok, true);
  for (const income of ["", null, -5000, 0, true, "4200", []]) {
    assert.equal(validateInput({ ...VALID_INPUT, income }).ok, false, `income=${JSON.stringify(income)}`);
  }
  assert.equal(validateInput({ ...VALID_INPUT, scenarioMode: "xyz" }).ok, false);
  assert.equal(validateInput({ ...VALID_INPUT, goalTitle: "   " }).ok, false);
  assert.equal(validateInput({ ...VALID_INPUT, scenarioMode: "parcelado", scenarioInstallments: 0 }).ok, false);
  assert.equal(validateInput({ ...VALID_INPUT, notes: "x".repeat(901) }).ok, false);
  assert.equal(validateInput({ ...VALID_INPUT, goalMonths: 12.5 }).ok, false);
  assert.equal(validateInput({ ...VALID_INPUT, scenarioMode: "à vista" }).ok, true);
});

test("redactSensitive remove CPF, cartão, telefone e e-mail antes da IA", () => {
  const redacted = redactSensitive("Meu CPF é 123.456.789-00, cartão 4111 1111 1111 1111, tel (11) 91234-5678, email ana@exemplo.com");
  assert.equal(redacted.includes("123.456.789-00"), false);
  assert.equal(redacted.includes("4111 1111 1111 1111"), false);
  assert.equal(redacted.includes("91234-5678"), false);
  assert.equal(redacted.includes("ana@exemplo.com"), false);
  assert.equal(normalizeInput({ ...VALID_INPUT, notes: "CPF 123.456.789-00" }).notes.includes("123.456.789-00"), false);
});

test("normalizeReport ordena rotas, força snapshot, aplica limites e disclaimer do servidor", async () => {
  const demo = JSON.parse(await readFile(resolve(root, "server/demo-report.json"), "utf8"));
  const input = normalizeInput(demo.demoInput);
  const snap = computeSnapshot(input);
  const messy = structuredClone(demo);
  messy.routes = [messy.routes[3], messy.routes[0], messy.routes[2], messy.routes[1]];
  messy.snapshot = { monthlySurplus: 999999 };
  messy.insights = messy.insights.concat([{ kind: "alerta", title: "Extra 1", detail: "Ignorado", metric: "x" }, { kind: "alerta", title: "Extra 2", detail: "Ignorado", metric: "x" }, { kind: "alerta", title: "Extra 3", detail: "Ignorado", metric: "x" }]);
  messy.causes = messy.causes.concat([{ title: "Extra", evidence: "x", confidence: "alta" }, { title: "Extra", evidence: "x", confidence: "alta" }]);
  messy.plan = messy.plan.concat([{ week: 1, title: "Extra", detail: "x", effort: "baixo" }, { week: 2, title: "Extra 2", detail: "x", effort: "baixo" }]);
  messy.goal.centerLabel = "Um rótulo absurdamente longo que não caberia de jeito nenhum no nó central";
  messy.insights[0].title = "**Negrito** <script>alert(1)</script> \u202e invertido";
  messy.disclaimer = "Texto alterado pela IA.";
  const report = normalizeReport(messy, input, snap);
  assert.deepEqual(report.routes.map((r) => r.quality), ROUTE_QUALITIES);
  assert.deepEqual(report.routes.map((r) => r.id), Object.values(ROUTE_IDS));
  assert.equal(report.snapshot.monthlySurplus, 170);
  assert.equal(report.routes.every((r) => r.steps.length === 3), true);
  assert.equal(report.insights.length, 5);
  assert.equal(report.causes.length, 4);
  assert.ok(report.plan.length >= 6 && report.plan.length <= 8);
  assert.equal(report.plan.every((t) => t.week >= 1 && t.week <= 4), true);
  assert.equal(report.goal.centerLabel.length <= 28, true);
  assert.equal(report.disclaimer, DISCLAIMER);
  assert.equal(/[<>*\u202e]/.test(report.insights[0].title), false);
  assert.equal(findForbiddenCopy(report).length, 0);
});

test("softenCopy suaviza termos alarmistas remanescentes sem inversões e passa no linter", async () => {
  const softened = softenCopy({ a: "O objetivo fica praticamente inalcançável e a dívida é impagável.", b: ["inviabilizando o plano", "sai de controle", "Isso não é garantido que você consiga pagar.", "O crédito está garantido?", "Uma impossibilidade real.", "A dívida pode sair de controle."] });
  assert.match(softened.a, /distante no prazo/);
  assert.match(softened.b[0], /dificultando/);
  assert.equal(softened.b[2], "Isso não é certo que você consiga pagar.");
  assert.equal(softened.b[3], "O crédito é possível?");
  assert.equal(findForbiddenCopy({ verdict: { headline: "x", summary: "y" }, scenario: { headline: softened.a, summary: softened.b.join(" ") } }).length, 0);
  const { FORBIDDEN_COPY } = await import("../server/report-contract.mjs");
  for (const term of FORBIDDEN_COPY) {
    const out = softenCopy({ verdict: { headline: `Teste ${term} fim`, summary: "" } });
    assert.deepEqual(findForbiddenCopy(out), [], `sobrou termo proibido de "${term}": ${out.verdict.headline}`);
  }
});

test("normalizeReport rejeita relatório incompleto, incoerente ou com termos proibidos", async () => {
  const demo = JSON.parse(await readFile(resolve(root, "server/demo-report.json"), "utf8"));
  const input = normalizeInput(demo.demoInput);
  const snap = computeSnapshot(input);
  const semRotas = structuredClone(demo);
  semRotas.routes = semRotas.routes.slice(0, 2);
  assert.throws(() => normalizeReport(semRotas, input, snap), /quatro rotas|Faltam rotas/);
  const semEtapas = structuredClone(demo);
  semEtapas.routes[0].steps = semEtapas.routes[0].steps.slice(0, 2);
  assert.throws(() => normalizeReport(semEtapas, input, snap), /menos de 3 etapas/);
  const semInsights = structuredClone(demo);
  semInsights.insights = [];
  assert.throws(() => normalizeReport(semInsights, input, snap), /menos de 3 insights/);
  const semSemana = structuredClone(demo);
  semSemana.plan = semSemana.plan.filter((t) => t.week !== 3);
  assert.throws(() => normalizeReport(semSemana, input, snap), /semana 3/);
  const scoreInvertido = structuredClone(demo);
  scoreInvertido.routes[0].score = 10;
  scoreInvertido.routes[3].score = 99;
  assert.throws(() => normalizeReport(scoreInvertido, input, snap), /Pontuações incoerentes/);
  const proibido = structuredClone(demo);
  proibido.verdict.headline = "Seu orçamento sai de controle";
  assert.deepEqual(findForbiddenCopy(proibido), ["sai de controle"]);
});
