import type { perspectives } from "./planner";
import type { PlanResource } from "./planner";

export type RouteId = (typeof perspectives)[number]["id"];

export const criteria = [
  { id: "cost", label: "Custo total", hint: "Pagar menos no total, incluindo taxas e juros." },
  { id: "time", label: "Prazo", hint: "Chegar à meta o quanto antes." },
  { id: "safety", label: "Segurança financeira", hint: "Não comprometer o orçamento nem a reserva." },
  { id: "liquidity", label: "Liquidez", hint: "Manter dinheiro disponível durante o plano." },
  { id: "quality", label: "Qualidade da escolha", hint: "Conferir bem antes de decidir." },
  { id: "impact", label: "Impacto pessoal", hint: "Proteger outras prioridades e a família." },
] as const;

export type CriterionId = (typeof criteria)[number]["id"];
export type Weights = Record<CriterionId, number>;

const effortCriteria: Record<CriterionId, { label: string; hint: string }> = {
  cost: { label: "Carga semanal", hint: "Preservar tempo para descanso e outras responsabilidades." },
  time: { label: "Prazo", hint: "Chegar à meta mais cedo com a dedicação disponível." },
  safety: { label: "Ritmo sustentável", hint: "Evitar uma carga de dedicação que não se sustente." },
  liquidity: { label: "Flexibilidade", hint: "Manter horas livres para imprevistos e outras prioridades." },
  quality: { label: "Qualidade da escolha", hint: "Conferir se o método e as etapas ajudam a atingir a meta." },
  impact: { label: "Impacto pessoal", hint: "Proteger descanso, relações e outras metas importantes." },
};

export function criteriaFor(resource: PlanResource) {
  return resource === "money" ? criteria : criteria.map((criterion) => ({ ...criterion, ...effortCriteria[criterion.id] }));
}

/** Nota fixa (0–1) de cada rota em cada critério; o prazo é recalculado quando os dados permitem. */
export const routeProfiles: Record<RouteId, Weights> = {
  fast: { cost: 0.45, time: 1, safety: 0.25, liquidity: 0.2, quality: 0.6, impact: 0.4 },
  budget: { cost: 1, time: 0.55, safety: 0.6, liquidity: 0.5, quality: 0.55, impact: 0.55 },
  steady: { cost: 0.7, time: 0.3, safety: 1, liquidity: 0.9, quality: 0.85, impact: 0.8 },
  balanced: { cost: 0.7, time: 0.6, safety: 0.75, liquidity: 0.7, quality: 0.65, impact: 1 },
};

const effortRouteProfiles: Record<RouteId, Weights> = {
  fast: { cost: 0.25, time: 1, safety: 0.25, liquidity: 0.2, quality: 0.6, impact: 0.4 },
  budget: { cost: 0.55, time: 0.55, safety: 0.6, liquidity: 0.5, quality: 0.55, impact: 0.55 },
  steady: { cost: 1, time: 0.3, safety: 1, liquidity: 0.9, quality: 0.85, impact: 0.8 },
  balanced: { cost: 0.75, time: 0.6, safety: 0.75, liquidity: 0.7, quality: 0.65, impact: 1 },
};

type Check = readonly [title: string, detail: string];

export interface Topic {
  id: string;
  label: string;
  /** Artigo + substantivo usado nas frases: "o imóvel", "a viagem". */
  object: string;
  keywords: readonly string[];
  weights: Weights;
  alternative: string;
  costHint: string;
  /** Etapas próprias do assunto: disponibilidade, verificação, custos iniciais, custos recorrentes, documentos, risco e preparação. */
  checks?: readonly [Check, Check, Check, Check, Check, Check, Check];
}

const w = (cost: number, time: number, safety: number, liquidity: number, quality: number, impact: number): Weights =>
  ({ cost, time, safety, liquidity, quality, impact });

