import assert from "node:assert/strict";
import { test } from "node:test";
import { buildVehicleMap, MAX_GENERATION } from "../src/vehicle-graph.ts";
import { detectTopic, scoreRoutes, topics } from "../src/topics.ts";
import { calculateRoutes } from "../src/planner.ts";

const ferrari = {
  goal: "Comprar uma Ferrari azul",
  profile: "",
  income: 1_000_000,
  plan: { resource: "money", capacity: null, progress: null, target: null, recurring: null },
};

function reachableFrom(edges, start) {
  const visited = new Set([start]);
  const pending = [start];
  for (const id of pending) {
    for (const edge of edges) {
      if (edge.source === id && !visited.has(edge.target)) {
        visited.add(edge.target);
        pending.push(edge.target);
      }
    }
  }
  return visited;
}

test("só os destinos sem saída recebem destaque de ponto final em todas as gerações", () => {
  for (let generation = 0; generation <= MAX_GENERATION; generation++) {
    const { data } = buildVehicleMap(ferrari, new Set(), generation);
    const sources = new Set(data.edges.map(({ source }) => source));
    const terminals = data.nodes.filter(({ terminal }) => terminal).map(({ id }) => id);
    assert.deepEqual(terminals, data.nodes.filter(({ id }) => !sources.has(id)).map(({ id }) => id));
    assert.ok(terminals.includes("goal"));
    assert.equal(terminals.filter((id) => id.startsWith("risk-")).length, 4);
    assert.equal(terminals.filter((id) => id.endsWith("-plan-b-outcome")).length, 4);
    assert.equal(terminals.length, 13);
  }
});

test("cada geração preserva os ramos, acrescenta oito pontos de cada lado e para na terceira", () => {
  const map = (generation) => buildVehicleMap(ferrari, new Set(), generation).data;
  for (const [generation, total] of [62, 78, 94, 110].entries()) {
    const data = map(generation);
    const ids = new Set(data.nodes.map(({ id }) => id));
    assert.equal(ids.size, total);
    assert.deepEqual(reachableFrom(data.edges, "origin"), ids);
    if (generation === 0) continue;
    const previous = map(generation - 1);
    for (const { id } of previous.edges) {
      assert.ok(data.edges.some((edge) => edge.id === id), id);
    }
    const added = data.nodes.filter(({ id }) => !previous.nodes.some((node) => node.id === id));
    assert.equal(added.filter(({ layout }) => layout.x < 0).length, 8);
    assert.equal(added.filter(({ layout }) => layout.x > 0).length, 8);
  }
  assert.deepEqual(map(MAX_GENERATION + 1), map(MAX_GENERATION));
});

test("há quatro opções por lado e cada desvio termina em um destino próprio, longe da meta", () => {
  const { edges, nodes } = buildVehicleMap(ferrari, new Set(), MAX_GENERATION).data;
  assert.equal(edges.filter(({ source }) => source === "origin").length, 8);
  for (const route of ["fast", "budget", "steady", "balanced"]) {
    const steps = nodes.filter(({ id }) => id === route || id.startsWith(`${route}-`));
    assert.equal(steps.length, 19);
    assert.ok(steps.every(({ layout }) => layout.x < 0));
    assert.ok(reachableFrom(edges, route).has("goal"));
    const risk = `risk-${route}`;
    const reachable = reachableFrom(edges, risk);
    assert.equal(reachable.size, 8);
    assert.ok(reachable.has(`${risk}-outcome`));
    assert.ok(!reachable.has("goal"));
    assert.ok(nodes.filter(({ id }) => reachable.has(id)).every(({ type, layout }) => type === "other" && layout.x > 0));
    assert.ok(!edges.some(({ source }) => source === `${risk}-outcome`));
  }
});

