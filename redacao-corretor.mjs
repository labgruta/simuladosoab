import { separarFrases, tituloIncompativel } from './redacao-texto.mjs';
import { avaliarRegra } from './redacao-regras.mjs';

function avaliarQuesito({ exige, valores, regras = [] }, frases) {
  const parcelas = regras.map(regra => avaliarRegra(regra, frases));
  // A citação vinculada vale dez centésimos uma única vez por quesito.
  const citacao = parcelas.some(parcela => parcela.citou) ? 10 : 0;
  const soma = parcelas.reduce((total, parcela) => total + parcela.pontos, citacao);
  const pontos = valores.includes(soma) ? soma : 0;
  const pendente = Math.max(...valores) - pontos;
  const evidencias = parcelas.flatMap(parcela => parcela.evidencias);
  const observacoes = [];
  if (pendente) observacoes.push(regras.length
    ? 'Confira as parcelas restantes. A regra só confirma formulações previstas.'
    : 'A interpretação deste quesito exige conferência da peça.');
  return { exige, valores, pontos, pendente, evidencias, observacoes };
}

function zerarQuesito({ exige, valores }) {
  return { exige, valores, pontos: 0, pendente: 0, evidencias: [],
    observacoes: ['Peça incompatível com a indicada no espelho.'] };
}

export function corrigir(caso, texto) {
  const frases = separarFrases(texto, caso.formatoLivre);
  const pecaInadequada = tituloIncompativel(frases, caso.peca);
  const quesitos = pecaInadequada
    ? caso.quesitos.map(zerarQuesito)
    : caso.quesitos.map(quesito => avaliarQuesito(quesito, frases));
  const confirmados = quesitos.reduce((total, quesito) => total + quesito.pontos, 0);
  return { caso: caso.id, versao: caso.versao, fonte: caso.fonte, peca: caso.peca, nota: caso.nota,
    pecaInadequada, confirmados, pendentes: pecaInadequada ? 0 : 500 - confirmados, quesitos };
}
