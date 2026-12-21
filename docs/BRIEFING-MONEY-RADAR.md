# Money Radar AI — briefing de produto, marca e implementação

> Documento de trabalho para os agentes Dev, Design, QA e Revisor. Data: 21/12/2026.
> Este projeto substitui integralmente o antigo Nexora. Nada da lógica determinística de planejamento anterior deve permanecer na experiência.

## 1. O que estamos construindo

**Money Radar AI** é um guia financeiro com IA que responde, em linguagem simples:

- “Se eu gastar assim, o que acontece?”
- “Por que meu dinheiro não sobra?”
- “Qual caminho me leva ao meu objetivo e quais são os melhores e piores?”

O usuário responde a um raio-x curto com perguntas padrão e úteis. A IA interpreta os dados, aponta o que mais chama atenção (inclusive o que o usuário não perguntou), identifica causas prováveis com evidência e gera um **mapa vivo em forma de árvore de ramos** com o **objetivo sempre no centro**. Cada ramo é um caminho possível: o melhor, um equilibrado, um arriscado e o pior. O usuário navega pelos ramos, seleciona caminhos, entende as consequências e recebe um plano de ação prático.

O produto precisa parecer caro, claro, confiável e viciante de explorar, não um painel de planilha.

## 2. Princípios obrigatórios

1. **Identidade 100% Money Radar AI.** Remover nome, textos, imagens, metadados, README e logo do Nexora. `package.json` name `money-radar-ai`.
2. **Tema claro.** Fundo claro, quente e sofisticado (papel/porcelana), tinta escura, cores vivas nos ramos e nós. Sem estética dark neon.
3. **O grafo é a estrela.** Inspirado na imagem de referência em anexo: árvore radial/dendrítica com núcleo luminoso, milhares de ramificações finas orgânicas, nós coloridos como brotos. No tema claro, usar linhas em verde-petróleo/azul profundo com gradientes para as cores de cada rota, halo suave no núcleo e nós saturados (turquesa, cobalto, âmbar, coral, framboesa).
4. **Objetivo sempre visível.** O nó central é o objetivo do usuário e fica fixo/anunciado no cabeçalho e no grafo. O layout não pode esconder o objetivo.
5. **Caminhos de verdade.** Quatro rotas com qualidade explícita: melhor, equilibrada, arriscada e pior. Todas precisam mostrar como chegam (ou por que não chegam) ao objetivo, com etapas, impacto e risco. O melhor e o pior caminho precisam estar destacados e comparáveis.
6. **Apagar o determinismo antigo.** Não usar `planner.ts`, `topics.ts`, `route-steps.ts`, `vehicle-graph.ts` nem as rotas fixas por assunto. A inteligência é a análise da IA. Aritmética básica dos valores informados (soma da sobra etc.) pode ser calculada no servidor apenas para consistência dos números.
7. **IA real, com fallback honesto.** O backend chama Gemini via variável de ambiente. Sem chave, o app roda em modo demonstração claramente sinalizado, com um mapa de exemplo gerado pela IA e salvo como fixture.
8. **Privacidade e cuidado.** Não pedir CPF, senha de banco ou número de cartão. Explicar que é educação e organização financeira, não recomendação de investimento. Não prometer retorno. Não armazenar dados financeiros no servidor (sem logs do payload).
9. **Português do Brasil**, linguagem acolhedora, direta e sem julgamento moral. Números em R$ e prazos em meses.
10. **Responsivo de verdade** em 320, 360, 390, 768, 1024, 1280 e 1440 px. Acessível por teclado, foco visível, `prefers-reduced-motion`, contraste AA. O grafo também deve oferecer uma visão em lista acessível.

## 3. Fluxo do usuário

### 3.1 Landing (primeira visita)
- Cabeçalho com marca Money Radar AI e CTAs “Criar meu mapa grátis” e “Entrar” (se houver mapa salvo).
- Hero editorial: promessa forte, subtítulo, CTA principal, CTA secundário “Ver mapa de exemplo”.
- Prévia interativa do grafo (pode ser o mapa de exemplo ou demo com nós clicáveis e animação de crescimento).
- Prova de valor sem inventar depoimentos ou números de clientes: “Como funciona em 3 passos”, o que a IA vê, exemplo de insight, comparação melhor x pior caminho, privacidade.
- Seção de planos: Grátis x Pro (preço sugerido R$ 19,90/mês), com CTA que abre captura de interesse/lista de espera ou checkout simulado sem cobrar. Deixar explícito que não há cobrança real nesta versão.
- FAQ curto e footer com aviso de educação financeira.

