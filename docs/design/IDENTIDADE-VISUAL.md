# Money Radar AI — Identidade Visual & Direção de Arte

> **Conceito:** *Radar que floresce.* Precisão de instrumento financeiro + calor de papel editorial.
> O grafo é a estrela; o objetivo do usuário é o centro luminoso e inegociável.
> Tema **claro, quente e sofisticado** — nunca dark neon, banco tradicional ou template genérico.

Arquivos desta entrega (todos em `docs/design/`):

| Arquivo | Papel |
| --- | --- |
| `IDENTIDADE-VISUAL.md` | Este guia: tokens, componentes, layouts, grafo, movimento e integração. |
| `logo-money-radar.svg` | Assinatura horizontal (símbolo + wordmark em contornos + selo AI), fundo claro. `361×76`. |
| `logo-mark.svg` | Símbolo isolado, transparente. `64×64`. |
| `favicon.svg` | Símbolo em tile de porcelana arredondado. `64×64`. |
| `manifest.webmanifest` | Manifest PWA pronto para copiar; aponta para `/favicon.svg`. |
| `graph-study.html` | Protótipo estático autocontido (fontes embutidas, sem CDN/rede). Estudo de direção de arte. |
| `graph-study.png` | Print do protótipo em `1440×900` (Chrome headless via Playwright; render 2× reduzido com LANCZOS). |

---

## 1. Marca e uso do logo

### Conceito do símbolo
Um **“M” orgânico** (Money / Mapa) desenhado como dois ramos que nascem juntos, com brotos coloridos nos nós, dentro de um **radar aberto**: dois arcos de alcance, feixe pontilhado e um broto-alvo coral. O broto central é turquesa; as folhas da base são verde (Melhor) e cobalto (Equilibrado). É radar + ramo + letra ao mesmo tempo.

### Regras de uso
- **Logo horizontal** (`logo-money-radar.svg`): usar em cabeçalhos, landing, e-mails, apresentações e materiais de marca. Altura mínima **32 px**; ideal **44–56 px** no header. Largura mínima **160 px**.
- **Símbolo** (`logo-mark.svg`): usar isolado em espaços quadrados, avatares, estados compactos e onde a marca já foi apresentada. Altura mínima **24 px** (abaixo de 28 px, prefira `favicon.svg`).
- **Favicon** (`favicon.svg`): tile de porcelana com o símbolo; próprio para 16, 32 e 64 px. Já tem contraste e área de respiro.
- **Área de respiro:** altura de um “broto” (≈ 1/5 do símbolo) em todos os lados. Não encostar em bordas, textos ou imagens.
- **Fundo:** sempre claro (`#FFFDF8`, `#F7F4EC`, `#F4EFE4` ou foto clara com véu de porcelana). Não usar sobre preto, neon, azul-escuro ou fundos saturados.
- **Não fazer:** trocar cores dos brotos, remover o feixe/arcos, rotacionar, aplicar contorno, sombra pesada, gradiente arco-íris, esticar, recolorir o wordmark, recriar o “M” com outra fonte ou adicionar slogans dentro do lockup.
- **Versão de uma cor:** apenas quando impressão/gravação exigir; use `#0B4F4A` no símbolo inteiro e `#14221F` no wordmark (não há arquivo separado nesta rodada — derivar do SVG).
- **Wordmark:** “Money Radar” já está em contornos (Fraunces ~wght 640, opsz 84) — não depende de fonte instalada. O selo “AI” é um chip menta com borda `#9FE2D7`, texto `#0A625B` em JetBrains Mono. Em UI, pode-se recriar em HTML com as fontes do app (como no protótipo), mantendo proporção.

### Arquivos que o Dev deve levar para `public/` (o Dev é dono de `public/`)
| Origem em `docs/design/` | Destino sugerido | Uso no app |
| --- | --- | --- |
| `favicon.svg` | `public/favicon.svg` | `<link rel="icon" type="image/svg+xml" href="/favicon.svg">` |
| `logo-money-radar.svg` | `public/logo-money-radar.svg` | Header da landing, modal Pro, e-mails/exportações, `og:image` futuro |
| `logo-mark.svg` | `public/logo-mark.svg` | Cabeçalho compacto do workspace, manifest, telas de carregamento |
| `manifest.webmanifest` | `public/manifest.webmanifest` | PWA / “Adicionar à tela inicial” (já aponta para `/favicon.svg`) |
| *(opcional, gerar do SVG)* | `public/icons/icon-192.png`, `icon-512.png`, `apple-touch-icon.png` | Ícones raster para iOS/Android e PWA |

Sugestão de `<head>`:
```html
<link rel="icon" type="image/svg+xml" href="/favicon.svg" />
<link rel="apple-touch-icon" href="/apple-touch-icon.png" />
<link rel="manifest" href="/manifest.webmanifest" />
<meta name="theme-color" content="#F7F4EC" />
```
Manifest mínimo:
```json
{
  "name": "Money Radar AI",
  "short_name": "Money Radar",
  "description": "Um guia financeiro com IA para descobrir quais caminhos levam ao seu objetivo.",
  "start_url": "/",
  "display": "standalone",
  "background_color": "#F4EFE4",
  "theme_color": "#F7F4EC",
  "icons": [
    { "src": "/favicon.svg", "sizes": "any", "type": "image/svg+xml", "purpose": "any" }
  ]
}
```
> Para máxima compatibilidade iOS/PWA, gerar PNGs 180/192/512 a partir de `favicon.svg` numa etapa de build. Para o ícone `maskable`, usar PNG com fundo opaco `#F4EFE4` e o símbolo dentro da zona segura de 80%. Os SVGs funcionam em Chrome/Edge/Firefox modernos. `graph-study.html` é referência de arte — não copiar para `public/` como página de produção.

---

## 2. Tokens finais

