<h1 align="center">Nexora</h1>

<p align="center">
  <strong>Veja os caminhos antes de decidir.</strong><br />
  Planejador determinístico de metas que transforma um cenário em um mapa interativo de possibilidades.
</p>

<p align="center">
  <a href="package.json"><img src="https://img.shields.io/badge/vers%C3%A3o-0.1.0-8fd5ff?style=flat-square" alt="Versão 0.1.0" /></a>
  <img src="https://img.shields.io/badge/TypeScript-5.9-3178C6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript 5.9" />
  <img src="https://img.shields.io/badge/Vite-7.3-646CFF?style=flat-square&logo=vite&logoColor=white" alt="Vite 7.3" />
  <img src="https://img.shields.io/badge/Canvas-d3--force-0b7285?style=flat-square" alt="Canvas com d3-force" />
  <img src="https://img.shields.io/badge/sem%20IA%20no%20c%C3%A1lculo-100%25%20local-22c55e?style=flat-square" alt="Sem IA no cálculo e 100% local" />
</p>

| | |
| --- | --- |
| **O que é** | Planejador de metas com grafo interativo de rotas e riscos |
| **Recursos planejados** | Dinheiro (R$) ou tempo de dedicação (horas) |
| **Assuntos** | 10 (veículo, imóvel, viagem, educação, negócio, dívidas, reserva, casamento/evento, tecnologia e investimento) |
| **Mapa** | 62 pontos iniciais, até 110 após três gerações |
| **Stack** | TypeScript, Vite, Canvas, d3-force, GSAP, Three.js e Fontsource |
| **Dados enviados** | Nenhum: cálculo e interface rodam no navegador |
| **Licença do componente gráfico** | MIT (`src/openllm/LICENSE`, ver [Licença e créditos](#licença-e-créditos)) |

## Sumário

- [Capturas de tela](#capturas-de-tela)
- [O que é o Nexora](#o-que-é-o-nexora)
- [Recursos](#recursos)
- [Como funciona](#como-funciona)
- [O grafo de possibilidades](#o-grafo-de-possibilidades)
- [Assuntos, pesos e pontuação](#assuntos-pesos-e-pontuação)
- [Privacidade, limites e o que o app não faz](#privacidade-limites-e-o-que-o-app-não-faz)
- [Tecnologias](#tecnologias)
- [Executar localmente](#executar-localmente)
- [Testes e build](#testes-e-build)
- [Estrutura do projeto](#estrutura-do-projeto)
- [Licença e créditos](#licença-e-créditos)

## Capturas de tela

| Início | Mapa de possibilidades |
| --- | --- |
| ![Tela inicial do Nexora com a chamada "Veja os caminhos antes de decidir" e uma prévia do mapa](docs/screenshots/nexora-inicio.png) | ![Mapa de possibilidades do exemplo Ferrari azul com quatro rotas à esquerda e desvios tracejados à direita](docs/screenshots/nexora-mapa.png) |

<p align="center">
  <img src="docs/screenshots/nexora-mobile.png" alt="Tela inicial do Nexora em celular de 390 px de largura" width="240" />
  <br />
  <sub>Interface responsiva: tela inicial em 390 px de largura.</sub>
</p>

As capturas foram feitas do próprio app em execução local, com dados dos exemplos incluídos.

## O que é o Nexora

O Nexora ajuda a enxergar uma meta como uma decisão com vários caminhos. Em vez de devolver um número solto, ele monta um mapa com **quatro rotas para chegar à meta**, **quatro desvios de risco** e um **Plano B** para cada rota, para você comparar alternativas, prazos e ritmos antes de agir.

O app é determinístico: as mesmas entradas produzem sempre o mesmo mapa. Não usa LLM, não consulta preços, não envia dados e não guarda perfil. A abertura traz uma prévia ilustrativa da árvore. Use **Montar meu cenário** para escolher o assunto e o recurso principal, ou abra um dos exemplos no menu **Exemplos**.

**Para quem:** quem está planejando uma compra grande, uma mudança de carreira, um curso, uma viagem, uma reserva ou um negócio e quer comparar opções com clareza antes de decidir.

## Recursos

- **Dois recursos principais.** Escolha entre **dinheiro (R$)** e **tempo de dedicação (horas)**. No modo financeiro, informe sobra mensal, valor reservado, valor-alvo e custo anual recorrente. No modo de dedicação, informe horas livres por semana, horas já realizadas, esforço total estimado e demanda semanal para manter o resultado.
- **Quatro rotas com estratégias diferentes.** Cada rota aplica uma fração do recurso disponível: **Mais rápida** (100%), **Menor custo** (75%), **Menor risco** (40%) e **Equilibrada** (60%). As estratégias se adaptam à unidade escolhida; perfil e renda informada são apenas contexto.
- **Mapa vivo de possibilidades.** Cada cenário começa com **62 pontos**: partida, objetivo, quatro rotas para a meta à esquerda e quatro caminhos de risco à direita, cada um com destino próprio. Os desvios tracejados indicam consequências possíveis, não previsões.
- **Exploração em três gerações.** O botão **Aumentar opções** amplia os dois lados em três rodadas determinísticas: **62 → 78 → 94 → 110 pontos**. Cada rodada acrescenta 8 pontos de cada lado sem remover as saídas já disponíveis. Também é possível abrir apenas o ramo adicional de uma rota à esquerda antes da primeira rodada.
- **Comparação de rotas.** Um painel mostra as quatro rotas lado a lado com pontuação, sobra usada, aporte, prazo, custo recorrente e desvio de risco. Cada rota tem pontuação ponderada, classificação e um ramo separado de **Plano B**.
- **Pesos ajustáveis.** São 10 assuntos, cada um com pesos editáveis para seis critérios. Um radar mostra os pesos e as notas da rota selecionada; rotas mais bem pontuadas acendem linhas mais fortes.
- **Navegação pelo mapa.** Arraste os pontos ou o fundo, amplie, use a lista, ajuste tamanho e forças na engrenagem ou mude a altura do grafo pelo canto inferior direito. Passe o mouse ou selecione um ponto para destacar suas conexões; o caminho da partida até o ponto selecionado ganha brilho quase branco. **Voltar** retorna ao ponto visitado anteriormente, inclusive após trocar de lado.
- **Teclado e tela cheia.** No mapa, `←` e `→` seguem as ligações, `↑` e `↓` trocam de ramo, `Enter` avança ou explora, `Backspace` volta e `Shift` + setas movem a câmera. **Tela cheia** usa a API nativa e, sem ela, ocupa a janela por CSS.
- **Movimento com controle.** GSAP anima a interface e Three.js acrescenta um campo de estrelas à prévia quando WebGL 2 está disponível. O fundo pausa fora da tela ou quando a aba fica oculta. **Pausar animações** desliga apenas os movimentos decorativos, sem desligar a navegação, e a preferência de movimento reduzido do sistema também é respeitada.

## Como funciona

1. **Descreva o cenário.** Escolha o assunto (ou deixe o app detectar automaticamente pelas palavras-chave da meta) e o recurso principal. A meta é classificada de forma determinística em um dos 10 assuntos.
2. **O cálculo acontece no navegador.** O prazo financeiro é calculado sem juros, inflação ou rendimento. O prazo de dedicação parte das horas restantes divididas pela dedicação semanal e é apresentado em semanas, meses ou anos, sem prever pausas. A renda informada no contexto não é tratada como sobra mensal.
3. **As rotas são pontuadas e ordenadas.** Cada assunto tem pesos para seis critérios. A nota de prazo é recalculada quando os dados necessários foram preenchidos, e as rotas são ordenadas pela pontuação final.
4. **O mapa é gerado.** As mesmas entradas produzem sempre o mesmo mapa. As etapas financeiras distinguem dados ausentes de valores informados; metas em horas mostram ritmo semanal, esforço total e prazo em anos sem linguagem financeira.
5. **Explore e compare.** Selecione pontos, abra os menus **← Meta** e **Risco →**, avance pelas rotas, volte pelo histórico e aumente as opções até três gerações extras.

**Sobre a completude:** quando o app mostra "Dados X%", isso indica quantos dados foram preenchidos, não a chance de alcançar a meta. Valores e horas são estimativas informadas por você e não são verificados nem inventados pelo app.

## O grafo de possibilidades

O mapa usa Canvas e o motor de física e câmera do componente `GraphView` do [OpenLLM Wiki](https://github.com/Gomes-desenv/openllm-wiki), sob licença MIT (aviso preservado em [`src/openllm/LICENSE`](src/openllm/LICENSE)). A integração adapta os grupos às rotas e usa um número fixo de iterações do `d3-force`, sem depender do tempo de animação para assentar o layout.

A estética é de constelação: fundo azul-noite, pontos circulares claros, conexões azuladas discretas e pulso luminoso monocromático. O caminho selecionado fica quase branco e mais brilhante; desvios de risco usam traço tracejado e tom azul-acinzentado, sem arco-íris de cores por rota. Cada rota tem traço, gradiente e pulso próprios. A meta e todos os desfechos sem saída são pontos maiores, com contorno luminoso estático e identificação no modo lista. Na primeira visita, a tela de carregamento acompanha as etapas reais de preparo: fontes, motor do grafo, campo de estrelas e primeiro quadro.

## Assuntos, pesos e pontuação

Os 10 assuntos são: **veículo, imóvel, viagem, educação, abrir negócio, quitar dívidas, reserva de emergência, casamento/evento, tecnologia e investimento**. A classificação usa as palavras-chave do texto da meta ou a escolha manual no formulário.

Cada assunto tem pesos ajustáveis para seis critérios. No modo financeiro, eles incluem custo, prazo, segurança financeira e liquidez; no modo de dedicação, incluem carga semanal, prazo, sustentabilidade e flexibilidade. Qualidade da escolha e impacto pessoal são considerados em ambos.

A pontuação é `Σ(peso × nota) ÷ Σpesos × 100`. Rotas mais bem pontuadas acendem linhas mais fortes, e o painel mostra a classificação e o radar de pesos e notas da rota selecionada. Tudo é regra explícita em código: nada é sorteado e nada é inferido por IA.

## Privacidade, limites e o que o app não faz

- **Sem IA e sem envio de dados.** Não há LLM, telemetria, consulta de preços ou envio de informações para servidores. O cálculo e a interface rodam no navegador.
- **Sem persistência de perfil.** O app não guarda seus dados de perfil. A navegação usa três telas (`#inicio`, `#cenario` e `#mapa`), e o botão **Voltar** do navegador funciona entre elas.
- **Não é uma previsão.** Os desvios tracejados são consequências possíveis, não previsões. O prazo financeiro ignora juros, inflação e rendimento; o prazo de dedicação não prevê pausas.
- **Não valida nem inventa números.** Valores e horas vêm do que você informa. A porcentagem de completude mede dados preenchidos, não probabilidade de sucesso.
- **Exemplos ilustrativos.** O app abre com uma prévia ilustrativa e traz cenários de exemplo no menu **Exemplos** para demonstrar o funcionamento.

## Tecnologias

| Camada | Escolha |
| --- | --- |
| Linguagem | TypeScript 5.9 em modo estrito, com `tsc --noEmit` no build |
| Build e servidor de desenvolvimento | Vite 7.3 |
| Grafo e física | Canvas 2D, `d3-force` e o `GraphView` adaptado do OpenLLM Wiki |
| Animação | GSAP e campo de estrelas opcional com Three.js (WebGL 2) |
| Tipografia | Space Grotesk, Instrument Serif e JetBrains Mono via Fontsource, incluídas localmente |
| Testes | Runner nativo do Node (`node --test`) sobre os módulos de planejamento e do grafo |

## Executar localmente

Requisito: **Node.js 22.12 ou compatível** (o `.nvmrc` fixa `22.12.0`).

```bash
npm ci
npm run dev      # http://127.0.0.1:8000/
npm test
npm run build    # typecheck + build de produção em dist/
npm run preview  # serve o build de produção
```

## Testes e build

```bash
npm test         # 34 testes: cálculo, pesos, rotas, expansões, teclado e trilha luminosa
npm run typecheck
npm run build    # tsc --noEmit && vite build
```

A suíte cobre, entre outros pontos:

- perfil sem orçamento, reserva ou cotação não produz prazo, e os mesmos dados produzem sempre o mesmo resultado;
- dedicação em horas calcula semanas e exibe duração em anos;
- cada geração preserva os ramos, acrescenta 8 pontos de cada lado e para na terceira (62, 78, 94 e 110 pontos);
- as quatro opções por lado terminam em destinos próprios, longe da meta, e expandir uma rota não apaga etapas nem depende da ordem de expansão;
- classificação por palavras-chave, pontuação ponderada e etapas próprias por assunto, com Plano B e faixas ordenadas.

## Estrutura do projeto

```text
nexora/
├── index.html                  # entrada da aplicação e tela de carregamento
├── src/
│   ├── vehicle-app.ts          # telas, estado e interações do planejador
│   ├── vehicle-graph.ts        # construção determinística do mapa de possibilidades
│   ├── vehicle-loader.ts       # etapas reais de carregamento
│   ├── vehicle-motion.ts       # animações com GSAP e respeito a movimento reduzido
│   ├── vehicle-stars.ts        # campo de estrelas opcional com Three.js
│   ├── vehicle-ui.ts           # menus e controles de interface
│   ├── planner.ts              # modos dinheiro/horas, perspectivas e formatação
│   ├── route-steps.ts          # etapas de cada rota e Plan B por assunto
│   ├── topics.ts               # 10 assuntos, critérios, pesos e perfis de rota
│   ├── openllm/                # GraphView adaptado do OpenLLM Wiki (licença MIT)
│   ├── styles.css              # estilos da página e da navegação
│   └── vehicle.css             # estilos do mapa, painéis e formulário
├── test/
│   ├── planner.test.mjs        # testes de cálculo, prazos e determinismo
│   └── vehicle-graph.test.mjs  # testes do grafo, pesos, rotas e expansões
├── docs/screenshots/           # capturas usadas neste README
├── package.json
├── tsconfig.json
└── vite.config.ts              # servidor de desenvolvimento em 127.0.0.1:8000
```

## Licença e créditos

- O componente **GraphView** em [`src/openllm/`](src/openllm/) vem do OpenLLM Wiki e é distribuído sob licença **MIT**; o aviso original está em [`src/openllm/LICENSE`](src/openllm/LICENSE).
- O restante do código original do Nexora neste repositório não possui um arquivo de licença próprio. Se você pretende reutilizar o projeto, fale com o autor.
- Fontes: Space Grotesk, Instrument Serif e JetBrains Mono, empacotadas localmente via Fontsource.
- Construído por **Gabriel Gomes**.
