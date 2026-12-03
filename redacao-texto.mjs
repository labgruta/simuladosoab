const familias = new Map([
  ['apelacao', 'apelacao'], ['apelacao civel', 'apelacao'], ['recurso de apelacao', 'apelacao'],
  ['agravo de instrumento', 'agravo'], ['recurso especial', 'especial'],
  ['contestacao', 'contestacao'], ['contestacao com reconvencao', 'contestacao'],
  ['peticao inicial', 'inicial'], ['peticao inicial com tutela de urgencia', 'inicial']
]);

const SEPARADOR = /(?<!\bart)(?<!\bnr)(?<!\bn)\.(?=\s|$)|;/iu;
// No formato livre, abreviaturas comuns em peças (arts., Exmo., Sr., Dr., V. Exa., inc., ss., fls.) não encerram a frase.
// Reticências de dado omitido ("OAB/... nº ...") também não: o último ponto de "..." não divide.
const SEPARADOR_LIVRE =
  /(?<!\b(?:arts?|nr|n|exm[oa]s?|ilm[oa]s?|srs?|sras?|drs?|dras?|exas?|inc|ss|fls?|cf))(?<!\.\.)\.(?=\s|$)(?!\s*exas?\b)|;/i;

// Links em Markdown: a referência colada ao fim do trecho sai inteira; no meio da frase, fica o texto do link.
// O link final também fica só com o texto quando cita dispositivo ou completa a frase
// ("conforme o [art. 1.010 do CPC](…)", "do [CPC](…)").
// Os limites de tamanho mantêm o custo linear mesmo em textos com muitos colchetes.
const LINK_FINAL = /\(?\[([^\]\n]{0,300})\]\((?:https?:\/\/|www\.)[^)\s]{1,2000}\)\)?[\s.,;]*$/;
const LINK_INTERNO = /\[([^\]\n]{0,300})\]\((?:https?:\/\/|www\.)[^)\s]{1,2000}\)/g;
const CITA_DISPOSITIVO = /^\s*(?:arts?\b|artigos?\b|§)/i;
const PEDE_COMPLEMENTO =
  /(?:^|[ (])(?:o|a|os|as|do|da|dos|das|no|na|nos|nas|ao|aos|pelo|pela|pelos|pelas|de|em|e|ou|com|conforme|consoante|segundo|vide|cf\.?|art|arts\.?|artigos?)$/;

// Citação de dispositivo no texto normalizado: "conforme o art 1.013, § 3o, i, do cpc", "(arts 12 e 13 do cdc)",
// "(art 337, x, e art 336 do cpc)". No fim da frase, citações seguidas podem vir unidas por "e".
const NUMERO = String.raw`\d+(?:\.\d{3})*(?:-[a-z])?o?`;
const ITEM = String.raw`(?:${NUMERO}|§§? ?${NUMERO}|paragrafo (?:unico|${NUMERO})|(?:inciso )?[ivxl]+\b|alinea "?[a-z]"?|caput)`;
const DIPLOMA = String.raw`(?:d[oa] )?(?:cpc(?:/(?:20)?15)?|cdc|cc(?:/(?:20)?02)?|cf(?:/(?:19)?88)?|crfb(?:/(?:19)?88)?|codigo (?:de processo (?:civil|penal)|de defesa do consumidor|tributario nacional|civil|penal)|cpp|cp|ctn|clt|eca|mesmo codigo|referido (?:codigo|diploma)|mesmo diploma|constituicao(?: federal)?|lei (?:no |n\. ?)?\d+(?:\.\d{3})*(?:\/\d{2,4}|, de \d{4})?|lei de arbitragem|lei (?:do inquilinato|de locacoes)|marco civil(?: da internet)?|estatuto d[ao] (?:pessoa )?idos[ao])`;
// Cada artigo de uma enumeração herda o diploma que a encerra. Incisos e parágrafos
// pertencem ao artigo anterior. A regra do espelho compara a referência inteira.
const ORDINAL = '(?:primeir[oa]|segund[oa]|terceir[oa]|quart[oa]|quint[oa]|sext[oa]|setim[oa]|oitav[oa]|non[oa]|decim[oa])';
const PARAGRAFOS = String.raw`(?:§§? ?|paragrafos? )(?:unico|${ORDINAL}|${NUMERO})(?:(?:, | e )(?:§ ?)?\d+o?(?=,| |$))*`;
const SUBDIVISAO = String.raw`(?:${PARAGRAFOS}|(?:inciso )?[ivxlcdm]+\b|(?:alinea )?"[a-z]"|alinea [a-z]\b|[a-z](?=,|$)|caput)`;
const ARTIGO_COMPLETO = String.raw`${NUMERO}(?:(?:,? |,? e )${SUBDIVISAO})*`;
const GRUPO_ARTIGOS = new RegExp(String.raw`\b(?:arts?|artigos?) ((?:${ARTIGO_COMPLETO})(?:(?:, |,? e )(?:(?:o |os )?(?:arts?|artigos?) )?${ARTIGO_COMPLETO})*)(?:,? (${DIPLOMA}))?`, 'g');
const PRIMEIRO_GRUPO = new RegExp(GRUPO_ARTIGOS.source);
const ARTIGOS_DO_GRUPO = new RegExp(ARTIGO_COMPLETO, 'g');
const DIPLOMA_ANTES = new RegExp(String.raw`\b(${DIPLOMA})\s*[:,(]\s*$`);
const INCISO_DO_PARAGRAFO = /((?:§ ?\d+o?|paragrafo \w+)),? (?:inciso )?[ivxlcdm]+(?:,? (?:alinea )?"?[a-z]"?)?$/;
const CONTINUA_REFERENCIA = /^(?:[\w/-]|\.\d|,? (?:§|paragrafo|inciso|alinea|d[oa]s?\b|lei\b|codigo\b|cpc\b|cdc\b|cc\b|cf\b))/;

function extrairCitacoes(normal) {
  if (!/\bart/.test(normal)) return [];
  const referencias = [];
  for (const grupo of normal.matchAll(GRUPO_ARTIGOS)) {
    if (CONTINUA_REFERENCIA.test(normal.slice(grupo.index + grupo[0].length))) continue;
    let fonte = grupo[2];
    if (!fonte) {
      const anterior = DIPLOMA_ANTES.exec(normal.slice(Math.max(0, grupo.index - 90), grupo.index));
      if (anterior) {
        const nome = anterior[1].replace(/^d[oa] /, '');
        fonte = (/^(?:lei|constituicao|cf|crfb|clt)/.test(nome) ? 'da ' : 'do ') + nome;
      }
    }
    const diploma = fonte ? ' ' + fonte : '';
    for (const [artigo] of grupo[1].matchAll(ARTIGOS_DO_GRUPO)) {
      referencias.push(artigo + diploma);
      // Citar o inciso também identifica seu parágrafo. O inverso não basta.
      const paragrafo = artigo.replace(INCISO_DO_PARAGRAFO, '$1');
      if (paragrafo !== artigo) referencias.push(paragrafo + diploma);
    }
  }
  return referencias;
}

const CITACAO = String.raw`\(?(?:(?:(?:conforme|consoante|segundo|como)(?: (?:dispoe|preve|determina|estabelece|prescreve))?|nos termos|na forma|a luz|por forca|com fundamento|com base|de acordo com|em conformidade com|ex vi|nos moldes)(?: d[oa]s?| n[oa]s?)? )?(?:o |os )?(?:arts?|artigos?) ${ITEM}(?:(?:,| e|, e) (?:(?:o )?arts? )?${ITEM})*,? ${DIPLOMA}\)?`;
const CONECTOR = '(?:assim|portanto|ademais|alem disso|diante disso|dessa forma|desse modo|deste modo|destarte|logo|por isso|por conseguinte|com efeito|de fato|nesse sentido|no caso(?: concreto| em tela| em exame| dos autos)?|no presente caso|nesse caso|neste caso|na especie|outrossim|por fim|finalmente|em seguida|contudo|todavia|entretanto|no entanto|ocorre que|sendo assim|em suma|por outro lado)';
const ABERTURA = new RegExp('^(?:' + CONECTOR + ',? )?(?:' + CITACAO + ',? )?');
const FECHO = new RegExp('(?:(?:,| e|, e)? ' + CITACAO + ')+$');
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

// Também saem as marcas de citação (>) e de título (# a ######) do início da linha.
function prepararLivre(trecho) {
  return semLinks(trecho)
    .replace(/^(?:>\s*)+/, '').replace(/^#{1,6}\s+/, '')
    .replace(/^(?:[-*+•]|\([a-z\d]{1,2}\)|[a-z]\)|\d{1,2}\))\s+/i, '')
    .replace(/(\*{1,3}|_{1,3})(?=\S)([^\n*_]+?)\1(?!\w)/g, '$2')
    .replace(/(?<!\.)\.$/, '').replace(/[‐‑–—]/g, '-').replace(/[“”]/g, '"')
    .replace(/(\d)\.([ºª°])/g, '$1$2').replace(/(\d)°/g, '$1º')
    .replace(/\b(?:arts\.|artigos\b)\s*/gi, 'arts ').replace(/\bartigo\b/gi, 'art')
    .replace(/\binc\.\s*/gi, 'inciso ');
}

