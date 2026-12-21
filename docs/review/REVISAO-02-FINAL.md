# Revisão 02 — Final (backend, frontend, produto e lançamento)

**Projeto:** Money Radar AI · **Revisor:** agente Revisor (DeepSeek V4.1 Flash) · **Data:** 21/12/2026
**Escopo:** conferência dos P0/P1 da [REVISÃO 01](REVISAO-01-BACKEND.md), auditoria do frontend final (`src/**`, `src/styles/**`, `index.html`, `public/**`), produto/UX/copy/monetização e veredito de lançamento.
**Método:** leitura integral dos arquivos; `npm test` (18/18), `npm run build` (ok), `node scripts/check-demo.mjs` (ok); sondas HTTP contra o servidor de produção em `http://127.0.0.1:4173` (modo demo); navegação real com Playwright Python + Chrome em 320/360/390/768/1024/1280/1440 px, teclado, `prefers-reduced-motion` e falhas de API simuladas (429, 504, rede). Nenhum arquivo de produção foi alterado; nenhum commit/push foi feito.

---

## 1. Veredito de lançamento

| Cenário | Veredito | Condição |
| --- | --- | --- |
| **Publicar em modo demo** (estado atual do servidor) | 🟡 **Ainda não — falta corrigir 2 P0 de baixo esforço** | O build está estável e bonito (zero erros de console/CSP, sem overflow de 320 a 1440 px, persistência ok, falhas de API tratadas com honestidade). Mas o caminho principal de quem preenche o raio-x em modo demo mistura os dados da pessoa com o relatório de exemplo (P0-1) e os skip links de wizard/workspace ejetam o usuário de teclado para a landing (P0-2). Corrigidos os dois, **aprovado para modo demo**. |
| **Publicar com chave live** | 🟡 **Backend tecnicamente pronto; requer smoke test real** | Todos os P0/P1 da rodada 01 no backend foram resolvidos e verificados (âncoras matemáticas, demo regenerado, `parseNumber`, validação estrita, Content-Type/Origin, tetos/concorrência, retry classificado, timeout→504, chave no header, consentimento/dedupe/retenção/redação, CSP). Ressalvas: (a) o caminho live só foi validado com mocks — falta **1 chamada real** ao Gemini e revisão humana do primeiro relatório (o `softenCopy`/linter ainda têm arestas, P1-4); (b) P0-1 também afeta o fallback automático; (c) definir `HOST`, `TRUST_PROXY`/`ALLOWED_ORIGINS` e agendar o expurgo de leads no deploy. |
| **Captar leads (e-mail)** | 🟢 **Sim, tecnicamente pronto** | Checkbox não pré-marcado, `consent: true` obrigatório no servidor, gravação mínima (`email, source, interest, consent, consentVersion, createdAt`), dedupe por e-mail, retenção de 12 meses documentada e script de expurgo. Ressalvas: agendar `npm run purge:leads` (hoje é manual), corrigir P1-1 (PII crua no localStorage) e o texto "Objetivo deste mapa" do modal aberto pela landing (P2-1). |

**Placar desta rodada:** **2 P0**, **9 P1**, **10 P2** + quick wins de copy/produto.
**Bloqueio real:** os dois P0 são correções pequenas (estimativa de meio dia). Os P1-1 a P1-3 (PII local, oferta "ilimitada"/"reavaliar" e semântica de corte/à vista) também são de baixo custo e deveriam entrar antes de tráfego pago, porque tocam exatamente confiança e conversão.

---

## 2. Conferência da rodada 01 (backend) — item a item

