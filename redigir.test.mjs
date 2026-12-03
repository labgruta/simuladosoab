import test from 'node:test';
import assert from 'node:assert/strict';
import casos from './redacao-casos.mjs';
import {corrigir} from './redacao-corretor.mjs';
import {separarFrases} from './redacao-texto.mjs';
import worker from './worker.mjs';

const piloto = casos[0];
const omissao = 'A ré deixou de suscitar a convenção de arbitragem na contestação.';
const oposto = 'A ré suscitou a convenção de arbitragem na contestação.';
const consequencia = 'Assim, a ré aceitou a jurisdição estatal e renunciou ao juízo arbitral.';
const avaliar = texto => corrigir(piloto,texto);
for (const caso of casos) {
  test('Exame '+caso.id+' · enunciado e escala do espelho',() => {
    assert.match(caso.fonte,/^https:\/\/oab\.fgv\.br\/arq\/.+\.pdf$/);
    assert.doesNotMatch(caso.enunciado,/gabarito comentado|distribuição dos pontos|padrão de resposta/i);
    assert.ok(caso.enunciado.length>1000);
    const r=corrigir(caso,'Trecho sem correspondência.');
    assert.equal(r.confirmados,0);
    assert.equal(r.quesitos.reduce((s,q)=>s+q.pendente,0),500);
    for (const q of caso.quesitos) {
      assert.equal(q.valores[0],0);
      // Cada regra vale sozinha ou como parcela de uma soma que existe na tabela (25 + 15 = 40, por exemplo).
      const regras = q.regras || [];
      const somas = regras.reduce((lista, regra, i) => lista.concat(lista.map(([soma, usadas]) => [soma + regra.pontos, [...usadas, i]])), [[0, []]]);
      regras.forEach((regra, i) => assert.ok(somas.some(([soma, usadas]) => usadas.includes(i) && q.valores.includes(soma)), 'Exame ' + caso.id + ': ' + regra.motivo));
    }
  });
}
test('XXXIV · as inversões só alteram o quesito 8',() => {
  const montar = trecho => avaliar(['APELAÇÃO','O preparo foi recolhido.',trecho,consequencia].join('\n'));
  const correto=montar(omissao);
  assert.equal(correto.quesitos[7].pontos,60);
  assert.equal(correto.confirmados,80);
  for (const trecho of [oposto, omissao.replace('A ré','O autor'),'A sentença menciona a convenção de arbitragem.']) {
    const outro=montar(trecho);
    assert.equal(outro.quesitos[7].pontos,40);
    assert.deepEqual(outro.quesitos.filter((_,i)=>i!==7),correto.quesitos.filter((_,i)=>i!==7));
  }
});
test('XXXIV · duplicatas, versões contraditórias, menções e citação vinculada',() => {
  for(const texto of [oposto,omissao+' '+oposto,'Art. 337, § 6º, do CPC.','É falso que a ré deixou de suscitar a convenção de arbitragem na contestação.'])
    assert.equal(avaliar(texto).confirmados,0);
  assert.equal(avaliar(omissao+' '+omissao).confirmados,20);
  const original='A apelada não invocou a cláusula arbitral na contestação, conforme art. 337, § 6º, do CPC';
  assert.equal(avaliar(original).confirmados,30);
  assert.equal(avaliar(original).quesitos[7].evidencias[0].trecho,original);
});
test('XXXIV · pedido e fundamento ocupam quesitos distintos',() => {
  const pedido = avaliar('Requer a reforma da sentença com julgamento imediato do mérito pelo tribunal.');
  assert.equal(pedido.quesitos[12].pontos,20);
  assert.equal(pedido.quesitos[9].pontos,0);
});
test('XXXIV · peça incompatível em título expresso',() => {
  const r=avaliar('RECURSO ESPECIAL\n'+omissao);
  assert.equal(r.pecaInadequada,true);
  assert.equal(r.confirmados+r.pendentes,0);
});
const req=(path,opts) => worker.fetch(new Request('https://teste.invalid/api/redacao/'+path,opts),{});
const post = body => req('corrigir',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
test('API · catálogo cego, correção, versões e limites',async () => {
  const catalogo=await (await req('casos')).json();
  assert.equal(catalogo.length,15);
  assert.equal(new Set(casos.map(c=>c.peca)).size,7);
  assert.deepEqual(Object.keys(catalogo[0]).sort(),['enunciado','id','versao']);
  const dados={caso:piloto.id,versao:piloto.versao,texto:omissao};
  const resposta=await post(dados);
  assert.equal(resposta.headers.get('cache-control'),'no-store');
  assert.deepEqual(await resposta.json(),avaliar(omissao));
  for (const [alteracao,status] of [[{versao:'antiga'},409],[{texto:'   '},400],[{caso:'999'},404],[{texto:'a'.repeat(260000)},413]])
    assert.equal((await post({...dados,...alteracao})).status,status);
});

test('XXXIV · peça integral em Markdown pela API, com evidências e parcelas em aberto', async () => {
  const {readFile} = await import('node:fs/promises');
  const texto = await readFile(new URL('./testes/apelacao-34.md', import.meta.url), 'utf8');
  const resposta = await post({caso:piloto.id, versao:piloto.versao, texto});
  const relatorio = await resposta.json();
  assert.deepEqual(relatorio.quesitos.map(q => q.pontos),
    [10, 10, 20, 30, 20, 30, 20, 70, 60, 60, 0, 0, 20, 40, 20, 10]);
  assert.equal(relatorio.confirmados, 420);
  assert.equal(relatorio.pendentes, 80);
  for (const q of relatorio.quesitos.filter(q => q.pontos)) {
    assert.ok(q.evidencias.length);
    assert.ok(q.evidencias.every(e => texto.includes(e.trecho)));
  }
});

test('XXXIV · menções isoladas, negação, parte trocada e parcelas alternativas', () => {
  assert.equal(avaliar('**RECURSO ESPECIAL**\n' + omissao).pecaInadequada, true);
  const pontos = (n, texto) => avaliar(texto).quesitos[n - 1].pontos;
  const pedido = 'A condenação da apelada ao pagamento das custas processuais';
  assert.equal(pontos(15, pedido), 10);
  assert.equal(pontos(15, pedido + ' e dos honorários advocatícios.'), 20);
  assert.equal(pontos(15, pedido + '. Requer a inversão dos ônus da sucumbência.'), 20);
  assert.equal(pontos(15, pedido.replace('apelada', 'apelante')), 0);
  assert.equal(pontos(15, 'Não requer ' + pedido.toLowerCase()), 0);
  assert.equal(pontos(4, 'Requer contrarrazões no prazo de 15 dias úteis.'), 0);
  assert.equal(pontos(6, 'Requer a intimação da apelada para apresentar contrarrazões.\nArt. 1.010, § 1º, do CPC.'), 20);
  assert.equal(pontos(7, 'II – DOS FATOS\nAirbag, recall e acidente.'), 0);
  assert.equal(pontos(9, 'Art. 4º, § 2º, da Lei nº 9.307/1996.'), 0);
  assert.equal(pontos(16, 'Maceió, 22 de julho de 2021.\nAdvogado(a)'), 0);
});

test('XXXIV · segunda apelação com fundamentos complementares e os 16 quesitos', async () => {
  const {readFile} = await import('node:fs/promises');
  const texto = await readFile(new URL('./testes/apelacao-34-fundamentos-complementares.md', import.meta.url), 'utf8');
  const resposta = await post({caso:piloto.id, versao:piloto.versao, texto});
  assert.equal(resposta.status, 200);
  const r = await resposta.json();
  assert.equal(r.confirmados, 500);
  assert.equal(r.quesitos.length, 16);
  assert.ok(r.quesitos.every(q => q.pendente === 0 && q.evidencias.length > 0));
});

test('XXXIV · terceira apelação, concisa e com links de referência, confirma os 16 quesitos', async () => {
  const {readFile} = await import('node:fs/promises');
  const texto = await readFile(new URL('./testes/apelacao-34-concisa.md', import.meta.url), 'utf8');
  const resposta = await post({caso:piloto.id, versao:piloto.versao, texto});
  assert.equal(resposta.status, 200);
  const r = await resposta.json();
  assert.equal(r.confirmados, 500);
  assert.ok(r.quesitos.every(q => q.pendente === 0 && q.evidencias.length > 0));
  for (const q of r.quesitos) for (const e of q.evidencias) {
    assert.ok(texto.includes(e.trecho));
    assert.doesNotMatch(e.trecho, /\]\(https?:/);
  }
  const citacao = r.quesitos[7].evidencias.find(e => e.motivo === 'Dispositivo citado no mesmo parágrafo.');
  assert.match(citacao.trecho, /art\. 337, X e §§ 5º e 6º/);
});

test('XXXIV · links, citação no mesmo parágrafo e frase que só cita o dispositivo', () => {
  const pontos = (n, texto) => avaliar(texto).quesitos[n - 1].pontos;
  assert.equal(pontos(5, 'Junta-se o comprovante do preparo. [fonte](https://exemplo.invalid/a.pdf?x=1)'), 20);
  assert.equal(pontos(5, 'Junta-se o comprovante do preparo [fonte](https://exemplo.invalid/a.pdf)'), 20);
  assert.equal(pontos(6, 'Requer a intimação da apelada para apresentar contrarrazões, conforme o [art. 1.010, § 1º, do CPC](https://exemplo.invalid).'), 30);
  const tese = 'A ré não alegou a convenção de arbitragem na contestação.';
  assert.equal(pontos(8, tese + ' Incide o art. 337, § 6º, do CPC.'), 30);
  assert.equal(pontos(8, tese + ' Art. 337, § 6º, do CPC.'), 20);
  assert.equal(pontos(8, tese + '\nIncide o art. 337, § 6º, do CPC.'), 20);
  const julgamento = 'Cabe ao Tribunal julgar desde logo o mérito, conforme o art. 1.013, § 3º, I, do CPC.';
  assert.equal(pontos(10, julgamento), 40);
  assert.equal(pontos(10, 'A ré apresentou contestação genérica. ' + julgamento), 60);
  assert.equal(pontos(10, 'A ré apresentou contestação genérica.\n' + julgamento), 40);
});

test('XXXIV · paráfrases pontuam; negação e parte trocada, não', () => {
  const pontos = (n, texto) => avaliar(texto).quesitos[n - 1].pontos;
  const casos = [
    [1, 10, 'Exmo. Sr. Dr. Juiz de Direito da 5ª Vara Cível da Comarca de Maceió – AL'],
    [3, 20, 'ALEXANDRE, já qualificado nos autos, que move em face de CONCESSIONÁRIA ALFA, igualmente qualificada, vem, por seu advogado, interpor RECURSO DE APELAÇÃO.'],
    [3, 0, 'Apelante: Alexandre\nApelada: Concessionária Alfa'],
    [4, 20, 'O recurso é tempestivo, pois interposto no prazo de 15 dias úteis (art. 1.003, § 5º, do CPC).'],
    [5, 0, 'O preparo não foi recolhido.'],
    [6, 30, 'Requer seja a apelada intimada para, querendo, apresentar contrarrazões (art. 1.010, § 1º, do CPC).'],
    [6, 0, 'Requer a intimação do apelante para apresentar contrarrazões.'],
    [7, 20, 'Alexandre comprou um carro da Concessionária Alfa. O airbag falhou e ele sofreu um acidente. O veículo entrou em recall, e ele pediu a restituição do valor pago e indenização.'],
    [7, 0, 'Alexandre comprou um carro. O airbag falhou e houve um acidente.'],
    [8, 50, 'A omissão da ré em contestação importa aceitação da jurisdição estatal e renúncia ao juízo arbitral, nos termos do art. 337, § 6º, do CPC.'],
    [8, 0, 'Sua omissão não implicou aceitação da jurisdição estatal e renúncia ao juízo arbitral.'],
    [8, 0, 'Cabia à apelada alegar a convenção de arbitragem em preliminar de contestação, e ela o fez.'],
    [9, 60, 'Tratando-se de contrato de adesão, a cláusula compromissória só teria eficácia se o consumidor tomasse a iniciativa de instituir a arbitragem ou concordasse expressamente com sua instituição (art. 4º, § 2º, da Lei 9.307/96).'],
    [9, 0, 'A eficácia da cláusula compromissória não depende de o aderente iniciar a arbitragem ou concordar com sua instituição.'],
    [10, 60, 'Aplica-se a teoria da causa madura (art. 1.013, § 3º, I, do CPC), uma vez que a ré apresentou contestação genérica.'],
    [10, 0, 'Não cabe ao Tribunal julgar desde logo o mérito.'],
    [11, 20, 'A ré não impugnou especificamente o defeito do produto nem a sua responsabilidade.'],
    [11, 0, 'A ré não impugnou especificamente os fatos narrados na inicial.'],
    [12, 60, 'A responsabilidade da concessionária é objetiva, nos termos do art. 12 do CDC.'],
    [12, 0, 'A apelada não responde objetivamente pelos danos.'],
    [13, 20, 'Requer seja reformada a sentença, com o imediato julgamento do mérito pelo Tribunal.'],
    [13, 0, 'Requer a reforma da sentença e o retorno dos autos à origem.'],
    [14, 40, 'Requer sejam julgados procedentes os pedidos, condenando-se a ré à devolução do valor pago e à indenização pelos danos sofridos.'],
    [14, 0, 'Requer a improcedência dos pedidos.'],
    [15, 0, 'Requer a condenação do apelante ao pagamento das custas.'],
    [16, 10, 'Maceió/AL, 22 de julho de 2021.\nAdvogado(a) — OAB/UF nº …'],
  ];
  for (const [n, esperado, texto] of casos) assert.equal(pontos(n, texto), esperado, 'Q' + n + ': ' + texto);
});

test('XXXIV · quarta apelação, tradicional e com pedidos em lista, confirma 4,80 e deixa o quesito 11 em aberto', async () => {
  const {readFile} = await import('node:fs/promises');
  const texto = await readFile(new URL('./testes/apelacao-34-tradicional.md', import.meta.url), 'utf8');
  const resposta = await post({caso:piloto.id, versao:piloto.versao, texto});
  assert.equal(resposta.status, 200);
  const r = await resposta.json();
  assert.equal(r.confirmados, 480);
  r.quesitos.forEach((q, i) => {
    assert.equal(q.pendente, i === 10 ? 20 : 0, 'Q' + (i + 1));
    for (const e of q.evidencias) assert.ok(texto.includes(e.trecho), e.trecho);
  });
});

test('XXXIV · listas de pedidos, reticências, citações unidas por "e" e variantes de 03/12', () => {
  const pontos = (n, texto) => avaliar(texto).quesitos[n - 1].pontos;
  // Reticências de dado omitido não dividem a frase.
  assert.deepEqual(separarFrases('OAB/... nº ...\nProcesso nº ...', true).map(f => f.normal), ['oab/... no ...', 'processo no ...']);
  // "(art. 337, X, e art. 336 do CPC)" e "(art. 51 do CDC e art. 4º da Lei nº 9.307/96)" saem inteiras do fim da frase.
  const [a, b] = separarFrases('A ré não alegou a convenção (art. 337, X, e art. 336 do CPC).\nA cláusula é nula (art. 51, VII, do CDC e art. 4º, § 2º, da Lei nº 9.307/96).', true);
  assert.ok(a.formas.includes('a re nao alegou a convencao'));
  assert.ok(b.formas.includes('a clausula e nula'));
  // Itens de "requer:" também são lidos com o verbo à frente, até o fecho da peça.
  const lista = separarFrases('O apelante requer:\na) a procedência dos pedidos;\nNestes termos,\na procedência dos pedidos', true);
  assert.ok(lista[1].formas.includes('requer a procedencia dos pedidos'));
  assert.ok(!lista[3].formas.some(f => f.startsWith('requer')));
  const casos = [
    [1, 10, 'EXCELENTÍSSIMO SENHOR DOUTOR JUIZ DE DIREITO DA 5ª VARA CÍVEL DA COMARCA DE MACEIÓ – ESTADO DE ALAGOAS'],
    [1, 0, 'EXCELENTÍSSIMO SENHOR DOUTOR JUIZ DE DIREITO DA 5ª VARA CÍVEL DA COMARCA DE RECIFE – ESTADO DE PERNAMBUCO'],
    [3, 20, 'ALEXANDRE, já qualificado nos autos da ação que move em face de CONCESSIONÁRIA ALFA, também qualificada, vem, por seu advogado, interpor, no prazo legal,\nRECURSO DE APELAÇÃO'],
    [3, 0, 'ALEXANDRE, já qualificado nos autos, vem, por seu advogado, interpor, no prazo legal,\nAGRAVO DE INSTRUMENTO'],
    [6, 30, 'Requer também que a apelada seja intimada para apresentar contrarrazões no prazo de 15 dias (art. 1.010, § 1º, do CPC).'],
    [6, 0, 'Requer também que o apelante seja intimado para apresentar contrarrazões.'],
    [8, 20, 'A apelada não alegou a cláusula compromissória na contestação, que é o momento próprio (art. 337, X, e art. 336 do CPC).'],
    [8, 70, 'Segundo o art. 337, § 6º, do CPC, se a parte não alega a convenção de arbitragem na forma prevista, isso implica aceitação da jurisdição estatal e renúncia ao juízo arbitral. A apelada não alegou a cláusula compromissória na contestação.'],
    [8, 60, 'A apelada não alegou a cláusula compromissória na contestação, que é o momento próprio.\nPor isso, renunciou à arbitragem e aceitou a jurisdição do Poder Judiciário.'],
    [8, 20, 'A apelada não alegou a cláusula compromissória na contestação.\nPor isso, não renunciou à arbitragem.'],
    [8, 0, 'Se a parte alega a convenção de arbitragem, isso implica aceitação da jurisdição estatal e renúncia ao juízo arbitral.'],
    [9, 60, 'O art. 4º, § 2º, da Lei nº 9.307/96 diz que, nos contratos de adesão, a cláusula compromissória só tem eficácia em duas situações:\nse o aderente tomar a iniciativa de instituir a arbitragem; ou\nse concordar expressamente com a instituição.'],
    [9, 0, 'Nos contratos de adesão, a cláusula compromissória só tem eficácia em duas situações:\nse o fornecedor tomar a iniciativa de instituir a arbitragem; ou\nse concordar expressamente com a instituição.'],
    [10, 40, 'Reformada a sentença terminativa, o Tribunal deve decidir desde logo o mérito (art. 1.013, § 3º, I, do CPC).'],
    [10, 50, 'A contestação genérica não impugnou os fatos. Não há outras provas a produzir, o que autoriza o julgamento imediato.'],
    [10, 0, 'Reformada a sentença, o Tribunal não deve decidir desde logo o mérito. Isso não autoriza o julgamento imediato.'],
    [12, 60, 'Trata-se de fato do produto, que gera responsabilidade objetiva, independentemente de culpa (art. 12 do CDC).'],
    [12, 0, 'Trata-se de fato do produto, que não gera responsabilidade objetiva.'],
    [13, 20, 'O apelante requer:\nc) o julgamento imediato do mérito por este Tribunal, nos termos do art. 1.013, § 3º, I, do CPC;'],
    [13, 0, 'O apelante requer:\nd) o julgamento do mérito pelo juízo de origem.'],
    [13, 0, 'Nestes termos,\no julgamento imediato do mérito por este Tribunal.'],
    [14, 40, 'O apelante requer:\nc) a procedência dos pedidos iniciais para condenar a apelada:\na restituir o valor pago pelo veículo;\na indenizar os danos decorrentes do acidente;'],
    [14, 20, 'O apelante requer:\nc) a procedência dos pedidos iniciais para condenar a apelada:\na restituir o valor pago pelo veículo;'],
    [14, 0, 'O apelante requer:\nc) a improcedência dos pedidos.'],
    [16, 10, 'Maceió, 22 de julho de 2021.\nAdvogado\nOAB/... nº ...'],
  ];
  for (const [n, esperado, texto] of casos) assert.equal(pontos(n, texto), esperado, 'Q' + n + ': ' + texto);
});

test('Espelho · termo desconhecido interrompe a correção', () => {
  const quebrado = {...piloto, quesitos: [{exige: 'Teste.', valores: [0, 10], regras: [{pontos: 10, aceita: '{{inexistente}}', motivo: 'Teste.'}]}]};
  assert.throws(() => corrigir(quebrado, 'Qualquer texto.'), /Termo desconhecido no espelho: inexistente/);
});

test('API · limites em bytes e caracteres, inclusive UTF-8 dividido entre blocos', async () => {
  const entregar = body => req('corrigir', {
    method: 'POST', headers: { 'Content-Type': 'application/json; charset=utf-8' }, body,
    duplex: 'half'
  });
  const dados = { caso: piloto.id, versao: piloto.versao, texto: 'á'.repeat(50000) };
  const bytes = new TextEncoder().encode(JSON.stringify(dados));
  const corte = bytes.indexOf(0xc3) + 1;
  const blocos = new ReadableStream({
    start(controller) {
      controller.enqueue(bytes.slice(0, corte));
      controller.enqueue(bytes.slice(corte));
      controller.close();
    }
  });
  const resposta = await entregar(blocos);
  assert.equal(resposta.status, 200);
  assert.deepEqual(await resposta.json(), avaliar(dados.texto));
  assert.equal((await entregar(JSON.stringify({ ...dados, texto: dados.texto + 'a' }))).status, 400);

  const corpo = JSON.stringify({ ...dados, texto: omissao });
  const noLimite = corpo + ' '.repeat(256000 - new TextEncoder().encode(corpo).length);
  assert.equal((await entregar(noLimite)).status, 200);
  assert.equal((await entregar(noLimite + ' ')).status, 413);
});

test('API · até 1.500 frases, e cada linha conta como uma', async () => {
  const linhas = n => ({ caso: piloto.id, versao: piloto.versao, texto: 'Requer.\n'.repeat(n) });
  assert.equal((await post(linhas(1500))).status, 200);
  const recusa = await post(linhas(1501));
  assert.equal(recusa.status, 400);
  assert.match((await recusa.json()).erro, /até 1\.500 frases/);
});

test('Formato livre · frase sem pontuação é dividida e o custo cresce com o texto', () => {
  const citacoes = 'art. 12 do CDC, art. 702, § 2º, do CPC, '.repeat(1300).slice(0, 50000);
  const frases = separarFrases(citacoes, true);
  assert.ok(frases.length > 30 && frases.every(f => f.original.length <= 1500));
  assert.equal(frases.map(f => f.original).join(' ').replace(/\s+/g, ' '), citacoes.trim().replace(/\s+/g, ' '));
  // Antes do limite por frase e da janela das citações finais, este texto levava cerca de 500 ms.
  for (const id of ['34', '36']) {
    const caso = casos.find(c => c.id === id);
    const inicio = performance.now();
    corrigir(caso, citacoes);
    corrigir(caso, 'em face de Daniel e do Banco XYZ contra Botus '.repeat(1100).slice(0, 50000));
    assert.ok(performance.now() - inicio < 100, 'Exame ' + id + ' lento demais');
  }
});

const referencias = [['36', 'apelacao-36.md'], ['42', 'apelacao-42.md'], ['47', 'inicial-47.md']];
for (const [id, arquivo] of referencias) {
  test('Exame ' + id + ' · peça de referência pela API confirma os ' + casos.find(c => c.id === id).quesitos.length + ' quesitos', async () => {
    const {readFile} = await import('node:fs/promises');
    const texto = await readFile(new URL('./testes/' + arquivo, import.meta.url), 'utf8');
    const caso = casos.find(c => c.id === id);
    const resposta = await post({caso: id, versao: caso.versao, texto});
    assert.equal(resposta.status, 200);
    const r = await resposta.json();
    assert.equal(r.confirmados, 500);
    assert.ok(r.quesitos.every(q => q.pendente === 0 && q.evidencias.length > 0));
    for (const q of r.quesitos) for (const e of q.evidencias) assert.ok(texto.includes(e.trecho));
    // O enunciado colado não vale como peça: no máximo a exposição dos fatos (0,10).
    assert.ok(corrigir(caso, caso.enunciado).confirmados <= 10);
  });
}

const sondas = {
  47: [
    [1, 10, 'Ao Juízo de Direito da Vara Cível da Comarca da Capital do Estado do Rio de Janeiro'],
    [1, 10, 'Exmo. Sr. Dr. Juiz de Direito da __ Vara Cível da Comarca do Rio de Janeiro/RJ'],
    [1, 0, 'Ao Juízo de Direito da Vara Cível da Comarca de São Paulo/SP'],
    [1, 0, 'Ao Egrégio Tribunal de Justiça do Estado do Rio de Janeiro'],
    [2, 20, 'NAPOLEÃO, brasileiro, representante comercial, residente no Rio de Janeiro, vem propor ação indenizatória em face de BOTUS AUTOMÓVEIS DO BRASIL LTDA., pessoa jurídica de direito privado, com sede no endereço ...'],
    [2, 10, 'NAPOLEÃO, brasileiro, representante comercial, vem propor ação indenizatória em face de CARROS BONS LTDA., pessoa jurídica de direito privado.'],
    [3, 10, 'Requer a concessão da gratuidade de justiça, nos termos do art. 98 do CPC.'],
    [3, 10, 'Junta-se o comprovante de recolhimento das custas iniciais.'],
    [3, 0, 'As custas não foram recolhidas.'],
    [4, 70, 'Napoleão é consumidor, pois adquiriu o veículo como destinatário final (art. 2º do CDC).'],
    [4, 30, 'O autor se enquadra no conceito de consumidor do art. 2º do CDC.'],
    [4, 0, 'Napoleão não é consumidor, pois usa o veículo em sua atividade profissional.'],
    [4, 0, 'A ré é fornecedora, nos termos do art. 3º do CDC.'],
    [5, 60, 'Faz jus o autor à inversão do ônus da prova, por ser hipossuficiente.'],
    [5, 70, 'É cabível a inversão do ônus da prova, ante a verossimilhança das alegações (art. 6º, VIII, do CDC).'],
    [5, 0, 'Não é cabível a inversão do ônus da prova.'],
    [6, 40, 'A responsabilidade do fabricante é objetiva, independentemente de culpa, nos termos do art. 12 do CDC.'],
    [6, 20, 'Trata-se de fato do produto, pois o defeito causou um acidente de consumo.'],
    [6, 0, 'A responsabilidade da ré é subjetiva.'],
    [6, 60, 'A responsabilidade do fornecedor pelo fato do produto é objetiva (art. 12 do CDC).'],
    [6, 20, 'Não se trata de mero vício do produto, mas de fato do produto.'],
    [6, 0, 'Não se trata de fato do produto.'],
    [6, 0, 'A responsabilidade da ré não é objetiva.'],
    [7, 50, 'A ré deve indenizar todos os danos materiais sofridos pelo autor (art. 6º, VI, do CDC).'],
    [7, 0, 'A ré não tem o dever de indenizar.'],
    [7, 0, 'A ré deve indenizar os danos morais sofridos pelo autor.'],
    [7, 40, 'A ré deve indenizar os danos materiais e morais sofridos pelo autor.'],
    [8, 50, 'Os danos emergentes correspondem aos R$ 2.000,00 pagos pelo autor no conserto e aos R$ 24.000,00 da desvalorização do veículo.'],
    [8, 0, 'Os danos emergentes somam R$ 20.000,00.'],
    [9, 50, 'Os lucros cessantes são de R$ 30.000,00, valor dos negócios que o autor deixou de fazer.'],
    [9, 0, 'Não há lucros cessantes.'],
    [9, 0, 'Requer indenização por danos morais de R$ 30.000,00.'],
    [10, 30, 'Requer a procedência do pedido para condenar a ré a pagar indenização por danos materiais de R$ 56.000,00.'],
    [10, 30, 'Requer seja julgado procedente o pedido, condenando-se a ré ao pagamento de R$ 56.000,00 a título de danos materiais.'],
    [10, 0, 'Requer a improcedência do pedido.'],
    [10, 0, 'Requer a condenação da ré ao pagamento de indenização por danos morais.'],
    [10, 30, 'Requer a condenação da ré ao pagamento de indenização por danos materiais e morais.'],
    [11, 20, 'Requer a condenação da ré nas custas e nos honorários advocatícios.'],
    [11, 20, 'Requer a condenação da ré ao pagamento dos ônus da sucumbência.'],
    [11, 20, 'Requer a condenação da ré em custas e honorários advocatícios.'],
    [11, 0, 'Requer a condenação do autor nas custas e nos honorários advocatícios.'],
    [12, 20, 'Requer a inversão do ônus da prova.'],
    [12, 0, 'O autor dispensa a inversão do ônus da prova.'],
    [13, 10, 'Protesta provar o alegado por todos os meios de prova admitidos.'],
    [13, 10, 'Requer a produção de prova pericial e documental.'],
    [13, 0, 'Não há provas a produzir.'],
    [14, 10, 'O autor não tem interesse na audiência de conciliação.'],
    [14, 10, 'O autor opta pela realização de audiência de conciliação ou de mediação (art. 319, VII, do CPC).'],
    [15, 10, 'Dá-se à causa o valor de R$ 56.000,00 (cinquenta e seis mil reais).'],
    [15, 10, 'Valor da causa: R$ 56.000,00.'],
    [15, 0, 'Dá-se à causa o valor de R$ 120.000,00.'],
    [16, 10, 'Rio de Janeiro, data.\nAdvogado\nOAB/RJ nº'],
  ],
  42: [
    [1, 10, 'Ao Juízo de Direito da ... Vara Cível da Comarca de Belo Horizonte/MG'],
    [1, 0, 'Ao Egrégio Tribunal de Justiça do Estado de Minas Gerais'],
    [2, 10, 'Egrégio Tribunal de Justiça do Estado de Minas Gerais'],
    [2, 10, 'Ao Egrégio TJMG.'],
    [2, 0, 'Egrégio Tribunal de Justiça do Estado de São Paulo'],
    [3, 10, 'ELVIRA, já qualificada nos autos da ação revisional, vem interpor apelação.'],
    [4, 10, 'ELVIRA, já qualificada nos autos da ação revisional movida em face do BANCO XYZ S.A., também qualificado, vem interpor apelação.'],
    [5, 20, 'A apelação é tempestiva, interposta no prazo de 15 dias úteis (art. 1.003, § 5º, do CPC).'],
    [5, 0, 'Requer a intimação do apelado para apresentar contrarrazões no prazo de 15 dias úteis.'],
    [6, 20, 'O preparo foi recolhido, conforme guia anexa.'],
    [6, 20, 'Requer a juntada do comprovante do preparo.'],
    [6, 0, 'A apelante é isenta de preparo.'],
    [6, 0, 'Deixa de recolher o preparo por ser beneficiária da gratuidade de justiça.'],
    [7, 30, 'Requer a intimação do apelado para apresentar contrarrazões no prazo legal (art. 1.010, § 1º, do CPC).'],
    [7, 0, 'Requer a intimação da apelante para apresentar contrarrazões.'],
    [8, 30, 'Requer a prioridade de tramitação, por ser a apelante pessoa idosa, com 82 anos (art. 1.048, I, do CPC).'],
    [8, 0, 'A apelante não tem direito à prioridade de tramitação.'],
    [9, 10, 'Elvira contratou empréstimo consignado com o banco. Depois, descobriu um cartão de crédito consignado. A sentença julgou o pedido improcedente e a condenou por litigância de má-fé.'],
    [9, 0, 'Elvira contratou empréstimo.'],
    [10, 40, 'O banco descumpriu o dever de informação (art. 6º, III, do CDC).'],
    [10, 0, 'O banco cumpriu o dever de informação.'],
    [10, 0, 'Não houve violação ao dever de informação.'],
    [10, 30, 'O banco não informou de forma clara que se tratava de cartão de crédito consignado.'],
    [11, 40, 'Houve violação da boa-fé objetiva (art. 422 do CC).'],
    [11, 0, 'Não houve violação à boa-fé objetiva.'],
    [11, 0, 'O banco agiu de boa-fé.'],
    [12, 50, 'Elvira é idosa e hipervulnerável, protegida pelo Estatuto da Pessoa Idosa (art. 2º da Lei 10.741/2003).'],
    [12, 0, 'Elvira não é idosa.'],
    [12, 40, 'A apelante, com 82 anos, é pessoa idosa e hipervulnerável.'],
    [13, 60, 'Trata-se de contrato de adesão, cujas cláusulas devem ser interpretadas de maneira mais favorável ao consumidor (art. 47 do CDC).'],
    [13, 0, 'O contrato não é de adesão.'],
    [13, 30, 'O contrato firmado é de adesão.'],
    [14, 40, 'Não há litigância de má-fé, pois a apelante exerceu regularmente o direito de ação, não se aplicando o art. 80, III, do CPC.'],
    [14, 0, 'A apelante litigou de má-fé.'],
    [14, 0, 'Houve litigância de má-fé.'],
    [14, 30, 'A apelante não agiu de má-fé, pois apenas exerceu o seu direito de ação.'],
    [15, 20, 'Requer o conhecimento do recurso.'],
    [15, 20, 'Requer seja o recurso conhecido e provido.'],
    [16, 50, 'Requer o provimento do recurso para reformar a sentença e converter o cartão de crédito consignado em empréstimo consignado.'],
    [16, 0, 'Requer o desprovimento do recurso.'],
    [16, 20, 'Requer o provimento do recurso para reformar a sentença.'],
    [18, 20, 'Requer a condenação do apelado nas custas e nos honorários advocatícios.'],
    [17, 20, 'Requer o afastamento da multa por litigância de má-fé.'],
    [17, 0, 'Requer a manutenção da condenação por litigância de má-fé.'],
    [18, 20, 'Requer a inversão dos ônus de sucumbência.'],
    [18, 0, 'Requer a condenação da apelante nas custas e nos honorários.'],
    [19, 10, 'Belo Horizonte, 04/11/2024.\nAdvogado\nOAB/MG nº'],
  ],
  36: [
    [1, 10, 'Ao Juízo de Direito da 2ª Vara Cível da Comarca do Rio de Janeiro'],
    [1, 0, 'Ao Juízo de Direito da 2ª Vara Cível da Comarca de Niterói'],
    [2, 10, 'Ao Egrégio Tribunal de Justiça do Estado do Rio de Janeiro'],
    [3, 20, 'JOÃO, já qualificado nos autos da ação monitória ajuizada em face de DANIEL, também qualificado, vem interpor apelação.'],
    [4, 30, 'A apelação é tempestiva, pois interposta no prazo de 15 dias úteis, cujo último dia é 24/06/2021 (art. 1.003, § 5º, do CPC).'],
    [5, 20, 'Junta-se o comprovante do preparo (art. 1.007 do CPC).'],
    [5, 0, 'O apelante deixou de recolher o preparo.'],
    [6, 30, 'Requer a intimação do apelado para oferecer contrarrazões (art. 1.010, § 1º, do CPC).'],
    [6, 0, 'Requer a intimação do apelante para oferecer contrarrazões.'],
    [7, 10, 'João propôs ação monitória contra Daniel para cobrar dívida de R$ 200.000,00. Daniel opôs embargos monitórios. A sentença julgou procedentes os embargos.'],
    [7, 0, 'João propôs ação monitória contra Daniel.'],
    [8, 60, 'A sentença é nula por falta de fundamentação, pois não enfrentou os argumentos deduzidos, o que viola o art. 489, § 1º, IV, do CPC.'],
    [8, 0, 'A sentença está devidamente fundamentada.'],
    [8, 0, 'A sentença não é nula por falta de fundamentação.'],
    [9, 60, 'Daniel não apontou o valor que entende correto nem apresentou demonstrativo da dívida (art. 702, § 2º, do CPC).'],
    [9, 0, 'Daniel indicou o valor que entende correto e apresentou demonstrativo da dívida.'],
    [10, 60, 'A alegação de excesso não deve ser conhecida (art. 702, § 3º, do CPC).'],
    [10, 0, 'A alegação de excesso deve ser conhecida.'],
    [10, 0, 'A alegação de excesso não deve ser rejeitada.'],
    [10, 50, 'Os embargos monitórios devem ser liminarmente rejeitados.'],
    [10, 50, 'Os embargos não devem ser conhecidos quanto ao excesso.'],
    [10, 0, 'Os embargos devem ser rejeitados.'],
    [11, 60, 'O mutuário deve restituir ao mutuante o que dele recebeu (art. 586 do CC).'],
    [11, 0, 'Daniel não é obrigado a restituir o valor recebido.'],
    [12, 10, 'Incidem os juros compensatórios pactuados.'],
    [12, 0, 'Não incidem os juros compensatórios.'],
    [13, 20, 'É devida a cláusula penal pactuada (art. 408 do CC).'],
    [13, 0, 'A cláusula penal não é devida.'],
    [14, 25, 'Requer a declaração de nulidade da sentença.'],
    [14, 25, 'Requer seja anulada a sentença.'],
    [14, 0, 'Requer a manutenção da sentença.'],
    [14, 25, 'Requer que a sentença seja anulada.'],
    [14, 25, 'Requer o conhecimento e provimento do recurso para anular a sentença.'],
    [14, 25, 'Requer o provimento do recurso para decretar a nulidade da sentença.'],
    [15, 20, 'Requer a reforma da sentença.'],
    [16, 15, 'Requer que os embargos monitórios sejam julgados improcedentes.'],
    [16, 15, 'Requer a rejeição dos embargos monitórios.'],
    [16, 0, 'Requer a procedência dos embargos monitórios.'],
    [16, 0, 'Requer que os embargos de declaração sejam rejeitados.'],
    [17, 10, 'Requer a constituição do título executivo judicial.'],
    [17, 0, 'O juízo deixou de constituir o título executivo judicial.'],
    [18, 20, 'Requer a condenação do apelado ao pagamento das custas e dos honorários advocatícios.'],
    [18, 20, 'Requer a inversão do ônus da sucumbência.'],
    [18, 0, 'Requer a condenação do apelante nas custas e nos honorários.'],
    [18, 10, 'Requer a condenação do apelado nas custas.'],
    [18, 20, 'Requer a condenação do apelado nas custas e nos honorários advocatícios.'],
    [19, 10, 'Rio de Janeiro, 24 de junho de 2021.\nAdvogado\nOAB/RJ nº'],
  ],
};
test('Exames 36, 42 e 47 · paráfrases pontuam; negação, parte trocada e dano moral, não', () => {
  for (const [id, tabela] of Object.entries(sondas)) {
    const caso = casos.find(c => c.id === id);
    for (const [n, esperado, texto] of tabela) {
      assert.equal(corrigir(caso, texto).quesitos[n - 1].pontos, esperado, 'Exame ' + id + ', Q' + n + ': ' + texto);
    }
  }
});

const porId = id => casos.find(c => c.id === id);
test('Lei atual · todo exame tem explicação, fontes oficiais e data de conferência', () => {
  for (const caso of casos) {
    const { atual } = corrigir(caso, 'Trecho sem correspondência.');
    assert.match(atual.conferidoEm, /^\d{2}\/\d{2}\/\d{4}$/);
    assert.ok(atual.explicacao.join(' ').length > 100, caso.id);
    assert.ok(atual.fontes.length);
    for (const fonte of atual.fontes) assert.match(fonte.url, /^https:\/\/[^/]*\.(?:gov|jus)\.br\//);
    assert.equal(atual.confirmados + atual.pendentes, 500);
    for (const [numero, troca] of Object.entries(caso.atual.quesitos ?? {})) {
      assert.ok(troca.exige.startsWith(numero + '. '));
      for (const regra of troca.regras) assert.ok(troca.valores.includes(regra.pontos));
    }
  }
  assert.deepEqual(casos.filter(c => c.atual.quesitos || c.atual.exigencia).map(c => c.id).sort(), ['25', '32', '38']);
});
test('Lei atual · Exame 32 aceita o art. 26-A, § 4º, só na nota atual', () => {
  const nota = texto => { const r = corrigir(porId('32'), texto); return [r.quesitos[10].pontos, r.atual.alteracoes[0].pontos]; };
  assert.deepEqual(nota('A dívida foi extinta, conforme o art. 27, § 5º, da Lei nº 9.514/97.'), [90, 90]);
  assert.deepEqual(nota('Assim, houve a extinção da obrigação, nos termos do art. 26-A, § 4º, da Lei 9.514/97.'), [80, 90]);
  for (const texto of ['A dívida não foi extinta, conforme o art. 27, § 5º, da Lei nº 9.514/97.', 'Acácia sustenta que a dívida foi extinta.', 'Não houve extinção da obrigação.']) {
    assert.deepEqual(nota(texto), [0, 0], texto);
  }
});
test('Lei atual · Exame 38 aceita solidária ou subsidiária; na data da prova, só subsidiária', () => {
  const nota = texto => { const r = corrigir(porId('38'), texto); return [r.quesitos[6].pontos, r.atual.alteracoes[0].pontos]; };
  assert.deepEqual(nota('A ré responde subsidiariamente pelos danos.'), [30, 30]);
  assert.deepEqual(nota('A Web Brasil responde de forma solidária, nos termos do Tema 987 do STF.'), [0, 30]);
  assert.deepEqual(nota('A responsabilidade do provedor é solidária.'), [0, 30]);
  for (const texto of ['A ré não responde subsidiariamente.', 'A ré não possui responsabilidade solidária.', 'O autor possui responsabilidade subsidiária.']) {
    assert.deepEqual(nota(texto), [0, 0], texto);
  }
});
test('Lei atual · Exame 25 alerta quando falta o tópico de relevância, sem mudar a soma', () => {
  const exigencia = texto => corrigir(porId('25'), texto).atual.exigencia;
  assert.equal(exigencia('DA RELEVÂNCIA DA QUESTÃO DE DIREITO FEDERAL').reconhecida, true);
  assert.equal(exigencia('A relevância é presumida, na forma do art. 105, § 3º, da Constituição.').reconhecida, true);
  for (const texto of ['Não é necessário demonstrar a relevância da questão federal.', 'A relevância da questão federal é dispensada.', 'Trata-se de matéria relevante.', porId('25').enunciado]) {
    assert.equal(exigencia(texto).reconhecida, false, texto);
  }
  assert.equal(corrigir(porId('25'), 'APELAÇÃO').atual.exigencia, null);
  assert.equal(corrigir(porId('34'), 'Texto.').atual.exigencia, null);
});

// Revisão de 03/12/2026: uma peça correta em estilo tradicional por exame (nome da peça em linha
// própria, pedidos em lista depois de "requer:", fecho com "OAB/... nº ...").
const tradicionais = [
  ['25', 'recurso-especial-25-tradicional.md'], ['28', 'contestacao-28-tradicional.md'], ['30', 'inicial-30-tradicional.md'],
  ['32', 'apelacao-32-tradicional.md'], ['35', 'contestacao-35-tradicional.md'], ['36', 'apelacao-36-tradicional.md'],
  ['38', 'inicial-38-tradicional.md'], ['40', 'inicial-40-tradicional.md'], ['41', 'inicial-41-tradicional.md'],
  ['42', 'apelacao-42-tradicional.md'], ['43', 'contestacao-43-tradicional.md'], ['44', 'agravo-44-tradicional.md'],
  ['45', 'inicial-45-tradicional.md'], ['47', 'inicial-47-tradicional.md'],
];
test('Peças tradicionais · uma por exame, todas confirmam 5,00 pela API nas duas notas', async () => {
  const {readFile} = await import('node:fs/promises');
  assert.deepEqual(tradicionais.map(([id]) => id).concat('34').sort(), casos.map(c => c.id).sort());
  for (const [id, arquivo] of tradicionais) {
    const texto = await readFile(new URL('./testes/' + arquivo, import.meta.url), 'utf8');
    const caso = porId(id);
    const resposta = await post({caso: id, versao: caso.versao, texto});
    assert.equal(resposta.status, 200, arquivo);
    const r = await resposta.json();
    assert.equal(r.confirmados, 500, arquivo);
    assert.equal(r.atual.confirmados, 500, arquivo);
    for (const q of r.quesitos) for (const e of q.evidencias) assert.ok(texto.includes(e.trecho), arquivo + ': ' + e.trecho);
  }
});
test('Enunciado colado · só pontua o que ele mesmo narra', () => {
  // O 40 narra o acordo do divórcio (guarda, convivência, alimentos, partilha e nome), e esses termos valem pontos.
  const esperado = {25: 0, 28: 20, 30: 0, 32: 10, 34: 20, 35: 0, 36: 0, 38: 20, 40: 150, 41: 30, 42: 10, 43: 10, 44: 30, 45: 10, 47: 0};
  for (const caso of casos) assert.equal(corrigir(caso, caso.enunciado).confirmados, esperado[caso.id], 'Exame ' + caso.id);
});
test('Formato livre · todos os 15 espelhos, com regra em todos os quesitos', () => {
  for (const caso of casos) {
    assert.equal(caso.formatoLivre, true, 'Exame ' + caso.id);
    caso.quesitos.forEach((q, i) => assert.ok(q.regras?.length > 0, 'Exame ' + caso.id + ', Q' + (i + 1)));
  }
});
test('Sondas de 03/12 · paráfrases pontuam; negação, parte trocada e o enunciado, não', async () => {
  const {readFile} = await import('node:fs/promises');
  const tabela = JSON.parse(await readFile(new URL('./testes/sondas.json', import.meta.url), 'utf8'));
  let total = 0;
  for (const [id, linhas] of Object.entries(tabela)) {
    for (const [n, esperado, texto] of linhas) {
      assert.equal(corrigir(porId(id), texto).quesitos[n - 1].pontos, esperado, 'Exame ' + id + ', Q' + n + ': ' + texto);
      total++;
    }
  }
  assert.ok(total >= 375);
});

test('Contrastes de redação · a API confirma exatamente a parcela sustentada', async () => {
  const {readFile} = await import('node:fs/promises');
  const matriz = JSON.parse(await readFile(new URL('./testes/contrastes.json', import.meta.url)));
  for (const [id, linhas] of Object.entries(matriz)) {
    const caso = porId(id);
    for (const [n, esperado, texto] of linhas) {
      const resposta = await post({ caso: id, versao: caso.versao, texto });
      assert.equal(resposta.status, 200);
      const {quesitos, atual} = await resposta.json();
      const q = quesitos[n - 1];
      assert.equal(q.pontos, esperado, id + ', Q' + n + ' · ' + texto);
      assert.equal(q.pendente, Math.max(...q.valores) - esperado);
      assert.equal(atual.confirmados + atual.pendentes, 500);
      for (const e of q.evidencias) assert.ok(texto.includes(e.trecho));
    }
  }
});

test('Frases isoladas · numeração e itálico preservam a nota, repúdio expresso bloqueia crédito', async () => {
  const {readFile} = await import('node:fs/promises');
  const matriz = JSON.parse(await readFile(new URL('./testes/sondas.json', import.meta.url)));
  for (const [id, linhas] of Object.entries(matriz)) {
    const caso = porId(id);
    for (const [n, esperado, texto] of linhas) {
      if (separarFrases(texto, true).length !== 1 || texto.includes('\n')) continue;
      const formatado = '1. *' + texto.normalize('NFD') + '*';
      assert.equal(corrigir(caso, formatado).quesitos[n - 1].pontos, esperado, id + ' · ' + texto);
      if (esperado) assert.equal(corrigir(caso, 'É falso que ' + texto).confirmados, 0, id + ' · ' + texto);
    }
  }
});
