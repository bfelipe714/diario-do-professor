// Calendário letivo e frequência mensal
const TIPOS_DIA = ['Letivo','Sábado letivo','Feriado','Recesso','Conselho de classe','Sem aula'];
const COM_AULA = ['Letivo','Sábado letivo'];
let mes = new Date().toLocaleDateString('sv').slice(0, 7), eventos = {}, freq, alunosMes = [];

const diasDoMes = () => { const [a, m] = mes.split('-'); return Array.from({ length: new Date(a, m, 0).getDate() }, (_, i) => i + 1); };
const dataDe = d => `${mes}-${String(d).padStart(2, '0')}`;
const semana = d => new Date(dataDe(d) + 'T12:00').getDay();
// Sem marcação no calendário: segunda a sexta têm aula
const tipoDe = d => eventos[dataDe(d)]?.tipo || (semana(d) % 6 ? 'Letivo' : 'Sem aula');
const comAula = d => COM_AULA.includes(tipoDe(d));
const barra = extra => `<div class="barra np"><label>Mês<input type="month" id="mes" value="${mes}"></label>${extra}<button id="imprimir">Imprimir / PDF</button></div>`;
const lerEventos = async () => eventos = Object.fromEntries((await storageAdapter.getAll('calendario')).map(e => [e.id, e]));

async function verCalendario() {
  await lerEventos();
  if (pagina !== 2) return;
  const dias = diasDoMes(), marcados = dias.filter(d => eventos[dataDe(d)]);
  $('#folha').innerHTML = `<h1>Calendário letivo ${mes.split('-').reverse().join('/')}</h1>${barra('')}
    <div class="cal">${['Dom','Seg','Ter','Qua','Qui','Sex','Sáb'].map(n => `<b>${n}</b>`).join('')}${'<i></i>'.repeat(semana(1))}
    ${dias.map(d => `<button data-dia="${d}" class="${comAula(d) ? '' : 'folga'}">${d}<small>${tipoDe(d) === 'Letivo' ? '' : tipoDe(d)}</small></button>`).join('')}</div>
    <p><b>Dias com aula no mês: ${dias.filter(comAula).length}</b></p>
    ${marcados.map(d => `<p>${d}: ${tipoDe(d)}. ${esc(eventos[dataDe(d)].texto)}</p>`).join('')}`;
  ajustar();
}

async function verFrequencia() {
  await lerEventos();
  const id = `${turmaId}|${mes}`;
  const registro = await storageAdapter.get('frequencias', id) || { id, turmaId, mes, marcas: {}, nota: '' };
  const alunos = (await storageAdapter.getAll('alunos')).filter(a => a.turmaId === turmaId)
    .sort((a, b) => (+a.chamada || 999) - (+b.chamada || 999) || a.nome.localeCompare(b.nome, 'pt-BR'));
  if (pagina !== 3) return;
  freq = registro; alunosMes = alunos;
  desenharGrade();
}
function desenharGrade() {
  const dias = diasDoMes();
  let presencas = 0, total = 0;
  const linhas = alunosMes.map(a => {
    const n = { P: 0, F: 0, J: 0 };
    const celulas = dias.map(d => {
      const s = freq.marcas[a.id]?.[d]?.s || '';
      if (!comAula(d)) return '<td class="folga"></td>';
      if (s) n[s]++;
      return `<td><button class="c${s}" data-aluno="${esc(a.id)}" data-d="${d}" aria-label="${esc(a.nome)}, dia ${d}">${s}</button></td>`;
    }).join('');
    presencas += n.P; total += n.P + n.F + n.J;
    return `<tr><th>${a.chamada ? esc(a.chamada) + '. ' : ''}${esc(a.nome)}${a.status === 'Transferido' ? ' (transf.)' : ''}</th>${celulas}<td>${n.P}</td><td>${n.F}</td><td>${n.J}</td></tr>`;
  }).join('');
  $('#folha').innerHTML = `<h1>Frequência ${mes.split('-').reverse().join('/')}</h1>
    <p>${esc(ativo.escola)} ${ativo.turma ? '| ' + esc(ativo.turma) + ' | ' + esc(ativo.professor) : ''}</p>${barra('')}
    <p class="np">Toque na célula para alternar P, F e J. Toque no número do dia para marcar presença em quem está sem marcação.</p>
    ${alunosMes.length ? `<div class="rolar"><table><tr><th>Aluno</th>${dias.map(d => comAula(d) ? `<th><button data-todos="${d}">${d}</button></th>` : `<th class="folga">${d}</th>`).join('')}<th>P</th><th>F</th><th>J</th></tr>${linhas}</table></div>
    <p><b>Presença da turma: ${total ? (100 * presencas / total).toFixed(1).replace('.', ',') + '%' : 'sem marcações'}</b></p>
    <label>Anotações do mês<textarea id="notaMes" rows="4">${esc(freq.nota)}</textarea></label>` : '<p>Cadastre alunos na turma ativa em Configurações.</p>'}`;
  ajustar();
}
const gravarFreq = () => { const copia = structuredClone(freq); return salvar(() => storageAdapter.put('frequencias', copia)); };
function marcar(aluno, d, valor) {
  const linha = freq.marcas[aluno] ||= {};
  if (valor) linha[d] = valor; else delete linha[d];
  desenharGrade(); gravarFreq();
}

