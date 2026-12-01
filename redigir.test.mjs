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
