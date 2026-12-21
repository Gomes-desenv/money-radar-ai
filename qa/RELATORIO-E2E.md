# Relatório E2E — Money Radar AI

- Gerado em: 2026-12-21T09:56:20-03:00 (207.7 s)
- URL: http://127.0.0.1:8000
- Estado do app: **executavel** | modo da API: demo
- Servidor: servidor iniciado pela QA com `npm run dev` (log em qa-artifacts/logs/server.log)

## Resumo

- **58 PASS** / 0 FAIL (0 bloqueados por app incompleto ou cobertura pendente; 0 defeitos confirmados) — total 58 critérios

## Matriz de resultados


### Técnico

| ID | Sev. | Status | Critério | Evidência / motivo |
| --- | --- | --- | --- | --- |
| T-01 | P0 | PASS | npm test passa (contrato, snapshot, demo, API/leads) | pass=18, fail=0; ✔ computeSnapshot trata corte como economia e à vista como impacto único (0.2597ms) / qa-artifacts/logs/npm-test.log |
| T-02 | P0 | PASS | npm run typecheck passa sem erros | arquivos .ts em src/: 21; > money-radar-ai@1.0.0 typecheck / qa-artifacts/logs/npm-run-typecheck.log |
| T-03 | P0 | PASS | npm run build passa e gera dist/ | exit=0; dist/index.html=True; assets=True; arquivos=22 / qa-artifacts/logs/npm-run-build.log |
| T-04 | P0 | PASS | Console limpo (sem pageerror, console.error ou falha de rede inesperada) | 0 erros de console/página/rede inesperados; eventos esperados ignorados: console=1, http=1 |
| T-05 | P2 | PASS | README completo em pt-BR, sem Nexora | README com 13061 caracteres e seções obrigatórias |
| T-06 | P2 | PASS | Prints finais em docs/screenshots (>=5 PNGs, sem nomes Nexora) | landing-desktop.png; mapa-completo.png |

### Landing

| ID | Sev. | Status | Critério | Evidência / motivo |
| --- | --- | --- | --- | --- |
| L-01 | P0 | PASS | Landing carrega; marca Money Radar AI; hero com CTAs 'Criar meu mapa grátis' e 'Ver mapa de exemplo' | header: Money Radar AI Como funciona O que a IA vê Privacidade Planos Dúvidas Criar meu mapa grátis; h1: Descubra o que acontece se você gastar assim. / qa-artifacts/screenshots/01-landing-1440.png |
| L-02 | P1 | PASS | Seções de valor: prévia do grafo, como funciona em 3 passos, o que a IA vê, comparativo melhor x pior, privacidade, FAQ, footer | FAQ: 7 perguntas em <details>; seções de valor localizadas; footer com aviso |
| L-03 | P1 | PASS | Planos Grátis x Pro, R$ 19,90/mês, aviso sem cobrança real; CTA de plano abre captura | modal aberto pelo CTA 'Quero o Pro' / qa-artifacts/screenshots/01b-landing-modal-pro.png |
| L-04 | P1 | PASS | Prévia do grafo na landing renderiza pixels não vazios e expõe interação | prévia canvas 572x438; pixels: desvio=22.45, cores=583, não-fundo=0.7632, média=232.34, escuros=0.001; interação: cursor=grab, pointer-events=auto, co / qa-artifacts/screenshots/01c-landing-preview-grafo.png |
| L-05 | P1 | PASS | Identidade visual: tema claro, Fraunces + Manrope locais, símbolo próprio, favicon, scrollbar estilizada | favicon: http://127.0.0.1:8000/favicon.svg (200, 1041 bytes); theme-color: #F6F1E6 |
| L-06 | P2 | PASS | Metadados: title <=60 com marca, meta description 50-160, lang pt-BR | title (49): 'Money Radar AI — veja os caminhos antes de gastar'; description (149): 'Descubra o que acontece se você gastar assim: a IA lê seus número |
| L-07 | P2 | PASS | Recursos locais (zero hosts externos) e peso inicial <= 2,5 MB | transferência inicial: 1595163 bytes (1.60 MB) em 37 recursos; hosts={'127.0.0.1:8000': 36}; todos os recursos são da mesma origem |

