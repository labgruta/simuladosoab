import { soCitacao } from './redacao-texto.mjs';

// Os padrões vêm do espelho e precisam abranger a frase inteira.
function fraseInteira(padrao, sufixo = '') {
  return new RegExp('^(?:' + padrao + ')' + sufixo + '$');
}

// {{nome}} dentro de um padrão vira o trecho definido em "termos" no espelho.
function expandir(padrao, termos = {}) {
  return padrao.replace(/\{\{(\w+)\}\}/g, (_, nome) => {
    if (!Object.hasOwn(termos, nome)) throw new Error('Termo desconhecido no espelho: ' + nome);
    return '(?:' + termos[nome] + ')';
  });
}

// No formato livre, cada padrão é compilado uma vez e reaproveitado entre correções.
const compilados = new Map();
function compilar(fonte) {
  if (!compilados.has(fonte)) compilados.set(fonte, new RegExp(fonte));
  return compilados.get(fonte);
}
const fraseLivre = padrao => compilar('^(?:' + padrao + ')$');
const lerNormal = (padrao, frase) => padrao.exec(frase.normal);
// A frase vale inteira ou sem o conectivo inicial e as citações das pontas (ver redacao-texto.mjs).
function lerFormas(padrao, frase) {
  for (const forma of frase.formas) {
    const resultado = padrao.exec(forma);
    if (resultado) return resultado;
  }
  return null;
}

const DIVERGENCIA = 'A frase afirma que a ré invocou a cláusula na defesa. Confira a divergência com o espelho.';
const evidencia = (frase, motivo) => ({ trecho: frase.original, motivo });

// Interrompe no primeiro trecho divergente e guarda só as capturas usadas na pontuação.
function compararSequencia(sequencia, frases, inicio, ler) {
  let citou = false;
  let adicional = false;
  for (let deslocamento = 0; deslocamento < sequencia.length; deslocamento++) {
    const resultado = ler(sequencia[deslocamento], frases[inicio + deslocamento]);
    if (!resultado) return null;
    citou ||= Boolean(resultado.groups?.citacao);
    adicional ||= Boolean(resultado.groups?.adicional);
  }
  return { citou, adicional };
}

function reconhecerVariantes(sequencias, frases, ler) {
  const exemplos = new Set();
  const todas = new Set();
  let citou = false;
  let adicional = false;
  for (const sequencia of sequencias) {
    for (let i = 0; i <= frases.length - sequencia.length; i++) {
      const captura = compararSequencia(sequencia, frases, i, ler);
      if (!captura) continue;
      const trecho = frases.slice(i, i + sequencia.length);
      if (!exemplos.size || (captura.citou && !citou) || (captura.adicional && !adicional)) {
        for (const frase of trecho) exemplos.add(frase);
      }
      for (const frase of trecho) todas.add(frase);
      citou ||= captura.citou;
      adicional ||= captura.adicional;
    }
  }
  return { citou, adicional, exemplos, todas };
}

// Fatos narrados: todos os elementos precisam aparecer numa janela de frases consecutivas.
function avaliarConjunto(regra, frases, termos) {
  const { alcance, padroes } = regra.conjunto;
  const buscas = padroes.map(padrao => compilar(expandir(padrao, termos)));
  // Cada frase é testada uma vez por padrão. A janela só consulta os resultados.
  const marcas = buscas.map(busca => frases.map(frase => busca.test(frase.normal)));
  const primeira = (marca, inicio, fim) => {
    for (let i = inicio; i < fim; i++) if (marca[i]) return frases[i];
    return undefined;
  };
  for (let inicio = 0; inicio < frases.length; inicio++) {
    const janela = frases.slice(inicio, inicio + alcance);
    const achadas = marcas.map(marca => primeira(marca, inicio, inicio + janela.length));
    if (achadas.every(Boolean)) {
      const exemplos = janela.filter(frase => achadas.includes(frase));
      return { pontos: regra.pontos, citou: false, evidencias: exemplos.map(frase => evidencia(frase, regra.motivo)) };
    }
  }
  return { pontos: 0, citou: false, evidencias: [] };
}

function avaliarLegado(regra, frases, termos) {
  const sufixo = regra.citacao
    ? '(?:,? (?:conforme |nos termos do |na forma do |segundo (?:o )?)?(?:art(?:igo)? )' + regra.citacao + ')?'
    : '';
  if (regra.inverte) {
    const inversa = fraseInteira(expandir(regra.inverte, termos), sufixo);
    const contraria = frases.find(frase => inversa.test(frase.normal));
    if (contraria) return { pontos: 0, citou: false, evidencias: [evidencia(contraria, DIVERGENCIA)] };
  }

  const candidatas = regra.zona === 'inicio' ? frases.slice(0, 3) : frases;
  const aceita = regra.aceita && fraseInteira(expandir(regra.aceita, termos), sufixo);
  const validas = aceita ? candidatas.filter(frase => aceita.test(frase.normal)) : [];
  const sequencias = (regra.variantes ?? []).map(variante => variante.map(padrao => fraseInteira(expandir(padrao, termos))));
  const variante = reconhecerVariantes(sequencias, candidatas, lerNormal);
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
  return { pontos, citou, evidencias: Array.from(exemplos, frase => evidencia(frase, regra.motivo)) };
}