### 2.1 Cores
```css
:root{
  /* Papel, porcelana e tinta */
  --paper:#F4EFE4; --paper-2:#F7F4EC;
  --surface:#FFFDF8; --surface-2:#FAF6EE; --surface-3:#F3EDE1;
  --ink:#14221F; --ink-2:#34433F;
  --muted:#5B6A64; --muted-2:#52615C; --faint:#6A7772;
  --line:#DED8CA; --line-soft:#E9E3D7; --line-strong:#C9C1B1;

  /* Núcleo / radar */
  --petrol:#0B4F4A; --petrol-2:#0A6B62;
  --teal:#17D4C4; --teal-mid:#0FBFB0; --teal-deep:#0A6B62;
  --teal-glow:#B9F5EC; --teal-soft:#E4F7F1;

  /* Apoio e alertas */
  --rose:#D9467A; --violet:#7C5CFF; --amber:#F29F05; --coral:#EE5A45;

  /* Rotas — sempre em pares: vivid (grafo/nó) + ink (texto AA) + soft (fundo) */
  --best:#0E9F7A;      --best-ink:#076B56;      --best-soft:#E3F5ED;
  --balanced:#2F6BFF;  --balanced-ink:#2149C7;  --balanced-soft:#E9EFFF;
  --risky:#F29F05;     --risky-ink:#8A5700;     --risky-soft:#FFF3D9;
  --worst:#EE5A45;     --worst-ink:#B43A28;     --worst-soft:#FDECE8;

  --focus:#155EEF;
}
```

**Regra de contraste (AA):**
- Texto principal `#14221F` sobre porcelana: **16,1:1**; `--muted` `#5B6A64` sobre `#FFFDF8`: **5,6:1**; sobre `#F7F4EC`: **5,2:1**.
- **Nunca** usar `--best`, `--risky`, `--worst` ou `--teal` como cor de texto pequeno sobre claro (contraste 2,9–3,3:1). Use `--best-ink`, `--risky-ink`, `--worst-ink`, `--teal-deep` ou `--rose` escurecida.
- Em botões escuros: `#FFFDF8` sobre `--ink` (16:1). Em chips coloridos: fundo `*-soft`, texto `*-ink`, borda `color-mix(in srgb, vivid 25–45%, transparent)`.
- Não comunicar qualidade só por cor: sempre acompanhar de rótulo (Melhor/Equilibrado/Arriscado/Pior), pontuação e ícone/posição.

Cores de dados no grafo (Canvas): tronco em gradiente `#0B4F4A → #0B5C57 → rota.deep → rota.vivid`; nós e brotos em `rota.vivid` com brilho; micro-ramos em `rota.vivid`, `rota.deep`, `#0B4F4A` e apoio (`#D9467A`, `#7C5CFF`, `#17D4C4`, `#F29F05`, `#EE5A45`); desvios de risco tracejados `#D9467A` com broto vazado e “!” em `#B43A28`.

### 2.2 Tipografia
**Fontes (já instaladas via Fontsource variable; importar no app):**
```ts
import '@fontsource-variable/fraunces/standard.css';
import '@fontsource-variable/fraunces/standard-italic.css';
import '@fontsource-variable/manrope';
import '@fontsource-variable/jetbrains-mono';
```
No app, os nomes registrados são `Fraunces Variable`, `Manrope Variable` e `JetBrains Mono Variable`. O protótipo embute subsets latin com aliases `Fraunces`, `Manrope`, `JetBrains Mono` — mesmas fontes.

```css
--font-display:"Fraunces Variable","Fraunces",Georgia,"Times New Roman",serif;
--font-sans:"Manrope Variable","Manrope","Segoe UI",system-ui,sans-serif;
--font-mono:"JetBrains Mono Variable","JetBrains Mono",ui-monospace,Consolas,monospace;
```

| Papel | Fonte | Peso / ajuste | Escala |
| --- | --- | --- | --- |
| Display editorial (landing hero) | Fraunces, `opsz` auto | 430–600; itálico 430 para ênfase | `clamp(2.75rem, 1.9rem + 4vw, 5.25rem)` / 0.96–1.0 / tracking −0.03em |
| Título de seção | Fraunces | 540–590 | `clamp(2rem, 1.5rem + 2vw, 3.25rem)` / 1.04 |
| H1 do workspace / stage | Fraunces | 560; itálico 430 em `--teal-deep` | 38px em 1440; 32–34px em 768; 30–32px em 390 |
| Título do inspetor / modal | Fraunces | 570–610 | 29px (26–27px em ≤680 ou alturas ≤840) / 1.055 / tracking −0.03em |
| Título de card / leaf | Fraunces | 600–640 | 20–24px / 1.1 |
| Título do objetivo no núcleo | Fraunces | 650 | 16.5px / 1.02 / `white-space:nowrap` |
| Rótulo de rota | Fraunces | 600 | 15.5px / 1.13 / tracking −0.018em, `text-wrap:balance` |
| Corpo / UI | Manrope | 520–650 | 15–16px landing; 13–14px UI; 12.4px resumo do inspetor / 1.6 |
| Botões e tabs | Manrope | 750–780 | 12–14px / tracking −0.008em |
| Rótulos de dados / overline | JetBrains Mono | 600–700, caixa alta | 8.5–11px / tracking 0.10–0.15em |
| Números de dados | JetBrains Mono | 600–700 | 12–14px; valores-herói podem usar Fraunces 600–650 |

> **Piso de legibilidade em produção:** textos obrigatórios (corpo, botões, etapas, rótulos de qualidade, erros) **≥ 11–12px** no mobile e **≥ 12px** no desktop. Os micro-textos de 7–9,5px do estudo (footer legal, overlines de rótulos, meta do dock) são recurso editorial do canvas e do protótipo; não os use para informação essencial nem abaixo de 11px em formulários/paywall.

