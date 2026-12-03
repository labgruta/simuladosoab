'use strict';
(() => {
  const el = id => document.getElementById(id);
  const fmt = n => (n / 100).toLocaleString('pt-BR', {minimumFractionDigits:2});
  const memoria = new Map();
  const armazenar = (chave, valor) => {
    memoria.set(chave, valor);
    try { localStorage.setItem(chave, JSON.stringify(valor)); return true; }
    catch { return false; }
  };
  const ler = (chave, padrao) => {
    if (memoria.has(chave)) return memoria.get(chave);
    try { return JSON.parse(localStorage.getItem(chave)) ?? padrao; }
    catch { return padrao; }
  };
  const no = (tag, texto) => {
    const e = document.createElement(tag);
    e.textContent = texto;
    return e;
  };
  // Limite da peça, o mesmo do Worker. O contador muda a cada tecla; o aviso (role="status")
  // só muda quando o texto troca de faixa, para o leitor de tela não anunciar cada caractere.
  const LIMITE = 50000;
  const milhar = n => n.toLocaleString('pt-BR');
  const AVISOS = {
    perto: 'Faltam menos de 5.000 caracteres para o limite de 50.000.',
    cheio: 'Limite de 50.000 caracteres atingido.',
    acima: 'O texto passa do limite de 50.000 caracteres. Reduza-o para corrigir.'
  };
  let faixa = null, colagemCortada = false;
  function contar() {
    const total = el('texto').value.length;
    const atual = total > LIMITE ? 'acima' : total === LIMITE ? 'cheio' : total > LIMITE - 5000 ? 'perto' : '';
    const detalhe = atual === 'perto' ? ' · restam ' + milhar(LIMITE - total)
      : atual === 'acima' ? ' · excedem ' + milhar(total - LIMITE) : '';
    el('contador').textContent = milhar(total) + (total === 1 ? ' caractere' : ' caracteres') + ' · máximo permitido: ' + milhar(LIMITE) + detalhe;
    el('contador').dataset.faixa = atual;
    if (colagemCortada) el('limite').textContent = 'O texto colado passou do limite e foi cortado em 50.000 caracteres. Confira o fim da peça.';
    else if (atual !== faixa) el('limite').textContent = AVISOS[atual] ?? '';
    colagemCortada = false;
    faixa = atual;
  }
  let casos, caso, tentativas;
  const chave = tipo => 'oab.redacao.' + caso.id + '.' + tipo;
  const selecionada = () => tentativas[el('historico').value];
  function abrirEnunciado() {
    el('oficina').classList.remove('escrevendo');
    el('relerCaso').setAttribute('aria-expanded', 'true');
  }
  el('redigirTexto').onclick = () => {
    el('oficina').classList.add('escrevendo');
    el('relerCaso').setAttribute('aria-expanded', 'false');
    el('texto').focus();
  };
  el('relerCaso').onclick = () => {
    abrirEnunciado();
    el('redigirTexto').textContent = 'Voltar à peça';
    el('tituloCaso').focus();
    el('tituloCaso').scrollIntoView({block:'start'});
  };
  function carregarCaso() {
    abrirEnunciado();
    el('redigirTexto').textContent = 'Começar a redigir';
    caso = casos.find(c => c.id === el('casos').value);
    armazenar('oab.redacao.caso', caso.id);
    el('enunciado').replaceChildren(...caso.enunciado.split(/\n+/).map(p => no('p',p)));
    el('texto').value = ler(chave('rascunho'), '');
    faixa = null;
    contar();
    tentativas = ler(chave('tentativas'), []);
    el('salvo').textContent = el('texto').value ? 'Rascunho recuperado.' : '';
    el('aviso').textContent = '';
    listarTentativas();
  }
  // Como o "Sortear" da peça cabível: nunca repete o caso aberto e prioriza os sem entrega.
  function sortear() {
    const outros = casos.filter(c => c.id !== caso.id);
    const pendentes = outros.filter(c => !ler('oab.redacao.' + c.id + '.tentativas', []).length);
    const pool = pendentes.length ? pendentes : outros;
    if (!pool.length) return;
    el('casos').value = pool[Math.floor(Math.random() * pool.length)].id;
    carregarCaso();
    el('aviso').textContent = 'Caso sorteado: ' + el('casos').selectedOptions[0].text + '.';
  }
  function listarTentativas() {
    el('historico').replaceChildren(...tentativas.map((t,i) =>
      new Option('Tentativa ' + (i+1) + ' · ' + new Date(t.data).toLocaleString('pt-BR'), i)).reverse());
    el('entregas').hidden = !tentativas.length;
    if (tentativas.length) mostrarRelatorio();
  }
  const somaAuto = notas => notas.filter(Number.isInteger);
  // Nos quesitos que mudaram desde a prova há duas autoavaliações: t.auto (lei atual) e t.autoEpoca.
  function mensagemAuto(t) {
    const r = t.relatorio;
    const frase = (rotulo, notas) => rotulo + fmt(notas.reduce((a,b) => a+b,0)) + ' ponto(s) em ' +
      notas.length + ' de ' + r.quesitos.length + ' quesitos conferidos.';
    if (!r.atual?.alteracoes.length) return frase('Autoavaliação separada · ', somaAuto(t.auto));
    const mudou = new Set(r.atual.alteracoes.map(a => a.indice));
    const epoca = r.quesitos.map((_,i) => mudou.has(i) ? t.autoEpoca?.[i] : t.auto[i]);
    return frase('Autoavaliação pela lei atual · ', somaAuto(t.auto)) + ' ' + frase('Na data da prova · ', somaAuto(epoca));
  }
  const nota = n => fmt(n.confirmados) + ' confirmado(s) · ' + fmt(n.pendentes) + ' em aberto, de 5,00.';
  const parcelas = q => fmt(q.pontos) + ' confirmado(s) · ' + fmt(q.pendente) + ' em aberto.';
  const inadmissivel = r => r.atual?.exigencia && !r.atual.exigencia.reconhecida;
  function comparacao(r) {
    if (r.pecaInadequada) return 'A peça incompatível zera as duas notas.';
    if (inadmissivel(r)) return 'A soma pela lei atual não vale sem a exigência nova: veja o alerta.';
    if (r.atual.confirmados !== r.confirmados) return 'As duas notas são diferentes nesta entrega.';
    return r.atual.alteracoes.length || r.atual.exigencia
      ? 'As duas somas coincidem nesta entrega, mas os critérios mudaram desde a prova.'
      : 'As duas notas são iguais.';
  }
  function quadroExigencia(exigencia) {
    const quadro = no('div',''); quadro.className = 'nota';
    const titulo = no('p',''); titulo.append(no('strong',
      (exigencia.reconhecida ? 'Exigência nova reconhecida: ' : 'Alerta, recurso inadmissível pela lei atual: ') + exigencia.titulo));
    quadro.append(titulo, no('p',exigencia.mensagem));
    if (exigencia.trecho) { const bloco = no('blockquote',''); bloco.append(no('mark',exigencia.trecho)); quadro.append(bloco); }
    return quadro;
  }
  function mostrarEvidencias(item, q) {
    for (const ev of q.evidencias) {
      const bloco = no('blockquote',''); bloco.append(no('mark',ev.trecho));
      item.append(no('p',ev.motivo),bloco);
    }
    for (const obs of q.observacoes) item.append(no('p',obs));
  }
  function seletor(rotulo, valores, valor, gravar) {
    const label = no('label',rotulo);
    const select = no('select','');
    select.add(new Option('A conferir',''));
    for (const v of valores) select.add(new Option(fmt(v),String(v)));
    select.value = valor ?? '';
    select.onchange = () => gravar(select.value === '' ? null : Number(select.value));
    label.append(select);
    return label;
  }
  function mostrarRelatorio() {
    const t = selecionada(), r = t.relatorio, atual = r.atual, area = el('relatorio');
    const incompativel = 'Peça indicada incompatível com o espelho. Nota da peça: 0,00.';
    const resumo = r.pecaInadequada ? incompativel
      : !atual ? 'Na data da prova: ' + nota(r)
      : inadmissivel(r) ? 'Pela lei atual: recurso inadmissível. Quesitos da FGV: ' + nota(atual)
      : 'Pela lei atual: ' + nota(atual);
    area.replaceChildren(no('h3',resumo));
    if (atual) {
      if (!r.pecaInadequada) area.append(no('p','Na data da prova: ' + nota(r)));
      if (atual.exigencia) area.append(quadroExigencia(atual.exigencia));
      area.append(no('h4','Por que: lei atual e data da prova'), no('p',comparacao(r)),
        ...atual.explicacao.map(p => no('p',p)));
      const lista = no('ul','');
      for (const fonte of atual.fontes) {
        const a = no('a',fonte.titulo); a.href = fonte.url;
        const li = no('li',''); li.append(a); lista.append(li);
      }
      area.append(no('p','Fontes oficiais, conferidas em ' + atual.conferidoEm + ':'), lista);
    } else {
      area.append(no('p','Entrega corrigida antes da comparação com a lei atual. Clique em Corrigir para ver as duas notas.'));
    }
    area.append(no('p','Peça esperada: ' + r.peca + '. Confira o cabimento na íntegra da entrega.'),
      no('p','Espelho versão ' + r.versao + '. A nota na data da prova segue o padrão definitivo da FGV.'));
    const link = no('a','Consultar o padrão oficial da FGV');
    link.href = r.fonte; area.append(link);
    const copia = no('details',''); copia.append(no('summary','Ler a peça entregue'),no('p',t.texto)); area.append(copia);
    const auto = no('p',mensagemAuto(t)); area.append(auto);
    const salvar = () => {
      const ok = armazenar(chave('tentativas'),tentativas);
      auto.textContent = mensagemAuto(t);
      if (!ok) el('aviso').textContent = 'Sem espaço para salvar. Baixe o relatório.';
    };
    r.quesitos.forEach((epoca,i) => {
      const alteracao = atual?.alteracoes.find(a => a.indice === i);
      const q = alteracao ?? epoca;
      const item = no('section','');
      item.append(no('h4',q.exige));
      if (alteracao) item.append(no('p','Mudou desde a prova. ' + alteracao.motivo), no('p','Pela lei atual: ' + parcelas(q)));
      else item.append(no('p',parcelas(q)));
      mostrarEvidencias(item, q);
      item.append(seletor(alteracao ? 'Minha pontuação pela lei atual ' : 'Minha pontuação neste quesito ',
        q.valores, t.auto[i], v => { t.auto[i] = v; salvar(); }));
      if (alteracao) {
        const antes = no('div',''); antes.className = 'nota';
        antes.append(no('p','Na data da prova: ' + parcelas(epoca)), no('p',epoca.exige));
        mostrarEvidencias(antes, epoca);
        antes.append(seletor('Minha pontuação na data da prova ', epoca.valores, t.autoEpoca?.[i],
          v => { (t.autoEpoca ??= [])[i] = v; salvar(); }));
        item.append(antes);
      }
      area.append(item);
    });
  }
  function baixar(nome,texto) {
    const url = URL.createObjectURL(new Blob([texto], {type:'text/plain;charset=utf-8'}));
    const a = no('a',''); a.href=url; a.download=nome; a.click();
    setTimeout(() => URL.revokeObjectURL(url),1000);
  }
  // A colagem que não cabe é cortada pelo navegador (maxlength): o aviso diz isso.
  el('texto').onpaste = e => {
    const t = el('texto');
    const colado = (e.clipboardData?.getData('text') ?? '').replace(/\r\n?/g, '\n').length;
    const livre = LIMITE - t.value.length + (t.selectionEnd - t.selectionStart);
    if (colado <= livre) return;
    if (livre > 0) colagemCortada = true;
    else el('limite').textContent = 'Limite de 50.000 caracteres atingido. O texto colado não foi inserido.';
  };
  el('texto').oninput = () => {
    contar();
    el('salvo').textContent = armazenar(chave('rascunho'),el('texto').value)
      ? 'Rascunho salvo neste navegador.' : 'Armazenamento indisponível. Baixe o rascunho para guardá-lo.';
  };
  el('baixar').onclick = () => baixar('rascunho-'+caso.id+'.txt',el('texto').value);
  el('baixarPeca').onclick = () => baixar('peca-'+caso.id+'.txt',selecionada().texto);
  el('baixarRelatorio').onclick = () => {
    const t=selecionada(), r=t.relatorio, atual=r.atual;
    const linhas=['Direito Civil · Exame '+r.caso,t.data,'Espelho '+r.versao,r.peca,r.fonte];
    if(atual) {
      linhas.push('', (inadmissivel(r) ? 'Pela lei atual: recurso inadmissível. Quesitos da FGV: ' : 'Pela lei atual: ')+nota(atual),
        'Na data da prova: '+nota(r), comparacao(r));
      if(atual.exigencia) linhas.push(atual.exigencia.titulo, atual.exigencia.mensagem);
      linhas.push('', ...atual.explicacao, 'Fontes conferidas em '+atual.conferidoEm+':', ...atual.fontes.map(f => f.titulo+' '+f.url));
    } else linhas.push('Na data da prova: '+nota(r));
    linhas.push('', r.nota, mensagemAuto(t));
    if(r.pecaInadequada) linhas.push('Peça incompatível: nota 0,00.');
    const avaliacao = (q, auto) => [parcelas(q), ...q.evidencias.map(e => e.motivo+' “'+e.trecho+'”'), ...q.observacoes,
      'Autoavaliação: '+(Number.isInteger(auto) ? fmt(auto) : 'a conferir')];
    r.quesitos.forEach((epoca,i) => {
      const alteracao = atual?.alteracoes.find(a => a.indice === i);
      if(!alteracao) { linhas.push('', epoca.exige, ...avaliacao(epoca, t.auto[i])); return; }
      linhas.push('', alteracao.exige, 'Mudou desde a prova. '+alteracao.motivo, 'Pela lei atual:', ...avaliacao(alteracao, t.auto[i]),
        'Na data da prova: '+epoca.exige, ...avaliacao(epoca, t.autoEpoca?.[i]));
    });
    baixar('relatorio-'+r.caso+'.txt',linhas.join('\n'));
  };
  el('corrigir').onclick = async () => {
    const texto = el('texto').value;
    if (!texto.trim()) { el('salvo').textContent='Escreva sua peça antes de corrigir.'; el('texto').focus(); return; }
    if (texto.length > LIMITE) { el('salvo').textContent='Reduza a peça para até 50.000 caracteres antes de corrigir.'; el('texto').focus(); return; }
    el('corrigir').disabled = el('casos').disabled = el('sortear').disabled = true;
    el('aviso').textContent='Corrigindo a cópia entregue…';
    try {
      const response = await fetch('/api/redacao/corrigir',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({caso:caso.id,versao:caso.versao,texto})});
      if (!response.ok) throw new Error((await response.json().catch(() => ({}))).erro);
      const relatorio = await response.json();
      tentativas.push({texto,relatorio,data:new Date().toISOString(),auto:[]});
      const ok = armazenar(chave('tentativas'),tentativas);
      listarTentativas();
      el('aviso').textContent = ok ? '' : 'Entrega disponível nesta sessão. Baixe a peça e o relatório para guardá-los.';
      el('tituloRelatorio').focus();
    } catch(e) { el('salvo').textContent = e.message || 'Falha na entrega. Tente novamente.'; el('aviso').textContent='Correção indisponível. Seu texto continua no editor.'; }
    finally { el('corrigir').disabled = el('casos').disabled = el('sortear').disabled = false; }
  };
  el('casos').onchange = carregarCaso;
  el('sortear').onclick = sortear;
  el('historico').onchange = mostrarRelatorio;
  async function iniciar() {
    try {
      const response = await fetch('/api/redacao/casos');
      if (!response.ok) throw new Error();
      casos = await response.json();
      el('casos').replaceChildren(...casos.map(c => new Option(c.id+'º Exame de Ordem',c.id)));
      const anterior = ler('oab.redacao.caso','34');
      el('casos').value = casos.some(c => c.id===anterior) ? anterior : '34';
      carregarCaso();
      el('casos').disabled = el('sortear').disabled = el('oficina').hidden = false;
      el('recarregar').hidden = true;
    } catch { el('aviso').textContent='Não foi possível carregar os casos.'; el('recarregar').hidden=false; }
  }
  el('recarregar').onclick=iniciar;
  iniciar();
})();
