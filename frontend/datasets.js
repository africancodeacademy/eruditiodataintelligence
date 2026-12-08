(() => {
  // Keep dynamically created dropdowns ordered without changing their values.
  const dropdownCollator = new Intl.Collator('en', {sensitivity:'base',numeric:true});
  const sortDropdown = select => {
    if (select.closest('.record-calendar')) return;
    const value = select.value;
    const index = select.selectedIndex;
    const sortGroup = parent => {
      const options = [...parent.children].filter(node => node.tagName === 'OPTION');
      const prompts = options.filter(option => option.value === '' || option.disabled);
      const actions = options.filter(option => option.value === '__new__');
      const choices = options.filter(option => !prompts.includes(option) && !actions.includes(option)).sort((a,b)=>dropdownCollator.compare(a.textContent.trim(),b.textContent.trim()));
      const ordered = [...prompts,...choices,...actions];
      if (ordered.some((option,position)=>option !== options[position])) ordered.forEach(option=>parent.append(option));
    };
    sortGroup(select);
    select.querySelectorAll('optgroup').forEach(sortGroup);
    if (index === -1) select.selectedIndex = -1;
    else select.value = value;
  };
  const sortDropdowns = () => document.querySelectorAll('select').forEach(sortDropdown);
  const dropdownObserver = new MutationObserver(sortDropdowns);
  dropdownObserver.observe(document.documentElement,{childList:true,subtree:true,characterData:true});
  sortDropdowns();
  let selected = '';
  let datasets = [];
  const selector = document.createElement('select');
  selector.id = 'datasetSelector';
  selector.setAttribute('aria-label', 'Selected dataset');
  selector.disabled = true;
  const workspace = document.querySelector('.workspace');
  const picker = document.createElement('label');
  picker.className = 'dataset-picker';
  picker.textContent = 'Dataset';
  picker.append(selector);
  const loading = document.createElement('span');
  loading.id = 'datasetLoadingProgress';
  loading.hidden = true;
  loading.setAttribute('role', 'status');
  loading.setAttribute('aria-live', 'polite');
  picker.append(loading);
  const refreshDataset = document.createElement('button');
  refreshDataset.id = 'refreshDatasetBtn';
  refreshDataset.type = 'button';
  refreshDataset.className = 'icon-btn dataset-refresh-button';
  refreshDataset.innerHTML = '<svg aria-hidden="true" viewBox="0 0 24 24" fill="currentColor"><path d="M17.65 6.35A7.95 7.95 0 0 0 12 4a8 8 0 1 0 7.93 9h-2.02A6 6 0 1 1 12 6c1.66 0 3.14.69 4.22 1.78L13 11h7V4l-2.35 2.35z"/></svg>';
  refreshDataset.setAttribute('aria-label', 'Refresh selected dataset');
  refreshDataset.title = 'Refresh selected dataset';
  refreshDataset.onclick = () => window.load();
  picker.append(refreshDataset);
  let loadingTimer;
  window.showDatasetLoading = (percent, failed = false) => {
    clearTimeout(loadingTimer);
    loading.hidden = false;
    loading.textContent = failed ? 'Loading failed' : percent === 100 ? 'Loaded 100%' : `Loading ${percent}%`;
    loading.dataset.failed = String(failed);
    picker.setAttribute('aria-busy', String(!failed && percent < 100));
    refreshDataset.disabled = !failed && percent < 100;
    if (percent === 100 && !failed) loadingTimer = setTimeout(() => { loading.hidden = true; }, 1500);
  };
  document.querySelector('.welcome').before(picker);
  const deleteDatasetButton = document.createElement('button');
  deleteDatasetButton.type = 'button';
  deleteDatasetButton.id = 'deleteDatasetBtn';
  deleteDatasetButton.className = 'secondary-btn danger';
  deleteDatasetButton.textContent = 'Delete dataset';
  const renameDatasetButton = document.createElement('button');
  renameDatasetButton.type = 'button';
  renameDatasetButton.id = 'renameDatasetBtn';
  renameDatasetButton.className = 'secondary-btn';
  renameDatasetButton.textContent = 'Rename';
  renameDatasetButton.setAttribute('aria-label', 'Rename selected dataset');
  renameDatasetButton.disabled = true;
  picker.append(renameDatasetButton);
  const status = document.createElement('p');
  status.id = 'datasetStatus';
  status.setAttribute('role', 'status');
  picker.after(status);
  const readJSON = async (url, options) => {
    const response = await fetch(url, options);
    const body = await response.text();
    let result;
    try {
      result = body ? JSON.parse(body) : null;
    } catch {
      const endpoint = new URL(url, location.origin).pathname;
      const detail = body.trim().slice(0, 200);
      if (!response.ok) {
        throw Error(`${endpoint} failed (${response.status})${detail ? `: ${detail}` : ''}`);
      }
      throw Error(`${endpoint} returned an invalid response (${response.status})`);
    }
    if (!response.ok) {
      const detail = typeof result?.detail === 'string' ? result.detail : '';
      const endpoint = new URL(url, location.origin).pathname;
      throw Error(`${endpoint} failed (${response.status})${detail ? `: ${detail}` : ''}`);
    }
    return result;
  };
  window.selectedDataset = () => selected;
  window.datasetName = () => datasets.find(dataset => dataset.id === selected)?.name || '';
  window.datasetUrl = (path, id = selected) => {
    const url = new URL(path, location.origin);
    url.searchParams.set('dataset_id', id);
    return url.pathname + url.search;
  };
  window.datasetRequest = async (path, options, id) => {
    await window.datasetReady;
    const datasetId = id || selected;
    if (!datasetId) throw Error('Create a dataset first.');
    return readJSON(window.datasetUrl(path, datasetId), options);
  };
  const renderSelector = () => {
    const user = window.authUser;
    renameDatasetButton.hidden = user?.role === 'data_capturer';
    renameDatasetButton.disabled = !selected || !datasets.some(dataset => dataset.id === selected);
    const assignedIds = user?.assigned_dataset_ids || (user?.assigned_dataset_id ? [user.assigned_dataset_id] : []);
    const available = user?.role === 'data_capturer'
      ? datasets.filter(dataset => assignedIds.includes(dataset.id))
      : datasets;
    selector.replaceChildren(...available.map(dataset => new Option(dataset.name, dataset.id)));
    selector.value = selected;
    selector.disabled = !available.length || (user?.role === 'data_capturer' && available.length < 2);
    if (!available.length) selector.replaceChildren(new Option('No datasets available', ''));
    picker.hidden = user?.role === 'data_capturer' && available.length < 2;
    document.querySelector('.breadcrumbs strong').textContent = window.datasetName() || 'No datasets';
    workspace.querySelector('b').textContent = window.datasetName() || 'No datasets';
    workspace.querySelector('small').textContent = 'Selected dataset';
  };
  const changeDataset = id => {
    if (id === selected) return;
    if (window.authUser?.role === 'data_capturer') {
      const assigned = window.authUser.assigned_dataset_ids || [window.authUser.assigned_dataset_id].filter(Boolean);
      if (!assigned.includes(id)) return;
    }
    selected = id;
    renderSelector();
    if (id) localStorage.setItem('eruditio.dataset', id);
    else localStorage.removeItem('eruditio.dataset');
    document.dispatchEvent(new CustomEvent('datasetchange'));
  };
  window.datasetReady = readJSON('/api/datasets').then(items => {
    datasets = items;
    const assignedIds = window.authUser?.role === 'data_capturer'
      ? (window.authUser.assigned_dataset_ids || [window.authUser.assigned_dataset_id].filter(Boolean)).filter(id => items.some(item => item.id === id))
      : [];
    const saved = localStorage.getItem('eruditio.dataset');
    selected = assignedIds.includes(saved) ? saved : assignedIds[0] || (items.some(item => item.id === saved) ? saved : items[0]?.id || '');
    if (!selected) localStorage.removeItem('eruditio.dataset');
    renderSelector();
  }).catch(error => {
    console.error('Could not load datasets', error);
    status.textContent = 'Could not load datasets. Refresh to try again.';
    throw error;
  });
  document.addEventListener('authuserchange', event => {
    const user = event.detail?.user;
    if (user?.role !== 'data_capturer') return;
    window.datasetReady.then(() => {
      const assignedIds = (user.assigned_dataset_ids || [user.assigned_dataset_id].filter(Boolean)).filter(id => datasets.some(dataset => dataset.id === id));
      if (!assignedIds.length) return;
      const saved = localStorage.getItem('eruditio.dataset');
      const next = assignedIds.includes(saved) ? saved : assignedIds[0];
      if (selected !== next) {
        selected = next;
        localStorage.setItem('eruditio.dataset', selected);
        document.dispatchEvent(new CustomEvent('datasetchange'));
      }
      renderSelector();
    }).catch(() => {});
  });
  const renameDialog = document.createElement('dialog');
  renameDialog.className = 'dataset-rename-dialog';
  renameDialog.setAttribute('aria-labelledby', 'renameDatasetTitle');
  renameDialog.innerHTML = '<form><h2 id="renameDatasetTitle">Rename dataset</h2><label for="renameDatasetName">Dataset name</label><input id="renameDatasetName" name="name" maxlength="120" required autocomplete="off"><p class="rename-error" role="alert"></p><div class="editor-actions"><button type="button" class="secondary-btn" data-rename-cancel>Cancel</button><button type="submit" class="primary-btn">Save name</button></div></form>';
  document.body.append(renameDialog);
  const renameForm = renameDialog.querySelector('form');
  const renameInput = renameDialog.querySelector('input');
  const renameError = renameDialog.querySelector('.rename-error');
  const renameSave = renameDialog.querySelector('[type="submit"]');
  let renameTarget = null;
  renameDialog.querySelector('[data-rename-cancel]').onclick = () => renameDialog.close();
  renameDatasetButton.onclick = async () => {
    await window.datasetReady;
    const target = datasets.find(dataset => dataset.id === selected);
    if (!target) return;
    renameTarget = target.id;
    renameInput.value = target.name;
    renameError.textContent = '';
    renameDialog.showModal();
    renameInput.focus();
    renameInput.select();
  };
  renameForm.onsubmit = async event => {
    event.preventDefault();
    const name = renameInput.value.trim();
    if (!name) { renameError.textContent = 'Enter a dataset name.'; renameInput.focus(); return; }
    if (renameSave.disabled) return;
    renameSave.disabled = true;
    renameError.textContent = '';
    try {
      const renamed = await readJSON(`/api/datasets/${encodeURIComponent(renameTarget)}`, {
        method: 'PUT', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({name}),
      });
      datasets = datasets.map(dataset => dataset.id === renamed.id ? renamed : dataset);
      renderSelector();
      document.querySelectorAll('select').forEach(dropdown => {
        for (const option of dropdown.options) {
          if (option.value === renamed.id) option.textContent = renamed.name;
        }
      });
      renameDialog.close();
      status.textContent = 'Dataset renamed.';
    } catch (error) { renameError.textContent = error.message; }
    finally { renameSave.disabled = false; }
  };
  selector.onchange = () => changeDataset(selector.value);
  deleteDatasetButton.onclick = async () => {
    await window.datasetReady;
    const deleteStatus = document.getElementById('datasetImportError');
    deleteStatus.textContent = '';
    const targetId = document.getElementById('importDataset')?.value || selected;
    if (!targetId || targetId === '__new__') { deleteStatus.textContent = 'Choose a dataset to delete.'; return; }
    const target = datasets.find(dataset => dataset.id === targetId);
    const name = target?.name || 'selected dataset';
    if (!await window.confirmActionInPage(`Delete dataset “${name}” and all its records? This cannot be undone.`, 'Delete dataset')) return;
    deleteDatasetButton.disabled = true;
    deleteDatasetButton.classList.add('is-deleting');
    try {
      await readJSON(`/api/datasets/${encodeURIComponent(targetId)}`, {method:'DELETE'});
      datasets = datasets.filter(dataset => dataset.id !== targetId);
      if (selected === targetId) changeDataset(datasets[0]?.id || '');
      else renderSelector();
      document.querySelectorAll('select').forEach(dropdown => {
        dropdown.querySelectorAll(`option[value="${CSS.escape(targetId)}"]`).forEach(option => option.remove());
        if (dropdown.id === 'importDataset') dropdown.value = selected || '__new__';
      });
      document.getElementById('newDatasetLabel').hidden = datasets.length > 0;
      await window.load();
    } catch (error) { deleteStatus.textContent = error.message; }
    finally {
      deleteDatasetButton.classList.remove('is-deleting');
      deleteDatasetButton.disabled = false;
    }
  };

  const splitNamesButton = document.createElement('button');
  splitNamesButton.type = 'button';
  splitNamesButton.className = 'secondary-btn';
  splitNamesButton.id = 'splitNamesBtn';
  splitNamesButton.textContent = 'Split names';
  document.getElementById('cleanBtn').after(splitNamesButton);
  splitNamesButton.onclick = async () => {
    await window.datasetReady;
    const datasetId = selected;
    window.openUtility('Split names', '<p id="splitNamesDataset"></p><p>The last word becomes the surname; preceding words remain in the name column. This applies to learner and facilitator names only where the surname is empty. Existing surnames are not overwritten. Single-word names are left unchanged.</p><p>For example: Mary Jane Smith becomes name <b>Mary Jane</b> and surname <b>Smith</b>. Compound surnames may need manual correction using Edit record.</p><p id="splitNamesStatus" role="status">Checking records...</p><div class="editor-actions"><button type="button" class="secondary-btn" id="cancelSplitNames">Cancel</button><button type="button" class="primary-btn" id="applySplitNames" disabled>Split names</button></div>', 'DATA QUALITY');
    document.getElementById('splitNamesDataset').textContent = `Selected dataset: ${window.datasetName()}`;
    document.getElementById('cancelSplitNames').onclick = () => document.getElementById('utilityModal').classList.add('hidden');
    const message = document.getElementById('splitNamesStatus');
    const applyButton = document.getElementById('applySplitNames');
    try {
      const preview = await window.datasetRequest('/api/records/split-names', undefined, datasetId);
      message.textContent = `${preview.records_to_split.toLocaleString()} records can be split: ${preview.learner_names.toLocaleString()} learner names and ${preview.facilitator_names.toLocaleString()} facilitator names. ${preview.single_word_names.toLocaleString()} single-word names will be left unchanged.`;
      applyButton.disabled = !preview.records_to_split;
    } catch (error) {
      console.error('Could not preview name splitting', error);
      message.textContent = `Could not check names: ${error.message}`;
    }
    applyButton.onclick = async () => {
      if (selected !== datasetId) return;
      applyButton.disabled = true;
      message.textContent = 'Splitting names...';
      try {
        const result = await window.datasetRequest('/api/records/split-names', {method: 'POST'}, datasetId);
        message.textContent = `Updated ${result.records_to_split.toLocaleString()} records: ${result.learner_names.toLocaleString()} learner names and ${result.facilitator_names.toLocaleString()} facilitator names split.`;
        document.getElementById('cancelSplitNames').textContent = 'Close';
        if (selected === datasetId) await window.load();
      } catch (error) {
        console.error('Could not split names', error);
        message.textContent = `Could not split names: ${error.message}`;
        applyButton.disabled = false;
      }
    };
  };

  const createDatasetButton = document.createElement('button');
  createDatasetButton.type = 'button';
  createDatasetButton.className = 'secondary-btn';
  createDatasetButton.id = 'createDatasetBtn';
  createDatasetButton.textContent = 'Create dataset';

  const createDatasetFlow = () => {
    const existingOptions = datasets.map(dataset => `<option value="${dataset.id}">${dataset.name.replaceAll('&','&amp;').replaceAll('<','&lt;')}</option>`).join('');
    window.openUtility('Create a dataset', `<form id="createDatasetForm" class="dataset-builder" novalidate>
      <p>Start with fields from an existing dataset or build a blank dataset from scratch.</p>
      <label>Dataset name<input id="builderDatasetName" maxlength="120" required placeholder="e.g. Community Programme 2026"></label>
      <fieldset><legend>Choose a template</legend><label class="builder-choice"><input type="radio" name="builderTemplate" value="existing" checked> Use fields from an existing dataset<select id="builderTemplateDataset">${existingOptions}</select></label><label class="builder-choice"><input type="radio" name="builderTemplate" value="blank"> Start from scratch</label></fieldset>
      <div id="builderFields"><p class="dataset-builder-status">Loading fields…</p></div>
      <div id="builderRecords" hidden></div><p id="builderError" class="dataset-builder-error" role="alert"></p>
      <div class="editor-actions"><button type="button" class="secondary-btn" id="builderCancel">Cancel</button><button type="submit" class="primary-btn">Create dataset</button></div>
    </form>`, 'DATASET SETUP');
    const form = document.getElementById('createDatasetForm');
    const fieldsBox = document.getElementById('builderFields');
    const recordsBox = document.getElementById('builderRecords');
    const error = document.getElementById('builderError');
    const fieldNames = () => [...fieldsBox.querySelectorAll('[data-field-name]')].map(input => input.value.trim()).filter(Boolean);
    const renderFields = (fields) => {
      fieldsBox.innerHTML = `<div class="dataset-builder-heading"><div><b>Fields</b><small>Choose the columns you want to capture.</small></div><button type="button" class="secondary-btn" id="addBuilderField">+ Add field</button></div><div class="builder-field-list"></div>`;
      const list = fieldsBox.querySelector('.builder-field-list');
      const addField = value => { const row=document.createElement('div'); row.className='builder-field-row'; row.innerHTML=`<input data-field-name maxlength="80" value="${String(value||'').replaceAll('"','&quot;')}" placeholder="Field name"><button type="button" class="text-link builder-remove-field">Remove</button>`; list.append(row); };
      fields.forEach(addField); fieldsBox.querySelector('#addBuilderField').onclick=()=>{ addField(''); renderRecords(); };
      fieldsBox.addEventListener('click', event => { if(event.target.matches('.builder-remove-field')) event.target.closest('.builder-field-row').remove(); });
    };
    const renderRecords = () => {
      const fields = fieldNames();
      recordsBox.hidden = false;
      recordsBox.innerHTML = `<div class="dataset-builder-heading"><div><b>Records</b><small>Add records manually. You can leave values blank.</small></div><button type="button" class="secondary-btn" id="addBuilderRecord">+ Add record</button></div><div class="builder-records"></div>`;
      const list = recordsBox.querySelector('.builder-records');
      const addRecord = () => { const row=document.createElement('div'); row.className='builder-record-row'; row.innerHTML=fields.map(field=>`<label>${field}<input data-record-field="${field.replaceAll('"','&quot;')}"></label>`).join('')+'<button type="button" class="text-link builder-remove-record">Remove</button>'; list.append(row); };
      addRecord(); recordsBox.querySelector('#addBuilderRecord').onclick=addRecord;
      recordsBox.addEventListener('click', event => { if(event.target.matches('.builder-remove-record')) event.target.closest('.builder-record-row').remove(); });
    };
    const loadTemplate = async () => { fieldsBox.innerHTML='<p class="dataset-builder-status">Loading fields…</p>'; recordsBox.hidden=true; if(document.querySelector('input[name="builderTemplate"]:checked').value==='blank'){ renderFields([]); return; } try { const rows=await window.datasetRequest('/api/records?limit=1',undefined,document.getElementById('builderTemplateDataset').value); const excluded=new Set(['id','dataset_id','import_id','validation_status','validation_errors','raw_json']); renderFields(Object.keys(rows[0]||{}).filter(key=>!excluded.has(key))); renderRecords(); } catch (e) { fieldsBox.innerHTML='<p class="dataset-builder-status">Could not load template fields.</p>'; } };
    document.querySelectorAll('input[name="builderTemplate"]').forEach(input=>input.addEventListener('change',loadTemplate));
    document.getElementById('builderTemplateDataset').addEventListener('change',loadTemplate);
    fieldsBox.addEventListener('change',()=>{ if(!recordsBox.hidden) renderRecords(); });
    document.getElementById('builderCancel').onclick=()=>document.getElementById('utilityModal').classList.add('hidden');
    form.onsubmit=async event=>{ event.preventDefault(); error.textContent=''; const name=document.getElementById('builderDatasetName').value.trim(); const fields=[...new Set(fieldNames())]; if(!name||!fields.length){error.textContent='Enter a dataset name and at least one field.';return;} const rows=[...document.querySelectorAll('.builder-record-row')].map(row=>Object.fromEntries([...row.querySelectorAll('[data-record-field]')].map(input=>[input.dataset.recordField,input.value.trim()]))); const submit=form.querySelector('button[type="submit"]'); submit.disabled=true; try { const dataset=await readJSON('/api/datasets',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name})}); datasets.push(dataset); for(const row of rows) await readJSON(window.datasetUrl('/api/records',dataset.id),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(row)}); changeDataset(dataset.id); document.getElementById('utilityModal').classList.add('hidden'); await window.load(); } catch(e){ error.textContent=e.message; submit.disabled=false; } };
    loadTemplate();
  };

  const importCard = document.querySelector('#importModal .modal-card');
  createDatasetButton.classList.add('import-create-dataset');
  createDatasetButton.onclick = () => {
    document.getElementById('importModal').classList.add('hidden');
    createDatasetFlow();
  };
  importCard.insertAdjacentHTML('beforeend', '<form id="datasetImportForm" novalidate><label class="import-dataset-choice">Import into dataset<select id="importDataset" aria-label="Import destination"></select></label><label id="newDatasetLabel" hidden>New dataset name<input id="newDatasetName" maxlength="120" placeholder="e.g. Financial Education 2026"></label><p>Choose an Excel workbook, review its column mapping, and import it. The temporary source file is deleted after processing.</p><p>AI can suggest mappings or troubleshoot errors using column headers and error details only. It never receives workbook rows and cannot guarantee an upload will succeed.</p><div id="columnMapping"></div><p id="datasetImportError" role="alert"></p><button id="submitDatasetImport" class="primary-btn" type="submit" disabled>Import workbook</button></form>');
  const importDatasetChoice = document.querySelector('.import-dataset-choice');
  importDatasetChoice.after(createDatasetButton);
  const importDatasetControls = document.createElement('div');
  importDatasetControls.className = 'import-dataset-controls';
  importDatasetChoice.before(importDatasetControls);
  importDatasetControls.append(importDatasetChoice, createDatasetButton);
  deleteDatasetButton.className = 'icon-btn danger';
  deleteDatasetButton.setAttribute('aria-label','Delete selected dataset');
  deleteDatasetButton.title = 'Delete selected dataset';
  deleteDatasetButton.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16M10 11v6m4-6v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg>';
  importDatasetChoice?.append(deleteDatasetButton);
  const progressDialog = document.createElement('dialog');
  progressDialog.className = 'import-progress-dialog';
  progressDialog.setAttribute('aria-labelledby', 'importProgressTitle');
  progressDialog.innerHTML = '<h2 id="importProgressTitle">Import progress</h2><p class="import-progress-file"></p><p class="import-progress-status" role="status" aria-live="polite"></p><progress class="import-progress-bar" max="100" aria-label="Rows checked"></progress><p class="import-progress-detail"></p><p class="import-progress-ai-result" role="status" aria-live="polite"></p><div class="import-progress-actions"><button type="button" class="import-progress-ai" hidden>Ask AI for help</button><button type="button" class="import-progress-retry" hidden>Check again</button><button type="button" class="import-progress-close">Continue in background</button></div>';
  document.body.append(progressDialog);
  const progressStatus = progressDialog.querySelector('.import-progress-status');
  const progressBar = progressDialog.querySelector('.import-progress-bar');
  const progressDetail = progressDialog.querySelector('.import-progress-detail');
  const progressClose = progressDialog.querySelector('.import-progress-close');
  const progressRetry = progressDialog.querySelector('.import-progress-retry');
  const progressAiButton = progressDialog.querySelector('.import-progress-ai');
  const progressAiResult = progressDialog.querySelector('.import-progress-ai-result');
  let progressVersion = 0;
  let progressTimer;
  const setProgress = (message, detail = '', percent = null) => {
    progressStatus.textContent = message;
    progressDetail.textContent = detail;
    if (percent === null) progressBar.removeAttribute('value');
    else progressBar.value = percent;
  };
  progressClose.addEventListener('click', () => progressDialog.close());
  const processingRequests = new Set();
  const startImportWorker = (id, datasetId) => {
    if (processingRequests.has(id)) return;
    processingRequests.add(id);
    // Do not await this long request: progress polling must stay independent.
    window.datasetRequest(`/api/imports/${encodeURIComponent(id)}/process`, {method: 'POST'}, datasetId)
      .catch(error => console.error('Import worker request interrupted; checking durable status', error))
      .finally(() => processingRequests.delete(id));
  };
  const monitorImport = async (id, datasetId, version) => {
    if (version !== progressVersion) return;
    clearTimeout(progressTimer);
    try {
      const result = await window.datasetRequest(`/api/imports/${encodeURIComponent(id)}`, undefined, datasetId);
      if (version !== progressVersion) return;
      progressRetry.hidden = true;
      progressAiButton.hidden = true;
      progressAiResult.textContent = '';
      if (result.status === 'completed') {
        setProgress('Import complete', `${result.valid_rows.toLocaleString()} valid rows; ${result.rejected_rows.toLocaleString()} rejected or duplicate rows.`, 100);
        progressClose.textContent = 'Close';
        if (window.selectedDataset() === datasetId) await window.load();
        return;
      }
      if (result.status === 'failed' || result.status === 'cancelled') {
        setProgress(result.status === 'failed' ? 'Import failed' : 'Import cancelled', result.error || (result.status === 'failed' ? 'No error details were provided.' : 'The import was stopped.'));
        progressClose.textContent = 'Close';
        if (result.status === 'failed') offerAiImportHelp('processing', result.error || 'Import processing failed.', preview?.columns || []);
        if (window.selectedDataset() === datasetId) await window.load();
        return;
      }
      if (!['queued', 'processing'].includes(result.status)) throw new Error(`Unknown import status: ${result.status}`);
      if (result.status === 'queued' || (result.worker_lock_until && Date.parse(result.worker_lock_until) <= Date.now())) {
        startImportWorker(id, datasetId);
      }
      const progress = result.progress;
      if (!progress) {
        setProgress('Progress unavailable', 'The durable worker has not reported progress yet. Check again shortly.');
        progressRetry.hidden = false;
        progressTimer = setTimeout(() => monitorImport(id, datasetId, version), 3000);
        return;
      }
      if (progress.phase === 'checking' && progress.total_rows > 0) {
        const percent = Math.floor(progress.processed_rows * 100 / progress.total_rows);
        setProgress(`Checking rows: ${percent}%`, `${progress.processed_rows.toLocaleString()} of ${progress.total_rows.toLocaleString()} rows checked.`, percent);
      } else if (progress.phase === 'saving') {
        setProgress('Saving records', 'Rows have been checked. The import is not complete until saving finishes.');
      } else if (result.status === 'queued' || progress.phase === 'queued') {
        setProgress('Starting import', 'Starting the workbook processor. Progress will update automatically.');
      } else {
        setProgress(progress.phase === 'uploading' ? 'Uploading workbook' : 'Reading workbook', 'Preparing the import.');
      }
      progressTimer = setTimeout(() => monitorImport(id, datasetId, version), 750);
    } catch (error) {
      if (version !== progressVersion) return;
      console.error('Could not check import progress', error);
      setProgress('Could not check import progress', `${error.message}. The import may still be running.`);
      progressRetry.hidden = false;
      offerAiImportHelp('processing', error, preview?.columns || []);
      progressTimer = setTimeout(() => monitorImport(id, datasetId, version), 3000);
    }
  };
  let file = null, preview = null, busy = false, previewVersion = 0, uploadJob = null;
  const destination = document.getElementById('importDataset');
  const errorBox = document.getElementById('datasetImportError');
  const submit = document.getElementById('submitDatasetImport');
  const maxImportSize = 15 * 1024 * 1024;
  const aiHelpButton = document.createElement('button');
  aiHelpButton.type = 'button';
  aiHelpButton.className = 'secondary-btn import-ai-help';
  aiHelpButton.hidden = true;
  const aiHelpResult = document.createElement('p');
  aiHelpResult.className = 'import-ai-help-result';
  aiHelpResult.setAttribute('role', 'status');
  aiHelpResult.setAttribute('aria-live', 'polite');
  errorBox.after(aiHelpButton, aiHelpResult);
  let aiHelpContext = null;
  const classifyImportError = (stage, error) => {
    const message = String(error?.message || error || '').toLowerCase();
    const status = Number(message.match(/\((?:http )?(\d{3})\)/i)?.[1]) || null;
    let category = 'other';
    if (/nosuchkey|object not found/.test(message)) category = 'storage_missing';
    else if ([401, 403].includes(status) || /compact jws|signature|invalid token|permission|unauthori[sz]ed/.test(message)) category = 'authorization';
    else if (status === 413 || /size limit|file size|too large|exceeded the allowed file size/.test(message)) category = 'file_size';
    else if (/network|fetch|connection|timed out|interrupted/.test(message)) category = 'network_error';
    else if (/workbook|excel|xlsx/.test(message)) category = 'invalid_workbook';
    else if (/mapping|column/.test(message)) category = 'invalid_mapping';
    else if (status >= 500) category = 'server_error';
    else if (/storage|supabase/.test(message)) category = 'storage_error';
    return {category, status};
  };
  const offerAiImportHelp = (stage, error = null, headers = []) => {
    const diagnostic = error ? classifyImportError(stage, error) : {category: 'none', status: null};
    aiHelpContext = {
      stage,
      headers: headers.slice(0, 100),
      error_category: diagnostic.category,
      http_status: diagnostic.status
    };
    const allowed = window.authUser?.role !== 'data_capturer';
    aiHelpButton.hidden = !allowed;
    progressAiButton.hidden = !allowed || stage !== 'processing';
    aiHelpButton.textContent = stage === 'mapping' ? 'Suggest column mappings with AI' : 'Ask AI for upload help';
    aiHelpResult.textContent = '';
    progressAiResult.textContent = '';
  };
  const requestAiImportHelp = async target => {
    if (!aiHelpContext) return;
    const context = aiHelpContext;
    target.disabled = true;
    const resultBox = target === progressAiButton ? progressAiResult : aiHelpResult;
    resultBox.textContent = 'Getting upload guidance…';
    try {
      const datasetId = uploadJob?.datasetId || (destination.value !== '__new__' ? destination.value : selected);
      const result = await window.datasetRequest('/api/ai/import-help', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify(context)
      }, datasetId);
      if (context.stage === 'mapping' && target === aiHelpButton) {
        const selects = [...document.querySelectorAll('#columnMapping select')];
        const usedFields = new Set(selects.map(select => select.value).filter(Boolean));
        let applied = 0;
        for (const select of selects) {
          const suggestion = result.mapping?.[select.dataset.source];
          if (!select.value && suggestion && !usedFields.has(suggestion)) {
            select.value = suggestion;
            usedFields.add(suggestion);
            applied++;
          }
        }
        validateMappings();
        resultBox.textContent = `${result.advice} ${applied ? `Applied ${applied} suggestion${applied === 1 ? '' : 's'} to empty fields; review them before importing.` : 'No new suggestions were applied. Review the mappings before importing.'}`;
      } else {
        resultBox.textContent = result.advice;
      }
    } catch (error) {
      resultBox.textContent = error.message || 'Could not get AI upload guidance.';
    } finally {
      target.disabled = false;
    }
  };
  aiHelpButton.addEventListener('click', () => requestAiImportHelp(aiHelpButton));
  progressAiButton.addEventListener('click', () => requestAiImportHelp(progressAiButton));
  const digestFile = async input => {
    if (!crypto.subtle) throw new Error('Secure workbook uploads require HTTPS in the browser.');
    const digest = await crypto.subtle.digest('SHA-256', await input.arrayBuffer());
    return [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, '0')).join('');
  };
  const tusUpload = async (input, config, onProgress) => {
    if (typeof config.token !== 'string' || !/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(config.token)) {
      throw new Error('The server returned an invalid signed upload token. Deploy the latest backend, refresh this page, and select the workbook again.');
    }
    const key = `eruditio-import-upload:${config.id}`;
    const metadata = {
      bucketName: config.bucket,
      objectName: config.storage_path,
      contentType: input.type || 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      cacheControl: '3600'
    };
    const encodeMetadata = value => {
      const bytes = new TextEncoder().encode(value);
      let binary = '';
      for (const byte of bytes) binary += String.fromCharCode(byte);
      return btoa(binary);
    };
    const storageErrorDetail = async response => {
      try {
        const body = await response.json();
        if (!body || typeof body !== 'object') return '';
        const detail = [body.message, body.error_description, body.error, body.code]
          .find(value => typeof value === 'string' && value.trim());
        return detail ? detail.replace(/\s+/g, ' ').slice(0, 240) : '';
      } catch (error) {
        if (error instanceof SyntaxError) return '';
        throw error;
      }
    };
    const uploadHeaders = Object.entries(metadata).map(([name, value]) => `${name} ${encodeMetadata(value)}`).join(',');
    const headOffset = async url => {
      const response = await fetch(url, {method: 'HEAD', headers: {'Tus-Resumable': '1.0.0', 'x-signature': config.token}, credentials: 'omit'});
      if (!response.ok) throw new Error(`Supabase upload session could not be resumed (${response.status}).`);
      const offset = Number(response.headers.get('Upload-Offset'));
      if (!Number.isSafeInteger(offset) || offset < 0) throw new Error('Supabase returned an invalid upload offset.');
      return offset;
    };
    const createSession = async () => {
      const response = await fetch(config.upload_endpoint, {
        method: 'POST',
        headers: {
          'Tus-Resumable': '1.0.0',
          'Upload-Length': String(input.size),
          'Upload-Metadata': uploadHeaders,
          'x-signature': config.token
        },
        credentials: 'omit'
      });
      if (!response.ok) {
        const detail = await storageErrorDetail(response);
        const reason = detail ? `: ${detail}` : '';
        const tokenError = /compact jws|signature|invalid token/i.test(detail);
        const hint = tokenError
          ? ' Verify the Supabase project URL and server key refer to the same project.'
          : response.status === 400
            ? ' Check the private-imports bucket and project upload-size limits.'
            : '';
        throw new Error(`Supabase could not start the upload (${response.status})${reason}.${hint}`);
      }
      const location = response.headers.get('Location');
      if (!location) throw new Error('Supabase did not return a resumable upload URL.');
      const url = new URL(location, config.upload_endpoint).href;
      localStorage.setItem(key, JSON.stringify({url, sha256: config.sha256, size: input.size}));
      return url;
    };
    const patchChunk = (url, offset, end) => new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('PATCH', url);
      xhr.setRequestHeader('Tus-Resumable', '1.0.0');
      xhr.setRequestHeader('x-signature', config.token);
      xhr.setRequestHeader('Upload-Offset', String(offset));
      xhr.setRequestHeader('Content-Type', 'application/offset+octet-stream');
      xhr.upload.onprogress = event => {
        if (event.lengthComputable) onProgress(offset + event.loaded, input.size);
      };
      xhr.onload = () => {
        if (xhr.status !== 204) {
          reject(new Error(`Supabase rejected an upload chunk (${xhr.status}).`));
          return;
        }
        const nextOffset = Number(xhr.getResponseHeader('Upload-Offset'));
        if (!Number.isSafeInteger(nextOffset) || nextOffset <= offset) {
          reject(new Error('Supabase returned an invalid chunk offset.'));
          return;
        }
        resolve(nextOffset);
      };
      xhr.onerror = () => reject(new Error('Network error while uploading to Supabase.'));
      xhr.onabort = () => reject(new Error('Supabase upload was interrupted.'));
      xhr.send(input.slice(offset, end));
    });

    let url = null;
    const saved = localStorage.getItem(key);
    if (saved) {
      try {
        const state = JSON.parse(saved);
        if (state.sha256 === config.sha256 && state.size === input.size) {
          url = state.url;
          await headOffset(url);
        }
      } catch {
        localStorage.removeItem(key);
        url = null;
      }
    }
    if (!url) url = await createSession();
    let offset = await headOffset(url);
    const chunkSize = 6 * 1024 * 1024;
    while (offset < input.size) {
      let attempt = 0;
      while (true) {
        const end = Math.min(offset + chunkSize, input.size);
        try {
          offset = await patchChunk(url, offset, end);
          onProgress(offset, input.size);
          break;
        } catch (error) {
          attempt++;
          if (attempt > 4) throw error;
          await new Promise(resolve => setTimeout(resolve, [1000, 2000, 5000, 10000][attempt - 1]));
          offset = await headOffset(url);
          onProgress(offset, input.size);
          if (offset >= input.size) break;
        }
      }
    }
    return key;
  };
  const resolveImportDataset = async () => {
    if (destination.value !== '__new__') return destination.value;
    const name = document.getElementById('newDatasetName').value.trim();
    if (!name) throw new Error('Enter a name for the new dataset before choosing a workbook.');
    const dataset = await readJSON('/api/datasets', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({name})
    });
    datasets.push(dataset);
    destination.add(new Option(dataset.name, dataset.id));
    destination.value = dataset.id;
    document.getElementById('newDatasetLabel').hidden = true;
    return dataset.id;
  };
  const validateMappings = (showMissing = false) => {
    const selects = [...document.querySelectorAll('#columnMapping select')];
    const byTarget = new Map();
    for (const select of selects) {
      select.removeAttribute('aria-invalid');
      select.removeAttribute('aria-describedby');
      if (!select.value) continue;
      if (!byTarget.has(select.value)) byTarget.set(select.value, []);
      byTarget.get(select.value).push(select);
    }
    const conflicts = [...byTarget.entries()].filter(([, controls]) => controls.length > 1);
    for (const [, controls] of conflicts) {
      for (const control of controls) {
        control.setAttribute('aria-invalid', 'true');
        control.setAttribute('aria-describedby', 'datasetImportError');
      }
    }
    const missing = preview.required.filter(field => !byTarget.has(field));
    const messages = conflicts.map(([field, controls]) =>
      `${field.replaceAll('_', ' ')} is mapped from: ${controls.map(control => `“${control.dataset.source}”`).join(', ')}.`);
    if (conflicts.length) messages.push('Choose one column for each field; set the others to “Keep as an extra column” or select another field.');
    if (showMissing && missing.length) messages.push(`Map the required fields: ${missing.map(field => field.replaceAll('_', ' ')).join(', ')}.`);
    errorBox.textContent = messages.join(' ');
    return !conflicts.length && !missing.length;
  };
  const resetImport = () => {
    if (busy) return;
    previewVersion++;
    file = null;
    preview = null;
    uploadJob = null;
    destination.disabled = false;
    document.getElementById('file').value = '';
    document.getElementById('columnMapping').replaceChildren();
    document.getElementById('newDatasetName').value = '';
    errorBox.textContent = '';
    submit.disabled = true;
    aiHelpContext = null;
    aiHelpButton.hidden = true;
    progressAiButton.hidden = true;
    aiHelpResult.textContent = '';
    progressAiResult.textContent = '';
    document.getElementById('progress').classList.add('hidden');
    destination.replaceChildren(...datasets.map(dataset => new Option(dataset.name, dataset.id)), new Option('Create a new dataset', '__new__'));
    destination.value = selected || '__new__';
    document.getElementById('newDatasetLabel').hidden = destination.value !== '__new__';
  };
  document.getElementById('newImportBtn').addEventListener('click', resetImport);
  destination.onchange = () => {
    document.getElementById('newDatasetLabel').hidden = destination.value !== '__new__';
  };
  document.getElementById('file').onchange = async event => {
    if (busy) return;
    const version = ++previewVersion;
    file = event.target.files[0];
    preview = null;
    submit.disabled = true;
    errorBox.textContent = '';
    aiHelpContext = null;
    aiHelpButton.hidden = true;
    aiHelpResult.textContent = '';
    document.getElementById('columnMapping').replaceChildren();
    if (!file) return;
    uploadJob = null;
    if (file.size > maxImportSize) {
      errorBox.textContent = 'Workbook exceeds the 15 MiB upload limit.';
      offerAiImportHelp('upload', new Error(errorBox.textContent));
      return;
    }
    errorBox.textContent = 'Checking upload method…';
    let stage = 'upload';
    try {
      const capabilities = await readJSON('/api/imports/capabilities');
      let result;
      if (capabilities.direct_upload) {
        const datasetId = await resolveImportDataset();
        const sha256 = await digestFile(file);
        const init = await readJSON(window.datasetUrl('/api/imports/upload-url', datasetId), {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({filename: file.name, file_size: file.size, sha256})
        });
        if (init.duplicate) {
          errorBox.textContent = `This workbook already has an import with status “${init.status}”.`;
          return;
        }
        if (!init.direct_upload) throw new Error('Direct Supabase upload is not enabled.');
        uploadJob = {id: init.id, datasetId, sha256};
        destination.disabled = true;
        document.getElementById('progress').classList.remove('hidden');
        const tusStateKey = await tusUpload(file, {
          ...init,
          sha256
        }, (sent, total) => {
          const percent = Math.floor(sent * 100 / total);
          document.getElementById('progressStatus').textContent = `Uploading directly to Supabase: ${percent}%`;
          errorBox.textContent = `Uploading directly to Supabase: ${percent}%`;
        });
        uploadJob.tusStateKey = tusStateKey;
        document.getElementById('progressStatus').textContent = 'Reading workbook headers from temporary storage…';
        stage = 'preview';
        result = await window.datasetRequest(`/api/imports/${encodeURIComponent(init.id)}/preview`, {method: 'POST'}, datasetId);
      } else {
        const body = new FormData();
        body.append('file', file);
        errorBox.textContent = 'Reading workbook headers…';
        stage = 'preview';
        result = await readJSON('/api/imports/preview', {method: 'POST', body});
      }
      if (version !== previewVersion) return;
      preview = result;
      errorBox.textContent = '';
      offerAiImportHelp('mapping', null, result.columns);
      const container = document.getElementById('columnMapping');
      const heading = document.createElement('h3');
      heading.textContent = `Column mapping — ${file.name}`;
      const hint = document.createElement('p');
      hint.textContent = `Required: ${result.required.join(', ')}. Extra columns are retained in record details. Map combined names to learner name or facilitator name. When the surname is empty, the last word becomes the surname and all preceding words remain in the name column. Existing surnames and single-word names are left unchanged. Check compound surnames after importing.`;
      container.append(heading, hint);
      for (const column of result.columns) {
        const label = document.createElement('label');
        label.textContent = column;
        const select = document.createElement('select');
        select.dataset.source = column;
        select.append(new Option('Keep as an extra column', ''), ...result.fields.map(field => new Option(field.replaceAll('_', ' '), field)));
        select.value = result.suggested[column] || '';
        label.append(select);
        container.append(label);
      }
      validateMappings();
      submit.disabled = false;
    } catch (error) {
      if (version !== previewVersion) return;
      console.error('Could not preview workbook', error);
      errorBox.textContent = error.message;
      offerAiImportHelp(stage, error, preview?.columns || []);
    }
  };
  document.getElementById('columnMapping').addEventListener('change', () => {
    if (preview) validateMappings();
  });
  document.getElementById('datasetImportForm').onsubmit = async event => {
    event.preventDefault();
    if (busy || !file || !preview) return;
    const mapping = Object.fromEntries([...document.querySelectorAll('#columnMapping select')].map(select => [select.dataset.source, select.value]));
    if (!validateMappings(true)) {
      document.querySelector('#columnMapping select[aria-invalid="true"]')?.focus();
      return;
    }
    const name = document.getElementById('newDatasetName').value.trim();
    if (destination.value === '__new__' && !name) {
      errorBox.textContent = 'Enter a name for the new dataset.';
      return;
    }
    busy = true;
    submit.disabled = true;
    selector.disabled = true;
    document.getElementById('file').disabled = true;
    document.querySelectorAll('#datasetImportForm input, #datasetImportForm select').forEach(control => { control.disabled = true; });
    errorBox.textContent = '';
    const version = ++progressVersion;
    progressDialog.querySelector('.import-progress-file').textContent = file.name;
    progressRetry.hidden = true;
    progressAiButton.hidden = true;
    progressAiResult.textContent = '';
    progressClose.textContent = 'Continue in background';
    setProgress(uploadJob ? 'Starting import' : 'Uploading workbook', uploadJob ? 'The workbook is already in temporary Supabase Storage.' : 'Preparing the import.');
    if (!progressDialog.open) progressDialog.showModal();
    try {
      let id = uploadJob ? uploadJob.datasetId : destination.value;
      if (id === '__new__') {
        const dataset = await readJSON('/api/datasets', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({name})});
        datasets.push(dataset);
        id = dataset.id;
        destination.add(new Option(dataset.name, id));
        destination.value = id;
        document.getElementById('newDatasetLabel').hidden = true;
      }
      let result;
      if (uploadJob) {
        result = await window.datasetRequest(`/api/imports/${encodeURIComponent(uploadJob.id)}/start`, {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({mapping})
        }, id);
        if (uploadJob.tusStateKey) localStorage.removeItem(uploadJob.tusStateKey);
      } else {
        const body = new FormData();
        body.append('file', file);
        body.append('mapping_json', JSON.stringify(mapping));
        result = await readJSON(window.datasetUrl('/api/imports', id), {method: 'POST', body});
      }
      changeDataset(id);
      document.getElementById('importModal').classList.add('hidden');
      progressRetry.onclick = () => monitorImport(result.id, id, version);
      monitorImport(result.id, id, version);
    } catch (error) {
      console.error('Could not import dataset', error);
      errorBox.textContent = error.message;
      setProgress('Import could not start', error.message);
      progressClose.textContent = 'Close';
      offerAiImportHelp('processing', error, preview?.columns || []);
    } finally {
      busy = false;
      submit.disabled = !preview;
      document.getElementById('file').disabled = false;
      document.querySelectorAll('#datasetImportForm input, #datasetImportForm select').forEach(control => { control.disabled = false; });
      destination.disabled = Boolean(uploadJob);
      renderSelector();
    }
  };
  document.addEventListener('datasetchange', () => {
    document.getElementById('utilityModal').classList.add('hidden');
    document.getElementById('importModal').classList.add('hidden');
    document.getElementById('search').value = '';
    window.rows = [];
    window.dashboardStats = null;
    status.textContent = '';
    window.records([]);
    window.stats({records: 0, provinces: 0, sessions: 0});
    window.imports([]);
    window.renderQuality({});
    window.load();
  });
})();
