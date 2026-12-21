# Plano de QA — Money Radar AI

> Documento de trabalho da agente QA. Data da rodada inicial: 21/12/2026.
> Fontes de verdade: `docs/BRIEFING-MONEY-RADAR.md`, `docs/MONETIZACAO-E-RETENCAO.md`, contrato em `server/report-contract.mjs` e `test/`.
> Escopo desta pasta: `qa/**` (plano, suíte e relatórios) e `qa-artifacts/**` (capturas e logs temporários, ignorados pelo git). A QA não altera `src/`, `index.html`, `public/`, `server/`, `package.json` nem `docs/`, e não faz commit/push.

## 1. Objetivo

Verificar, com evidência reproduzível, se o Money Radar AI entrega de ponta a ponta o fluxo prometido — landing → raio-x → geração (live demo) → mapa navegável → plano persistente → Meus mapas → Pro/lead — com identidade própria, tema claro, responsividade real (320 a 1440 px), acessibilidade por teclado, `prefers-reduced-motion`, console limpo, privacidade e segurança contra XSS.

A suíte E2E gera relatório objetivo **PASS/FAIL por critério** em `qa/RELATORIO-E2E.json` e `qa/RELATORIO-E2E.md`. Quando o app ainda não está integrado, os critérios dependentes são registrados como `FAIL` com `"blocked": true` e o relatório declara `app_state: "incompleto"` — isso é estado provisório de integração, não defeito final do produto.

## 2. Ambiente e ferramentas

| Item | Valor |
| --- | --- |
| Projeto | `C:/Users/User/OpenBot/Agents/agent-293cb059-2f6b-4bee-bed5-16807e814d08/work/money-radar-ai` |
| Sistema | Windows, PowerShell |
| Python | 3.12.10 + Playwright (sync API) + Pillow 13.0.0 |
| Navegador E2E | Chrome `C:/Program Files/Google/Chrome/Application/chrome.exe` (headless por padrão) |
| Node | v26.15.0 / npm 11.21.3 |
| URL padrão | `http://127.0.0.1:8000` (ou `BASE_URL`) |
| Servidor | Reaproveita servidor já ativo em `BASE_URL/api/health`; se ausente, sobe `npm run dev` (Vite, porta 8000) e encerra a árvore de processos ao final |
| Backend em teste | Sem `GEMINI_API_KEY` → `mode: "demo"`; com chave → `mode: "live"` (a suíte se adapta ao `/api/health`) |

### Como executar

```powershell
# suíte completa (reaproveita ou sobe o servidor em 127.0.0.1:8000)
python qa/e2e_money_radar.py

# contra outra URL já servida (não sobe servidor)
python qa/e2e_money_radar.py --base-url http://127.0.0.1:8000 --no-server

# depuração
python qa/e2e_money_radar.py --headed --skip-static
```

Opções suportadas: `--base-url URL`, `--no-server`, `--headed`, `--skip-static`. A variável de ambiente `BASE_URL` também é aceita. Código de saída: `0` tudo PASS; `1` há FAIL confirmado; `2` só FAIL bloqueado (app incompleto ou cobertura pendente).

Artefatos:
- `qa-artifacts/screenshots/*.png` — prints por etapa/largura, inclusive prints de falha.
- `qa-artifacts/logs/server.log` e `npm-*.log` — log do servidor iniciado pela suíte e saídas de `npm test`/`typecheck`/`build`.
- `qa-artifacts/relatorios/` — cópia datada de cada relatório.
- `qa/RELATORIO-E2E.json` e `qa/RELATORIO-E2E.md` — último relatório (sobrescrito a cada rodada).

## 3. Severidade e status

| Severidade | Significado | Exemplo |
| --- | --- | --- |
| **P0** | Bloqueador: impede o fluxo principal, quebra segurança/privacidade ou gera erro em produção | wizard não gera mapa, console com exceção, XSS executando, overflow no celular |
| **P1** | Alta: requisito explícito do briefing com impacto direto em uso, confiança ou acessibilidade | objetivo some ao rolar, modo lista ausente, contraste insuficiente, lead não persiste |
| **P2** | Média: requisito explícito com impacto menor ou acabamento | zoom sem botões, README incompleto, alvo de toque < 44 px |
| **P3** | Baixa: polimento visual/texto | espaçamento, microcopy |

