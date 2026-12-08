// Script du widget import-fichier.html (fichier séparé : la CSP de la page refuse tout script en ligne).
// Numéro de build : date de la livraison et numéro d'ordre dans la journée (AAAA-MM-JJ-N).
// À changer à chaque modification de ce fichier ou de import-fichier.html ; affiché en bas du widget.
const BUILD = '2026-12-08-2';
document.getElementById('buildTag').textContent = `build ${BUILD} (import fichier)`;
// ==== CORE:START (fonctions pures, sans DOM ni API Grist : testées hors navigateur) ====
const MAX_FILTERS = 3;
const OPERATORS = [
  {v: 'exact', label: 'égal à'},
  {v: 'contains', label: 'contient'},
  {v: 'notcontains', label: 'ne contient pas'},
  {v: 'in', label: 'dans la liste (séparée par ,)'},
  {v: 'differs', label: 'différent de'},
  {v: 'isnotnull', label: 'est renseigné'},
];

function keyOf(v) {
  // Normalise aussi les listes de références (écrites ['L', id, ...], relues [id, ...]).
  if (Array.isArray(v)) v = v.filter(x => x !== 'L').join(',');
  return String(v == null ? '' : v).trim().replace(/\s+/g, ' ').toLowerCase();
}

// Clé « souple » pour retrouver une référence quand la forme exacte diffère :
// un code purement numérique est comparé sans ses zéros initiaux ni décimales nulles
// ("02" = "2" = 2 = "2.0"). Utilisée seulement si la comparaison exacte échoue.
function looseKeyOf(v) {
  const k = keyOf(v).replace(/\s+/g, '').replace(',', '.');
  if (/^[+-]?\d+(\.\d+)?$/.test(k)) return String(Number(k));
  return k;
}

// Valeur actuelle d'une colonne Référence, sous la forme attendue en écriture
// (une Référence multiple est relue [id, ...] mais s'écrit ['L', id, ...]).
function currentRefValue(v) {
  if (Array.isArray(v)) return v[0] === 'L' ? v : ['L', ...v];
  return v == null ? 0 : v;
}

function fold(s) {
  return keyOf(s).normalize('NFD').replace(/[̀-ͯ]/g, '');
}

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
}

function utcSeconds(y, mo, d, h, mi, se) {
  const t = Date.UTC(y, mo - 1, d, h, mi, se);
  const dt = new Date(t);
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null;
  return t / 1000;
}

// Accepte AAAA-MM-JJ, AAAA-MM-JJ HH:MM[:SS], JJ/MM/AAAA [HH:MM[:SS]], et tout ce que Date.parse comprend (ISO avec fuseau).
function isDate(v) { return Object.prototype.toString.call(v) === '[object Date]'; }

function parseDateToSeconds(raw) {
  if (isDate(raw)) return Math.floor(raw.getTime() / 1000);
  const s = String(raw).trim();
  if (!s) return null;
  let m = /^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?$/.exec(s);
  if (m) return utcSeconds(+m[3], +m[2], +m[1], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0));
  m = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?$/.exec(s);
  if (m) return utcSeconds(+m[1], +m[2], +m[3], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0));
  const t = Date.parse(s);
  return isNaN(t) ? null : Math.floor(t / 1000);
}

function parseNumber(raw) {
  if (typeof raw === 'number') return isFinite(raw) ? raw : null;
  const s = String(raw).replace(/[\s ]/g, '').replace(',', '.');
  if (!s) return null;
  if (!/^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(s)) return null;
  return Number(s);
}

function parseBool(raw) {
  if (typeof raw === 'boolean') return raw;
  const s = fold(raw);
  if (['true', 'vrai', 'oui', 'yes', 'o', 'x', '1'].includes(s)) return true;
  if (['false', 'faux', 'non', 'no', 'n', '0'].includes(s)) return false;
  return undefined;
}

// Convertit une valeur du fichier selon le type de la colonne cible (hors Référence, gérées par les résolveurs).
function convertValue(raw, type, onInvalid) {
  if (raw == null || raw === '') return null;
  type = type || 'Any';
  if (type === 'Int' || type === 'Numeric') {
    const n = parseNumber(raw);
    if (n === null) { onInvalid(); return null; }
    return type === 'Int' ? Math.round(n) : n;
  }
  if (type === 'Bool') {
    const b = parseBool(raw);
    if (b === undefined) { onInvalid(); return null; }
    return b;
  }
  if (type === 'Date') {
    const t = parseDateToSeconds(raw);
    if (t === null) { onInvalid(); return null; }
    return Math.floor(t / 86400) * 86400;
  }
  if (type.startsWith('DateTime')) {
    const t = parseDateToSeconds(raw);
    if (t === null) { onInvalid(); return null; }
    return t;
  }
  if (type === 'ChoiceList') {
    const parts = String(raw).split(',').map(x => x.trim()).filter(Boolean);
    return parts.length ? ['L', ...parts] : null;
  }
  if (typeof raw === 'number' && type === 'Any') return raw;
  return String(raw);
}

// Cellule lue dans le fichier : dates XLSX -> texte, textes nettoyés.
function normalizeCell(v) {
  if (v == null) return '';
  if (isDate(v)) {
    const t = new Date(v.getTime() + 30000); // SheetJS : léger décalage de quelques secondes sur certaines dates
    const p = n => String(n).padStart(2, '0');
    const day = `${t.getFullYear()}-${p(t.getMonth() + 1)}-${p(t.getDate())}`;
    return (t.getHours() === 0 && t.getMinutes() === 0) ? day : `${day} ${p(t.getHours())}:${p(t.getMinutes())}:00`;
  }
  if (typeof v === 'string') return v.replace(/ /g, ' ').trim();
  return v;
}

function uniqueHeaders(headers) {
  const seen = {};
  return headers.map((h, i) => {
    let name = String(h == null ? '' : h).trim() || `Colonne ${i + 1}`;
    if (seen[name]) { seen[name]++; name = `${name} (${seen[name]})`; } else { seen[name] = 1; }
    return name;
  });
}

// Matrice (tableau de tableaux) -> {headers, rows}. headerRow : numéro de ligne (1 = première).
function matrixToRows(matrix, headerRow) {
  const hIdx = Math.max(1, headerRow || 1) - 1;
  const headerCells = (matrix[hIdx] || []).map(normalizeCell);
  const dataRows = matrix.slice(hIdx + 1).map(r => (r || []).map(normalizeCell));
  let width = headerCells.length;
  dataRows.forEach(r => { if (r.length > width) width = r.length; });
  const keep = [];
  for (let c = 0; c < width; c++) {
    const hasHeader = String(headerCells[c] == null ? '' : headerCells[c]).trim() !== '';
    const hasData = dataRows.some(r => r[c] !== undefined && r[c] !== '');
    if (hasHeader || hasData) keep.push(c);
  }
  const headers = uniqueHeaders(keep.map(c => headerCells[c]));
  const rows = [];
  dataRows.forEach(r => {
    const o = {};
    let any = false;
    keep.forEach((c, i) => {
      const v = r[c] === undefined ? '' : r[c];
      if (v !== '') any = true;
      o[headers[i]] = v;
    });
    if (any) rows.push(o);
  });
  return {headers, rows};
}

