"use strict";
// Interface do treino de peça cabível. No Node, mantém a entrada histórica do núcleo.
(function (root) {
  if (typeof module !== "undefined" && module.exports) {
    module.exports = require("./fase2-nucleo.js");
    return;
  }
  const { PECAS, PECA, FUNDAMENTO_PADRAO, reconhecerPeca, extrairArtigos, formatarArtigo, corrigir, resumirDesempenho, paragrafos } = Fase2Nucleo;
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
    $("#treinos").hidden = f !== "2";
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
    return { id: c.id, fonte: "banco", enunciado: c.enunciado, comando: c.comando, referencia: c.referencia, cabimento: c.cabimento, padraoOficial: c.padraoOficial, conferencia: c.conferencia,
      gabarito: { peca: c.peca, essenciais: c.essenciais, complementares: c.complementares, explicacao: c.explicacao } };
  }
  function mostrarCaso(caso) {
    st.caso = caso; st.respondido = false;
    const box = $("#f2Texto");
    if (!caso) {
      box.replaceChildren(el("p", { class: "muted", text: "Cole um caso acima, informe a peça do gabarito e toque em “Usar este caso”." }));
      $("#f2CabOrigem").textContent = "Caso colado";
    } else {
      box.replaceChildren(...caso.enunciado.map((p) => el("p", { text: p })));
      if (caso.comando) box.append(el("p", { class: "f2-cmd", text: caso.comando + " (Valor: 5,00)" }));
      $("#f2CabOrigem").textContent = caso.fonte === "banco" ? "Banco de casos" : "Caso colado";
    }
    $("#f2ObsProva").textContent = provaDoCaso(caso);
    limparResposta();
  }
  // Frase que abre a observação do caderno; caso colado sem prova informada fica sem ela.
  function provaDoCaso(caso) {
    const ref = (caso?.referencia || "").trim().replace(/[.\s]+$/, "");
    if (!ref) return "";
    return (caso.fonte === "banco" ? "Caso baseado no " : "Prova de origem informada: ") + ref + ". ";
  }
  let ultimoCampo;
  function limparResposta() {
    ultimoCampo = null;
    for (const b of $$("[data-f2modo]")) b.disabled = false;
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
    if (fundTxt && !arts.length) {
      aviso.textContent = "Nenhum artigo reconhecido no fundamento do gabarito. Indique o artigo e o diploma ou deixe o campo em branco.";
      $("#f2ColarFund").focus();
      return;
    }
    const caso = {
      id: "colado-" + novoId(), fonte: "colado", criadoEm: Date.now(), cabimento: $("#f2ColarCabimento").value.trim(), enunciado: paragrafos(texto), comando: "",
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
    ultimoCampo = null;
    store.set(K_MODO, m);
    for (const b of $$("[data-f2modo]")) b.setAttribute("aria-pressed", String(b.dataset.f2modo === m));
    $("#f2Escolha").hidden = m !== "escolha";
    $("#f2Extenso").hidden = m !== "extenso";
    renderFundLido();
  }
  function textoReconhecido(r) {
    if (r.tipo === "peca") return ["Reconhecido: ", PECA[r.id].nome];
    if (r.tipo === "inadequada") return ["Reconhecido: ", r.nome + " (fora das 7 peças do treino)"];
    if (r.qual === "defesa" || r.qual === "pedido") return ["", "Indique o nome completo da peça em que formularia esse pedido."];
    if (r.qual === "unica") return ["", "Você indicou mais de uma peça. Escreva apenas a que apresentaria."];
    if (r.qual === "afirmativa") return ["", "Indique diretamente a peça que você apresentaria."];
    if (r.tipo === "especificar") return ["", r.qual === "agravo" ? "Especifique o agravo: de instrumento, interno…" : "Especifique o recurso: apelação, agravo de instrumento, recurso especial…"];
    if (r.tipo === "nada") return ["", "Não reconheci a peça. Use o nome usual (ex.: apelação, contestação, petição inicial)."];
    return ["", ""];
  }
  function renderReconhecido() {
    const [rot, val] = textoReconhecido(reconhecerPeca($("#f2ExtensoTxt").value));
    $("#f2ExtensoLido").replaceChildren(rot, rot ? el("strong", { text: val }) : val);
  }
  function artigosDaResposta() {
    const nome = modo() === "extenso" ? $("#f2ExtensoTxt").value : "";
    return [...new Set([...extrairArtigos(nome), ...extrairArtigos($("#f2Fund").value)])];
  }
  function renderFundLido() {
    const v = $("#f2Fund").value.trim();
    const arts = artigosDaResposta();
    const p = $("#f2FundLido");
    if (!v && !arts.length) { p.textContent = ""; return; }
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
    for (const b of $$("[data-f2modo]")) b.disabled = sim;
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
    const artigos = artigosDaResposta();
    const res = corrigir(caso.gabarito, resp, artigos);
    st.respondido = true;
    $("#f2Desempenho").open = false;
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
        el("p", {}, el("strong", { text: caso.fonte === "colado" && !gab.essenciais?.length ? "Fundamento sugerido pelo treino: " : "Fundamento: " }), essenciais.map(grupoTexto).join("; ") + "."),
        gab.explicacao ? el("p", { text: gab.explicacao }) : null,
        caso.fonte === "banco" ? el("p", { class: "muted small", text: "Inspirado no padrão de resposta do " + caso.referencia + ", com texto próprio." }) : null,
        caso.fonte === "colado" && caso.referencia ? el("p", { class: "muted small", text: "Prova de origem informada: " + caso.referencia }) : null),
      el("div", { class: "f2-bloco" },
        el("h3", { text: "Conferência do fundamento" }),
        f.informado
          ? el("p", { text: "Artigos essenciais citados: " + f.acertos + " de " + f.grupos.length + "." })
          : el("p", { text: "Nenhum artigo foi identificado na resposta. Na prova, a peça é aferida pelo nome junto com o fundamento legal (item 4.2.6.1 do edital). O esperado era:" }),
        el("ul", { class: "f2-arts" }, f.grupos.map((g) => g.citado
          ? el("li", { class: "sim" }, el("span", { class: "m", "aria-hidden": "true", text: "✓" }), el("span", { text: formatarArtigo(g.citado) + " (citado)" }))
          : el("li", { class: "nao" }, el("span", { class: "m", "aria-hidden": "true", text: "✕" }), el("span", { text: "Faltou: " + grupoTexto(g.alternativas) })))),
        f.complementaresCitados.length ? el("p", { class: "muted small", text: "Também do gabarito: " + listaArtigos(f.complementaresCitados) + "." }) : null,
        f.foraDoGabarito.length ? el("p", { class: "muted small", text: "Citados e fora do gabarito: " + listaArtigos(f.foraDoGabarito) + "." }) : null),
      el("div", { class: "f2-bloco" }, el("h3", { text: caso.fonte === "banco" ? "Conferido com a lei atual" : "Conferência da legislação" }), el("div", { class: "nota" }, quadro)),
      el("div", { class: "f2-bloco" },
        el("h3", { text: caso.fonte === "colado" && !caso.cabimento && !gab.explicacao ? "Critério geral da peça informada" : "Por que esta é a peça cabível?" }),
        el("p", { text: caso.cabimento || PECA[gab.peca].criterio }),
        caso.fonte === "banco" ? el("a", { href: caso.padraoOficial, target: "_blank", rel: "noopener noreferrer", text: "Padrão de resposta oficial da FGV · " + caso.referencia + " (PDF)" }) : null),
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
    else { $("#f2Colar").reset(); mostrarCaso(null); $("#f2ColarTexto").focus(); }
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
    $(".f2-resposta").addEventListener("focusin", e => {
      if (e.target.matches("input")) ultimoCampo = e.target;
    });
    $("#f2Reler").onclick = () => {
      $("#f2Caderno").focus();
      $("#f2Caderno").scrollIntoView({block: "start"});
    };
    $("#f2IrResposta").onclick = () => {
      const campo = ultimoCampo || (modo() === "extenso" ? $("#f2ExtensoTxt") : $('input[name="f2peca"]:checked') || $('input[name="f2peca"]'));
      (st.respondido ? $("#f2Correcao") : campo).focus();
    };
    for (const b of $$("[data-f2modo]")) b.addEventListener("click", () => aplicarModo(b.dataset.f2modo));
    for (const b of $$("[data-f2fonte]")) b.addEventListener("click", () => escolherFonte(b.dataset.f2fonte));
    $("#f2ExtensoTxt").addEventListener("input", () => { renderReconhecido(); renderFundLido(); });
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

  root.SegundaFase = { ...Fase2Nucleo, ativa, abrir };
})(typeof window !== "undefined" ? window : globalThis);