### 2.3 Espaçamento, raios, sombras, foco e camadas
```css
:root{
  /* Espaçamento base 4 */
  --sp-1:4px; --sp-2:8px; --sp-3:12px; --sp-4:16px; --sp-5:20px; --sp-6:24px;
  --sp-7:28px; --sp-8:32px; --sp-10:40px; --sp-12:48px; --sp-16:64px; --sp-20:80px;

  /* Layout */
  --shell-pad-x:22px; --shell-pad-top:14px; --shell-pad-bottom:20px;
  --topbar-h:56px; --inspector-w:332px; --label-w:190px;

  /* Raios */
  --r-xs:6px; --r-sm:8px; --r-md:12px; --r-lg:14px; --r-xl:16px;
  --r-2xl:20px; --r-3xl:24px; --r-stage:30px; --r-pill:999px;

  /* Movimento */
  --ease-out:cubic-bezier(.22,1,.36,1);
  --ease-spring:cubic-bezier(.34,1.56,.64,1);
  --ease-soft:cubic-bezier(.4,0,.2,1);
  --dur-fast:160ms; --dur-base:280ms; --dur-slow:520ms; --dur-stage:900ms;

  /* Sombras (quentes, verdes-acinzentadas — nunca pretas puras) */
  --shadow-stage:0 36px 80px -44px rgba(20,34,31,.34), 0 8px 24px -14px rgba(20,34,31,.14), inset 0 1px 0 rgba(255,255,255,.9);
  --shadow-card:0 32px 64px -34px rgba(20,34,31,.45), 0 8px 20px -12px rgba(20,34,31,.16), inset 0 1px 0 rgba(255,255,255,.95);
  --shadow-pill:0 10px 22px -16px rgba(20,34,31,.36), inset 0 1px 0 #fff;
  --shadow-ink:0 14px 24px -14px rgba(20,34,31,.7), inset 0 1px 0 rgba(255,255,255,.14);
  --shadow-label:0 14px 26px -22px rgba(20,34,31,.38), 0 2px 5px rgba(20,34,31,.04);
  --shadow-modal:0 40px 90px -30px rgba(20,34,31,.42), 0 10px 30px -12px rgba(20,31,30,.2);

  /* Foco */
  --focus-ring:0 0 0 2px var(--surface), 0 0 0 4px var(--focus);
}
```
- **Foco visível:** `outline: 2px solid var(--focus); outline-offset: 3px` em botões, links, inputs, labels e canvas (`outline-offset:-4px`). Em fundos coloridos, manter o anel azul `#155EEF` + halo `#FFFDF8`.
- **Camadas:** fundo `0` → canvas/grafo `1` → núcleo DOM `3` → rótulos `4` → copy/legenda/ferramentas `5–6` → inspetor `7` → tooltip `8` → toast `90` → grão `80` (pointer-events none).
- **Vidro fosco:** só em legendas, ferramentas, rótulos e inspetor (`backdrop-filter: blur(12–20px) saturate(1.15)`), com fallback de fundo `rgba(255,253,248,.92)`.

---

## 3. Tom de voz e microcopy

**Personalidade:** um editor financeiro calmo que também entende de dados. Fala português do Brasil simples, olha nos olhos, não culpa, não vende milagre. Frases curtas, verbos no imperativo gentil (“Corta”, “Paga”, “Guarda”, “Veja”), dinheiro em `R$` e prazo em meses.

- **Promessa:** “Um objetivo. Quatro futuros.” / “Seu dinheiro, ramificado.” / “Veja o que muda antes de decidir.”
- **Convite ao grafo:** “Cada ramo é uma escolha. Passe o mouse para sentir o que muda — e clique para fixar um caminho.” / “Toque em um ramo para ver o que muda no seu objetivo.”
- **Qualidades:** Melhor caminho · Equilibrado · Arriscado · Pior caminho (sempre com pontuação `/100`).
- **Resultado:** “Quitação 1 mês antes do prazo” (e não “lucro garantido”). “Objetivo adiado em 17 meses” (e não “você fracassou”).
- **Risco:** eyebrow “Fique de olho”; texto “Se um mês apertar, use só R$ 60 da reserva e volte ao ritmo no mês seguinte.”
- **Comparação:** “Comparar com o pior caminho” / “Ver o pior: objetivo adiado em 17 meses”.
- **CTAs:** “Criar meu mapa grátis”, “Ver mapa de exemplo”, “Ver plano de 30 dias”, “Quero o Pro”, “Ativar demonstração Pro”, “Refazer meu raio-x”, “Continuar de onde parei”.
- **Transparência:** “Mapa de demonstração”, “Sem cobrança real nesta versão”, “Educação e organização financeira, não recomendação de investimento”, “As causas são hipóteses, não diagnósticos”.
- **Evitar:** “invista”, “rentabilidade garantida”, “lucro certo”, “você está endividado por sua culpa”, “última chance”, “só hoje”, contadores/depoimentos falsos, emojis de foguete, jargão de banco, “IA revolucionária”.
- **Erros e vazios:** sem culpa e com saída — “Não conseguimos gerar seu mapa agora. Seus dados continuam só neste aparelho. Tentar de novo?”; “Você ainda não tem mapas salvos. Que tal começar pelo seu objetivo?”; “Sem dados suficientes para calcular este indicador.”

---

## 4. Componentes

### 4.1 Botões
- **Primário (ink):** pílula `border-radius:999px`, altura 40–44px (48px em landing/modal), padding `0 16–20px`, fundo `linear-gradient(180deg,#1B2D29,#14221F)`, texto `#FFFDF8`, Manrope 760 12,5–14px, `box-shadow: var(--shadow-ink)`. Hover: clareia 6%, `translateY(-1px)`; active: `scale(.985)`. Ícone 15–16px à esquerda ou seta à direita.
- **Secundário (ghost):** fundo `rgba(255,253,248,.58)`, borda `--line-strong`, texto `--ink`, hover branco + borda `#B6AD9B`.
- **Terciário / link:** sem caixa, texto `--teal-deep` ou `--ink`, sublinhado animado de 1px; alvo de toque mínimo 44px.
- **Ícone:** 40×40 (44×44 no mobile), raio 12–14px, borda `--line-strong`, fundo porcelana translúcido; variante salva usa `--accent-soft` + ícone preenchido.
- **Desabilitado:** opacidade 0,45, `cursor:not-allowed`, sem hover; em loading, spinner de 14px e texto no gerúndio.
- **No mobile:** CTA principal da landing ocupa 100% com altura 48–52px; ações destrutivas (excluir mapa) nunca usam coral cheio — ghost com texto `--worst-ink`.