| Item da Revisão 01 | Status | Evidência / observação |
| --- | --- | --- |
| **P0-1** Âncoras matemáticas + demo regenerado | ✅ **Resolvido** com ressalva de conteúdo (P1-9) | `report-contract.mjs:258-282` calcula `goalMonthlyNeeded` 666,67, `goalMonthsAtCurrentPace` 47,1, `goalMonthlyShortfall` 496,67, `scenarioSignedMonthly` −360, `postScenarioMonthlySurplus` −190; `prompts.mjs:106-121, 138` envia as âncoras; demo: veredito cita 666,67 e 496,67, rotas 12 / 18 / 13 / 47 meses, pior citando 47,1; `check-demo` aprova. Verificado: 4.200 − (2.100+1.450+480) = 170; 170+500=670 → 12 meses; 170+300=470 → 18 meses (17×470=7.990, fecha no 18º); +500 renda extra → 13 meses (conservador); pior ~47. |
| **P0-2** `parseNumber` | ✅ Resolvido | `report-contract.mjs:98-117`; testes `report-contract.test.mjs` cobrem `"72.5"`, `"6.5"`, `"1.234,56"`, `"1,234.56"`; `null`/boolean/array caem no fallback. |
| **P0-3** Limites, timeout, retry, chave no header | ✅ Resolvido | `handler.mjs`: janela 8/10 min, IP diário 12, global 200, concorrência 3, corpo 32 KB, `Retry-After` (testado 429 com `retry-after: 600`); `gemini.mjs`: deadline total 45 s, header `x-goog-api-key`, `maxOutputTokens` 8.000, retry 1× em 429/5xx/rede com backoff e respeitando `Retry-After`, timeout/bloqueio não repetem, JSON/contrato/cópia têm retry corretivo; timeout final `ai_timeout` → 504 (testado). |
| **P0-4** LGPD/leads/redação | ✅ Resolvido no backend | `handler.mjs:341-392`: `consent === true` obrigatório (400 sem), `goal` não é mais gravado, dedupe devolve `200 alreadyRegistered`, `mode: 0o600`; `redactSensitive` (`report-contract.mjs:153-160`) aplicado a `notes` em `normalizeInput` (`:231`) e testado; `scripts/purge-leads.mjs` + `LEADS_RETENTION_DAYS` + README. Verificado no arquivo gerado: só `id, email, source, interest, consent, consentVersion, createdAt`. Ressalva no frontend: P1-1. |
| **P0-5** Validação estrita + Content-Type/Origin | ✅ Resolvido | `validateInput` (`report-contract.mjs:166-206`); sondas: `income: ""` / `null` / `-5` / modo inválido → 400; `text/plain` → 415; `Origin: https://evil.example` → 403; `Sec-Fetch-Site: cross-site` → 403; corpo 40 KB → 413. |
| **P1-1** Caps/aliases/semanas | ✅ Resolvido | `LIMITS` 5/4/8/28; aliases em `oneOf`; plano exige semanas 1–4; pequena divergência prompt 26 × limite 28 (P2-8). |
| **P1-2** `scenarioEffect` e sinal do corte | ✅ Resolvido no backend | `report-contract.mjs:246-257`; prompt explica `unico`/`mensal`/`economia_mensal` (`prompts.mjs:31-36, 115-120`). **Não consumido pela UI** ainda (P1-3). |
| **P1-3** Erros/observabilidade | ✅ Resolvido | `finishReason` tratado (`gemini.mjs:53-77`); logs só com código/tentativas/tokens/status (`:237-240`); status 504/429/503/502 mapeados (`handler.mjs:306-333`); 429 com `Retry-After`. Pendências menores em P1-7 e P2-8. |
| **P1-4** Payload demo normalizado | ✅ Resolvido no backend | `handler.mjs:148-160` valida o fixture via `validateInput` + `normalizeReport` + `findForbiddenCopy`; resposta devolve só `AiReport` em `report` e `meta` com `notice`. O conflito agora é no frontend (P0-1). |
| **P1-5** Prompt (injeção, juros, marcas, markdown) | ✅ Resolvido | `prompts.mjs:5-7` (dados não confiáveis), `:11` (texto puro), `:14-15` (sem marcas/produtos), `:18-21` (premissas de juros/contas). |
| **P1-6** Linter + `softenCopy` + demo sem alarmismo | ✅ Resolvido com arestas | `findForbiddenCopy`/`softenCopy`/`FORBIDDEN_COPY`; demo reescrito sem os termos da lista. Arestas do `softenCopy` em P1-4; conteúdo residual do demo em P1-9. |
| **P1-7** Disclaimer do servidor + saneamento | ✅ Resolvido no backend | `DISCLAIMER` constante em `report-contract.mjs:24-25`, forçado em `:525`; `sanitize` remove controle/bidi/tags/markdown (`:68-81`). Aresta de `<...>` em P2-8. |
| **P1-8** CSP/headers/robustez `server.mjs` | ✅ Resolvido | Headers presentes na resposta real (CSP, `X-Frame-Options: DENY`, `Permissions-Policy`, COOP, `Referrer-Policy`, `nosniff`); CSP compatível com o build (Playwright: **zero erros de console/CSP** em landing, wizard, geração e workspace); `requestTimeout` 120 s, `headersTimeout` 20 s; `HOST` padrão `127.0.0.1`; handler de erro no stream; checagem de `\0` e prefixo de path. |
| **P1-9** Docs alinhados | 🟡 Parcial | README e MONETIZAÇÃO atualizados (limites, retenção, PowerShell, `gemini.mjs`, 3.1-flash-lite). Restam: `MONETIZACAO:69` ("no máximo uma nova tentativa" — o código permite até 3 chamadas em validação/cópia), `:72` (sugere limite diário "em escala" que já existe), `:77` (consentimento explícito como próximo passo, já implementado); briefing §5 ainda cita `server/ai.mjs` e `gemini-3.5-flash` (não editável nesta rodada); `README:162` linka `docs/QA-FINAL.md`, que ainda não existe. |
| **P2** da rodada 01 | 🟡 Parcial | Resolvidos: body pré-checado/32 KB, 413 com `Connection: close`, `engines`/`license`, `.env.example`, rate limiter com sweep, `normalizeReport` rejeita array, cenário coerente, `brl` com espaço comum, `generate-demo` com validação. Pendentes: `/api/health` ainda expõe `model`/`aiConfigured` (`handler.mjs:219-235`); `sanitize` de `<...>`; docs; sem teste de travessia de path no `server.mjs`. |

**Conclusão da parte A:** não houve regressão. Todos os P0 do backend estão resolvidos e comprovados por testes + sondas. O que ficou pendente é cosmético/observabilidade (P2-8) ou está no frontend (P0-1, P1-1, P1-3).

---

## 3. Achados P0 (frontend — bloquear publicação em modo demo até corrigir)

### [P0-1] Modo demo e fallback misturam os dados do usuário com o relatório de exemplo

- **Onde:** `src/generation.ts:324-335` (resposta demo do servidor → `makeStoredMap(response.report, input, meta)`), `:338-359` (fallback após falha → `makeStoredMap(demo.report, input, meta)`); `src/workspace-html.ts:70-129` (`metricsHtml` usa `map.input.scenarioMode` com o snapshot do exemplo), `:319-364` (`scenarioHtml` usa `input.scenarioTitle`/`scenarioLine(input)` com o `report.scenario` do exemplo); `src/print.ts:86-96`; `src/report.ts:429-431` (`buildSummaryText`); `src/maps-modal.ts:33-35`.
- **Problema:** no modo demo (que é o modo em produção hoje) e no fallback, o mapa salvo guarda `input` = respostas da pessoa e `report` = exemplo "Quitar R$ 8.000 do cartão / celular em 10x". O workspace então exibe o **título do cenário da pessoa** junto com a **análise do celular**, e as métricas usam o **modo de cenário da pessoa** com os **valores do exemplo**. O `meta.example`/`notice` só aparecem no banner — o palco e as seções continuam cruzando as duas histórias.
- **Evidência (Playwright, fluxo real):** preenchi "Viajar para o Chile", cenário "Cortar delivery" R$ 250 no modo `corte` e gerei:
  - pill do cabeçalho: **"Quitar R$ 8 mil"**; título do palco: "Caminhos até Quitar R$ 8.000 do cartão";
  - Leitura rápida: **"Economia do cenário · R$ 360/mês · de folga mensal se o corte acontecer"** (valor do exemplo, rótulo do modo da pessoa);
  - seção "E se você gastar assim?": **"Cortar delivery · R$ 250 corte mensal"** + manchete **"O celular novo compromete a sua meta"** + resumo "Parcelar o celular em 10x de R$ 360…";
  - mapa salvo em `localStorage`: `input.goalTitle = "Viajar para o Chile"`, `report.goal.title = "Quitar R$ 8.000 do cartão"`.
  - O mesmo aparece em "Meus mapas" (cenário da pessoa sob o objetivo do exemplo), no resumo copiado e no PDF.
