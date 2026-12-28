const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));

// Páginas do livro: [título, etapa em que o módulo ficará pronto]
const PAGINAS = [['Capa'],['Hoje',6],['Calendário letivo',4],['Frequência mensal',4],['Plano de ensino',5],
  ['Planos de aula',3],['Registro de aula',5],['Consolidação de habilidades',5],
  ['Atividades e notas',5],['Alunos e estatísticas',6],['Relatórios e livro',6]];
let pagina = 0, papel = 'b5', ativo = {}, turmaId;

function desenhar() {
  const [titulo, etapa] = PAGINAS[pagina];
  const capa = `<h2>Identificação</h2>
    <p><b>Escola:</b> ${esc(ativo.escola) || '________________'}</p>
    <p><b>Professor(a):</b> ${esc(ativo.professor) || '________________'}</p>
    <p><b>Turma:</b> ${esc(ativo.turma) || '________________'}</p>
    <p><b>Ano letivo:</b> ${esc(ativo.ano) || '______'}</p>`;
  $('#folha').innerHTML = `<h1>${pagina ? titulo : 'Diário do Professor'}</h1>
    <div class="bloco">${pagina ? etapa === 3 ? '<p><a href="planos.html">Abrir planos de aula</a></p>' : '<p>Carregando…</p>' : capa}</div>`;
  $('#folha').className = pagina === 3 ? papel + ' deitada' : papel;
  $('#escola').textContent = ativo.escola ? `${ativo.escola}, ${ativo.turma}` : 'Nenhuma turma ativa';
  $('#pag').textContent = `Página ${pagina + 1}/${PAGINAS.length}`;
  $('#ant').disabled = !pagina;
  $('#prox').disabled = pagina === PAGINAS.length - 1;
  document.querySelectorAll('[data-papel]').forEach(b => b.classList.toggle('on', b.dataset.papel === papel));
  document.querySelectorAll('[data-pag]').forEach(b => b.classList.toggle('on', +b.dataset.pag === pagina));
  $('#pgsz').textContent = `@page{size:${papel === 'a4' ? 'A4' : 'B5'}${pagina === 3 ? ' landscape' : ''};margin:8mm}`;
  ajustar();
  if (pagina === 2) verCalendario();
  if (pagina === 3) verFrequencia();
  if (MODULOS[pagina]) verModulo();
  if ([1, 9, 10].includes(pagina)) verRelatorio();
}
// Reduz a folha para caber em telas estreitas
function ajustar() {
  const f = $('#folha');
  f.style.zoom = 1;
  f.style.zoom = Math.min(1, (innerWidth - 24) / f.offsetWidth);
}
function gaveta(id) {
  document.querySelectorAll('aside').forEach(a => a.classList.toggle('aberta', a.id === id));
  $('#veu').hidden = !id;
}
// Grava mostrando o indicador de salvamento
async function salvar(acao) {
  $('#status').textContent = 'Salvando…';
  try { await acao(); $('#status').textContent = '✓ Salvo'; return true; }
  catch (e) { console.error(e); $('#status').textContent = 'Erro ao salvar'; alert('Não foi possível salvar. Verifique o espaço livre no aparelho.'); return false; }
}
async function carregar() {
  const cfg = await storageAdapter.get('config', 'geral');
  papel = cfg?.papel || 'b5';
  turmaId = cfg?.turmaId;
  await atualizarAtivo();
  desenhar();
}
const gravarConfig = () => salvar(() => storageAdapter.put('config', { id: 'geral', papel, turmaId }));

