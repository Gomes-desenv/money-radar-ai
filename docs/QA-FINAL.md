# QA final — Money Radar AI

**Data:** 21/12/2026 · **Build validado:** `npm run build` (Vite 7.3.0, TypeScript estrito) · **Modo do teste E2E:** demonstração (sem chave de IA), com o mapa de exemplo gerado pela IA.

## Resultado

| Suíte | Resultado | Evidência |
| --- | --- | --- |
| Testes de contrato, API, leads, privacidade, limites e cliente Gemini | **18/18 PASS** | `npm test` (`test/report-contract.test.mjs`, `test/api.test.mjs`) |
| Integridade do mapa de exemplo | **Aprovado** | `npm run check:demo` (`scripts/check-demo.mjs`) |
| Tipagem estrita | **Passou** | `npm run typecheck` |
| Build de produção | **Passou** | `npm run build` (JS ~223 kB / 67 kB gzip; CSS ~138,7 kB / 29,6 kB gzip) |
| Jornadas E2E, responsivo, acessibilidade, segurança e copy | **58/58 PASS**, 0 falhas, 0 bloqueados | `qa/RELATORIO-E2E.md` e `qa/RELATORIO-E2E.json` (execução de 21/12/2026, ~208 s, Playwright Python + Chrome headless) |
| Chamada real ao Gemini | **Passou** | smoke manual com `gemini-3.1-flash-lite` em ~6 a 14 s: exemplo e cenários alternativos gerados com 4 rotas, 4 insights, 3 causas e 8 tarefas; respostas fora do contrato ou com termos alarmistas foram refeitas/suavizadas |

## O que a suíte E2E cobre (58 critérios)

- **Técnico (6):** `npm test`, `typecheck`, `build`, console limpo (sem `console.error` ou `pageerror`), README sem resquícios da marca antiga, prints finais em `docs/screenshots/`.
- **Landing (7):** marca e CTAs, seções de valor e FAQ, planos Grátis x Pro com aviso de que não há cobrança real, prévia do grafo com pixels não vazios e interação, identidade visual (tema claro, fontes locais, favicon, scrollbar estilizada), metadados, recursos todos da mesma origem.
- **Raio-x e geração (5):** abertura por teclado, preenchimento manual dos 6 passos com máscara BRL e edição, revisão em cartões com privacidade, carregamento com etapas e abertura do mapa em ~3 s no modo demo, tratamento de erro simulado da API com mensagem visível e recuperação ao tentar de novo.
- **Mapa (10):** cabeçalho fixo com objetivo sempre visível, canvas 846×534 no desktop com pixels não vazios, painel de rota/etapa, alternância melhor ↔ pior caminho, modo lista acessível com 4 rotas e 12 etapas, seções obrigatórias preenchidas, zoom e enquadramento, exportar/copiar, reavaliar com dados preenchidos.
- **Persistência (5):** 8 tarefas com checkboxes (2 liberadas no Grátis, 8 no Pro demonstrativo), progresso persistindo após recarregar, restauração automática do último mapa, conclusão 100% com comemoração discreta, Meus mapas com abrir e excluir.
- **Pro e leads (4):** paywall suave mantendo o grafo livre, modal com preço previsto, aviso de demonstração, consentimento obrigatório e validação de e-mail, `POST /api/leads` retornando 201 e gravando somente `email, source, interest, consent, consentVersion, createdAt`, ativação do modo Pro demonstrativo local persistente.
- **Responsivo (7):** larguras 320, 360, 390, 768, 1024, 1280 e 1440 px sem overflow horizontal, com objetivo visível no topo e painel mobile dentro da viewport.
- **Acessibilidade (7):** estrutura semântica, formulários rotulados e erros anunciáveis, foco visível ao tabular, teclado no modo lista/modais com Esc e retorno de foco, contraste AA, `prefers-reduced-motion`, alvos de toque confortáveis no celular.
- **Segurança e copy (7):** identidade limpa sem termos antigos no DOM/título/meta/recursos, copy honesta sem prova fabricada, aviso de educação financeira, privacidade na coleta, dados fora da URL/rede só mesma origem, XSS refletido neutralizado no wizard, XSS armazenado neutralizado com `localStorage` adulterado.