- **Risco:** o visitante que acabou de preencher os próprios números vê o cenário dele analisado como se fosse o celular de outra história — sensação de "é um exemplo colado nos meus dados", quebra de confiança no momento de maior atenção (e o banner não resolve a contradição interna do conteúdo).
- **Correção sugerida:** manter `map.input` = input real do usuário (é o que `retry-live` e "Reavaliar" precisam), mas **separar o input de exibição** quando `map.meta.example === true`:
  - criar `displayInput(map) = map.meta.example ? EXAMPLE_INPUT : map.input` em `report.ts` e usar em `metricsHtml`, `scenarioHtml`, `print.ts`, `buildSummaryText` e `maps-modal.ts`; ou acrescentar `exampleInput?: UserInput` ao `StoredMap` e preenchê-lo em `generation.ts` quando `mode === "demo"`/fallback.
  - Em `runExample` (`generation.ts:291`) já está correto (input = `EXAMPLE_INPUT`).
  - Enquanto o banner de fallback existir, o texto "os números que você preencheu não foram usados" passa a ser verdade também no palco.
- **Aceite:** após gerar em modo demo com qualquer input, todas as seções (pill, leitura rápida, cenário, resumo, impressão, Meus mapas) mostram exclusivamente a história do exemplo; "Reavaliar" e "Gerar com IA ao vivo" continuam usando o input da pessoa.

### [P0-2] Skip links do wizard e do workspace expulsam o usuário de teclado para a landing

- **Onde:** `src/wizard.ts:207` (`<a class="skip-link" href="#wz-main">`), `src/workspace.ts:72` (`<a class="skip-link" href="#ws-map-stage">`), `src/app.ts:13-22` (`parseHash`), `:53-56` (`unknown` → `location.replace("#/")`), `:175` (`hashchange` → `render()`).
- **Problema:** o roteador usa o hash (`#/raio-x`, `#/mapa`). Clicar/ativar um skip link muda o hash para `#wz-main` ou `#ws-map-stage`; o `hashchange` chama `render()`, `parseHash` classifica como rota desconhecida e redireciona para `#/` — **a tela atual é destruída e a landing é montada**.
- **Evidência (Playwright):**
  - wizard: foco em "Pular para o formulário" + Enter → `hash="#/"`, `route=landing`, `.wizard-view` some, `.landing` presente;
  - workspace: foco em "Pular para o mapa" + Enter → `hash="#/"`, `.ws-view` some, `.landing` presente.
  - Na landing (`landing.ts:677-689`), o handler de âncoras evita o problema, mas só rola a página: após Enter o foco continua no próprio link (o próximo Tab vai para o header, não para o conteúdo).
- **Risco:** o primeiro Tab de qualquer usuário de teclado no wizard/workspace quebra o fluxo e o joga para a landing; falha direta do critério de aceite "acessível por teclado / foco visível" e da WCAG 2.4.1 (bypass blocks).
- **Correção sugerida:** no `onClick` de `wizard.ts` e `workspace.ts`, interceptar `a[href^="#"]` que não comece com `#/` (como a landing faz), com `event.preventDefault()`, `alvo.setAttribute("tabindex","-1")`, `alvo.focus({preventScroll:true})`, `alvo.scrollIntoView(...)`; adicionar `tabindex="-1"` em `#wz-main`, `#ws-map-stage` e `#conteudo`; na landing, mover o foco para `#conteudo` após o skip. Alternativa complementar: só tratar como rota o hash que começa com `#/` e ignorar âncoras simples no `hashchange`.
- **Aceite:** teste de teclado: na wizard e no workspace, primeiro Tab → Enter no skip link mantém a rota e move o foco para o `<main>`/palco; na landing, foco vai para `#conteudo`.

---

## 4. Achados P1 (frontend e resíduos de backend)

### [P1-1] PII crua em `notes` fica no `localStorage`; o texto do wizard promete remoção que não acontece no navegador

- **Onde:** `src/wizard.ts:557` ("Esses dados são removidos automaticamente antes do envio"), `:258-261` (`persist()` salva o rascunho a cada digitação), `:739` (`saveDraft(clean)`); `src/generation.ts:333, 357` (salva `input` no mapa); `src/report.ts:499`; `src/store.ts:160-162`.
- **Problema:** a redação (`redactSensitive`) acontece só no servidor antes do Gemini. O rascunho (`moneyradar.v1.draft`) e cada mapa salvo (`moneyradar.v1.maps[].input.notes`) guardam o texto **cru** para sempre, mesmo depois de gerar o mapa. O backend também recebe as `notes` cruas no POST (não grava, mas o texto existe no cliente).
- **Evidência (Playwright):** digitei `"Meu CPF é 123.456.789-00 e uso cartão 4111 1111 1111 1111."` em `notes`; o rascunho e o mapa salvo contêm a string completa.
- **Risco:** computador compartilhado, extensões do navegador, backup/sincronização do perfil; contradiz a frase exibida na própria tela e o princípio de minimização/LGPD. (O servidor está correto; o problema é o armazenamento local.)
- **Correção sugerida:** criar `redactSensitive` também em `src/format.ts` (mesmos padrões do backend) e aplicá-la **antes** de `saveDraft` e `makeStoredMap`; não persistir `notes` no rascunho após gerar (limpar `draft` no sucesso); ajustar o texto para "removidos automaticamente antes de enviar à IA"; adicionar "Apagar todos os dados deste navegador" em "Meus mapas" + aviso "em computador compartilhado, exclua seus mapas depois de usar".

