import casos from './redacao-casos.mjs';
import { corrigir, prepararCaso } from './redacao-corretor.mjs';
import { contarFrases } from './redacao-texto.mjs';

const MAX_BYTES_ENTREGA = 256000;
const MAX_CARACTERES_PECA = 50000;
// Uma peça real de 50.000 caracteres tem de 450 a 800 frases (medido nas peças de testes/). Milhares de linhas curtas não formam uma peça
// e passariam dos 10 ms de CPU da correção.
const MAX_FRASES_PECA = 1500;
const catalogo = casos.map(({ id, versao, enunciado }) => ({ id, versao, enunciado }));

// A compilação dos padrões fica na carga do Worker (limite próprio de 1 s), fora dos 10 ms de CPU
// de cada requisição no plano gratuito.
for (const caso of casos) prepararCaso(caso);

function json(dados, status = 200) {
  return Response.json(dados, { status, headers: {
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff'
  } });
}

function corrigirEntrega(corpo) {
  let entrega;
  try { entrega = JSON.parse(corpo); }
  catch { return json({ erro: 'Entrega ilegível.' }, 400); }

  const caso = casos.find(c => c.id === entrega?.caso);
  if (!caso) return json({ erro: 'Caso desconhecido.' }, 404);
  if (entrega.versao !== caso.versao) {
    return json({ erro: 'O espelho mudou. Baixe o rascunho e recarregue a página.' }, 409);
  }
  const { texto } = entrega;
  if (typeof texto !== 'string' || !texto.trim() || texto.length > MAX_CARACTERES_PECA) {
    return json({ erro: 'Escreva entre 1 e 50.000 caracteres.' }, 400);
  }
  if (contarFrases(texto, caso.formatoLivre) > MAX_FRASES_PECA) {
    return json({ erro: 'A correção aceita até 1.500 frases, e cada linha conta como uma frase. Revise a pontuação e as quebras de linha.' }, 400);
  }
  return json(corrigir(caso, texto));
}

async function receberEntrega(request) {
  if (request.headers.get('content-type')?.split(';')[0] !== 'application/json') {
    return json({ erro: 'Formato de entrega inválido.' }, 415);
  }
  const reader = request.body?.getReader();
  if (!reader) return json({ erro: 'Entrega vazia.' }, 400);

  const decoder = new TextDecoder();
  let corpo = '', bytes = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) return corrigirEntrega(corpo + decoder.decode());
    bytes += value.byteLength;
    if (bytes > MAX_BYTES_ENTREGA) {
      await reader.cancel();
      return json({ erro: 'Entrega muito longa.' }, 413);
    }
    corpo += decoder.decode(value, { stream: true });
  }
}

export default {
  async fetch(request, env) {
    const path = new URL(request.url).pathname;
    if (!path.startsWith('/api/redacao/')) return env.ASSETS.fetch(request);
    if (path === '/api/redacao/casos' && request.method === 'GET') return json(catalogo);
    if (path !== '/api/redacao/corrigir') return json({ erro: 'Rota desconhecida.' }, 404);
    if (request.method !== 'POST') return json({ erro: 'Use POST para corrigir.' }, 405);
    return receberEntrega(request);
  }
};