Status no relatório: `PASS` ou `FAIL`. Em rodada preliminar com frontend ausente/antigo, `FAIL` + `blocked: true` indica que o critério não pôde ser exercitado (pré-requisito não cumprido). Defeito confirmado tem `blocked: false`, passos, print e prioridade.

## 4. Matriz de critérios de aceite

Legenda de verificação: **E2E** = automatizado em `qa/e2e_money_radar.py`; **EST** = estático/comando; **MAN** = revisão manual apoiada por prints da suíte.

### 4.1 Qualidade técnica e entregáveis

| ID | Critério objetivo | Sev. | Verificação | Evidência esperada |
| --- | --- | --- | --- | --- |
| T-01 | `npm test` passa (contrato do relatório, snapshot, demo, normalização, API/leads), 0 falhas | P0 | EST | saída resumida no relatório |
| T-02 | `npm run typecheck` passa sem erros | P0 | EST | exit code 0 |
| T-03 | `npm run build` passa e gera `dist/` com HTML/JS/CSS locais | P0 | EST | exit code 0 e arquivos |
| T-04 | Console limpo na sessão principal, nas larguras e em `prefers-reduced-motion`: zero `pageerror`, zero `console.error`, zero requisição falha inesperada (o 400 proposital do e-mail inválido é esperado e marcado) | P0 | E2E | lista de eventos (vazia) |
| T-05 | `README.md` completo em pt-BR: arquitetura, como rodar, variáveis de ambiente, privacidade, limites e licença; sem menção a Nexora | P2 | EST | checklist de seções |
| T-06 | Prints finais em `docs/screenshots/`: pelo menos 5 PNGs válidos (landing, mapa desktop, mapa mobile, painel de rota, plano/Pro), sem nomes `nexora-*` | P2 | EST | lista de arquivos |

### 4.2 Landing

| ID | Critério objetivo | Sev. | Verificação | Evidência esperada |
| --- | --- | --- | --- | --- |
| L-01 | Landing carrega sem loader preso; marca “Money Radar AI” no topo; hero editorial com promessa (h1), CTA principal “Criar meu mapa grátis” e CTA secundário “Ver mapa de exemplo” visíveis e clicáveis | P0 | E2E | print `01-landing-1440.png` |
| L-02 | Seções de valor presentes e legíveis: prévia interativa do grafo, “Como funciona em 3 passos”, “O que a IA vê” com exemplo de insight, comparação melhor x pior caminho, privacidade, planos, FAQ e footer | P1 | E2E + MAN | texto detectado + print |
| L-03 | Oferta honesta: Grátis x Pro, preço sugerido “R$ 19,90/mês”, aviso explícito de que não há cobrança real nesta versão; CTA de plano abre captura de interesse/lista | P1 | E2E | texto + print/modal |
| L-04 | Prévia do grafo na landing renderiza (canvas/SVG com pixels não vazios) e expõe interação (nós/controles/legenda clicáveis), sem erros | P1 | E2E + MAN | print + estatística de pixels |
| L-05 | Identidade visual: tema claro/quente (luminância média do screenshot > 150; fundo não escuro), tipografia local Fraunces + Manrope carregada (JetBrains Mono no app), símbolo próprio no cabeçalho, favicon próprio, `theme-color` claro e barra de rolagem estilizada | P1 | E2E + MAN | print + fontes + CSS scrollbar |
| L-06 | Metadados: `title` contém “Money Radar” e tem ≤ 60 caracteres; `meta description` entre 50 e 160 caracteres com a proposta; `lang="pt-BR"` | P2 | E2E | valores coletados |
| L-07 | Recursos locais: zero requisições a hosts externos (sem CDNs, fontes, trackers); peso transferido da landing ≤ 2,5 MB | P2 | E2E | hosts + bytes |

### 4.3 Raio-x (wizard) e geração

