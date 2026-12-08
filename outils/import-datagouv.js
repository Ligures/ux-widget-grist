// Script du widget import-datagouv.html (fichier séparé : la CSP de la page refuse tout script en ligne).
// Numéro de build : date de la livraison et numéro d'ordre dans la journée (AAAA-MM-JJ-N).
// À changer à chaque modification de ce fichier ou de import-datagouv.html ; affiché en bas du widget.
const BUILD = '2026-12-08-2';
document.getElementById('buildTag').textContent = `build ${BUILD} (intégré aux outils de UX widget grist)`;
const TABULAR_API = 'https://tabular-api.data.gouv.fr/api';
const MAX_FILTERS = 3;
const OPERATORS = [
  {v: 'exact', label: 'égal à'},
  {v: 'contains', label: 'contient'},
  {v: 'notcontains', label: 'ne contient pas'},
  {v: 'in', label: 'dans la liste (séparée par ,)'},
  {v: 'differs', label: 'différent de'},
  {v: 'isnotnull', label: 'est renseigné'},
];

let state = {
  resourceUrl: '',
  rid: null,
  headers: [],          // en-têtes de la ressource, via /profile/
  filters: [],           // [{col, op, val}]
  selectedCols: [],       // ordre = ordre d'affichage dans la section 4
  targetTable: '',         // tableId Grist choisi
  targetColumns: [],        // parallèle à selectedCols : colId réel ou ''
  tableColumns: [],          // schéma de la table cible : [{colId, label, type}]
  keyFlags: [],               // parallèle à selectedCols : true si la colonne fait partie de la clé d'upsert
  upsertEnabled: false,
  statusColumn: '',            // colId de la colonne "obsolète" (Bool ou Texte/Choix)
  refMatchColumns: [],          // parallèle à selectedCols : colId (dans la table référencée) utilisé pour retrouver la ligne, quand la cible est Ref/RefList
  refSchemaCache: {},            // cache du schéma des tables référencées : {tableId: [{colId,label,type}]}
  configTable: '',                // tableId Grist où sont stockées les configurations nommées
  configName: '',                  // nom de la configuration actuellement chargée/sélectionnée
};

const els = {
  resourceUrl: document.getElementById('resourceUrl'),
  btnLoadCols: document.getElementById('btnLoadCols'),
  secFilters: document.getElementById('secFilters'),
  filtersList: document.getElementById('filtersList'),
  btnAddFilter: document.getElementById('btnAddFilter'),
  secColumns: document.getElementById('secColumns'),
  colsList: document.getElementById('colsList'),
  counter: document.getElementById('counter'),
  secTarget: document.getElementById('secTarget'),
  targetTable: document.getElementById('targetTable'),
  mapList: document.getElementById('mapList'),
  secUpsert: document.getElementById('secUpsert'),
  upsertEnabled: document.getElementById('upsertEnabled'),
  statusColumn: document.getElementById('statusColumn'),
  secImport: document.getElementById('secImport'),
  btnImport: document.getElementById('btnImport'),
  status: document.getElementById('status'),
  configTable: document.getElementById('configTable'),
  configTableHint: document.getElementById('configTableHint'),
  configRow: document.getElementById('configRow'),
  configNameSelect: document.getElementById('configNameSelect'),
  configNameInput: document.getElementById('configNameInput'),
  configButtons: document.getElementById('configButtons'),
  btnSaveConfig: document.getElementById('btnSaveConfig'),
  btnLoadConfig: document.getElementById('btnLoadConfig'),
  btnDeleteConfig: document.getElementById('btnDeleteConfig'),
  configStoreStatus: document.getElementById('configStoreStatus'),
};

// --- Extraction du resource id depuis une URL data.gouv.fr, tabular-api, ou un rid brut ---
function extractRid(input) {
  const s = (input || '').trim();
  const uuidRe = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;
  const m = s.match(uuidRe);
  return m ? m[0] : null;
}

function setStatus(msg, cls) {
  els.status.textContent = msg;
  if (!msg) { els.status.className = ''; return; }
  const modifier = cls === 'error' ? 'fr-alert--error' : cls === 'ok' ? 'fr-alert--success' : 'fr-alert--info';
  els.status.className = `fr-alert ${modifier} fr-alert--sm`;
}

// --- Configuration : persistance via grist.setOption ---
function configSnapshot() {
  return {
    resourceUrl: state.resourceUrl,
    filters: state.filters,
    selectedCols: state.selectedCols,
    targetTable: state.targetTable,
    targetColumns: state.targetColumns,
    keyFlags: state.keyFlags,
    upsertEnabled: state.upsertEnabled,
    statusColumn: state.statusColumn,
    refMatchColumns: state.refMatchColumns,
  };
}

function saveConfig() {
  try {
    grist.setOption('config', JSON.stringify(configSnapshot()));
    grist.setOption('configTable', state.configTable);
    grist.setOption('configName', state.configName);
  } catch (e) { /* pas bloquant */ }
}

// Applique un objet de configuration (venant de grist.setOption OU d'une
// configuration chargée depuis la table de stockage) et relance le chargement
// complet (colonnes source, tables, mapping) à partir de cet état.
async function applyConfigObject(cfg) {
  state.resourceUrl = cfg.resourceUrl || '';
  state.filters = cfg.filters || [];
  state.selectedCols = cfg.selectedCols || [];
  state.targetTable = cfg.targetTable || '';
  state.targetColumns = cfg.targetColumns || [];
  state.keyFlags = cfg.keyFlags || [];
  state.refMatchColumns = cfg.refMatchColumns || [];
  // Upsert activé par défaut : seul un "false" explicitement enregistré
  // (décoché volontairement par l'utilisateur) désactive le mode.
  state.upsertEnabled = (cfg.upsertEnabled === undefined) ? true : !!cfg.upsertEnabled;
  state.statusColumn = cfg.statusColumn || '';
  els.resourceUrl.value = state.resourceUrl;
  els.upsertEnabled.checked = state.upsertEnabled;
  if (state.resourceUrl) {
    await loadColumns();
  }
}

let configApplied = false;

