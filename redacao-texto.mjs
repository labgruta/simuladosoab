const familias = new Map([
  ['apelacao', 'apelacao'], ['apelacao civel', 'apelacao'], ['recurso de apelacao', 'apelacao'],
  ['agravo de instrumento', 'agravo'], ['recurso especial', 'especial'],
  ['contestacao', 'contestacao'], ['contestacao com reconvencao', 'contestacao'],
  ['peticao inicial', 'inicial'], ['peticao inicial com tutela de urgencia', 'inicial']
]);

function normalizar(texto) {
  return texto.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/\bart(?:igo)?\.\s*/g, 'art ').replace(/\s+/g, ' ').trim();
}

export function separarFrases(texto, formatoLivre) {
  const separador = formatoLivre
    ? /\n+|(?<!\barts?)(?<!\bnr)(?<!\bn)\.(?=\s|$)|;/iu
    : /\n+|(?<!\bart)(?<!\bnr)(?<!\bn)\.(?=\s|$)|;/iu;
  return texto.split(separador).map(trecho => trecho.trim()).filter(Boolean).map(original => {
    const texto = formatoLivre
      ? original.replace(/\*\*|__/g, '').replace(/[–—]/g, '-').replace(/^[a-z]\)\s+/i, '')
      : original;
    return { original, normal: normalizar(texto) };
  });
}

export function tituloIncompativel(frases, peca) {
  const declarados = new Set(frases.slice(0, 8).map(frase => familias.get(frase.normal)).filter(Boolean));
  return declarados.size === 1 && !declarados.has(familias.get(normalizar(peca)));
}