| ID | Critério objetivo | Sev. | Verificação | Evidência esperada |
| --- | --- | --- | --- | --- |
| W-01 | CTA principal abre o wizard no passo 1; existem 6 passos com indicador de progresso; “Voltar” funciona; “Usar exemplo completo” está disponível | P0 | E2E | print do wizard |
| W-02 | Preenchimento manual completo dos 6 passos funciona: objetivo + valor + prazo; renda + reserva; custos fixos + gastos variáveis; dívidas; teste do gasto (título, valor, forma parcelada, parcelas, notas); avanço até a revisão. Campos monetários aceitam máscara BRL sem corromper valores | P0 | E2E | valores lidos de volta |
| W-03 | Revisão (passo 6): resumo em cartões com objetivo/valores, opção de editar respostas, aviso de privacidade e botão “Gerar meu mapa com IA” | P1 | E2E + MAN | print `03-wizard-revisao.png` |
| W-04 | Geração: tela de carregamento com etapas (“Lendo seus números…”, “Investigando causas prováveis…”, “Cultivando caminhos…”, “Destacando o melhor e o pior caminho…”); em modo demo, aviso claro de demonstração; mapa abre em ≤ 45 s e relatório fica salvo no armazenamento local | P0 | E2E | log de textos observados + print |
| W-05 | Falha/timeout da API: ao simular `POST /api/analyze` com 502, a tela de carregamento termina, aparece mensagem de erro e opção “Tentar novamente”; ao repetir com a API normal, o mapa abre | P1 | E2E (rota interceptada) | print do erro + retry |

### 4.4 Mapa (workspace)

| ID | Critério objetivo | Sev. | Verificação | Evidência esperada |
| --- | --- | --- | --- | --- |
| M-01 | Cabeçalho do mapa: marca, pílula “Objetivo: …” com o objetivo do usuário, botões “Meus mapas” e “Novo teste”, selo/indicador Pro (ou “Pro ativo” quando ativado) | P0 | E2E | print `04-mapa-1440.png` |
| M-02 | Palco do grafo: canvas do grafo existe, está visível, renderiza pixels não vazios (desvio de luminância e cores distintas acima do limiar), em tema claro; no desktop ocupa a maior parte da largura e ao menos 40% da altura da viewport | P0 | E2E + MAN | print do canvas + métricas |
| M-03 | Cabeçalho fixo: após rolar até o fim e voltar, o cabeçalho e a pílula do objetivo continuam visíveis no topo (sticky/fixed) | P1 | E2E | retângulo do header antes/depois |
| M-04 | Clicar em uma rota/etapa abre painel (lateral no desktop, bottom sheet no mobile) com: título, qualidade, pontuação, resumo, resultado, etapas, riscos e ações | P0 | E2E + MAN | print `05-painel-rota-1440.png` |
| M-05 | No painel, alternar entre “Melhor caminho” e “Pior caminho” troca o conteúdo (título/pontuação/resultado) e permite comparar | P0 | E2E | textos antes/depois |
| M-06 | Modo lista acessível: alterna grafo/lista, exibe as 4 rotas (melhor, equilibrado, arriscado, pior) com suas 3 etapas cada (12 etapas), seleciona rota via teclado (Enter/Espaço) e volta ao grafo | P0 | E2E + MAN | print `06-modo-lista-1440.png` |
| M-07 | Seções abaixo do palco, sem esconder o grafo: “O que a IA viu em você” (insights), “Causas prováveis” (hipóteses, com evidência/confiança, não diagnóstico), “E se você gastar assim?” (veredito, impacto, risco, atraso, alternativa), “Melhor caminho x pior caminho”, “Seu plano de 30 dias”, pergunta de acompanhamento, seção Pro e aviso de educação financeira | P1 | E2E + MAN | presença e conteúdo do demo report |
| M-08 | Controles de zoom: botões +/−/enquadrar existem, são acessíveis e alteram a visualização sem erro; duplo clique enquadra; roda/pinça ou botões operáveis | P1 | E2E + MAN | diferença de pixels antes/depois |
| M-09 | Exportar/compartilhar: botão de PDF/impressão existe e aciona `window.print()`; “Copiar resumo” copia texto com o objetivo, sem dados financeiros sensíveis no link/URL | P2 | E2E | flags `__printed`/`__copied` |
| M-10 | “Reavaliar meu mapa” abre o wizard com os dados anteriores preenchidos; “Novo teste” disponível no cabeçalho | P2 | E2E | valor do campo de objetivo |

### 4.5 Persistência e retenção

| ID | Critério objetivo | Sev. | Verificação | Evidência esperada |
| --- | --- | --- | --- | --- |
| P-01 | “Seu plano de 30 dias”: 6 a 8 tarefas por semana com checkboxes acessíveis; marcar tarefas atualiza o progresso e persiste após recarregar a página | P0 | E2E | print `07-plano-1440.png` + estados antes/depois |
| P-02 | Restauração automática: ao recarregar, o último mapa salvo abre sem exigir clique | P1 | E2E | estado após reload |
| P-03 | Conclusão do plano: ao marcar todas as tarefas, o progresso chega a 100% e há comemoração discreta (sem bloquear a tela); estado persiste | P2 | E2E + MAN | texto/progresso final |
| P-04 | “Meus mapas”: abre modal/lista com objetivo, data e cenário do mapa salvo, ação de abrir e ação de excluir | P0 | E2E | print `08-meus-mapas-1440.png` |
| P-05 | Excluir mapa em “Meus mapas” remove o item do histórico local e atualiza a lista (testado em contexto isolado) | P2 | E2E | contagem antes/depois |