function filterMatch(cell, f) {
  const c = fold(cell);
  switch (f.op) {
    case 'exact': return c === fold(f.val);
    case 'contains': return c.includes(fold(f.val));
    case 'notcontains': return !c.includes(fold(f.val));
    case 'in': return String(f.val).split(',').map(fold).filter(x => x !== '').includes(c);
    case 'differs': return c !== fold(f.val);
    case 'isnotnull': return c !== '';
    default: return true;
  }
}

function applyFilters(rows, filters) {
  const active = (filters || []).filter(f => f && f.col && (f.op === 'isnotnull' || (f.val !== undefined && String(f.val).trim() !== '')));
  if (!active.length) return rows;
  return rows.filter(row => active.every(f => filterMatch(row[f.col], f)));
}

function statusValueFor(isObsolete, colType) {
  if (colType === 'Bool') return !!isObsolete;
  return isObsolete ? 'Obsolète' : 'Actif';
}

// Deux valeurs sont-elles équivalentes pour décider si une mise à jour est nécessaire ?
function sameValue(a, b) {
  if (Array.isArray(a) || Array.isArray(b)) return keyOf(a) === keyOf(b);
  const aEmpty = a == null || a === '';
  const bEmpty = b == null || b === '';
  if (aEmpty || bEmpty) return aEmpty && bEmpty;
  if (typeof a === 'number' && typeof b === 'number') return Math.abs(a - b) < 1e-9;
  return String(a) === String(b);
}

// Calcule, sans rien écrire, ce qu'il faut ajouter / mettre à jour / marquer obsolète.
// resolvers : {targetId: {resolve(raw), label(v)}} pour les colonnes Référence.
function buildPlan(o) {
  const {rows, pairs, resolvers, existing, colTypeById, statusColumn, upsertEnabled, markObsolete, thresholdPct} = o;
  const invalid = {};
  const plan = {
    upsert: !!upsertEnabled, adds: [], updates: [], unchanged: 0, dupes: 0, noKey: 0,
    existingNoKey: 0, existingDupKeys: 0, alreadyObsolete: 0,
    obsoleteIds: [], obsoleteSamples: [], scopeCount: 0, scopeIsWholeTable: false,
    markObsolete: false, overThreshold: false, invalid,
  };

  // Colonnes Référence dont la valeur n'a pas été trouvée, par objet « fields » :
  // vides pour un ajout, mais conservées telles quelles pour une mise à jour.
  const unresolvedOf = new WeakMap();
  const fieldsOf = (row) => {
    const f = {};
    const bad = [];
    pairs.forEach(p => {
      const raw = row[p.srcCol];
      const r = resolvers[p.targetId];
      let v = r ? r.resolve(raw)
        : convertValue(raw, colTypeById[p.targetId], () => { invalid[p.targetId] = (invalid[p.targetId] || 0) + 1; });
      if (v && typeof v === 'object' && !Array.isArray(v) && v.unresolved) { bad.push(p.targetId); v = v.value; }
      f[p.targetId] = v;
    });
    if (bad.length) unresolvedOf.set(f, bad);
    if (upsertEnabled && statusColumn) f[statusColumn] = statusValueFor(false, colTypeById[statusColumn]);
    return f;
  };

  if (!upsertEnabled) {
    rows.forEach(row => plan.adds.push(fieldsOf(row)));
    return plan;
  }

  const keyPairs = pairs.filter(p => p.isKey);
  const scopePairs = pairs.filter(p => p.isScope);
  const keyPart = (p, v) => {
    if (resolvers[p.targetId]) {
      if (v == null || v === 0 || (Array.isArray(v) && v.filter(x => x !== 'L').length === 0)) return '';
    }
    return keyOf(v);
  };

  const prepared = new Map();
  const scopeSets = scopePairs.map(() => new Set());
  rows.forEach(row => {
    const fields = fieldsOf(row);
    const parts = keyPairs.map(p => keyPart(p, fields[p.targetId]));
    if (parts.every(x => x === '')) { plan.noKey++; return; }
    scopePairs.forEach((p, i) => scopeSets[i].add(keyPart(p, fields[p.targetId])));
    const key = parts.join('␟');
    if (prepared.has(key)) plan.dupes++;
    prepared.set(key, fields);
  });

  const ids = existing.id || [];
  const keyToIdx = new Map();
  const existingKeys = [];
  for (let i = 0; i < ids.length; i++) {
    const parts = keyPairs.map(p => keyPart(p, (existing[p.targetId] || [])[i]));
    if (parts.every(x => x === '')) { plan.existingNoKey++; existingKeys.push(null); continue; }
    const key = parts.join('␟');
    if (keyToIdx.has(key)) plan.existingDupKeys++;
    keyToIdx.set(key, i);
    existingKeys.push(key);
  }

  prepared.forEach((fields, key) => {
    const idx = keyToIdx.get(key);
    if (idx === undefined) { plan.adds.push(fields); return; }
    // Référence non trouvée : on réécrit la valeur actuelle de la ligne (plutôt que de
    // retirer la colonne, car un lot de mises à jour prend ses colonnes sur sa première ligne).
    (unresolvedOf.get(fields) || []).forEach(c => { fields[c] = currentRefValue((existing[c] || [])[idx]); });
    const changed = Object.keys(fields).some(c => !sameValue(fields[c], (existing[c] || [])[idx]));
    if (changed) plan.updates.push({id: ids[idx], fields}); else plan.unchanged++;
  });

  if (markObsolete && statusColumn) {
    plan.markObsolete = true;
    plan.scopeIsWholeTable = scopePairs.length === 0;
    const obsVal = statusValueFor(true, colTypeById[statusColumn]);
    for (let i = 0; i < ids.length; i++) {
      const key = existingKeys[i];
      if (key === null) continue;
      const inScope = scopePairs.every((p, j) => scopeSets[j].has(keyPart(p, (existing[p.targetId] || [])[i])));
      if (!inScope) continue;
      plan.scopeCount++;
      if (prepared.has(key)) continue;
      if (sameValue((existing[statusColumn] || [])[i], obsVal)) { plan.alreadyObsolete++; continue; }
      plan.obsoleteIds.push(ids[i]);
      if (plan.obsoleteSamples.length < 10) {
        plan.obsoleteSamples.push(keyPairs.map(p => {
          const v = (existing[p.targetId] || [])[i];
          const r = resolvers[p.targetId];
          return r && r.label ? r.label(v) : v;
        }).join(' · '));
      }
    }
    const pct = plan.scopeCount ? plan.obsoleteIds.length / plan.scopeCount * 100 : 0;
    plan.overThreshold = plan.obsoleteIds.length > 0 &&
      (pct > (thresholdPct == null ? 30 : thresholdPct) || prepared.size === 0);
  }
  return plan;
}
// ==== CORE:END ====