### [P1-2] Paywall/oferta com promessas que o app não entrega como exclusivas do Pro

- **Onde:** `src/landing.ts:429` ("Tudo do Grátis, com **mapas ilimitados**"), `src/pro.ts:15` ("Mapas ilimitados"), `src/workspace-html.ts:525` ("Mapas ilimitados no histórico local"), `README.md:92`, `docs/MONETIZACAO-E-RETENCAO.md:22`; `src/landing.ts:434` e `src/workspace-html.ts:530` ("Reavaliar o mapa depois, com os mesmos dados" no Pro).
- **Problema:**
  1. "Mapas ilimitados" não é um diferencial implementado: o grátis já salva quantos mapas o `localStorage` aguentar (`store.ts:99-104`, sem limite) e, no modo live, o próprio backend limita **12 análises/dia por IP e 200/dia no total** (`handler.mjs:136-138`). A promessa "ilimitado" contradiz a infraestrutura e não tem "uso justo".
  2. "Reavaliar o mapa depois, com os mesmos dados" já é **grátis**: `reassess` funciona sem `requirePro` (`workspace.ts:551-553`, `workspace-html.ts:510, 196, 238`).
- **Evidência:** a lista de features do Pro (`landing.ts:428-435`, `pro.ts:14-20`, `workspace-html.ts:524-531`) inclui os dois itens; o FAQ (`landing.ts:523`) e o cartão Grátis (`landing.ts:412-418`) não explicam "mapas ilimitados" nem limites.
- **Risco:** o visitante percebe que o Pro lista coisas que já tem de graça (ou que não serão ilimitadas) — perda de confiança justamente na oferta; para o negócio, prometer "ilimitado" sem teto de custo é insustentável (cada mapa ao vivo é chamada paga).
- **Correção sugerida:** alinhar oferta e produto em uma das duas direções: (a) **limitar de fato** o grátis (ex.: 3 mapas salvos) e vender "mapas ilimitados no histórico local, com uso justo de até N análises ao mês"; ou (b) trocar a promessa por algo realmente gateado — "histórico completo" + "comparação antes × depois (mapa antigo × novo)" (que o app pode gatear de verdade) e remover "Reavaliar" da lista Pro. Atualizar landing, `PRO_FEATURES`, `proSectionHtml`, FAQ, README e `MONETIZACAO:22`.

### [P1-3] Semântica de cenário (`corte` e `à vista`) errada em wizard, workspace, resumo e impressão

- **Onde:** `src/wizard.ts:519` (rótulo "Valor total" para todos os modos), `:647-651` ("Custo mensal do cenário" para todos os modos); `src/workspace-html.ts:111-117` (valor sempre `${brl(s.scenarioMonthlyCost)}/mês`, inclusive para `avista`; rótulo/tom derivados de `map.input.scenarioMode` e não de `snapshot.scenarioEffect`); `src/print.ts:51-55` ("Custo mensal do cenário" e "Peso no orçamento" para todos); `src/report.ts:415` ("Custo do cenário: X por mês" para todos).
- **Problema:** a rodada 01 criou `snapshot.scenarioEffect` (`unico` / `mensal` / `economia_mensal`) e `scenarioSignedMonthly`, mas **nenhum componente do frontend os consome** (grep: só aparecem em `types.ts`, `sample.ts`, `report.ts`). Resultado: para `corte` (economia mensal) a UI chama de "Custo mensal do cenário"; para `avista` (impacto único) exibe "R$ X/mês". No modo demo isso se soma ao P0-1 ("Economia do cenário R$ 360/mês").
- **Evidência:** no passo 6 do wizard, cenário "Cortar delivery" R$ 250 → cartão "Custo mensal do cenário · R$ 250 · corte mensal". Para `avista` R$ 1.200, `metricsHtml` mostraria "Custo do cenário · R$ 1.200/mês".
- **Risco:** inversão de significado (corte = dinheiro que entra na sobra) e unidade errada (único tratado como mensal); quebra a coerência matemática que o backend agora garante.
- **Correção sugerida:** um helper único `scenarioPresentation(snapshot, mode)` em `format.ts`/`report.ts` usando `snapshot.scenarioEffect`: `unico` → "Impacto à vista (saída única): R$ X" (sem "/mês"); `economia_mensal` → "Economia do cenário: +R$ X/mês" e usar `postScenarioMonthlySurplus` no tom/caption; `mensal` → "Custo do cenário: R$ X/mês". Aplicar em `metricsHtml`, `wizard.ts` (revisão), `print.ts` e `buildSummaryText`. No passo 5, rótulo dinâmico: "Valor total" para à vista/parcelado e "Valor por mês" para todo mês/corte.

### [P1-4] Backend: `softenCopy` pode inverter o sentido e deixar termos proibidos; linter não pega flexões

- **Onde:** `server/report-contract.mjs:28-55` (`FORBIDDEN_COPY`), `:428-451` (`findForbiddenCopy`), `:453-483` (`SOFTEN`); `server/gemini.mjs:195-205` (fallback `softenCopy`).
- **Problema:** o fallback final (quando a IA reincide em termo proibido) faz substituições cegas e não revalida o resultado.
- **Evidência (reproduzida contra o módulo):**
  - `"Isso não é garantido que você consiga pagar."` → **`"Isso não é provável que você consiga pagar."`**;
  - `"O crédito está garantido?"` → **`"O crédito está provável?"`** (frase quebrada);
  - `"Uma impossibilidade real de quitar."` → continua com `imposs` após `softenCopy` (o normalizador devolve termo proibido);
  - `"A dívida pode sair de controle."` → `findForbiddenCopy` não detecta (a lista tem `"sai de controle"`, não `"sair de controle"`).
