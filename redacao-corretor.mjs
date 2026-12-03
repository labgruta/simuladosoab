import { separarFrases, tituloIncompativel } from './redacao-texto.mjs';
import { avaliarRegra, prepararRegra } from './redacao-regras.mjs';

// Texto de aquecimento: link colado, conectivo, citação nas pontas e frase que só cita o dispositivo.
const AMOSTRA = 'Assim, conforme o art. 1º do CPC, o texto segue. [fonte](https://exemplo.invalid)\nArt. 2º, § 1º, do CPC.';

function avaliarQuesito({ exige, valores, regras = [] }, frases, opcoes) {
  const parcelas = regras.map(regra => avaliarRegra(regra, frases, opcoes));
  // A citação vinculada vale dez centésimos uma única vez por quesito.
  const citacao = parcelas.some(parcela => parcela.citou) ? 10 : 0;
  const soma = parcelas.reduce((total, parcela) => total + parcela.pontos, citacao);
  const pontos = valores.includes(soma) ? soma : 0;
  const pendente = Math.max(...valores) - pontos;
  // Duas parcelas podem apontar o mesmo trecho pelo mesmo motivo: ele aparece uma vez.
  const vistas = new Set();
  const evidencias = parcelas.flatMap(parcela => parcela.evidencias).filter(({ trecho, motivo }) => {
    const chave = motivo + '\n' + trecho;
    return !vistas.has(chave) && vistas.add(chave);
  });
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
  const opcoes = { formatoLivre: Boolean(caso.formatoLivre), termos: caso.termos };
  const pecaInadequada = tituloIncompativel(frases, caso.peca);
  const quesitos = pecaInadequada
    ? caso.quesitos.map(zerarQuesito)
    : caso.quesitos.map(quesito => avaliarQuesito(quesito, frases, opcoes));
  const confirmados = quesitos.reduce((total, quesito) => total + quesito.pontos, 0);
  return { caso: caso.id, versao: caso.versao, fonte: caso.fonte, peca: caso.peca, nota: caso.nota,
    pecaInadequada, confirmados, pendentes: pecaInadequada ? 0 : 500 - confirmados, quesitos };
}

// Deixa o caso pronto para corrigir: padrões compilados e funções já executadas.
export function prepararCaso(caso) {
  const opcoes = { formatoLivre: Boolean(caso.formatoLivre), termos: caso.termos };
  for (const quesito of caso.quesitos) for (const regra of quesito.regras ?? []) prepararRegra(regra, opcoes);
  for (const texto of [AMOSTRA, AMOSTRA, caso.enunciado]) corrigir(caso, texto);
}