let state = {
  fileName: '',
  headers: [],            // en-têtes du fichier
  rows: [],               // lignes du fichier (objets {en-tête: valeur})
  delimiter: '',
  encoding: '',
  headerRow: 1,
  sheetName: '',
  filters: [],            // [{col, op, val}]
  selectedCols: [],       // colonnes du fichier à importer ; les tableaux ci-dessous sont parallèles
  targetColumns: [],
  keyFlags: [],
  scopeFlags: [],
  refMatchColumns: [],
  targetTable: '',
  tableColumns: [],       // [{colId, label, type}]
  upsertEnabled: true,
  statusColumn: '',
  markObsolete: false,
  thresholdPct: 30,
  refSchemaCache: {},
  configTable: '',
  configName: '',
  pending: null,          // plan analysé, en attente de confirmation
};
let fileBuf = null;       // ArrayBuffer du fichier lu
let workbook = null;      // classeur SheetJS (XLSX)

const $ = id => document.getElementById(id);
const els = {
  fileInput: $('fileInput'), fileOptions: $('fileOptions'), grpDelimiter: $('grpDelimiter'), grpEncoding: $('grpEncoding'),
  grpSheet: $('grpSheet'), optDelimiter: $('optDelimiter'), optEncoding: $('optEncoding'), optSheet: $('optSheet'),
  optHeaderRow: $('optHeaderRow'), fileInfo: $('fileInfo'), previewBox: $('previewBox'), previewTable: $('previewTable'),
  targetTable: $('targetTable'),
  secColumns: $('secColumns'), colsList: $('colsList'), counter: $('counter'),
  btnCheckAll: $('btnCheckAll'), btnCheckNone: $('btnCheckNone'), btnCheckMatching: $('btnCheckMatching'),
  secMapping: $('secMapping'), mapList: $('mapList'),
  secFilters: $('secFilters'), filtersList: $('filtersList'), btnAddFilter: $('btnAddFilter'), filterCount: $('filterCount'),
  secUpsert: $('secUpsert'), upsertEnabled: $('upsertEnabled'), statusColumn: $('statusColumn'),
  markObsolete: $('markObsolete'), obsoleteOptions: $('obsoleteOptions'), thresholdPct: $('thresholdPct'),
  secImport: $('secImport'), btnAnalyze: $('btnAnalyze'), plan: $('plan'), status: $('status'),
  configTable: $('configTable'), configTableHint: $('configTableHint'), configRow: $('configRow'),
  configNameSelect: $('configNameSelect'), configNameInput: $('configNameInput'), configButtons: $('configButtons'),
  btnSaveConfig: $('btnSaveConfig'), btnLoadConfig: $('btnLoadConfig'), btnDeleteConfig: $('btnDeleteConfig'),
  configStoreStatus: $('configStoreStatus'),
};

function alertClass(cls) {
  return 'fr-alert ' + (cls === 'error' ? 'fr-alert--error' : cls === 'ok' ? 'fr-alert--success' : cls === 'warn' ? 'fr-alert--warning' : 'fr-alert--info') + ' fr-alert--sm';
}
function setStatus(msg, cls) {
  els.status.textContent = msg;
  els.status.className = msg ? alertClass(cls) : '';
}

function normalize(s) {
  return (s || '').toString().toLowerCase()
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, ' ').trim();
}

// --- Parallélisme des tableaux de configuration ---
function padArrays() {
  const n = state.selectedCols.length;
  ['targetColumns', 'refMatchColumns'].forEach(k => { while (state[k].length < n) state[k].push(undefined); });
  ['keyFlags', 'scopeFlags'].forEach(k => { while (state[k].length < n) state[k].push(false); });
}
function addCol(h) {
  padArrays();
  state.selectedCols.push(h);
  padArrays();
}
function removeColAt(i) {
  padArrays();
  state.selectedCols.splice(i, 1);
  ['targetColumns', 'refMatchColumns', 'keyFlags', 'scopeFlags'].forEach(k => state[k].splice(i, 1));
}

// --- Configuration : persistance via grist.setOption ---
function configSnapshot() {
  return {
    widget: 'fichier',
    fileName: state.fileName,
    delimiter: state.delimiter,
    encoding: state.encoding,
    headerRow: state.headerRow,
    sheetName: state.sheetName,
    filters: state.filters,
    selectedCols: state.selectedCols,
    targetTable: state.targetTable,
    targetColumns: state.targetColumns,
    keyFlags: state.keyFlags,
    scopeFlags: state.scopeFlags,
    refMatchColumns: state.refMatchColumns,
    upsertEnabled: state.upsertEnabled,
    statusColumn: state.statusColumn,
    markObsolete: state.markObsolete,
    thresholdPct: state.thresholdPct,
  };
}

function invalidatePlan() {
  if (state.pending) {
    state.pending = null;
    els.plan.innerHTML = '';
  }
}

function saveConfig() {
  invalidatePlan();
  try {
    grist.setOption('config', JSON.stringify(configSnapshot()));
    grist.setOption('configTable', state.configTable);
    grist.setOption('configName', state.configName);
  } catch (e) { /* pas bloquant */ }
}

function assignConfig(cfg) {
  state.delimiter = cfg.delimiter || '';
  state.encoding = cfg.encoding || '';
  state.headerRow = cfg.headerRow || 1;
  state.sheetName = cfg.sheetName || '';
  state.filters = cfg.filters || [];
  state.selectedCols = cfg.selectedCols || [];
  state.targetTable = cfg.targetTable || '';
  state.targetColumns = cfg.targetColumns || [];
  state.keyFlags = cfg.keyFlags || [];
  state.scopeFlags = cfg.scopeFlags || [];
  state.refMatchColumns = cfg.refMatchColumns || [];
  state.upsertEnabled = (cfg.upsertEnabled === undefined) ? true : !!cfg.upsertEnabled;
  state.statusColumn = cfg.statusColumn || '';
  state.markObsolete = !!cfg.markObsolete;
  state.thresholdPct = (cfg.thresholdPct === undefined || cfg.thresholdPct === null) ? 30 : cfg.thresholdPct;
  els.optDelimiter.value = state.delimiter;
  els.optEncoding.value = state.encoding;
  els.optHeaderRow.value = state.headerRow;
  els.upsertEnabled.checked = state.upsertEnabled;
  els.markObsolete.checked = state.markObsolete;
  els.thresholdPct.value = state.thresholdPct;
  els.obsoleteOptions.style.display = state.markObsolete ? '' : 'none';
}

// Applique une configuration chargée depuis la table de stockage.
async function applyConfigObject(cfg) {
  assignConfig(cfg);
  await loadTables();
  if (state.rows.length) {
    // Un fichier est déjà lu : on le relit avec les nouvelles options.
    reparseFile();
  } else {
    setStatus('Configuration chargée. Sélectionnez maintenant le fichier à importer (étape 1).', 'info');
  }
}

let configApplied = false;
function loadConfig() {
  return new Promise((resolve) => {
    grist.onOptions(async (options) => {
      // onOptions est redéclenché à chaque setOption : on n'applique qu'une fois.
      if (configApplied) { resolve(); return; }
      configApplied = true;
      state.configTable = (options && options.configTable) || '';
      state.configName = (options && options.configName) || '';
      if (options && options.config) {
        try { assignConfig(JSON.parse(options.config)); } catch (e) { /* config corrompue : ignorée */ }
      }
      await initConfigStore();
      resolve();
    });
  });
}