### Wizard

| ID | Sev. | Status | Critério | Evidência / motivo |
| --- | --- | --- | --- | --- |
| W-01 | P0 | PASS | CTA abre wizard de 6 passos com progresso, Voltar e 'Usar exemplo completo' | indicador de progresso: texto=True, dom=True; wizard aberto via teclado; controles=3; 'Usar exemplo completo' / qa-artifacts/screenshots/02-wizard-inicio.png |
| W-02 | P0 | PASS | Preenchimento manual completo dos 6 passos com máscara BRL e avanço até a revisão | passos preenchidos: [1, 2, 3, 4, 5, 6]; valores lidos de volta: {"goalTitle": "Quitar R$ 8.000 do cartão", "goalAmount": "R$ 8.000,00", "goalMonths":  |
| W-03 | P1 | PASS | Revisão: resumo em cartões, editar respostas, aviso de privacidade e botão 'Gerar meu mapa com IA' | resumo: objetivo presente=True; cartões com valores=6; editar=True / qa-artifacts/screenshots/03-wizard-revisao.png |
| W-04 | P0 | PASS | Geração: tela de carregamento com etapas, modo demo sinalizado, mapa abre em <=45s e salva localmente | status=ready; tempo=3.3s; via=manual; etapas=['lendo', 'investigando', 'cultivando', 'destacando']; overlay=True; erro_observado=False; tela final: ti / qa-artifacts/screenshots/04-mapa-1440.png |
| W-05 | P1 | PASS | Erro da API: mensagem visível + 'Tentar novamente' e retry recupera o mapa | requisições a /api/analyze interceptadas: 1; erro visível=True; mensagem de erro: 'O QUE ACONTECEU Falha simulada pela QA. Seus dados continuam preenc / qa-artifacts/screenshots/w05-erro-api.png; qa-artifacts/screenshots/11b-w05-apos-retry. |

### Mapa

| ID | Sev. | Status | Critério | Evidência / motivo |
| --- | --- | --- | --- | --- |
| M-01 | P0 | PASS | Cabeçalho do mapa: marca, pílula 'Objetivo: ...', Meus mapas, Novo teste e selo Pro | header (sticky): Money Radar AI OBJETIVO Quitar R$ 8 mil Meus mapas 1 Novo teste Seja Pro / qa-artifacts/screenshots/04-mapa-1440.png |
| M-02 | P0 | PASS | Palco do grafo: canvas visível, pixels não vazios, tema claro e área dominante no desktop | grafo canvas 846x534; aria='Mapa de caminhos até Quitar R$ 8 mil. Use as setas para navegar entre rotas e etapas, Enter para selecionar, mais e menos  / qa-artifacts/screenshots/04b-grafo-canvas.png |
| M-03 | P1 | PASS | Cabeçalho fixo e objetivo sempre visível após rolagem | cabeçalho fixo após rolagem: top=0, position=sticky, texto='Money Radar AI OBJETIVO Quitar R$ 8 mil Meus mapas 1 Novo teste Seja Pro' |
| M-04 | P0 | PASS | Selecionar rota/etapa abre painel com título, qualidade, pontuação, resumo, resultado, etapas, riscos e ações | painel aberto por 'Melhor 90 Ver Melhor caminho' (372x610 px; 970 chars); campos verificados: título, qualidade, pontuação, resumo, resultado, etapas  / qa-artifacts/screenshots/05-painel-rota-1440.png; qa-artifacts/screenshots/05b-painel-e |
| M-05 | P0 | PASS | Alternar Melhor caminho <-> Pior caminho no painel atualiza o conteúdo | clique em 'Pior Pior caminho (10/100)' abriu 'Manutenção do cenário atual' com pontuação 10; clique em 'Melhor Melhor caminho (90/100)' voltou a 'Foco / qa-artifacts/screenshots/05c-painel-pior.png |
| M-06 | P0 | PASS | Modo lista acessível: 4 rotas, 12 etapas, seleção por teclado e volta ao grafo | modo lista ativado por 'Lista'; conteúdo da lista: títulos/qualidades das 4 rotas; etapas 12/12 / qa-artifacts/screenshots/06-modo-lista-1440.png; qa-artifacts/screenshots/06b-lista-teclado-painel.png |
| M-07 | P1 | PASS | Seções obrigatórias abaixo do palco presentes e preenchidas (insights, causas como hipóteses, cenário, comparação, pergunta, aviso) | conteúdo demo: insights 4/4, causas 3/3, cenário 4/4, comparação 3/3, plano 8/8 / qa-artifacts/screenshots/04d-mapa-completo-1440.png |
| M-08 | P1 | PASS | Controles de zoom (+/-/enquadrar, roda, duplo clique) existem e alteram a visualização sem erro | controles encontrados: {'in': 'Aumentar zoom Aumentar zoom (+)', 'out': 'Diminuir zoom Diminuir zoom (−)', 'fit': 'Enquadrar mapa Enquadrar (0)'}; bot |
| M-09 | P2 | PASS | Exportar/PDF aciona impressão e 'Copiar resumo' copia texto útil sem dados sensíveis na URL | copiar resumo: 1995 caracteres via 'Copiar resumo Copiar resumo em texto (Pro)'; window.print() chamado 1x via 'Exportar / Imprimir Exportar ou imprim / qa-artifacts/screenshots/11-exportar-copiar.png |
| M-10 | P2 | PASS | 'Reavaliar meu mapa' abre o wizard com os dados anteriores preenchidos | wizard reabriu no passo 6 (Revisão) com os dados preenchidos; 'Editar objetivo' abriu o passo 1; wizard reaberto: goalTitle='Quitar R$ 8.000 do cartão / qa-artifacts/screenshots/13-reavaliar-prefilled.png; qa-artifacts/screenshots/13b-reava |

### Persistência

| ID | Sev. | Status | Critério | Evidência / motivo |
| --- | --- | --- | --- | --- |
| P-01 | P0 | PASS | Plano de 30 dias: 6-8 tarefas com checkboxes; marcar persiste após reload | plano: 8 tarefas; nomes: ['Mapear gastos variáveis Anotar cada centav', 'Congelar o cartão Remover o cartão de apps', 'Cortar desperdícios Cancelar as / qa-artifacts/screenshots/07-plano-1440.png; qa-artifacts/screenshots/07b-plano-secao.pn |
| P-02 | P1 | PASS | Restauração automática do último mapa ao recarregar, sem clique | após reload o último mapa abriu automaticamente, sem clique |
| P-03 | P2 | PASS | Conclusão do plano: 100% + comemoração discreta e estado persistido | progresso final={'nums': ['8 de 8', '100%'], 'ariaNow': '8', 'fill': 'width: 100%;'}; comemoração detectada=True; conclusão do plano persistiu após no / qa-artifacts/screenshots/07c-plano-concluido-1440.png |
| P-04 | P0 | PASS | Meus mapas: lista com objetivo, data, cenário, abrir e excluir | modal Meus mapas: 1 item(ns); abrir=1; excluir=1; texto='SEU HISTÓRICO NESTE NAVEGADOR  Meus mapas  Abra um mapa para continuar de onde parou. O progr / qa-artifacts/screenshots/08-meus-mapas-1440.png |
| P-05 | P2 | PASS | Excluir mapa em Meus mapas remove do histórico local | mapas no localStorage: antes=1, depois=0; hash=#/; UI atualizada=True / qa-artifacts/screenshots/12-mapa-excluido.png |

### Pro/Leads

| ID | Sev. | Status | Critério | Evidência / motivo |
| --- | --- | --- | --- | --- |
| PRO-01 | P1 | PASS | Paywall suave: Grátis x Pro no mapa, bloqueio sem esconder grafo, 'Desbloquear tudo' abre modal | paywall: 4/5 benefícios citados; CTA 'Quero o Pro' abriu modal 560x868 / qa-artifacts/screenshots/09-modal-pro-1440.png |
| PRO-02 | P1 | PASS | Modal Pro: benefícios, preço, aviso sem cobrança, e-mail rotulado, validação de e-mail inválido | e-mail inválido: erro visível=True; anunciável=True; POSTs extras=0; botão 'Quero minha vaga'; sem consentimento: erro visível=True (anunciável=True); / qa-artifacts/screenshots/09-modal-pro-1440.png |
| PRO-03 | P0 | PASS | Lead: POST /api/leads 201, confirmação na UI, payload só email/goal/source, gravação local sanitizada | lead: POST /api/leads -> HTTP 201, body ok=True, payload keys=['consent', 'email', 'interest', 'source'], email=qa+e2e+20261221095408@exemplo.com; dat / qa-artifacts/screenshots/09b-modal-pro-sucesso.png |
| PRO-04 | P1 | PASS | Ativar modo Pro de demonstração local funciona, desbloqueia recursos e persiste após reload | ativação: clicou='Ativar demonstração Pro e explorar tudo'; indicador visível=True; flag local=True; chaves com pro=['moneyradar.v1.pro']; persistiu a / qa-artifacts/screenshots/10-pro-ativo-1440.png |

### Responsivo

| ID | Sev. | Status | Critério | Evidência / motivo |
| --- | --- | --- | --- | --- |
| R-320 | P0 | PASS | 320 px: landing e mapa sem overflow horizontal; header/objetivo/CTAs visíveis; painel cabe na viewport | landing 320x640: overflow topo=0px, fim=0px; CTA na 1ª dobra=2; mapa 320x640: overflow topo=0px, fim=0px; cabeçalho/objetivo visível=True / qa-artifacts/screenshots/landing-320.png; qa-artifacts/screenshots/mapa-320.png; qa-artifacts/screen |
| R-360 | P1 | PASS | 360 px: landing e mapa sem overflow horizontal | landing 360x740: overflow topo=0px, fim=0px; CTA na 1ª dobra=2; mapa 360x740: overflow topo=0px, fim=0px; cabeçalho/objetivo visível=True / qa-artifacts/screenshots/landing-360.png; qa-artifacts/screenshots/mapa-360.png |
| R-390 | P0 | PASS | 390 px: landing e mapa sem overflow horizontal; painel mobile cabe na viewport | landing 390x844: overflow topo=0px, fim=0px; CTA na 1ª dobra=2; mapa 390x844: overflow topo=0px, fim=0px; cabeçalho/objetivo visível=True / qa-artifacts/screenshots/landing-390.png; qa-artifacts/screenshots/mapa-390.png; qa-artifacts/screen |
| R-768 | P1 | PASS | 768 px: landing e mapa sem overflow horizontal | landing 768x1024: overflow topo=0px, fim=0px; CTA na 1ª dobra=3; mapa 768x1024: overflow topo=0px, fim=0px; cabeçalho/objetivo visível=True / qa-artifacts/screenshots/landing-768.png; qa-artifacts/screenshots/mapa-768.png |
| R-1024 | P1 | PASS | 1024 px: landing e mapa sem overflow horizontal | landing 1024x768: overflow topo=0px, fim=0px; CTA na 1ª dobra=3; mapa 1024x768: overflow topo=0px, fim=0px; cabeçalho/objetivo visível=True / qa-artifacts/screenshots/landing-1024.png; qa-artifacts/screenshots/mapa-1024.png |
| R-1280 | P2 | PASS | 1280 px: landing e mapa sem overflow horizontal | landing 1280x800: overflow topo=0px, fim=0px; CTA na 1ª dobra=3; mapa 1280x800: overflow topo=0px, fim=0px; cabeçalho/objetivo visível=True / qa-artifacts/screenshots/landing-1280.png; qa-artifacts/screenshots/mapa-1280.png |
| R-1440 | P1 | PASS | 1440 px: landing e mapa sem overflow horizontal; palco do grafo dominante | landing 1440x900: overflow topo=0px, fim=0px; CTA na 1ª dobra=4; mapa 1440x900: overflow topo=0px, fim=0px; cabeçalho/objetivo visível=True / qa-artifacts/screenshots/landing-1440.png; qa-artifacts/screenshots/mapa-1440.png |

### Acessibilidade

| ID | Sev. | Status | Critério | Evidência / motivo |
| --- | --- | --- | --- | --- |
| A-01 | P1 | PASS | Estrutura semântica: lang pt-BR, 1 h1 visível, landmarks, imagens com alt, botões/links nomeados | lang=pt-BR; h1='Descubra o que acontece se você gastar assim.'; landmarks={'header': 18, 'main': 1, 'footer': 1, 'nav': 2}; imagens com alt; 0 interat |
| A-02 | P1 | PASS | Formulários rotulados (wizard e modal Pro) e erros anunciáveis | controles auditados em: modal-pro, wizard-passo-1, wizard-passo-2, wizard-passo-3, wizard-passo-4, wizard-passo-5; nenhum sem rótulo; erro inválido an |
| A-03 | P0 | PASS | Foco visível ao navegar por Tab na landing | 14 elementos focados via Tab com outline/box-shadow visível: O Money Radar AI diz ond, Preciso conectar minha c, Os meus números ficam sa, A análise é |
| A-04 | P1 | PASS | Teclado: Tab+Enter abre wizard, modo lista opera com Enter/Espaço, Esc fecha modal e devolve foco | Tab+Enter abriu o wizard ('Criar meu mapa grátis', 11 Tabs); teclado na lista: Enter em 'Ver este caminho no grafo' (balanced) abriu o painel e voltou |
| A-05 | P1 | PASS | Contraste AA (>=4,5:1 normal; >=3:1 grande) em textos/botões principais | 320 elementos de texto medidos (landing+mapa); 0 falhas; 199 ignorados por gradiente/imagem/transparência (revisão manual nos prints) |
| A-06 | P1 | PASS | prefers-reduced-motion: sem animações longas, landing e mapa legíveis/operáveis | landing: reduce=True; long running=0; cssLong=0; h1 opacity=1; mapa: grafo renderizado; pixels: desvio=18.02, cores=533, não-fundo=0.715, média=229.74 / qa-artifacts/screenshots/reduced-motion-landing.png; qa-artifacts/screenshots/reduced-m |
| A-07 | P2 | PASS | Alvos de toque no mobile 390: CTAs primários >=44px, botões só ícone >=40x40 | 17 CTAs/botões de cabeçalho/ícones avaliados em 390px com toque (pointer coarse=True/True); todos >=44px (primários/cabeçalho) ou >=40x40 (ícones) |

### Segurança/Conteúdo

| ID | Sev. | Status | Critério | Evidência / motivo |
| --- | --- | --- | --- | --- |
| S-01 | P0 | PASS | Identidade limpa: sem Nexora/planner/openllm/vehicle-app em DOM, título, meta, HTML ou recursos; package name money-radar-ai | 0 termos proibidos em DOM/título/meta/favicon/recursos/URL; package.json name='money-radar-ai' |
| S-02 | P1 | PASS | Copy honesta: sem depoimentos/prova fabricada, contadores falsos, urgência falsa, promessa de retorno ou emoji foguete | 0 padrões de copy desonesta encontrados em landing + mapa (sem depoimentos, contadores, urgência, promessa de retorno ou 🚀) |
| S-03 | P1 | PASS | Aviso de educação financeira (footer e mapa) e causas como hipóteses, não diagnósticos | landing: aviso no footer presente; mapa: disclaimer presente=True; hipóteses: 'Lembrete: causas são hipóteses, não diagnósticos. Você conhece sua vida |
| S-04 | P1 | PASS | Privacidade na coleta: sem CPF/senha/cartão, sem checkout real, avisos no wizard e planos | controles auditados=26; nenhum campo pede CPF/senha/cartão/dados bancários; privacidade na landing e no wizard confirmadas; aviso de cobrança real pre |
| S-05 | P1 | PASS | Dados fora da URL/hash; rede só mesma origem e POSTs apenas para /api/analyze e /api/leads | URL final=http://127.0.0.1:8000/#/mapa; hosts externos=0; POSTs observados={'/api/analyze': 3, '/api/leads': 1}; nenhuma query string com dados financ |
| S-06 | P0 | PASS | XSS refletido em objetivo/notas não executa no wizard/revisão | XSS refletido neutralizado: window.__xss=None; img injetado=0; texto literal exibido=True; payloads testados em objetivo (<img onerror>) e notas (<scr / qa-artifacts/screenshots/xss-revisao.png |
| S-07 | P0 | PASS | XSS armazenado em localStorage adulterado não executa e não injeta elementos | localStorage adulterado em 'moneyradar.v1.maps' (1 mapa[s]); após reload: status=ready, hash=#/mapa; texto literal exibido=True / qa-artifacts/screenshots/xss-armazenado.png |

## Estado observado na execução

- `keyboard_open`: True
- `keyboard_open_name`: Criar meu mapa grátis
- `keyboard_open_tabs`: 11
- `wizard_opened`: True
- `wizard_privacy_ok`: True
- `review_has_edit`: True
- `gen_first_status`: ready
- `used_example`: False
- `generation_elapsed`: 3.3
- `map_ready`: True
- `demo_banner`: True
- `storage_keys`: ['moneyradar.v1.active', 'moneyradar.v1.maps']
- `list_keyboard_ok`: True
- `list_keyboard_note`: Enter em 'Ver este caminho no grafo' (balanced) abriu o painel e voltou ao grafo
- `pro_modal`: {'found': True, 'area': 486080, 'text': 'Money Radar Pro\nVeja seu mapa até o fim\n\nO plano grátis mostra o mapa e o diagnóstico principal. O Pro transforma o caminho em rotina — e libera o aprofundamento de todas as rotas.\n\nPREÇO PREVISTO\nR$ 19,90/mês quando o Pro abrir · nesta versão não há co
- `pro_cta`: Quero o Pro
- `invalid_email_announced`: True
- `consent_required_ok`: True
- `consent_error_announced`: True
- `consent_checked_before_submit`: True
- `lead_email`: qa+e2e+20261221095408@exemplo.com
- `lead_status`: 201
- `lead_payload_keys`: ['consent', 'email', 'interest', 'source']
- `pro_activated`: True
- `pro_active_visible`: True
- `pro_flag_storage`: True
- `pro_act_name`: Ativar demonstração Pro e explorar tudo
- `reload_restore`: {'auto': True, 'status_final': 'ready', 'via_click': False, 'ready': True}
- `plan_result`: {'toggled': [True, True], 'before': [False, False], 'progress_before': {'nums': ['0 de 8', '0%'], 'ariaNow': '0', 'fill': 'width:0%'}, 'progress_mid': {'nums': ['2 de 8', '25%'], 'ariaNow': '2', 'fill': 'width: 25%;'}, 'after_reload': [True, True, False, False]}
- `pro_after_reload`: {'flag': True, 'visible': True}
- `copied_summary`: MONEY RADAR AI — RESUMO DO MAPA
Objetivo: Quitar R$ 8 mil
Gerado em: 21 de dez de 2026, 09:53 (modo demonstração)

Veredito: O ritmo atual precisa de ajustes para atingir o objetivo
Para quitar a dívida em 12 meses, seriam necessários R$ 666,67 por mês. Com a sobra atual de R$ 170, falta um ajuste d
- `escape_modal_ok`: True
- `escape_focus_return`: True
- `mobile_panel_320`: {'ok': True, 'rect': {'left': 17, 'top': 567, 'right': 303, 'bottom': 966}}
- `mobile_panel_390`: {'ok': True, 'rect': {'left': 17, 'top': 561, 'right': 373, 'bottom': 1034}}
- `touch_media_landing`: {'coarse': True, 'fine': False, 'touch': 1, 'w': 390}
- `touch_media_mapa`: {'coarse': True, 'touch': 1, 'w': 390}

## Prints

- `qa-artifacts/screenshots/01-landing-1440.png`
- `qa-artifacts/screenshots/01b-landing-modal-pro.png`
- `qa-artifacts/screenshots/01c-landing-preview-grafo.png`
- `qa-artifacts/screenshots/02-wizard-inicio.png`
- `qa-artifacts/screenshots/02-wizard-passo1.png`
- `qa-artifacts/screenshots/03-wizard-revisao.png`
- `qa-artifacts/screenshots/04-mapa-1440.png`
- `qa-artifacts/screenshots/04b-grafo-canvas.png`
- `qa-artifacts/screenshots/04d-mapa-completo-1440.png`
- `qa-artifacts/screenshots/zoom-base.png`
- `qa-artifacts/screenshots/zoom-in.png`
- `qa-artifacts/screenshots/zoom-roda.png`
- `qa-artifacts/screenshots/zoom-duplo-clique.png`
- `qa-artifacts/screenshots/05-painel-rota-1440.png`
- `qa-artifacts/screenshots/05b-painel-elemento.png`
- `qa-artifacts/screenshots/05c-painel-pior.png`
- `qa-artifacts/screenshots/06-modo-lista-1440.png`
- `qa-artifacts/screenshots/06b-lista-teclado-painel.png`
- `qa-artifacts/screenshots/09-modal-pro-1440.png`
- `qa-artifacts/screenshots/09b-modal-pro-sucesso.png`
- `qa-artifacts/screenshots/10-pro-ativo-1440.png`
- `qa-artifacts/screenshots/07-plano-1440.png`
- `qa-artifacts/screenshots/07b-plano-secao.png`
- `qa-artifacts/screenshots/07c-plano-concluido-1440.png`
- `qa-artifacts/screenshots/11-exportar-copiar.png`
- `qa-artifacts/screenshots/08-meus-mapas-1440.png`
- `qa-artifacts/screenshots/13-reavaliar-prefilled.png`
- `qa-artifacts/screenshots/13b-reavaliar-editar-objetivo.png`
- `qa-artifacts/screenshots/12-confirmar-exclusao.png`
- `qa-artifacts/screenshots/12-mapa-excluido.png`
- `qa-artifacts/screenshots/w05-erro-api.png`
- `qa-artifacts/screenshots/11b-w05-apos-retry.png`
- `qa-artifacts/screenshots/xss-revisao.png`
- `qa-artifacts/screenshots/xss-armazenado.png`
- `qa-artifacts/screenshots/landing-320.png`
- `qa-artifacts/screenshots/mapa-320.png`
- `qa-artifacts/screenshots/mapa-320-painel.png`
- `qa-artifacts/screenshots/landing-360.png`
- `qa-artifacts/screenshots/mapa-360.png`
- `qa-artifacts/screenshots/landing-390.png`
- `qa-artifacts/screenshots/mapa-390.png`
- `qa-artifacts/screenshots/mapa-390-painel.png`
- `qa-artifacts/screenshots/landing-768.png`
- `qa-artifacts/screenshots/mapa-768.png`
- `qa-artifacts/screenshots/landing-1024.png`
- `qa-artifacts/screenshots/mapa-1024.png`
- `qa-artifacts/screenshots/landing-1280.png`
- `qa-artifacts/screenshots/mapa-1280.png`
- `qa-artifacts/screenshots/landing-1440.png`
- `qa-artifacts/screenshots/mapa-1440.png`
- `qa-artifacts/screenshots/reduced-motion-landing.png`
- `qa-artifacts/screenshots/reduced-motion-mapa.png`
- `qa-artifacts/screenshots/reduced-motion-grafo.png`

## Próximos passos

- Reprocessar com `python qa/e2e_money_radar.py --skip-static` após a integração do frontend.
- Critérios marcados como bloqueados por cobertura pendente devem ser implementados/reexecutados no follow-up.
