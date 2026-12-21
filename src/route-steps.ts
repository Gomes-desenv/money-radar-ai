import type { RouteId, Topic } from "./topics";
import type { PlanResource } from "./planner";

export interface Step {
  id: string;
  title: string;
  detail: string;
  figures?: "contribution" | "price" | "ownership";
}

interface Detour extends Step {
  from: string;
  to?: string;
}

export interface RouteSteps {
  main: Step[];
  detours: Detour[];
  extra: { steps: [Step, Step]; rejoin: string };
}

export const routeSteps: Record<RouteId, RouteSteps> = {
  fast: {
    main: [
      { id: "spec", title: "Definir a configuração desejada", detail: "Liste versão, cor, faixa de anos e itens indispensáveis. Se a cor for decisiva, defina se ela precisa ser original ou se um envelopamento é aceitável." },
      { id: "stock", title: "Confirmar estoque e entrega", detail: "Confirme se há uma unidade real, qual é a localização e quando ela poderia ser entregue. Não confunda anúncio com disponibilidade." },
      { id: "quote", title: "Obter uma proposta formal", detail: "Peça preço por escrito, validade, itens incluídos e prazo. Use uma proposta vigente para preencher o preço de compra.", figures: "price" },
      { id: "funding", title: "Conferir o aporte mais rápido", detail: "Compare o aporte desta rota com sua sobra real. Não antecipe o fechamento com dinheiro necessário para despesas ou compromissos já assumidos.", figures: "contribution" },
      { id: "inspection", title: "Agendar vistoria independente", detail: "Alinhe data e critérios de aceitação com um especialista antes de pagar sinal não reembolsável." },
      { id: "closing", title: "Conferir condições antes de pagar", detail: "Confira a identidade do vendedor, o veículo, os dados do contrato, prazos e a disponibilidade dos recursos. Se faltar uma confirmação, adie." },
      { id: "handover", title: "Coordenar retirada e transferência", detail: "Combine retirada ou transporte, entrega de chaves e documentos e seguro a partir da data de entrega." },
    ],
    detours: [
      { id: "widen", from: "stock", to: "quote", title: "Ampliar a busca se não houver unidade", detail: "Consulte outras cidades ou vendedores e compare o prazo real, incluindo transporte. Mantenha os requisitos que não quer negociar." },
      { id: "pause", from: "funding", title: "Adiar o fechamento se o aporte não couber", detail: "Encerre esta tentativa sem assumir dívida pela pressa. Atualize sobra, reserva ou meta antes de gerar um novo plano." },
    ],
    extra: {
      rejoin: "quote",
      steps: [
        { id: "alerts", title: "Cadastrar alertas de disponibilidade", detail: "Use a especificação desejada para monitorar unidades compatíveis, sem presumir que o estoque é atualizado em tempo real." },
        { id: "compare-delivery", title: "Comparar prazos por unidade", detail: "Separe carros em estoque de encomendas e confirme prazo de documentação e entrega antes de pedir a proposta." },
      ],
    },
  },
  budget: {
    main: [
      { id: "criteria", title: "Definir critérios para comparar ofertas", detail: "Compare veículos de versão, conservação e histórico semelhantes. Um anúncio mais barato de um carro diferente não prova economia." },
      { id: "quotes", title: "Coletar propostas à vista", detail: "Anote preço, validade e condições em propostas equivalentes. Atualize o valor no mapa só quando escolher uma referência.", figures: "price" },
      { id: "buy-costs", title: "Somar taxas e despesas da compra", detail: "Separe preço do veículo, vistoria, transferência, transporte e serviços incluídos. Confira o que é obrigatório e evite contar itens duas vezes." },
      { id: "running-costs", title: "Orçar o custo anual de uso", detail: "Some seguro, tributos aplicáveis, manutenção, pneus, armazenamento e uso estimado. Preencha o custo anual separadamente.", figures: "ownership" },
      { id: "payment-terms", title: "Comparar o custo total das formas de pagamento", detail: "Se uma oferta envolver crédito, peça o custo efetivo total e o total a pagar. O prazo do Nexora pressupõe juntar dinheiro, não financiar." },
      { id: "negotiation", title: "Negociar pelo total, não pela parcela", detail: "Compare o valor final por escrito e retire serviços opcionais de que não precisa. Não conte com desconto até ele aparecer na proposta." },
      { id: "final-quote", title: "Validar a oferta de menor custo total", detail: "Confirme que a proposta ainda vale, que o carro atende aos critérios e que o valor final não compromete a reserva necessária." },
    ],
    detours: [
      { id: "used", from: "quotes", to: "buy-costs", title: "Comparar um seminovo equivalente", detail: "Compare histórico e condição. Inclua serviços e peças próximos da troca antes de concluir que o preço menor compensa." },
      { id: "pause", from: "final-quote", title: "Esperar se nenhuma oferta compensar", detail: "Não feche só porque uma oferta tem prazo. Use as cotações como referência e volte ao mapa se conseguir uma proposta diferente." },
    ],
    extra: {
      rejoin: "buy-costs",
      steps: [
        { id: "trade-in", title: "Avaliar o veículo atual separadamente", detail: "Se houver carro para troca, compare uma avaliação independente com o valor oferecido, sem tratar a venda como dinheiro já reservado." },
        { id: "net-offer", title: "Comparar ofertas líquidas", detail: "Compare o preço à vista sem troca com o valor líquido da proposta com troca. Registre separadamente o preço cheio e o valor efetivamente disponível." },
      ],
    },
  },
  steady: {
    main: [
      { id: "reserve", title: "Separar a reserva de emergência", detail: "Informe como valor reservado apenas o dinheiro destinado ao veículo. Não conte a reserva usada para despesas imprevistas." },
      { id: "stress", title: "Simular um mês com sobra menor", detail: "Teste se o aporte continuaria cabendo com queda de renda ou despesas extras. A simulação deste mapa não prevê mudanças futuras.", figures: "contribution" },
      { id: "ownership", title: "Testar se manter o carro cabe no orçamento", detail: "Compare o custo mensal equivalente com a sobra recorrente. Um empate deixa margem zero; sobrar dinheiro para comprar não basta para manter.", figures: "ownership" },
      { id: "documents", title: "Verificar procedência e documentação", detail: "Confira identificação do veículo, titularidade e histórico. Antes de assinar, confirme débitos, restrições ou ônus pelos meios oficiais disponíveis." },
      { id: "inspection", title: "Avaliar riscos mecânicos e estruturais", detail: "Encomende avaliação independente e histórico de manutenção. Peça o orçamento das correções e trate defeitos sem diagnóstico como incerteza." },
      { id: "contract", title: "Revisar contrato e garantias", detail: "Verifique itens, prazos, condições de desistência e garantias por escrito. Resolva divergências antes de pagar sinal." },
      { id: "approval", title: "Só avançar após confirmar os pontos críticos", detail: "Reúna comprovantes de orçamento, documentação e vistoria. Se algum ponto crítico continuar sem resposta, a alternativa é suspender a compra." },
    ],
    detours: [
      { id: "cost-check", from: "ownership", to: "documents", title: "Recalcular despesas com orçamentos independentes", detail: "Se o custo de uso estiver incerto, cote seguro específico para a unidade e manutenção com uma oficina especializada antes de retomar." },
      { id: "pause", from: "documents", title: "Suspender se a procedência não for comprovada", detail: "Não transfira valores nem assine se houver restrições ou divergências sem solução. Preserve o orçamento e reavalie outra unidade." },
    ],
    extra: {
      rejoin: "ownership",
      steps: [
        { id: "trial-budget", title: "Experimentar o orçamento sem comprar", detail: "Durante alguns ciclos, separe o aporte previsto e simule os custos de uso sem assumir financiamento, sinal ou outro compromisso." },
        { id: "review-trial", title: "Rever a margem após a experiência", detail: "Confira se o orçamento absorveu despesas imprevistas. Se a margem não se sustentar, registre uma sobra menor e refaça o cálculo." },
      ],
    },
  },
  balanced: {
    main: [
      { id: "priorities", title: "Separar essenciais de preferências flexíveis", detail: "Defina o que não muda, como modelo ou cor, e o que pode variar, como ano, local ou prazo. Isso evita mudar de objetivo sem perceber." },
      { id: "allocation", title: "Dividir a sobra entre meta e outras prioridades", detail: "Use o aporte desta rota como ponto de partida. Mantenha a parte restante disponível para outras metas e oscilações no orçamento.", figures: "contribution" },
      { id: "milestones", title: "Criar marcos para acompanhar a reserva", detail: "Registre o valor destinado à compra e confira periodicamente o avanço. Use marcos de 25%, 50% e 75% do preço para revisar a meta.", figures: "price" },
      { id: "review", title: "Atualizar a cotação nos marcos", detail: "Compare o preço atual de uma unidade equivalente com a referência. Se a diferença for relevante, atualize os dados em vez de manter um prazo antigo." },
      { id: "tradeoffs", title: "Comparar prazo, custo e conforto financeiro", detail: "Reveja as quatro rotas com a mesma cotação. Escolha conscientemente qual troca aceita, sem confundir uma rota mais rápida com uma rota mais segura." },
      { id: "preparation", title: "Preparar vistoria, seguro e transferência", detail: "Quando a compra estiver próxima, confirme orçamento, documentação e agenda. Coloque os custos de uso na decisão final.", figures: "ownership" },
      { id: "review-before-buying", title: "Fazer a última revisão antes da compra", detail: "Confirme preço, dinheiro reservado, despesas iniciais e margem após a compra. Se o plano não couber mais no seu momento, não trate o prazo antigo como compromisso." },
    ],
    detours: [
      { id: "flexibility", from: "review", to: "tradeoffs", title: "Comparar outra configuração aceitável", detail: "Simule outro ano ou versão que preserve os requisitos essenciais. Use uma cotação própria para a alternativa; não reaproveite o preço por suposição." },
      { id: "pause", from: "tradeoffs", title: "Pausar a meta se outra prioridade vencer", detail: "Registre por que a meta deixou de ser prioridade. Retome quando houver margem ou monte um novo cenário, em vez de forçar o aporte." },
    ],
    extra: {
      rejoin: "milestones",
      steps: [
        { id: "review-rhythm", title: "Definir uma rotina de revisão", detail: "Escolha uma frequência para comparar o aporte planejado com os depósitos feitos, sem presumir que a sobra será igual todos os meses." },
        { id: "adjust-rhythm", title: "Ajustar o plano depois de uma mudança de renda", detail: "Use a nova sobra real e atualize o valor reservado. Compare o novo prazo com as prioridades que você definiu no começo." },
      ],
    },
  },
};

