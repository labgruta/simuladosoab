// Os padrões vêm do espelho e precisam abranger a frase inteira.
function fraseInteira(padrao, sufixo = '') {
  return new RegExp('^(?:' + padrao + ')' + sufixo + '$');
}

// Interrompe no primeiro trecho divergente e guarda só as capturas usadas na pontuação.
function compararSequencia(sequencia, frases, inicio) {
  let citou = false;
  let adicional = false;
  for (let deslocamento = 0; deslocamento < sequencia.length; deslocamento++) {
    const resultado = sequencia[deslocamento].exec(frases[inicio + deslocamento].normal);
    if (!resultado) return null;
    citou ||= Boolean(resultado.groups?.citacao);
    adicional ||= Boolean(resultado.groups?.adicional);
  }
  return { citou, adicional };
}

function reconhecerVariantes(variantes, frases) {
  const exemplos = new Set();
  let citou = false;
  let adicional = false;
  for (const variante of variantes) {
    const sequencia = variante.map(padrao => fraseInteira(padrao));
    for (let i = 0; i <= frases.length - sequencia.length; i++) {
      const captura = compararSequencia(sequencia, frases, i);
      if (!captura) continue;
      if (!exemplos.size || (captura.citou && !citou) || (captura.adicional && !adicional)) {
        for (const frase of frases.slice(i, i + sequencia.length)) exemplos.add(frase);
      }
      citou ||= captura.citou;
      adicional ||= captura.adicional;
    }
  }
  return { citou, adicional, exemplos };
}

export function avaliarRegra(regra, frases) {
  const sufixo = regra.citacao
    ? '(?:,? (?:conforme |nos termos do |na forma do |segundo (?:o )?)?(?:art(?:igo)? )' + regra.citacao + ')?'
    : '';
  if (regra.inverte) {
    const inversa = fraseInteira(regra.inverte, sufixo);
    const contraria = frases.find(frase => inversa.test(frase.normal));
    if (contraria) return { pontos: 0, citou: false, evidencias: [{
      trecho: contraria.original,
      motivo: 'A frase afirma que a ré invocou a cláusula na defesa. Confira a divergência com o espelho.'
    }] };
  }

  const candidatas = regra.zona === 'inicio' ? frases.slice(0, 3) : frases;
  const aceita = regra.aceita && fraseInteira(regra.aceita, sufixo);
  const validas = aceita ? candidatas.filter(frase => aceita.test(frase.normal)) : [];
  const variante = reconhecerVariantes(regra.variantes ?? [], candidatas);
  const exemplos = new Set([...validas.slice(0, 1), ...variante.exemplos]);
  if (!exemplos.size) return { pontos: 0, citou: false, evidencias: [] };

  let pontos = regra.pontos;
  if (regra.adicional) {
    const adicional = validas.find(frase => frase.normal.includes(regra.adicional.expressao));
    if (adicional || variante.adicional) pontos += regra.adicional.pontos;
    if (adicional) exemplos.add(adicional);
  }
  let citou = variante.citou;
  if (regra.citacao) {
    const referencia = new RegExp('art ' + regra.citacao + '$');
    const citada = validas.find(frase => referencia.test(frase.normal));
    if (citada) {
      citou = true;
      exemplos.add(citada);
    }
  }
  const evidencias = Array.from(exemplos, frase => ({ trecho: frase.original, motivo: regra.motivo }));
  return { pontos, citou, evidencias };
}