// Limites que mantêm o tempo de correção proporcional ao tamanho do texto, mesmo em texto colado sem pontuação.
// Uma frase com mais de MAX_FRASE caracteres é dividida em trechos, cortados no último espaço antes do limite.
// As citações do fim da frase são procuradas só nos últimos JANELA_FECHO caracteres.
const MAX_FRASE = 1500;
const JANELA_FECHO = 400;

function dividirLonga(trecho) {
  const partes = [];
  let resto = trecho;
  while (resto.length > MAX_FRASE) {
    const espaco = resto.lastIndexOf(' ', MAX_FRASE);
    const corte = espaco > MAX_FRASE / 2 ? espaco : MAX_FRASE;
    partes.push(resto.slice(0, corte));
    resto = resto.slice(corte);
  }
  partes.push(resto);
  return partes;
}

function semFecho(normal) {
  const inicio = Math.max(0, normal.length - JANELA_FECHO);
  const fecho = FECHO.exec(normal.slice(inicio));
  return fecho ? normal.slice(0, inicio + fecho.index) : normal;
}

// Formas comparadas no formato livre: a frase inteira e a frase sem o conectivo inicial e sem as citações das pontas.
function formasLivres(normal) {
  const semAbertura = normal.replace(ABERTURA, '').replace(/^(?:solicita(?:-se)?|solicito|requisita(?:-se)?|postula-se|pleiteia-se) (?=[ao]s? |que )/, 'requer ');
  return [...new Set([normal, semAbertura, semFecho(normal), semFecho(semAbertura)])].filter(Boolean);
}

