# Money Radar AI — monetização, retenção e eficiência

> Documento de produto. Explica o que já está implementado no site e o que fica como próximo passo comercial. Nada aqui autoriza cobrança real nesta versão.

## 1. Proposta de valor

**Promessa:** “Descubra o que acontece se você gastar assim. E qual caminho realmente leva você ao seu objetivo.”

O Money Radar AI não é mais um chat financeiro nem uma planilha. Ele entrega três coisas que fazem a pessoa voltar e indicar para alguém:

1. **diagnóstico visual e imediato** do que a IA percebe nos números;
2. **mapa em árvore navegável** com o objetivo no centro, o melhor e o pior caminho lado a lado;
3. **plano de 30 dias acionável**, com progresso salvo.

O ativo de retenção é o próprio mapa: ele fica salvo no navegador, aparece a um clique no cabeçalho e pode ser reaberto, reavaliado e comparado.

## 2. Modelo de receita recomendado

| Camada | O que entrega | Preço inicial sugerido | Papel no funil |
| --- | --- | --- | --- |
| **Grátis** | Raio-x completo, mapa visual, diagnóstico, insights, causas prováveis e resumo navegável das quatro rotas | R$ 0 | Aquisição e encantamento. A pessoa precisa sentir o “uau” do grafo sem pagar |
| **Pro mensal** | Até 10 mapas por mês (uso justo), plano de 30 dias completo, comparação aprofundada, exportar/imprimir e histórico para acompanhar a evolução | **R$ 19,90/mês** | Receita recorrente principal |
| **Diagnóstico avulso** (teste futuro) | Um diagnóstico aprofundado com plano completo, sem assinatura | R$ 29,90 a R$ 39,90 | Validar disposição a pagar antes de escalar anúncios |
| **Licença B2B** (fase posterior) | Marca branca para contadores, planejadores financeiros, cooperativas, escolas e RH | R$ 297 a R$ 1.500/mês + setup | Ticket alto e receita previsível |

### Por que começar pelo Pro a R$ 19,90/mês

- **Eficiência:** cada análise ao vivo custa poucos centavos de dólar em modelo rápido (Gemini Flash Lite). A margem bruta é alta quando o uso é limitado por plano.
- **Ancoragem:** R$ 19,90 é menos que um delivery mensal e mais fácil de aprovar do que uma consultoria de R$ 300. O valor percebido vem do mapa e do plano, não de horas de conversa.
- **Recorrência:** o gatilho natural é a revisão mensal (“meu mapa mudou?”). Assinar só faz sentido se o plano continuar vivo entre uma visita e outra.
- **Escalabilidade:** sem custo de servidor pesado. O backend é um único Node com endpoints leves e o frontend é estático.

### Regra de ouro do paywall

O usuário grátis precisa sair encantado, não frustrado. Por isso o **grafo, o diagnóstico e o resumo das quatro rotas ficam livres**. O Pro desbloqueia profundidade e continuidade: plano de 30 dias completo, exportação, comparação detalhada e até 10 mapas por mês (uso justo). Reavaliar com os mesmos dados continua gratuito. Bloquear o grafo mataria a viralidade e a vontade de voltar.

## 3. Loops de retenção implementados

1. **Mapa sempre à mão:** último relatório restaurado automaticamente e histórico “Meus mapas” no cabeçalho do workspace.
2. **Exploração com recompensa:** hover acende o caminho até o objetivo, clique abre o detalhe da rota, botões pulam direto do melhor para o pior caminho. Cada clique entrega uma descoberta.
3. **Plano de 30 dias com progresso:** tarefas por semana com checkbox persistido. O progresso vira motivo concreto para voltar.
4. **Pergunta de acompanhamento:** a IA devolve uma pergunta que ajudaria a afiar o diagnóstico, com CTA para refazer o raio-x.
5. **Exportar/copiar resumo:** a pessoa leva o mapa para a conversa com o parceiro(a), o contador ou o grupo de amigos, gerando indicação orgânica.
6. **Captura de interesse do Pro:** modal coleta e-mail com consentimento explícito (checkbox não pré-marcado) em `/api/leads`, sem pedir dados financeiros. O registro guarda apenas e-mail, origem, interesse, consentimento, versão do aviso e data, com deduplicação por e-mail e retenção padrão de 12 meses (`npm run purge:leads`). Em produção, esse arquivo deve virar integração com CRM/ferramenta de e-mail.