### 4.2 Inputs e seletores (raio-x)
- Altura 48px (52px em mobile), raio 14px, fundo `#FFFDF8`, borda `1px solid --line-strong`, texto `--ink` 15px Manrope 600; placeholder `#7A867F`; ícone/prefixo `R$` em JetBrains Mono `--muted`.
- Foco: borda `--teal-deep` + `box-shadow: 0 0 0 4px rgba(23,212,196,.20)`; erro: borda `--worst-ink` + mensagem 12px `--worst-ink` com ícone, nunca só vermelho.
- Rótulo sempre visível acima (13px, 750), dica abaixo (12px, `--muted`). Máscara de moeda brasileira, sem julgamento (“Pode deixar em branco se preferir”).
- Cartões de sugestão (quitar cartão, reserva, viagem…): chips altos 44px, raio 14px, fundo `--surface-2`, borda `--line`; selecionado = `--teal-soft`, borda `--teal-mid`, texto `--teal-deep`, check.

### 4.3 Cards e superfícies
- **Card padrão:** fundo `--surface`, borda `1px solid rgba(20,34,31,.10)`, raio 24px, padding 24–28px, `--shadow-card` leve (ou sombra suave `0 18px 40px -30px`). Título Fraunces 22–24px; corpo Manrope 14px `--muted`; dado principal em mono ou Fraunces.
- **Card de insight:** faixa/ícone por tipo — força (verde `--best`), atenção (âmbar `--risky`), alerta (coral `--worst`), descoberta (cobalto `--balanced`); chip de tipo com `*-soft`/`*-ink`; métrica destacada em mono 12px; nunca usar emoji.
- **Card de rota/comparação:** fundo `--accent-soft` (10–14% misturado com porcelana), barra lateral 3px na cor vivid, raio 20–22px; “Melhor” e “Pior” lado a lado com mesma hierarquia de números para comparação honesta.
- **Métricas de leitura rápida:** faixa de 4 células (sobra mensal, % comprometida com dívidas, taxa de poupança, meses de reserva), fundo `--surface-2`, borda `--line-soft`, raio 20px, valor Fraunces 24–28px, rótulo mono 10–11px; no mobile viram grade 2×2.

### 4.4 Pills, chips e badges
- Pílula de qualidade: fundo `--accent-soft`, borda `color-mix(in srgb, vivid 27%, transparent)`, texto `--accent-ink` 11,5px 780, ponto 6px vivid com halo; padding `6px 10px 5px`; raio 999px.
- Overline/kicker: JetBrains Mono 650, 8,5–11px, caixa alta, tracking 0.1–0.14em, `--muted` ou `--accent-ink`.
- Selo Pro: chip pequeno menta/âmbar suave, mono 700, `PRO`; não usar dourado metálico berrante. Selo “Modo demonstração”: chip `--risky-soft` com texto `--risky-ink`.
- Score: anel de 62px com `conic-gradient(var(--accent) calc(var(--score)*1%), rgba(20,34,31,.085) 0)`, miolo `#FFFDF8`, número Fraunces 23px 650 + `/100` mono 7,5px; animar `--score` com contador e preenchimento do anel ao selecionar rota.

### 4.5 Modal e paywall
- Overlay `rgba(20,34,31,.42)` + `backdrop-filter: blur(6px)`; diálogo central `max-width: 520–620px` (mobile: bottom sheet de até 90vh), fundo `--surface`, raio 28px, borda `1px solid rgba(20,34,31,.10)`, `--shadow-modal`, padding 28–32px; botão fechar 44×44 no canto.
- Estrutura do paywall: kicker mono “PLANO PRO” → H2 Fraunces “Mais clareza para decidir sem pressa.” → lista honesta do que o Pro adiciona (mapas ilimitados, comparação de cenários, plano completo, exportar, reavaliar depois) → preço `R$ 19,90/mês` em Fraunces 34px + aviso “Sem cobrança real nesta versão” → e-mail (input 48px) → CTA ink “Quero o Pro” → link secundário “Ativar demonstração Pro neste aparelho” → disclaimer e link “Agora não”.
- Estados: enviando (spinner + botão bloqueado), sucesso (“Pronto! Seu interesse foi registrado. Nenhuma cobrança foi feita.”), erro (mensagem gentil, preservar e-mail digitado). Fechar com Esc, clique no overlay e foco preso no diálogo; devolver foco ao gatilho.

### 4.6 Bottom sheet (mobile)
- Raio superior 26px, fundo `--surface`, borda `1px solid rgba(20,34,31,.10)`, sombra `0 -24px 60px -30px rgba(20,34,31,.35)`, alça 36×4px `--line-strong` no topo.
- Estados: *peek* 112–128px (qualidade, título curto, score e seta), *meio* ~58vh, *expandido* 88vh com rolagem interna; arrastar pela alça, fechar com swipe para baixo, Esc ou botão X; fundo com véu `rgba(20,34,31,.28)`; foco preso e `aria-modal="true"`. Conteúdo igual ao inspetor desktop: resumo, resultado, 3 etapas, risco, comparação, CTA e salvar.

### 4.7 Checklist do plano de 30 dias
- Trilha por semana (1–4) com linha vertical `--line`; tarefa em card 18px de raio, checkbox 22px com borda 2px `--line-strong`; concluído = preenchimento `--teal-deep`/`--best` com check branco, título riscado suave e opacidade 0,68; progresso em barra fina 6px com gradiente teal→verde e comemoração discreta (confete botânico em 6–8 pontos, 500ms) ao completar 100%. Persistir no `localStorage`.

---

## 5. Layout

