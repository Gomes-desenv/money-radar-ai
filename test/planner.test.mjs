import assert from "node:assert/strict";
import { test } from "node:test";
import { calculateRoutes } from "../src/planner.ts";

const unknown = { resource: "money", capacity: null, progress: null, target: null, recurring: null };
const example = { resource: "money", capacity: 200_000, progress: 40_000_000, target: 100_000_000, recurring: 1_200_000 };

test("perfil sem orçamento, reserva ou cotação não produz prazo", () => {
  for (const route of calculateRoutes(unknown)) {
    assert.equal(route.months, null);
    assert.equal(route.contribution, null);
    assert.deepEqual(route.missing, ["sobra mensal", "valor já reservado", "preço de compra"]);
  }
});

for (const [id, contribution, months] of [
  ["fast", 200_000, 300],
  ["budget", 150_000, 400],
  ["steady", 80_000, 750],
  ["balanced", 120_000, 500],
]) {
  test(`cenário cotado: ${id} calcula aporte e prazo`, () => {
    const route = calculateRoutes(example).find((item) => item.id === id);
    assert.equal(route.contribution, contribution);
    assert.equal(route.months, months);
  });
}

for (const [changes, months] of [
  [{ target: null }, null],
  [{ progress: null }, null],
  [{ capacity: null }, null],
  [{ capacity: 0 }, null],
  [{ target: example.progress }, 0],
  [{ progress: example.target + 100 }, 0],
  [{ target: example.target + 1 }, 301],
]) {
  test(`prazo rápido com ${JSON.stringify(changes)}`, () => {
    assert.equal(calculateRoutes({ ...example, ...changes })[0].months, months);
  });
}

for (const [recurring, recurringDemand, ownership] of [
  [null, null, "Não avaliada"],
  [0, 0, "Custo mensal cabe na sobra declarada"],
  [2_400_000, 200_000, "Custo mensal consome toda a sobra declarada"],
  [2_400_001, 200_001, "Custo mensal supera a sobra declarada"],
]) {
  test(`demanda recorrente anual de ${recurring}`, () => {
    const route = calculateRoutes({ ...example, recurring })[0];
    assert.equal(route.recurringDemand, recurringDemand);
    assert.equal(route.ownership, ownership);
    assert.equal(route.months, 300);
  });
}

test("dedicação em horas calcula semanas e exibe duração em anos", () => {
  const effort = { resource: "hours", capacity: 480, progress: 7_200, target: 57_600, recurring: 120 };
  const routes = calculateRoutes(effort);
  assert.deepEqual(routes.map(({ weeks }) => weeks), [105, 140, 263, 175]);
  assert.deepEqual(routes.map(({ months }) => months), [25, 33, 61, 41]);
  assert.equal(routes[0].contribution, 480);
  assert.equal(routes[0].recurringDemand, 120);
  assert.equal(routes[0].ownership, "Demanda semanal cabe no tempo livre informado");
  assert.equal(routes[0].title, "Mais rápida");
  assert.equal(routes[1].title, "Ritmo constante");
  assert.equal(routes[2].title, "Ritmo sustentável");
});

test("os mesmos dados produzem o mesmo resultado sem alterar a entrada", () => {
  const plan = Object.freeze({ ...example });
  assert.deepEqual(calculateRoutes(plan), calculateRoutes({ ...plan }));
});