function exportar(dados) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(dados)], { type: 'application/json' }));
  a.download = `diario-backup-${new Date().toLocaleDateString('sv')}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
async function importar(arquivo) {
  let x;
  try { x = JSON.parse(await arquivo.text()); } catch { return alert('O arquivo não é um .json válido.'); }
  if (x?.app === 'diario-professor' && x.dados && storageAdapter.LOJAS.every(n => !x.dados[n] || (Array.isArray(x.dados[n]) && x.dados[n].every(i => i?.id)))) {
    if (!confirm('Substituir todos os dados atuais pelos do backup?')) return;
    if (await salvar(() => storageAdapter.importAll(x))) { await carregar(); alert('Backup importado.'); }
  } else if (x?.plans) {
    // Planos do gerador antigo: são somados aos dados atuais, sem apagar nada
    const planos = Object.entries(x.plans);
    const ok = await salvar(async () => {
      for (const [id, p] of planos) await storageAdapter.put('planosAula', { ...p, id: p.id || id });
      if (x.cfg) await storageAdapter.put('bancos', { id: 'gerador-antigo', ...x.cfg });
    });
    if (ok) alert(`${planos.length} plano(s) guardado(s). Abra o módulo Planos de aula para vê-los.`);
  } else alert('Este arquivo não é um backup do Diário nem uma exportação do gerador de planos.');
}

iniciarCadastros();
iniciarFrequencia();
iniciarModulos();
iniciarRelatorios();
document.addEventListener('click', e => { const b = e.target.closest('[data-cad]'); if (b) abrirCadastro(b.dataset.cad); });
document.head.insertAdjacentHTML('beforeend', '<style id="pgsz"></style>');
$('#menu').innerHTML = PAGINAS.map(([t], i) => `<button data-pag="${i}">${t}</button>`).join('');
$('#bEsq').onclick = () => gaveta('esq');
$('#bDir').onclick = () => gaveta('dir');
$('#veu').onclick = () => gaveta();
document.addEventListener('keydown', e => e.key === 'Escape' && gaveta());
document.addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b) return;
  if ('fechar' in b.dataset) gaveta();
  if (b.dataset.pag && PAGINAS[b.dataset.pag][1] === 3) location.href = 'planos.html';
  else if (b.dataset.pag) { pagina = +b.dataset.pag; gaveta(); desenhar(); }
  if (b.dataset.papel) { papel = b.dataset.papel; desenhar(); gravarConfig(); }
});
$('#ant').onclick = () => { pagina--; desenhar(); };
$('#prox').onclick = () => { pagina++; desenhar(); };
$('#bExp').onclick = async () => exportar(await storageAdapter.exportAll());
$('#bImp').onclick = () => $('#arq').click();
$('#arq').onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (f) await importar(f); };
$('#bEx').onclick = async () => {
  const dados = await storageAdapter.exportAll();
  if (['escolas','professores','turmas','disciplinas','alunos'].some(n => dados.dados[n].length)) return alert('O exemplo só é carregado com os cadastros vazios.');
  turmaId = 'ex-t';
  await salvar(async () => {
    await storageAdapter.put('escolas', { id: 'ex-e', nome: 'Escola Exemplo', municipio: 'Itapipoca' });
    await storageAdapter.put('professores', { id: 'ex-p', nome: 'Professora Exemplo' });
    await storageAdapter.put('turmas', { id: 'ex-t', escolaId: 'ex-e', professorId: 'ex-p', serie: '5º ano', turma: 'A', ano: '2027' });
    await storageAdapter.put('disciplinas', { id: 'ex-d', nome: 'Matemática', turmaIds: ['ex-t'] });
    for (const [i, nome] of ['Aluno Exemplo Um','Aluna Exemplo Dois'].entries())
      await storageAdapter.put('alunos', { id: 'ex-a' + i, turmaId: 'ex-t', nome, chamada: String(i + 1), status: 'Ativo', pcd: 'Não' });
  });
  await atualizarAtivo(); await gravarConfig(); desenhar(); gaveta();
};
$('#bZerar').onclick = async () => {
  if (!confirm('Apagar TODOS os dados deste aparelho? Exporte um backup antes.')) return;
  if (await salvar(() => storageAdapter.clearAll())) await carregar();
};

// Instalação e funcionamento sem internet
let convite;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); convite = e; $('#bInst').hidden = false; });
$('#bInst').onclick = async () => { await convite.prompt(); $('#bInst').hidden = true; };
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(console.error);
navigator.storage?.persist?.(); // pede ao navegador para não descartar os dados
addEventListener('resize', ajustar);
carregar().catch(e => { console.error(e); desenhar(); $('#status').textContent = 'Armazenamento indisponível'; });
