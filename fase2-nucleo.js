"use strict";
// Regras de identificação da peça cabível, leitura de artigos e correção.
const Fase2Nucleo = (() => {
  const PECAS = [
    { id: "inicial", nome: "Inicial", criterio: "A petição inicial leva o pedido ao Judiciário. Confira no enunciado qual providência a parte pretende obter e qual ação permite pedi-la." },
    { id: "inicial-tutela", nome: "Inicial com tutela de urgência", criterio: "A parte precisa iniciar a ação e obter uma providência antes da sentença. Identifique qual medida é urgente e quais fatos justificam sua concessão antecipada." },
    { id: "contestacao", nome: "Contestação", criterio: "A contestação permite ao réu responder aos pedidos do autor. Verifique quais alegações e pedidos da inicial a defesa pretende afastar." },
    { id: "contestacao-reconvencao", nome: "Contestação com reconvenção", criterio: "Na contestação, o réu se defende. Na reconvenção, formula contra o autor um pedido próprio, ligado à ação principal ou ao fundamento da defesa." },
    { id: "agravo", nome: "Agravo de Instrumento", criterio: "O agravo de instrumento leva ao tribunal uma decisão interlocutória que admite impugnação imediata. Identifique o que o juiz decidiu no curso do processo e a hipótese de cabimento." },
    { id: "apelacao", nome: "Apelação Cível", criterio: "A apelação permite impugnar a sentença. Identifique o capítulo que prejudicou a parte e se ela busca a reforma ou a anulação do julgamento." },
    { id: "resp", nome: "Recurso Especial", criterio: "O recurso especial leva ao STJ uma questão de direito federal decidida em única ou última instância por TJ ou TRF. Confira qual hipótese do art. 105, III, da Constituição se aplica ao acórdão." },
  ];
  const PECA = Object.fromEntries(PECAS.map((p) => [p.id, p]));

  // Fundamento de cabimento de cada peça; cada caso do banco pode acrescentar artigos.
  // Cada grupo é uma lista de alternativas: basta citar uma delas.
  const FUNDAMENTO_PADRAO = {
    "inicial": [["CPC 319"], ["CPC 320"]],
    "inicial-tutela": [["CPC 319"], ["CPC 300", "CPC 303", "CPC 305"]],
    "contestacao": [["CPC 335"], ["CPC 336"]],
    "contestacao-reconvencao": [["CPC 335"], ["CPC 336"], ["CPC 343"]],
    "agravo": [["CPC 1015"], ["CPC 1016"], ["CPC 1017"]],
    "apelacao": [["CPC 1009"], ["CPC 1010"]],
    "resp": [["CF 105"], ["CPC 1029"], ["CPC 1035-A"]],
  };
  // Mesma peça, com ou sem o pedido a mais: erro parcial, não peça inadequada.
  const MESMA_PECA = { "inicial": "inicial-tutela", "inicial-tutela": "inicial", "contestacao": "contestacao-reconvencao", "contestacao-reconvencao": "contestacao" };

  function normalizar(s) {
    return String(s == null ? "" : s).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[ºª°]/g, "o");
  }

  // ---------- reconhecer a peça escrita por extenso ----------
  const INADEQUADAS = [
    [/ embargos de declaracao | embargos declaratorios | aclaratorios /, "Embargos de declaração"],
    [/ embargos de terceiros? /, "Embargos de terceiro"],
    [/ embargos (a|da|na) execucao | embargos do (devedor|executado) /, "Embargos à execução"],
    [/ embargos monitorios | embargos (a|da|na) (acao )?monitoria /, "Embargos monitórios"],
    [/ embargos de divergencia /, "Embargos de divergência"],
    [/ embargos infringentes /, "Embargos infringentes"],
    [/ mandado de seguranca /, "Mandado de segurança"],
    [/ memoriais | alegacoes finais /, "Memoriais"],
    [/ recurso extraordinario /, "Recurso extraordinário"],
    [/ recurso ordinario /, "Recurso ordinário"],
    [/ recurso inominado /, "Recurso inominado"],
    [/ rescisoria /, "Ação rescisória"],
    [/ reclamacao /, "Reclamação"],
    [/ impugnacao (ao|a|de) (cumprimento|execucao) /, "Impugnação ao cumprimento de sentença"],
    [/ (excecao|objecao) de pre ?executividade /, "Exceção de pré-executividade"],
    [/ cumprimento (de|da) sentenca /, "Cumprimento de sentença"],
    [/ execucao /, "Execução"],
    [/ habeas corpus /, "Habeas corpus"],
    [/ habeas data /, "Habeas data"],
    [/ embargos /, "Embargos"],
  ];
  const NOMES_DE_ACAO = / (inicial|exordial|acao|acoes|demanda|consignacao|indenizat[a-z]*|interdicao|curatela|monitoria|revisional|cobranca|usucapiao|despejo|reintegracao|interdito proibitorio|manutencao de posse|obrigacao de (nao )?fazer|declaratoria|anulatoria|divorcio|alimentos|investigacao de paternidade|inventario|adjudicacao compulsoria|reparacao|rescisao|resolucao contratual|busca e apreensao|pauliana) /;
  const TUTELA = / (tutelas?|liminar|liminarmente|cautelar|curatela provisoria|curador provisorio|antecipacao|antecipada|antecipatoria) /;

  function reconhecerPeca(texto) {
    const frase = normalizar(texto).trim();
    if (!frase) return { tipo: "vazio" };
    // A peça impugnada e a justificativa podem mencionar outros instrumentos.
    const afirmacao = frase.split(/\b(?:pois|porque|uma vez que)\b/)[0];
    const contexto = /\b(?:contra|em face (?:de|da|do))\s+(?:(?:a|o|uma?)\s+)?(?:sentenca|acordao|decisao|despacho|indeferimento|deferimento|contestacao|apelacao|agravo|recurso|embargos)\b/;
    const prefixo = afirmacao.split(contexto)[0].trim();
    const titulo = prefixo || afirmacao;
    const opcoes = titulo.replace(/\bc\s*\//g, "com ").replace(/\bcontestacao\s*\/\s*reconvencao\b/g, "contestacao com reconvencao").split(/\bou\b|\s*\/\s*|(?:\be|[,;])(?=\s+(?:a |o )?(?:apelacao|apelo|agravo|recurso|resp|contestacao|embargos|mandado de seguranca|peticao inicial)\b)/);
    const nomes = opcoes.map(classificarNome).filter(r => r.tipo !== "nada");
    if (nomes.some(r => r.qual === "afirmativa")) return { tipo: "especificar", qual: "afirmativa" };
    if (new Set(nomes.map(r => r.id || r.nome || r.qual)).size > 1) {
      return { tipo: "especificar", qual: "unica" };
    }
    // A barra também faz parte de citações e de combinações como contestação c/ reconvenção.
    return classificarNome(titulo);
  }

  function classificarNome(texto) {
    const t = " " + texto.replace(/[^a-z0-9]+/g, " ").trim() + " ";
    const tem = (re) => re.test(t);
    if (tem(/ (?:nao (?:cabe |cabera |(?:e |seria )(?:cabivel )?|se trata de |se interpoe )?|descarto |incabivel )(?:(?:interpor|apresentar|oferecer|ajuizar) )?(?:uma? |a |o )?(?:apelacao|apelo|agravo|recurso|resp|contestacao|embargos|acao|inicial|peticao|reconvencao) /)) return { tipo: "especificar", qual: "afirmativa" };
    if (tem(/ contrarrazo(es|ao)? | contrarrazoes /)) return { tipo: "inadequada", nome: "Contrarrazões" };
    if (tem(/ replica | impugnacao a contestacao /)) return { tipo: "inadequada", nome: "Réplica" };
    if (tem(/ aresp | agravo (interno|regimental|retido|em recurso|em resp|nos proprios autos) /)) return { tipo: "inadequada", nome: "Agravo interno ou em recurso especial" };
    if (tem(/ embargos (?:de declaracao|declaratorios) (?:em|na|no|nos autos d[aeo]) /)) return { tipo: "inadequada", nome: "Embargos de declaração" };
    if (tem(/ recurso especial | resp | r esp | rec esp | rec especial /)) return { tipo: "peca", id: "resp" };
    if (tem(/ agravo de instrumento | agravo instrumental /)) return { tipo: "peca", id: "agravo" };
    if (tem(/ agravo /)) return { tipo: "especificar", qual: "agravo" };
    if (tem(/ apelacao | apelo /)) return { tipo: "peca", id: "apelacao" };
    if (tem(/ contestacao /) && tem(/ sem (?:pedido de )?reconvencao /)) return { tipo: "peca", id: "contestacao" };
    if (tem(/ reconvencao | reconvencional /)) {
      if (tem(/ contestacao /)) return { tipo: "peca", id: "contestacao-reconvencao" };
      return { tipo: "especificar", qual: "defesa" };
    }
    if (tem(/ contestacao /)) return { tipo: "peca", id: "contestacao" };
    for (const [re, nome] of INADEQUADAS) if (tem(re)) return { tipo: "inadequada", nome };
    const inicial = tem(NOMES_DE_ACAO);
    if (inicial && tem(/ sem (?:pedido (?:de )?)?(?:tutela|liminar) /)) return { tipo: "peca", id: "inicial" };
    if (tem(TUTELA) && !tem(/ tutela (?:da |de )?evidencia /)) {
      return inicial ? { tipo: "peca", id: "inicial-tutela" } : { tipo: "especificar", qual: "pedido" };
    }
    if (inicial) return { tipo: "peca", id: "inicial" };
    if (tem(/ recurso /)) return { tipo: "especificar", qual: "recurso" };
    return { tipo: "nada" };
  }

  // ---------- ler os artigos citados ----------
  const LEIS_NOME = { CPC: "do CPC", CC: "do CC", CF: "da CF", CDC: "do CDC", L8245: "da Lei 8.245/1991", L12965: "da Lei 12.965/2014", L10741: "da Lei 10.741/2003", L4591: "da Lei 4.591/1964" };
  const LEIS = [
    [/codigo de processo civil|\bn?cpc\b/g, "CPC"],
    [/codigo de defesa do consumidor|\bcdc\b/g, "CDC"],
    [/codigo civil|\bcc\b/g, "CC"],
    [/constituicao( federal| da republica)?|\bcrfb\b|\bcf\b/g, "CF"],
    [/estatuto (da pessoa idosa|do idoso)/g, "L10741"],
    [/marco civil( da internet)?/g, "L12965"],
    [/lei do inquilinato|lei de locacoes/g, "L8245"],
    [/\blei\s*(?:n\s*\.?\s*o?\s*\.?\s*)?(\d{1,2}\.?\d{3})(?:\s*\/\s*\d{2,4})?/g, null],
  ];
  const PALAVRAS_DE_CITACAO = new Set(("e ou c inciso incisos inc paragrafo paragrafos par unico caput alinea alineas letra do da de dos das " +
    "art arts artigo artigos codigo processo civil defesa consumidor constituicao federal republica cpc ncpc cc cf cdc crfb " +
    "lei n no estatuto pessoa idosa idoso marco internet inquilinato locacoes combinado cumulado com o os a as §").split(" "));

  function artigoChave(lei, num, sufixo) {
    return lei + " " + num.replace(/\./g, "") + (sufixo ? "-" + sufixo.toUpperCase() : "");
  }
  // "CPC 1035-A" -> "art. 1.035-A do CPC"
  function formatarArtigo(chave) {
    const [lei, art] = String(chave).split(" ");
    const m = /^(\d+)(-[A-Z])?$/.exec(art || "");
    const num = m ? (m[1].length >= 4 ? m[1].slice(0, -3) + "." + m[1].slice(-3) : m[1]) + (m[2] || "") : art;
    const nomeLei = LEIS_NOME[lei] || (lei && lei[0] === "L" ? "da Lei " + lei.slice(1).replace(/(\d)(\d{3})$/, "$1.$2") : "");
    return "art. " + num + (nomeLei ? " " + nomeLei : "");
  }

  // "art. 1.009", "arts. 335 e 343 do CPC", "1.015, I", "art. 105, III, a, da CF" -> ["CPC 1009", ...].
  // Ignora parágrafos, súmulas, temas, valores, prazos e anos. Sem lei citada, assume o CPC.
  function extrairArtigos(texto) {
    const t = normalizar(texto);
    const leis = [];
    for (const [re, lei] of LEIS) {
      re.lastIndex = 0;
      let m;
      while ((m = re.exec(t))) leis.push({ ini: m.index, fim: m.index + m[0].length + (/^\s*\/\s*\d{2,4}\b/.exec(t.slice(re.lastIndex))?.[0].length || 0), lei: lei || "L" + m[1].replace(".", "") });
    }
    leis.sort((a, b) => a.ini - b.ini);
    const dentroDeLei = (p) => leis.some((l) => p >= l.ini && p < l.fim);
    const fimDaOracao = (p, dir) => {
      if (dir > 0) { const i = t.slice(p).search(/[;\n]/); return i < 0 ? t.length : p + i; }
      const a = Math.max(t.lastIndexOf(";", p), t.lastIndexOf("\n", p)); return a < 0 ? 0 : a;
    };
    const re = /(?<!\d|\d\.|\d,)(\d{1,2}\.\d{3}|\d{1,4})(?:\s*-\s*([a-z])\b)?(?![\d])/g;
    const saida = [];
    let m;
    while ((m = re.exec(t))) {
      const p = m.index, fim = p + m[0].length;
      if (dentroDeLei(p)) continue;
      const antes = t.slice(Math.max(0, p - 30), p);
      const depois = t.slice(fim, fim + 20);
      if (/(§+|paragrafos?|incisos?|alineas?|par\.?)\s*(\d+o?\s*(,|e|ou)\s*)*$/.test(antes)) continue;
      if (/\b(sumulas?|temas?|resp|aresp|re|decreto|resolucao|emenda|ec|ano|dia|n|no|numero)\s*\.?\s*$|r\$\s*$/.test(antes)) continue;
      if (/^\s*(dias|anos|meses|horas|minutos|%|reais|mil|milhoes|salarios|vezes|parcelas|o dia)/.test(depois)) continue;
      if (/^(,\d|\/\s*\d)/.test(depois)) continue;
      const num = m[1], sufixo = m[2] || "";
      if (/^(19|20)\d\d$/.test(num)) continue;
      const ini = fimDaOracao(p, -1);
      // contexto de artigo: um "art." antes, na mesma oração, só com palavras de citação no meio
      let ehArtigo = false;
      const trecho = t.slice(ini, p);
      let ultimoArt = -1;
      for (const a of trecho.matchAll(/\barts?\b|\bartigos?\b/g)) ultimoArt = a.index;
      if (ultimoArt >= 0) {
        const meio = trecho.slice(ultimoArt).split(/[^a-z0-9§]+/).filter(Boolean);
        ehArtigo = meio.every((w) => PALAVRAS_DE_CITACAO.has(w) || /^\d+o?$/.test(w) || /^[ivxlc]+$/.test(w) || w.length === 1 || /^arts?$|^artigos?$/.test(w));
      }
      if (!ehArtigo && /^\s*,?\s*(do|da|de)?\s*(n?cpc|cc|cf|cdc|crfb|codigo|constituicao|lei)\b/.test(depois)) ehArtigo = true;
      if (!ehArtigo && /\./.test(num)) ehArtigo = true;
      if (!ehArtigo) continue;
      const fimOr = fimDaOracao(fim, 1);
      const anterior = leis.filter(l => l.fim <= p && l.ini >= ini).pop();
      const seguinte = leis.find(l => l.ini >= fim && l.ini < fimOr);
      // “CF, art. 105 e CPC, art. 1.029” e “art. 105 da CF e art. 1.029 do CPC”.
      // Um diploma antes de “art.” pode abrir a próxima citação.
      const ligaAoArtigo = seguinte && /\b(?:do|da|de)\s*$/.test(t.slice(fim, seguinte.ini));
      const proximaCitacao = seguinte && !ligaAoArtigo && /^\s*[:,]?\s*art(?:igos?)?s?\b/.test(t.slice(seguinte.fim));
      const outroArtigo = seguinte && /\bart(?:igos?)?s?\b/.test(t.slice(fim, seguinte.ini));
      const usarSeguinte = seguinte && !proximaCitacao && !(anterior && outroArtigo && /^\s*[:,]?\s*art(?:igos?)?s?\.?\s*$/.test(t.slice(anterior.fim, p)));
      const lei = usarSeguinte ? seguinte.lei : anterior?.lei;
      const chave = artigoChave(lei || "CPC", num, sufixo);
      if (!saida.includes(chave)) saida.push(chave);
    }
    return saida;
  }

  // ---------- correção em três níveis ----------
  // gabarito: {peca, essenciais?: [[chave, ...]], complementares?: [chave]}
  // resposta: {tipo:"peca", id} | {tipo:"inadequada", nome}; artigos: [chave]
  function corrigir(gabarito, resposta, artigos) {
    const g = gabarito.peca;
    const nomeG = PECA[g] ? PECA[g].nome : "peça fora da lista";
    const nomeR = resposta.tipo === "peca" ? PECA[resposta.id].nome : (resposta.nome || "peça fora da lista");
    let nivel, titulo, detalhe;
    if (resposta.tipo === "peca" && resposta.id === g) {
      nivel = "correta"; titulo = "Tipo de peça correto"; detalhe = "Você identificou a categoria “" + nomeG + "”.";
      if (g === "inicial" || g === "inicial-tutela") detalhe += " Confira no gabarito a ação específica e os pedidos exigidos pelo caso.";
    } else if (resposta.tipo === "peca" && MESMA_PECA[g] === resposta.id) {
      nivel = "parcial";
      const textos = {
        "inicial-tutela": ["Peça certa, mas incompleta", "É uma petição inicial, como no gabarito, mas faltou o pedido de tutela de urgência. Consulte no espelho os itens atribuídos ao pedido e à sua fundamentação."],
        "inicial": ["Peça certa, com pedido a mais", "É uma petição inicial, como no gabarito, mas o caso não pede tutela de urgência. O pedido a mais não pontua."],
        "contestacao-reconvencao": ["Peça certa, mas incompleta", "A contestação está certa, mas faltou a reconvenção (art. 343 do CPC). Na prova, o pedido do réu contra o autor ficaria sem pontuação."],
        "contestacao": ["Peça certa, com pedido a mais", "A contestação está certa, mas não havia pedido próprio do réu contra o autor que justificasse reconvenção. A reconvenção não pontua."],
      };
      [titulo, detalhe] = textos[g];
    } else {
      nivel = "inadequada"; titulo = "Peça inadequada";
      detalhe = "Você indicou " + nomeR + "; a peça cabível é " + nomeG + ". Na prova: nota zero na peça (item 4.2.6 do edital).";
    }
    const essenciais = gabarito.essenciais && gabarito.essenciais.length ? gabarito.essenciais : (FUNDAMENTO_PADRAO[g] || []);
    const meus = new Set(artigos || []);
    const grupos = essenciais.map((alts) => ({ alternativas: alts, citado: alts.find((a) => meus.has(a)) || null }));
    const comp = gabarito.complementares || [];
    const todosDoGabarito = new Set([...essenciais.flat(), ...comp]);
    return {
      nivel, titulo, detalhe, gabaritoNome: nomeG, respostaNome: nomeR,
      fundamento: {
        informado: meus.size > 0, grupos,
        acertos: grupos.filter((x) => x.citado).length,
        complementaresCitados: comp.filter((c) => meus.has(c)),
        foraDoGabarito: [...meus].filter((c) => !todosDoGabarito.has(c)),
      },
    };
  }

  // ---------- desempenho ----------
  function resumirDesempenho(tentativas) {
    const porPeca = Object.fromEntries(PECAS.map((p) => [p.id, { total: 0, correta: 0, parcial: 0, inadequada: 0 }]));
    const conf = new Map();
    for (const t of tentativas || []) {
      if (!porPeca[t.gabaritoPeca] || !["correta", "parcial", "inadequada"].includes(t.nivel)) continue;
      const r = porPeca[t.gabaritoPeca];
      r.total++; r[t.nivel]++;
      if (t.nivel !== "correta") {
        const chave = PECA[t.gabaritoPeca].nome + " × " + (t.respostaNome || "outra peça");
        conf.set(chave, (conf.get(chave) || 0) + 1);
      }
    }
    const confusoes = [...conf.entries()].map(([par, n]) => ({ par, n })).sort((a, b) => b.n - a.n || a.par.localeCompare(b.par));
    return { porPeca, confusoes };
  }

  // Parágrafos de um caso colado: separados por linha em branco; texto copiado de PDF (sem linhas em
  // branco) quebra depois de ponto final.
  function paragrafos(texto) {
    const blocos = /\n\s*\n/.test(texto) ? texto.split(/\n\s*\n/) : texto.split(/(?<=[.:;!?)])\s*\n/);
    return blocos.map((b) => b.replace(/\s*\n\s*/g, " ").trim()).filter(Boolean).slice(0, 40);
  }

  return { PECAS, PECA, FUNDAMENTO_PADRAO, normalizar, reconhecerPeca, extrairArtigos, formatarArtigo, corrigir, resumirDesempenho, paragrafos };
})();

if (typeof module !== "undefined" && module.exports) module.exports = Fase2Nucleo;
