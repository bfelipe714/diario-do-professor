// Painel do dia, ficha do aluno, relatório individual e livro impresso
const NIVEIS = ['Consolidado','Parcialmente consolidado','Não consolidado'];
let base, alunoSel, secao = 0;

async function carregarBase() {
  const nomes = ['alunos','frequencias','atividades','consolidacoes','registros','planosAula','planosEnsino','relatorios'];
  const listas = await Promise.all(nomes.map(n => storageAdapter.getAll(n)));
  base = Object.fromEntries(nomes.map((n, i) => [n, listas[i]]));
  for (const n of ['frequencias','atividades','consolidacoes','registros','planosEnsino'])
    base[n] = base[n].filter(r => r.turmaId === turmaId).sort((a, b) => String(a.data || a.mes).localeCompare(String(b.data || b.mes)));
  base.alunos = base.alunos.filter(a => a.turmaId === turmaId).sort((a, b) => (+a.chamada || 999) - (+b.chamada || 999));
  base.planosAula = base.planosAula.filter(p => !p.turmas?.length || p.turmas.includes(ativo.turma)).sort((a, b) => String(a.data).localeCompare(String(b.data)));
  await lerEventos();
}
const temAula = data => COM_AULA.includes(eventos[data]?.tipo || (new Date(data + 'T12:00').getDay() % 6 ? 'Letivo' : 'Sem aula'));
const media = l => l.length ? (l.reduce((s, x) => s + x, 0) / l.length).toFixed(1).replace('.', ',') : 'sem nota';

function resumo(a) {
  const r = { P: 0, F: 0, J: 0, notas: {}, entregas: {}, habs: {}, historico: [] };
  for (const f of base.frequencias) for (const [d, m] of Object.entries(f.marcas[a.id] || {})) {
    const data = `${f.mes}-${d.padStart(2, '0')}`;
    if (!temAula(data)) continue;
    r[m.s]++;
    if (m.s === 'J') r.historico.push([data, 'Falta justificada', m.texto]);
  }
  for (const t of base.atividades) {
    const d = t.alunos?.[a.id];
    if (!d) continue;
    if (d.status) r.entregas[d.status] = (r.entregas[d.status] || 0) + 1;
    if (d.nota !== '' && d.nota != null) (r.notas[t.disciplina || 'Sem disciplina'] ||= []).push(+d.nota);
    if (d.status || d.nota) r.historico.push([t.data, `${t.titulo || 'Atividade'}: ${d.status || ''} ${d.nota ? 'nota ' + d.nota : ''}`]);
  }
  // A avaliação mais recente de cada habilidade prevalece
  for (const c of base.consolidacoes) {
    const d = c.alunos?.[a.id];
    for (const h of c.habs || []) if (d?.niveis?.[h]) r.habs[h] = d.niveis[h];
    if (d?.obs) r.historico.push([c.data, 'Consolidação', d.obs]);
  }
  for (const g of base.registros) if (g.alunos?.[a.id]?.obs) r.historico.push([g.data, 'Registro de aula', g.alunos[a.id].obs]);
  r.historico.sort((x, y) => String(x[0]).localeCompare(String(y[0])));
  return r;
}

