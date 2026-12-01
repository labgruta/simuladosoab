// Valores em centésimos. Cada expressão descreve uma afirmação completa.
function normalizar(texto) {
  return texto.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/\bart(?:igo)?\.\s*/g, "art ").replace(/\s+/g, " ").trim();
}

function frases(texto) {
  // Preserva artigos abreviados, milhares e o trecho original mostrado no relatório.
  return texto.split(/\n+|(?<!\bart)(?<!\bnr)(?<!\bn)\.(?=\s|$)|;/iu)
    .map(t => t.trim()).filter(Boolean).map(original => ({original, normal: normalizar(original)}));
}

function avaliar(quesito, linhas) {
  const { exige, valores, regras = [] } = quesito;
  const evidencias = [];
  const observacoes = [];
  let pontos = 0;
  let citou = false;
  for (const regra of regras) {
    const sufixo = regra.citacao
      ? '(?:,? (?:conforme |nos termos do |na forma do |segundo (?:o )?)?(?:art(?:igo)? )' + regra.citacao + ')?'
      : '';
    const aceita = new RegExp('^(?:' + regra.aceita + ')' + sufixo + '$');
    const candidatas = regra.zona === 'inicio' ? linhas.slice(0, 3) : linhas;
    const inversa = regra.inverte && new RegExp('^(?:' + regra.inverte + ')' + sufixo + '$');
    const contraria = inversa && linhas.find(l => inversa.test(l.normal));
    if (contraria) {
      evidencias.push({trecho:contraria.original, motivo:'A frase afirma que a ré invocou a cláusula na defesa. Confira a divergência com o espelho.'});
      continue;
    }
    const candidatasValidas = candidatas.filter(l => aceita.test(l.normal));
    if (!candidatasValidas.length) continue;
    pontos += regra.pontos;
    const exemplos = new Set([candidatasValidas[0]]);
    if (regra.adicional) {
      const adicional = candidatasValidas.find(l => l.normal.includes(regra.adicional.expressao));
      if (adicional) { pontos += regra.adicional.pontos; exemplos.add(adicional); }
    }
    if (regra.citacao) {
      const citada = candidatasValidas.find(l => new RegExp('art ' + regra.citacao + '$').test(l.normal));
      if (citada) { citou = true; exemplos.add(citada); }
    }
    for (const l of exemplos) evidencias.push({trecho:l.original, motivo:regra.motivo});
  }
  if (citou) pontos += 10;
  // Inconsistência no modelo nunca gera crédito fora da tabela oficial.
  if (!valores.includes(pontos)) pontos = 0;
  const pendente = Math.max(...valores) - pontos;
  if (pendente) observacoes.push(regras.length
    ? 'Confira as parcelas restantes. A regra só confirma formulações previstas.'
    : 'A interpretação deste quesito exige conferência da peça.');
  return {exige, valores, pontos, pendente, evidencias, observacoes};
}

export function corrigir(caso, texto) {
  const linhas = frases(texto);
  // Só um título inequívoco de outra família de peças permite aplicar o zero global.
  const titulos = new Map([
    ['apelacao','apelacao'], ['apelacao civel','apelacao'], ['recurso de apelacao','apelacao'],
    ['agravo de instrumento','agravo'], ['recurso especial','especial'],
    ['contestacao','contestacao'], ['contestacao com reconvencao','contestacao'],
    ['peticao inicial','inicial'], ['peticao inicial com tutela de urgencia','inicial']
  ]);
  const declarados = new Set(linhas.slice(0, 8).map(l => titulos.get(l.normal)).filter(Boolean));
  const pecaInadequada = declarados.size === 1 && !declarados.has(titulos.get(normalizar(caso.peca)));
  const quesitos = caso.quesitos.map(q => pecaInadequada
    ? {exige:q.exige, valores:q.valores, pontos:0, pendente:0, evidencias:[],
       observacoes:['Peça incompatível com a indicada no espelho.']}
    : avaliar(q, linhas));
  const confirmados = quesitos.reduce((total,q) => total + q.pontos, 0);
  return {caso:caso.id, versao:caso.versao, fonte:caso.fonte, peca:caso.peca, nota:caso.nota,
    pecaInadequada, confirmados, pendentes:pecaInadequada ? 0 : 500-confirmados, quesitos};
}