export function soCitacao(normal) {
  if (!/\bart/.test(normal)) return false;
  const grupo = PRIMEIRO_GRUPO.exec(normal);
  if (grupo && /^\)?$/.test(normal.slice(grupo.index + grupo[0].length))) {
    const antes = normal.slice(0, grupo.index);
    if (!antes || antes === '(' || DIPLOMA_ANTES.exec(antes)?.index === 0) return true;
  }
  return SO_CITACAO.test(normal);
}

// Cada linha do texto é um parágrafo. Os trechos guardam o parágrafo de origem.
function separarTrechos(texto, formatoLivre) {
  return texto.split(formatoLivre ? /\r\n|[\r\n\u2028\u2029]/ : /\n+/).flatMap((linha, paragrafo) => {
    const numeracao = formatoLivre && /^\s*(?:>\s*)?\d{1,2}\.\s+/.exec(linha);
    const conteudo = numeracao ? linha.slice(numeracao[0].length) : linha;
    const partes = formatoLivre ? conteudo.split(SEPARADOR_LIVRE).flatMap(dividirLonga) : linha.split(SEPARADOR);
    return partes.map(trecho => trecho.trim()).filter(Boolean).map((original, i) => ({
      original, paragrafo, ...(numeracao && i === 0 ? { itemNumerado: true } : {})
    }));
  });
}

// Contagem barata, feita antes da normalização: o Worker recusa textos com frases demais.
export function contarFrases(texto, formatoLivre) {
  return separarTrechos(texto, formatoLivre).length;
}

