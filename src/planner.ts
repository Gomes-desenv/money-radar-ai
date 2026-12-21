export type PlanResource = "money" | "hours";

export interface VehiclePlan {
  resource: PlanResource;
  /** Cents per month for money; minutes available per week for effort. */
  capacity: number | null;
  /** Cents already saved or minutes of effort already completed. */
  progress: number | null;
  /** Target amount in cents or total estimated minutes of effort. */
  target: number | null;
  /** Cents per year for money; minutes required per week after completion for effort. */
  recurring: number | null;
}

export const perspectives = [
  { id: "fast", type: "concept", title: "Mais rápida", color: "#8fd5ff", share: 100, action: "Direcionar toda a sobra declarada para a compra" },
  { id: "budget", type: "entity", title: "Menor custo", color: "#8fd5ff", share: 75, action: "Comparar ofertas à vista e evitar juros" },
  { id: "steady", type: "source", title: "Menor risco", color: "#8fd5ff", share: 40, action: "Preservar margem mensal e conferir os custos de uso" },
  { id: "balanced", type: "synthesis", title: "Equilibrada", color: "#8fd5ff", share: 60, action: "Dividir a sobra entre a meta e outras prioridades" },
] as const;

export type RouteId = (typeof perspectives)[number]["id"];

const effortPerspectiveCopy: Record<RouteId, { title: string; action: string }> = {
  fast: { title: "Mais rápida", action: "Dedicar todas as horas livres informadas ao objetivo" },
  budget: { title: "Ritmo constante", action: "Reservar 75% das horas livres para avançar e manter uma margem" },
  steady: { title: "Ritmo sustentável", action: "Dedicar 40% das horas livres e preservar tempo para descanso" },
  balanced: { title: "Equilibrada", action: "Dedicar 60% das horas livres e manter espaço para outras prioridades" },
};

export function perspectivesFor(resource: PlanResource) {
  return resource === "money" ? perspectives : perspectives.map((route) => ({ ...route, ...effortPerspectiveCopy[route.id] }));
}

const currency = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const quantity = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 2 });

export function formatResource(value: number, resource: PlanResource): string {
  return resource === "money" ? currency.format(value / 100) : `${quantity.format(value / 60)} h`;
}

export function formatRate(value: number, resource: PlanResource): string {
  return resource === "money" ? `${formatResource(value, resource)}/mês` : `${formatResource(value, resource)}/semana`;
}

export function formatDuration(months: number, weeks: number | null, resource: PlanResource): string {
  if (resource === "money") return `${months} ${months === 1 ? "mês" : "meses"}`;
  if (weeks === null) throw new Error("Nexora: semanas necessárias ausentes para uma meta em horas.");
  if (weeks === 0) return "0 semanas";
  if (weeks < 8) return `${weeks} ${weeks === 1 ? "semana" : "semanas"}`;

  const totalMonths = Math.ceil(weeks * 12 / 52);
  if (totalMonths < 12) return `${totalMonths} ${totalMonths === 1 ? "mês" : "meses"}`;
  const years = Math.floor(totalMonths / 12);
  const remainingMonths = totalMonths % 12;
  return `${years} ${years === 1 ? "ano" : "anos"}${remainingMonths ? ` e ${remainingMonths} ${remainingMonths === 1 ? "mês" : "meses"}` : ""}`;
}

export function calculateRoutes(plan: VehiclePlan) {
  const { resource, capacity, progress, target, recurring } = plan;
  const gap = target === null || progress === null ? null : Math.max(0, target - progress);
  const missing = [
    capacity === null ? (resource === "money" ? "sobra mensal" : "horas livres por semana") : null,
    progress === null ? (resource === "money" ? "valor já reservado" : "horas já dedicadas") : null,
    target === null ? (resource === "money" ? "preço de compra" : "esforço total estimado") : null,
  ].filter((field) => field !== null);
  const recurringDemand = recurring === null ? null : resource === "money" ? Math.ceil(recurring / 12) : recurring;
  const routeOptions = perspectivesFor(resource);

  return routeOptions.map((route) => {
    const contribution = capacity === null ? null : Math.floor(capacity * route.share / 100);
    const periods = missing.length ? null : gap === 0 ? 0 :
      gap !== null && contribution ? Math.ceil(gap / contribution) : null;
    const weeks = resource === "hours" ? periods : null;
    const months = resource === "money" ? periods :
      periods === null ? null : Math.ceil(periods * 12 / 52);
    const ownership = recurringDemand === null || capacity === null ? "Não avaliada" :
      resource === "money"
        ? recurringDemand > capacity ? "Custo mensal supera a sobra declarada" :
          recurringDemand === capacity ? "Custo mensal consome toda a sobra declarada" :
          "Custo mensal cabe na sobra declarada"
        : recurringDemand > capacity ? "Demanda semanal supera o tempo livre informado" :
          recurringDemand === capacity ? "Demanda semanal consome todo o tempo livre informado" :
          "Demanda semanal cabe no tempo livre informado";
    return { ...route, contribution, months, weeks, missing, recurringDemand, ownership };
  });
}