## Correções realizadas durante a validação

1. **Console/grafo:** raios negativos em `arc` durante a animação foram eliminados com clamp (`safeR` mínimo 0,01) e os rótulos das 4 rotas passaram a ser enquadrados com folga dentro do canvas (1440, 768, 390, 320).
2. **Modo demo honesto:** quando o mapa é o exemplo (inclusive fallback), todas as telas usam a história do exemplo (`displayInput`) e nunca misturam o cenário digitado pela pessoa com o relatório de exemplo; o aviso não duplica texto e o botão de IA ao vivo só aparece quando o servidor tem chave configurada.
3. **Wizard no celular:** cabeçalho compacto em 320/390 px sem estouro de largura; banner do workspace com quebra de linha; modal Pro com topo e botão fechar sempre visíveis.
4. **Privacidade:** observações têm CPF, cartão, telefone e e-mail redigidos antes de ir para a IA, antes de salvar rascunho/mapas no `localStorage` e ao carregar rascunhos antigos; textos do wizard, revisão, geração, modal Pro e landing explicam o processamento pelo Google Gemini e que nada fica armazenado no servidor; leads exigem consentimento explícito não pré-marcado, são deduplicados e têm retenção documentada.
5. **Backend:** validação estrita de tipos e faixas, exigência de `Content-Type: application/json` e mesma origem em POSTs, limites por IP/janela e diários (estes só no modo ao vivo, com virada à meia-noite de Brasília), concorrência máxima, timeout total com `ai_timeout → 504`, retry classificado (validação/cópia e uma segunda tentativa em 429/5xx), chave no cabeçalho `x-goog-api-key`, âncoras matemáticas do objetivo no prompt, `parseNumber` robusto, linter de termos alarmistas com suavização testada, `disclaimer` fixo do servidor e CSP compatível com o build.
6. **Oferta e semântica:** Pro descrito como “até 10 mapas por mês (uso justo)” em vez de “ilimitado”; reavaliação com os mesmos dados é grátis; cenário à vista, parcelado/mensal e corte têm rótulos, unidade e tom próprios na leitura rápida, resumo, revisão e impressão; impressão é regenerada com o progresso atual do plano.
7. **Acessibilidade e robustez:** skip links da landing, wizard e workspace mantêm a rota e movem o foco; Esc fecha o painel com foco dentro dele; foco vai para o painel ao abrir; falha de cota no `localStorage` mantém os dados em memória e avisa o usuário; `softenCopy` não inverte mais o sentido de “não é garantido” e passa no linter em teste de ida e volta.
8. **Exemplo:** atraso do cenário explicado como cerca de 24 meses (antes 60 sem conta), alternativa factível dentro da reserva (celular de até R$ 600 à vista) e textos sem alarmismo.

## Limites conhecidos e observações

- O E2E roda em **modo demonstração**. O caminho ao vivo foi validado por testes com resposta simulada e por smoke manual real via API e navegador; o primeiro relatório real deve ser lido por uma pessoa antes de divulgar com chave em produção.
- O paywall do Pro é **demonstrativo**: o conteúdo bloqueado fica no DOM (desfocado e inacessível por toque). Quando houver cobrança real, o servidor deverá validar o direito de acesso e o conteúdo bloqueado não deve ser renderizado.
- Os prints e relatórios completos da suíte ficam em `qa-artifacts/` (ignorado pelo git); os relatórios finais versionados são `qa/RELATORIO-E2E.md` e `qa/RELATORIO-E2E.json`.
- O expurgo de leads é manual (`npm run purge:leads`, padrão de 12 meses) e deve ser agendado no ambiente de produção.
- Tooltips e rótulos do canvas são desenhados em Canvas 2D; o **modo lista** oferece a mesma informação de forma semântica e navegável por teclado/leitor de tela.

## Como reproduzir

```powershell
npm test
node scripts/check-demo.mjs
npm run typecheck
npm run build
python qa/e2e_money_radar.py
```

Em máquinas sem GPU ou mais lentas, a suíte E2E leva cerca de 3 a 4 minutos. Para rodar contra um servidor já ativo: `python qa/e2e_money_radar.py --base-url http://127.0.0.1:8000 --no-server --skip-static`.