### 4.6 Paywall, Pro demonstrativo e leads

| ID | Critério objetivo | Sev. | Verificação | Evidência esperada |
| --- | --- | --- | --- | --- |
| PRO-01 | Paywall suave: seção de planos no mapa mostra Grátis x Pro e diferenças (mapas ilimitados, comparação, plano completo, exportar, reavaliar); bloqueio visual elegante não esconde grafo/diagnóstico; botão “Desbloquear tudo”/“Quero o Pro” abre o modal | P1 | E2E + MAN | print da seção + modal |
| PRO-02 | Modal Pro: benefícios e preço (R$ 19,90/mês), aviso explícito de que não há cobrança real, campo de e-mail rotulado e com privacidade; e-mail inválido mostra validação gentil sem enviar/confirmar | P1 | E2E | print `09-modal-pro-1440.png` |
| PRO-03 | Captura de lead: e-mail válido envia `POST /api/leads` e recebe 201; UI confirma; payload contém apenas `email`, `goal`, `source` (nenhum dado financeiro); em servidor local `data/leads.jsonl` grava só `id, email, goal, source, createdAt` | P0 | E2E | request/response + linha do arquivo |
| PRO-04 | “Ativar modo Pro de demonstração” local funciona sem cobrança, deixa claro que é demonstração, desbloqueia recursos (plano/exportação) e persiste após reload | P1 | E2E | print `10-pro-ativo-1440.png` |

### 4.7 Responsividade (larguras reais)

Para cada largura: carregar landing (novo contexto, sem dados) e mapa restaurado (com dados salvos); rolar até o fim; medir `documentElement.scrollWidth - innerWidth`, `body.scrollWidth - innerWidth` e elementos visíveis ultrapassando a viewport sem ancestral com `overflow` de recorte. Em 320 e 390, abrir também o painel de rota e medir o bottom sheet dentro da viewport. Capturas em `qa-artifacts/screenshots/landing-{w}.png` e `mapa-{w}.png`.

| ID | Largura | Critério objetivo | Sev. |
| --- | --- | --- | --- |
| R-320 | 320 px | Landing e mapa sem overflow horizontal (≤ 1 px); cabeçalho/objetivo/CTAs visíveis; painel (bottom sheet) cabe na tela; conteúdo não cortado | P0 |
| R-360 | 360 px | Idem 320 | P1 |
| R-390 | 390 px | Idem 320; capturas mobile obrigatórias (`mapa-390.png`, `landing-390.png`) | P0 |
| R-768 | 768 px | Landing e mapa sem overflow; layout tablet íntegro | P1 |
| R-1024 | 1024 px | Idem; painel lateral não ultrapassa viewport | P1 |
| R-1280 | 1280 px | Idem | P2 |
| R-1440 | 1440 px | Idem; palco do grafo dominante | P1 |

### 4.8 Acessibilidade, teclado e movimento

| ID | Critério objetivo | Sev. | Verificação | Evidência esperada |
| --- | --- | --- | --- | --- |
| A-01 | Estrutura semântica: `html[lang]` pt-BR, exatamente 1 `h1` visível na landing, landmarks (`header`/`main`/`footer`/`nav` quando aplicável), imagens com `alt`, botões/links com nome acessível não vazio | P1 | E2E | auditoria DOM |
| A-02 | Formulários rotulados: todo input/select/textarea visível no wizard e no modal Pro tem label associado ou `aria-label`/`aria-labelledby`; mensagens de erro são anunciáveis (`role=alert`/`aria-live`) | P1 | E2E | lista de campos sem nome |
| A-03 | Foco visível: percorrendo a landing com Tab, cada elemento focado (mínimo 8) tem indicador distinto (`outline` ou `box-shadow` visível, não “none”) | P0 | E2E | estilos de foco coletados |
| A-04 | Operação por teclado: Tab + Enter abrem o wizard; no modo lista, Enter/Espaço abre o painel da rota; Esc fecha modal e devolve o foco ao gatilho | P1 | E2E | elementos focados |
| A-05 | Contraste AA: heurística de contraste para textos/botões com fundo sólido resolvível — ≥ 4,5:1 (normal) e ≥ 3:1 (texto grande); itens sobre gradiente/imagem são listados para revisão visual no print | P1 | E2E + MAN | piores ratios |
| A-06 | `prefers-reduced-motion: reduce`: nenhuma animação CSS/Web Animations em execução com duração > 100 ms; landing e mapa permanecem legíveis (h1 visível, canvas renderizado) e operáveis; sem erros | P1 | E2E | animações restantes + prints |
| A-07 | Alvos de toque no mobile 390: CTAs primários e botões do cabeçalho com altura ≥ 44 px; botões somente ícone ≥ 40×40 px (demais casos listados como observação) | P2 | E2E | medidas |