### 5.1 Landing (desktop ≥1240px)
- Container `max-width: 1240px`, padding lateral 32–40px; header 72px colado no topo (translúcido + blur ao rolar): logo horizontal à esquerda; nav “Como funciona”, “Planos”, “Dúvidas”; à direita “Entrar” (ghost) + “Criar meu mapa grátis” (ink).
- **Hero editorial em 12 colunas (7/5 ou 6/6):** à esquerda overline mono “SEU MAPA FINANCEIRO · IA”, H1 Fraunces com itálico (“Seu dinheiro, *ramificado.*” ou “Um objetivo. *Quatro futuros.*”), subtítulo 17–18px, CTA primário + “Ver mapa de exemplo” (ghost com seta), microcopy de confiança (“Leva ~90 segundos · Sem senha de banco · Gratuito para começar”). À direita, o grafo de exemplo em canvas (proporção ~1:1, até 640px), com começo de crescimento automático, 4 rotas e um cartão de insight flutuante.
- **Faixa de confiança:** 3–4 itens sem números inventados (“Sem CPF, senha ou cartão”, “Você decide o que fazer com o resultado”, “Feito para organizar, não para vender investimento”).
- **Seções (ritmo vertical 96–128px):** “Como funciona em 3 passos” (3 cards numerados, sem wizard de formulário); “O que a IA vê” (grafo + 3 cartões de insight recortados); “Melhor × pior caminho” (2 cards comparativos + botão “Ver mapa de exemplo”); “Planos” (2 cards: Grátis e Pro R$ 19,90/mês, Pro em porcelana com borda teal e chip “Mais completo”; CTA abre modal de interesse, aviso de ausência de cobrança); “Perguntas rápidas” (accordion acessível); footer com logo, links e aviso de educação financeira.
- Ritmo visual: alternar fundo `--paper-2`, `--surface-2` e blocos com respiro; linhas finas `--line`; nada de blocos escuros gigantes.

### 5.2 Workspace do mapa — desktop (≥1240px, referência 1440×900)
```
shell: padding 14px 22px 20px; gap 12px; max-width 1680px; altura 100vh
├─ topbar 56px: [logo 46 + wordmark + AI] | ● Mapa vivo | [Objetivo: Quitar R$ 8.000 em 12 meses] | [Meus mapas] [＋ Novo raio-x] [PRO]
└─ stage (flex:1; raio 30px; porcelana + grão; overflow hidden)
   ├─ canvas ocupa todo o palco (z1)
   ├─ stage-copy: left 30, top 27 (overline mono, H1 38px em 2 linhas, lede 12,5px, dica de gesto) — z4
   ├─ núcleo DOM 150px no centro do grafo (z3)
   ├─ rótulos de rota 190px (z4): Melhor à direita, Equilibrado à esquerda, Arriscado à esquerda, Pior à direita
   ├─ legenda dock: left 28, bottom 24 (4 tabs com ponto, nome, score · prazo) — z6
   ├─ ferramentas: right 368, bottom 24 (− | 100% | ＋ | enquadrar) — z6
   └─ inspetor: right 24, top 24, bottom 24, largura 332px, raio 24px — z7
       cabeçalho (kicker, pílula de qualidade, anel de score) → título Fraunces → resumo → caixa de resultado → 3 etapas → risco → comparar → CTA + salvar → footer
```
- O palco usa a fórmula de enquadramento do protótipo para manter o grafo e os rótulos entre a margem esquerda (≈30px) e o inspetor: centro do grafo em `x = 248 + 286·k`, `y = 0,49·altura`, com `k = clamp((larguraPalco − 832) / 563, 0.64, 1)` e zoom base. O núcleo acompanha `k`. Em 1440×900 resulta em `k≈1`, centro ≈ (534, 390), folga de ~15px entre o rótulo “Melhor” e o inspetor.
- Abaixo do palco (rolagem normal, sem poluir o grafo): faixa de leitura rápida → “O que a IA viu em você” → “Causas prováveis” (com “hipótese”, confiança e pergunta para confirmar) → “E se você gastar assim?” → “Melhor caminho × pior caminho” → “Seu plano de 30 dias” → “Pergunta que pode afinar seu radar” → planos/Pro → aviso e footer. Largura 1180–1240px, padding lateral 28–32px, seções em grid de 12 colunas, espaçamento vertical 56–72px.

### 5.3 Responsivo
| Faixa | Comportamento |
| --- | --- |
| ≥1240px | Workspace completo com inspetor lateral. Em alturas ≤840px, reduzir paddings/títulos do inspetor (já previsto no protótipo). |
| 1024–1239px | **Modo compacto:** palco do grafo em largura total (680px de altura), legenda em dock inferior rolável, ferramentas no topo direito, inspetor empilhado abaixo em card de largura total (no produto final, pode ser bottom sheet). Stage-copy e rótulos externos ficam ocultos; o núcleo continua sendo o objetivo. |
| 768–1023px | Compacto: canvas 640px; topbar simplificada (marca, objetivo, Novo raio-x; ocultar crumb, “Meus mapas” ghost e PRO). Tipografia do inspetor em 26–28px. |
| 390–680px | Topbar em 2 linhas (marca + botão ícone na 1ª; pílula do objetivo em largura total na 2ª). Canvas 540px; legenda rolável; bottom sheet (ou card empilhado no estudo). Seções em 1 coluna; cards com padding 18–20px; CTAs com largura total e 48px. |
| 320–370px | Canvas 500px; mesma estrutura, sem overflow horizontal; reduzir wordmark para 19px e permitir quebra de título; botões continuam ≥44px. Testar 320, 360, 390, 768, 1024, 1280 e 1440px. |

> No protótipo, abaixo de 1240px o inspetor vira um card empilhado (fallback estático). No app final, seguir a especificação de **bottom sheet** para mobile e manter o card lateral apenas no desktop.

---

## 6. O grafo vivo — direção de arte e especificação técnica

### 6.1 Conceito visual
Uma **árvore radial dendrítica** em papel quente: o objetivo é uma **cápsula de porcelana luminosa** com halo turquesa; quatro ramos principais nascem do núcleo como veios verde-petróleo que se abrem nas cores de cada rota. Cada ramo tem **3 nós-etapa** (broto com anel de porcelana) e uma **folha-resultado** que floresce em pétalas discretas e filamentos. **Micro-ramos** finos e **brotos coloridos** (turquesa, cobalto, âmbar, coral, framboesa, violeta) preenchem a copa. **Anéis de tempo** (3, 6, 9 e 12 meses) e uma **varredura de radar** muito suave dão a leitura temporal. **Desvios de risco** são ramos tracejados framboesa que terminam em um broto vazado com “!”. Pólens coloridos e um anel pontilhado externo dão riqueza sem escurecer o fundo.