async function loadConfig() {
  return new Promise((resolve) => {
    grist.onOptions(async (options) => {
      // Grist redéclenche onOptions à chaque sauvegarde d'option (y compris
      // les nôtres). On n'applique la configuration persistée qu'une seule
      // fois, au premier chargement, pour ne jamais écraser une saisie en cours.
      if (configApplied) { resolve(); return; }
      configApplied = true;
      state.configTable = (options && options.configTable) || '';
      state.configName = (options && options.configName) || '';
      if (options && options.config) {
        try {
          const cfg = JSON.parse(options.config);
          state.resourceUrl = cfg.resourceUrl || '';
          state.filters = cfg.filters || [];
          state.selectedCols = cfg.selectedCols || [];
          state.targetTable = cfg.targetTable || '';
          state.targetColumns = cfg.targetColumns || [];
          state.keyFlags = cfg.keyFlags || [];
          state.refMatchColumns = cfg.refMatchColumns || [];
          state.upsertEnabled = (cfg.upsertEnabled === undefined) ? true : !!cfg.upsertEnabled;
          state.statusColumn = cfg.statusColumn || '';
          els.resourceUrl.value = state.resourceUrl;
        } catch (e) { /* config corrompue, on ignore */ }
      } else {
        // Premier lancement, aucune config enregistrée : upsert activé par défaut.
        state.upsertEnabled = true;
      }
      els.upsertEnabled.checked = state.upsertEnabled;
      await initConfigStore();
      resolve();
    });
  });
}

// --- Configurations nommées, enregistrées dans une table Grist choisie par l'utilisateur ---
const CONFIG_COLS = {name: 'Nom', config: 'Config', updated: 'MiseAJour'};

async function initConfigStore() {
  try {
    const tables = (await grist.docApi.listTables())
      .slice()
      .sort((a, b) => a.localeCompare(b, 'fr', {sensitivity: 'base'}));
    const placeholder = '<option value="">— aucune —</option>';
    els.configTable.innerHTML = placeholder + tables.map(t => `<option value="${t}">${t}</option>`).join('');
    if (state.configTable && tables.includes(state.configTable)) {
      els.configTable.value = state.configTable;
      await onConfigTableChange(/*keepSelection*/ true);
    } else {
      state.configTable = '';
      els.configTable.value = '';
    }
  } catch (e) {
    console.warn('[import-datagouv] impossible de lister les tables pour le magasin de configurations :', e.message);
  }
}

els.configTable.onchange = () => {
  state.configTable = els.configTable.value;
  state.configName = '';
  saveConfig();
  onConfigTableChange(false);
};

async function onConfigTableChange(keepSelection) {
  if (!state.configTable) {
    els.configTableHint.textContent = '';
    els.configRow.style.display = 'none';
    els.configButtons.style.display = 'none';
    return;
  }
  let cols;
  try {
    cols = await loadTableSchema(state.configTable);
  } catch (e) {
    els.configTableHint.innerHTML = `<span style="color:var(--text-default-error,#ce0500)">Impossible de lire "${state.configTable}" : ${e.message}</span>`;
    els.configRow.style.display = 'none';
    els.configButtons.style.display = 'none';
    return;
  }
  const colIds = cols.map(c => c.colId);
  const missing = Object.values(CONFIG_COLS).filter(c => !colIds.includes(c));
  if (missing.length) {
    els.configTableHint.innerHTML =
      `Colonne(s) manquante(s) dans "${state.configTable}" pour stocker des configurations : ${missing.join(', ')}. ` +
      `<button class="fr-btn fr-btn--tertiary-no-outline fr-btn--sm" id="btnAddConfigCols" type="button">Ajouter ces colonnes</button>`;
    document.getElementById('btnAddConfigCols').onclick = async () => {
      try {
        const actions = missing.map(c => ['AddColumn', state.configTable, c, {type: c === CONFIG_COLS.updated ? 'DateTime' : 'Text'}]);
        await grist.docApi.applyUserActions(actions);
        setConfigStoreStatus(`Colonne(s) ajoutée(s) dans "${state.configTable}".`, 'ok');
        await onConfigTableChange(true);
      } catch (e) {
        setConfigStoreStatus(`Échec de l'ajout des colonnes : ${e.message}`, 'error');
      }
    };
    els.configRow.style.display = 'none';
    els.configButtons.style.display = 'none';
    return;
  }
  els.configTableHint.textContent = '';
  els.configRow.style.display = '';
  els.configButtons.style.display = '';
  await refreshConfigNames(keepSelection);
}

async function refreshConfigNames(keepSelection) {
  const data = await grist.docApi.fetchTable(state.configTable);
  const names = (data[CONFIG_COLS.name] || []).filter(Boolean);
  els.configNameSelect.innerHTML = '<option value="">— nouvelle configuration —</option>'
    + names.map(n => `<option value="${n}">${n}</option>`).join('');
  if (keepSelection && state.configName && names.includes(state.configName)) {
    els.configNameSelect.value = state.configName;
    els.configNameInput.value = state.configName;
  }
}

els.configNameSelect.onchange = () => {
  state.configName = els.configNameSelect.value;
  els.configNameInput.value = state.configName;
  saveConfig();
};

function setConfigStoreStatus(msg, cls) {
  els.configStoreStatus.textContent = msg;
  if (!msg) { els.configStoreStatus.className = ''; return; }
  const modifier = cls === 'error' ? 'fr-alert--error' : cls === 'ok' ? 'fr-alert--success' : 'fr-alert--info';
  els.configStoreStatus.className = `fr-alert ${modifier} fr-alert--sm`;
}

