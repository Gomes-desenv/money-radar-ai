<h1 align="center">Money Radar AI</h1>

<p align="center">
  <strong>Descubra o que acontece se você gastar assim.</strong><br />
  Um guia financeiro com IA que mostra por que seu dinheiro não sobra, o que ela percebe nos seus números e quais caminhos levam você ao seu objetivo.
</p>

<p align="center">
  <img src="https://img.shields.io/badge/vers%C3%A3o-1.0.0-0E9F7A?style=flat-square" alt="Versão 1.0.0" />
  <img src="https://img.shields.io/badge/TypeScript-5.9-3178C6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript 5.9" />
  <img src="https://img.shields.io/badge/Vite-7.3-646CFF?style=flat-square&logo=vite&logoColor=white" alt="Vite 7.3" />
  <img src="https://img.shields.io/badge/IA-Gemini-0FBFB0?style=flat-square" alt="IA com Gemini" />
  <img src="https://img.shields.io/badge/tema-claro%20editorial-F29F05?style=flat-square" alt="Tema claro editorial" />
</p>

> **Aviso:** o Money Radar AI é uma ferramenta de educação e organização financeira. Não é consultoria nem recomendação de investimento. As análises são estimativas geradas com apoio de IA e podem conter erros.

## Capturas de tela

| Landing | Mapa em árvore |
| --- | --- |
| ![Landing do Money Radar AI em tema claro com a chamada Descubra o que acontece se você gastar assim e prévia do grafo](docs/screenshots/landing-desktop.png) | ![Mapa em árvore do Money Radar AI com o objetivo Quitar R$ 8 mil no centro e quatro caminhos, do melhor ao pior](docs/screenshots/mapa-desktop.png) |
| **Pior caminho no painel lateral (1440 px)** | **Raio-x: revisão antes de gerar o mapa** |
| ![Pior caminho selecionado no grafo com painel lateral mostrando nota 10 de 100 e o bloqueio Pro](docs/screenshots/painel-rota.png) | ![Revisão do raio-x com os cartões de objetivo, renda, custos, dívidas e teste do gasto](docs/screenshots/raio-x-revisao.png) |
| **Plano de 30 dias com paywall suave** | **Mapa no celular (390 px)** |
| ![Plano de 30 dias com as duas primeiras tarefas liberadas no Grátis e o restante desfocado no Pro](docs/screenshots/plano-pro.png) | ![Mapa em árvore no celular com o objetivo fixo no cabeçalho e os quatro caminhos no grafo](docs/screenshots/mobile-mapa.png) |

Mais capturas em [`docs/screenshots/`](docs/screenshots): painel do caminho no celular (`mobile-painel.png`), landing mobile (`mobile-landing.png`), raio-x mobile (`mobile-raio-x.png`), tablet 768 px (`tablet-mapa.png`) e página completa do mapa (`mapa-completo.png`). Todas foram capturadas do app real em modo demonstração, com o mapa de exemplo gerado pela IA.

## O que é

O **Money Radar AI** responde a três perguntas que quase todo mundo faz e poucos lugares respondem de forma visual:

1. **“Se eu gastar assim, o que acontece?”** O usuário testa uma compra, um parcelamento, um gasto recorrente ou um corte mensal e vê o impacto na sobra e no objetivo.
2. **“Por que meu dinheiro não sobra?”** A IA cruza renda, custos fixos, gastos variáveis, dívidas e reserva para levantar causas prováveis com evidência, sem julgar.
3. **“Qual caminho me leva ao meu objetivo?”** O mapa mostra quatro estratégias diferentes, do melhor ao pior caminho, com etapas, resultado, riscos e pontuação.

O grafo é o protagonista: uma **árvore radial** em tema claro com o **objetivo sempre no centro**. Cada ramo é um caminho possível. O usuário pode navegar, dar zoom, clicar em etapas, comparar o melhor e o pior caminho, voltar pelo modo lista e salvar o próprio mapa.

## O que a IA entrega

- **Diagnóstico** com manchete, resumo e nota do radar (0 a 100).
- **O que a IA vê em você:** de 4 a 5 insights classificados como força, atenção, alerta ou descoberta, cada um com evidência e métrica.
- **Causas prováveis:** de 3 a 4 hipóteses com evidência e nível de confiança. São hipóteses, não diagnósticos fechados.
- **Veredito do gasto testado:** impacto imediato, impacto no objetivo, atraso estimado em meses, nível de risco e alternativa prática.
- **Quatro caminhos:** melhor, equilibrado, arriscado e pior. Cada um com 3 etapas, resultado detalhado, riscos e pontuação.
- **Comparação melhor x pior caminho** e uma frase de fechamento.
- **Plano de 30 dias:** 6 a 8 tarefas distribuídas entre as quatro semanas, com esforço estimado e checkboxes persistentes.
- **Próxima pergunta:** uma pergunta que ajudaria a afinar o diagnóstico e convidar a pessoa a refazer o raio-x.