function abrirDia(d) {
  const e = eventos[dataDe(d)];
  $('#dia').innerHTML = `<form><h2>Dia ${dataDe(d).split('-').reverse().join('/')}</h2>
    <label>Tipo<select name="tipo">${TIPOS_DIA.map(t => `<option ${t === tipoDe(d) ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
    <label>Descrição<input name="texto" value="${esc(e?.texto)}" placeholder="Ex.: aniversário do município"></label>
    <div class="acoes"><button class="pri">Salvar</button><button type="button" data-x>Cancelar</button></div></form>`;
  $('#dia form').onsubmit = async ev => {
    ev.preventDefault();
    const f = new FormData(ev.target);
    if (await salvar(() => storageAdapter.put('calendario', { id: dataDe(d), tipo: f.get('tipo'), texto: f.get('texto').trim() }))) { $('#dia').close(); verCalendario(); }
  };
  $('#dia').showModal();
}

function abrirJustificativa(aluno, d) {
  const atualJ = freq.marcas[aluno]?.[d];
  let anexo = atualJ?.anexo;
  const link = () => anexo ? `<a href="${esc(anexo.dados)}" download="${esc(anexo.nome)}">Baixar anexo: ${esc(anexo.nome)}</a>` : 'Sem anexo';
  $('#dia').innerHTML = `<form><h2>Falta justificada, dia ${d}</h2>
    <label>Justificativa<textarea name="texto" rows="4" required>${esc(atualJ?.texto)}</textarea></label>
    <label>Comprovante (foto ou PDF de até 1 MB)<input type="file" id="anexo" accept="image/*,application/pdf"></label>
    <p id="verAnexo">${link()}</p>
    <div class="acoes"><button class="pri">Salvar</button><button type="button" data-x>Cancelar</button><button type="button" id="semMarca">Limpar célula</button></div></form>`;
  let lendo = Promise.resolve();
  $('#anexo').onchange = ev => lendo = (async () => {
    const f = ev.target.files[0];
    if (!f) return;
    if (f.type === 'application/pdf') {
      if (f.size > 1048576) { ev.target.value = ''; return alert('O PDF passa de 1 MB. Envie uma foto do documento.'); }
      const dados = await new Promise(ok => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(f); });
      anexo = { nome: f.name, dados };
    } else anexo = { nome: f.name.replace(/\.\w+$/, '') + '.jpg', dados: await reduzirFoto(f, 1400) };
    $('#verAnexo').innerHTML = link();
  })().catch(() => alert('Não foi possível ler o arquivo.'));
  $('#semMarca').onclick = () => { $('#dia').close(); marcar(aluno, d); };
  $('#dia form').onsubmit = async ev => {
    ev.preventDefault();
    const texto = new FormData(ev.target).get('texto').trim();
    await lendo;
    $('#dia').close();
    marcar(aluno, d, { s: 'J', texto, anexo });
  };
  $('#dia').showModal();
}

function iniciarFrequencia() {
  $('#dia').onclick = e => { if (e.target.closest('[data-x]')) $('#dia').close(); };
  $('#folha').onclick = e => {
    const b = e.target.closest('button');
    if (!b) return;
    const { dia, aluno, d, todos } = b.dataset;
    if (b.id === 'imprimir') print();
    if (dia) abrirDia(+dia);
    if (todos) {
      alunosMes.filter(a => a.status !== 'Transferido').forEach(a => (freq.marcas[a.id] ||= {})[todos] ||= { s: 'P' });
      desenharGrade(); gravarFreq();
    }
    if (aluno) {
      const s = freq.marcas[aluno]?.[d]?.s;
      if (!s) marcar(aluno, d, { s: 'P' });
      else if (s === 'P') marcar(aluno, d, { s: 'F' });
      else abrirJustificativa(aluno, d);
    }
  };
  $('#folha').onchange = e => {
    if (e.target.id === 'mes' && e.target.value) { mes = e.target.value; desenhar(); }
    if (e.target.id === 'notaMes') { freq.nota = e.target.value; gravarFreq(); }
  };
}