els.btnSaveConfig.onclick = async () => {
  const name = (els.configNameInput.value || els.configNameSelect.value || '').trim();
  if (!state.configTable) { setConfigStoreStatus('Choisissez d\'abord une table de stockage.', 'error'); return; }
  if (!name) { setConfigStoreStatus('Donnez un nom à cette configuration avant de l\'enregistrer.', 'error'); return; }
  try {
    const data = await grist.docApi.fetchTable(state.configTable);
    const names = data[CONFIG_COLS.name] || [];
    const idx = names.indexOf(name);
    const json = JSON.stringify(configSnapshot());
    const fields = {[CONFIG_COLS.config]: json, [CONFIG_COLS.updated]: Math.floor(Date.now() / 1000)};
    if (idx !== -1) {
      await grist.docApi.applyUserActions([['UpdateRecord', state.configTable, data.id[idx], fields]]);
    } else {
      await grist.docApi.applyUserActions([
        ['AddRecord', state.configTable, null, {[CONFIG_COLS.name]: name, ...fields}]
      ]);
    }
    state.configName = name;
    saveConfig();
    await refreshConfigNames(true);
    setConfigStoreStatus(`Configuration "${name}" enregistrée dans "${state.configTable}".`, 'ok');
  } catch (e) {
    setConfigStoreStatus(`Échec de l'enregistrement : ${e.message}`, 'error');
  }
};

els.btnLoadConfig.onclick = async () => {
  const name = els.configNameSelect.value;
  if (!name) { setConfigStoreStatus('Choisissez une configuration enregistrée dans la liste.', 'error'); return; }
  try {
    const data = await grist.docApi.fetchTable(state.configTable);
    const names = data[CONFIG_COLS.name] || [];
    const idx = names.indexOf(name);
    if (idx === -1) { setConfigStoreStatus(`Configuration "${name}" introuvable.`, 'error'); return; }
    const json = data[CONFIG_COLS.config][idx];
    const cfg = JSON.parse(json || '{}');
    state.configName = name;
    saveConfig();
    setConfigStoreStatus(`Chargement de "${name}"...`);
    await applyConfigObject(cfg);
    setConfigStoreStatus(`Configuration "${name}" chargée.`, 'ok');
  } catch (e) {
    setConfigStoreStatus(`Échec du chargement : ${e.message}`, 'error');
  }
};

els.btnDeleteConfig.onclick = async () => {
  const name = els.configNameSelect.value;
  if (!name) { setConfigStoreStatus('Choisissez une configuration enregistrée dans la liste.', 'error'); return; }
  try {
    const data = await grist.docApi.fetchTable(state.configTable);
    const names = data[CONFIG_COLS.name] || [];
    const idx = names.indexOf(name);
    if (idx === -1) { setConfigStoreStatus(`Configuration "${name}" introuvable.`, 'error'); return; }
    await grist.docApi.applyUserActions([['RemoveRecord', state.configTable, data.id[idx]]]);
    if (state.configName === name) { state.configName = ''; saveConfig(); }
    els.configNameInput.value = '';
    await refreshConfigNames(false);
    setConfigStoreStatus(`Configuration "${name}" supprimée.`, 'ok');
  } catch (e) {
    setConfigStoreStatus(`Échec de la suppression : ${e.message}`, 'error');
  }
};