test("o mapa inicial da Ferrari tem pelo menos 30 pontos distintos e acessíveis a partir da partida", () => {
  const { data } = buildVehicleMap(ferrari, new Set());
  const ids = new Set(data.nodes.map(({ id }) => id));
  assert.ok(ids.size >= 30, `somente ${ids.size} pontos distintos`);
  assert.equal(ids.size, data.nodes.length);
  assert.equal(new Set(data.nodes.map(({ title }) => title)).size, ids.size);
  assert.equal(new Set(data.edges.map(({ id }) => id)).size, data.edges.length);
  assert.deepEqual(reachableFrom(data.edges, "origin"), ids);
  assert.equal(data.nodes.find(({ id }) => id === "goal").title, ferrari.goal);
});

for (const id of ["fast", "budget", "steady", "balanced"]) {
  test(`a rota ${id} se ramifica, chega ao objetivo e permite parar sem comprar`, () => {
    const { data } = buildVehicleMap(ferrari, new Set());
    const reachable = reachableFrom(data.edges, id);
    assert.ok(reachable.has("goal"));
    assert.ok(reachable.size >= 8);
    assert.equal([...reachable].filter((node) => !data.edges.some(({ source }) => source === node)).length, 3);
    assert.ok(reachable.has(`${id}-plan-b-outcome`));
    assert.ok([...reachable].some((node) =>
      data.edges.filter(({ source }) => source === node).length > 1 &&
      data.edges.filter(({ source, target }) =>
        source === node && reachableFrom(data.edges, target).has("goal")).length > 1,
    ), "deve haver um desvio que reingressa no caminho da compra");
  });
}

test("expandir uma rota abre dois próximos pontos sem apagar etapas", () => {
  const initial = buildVehicleMap(ferrari, new Set()).data;
  const expanded = buildVehicleMap(ferrari, new Set(["fast"])).data;
  const additions = expanded.nodes.filter(({ id }) => !initial.nodes.some((node) => node.id === id));
  assert.equal(additions.length, 2);
  const [first, second] = additions;
  assert.ok(expanded.edges.some(({ source, target }) => source === "fast" && target === first.id));
  assert.ok(reachableFrom(expanded.edges, first.id).has(second.id));
  assert.ok(reachableFrom(expanded.edges, second.id).has("goal"));
  for (const edge of initial.edges) assert.ok(expanded.edges.some(({ id }) => id === edge.id));
});

test("a ordem de expansão não muda a topologia final", () => {
  const routes = ["fast", "budget", "steady", "balanced"];
  const { data } = buildVehicleMap(ferrari, new Set(routes));
  assert.deepEqual(data, buildVehicleMap(ferrari, new Set(routes.reverse())).data);
});

test("as etapas financeiras distinguem dados ausentes de valores informados", () => {
  const initial = buildVehicleMap(ferrari, new Set());
  const quoted = buildVehicleMap({
    ...ferrari,
    plan: { resource: "money", capacity: 200_000, progress: 40_000_000, target: 100_000_000, recurring: 2_400_001 },
  }, new Set());
  const summaryOf = (map, id) => map.data.nodes.find((node) => node.id === id).summary;
  assert.match(summaryOf(initial, "fast-funding"), /Aporte não informado\. Prazo não calculado/);
  assert.match(summaryOf(quoted, "fast-funding"), /2\.000,00\/mês\. 300 meses/);
  assert.match(summaryOf(quoted, "steady-ownership"), /custo mensal supera a sobra declarada/i);
  const ids = (map) => map.data.edges.map(({ id }) => id).sort();
  assert.deepEqual(ids(initial), ids(quoted));
});

test("metas em horas mostram ritmo semanal, esforço total e prazo em anos sem linguagem financeira", () => {
  const effort = buildVehicleMap({
    ...ferrari,
    goal: "Aprender inglês com conversação avançada",
    income: null,
    plan: { resource: "hours", capacity: 480, progress: 7_200, target: 57_600, recurring: 120 },
  }, new Set());
  const summaryOf = (id) => effort.data.nodes.find((node) => node.id === id).summary;
  assert.equal(effort.topic.id, "educacao");
  assert.equal(effort.routes.find(({ id }) => id === "fast").estimate, "2 anos e 1 mês");
  assert.match(summaryOf("fast-funding"), /8 h\/semana\. 2 anos e 1 mês/);
  assert.match(summaryOf("fast-quote"), /Esforço total estimado: 960 h/);
  assert.match(summaryOf("steady-ownership"), /Demanda semanal cabe no tempo livre informado/);
  const effortPath = effort.data.nodes.filter(({ id }) => id === "fast" || id.startsWith("fast-"));
  assert.ok(effortPath.every(({ title, summary }) => !/preço|orçamento|aporte|custo financeiro/i.test(`${title} ${summary}`)));
});

