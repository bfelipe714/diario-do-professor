// Plano de ensino, registro de aula, consolidação de habilidades, atividades e notas
const PERIODOS = ['1º bimestre','2º bimestre','3º bimestre','4º bimestre'];
const hoje = () => new Date().toLocaleDateString('sv');
const br = d => d ? d.split('-').reverse().join('/') : '';
const codigos = t => [...new Set(String(t).match(/EF\d{2}[A-Z]{2}\d{2}/g) || [])];
// Índice da página no livro -> módulo. Campo: [chave, rótulo, tipo, opções]
const MODULOS = {
  4: { loja: 'planosEnsino', nome: 'plano de ensino', titulo: r => `${r.disciplina || 'Sem disciplina'}, ${r.periodo || ''}`,
    campos: [['disciplina','Disciplina','disc'],['periodo','Período','lista',PERIODOS],['habs','Habilidades','habs'],
      ['objetivos','Objetivos do período','texto'],['metodologia','Metodologia','texto'],['avaliacao','Avaliação','texto']] },
  6: { loja: 'registros', nome: 'registro de aula', titulo: r => `${br(r.data)} ${r.disciplina || ''}`,
    campos: [['planoId','Plano de aula','plano'],['data','Data','date'],['disciplina','Disciplina','disc'],['objetivos','Objetivos','texto'],
      ['conteudos','Conteúdos','texto'],['habilidades','Habilidades'],['etapas','Etapas','texto'],['notas','Anotações pós-aula','texto']], aluno: 'registro' },
  7: { loja: 'consolidacoes', nome: 'consolidação', titulo: r => `${br(r.data)}: ${(r.habs || []).join(', ')}`,
    campos: [['data','Data da avaliação','date'],['habs','Habilidades','habs']], aluno: 'nivel' },
  8: { loja: 'atividades', nome: 'atividade', titulo: r => `${br(r.data)} ${r.titulo || 'Sem título'} (${r.disciplina || ''})`,
    campos: [['titulo','Título'],['tipo','Tipo','lista',['Atividade','Avaliação','Projeto']],['disciplina','Disciplina','disc'],
      ['periodo','Período','lista',PERIODOS],['data','Data','date']], aluno: 'nota' }
};
let reg, ctx;

async function verModulo() {
  const p = pagina, m = MODULOS[p];
  const [regs, alunos, discs, planos] = await Promise.all(
    [m.loja,'alunos','disciplinas','planosAula'].map(n => storageAdapter.getAll(n)));
  if (pagina !== p) return;
  ctx = { m, planos,
    regs: regs.filter(r => r.turmaId === turmaId).sort((a, b) => String(b.data).localeCompare(String(a.data))),
    alunos: alunos.filter(a => a.turmaId === turmaId).sort((a, b) => (+a.chamada || 999) - (+b.chamada || 999)),
    discs: discs.filter(d => d.turmaIds?.includes(turmaId)).map(d => d.nome) };
  reg = null;
  listaModulo();
}
const cabecalho = () => `<h1>${PAGINAS[pagina][0]}</h1><p>${esc(ativo.escola)} | ${esc(ativo.turma)}</p>`;
function listaModulo() {
  $('#folha').innerHTML = cabecalho() + (turmaId
    ? `<div class="barra np"><button class="pri" data-abrir="">Novo: ${ctx.m.nome}</button><button id="imprimir">Imprimir / PDF</button></div>
      <div class="itens">${ctx.regs.map(r => `<button data-abrir="${esc(r.id)}">${esc(ctx.m.titulo(r))}</button>`).join('') || '<p>Nenhum registro nesta turma.</p>'}</div>${pagina === 8 ? medias() : ''}`
    : '<p>Cadastre uma turma em Configurações.</p>');
  ajustar();
}
function medias() {
  const grupos = [...new Set(ctx.regs.map(r => `${r.disciplina || 'Sem disciplina'}, ${r.periodo || 'sem período'}`))].sort();
  if (!grupos.length) return '';
  const media = (a, g) => {
    const n = ctx.regs.filter(r => `${r.disciplina || 'Sem disciplina'}, ${r.periodo || 'sem período'}` === g)
      .map(r => r.alunos?.[a.id]?.nota).filter(x => x !== '' && x != null);
    return n.length ? (n.reduce((s, x) => s + +x, 0) / n.length).toFixed(1).replace('.', ',') : '';
  };
  return `<h2>Médias</h2><div class="rolar"><table><tr><th>Aluno</th>${grupos.map(g => `<th>${esc(g)}</th>`).join('')}</tr>
    ${ctx.alunos.map(a => `<tr><th>${esc(a.nome)}</th>${grupos.map(g => `<td>${media(a, g)}</td>`).join('')}</tr>`).join('')}</table></div>`;
}