// --- Étape 1 : charger le profil (en-têtes) de la ressource ---
async function loadColumns() {
  const rid = extractRid(els.resourceUrl.value);
  if (!rid) {
    setStatus('Impossible de trouver un identifiant de ressource (rid) dans ce texte.', 'error');
    return;
  }
  state.rid = rid;
  state.resourceUrl = els.resourceUrl.value;
  setStatus('Chargement des colonnes...');
  try {
    const res = await fetch(`${TABULAR_API}/resources/${rid}/profile/`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const headers = data?.profile?.header;
    if (!headers || !headers.length) throw new Error('Aucune colonne trouvée dans la réponse.');
    state.headers = headers;
    renderFilters();
    renderColumns();
    els.secFilters.style.display = '';
    els.secColumns.style.display = '';
    els.secTarget.style.display = '';
    els.secUpsert.style.display = '';
    els.secImport.style.display = '';
    setStatus(`${headers.length} colonne(s) trouvée(s).`, 'ok');
    saveConfig();
    await loadTables();
  } catch (e) {
    setStatus(
      `Échec du chargement : ${e.message}\n` +
      `Si l'erreur vient du navigateur (CORS / réseau bloqué), il faudra passer par un proxy ` +
      `côté serveur (même principe que la route /whoami déjà mise en place pour l'IP).`,
      'error'
    );
  }
}

// --- Étape 2 : filtres ---
function renderFilters() {
  els.filtersList.innerHTML = '';
  state.filters.forEach((f, i) => els.filtersList.appendChild(filterRow(f, i)));
  els.btnAddFilter.disabled = state.filters.length >= MAX_FILTERS;
}

function filterRow(f, index) {
  const row = document.createElement('div');
  row.className = 'row';

  const colGroup = document.createElement('div');
  colGroup.className = 'fr-select-group';
  const colSel = document.createElement('select');
  colSel.className = 'fr-select';
  colSel.innerHTML = state.headers.map(h =>
    `<option value="${h}" ${h === f.col ? 'selected' : ''}>${h}</option>`).join('');
  colSel.onchange = () => { f.col = colSel.value; saveConfig(); };
  if (!f.col) f.col = state.headers[0];
  colGroup.appendChild(colSel);

  const opGroup = document.createElement('div');
  opGroup.className = 'fr-select-group op';
  const opSel = document.createElement('select');
  opSel.className = 'fr-select';
  opSel.innerHTML = OPERATORS.map(o =>
    `<option value="${o.v}" ${o.v === f.op ? 'selected' : ''}>${o.label}</option>`).join('');
  opSel.onchange = () => { f.op = opSel.value; saveConfig(); };
  if (!f.op) f.op = 'in';
  opGroup.appendChild(opSel);

  const valGroup = document.createElement('div');
  valGroup.className = 'fr-input-group';
  const valInput = document.createElement('input');
  valInput.className = 'fr-input';
  valInput.type = 'text';
  valInput.value = f.val || '';
  valInput.placeholder = 'valeur';
  valInput.oninput = () => { f.val = valInput.value; saveConfig(); };
  valGroup.appendChild(valInput);

  const rm = document.createElement('button');
  rm.type = 'button';
  rm.className = 'fr-btn fr-btn--tertiary-no-outline fr-btn--sm rm';
  rm.textContent = '✕';
  rm.title = 'Supprimer ce filtre';
  rm.onclick = () => { state.filters.splice(index, 1); renderFilters(); saveConfig(); };

  row.append(colGroup, opGroup, valGroup, rm);
  return row;
}

els.btnAddFilter.onclick = () => {
  if (state.filters.length >= MAX_FILTERS) return;
  state.filters.push({col: state.headers[0], op: 'in', val: ''});
  renderFilters();
  saveConfig();
};

// --- Étape 3 : sélection des colonnes à importer (sans limite) ---
function renderColumns() {
  els.colsList.innerHTML = '';
  state.headers.forEach(h => {
    const id = 'col_' + h.replace(/[^a-zA-Z0-9]/g, '_');
    const group = document.createElement('div');
    group.className = 'fr-checkbox-group';
    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.id = id;
    cb.checked = state.selectedCols.includes(h);
    cb.onchange = () => {
      if (cb.checked) {
        state.selectedCols.push(h);
      } else {
        const i = state.selectedCols.indexOf(h);
        if (i !== -1) {
          state.selectedCols.splice(i, 1);
          state.targetColumns.splice(i, 1);
          state.keyFlags.splice(i, 1);
        }
      }
      updateCounter();
      renderTargetMapping();
      saveConfig();
    };
    const label = document.createElement('label');
    label.className = 'fr-label';
    label.setAttribute('for', id);
    label.textContent = h;
    group.append(cb, label);
    els.colsList.appendChild(group);
  });
  updateCounter();
}

function updateCounter() {
  els.counter.textContent = `${state.selectedCols.length} sélectionnée(s)`;
}

// --- Étape 4 : table et colonnes cibles Grist (via docApi, sans passer par le mapping Grist) ---
function normalize(s) {
  return (s || '').toString().toLowerCase()
    .normalize('NFD').replace(/[̀-ͯ]/g, '') // enlève les accents
    .replace(/[^a-z0-9]+/g, ' ').trim();
}

async function loadTables() {
  try {
    const tables = (await grist.docApi.listTables())
      .slice()
      .sort((a, b) => a.localeCompare(b, 'fr', {sensitivity: 'base'}));
    console.log('[import-datagouv] tables du document (triées) :', tables);
    const placeholder = '<option value="">— choisir une table —</option>';
    els.targetTable.innerHTML = placeholder + tables.map(t =>
      `<option value="${t}">${t}</option>`).join('');

    if (state.targetTable && tables.includes(state.targetTable)) {
      // La table précédemment configurée existe toujours : on la garde telle quelle.
      els.targetTable.value = state.targetTable;
    } else if (state.targetTable) {
      // La table précédemment configurée a été renommée ou supprimée : on ne
      // devine RIEN à sa place (pas de nom en dur, pas d'heuristique) — on
      // demande explicitement à l'utilisateur de choisir la nouvelle table.
      setStatus(
        `La table précédemment configurée ("${state.targetTable}") n'existe plus parmi les tables du document ` +
        `(renommée ou supprimée ?). Sélectionnez la table cible dans la liste ci-dessous.`,
        'error'
      );
      state.targetTable = '';
      els.targetTable.value = '';
    } else {
      els.targetTable.value = '';
    }
    await onTargetTableChange();
  } catch (e) {
    setStatus(`Impossible de lister les tables du document : ${e.message}`, 'error');
  }
}

els.targetTable.onchange = () => { state.targetTable = els.targetTable.value; onTargetTableChange(); };

async function onTargetTableChange() {
  if (!state.targetTable) {
    state.tableColumns = [];
    renderTargetMapping();
    renderStatusColumnSelect();
    return;
  }
  try {
    state.tableColumns = await loadTableSchema(state.targetTable);
    console.log(`[import-datagouv] colonnes de "${state.targetTable}" :`, state.tableColumns.map(c => c.colId));
    renderTargetMapping();
    renderStatusColumnSelect();
    saveConfig();
  } catch (e) {
    setStatus(`Impossible de lire les colonnes de "${state.targetTable}" : ${e.message}`, 'error');
  }
}

function columnLabel(c) {
  return `${c.label} (${c.type})`;
}

// Détecte une colonne cible de type Référence / Référence multiple et renvoie
// la table pointée, ex. parseRefType('Ref:DATA_Communes') -> {isList:false, table:'DATA_Communes'}
function parseRefType(type) {
  const m = /^(Ref|RefList):(.+)$/.exec(type || '');
  return m ? {isList: m[1] === 'RefList', table: m[2]} : null;
}

function renderStatusColumnSelect() {
  const options = ['<option value="">— aucune —</option>']
    .concat(state.tableColumns.map(c => `<option value="${c.colId}">${columnLabel(c)}</option>`))
    .join('');
  els.statusColumn.innerHTML = options;
  if (state.statusColumn && state.tableColumns.some(c => c.colId === state.statusColumn)) {
    els.statusColumn.value = state.statusColumn;
  } else {
    const guess = state.tableColumns.find(c => /obsolete|obsol[eè]te|actif|statut/i.test(c.colId) || /obsolete|obsol[eè]te|actif|statut/i.test(c.label));
    if (guess) { state.statusColumn = guess.colId; els.statusColumn.value = guess.colId; }
  }
}
els.statusColumn.onchange = () => { state.statusColumn = els.statusColumn.value; saveConfig(); };
els.upsertEnabled.onchange = () => { state.upsertEnabled = els.upsertEnabled.checked; saveConfig(); };

async function loadTableSchema(tableId) {
  // Méthode principale : lire les métadonnées (_grist_Tables / _grist_Tables_column)
  // pour obtenir le type réel de chaque colonne (utile pour la conversion des dates).
  try {
    const tablesMeta = await grist.docApi.fetchTable('_grist_Tables');
    const idx = tablesMeta.tableId.indexOf(tableId);
    if (idx === -1) throw new Error(`table "${tableId}" introuvable dans les métadonnées`);
    const tableRowId = tablesMeta.id[idx];
    const colsMeta = await grist.docApi.fetchTable('_grist_Tables_column');
    const cols = [];
    for (let i = 0; i < colsMeta.id.length; i++) {
      if (colsMeta.parentId[i] !== tableRowId) continue;
      if (colsMeta.isFormula && colsMeta.isFormula[i]) continue; // colonnes formule : pas des cibles d'écriture valides
      const colId = colsMeta.colId[i];
      if (colId === 'manualSort') continue;
      cols.push({
        colId,
        label: (colsMeta.label && colsMeta.label[i]) || colId,
        type: (colsMeta.type && colsMeta.type[i]) || 'Any',
      });
    }
    console.log('[import-datagouv] schéma via métadonnées :', cols);
    if (cols.length) return cols;
    throw new Error('aucune colonne trouvée via les métadonnées');
  } catch (e) {
    console.warn('[import-datagouv] lecture des métadonnées impossible, repli sur fetchTable direct :', e.message);
  }

  // Repli : fetchTable(tableId) renvoie un objet dont les clés SONT les colId
  // réels de la table (même si elle est vide), sans nécessiter d'accès aux
  // tables internes _grist_*. On perd le type précis (tout en 'Any').
  const data = await grist.docApi.fetchTable(tableId);
  const cols = Object.keys(data)
    .filter(k => k !== 'id' && k !== 'manualSort')
    .map(colId => ({colId, label: colId, type: 'Any'}));
  console.log('[import-datagouv] schéma via fetchTable direct :', cols);
  if (!cols.length) throw new Error(`la table "${tableId}" ne renvoie aucune colonne`);
  return cols;
}

async function renderTargetMapping() {
  els.mapList.innerHTML = '';
  if (!state.tableColumns.length) {
    els.mapList.innerHTML = '<div class="hint" style="color:var(--text-default-error,#ce0500)">Aucune colonne trouvée pour cette table.</div>';
    return;
  }
  if (!state.selectedCols.length) {
    els.mapList.innerHTML = '<div class="hint">Cochez des colonnes à l\'étape 3 pour faire apparaître le mapping ici.</div>';
    return;
  }
  const options = ['<option value="">— ne pas importer —</option>']
    .concat(state.tableColumns.map(c => `<option value="${c.colId}">${columnLabel(c)}</option>`))
    .join('');

  // Devine les correspondances par défaut avant de savoir quelles tables référencées charger
  state.selectedCols.forEach((srcCol, idx) => {
    if (state.targetColumns[idx] === undefined) {
      const nSrc = normalize(srcCol);
      const guess = state.tableColumns.find(c => normalize(c.label) === nSrc || normalize(c.colId) === nSrc)
        || state.tableColumns.find(c => normalize(c.label).includes(nSrc) || nSrc.includes(normalize(c.label)));
      state.targetColumns[idx] = guess ? guess.colId : '';
    }
  });

  // Précharge le schéma des tables référencées par les colonnes Ref/RefList sélectionnées
  const neededRefTables = new Set();
  state.selectedCols.forEach((_, idx) => {
    const col = state.tableColumns.find(c => c.colId === state.targetColumns[idx]);
    const ref = col && parseRefType(col.type);
    if (ref) neededRefTables.add(ref.table);
  });
  for (const t of neededRefTables) {
    if (!state.refSchemaCache[t]) {
      try { state.refSchemaCache[t] = await loadTableSchema(t); }
      catch (e) { state.refSchemaCache[t] = []; }
    }
  }

  state.selectedCols.forEach((srcCol, idx) => {
    const row = document.createElement('div');
    row.className = 'map-row';
    const src = document.createElement('div');
    src.className = 'src';
    src.textContent = srcCol;

    const selGroup = document.createElement('div');
    selGroup.className = 'fr-select-group';
    const sel = document.createElement('select');
    sel.className = 'fr-select';
    sel.innerHTML = options;
    sel.value = state.targetColumns[idx] || '';
    sel.onchange = () => {
      state.targetColumns[idx] = sel.value;
      state.refMatchColumns[idx] = undefined; // la cible a changé : on redevine la correspondance
      renderTargetMapping();
    };
    selGroup.appendChild(sel);

    const keyId = 'key_' + idx;
    const keyGroup = document.createElement('div');
    keyGroup.className = 'fr-checkbox-group';
    const keyCb = document.createElement('input');
    keyCb.type = 'checkbox';
    keyCb.id = keyId;
    keyCb.checked = !!state.keyFlags[idx];
    keyCb.title = 'Fait partie de la clé d\'upsert';
    keyCb.onchange = () => { state.keyFlags[idx] = keyCb.checked; saveConfig(); };
    const keyLabel = document.createElement('label');
    keyLabel.className = 'fr-label';
    keyLabel.setAttribute('for', keyId);
    keyLabel.textContent = 'clé';
    keyGroup.append(keyCb, keyLabel);

    row.append(src, selGroup, keyGroup);

    // Colonne cible de type Référence / Référence multiple : ajoute un sélecteur
    // pour choisir la colonne de la table liée servant à retrouver la ligne
    // correspondante (résolution automatique en vraie référence Grist).
    const targetCol = state.tableColumns.find(c => c.colId === state.targetColumns[idx]);
    const ref = targetCol && parseRefType(targetCol.type);
    if (ref) {
      const refCols = state.refSchemaCache[ref.table] || [];
      if (state.refMatchColumns[idx] === undefined) {
        const nSrc = normalize(srcCol);
        const guess = refCols.find(c => normalize(c.label) === nSrc || normalize(c.colId) === nSrc)
          || refCols.find(c => /code/i.test(c.colId) || /code/i.test(c.label));
        state.refMatchColumns[idx] = guess ? guess.colId : '';
      }
      const matchGroup = document.createElement('div');
      matchGroup.className = 'fr-select-group ref-match';
      const matchSel = document.createElement('select');
      matchSel.className = 'fr-select';
      matchSel.title = `Colonne de "${ref.table}" utilisée pour retrouver la ligne correspondante`;
      matchSel.innerHTML = ['<option value="">— correspond à l\'id de ligne —</option>']
        .concat(refCols.map(c => `<option value="${c.colId}">${columnLabel(c)}</option>`))
        .join('');
      matchSel.value = state.refMatchColumns[idx] || '';
      matchSel.onchange = () => { state.refMatchColumns[idx] = matchSel.value; saveConfig(); };
      matchGroup.appendChild(matchSel);
      const matchHint = document.createElement('div');
      matchHint.className = 'hint';
      matchHint.style.flexBasis = '100%';
      matchHint.textContent = `→ recherchée dans "${ref.table}" via la colonne ci-dessus`;
      row.append(matchGroup, matchHint);
      row.style.flexWrap = 'wrap';
    }

    els.mapList.appendChild(row);
  });
  saveConfig();
}

// --- Construction de la requête filtrée ---
function buildQuery() {
  const params = new URLSearchParams();
  params.set('page_size', '200'); // 500 dépasse la limite acceptée par l'API (déclenchait un 400)
  state.filters.forEach(f => {
    if (!f.col || !f.op) return;
    if (f.op === 'isnotnull') {
      params.set(`${f.col}__isnotnull`, '');
    } else if (f.val) {
      params.set(`${f.col}__${f.op}`, f.val);
    }
  });
  return params.toString();
}

// --- Étape 5 : import, avec pagination via les liens "next" ---
const SAFETY_MAX_ROWS = 20000; // garde-fou

async function importData() {
  if (!state.rid) { setStatus('Chargez d\'abord les colonnes (étape 1).', 'error'); return; }
  if (!state.selectedCols.length) { setStatus('Sélectionnez au moins une colonne (étape 3).', 'error'); return; }
  if (!state.targetTable) { setStatus('Choisissez une table cible (étape 4).', 'error'); return; }
  if (!state.targetColumns.some(Boolean)) { setStatus('Associez au moins une colonne cible (étape 4).', 'error'); return; }

  els.btnImport.disabled = true;

  let url = `${TABULAR_API}/resources/${state.rid}/data/?${buildQuery()}`;
  console.log('[import-datagouv] URL interrogée :', url);
  let allRows = [];
  let total = null;

  try {
    while (url && allRows.length < SAFETY_MAX_ROWS) {
      console.log('[import-datagouv] page suivante :', url);
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status} sur ${url}`);
      const payload = await res.json();
      allRows.push(...payload.data);
      total = payload.meta?.total ?? total;
      url = payload.links?.next || null;
      setStatus(`Récupération en cours... ${allRows.length}${total ? ' / ' + total : ''} lignes`);
    }
  } catch (e) {
    setStatus(`Échec de la récupération : ${e.message}`, 'error');
    els.btnImport.disabled = false;
    return;
  }

  if (allRows.length >= SAFETY_MAX_ROWS) {
    setStatus(`Garde-fou atteint (${SAFETY_MAX_ROWS} lignes) : import partiel. Affinez les filtres pour tout récupérer.`, 'error');
  } else {
    setStatus(`${allRows.length} ligne(s) récupérée(s). Écriture dans Grist...`);
  }

  try {
    if (state.upsertEnabled) {
      const summary = await writeToGristUpsert(allRows);
      setStatus(
        `Import terminé dans "${state.targetTable}" : ${summary.added} ajoutée(s), ${summary.updated} mise(s) à jour` +
        (summary.obsoleted ? `, ${summary.obsoleted} marquée(s) obsolète(s)` : '') +
        (summary.duplicates ? `, ${summary.duplicates} ligne(s) source ignorée(s) car leur clé était déjà présente dans l'import` : '') +
        (summary.scopeSkipped ? `.\nMarquage obsolète ignoré : aucun filtre associable à une colonne cible (voir étape 2/4).` : '.') +
        (summary.refWarning || ''),
        summary.refWarning ? 'error' : 'ok'
      );
    } else {
      const refWarning = await writeToGrist(allRows);
      setStatus(`Import terminé : ${allRows.length} ligne(s) ajoutée(s) dans "${state.targetTable}".${refWarning || ''}`, refWarning ? 'error' : 'ok');
    }
  } catch (e) {
    setStatus(`Échec de l'écriture dans Grist : ${e.message}`, 'error');
  } finally {
    els.btnImport.disabled = false;
  }
}