// --- Configurations nommées, enregistrées dans une table Grist choisie par l'utilisateur ---
const CONFIG_COLS = {name: 'Nom', config: 'Config', updated: 'MiseAJour'};

async function initConfigStore() {
  try {
    const tables = (await grist.docApi.listTables()).slice().sort((a, b) => a.localeCompare(b, 'fr', {sensitivity: 'base'}));
    els.configTable.innerHTML = '<option value="">— aucune —</option>' + tables.map(t => `<option value="${esc(t)}">${esc(t)}</option>`).join('');
    if (state.configTable && tables.includes(state.configTable)) {
      els.configTable.value = state.configTable;
      await onConfigTableChange(true);
    } else {
      state.configTable = '';
      els.configTable.value = '';
    }
  } catch (e) {
    console.warn('[import-fichier] impossible de lister les tables pour le magasin de configurations :', e.message);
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
    els.configTableHint.innerHTML = `<span style="color:var(--text-default-error,#ce0500)">Impossible de lire "${esc(state.configTable)}" : ${esc(e.message)}</span>`;
    els.configRow.style.display = 'none';
    els.configButtons.style.display = 'none';
    return;
  }
  const colIds = cols.map(c => c.colId);
  const missing = Object.values(CONFIG_COLS).filter(c => !colIds.includes(c));
  if (missing.length) {
    els.configTableHint.innerHTML =
      `Colonne(s) manquante(s) dans "${esc(state.configTable)}" pour stocker des configurations : ${esc(missing.join(', '))}. ` +
      `<button class="fr-btn fr-btn--tertiary-no-outline fr-btn--sm" id="btnAddConfigCols" type="button">Ajouter ces colonnes</button>`;
    $('btnAddConfigCols').onclick = async () => {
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
    + names.map(n => `<option value="${esc(n)}">${esc(n)}</option>`).join('');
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
  els.configStoreStatus.className = msg ? alertClass(cls) : '';
}

els.btnSaveConfig.onclick = async () => {
  const name = (els.configNameInput.value || els.configNameSelect.value || '').trim();
  if (!state.configTable) { setConfigStoreStatus('Choisissez d\'abord une table de stockage.', 'error'); return; }
  if (!name) { setConfigStoreStatus('Donnez un nom à cette configuration avant de l\'enregistrer.', 'error'); return; }
  try {
    const data = await grist.docApi.fetchTable(state.configTable);
    const idx = (data[CONFIG_COLS.name] || []).indexOf(name);
    const fields = {[CONFIG_COLS.config]: JSON.stringify(configSnapshot()), [CONFIG_COLS.updated]: Math.floor(Date.now() / 1000)};
    if (idx !== -1) {
      await grist.docApi.applyUserActions([['UpdateRecord', state.configTable, data.id[idx], fields]]);
    } else {
      await grist.docApi.applyUserActions([['AddRecord', state.configTable, null, {[CONFIG_COLS.name]: name, ...fields}]]);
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
    const idx = (data[CONFIG_COLS.name] || []).indexOf(name);
    if (idx === -1) { setConfigStoreStatus(`Configuration "${name}" introuvable.`, 'error'); return; }
    const cfg = JSON.parse(data[CONFIG_COLS.config][idx] || '{}');
    if (cfg.widget !== 'fichier') {
      setConfigStoreStatus(`La configuration "${name}" a été enregistrée par un autre widget (import data.gouv) : elle ne peut pas être chargée ici.`, 'error');
      return;
    }
    state.configName = name;
    setConfigStoreStatus(`Chargement de "${name}"...`);
    await applyConfigObject(cfg);
    saveConfig();
    setConfigStoreStatus(`Configuration "${name}" chargée.` + (state.rows.length ? '' : ' Sélectionnez le fichier à l\'étape 1.'), 'ok');
  } catch (e) {
    setConfigStoreStatus(`Échec du chargement : ${e.message}`, 'error');
  }
};

els.btnDeleteConfig.onclick = async () => {
  const name = els.configNameSelect.value;
  if (!name) { setConfigStoreStatus('Choisissez une configuration enregistrée dans la liste.', 'error'); return; }
  try {
    const data = await grist.docApi.fetchTable(state.configTable);
    const idx = (data[CONFIG_COLS.name] || []).indexOf(name);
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

// --- Étape 1 : lecture du fichier ---
function decodeText(buf, forced) {
  const bytes = new Uint8Array(buf);
  const tryDecode = (enc, fatal) => new TextDecoder(enc, {fatal}).decode(bytes);
  let text;
  if (forced) {
    text = tryDecode(forced, false);
  } else {
    try { text = tryDecode('utf-8', true); } catch (e) { text = tryDecode('windows-1252', false); }
  }
  return text.replace(/^﻿/, '');
}

function isExcelName(name) { return /\.(xlsx|xlsm|xls|ods)$/i.test(name || ''); }

function buildMatrix() {
  const isExcel = isExcelName(state.fileName);
  els.grpDelimiter.style.display = isExcel ? 'none' : '';
  els.grpEncoding.style.display = isExcel ? 'none' : '';
  els.grpSheet.style.display = isExcel ? '' : 'none';
  if (isExcel) {
    if (!workbook) workbook = XLSX.read(fileBuf, {type: 'array', cellDates: true});
    const names = workbook.SheetNames;
    if (els.optSheet.options.length !== names.length || !names.every((n, i) => els.optSheet.options[i].value === n)) {
      els.optSheet.innerHTML = names.map(n => `<option value="${esc(n)}">${esc(n)}</option>`).join('');
    }
    if (!names.includes(state.sheetName)) state.sheetName = names[0];
    els.optSheet.value = state.sheetName;
    return XLSX.utils.sheet_to_json(workbook.Sheets[state.sheetName], {header: 1, raw: true, defval: '', blankrows: false});
  }
  const text = decodeText(fileBuf, state.encoding);
  const res = Papa.parse(text, {delimiter: state.delimiter, skipEmptyLines: 'greedy'});
  return res.data;
}

function reparseFile() {
  if (!fileBuf) return;
  try {
    const matrix = buildMatrix();
    const {headers, rows} = matrixToRows(matrix, state.headerRow);
    state.headers = headers;
    state.rows = rows;
  } catch (e) {
    setStatus(`Lecture du fichier impossible : ${e.message}`, 'error');
    return;
  }
  // Ne conserve que les colonnes sélectionnées présentes dans le fichier.
  const lost = [];
  for (let i = state.selectedCols.length - 1; i >= 0; i--) {
    if (!state.headers.includes(state.selectedCols[i])) { lost.push(state.selectedCols[i]); removeColAt(i); }
  }
  state.filters = state.filters.filter(f => state.headers.includes(f.col));
  els.fileInfo.textContent = `${state.fileName} : ${state.rows.length} ligne(s), ${state.headers.length} colonne(s).`
    + (lost.length ? ` Colonne(s) de la configuration absente(s) du fichier, retirée(s) : ${lost.join(', ')}.` : '');
  renderPreview();
  ['secColumns', 'secMapping', 'secFilters', 'secUpsert', 'secImport'].forEach(id => { $(id).style.display = ''; });
  renderColumns();
  renderFilters();
  renderTargetMapping();
  renderStatusColumnSelect();
  setStatus(lost.length ? `Colonne(s) de la configuration absente(s) du fichier : ${lost.join(', ')}.` : '', lost.length ? 'warn' : 'info');
  saveConfig();
}

function renderPreview() {
  const cols = state.headers.slice(0, 8);
  const head = '<tr>' + cols.map(h => `<th>${esc(h)}</th>`).join('') + '</tr>';
  const body = state.rows.slice(0, 5).map(r => '<tr>' + cols.map(h => `<td>${esc(r[h])}</td>`).join('') + '</tr>').join('');
  els.previewTable.innerHTML = `<table class="preview">${head}${body}</table>`
    + (state.headers.length > 8 ? `<div class="hint">${state.headers.length - 8} autre(s) colonne(s) non affichée(s).</div>` : '');
  els.previewBox.style.display = '';
}

els.fileInput.onchange = async () => {
  const file = els.fileInput.files && els.fileInput.files[0];
  if (!file) return;
  state.fileName = file.name;
  workbook = null;
  setStatus('Lecture du fichier...');
  try {
    fileBuf = await file.arrayBuffer();
  } catch (e) {
    setStatus(`Lecture impossible : ${e.message}`, 'error');
    return;
  }
  els.fileOptions.style.display = '';
  reparseFile();
};
els.optDelimiter.onchange = () => { state.delimiter = els.optDelimiter.value; reparseFile(); };
els.optEncoding.onchange = () => { state.encoding = els.optEncoding.value; reparseFile(); };
els.optSheet.onchange = () => { state.sheetName = els.optSheet.value; reparseFile(); };
els.optHeaderRow.onchange = () => { state.headerRow = Math.max(1, parseInt(els.optHeaderRow.value, 10) || 1); els.optHeaderRow.value = state.headerRow; reparseFile(); };

// --- Étape 2 : table cible ---
async function loadTables() {
  try {
    const tables = (await grist.docApi.listTables()).slice().sort((a, b) => a.localeCompare(b, 'fr', {sensitivity: 'base'}));
    els.targetTable.innerHTML = '<option value="">— choisir une table —</option>' + tables.map(t => `<option value="${esc(t)}">${esc(t)}</option>`).join('');
    if (state.targetTable && tables.includes(state.targetTable)) {
      els.targetTable.value = state.targetTable;
    } else if (state.targetTable) {
      setStatus(`La table précédemment configurée ("${state.targetTable}") n'existe plus (renommée ou supprimée ?). Sélectionnez la table cible.`, 'error');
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
  } else {
    try {
      state.tableColumns = await loadTableSchema(state.targetTable);
    } catch (e) {
      setStatus(`Impossible de lire les colonnes de "${state.targetTable}" : ${e.message}`, 'error');
      return;
    }
  }
  if (state.headers.length) { renderTargetMapping(); renderStatusColumnSelect(); }
  saveConfig();
}

function columnLabel(c) { return `${c.label} (${c.type})`; }

function parseRefType(type) {
  const m = /^(Ref|RefList):(.+)$/.exec(type || '');
  return m ? {isList: m[1] === 'RefList', table: m[2]} : null;
}

async function loadTableSchema(tableId) {
  // Principal : métadonnées (_grist_Tables / _grist_Tables_column) pour connaître le type réel.
  try {
    const tablesMeta = await grist.docApi.fetchTable('_grist_Tables');
    const idx = tablesMeta.tableId.indexOf(tableId);
    if (idx === -1) throw new Error(`table "${tableId}" introuvable dans les métadonnées`);
    const tableRowId = tablesMeta.id[idx];
    const colsMeta = await grist.docApi.fetchTable('_grist_Tables_column');
    const cols = [];
    for (let i = 0; i < colsMeta.id.length; i++) {
      if (colsMeta.parentId[i] !== tableRowId) continue;
      if (colsMeta.isFormula && colsMeta.isFormula[i]) continue; // colonne formule : pas une cible d'écriture
      const colId = colsMeta.colId[i];
      if (colId === 'manualSort') continue;
      cols.push({colId, label: (colsMeta.label && colsMeta.label[i]) || colId, type: (colsMeta.type && colsMeta.type[i]) || 'Any'});
    }
    if (cols.length) return cols;
    throw new Error('aucune colonne trouvée via les métadonnées');
  } catch (e) {
    console.warn('[import-fichier] métadonnées illisibles, repli sur fetchTable :', e.message);
  }
  const data = await grist.docApi.fetchTable(tableId);
  const cols = Object.keys(data).filter(k => k !== 'id' && k !== 'manualSort').map(colId => ({colId, label: colId, type: 'Any'}));
  if (!cols.length) throw new Error(`la table "${tableId}" ne renvoie aucune colonne`);
  return cols;
}

// --- Étape 3 : colonnes du fichier à importer ---
function renderColumns() {
  els.colsList.innerHTML = '';
  state.headers.forEach((h, n) => {
    const id = 'col_' + n;
    const group = document.createElement('div');
    group.className = 'fr-checkbox-group';
    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.id = id;
    cb.checked = state.selectedCols.includes(h);
    cb.onchange = () => {
      if (cb.checked) { if (!state.selectedCols.includes(h)) addCol(h); }
      else { const i = state.selectedCols.indexOf(h); if (i !== -1) removeColAt(i); }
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
  els.counter.textContent = `${state.selectedCols.length} sélectionnée(s) sur ${state.headers.length}`;
}

els.btnCheckAll.onclick = () => { state.headers.forEach(h => { if (!state.selectedCols.includes(h)) addCol(h); }); renderColumns(); renderTargetMapping(); saveConfig(); };
els.btnCheckNone.onclick = () => { state.selectedCols = []; state.targetColumns = []; state.keyFlags = []; state.scopeFlags = []; state.refMatchColumns = []; renderColumns(); renderTargetMapping(); saveConfig(); };
els.btnCheckMatching.onclick = () => {
  if (!state.tableColumns.length) { setStatus('Choisissez d\'abord la table cible (étape 2).', 'error'); return; }
  state.headers.forEach(h => {
    if (state.selectedCols.includes(h)) return;
    const n = normalize(h);
    if (state.tableColumns.some(c => normalize(c.label) === n || normalize(c.colId) === n)) addCol(h);
  });
  renderColumns(); renderTargetMapping(); saveConfig();
};

// --- Étape 4 : appairage ---
function renderStatusColumnSelect() {
  els.statusColumn.innerHTML = '<option value="">— aucune —</option>'
    + state.tableColumns.map(c => `<option value="${esc(c.colId)}">${esc(columnLabel(c))}</option>`).join('');
  if (state.statusColumn && state.tableColumns.some(c => c.colId === state.statusColumn)) {
    els.statusColumn.value = state.statusColumn;
  } else {
    const guess = state.tableColumns.find(c => /obsol|actif|statut/i.test(c.colId) || /obsol|actif|statut/i.test(c.label));
    state.statusColumn = guess ? guess.colId : '';
    els.statusColumn.value = state.statusColumn;
  }
}
els.statusColumn.onchange = () => { state.statusColumn = els.statusColumn.value; saveConfig(); };
els.upsertEnabled.onchange = () => { state.upsertEnabled = els.upsertEnabled.checked; saveConfig(); };
els.markObsolete.onchange = () => {
  state.markObsolete = els.markObsolete.checked;
  els.obsoleteOptions.style.display = state.markObsolete ? '' : 'none';
  renderTargetMapping();
  saveConfig();
};
els.thresholdPct.onchange = () => {
  const v = parseFloat(els.thresholdPct.value);
  state.thresholdPct = isNaN(v) ? 30 : Math.min(100, Math.max(0, v));
  els.thresholdPct.value = state.thresholdPct;
  saveConfig();
};

function checkboxGroup(id, label, checked, title, onchange) {
  const g = document.createElement('div');
  g.className = 'fr-checkbox-group';
  const cb = document.createElement('input');
  cb.type = 'checkbox'; cb.id = id; cb.checked = checked; cb.title = title;
  cb.onchange = () => onchange(cb.checked);
  const l = document.createElement('label');
  l.className = 'fr-label'; l.setAttribute('for', id); l.textContent = label;
  g.append(cb, l);
  return g;
}

async function renderTargetMapping() {
  els.mapList.innerHTML = '';
  if (!state.targetTable || !state.tableColumns.length) {
    els.mapList.innerHTML = '<div class="hint">Choisissez la table cible (étape 2).</div>';
    return;
  }
  if (!state.selectedCols.length) {
    els.mapList.innerHTML = '<div class="hint">Cochez des colonnes à l\'étape 3 pour faire apparaître l\'appairage ici.</div>';
    return;
  }
  padArrays();
  const options = '<option value="">— ne pas importer —</option>'
    + state.tableColumns.map(c => `<option value="${esc(c.colId)}">${esc(columnLabel(c))}</option>`).join('');

  state.selectedCols.forEach((srcCol, idx) => {
    if (state.targetColumns[idx] === undefined) {
      const nSrc = normalize(srcCol);
      const guess = state.tableColumns.find(c => normalize(c.label) === nSrc || normalize(c.colId) === nSrc)
        || state.tableColumns.find(c => nSrc && (normalize(c.label).includes(nSrc) || nSrc.includes(normalize(c.label))) && normalize(c.label));
      state.targetColumns[idx] = guess ? guess.colId : '';
    }
  });

  const neededRefTables = new Set();
  state.selectedCols.forEach((_, idx) => {
    const col = state.tableColumns.find(c => c.colId === state.targetColumns[idx]);
    const ref = col && parseRefType(col.type);
    if (ref) neededRefTables.add(ref.table);
  });
  for (const t of neededRefTables) {
    if (!state.refSchemaCache[t]) {
      try { state.refSchemaCache[t] = await loadTableSchema(t); } catch (e) { state.refSchemaCache[t] = []; }
    }
  }

  els.mapList.innerHTML = '';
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
      state.refMatchColumns[idx] = undefined;
      renderTargetMapping();
      saveConfig();
    };
    selGroup.appendChild(sel);
    row.append(src, selGroup,
      checkboxGroup('key_' + idx, 'clé', !!state.keyFlags[idx], 'Fait partie de la clé d\'identification de la ligne', v => { state.keyFlags[idx] = v; saveConfig(); }));
    if (state.markObsolete) {
      row.append(checkboxGroup('scope_' + idx, 'périmètre', !!state.scopeFlags[idx],
        'Les lignes de la table dont cette valeur figure dans le fichier forment le périmètre du marquage obsolète', v => { state.scopeFlags[idx] = v; saveConfig(); }));
    }

    const targetCol = state.tableColumns.find(c => c.colId === state.targetColumns[idx]);
    const ref = targetCol && parseRefType(targetCol.type);
    if (ref) {
      const refCols = state.refSchemaCache[ref.table] || [];
      if (state.refMatchColumns[idx] === undefined) {
        const nSrc = normalize(srcCol);
        const guess = refCols.find(c => normalize(c.label) === nSrc || normalize(c.colId) === nSrc)
          || refCols.find(c => /code|uai/i.test(c.colId) || /code|uai/i.test(c.label));
        state.refMatchColumns[idx] = guess ? guess.colId : '';
      }
      const matchGroup = document.createElement('div');
      matchGroup.className = 'fr-select-group ref-match';
      const matchSel = document.createElement('select');
      matchSel.className = 'fr-select';
      matchSel.title = `Colonne de "${ref.table}" utilisée pour retrouver la ligne correspondante`;
      matchSel.innerHTML = '<option value="">— correspond à l\'id de ligne —</option>'
        + refCols.map(c => `<option value="${esc(c.colId)}">${esc(columnLabel(c))}</option>`).join('');
      matchSel.value = state.refMatchColumns[idx] || '';
      matchSel.onchange = () => { state.refMatchColumns[idx] = matchSel.value; saveConfig(); };
      matchGroup.appendChild(matchSel);
      const hint = document.createElement('div');
      hint.className = 'hint';
      hint.textContent = `→ valeur recherchée dans "${ref.table}" via la colonne ci-dessus`;
      row.append(matchGroup, hint);
    }
    els.mapList.appendChild(row);
  });
  saveConfig();
}

// --- Étape 5 : filtres sur le fichier ---
function distinctValues(col, limit) {
  const set = new Set();
  for (const r of state.rows) {
    const v = r[col];
    if (v !== '' && v != null) { set.add(String(v)); if (set.size > limit) return null; }
  }
  return [...set].sort((a, b) => a.localeCompare(b, 'fr'));
}

function renderFilters() {
  els.filtersList.innerHTML = '';
  state.filters.forEach((f, i) => els.filtersList.appendChild(filterRow(f, i)));
  els.btnAddFilter.disabled = state.filters.length >= MAX_FILTERS;
  updateFilterCount();
}

function updateFilterCount() {
  const n = applyFilters(state.rows, state.filters).length;
  els.filterCount.textContent = state.filters.length
    ? `${n} ligne(s) sur ${state.rows.length} après filtres.` : '';
}

function filterRow(f, index) {
  const wrap = document.createElement('div');
  const row = document.createElement('div');
  row.className = 'row';

  const colGroup = document.createElement('div');
  colGroup.className = 'fr-select-group';
  const colSel = document.createElement('select');
  colSel.className = 'fr-select';
  colSel.innerHTML = state.headers.map(h => `<option value="${esc(h)}" ${h === f.col ? 'selected' : ''}>${esc(h)}</option>`).join('');
  if (!f.col) f.col = state.headers[0];
  colSel.value = f.col;
  colSel.onchange = () => { f.col = colSel.value; saveConfig(); renderFilters(); };
  colGroup.appendChild(colSel);

  const opGroup = document.createElement('div');
  opGroup.className = 'fr-select-group op';
  const opSel = document.createElement('select');
  opSel.className = 'fr-select';
  opSel.innerHTML = OPERATORS.map(o => `<option value="${o.v}" ${o.v === f.op ? 'selected' : ''}>${esc(o.label)}</option>`).join('');
  if (!f.op) f.op = 'in';
  opSel.value = f.op;
  opSel.onchange = () => { f.op = opSel.value; saveConfig(); updateFilterCount(); };
  opGroup.appendChild(opSel);

  const valGroup = document.createElement('div');
  valGroup.className = 'fr-input-group';
  const valInput = document.createElement('input');
  valInput.className = 'fr-input';
  valInput.type = 'text';
  valInput.value = f.val || '';
  valInput.placeholder = 'valeur';
  valInput.oninput = () => { f.val = valInput.value; saveConfig(); updateFilterCount(); };
  valGroup.appendChild(valInput);

  const rm = document.createElement('button');
  rm.type = 'button';
  rm.className = 'fr-btn fr-btn--tertiary-no-outline fr-btn--sm rm';
  rm.textContent = '✕';
  rm.title = 'Supprimer ce filtre';
  rm.onclick = () => { state.filters.splice(index, 1); saveConfig(); renderFilters(); };

  row.append(colGroup, opGroup, valGroup, rm);
  wrap.appendChild(row);
  const dv = distinctValues(f.col, 40);
  if (dv && dv.length) {
    const h = document.createElement('div');
    h.className = 'hint';
    h.textContent = 'Valeurs présentes dans cette colonne : ' + dv.slice(0, 15).join(' | ') + (dv.length > 15 ? ' …' : '');
    wrap.appendChild(h);
  }
  return wrap;
}

els.btnAddFilter.onclick = () => {
  if (state.filters.length >= MAX_FILTERS || !state.headers.length) return;
  state.filters.push({col: state.headers[0], op: 'in', val: ''});
  saveConfig();
  renderFilters();
};

// --- Résolution des colonnes Référence / Référence multiple ---
async function buildRefResolvers(pairs) {
  const resolvers = {};
  const cache = {};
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
      const byKey = new Map();
      const byLoose = new Map(); // clé souple -> id, ou null si plusieurs lignes la partagent
      const rev = new Map();
      for (let i = 0; i < ids.length; i++) {
        byKey.set(keyOf(values[i]), ids[i]);
        const lk = looseKeyOf(values[i]);
        byLoose.set(lk, byLoose.has(lk) && byLoose.get(lk) !== ids[i] ? null : ids[i]);
        rev.set(ids[i], values[i]);
      }
      const samples = [...new Set(values.filter(v => v != null && v !== '').map(String))].slice(0, 5);
      cache[cacheKey] = {byKey, byLoose, rev, samples};
    }
    const {byKey, byLoose, rev, samples} = cache[cacheKey];
    const resolver = {isList: ref.isList, unresolved: 0, missing: new Set(), table: ref.table, matchCol: matchCol || 'id', targetSamples: samples};
    const find = (v) => {
      const id = byKey.get(keyOf(v));
      if (id !== undefined) return id;
      const loose = byLoose.get(looseKeyOf(v));
      return loose == null ? undefined : loose;
    };
    const miss = (v) => { resolver.unresolved++; if (resolver.missing.size < 5) resolver.missing.add(String(v)); };
    // Renvoie la valeur à écrire ; une valeur non trouvée est signalée par
    // {value, unresolved: true} pour que la mise à jour conserve la valeur actuelle.
    resolver.resolve = (raw) => {
      if (raw == null || raw === '') return ref.isList ? ['L'] : 0;
      const whole = find(raw);
      if (whole !== undefined) return ref.isList ? ['L', whole] : whole;
      if (ref.isList) {
        const out = [];
        let bad = false;
        String(raw).split(/[;,|]/).map(s => s.trim()).filter(Boolean).forEach(part => {
          const id = find(part);
          if (id === undefined) { miss(part); bad = true; } else out.push(id);
        });
        return bad ? {value: ['L', ...out], unresolved: true} : ['L', ...out];
      }
      miss(raw);
      return {value: 0, unresolved: true};
    };
    resolver.label = (v) => {
      if (Array.isArray(v)) return v.filter(x => x !== 'L').map(id => rev.has(id) ? rev.get(id) : id).join(', ');
      return rev.has(v) ? rev.get(v) : v;
    };
    resolvers[p.targetId] = resolver;
  }
  return resolvers;
}

function unresolvedReport(resolvers) {
  return Object.entries(resolvers).filter(([, r]) => r.unresolved > 0).map(([t, r]) =>
    `${t} (${r.unresolved}) : valeurs du fichier ${[...r.missing].map(v => `« ${v} »`).join(', ')}` +
    ` ; valeurs de ${r.table}.${r.matchCol} ${r.targetSamples.map(v => `« ${v} »`).join(', ') || '(colonne vide)'}`);
}

// --- Étape 7 : analyse (aucune écriture) ---
function currentPairs() {
  padArrays();
  return state.selectedCols
    .map((srcCol, idx) => ({srcCol, targetId: state.targetColumns[idx], isKey: !!state.keyFlags[idx], isScope: state.markObsolete && !!state.scopeFlags[idx]}))
    .filter(p => p.targetId);
}

els.btnAnalyze.onclick = async () => {
  invalidatePlan();
  if (!state.rows.length) { setStatus('Sélectionnez d\'abord un fichier (étape 1).', 'error'); return; }
  if (!state.targetTable) { setStatus('Choisissez une table cible (étape 2).', 'error'); return; }
  const pairs = currentPairs();
  if (!pairs.length) { setStatus('Associez au moins une colonne du fichier à une colonne de la table (étape 4).', 'error'); return; }
  if (state.upsertEnabled && !pairs.some(p => p.isKey)) { setStatus('Cochez au moins une colonne « clé » (étape 4), ou désactivez la mise à jour incrémentale (étape 6).', 'error'); return; }
  if (state.upsertEnabled && state.markObsolete && !state.statusColumn) { setStatus('Choisissez la colonne de statut pour marquer les lignes obsolètes (étape 6).', 'error'); return; }
  const rows = applyFilters(state.rows, state.filters);
  if (!rows.length) { setStatus('Aucune ligne du fichier ne passe les filtres.', 'error'); return; }

  els.btnAnalyze.disabled = true;
  setStatus('Analyse en cours...');
  try {
    const colTypeById = {};
    state.tableColumns.forEach(c => { colTypeById[c.colId] = c.type; });
    const resolvers = await buildRefResolvers(pairs);
    const existing = state.upsertEnabled ? await grist.docApi.fetchTable(state.targetTable) : {id: []};
    const plan = buildPlan({
      rows, pairs, resolvers, existing, colTypeById,
      statusColumn: state.statusColumn, upsertEnabled: state.upsertEnabled,
      markObsolete: state.markObsolete, thresholdPct: state.thresholdPct,
    });
    plan.unresolved = unresolvedReport(resolvers);
    plan.sourceRows = rows.length;
    state.pending = {plan, table: state.targetTable, statusType: colTypeById[state.statusColumn]};
    setStatus('');
    renderPlan(plan);
  } catch (e) {
    setStatus(`Échec de l'analyse : ${e.message}`, 'error');
  } finally {
    els.btnAnalyze.disabled = false;
  }
};

function renderPlan(plan) {
  const li = [];
  li.push(`<li><strong>${plan.sourceRows}</strong> ligne(s) du fichier retenue(s)</li>`);
  li.push(`<li><strong>${plan.adds.length}</strong> à ajouter</li>`);
  if (plan.upsert) {
    li.push(`<li><strong>${plan.updates.length}</strong> à mettre à jour (valeurs modifiées), ${plan.unchanged} inchangée(s)</li>`);
    if (plan.markObsolete) li.push(`<li><strong>${plan.obsoleteIds.length}</strong> à marquer obsolète(s) sur ${plan.scopeCount} ligne(s) du périmètre` + (plan.alreadyObsolete ? ` (${plan.alreadyObsolete} déjà obsolète(s))` : '') + '</li>');
    if (plan.dupes) li.push(`<li>${plan.dupes} doublon(s) de clé dans le fichier ignoré(s) (dernière occurrence retenue)</li>`);
    if (plan.noKey) li.push(`<li>${plan.noKey} ligne(s) du fichier sans valeur de clé ignorée(s)</li>`);
    if (plan.existingDupKeys) li.push(`<li>${plan.existingDupKeys} clé(s) en double déjà présentes dans la table : seule la dernière ligne de chaque clé est mise à jour</li>`);
    if (plan.existingNoKey) li.push(`<li>${plan.existingNoKey} ligne(s) de la table sans valeur de clé : jamais modifiée(s)</li>`);
  }
  const warns = [];
  if (plan.unresolved && plan.unresolved.length) warns.push(`Référence(s) non trouvée(s) — vide(s) pour les lignes ajoutées, valeur actuelle conservée pour les lignes mises à jour :\n${plan.unresolved.join('\n')}`);
  const inv = Object.entries(plan.invalid);
  if (inv.length) warns.push(`Valeur(s) non convertible(s), laissée(s) vide(s) : ${inv.map(([c, n]) => `${c} (${n})`).join(', ')}.`);
  if (plan.markObsolete && plan.scopeIsWholeTable) warns.push('Aucune colonne « périmètre » cochée : toute la table est concernée par le marquage obsolète.');

  let html = `<div class="${alertClass('info')}"><ul>${li.join('')}</ul></div>`;
  if (plan.obsoleteSamples.length) {
    html += `<div class="samples">Exemples de lignes à marquer obsolètes : ${plan.obsoleteSamples.map(esc).join(' ; ')}${plan.obsoleteIds.length > plan.obsoleteSamples.length ? ' …' : ''}</div>`;
  }
  if (warns.length) html += `<div class="${alertClass('warn')}">${warns.map(esc).join('\n')}</div>`;
  if (plan.overThreshold) {
    html += `<div class="${alertClass('error')}">Seuil de sécurité dépassé : ${plan.obsoleteIds.length} ligne(s) sur ${plan.scopeCount} du périmètre (plus de ${state.thresholdPct} %), ou fichier sans aucune ligne exploitable. Vérifiez qu'il s'agit du bon fichier, complet, et du bon périmètre.</div>
      <div class="fr-checkbox-group"><input type="checkbox" id="planConfirm"><label class="fr-label" for="planConfirm">Je confirme ce marquage obsolète</label></div>`;
  }
  const nothing = !plan.adds.length && !plan.updates.length && !plan.obsoleteIds.length;
  html += `<div class="toolbar">
      <button class="fr-btn" id="btnWrite" type="button" ${(plan.overThreshold || nothing) ? 'disabled' : ''}>${nothing ? 'Rien à écrire' : 'Écrire dans Grist'}</button>
      <button class="fr-btn fr-btn--tertiary-no-outline" id="btnCancelPlan" type="button">Annuler</button>
    </div>`;
  els.plan.innerHTML = html;
  const confirm = $('planConfirm');
  if (confirm) confirm.onchange = () => { $('btnWrite').disabled = !confirm.checked || nothing; };
  $('btnWrite').onclick = executePending;
  $('btnCancelPlan').onclick = () => { invalidatePlan(); setStatus(''); };
}

// --- Écriture du plan validé ---
async function executePending() {
  const pending = state.pending;
  if (!pending) return;
  const {plan, table, statusType} = pending;
  $('btnWrite').disabled = true;
  els.btnAnalyze.disabled = true;
  const BATCH = 500;
  try {
    for (let i = 0; i < plan.adds.length; i += BATCH) {
      const chunk = plan.adds.slice(i, i + BATCH);
      const cols = {};
      Object.keys(chunk[0]).forEach(c => { cols[c] = chunk.map(f => f[c]); });
      await grist.docApi.applyUserActions([['BulkAddRecord', table, new Array(chunk.length).fill(null), cols]]);
      setStatus(`Ajout... ${Math.min(i + BATCH, plan.adds.length)} / ${plan.adds.length}`);
    }
    for (let i = 0; i < plan.updates.length; i += BATCH) {
      const chunk = plan.updates.slice(i, i + BATCH);
      const cols = {};
      Object.keys(chunk[0].fields).forEach(c => { cols[c] = chunk.map(u => u.fields[c]); });
      await grist.docApi.applyUserActions([['BulkUpdateRecord', table, chunk.map(u => u.id), cols]]);
      setStatus(`Mise à jour... ${Math.min(i + BATCH, plan.updates.length)} / ${plan.updates.length}`);
    }
    if (plan.obsoleteIds.length) {
      const obsVal = statusValueFor(true, statusType);
      for (let i = 0; i < plan.obsoleteIds.length; i += BATCH) {
        const ids = plan.obsoleteIds.slice(i, i + BATCH);
        await grist.docApi.applyUserActions([['BulkUpdateRecord', table, ids, {[state.statusColumn]: ids.map(() => obsVal)}]]);
        setStatus(`Marquage obsolète... ${Math.min(i + BATCH, plan.obsoleteIds.length)} / ${plan.obsoleteIds.length}`);
      }
    }
    const parts = [`${plan.adds.length} ajoutée(s)`];
    if (plan.upsert) parts.push(`${plan.updates.length} mise(s) à jour`, `${plan.unchanged} inchangée(s)`);
    if (plan.obsoleteIds.length) parts.push(`${plan.obsoleteIds.length} marquée(s) obsolète(s)`);
    state.pending = null;
    els.plan.innerHTML = '';
    const warn = (plan.unresolved && plan.unresolved.length) || Object.keys(plan.invalid).length;
    setStatus(`Import terminé dans "${table}" : ${parts.join(', ')}.` + (warn ? '\nDes valeurs n\'ont pas pu être résolues ou converties : voir l\'analyse précédente.' : ''), warn ? 'warn' : 'ok');
  } catch (e) {
    setStatus(`Échec de l'écriture dans Grist : ${e.message}\nL'écriture a pu être partielle : relancez une analyse pour voir ce qui reste à faire.`, 'error');
    els.btnAnalyze.disabled = false;
    return;
  }
  els.btnAnalyze.disabled = false;
}

// --- Initialisation ---
grist.ready({requiredAccess: 'full'});
loadConfig().then(async () => {
  await loadTables();
  if (state.selectedCols.length || state.targetTable) {
    setStatus('Configuration restaurée. Sélectionnez le fichier à importer (étape 1).', 'info');
  }
});
