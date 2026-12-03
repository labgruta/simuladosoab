# Simulados OAB

Simulador online da 1ª fase do Exame de Ordem, com as questões oficiais de 46 provas (Exame 2010.2 ao 47º) separadas por matéria, e treino da peça cabível da 2ª fase (Direito Civil). O modo Redigir peça oferece 15 casos de Direito Civil. O Cloudflare Worker entrega o editor e corrige a cópia enviada.

## 1ª fase: simulados

- 3.656 questões nos sorteios, em 20 matérias.
- Escolha até 3 matérias, ou use os botões de grupo: todas as matérias (prova completa na proporção da OAB), Estatuto da OAB e Código de Ética, mais recorrentes, recorrência média, menos recorrentes.
- Simulados de 10, 20, 40 ou 80 questões, com questões de todas as provas, do XXIII Exame em diante ou só do formato atual (38º em diante).
- Opção "só temas mais recorrentes": usa apenas questões dos assuntos que mais caíram em cada matéria.
- Cada clique em "Sortear simulado" monta uma prova nova, evitando repetir questões de sorteios recentes e, se a opção estiver marcada (padrão), dando prioridade às questões ainda não respondidas.
- "Baixar prova em PDF": sorteia uma prova e baixa o PDF com o gabarito na última página, sempre em preto no branco, na Fonte OAB e com a entrelinha da prova. Diagramação "igual à prova da OAB" (2 colunas, corpo 9, fios e justificação do caderno) ou "personalizado" (1 a 3 colunas, corpo 9 a 12). Usa jsPDF, carregado do cdnjs só nessa hora.
- Modo prova (gabarito no final) ou modo estudo (resposta a cada questão), cronômetro opcional no ritmo da OAB.
- Aparência ajustável na tela inicial e, a qualquer momento (inclusive durante o simulado), pelo ícone de formatação no alto da tela: 6 fontes (Fonte OAB, a padrão, com as medidas da Calibri dos cadernos; iA Writer Duo, Atkinson Hyperlegible, Lexend, Literata, Lora), embarcadas em `fonts/`, e 8 combinações de cor de fundo e texto.
- Correção com desempenho por matéria, comparação com a nota de corte (50% de acertos), histórico, "sortear outro simulado" com a mesma configuração e opção de refazer as questões erradas.
- Avisos de mudança na lei: a questão cuja resposta oficial deixou de valer não entra nos sorteios. A que continua valendo, mas com outro fundamento, traz um aviso depois da resposta, na revisão do resultado e no gabarito do PDF. Os avisos ficam em `ferramentas/dados/notas.json`.
- "Correção em PDF" em cada simulado do histórico: todas as questões, com a resposta certa em verde (e sinal de certo) e a resposta errada em vermelho (e X), uma linha por questão dizendo o que foi marcado e, no fim, o gabarito ao lado das suas respostas. Usa a mesma diagramação escolhida para o PDF da prova. O histórico guarda só os códigos das questões e as respostas; os textos vêm do banco na hora.

## 2ª fase: peça cabível (Direito Civil)

Na tela inicial, o botão "2ª fase" (ou o endereço `#segunda-fase`) abre o treino de identificação da peça. Na prova, peça inadequada zera a nota da peça (edital do 48º Exame, item 4.2.6), e a peça é aferida pelo nome junto com o fundamento legal (item 4.2.6.1).

- 7 peças: inicial, inicial com tutela de urgência, contestação, contestação com reconvenção, agravo de instrumento, apelação e recurso especial.
- Banco de 17 casos (`pecas.json`), com texto próprio e a situação jurídica e a peça dos padrões de resposta oficiais do XXV, XXVI, XXVIII, XXX, XXXII, XXXIII, XXXIV, XXXV, XXXVI, XXXVIII, 40º, 41º, 42º, 43º, 44º, 45º e 47º Exames, cada um com gabarito, explicação e nota de conferência com a lei vigente (1/12/2026). O 46º (embargos de terceiro) fica de fora por não estar entre as 7 peças.
- Resposta por múltipla escolha ou por extenso (o reconhecedor mostra na hora a peça que entendeu) e fundamento opcional (os artigos citados são lidos e conferidos).
- Correção em três níveis: peça correta; mesma peça com ou sem o pedido a mais (tutela de urgência, reconvenção); peça inadequada. Mostra o gabarito, os artigos acertados e os que faltaram e a conferência com a lei atual.
- "Colar caso": treina com qualquer enunciado, informando a peça do gabarito oficial (o site não consulta ninguém para corrigir).
- Desempenho por peça e confusões mais comuns, guardados no navegador (chaves `oab.fase2.*`).

## Estrutura