const effortRouteSteps: Record<RouteId, RouteSteps> = {
  fast: {
    main: [
      { id: "spec", title: "Definir como a meta estará concluída", detail: "Descreva um resultado observável e separe o indispensável do que pode esperar." },
      { id: "stock", title: "Mapear o ponto de partida", detail: "Liste habilidades, tarefas e compromissos que já fazem parte da sua rotina." },
      { id: "quote", title: "Dividir o esforço em etapas", detail: "Estime as horas por etapa usando uma referência realista; ajuste a estimativa conforme aprende.", figures: "price" },
      { id: "funding", title: "Reservar o ritmo semanal mais rápido", detail: "Use a dedicação máxima apenas se ela couber junto com descanso e responsabilidades.", figures: "contribution" },
      { id: "inspection", title: "Praticar e registrar evidências", detail: "Conclua sessões focadas e registre o que foi feito, não apenas o tempo marcado." },
      { id: "closing", title: "Revisar o critério de conclusão", detail: "Valide o resultado com uma tarefa prática ou outro critério definido antes." },
      { id: "handover", title: "Concluir e registrar a meta", detail: "Guarde evidências do resultado e decida se há uma rotina leve para mantê-lo." },
    ],
    detours: [
      { id: "widen", from: "stock", to: "quote", title: "Reduzir o escopo sem perder o essencial", detail: "Divida a meta em uma primeira entrega menor e mantenha o restante como etapa futura." },
      { id: "pause", from: "funding", title: "Diminuir a carga se o ritmo pesar", detail: "Reduza horas por semana antes de sacrificar sono, saúde ou compromissos importantes." },
    ],
    extra: {
      rejoin: "quote",
      steps: [
        { id: "alerts", title: "Criar marcos de progresso", detail: "Defina entregas pequenas que demonstrem avanço real, além do total de horas." },
        { id: "compare-delivery", title: "Rever a estimativa depois das primeiras etapas", detail: "Use o tempo observado para atualizar o esforço restante, sem tratar a estimativa inicial como promessa." },
      ],
    },
  },
  budget: {
    main: [
      { id: "criteria", title: "Definir um método que caiba na rotina", detail: "Escolha uma abordagem que combine com seus horários e com o resultado que deseja." },
      { id: "quotes", title: "Comparar métodos e fontes", detail: "Use fontes confiáveis e compare o esforço necessário com a qualidade do aprendizado ou da entrega." },
      { id: "buy-costs", title: "Dividir a meta em marcos", detail: "Transforme o esforço total em entregas pequenas, com critérios claros para avançar.", figures: "price" },
      { id: "running-costs", title: "Planejar uma rotina semanal", detail: "Escolha sessões recorrentes e deixe intervalos para descanso e revisão.", figures: "ownership" },
      { id: "payment-terms", title: "Testar a rotina por algumas semanas", detail: "Compare as horas planejadas com o tempo realmente disponível antes de aumentar a carga.", figures: "contribution" },
      { id: "negotiation", title: "Ajustar o método ao que funciona", detail: "Mantenha práticas úteis e troque atividades que consomem tempo sem gerar progresso." },
      { id: "final-quote", title: "Confirmar os critérios de conclusão", detail: "Valide o resultado por meio de uma entrega, demonstração ou prática observável." },
    ],
    detours: [
      { id: "used", from: "quotes", to: "buy-costs", title: "Experimentar uma abordagem alternativa", detail: "Teste outra fonte ou formato por um período curto e compare o progresso observado." },
      { id: "pause", from: "final-quote", title: "Pausar se o esforço não estiver rendendo", detail: "Reveja escopo e método antes de dedicar mais horas sem evidência de avanço." },
    ],
    extra: {
      rejoin: "buy-costs",
      steps: [
        { id: "trade-in", title: "Identificar recursos que já tem", detail: "Aproveite materiais, experiência e ferramentas disponíveis antes de adicionar novas tarefas." },
        { id: "net-offer", title: "Comparar progresso por método", detail: "Registre o que consegue realizar em cada abordagem e escolha pela evidência, não pela impressão." },
      ],
    },
  },
  steady: {
    main: [
      { id: "reserve", title: "Proteger descanso e compromissos", detail: "Separe horas de sono, trabalho, cuidado e lazer antes de definir a dedicação à meta." },
      { id: "stress", title: "Simular uma semana mais ocupada", detail: "Escolha uma carga que ainda seja possível em semanas com imprevistos.", figures: "contribution" },
      { id: "ownership", title: "Testar a rotina por um ciclo", detail: "Observe se a dedicação recorrente continua sustentável sem invadir outras prioridades.", figures: "ownership" },
      { id: "documents", title: "Verificar pré-requisitos", detail: "Confirme quais habilidades, materiais ou apoios são necessários para avançar." },
      { id: "inspection", title: "Revisar progresso e bem-estar", detail: "Acompanhe entregas e sinais de fadiga; ajuste o ritmo antes de acumular atrasos." },
      { id: "contract", title: "Definir uma regra para pausas", detail: "Planeje como retomar depois de uma interrupção sem considerar o plano perdido." },
      { id: "approval", title: "Confirmar que o ritmo pode continuar", detail: "Só aumente a carga se as etapas anteriores couberem na vida real." },
    ],
    detours: [
      { id: "cost-check", from: "ownership", to: "documents", title: "Reduzir a rotina se a semana ficar pesada", detail: "Recalcule horas disponíveis e retome com um ritmo que preserve descanso." },
      { id: "pause", from: "documents", title: "Fazer uma pausa planejada", detail: "Registre o ponto em que parou e uma próxima ação pequena para facilitar a retomada." },
    ],
    extra: {
      rejoin: "ownership",
      steps: [
        { id: "trial-budget", title: "Testar um ciclo de dedicação", detail: "Experimente a carga prevista sem transformar uma semana atípica em obrigação permanente." },
        { id: "review-trial", title: "Rever a carga após o teste", detail: "Ajuste as horas e a estimativa total com base no que conseguiu sustentar." },
      ],
    },
  },
  balanced: {
    main: [
      { id: "priorities", title: "Separar etapas essenciais e opcionais", detail: "Defina qual resultado importa primeiro e quais partes podem ficar para depois." },
      { id: "allocation", title: "Dividir as horas entre prioridades", detail: "Reserve uma parte do tempo livre para a meta sem ocupar a semana inteira.", figures: "contribution" },
      { id: "milestones", title: "Criar marcos de acompanhamento", detail: "Use entregas verificáveis para conferir o avanço e atualizar o esforço restante.", figures: "price" },
      { id: "review", title: "Revisar o ritmo periodicamente", detail: "Compare o tempo planejado com o realizado e considere pausas ou semanas atípicas." },
      { id: "tradeoffs", title: "Comparar prazo, carga e qualidade", detail: "Escolha conscientemente entre avançar mais rápido ou preservar mais tempo livre." },
      { id: "preparation", title: "Preparar a próxima etapa", detail: "Organize materiais, agenda e apoio necessário para continuar sem sobrecarga.", figures: "ownership" },
      { id: "review-before-buying", title: "Validar a conclusão antes de encerrar", detail: "Confira o critério de sucesso e registre aprendizados para a próxima meta." },
    ],
    detours: [
      { id: "flexibility", from: "review", to: "tradeoffs", title: "Reordenar as etapas", detail: "Se a disponibilidade mudar, priorize a etapa mais importante e mantenha as demais para depois." },
      { id: "pause", from: "tradeoffs", title: "Adiar sem abandonar", detail: "Registre uma data ou condição para retomar quando houver espaço na rotina." },
    ],
    extra: {
      rejoin: "milestones",
      steps: [
        { id: "review-rhythm", title: "Definir uma rotina de revisão", detail: "Escolha uma frequência breve para atualizar marcos e horas já dedicadas." },
        { id: "adjust-rhythm", title: "Ajustar o plano quando a rotina mudar", detail: "Use a nova disponibilidade semanal e recalcule o prazo antes de assumir mais compromissos." },
      ],
    },
  },
};