### 3.2 Raio-x (wizard de 6 passos, cerca de 90 segundos)
Perguntas padrão e úteis, com máscara de moeda, validação gentil, “voltar”, “pular” quando fizer sentido e opção “Usar exemplo completo”.
1. **Objetivo:** título + valor-alvo + prazo em meses (opcional). Sugestões clicáveis: quitar cartão, juntar reserva, viagem, comprar algo, sair do vermelho.
2. **Renda e reserva:** renda líquida mensal + quanto tem guardado hoje.
3. **Custos fixos e gastos variáveis:** quanto vai em custos fixos por mês + quanto costuma gastar no dia a dia.
4. **Dívidas e parcelas:** quanto paga por mês em parcelas/dívidas (pode ser zero).
5. **O teste do gasto:** o que você pensa em comprar ou mudar, valor, forma (à vista, parcelado em quantas vezes, todo mês, corte mensal) e campo livre “mais alguma coisa que a IA deveria saber?”.
6. **Revisão:** resumo em cartões, editar respostas, aviso de privacidade e botão “Gerar meu mapa com IA”.

### 3.3 Geração
- Tela de carregamento imersiva com árvore crescendo e mensagens de etapas (“Lendo seus números…”, “Investigando causas prováveis…”, “Cultivando caminhos…”, “Destacando o melhor e o pior caminho…”).
- Se o backend responder, salva o relatório no histórico local (localStorage) e abre o mapa.
- Se estiver em modo demo, avisa claramente e abre o mapa de exemplo.
- Tratar erro, timeout e opção de tentar novamente.

### 3.4 Mapa (workspace principal)
- **Cabeçalho fixo:** marca, pílula com o objetivo (“Objetivo: Quitar R$ 8.000 em 12 meses”), botões “Meus mapas”, “Novo teste”, selo Pro.
- **Palco do grafo:** ocupa a maior parte da tela; árvore radial com o objetivo no centro, 4 ramos principais (melhor/equilibrado/arriscado/pior), cada um com 3 etapas, desvios de risco e folha de resultado. Micro-ramos decorativos e partículas para riqueza visual. Zoom com roda/pinça, arrastar, duplo clique para enquadrar, botões +/−/enquadrar, teclado e modo lista.
- **Interação:** hover destaca o caminho até o núcleo; clique seleciona rota/etapa e abre painel lateral (desktop) ou bottom sheet (mobile) com título, qualidade, pontuação, resumo, resultado, etapas, riscos e ações. Botões para pular de “Melhor caminho” para “Pior caminho” e ver comparação.
- **Sempre acessível:** abrir outro mapa salvo em “Meus mapas” (lista com objetivo, data, cenário, excluir), “Continuar de onde parei” e exportar/compartilhar (PDF via impressão e copiar resumo).
- **Faixa de leitura rápida:** métricas calculadas dos dados informados (sobra mensal, % comprometida com dívidas, taxa de poupança, meses de reserva).
- **Seções abaixo do palco (sem poluir o grafo):**
  1. “O que a IA viu em você”: cartões de insights com tipo (força, atenção, alerta, descoberta), título, detalhe e métrica/destaque.
  2. “Causas prováveis”: hipóteses com evidência, confiança e pergunta para confirmar. Deixar claro que são hipóteses, não diagnósticos.
  3. “E se você gastar assim?”: veredito do cenário, impacto imediato, impacto no objetivo, nível de risco, atraso estimado em meses, alternativa sugerida.
  4. “Melhor caminho x pior caminho”: comparação visual lado a lado, com o que cada um exige e entrega.
  5. “Seu plano de 30 dias”: trilha de tarefas por semana com checkboxes persistentes, progresso animado e comemoração discreta ao concluir. É o gancho de retorno.
  6. “Pergunta que pode afinar seu radar”: pergunta da IA e CTA para refazer o raio-x.
  7. Planos/Pro: o que tem no grátis x Pro (mapas ilimitados, comparação de cenários, plano completo, exportar, reavaliar depois). Botão “Desbloquear tudo” abre modal de interesse/upgrade; permitir “Ativar demonstração Pro” local para explorar o produto completo sem cobrança.
  8. Aviso de educação financeira e footer.

