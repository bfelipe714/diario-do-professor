// Cadastros: um único formulário montado a partir da descrição de cada tipo
const DEFICIENCIAS = ['TEA (Transtorno do Espectro Autista)','TDAH','Deficiência Intelectual','Deficiência Auditiva / Surdez',
  'Deficiência Visual / Baixa Visão','Deficiência Física / Motora','Deficiência Múltipla','Altas Habilidades / Superdotação'];
const nomeTurma = t => `${t.serie} ${t.turma}`;

// Campo: [chave, rótulo, tipo, extra]. "*" no rótulo marca preenchimento obrigatório
const TIPOS = {
  escolas: { titulo: 'Escolas', um: 'escola', nome: i => i.nome, campos: [
    ['nome','Nome*'],['municipio','Município*'],['inep','Código INEP'],['endereco','Endereço']] },
  professores: { titulo: 'Professores', um: 'professor', nome: i => i.nome, campos: [
    ['nome','Nome completo*'],['nascimento','Data de nascimento','date'],['formacao','Formação acadêmica'],['contato','Matrícula ou contato']] },
  turmas: { titulo: 'Turmas', um: 'turma', nome: i => `${nomeTurma(i)}, ${i.ano}`, campos: [
    ['escolaId','Escola*','ref','escolas'],['professorId','Professor(a)*','ref','professores'],['serie','Série*'],['turma','Turma*'],
    ['turno','Turno','lista',['Manhã','Tarde','Integral','Noite']],['ano','Ano letivo*','number']] },
  disciplinas: { titulo: 'Disciplinas', um: 'disciplina', nome: i => i.nome, campos: [
    ['nome','Nome*'],['turmaIds','Turmas que têm esta disciplina','varios','turmas']] },
  alunos: { titulo: 'Alunos', um: 'aluno', nome: i => `${i.chamada ? i.chamada + '. ' : ''}${i.nome}${i.status === 'Transferido' ? ' (transferido)' : ''}`, campos: [
    ['turmaId','Turma*','ref','turmas'],['nome','Nome completo*'],['chamada','Número da chamada','number'],['nascimento','Data de nascimento','date'],
    ['foto','Foto','foto'],['status','Situação','lista',['Ativo','Transferido']],
    ['pcd','Pessoa com deficiência (PCD)','lista',['Não','Sim']],['deficiencias','Deficiências','varios',DEFICIENCIAS],['outraDeficiencia','Outra deficiência'],
    ['responsavel','Nome do responsável'],['parentesco','Parentesco'],['telefone','Telefone ou WhatsApp','tel'],
    ['anotacoes','Alergias, cuidados, adaptações e rotina','texto']] }
};
let tipo, itens = [], refs = {}, atual, foto = '';

async function atualizarAtivo() {
  const turmas = await storageAdapter.getAll('turmas');
  const t = turmas.find(x => x.id === turmaId) || turmas[0];
  turmaId = t?.id;
  ativo = t ? { turma: nomeTurma(t), ano: t.ano,
    escola: (await storageAdapter.get('escolas', t.escolaId))?.nome,
    professor: (await storageAdapter.get('professores', t.professorId))?.nome } : {};
  $('#turmaAtiva').innerHTML = turmas.map(x => `<option value="${esc(x.id)}">${esc(TIPOS.turmas.nome(x))}</option>`).join('') || '<option value="">Cadastre uma turma</option>';
  $('#turmaAtiva').value = turmaId || '';
}