function avaliarLivre(regra, frases, termos) {
  const padrao = texto => expandir(texto, termos);
  if (regra.inverte) {
    const inversa = fraseLivre(padrao(regra.inverte));
    const contraria = frases.find(frase => lerFormas(inversa, frase));
    if (contraria) return { pontos: 0, citou: false, evidencias: [evidencia(contraria, DIVERGENCIA)] };
  }

  const candidatas = regra.zona === 'inicio' ? frases.slice(0, 3) : frases;
  const aceita = regra.aceita && fraseLivre(padrao(regra.aceita));
  const validas = aceita ? candidatas.filter(frase => lerFormas(aceita, frase)) : [];
  const sequencias = (regra.variantes ?? []).map(variante => variante.map(texto => fraseLivre(padrao(texto))));
  const variante = reconhecerVariantes(sequencias, candidatas, lerFormas);
  const exemplos = new Map([...validas.slice(0, 1), ...variante.exemplos].map(frase => [frase, regra.motivo]));
  if (!exemplos.size) return { pontos: 0, citou: false, evidencias: [] };

  // A citação e a parcela adicional valem na frase reconhecida ou em outra frase do mesmo parágrafo.
  // Frase que só cita o dispositivo continua sem valor próprio.
  const todas = new Set([...validas, ...variante.todas]);
  const reconhecidas = [...todas];
  const paragrafos = new Set(reconhecidas.map(frase => frase.paragrafo));
  const vizinhas = frases.filter(frase => paragrafos.has(frase.paragrafo) && !todas.has(frase)
    && !soCitacao(frase.normal));
  const procurar = (confere, motivoVizinha) => {
    const propria = reconhecidas.find(confere);
    const fonte = propria ?? vizinhas.find(confere);
    if (fonte && !exemplos.has(fonte)) exemplos.set(fonte, propria ? regra.motivo : motivoVizinha);
    return Boolean(fonte);
  };

  let pontos = regra.pontos;
  const adicional = regra.adicional && compilar(padrao(regra.adicional.expressao));
  if (adicional && (variante.adicional
    || procurar(frase => adicional.test(frase.normal), 'Parcela do quesito no mesmo parágrafo.'))) {
    pontos += regra.adicional.pontos;
  }
  const dispositivo = regra.citacao && fraseLivre(padrao(regra.citacao));
  const citou = dispositivo ? procurar(frase => frase.citacoes.some(ref => dispositivo.test(ref))
    && (regra.citaInaplicabilidade || !/^(?:nao (?:se aplica|incide|se invoca)|e inaplicavel|afasta-se a aplicacao)\b/.test(frase.normal)),
    'Dispositivo citado no mesmo parágrafo.') : variante.citou;
  const ordem = [...exemplos].sort(([a], [b]) => frases.indexOf(a) - frases.indexOf(b));
  return { pontos, citou, evidencias: ordem.map(([frase, motivo]) => evidencia(frase, motivo)) };
}

export function avaliarRegra(regra, frases, { formatoLivre = false, termos = {} } = {}) {
  if (regra.conjunto) return avaliarConjunto(regra, frases, termos);
  return formatoLivre ? avaliarLivre(regra, frases, termos) : avaliarLegado(regra, frases, termos);
}

// Compila os padrões do formato livre e executa cada um duas vezes: o V8 gera o código nativo
// na segunda execução. Chamada na carga do Worker, tira esse custo do tempo de CPU das correções.
export function prepararRegra(regra, { formatoLivre = false, termos = {} } = {}) {
  const padrao = texto => expandir(texto, termos);
  const exercitar = expressao => { expressao.test('a'); expressao.test('a'); };
  for (const texto of regra.conjunto?.padroes ?? []) exercitar(compilar(padrao(texto)));
  if (!formatoLivre) return;
  for (const texto of [regra.aceita, regra.inverte, ...(regra.variantes ?? []).flat()].filter(Boolean)) {
    exercitar(fraseLivre(padrao(texto)));
  }
  if (regra.citacao) exercitar(fraseLivre(padrao(regra.citacao)));
  if (regra.adicional) exercitar(compilar(padrao(regra.adicional.expressao)));
}
