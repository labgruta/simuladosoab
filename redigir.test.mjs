import test from 'node:test';
import assert from 'node:assert/strict';
import casos from './redacao-casos.mjs';
import {corrigir} from './redacao-corretor.mjs';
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
      for (const regra of q.regras || []) assert.ok(q.valores.includes(regra.pontos));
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

test('Espelho · termo desconhecido interrompe a correção', () => {
  const quebrado = {...piloto, quesitos: [{exige: 'Teste.', valores: [0, 10], regras: [{pontos: 10, aceita: '{{inexistente}}', motivo: 'Teste.'}]}]};
  assert.throws(() => corrigir(quebrado, 'Qualquer texto.'), /Termo desconhecido no espelho: inexistente/);
});

test('API · limites em bytes e caracteres, inclusive UTF-8 dividido entre blocos', async () => {
  const entregar = body => req('corrigir', {
    method: 'POST', headers: { 'Content-Type': 'application/json; charset=utf-8' }, body,
    duplex: 'half'
  });
  const dados = { caso: piloto.id, versao: piloto.versao, texto: 'á'.repeat(60000) };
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