test("luminous trail follows a connected path from the origin to the selected point", async () => {
  const { trailTo } = await import("../src/openllm/webview-src/trail.ts");
  const { data } = buildVehicleMap(ferrari, new Set(), MAX_GENERATION);
  const byId = new Map(data.edges.map((edge) => [edge.id, edge]));
  for (const node of data.nodes.filter(({ terminal }) => terminal)) {
    const trail = [...trailTo(data.edges, node.id)].map((id) => byId.get(id));
    assert.ok(trail.length > 0, node.id);
    assert.ok(trail.some(({ source }) => source === "origin"), node.id);
    assert.ok(trail.some(({ target }) => target === node.id), node.id);
    const targets = new Set(trail.map(({ target }) => target));
    for (const { source } of trail) assert.ok(source === "origin" || targets.has(source), `${node.id}: trilha desconectada`);
  }
  assert.equal(trailTo(data.edges, "origin").size, 0);
  assert.equal(trailTo(data.edges, null).size, 0);
});

test("o assunto é detectado pelo texto da meta de forma determinística", () => {
  assert.equal(detectTopic("Comprar uma Ferrari azul"), "veiculo");
  assert.equal(detectTopic("Comprar um apartamento de 2 quartos"), "imovel");
  assert.equal(detectTopic("Viajar para o Japão nas férias"), "viagem");
  assert.equal(detectTopic("Quitar o cartão de crédito"), "dividas");
  assert.equal(detectTopic("Fazer um MBA"), "educacao");
  assert.equal(detectTopic("Algo sem palavra conhecida"), "geral");
});

test("a pontuação ponderada é determinística e segue os pesos escolhidos", () => {
  const routes = calculateRoutes({ resource: "money", capacity: 2_000, progress: 10_000, target: 100_000, recurring: 6_000 });
  const weights = topics.find(({ id }) => id === "veiculo").weights;
  assert.deepEqual(scoreRoutes(routes, weights), scoreRoutes(routes, weights));
  const only = (key) => Object.fromEntries(Object.keys(weights).map((k) => [k, k === key ? 100 : 0]));
  assert.equal(scoreRoutes(routes, only("time")).find(({ rank }) => rank === 1).id, "fast");
  assert.equal(scoreRoutes(routes, only("safety")).find(({ rank }) => rank === 1).id, "steady");
  for (const { score } of scoreRoutes(routes, weights)) assert.ok(score >= 0 && score <= 100);
});

test("cada assunto gera etapas próprias, planos B e faixas ordenadas pela pontuação", () => {
  const house = buildVehicleMap({ ...ferrari, goal: "Comprar um apartamento" }, new Set());
  assert.equal(house.topic.id, "imovel");
  const titles = house.data.nodes.map(({ title }) => title);
  assert.equal(new Set(titles).size, titles.length);
  assert.ok(!titles.some((title) => /veículo|test-drive/i.test(title)), "imóvel não deve herdar etapas de veículo");
  assert.ok(titles.some((title) => title.startsWith("Plano B")));
  const ys = house.routes.map(({ id }) => house.data.nodes.find((node) => node.id === id).layout.y);
  assert.deepEqual(ys, [...ys].sort((a, b) => a - b));
  const forced = buildVehicleMap({ ...ferrari, topic: "viagem" }, new Set());
  assert.equal(forced.topic.id, "viagem");
  const tilted = buildVehicleMap({ ...ferrari, weights: { cost: 0, time: 100, safety: 0, liquidity: 0, quality: 0, impact: 0 } }, new Set());
  assert.equal(tilted.routes[0].id, "fast");
});
