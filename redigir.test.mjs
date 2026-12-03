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