const opcoes = (lista, v, vazio = 'Escolha…') => `<option value="">${vazio}</option>` +
  [...new Set([...lista, v].filter(Boolean))].map(o => `<option ${o === v ? 'selected' : ''}>${esc(o)}</option>`).join('');
function campoModulo([k, rotulo, tp = 'text', extra]) {
  const v = reg[k] ?? '';
  if (tp === 'texto') return `<label>${rotulo}<textarea name="${k}" rows="3">${esc(v)}</textarea></label>`;
  if (tp === 'lista' || tp === 'disc') return `<label>${rotulo}<select name="${k}">${opcoes(tp === 'disc' ? ctx.discs : extra, v)}</select></label>`;
  if (tp === 'plano') return `<label class="np">${rotulo}<select name="${k}"><option value="">Sem plano</option>${ctx.planos.map(p => `<option value="${esc(p.id)}" ${p.id === v ? 'selected' : ''}>${esc([br(p.data), p.title || p.disciplinas?.join('/'), p.turmas?.join(', ')].filter(Boolean).join(' | ') || 'Plano sem título')}</option>`).join('')}</select></label>`;
  if (tp === 'habs') {
    const sel = reg.habs || [], outras = sel.filter(c => !PCA.some(h => h[0] === c));
    return `<p><b>Habilidades:</b> ${esc(sel.join(', ')) || 'nenhuma'}</p><details class="np"><summary>Escolher habilidades da PCA/BNCC</summary>
      <input type="search" id="buscaHab" placeholder="Buscar por código ou palavra" aria-label="Buscar habilidade">
      <div class="habs">${[...PCA].sort((a, b) => sel.includes(b[0]) - sel.includes(a[0])).map(h => `<label class="op"><input type="checkbox" name="hab" value="${h[0]}" ${sel.includes(h[0]) ? 'checked' : ''}><span><b>${h[0]}</b> ${esc(h[4])}</span></label>`).join('')}</div>
      <label>Outros códigos, separados por vírgula<input name="outras" value="${esc(outras.join(', '))}"></label></details>`;
  }
  return `<label>${rotulo}<input name="${k}" type="${tp}" value="${esc(v)}"></label>`;
}
function linhaAluno(a) {
  const d = reg.alunos?.[a.id] || {}, id = esc(a.id);
  const sel = (nome, ops, v, rot) => `<select name="${nome}" aria-label="${esc(rot)}">${opcoes(ops, v, '–')}</select>`;
  let corpo = '';
  if (ctx.m.aluno === 'nota') corpo = sel('status', ['Completa','Incompleta','Entregue com atraso','Não entregue'], d.status, 'Entrega') +
    `<input name="nota" type="number" min="0" max="10" step="0.1" value="${esc(d.nota)}" placeholder="Nota 0 a 10" aria-label="Nota">`;
  else {
    if (ctx.m.aluno === 'nivel') corpo = (reg.habs || []).map(c => `<label>${esc(c)}<select data-hab="${esc(c)}">${opcoes(['Não consolidado','Parcialmente consolidado','Consolidado'], d.niveis?.[c], '–')}</select></label>`).join('') || '<p>Escolha as habilidades acima.</p>';
    corpo += `<input name="obs" value="${esc(d.obs)}" placeholder="Anotação individual (opcional)" aria-label="Anotação">`;
  }
  return `<fieldset data-al="${id}"><legend>${esc(a.chamada)}. ${esc(a.nome)}</legend>${corpo}</fieldset>`;
}
function editorModulo(aberto) {
  $('#folha').innerHTML = cabecalho() + `<div class="barra np"><button data-voltar>Voltar à lista</button><button data-apagar>Excluir</button><button id="imprimir">Imprimir / PDF</button></div>
    <p class="np">As alterações são salvas automaticamente.</p>
    <form id="fm">${ctx.m.campos.map(campoModulo).join('')}${ctx.m.aluno ? ctx.alunos.map(linhaAluno).join('') : ''}</form>`;
  if (aberto) $('#fm details').open = true;
  document.querySelectorAll('#fm textarea').forEach(crescer);
  ajustar();
}
const crescer = t => { t.style.height = 'auto'; t.style.height = t.scrollHeight + 4 + 'px'; };