/** Veículo usa etapas detalhadas no modo financeiro; metas em horas usam etapas de dedicação e progresso. */
export function stepsFor(topic: Topic, resource: PlanResource = "money"): Record<RouteId, RouteSteps> {
  if (resource === "hours") return effortRouteSteps;
  if (!topic.checks) return routeSteps;
  const [availability, verify, upfront, recurring, documents, risk, preparation] = topic.checks.map(([title, detail]) => ({ title, detail }));
  const it = topic.object;
  return {
    fast: {
      main: [
        { id: "spec", title: "Definir exatamente a meta", detail: `Descreva ${it} com o que é indispensável e o que pode variar, para comparar opções equivalentes.` },
        { id: "stock", ...availability },
        { id: "quote", title: "Obter uma proposta formal", detail: "Peça valor por escrito, validade e o que está incluído. Use uma proposta vigente como valor da meta.", figures: "price" },
        { id: "funding", title: "Conferir o aporte mais rápido", detail: "Compare o aporte desta rota com sua sobra real. Não use dinheiro já comprometido com outras despesas.", figures: "contribution" },
        { id: "inspection", ...verify },
        { id: "closing", title: "Conferir condições antes de pagar", detail: "Confirme identidade do fornecedor, valores, prazos e disponibilidade dos recursos. Se faltar algo, adie." },
        { id: "handover", title: "Concluir e registrar", detail: `Guarde comprovantes e contratos de ${it} e atualize o orçamento depois da conclusão.` },
      ],
      detours: [
        { id: "widen", from: "stock", to: "quote", title: "Ampliar a busca de alternativas", detail: "Consulte outros fornecedores, cidades ou datas mantendo os requisitos indispensáveis." },
        { id: "pause", from: "funding", title: "Adiar se o aporte não couber", detail: "Encerre esta tentativa sem assumir dívida pela pressa e atualize o cenário antes de tentar de novo." },
      ],
      extra: {
        rejoin: "quote",
        steps: [
          { id: "alerts", title: "Criar alertas de preço e disponibilidade", detail: "Monitore opções compatíveis sem presumir que anúncios estão atualizados." },
          { id: "compare-delivery", title: "Comparar prazos entre fornecedores", detail: "Separe o que está disponível agora do que depende de encomenda ou fila." },
        ],
      },
    },
    budget: {
      main: [
        { id: "criteria", title: "Definir critérios para comparar ofertas", detail: "Compare opções equivalentes. Um preço menor de algo diferente não prova economia." },
        { id: "quotes", title: "Coletar propostas equivalentes", detail: "Anote valor, validade e condições. Atualize o valor da meta só quando escolher uma referência.", figures: "price" },
        { id: "buy-costs", ...upfront },
        { id: "running-costs", ...recurring, figures: "ownership" },
        { id: "payment-terms", title: "Comparar o custo total das formas de pagamento", detail: "Se houver crédito, peça o custo efetivo total. O prazo do Nexora pressupõe juntar dinheiro." },
        { id: "negotiation", title: "Negociar pelo total, não pela parcela", detail: "Compare o valor final por escrito e retire itens opcionais de que não precisa." },
        { id: "final-quote", title: "Validar a oferta de menor custo total", detail: "Confirme validade, requisitos e que o valor final não compromete a reserva." },
      ],
      detours: [
        { id: "used", from: "quotes", to: "buy-costs", title: "Comparar uma alternativa mais simples", detail: "Veja se uma versão mais simples atende ao essencial por um custo total menor." },
        { id: "pause", from: "final-quote", title: "Esperar se nenhuma oferta compensar", detail: "Não feche só porque a oferta tem prazo. Use as cotações como referência." },
      ],
      extra: {
        rejoin: "buy-costs",
        steps: [
          { id: "trade-in", title: "Levantar recursos que já existem", detail: "Avalie bens que poderiam ser vendidos, sem tratar a venda como dinheiro já reservado." },
          { id: "net-offer", title: "Comparar ofertas líquidas", detail: "Compare o valor cheio com o valor líquido depois de descontos e vendas." },
        ],
      },
    },
    steady: {
      main: [
        { id: "reserve", title: "Separar a reserva de emergência", detail: "Informe como valor reservado só o dinheiro destinado a esta meta." },
        { id: "stress", title: "Simular um mês com sobra menor", detail: "Teste se o aporte continuaria cabendo com queda de renda ou despesas extras.", figures: "contribution" },
        { id: "ownership", title: "Testar se manter a meta cabe no orçamento", detail: "Compare o custo mensal recorrente com a sobra. Conseguir pagar não garante conseguir manter.", figures: "ownership" },
        { id: "documents", ...documents },
        { id: "inspection", ...risk },
        { id: "contract", title: "Revisar contrato e garantias", detail: "Verifique prazos, desistência e garantias por escrito antes de pagar sinal." },
        { id: "approval", title: "Só avançar após confirmar os pontos críticos", detail: "Reúna comprovantes. Se um ponto crítico seguir sem resposta, a alternativa é suspender." },
      ],
      detours: [
        { id: "cost-check", from: "ownership", to: "documents", title: "Recalcular custos com orçamentos independentes", detail: "Se o custo recorrente estiver incerto, cote com outro fornecedor antes de retomar." },
        { id: "pause", from: "documents", title: "Suspender se algo crítico não for comprovado", detail: "Não transfira valores nem assine com divergências sem solução." },
      ],
      extra: {
        rejoin: "ownership",
        steps: [
          { id: "trial-budget", title: "Experimentar o orçamento antes de assumir", detail: "Separe o aporte previsto por alguns ciclos sem assumir compromisso." },
          { id: "review-trial", title: "Rever a margem após a experiência", detail: "Se a margem não se sustentar, registre uma sobra menor e refaça o cálculo." },
        ],
      },
    },
    balanced: {
      main: [
        { id: "priorities", title: "Separar essenciais de preferências flexíveis", detail: "Defina o que não muda e o que pode variar, para não mudar de meta sem perceber." },
        { id: "allocation", title: "Dividir a sobra entre meta e outras prioridades", detail: "Use o aporte desta rota como ponto de partida e mantenha margem para oscilações.", figures: "contribution" },
        { id: "milestones", title: "Criar marcos para acompanhar a reserva", detail: "Use marcos de 25%, 50% e 75% do valor para revisar a meta.", figures: "price" },
        { id: "review", title: "Atualizar a cotação nos marcos", detail: "Compare o valor atual com a referência e atualize os dados se mudar." },
        { id: "tradeoffs", title: "Comparar prazo, custo e conforto financeiro", detail: "Reveja as quatro rotas com a mesma cotação e escolha conscientemente." },
        { id: "preparation", ...preparation, figures: "ownership" },
        { id: "review-before-buying", title: "Fazer a última revisão antes de concluir", detail: "Confirme valor, dinheiro reservado, custos iniciais e margem depois da conclusão." },
      ],
      detours: [
        { id: "flexibility", from: "review", to: "tradeoffs", title: "Comparar outra versão aceitável", detail: "Simule outra opção que preserve o essencial, com cotação própria." },
        { id: "pause", from: "tradeoffs", title: "Pausar a meta se outra prioridade vencer", detail: "Registre o motivo e retome quando houver margem." },
      ],
      extra: {
        rejoin: "milestones",
        steps: [
          { id: "review-rhythm", title: "Definir uma rotina de revisão", detail: "Compare o aporte planejado com os depósitos feitos em uma frequência fixa." },
          { id: "adjust-rhythm", title: "Ajustar o plano depois de uma mudança de renda", detail: "Use a nova sobra real e compare o novo prazo com as prioridades." },
        ],
      },
    },
  };
}
