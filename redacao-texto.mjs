const familias = new Map([
  ['apelacao', 'apelacao'], ['apelacao civel', 'apelacao'], ['recurso de apelacao', 'apelacao'],
  ['agravo de instrumento', 'agravo'], ['recurso especial', 'especial'],
  ['contestacao', 'contestacao'], ['contestacao com reconvencao', 'contestacao'],
  ['peticao inicial', 'inicial'], ['peticao inicial com tutela de urgencia', 'inicial']
]);

const SEPARADOR = /(?<!\bart)(?<!\bnr)(?<!\bn)\.(?=\s|$)|;/iu;
// No formato livre, abreviaturas comuns em peças (arts., Exmo., Sr., Dr., V. Exa., inc., ss., fls.) não encerram a frase.
const SEPARADOR_LIVRE =
  /(?<!\b(?:arts?|nr|n|exm[oa]s?|ilm[oa]s?|srs?|sras?|drs?|dras?|exas?|inc|ss|fls?|cf))\.(?=\s|$)(?!\s*exas?\b)|;/i;

// Links em Markdown: a referência colada ao fim do trecho sai inteira; no meio da frase, fica o texto do link.
// O link final também fica só com o texto quando cita dispositivo ou completa a frase
// ("conforme o [art. 1.010 do CPC](…)", "do [CPC](…)").
// Os limites de tamanho mantêm o custo linear mesmo em textos com muitos colchetes.
const LINK_FINAL = /\(?\[([^\]\n]{0,300})\]\((?:https?:\/\/|www\.)[^)\s]{1,2000}\)\)?[\s.,;]*$/;
const LINK_INTERNO = /\[([^\]\n]{0,300})\]\((?:https?:\/\/|www\.)[^)\s]{1,2000}\)/g;
const CITA_DISPOSITIVO = /^\s*(?:arts?\b|artigos?\b|§)/i;
const PEDE_COMPLEMENTO =
  /(?:^|[ (])(?:o|a|os|as|do|da|dos|das|no|na|nos|nas|ao|aos|pelo|pela|pelos|pelas|de|em|e|ou|com|conforme|consoante|segundo|vide|cf\.?|art|arts\.?|artigos?)$/;

// Citação de dispositivo no texto normalizado: "conforme o art 1.013, § 3o, i, do cpc", "(arts 12 e 13 do cdc)".
const NUMERO = String.raw`\d+(?:\.\d{3})*(?:-[a-z])?o?`;
const ITEM = String.raw`(?:${NUMERO}|§§? ?${NUMERO}|paragrafo (?:unico|${NUMERO})|(?:inciso )?[ivxl]+\b|alinea "?[a-z]"?|caput)`;
const DIPLOMA = String.raw`(?:d[oa] )?(?:cpc(?:/(?:20)?15)?|cdc|cc(?:/(?:20)?02)?|cf(?:/(?:19)?88)?|crfb(?:/(?:19)?88)?|codigo (?:de processo civil|de defesa do consumidor|civil)|mesmo codigo|referido (?:codigo|diploma)|mesmo diploma|constituicao(?: federal)?|lei (?:no |n\. ?)?\d+(?:\.\d{3})*(?:\/\d{2,4}|, de \d{4})|lei de arbitragem)`;
const CITACAO = String.raw`\(?(?:(?:(?:conforme|consoante|segundo|como)(?: (?:dispoe|preve|determina|estabelece|prescreve))?|nos termos|na forma|a luz|por forca|com fundamento|com base|de acordo com|em conformidade com|ex vi|nos moldes)(?: d[oa]s?| n[oa]s?)? )?(?:o |os )?(?:arts?|artigos?) ${ITEM}(?:(?:,| e|, e) ${ITEM})*,? ${DIPLOMA}\)?`;
const CONECTOR = '(?:assim|portanto|ademais|alem disso|diante disso|dessa forma|desse modo|deste modo|destarte|logo|por isso|por conseguinte|com efeito|de fato|nesse sentido|no caso(?: concreto| em tela| em exame| dos autos)?|no presente caso|nesse caso|neste caso|na especie|outrossim|por fim|finalmente|em seguida|contudo|todavia|entretanto|no entanto|ocorre que|sendo assim|em suma|por outro lado)';
const ABERTURA = new RegExp('^(?:' + CONECTOR + ',? )?(?:' + CITACAO + ',? )?');
const FECHO = new RegExp('(?:,? ' + CITACAO + ')+$');
const SO_CITACAO = new RegExp('^(?:' + CITACAO + ')$');

function normalizar(texto) {
  return texto.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/\bart(?:igo)?\.\s*/g, 'art ').replace(/\s+/g, ' ').trim();
}

// Até 20 referências seguidas no fim do trecho saem inteiras. Links restantes ficam só com o texto.
function semLinks(trecho) {
  if (!trecho.includes('](')) return trecho;
  let texto = trecho;
  for (let i = 0; i < 20; i++) {
    const link = LINK_FINAL.exec(texto);
    if (!link) break;
    const antes = texto.slice(0, link.index);
    if (CITA_DISPOSITIVO.test(link[1]) || PEDE_COMPLEMENTO.test(normalizar(antes.slice(-40)))) break;
    texto = antes.trimEnd();
  }
  return texto.replace(LINK_INTERNO, '$1');
}

function prepararLivre(trecho) {
  return semLinks(trecho)
    .replace(/\*\*|__/g, '').replace(/[–—]/g, '-')
    .replace(/^(?:>\s*)+/, '').replace(/^(?:[-*+•]|[a-z]\)|\d{1,2}\))\s+/i, '')
    .replace(/\barts\.\s*/gi, 'arts ');
}

// Formas comparadas no formato livre: a frase inteira e a frase sem o conectivo inicial e sem as citações das pontas.
function formasLivres(normal) {
  const semAbertura = normal.replace(ABERTURA, '');
  return [...new Set([normal, semAbertura, normal.replace(FECHO, ''), semAbertura.replace(FECHO, '')])].filter(Boolean);
}

export function soCitacao(normal) {
  return SO_CITACAO.test(normal);
}

// Cada linha do texto é um parágrafo. As frases guardam o parágrafo de origem.
export function separarFrases(texto, formatoLivre) {
  if (!formatoLivre) {
    return texto.split(/\n+/).flatMap((linha, paragrafo) => linha.split(SEPARADOR)
      .map(trecho => trecho.trim()).filter(Boolean)
      .map(original => ({ original, paragrafo, normal: normalizar(original) })));
  }
  return texto.split(/\n+/).flatMap((linha, paragrafo) => linha.split(SEPARADOR_LIVRE)
    .map(trecho => trecho.trim()).filter(Boolean)
    .map(original => ({ original, paragrafo, normal: normalizar(prepararLivre(original)) }))
    .filter(frase => frase.normal)
    .map(frase => ({ ...frase, formas: formasLivres(frase.normal) })));
}

export function tituloIncompativel(frases, peca) {
  const declarados = new Set(frases.slice(0, 8).map(frase => familias.get(frase.normal)).filter(Boolean));
  return declarados.size === 1 && !declarados.has(familias.get(normalizar(peca)));
}
