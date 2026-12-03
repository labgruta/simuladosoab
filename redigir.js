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
    el('contador').textContent = milhar(total) + ' de ' + milhar(LIMITE) + ' caracteres' + detalhe;
    el('contador').dataset.faixa = atual;
    if (colagemCortada) el('limite').textContent = 'O texto colado passou do limite e foi cortado em 50.000 caracteres. Confira o fim da peça.';
    else if (atual !== faixa) el('limite').textContent = AVISOS[atual] ?? '';
    colagemCortada = false;
    faixa = atual;
  }
  let casos, caso, tentativas;
  const chave = tipo => 'oab.redacao.' + caso.id + '.' + tipo;
  const selecionada = () => tentativas[el('historico').value];
  function carregarCaso() {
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
  function listarTentativas() {
    el('historico').replaceChildren(...tentativas.map((t,i) =>
      new Option('Tentativa ' + (i+1) + ' · ' + new Date(t.data).toLocaleString('pt-BR'), i)).reverse());
    el('entregas').hidden = !tentativas.length;
    if (tentativas.length) mostrarRelatorio();
  }
  const mensagemAuto = t => {
    const notas = t.auto.filter(Number.isInteger);
    return 'Autoavaliação separada · ' + fmt(notas.reduce((a,b) => a+b,0)) + ' ponto(s) em ' +
      notas.length + ' de ' + t.relatorio.quesitos.length + ' quesitos conferidos.';
  };
  function mostrarRelatorio() {
    const t = selecionada(), r = t.relatorio, area = el('relatorio');
    const resumo = r.pecaInadequada ? 'Peça indicada incompatível com o espelho. Nota da peça: 0,00.' :
      fmt(r.confirmados) + ' confirmado(s) · ' + fmt(r.pendentes) + ' em aberto, de 5,00.';
    area.replaceChildren(no('h3',resumo), no('p','Peça esperada: ' + r.peca + '. Confira o cabimento na íntegra da entrega.'),
      no('p','Espelho da época do exame · versão ' + r.versao + '. ' + r.nota));
    const link = no('a','Consultar o padrão oficial da FGV');
    link.href = r.fonte; area.append(link);
    const copia = no('details',''); copia.append(no('summary','Ler a peça entregue'),no('p',t.texto)); area.append(copia);
    const auto = no('p',mensagemAuto(t)); area.append(auto);
    r.quesitos.forEach((q,i) => {
      const item = no('section','');
      item.append(no('h4',q.exige),no('p',fmt(q.pontos)+' confirmado(s) · '+fmt(q.pendente)+' em aberto.'));
      for (const ev of q.evidencias) {
        const bloco = no('blockquote',''); bloco.append(no('mark',ev.trecho));
        item.append(no('p',ev.motivo),bloco);
      }
      for (const obs of q.observacoes) item.append(no('p',obs));
      const label = no('label','Minha pontuação neste quesito ');
      const select = no('select','');
      select.add(new Option('A conferir',''));
      for (const v of q.valores) select.add(new Option(fmt(v),String(v)));
      select.value = t.auto[i] ?? '';
      select.onchange = () => {
        t.auto[i] = select.value === '' ? null : Number(select.value);
        const ok = armazenar(chave('tentativas'),tentativas);
        auto.textContent = mensagemAuto(t);
        if (!ok) el('aviso').textContent = 'Sem espaço para salvar. Baixe o relatório.';
      };
      label.append(select); item.append(label); area.append(item);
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
    const t=selecionada(), r=t.relatorio;
    const linhas=['Direito Civil · Exame '+r.caso,t.data,'Espelho '+r.versao,r.peca,r.fonte,r.nota,
      fmt(r.confirmados)+' confirmado(s), '+fmt(r.pendentes)+' em aberto.',mensagemAuto(t)];
    if(r.pecaInadequada) linhas.push('Peça incompatível: nota 0,00.');
    r.quesitos.forEach((q,i) => linhas.push('',q.exige,fmt(q.pontos)+' confirmado(s), '+fmt(q.pendente)+' em aberto.',
      ...q.evidencias.map(e => e.motivo+' “'+e.trecho+'”'),...q.observacoes,
      'Autoavaliação: '+(Number.isInteger(t.auto[i]) ? fmt(t.auto[i]) : 'a conferir')));
    baixar('relatorio-'+caso.id+'.txt',linhas.join('\n'));
  };
  el('corrigir').onclick = async () => {
    const texto = el('texto').value;
    if (!texto.trim()) { el('salvo').textContent='Escreva sua peça antes de corrigir.'; el('texto').focus(); return; }
    if (texto.length > LIMITE) { el('salvo').textContent='Reduza a peça para até 50.000 caracteres antes de corrigir.'; el('texto').focus(); return; }
    el('corrigir').disabled = el('casos').disabled = true;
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
    finally { el('corrigir').disabled = el('casos').disabled = false; }
  };
  el('casos').onchange = carregarCaso;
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
      el('casos').disabled = el('oficina').hidden = false;
      el('recarregar').hidden = true;
    } catch { el('aviso').textContent='Não foi possível carregar os casos.'; el('recarregar').hidden=false; }
  }
  el('recarregar').onclick=iniciar;
  iniciar();
})();
