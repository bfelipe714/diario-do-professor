// storageAdapter: única porta de acesso aos dados.
// Para sincronizar na nuvem no futuro, basta criar outro objeto com os mesmos métodos.
const storageAdapter = (() => {
  const LOJAS = ['config','escolas','professores','turmas','disciplinas','alunos','bancos',
    'calendario','frequencias','planosEnsino','planosAula','registros','consolidacoes','atividades','relatorios'];
  let db;
  const abrir = () => db ||= new Promise((ok, erro) => {
    const r = indexedDB.open('diario-professor', 1);
    r.onupgradeneeded = () => LOJAS.forEach(n => r.result.createObjectStore(n, { keyPath: 'id' }));
    r.onsuccess = () => ok(r.result);
    r.onerror = () => erro(r.error);
  });
  // Executa operações em uma transação e só conclui depois de gravar tudo
  async function tx(lojas, modo, fn) {
    const base = await abrir();
    return new Promise((ok, erro) => {
      const t = base.transaction(lojas, modo);
      const pedido = fn(t);
      t.oncomplete = () => ok(pedido && pedido.result);
      t.onerror = t.onabort = () => erro(t.error);
    });
  }
  return {
    LOJAS,
    get: (loja, id) => tx(loja, 'readonly', t => t.objectStore(loja).get(id)),
    getAll: loja => tx(loja, 'readonly', t => t.objectStore(loja).getAll()),
    put: (loja, item) => tx(loja, 'readwrite', t => t.objectStore(loja).put(item)),
    delete: (loja, id) => tx(loja, 'readwrite', t => t.objectStore(loja).delete(id)),
    clearAll: () => tx(LOJAS, 'readwrite', t => { LOJAS.forEach(n => t.objectStore(n).clear()); }),
    async exportAll() {
      const dados = {};
      for (const n of LOJAS) dados[n] = await this.getAll(n);
      return { app: 'diario-professor', versao: 1, exportadoEm: new Date().toISOString(), dados };
    },
    // Substitui tudo de uma vez: se algo falhar, os dados atuais são mantidos
    importAll: backup => tx(LOJAS, 'readwrite', t => {
      LOJAS.forEach(n => {
        const loja = t.objectStore(n);
        loja.clear();
        (backup.dados[n] || []).forEach(item => loja.put(item));
      });
    })
  };
})();