## 4. Modelo de dados da análise (contrato do backend)

`POST /api/analyze` recebe `{ input: UserInput }` e devolve `{ report: AiReport, meta: { mode: "live"|"demo", model?: string, generatedAt } }`.

```ts
interface UserInput {
  goalTitle: string;
  goalAmount: number;          // 0 se não informado
  goalMonths: number;          // 0 se não informado
  income: number;
  reserve: number;
  fixedCosts: number;
  variableSpending: number;
  debtPayments: number;
  scenarioTitle: string;
  scenarioAmount: number;
  scenarioMode: "avista" | "parcelado" | "mensal" | "corte";
  scenarioInstallments: number; // 0 se não parcelado
  notes: string;
}

interface AiReport {
  version: 1;
  goal: { title: string; amountLabel: string; deadlineLabel: string; centerLabel: string };
  verdict: { headline: string; summary: string; status: "tranquilo" | "atencao" | "critico"; radarScore: number };
  snapshot: { income: number; fixedCosts: number; variableSpending: number; debtPayments: number; reserve: number; monthlySurplus: number; savingsRate: number; debtShare: number; reserveMonths: number; scenarioMonthlyCost: number };
  insights: Array<{ kind: "forca" | "atencao" | "alerta" | "descoberta"; title: string; detail: string; metric: string }>;
  causes: Array<{ title: string; evidence: string; confidence: "alta" | "media" | "baixa" }>;
  scenario: { headline: string; summary: string; verdict: "viavel" | "apertado" | "arriscado"; riskLevel: "baixo" | "medio" | "alto"; immediateImpact: string; goalImpact: string; delayMonths: number; alternative: string };
  routes: Array<{
    id: "best" | "balanced" | "risky" | "worst";
    quality: "melhor" | "equilibrado" | "arriscado" | "pior";
    title: string; subtitle: string; score: number; summary: string;
    outcome: string; outcomeDetail: string;
    steps: Array<{ title: string; detail: string; impact: string }>; // exatamente 3
    risks: string[];
  }>; // exatamente 4, uma de cada qualidade
  comparison: { best: string; worst: string; bottomLine: string };
  plan: Array<{ week: 1 | 2 | 3 | 4; title: string; detail: string; effort: "baixo" | "medio" | "alto" }>; // 6 a 8 tarefas
  followUpQuestion: string;
  disclaimer: string;
}
```

O servidor calcula os campos de `snapshot` a partir do input (aritmética determinística básica, sem regras de rota) e exige que a IA preserve os números. `scenarioMonthlyCost` é derivado do cenário (valor dividido pelas parcelas se parcelado; mensal/corte conforme valor; à vista é impacto único). `savingsRate` e `debtShare` são frações da renda (0,04 = 4%), como no frontend. O snapshot também carrega âncoras enviadas ao prompt: `scenarioEffect` (`unico` | `mensal` | `economia_mensal`), `scenarioSignedMonthly`, `postScenarioMonthlySurplus`, `goalMonthlyNeeded`, `goalMonthsAtCurrentPace`, `goalMonthlyShortfall` e `goalMonthsAfterScenario`. A IA produz o resto.

## 5. Backend e IA

- `server/gemini.mjs`: cliente Gemini REST (`GEMINI_API_KEY` ou `GOOGLE_AI_API_KEY`), modelo configurável por `GEMINI_MODEL` (padrão `gemini-3.1-flash-lite`, escolhido por latência de ~6 a 14 s e custo menor depois que `gemini-3.5-flash` retornou HTTP 503 de alta demanda), `responseMimeType: application/json`, chave no cabeçalho `x-goog-api-key`, temperatura moderada, timeout total, retry classificado e validação/normalização do relatório.
- `server/prompts.mjs`: prompt de sistema em pt-BR com regras de educação financeira, não recomendação de investimento, causas como hipóteses, sem inventar dados, sem julgamento, foco em clareza e ação.
- `server/handler.mjs`: rotas `GET /api/health`, `POST /api/analyze`, `POST /api/leads`, com limite de tamanho, validação, rate limit simples e CORS restrito. Sem logar dados pessoais/financeiros.
- `server/demo-report.json`: relatório de exemplo gerado pela IA real para o cenário “Quitar R$ 8.000 do cartão em 12 meses” com “parcelar celular R$ 3.600 em 10x”. Usado quando não há chave.
- `vite.config.ts`: plugin de desenvolvimento para os endpoints; `server.mjs` para produção (`npm start`) servindo `dist/`.
- Testes de contrato em `test/` para validação do relatório, snapshot, demo e normalização.