- **Risco:** o último recurso antes de mostrar texto ao usuário pode piorar a frase ou deixar passar exatamente o que o linter queria bloquear; com IA não determinística, isso volta a acontecer em produção.
- **Correção sugerida:** trocar substituições que dependem de contexto por equivalentes neutros (`não (é|está|fica) garantido` → `não é certo`; `garantid[ao]s?` → `previsto`; `impossibilidad\w*` → `dificuldade`; adicionar `sair de controle`), e depois de `softenCopy(report)` rodar `findForbiddenCopy` novamente; se sobrar termo, substituir o campo por um fallback genérico. Adicionar teste de ida-e-volta para cada termo de `FORBIDDEN_COPY` (`findForbiddenCopy(softenCopy(...))` vazio).

### [P1-5] Teclado/foco: Esc não fecha o painel quando o foco está dentro dele; foco não vai para o painel/folha nem para o novo mapa

- **Onde:** `src/radar-tree.ts:779-786` (Esc só no `keydown` do canvas), `src/workspace.ts:320-360` (`openPanel`/`closePanel`), `:705-714` (mount), `src/app.ts:34-102` (troca de rota).
- **Problema:** o `aria-label` do canvas (`workspace.ts:116`) promete "Escape para fechar o painel", mas o handler de Esc está só no canvas. Depois de clicar numa etapa ou de focar qualquer botão do painel, Esc não faz nada. No mobile, abrir a folha via "Ver detalhes" não move o foco (fica em `BODY`); ao montar o workspace o foco também fica em `body`.
- **Evidência (Playwright):** com foco em `.panel-step`, Esc → `#route-panel` continua visível; no mobile 390 px após clicar em `#stage-peek`, `document.activeElement` = `BODY`; teclado no canvas funciona bem (setas anunciam em `#radar-live`, Enter abre o painel).
- **Risco:** usuário de teclado/leitor de tela sem saída rápida do painel; desalinhamento entre o que o `aria-label` instrui e o comportamento real.
- **Correção sugerida:** listener `keydown` no `viewEl` (ou `document` enquanto o workspace estiver montado) que fecha o painel no Esc quando `panelOpen` e não há modal aberto (`!document.documentElement.classList.contains("is-modal-open")`); em `openPanel` no mobile, focar `.panel-close`; no mount, focar `#stage-title` (`tabindex="-1"`) e anunciar em `#radar-live`.

### [P1-6] Impressão/PDF usa um snapshot congelado do momento em que o mapa abriu

- **Onde:** `src/workspace.ts:265-272` (`printRoot.innerHTML = buildPrintReportHtml(map)` uma única vez no mount), `:554-556` (`print` só chama `window.print()`), `:613-636` (checkboxes do plano não atualizam `printRoot`).
- **Problema:** o relatório de impressão é gerado no mount e nunca é atualizado. Marcar/desmarcar tarefas do plano não muda o PDF.
- **Evidência (Playwright):** linha do PDF "Plano de 30 dias — 0 de 8 tarefas concluídas" antes **e depois** de marcar uma tarefa no Pro.
- **Risco:** recurso pago (exportar/imprimir) entrega informação desatualizada; o PDF contradiz a tela.
- **Correção sugerida:** gerar `printRoot.innerHTML = buildPrintReportHtml(map)` imediatamente antes de `window.print()` (e/ou a cada mudança de `planDone`), garantindo `map` atualizado em memória.

### [P1-7] Limite diário: "Volte amanhã" com reset às 21h de Brasília e `Retry-After` exibido em segundos enormes

- **Onde:** `server/handler.mjs:86-105` (dia em UTC), `:262-268`; `src/api.ts:86-94`; `src/generation.ts:235-239` (`Você pode tentar de novo em cerca de ${retryAfter} segundos.`).
- **Problema:** o teto diário zera à meia-noite UTC (= 21h em Brasília) e a mensagem diz "Volte amanhã". No frontend, o `Retry-After` do teto diário (segundos até a meia-noite UTC, podendo ser dezenas de milhares) aparece cru: um usuário às 15h leria "Você pode tentar de novo em cerca de 21600 segundos" junto de "Volte amanhã".
- **Evidência (Playwright com 429 + `Retry-After: 42`):** o cartão de erro mostra a mensagem do servidor e, abaixo, "Você pode tentar de novo em cerca de 42 segundos." — com o valor real do teto diário vira um número inviável de ler.
- **Risco:** confusão e percepção de bug no limite; limite "diário" que renova no meio da tarde.
- **Correção sugerida:** calcular o dia em `America/Sao_Paulo` (ou usar janela móvel de 24 h); no frontend, formatar `retryAfter` ("cerca de X min" / "cerca de X h") e, quando `code === "daily_limit"`, omitir o hint de segundos e mostrar só a mensagem do servidor.

### [P1-8] `store.ts`: depois de falha de escrita (cota), a leitura volta ao valor antigo do `localStorage`

- **Onde:** `src/store.ts:14-21` (`read` devolve o valor do `localStorage` sempre que existe), `:23-39` (`write` atualiza `memory` e engole a exceção de cota), `:50-64` (`isStoredMap` valida só o mínimo), `:73-75`, `:99-104`.
- **Problema:** quando `localStorage.setItem` falha (cota cheia, ~5 MB; cada mapa tem ~10–15 KB com input + relatório), `memory` fica com o valor novo mas o `localStorage` mantém o antigo; o próximo `read` prefere o `localStorage` → a gravação "desaparece" silenciosamente. Ex.: mapa recém-gerado não abre ("Esse mapa não está mais salvo"), checkbox do plano desmarca sozinho, exclusão não persiste. Além disso, `isStoredMap` não valida `report.plan`/`routes[].steps`/`snapshot` — um mapa antigo/corrompido passa e pode quebrar a renderização.
- **Risco:** perda silenciosa de progresso/histórico justamente para quem mais usa (Pro com muitos mapas); sem aviso ao usuário.
- **Correção sugerida:** manter um `Set<string>` de chaves cuja última escrita falhou e fazer `read` preferir `memory` quando a chave estiver nele; ao falhar, avisar ("Armazenamento do navegador cheio — exclua mapas antigos em Meus mapas"); aprofundar `isStoredMap` ou rodar `normalizeReport(m.report, m.input)` ao carregar e proteger o mount do workspace com try/catch.