export const topics = [
  {
    id: "veiculo", label: "Veículo", object: "o veículo", weights: w(70, 55, 75, 50, 80, 45),
    keywords: ["carro", "moto", "motocicleta", "veiculo", "automovel", "ferrari", "porsche", "bmw", "audi", "mercedes", "suv", "picape", "caminhao", "caminhonete", "seminovo", "zero km", "0km", "lamborghini", "jeep"],
    alternative: "Meta adaptada: modelo equivalente", costHint: "Seguro, IPVA, manutenção e combustível.",
  },
  {
    id: "imovel", label: "Imóvel", object: "o imóvel", weights: w(75, 35, 95, 40, 90, 85),
    keywords: ["casa", "apartamento", "apto", "imovel", "terreno", "lote", "chacara", "sitio", "kitnet", "cobertura", "sobrado", "casa propria"],
    alternative: "Meta adaptada: alugar e seguir juntando", costHint: "Condomínio, IPTU, manutenção e seguro.",
    checks: [
      ["Confirmar imóveis disponíveis na região", "Visite unidades reais e compare metragem, andar, vagas e estado. Anúncio antigo não é disponibilidade."],
      ["Contratar vistoria técnica do imóvel", "Peça avaliação de estrutura, umidade, elétrica e hidráulica antes de assinar qualquer sinal."],
      ["Somar ITBI, escritura e registro", "Inclua impostos de transmissão, cartório, avaliação bancária e mudança no valor necessário."],
      ["Orçar condomínio, IPTU e manutenção", "Some os custos fixos anuais e compare com a sobra mensal que continuará disponível."],
      ["Verificar matrícula e certidões", "Confira a matrícula atualizada, ônus, ações e débitos do imóvel e dos vendedores."],
      ["Avaliar riscos do bairro e da obra", "Considere enchentes, obras vizinhas, liquidez de revenda e, se for na planta, a saúde da construtora."],
      ["Preparar mudança e contratos de serviço", "Agende mudança, transferências de luz, água e internet e o seguro residencial."],
    ],
  },
  {
    id: "viagem", label: "Viagem", object: "a viagem", weights: w(70, 60, 55, 65, 70, 80),
    keywords: ["viagem", "viajar", "ferias", "europa", "disney", "cruzeiro", "passagem", "passagens", "hotel", "mochilao", "japao", "orlando", "paris", "lua de mel", "turismo"],
    alternative: "Meta adaptada: destino ou data alternativa", costHint: "Seguro viagem, câmbio e gastos no destino.",
    checks: [
      ["Pesquisar datas e disponibilidade", "Compare temporadas, voos e hospedagens reais para as datas desejadas."],
      ["Conferir documentos e exigências de entrada", "Verifique passaporte, vistos, vacinas e regras do destino antes de pagar reservas."],
      ["Somar passagens, hospedagem e taxas", "Inclua bagagem, taxas de embarque, transfers e impostos sobre compras no exterior."],
      ["Orçar gastos diários no destino", "Estime alimentação, transporte local, passeios e uma margem para câmbio."],
      ["Revisar políticas de cancelamento", "Prefira reservas com cancelamento flexível até o pagamento total estar garantido."],
      ["Contratar seguro viagem adequado", "Compare coberturas médicas, bagagem e cancelamento conforme o destino."],
      ["Montar o roteiro e a reserva de câmbio", "Defina o roteiro dia a dia e compre a moeda aos poucos para diluir a variação."],
    ],
  },
  {
    id: "educacao", label: "Educação", object: "o curso", weights: w(60, 65, 60, 50, 95, 90),
    keywords: ["curso", "faculdade", "graduacao", "mestrado", "doutorado", "mba", "pos graduacao", "posgraduacao", "intercambio", "certificacao", "ingles", "idioma", "escola", "bootcamp", "vestibular"],
    alternative: "Meta adaptada: curso modular ou bolsa", costHint: "Material, mensalidades e deslocamento.",
    checks: [
      ["Confirmar vagas e calendário de ingresso", "Verifique datas de inscrição, provas e início das turmas."],
      ["Avaliar reconhecimento e qualidade", "Confira credenciamento, notas oficiais, grade e empregabilidade dos egressos."],
      ["Somar matrícula, taxas e material", "Inclua inscrição, matrícula, livros, equipamentos e deslocamento."],
      ["Orçar mensalidades e custo de vida", "Some mensalidades do curso inteiro e possíveis mudanças de cidade ou de renda."],
      ["Ler contrato e regras de reajuste", "Verifique multa de cancelamento, reajuste anual e política de trancamento."],
      ["Buscar bolsas e financiamento estudantil", "Compare bolsas, descontos e programas antes de assumir o valor cheio."],
      ["Organizar rotina e tempo de estudo", "Reserve horários fixos e alinhe com o trabalho para concluir o curso."],
    ],
  },
  {
    id: "negocio", label: "Negócio", object: "o negócio", weights: w(80, 50, 90, 85, 75, 70),
    keywords: ["negocio", "empresa", "loja", "franquia", "startup", "empreender", "restaurante", "cnpj", "mei", "abrir um", "comercio", "food truck", "consultoria"],
    alternative: "Meta adaptada: começar menor e validar", costHint: "Aluguel, contador, sistemas e folha.",
    checks: [
      ["Validar a demanda com clientes reais", "Faça pré-vendas, entrevistas ou um piloto antes de investir no ponto ou no estoque."],
      ["Analisar concorrência e margem", "Compare preços, custos unitários e margem de contribuição de concorrentes."],
      ["Somar investimento inicial e capital de giro", "Inclua reforma, equipamentos, estoque, registro e meses de capital de giro."],
      ["Orçar custos fixos anuais", "Some aluguel, contador, sistemas, impostos e salários do primeiro ano."],
      ["Formalizar empresa e licenças", "Escolha a natureza jurídica, regime tributário, alvarás e contratos com sócios."],
      ["Definir limite de perda aceitável", "Estabeleça quanto pode perder sem afetar a renda da família antes de parar."],
      ["Planejar abertura e primeiras vendas", "Prepare lançamento, canais de venda e metas de faturamento para os primeiros meses."],
    ],
  },
  {
    id: "dividas", label: "Quitar dívidas", object: "a dívida", weights: w(95, 85, 90, 60, 30, 75),
    keywords: ["divida", "dividas", "quitar", "cartao", "emprestimo", "cheque especial", "negativado", "serasa", "renegociar", "parcelas atrasadas", "consignado"],
    alternative: "Meta adaptada: renegociar parcelas", costHint: "Juros e encargos anuais que ainda incidem.",
    checks: [
      ["Listar todas as dívidas e taxas", "Anote saldo, juros mensais, parcelas e atrasos de cada dívida."],
      ["Conferir o saldo devedor oficial", "Peça o extrato atualizado ao credor e compare com seus registros."],
      ["Comparar propostas de quitação", "Consulte descontos à vista, feirões e portabilidade antes de escolher."],
      ["Calcular juros que continuam correndo", "Some juros e encargos anuais enquanto a dívida não é quitada."],
      ["Formalizar o acordo por escrito", "Guarde o termo de quitação e confirme a baixa nos cadastros de crédito."],
      ["Evitar novas dívidas no período", "Reduza limites, cancele cartões extras e não troque dívida cara por outra."],
      ["Planejar o pós-quitação", "Direcione o valor das parcelas para uma reserva assim que a dívida acabar."],
    ],
  },
  {
    id: "reserva", label: "Reserva de emergência", object: "a reserva", weights: w(40, 70, 100, 100, 20, 60),
    keywords: ["reserva", "emergencia", "colchao", "fundo de emergencia", "poupanca"],
    alternative: "Meta adaptada: reserva mínima de 3 meses", costHint: "Custos que a reserva precisa cobrir por ano.",
    checks: [
      ["Calcular o custo de vida mensal", "Some despesas essenciais para saber quantos meses a reserva precisa cobrir."],
      ["Escolher onde guardar com liquidez", "Prefira aplicações de baixo risco e resgate imediato."],
      ["Separar a reserva das outras contas", "Use uma conta ou aplicação exclusiva para não misturar com gastos do dia a dia."],
      ["Revisar despesas que a reserva cobre", "Inclua seguro, saúde e manutenção da casa no valor anual de referência."],
      ["Definir regras de uso da reserva", "Escreva o que conta como emergência e como repor o valor usado."],
      ["Simular perda de renda", "Teste quantos meses a reserva aguenta se a renda cair ou parar."],
      ["Automatizar os depósitos", "Programe transferências no dia do pagamento para manter o ritmo."],
    ],
  },
  {
    id: "evento", label: "Casamento / evento", object: "o evento", weights: w(80, 45, 65, 55, 70, 95),
    keywords: ["casamento", "festa", "evento", "formatura", "aniversario", "debutante", "noivado", "buffet", "cerimonia"],
    alternative: "Meta adaptada: evento menor ou outra data", costHint: "Taxas extras e compromissos pós-evento.",
    checks: [
      ["Reservar data e local", "Compare locais com disponibilidade real e confira o que está incluído."],
      ["Visitar fornecedores e checar referências", "Peça portfólio, avaliações e contratos de buffet, foto e decoração."],
      ["Somar sinais e taxas de fornecedores", "Inclua sinal, taxa de serviço, rolha, horas extras e deslocamento."],
      ["Orçar convidados por pessoa", "Multiplique o custo por convidado e defina um limite para a lista."],
      ["Conferir contratos e multas", "Verifique datas de pagamento, cancelamento e o que acontece se a data mudar."],
      ["Prever imprevistos do dia", "Reserve uma margem para chuva, atrasos e itens de última hora."],
      ["Fechar cronograma e responsáveis", "Monte um roteiro do dia com fornecedores, horários e contatos."],
    ],
  },
  {
    id: "tecnologia", label: "Tecnologia", object: "o equipamento", weights: w(75, 60, 55, 55, 85, 40),
    keywords: ["notebook", "celular", "iphone", "smartphone", "computador", "pc", "playstation", "xbox", "console", "tv", "televisao", "camera", "tablet", "ipad", "macbook", "placa de video", "gpu", "monitor"],
    alternative: "Meta adaptada: geração anterior ou recondicionado", costHint: "Seguro, acessórios e assinaturas.",
    checks: [
      ["Confirmar estoque e versão", "Verifique se a versão desejada está disponível e se não há lançamento próximo."],
      ["Ler análises e testes independentes", "Compare desempenho, bateria e defeitos conhecidos antes de escolher."],
      ["Somar frete, acessórios e impostos", "Inclua capa, carregador, frete e impostos de importação, se houver."],
      ["Orçar seguro e assinaturas", "Some seguro contra roubo, garantia estendida e serviços recorrentes."],
      ["Conferir nota fiscal e garantia", "Compre de vendedor confiável, com nota fiscal e garantia válida no Brasil."],
      ["Avaliar golpes e vendedores falsos", "Desconfie de preços muito abaixo do mercado e pagamentos fora da plataforma."],
      ["Preparar a troca do aparelho antigo", "Faça backup, transfira dados e decida se vende ou recicla o antigo."],
    ],
  },
  {
    id: "investimento", label: "Investimento / aposentadoria", object: "o patrimônio", weights: w(70, 30, 95, 70, 80, 75),
    keywords: ["investir", "investimento", "aposentadoria", "aposentar", "previdencia", "acoes", "renda passiva", "tesouro", "independencia financeira", "patrimonio", "dividendos", "fundo"],
    alternative: "Meta adaptada: aporte menor por mais tempo", costHint: "Taxas de administração e impostos anuais.",
    checks: [
      ["Definir objetivo e horizonte", "Escreva valor alvo, prazo e para que o dinheiro será usado."],
      ["Conhecer seu perfil de risco", "Faça o questionário de suitability e avalie quanto tolera de oscilação."],
      ["Comparar custos e impostos", "Compare taxas de administração, custódia e tributação de cada produto."],
      ["Orçar taxas anuais da carteira", "Some taxas recorrentes e veja quanto reduzem o rendimento estimado."],
      ["Verificar instituição e garantias", "Confira se a instituição é autorizada e se há proteção como o FGC."],
      ["Diversificar e definir rebalanceamento", "Divida entre classes de ativos e defina quando rebalancear."],
      ["Automatizar aportes mensais", "Programe aportes recorrentes e revise a carteira periodicamente."],
    ],
  },
  {
    id: "geral", label: "Outra meta", object: "a meta", weights: w(60, 60, 60, 60, 60, 60), keywords: [],
    alternative: "Meta adaptada: versão reduzida", costHint: "Custos recorrentes depois de alcançar a meta.",
    checks: [
      ["Confirmar disponibilidade da meta", "Verifique se o que você quer está disponível agora e em que condições."],
      ["Conferir antes de pagar", "Valide a qualidade com fontes independentes antes de assumir compromisso."],
      ["Somar custos iniciais", "Inclua taxas, deslocamento e serviços que aparecem só no fechamento."],
      ["Orçar custos recorrentes", "Some o que continuará custando depois de alcançar a meta."],
      ["Conferir contrato e garantias", "Leia condições, prazos e regras de cancelamento por escrito."],
      ["Mapear o que pode dar errado", "Liste riscos e o que faria se cada um acontecer."],
      ["Preparar a conclusão", "Organize agenda, documentos e próximos passos para concluir a meta."],
    ],
  },
] as const satisfies readonly Topic[];