// --- Résolution des colonnes cibles de type Référence / Référence multiple :
// construit, pour chaque colonne cible concernée, une correspondance
// valeur importée -> rowId réel dans la table référencée. ---
// Marque une référence non trouvée : vide pour une ligne ajoutée, valeur actuelle
// conservée pour une ligne mise à jour (voir emptyRef / currentRefValue).
const UNRESOLVED = Symbol('référence non trouvée');

function emptyRef(type) {
  return /^RefList:/.test(type || '') ? ['L'] : 0;
}

// Valeur actuelle d'une colonne Référence, sous la forme attendue en écriture
// (une Référence multiple est relue [id, ...] mais s'écrit ['L', id, ...]).
function currentRefValue(v) {
  if (Array.isArray(v)) return v[0] === 'L' ? v : ['L', ...v];
  return v == null ? 0 : v;
}

async function buildRefResolvers(pairs) {
  const resolvers = {}; // targetId -> {isList, resolve(rawVal), unresolved: number}
  const cache = {}; // "table␟matchCol" -> Map(keyOf(valeur) -> rowId)
  for (const p of pairs) {
    const col = state.tableColumns.find(c => c.colId === p.targetId);
    const ref = col && parseRefType(col.type);
    if (!ref) continue;
    const idx = state.selectedCols.indexOf(p.srcCol);
    const matchCol = state.refMatchColumns[idx] || '';
    const cacheKey = ref.table + '␟' + matchCol;
    if (!cache[cacheKey]) {
      const data = await grist.docApi.fetchTable(ref.table);
      const ids = data.id || [];
      const values = matchCol ? (data[matchCol] || []) : ids;
      // Colonne de correspondance numérique (ou id de ligne) : comparaison en nombre.
      const filled = values.filter(v => v != null && v !== '');
      const numeric = filled.length > 0 && filled.every(v => typeof v === 'number');
      const byKey = new Map();
      for (let i = 0; i < ids.length; i++) byKey.set(keyOf(values[i], numeric), ids[i]);
      const samples = [...new Set(filled.map(String))].slice(0, 5);
      cache[cacheKey] = {byKey, numeric, samples};
    }
    const {byKey, numeric, samples} = cache[cacheKey];
    const resolver = {isList: ref.isList, unresolved: 0, missing: new Set(), table: ref.table, matchCol: matchCol || 'id', targetSamples: samples};
    resolver.resolve = (rawVal) => {
      if (rawVal == null || rawVal === '') return ref.isList ? ['L'] : 0;
      const rowId = byKey.get(keyOf(rawVal, numeric));
      if (rowId === undefined) {
        resolver.unresolved++;
        if (resolver.missing.size < 5) resolver.missing.add(String(rawVal));
        return UNRESOLVED;
      }
      return ref.isList ? ['L', rowId] : rowId;
    };
    resolvers[p.targetId] = resolver;
  }
  return resolvers;
}