async function abrirCadastro(nome) {
  tipo = nome; gaveta();
  $('#cadTitulo').textContent = TIPOS[tipo].titulo;
  $('#busca').value = '';
  await listar();
  $('#cad').showModal();
}
async function listar() {
  for (const n of ['escolas','professores','turmas']) refs[n] = await storageAdapter.getAll(n);
  itens = await storageAdapter.getAll(tipo);
  const t = TIPOS[tipo];
  itens.sort((a, b) => tipo === 'alunos' && (+a.chamada || 999) - (+b.chamada || 999) || String(t.nome(a)).localeCompare(t.nome(b), 'pt-BR'));
  $('#form').hidden = true;
  $('#lista').hidden = $('#barra').hidden = false;
  filtrar();
}
function filtrar() {
  const t = TIPOS[tipo], q = $('#busca').value.toLowerCase();
  // Na lista de alunos aparecem só os da turma ativa
  const vis = itens.filter(i => (tipo !== 'alunos' || i.turmaId === turmaId) && t.nome(i).toLowerCase().includes(q));
  $('#lista').innerHTML = vis.map(i => `<button data-editar="${esc(i.id)}">${i.foto ? `<img src="${esc(i.foto)}" alt="">` : ''}<span>${esc(t.nome(i))}</span>${i.pcd === 'Sim' ? '<small>PCD</small>' : ''}</button>`).join('')
    || `<p>Nada para mostrar. Toque em “Novo” para cadastrar ${t.um}.</p>`;
}