export type TopicId = (typeof topics)[number]["id"];
export const topicById = new Map<string, Topic>(topics.map((topic) => [topic.id, topic]));

const normalize = (text: string) => ` ${text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ")} `;

/** Assunto pela maior quantidade de palavras-chave inteiras encontradas; empate fica com a ordem da lista. */
export function detectTopic(text: string): TopicId {
  const haystack = normalize(text);
  let best: TopicId = "geral";
  let bestHits = 0;
  for (const topic of topics) {
    const hits = topic.keywords.filter((keyword) => haystack.includes(` ${keyword} `)).length;
    if (hits > bestHits) {
      best = topic.id;
      bestHits = hits;
    }
  }
  return best;
}

export function topicOf(id: string): Topic {
  const topic = topicById.get(id);
  if (!topic) throw new Error(`Nexora: assunto desconhecido: ${id}`);
  return topic;
}

export interface ScoredInput {
  id: RouteId;
  months: number | null;
}

/** Pontuação ponderada 0–100: soma de peso × nota da rota dividida pela soma dos pesos. */
export function scoreRoutes<T extends ScoredInput>(routes: readonly T[], weights: Weights, resource: PlanResource = "money") {
  const known = routes.map(({ months }) => months).filter((months): months is number => months !== null);
  const fastest = known.length === routes.length ? Math.min(...known) : null;
  const total = criteria.reduce((sum, { id }) => sum + Math.max(0, weights[id]), 0);
  const profiles = resource === "money" ? routeProfiles : effortRouteProfiles;
  const scored = routes.map((route, order) => {
    const notes = { ...profiles[route.id] };
    if (fastest !== null && route.months !== null) notes.time = route.months === 0 ? 1 : Math.max(0.05, (fastest || 1) / route.months);
    const parts = criteria.map(({ id }) => ({ id, note: notes[id], points: total ? Math.max(0, weights[id]) * notes[id] / total * 100 : 0 }));
    const score = Math.round(parts.reduce((sum, { points }) => sum + points, 0));
    return { ...route, score, notes, parts, order };
  });
  const ranking = [...scored].sort((a, b) => b.score - a.score || a.order - b.order);
  return scored.map((route) => ({ ...route, rank: ranking.indexOf(route) + 1 }));
}