- `index.html`, `style.css`, `app.js`: o app (HTML/CSS/JS puro, sem build).
- `tema.js`: aplica a fonte e as cores salvas antes de desenhar a página (usado por todas as páginas).
- `pdf.js`: geração da prova e da correção em PDF.
- `fase2-nucleo.js` reúne as regras de peça cabível, leitura de artigos, correção e resumo de desempenho. No navegador, `fase2.js` conecta essas funções à tela, ao histórico e ao banco `pecas.json`. No Node, `require("./fase2.js")` continua expondo o núcleo.
- `privacidade.html`, `privacidade.js`: política de privacidade, com o botão que apaga os dados do navegador. O link fica no rodapé da tela inicial.
- `404.html`: página de endereço inexistente.
- `_headers`: cabeçalhos de segurança (CSP e outros). O Cloudflare lê e não publica. Veja os comentários no arquivo.
- `fonts/`: fontes embarcadas e suas licenças (SIL OFL 1.1). Veja `fonts/README.md`.
- `q-<materia>.json`: questões de cada matéria (`q` enunciado, `a` alternativas, `r` índice da correta, `e` exame, `n` número da questão no caderno tipo 1, `t` tema).
- `meta.json`: total de questões por matéria e temas de cada matéria (com os mais recorrentes marcados).
- `wrangler.jsonc`: configuração do Worker e dos arquivos estáticos.
- `.assetsignore`: lista do que é publicado. Tudo fica de fora, menos os arquivos liberados nela com `!`.
- `ferramentas/`: scripts que geram o banco de questões a partir dos PDFs da OAB (não são publicados). Veja `ferramentas/README.md`.

## Rodar no computador

Para ver o site com os cabeçalhos de segurança do `_headers` (em http://localhost:8787):

```bash
npx wrangler dev
```

As funções da 2ª fase também rodam no Node, sem navegador:

```bash
node -e 'const f = require("./fase2.js"); console.log(f.reconhecerPeca("apelação"))'
```

## Privacidade e segurança

- Sem cookies, sem analytics e sem rastreadores. Tudo o que o app guarda fica no `localStorage` do navegador, nas chaves `oab.*`, para recuperação local: preferências, simulado em andamento, histórico, questões vistas e o treino da 2ª fase. A política de privacidade tem um botão que apaga tudo isso.
- Única dependência externa: o jsPDF, carregado do cdnjs só ao baixar um PDF (prova ou correção), com verificação de integridade (SRI).
- Arquivo novo do site só vai ao ar se for liberado no `.assetsignore`. Não use scripts inline nas páginas: a CSP só aceita scripts em arquivo.
- Contato: simuladosoab@proton.me.

## Origem dos dados

Cadernos de prova tipo 1 e gabaritos publicados em examedeordem.oab.org.br. Questões anuladas (pelos gabaritos definitivos e comunicados de anulação) foram removidas. A matéria de cada questão foi identificada automaticamente pela ordem dos blocos de matérias em cada prova, então pode haver pequenos desvios nas fronteiras entre matérias.

Casos da 2ª fase: texto próprio, com a situação jurídica e a peça dos padrões de resposta oficiais da FGV, conferidos com a lei vigente em 1/12/2026.

## Licença

O código do app e das ferramentas está sob a licença MIT (veja `LICENSE`): pode ser usado, copiado, modificado e redistribuído, desde que o aviso de copyright e a licença acompanhem as cópias.

A licença MIT não cobre:

- as fontes em `fonts/`, que seguem suas próprias licenças (SIL Open Font License 1.1, veja `fonts/README.md`);
- as questões e os gabaritos (`q-*.json`, `meta.json` e `ferramentas/dados/`), que vêm dos cadernos oficiais do Exame de Ordem (OAB/FGV).

## Redigir peça

Execute `npx wrangler dev` e abra `/redigir`. O Worker expõe o enunciado antes da entrega e aplica as regras do espelho versionado em `espelho-civil-*.json` ao receber a peça. Os valores são centésimos de ponto. Formulações sem reconhecimento ficam para conferência. Alterações nos critérios exigem nova versão. As tentativas guardam o texto e o relatório recebido. Os espelhos reproduzem os critérios históricos da OAB/FGV. Cada correção traz duas notas: pela lei atual e na data da prova. O arquivo `redacao-atual.json` registra, para cada exame, o que foi conferido, a explicação, as fontes, os quesitos que mudaram e as exigências criadas depois da prova, com a data da conferência.

### Fluxo da correção escrita

1. A página de redação carrega o catálogo em `GET /api/redacao/casos`. Cada entrada contém o ID, a versão e o enunciado.
2. Ao corrigir, `redigir.js` envia caso, versão e texto a `POST /api/redacao/corrigir`. O Worker limita o corpo a 256.000 bytes durante a leitura, valida a versão e aceita peças com até 50.000 unidades UTF-16, conforme o comprimento da string em JavaScript, e até 1.500 frases (cada linha conta como uma; uma peça real de 50.000 caracteres tem menos de 1.000). O editor tem o mesmo limite de caracteres e mostra a contagem logo abaixo.
3. `redacao-texto.mjs` separa e normaliza as frases, preservando o original para exibição. `redacao-regras.mjs` compara as frases e sequências previstas no espelho. `redacao-corretor.mjs` verifica o título e consolida parcelas, evidências e pendências por quesito.
4. O navegador conserva o rascunho e as tentativas em `oab.redacao.*`. Cada tentativa guarda a cópia entregue, o relatório da versão usada e a autoavaliação separada.

Para verificar o catálogo, os espelhos, as peças de referência e as respostas HTTP, rode `node --test redigir.test.mjs` na raiz do repositório.
