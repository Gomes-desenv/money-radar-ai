// Gera o mapa de exemplo usado no modo demonstração e no fallback estático.
// Uso (PowerShell): $env:GEMINI_API_KEY = "..."; node scripts/generate-demo.mjs
// Uso (bash):      GEMINI_API_KEY=... node scripts/generate-demo.mjs
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { loadLocalEnv } from "../server/env.mjs";
import { generateReport } from "../server/gemini.mjs";
import { computeSnapshot, findForbiddenCopy, normalizeInput, validateInput } from "../server/report-contract.mjs";

loadLocalEnv();

export const DEMO_INPUT = {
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
  notes: "Meu salário cai todo dia 5 e eu costumo usar o limite do cartão quando aperta no fim do mês.",
};

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "..");

async function main() {
  const check = validateInput(DEMO_INPUT);
  if (!check.ok) throw new Error(`DEMO_INPUT inválido: ${check.message}`);
  const input = normalizeInput(DEMO_INPUT);
  const snapshot = computeSnapshot(input);
  const started = Date.now();
  const { report, model } = await generateReport(DEMO_INPUT);
  const banned = findForbiddenCopy(report);
  if (banned.length) throw new Error(`Relatório de exemplo contém termos proibidos: ${banned.join(", ")}`);
  const full = { ...report, snapshot, demoInput: input, meta: { mode: "demo", model, generatedAt: new Date().toISOString() } };
  const json = JSON.stringify(full, null, 2) + "\n";
  await mkdir(resolve(root, "server"), { recursive: true });
  await mkdir(resolve(root, "public"), { recursive: true });
  await writeFile(resolve(root, "server", "demo-report.json"), json, "utf8");
  await writeFile(resolve(root, "public", "demo-report.json"), json, "utf8");
  console.log(`Demo gerado com ${model} em ${((Date.now() - started) / 1000).toFixed(1)}s`);
  console.log(`Manchete: ${full.verdict.headline}`);
  console.log(`Rotas: ${full.routes.map((r) => `${r.quality}=${r.title} (${r.outcome})`).join(" | ")}`);
}

main().catch((error) => {
  console.error("Falha ao gerar demo:", error?.message || error);
  process.exit(1);
});