Não é um grafo de força genérico nem um dashboard: é um **mapa botânico de decisões**, com rótulos editoriais como fichas de herbário. Sem dark mode, sem neon, sem velas, sem dinheiro voando, sem 3D gratuito.

### 6.2 Dados e geometria (unidades do mundo, núcleo na origem)
- **Coordenadas polares:** `x = cos(ângulo)·r`, `y = sin(ângulo)·r` (Canvas, y para baixo). `0°` = direita, `−90°` = topo, `+90°` = base.
- **Núcleo:** disco DOM de 150px (raio 75) com kicker “OBJETIVO”, `Quitar R$ 8.000` e `· 12 meses`; halo radial Canvas de r≈250, anéis de pulso 82→140 e backing de porcelana r≈77,6.
- **Anéis:** `r=132` (3 meses), `198` (6), `262` (9), `322` (12 meses, horizonte). Linhas finas tracejadas `[2,7]` em `rgba(11,79,74,.18)`; horizonte `rgba(11,79,74,.30)` com ticks a cada 3° (maiores a cada 15°/30°); anel pontilhado externo `r=337` girando devagar; cápsulas de texto mono 8px em ângulo `−79,5°`.
- **Rotas (4):**

| Rota | Cor vivid / ink / soft | Início (ângulo, r) | Etapa 1 | Etapa 2 | Etapa 3 | Folha | Rótulo |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **Melhor** (92) | `#0E9F7A` / `#076B56` / `#E3F5ED` | −37°, 76 | −34°, 134 | −25°, 200 | −30°, 262 | −26°, 306 | direita, `dx 28, dy −16` |
| **Equilibrado** (74) | `#2F6BFF` / `#2149C7` / `#E9EFFF` | −146°, 76 | −150°, 134 | −155°, 200 | −149°, 262 | −154°, 318 | esquerda, `dx 28, dy +18` |
| **Arriscado** (48) | `#F29F05` / `#8A5700` / `#FFF3D9` | 117°, 76 | 115°, 134 | 124°, 200 | 120°, 262 | 127°, 326 | esquerda, `dx 28, dy −16` |
| **Pior** (21) | `#EE5A45` / `#B43A28` / `#FDECE8` | 43°, 76 | 52°, 134 | 46°, 200 | 53°, 262 | 48°, 334 | direita, `dx 28, dy −6` |

- **Por que essas posições:** Melhor (verde) fica no quadrante superior direito, o mais “aberto” e próximo do painel; Equilibrado (azul) à esquerda; Arriscado (âmbar) e Pior (coral) descem, deixando claro o custo de oportunidade. As folhas de Arriscado/Pior cruzam levemente o horizonte de 12 meses — elas não fecham no prazo. A curvatura suave em S de cada tronco é uma **spline Catmull-Rom** passando por esses 5 pontos.
- **Spline:** converter Catmull-Rom em Béziers cúbicos com tangentes `(p2−p0)/6`; reamostrar por comprimento de arco em ~112 pontos para desenhar crescimento parcial uniforme. Na produção, usar a mesma função (`buildSpline` / `cubicAt` / `cubicTangent` do protótipo).
- **Camadas de cada tronco:** halo colorido (largura 16–21, alpha 0,13) → 2 ramos paralelos que abraçam os nós (deslocamento perpendicular `[0, 3.2, 5.4, 3.6, 0]`, largura 1,14, alpha 0,62) → veio principal com gradiente `#0B4F4A → #0B5C57 → rota.deep → rota.vivid` (largura 3,4; Melhor 3,85; foco ×1,08) → fio de luz `#FFFDF8` alpha 0,25 com 0,85px.
- **Nós-etapa:** raios `[5.5, 6.55, 5.95]`; halo `rgba(vivid,.11)` raio +7,5; anel de porcelana +3,1 com borda vivid 1,45px; miolo em gradiente radial (luz → vivid → deep); brilho branco no topo esquerdo. Foco no nó selecionado: anel `ink` em +9px e órbita tracejada girando em +14,5px.
- **Folha-resultado:** raio 9,2; 6 pétalas em elipse (centro 19, rx 7,7, ry 3,55, preenchimento vivid alpha 0,17, borda alpha 0,6) girando com leve oscilação; halo raio 28; 7 filamentos finos de 27–40px com brotinhos nas pontas (alpha 0,4–0,68), parcialmente sob o rótulo. No foco, anel + órbita.
- **Micro-ramos:** por rota, 4 segmentos × 8 raminhos primários (comprimento 14–41px, abertura 26–63° em relação à tangente, alternando lados), 82% com sub-ramo (9–23px) e 36% com terceiro broto (5–12px). Espessura 0,68–1,14px, alpha 0,46–0,84; cor 58% vivid, 18% deep, 9% petróleo, 15% apoio. Brotos com raio 0,9–3,0px (14% maiores), gradiente radial e brilho. RNG determinístico (mulberry32) por rota para o desenho ser estável.
- **Desvios de risco:** 1–2 por rota (Melhor 1; Equilibrado 1; Arriscado 1; Pior 2), saindo de um segmento com curva quadrática de 32–52px, tracejado framboesa `[4,4; 5,2]` em `#D9467A`, largura 1,35; termina em broto vazado de porcelana raio 6,3, borda framboesa 1,6px e “!” mono `#B43A28`. São decorativos-informativos: o texto do risco fica no painel.
- **Pólens:** 26 partículas por rota (r 0,65–2,35, alpha 0,3–0,8) + 96 pontos no halo externo (`r≈322±8`), cores vivid/apoio/teal/petróleo; deriva senoidal lenta e cintilação; nunca bloquear rótulos ou texto.
- **Varredura de radar:** leque de 24 setores entre r=84 e r=322, alpha máximo 0,052 decaindo para a cauda, girando ~0,05 rad/s; linha líder `rgba(15,143,132,.24)`.
- **Fundo do palco:** porcelana em gradiente radial no centro (55–60% de luz), wash quente nos cantos, malha de pontos `rgba(11,79,74,.30)` a 20px mascarada no canto superior direito, grão SVG `feTurbulence` em multiply a 16%.