function ficha(a, completa) {
  const r = resumo(a);
  const nota = base.relatorios.find(x => x.id === a.id)?.texto || '';
  const habs = n => Object.keys(r.habs).filter(h => r.habs[h] === n).map(h => `<b>${esc(h)}</b> ${esc(PCA.find(p => p[0] === h)?.[4])}`).join('<br>') || 'Nenhuma registrada.';
  const def = [...(a.deficiencias || []), a.outraDeficiencia].filter(Boolean).join(', ');
  return `<div class="ficha">${a.foto ? `<img class="foto" src="${esc(a.foto)}" alt="">` : ''}
    <p><b>${esc(a.nome)}</b>, chamada ${esc(a.chamada) || '–'}, nascimento ${br(a.nascimento) || '–'}.<br>${esc(ativo.escola)}, ${esc(ativo.turma)}. Professor(a): ${esc(ativo.professor)}.</p>
    <p class="sens">Responsável: ${esc(a.responsavel) || '–'} ${esc(a.parentesco)} ${esc(a.telefone)}</p>
    ${a.pcd === 'Sim' ? `<p class="sens pcd">PCD: ${esc(def) || 'não especificada'}</p>` : ''}
    ${completa && a.anotacoes ? `<p class="sens">Cuidados e observações: ${esc(a.anotacoes)}</p>` : ''}
    <p>Neste acompanhamento, o(a) estudante <b>já consolidou</b>:<br>${habs(NIVEIS[0])}</p>
    <p><b>Sabe parcialmente</b>:<br>${habs(NIVEIS[1])}</p>
    <p><b>Ainda não consolidou</b>:<br>${habs(NIVEIS[2])}</p>
    <p>Frequência: ${r.P} presença(s), ${r.J} falta(s) justificada(s) e ${r.F} não justificada(s).</p>
    <p>Médias (0 a 10): ${Object.entries(r.notas).map(([d, l]) => `${esc(d)} ${media(l)}`).join('; ') || 'sem notas'}.</p>
    <p>Atividades: ${['Completa','Incompleta','Entregue com atraso','Não entregue'].map(s => `${s.toLowerCase()}: ${r.entregas[s] || 0}`).join('; ')}.</p>
    ${completa ? `<h2>Histórico</h2>${r.historico.map(([d, t, x]) => `<p>${br(d)} ${esc(t)}${x ? `<span class="sens">: ${esc(x)}</span>` : ''}</p>`).join('') || '<p>Sem registros.</p>'}`
      : `<label>Encaminhamentos<textarea data-enc="${esc(a.id)}" rows="4" maxlength="600">${esc(nota)}</textarea></label>
      <div class="assina"><span>Professor(a)</span><span>Coordenação</span><span>Responsável</span></div>`}</div>`;
}

function hojePainel() {
  const dia = hoje();
  const aulas = base.planosAula.filter(p => p.data === dia);
  const alertas = base.alunos.filter(a => a.status !== 'Transferido').map(a => [a, resumo(a)])
    .filter(([, r]) => r.P + r.F + r.J && r.P / (r.P + r.F + r.J) < .75);
  return `<p><b>${br(dia)}</b>: ${temAula(dia) ? 'dia com aula' : 'dia sem aula'}</p>
    <h2>Aulas de hoje</h2>${aulas.map(p => `<p>${esc(p.title || p.disciplinas?.join(', ') || 'Plano sem título')} (${esc(p.status || 'Planejado')})</p>`).join('') || '<p>Nenhum plano de aula para hoje.</p>'}
    <p class="np"><button class="pri" data-r="chamada">Fazer chamada</button> <a href="planos.html">Abrir planos de aula</a></p>
    <h2>Frequência abaixo de 75%</h2>${alertas.map(([a, r]) => `<p>${esc(a.nome)}: ${Math.round(100 * r.P / (r.P + r.F + r.J))}%</p>`).join('') || '<p>Nenhum alerta.</p>'}`;
}

// Cada item do livro é uma seção que começa em uma página nova
function livro() {
  const linha = (rot, v) => v ? `<p class="ft"><b>${rot}:</b> ${esc(v)}</p>` : '';
  const meses = [...new Set([...Object.keys(eventos).map(d => d.slice(0, 7)), ...base.frequencias.map(f => f.mes)])].sort();
  const secoes = [
    ['Capa', `<h2>Diário do Professor</h2>${linha('Escola', ativo.escola)}${linha('Professor(a)', ativo.professor)}${linha('Turma', ativo.turma)}${linha('Ano letivo', String(ativo.ano || ''))}`],
    ['Calendário', meses.map(m => `<p><b>${br(m)}</b></p>` + (Object.values(eventos).filter(e => e.id.startsWith(m)).map(e => `<p>${br(e.id)}: ${esc(e.tipo)}. ${esc(e.texto)}</p>`).join('') || '<p>Sem marcações especiais.</p>')).join('')],
    ['Frequências', base.frequencias.map(f => `<h2>${br(f.mes)}</h2><table><tr><th>Aluno</th><th>Faltas (dias)</th><th>Justificadas (dias)</th></tr>${base.alunos.map(a => {
      const dias = s => Object.entries(f.marcas[a.id] || {}).filter(([d, m]) => m.s === s && temAula(`${f.mes}-${d.padStart(2, '0')}`)).map(([d]) => d).join(', ');
      return `<tr><th>${esc(a.nome)}</th><td>${dias('F')}</td><td>${dias('J')}</td></tr>`; }).join('')}</table>${linha('Anotações', f.nota)}`).join('')],
    ['Planos', [...base.planosEnsino.map(p => `<h2>Plano de ensino: ${esc(p.disciplina)} ${esc(p.periodo)}</h2>${linha('Habilidades', p.habs?.join(', '))}${linha('Objetivos', p.objetivos)}${linha('Metodologia', p.metodologia)}${linha('Avaliação', p.avaliacao)}`),
      ...base.planosAula.map(p => `<h2>Aula ${br(p.data)} ${esc(p.title)}</h2>${linha('Disciplinas', p.disciplinas?.join(', '))}${linha('Objetivos', p.objetivos)}${linha('Conteúdos', p.conteudos)}${linha('Etapas', p.steps?.map(s => s.t).join('; '))}${linha('Recursos', p.recursos)}${linha('Avaliação', p.avaliacao)}${linha('Referências', p.referencias?.replace(/\*\*/g, ''))}`)].join('')],
    ['Registros', base.registros.map(r => `<h2>${br(r.data)} ${esc(r.disciplina)}</h2>${linha('Conteúdos', r.conteudos)}${linha('Etapas', r.etapas)}${linha('Anotações', r.notas)}`).join('')],
    ['Consolidações', base.consolidacoes.map(c => `<h2>${br(c.data)}: ${esc(c.habs?.join(', '))}</h2>${base.alunos.map(a => `<p>${esc(a.nome)}: ${esc(Object.entries(c.alunos?.[a.id]?.niveis || {}).map(([h, n]) => `${h} ${n || '–'}`).join('; ')) || '–'}</p>`).join('')}`).join('')],
    ...base.alunos.map(a => [a.nome, `<h2>Relatório individual</h2>${ficha(a)}`])
  ];
  return secoes.map(([t, h]) => [t, h || '<p>Sem registros.</p>']);
}

