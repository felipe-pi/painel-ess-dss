const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
for (const arquivo of ['metas.js', 'ranking_regras.js']) vm.runInThisContext(fs.readFileSync(`assents/js/${arquivo}`, 'utf8'));
const meta = (a, b, c, area = 'STC') => ({ meta_01_10: a, meta_11_20: b, meta_21_31: c, area, classificacao: 'Ciclo+10' });
const pessoa = (id, nome, referencias) => ({ matricula: id, nome, area: 'STC', metas_por_referencia: referencias });
const realizado = (matricula, data) => ({ matricula, data });
const dados = { atualizado_em: '07/12/2026 08:07', inspetores: [
  pessoa('A', 'Ana', { '2026-10': meta(1, 1, 1), '2026-11': meta(2, 1, 0), '2026-12': meta(1, 1, 1) }),
  pessoa('B', 'Bruno', { '2026-10': meta(1, 1, 1), '2026-11': meta(1, 1, 1) }),
], inspecoes: [realizado('A', '2024-01-01'), ...Array(5).fill(realizado('A', '2026-10-10')),
  realizado('A', '2026-11-20'), realizado('A', '2026-12-05'),
  realizado('B', '2026-10-01'), realizado('B', '2026-10-20'), realizado('B', '2026-10-31'),
  realizado('B', '2026-11-01'), realizado('B', '2026-11-11'), realizado('B', '2026-11-21'),
  realizado('B', '2026-12-05')] };
const hoje = new Date(2026, 11, 7);
let ranking = calcularRanking(dados, { hoje });
assert.equal(ranking.volume[0].nome, 'Ana');
assert.equal(ranking.volume[0].realizado, 8); // Inclui 2024 sem inventar metas para aquele mês.
assert.equal(ranking.aderencia[0].nome, 'Bruno');
assert.equal(ranking.aderencia[0].aderencia, 100);
const ana = ranking.resultados.find(i => i.matricula === 'A');
assert.equal(ana.avaliados, 5); // Outubro: 3; novembro: 2; dezembro ainda não encerrou ciclo.
assert.equal(ana.cumpridos, 2); // Excesso no primeiro ciclo de outubro não compensa os demais.
assert.equal(ana.aderencia, 40);
assert.equal(ana.meses.find(i => i.referencia === '2026-11').periodos[1].realizado, 1);
ranking = calcularRanking(dados, { referencia: '2026-12', hoje });
assert.equal(ranking.aderencia.length, 0);
assert.equal(ranking.volume.reduce((n, i) => n + i.realizado, 0), 2);
assert.equal(ranking.resultados.find(i => i.matricula === 'B').avaliados, 0); // Removido das metas de dezembro; mantém histórico.
ranking = calcularRanking(dados, { busca: 'ana', referencia: '2026-10', hoje });
assert.equal(ranking.resultados.length, 1);
assert.equal(ranking.resultados[0].realizado, 5);
const prazo = { atualizado_em: '10/10/2026 23:59', inspetores: [pessoa('A', 'Ana', { '2026-10': meta(1, 1, 1) })], inspecoes: [] };
assert.equal(calcularRanking(prazo, { hoje }).resultados[0].avaliados, 0);
prazo.atualizado_em = '11/10/2026 00:01';
assert.equal(calcularRanking(prazo, { hoje }).resultados[0].avaliados, 1);
const bissexto = { atualizado_em: '01/03/2028 10:00', inspetores: [pessoa('A', 'Ana', { '2028-02': meta(0, 0, 1) })], inspecoes: [realizado('A', '2028-02-29')] };
assert.equal(calcularRanking(bissexto, { hoje: new Date(2028, 2, 1) }).aderencia[0].aderencia, 100);
assert.equal(dataRanking('2026-02-30'), null);
assert.throws(() => calcularRanking({ ...dados, atualizado_em: 'inválida' }), /Data de atualização/);
const area = copy => ({ ...copy, inspetores: [pessoa('A', 'Ana', { '2026-10': meta(1, 1, 1, 'STC'), '2026-11': meta(1, 1, 1, 'MANUTENÇÃO') })] });
assert.equal(calcularRanking(area(dados), { hoje, area: 'MANUTENÇÃO' }).volume[0].realizado, 1);
console.log('Ranking: volume, prazos, ausência de metas, troca de área, encerramento e fevereiro bissexto validados.');

// Integração da página: conteúdo carregado, troca de mês e detalhe mensal.
(async () => {
  const elementos = {};
  const elemento = id => elementos[id] ||= { value: '', textContent: '', innerHTML: '', hidden: false,
    addEventListener(tipo, callback) { this[tipo] = callback; },
    classList: { toggle() {}, remove() {} }, contains() { return false; }, setAttribute() {}, scrollIntoView() {} };
  const contexto = vm.createContext({ Date, console, Map, Set,
    document: { getElementById: elemento, addEventListener() {} },
    fetch: async () => ({ ok: true, json: async () => dados }) });
  for (const arquivo of ['metas.js', 'ranking_regras.js', 'ranking.js']) vm.runInContext(fs.readFileSync(`assents/js/${arquivo}`, 'utf8'), contexto);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(elementos.rankingErro?.hidden ?? true, true);
  assert.ok(elementos.rankingTabelaVolume.innerHTML.includes('Ana'));
  elementos.rankingMes.value = '2026-10'; elementos.rankingMes.change();
  elementos.rankingTabelaVolume.click({ target: { closest: () => ({ dataset: { colaborador: 'A' } }) } });
  assert.equal(elementos.rankingDetalhe.hidden, false);
  assert.equal(elementos.rankingNomeDetalhe.textContent, 'Ana');
  assert.ok(elementos.rankingMesesDetalhe.innerHTML.includes('Não cumprido'));
  console.log('Ranking: página, filtros e detalhe mensal validados.');
})().catch(erro => { console.error(erro); process.exitCode = 1; });