### 4.9 Conteúdo, identidade, segurança e privacidade

| ID | Critério objetivo | Sev. | Verificação | Evidência esperada |
| --- | --- | --- | --- | --- |
| S-01 | Identidade limpa: nenhuma ocorrência visível de “Nexora”, “planner”/rotas determinísticas antigas, “openllm”, “vehicle-app” em texto, título, meta tags, favicon, manifest ou HTML servido; `package.json` com `"name": "money-radar-ai"` | P0 | E2E + EST | termos encontrados (vazio) |
| S-02 | Copy honesta: sem depoimentos, prova social fabricada, contadores de usuários, urgência falsa (“últimas vagas”, “só hoje”), promessa de retorno/rentabilidade, “fique rico”, emojis de foguete (🚀) ou estética dark neon; pt-BR acolhedor | P1 | E2E + MAN | padrões encontrados |
| S-03 | Aviso educativo: disclaimer de educação financeira (não é recomendação de investimento) no footer e no mapa; causas prováveis apresentadas como hipóteses, não diagnósticos | P1 | E2E | trechos localizados |
| S-04 | Privacidade na coleta: nenhum campo pede CPF, senha bancária ou número de cartão; não há formulário de checkout/cobrança real; aviso de privacidade no wizard/revisão e nos planos; nenhum “dados do cartão” | P1 | E2E + MAN | campos auditados |
| S-05 | Dados fora da URL e rede restrita: URL/hash não contém objetivo/valores/notas; todas as requisições são da mesma origem; nenhum POST para host externo ou endpoint além de `/api/analyze` e `/api/leads` | P1 | E2E | hosts e URLs |
| S-06 | XSS refletido: preencher objetivo e notas com `<img src=x onerror="window.__xss=1">` e `<script>window.__xss=2</script>` não executa script nem cria `img[src="x"]` no wizard/revisão | P0 | E2E | `window.__xss` + DOM |
| S-07 | XSS armazenado: adulterar o relatório em `localStorage` com payload HTML/script e recarregar não executa (`window.__xss` indefinido), não cria elemento injetado e o texto aparece escapado | P0 | E2E | `window.__xss` + DOM |

Total: **58 critérios** objetivos (6 técnicos, 7 de landing, 5 de wizard/geração, 10 de mapa, 5 de persistência, 4 de Pro/leads, 7 responsivos, 7 de acessibilidade, 7 de conteúdo/segurança).

## 5. Dados de teste

- **Persona manual (contrato `UserInput`):** objetivo “Quitar R$ 8.000 do cartão” (8.000, 12 meses); renda R$ 4.200; reserva R$ 600; custos fixos R$ 2.100; gastos variáveis R$ 1.450; dívidas/parcelas R$ 480; cenário “Parcelar um celular novo de R$ 3.600 em 10x”, valor 3.600, forma `parcelado`, 10 parcelas; notas “Meu salário cai todo dia 5 e eu costumo usar o limite do cartão quando aperta no fim do mês.” — espelha `server/demo-report.json` (`demoInput`), então o modo demo devolve exatamente esse relatório.
- **Lead de teste:** `qa+e2e+<timestamp>@exemplo.com` (nenhum dado financeiro). E-mail inválido: `email-invalido`.
- **XSS:** payloads acima em objetivo/notas e no relatório salvo localmente.
- **Modo live:** se `/api/health` indicar `aiConfigured: true`, os critérios de demo (títulos fixos do `demo-report.json`, aviso de demonstração) são relaxados para os equivalentes genéricos (qualidades das rotas, objetivo digitado); o teste ao vivo com chave real é registrado como observação separada.

