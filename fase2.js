"use strict";
// 2ª fase: treino de identificação da peça cabível (Direito Civil).
// Na prova, peça inadequada zera a nota da peça (edital, item 4.2.6), e a peça é aferida pelo nome
// junto com o fundamento legal (item 4.2.6.1). O treino cobre as 7 peças abaixo; o banco de casos
// fica em pecas.json (texto próprio, com a situação e a peça de padrões de resposta oficiais).
// Núcleo puro (reconhecer a peça escrita por extenso, ler artigos, corrigir, resumir desempenho) e
// a tela, que usa a infraestrutura de app.js ($, store, toast, show, goHome).
// Funciona no navegador (window.SegundaFase) e no Node (module.exports), para testes.
(function (root) {
  const PECAS = [
    { id: "inicial", nome: "Inicial" },
    { id: "inicial-tutela", nome: "Inicial com tutela de urgência" },
    { id: "contestacao", nome: "Contestação" },
    { id: "contestacao-reconvencao", nome: "Contestação com reconvenção" },
    { id: "agravo", nome: "Agravo de Instrumento" },
    { id: "apelacao", nome: "Apelação Cível" },
    { id: "resp", nome: "Recurso Especial" },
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
    [/ habeas (corpus|data) /, "Habeas corpus"],
    [/ embargos /, "Embargos"],
  ];
  const NOMES_DE_ACAO = / (inicial|exordial|acao|acoes|demanda|consignacao|indenizat[a-z]*|interdicao|curatela|monitoria|revisional|cobranca|usucapiao|despejo|reintegracao|interdito proibitorio|manutencao de posse|obrigacao de (nao )?fazer|declaratoria|anulatoria|divorcio|alimentos|investigacao de paternidade|inventario|adjudicacao compulsoria|reparacao|rescisao|resolucao contratual|busca e apreensao|pauliana) /;
  const TUTELA = / (tutelas?|liminar|liminarmente|cautelar|curatela provisoria|curador provisorio|antecipacao|antecipada|antecipatoria) /;

  // {tipo:"peca", id} | {tipo:"inadequada", nome} | {tipo:"especificar", qual} | {tipo:"nada"} | {tipo:"vazio"}
  function reconhecerPeca(texto) {
    const t = " " + normalizar(texto).replace(/[^a-z0-9]+/g, " ").trim() + " ";
    if (!t.trim()) return { tipo: "vazio" };
    const tem = (re) => re.test(t);
    if (tem(/ contrarrazo(es|ao)? | contrarrazoes /)) return { tipo: "inadequada", nome: "Contrarrazões" };
    if (tem(/ replica | impugnacao a contestacao /)) return { tipo: "inadequada", nome: "Réplica" };
    if (tem(/ aresp | agravo (interno|regimental|retido|em recurso|em resp|nos proprios autos) /)) return { tipo: "inadequada", nome: "Agravo interno ou em recurso especial" };
    if (tem(/ recurso especial | resp | r esp | rec esp | rec especial /)) return { tipo: "peca", id: "resp" };
    if (tem(/ agravo de instrumento | agravo instrumental /)) return { tipo: "peca", id: "agravo" };
    if (tem(/ agravo /)) return { tipo: "especificar", qual: "agravo" };
    if (tem(/ apelacao | apelo /)) return { tipo: "peca", id: "apelacao" };
    if (tem(/ reconvencao | reconvencional /)) return { tipo: "peca", id: "contestacao-reconvencao" };
    if (tem(/ contestacao /)) return { tipo: "peca", id: "contestacao" };
    for (const [re, nome] of INADEQUADAS) if (tem(re)) return { tipo: "inadequada", nome };
    const inicial = tem(NOMES_DE_ACAO);
    if (tem(TUTELA)) return { tipo: "peca", id: "inicial-tutela" };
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
      while ((m = re.exec(t))) leis.push({ ini: m.index, fim: m.index + m[0].length, lei: lei || "L" + m[1].replace(".", "") });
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
      if (/(§+|paragrafos?|par\.?)\s*(\d+o?\s*(,|e|ou)\s*)*$/.test(antes)) continue;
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
      let lei = null;
      for (const l of leis) if (l.ini >= fim && l.ini < fimOr) { lei = l.lei; break; }
      if (!lei) for (let i = leis.length - 1; i >= 0; i--) if (leis[i].fim <= p && leis[i].ini >= ini) { lei = leis[i].lei; break; }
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
      nivel = "correta"; titulo = "Peça correta"; detalhe = "Você identificou a peça cabível: " + nomeG + ".";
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

  const api = { PECAS, PECA, FUNDAMENTO_PADRAO, normalizar, reconhecerPeca, extrairArtigos, formatarArtigo, corrigir, resumirDesempenho, paragrafos };
  if (typeof module !== "undefined" && module.exports) { module.exports = api; return; }

  // =================================================================================================
  // Tela (navegador). Usa $, $$, store, toast, show e goHome de app.js.
  const K_TENT = "oab.fase2.tentativas", K_CASOS = "oab.fase2.casos", K_MODO = "oab.fase2.modo", K_FASE = "oab.fase";
  const MAX_TENT = 500, MAX_CASOS = 30;
  const st = { banco: null, carregando: null, fonte: "banco", idx: 0, caso: null, respondido: false, ligado: false };
  const novoId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const listaArtigos = (chaves) => chaves.map(formatarArtigo).join("; ");
  const grupoTexto = (alts) => alts.map(formatarArtigo).join(" ou ");
  function el(tag, props, ...filhos) {
    const n = document.createElement(tag);
    if (props) for (const [k, v] of Object.entries(props)) {
      if (k === "class") n.className = v;
      else if (k === "text") n.textContent = v;
      else if (k.startsWith("on")) n.addEventListener(k.slice(2), v);
      else if (v === true) n.setAttribute(k, "");
      else if (v !== false && v != null) n.setAttribute(k, v);
    }
    for (const f of filhos.flat()) if (f != null && f !== false) n.append(f.nodeType ? f : document.createTextNode(String(f)));
    return n;
  }
  const tentativas = () => store.get(K_TENT, []);
  const casosColados = () => store.get(K_CASOS, []);

  // ---------- fase ativa: 1ª (prova objetiva) ou 2ª (peça) ----------
  function ativa() { return store.get(K_FASE, "1") === "2"; }
  function marcarFase(f) {
    store.set(K_FASE, f);
    for (const b of $$("[data-fase]")) b.setAttribute("aria-pressed", String(b.dataset.fase === f));
    $("#tagline").textContent = f === "2" ? "2ª fase · peça cabível" : "1ª fase · questões oficiais";
    const hash = f === "2" ? "#segunda-fase" : "";
    if (location.hash !== hash) history.replaceState(null, "", location.pathname + location.search + hash);
  }
  function abrir() {
    marcarFase("2");
    show("fase2");
    ligar();
    if (!st.banco) carregarBanco();
  }
  function abrirFase1() {
    marcarFase("1");
    goHome();
  }

  async function carregarBanco() {
    if (st.carregando) return st.carregando;
    st.carregando = (async () => {
      try {
        const r = await fetch("pecas.json");
        if (!r.ok) throw new Error(String(r.status));
        st.banco = await r.json();
        $("#f2Atualiz").textContent = st.banco.atualizacoes;
        $("#f2Conferido").textContent = "conferidas em " + st.banco.conferidoEm;
        if (st.fonte === "banco") irBanco(st.idx);
      } catch {
        $("#f2Texto").replaceChildren(el("p", { class: "muted", text: "Não foi possível carregar os casos. Recarregue a página." }));
        $("#f2Contador").textContent = "Casos indisponíveis";
      } finally { st.carregando = null; }
    })();
    return st.carregando;
  }

  // ---------- casos ----------
  function casoDoBanco(i) {
    const c = st.banco.casos[i];
    return { id: c.id, fonte: "banco", enunciado: c.enunciado, comando: c.comando, referencia: c.referencia, conferencia: c.conferencia,
      gabarito: { peca: c.peca, essenciais: c.essenciais, complementares: c.complementares, explicacao: c.explicacao } };
  }
  function mostrarCaso(caso) {
    st.caso = caso; st.respondido = false;
    const box = $("#f2Texto");
    if (!caso) {
      box.replaceChildren(el("p", { class: "muted", text: "Cole um caso acima, informe a peça do gabarito e toque em “Usar este caso”." }));
      $("#f2CabOrigem").textContent = "Caso colado";
    } else {
      box.replaceChildren(...caso.enunciado.map((p) => el("p", { text: p })), caso.comando ? el("p", { class: "f2-cmd", text: caso.comando + " (Valor: 5,00)" }) : null);
      $("#f2CabOrigem").textContent = caso.fonte === "banco" ? "Banco de casos" : "Caso colado";
    }
    limparResposta();
  }
  function limparResposta() {
    for (const r of $$('input[name="f2peca"]')) { r.checked = false; r.disabled = false; }
    for (const id of ["#f2ExtensoTxt", "#f2Fund"]) { $(id).value = ""; $(id).disabled = false; }
    $("#f2ExtensoLido").textContent = ""; $("#f2FundLido").textContent = ""; $("#f2Aviso").textContent = "";
    $("#f2Corrigir").disabled = !st.caso;
    const c = $("#f2Correcao"); c.hidden = true; c.replaceChildren();
  }
  function irBanco(i) {
    if (!st.banco) return;
    const n = st.banco.casos.length;
    st.idx = (i + n) % n;
    $("#f2Contador").textContent = "Caso " + (st.idx + 1) + " de " + n;
    mostrarCaso(casoDoBanco(st.idx));
    renderPontos();
  }
  function renderPontos() {
    if (!st.banco) return;
    const feitos = new Set(tentativas().map((t) => t.casoId));
    $("#f2Pontos").replaceChildren(...st.banco.casos.map((c, i) => el("button", {
      type: "button", class: "f2-ponto" + (feitos.has(c.id) ? " feito" : ""),
      "aria-current": i === st.idx && st.fonte === "banco" ? "true" : "false",
      "aria-label": "Caso " + (i + 1) + (feitos.has(c.id) ? ", já respondido" : ""), text: String(i + 1),
      onclick: () => irBanco(i),
    })));
  }
  function sortear() {
    if (!st.banco) return;
    const feitos = new Set(tentativas().map((t) => t.casoId));
    const todos = st.banco.casos.map((c, i) => i).filter((i) => i !== st.idx);
    const pendentes = todos.filter((i) => !feitos.has(st.banco.casos[i].id));
    const pool = pendentes.length ? pendentes : todos;
    irBanco(pool[Math.floor(Math.random() * pool.length)]);
  }
  function escolherFonte(f) {
    st.fonte = f;
    for (const b of $$("[data-f2fonte]")) b.setAttribute("aria-pressed", String(b.dataset.f2fonte === f));
    $("#f2Banco").hidden = f !== "banco"; $("#f2Colar").hidden = f !== "colado";
    if (f === "banco") { if (st.banco) irBanco(st.idx); } else mostrarCaso(null);
    renderSalvos();
  }

  // ---------- colar caso (o gabarito oficial é obrigatório: o site não consulta ninguém) ----------
  function aoColar(ev) {
    ev.preventDefault();
    const aviso = $("#f2ColarAviso");
    const texto = $("#f2ColarTexto").value.trim();
    const peca = $("#f2ColarPeca").value;
    if (texto.length < 80) { aviso.textContent = "Cole o enunciado completo (pelo menos algumas linhas)."; $("#f2ColarTexto").focus(); return; }
    if (!PECA[peca]) { aviso.textContent = "Informe a peça do gabarito oficial para poder corrigir."; $("#f2ColarPeca").focus(); return; }
    aviso.textContent = "";
    const fundTxt = $("#f2ColarFund").value.trim();
    const arts = extrairArtigos(fundTxt);
    const caso = {
      id: "colado-" + novoId(), fonte: "colado", criadoEm: Date.now(), enunciado: paragrafos(texto), comando: "",
      referencia: $("#f2ColarOrigem").value.trim().slice(0, 80),
      gabarito: { peca, essenciais: arts.length ? arts.map((a) => [a]) : null, complementares: [], fundamentoTexto: fundTxt.slice(0, 300), explicacao: "" },
    };
    store.set(K_CASOS, [caso, ...casosColados().filter((c) => c.id !== caso.id)].slice(0, MAX_CASOS));
    mostrarCaso(caso);
    renderSalvos();
    $("#f2Caderno").scrollIntoView({ block: "start" });
  }
  function renderSalvos() {
    const lista = casosColados();
    $("#f2SalvosBox").hidden = st.fonte !== "colado" || lista.length === 0;
    $("#f2Salvos").replaceChildren(el("option", { value: "", text: "Abrir um caso colado…" }),
      ...lista.map((c) => el("option", { value: c.id, text: new Date(c.criadoEm).toLocaleDateString("pt-BR") + " · " + (c.enunciado[0] || "").slice(0, 60) + "…" })));
  }

  // ---------- resposta ----------
  function modo() { return store.get(K_MODO, "escolha") === "extenso" ? "extenso" : "escolha"; }
  function aplicarModo(m) {
    store.set(K_MODO, m);
    for (const b of $$("[data-f2modo]")) b.setAttribute("aria-pressed", String(b.dataset.f2modo === m));
    $("#f2Escolha").hidden = m !== "escolha";
    $("#f2Extenso").hidden = m !== "extenso";
  }
  function textoReconhecido(r) {
    if (r.tipo === "peca") return ["Reconhecido: ", PECA[r.id].nome];
    if (r.tipo === "inadequada") return ["Reconhecido: ", r.nome + " (fora das 7 peças do treino)"];
    if (r.tipo === "especificar") return ["", r.qual === "agravo" ? "Especifique o agravo: de instrumento, interno…" : "Especifique o recurso: apelação, agravo de instrumento, recurso especial…"];
    if (r.tipo === "nada") return ["", "Não reconheci a peça. Use o nome usual (ex.: apelação, contestação, petição inicial)."];
    return ["", ""];
  }
  function renderReconhecido() {
    const [rot, val] = textoReconhecido(reconhecerPeca($("#f2ExtensoTxt").value));
    $("#f2ExtensoLido").replaceChildren(rot, rot ? el("strong", { text: val }) : val);
  }
  function renderFundLido() {
    const v = $("#f2Fund").value.trim();
    const arts = extrairArtigos(v);
    const p = $("#f2FundLido");
    if (!v) { p.textContent = ""; return; }
    p.replaceChildren(arts.length ? "Artigos lidos: " : "Nenhum artigo reconhecido. Escreva como “art. 1.009 do CPC”.", arts.length ? el("strong", { text: listaArtigos(arts) }) : "");
  }
  function lerResposta() {
    if (modo() === "escolha") {
      const r = $('input[name="f2peca"]:checked');
      return r ? { tipo: "peca", id: r.value, texto: PECA[r.value].nome } : { tipo: "vazio" };
    }
    const texto = $("#f2ExtensoTxt").value;
    return { ...reconhecerPeca(texto), texto };
  }
  function travar(sim) {
    for (const r of $$('input[name="f2peca"]')) r.disabled = sim;
    $("#f2ExtensoTxt").disabled = sim; $("#f2Fund").disabled = sim; $("#f2Corrigir").disabled = sim;
  }

  // ---------- correção ----------
  function aoCorrigir() {
    const aviso = $("#f2Aviso");
    aviso.textContent = "";
    const caso = st.caso;
    if (!caso || st.respondido) return;
    const resp = lerResposta();
    if (resp.tipo === "vazio") { aviso.textContent = modo() === "escolha" ? "Marque uma das peças." : "Escreva o nome da peça."; return; }
    if (resp.tipo === "especificar" || resp.tipo === "nada") { aviso.textContent = textoReconhecido(resp)[1]; return; }
    const artigos = extrairArtigos($("#f2Fund").value);
    const res = corrigir(caso.gabarito, resp, artigos);
    st.respondido = true;
    travar(true);
    const t = {
      id: "t-" + novoId(), criadoEm: Date.now(), casoId: caso.id, fonte: caso.fonte, nivel: res.nivel,
      gabaritoPeca: caso.gabarito.peca, respostaPeca: resp.tipo === "peca" ? resp.id : "inadequada", respostaNome: res.respostaNome,
      modo: modo(), fundamento: artigos,
    };
    store.set(K_TENT, [...tentativas(), t].slice(-MAX_TENT));
    renderCorrecao(caso, res);
    renderPontos();
    renderDesempenho();
  }
  function renderCorrecao(caso, res) {
    const gab = caso.gabarito;
    const essenciais = gab.essenciais && gab.essenciais.length ? gab.essenciais : (FUNDAMENTO_PADRAO[gab.peca] || []);
    const f = res.fundamento;
    const icone = { correta: "✓", parcial: "!", inadequada: "✕" }[res.nivel];
    const c = $("#f2Correcao");
    c.className = "card f2-correcao f2-" + res.nivel;
    const quadro = caso.fonte === "banco"
      ? [el("p", { class: "muted small", text: "Conferido em " + st.banco.conferidoEm + " (Planalto, STF e STJ)" }), el("p", { text: caso.conferencia })]
      : [el("p", { text: "Caso colado: o site não faz conferência automática com a lei atual. Compare o gabarito com as atualizações legais, no fim desta página." })];
    c.replaceChildren(
      el("div", { class: "f2-selo" }, el("span", { class: "f2-ico", "aria-hidden": "true", text: icone }), el("h2", { text: res.titulo })),
      el("p", { text: res.detalhe }),
      el("div", { class: "f2-bloco" },
        el("h3", { text: caso.fonte === "banco" ? "Gabarito do caso adaptado" : "Gabarito oficial informado" }),
        el("p", {}, el("strong", { text: "Peça: " }), PECA[gab.peca].nome),
        el("p", {}, el("strong", { text: "Fundamento: " }), essenciais.map(grupoTexto).join("; ") + "."),
        gab.explicacao ? el("p", { text: gab.explicacao }) : null,
        caso.fonte === "banco" ? el("p", { class: "muted small", text: "Inspirado no padrão de resposta do " + caso.referencia + ", com texto próprio." }) : null,
        caso.fonte === "colado" && caso.referencia ? el("p", { class: "muted small", text: "Prova de origem informada: " + caso.referencia }) : null),
      el("div", { class: "f2-bloco" },
        el("h3", { text: "Conferência do fundamento" }),
        f.informado
          ? el("p", { text: "Artigos essenciais citados: " + f.acertos + " de " + f.grupos.length + "." })
          : el("p", { text: "Você não informou fundamento. Na prova, a peça é aferida pelo nome junto com o fundamento legal (item 4.2.6.1 do edital). O esperado era:" }),
        el("ul", { class: "f2-arts" }, f.grupos.map((g) => g.citado
          ? el("li", { class: "sim" }, el("span", { class: "m", "aria-hidden": "true", text: "✓" }), el("span", { text: formatarArtigo(g.citado) + " (citado)" }))
          : el("li", { class: "nao" }, el("span", { class: "m", "aria-hidden": "true", text: "✕" }), el("span", { text: "Faltou: " + grupoTexto(g.alternativas) })))),
        f.complementaresCitados.length ? el("p", { class: "muted small", text: "Também do gabarito: " + listaArtigos(f.complementaresCitados) + "." }) : null,
        f.foraDoGabarito.length ? el("p", { class: "muted small", text: "Citados e fora do gabarito: " + listaArtigos(f.foraDoGabarito) + "." }) : null),
      el("div", { class: "f2-bloco" }, el("h3", { text: "Conferido com a lei atual" }), el("div", { class: "nota" }, quadro)),
      el("div", { class: "row gap wrap-row" },
        el("button", { type: "button", class: "btn primary", text: st.fonte === "banco" ? "Próximo caso" : "Colar outro caso", onclick: proximo }),
        el("button", { type: "button", class: "btn ghost", text: "Responder de novo", onclick: () => { limparResposta(); travar(false); st.respondido = false; $("#f2TitResp").scrollIntoView({ block: "center" }); } })),
    );
    c.hidden = false;
    c.focus({ preventScroll: true });
    c.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
  }
  function proximo() {
    if (st.fonte === "banco") sortear();
    else { mostrarCaso(null); $("#f2ColarTexto").value = ""; $("#f2ColarTexto").focus(); }
  }

  // ---------- desempenho ----------
  function renderDesempenho() {
    const lista = tentativas();
    const { porPeca, confusoes } = resumirDesempenho(lista);
    $("#f2Limpar").hidden = lista.length === 0;
    $("#f2Barras").replaceChildren(...PECAS.map((p) => {
      const r = porPeca[p.id];
      const pct = r.total ? Math.round((r.correta / r.total) * 100) : 0;
      const barra = el("div", { class: "bar" }, el("i"));
      barra.firstChild.style.width = pct + "%";
      barra.firstChild.style.background = pct >= 50 ? "var(--ok)" : "var(--bad)";
      return el("div", { class: "bar-row" }, el("span", { class: "k", text: p.nome }), barra,
        el("span", { class: "v", text: r.total ? r.correta + "/" + r.total + " · " + pct + "%" + (r.parcial ? " · " + r.parcial + " parcial" + (r.parcial > 1 ? "is" : "") : "") : "—" }));
    }));
    $("#f2Confusoes").replaceChildren(...(confusoes.length
      ? confusoes.slice(0, 8).map((c) => el("li", {}, el("span", { text: c.par }), el("span", { class: "q", text: String(c.n) })))
      : [el("li", {}, el("span", { class: "muted", text: lista.length ? "Nenhuma confusão até agora." : "Responda alguns casos para ver aqui as peças que você mais confunde." }))]));
  }

  // ---------- ligar a tela (uma vez) ----------
  function ligar() {
    if (st.ligado) return;
    st.ligado = true;
    $("#f2Escolha").append(...PECAS.map((p) => el("label", { class: "toggle" }, el("input", { type: "radio", name: "f2peca", value: p.id }), el("span", {}, el("strong", { text: p.nome })))));
    $("#f2ColarPeca").replaceChildren(el("option", { value: "", text: "Escolha a peça…" }), ...PECAS.map((p) => el("option", { value: p.id, text: p.nome })));
    aplicarModo(modo());
    for (const b of $$("[data-f2modo]")) b.addEventListener("click", () => aplicarModo(b.dataset.f2modo));
    for (const b of $$("[data-f2fonte]")) b.addEventListener("click", () => escolherFonte(b.dataset.f2fonte));
    $("#f2ExtensoTxt").addEventListener("input", renderReconhecido);
    $("#f2Fund").addEventListener("input", renderFundLido);
    for (const id of ["#f2ExtensoTxt", "#f2Fund"]) $(id).addEventListener("keydown", (e) => { if (e.key === "Enter") aoCorrigir(); });
    $("#f2Corrigir").addEventListener("click", aoCorrigir);
    $("#f2Ant").addEventListener("click", () => irBanco(st.idx - 1));
    $("#f2Prox").addEventListener("click", () => irBanco(st.idx + 1));
    $("#f2Sortear").addEventListener("click", sortear);
    $("#f2Colar").addEventListener("submit", aoColar);
    $("#f2Salvos").addEventListener("change", (e) => {
      const c = casosColados().find((x) => x.id === e.target.value);
      if (c) mostrarCaso(c);
    });
    $("#f2Limpar").addEventListener("click", () => {
      if (confirm("Apagar o histórico da 2ª fase (respostas e desempenho)? Os casos colados continuam salvos.")) {
        store.del(K_TENT); renderPontos(); renderDesempenho(); toast("Histórico da 2ª fase apagado.");
      }
    });
    renderDesempenho();
  }

  // Botões "1ª fase" / "2ª fase" e endereço direto (#segunda-fase).
  for (const b of $$("[data-fase]")) b.addEventListener("click", () => (b.dataset.fase === "2" ? abrir() : abrirFase1()));
  window.addEventListener("hashchange", () => { if (location.hash === "#segunda-fase" && !ativa()) abrir(); });
  if (location.hash === "#segunda-fase" || ativa()) abrir(); else marcarFase("1");

  root.SegundaFase = Object.assign(api, { ativa, abrir });
})(typeof window !== "undefined" ? window : globalThis);
