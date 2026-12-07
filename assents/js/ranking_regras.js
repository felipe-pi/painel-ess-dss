// Volume considera todas as realizações publicadas. Prazo considera somente
// ciclos encerrados com meta positiva na referência correspondente.
function dataRanking(texto) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(texto || '')) return null;
  const [ano, mes, dia] = texto.split('-').map(Number);
  const valor = new Date(ano, mes - 1, dia);
  return valor.getFullYear() === ano && valor.getMonth() === mes - 1 && valor.getDate() === dia ? valor : null;
}

function limiteRanking(atualizado, hoje = new Date()) {
  const limite = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate());
  const partes = String(atualizado || '').match(/^(\d{2})\/(\d{2})\/(\d{4})/);
  const coleta = partes && dataRanking(`${partes[3]}-${partes[2]}-${partes[1]}`);
  if (!coleta) throw new Error('Data de atualização inválida: não é possível avaliar os prazos.');
  return new Date(Math.min(limite, coleta));
}

function referenciasRanking(dados) {
  const referencias = new Set();
  (dados.inspecoes || []).forEach(item => {
    if (dataRanking(item.data)) referencias.add(item.data.slice(0, 7));
  });
  (dados.inspetores || []).forEach(item => {
    Object.keys(item.metas_por_referencia || {}).forEach(ref => referencias.add(ref));
  });
  return [...referencias].filter(ref => /^\d{4}-(0[1-9]|1[0-2])$/.test(ref)).sort();
}

function calcularRanking(dados, { referencia = '', area = '', busca = '', hoje = new Date() } = {}) {
  const limite = limiteRanking(dados.atualizado_em, hoje);
  const referencias = referenciasRanking(dados).filter(ref => !referencia || ref === referencia);
  const ocorrencias = new Map();
  for (const item of dados.inspecoes || []) {
    const data = dataRanking(item.data);
    if (!data || data > limite || (referencia && item.data.slice(0, 7) !== referencia)) continue;
    if (!ocorrencias.has(item.matricula)) ocorrencias.set(item.matricula, []);
    ocorrencias.get(item.matricula).push({ ...item, dataConvertida: data });
  }
  const resultados = (dados.inspetores || []).map(pessoa => {
    const registros = ocorrencias.get(pessoa.matricula) || [];
    const meses = referencias.map(ref => {
      const [ano, mes] = ref.split('-').map(Number);
      const inicio = new Date(ano, mes - 1, 1);
      const fim = new Date(ano, mes, 0);
      const configuracao = obterMetaMensal(pessoa, inicio);
      const realizados = registros.filter(item => item.data.slice(0, 7) === ref);
      const periodos = obterPeriodosMetas(pessoa, inicio, fim).map(periodo => {
        const realizado = realizados.filter(item => item.dataConvertida >= periodo.inicio && item.dataConvertida <= periodo.fim).length;
        const avaliavel = periodo.meta !== null && periodo.meta > 0 && periodo.fim < limite;
        return { ...periodo, realizado, avaliavel, cumprido: avaliavel && realizado >= periodo.meta };
      });
      return { referencia: ref, configuracao, realizado: realizados.length, periodos };
    });
    const mesesSelecionados = area ? meses.filter(mes => (mes.configuracao?.area || pessoa.area) === area) : meses;
    const periodos = mesesSelecionados.flatMap(mes => mes.periodos);
    const avaliados = periodos.filter(periodo => periodo.avaliavel).length;
    const cumpridos = periodos.filter(periodo => periodo.cumprido).length;
    return {
      ...pessoa, meses: mesesSelecionados,
      realizado: mesesSelecionados.reduce((total, mes) => total + mes.realizado, 0),
      avaliados, cumpridos, aderencia: avaliados ? cumpridos / avaliados * 100 : null,
      mesesComMeta: mesesSelecionados.filter(mes => mes.configuracao).length,
    };
  }).filter(pessoa => (pessoa.realizado > 0 || pessoa.mesesComMeta > 0)
    && (!busca || `${pessoa.nome} ${pessoa.matricula}`.toLocaleLowerCase('pt-BR').includes(busca.toLocaleLowerCase('pt-BR'))));
  const porNome = (a, b) => a.nome.localeCompare(b.nome, 'pt-BR') || a.matricula.localeCompare(b.matricula);
  return {
    limite, resultados,
    volume: [...resultados].sort((a, b) => b.realizado - a.realizado || (b.aderencia ?? -1) - (a.aderencia ?? -1) || porNome(a, b)),
    aderencia: resultados.filter(pessoa => pessoa.avaliados > 0).sort((a, b) => b.aderencia - a.aderencia
      || b.avaliados - a.avaliados || b.realizado - a.realizado || porNome(a, b)),
  };
}
