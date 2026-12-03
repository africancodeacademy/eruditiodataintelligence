(() => {
  const q = s => document.querySelector(s), api2 = (u,o) => datasetRequest(u,o);
  const open = (title, body, label='WORKSPACE') => {
    q('#utilityTitle').textContent=title;
    q('#utilityLabel').textContent=label;
    q('#utilityBody').innerHTML=body;
    const card=q('#utilityModal .modal-card'), compact=title==='Record details'||title==='Edit record';
    card.style.maxHeight=compact?'min(720px, calc(100dvh - 48px))':'calc(100vh - 32px)';
    card.style.overflow='auto';
    card.style.width=compact?'min(860px, calc(100vw - 32px))':label==='RECORD VIEWER'||label==='FULL RECORDS'?'min(1100px, calc(100vw - 32px))':'';
    card.style.maxWidth='calc(100vw - 32px)';
    card.scrollTop=0;
    q('#utilityModal').classList.remove('hidden');
  };
  const esc = v => String(v ?? '').replace(/[&<>"']/g, m => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
  const style=document.createElement('style'); style.textContent='.enhance-actions{display:flex;gap:8px;flex-wrap:wrap;margin-top:16px}.enhance-actions button,.record-action{border:1px solid #d0d5dd;background:#fff;border-radius:8px;padding:9px 12px;font:600 12px Inter;color:#344054;cursor:pointer}.enhance-actions button:hover,.record-action:hover{border-color:#7f56d9;color:#6941c6}.record-action{padding:5px 8px;font-size:11px}.record-actions{display:flex;gap:6px}.error-row{border-bottom:1px solid #eaecf0;padding:12px 0}.error-row b,.error-row small{display:block}.error-row small{color:#667085;margin-top:3px}.import-detail{display:grid;grid-template-columns:1fr 1fr;gap:10px}.import-detail div{background:#f9fafb;border:1px solid #eaecf0;border-radius:8px;padding:12px}.import-detail b,.import-detail span{display:block}.import-detail span{color:#667085;margin-top:4px;font-size:12px}.editor-grid{display:grid;grid-template-columns:1fr 1fr;gap:12px}.editor-grid label{font-size:11px;font-weight:600;color:#344054}.editor-grid input,.editor-grid select{display:block;width:100%;margin-top:6px;border:1px solid #d0d5dd;border-radius:8px;padding:9px;font:12px Inter}.editor-actions{display:flex;justify-content:flex-end;gap:8px;margin-top:18px}.chart-insight{color:#667085;font-size:11px;margin:4px 0 8px}.chart-card{position:relative}.chart-tooltip{display:none;position:absolute;top:108px;transform:translateX(-50%);z-index:4;background:#101828;color:#fff;border-radius:6px;padding:7px 9px;font:11px Inter;pointer-events:none;white-space:nowrap}.metric-help{display:inline-grid;place-items:center;width:15px;height:15px;margin-left:6px;border:1px solid #98a2b3;border-radius:50%;font-size:10px;color:#667085;cursor:help;vertical-align:1px;position:relative}.metric-help:hover .metric-tooltip{display:block}.metric-tooltip{display:none;position:absolute;z-index:30;top:25px;right:-10px;width:290px;background:#101828;color:#fff;border-radius:8px;padding:14px;box-shadow:0 8px 24px #10182833;font:400 12px/1.55 Inter;text-transform:none;letter-spacing:0}.metric-tooltip b{display:block;font-size:13px;margin-bottom:6px}.metric-tooltip code{background:#344054;padding:1px 4px;border-radius:4px}.metric-tooltip table{width:100%;margin:8px 0;border-collapse:collapse}.metric-tooltip td{padding:3px 0;border:0;color:#e4e7ec;font-size:11px}.metric-tooltip small{display:block;color:#d0d5dd;margin-top:7px}@media(max-width:700px){.editor-grid{grid-template-columns:1fr}.metric-tooltip{right:auto;left:-20px;width:260px}}';document.head.appendChild(style);
  const sessionLabel=document.querySelector('.kpi-grid .kpi-card:nth-child(4) .kpi-label');if(sessionLabel&&!sessionLabel.querySelector('.metric-help')){sessionLabel.innerHTML='ACTIVE SESSIONS <span class="metric-help">i<span class="metric-tooltip"><b>What does this metric mean?</b>This is calculated from the <code>session_number</code> field in your imported Excel records.<table><tr><td>Learner A</td><td>FS-EB-001</td></tr><tr><td>Learner B</td><td>FS-EB-001</td></tr><tr><td>Learner C</td><td>GP-TR-002</td></tr></table>These are 3 learner records but only 2 unique sessions. It does not indicate sessions happening right now, active users, imported files, or currently running sessions.<small>18 sessions = 18 different session identifiers in your data.</small></span></span>'}
  style.textContent+='#recordsBody .text-link,#fullRecordsBody .text-link{color:var(--ink)}#recordsBody .score{color:#56637d}';
  const actions=q('#quality .utility-actions');
  if(actions){
    actions.classList.add('enhance-actions');
    actions.insertAdjacentHTML('beforeend','<button id="errorsBtn">Review validation issues</button><button id="cancelImportBtn">Cancel active import</button><button id="importsDetailBtn">Import history</button>');
    actions.appendChild(q('#resetBtn'));
  }
  style.textContent+='#quality .utility-actions{display:flex;flex-wrap:wrap;gap:8px;margin-top:16px}#quality .utility-actions :is(button,a){display:inline-flex;align-items:center;justify-content:center;min-height:38px;border:1px solid #d0d5dd;background:#fff;border-radius:8px;padding:9px 12px;font-family:var(--font-body);font-size:12px;font-weight:600;line-height:18px;color:#344054;text-decoration:none;cursor:pointer}#quality .utility-actions :is(button,a):hover{background:#f9fafb;border-color:#d0d5dd;color:#344054}#quality .utility-actions :is(button,a):focus-visible{outline:2px solid #98a2b3;outline-offset:2px}#quality #resetBtn,#quality #resetBtn:hover{color:#fff!important;background:#c51657!important;border-color:#c51657!important}';
  q('#errorsBtn')?.addEventListener('click',async()=>{try{const errors=await api2('/api/errors?kind=all&limit=500');open('Validation issues',errors.length?errors.map(e=>`<div class="error-row"><b>Row ${esc(e.row_number)} · ${esc(e.field||'General')}</b><small>${esc(e.message)}</small></div>`).join(''):'<p>No validation issues found.</p>','DATA QUALITY')}catch(e){open('Validation issues','<p>Could not load validation issues.</p>','DATA QUALITY')}});
  let qualityRequest=0;
  document.addEventListener('datasetchange',()=>{qualityRequest++});
  document.body.addEventListener('click',async event=>{
    const button=event.target.closest('#duplicateSummaryBtn, #sectorSummaryBtn');
    if(!button)return;
    const duplicates=button.id==='duplicateSummaryBtn', id=selectedDataset(), name=datasetName(), version=++qualityRequest;
    open(duplicates?'Duplicate matches':'Sectors represented','<p role="status">Loading details…</p>','DATA QUALITY');
    try{
      const rows=[];
      for(let offset=0;;offset+=1000){
        const path=duplicates?`/api/errors?kind=duplicates&limit=1000&offset=${offset}`:`/api/records?limit=1000&offset=${offset}`;
        const batch=await datasetRequest(path,undefined,id);
        if(version!==qualityRequest||id!==selectedDataset())return;
        rows.push(...batch);
        if(batch.length<1000)break;
      }
      if(duplicates){
        const items=rows.map(error=>{
          const record=error.record||{};
          const learner=[record.learner_name,record.learner_surname].filter(Boolean).join(' ')||'Unnamed learner';
          return `<details class="error-row duplicate-detail"><summary><b>${esc(learner)}</b><span>Session: ${esc(record.session_number??'Not supplied')} · ID: ${esc(record.id_number??'Not supplied')}</span></summary><p>${esc(error.message)}</p><small>${error.row_number?`Workbook row ${esc(error.row_number)}`:'Workbook row not recorded'} · Import ${esc(error.import_id)}</small><dl class="record-details">${recordDetails(record)}</dl></details>`;
        }).join('');
        open('Duplicate matches',`<p>${rows.length.toLocaleString()} duplicate matches in <b>${esc(name)}</b>.</p><p>These are import rows flagged as already existing, not additional stored learner records. Expand a match to inspect its captured values.</p>${items||'<p>No duplicate matches in this dataset.</p>'}${rows.length?'<button type="button" class="secondary-btn" id="deleteDuplicateMatchesBtn">Delete duplicate matches</button>':''}`,'RECORD VIEWER');
        q('#deleteDuplicateMatchesBtn')?.addEventListener('click',async()=>{
          if(!await confirmActionInPage(`Delete ${rows.length.toLocaleString()} duplicate-match entries from "${name}"? Stored learner records will not be deleted.`, 'Delete duplicate matches'))return;
          try{
            const result=await datasetRequest('/api/errors/duplicates',{method:'DELETE'},id);
            open('Duplicate matches deleted',`<p>${Number(result.deleted||0).toLocaleString()} duplicate-match entries were removed from <b>${esc(name)}</b>. Stored learner records were not changed.</p>`,'DATA QUALITY');
            document.dispatchEvent(new CustomEvent('datasetstatsready'));
          }catch(error){
            open('Delete failed','<p>Could not delete the duplicate-match entries. Please try again.</p>','DATA QUALITY');
          }
        });
      }else{
        const counts=new Map();
        for(const record of rows)if(record.sector!=null)counts.set(String(record.sector),(counts.get(String(record.sector))||0)+1);
        const sectors=[...counts].sort(([a],[b])=>a.localeCompare(b));
        open('Sectors represented',`<p>${sectors.length.toLocaleString()} sectors in <b>${esc(name)}</b>.</p>${sectors.length?`<div class="record-list-table"><table><thead><tr><th>SECTOR</th><th>RECORDS</th></tr></thead><tbody>${sectors.map(([sector,count])=>`<tr><td>${esc(sector||'(Blank sector)')}</td><td>${count.toLocaleString()}</td></tr>`).join('')}</tbody></table></div>`:'<p>No sectors have been recorded in this dataset.</p>'}`,'RECORD VIEWER');
        const missing=rows.filter(record=>record.sector==null).length;
        if(missing)q('#utilityBody').insertAdjacentHTML('beforeend',`<p>${missing.toLocaleString()} records have no sector assigned and are not included in the sector counts.</p>`);
      }
    }catch(error){
      console.error('Could not load quality details',error);
      if(version===qualityRequest&&id===selectedDataset())open('Details unavailable','<p role="alert">Could not load these details. Close this panel and select the card to try again.</p>','DATA QUALITY');
    }
  });
  q('#cancelImportBtn')?.addEventListener('click',async()=>{
    if(!await confirmActionInPage('Cancel the latest active import in this dataset? No learner records will be deleted.','Cancel import'))return;
    try{
      const result=await api2('/api/imports/cancel-latest',{method:'POST'});
      const title=result.status==='idle'?'No active import':result.status==='cancelling'?'Cancellation requested':'Import cancelled';
      const body=result.status==='idle'?'<p>No active imports were found in the selected dataset.</p>':result.cleanup_error?`<p>Import cancelled, but temporary-file cleanup needs attention: ${esc(result.cleanup_error)}</p>`:result.status==='cancelling'?'<p>The active import will stop at its next safe checkpoint. Learner records will not be deleted.</p>':'<p>The latest active import was cancelled. Learner records were not deleted.</p>';
      open(title,body,'PIPELINE');
      await load();
    }catch(error){console.error('Could not cancel import',error);open('Cancellation failed','<p>Could not cancel this import. Please try again.</p>','PIPELINE')}
  });
  q('#importsDetailBtn')?.addEventListener('click',async()=>{
    try{
      const xs=await api2('/api/imports');
      open('Import history',xs.length?xs.map(x=>`<div class="error-row"><b>${esc(x.filename)}</b><small>${esc(x.status)} · ${esc(x.total_rows)} total · ${esc(x.valid_rows)} valid · ${esc(x.rejected_rows)} rejected · ${esc(x.created_at||'')}</small></div>`).join(''):'<p>No imports found in this dataset.</p>','IMPORTS');
    }catch(error){console.error('Could not load import history',error);open('Import history unavailable','<p>Could not load imports. Please try again.</p>','IMPORTS')}
  });
  const recordForm=(r,editing)=>{const fields=[['learner_name','Learner name'],['learner_surname','Surname'],['id_number','ID number'],['session_date','Session date'],['session_number','Session number'],['province','Province'],['municipality','Municipality'],['village_town','Village/Town'],['venue','Venue'],['sector','Sector'],['gender','Gender'],['age','Age'],['contact_number','Contact number'],['employment_status','Employment status'],['pre_assessment_percent','Pre assessment %'],['post_assessment_percent','Post assessment %'],['overall_impression_percent','Overall impression %']];return `<form id="recordEditor"><div class="editor-grid">${fields.map(([k,l])=>`<label>${l}<input name="${k}" value="${esc(r[k]??'')}" ${editing?'':'readonly'}></label>`).join('')}</div>${editing?'<div class="editor-actions"><button type="button" class="secondary-btn" id="cancelRecordEdit">Cancel</button><button class="primary-btn" type="submit">Save record</button></div>':'<div class="editor-actions"><button type="button" class="secondary-btn" id="switchToEdit">Edit record</button></div>'}</form>`};
  const pageSize=50;
  let allRecords=[], filteredRecords=[], recordSearch='', recordPage=0, selectedIndex=0;
  const labelFor=field=>field.replaceAll('_',' ').replace(/\b\w/g,c=>c.toUpperCase());
  const detailLabels={learner_name:'Learner name',learner_surname:'Surname',id_number:'ID number',session_date:'Session date',session_number:'Session number',province:'Province',municipality:'Municipality',village_town:'Village/Town',venue:'Venue',sector:'Sector',gender:'Gender',age:'Age',contact_number:'Contact number',employment_status:'Employment status',pre_assessment_percent:'Pre assessment %',post_assessment_percent:'Post assessment %',overall_impression_percent:'Overall impression %'};
  const detailOrder=Object.keys(detailLabels);
  const recordDetails=record=>{
    const fields=[...detailOrder,...Object.keys(record).filter(field=>field!=='raw_json'&&!detailOrder.includes(field))];
    return fields.map(field=>`<div><dt>${esc(detailLabels[field]??labelFor(field))}</dt><dd>${esc(field.endsWith('_percent')?formatAssessmentPercent(record[field]):record[field]??'—')}</dd></div>`).join('');
  };
  const filterRecords=()=>{const term=recordSearch.trim().toLowerCase();filteredRecords=allRecords.filter(r=>Object.entries(r).some(([key,value])=>key!=='raw_json'&&String(value??'').toLowerCase().includes(term)))};
  const jumpControls=(kind,current,total,disabled=false)=>`<form class="record-jump" id="${kind}JumpForm" novalidate><label for="${kind}Jump">Go to ${kind}</label><input id="${kind}Jump" type="number" min="1" max="${total}" step="1" value="${current}" ${disabled?'disabled':''}><span>of ${total.toLocaleString()}</span><button class="secondary-btn" type="submit" ${disabled?'disabled':''}>Go</button><span id="${kind}JumpError" class="record-jump-error" role="alert"></span></form>`;
  const bindJump=(kind,total,navigate)=>{
    q(`#${kind}JumpForm`).onsubmit=e=>{
      e.preventDefault();
      const input=q(`#${kind}Jump`), number=Number(input.value);
      if(!input.value.trim()||!Number.isInteger(number)||number<1||number>total){
        input.setAttribute('aria-invalid','true');
        input.setAttribute('aria-describedby',`${kind}JumpError`);
        q(`#${kind}JumpError`).textContent=`Enter a whole number from 1 to ${total.toLocaleString()}.`;
        return;
      }
      navigate(number-1);
    };
  };
  const renderRecordPage=()=>{
    const start=recordPage*pageSize, rows=filteredRecords.slice(start,start+pageSize);
    q('#fullRecordCount').textContent=`${filteredRecords.length.toLocaleString()} matching / ${allRecords.length.toLocaleString()} total records`;
    q('#fullRecordsBody').innerHTML=rows.length?rows.map(r=>`<tr data-record-id="${esc(r.id)}" tabindex="0" aria-label="View record ${esc(r.record_number||r.id)}"><td><button class="text-link" type="button">${esc([r.learner_name,r.learner_surname].filter(Boolean).join(' ')||'Unnamed learner')}</button></td><td>${esc(r.session_number??'—')}</td><td>${esc(r.province??'—')}</td><td>${esc(r.session_date??'—')}</td><td>${esc(r.validation_status??'validated')}</td></tr>`).join(''):'<tr><td colspan="5">No records match your search.</td></tr>';
    q('#recordPageInfo').textContent=filteredRecords.length?`Records ${start+1}–${Math.min(start+pageSize,filteredRecords.length)} of ${filteredRecords.length.toLocaleString()}`:'No records';
    q('#previousRecordPage').disabled=recordPage===0;
    q('#nextRecordPage').disabled=start+pageSize>=filteredRecords.length;
    const pages=Math.ceil(filteredRecords.length/pageSize);
    q('#firstRecordPage').disabled=recordPage===0;
    q('#lastRecordPage').disabled=!pages||recordPage===pages-1;
    q('#pageJumpControls').innerHTML=jumpControls('page',pages?recordPage+1:0,pages,!pages);
    bindJump('page',pages,page=>{recordPage=page;renderRecordPage()});
  };
  const showAllRecords=()=>{
    open('All learner records',`<div class="full-records-toolbar"><label>Search all records <input id="fullRecordSearch" type="search" value="${esc(recordSearch)}" placeholder="Search any field"></label><span id="fullRecordCount" aria-live="polite"></span></div><div class="record-list-table"><table><thead><tr><th>LEARNER</th><th>SESSION</th><th>PROVINCE</th><th>DATE</th><th>STATUS</th></tr></thead><tbody id="fullRecordsBody"></tbody></table></div><div class="record-browser-controls"><button class="secondary-btn" id="previousRecordPage">Previous page</button><span id="recordPageInfo" aria-live="polite"></span><button class="secondary-btn" id="nextRecordPage">Next page</button></div>`,'FULL RECORDS');
    q('#previousRecordPage').insertAdjacentHTML('beforebegin','<button class="secondary-btn" id="firstRecordPage">First page</button>');
    q('#nextRecordPage').insertAdjacentHTML('afterend','<button class="secondary-btn" id="lastRecordPage">Last page</button><div id="pageJumpControls"></div>');
    renderRecordPage();
    q('#firstRecordPage').onclick=()=>{recordPage=0;renderRecordPage()};
    q('#lastRecordPage').onclick=()=>{recordPage=Math.ceil(filteredRecords.length/pageSize)-1;renderRecordPage()};
    q('#fullRecordSearch').addEventListener('input',e=>{recordSearch=e.target.value;recordPage=0;filterRecords();renderRecordPage()});
    q('#previousRecordPage').onclick=()=>{recordPage--;renderRecordPage()};
    q('#nextRecordPage').onclick=()=>{recordPage++;renderRecordPage()};
  };
  const showRecord=(editing=false)=>{
    const r=filteredRecords[selectedIndex];
    if(!r)return;
    recordPage=Math.floor(selectedIndex/pageSize);
    const details=recordDetails(r);
    open(editing?'Edit record':'Record details',`<div class="record-browser-controls"><button class="secondary-btn" id="backToRecords">Back to all records</button><span aria-live="polite">Record ${selectedIndex+1} of ${filteredRecords.length.toLocaleString()}</span><button class="secondary-btn" id="previousRecord" ${selectedIndex===0||editing?'disabled':''}>Previous record</button><button class="secondary-btn" id="nextRecord" ${selectedIndex===filteredRecords.length-1||editing?'disabled':''}>Next record</button></div>${editing?recordForm(r,true):`<h3>${esc([r.learner_name,r.learner_surname].filter(Boolean).join(' ')||'Unnamed learner')}</h3><dl class="record-details">${details}</dl><div class="editor-actions"><button class="secondary-btn" id="switchToEdit">Edit record</button></div>`}`,'RECORD VIEWER');
    q('#backToRecords').onclick=async()=>{if(!editing||await confirmActionInPage('Discard unsaved changes?', 'Discard changes'))showAllRecords()};
    q('#previousRecord').onclick=()=>{selectedIndex--;showRecord()};
    q('#nextRecord').onclick=()=>{selectedIndex++;showRecord()};
    q('#previousRecord').insertAdjacentHTML('beforebegin',`<button class="secondary-btn" id="firstRecord" ${selectedIndex===0||editing?'disabled':''}>First record</button>`);
    q('#nextRecord').insertAdjacentHTML('afterend',`<button class="secondary-btn" id="lastRecord" ${selectedIndex===filteredRecords.length-1||editing?'disabled':''}>Last record</button>${jumpControls('record',selectedIndex+1,filteredRecords.length,editing)}`);
    q('#firstRecord').onclick=()=>{selectedIndex=0;showRecord()};
    q('#lastRecord').onclick=()=>{selectedIndex=filteredRecords.length-1;showRecord()};
    bindJump('record',filteredRecords.length,index=>{selectedIndex=index;showRecord()});
    q('#switchToEdit')?.addEventListener('click',()=>showRecord(true));
    q('#cancelRecordEdit')?.addEventListener('click',()=>showRecord());
    q('#recordEditor')?.addEventListener('submit',async e=>{
      e.preventDefault();
      const payload=Object.fromEntries(new FormData(e.target)), saveButton=e.submitter;
      saveButton.disabled=true;
      q('#recordSaveError')?.remove();
      try{
        await api2('/api/records/'+r.id,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
        Object.assign(r,payload,{validation_status:'validated',validation_errors:null});
        await load();
        showRecord();
      }catch(err){
        console.error('Could not save record',err);
        const error=document.createElement('p');error.id='recordSaveError';error.setAttribute('role','alert');error.textContent='Could not save this record. Your changes are still here; try again.';e.target.appendChild(error);saveButton.disabled=false;
      }
    });
  };
  const loadRecordBrowser=async recordId=>{
    open('Loading records','<p role="status">Loading all learner records…</p>','FULL RECORDS');
    try{
      const rows=[], seenIds=new Set();
      for(let offset=0;;offset+=1000){
        const batch=await api2(`/api/records?limit=1000&offset=${offset}`);
        for(const record of batch){
          if(seenIds.has(record.id))throw Error('The server returned duplicate record IDs. Restart the backend and try again.');
          seenIds.add(record.id);
        }
        rows.push(...batch);
        if(batch.length<1000)break;
      }
      allRecords=rows;recordSearch='';recordPage=0;filterRecords();
      if(recordId!==undefined){
        selectedIndex=filteredRecords.findIndex(r=>String(r.id)===String(recordId));
        if(selectedIndex<0)throw Error('This record no longer exists. Refresh the records list.');
        showRecord();
      }else showAllRecords();
    }catch(err){
      console.error('Could not load records',err);
      open('Could not load records',`<p role="alert">The complete records list could not be loaded. ${esc(err.message)} Please try again.</p><button class="secondary-btn" id="retryRecords">Try again</button>`,'FULL RECORDS');
      q('#retryRecords').onclick=()=>loadRecordBrowser(recordId);
    }
  };
  q('#viewAllBtn').onclick=()=>loadRecordBrowser();
  document.body.addEventListener('click',e=>{
    const row=e.target.closest('#recordsBody tr[data-record-id], #fullRecordsBody tr[data-record-id]');
    if(!row)return;
    if(row.closest('#recordsBody'))loadRecordBrowser(row.dataset.recordId);
    else{selectedIndex=filteredRecords.findIndex(r=>String(r.id)===row.dataset.recordId);showRecord()}
  });
  document.body.addEventListener('keydown',e=>{
    if((e.key==='Enter'||e.key===' ')&&e.target.matches('tr[data-record-id]')){e.preventDefault();e.target.click()}
  });
  const recordStyle=document.createElement('style');recordStyle.textContent='tr[data-record-id]{cursor:pointer}tr[data-record-id]:hover,tr[data-record-id]:focus{background:#f9fafb}tr[data-record-id]:focus{outline:2px solid #98a2b3;outline-offset:-2px}.record-browser-controls{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin:18px 0}.record-browser-controls button:disabled{opacity:.45;cursor:not-allowed}.record-list-table{overflow:auto;max-height:55vh}.record-details{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px}.record-details div{min-width:0;padding:12px;background:#f9fafb;border:1px solid #eaecf0;border-radius:8px}.record-details dt{font-size:11px;color:#667085}.record-details dd{margin:6px 0 0;white-space:pre-wrap;overflow-wrap:anywhere}#recordSaveError{color:#b42318}@media(max-width:700px){.record-details{grid-template-columns:1fr}.full-records-toolbar{flex-wrap:wrap;gap:12px}}';document.head.appendChild(recordStyle);
  const openPowerBi=()=>open('Connect Power BI',`<p>Selected dataset: <b>${esc(datasetName())}</b>. Connect Power BI Desktop to this dataset, or download the same data as CSV.</p><h3>Web connector URL</h3><p class="integration-url"><code>${esc(location.origin+datasetUrl('/api/powerbi/records'))}</code></p><ol><li>In Power BI Desktop, choose <b>Get data → Web</b>.</li><li>Enter the URL above and choose <b>Anonymous</b> if prompted.</li><li>Load the returned records list into your report.</li></ol><p><a class="secondary-btn" href="${esc(datasetUrl('/api/powerbi/records.csv'))}" download>Download Power BI CSV</a></p><p><small>The Power BI dataset excludes learner names, ID numbers, contact details, and bank details. Power BI Service refresh from this local app requires an on-premises data gateway. Do not expose this local API publicly.</small></p>`,'INTEGRATIONS');
  const formsLink=document.createElement('a');formsLink.href='#forms';formsLink.id='formsNav';formsLink.innerHTML='<svg class="ui-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7"/><path d="m16 3 3 3-8 8-4 1 1-4 8-8ZM8 18h8"/></svg> Capture forms';formsLink.dataset.iconReady='true';q('#rulesNav')?.before(formsLink);const formUrls=['https://docs.google.com/forms/d/e/1FAIpQLScN35eDGRysVHouT5Cz_EWCj3ajMZIWPvbADQtCOsTjRxkvaQ/viewform?embedded=true','https://docs.google.com/forms/d/e/1FAIpQLSf9hDBf7mdeDQTqnAVti-2D19VSuGBV7Ouf_kNExk-oW4exBw/viewform?embedded=true','https://docs.google.com/forms/d/e/1FAIpQLSeRBVhltzpT_TVV47WdAtzO4ndi_InKhxugYa0FbudPVs3P9A/viewform?embedded=true'];const formsModal=document.createElement('div');formsModal.className='forms-modal hidden';formsModal.innerHTML='<div class="forms-backdrop"></div><div class="forms-card"><button class="forms-close">×</button><span class="section-label">ERUDITIO DATA CAPTURE</span><h2>Capture forms</h2><p>Complete a Google Form and submit responses directly to the connected form.</p><div class="form-tabs"><button class="active" data-form="0">Form 1</button><button data-form="1">Form 2</button><button data-form="2">Form 3</button></div><iframe title="Eruditio capture form"></iframe></div></div>';document.body.appendChild(formsModal);const frame=formsModal.querySelector('iframe');const showForm=i=>{frame.src=formUrls[i];formsModal.querySelectorAll('.form-tabs button').forEach((b,n)=>b.classList.toggle('active',n===i))};showForm(0);formsLink.onclick=e=>{e.preventDefault();formsModal.classList.remove('hidden')};formsModal.querySelector('.forms-close').onclick=()=>formsModal.classList.add('hidden');formsModal.querySelector('.forms-backdrop').onclick=()=>formsModal.classList.add('hidden');formsModal.querySelectorAll('.form-tabs button').forEach(b=>b.onclick=()=>showForm(Number(b.dataset.form)));const formsStyle=document.createElement('style');formsStyle.textContent='#formsNav{display:flex;gap:13px;align-items:center;color:#9ba8c4;text-decoration:none;padding:12px;border-radius:8px;font-size:13px}#formsNav:hover{background:#28325a;color:#fff}.forms-modal{position:fixed;inset:0;z-index:50;display:grid;place-items:center}.forms-modal.hidden{display:none}.forms-backdrop{position:absolute;inset:0;background:#10182899}.forms-card{position:relative;width:min(920px,calc(100% - 28px));height:min(820px,calc(100vh - 28px));background:#fff;border-radius:12px;padding:26px;display:flex;flex-direction:column}.forms-card h2{margin:7px 0;font:700 22px Inter}.forms-card p{color:#667085;font-size:13px;margin:0 0 14px}.forms-close{position:absolute;right:18px;top:14px;border:0;background:none;color:#98a2b3;font-size:26px;cursor:pointer}.form-tabs{display:flex;gap:6px;margin:4px 0 14px}.form-tabs button{border:1px solid #d0d5dd;background:#fff;color:#344054;border-radius:8px;padding:8px 13px;font:600 12px Inter}.form-tabs button.active{background:#7f56d9;border-color:#7f56d9;color:#fff}.forms-card iframe{width:100%;flex:1;border:1px solid #eaecf0;border-radius:8px}';document.head.appendChild(formsStyle);
  const combinedButton = document.createElement('button');
  combinedButton.type = 'button';
  combinedButton.textContent = 'Combined capture';
  combinedButton.className = 'combined-form-tab';
  formsModal.querySelector('.form-tabs').appendChild(combinedButton);

  const combinedView = document.createElement('div');
  combinedView.className = 'combined-view';
  const questionFields = (prefix, count, label) => Array.from({length: count}, (_, index) =>
    `<label>${label} ${index + 1}<select name="${prefix}_${index + 1}"><option value="">Choose</option><option>1 · Strongly disagree</option><option>2 · Disagree</option><option>3 · Neutral</option><option>4 · Agree</option><option>5 · Strongly agree</option></select></label>`
  ).join('');
  combinedView.innerHTML = `
    <div class="combined-scroll">
      <form id="combinedCaptureForm">
        <div class="combined-dataset">
          <label>Save to dataset<select id="combinedDataset"></select></label>
          <label class="new-dataset-label">or create new dataset<input id="combinedDatasetName" placeholder="Optional dataset name"></label>
        </div>
        <h3>Registration details</h3>
        <div class="combined-grid">
          <label>Learner name<input required name="preassessment_learner_name"></label>
          <label>Surname<input required name="preassessment_learner_surname"></label>
          <label>ID number<input required name="preassessment_id_number" maxlength="13"></label>
          <label>Session date<input required type="date" name="preassessment_session_date"></label>
          <label>Session number<input name="preassessment_session_number"></label>
          <label>Province<input required name="preassessment_province"></label>
          <label>Municipality<input name="preassessment_municipality"></label>
          <label>Village/Town<input name="preassessment_village_town"></label>
          <label>Venue<input name="preassessment_venue"></label>
          <label>Sector<input name="preassessment_sector"></label>
          <label>Age<input type="number" name="preassessment_age"></label>
          <label>Gender<input name="preassessment_gender"></label>
          <label>Contact number<input name="preassessment_contact_number"></label>
        </div>
        <h3>Pre-assessment</h3>
        <div class="combined-grid">${questionFields('preassessment_pre_question', 10, 'Question')}</div>
        <h3>Post-assessment</h3>
        <div class="combined-grid">${questionFields('preassessment_post_question', 8, 'Question')}</div>
        <h3>Training evaluation</h3>
        <div class="combined-grid">${questionFields('preassessment_evaluation', 5, 'Evaluation')}</div>
        <div class="combined-actions">
          <button type="submit" class="primary-btn">Save combined response</button>
          <span id="combinedMessage"></span>
        </div>
      </form>
    </div>`;
  formsModal.querySelector('.forms-card').appendChild(combinedView);

  const combinedFrame = frame;
  const datasetSelect = combinedView.querySelector('#combinedDataset');
  api2('/api/datasets').then(ds => {
    datasetSelect.innerHTML = ds.map(d => `<option value="${esc(d.id)}">${esc(d.name)}</option>`).join('');
  });
  combinedButton.onclick = () => {
    formsModal.querySelectorAll('.form-tabs button').forEach(button => button.classList.remove('active'));
    combinedButton.classList.add('active');
    combinedFrame.style.display = 'none';
    combinedView.style.display = 'block';
  };
  formsModal.querySelectorAll('.form-tabs button:not(.combined-form-tab)').forEach(button => {
    button.addEventListener('click', () => {
      combinedButton.classList.remove('active');
      combinedView.style.display = 'none';
      combinedFrame.style.display = 'block';
    });
  });
  combinedView.querySelector('#combinedCaptureForm').onsubmit = async event => {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.target));
    let datasetId = datasetSelect.value;
    const name = combinedView.querySelector('#combinedDatasetName').value.trim();
    try {
      if (name) {
        const created = await api2('/api/datasets', {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({name})
        });
        datasetId = created.id;
      }
      await api2(`/api/form-responses?dataset_id=${encodeURIComponent(datasetId)}`, {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify(data)
      });
      combinedView.querySelector('#combinedMessage').textContent = 'Response saved to the selected dataset.';
      event.target.reset();
      await load();
    } catch (error) {
      combinedView.querySelector('#combinedMessage').textContent = 'Could not save this response.';
    }
  };
  const combinedStyle=document.createElement('style');combinedStyle.textContent='.combined-form-tab{border:1px solid #d0d5dd;background:#fff;color:#344054;border-radius:8px;padding:8px 13px;font:600 12px Inter}.combined-form-tab.active{background:#7f56d9;border-color:#7f56d9;color:#fff}.combined-view{display:none;flex:1;min-height:0}.combined-scroll{height:100%;overflow:auto;padding:4px 4px 18px}.combined-view h3{font:700 15px Inter;color:#101828;margin:20px 0 10px}.combined-dataset,.combined-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}.combined-dataset{padding:12px;background:#f9fafb;border:1px solid #eaecf0;border-radius:8px}.combined-view label{display:block;font:600 11px Inter;color:#344054}.combined-view input,.combined-view select{display:block;width:100%;margin-top:6px;padding:9px;border:1px solid #d0d5dd;border-radius:8px;background:#fff;font:12px Inter}.combined-actions{display:flex;align-items:center;gap:12px;margin-top:24px}.combined-actions span{color:#039855;font-size:12px}@media(max-width:700px){.combined-dataset,.combined-grid{grid-template-columns:1fr}}';document.head.appendChild(combinedStyle);
  const powerBiButton=document.createElement('button');powerBiButton.className='secondary-btn';powerBiButton.id='powerbiBtn';powerBiButton.textContent='Connect Power BI';q('.utility-actions')?.prepend(powerBiButton);
  powerBiButton.addEventListener('click',openPowerBi);
  const powerBiStyle=document.createElement('style');powerBiStyle.textContent='.integration-url{padding:10px;background:#f9fafb;border:1px solid #eaecf0;border-radius:8px;overflow-wrap:anywhere}.integration-url code{font-size:12px}#powerbiNav{display:flex;gap:13px;align-items:center;color:#9ba8c4;text-decoration:none;padding:12px;border-radius:8px;font-size:13px}#powerbiNav:hover{background:#28325a;color:#fff}';document.head.appendChild(powerBiStyle);
})();