function reportUnresolvedRefs(resolvers) {
  const parts = Object.entries(resolvers)
    .filter(([, r]) => r.unresolved > 0)
    .map(([targetId, r]) => `${targetId} (${r.unresolved}) : valeurs importées ${[...r.missing].map(v => `« ${v} »`).join(', ')}` +
      ` ; valeurs de ${r.table}.${r.matchCol} ${r.targetSamples.map(v => `« ${v} »`).join(', ') || '(colonne vide)'}`);
  return parts.length
    ? `\nAttention : référence(s) non trouvée(s) — vide(s) pour les lignes ajoutées, valeur actuelle conservée pour les lignes mises à jour :\n${parts.join('\n')}`
    : '';
}

// --- Écriture directe via docApi.applyUserActions (BulkAddRecord), sans mapColumnNames ---
async function writeToGrist(rows) {
  const colTypeById = {};
  state.tableColumns.forEach(c => { colTypeById[c.colId] = c.type; });

  const pairs = state.selectedCols
    .map((srcCol, idx) => ({srcCol, targetId: state.targetColumns[idx]}))
    .filter(p => p.targetId);

  if (!pairs.length) throw new Error('Aucune colonne cible associée.');

  function convert(rawVal, type) {
    if (rawVal == null || rawVal === '') return null;
    const val = String(rawVal);
    if (type === 'Date' || (type || '').startsWith('DateTime')) {
      const t = Date.parse(val);
      return isNaN(t) ? null : Math.floor(t / 1000);
    }
    return val;
  }

  const resolvers = await buildRefResolvers(pairs);

  const BATCH = 500;
  for (let i = 0; i < rows.length; i += BATCH) {
    const chunk = rows.slice(i, i + BATCH);
    const colValues = {};
    pairs.forEach(p => { colValues[p.targetId] = []; });
    chunk.forEach(row => {
      pairs.forEach(p => {
        const raw = row[p.srcCol];
        let val = resolvers[p.targetId] ? resolvers[p.targetId].resolve(raw) : convert(raw, colTypeById[p.targetId]);
        if (val === UNRESOLVED) val = emptyRef(colTypeById[p.targetId]);
        colValues[p.targetId].push(val);
      });
    });
    await grist.docApi.applyUserActions([
      ['BulkAddRecord', state.targetTable, new Array(chunk.length).fill(null), colValues]
    ]);
    setStatus(`Écriture... ${Math.min(i + BATCH, rows.length)} / ${rows.length}`);
  }
  return reportUnresolvedRefs(resolvers);
}