async function alterar(alvo) {
  if (alvo.id === 'buscaHab') return;
  if (alvo.name === 'nota' && (!alvo.validity.valid)) { alvo.value = ''; alert('A nota deve ficar entre 0 e 10, com até uma casa decimal.'); }
  const f = $('#fm'), dados = new FormData(f);
  for (const [k, , tp] of ctx.m.campos)
    if (tp === 'habs') reg.habs = [...new Set([...dados.getAll('hab'), ...dados.get('outras').split(',').map(x => x.trim().toUpperCase()).filter(Boolean)])];
    else reg[k] = dados.get(k) ?? '';
  f.querySelectorAll('[data-al]').forEach(bloco => {
    const d = reg.alunos[bloco.dataset.al] ||= {};
    bloco.querySelectorAll('[name]').forEach(c => d[c.name] = c.value);
    bloco.querySelectorAll('[data-hab]').forEach(c => (d.niveis ||= {})[c.dataset.hab] = c.value);
  });
  // Ao escolher um plano de aula, o registro é preenchido com os dados dele
  const plano = alvo.name === 'planoId' && ctx.planos.find(p => p.id === alvo.value);
  if (plano) Object.assign(reg, { data: plano.data || reg.data, disciplina: plano.disciplinas?.join(', ') || '', objetivos: plano.objetivos, conteudos: plano.conteudos,
    habilidades: codigos(`${plano.objetivos} ${plano.habilidades}`).join(', '),
    etapas: (plano.steps || []).map(s => `${s.t}${s.d ? ` (${s.d} min)` : ''}${s.x ? ': ' + s.x : ''}`).join('\n') });
  const copia = structuredClone(reg), loja = ctx.m.loja, i = ctx.regs.findIndex(r => r.id === copia.id);
  if (i < 0) ctx.regs.unshift(copia); else ctx.regs[i] = copia;
  if (plano || alvo.name === 'hab' || alvo.name === 'outras') editorModulo(!!plano === false);
  await salvar(() => storageAdapter.put(loja, copia));
}

function iniciarModulos() {
  const folha = $('#folha');
  folha.addEventListener('click', async e => {
    const b = e.target.closest('button');
    if (!b || !MODULOS[pagina]) return;
    if ('abrir' in b.dataset) {
      const r = ctx.regs.find(x => x.id === b.dataset.abrir);
      reg = r ? structuredClone(r) : { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), turmaId, data: hoje() };
      reg.alunos ||= {};
      editorModulo();
    }
    if ('voltar' in b.dataset) verModulo();
    if ('apagar' in b.dataset && confirm('Excluir este registro?') && await salvar(() => storageAdapter.delete(ctx.m.loja, reg.id))) verModulo();
  });
  folha.addEventListener('change', e => { if (e.target.closest('#fm')) alterar(e.target); });
  folha.addEventListener('submit', e => e.preventDefault());
  folha.addEventListener('input', e => {
    if (e.target.tagName === 'TEXTAREA') crescer(e.target);
    if (e.target.id === 'buscaHab') {
      const q = e.target.value.toLowerCase();
      folha.querySelectorAll('.habs label').forEach(l => l.hidden = !l.textContent.toLowerCase().includes(q));
    }
  });
}
