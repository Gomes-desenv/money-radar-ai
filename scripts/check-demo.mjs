// Verifica a integridade do mapa de exemplo antes de publicar.
import { readFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { computeSnapshot, findForbiddenCopy, normalizeInput, normalizeReport } from "../server/report-contract.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "..");

function normalizeSpaces(s) {
  return String(s || "").replace(/\s+/g, " ");
}

async function main() {
  const serverRaw = await readFile(resolve(root, "server", "demo-report.json"), "utf8");
  const publicRaw = await readFile(resolve(root, "public", "demo-report.json"), "utf8");
  const problems = [];
  if (serverRaw !== publicRaw) problems.push("server/demo-report.json e public/demo-report.json estão diferentes.");
  const demo = JSON.parse(serverRaw);
  const input = normalizeInput(demo.demoInput);
  const snapshot = computeSnapshot(input);
  const report = normalizeReport(demo, input, snapshot);
  for (const [key, value] of Object.entries(snapshot)) {
    if (demo.snapshot?.[key] !== value) problems.push(`snapshot.${key} desatualizado no fixture (${demo.snapshot?.[key]} ≠ ${value}).`);
  }
  const banned = findForbiddenCopy(report);
  if (banned.length) problems.push(`Termos proibidos no exemplo: ${banned.join(", ")}.`);
  if (report.routes.length !== 4) problems.push("O exemplo precisa ter 4 rotas.");
  const allText = normalizeSpaces(JSON.stringify(report)).toLowerCase();
  if (input.goalMonths > 0) {
    const mentionsDeadline = report.routes.every((r) => {
      const outcome = normalizeSpaces(r.outcome).toLowerCase();
      return /\b\d+\s*(meses|mês)\b/.test(outcome) || /prazo/.test(outcome) || /anos?/.test(outcome);
    });
    if (!mentionsDeadline) problems.push(`Alguma rota não indica prazo/resultado em relação aos ${input.goalMonths} meses desejados.`);
  }
  if (snapshot.goalMonthlyNeeded) {
    const needed = String(Math.round(snapshot.goalMonthlyNeeded));
    const neededCents = snapshot.goalMonthlyNeeded.toFixed(2).replace(".", ",");
    if (!allText.includes(needed) && !allText.includes(neededCents)) problems.push(`A conta-âncora (${neededCents} por mês para bater o prazo) não aparece no relatório.`);
  }
  if (snapshot.postScenarioMonthlySurplus <= 0 && input.goalAmount > 0 && report.scenario.delayMonths <= 0) {
    problems.push("O cenário deixa a sobra negativa, então delayMonths precisa ser positivo.");
  }
  if (problems.length) {
    console.error("Mapa de exemplo reprovado:\n- " + problems.join("\n- "));
    process.exit(1);
  }
  console.log(`Mapa de exemplo aprovado: ${report.goal.title} | ${report.routes.map((r) => `${r.quality}: ${r.outcome}`).join(" | ")}`);
}

main().catch((error) => {
  console.error("Falha ao verificar o exemplo:", error?.message || error);
  process.exit(1);
});