// --- Écriture en mode upsert : ajoute, met à jour, et marque obsolètes les
// lignes disparues (dans le périmètre des filtres résolvables). ---
function keyOf(v, numeric) {
  // Normalise aussi les valeurs de type Référence multiple (encodées en écriture
  // comme ['L', id1, id2, ...], mais relues comme un simple tableau [id1, id2, ...])
  // pour qu'une colonne clé de ce type compare la même chose des deux côtés.
  if (Array.isArray(v)) v = v.filter(x => x !== 'L').join(',');
  // Colonne numérique : comparaison en nombre, pour que "00462", "462" et 462.0
  // donnent la même clé. Les colonnes texte gardent leurs zéros ("01001" ≠ "1001").
  if (numeric) {
    if (typeof v === 'number') return String(v);
    const t = String(v == null ? '' : v).trim().replace(/\s+/g, '').replace(',', '.');
    if (/^[+-]?\d+(\.\d+)?$/.test(t)) return String(Number(t));
  }
  return String(v == null ? '' : v).trim().replace(/\s+/g, ' ').toLowerCase();
}

function isNumericType(type) {
  return type === 'Numeric' || type === 'Int';
}

function statusValueFor(isObsolete, colType) {
  if (colType === 'Bool') return !!isObsolete;
  return isObsolete ? 'Obsolète' : 'Actif';
}