### [P1-9] Conteúdo do exemplo: `+60 meses` sem conta visível e alternativa acima da reserva

- **Onde:** `server/demo-report.json:83-85` (`goalImpact`, `delayMonths: 60`, `alternative`), `:11-12`; espelho em `src/sample.ts`; `scripts/check-demo.mjs` só exige `delayMonths > 0`.
- **Problema:** o prompt exige que a conta do atraso apareça de forma simples em `goalImpact` ou `summary` (`prompts.mjs:36`), mas o demo só mostra "+60 meses" e "o prazo de 47 meses… deixa de ser sustentável", sem dizer para quanto vai. A alternativa sugerida — "buscar uma opção de celular com valor até R$ 800 à vista" — é maior que a reserva informada (R$ 600) e exigiria usar o limite do cartão, exatamente o que o relatório pede para evitar. O atraso de 60 meses também não é justificado (sem juros, o cenário daria ~+21 meses).
- **Risco:** o número mais chamativo do demo (e do print/landing) não tem conta que o sustente; a sugestão prática não fecha com o retrato. O exemplo é a principal peça de venda.
- **Correção sugerida:** ajustar o demo (e o `check-demo.mjs`) para: (a) mostrar a conta do atraso ou usar um valor derivado de forma explícita (ex.: "a sobra cai de R$ 170 para −R$ 190 por 10 meses; o saldo sobe e o prazo passa de ~47 para ~X meses"); (b) alternativa factível dentro dos números ("adiar 3 meses e comprar à vista com R$ 600 + R$ 200/mês" ou "opção de até R$ 600 à vista, dentro da reserva"); (c) trocar "Comprometimento moderado" como força por uma leitura que reconheça o rotativo.

---

## 5. Achados P2 (polimento, robustez, docs e SEO)

| # | Onde | Problema | Correção |
| --- | --- | --- | --- |
| P2-1 | `src/pro.ts:41-43`, `:50`; `src/landing.ts:661-664` | `aria-describedby` referencia `pro-email-help` (não existe) e `pro-consent-error` mesmo sem erro; modal aberto pela landing exibe **"Objetivo deste mapa: Quitar R$ 8 mil"** sem existir mapa | Remover IDs inexistentes do `aria-describedby` (ou criar o help); na landing, não passar `goal` ao modal ou rotular "Exemplo do mapa" |
| P2-2 | `src/landing.ts:94`, `:677-689` | Skip link da landing rola mas não move o foco (fica no link; Tab seguinte vai ao header) | `tabindex="-1"` em `#conteudo` + `.focus()` após o clique |
| P2-3 | `src/styles/workspace.css` (`.panel-quick-btn` 30 px, `.tool-btn` 36 px, `.view-toggle button` 36 px), `landing.css` (`.legend-chip` 34 px), `wizard.css` (`.chip-suggest` 36 px) | Alvos de toque abaixo de 44 px no mobile (medido: quick buttons 30 px de altura) | Elevar `min-height` para 44 px em `@media (pointer: coarse)` |
| P2-4 | `src/workspace.ts:500-509`, `:435`; `src/generation.ts:313-331` | `retryLive` troca o relatório mas mantém `planDone` por índice (checks do exemplo migram para tarefas de outro plano); `updatePlanProgress` mostra celebração mesmo sem Pro; a geração espera `healthPromise` (até 5 s) depois de a análise já ter voltado | Zerar `planDone` ao receber relatório live; condicionar celebração a `isPro`; não aguardar health antes de concluir (usar só se já resolvido) |
| P2-5 | `index.html:8-19` | SEO/OG incompletos: sem `og:image`, `twitter:card`, `canonical`, `robots`; `document.title` fixo para todas as rotas | Adicionar imagem OG 1200×630 em `public/` + tags `og:image`/`twitter:card`/`canonical`; atualizar `document.title` por rota no `app.ts` |
| P2-6 | `docs/MONETIZACAO-E-RETENCAO.md:69`, `:72`, `:77`; `README.md:162` | Doc diz "no máximo uma nova tentativa" (o código faz até 3 chamadas em validação/cópia: inicial + corretiva + cópia); sugere limite diário "em escala" que já existe; põe consentimento explícito como próximo passo (já implementado); README linka `docs/QA-FINAL.md` inexistente | Corrigir os três trechos; criar `docs/QA-FINAL.md` no QA ou remover o link; registrar no README a decisão `gemini.mjs` + `gemini-3.1-flash-lite` (briefing §5 cita `ai.mjs` + 3.5-flash) |
| P2-7 | `server/handler.mjs:219-235`; `server/gemini.mjs:97-102`, `:122`; `server/report-contract.mjs:18, 68-81`; `server/prompts.mjs:45`; `scripts/purge-leads.mjs` | `/api/health` ainda expõe `model`/`aiConfigured` e não detecta chave inválida; sem `thinkingConfig` (custo/latência a medir com chave real); `response.text()` fora do try/catch de abort (timeout na leitura do corpo pode virar `ai_invalid_report`); `sanitize` apaga trecho entre `<` e `>` (ex.: "gasto < renda > 0"); prompt pede `centerLabel` 26 mas `LIMITS.centerLabel` é 28; expurgo de leads é manual e append/dedupe não são atômicos sob concorrência (`:363-385`) | Health mínimo (`{ok, mode}`) + probe interno; `thinkingConfig`/medição de tokens; envolver `response.text()` no tratamento de abort; trocar regex de tags por `</?[a-z][^>]*>`; alinhar 26/28; documentar/agendar `npm run purge:leads` e considerar lock simples no append |
| P2-8 | `src/workspace-html.ts:408-424`, `:457-496`, `:1093-1130` | O paywall é só CSS/DOM: o conteúdo Pro fica no DOM (borrado, `pointer-events:none`, checkboxes `disabled`), legível por leitor de tela e por inspeção. Hoje é aceitável porque "Ativar demo Pro" é grátis, mas não é paywall real | Enquanto for demo, ok — registrar como limitação; quando houver cobrança real, não renderizar o corpo bloqueado (ou `aria-hidden`) e validar entitlement no servidor |
| P2-9 | `src/generation.ts:268-302`; `src/app.ts:13-22`; `src/wizard.ts:519` | `runExample` não verifica `destroyed` antes de `saveExampleMap` após o `await fetchDemoReport` (sair durante o fetch ainda salva o exemplo como ativo); âncoras internas usam `history.replaceState(null,"","#planos")` e recarregar em `/#planos` cai em `#/` perdendo a posição (testado); rótulo "Valor total" para corte/mensal já coberto em P1-3 | Checar `destroyed` antes de salvar; usar `#/#planos` ou tratar no boot; corrigir rótulo |
| P2-10 | `test/*.mjs`, `server.mjs` | Sem teste de travessia de path/headers do `server.mjs`; sem testes de frontend (parser de cenário, skip link, demo sem mistura, store com cota) | Adicionar `test/server-static.test.mjs` (path traversal, CSP, HEAD, 404 SPA) e testes de UI mínimos (Playwright) para os P0/P1 |

