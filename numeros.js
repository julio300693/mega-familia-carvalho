// Gerador de números. Nenhum modo aumenta a chance de sair: todo jogo de 6 tem 1 em 50.063.860.
// Últimos 25 sorteios: concursos 3075 (26/10/2026) a 3099 (15/12/2026).
const SORTEIOS = [[28,30,33,43,51,57],[14,16,25,33,34,35],[8,12,33,37,39,60],[28,30,36,44,53,59],[33,36,44,46,47,60],[1,9,17,22,28,53],[9,11,20,32,40,49],[3,29,30,39,44,51],[4,19,22,23,28,37],[10,14,27,28,47,57],[17,18,27,36,58,59],[10,21,24,28,34,44],[6,10,23,25,48,50],[3,20,35,38,43,46],[10,27,29,37,39,59],[6,14,22,30,31,37],[22,25,29,37,46,54],[4,16,23,24,38,44],[10,17,42,43,57,59],[13,17,28,29,39,58],[5,9,16,40,41,59],[5,7,12,29,34,36],[2,14,18,31,35,40],[6,30,32,38,49,57],[7,10,14,27,36,55]];

const vezes = (jogos) => jogos.flat().reduce((c, n) => (c[n] = (c[n] || 0) + 1, c), {});

function sortear(peso) {
  const resto = Array.from({ length: 60 }, (_, i) => i + 1);
  const jogo = [];
  while (jogo.length < 6) {
    let r = Math.random() * resto.reduce((s, n) => s + peso(n), 0);
    let i = 0;
    while (i < resto.length - 1 && (r -= peso(resto[i])) > 0) i++;
    jogo.push(resto.splice(i, 1)[0]);
  }
  return jogo.sort((a, b) => a - b);
}

// Jogo que muita gente marca (datas, sequências, mesmo final): se ganhar, divide com mais gente.
const popular = (j) =>
  j.filter((n) => n <= 31).length > 3 ||
  j.some((n, i) => j[i + 2] === n + 2) ||
  Object.values(vezes([j.map((n) => n % 10)])).some((q) => q > 2);

// modo 'espalhado': evita padrões populares e prefere números que a família ainda usou pouco.
// modo 'quentes': puxa mais os números que saíram nos últimos 25 sorteios.
function gerar(modo, jogosDaFamilia = []) {
  if (modo === 'quentes') {
    const c = vezes(SORTEIOS);
    return sortear((n) => 1 + (c[n] || 0) ** 2);
  }
  const usados = vezes(jogosDaFamilia);
  let jogo;
  do jogo = sortear((n) => 1 / (1 + (usados[n] || 0))); while (popular(jogo));
  return jogo;
}

// Jogo mais parecido da lista: 6 em comum é repetido, 4 ou 5 é muito parecido. Menos que isso, nada.
function parecido(jogo, lista) {
  let achado = null;
  for (const j of lista) {
    const iguais = j.numeros.filter((n) => jogo.includes(n)).length;
    if (iguais >= 4 && iguais > (achado?.iguais || 0)) achado = { jogo: j, iguais };
  }
  return achado;
}

// Quantas vezes cada número (01 a 60) saiu nos 550 sorteios de 31/12/2022 a 15/12/2026.
const FREQ = [54,50,47,56,56,63,51,44,60,73,64,40,59,68,52,58,64,47,56,52,44,53,51,50,62,39,68,54,42,60,48,63,57,58,61,55,58,62,56,53,44,51,66,59,51,68,53,55,50,55,49,54,58,53,47,56,53,57,54,59];
const saiu = (n) => FREQ[n - 1];

// Nota de "quentura": 0 = os 6 que menos saíram, 100 = os 6 que mais saíram. NÃO é chance de sair.
function quentura(jogo) {
  const ordem = [...FREQ].sort((a, b) => a - b);
  const soma = (l) => l.reduce((s, v) => s + v, 0);
  const min = soma(ordem.slice(0, 6));
  return Math.round((100 * (soma(jogo.map(saiu)) - min)) / (soma(ordem.slice(-6)) - min));
}

// Lê um jogo por linha. Aceita "01 05 12...", "1-5-12..." e prefixos como "Jogo 3:" ou "3)".
function lerJogos(texto) {
  return texto.split('\n').map((l) => l.trim()).filter(Boolean).map((linha, i) => {
    const n = (linha.replace(/^(jogo\s*\d+\s*[:)\-]?|\d+\))\s*/i, '').match(/\d+/g) || []).map(Number);
    if (n.length !== 6 || new Set(n).size !== 6 || n.some((x) => x < 1 || x > 60))
      throw new Error(`Linha ${i + 1}: preciso de 6 números diferentes, de 1 a 60`);
    return n.sort((a, b) => a - b);
  });
}

// Ordena os jogos por quantos números bateram com o sorteio.
function conferir(jogos, sorteados) {
  return jogos.map((j) => ({ ...j, acertos: j.numeros.filter((x) => sorteados.includes(x)).length }))
    .sort((a, b) => b.acertos - a.acertos || a.id - b.id);
}

if (typeof module !== 'undefined') module.exports = { conferir, SORTEIOS, vezes, gerar, popular, lerJogos, parecido, quentura, saiu };