### 6.3 Rótulos e legenda
- Rótulos são **botões DOM reais** (não texto no canvas): 190px de largura, fundo `rgba(255,253,248,.83)` + blur 12px, borda `rgba(20,34,31,.115)`, raio 14px, barra lateral 3px em gradiente vivid, kicker mono 8px `Qualidade · score`, título Fraunces 15,5px em até 2 linhas, meta 9,5px `--muted`. Ficam ancorados na folha pelo deslocamento fixo acima; acompanham pan/zoom.
- **Ativo:** fundo quase opaco, borda 46% vivid, sombra colorida suave. **Rota em hover:** demais rótulos caem para opacidade 0,26 e o grafo reduz `vis` para ~0,20; a rota ativa fica em 1,0.
- **Legenda (dock):** 4 botões com ponto de cor (halo 3px), nome 12px 780, meta mono 8px (`score · prazo`); ativo recebe fundo `color-mix(vivid 8%, #FFFDF8)` + anel 42% vivid. Setas ←/→ alternam rotas quando o foco está na legenda. Rótulos e legenda usam `aria-pressed` e nomes acessíveis completos.
- **Ferramentas:** −, leitura de zoom (ex. `100%`), +, enquadrar; raio 15px, botões 32px (44px no mobile).

### 6.4 Interação e câmera
- **Hit-test:** nós primeiro (etapa em raio ~17px + 8px·escala; folha em ~17 + 15px·escala), depois tronco (distância ponto-segmento ≤12px em coordenadas de tela). Em hover de etapa, mostrar tooltip com kicker `Etapa N · Qualidade`, título, detalhe e chip de impacto; reposicionar mantendo dentro do palco e longe do inspetor. Ao sair, limpar hover após ~70ms para permitir a transição canvas → rótulo sem piscar.
- **Clique em nó/trilha:** fixa a rota em `selected` e, se for etapa, `selectedStep = índice`; o inspetor atualiza com animação `panelIn` (0,46s, translateY 7px→0, opacidade 0→1). Clicar de novo na mesma etapa volta a mostrar o resultado (step `null`). Clique em área vazia limpa apenas o passo selecionado.
- **Hover:** `hoverRoute/hoverStep` têm prioridade sobre `selected`; o painel mostra uma prévia do caminho em hover e volta ao selecionado ao sair. Interpolação de visibilidade com constante de tempo ~11/s (suave, sem saltos).
- **Roda/pinça:** zoom entre 0,72× e 1,9×, ancorado no cursor (`pan = cursor − (cursor − pan) · fator`), `wheel` com `preventDefault`, `touch-action:none`. Botões ± multiplicam por 1,22 com animação de 260ms.
- **Arrastar:** pointer capture, limiar de 4px para distinguir clique de arrasto, cursor `grab`/`grabbing`.
- **Duplo clique / botão enquadrar / núcleo / tecla 0:** resetam pan e zoom para `(0, 0, 1)` com 460–520ms `easeOutCubic` (no protótipo) ou `gsap.to` (produção).
- **Teclado no canvas:** `+`/`=` aproxima, `−` afasta, `0`/`Home` enquadra, setas movem 26px (Shift = 70px), `1–4` selecionam rotas; `Esc` limpa passo/hover/toast. O canvas tem `role="img"`, `aria-label` descritivo e `aria-describedby` com o resumo das rotas.
- **Toque:** no mobile, o arrasto do grafo não interfere no scroll da página (o canvas tem `touch-action:none`; a página rola fora dele). Toque em nó seleciona e abre o bottom sheet nos estados *peek*/meio; toque no objetivo recentraliza. Alvos ≥44px. Em dispositivos sem hover, não depender de hover para descobrir rotas: legenda e bottom sheet são as portas principais.

### 6.5 Animação de crescimento (GSAP + Canvas)
Produção com GSAP (já instalado):
1. **Linha do tempo de entrada (≈1,9s):** `gsap.set(state, {intro: 0})`; `gsap.to(state, {intro: 1, duration: 1.55, ease:"power3.out"})`. Cada rota deriva seu progresso `p = easeOutCubic(clamp((intro·1.55 − 0.17 − i·0.13) / 1.30, 0, 1))` — Melhor cresce primeiro, Pior por último. O canvas é redesenhado no `requestAnimationFrame` com `p` (não usar drawSVG; é Canvas).
2. **Núcleo:** DOM entra com `gsap.fromTo(core, {opacity:0, scale:.86}, {opacity:1, scale:1, duration:.65, ease:"back.out(1.6)"})` enquanto os anéis de pulso expandem (82→140, 3 fases defasadas). O halo e a varredura surgem nos primeiros 0,42–0,75s.
3. **Ramos:** tronco cresce por comprimento de arco; micro-ramos crescem por `t` local (`grow = smooth(clamp((local·4 − seg − .06)/.88))`), sub-ramos começam em 42% do pai, terceiro broto em 64%; brotos surgem com escala após 62% do ramo; desvios de risco entram depois de 48% do tronco; folha floresce nos últimos 7% (pétalas e filamentos).
4. **Rótulos:** aparecem com fade + 8px quando `p > 0,74` (CSS transition 550ms); legenda e inspetor entram juntos com o painel `panelIn`.
5. **Loop ambiente:** varredura 0,05 rad/s; pulso do núcleo (3 anéis, ciclo 6,7s); cintilação dos pólens; leve oscilação das pétalas (sin 0,34·t); órbita tracejada do nó selecionado (0,22 rad/s).
6. **Hover/seleção:** interpolar `vis` por rota (1,0 ativa; 0,20–0,84 nas demais), ripple no nó, anel + órbita no selecionado, anel de score preenchendo em 450ms. GSAP pode animar o objeto de estado (`gsap.to(routeState, {vis: target, duration:.4, ease:"power2.out"})`).
7. **`prefers-reduced-motion: reduce`:** sem intro (tudo em `p=1`), sem partículas em deriva/pulso/oscilação (pólens estáticos com alpha reduzido, anéis em posições fixas), zoom/reset instantâneos, sem rotação do anel pontilhado; botões continuam funcionando.

