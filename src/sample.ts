import type { AiReport, UserInput } from "./types";

/**
 * Dados de exemplo do Money Radar AI — alinhados ao fixture real
 * public/demo-report.json (mesmo cenário, mesmos textos e números).
 * Gerado a partir do fixture para não existirem dois exemplos diferentes.
 */

/** Entrada do exemplo guiado ("Usar exemplo completo") — idêntica a demoInput do fixture. */
export const EXAMPLE_INPUT: UserInput = {
  "goalTitle": "Quitar R$ 8.000 do cartão",
  "goalAmount": 8000,
  "goalMonths": 12,
  "income": 4200,
  "reserve": 600,
  "fixedCosts": 2100,
  "variableSpending": 1450,
  "debtPayments": 480,
  "scenarioTitle": "Parcelar um celular novo de R$ 3.600 em 10x",
  "scenarioAmount": 3600,
  "scenarioMode": "parcelado",
  "scenarioInstallments": 10,
  "notes": "Meu salário cai todo dia 5 e eu costumo usar o limite do cartão quando aperta no fim do mês."
};

/** Metadados do fixture (modelo e data de geração originais). */
export const EXAMPLE_META = {
  "model": "gemini-3.1-flash-lite",
  "generatedAt": "2026-12-21T11:41:12.573Z"
};

/** Aviso padrão do modo demonstração (mesmo texto do backend). */
export const DEMO_NOTICE =
  "Modo demonstração: este é um mapa de exemplo gerado pela IA; os números que você preencheu não foram usados nesta análise.";

export const EXAMPLE_NOTICE = "Exemplo preenchido. Revise os números e gere o mapa.";

/**
 * Relatório de exemplo embutido (fallback quando /demo-report.json não está disponível
 * e prévia da landing). Sempre exibido com o selo de modo demonstração.
 */
