import casos from './redacao-casos.mjs';
import { corrigir } from './redacao-corretor.mjs';

const json = (dados, status = 200) => Response.json(dados, { status,
  headers: { 'Cache-Control':'no-store', 'X-Content-Type-Options':'nosniff' } });

export default {
  async fetch(request, env) {
    const path = new URL(request.url).pathname;
    if (!path.startsWith('/api/redacao/')) return env.ASSETS.fetch(request);
    if (path === '/api/redacao/casos' && request.method === 'GET') {
      return json(casos.map(({id, versao, enunciado}) => ({id, versao, enunciado})));
    }
    if (path !== '/api/redacao/corrigir') return json({erro:'Rota desconhecida.'}, 404);
    if (request.method !== 'POST') return json({erro:'Use POST para corrigir.'}, 405);
    if (request.headers.get('content-type')?.split(';')[0] !== 'application/json') {
      return json({erro:'Formato de entrega inválido.'}, 415);
    }
    const reader = request.body?.getReader();
    if (!reader) return json({erro:'Entrega vazia.'}, 400);
    let corpo = '', bytes = 0;
    const decoder = new TextDecoder();
    while (true) {
      const {done, value} = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > 256000) { await reader.cancel(); return json({erro:'Entrega muito longa.'}, 413); }
      corpo += decoder.decode(value, {stream:true});
    }
    let entrega;
    try { entrega = JSON.parse(corpo + decoder.decode()); }
    catch { return json({erro:'Entrega ilegível.'}, 400); }
    const caso = casos.find(c => c.id === entrega?.caso);
    if (!caso) return json({erro:'Caso desconhecido.'}, 404);
    if (entrega.versao !== caso.versao) return json({erro:'O espelho mudou. Baixe o rascunho e recarregue a página.'}, 409);
    if (typeof entrega.texto !== 'string' || !entrega.texto.trim() || entrega.texto.length > 60000)
      return json({erro:'Escreva entre 1 e 60.000 caracteres.'}, 400);
    return json(corrigir(caso, entrega.texto));
  }
};