## 6. Identidade visual

- **Marca:** Money Radar AI. Símbolo próprio: radar + ramos/folha formando um “M” ou um broto que se abre em nós; favicon e logo SVG.
- **Paleta base (proposta, Design pode refinar com aprovação do briefing):**
  - fundo papel `#F7F4EC`, superfícies `#FFFDF8`, tinta `#14221F`, texto suave `#52615C`, linhas `#DED8CA`.
  - núcleo/objetivo: turquesa luminoso `#0FBFB0` / `#17D4C4`, brilho `#B9F5EC`.
  - rotas: melhor `#0E9F7A`, equilibrada `#2F6BFF`, arriscada `#F29F05`, pior `#EE5A45`, apoio framboesa `#D9467A`, violeta `#7C5CFF`.
- **Tipografia:** display editorial (Fraunces variável, itálico para ênfase), UI/texto (Manrope variável), dados/rótulos (JetBrains Mono variável), todas locais via Fontsource.
- **Movimento:** crescimento dos ramos em cascata na entrada; pulso no núcleo; partículas de pólen; hover com brilho e elevação; transições suaves; respeitar movimento reduzido.
- **Sem:** aparência de banco, gráficos de velas, dinheiro voando, emojis de foguete, excesso de gradientes roxos, dark mode padrão, texto genérico de IA.

## 7. Retenção e monetização

- Histórico local “Meus mapas”, mapa sempre a um clique no cabeçalho, restauração automática do último mapa.
- Plano de 30 dias com progresso salvo, ofensiva visual de conclusão e botão “Reavaliar meu mapa” (volta ao wizard com dados preenchidos).
- Comparar melhor x pior caminho no grafo e em cartões.
- Exportar resumo (imprimir/PDF) e copiar link do resumo (sem dados sensíveis no link).
- Paywall suave: Grátis entrega o mapa completo visual e o diagnóstico principal; Pro desbloqueia plano de 30 dias completo, mapas ilimitados, comparação detalhada e exportação. Implementar bloqueio visual elegante + modal “Quero o Pro” com captura de e-mail (endpoint `/api/leads` grava localmente `data/leads.jsonl`, ignorado no git, somente com consentimento explícito e sem dados financeiros) e opção “Ativar modo Pro de demonstração” local. Deixar claro que não há cobrança real.
- Copy honesta, sem contadores falsos, sem depoimentos inventados, sem urgência falsa.

## 8. Critérios de aceite

- Nenhuma referência visível a Nexora, planner antigo ou rotas determinísticas no app final.
- Build `npm run build` e testes `npm test` passam.
- Backend sem chave responde `mode: demo`; com chave Gemini gera relatório válido para entrada real (testar ao vivo).
- Playwright: landing, wizard completo, geração (live ou demo), mapa interativo, seleção de rotas, melhor/pior caminho, plano persistente após recarregar, meus mapas, modal Pro/lead, mobile 390 e 320 sem overflow horizontal.
- Console sem erros; imagens/fontes locais; foco visível; navegação por teclado no grafo; modo lista acessível; `prefers-reduced-motion`.
- Prints finais em `docs/screenshots/` (landing, mapa desktop, mapa mobile, painel de rota, plano/Pro).
- README completo em pt-BR com arquitetura, como rodar, variáveis de ambiente, privacidade, limites e licença.
- Commit e push em `Gomes-desenv/NEXORA---ARVORE-DE-POSSIBILIDADES` (renomear repositório para `money-radar-ai` e atualizar perfil GitHub depois, se aprovado pelo fluxo).