async function verRelatorio() {
  const p = pagina;
  await carregarBase();
  if (pagina !== p) return;
  const topo = `<h1>${PAGINAS[p][0]}</h1>`;
  const ocultar = `<label class="op"><input type="checkbox" data-r="ocultar" ${document.body.classList.contains('ocultar') ? 'checked' : ''}>Ocultar dados sensíveis na impressão</label>`;
  if (p === 1) $('#folha').innerHTML = topo + hojePainel();
  else if (p === 9) {
    const a = base.alunos.find(x => x.id === alunoSel) || base.alunos[0];
    $('#folha').innerHTML = topo + (a ? `<div class="barra np"><select data-r="aluno" aria-label="Aluno">${base.alunos.map(x => `<option value="${esc(x.id)}" ${x === a ? 'selected' : ''}>${esc(x.nome)}</option>`).join('')}</select><button id="imprimir">Imprimir / PDF</button></div><div class="np">${ocultar}</div>${ficha(a, true)}` : '<p>Cadastre alunos na turma ativa.</p>');
  } else {
    const secoes = livro();
    secao = Math.min(secao, secoes.length - 1);
    $('#folha').innerHTML = `<div class="np">${topo}<div class="barra"><button data-r="antes">Folha anterior</button><select data-r="secao" aria-label="Ir para a seção">${secoes.map(([t], i) => `<option value="${i}" ${i === secao ? 'selected' : ''}>${i + 1}. ${esc(t)}</option>`).join('')}</select><button data-r="depois">Próxima folha</button></div>
      <div class="barra">${ocultar}<button id="imprimir">Imprimir o livro inteiro</button></div></div>${secoes.map(([t, h], i) => `<section class="pg ${i === secao ? 'atual' : ''}"><h1>${esc(t)}</h1>${h}</section>`).join('')}`;
  }
  ajustar();
}

function iniciarRelatorios() {
  const folha = $('#folha');
  folha.addEventListener('click', e => {
    const r = e.target.closest('button')?.dataset.r;
    if (r === 'chamada') { pagina = 3; mes = hoje().slice(0, 7); desenhar(); }
    if (r === 'antes' || r === 'depois') { secao = Math.max(0, secao + (r === 'antes' ? -1 : 1)); verRelatorio(); }
  });
  folha.addEventListener('change', e => {
    const t = e.target, r = t.dataset.r;
    if (r === 'aluno') { alunoSel = t.value; verRelatorio(); }
    if (r === 'secao') { secao = +t.value; verRelatorio(); }
    if (r === 'ocultar') document.body.classList.toggle('ocultar', t.checked);
    if (t.dataset.enc) {
      const item = { id: t.dataset.enc, texto: t.value };
      base.relatorios = [...base.relatorios.filter(x => x.id !== item.id), item];
      salvar(() => storageAdapter.put('relatorios', item));
    }
  });
}