function campo([k, rotulo, tp = 'text', extra], v) {
  const obrig = rotulo.endsWith('*') ? 'required' : '';
  if (tp === 'ref' || tp === 'lista') {
    const ops = tp === 'ref' ? refs[extra].map(x => [x.id, TIPOS[extra].nome(x)]) : extra.map(x => [x, x]);
    return `<label>${rotulo}<select name="${k}" ${obrig}>${tp === 'ref' ? '<option value="">Escolha…</option>' : ''}${ops.map(([id, n]) => `<option value="${esc(id)}" ${id === v ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></label>`;
  }
  if (tp === 'varios') {
    const ops = Array.isArray(extra) ? extra.map(x => [x, x]) : refs[extra].map(x => [x.id, TIPOS[extra].nome(x)]);
    return `<fieldset data-c="${k}"><legend>${rotulo}</legend>${ops.map(([id, n]) => `<label class="op"><input type="checkbox" name="${k}" value="${esc(id)}" ${v?.includes(id) ? 'checked' : ''}>${esc(n)}</label>`).join('') || '<p>Cadastre uma turma primeiro.</p>'}</fieldset>`;
  }
  if (tp === 'foto') return `<label>${rotulo}<img id="previa" src="${esc(v)}" alt="Foto do aluno" ${v ? '' : 'hidden'}><input type="file" id="fFoto" accept="image/*"></label><button type="button" id="semFoto">Remover foto</button>`;
  if (tp === 'texto') return `<label>${rotulo}<textarea name="${k}" rows="4">${esc(v)}</textarea></label>`;
  return `<label data-c="${k}">${rotulo}<input name="${k}" type="${tp}" value="${esc(v)}" ${obrig}></label>`;
}
function editar(id) {
  atual = itens.find(i => i.id === id) || (tipo === 'alunos' ? { turmaId } : tipo === 'turmas' ? { ano: new Date().getFullYear() } : {});
  foto = atual.foto || '';
  $('#form').innerHTML = TIPOS[tipo].campos.map(c => campo(c, atual[c[0]] ?? '')).join('') +
    `<div class="acoes"><button class="pri">Salvar</button><button type="button" id="voltar">Voltar sem salvar</button>${atual.id ? '<button type="button" id="excluir">Excluir</button>' : ''}</div>`;
  $('#form').hidden = false;
  $('#lista').hidden = $('#barra').hidden = true;
  mostrarPcd();
}
function mostrarPcd() {
  const s = $('#form [name=pcd]');
  if (s) ['deficiencias','outraDeficiencia'].forEach(k => $(`#form [data-c=${k}]`).hidden = s.value !== 'Sim');
}
// Miniatura leve: lado maior de 240 px em JPEG
async function reduzirFoto(arquivo, max = 240) {
  const img = await createImageBitmap(arquivo);
  const f = Math.min(1, max / Math.max(img.width, img.height));
  const c = document.createElement('canvas');
  c.width = img.width * f; c.height = img.height * f;
  const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
  g.drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', .75);
}

// Impede excluir um cadastro que ainda está em uso
async function emUso(loja, ids) {
  const regra = { escolas: ['turmas','escolaId'], professores: ['turmas','professorId'], turmas: ['alunos','turmaId'] }[loja];
  return regra && (await storageAdapter.getAll(regra[0])).some(x => ids.includes(x[regra[1]])) ? TIPOS[regra[0]].titulo : '';
}
async function remover(loja, ids) {
  let uso = await emUso(loja, ids);
  if (loja === 'alunos' && (await Promise.all(['frequencias','registros','consolidacoes','atividades'].map(n => storageAdapter.getAll(n)))).flat()
      .some(f => ids.some(id => Object.keys((f.marcas || f.alunos)?.[id] || {}).length))) {
    alert('Há registros deste aluno. Mude a situação do aluno para Transferido em vez de excluir.'); return false;
  }
  if (uso) { alert(`Há registros em “${uso}” ligados a este cadastro. Altere ou exclua esses registros primeiro.`); return false; }
  const ok = await salvar(async () => {
    for (const id of ids) await storageAdapter.delete(loja, id);
    if (loja === 'turmas') for (const d of await storageAdapter.getAll('disciplinas'))
      await storageAdapter.put('disciplinas', { ...d, turmaIds: (d.turmaIds || []).filter(x => !ids.includes(x)) });
  });
  if (ok) { await atualizarAtivo(); desenhar(); }
  return ok;
}

function iniciarCadastros() {
  $('#cadMenu').innerHTML = Object.entries(TIPOS).map(([k, t]) => `<button data-cad="${k}">${t.titulo}</button>`).join('');
  $('#secao').innerHTML = Object.entries(TIPOS).map(([k, t]) => `<option value="${k}">${t.titulo}</option>`).join('');
  $('#turmaAtiva').onchange = async e => { turmaId = e.target.value; await atualizarAtivo(); desenhar(); gravarConfig(); };
  $('#limpar').onclick = async () => {
    const loja = $('#secao').value;
    if (confirm(`Apagar todos os cadastros de ${TIPOS[loja].titulo}? Exporte um backup antes.`))
      await remover(loja, (await storageAdapter.getAll(loja)).map(x => x.id));
  };
  $('#cad').oncancel = e => e.preventDefault(); // evita perder o que foi digitado
  $('#busca').oninput = filtrar;
  $('#form').onchange = async e => {
    mostrarPcd();
    if (e.target.id !== 'fFoto' || !e.target.files[0]) return;
    try { foto = await reduzirFoto(e.target.files[0]); $('#previa').src = foto; $('#previa').hidden = false; }
    catch { alert('Não foi possível abrir esta imagem. Tente uma foto JPG ou PNG.'); }
  };
  $('#cad').onclick = async e => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.editar) editar(b.dataset.editar);
    if (b.id === 'novo') editar();
    if (b.id === 'voltar') listar();
    if (b.id === 'sair') $('#cad').close();
    if (b.id === 'semFoto') { foto = ''; $('#previa').hidden = true; $('#fFoto').value = ''; }
    if (b.id === 'excluir' && confirm('Excluir este cadastro?') && await remover(tipo, [atual.id])) listar();
  };
  $('#form').onsubmit = async e => {
    e.preventDefault();
    const dados = new FormData(e.target);
    const item = { ...atual, id: atual.id || Date.now().toString(36) + Math.random().toString(36).slice(2, 6) };
    for (const [k, , tp] of TIPOS[tipo].campos)
      item[k] = tp === 'foto' ? foto : tp === 'varios' ? dados.getAll(k) : String(dados.get(k) ?? '').trim();
    if (item.pcd === 'Não') { item.deficiencias = []; item.outraDeficiencia = ''; }
    if (await salvar(() => storageAdapter.put(tipo, item))) {
      if (tipo === 'alunos') turmaId = item.turmaId;
      await atualizarAtivo(); desenhar(); gravarConfig(); listar();
    }
  };
}