---

## 6. Quick wins de copy, produto, UX e monetização

1. **Colocar a conta-âncora no palco, não só no veredito.** Os campos já existem no snapshot (`goalMonthlyNeeded`, `goalMonthlyShortfall`, `goalMonthsAtCurrentPace`). Um chip logo abaixo do título do palco — *"Meta: R$ 8.000 em 12 meses · precisa R$ 667/mês · sua sobra: R$ 170"* — entrega o "uau" em 2 segundos e ancora todo o resto do mapa.
2. **Demo como peça de venda (P1-9).** Mostrar o atraso com a conta ("passa de ~47 para ~X meses") e uma alternativa que caiba na reserva. Manchete ainda mais específica que a atual: *"Sua sobra de R$ 170 não cabe na parcela de R$ 360"*.
3. **Oferta Pro honesta e desejável (P1-2).** Trocar "mapas ilimitados" por "uso justo (até N mapas/mês)" e vender o que é realmente exclusivo e recorrente: **plano completo com progresso**, **comparação antes × depois** (mapa de hoje × reavaliação de 30 dias), **exportar PDF/resumo**. Avaliar anual (ex.: R$ 149–179/ano) e um avulso "Mapa completo" (R$ 14,90–29,90) para quem não quer assinatura — o doc de monetização já prevê o avulso. Manter a âncora R$ 29,90 fora da UI (como está) ou só como "preço cheio após o piloto", nunca como desconto fictício.
4. **Segundo ímã de lead com valor imediato.** Hoje só existe "Quero o Pro / Quero minha vaga". Testar também "Receber meu mapa em PDF" e "Lembrar de reavaliar em 30 dias" com o mesmo checkbox de consentimento — aumenta conversão de e-mail e alimenta a retenção.
5. **Confiança no ponto de coleta.** Texto do campo de observações: "Não escreva CPF, senha, cartão ou telefone. Removemos esses dados antes de enviar à IA — e não guardamos suas observações nos mapas salvos" (após P1-1 isso vira verdade). Em "Meus mapas": "Seus mapas ficam só neste navegador. Em computador compartilhado, exclua-os depois de usar" + botão "Apagar todos os dados locais".
6. **Mensagem de modo demonstração mais curta e à frente.** No wizard, antes de gerar, já avisar quando o servidor está sem IA ("Neste servidor a IA ao vivo não está configurada: você verá o mapa de exemplo, sem usar seus números"). Evita a expectativa frustrada de preencher 6 passos para receber um exemplo.
7. **Formatação humana de espera (P1-7).** "Tente de novo em 2 min" em vez de "em 140 segundos"; para o limite diário, só "Você atingiu o limite de hoje. Volte amanhã." (com reset em horário de Brasília).
8. **Microcopy do wizard passo 5:** rótulo dinâmico do valor ("Valor total" × "Valor por mês") e exemplo coerente com o modo escolhido (ex.: placeholder de corte "Ex.: R$ 120 de delivery por mês").
9. **Modal aberto pela landing sem "Objetivo deste mapa" de exemplo (P2-1)** — mostrar o objetivo só quando houver mapa aberto.
10. **Título/SEO/OG:** adicionar `og:image` com a árvore + selo "mapa de exemplo", `twitter:card=summary_large_image`, `canonical`, e `document.title` específico por rota ("Seu mapa — Money Radar AI", "Raio-x — Money Radar AI") para compartilhamento e histórico.
11. **Acessibilidade como diferencial de confiança:** corrigir os skip links (P0-2), Esc no painel (P1-5) e alvos de 44 px (P2-3); o modo lista já é um bom argumento — mencionar na landing ("mapa também em lista acessível").
12. **Promessa/hero:** a promessa "Descubra o que acontece se você gastar assim" está clara e o CTA "Criar meu mapa grátis" é bom. O que ainda falta para converter é **prova de valor concreta na primeira dobra**: um número específico do exemplo ("R$ 667/mês necessários × R$ 170 disponíveis; celular de R$ 360 → −R$ 190/mês") ao lado do grafo, em vez de só "veja os caminhos".

---

## 7. Checklist final priorizado

**P0 — antes de publicar em modo demo**
- [ ] `displayInput` no frontend: em `meta.example`, métricas/cenário/resumo/impressão/Meus mapas usam `EXAMPLE_INPUT` (P0-1).
- [ ] Skip links de wizard/workspace mantêm a rota e movem foco; landing foca `#conteudo` (P0-2, P2-2).