## 6. Critérios de entrada, saída e bloqueio

**Entrada:** backend disponível (`/api/health` ok) e frontend servido em `BASE_URL`.

**Saída (aprovação):** todos os P0 e P1 em PASS; P2 sem regressão relevante ou com risco aceito e registrado; nenhum critério `blocked: true`; relatório JSON/MD gerado com prints.

**Bloqueio de rodada:** se o índice servido ainda for o antigo (`/src/vehicle-app.ts`/loader Nexora) ou a landing não montar, a suíte registra o estado como `incompleto`, marca os critérios dependentes como `FAIL (blocked)` e ainda assim grava prints e relatório. A suíte deve ficar pronta para reexecução imediata após a integração do Dev, sem editar a suíte (salvo ajuste de seletor quando o nome acessível real divergir do texto do briefing — nesse caso, o desvio de rótulo também é reportado).

## 7. Riscos e limitações conhecidas

- **Seletores por papel/texto:** o frontend é construído em paralelo; a suíte prioriza roles acessíveis e texto em pt-BR, com fallbacks. Se o app usar rótulos diferentes dos previstos no briefing, o teste aponta o texto encontrado para calibrarmos a suíte ou reportarmos o desvio de copy.
- **Canvas/WebGL:** a verificação de pixels é feita por screenshot do elemento com Pillow (independe de `toDataURL`/preserveDrawingBuffer); animações de entrada precisam terminar antes da captura.
- **Contraste heurístico:** fundos com gradiente/imagem não são resolvidos automaticamente e entram como revisão manual.
- **Clipboard/print:** `navigator.clipboard.writeText` e `window.print` são instrumentados por script de init para registrar a chamada sem abrir diálogo nativo; isso valida a intenção do código, não o diálogo do sistema operacional.
- **Modo demo:** sem chave Gemini, o mapa exibe o `demo-report.json`; o teste do fluxo live real depende de chave e é feito à parte quando disponível.
- **Dados de lead:** a execução grava um lead de QA em `data/leads.jsonl` (ignorado pelo git) quando usa o endpoint real em modo demo.

## 8. Registro de execuções

| Rodada | Quando | Estado do app | Resultado | Relatório |
| --- | --- | --- | --- | --- |
| 0 — inspeção estática | 21/12/2026 ~08:40 | Frontend em construção pelo Dev (`index.html` ainda antigo, com loader Nexora e `/src/vehicle-app.ts`; `src/` com módulos parciais) | `npm test`: 8/8 PASS; `npm run typecheck`: exit 0 (módulos parciais); `npm run build`: **FAIL** (`Failed to resolve /src/vehicle-app.ts from index.html`) | saída registrada nesta seção (sem relatório E2E) |
| 1 — E2E | 21/12/2026 | _não executada por orientação do orquestrador (aguardando integração do frontend)_ | _pendente_ | — |

### Estado da automação nesta rodada (interrompida a pedido do orquestrador)

- **Sintaxe:** `python -m py_compile qa/e2e_money_radar.py` → OK; aceita `--base-url`, `BASE_URL`, `--no-server`, `--headed`, `--skip-static`; gera relatórios JSON/MD e prints.
- **Coberto pela suíte já implementada:** T-01/T-02/T-03/T-05/T-06 (estáticos), T-04 e A-01/A-02/A-03/A-05 e S-01 (agregados das auditorias), L-01..L-07, W-01..W-04, M-01..M-09 (M-09 após ativação Pro), PRO-01..PRO-04, P-01..P-03.
- **Critérios do plano com cobertura automatizada pendente de implementação na suíte (serão adicionados no follow-up):** W-05 (erro/retry da API), M-10 (Reavaliar prefilled), P-04/P-05 (Meus mapas e excluir), R-320/360/390/768/1024/1280/1440 (larguras e prints responsivos), A-04 (teclado no modal), A-06 (`prefers-reduced-motion`), A-07 (alvos de toque), S-02..S-07 (copy honesta, disclaimer, privacidade na coleta, URL/rede, XSS refletido e armazenado). Até lá, a suíte os marca como `FAIL (bloqueado)` com motivo explícito, sem fingir cobertura.
- **Ajuste esperado no follow-up:** calibrar seletores por papel/texto contra o DOM real do Dev (IDs conhecidos: `#pro-email`, `[data-pro-submit]`, `[data-pro-action=activate]`, `.modal`, chaves `moneyradar.v1.maps/active/pro` em `src/store.ts`).