// Pedidos em lista: "o apelante requer:" seguido de itens ("a reforma da sentença", "a procedência…").
// Cada item também é comparado com o verbo do pedido à frente ("requer a reforma da sentença").
// A lista acaba no fecho da peça, em outro "requer:" ou depois de MAX_ITENS frases.
// No texto todo, no máximo MAX_COMPOSTOS itens ganham a forma composta (limite de tempo de CPU).
const CABECALHO_SECAO = /^(?:[IVXLCDM]+\s*[-–—]|(?:dos? |das? )(?:fatos|direito|merito|pedidos|requerimentos)\s*:?$)/i;
const PEDIDO_LISTA = /(?:^|[ ,])(requer(?:-se)?|requerem|requeiro|pede(?:-se)?|pedem|pugna(?:m)?|postula(?:m)?|pleiteia(?:m)?|solicita(?:-se)?|solicito)(?: (?:a vossa excelencia|a v\. ?exa\.?|a vossas excelencias|ao (?:e(?:gregio)?\.? )?tribunal|a (?:esta |essa )?(?:e(?:gregia)?\.? )?(?:camara|corte)))?(?: que)?:$/;
const NAO_PEDE = /\b(?:nao|nunca|jamais|tampouco|nem|deix\w* de) (?:se )?$/;
const REJEITA_AFIRMACAO = /^(?:(?:e (?:falso|incorreto|inveridico)|nao e (?:verdade|verdadeiro|correto)) (?:afirmar |dizer |sustentar )?que |(?:indaga|pergunta|questiona)-se se )/;
const MARCA_ITEM = /^(?:>\s*)?(?:[-*+•] |\(?[a-z\d]{1,2}\) )/i;
const PEDIDO_SEM_MARCA = /^(?:(?:a|o|as|os) (?:julgamento|procedencia|improcedencia|reforma|provimento|conhecimento|reconhecimento|condenacao|intimacao|citacao|inversao|concessao|deferimento|indeferimento|producao|juntada|remessa|restituicao|indenizacao|gratuidade|anulacao|acolhimento|declaracao|expedicao|fixacao|aplicacao|restituir|indenizar)\b|(?:que |seja[m]? ))/;
const FIM_LISTA = /^(?:nest[ea]s? termos|termos em que|pede(?: e espera)? deferimento|e o que se requer)/;
const MAX_ITENS = 30;
const MAX_COMPOSTOS = 60;

function comPedidos(frases) {
  let verbo = null;
  let negada = false;
  let exigeMarcador = false;
  let restantes = 0;
  let compostos = 0;
  return frases.map(frase => {
    const formas = formasLivres(frase.normal);
    const pedido = PEDIDO_LISTA.exec(frase.normal);
    let item = false;
    if (verbo || negada) {
      const marcado = frase.itemNumerado || MARCA_ITEM.test(frase.original);
      item = marcado || (!exigeMarcador && PEDIDO_SEM_MARCA.test(frase.normal));
      exigeMarcador = !item;
      if (pedido || restantes-- <= 0 || FIM_LISTA.test(frase.normal)
        || CABECALHO_SECAO.test(frase.normal) || /^#{1,6} /.test(frase.original)) {
        verbo = null;
        negada = false;
      }
    }
    if ((negada && item) || formas.some(forma => REJEITA_AFIRMACAO.test(forma)) || frase.normal.endsWith('?')) {
      // Mantém a posição entre duas frases, sem usar a negativa como evidência.
      return { ...frase, normal: '', formas: [], citacoes: [] };
    }
    if (verbo && item && compostos++ < MAX_COMPOSTOS) formas.push(...formasLivres(verbo + ' ' + frase.normal));
    if (pedido) {
      negada = NAO_PEDE.test(frase.normal.slice(0, pedido.index + 1));
      verbo = negada ? null : pedido[1];
      restantes = MAX_ITENS;
      exigeMarcador = false;
    }
    return { ...frase, formas: [...new Set(formas)], citacoes: extrairCitacoes(frase.normal) };
  });
}

export function separarFrases(texto, formatoLivre) {
  const trechos = separarTrechos(texto, formatoLivre);
  if (!formatoLivre) return trechos.map(trecho => ({ ...trecho, normal: normalizar(trecho.original) }));
  return comPedidos(trechos.map(trecho => ({ ...trecho, normal: normalizar(prepararLivre(trecho.original)) }))
    .filter(frase => frase.normal));
}

export function tituloIncompativel(frases, peca) {
  const declarados = new Set(frases.slice(0, 8).map(frase => familias.get(frase.normal)).filter(Boolean));
  return declarados.size === 1 && !declarados.has(familias.get(normalizar(peca)));
}