## 4. Aquisição e conteúdo

- **Gancho principal:** “Se você comprar isso agora, o que acontece com a sua meta?” O simulador de gasto é compartilhável e rende vídeos curtos com o grafo se abrindo.
- **Conteúdo orgânico:** prints do antes/depois do mapa, melhores e piores caminhos de exemplos reais e anônimos, “o que a IA viu que eu não tinha percebido”.
- **Parcerias:** criadores de finanças pessoais focados em renda média e contadores podem usar o mapa como ferramenta de conversa com clientes.
- **SEO de intenção:** “por que meu dinheiro não sobra”, “simular compra parcelada”, “quitar cartão em 12 meses”.
- **Sem prova social fabricada:** não há depoimentos, contadores de usuários ou urgência falsa no site. A prova é o próprio mapa de exemplo e a qualidade do diagnóstico.

## 5. Métricas que importam

| Etapa | Métrica | Meta inicial de aprendizado |
| --- | --- | --- |
| Aquisição | visitante → inicia o raio-x | acompanhar semanalmente; otimizar promessa e CTA |
| Ativação | inicia → gera o mapa | quanto mais perto de 50%, mais claro está o valor |
| Encantamento | clica em pelo menos um ramo do grafo | interação com o grafo é sinal de valor percebido |
| Retenção | volta em 7 dias / conclui tarefa do plano | mede se o plano de 30 dias funciona |
| Receita | mapa grátis → interesse no Pro | validar preço com 20 a 50 entrevistas antes de ligar checkout real |

O contador de leads atual é local (`data/leads.jsonl`). Para operar de verdade, conectar formulário a e-mail transacional e painel simples. Nenhum dado financeiro do raio-x é enviado ao endpoint de leads: o registro tem apenas e-mail, origem, interesse, consentimento, versão do aviso e data. A retenção padrão é de 12 meses (`npm run purge:leads`); para exclusão a pedido do titular, remova a linha correspondente ao e-mail.

## 6. Eficiência de IA e custo

- Modelo padrão **Gemini 3.1 Flash Lite** via API REST, com `responseMimeType: application/json`, chave no cabeçalho e limite de saída de 8.000 tokens.
- Em geral uma única chamada por análise. Há uma nova tentativa corretiva quando o JSON, o contrato ou a copy falham (até 3 chamadas no total se o modelo reincidir; na última, termos alarmistas remanescentes são suavizados pelo servidor). Erros de rede/429/5xx têm no máximo uma segunda tentativa com espera curta. Timeout e bloqueio do provedor não são repetidos.
- Limites configuráveis no backend: janela por IP (padrão 8 análises a cada 10 min, válida também no demo), teto diário por IP (12), teto diário global (200) e concorrência máxima (3) no modo ao vivo, e corpo máximo de 32 KB. O dia do teto vira à meia-noite de Brasília. Respostas 429/503 trazem `Retry-After`.
- Cache da demonstração em memória; nenhuma chamada de IA é feita para `GET /api/demo-report.json` estático.
- Logs de erro trazem apenas código, tentativas, tokens e status (nunca a entrada do usuário). Com tráfego maior, usar o modelo maior apenas em reavaliações do Pro se necessário e medir tokens por análise.

## 7. Próximos passos comerciais (fora do escopo desta entrega)

1. Integrar meio de pagamento (Pix/cartão) e autenticação para o Pro real.
2. Integrar `data/leads.jsonl` (que já registra consentimento explícito) a um e-mail/CRM e agendar a purga periódica de 12 meses (`npm run purge:leads`).
3. Rodar piloto pago com 10 a 20 pessoas e medir disposição a pagar.
4. Testar o diagnóstico avulso a R$ 29,90 como oferta de entrada.
5. Levar o mapa para WhatsApp/PDF compartilhável e estudar plano white label para contadores.