### 6.6 Acessibilidade (AA)
- Contraste: texto ≥4,5:1; componentes/ícones ≥3:1; nunca cor sozinha para qualidade ou risco.
- Foco visível em tudo que é interativo; canvas focável; rótulos/legenda/etapas são `<button>` reais com `aria-pressed`/`aria-label`; inspetor é `<aside>` com título e atualizações anunciadas de forma controlada (evitar `aria-live` agressivo no container inteiro; usar região `polite` curta para anúncio de troca de rota, ou deixar o foco no botão acionado).
- Canvas tem alternativa: **modo lista** (obrigatório no produto final). Checklist mínima do modo lista:
  - Botão “Ver como lista” / “Ver no mapa” no palco (ícone de lista, `aria-pressed`), trocando o canvas por uma lista ordenada por qualidade: Melhor → Equilibrado → Arriscado → Pior.
  - Cada rota é um `<article>`/`<details>` com: nome da qualidade, score, título, resumo, resultado, as 3 etapas (título, detalhe, impacto), riscos e botão “Selecionar caminho”. O nó central/objetivo aparece no topo como `<h2>` (“Objetivo: Quitar R$ 8.000 em 12 meses”).
  - Mantém inspetor lateral/bottom sheet sincronizado, ordem de tabulação lógica (objetivo → rotas → etapas → ações) e funciona sem JavaScript de Canvas.
  - Em mobile, o modo lista evita a dependência de gestos precisos; o botão fica visível na barra de ferramentas.
- Textos mínimos de 11–12px para conteúdo essencial; alvos de toque ≥44×44px; contraste de foco ≥3:1; `prefers-reduced-motion` respeitado; sem armazenamento de dados financeiros fora do dispositivo; disclaimers visíveis.
- Toasts são `role="status"` com texto curto; nunca bloquear leitores de tela; animações de toast ≤250ms.

---

## 7. O que o Dev precisa fazer (checklist de integração)

1. **Copiar os SVGs** de `docs/design/` para `public/` conforme a tabela da seção 1. Não alterar `src/` nem `public/` a partir do Design — esta entrega é só `docs/design/`.
2. **Favicon + manifest:** adicionar `<link rel="icon">`, `theme-color`, manifest e, se possível, gerar PNGs 180/192/512 a partir de `favicon.svg` para iOS/PWA.
3. **Fontes:** importar os 4 CSS do Fontsource no entrypoint (`fraunces/standard.css`, `fraunces/standard-italic.css`, `manrope`, `jetbrains-mono`) e usar as variáveis `--font-display`, `--font-sans`, `--font-mono` deste guia. Não baixar fontes de CDN.
4. **Tokens:** colar o bloco `:root` (seções 2.1–2.3) em `src/styles/tokens.css` (ou equivalente) e consumir as variáveis; não hardcodar cores de rota fora dos tokens.
5. **Landing:** seguir a grade da seção 5.1; usar o grafo de exemplo como prévia interativa (mesmo modelo de dados de `routes` do relatório) e o CTA “Criar meu mapa grátis”.
6. **Workspace:** implementar o palco + inspetor lateral no desktop e bottom sheet no mobile, com o grafo em Canvas seguindo a seção 6 (mesmos ângulos, raios, cores, ordem de desenho e estados de interação). O protótipo `graph-study.html` pode ser consultado como referência de arte e de funções de geometria, mas não deve ser embedado como iframe nem copiado para `public/`.
7. **Relatório real:** mapear `routes[].id` (`best`, `balanced`, `risky`, `worst`) para as cores/ângulos da tabela; usar `steps[0..2]` nos 3 nós; `outcome`/`outcomeDetail` na flor-folha e na caixa de resultado; `risks` nos desvios tracejados e no bloco “Fique de olho”; `score` no anel; `summary` no inspetor; rótulos curtos derivados de `title`/`outcomeDetail` (com limite de 2 linhas).
8. **Acessibilidade e QA:** implementar modo lista, navegação por teclado, foco visível, `prefers-reduced-motion`, toasts, paywall com foco preso, e testar 320/360/390/768/1024/1280/1440px sem overflow horizontal; rodar também checagem de contraste (AA).
9. **Não importar do estudo:** o HTML do protótipo tem fontes embutidas em base64 (pesado) e dados estáticos do cenário “Quitar R$ 8.000 em 12 meses”; no app, os dados vêm do relatório da IA/fallback demo e as fontes vêm do Fontsource.

---

## 8. Observações e riscos desta rodada

- **Escopo:** o print `graph-study.png` foi gerado do estado atual de `graph-study.html` em viewport 1440×900 (render 2× e redução LANCZOS), sem novas iterações no HTML após o pedido do orquestrador. O protótipo tem 4px de folga vertical residual no inspetor no estado inicial (sem corte de texto ou elemento visível); no app final, manter o respiro ou aplicar o ajuste de `padding-bottom` do inspetor.
- **Fontes:** o protótipo embute apenas o subset latino (inclui acentos e símbolos usados); o logo horizontal usa contornos e não depende de fonte. Em produção, as fontes variáveis completas via Fontsource cobrem o restante.
- **Favicon:** SVG é suportado pelos navegadores modernos; para PWA/iOS, gerar PNGs a partir dele.
- **Canvas:** o protótipo usa `requestAnimationFrame` contínuo (adequado a demonstração). Em produção, considerar cachear camadas estáticas ou pausar o loop quando a aba não estiver visível para economizar CPU; usar GSAP para a linha do tempo e manter o loop apenas para ambiente/interação.
- **Conteúdo:** números e textos do estudo são um cenário ilustrativo coerente com o briefing (objetivo R$ 8.000 em 12 meses; parcelar celular R$ 3.600 em 10x). O app deve sempre exibir os dados e o modo (demo/live) do relatório real, sem promessas de retorno.
- **Imagens/social:** não foi produzido `og-image` 1200×630 nem PNGs de ícone nesta rodada; `graph-study.png` (1440×900) serve como referência visual e pode ser recortado para redes sociais se aprovado.