export const FALLBACK_REPORT: AiReport = {
  "version": 1,
  "goal": {
    "title": "Quitar R$ 8.000 do cartão",
    "amountLabel": "R$ 8.000",
    "deadlineLabel": "12 meses",
    "centerLabel": "Quitar R$ 8 mil"
  },
  "verdict": {
    "headline": "O ritmo atual precisa de ajustes para atingir o objetivo",
    "summary": "Para quitar a dívida em 12 meses, seriam necessários R$ 666,67 por mês. Com a sobra atual de R$ 170, falta um ajuste de R$ 496,67 mensais no seu orçamento.",
    "status": "atencao",
    "radarScore": 45
  },
  "snapshot": {
    "income": 4200,
    "fixedCosts": 2100,
    "variableSpending": 1450,
    "debtPayments": 480,
    "reserve": 600,
    "monthlySurplus": 170,
    "savingsRate": 0.0405,
    "debtShare": 0.1143,
    "reserveMonths": 0.1,
    "scenarioMonthlyCost": 360,
    "scenarioEffect": "mensal",
    "scenarioSignedMonthly": -360,
    "postScenarioMonthlySurplus": -190,
    "goalMonthlyNeeded": 666.67,
    "goalMonthsAtCurrentPace": 47.1,
    "goalMonthlyShortfall": 496.67,
    "goalMonthsAfterScenario": null
  },
  "insights": [
    {
      "kind": "forca",
      "title": "Comprometimento moderado",
      "detail": "Sua renda comprometida com dívidas atuais é de 11,4%, o que permite uma margem de manobra para renegociação ou aceleração do pagamento.",
      "metric": "11,4%"
    },
    {
      "kind": "alerta",
      "title": "Uso frequente do rotativo",
      "detail": "O hábito de usar o limite do cartão no final do mês indica que o orçamento está muito próximo da sua capacidade de pagamento, tornando o uso de crédito um risco constante.",
      "metric": "R$ 480/mês"
    },
    {
      "kind": "atencao",
      "title": "Baixa taxa de poupança",
      "detail": "Guardar cerca de 4% da renda dificulta a formação de uma reserva de emergência e torna qualquer gasto extra um desafio para o equilíbrio mensal.",
      "metric": "4,05%"
    },
    {
      "kind": "descoberta",
      "title": "Margem de ajuste",
      "detail": "A soma de gastos variáveis e parcelas representa uma parte significativa da renda, sendo o campo mais provável para encontrar os R$ 496,67 necessários para a meta.",
      "metric": "R$ 1.930"
    }
  ],
  "causes": [
    {
      "title": "Orçamento apertado",
      "evidence": "A sobra mensal de R$ 170 é insuficiente para cobrir o ritmo necessário para a meta de 12 meses.",
      "confidence": "media"
    },
    {
      "title": "Uso de crédito para custear o mês",
      "evidence": "A necessidade de usar o limite do cartão no final do mês sugere que as despesas fixas e variáveis superam a entrada de caixa em certos períodos.",
      "confidence": "media"
    },
    {
      "title": "Parcelas acumuladas",
      "evidence": "O valor de R$ 480 em parcelas reduz a sobra livre que poderia ser direcionada integralmente para a quitação da dívida principal.",
      "confidence": "media"
    }
  ],
  "scenario": {
    "headline": "O celular novo compromete a sua meta",
    "summary": "Parcelar o celular em 10x de R$ 360 consome toda a sua sobra atual e cria um déficit mensal de R$ 190, tornando o pagamento da dívida de R$ 8 mil muito mais difícil no prazo.",
    "verdict": "arriscado",
    "riskLevel": "alto",
    "immediateImpact": "Sua sobra mensal de R$ 170 torna-se negativa em R$ 190.",
    "goalImpact": "Com a sobra em -R$ 190 por mês durante as 10 parcelas, o prazo de 47 meses para quitar a dívida deixa de ser sustentável: o atraso estimado é de cerca de 24 meses (estimativa sem juros), e os juros do cartão tendem a aumentar esse tempo.",
    "delayMonths": 24,
    "alternative": "Adiar a compra até que a dívida de R$ 8 mil esteja quitada ou escolher um celular de até R$ 600 à vista, dentro da sua reserva atual."
  },
  "routes": [
    {
      "id": "best",
      "quality": "melhor",
      "title": "Foco total na dívida",
      "subtitle": "Priorizar a quitação antes de novos gastos",
      "score": 90,
      "summary": "Suspende novos parcelamentos e busca reduzir gastos variáveis em R$ 500 para atingir a meta de 12 meses.",
      "outcome": "Chega em cerca de 12 meses",
      "outcomeDetail": "Com o ajuste de R$ 500, a sobra mensal sobe para R$ 670, viabilizando o objetivo.",
      "steps": [
        {
          "title": "Ajuste imediato",
          "detail": "Reduzir gastos variáveis em R$ 500.",
          "impact": "Aumenta a sobra para R$ 670."
        },
        {
          "title": "Suspensão de crédito",
          "detail": "Não realizar novas compras parceladas.",
          "impact": "Mantém o foco na dívida."
        },
        {
          "title": "Pagamento mensal",
          "detail": "Direcionar toda a sobra para o cartão.",
          "impact": "Redução constante do saldo devedor."
        }
      ],
      "risks": [
        "Exige disciplina constante na redução de gastos variáveis."
      ]
    },
    {
      "id": "balanced",
      "quality": "equilibrado",
      "title": "Caminho gradual",
      "subtitle": "Ajuste moderado com prazo maior",
      "score": 70,
      "summary": "Reduz gastos variáveis em R$ 300 e aceita um prazo um pouco maior para a quitação.",
      "outcome": "Chega em cerca de 18 meses",
      "outcomeDetail": "A sobra mensal de R$ 470 permite quitar a dívida com um pouco mais de conforto no orçamento.",
      "steps": [
        {
          "title": "Corte parcial",
          "detail": "Reduzir R$ 300 dos gastos variáveis.",
          "impact": "Aumenta a sobra para R$ 470."
        },
        {
          "title": "Manutenção",
          "detail": "Evitar novas parcelas.",
          "impact": "Previne o crescimento da dívida."
        },
        {
          "title": "Pagamento constante",
          "detail": "Aportar R$ 470 mensalmente.",
          "impact": "Reduz a dívida de forma estável."
        }
      ],
      "risks": [
        "O prazo mais longo aumenta o impacto dos juros do cartão."
      ]
    },
    {
      "id": "risky",
      "quality": "arriscado",
      "title": "Dependência de renda extra",
      "subtitle": "Manter o padrão e buscar ganhos extras",
      "score": 40,
      "summary": "Mantém o custo de vida atual e tenta compensar com R$ 500 de renda extra mensal.",
      "outcome": "Chega em cerca de 13 meses",
      "outcomeDetail": "Depende totalmente da constância dessa renda extra.",
      "steps": [
        {
          "title": "Busca de renda",
          "detail": "Gerar R$ 500 extras por mês.",
          "impact": "Soma aos R$ 170 de sobra."
        },
        {
          "title": "Aporte",
          "detail": "Pagar R$ 670 mensalmente.",
          "impact": "Foca no objetivo sem cortar gastos."
        },
        {
          "title": "Monitoramento",
          "detail": "Checar se a renda extra é recorrente.",
          "impact": "Essencial para não falhar."
        }
      ],
      "risks": [
        "Renda extra pode ser instável e comprometer o prazo."
      ]
    },
    {
      "id": "worst",
      "quality": "pior",
      "title": "Manutenção do cenário atual",
      "subtitle": "Continuar no piloto automático",
      "score": 10,
      "summary": "Segue gastando como hoje, sem ajustes ou cortes, permitindo que a dívida se arraste.",
      "outcome": "Chega em cerca de 47 meses",
      "outcomeDetail": "A dívida demora quase 4 anos para ser quitada, sujeita a juros altos do cartão.",
      "steps": [
        {
          "title": "Pagamento mínimo",
          "detail": "Pagar apenas o que sobra.",
          "impact": "Ritmo muito lento."
        },
        {
          "title": "Uso de limite",
          "detail": "Continuar usando o rotativo.",
          "impact": "Aumenta a dívida com juros."
        },
        {
          "title": "Sem cortes",
          "detail": "Não alterar os gastos atuais.",
          "impact": "Estagnação financeira."
        }
      ],
      "risks": [
        "Juros altos do cartão podem fazer a dívida crescer em vez de diminuir."
      ]
    }
  ],
  "comparison": {
    "best": "Com ajustes de R$ 500, você quita a dívida em 12 meses e retoma a autonomia financeira.",
    "worst": "Mantendo o ritmo atual, você levará cerca de 47 meses, pagando muito mais em juros e vivendo no limite.",
    "bottomLine": "O ajuste no orçamento agora evita que a dívida se torne um problema ainda maior no futuro."
  },
  "plan": [
    {
      "week": 1,
      "title": "Mapear gastos variáveis",
      "detail": "Anotar cada centavo gasto nos últimos 30 dias para identificar cortes.",
      "effort": "medio"
    },
    {
      "week": 1,
      "title": "Congelar o cartão",
      "detail": "Remover o cartão de apps de compra e carteiras digitais.",
      "effort": "baixo"
    },
    {
      "week": 2,
      "title": "Cortar desperdícios",
      "detail": "Cancelar assinaturas não usadas e reduzir gastos com lazer.",
      "effort": "medio"
    },
    {
      "week": 2,
      "title": "Negociar taxas",
      "detail": "Entrar em contato com o banco para tentar reduzir juros do cartão.",
      "effort": "medio"
    },
    {
      "week": 3,
      "title": "Ajustar o orçamento",
      "detail": "Definir o teto de R$ 950 para gastos variáveis.",
      "effort": "medio"
    },
    {
      "week": 3,
      "title": "Priorizar o pagamento",
      "detail": "Agendar o pagamento da dívida logo após o salário cair.",
      "effort": "baixo"
    },
    {
      "week": 4,
      "title": "Revisão semanal",
      "detail": "Verificar se o gasto variável está dentro da nova meta.",
      "effort": "baixo"
    },
    {
      "week": 4,
      "title": "Ajuste de curso",
      "detail": "Ajustar o valor de corte caso a meta não seja atingida.",
      "effort": "baixo"
    }
  ],
  "followUpQuestion": "Você possui alguma despesa fixa que pode ser reduzida ou renegociada, como aluguel, plano de celular ou seguros?",
  "disclaimer": "Conteúdo educativo gerado com apoio de IA. Não é recomendação de investimento nem consultoria financeira. Prazos e valores são estimativas."
};