async function writeToGristUpsert(rows) {
  const colTypeById = {};
  state.tableColumns.forEach(c => { colTypeById[c.colId] = c.type; });

  const pairs = state.selectedCols
    .map((srcCol, idx) => ({srcCol, targetId: state.targetColumns[idx], isKey: !!state.keyFlags[idx]}))
    .filter(p => p.targetId);
  if (!pairs.length) throw new Error('Aucune colonne cible associée.');

  const keyPairs = pairs.filter(p => p.isKey);
  if (!keyPairs.length) throw new Error('Cochez au moins une colonne "clé" à l\'étape 4 pour activer la mise à jour incrémentale.');

  function convert(rawVal, type) {
    if (rawVal == null || rawVal === '') return null;
    const val = String(rawVal);
    if (type === 'Date' || (type || '').startsWith('DateTime')) {
      const t = Date.parse(val);
      return isNaN(t) ? null : Math.floor(t / 1000);
    }
    return val;
  }

  const resolvers = await buildRefResolvers(pairs);

  // --- Lit les lignes déjà présentes dans la table cible ---
  const existing = await grist.docApi.fetchTable(state.targetTable);
  const existingIds = existing.id || [];
  const existingCount = existingIds.length;

  function existingKeyOf(rowIdx) {
    return keyPairs.map(p => keyOf((existing[p.targetId] || [])[rowIdx], isNumericType(colTypeById[p.targetId]))).join('␟');
  }
  const existingKeyToRowIdx = new Map();
  for (let i = 0; i < existingCount; i++) {
    existingKeyToRowIdx.set(existingKeyOf(i), i);
  }

  // --- Détermine le périmètre des filtres résolvables (source mappée vers une colonne cible) ---
  const resolvableFilters = [];
  state.filters.forEach(f => {
    if (!f.col || !f.val || (f.op !== 'exact' && f.op !== 'in')) return;
    const idx = state.selectedCols.indexOf(f.col);
    const targetId = idx !== -1 ? state.targetColumns[idx] : null;
    if (!targetId) return; // filtre non résolvable localement : ignoré par sécurité
    const numeric = isNumericType(colTypeById[targetId]);
    const allowed = (f.op === 'in' ? f.val.split(',') : [f.val]).map(v => keyOf(v, numeric));
    resolvableFilters.push({targetId, allowed, numeric});
  });
  const scopeSkipped = resolvableFilters.length === 0;

  function inScope(rowIdx) {
    return resolvableFilters.every(rf => rf.allowed.includes(keyOf((existing[rf.targetId] || [])[rowIdx], rf.numeric)));
  }

  // --- Prépare ajouts / mises à jour à partir des lignes source ---
  const toAdd = []; // [{targetId: value, ...}]
  const toUpdateIds = [];
  const toUpdateFields = []; // parallèle à toUpdateIds
  const matchedKeys = new Set();
  let duplicates = 0; // lignes source dont la clé a déjà été vue dans ce même import

  rows.forEach(row => {
    const fields = {};
    const resolved = {}; // valeurs déjà résolues par pair.targetId (évite de résoudre deux fois pour la clé)
    const unresolvedCols = [];
    pairs.forEach(p => {
      const raw = row[p.srcCol];
      let val = resolvers[p.targetId] ? resolvers[p.targetId].resolve(raw) : convert(raw, colTypeById[p.targetId]);
      if (val === UNRESOLVED) { unresolvedCols.push(p.targetId); val = emptyRef(colTypeById[p.targetId]); }
      fields[p.targetId] = val;
      resolved[p.targetId] = val;
    });
    if (state.statusColumn) fields[state.statusColumn] = statusValueFor(false, colTypeById[state.statusColumn]);

    // La clé doit comparer la MÊME forme de valeur des deux côtés : pour une colonne
    // clé de type Référence/Référence multiple, on compare l'id de ligne résolu
    // (comme le fait existingKeyOf sur les lignes déjà présentes), pas le texte brut importé.
    const key = keyPairs.map(p => keyOf(resolved[p.targetId], isNumericType(colTypeById[p.targetId]))).join('␟');
    // Une seule ligne par clé : la première ligne source rencontrée est gardée,
    // les suivantes sont ignorées (ex. une unité urbaine répétée pour chacune de ses communes).
    if (matchedKeys.has(key)) { duplicates++; return; }
    matchedKeys.add(key);
    const existingIdx = existingKeyToRowIdx.get(key);
    if (existingIdx !== undefined) {
      // Référence non trouvée : on réécrit la valeur actuelle de la ligne (plutôt que de
      // retirer la colonne, car un lot de mises à jour prend ses colonnes sur sa première ligne).
      unresolvedCols.forEach(c => { fields[c] = currentRefValue((existing[c] || [])[existingIdx]); });
      toUpdateIds.push(existingIds[existingIdx]);
      toUpdateFields.push(fields);
    } else {
      toAdd.push(fields);
    }
  });

  // --- Détermine les lignes existantes, dans le périmètre, à marquer obsolètes ---
  const toObsoleteIds = [];
  if (state.statusColumn && !scopeSkipped) {
    const obsoleteVal = statusValueFor(true, colTypeById[state.statusColumn]);
    for (let i = 0; i < existingCount; i++) {
      if (!inScope(i)) continue;
      if (matchedKeys.has(existingKeyOf(i))) continue;
      const current = (existing[state.statusColumn] || [])[i];
      if (current === obsoleteVal) continue; // déjà marquée
      toObsoleteIds.push(existingIds[i]);
    }
  }

  const BATCH = 500;

  // Ajouts
  for (let i = 0; i < toAdd.length; i += BATCH) {
    const chunk = toAdd.slice(i, i + BATCH);
    const colValues = {};
    Object.keys(chunk[0] || {}).forEach(colId => { colValues[colId] = chunk.map(f => f[colId]); });
    if (chunk.length) {
      await grist.docApi.applyUserActions([
        ['BulkAddRecord', state.targetTable, new Array(chunk.length).fill(null), colValues]
      ]);
    }
    setStatus(`Ajout... ${Math.min(i + BATCH, toAdd.length)} / ${toAdd.length}`);
  }

  // Mises à jour
  for (let i = 0; i < toUpdateIds.length; i += BATCH) {
    const idsChunk = toUpdateIds.slice(i, i + BATCH);
    const fieldsChunk = toUpdateFields.slice(i, i + BATCH);
    const colValues = {};
    Object.keys(fieldsChunk[0] || {}).forEach(colId => { colValues[colId] = fieldsChunk.map(f => f[colId]); });
    if (idsChunk.length) {
      await grist.docApi.applyUserActions([
        ['BulkUpdateRecord', state.targetTable, idsChunk, colValues]
      ]);
    }
    setStatus(`Mise à jour... ${Math.min(i + BATCH, toUpdateIds.length)} / ${toUpdateIds.length}`);
  }

  // Marquage obsolète
  for (let i = 0; i < toObsoleteIds.length; i += BATCH) {
    const idsChunk = toObsoleteIds.slice(i, i + BATCH);
    const obsoleteVal = statusValueFor(true, colTypeById[state.statusColumn]);
    await grist.docApi.applyUserActions([
      ['BulkUpdateRecord', state.targetTable, idsChunk, {[state.statusColumn]: idsChunk.map(() => obsoleteVal)}]
    ]);
    setStatus(`Marquage obsolète... ${Math.min(i + BATCH, toObsoleteIds.length)} / ${toObsoleteIds.length}`);
  }

  return {
    added: toAdd.length,
    updated: toUpdateIds.length,
    obsoleted: toObsoleteIds.length,
    duplicates,
    scopeSkipped,
    refWarning: reportUnresolvedRefs(resolvers),
  };
}

els.btnLoadCols.onclick = loadColumns;
els.btnImport.onclick = importData;

// --- Initialisation du widget ---
grist.ready({
  requiredAccess: 'full',
});

loadConfig().then(() => {
  if (state.resourceUrl) {
    els.resourceUrl.value = state.resourceUrl;
    loadColumns();
  }
});
