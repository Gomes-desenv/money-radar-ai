// Remove leads com mais de LEADS_RETENTION_DAYS dias de data/leads.jsonl.
// Uso: node scripts/purge-leads.mjs [--data-dir caminho] [--dry-run]
import { readFile, rename, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { loadLocalEnv } from "../server/env.mjs";

loadLocalEnv();

const args = process.argv.slice(2);
const dryRun = args.includes("--dry-run");
const dirIndex = args.indexOf("--data-dir");
const dataDir = dirIndex >= 0 && args[dirIndex + 1] ? resolve(args[dirIndex + 1]) : resolve(process.cwd(), "data");
const days = Math.max(1, Number(process.env.LEADS_RETENTION_DAYS) || 365);
const cutoff = Date.now() - days * 24 * 60 * 60 * 1000;
const file = resolve(dataDir, "leads.jsonl");

async function main() {
  let raw = "";
  try {
    raw = await readFile(file, "utf8");
  } catch {
    console.log("Nenhum arquivo de leads encontrado. Nada a expurgar.");
    return;
  }
  const kept = [];
  let removed = 0;
  for (const line of raw.split(/\r?\n/)) {
    if (!line.trim()) continue;
    try {
      const lead = JSON.parse(line);
      const created = Date.parse(lead.createdAt || "");
      if (Number.isFinite(created) && created >= cutoff) kept.push(JSON.stringify(lead));
      else removed += 1;
    } catch {
      removed += 1;
    }
  }
  if (!dryRun && removed > 0) {
    const tmp = `${file}.tmp`;
    await writeFile(tmp, kept.length ? kept.join("\n") + "\n" : "", { encoding: "utf8", mode: 0o600 });
    await rename(tmp, file);
  }
  console.log(`${dryRun ? "[simulação] " : ""}Leads mantidos: ${kept.length} | removidos por retenção (${days} dias): ${removed}`);
}

main().catch((error) => {
  console.error("Falha ao expurgar leads:", error?.message || error);
  process.exit(1);
});
