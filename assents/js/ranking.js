let dadosRanking;
let rankingAtual;
let selecionadoRanking = '';
const elementoRanking = id => document.getElementById(id);
const escaparRanking = valor => String(valor ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
const percentualRanking = valor => valor === null ? '—' : `${valor.toFixed(1).replace('.', ',')}%`;
const mesRanking = referencia => {
  const [ano, mes] = referencia.split('-').map(Number);
  return new Date(ano, mes - 1, 1).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
};

function renderizarRanking() {
  rankingAtual = calcularRanking(dadosRanking, { referencia: elementoRanking('rankingMes').value,
    area: elementoRanking('rankingArea').value, busca: elementoRanking('rankingBusca').value.trim() });
  const lista = rankingAtual.resultados;
  const cumpridos = lista.reduce((s, i) => s + i.cumpridos, 0);
  const avaliados = lista.reduce((s, i) => s + i.avaliados, 0);
  elementoRanking('rankingPessoas').textContent = lista.length;
  elementoRanking('rankingVolume').textContent = lista.reduce((s, i) => s + i.realizado, 0).toLocaleString('pt-BR');
  elementoRanking('rankingCiclos').textContent = `${cumpridos} / ${avaliados}`;
  elementoRanking('rankingTaxa').textContent = percentualRanking(avaliados ? cumpridos / avaliados * 100 : null);
  const referencias = referenciasRanking(dadosRanking).filter(ref => dadosRanking.inspetores.some(i => i.metas_por_referencia?.[ref] || i.referencia_base));
  elementoRanking('rankingCobertura').textContent = `Volume: histórico publicado no período selecionado. Aderência: apenas referências com metas cadastradas${referencias.length ? `, de ${mesRanking(referencias[0])} a ${mesRanking(referencias.at(-1))}` : ''}. Prazos avaliados até ${rankingAtual.limite.toLocaleDateString('pt-BR')}; o ciclo ainda em andamento não é penalizado. Clique em um colaborador para ver os meses.`;
  for (const [id, registros, prazo] of [['rankingTabelaVolume', rankingAtual.volume, false], ['rankingTabelaPrazo', rankingAtual.aderencia, true]]) {
    elementoRanking(id).innerHTML = registros.length ? registros.map((item, indice) => `<tr>
      <td>${indice + 1}</td><td><button type="button" data-colaborador="${escaparRanking(item.matricula)}">${escaparRanking(item.nome)}</button><small>${escaparRanking(item.area || 'Área não informada')}</small></td>
      <td>${prazo ? `${item.cumpridos} / ${item.avaliados}` : item.realizado}</td>
      <td class="ranking-taxa">${percentualRanking(item.aderencia)}${!prazo && item.avaliados ? `<small>${item.cumpridos}/${item.avaliados} ciclos</small>` : ''}</td></tr>`).join('')
      : `<tr><td colspan="4">${prazo ? 'Nenhum ciclo encerrado com meta positiva neste período.' : 'Nenhum colaborador encontrado.'}</td></tr>`;
  }
  mostrarDetalheRanking(false);
}

function mostrarDetalheRanking(rolar = true) {
  const pessoa = rankingAtual.resultados.find(i => i.matricula === selecionadoRanking);
  elementoRanking('rankingDetalhe').hidden = !pessoa;
  if (!pessoa) return;
  elementoRanking('rankingNomeDetalhe').textContent = pessoa.nome;
  elementoRanking('rankingMesesDetalhe').innerHTML = pessoa.meses.filter(m => m.realizado || m.configuracao).map(mes => `<tr>
    <td>${escaparRanking(mesRanking(mes.referencia))}</td><td>${escaparRanking(mes.configuracao?.classificacao || 'Sem meta')}</td><td>${mes.realizado}</td>
    ${mes.periodos.map(p => {
      const status = p.meta === null ? 'Sem meta' : p.meta === 0 ? 'Sem obrigação' : !p.avaliavel ? 'Aguardando prazo' : p.cumprido ? 'Cumprido' : 'Não cumprido';
      return `<td>${p.realizado} / ${p.meta ?? '—'}<small>${status}</small></td>`;
    }).join('')}</tr>`).join('');
  if (rolar) elementoRanking('rankingDetalhe').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

fetch(`./data/dados_publico.json?v=${Date.now()}`, { cache: 'no-store' })
  .then(response => { if (!response.ok) throw new Error('Não foi possível carregar os dados do painel.'); return response.json(); })
  .then(dados => {
    if (!Array.isArray(dados.inspetores) || !Array.isArray(dados.inspecoes)) throw new Error('Formato dos dados inválido.');
    dadosRanking = dados;
    elementoRanking('rankingAtualizado').textContent = dados.atualizado_em;
    elementoRanking('rankingMes').innerHTML += referenciasRanking(dados).reverse().map(ref => `<option value="${ref}">${escaparRanking(mesRanking(ref))}</option>`).join('');
    const areas = [...new Set(dados.inspetores.flatMap(i => [i.area, ...Object.values(i.metas_por_referencia || {}).map(m => m.area)]).filter(Boolean))].sort();
    elementoRanking('rankingArea').innerHTML += areas.map(area => `<option value="${escaparRanking(area)}">${escaparRanking(area)}</option>`).join('');
    renderizarRanking();
  }).catch(erro => { elementoRanking('rankingErro').hidden = false; elementoRanking('rankingErro').textContent = `${erro.message} Recarregue a página ou tente novamente mais tarde.`; });

['rankingMes', 'rankingArea'].forEach(id => elementoRanking(id).addEventListener('change', () => { if (dadosRanking) renderizarRanking(); }));
elementoRanking('rankingBusca').addEventListener('input', () => { if (dadosRanking) renderizarRanking(); });
elementoRanking('rankingLimpar').addEventListener('click', () => {
  ['rankingMes', 'rankingArea', 'rankingBusca'].forEach(id => { elementoRanking(id).value = ''; });
  selecionadoRanking = '';
  if (dadosRanking) renderizarRanking();
});
['rankingTabelaVolume', 'rankingTabelaPrazo'].forEach(id => elementoRanking(id).addEventListener('click', evento => {
  const botao = evento.target.closest('button[data-colaborador]');
  if (botao) { selecionadoRanking = botao.dataset.colaborador; mostrarDetalheRanking(); }
}));
elementoRanking('menuToggle').addEventListener('click', () => {
  const ativo = elementoRanking('sidebar').classList.toggle('active');
  elementoRanking('menuToggle').setAttribute('aria-expanded', String(ativo));
});
document.addEventListener('click', evento => {
  if (!elementoRanking('sidebar').contains(evento.target) && !elementoRanking('menuToggle').contains(evento.target)) {
    elementoRanking('sidebar').classList.remove('active');
    elementoRanking('menuToggle').setAttribute('aria-expanded', 'false');
  }
});