**P1 — antes de tráfego pago / chave live**
- [ ] Redigir `notes` no cliente antes de `saveDraft`/`makeStoredMap`, limpar rascunho após sucesso, botão de apagar dados locais (P1-1).
- [ ] Alinhar oferta Pro: remover "mapas ilimitados"/"reavaliar" do que já é grátis ou criar o gate correspondente (P1-2).
- [ ] Consumir `snapshot.scenarioEffect`/`scenarioSignedMonthly` em wizard, workspace, print e resumo (P1-3).
- [ ] `softenCopy` seguro + revalidação + famílias no `FORBIDDEN_COPY` (P1-4).
- [ ] Esc no painel a partir de qualquer foco; foco no painel/folha mobile e no título do workspace (P1-5).
- [ ] `printRoot` atualizado no momento da impressão (P1-6).
- [ ] Limite diário em `America/Sao_Paulo` + `Retry-After` formatado (P1-7).
- [ ] `store.ts`: memória vence após falha de escrita; aviso de cota; validação mais forte dos mapas salvos (P1-8).
- [ ] Demo: conta do atraso explícita e alternativa dentro da reserva (P1-9); smoke test real com chave Gemini.

**P2 — próxima rodada**
- [ ] P2-1 a P2-10 (aria/pro goal, alvos 44 px, `planDone` no retry live, OG/SEO, docs, health mínimo, sanitize, testes do `server.mjs`, `runExample` × destroy, âncoras/hash, paywall real).

---

## Anexo — evidências coletadas

```text
npm test                    → 18 testes, 18 pass
node scripts/check-demo.mjs → "Mapa de exemplo aprovado: Quitar R$ 8.000 do cartão | melhor: Chega em cerca de 12 meses | equilibrado: Chega em cerca de 18 meses | arriscado: Chega em cerca de 13 meses | pior: Chega em cerca de 47 meses"
npm run build               → ok (vite 7.3.0, 32 módulos, index ~219 kB / 66 kB gzip)

Servidor 127.0.0.1:4173 (modo demo):
  GET /            → 200; CSP, X-Frame-Options DENY, Permissions-Policy, COOP, Referrer-Policy, nosniff
  GET /api/health  → {"ok":true,"aiConfigured":false,"mode":"demo","demoAvailable":true}
  POST /api/analyze text/plain → 415; Origin evil → 403; Sec-Fetch-Site cross-site → 403
  income "" / null / -5 / modo inválido → 400; corpo 40 KB → 413; 3ª análise (limite 2 no teste) → 429 Retry-After 600
  POST /api/leads sem consent → 400; ok → 201; duplicado → 200 alreadyRegistered
  leads.jsonl: {"id","email","source","interest","consent":true,"consentVersion":"2026-12-21","createdAt"} (sem goal)
  generateReport (mock): 503 → 2 chamadas; timeout → 1 chamada, código ai_timeout; handler → 504

Playwright (Chrome headless) — landing/wizard/workspace:
  console/CSP errors: 0 em todas as telas e larguras
  overflow horizontal: 320/360/390/768/1024/1280 → scrollWidth === innerWidth (landing, modal e workspace)
  skip link wizard "Pular para o formulário" + Enter → hash "#/", route landing, wizard some
  skip link workspace "Pular para o mapa" + Enter → hash "#/", route landing, workspace some
  wizard custom (Viajar para o Chile / cortar delivery R$ 250) → demo:
    pill "Quitar R$ 8 mil"; métricas "Economia do cenário R$ 360/mês"; cenário "Cortar delivery · R$ 250 corte mensal" +
    manchete "O celular novo compromete a sua meta"; mapa salvo com input do usuário × report do exemplo
  localStorage: moneyradar.v1.draft e maps[].input.notes contêm CPF/cartão digitados crus
  teclado no canvas: setas anunciam em #radar-live; Enter abre o painel; Esc com foco em .panel-step NÃO fecha o painel
  modal Meus mapas: foco preso (40 Tabs), Esc fecha e restaura foco no botão que abriu; modal Pro: consentimento obrigatório, erro de e-mail preserva consentimento, ativação do Pro demo libera 8 tarefas
  recarregar: mapa e progresso persistem; Pro demo persiste
  #print-root: "Plano de 30 dias — 0 de 8 tarefas concluídas" antes e depois de marcar tarefa
  reload em /#planos → redireciona para #/ (perde a âncora)
  API simulada: 429 → cartão de erro com mensagem + Retry-After + foco em "Tentar novamente"; 504 → cartão de erro;
    rede abortada → fallback demo com banner "Não conseguimos falar com o radar agora"; "Abrir mapa de exemplo" funciona
  prefers-reduced-motion: landing revela todo o conteúdo sem animação; canvas estático
  contraste (tokens): ink/papel 14,5; ink-soft/papel 6,4; ink-mute/porcelana 5,4; teal-ink/papel 7,2; branco/teal-800 6,3;
    ink-soft/paper-3 5,5; piores casos de texto pequeno em fundo sólido de rota não foram encontrados (cores de rota usam -ink em fundos -soft ≥ 6,0)

Backend — experimentos de copy:
  "Isso não é garantido que você consiga pagar." → softenCopy → "Isso não é provável que você consiga pagar."
  "O crédito está garantido?" → softenCopy → "O crédito está provável?"
  "Uma impossibilidade real de quitar." → continua com "imposs" após softenCopy
  "A dívida pode sair de controle." → findForbiddenCopy não detecta
```

**Arquivos de frontend lidos integralmente:** `index.html`, `src/main.ts`, `app.ts`, `context.ts`, `types.ts`, `api.ts`, `store.ts`, `format.ts`, `ui.ts`, `icons.ts`, `sample.ts`, `report.ts`, `generation.ts`, `wizard.ts`, `landing.ts`, `workspace-html.ts`, `workspace.ts`, `radar-tree.ts`, `pro.ts`, `maps-modal.ts`, `print.ts`, `public/favicon.svg`, `public/manifest.webmanifest`, `src/styles/tokens.css`, `print.css` + inspeção dirigida de `base.css`, `landing.css`, `wizard.css`, `workspace.css`. **Backend relido integralmente** (arquivos citados na Revisão 01 + `scripts/check-demo.mjs`, `scripts/purge-leads.mjs`). `qa/**` não foi executado nem alterado.