## Como funciona

```text
Usuário responde 6 passos do raio-x
              ↓
POST /api/analyze (servidor Node)
              ↓
Gemini interpreta e devolve JSON estruturado
              ↓
Servidor valida o contrato e calcula o retrato numérico
              ↓
Frontend desenha a árvore radial em Canvas + painéis interativos
              ↓
Mapa salvo no navegador: Meus mapas, plano de 30 dias e Pro
```

### Raio-x em 6 passos

1. **Objetivo:** título, valor-alvo e prazo em meses (opcional).
2. **Renda e reserva:** renda líquida mensal e quanto está guardado.
3. **Custos fixos e gastos variáveis:** quanto sai todo mês e quanto é gasto no dia a dia.
4. **Dívidas e parcelas:** quanto é pago por mês em parcelas e dívidas.
5. **O teste do gasto:** o que a pessoa pensa em comprar ou mudar, valor, forma de pagamento (à vista, parcelado, mensal ou corte) e observações livres.
6. **Revisão:** confere os dados e gera o mapa com IA.

### O grafo

- Núcleo central luminoso = **objetivo do usuário**, sempre visível no grafo e no cabeçalho fixo.
- Quatro ramos principais coloridos por qualidade: melhor (verde), equilibrado (cobalto), arriscado (âmbar) e pior (coral).
- Cada rota tem três etapas, um resultado e desvios de risco, além de micro-ramos e partículas que dão a sensação de árvore viva.
- **Interação:** hover acende o caminho até o núcleo; clique abre o painel da rota/etapa; roda ou pinça dá zoom; arrastar move; duplo clique ou botão enquadra; teclado navega entre rotas e nós; modo lista oferece leitura acessível.
- Animações com GSAP e Canvas respeitam `prefers-reduced-motion`.

## Retenção e monetização

O produto foi desenhado para ser útil de primeira e ter motivo para voltar:

- **Mapa sempre à mão:** último relatório restaurado ao abrir e histórico “Meus mapas” no cabeçalho.
- **Plano de 30 dias interativo:** progresso salvo no navegador.
- **Melhor x pior caminho:** comparação visual instantânea no grafo e em cartões.
- **Exportar e copiar resumo:** impressão/PDF limpa e resumo textual sem dados sensíveis.
- **Planos:** Grátis com o mapa, o diagnóstico, o resumo das rotas, reavaliação com os mesmos dados e as 2 primeiras tarefas do plano; **Pro R$ 19,90/mês** com até 10 mapas por mês (uso justo), plano completo, comparação aprofundada, exportação e histórico para acompanhar a evolução.
- **Pré-venda honesta:** o botão do Pro abre um modal de interesse com consentimento explícito (checkbox não pré-marcado) que salva o e-mail via `POST /api/leads` em `data/leads.jsonl` (ignorado no git). Não há cobrança real nesta versão. Para explorar o produto completo sem pagar, existe o botão **Ativar demonstração Pro** local.

Estratégia comercial completa em [`docs/MONETIZACAO-E-RETENCAO.md`](docs/MONETIZACAO-E-RETENCAO.md).

## Privacidade, limites e cuidado

- **Chave de IA só no servidor.** O frontend nunca vê `GEMINI_API_KEY`. A chave fica em variável de ambiente ou `.env.local` (ignorado pelo git) e é enviada ao Gemini pelo cabeçalho `x-goog-api-key`, nunca pela URL.
- **Dados financeiros não são gravados no servidor.** O raio-x é usado para gerar a resposta e não entra em logs. O histórico fica no `localStorage` do próprio navegador. A análise ao vivo é processada pelo Google Gemini apenas para gerar a resposta; o campo de observações passa por redação de CPF, cartão, telefone e e-mail antes do envio.
- **Leads:** somente e-mail, origem, interesse, consentimento (flag, versão do aviso e data/hora) em `data/leads.jsonl`, com deduplicação por e-mail e retenção padrão de 12 meses (`npm run purge:leads`). Nada de valores, dívidas, renda ou objetivo financeiro.
- **Sem senhas ou documentos.** O app não pede CPF, senha de banco ou número de cartão.
- **Sem recomendação de investimento.** O prompt proíbe indicar produtos financeiros, prometer rendimento ou usar linguagem alarmista; uma revisão automática refaz a resposta se aparecerem termos proibidos.
- **Limites de uso:** 8 análises por IP a cada 10 minutos, 12 por dia por IP, 200 por dia no servidor, no máximo 3 análises simultâneas, corpo de até 32 KB e timeout total de 45 s na IA (todos ajustáveis por variáveis de ambiente). Respostas de limite trazem `Retry-After`.
- **Limitações:** as estimativas de prazo e atraso são aproximações educativas baseadas apenas nos dados informados, sem considerar juros que não foram informados; a IA pode errar. Sem chave de IA, o app roda em modo demonstração com um mapa de exemplo gerado previamente pela própria IA e avisa que os números preenchidos não foram usados. O pagamento do Pro ainda não está integrado. O histórico é local do navegador, não sincroniza entre aparelhos.

## Stack

| Camada | Tecnologia |
| --- | --- |
| Frontend | TypeScript estrito + Vite 7, sem framework de UI, DOM modular e Canvas 2D |
| Animações | GSAP e requestAnimationFrame |
| Tipografia | Fraunces variável (display), Manrope variável (interface) e JetBrains Mono variável (dados), locais via Fontsource |
| Backend | Node.js ESM sem dependências extras, endpoints `/api/health`, `/api/analyze`, `/api/leads` |
| IA | Gemini REST (`generateContent`) com JSON estruturado; padrão `gemini-3.1-flash-lite` |
| Testes | `node:test` para contrato, API e Gemini; Playwright Python para jornadas, responsividade e acessibilidade |

## Rodar localmente

Requisito: **Node.js 22.12 ou compatível**.

```bash
npm ci

# Opcional: IA ao vivo. Sem chave, o app funciona em modo demonstração.
# Crie .env.local (ignorado pelo git) com:
# GEMINI_API_KEY=sua_chave_aqui
# GEMINI_MODEL=gemini-3.1-flash-lite

npm run dev      # http://127.0.0.1:8000/
```

Para produção:

```bash
npm run build
npm start        # http://localhost:4173/ (defina PORT se quiser outra porta)
```

Observações:

- `.env.local` e `.env` são carregados automaticamente por `vite.config.ts` e `server.mjs`; `.env.example` mostra as variáveis.
- Em desenvolvimento, o Vite usa um plugin que monta os mesmos endpoints de `server/handler.mjs`. Em produção, `server.mjs` serve `dist/` e a API, escuta em `127.0.0.1` por padrão (use `HOST=0.0.0.0` em container) e envia cabeçalhos de segurança como CSP e `X-Frame-Options`.
- Para regerar o mapa de demonstração com IA ao vivo (PowerShell): `$env:GEMINI_API_KEY="sua_chave"; node scripts/generate-demo.mjs`. Em bash: `GEMINI_API_KEY=... node scripts/generate-demo.mjs`. Depois valide com `npm run check:demo`.
- Para expor a API atrás de um proxy reverso confiável, defina `TRUST_PROXY=true` (usa `X-Forwarded-For`/`X-Forwarded-Host`) e, se o frontend estiver em outro domínio, liste a origem em `ALLOWED_ORIGINS`. POSTs exigem `Content-Type: application/json` e mesma origem (proteção simples contra CSRF).

## Testes

```bash
npm test            # contrato, validação, privacidade, limites, retry e API (18 testes)
npm run check:demo  # integridade matemática e de copy do mapa de exemplo
npm run typecheck
npm run build

# E2E (requer servidor em http://127.0.0.1:8000 e Playwright Python instalado):
python qa/e2e_money_radar.py

# Retenção de leads (remove registros com mais de LEADS_RETENTION_DAYS dias):
npm run purge:leads
```

Resultados finais e evidências ficam em [`docs/QA-FINAL.md`](docs/QA-FINAL.md) e [`docs/screenshots/`](docs/screenshots).

## Estrutura do projeto

```text
money-radar-ai/
├── index.html
├── src/                     # frontend: landing, wizard, grafo, workspace, estado e estilos
├── public/                  # favicon, manifest e demo-report.json estático
├── server/
│   ├── handler.mjs          # endpoints /api/health, /api/analyze, /api/leads
│   ├── gemini.mjs           # cliente Gemini, retry e validação
│   ├── prompts.mjs          # persona e prompt do radar
│   ├── report-contract.mjs  # normalização do input, snapshot e relatório
│   ├── env.mjs              # carregamento seguro de .env.local/.env
│   └── demo-report.json     # exemplo gerado pela IA real
├── server.mjs               # servidor de produção (dist + API)
├── scripts/generate-demo.mjs
├── test/                    # testes de contrato, API e Gemini
├── qa/                      # plano de QA e suíte Playwright
├── docs/                    # briefing, design, revisão, monetização e screenshots
└── vite.config.ts           # plugin da API no dev/preview
```

## Documentação

- [Briefing de produto e identidade](docs/BRIEFING-MONEY-RADAR.md)
- [Identidade visual](docs/design/IDENTIDADE-VISUAL.md)
- [Monetização e retenção](docs/MONETIZACAO-E-RETENCAO.md)
- [Plano de QA](qa/PLANO-DE-QA.md)
- [Revisão do revisor](docs/review/REVISAO-01-BACKEND.md)

## Licença

O repositório não possui arquivo de licença próprio; todos os direitos reservados ao autor. As fontes usadas são distribuídas via Fontsource sob suas próprias licenças.
