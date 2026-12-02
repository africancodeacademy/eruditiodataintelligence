(()=>{
  if(window.__recordBrowserLoaded)return;
  window.__recordBrowserLoaded=true;
  let browserDatasetId=null,browserVersion=0,browserUsesExplicitDataset=false,browserCapturerUserId=null;
  const q=s=>document.querySelector(s), esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const api=(url,options)=>datasetRequest(url,options,browserDatasetId || window.selectedDataset());
  const pageSize=50;
  const attachCalendar=input=>{
    if(!input || input.dataset.calendarReady)return;
    input.dataset.calendarReady='true';input.type='date';
    const wrap=document.createElement('div');wrap.className='record-date-field';
    input.before(wrap);wrap.append(input);
    const trigger=document.createElement('button');trigger.type='button';trigger.className='record-date-trigger';
    trigger.setAttribute('aria-label',input.name==='date_of_birth'?'Choose date of birth':'Choose session date');
    trigger.setAttribute('aria-expanded','false');
    trigger.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 10h18m-11 4h3m3 0h3m-9 3h3"/></svg>';
    wrap.append(trigger);
    const panel=document.createElement('div');panel.className='record-calendar';panel.hidden=true;panel.setAttribute('role','dialog');panel.setAttribute('aria-label','Choose a date');wrap.append(panel);
    let shown=new Date();
    const close=()=>{panel.hidden=true;trigger.setAttribute('aria-expanded','false');};
    const select=value=>{input.value=value;input.dispatchEvent(new Event('input',{bubbles:true}));input.dispatchEvent(new Event('change',{bubbles:true}));close();trigger.focus();};
    const render=()=>{
      const year=shown.getFullYear(),month=shown.getMonth(),today=new Date();
      const months=Array.from({length:12},(_,m)=>new Date(2000,m,1).toLocaleString('en',{month:'long'}));
      const max=input.name==='date_of_birth'?today.getFullYear():Math.max(today.getFullYear()+10,year);
      panel.innerHTML='<div class="calendar-heading"><button type="button" data-step="-1" aria-label="Previous month">‹</button><select aria-label="Month">'+months.map((m,i)=>`<option value="${i}" ${i===month?'selected':''}>${m}</option>`).join('')+'</select><select aria-label="Year">'+Array.from({length:max-1899},(_,i)=>max-i).map(y=>`<option ${y===year?'selected':''}>${y}</option>`).join('')+'</select><button type="button" data-step="1" aria-label="Next month">›</button></div><div class="calendar-days">'+['Mo','Tu','We','Th','Fr','Sa','Su'].map(d=>`<span>${d}</span>`).join('')+Array.from({length:(new Date(year,month,1).getDay()+6)%7},()=>'<i></i>').join('')+Array.from({length:new Date(year,month+1,0).getDate()},(_,i)=>{
        const day=i+1,value=`${year}-${String(month+1).padStart(2,'0')}-${String(day).padStart(2,'0')}`;
        const future=input.name==='date_of_birth'&&new Date(year,month,day)>today;
        return `<button type="button" data-date="${value}" aria-label="${day} ${months[month]} ${year}" aria-pressed="${value===input.value}" ${future?'disabled':''}>${day}</button>`;
      }).join('')+'</div><div class="calendar-footer"><button type="button" data-clear>Clear</button><button type="button" data-close>Done</button></div>';
      panel.querySelectorAll('[data-step]').forEach(button=>button.onclick=()=>{shown=new Date(year,month+Number(button.dataset.step),1);render();});
      panel.querySelector('[aria-label="Month"]').onchange=e=>{shown=new Date(year,Number(e.target.value),1);render();panel.querySelector('[aria-label="Month"]').focus();};
      panel.querySelector('[aria-label="Year"]').onchange=e=>{shown=new Date(Number(e.target.value),month,1);render();panel.querySelector('[aria-label="Year"]').focus();};
      panel.querySelectorAll('[data-date]').forEach(button=>button.onclick=()=>select(button.dataset.date));
      panel.querySelector('[data-clear]').onclick=()=>select('');panel.querySelector('[data-close]').onclick=()=>{close();trigger.focus();};
    };
    trigger.onclick=()=>{if(!panel.hidden){close();return;}document.querySelectorAll('.record-calendar').forEach(p=>p.hidden=true);shown=input.value?new Date(input.value+'T12:00:00'):new Date();render();panel.hidden=false;trigger.setAttribute('aria-expanded','true');panel.querySelector('select').focus();};
    wrap.addEventListener('keydown',e=>{if(e.key==='Escape'&&!panel.hidden){e.stopPropagation();close();trigger.focus();}});
    wrap.addEventListener('focusout',()=>setTimeout(()=>{if(!wrap.contains(document.activeElement))close();},0));
  };
  const bindIdentityFields=(form,identityStatus)=>{
    const grid=form.querySelector('.editor-grid');
    ['gender','age','session_date','date_of_birth','id_number','learner_name'].forEach(key=>{
      const field=form.elements[key]?.closest('label');if(field)grid.prepend(field);
    });
    const idInput = form.elements.id_number;
    ['date_of_birth','session_date'].forEach(key=>attachCalendar(form.elements[key]));
    if(!form.elements.id_type){
      const kind=document.createElement('input');kind.type='hidden';kind.name='id_type';kind.value='sa_id';form.append(kind);
    }
    form.elements.id_type.type='hidden';
    if(form.elements.id_type.parentElement.tagName==='LABEL')form.elements.id_type.parentElement.hidden=true;
    const kind=form.elements.id_type;
    let generatedValue=kind.value==='custom'?idInput.value:null;
    form.setGeneratedIdentity=value=>{generatedValue=value;kind.value='custom';idInput.value=value;validateIdentity();};
    idInput.required=true;
    idInput.inputMode = 'numeric';
    idInput.maxLength = 13;
    idInput.setAttribute('aria-describedby',identityStatus.id+(document.getElementById('customIdHelp')?' customIdHelp':''));
    form.elements.age.readOnly=true;
    if(form.elements.gender.tagName!=='SELECT'){
      const previous=form.elements.gender;
      const select=document.createElement('select');select.name='gender';
      select.innerHTML='<option value="">Select gender</option><option value="Female">Female</option><option value="Male">Male</option>';
      select.value=previous.value;previous.replaceWith(select);
    }
    const gender=form.elements.gender;
    gender.readOnly=false;
    gender.removeAttribute('aria-readonly');
    const dob=form.elements.date_of_birth;
    const updateBirthAge=()=>{
      if(kind.value!=='custom' && idInput.value)return;
      const now=new Date(new Date().toLocaleString('en-US',{timeZone:'Africa/Johannesburg'}));
      const birth=new Date((dob?.value||'')+'T00:00:00');
      form.elements.age.value=Number.isNaN(birth.getTime())||birth>now?'':now.getFullYear()-birth.getFullYear()-(now.getMonth()<birth.getMonth()||(now.getMonth()===birth.getMonth()&&now.getDate()<birth.getDate())?1:0);
    };
    dob?.addEventListener('input',updateBirthAge);
    const validateIdentity = () => {
      const value = idInput.value.trim();
      if(generatedValue!==null && value!==generatedValue){generatedValue=null;kind.value='sa_id';}
      if(kind.value==='custom' && value===generatedValue){
        idInput.setCustomValidity('');idInput.setAttribute('aria-invalid','false');identityStatus.textContent='';
        gender.required=true;gender.readOnly=false;updateBirthAge();return true;
      }
      let error = '', birth = null;
      gender.required=false;
      const localNow=new Date(Date.now()+2*60*60*1000);
      const today=new Date(localNow.getUTCFullYear(),localNow.getUTCMonth(),localNow.getUTCDate());
      if (!/^\d{13}$/.test(value)) error = 'Enter a valid 13-digit South African ID or use Generate custom ID.';
      else {
        const yy = Number(value.slice(0,2)), month = Number(value.slice(2,4)), day = Number(value.slice(4,6));
        let year = 2000 + yy;
        if (new Date(year,month-1,day) > today) year -= 100;
        birth = new Date(year,month-1,day);
        let sum = 0;
        for (let index = 0; index < 13; index++) { let digit = Number(value[index]); if (index % 2 === 1) { digit *= 2; if (digit > 9) digit -= 9; } sum += digit; }
        if (birth.getFullYear() !== year || birth.getMonth() !== month-1 || birth.getDate() !== day || birth > today) error = 'ID number contains an invalid date of birth.';
        else if (!/^[01]$/.test(value[10])) error = 'ID number contains an invalid citizenship digit.';
        else if (sum % 10 !== 0) error = 'ID number checksum is invalid.';
      }
      idInput.setCustomValidity(error);
      idInput.setAttribute('aria-invalid',String(Boolean(error)));
      identityStatus.textContent = error;
      if (!error) {
        if(dob)dob.value=`${birth.getFullYear()}-${String(birth.getMonth()+1).padStart(2,'0')}-${String(birth.getDate()).padStart(2,'0')}`;
        let age = today.getFullYear() - birth.getFullYear();
        if (today.getMonth() < birth.getMonth() || (today.getMonth() === birth.getMonth() && today.getDate() < birth.getDate())) age--;
        form.elements.age.value = String(age);
        form.elements.gender.value = Number(value.slice(6,10)) >= 5000 ? 'Male' : 'Female';

      } else {
        form.elements.age.value = ''; form.elements.gender.value = '';
      }
      return !error;
    };
    idInput.addEventListener('input',validateIdentity);
    idInput.addEventListener('blur',validateIdentity);
    idInput.addEventListener('invalid',event=>{event.preventDefault();validateIdentity();idInput.focus();});
    if(idInput.value)validateIdentity();
    return validateIdentity;
  };
  window.openNewRecord = async (returnToList=false) => {
    const datasetId = window.selectedDataset();
    const context=++browserVersion;browserDatasetId=datasetId;
    display('New record','<p role="status">Loading locations for this dataset...</p>','RECORD VIEWER',800);
    let locationRows,datasetChoices;
    let targetDatasetId='',destinationReady=false;
    try{
      locationRows=await window.datasetRequest('/api/locations',undefined,datasetId);
      datasetChoices=await window.datasetRequest('/api/datasets');
      if(window.authUser?.role==='data_capturer'){
        const assigned=window.authUser.assigned_dataset_ids||[window.authUser.assigned_dataset_id].filter(Boolean);
        datasetChoices=datasetChoices.filter(dataset=>assigned.includes(dataset.id));
      }
      if(context!==browserVersion || datasetId!==window.selectedDataset())return;
    }catch(error){
      if(context!==browserVersion || datasetId!==window.selectedDataset())return;
      display('New record',`<p role="alert">Could not load location choices: ${esc(error.message)}</p><button type="button" class="secondary-btn" id="retryNewRecord">Try again</button>`,'RECORD VIEWER',800);
      q('#retryNewRecord').onclick=()=>window.openNewRecord(returnToList);
      return;
    }
    const historyKey = 'eruditio-record-input-history-' + datasetId;
    let inputHistory = {};
    try { inputHistory = JSON.parse(localStorage.getItem(historyKey) || '{}') || {}; } catch {}
    const choices = {
      province:['Eastern Cape','Free State','Gauteng','KwaZulu-Natal','Limpopo','Mpumalanga','North West','Northern Cape','Western Cape'],
      gender:['Female','Male'],
      urban_rural:['Urban','Rural'],
      ethnic_group:['Black','Coloured','Indian','White','Other'],
      bank_account:['Yes','No'],
      employment_status:['Employed','Unemployed','Self-employed','Student','Retired','Other'],
      income_band:['Zero to R20833','More than R20833']
    };
    const suggested = new Set(['session_number','municipality','village_town','venue','sector','supplier_name','file_code','facilitator_name']);
    const optionsFor = key => [...new Set((window.rows || []).map(row => row[key]).filter(value => value != null && String(value).trim()).map(String))].sort((a,b)=>a.localeCompare(b));
    const keys = [...new Set(['learner_name','learner_surname','id_number','date_of_birth','session_date','age','gender',...Object.keys(detailLabels),'record_number','supplier_name','register_number','file_code','facilitator_name','urban_rural','ethnic_group','bank_account','income_band','register_match'])].filter(key=>key!=='session_number');
    display('New learner record', `<div class="record-browser-controls"><button type="button" class="secondary-btn" id="newRecordBack">Back to all records</button></div><form id="newFullRecordForm"><div class="editor-grid">${keys.map(key => {
      const numeric = key === 'age' || /assessment|impression/.test(key);
      const type = /^(session_date|date_of_birth)$/.test(key) ? 'date' : numeric ? 'number' : 'text';
      const required = ['learner_name','id_number'].includes(key) ? 'required' : '';
      if (key==='age')return `<label>Age<input name="age" type="text" readonly aria-readonly="true" placeholder="Calculated automatically"><small>From birthdate or South African ID</small></label>`;
      if (choices[key]) {
        const options = key==='gender' ? choices.gender : [...new Set([...choices[key],...optionsFor(key)])];
        return `<label>${esc(label(key))}<select name="${esc(key)}" ${required}><option value="">Select ${esc(label(key).toLowerCase())}</option>${options.map(value=>`<option value="${esc(value)}">${esc(value)}</option>`).join('')}</select></label>`;
      }
      const suggestions = suggested.has(key) ? optionsFor(key) : [];
      return `<label>${esc(label(key))}<input name="${esc(key)}" type="${type}" ${required} ${suggested.has(key)?`list="new-record-options-${key}"`:''} ${numeric ? 'min="0"' : ''} ${key.endsWith('_percent') ? 'max="100" step="0.01"' : ''}>${suggested.has(key)?`<datalist id="new-record-options-${key}">${suggestions.map(value=>`<option value="${esc(value)}"></option>`).join('')}</datalist>`:''}</label>`;
    }).join('')}</div><p id="newFullRecordError" role="alert"></p><div class="editor-actions"><button type="button" class="secondary-btn" id="newRecordCancel">Cancel</button><button type="submit" class="primary-btn">Save record</button></div></form>`, 'RECORD VIEWER', 800);
    q('#newRecordBack').onclick = () => open();
    q('#newRecordCancel').onclick = () => q('#utilityModal').classList.add('hidden');
    const form = q('#newFullRecordForm');
    const destination=document.createElement('label');
    destination.className='record-destination';
    destination.innerHTML='<span>Add record to dataset</span><select id="recordDestination" required><option value="">Choose a dataset</option>'+datasetChoices.map(d=>`<option value="${esc(d.id)}">${esc(d.name)}</option>`).join('')+'</select><small>Select the dataset where this learner record will be saved.</small>';
    // Keep the navigation and dataset choice together in the compact header row.
    q('#newRecordBack').parentElement.append(destination);
    // The dataset selector now follows the back button, so do not overwrite it.
    const destinationSelect=q('#recordDestination');
    let destinationVersion=0;
    destinationSelect.onchange=async()=>{
      const version=++destinationVersion;
      targetDatasetId=destinationSelect.value;destinationReady=false;
      const save=form.querySelector('[type="submit"]');save.disabled=true;
      ['province','municipality','village_town','venue'].forEach(key=>{form.elements[key].value='';form.elements[key].setCustomValidity('');});
      form.elements.province.dispatchEvent(new Event('change'));
      if(!targetDatasetId)return;
      try{
        const locations=await window.datasetRequest('/api/locations',undefined,targetDatasetId);
        if(version!==destinationVersion||context!==browserVersion)return;
        locationRows=locations;destinationReady=true;save.disabled=false;
        q('#newFullRecordError').textContent='';
        save.textContent='Save to '+datasetChoices.find(d=>d.id===targetDatasetId).name;
      }catch(error){if(version===destinationVersion)q('#newFullRecordError').textContent='Could not load this dataset. Select it again to retry.';}
    };
    if(window.authUser?.role==='data_capturer'){
      destinationSelect.value=window.selectedDataset();
      destinationSelect.disabled=datasetChoices.length<2;
      destinationSelect.dispatchEvent(new Event('change'));
    }
    const normaliseLocation = value => String(value || '').trim().toLowerCase();
    const locationSuggestions = new Map();
    const matchingLocations = () => locationRows.filter(row=>normaliseLocation(row.province)===normaliseLocation(form.elements.province.value));
    const validateLocations = () => {
      const province = form.elements.province.value, municipality = form.elements.municipality.value, village = form.elements.village_town.value, venue = form.elements.venue.value;
      let error = '';
      const rows = matchingLocations();
      if ((municipality || village || venue) && !province) error = 'Choose a province before entering a municipality, town or venue.';
      else if (municipality && !rows.some(row=>normaliseLocation(row.municipality)===normaliseLocation(municipality))) error = 'Choose a municipality recorded for the selected province.';
      else if (village && !rows.some(row=>normaliseLocation(row.village_town)===normaliseLocation(village) && (!municipality || normaliseLocation(row.municipality)===normaliseLocation(municipality)))) error = 'Choose a village/town recorded for the selected province and municipality.';
      if(!error && venue && !rows.some(row=>normaliseLocation(row.venue)===normaliseLocation(venue) && (!municipality || normaliseLocation(row.municipality)===normaliseLocation(municipality)) && (!village || normaliseLocation(row.village_town)===normaliseLocation(village))))error='Choose a venue recorded for the selected province, municipality and town.';
      form.elements.venue.setCustomValidity(error);
      form.elements.municipality.setCustomValidity(error);
      form.elements.village_town.setCustomValidity(error);
      return error;
    };
    form.setAttribute('autocomplete','off');
    form.querySelectorAll('input').forEach(input=>{
      input.setAttribute('autocomplete','off');
      input.setAttribute('autocorrect','off');
      input.setAttribute('autocapitalize','off');
      input.spellcheck = false;
    });
    form.prepend(q('#newFullRecordError'));
    form.querySelectorAll('input[type="text"]').forEach(input => {
      if(input.readOnly)return;
      if (['learner_name','learner_surname','id_number','contact_number','register_match','register_number','record_number'].includes(input.name)) {
        input.autocomplete = 'new-password';
        return;
      }
      const datalist = input.hasAttribute('list') ? document.getElementById(input.getAttribute('list')) : null;
      const previous = Array.isArray(inputHistory[input.name]) ? inputHistory[input.name].filter(value=>typeof value==='string') : [];
      const values = [...new Set([...previous,...(datalist ? [...datalist.options].map(option=>option.value) : optionsFor(input.name))])].sort((a,b)=>a.localeCompare(b));
      input.removeAttribute('list'); datalist?.remove();
      // Browsers may ignore "off" on fields recognised as personal details.
      input.autocomplete = 'new-password';
      input.classList.add('record-suggest-input');
      input.parentElement.classList.add('record-suggest-field');
      const menu = document.createElement('div');
      menu.className = 'record-suggest-menu'; menu.hidden = true;
      menu.id = 'suggest-' + input.name; menu.setAttribute('role','listbox');
      input.setAttribute('role','combobox'); input.setAttribute('aria-controls',menu.id); input.setAttribute('aria-expanded','false'); input.setAttribute('aria-autocomplete','list');
      input.after(menu);
      let active = -1;
      const close = () => { menu.hidden = true; input.setAttribute('aria-expanded','false'); input.removeAttribute('aria-activedescendant'); active = -1; };
      const show = () => {
        let available = values;
        if (['municipality','village_town','venue'].includes(input.name)) {
          const matching = matchingLocations().filter(row=>input.name==='municipality' || ((!form.elements.municipality.value || normaliseLocation(row.municipality)===normaliseLocation(form.elements.municipality.value)) && (input.name!=='venue' || !form.elements.village_town.value || normaliseLocation(row.village_town)===normaliseLocation(form.elements.village_town.value))));
          available = [...new Set(matching.map(row=>row[input.name]).filter(Boolean).map(String))].sort((a,b)=>a.localeCompare(b));
        }
        const matches = available.filter(value=>value.toLowerCase().includes(input.value.toLowerCase())).slice(0,50);
        menu.replaceChildren(); active = -1;
        matches.forEach((value,index)=>{
          const option = document.createElement('div'); option.className = 'record-suggest-option'; option.id = menu.id+'-'+index; option.setAttribute('role','option'); option.textContent = value;
          option.addEventListener('mousedown',event=>event.preventDefault());
          option.onclick = () => { input.value = value; close(); input.dispatchEvent(new Event('change',{bubbles:true})); };
          menu.append(option);
        });
        menu.hidden = !matches.length; input.setAttribute('aria-expanded',String(Boolean(matches.length)));
      };
      input.addEventListener('focus',show); input.addEventListener('click',show); input.addEventListener('input',show); input.addEventListener('blur',close);
      if (['municipality','village_town','venue'].includes(input.name)) locationSuggestions.set(input.name,close);
      input.addEventListener('keydown',event=>{
        if(event.key === 'Escape'){close();return;}
        if(event.key === 'Enter' && !menu.hidden && active >= 0){event.preventDefault();menu.children[active].click();return;}
        if(event.key !== 'ArrowDown' && event.key !== 'ArrowUp')return;
        event.preventDefault();if(menu.hidden)show();if(!menu.children.length)return;
        active = (active + (event.key === 'ArrowDown'?1:-1) + menu.children.length)%menu.children.length;
        [...menu.children].forEach((option,index)=>{option.classList.toggle('active',index===active);option.setAttribute('aria-selected',String(index===active));});
        input.setAttribute('aria-activedescendant',menu.children[active].id);menu.children[active].scrollIntoView({block:'nearest'});
      });
    });
    form.elements.province.addEventListener('change',()=>{
      form.elements.municipality.value = ''; form.elements.village_town.value = ''; form.elements.venue.value='';
      ['municipality','village_town','venue'].forEach(key=>{form.elements[key].disabled=!form.elements.province.value;});
      locationSuggestions.forEach(close=>close()); validateLocations();
    });
    form.elements.municipality.addEventListener('change',()=>{
      form.elements.village_town.value = ''; form.elements.venue.value='';locationSuggestions.forEach(close=>close());validateLocations();
    });
    form.elements.village_town.addEventListener('change',()=>{form.elements.venue.value='';locationSuggestions.forEach(close=>close());validateLocations();});
    ['municipality','village_town','venue'].forEach(key=>{
      form.elements[key].disabled=true;
      const input = form.elements[key];
      input.addEventListener('input',()=>{['municipality','village_town','venue'].forEach(key=>form.elements[key].setCustomValidity(''));});
      input.addEventListener('blur',()=>{const error=validateLocations();if(error)q('#newFullRecordError').textContent=error;});
      input.addEventListener('invalid',event=>{event.preventDefault();q('#newFullRecordError').textContent=validateLocations();input.focus();});
    });
    const idInput=form.elements.id_number;
    idInput.setAttribute('aria-describedby','customIdHelp');
    idInput.placeholder='Enter a 13-digit ID number';
    idInput.insertAdjacentHTML('afterend','<div class="custom-id-actions"><button type="button" class="secondary-btn" id="generateCustomId"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="3"/><path d="M7 10h4m-4 4h7m3-5v6m-3-3h6"/></svg>Generate custom ID</button><small id="customIdHelp">No ID available? Generate a custom 13-digit identifier.</small></div>');
    q('#customIdHelp').textContent='DOB (YYMMDD) + training date (DDMM) + first two letters of name + surname initial. 13 characters.';
    q('#generateCustomId').onclick=()=>{
      const parts=form.elements.learner_name.value.trim().split(/\s+/);
      const first=(parts[0]||'').toLowerCase().replace(/[^a-z]/g,'');
      const surname=(form.elements.learner_surname?.value.trim() || (parts.length>1?parts.at(-1):'')).toLowerCase().replace(/[^a-z]/g,'');
      const birth=form.elements.date_of_birth.value,training=form.elements.session_date.value;
      let error='';
      if(first.length<2 || !surname)error='Enter a first name with at least two letters and a surname before generating an ID.';
      else if(!birth || !training || !form.elements.date_of_birth.validity.valid || !form.elements.session_date.validity.valid)error='Enter a valid date of birth and training date before generating an ID.';
      else if(birth>training)error='Date of birth must be on or before the training date.';
      if(error){q('#newFullRecordError').textContent=error;return;}
      form.setGeneratedIdentity(birth.slice(2,4)+birth.slice(5,7)+birth.slice(8,10)+training.slice(8,10)+training.slice(5,7)+first.slice(0,2)+surname[0]);
    };
    const validateIdentity=bindIdentityFields(form,q('#newFullRecordError'));
    q('#newFullRecordForm').onsubmit = async event => {
      event.preventDefault();
      if(context!==browserVersion || datasetId!==window.selectedDataset())return;
      if (!validateIdentity()) { idInput.focus(); return; }
      if(!targetDatasetId||!destinationReady){q('#newFullRecordError').textContent='Choose a dataset before saving.';destinationSelect.focus();return;}
      const locationError = validateLocations();
      if (locationError) { q('#newFullRecordError').textContent=locationError; form.elements.municipality.focus(); return; }
      const button = event.submitter;
      button.disabled = true;
      q('#newFullRecordError').textContent = '';
      try {
        const payload = Object.fromEntries([...new FormData(event.target)].filter(([,value]) => value !== ''));
        destinationSelect.disabled=true;
        await window.datasetRequest('/api/records', {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(payload)}, targetDatasetId);
        try {
          form.querySelectorAll('input[type="text"]').forEach(input=>{
            const value = input.value.trim();
            if (value) inputHistory[input.name] = [...new Set([value,...(Array.isArray(inputHistory[input.name]) ? inputHistory[input.name] : [])])].slice(0,20);
          });
          localStorage.setItem('eruditio-record-input-history-'+targetDatasetId,JSON.stringify(inputHistory));
        } catch {}
        if(context!==browserVersion || datasetId!==window.selectedDataset())return;
        q('#utilityModal').classList.add('hidden');
        await load();
        document.dispatchEvent(new CustomEvent('recordschange'));
        if(returnToList && datasetId===window.selectedDataset())await open();
      } catch (error) {
        if(context!==browserVersion || datasetId!==window.selectedDataset() || !q('#newFullRecordError'))return;
        q('#newFullRecordError').textContent = `Could not save this record: ${error.message}`;
        button.disabled = false;
        destinationSelect.disabled=false;
      }
    };
    q('#newFullRecordForm input')?.focus();
  };
  let all=[],filtered=[],term='',page=0,index=0;
  const deleteRecord=async(record,button)=>{
    if(!record || button.disabled)return;
    const datasetId=record.dataset_id||browserDatasetId,version=browserVersion,capturerScope=browserCapturerUserId;
    const isCurrent=()=>version===browserVersion&&(capturerScope?browserCapturerUserId===capturerScope:datasetId===window.selectedDataset());
    button.disabled=true;
    const name=[record.learner_name,record.learner_surname].filter(Boolean).join(' ')||'this learner';
    const accepted=await window.confirmActionInPage(`Delete the record for ${name} (session ${record.session_number || 'unspecified'}) from ${window.datasetName()}? You can restore it from the Recycle bin for 30 days.`,'Delete record');
    if(!accepted || !isCurrent()){button.disabled=false;return;}
    try{
      await window.datasetRequest(`/api/records/${record.id}`,{method:'DELETE'},datasetId);
      if(!isCurrent())return;
      all=all.filter(r=>r.id!==record.id);
      filtered=filtered.filter(r=>r.id!==record.id);
      if(!q('#utilityModal').classList.contains('hidden') && (q('#recordCount') || q('#backToRecords'))){
        renderList();
        q('#recordDeleteStatus').textContent='Record moved to Recycle bin. Restore it within 30 days.';
      }
      try{await window.load();}catch{if(q('#recordDeleteStatus'))q('#recordDeleteStatus').textContent='Record moved to Recycle bin. Refresh the dashboard to update totals.';}
      document.dispatchEvent(new CustomEvent('recordschange'));
    }catch(error){
      if(isCurrent() && q('#recordDeleteStatus'))q('#recordDeleteStatus').textContent=`Could not delete this record: ${error.message}`;
      button.disabled=false;
    }
  };
  const display=(title,body,label='RECORD VIEWER',width=1100)=>{q('#utilityTitle').textContent=title;q('#utilityLabel').textContent=label;q('#utilityBody').innerHTML=body;const card=q('#utilityModal .modal-card');card.style.width=`min(${width}px, calc(100vw - 32px))`;card.style.maxWidth='calc(100vw - 32px)';card.style.maxHeight='calc(100dvh - 32px)';card.style.overflow='auto';card.scrollTop=0;q('#utilityModal').classList.remove('hidden')};
  const detailLabels={learner_name:'Learner Name',learner_surname:'Surname',id_number:'ID number',session_date:'Session date',session_number:'Session number',province:'Province',municipality:'Municipality',village_town:'Village/Town',venue:'Venue',sector:'Sector',gender:'Gender',age:'Age',contact_number:'Contact number',employment_status:'Employment status',pre_assessment:'Pre assessment score',pre_assessment_percent:'Pre assessment %',post_assessment:'Post assessment score',post_assessment_percent:'Post assessment %',overall_impression:'Overall impression score',overall_impression_percent:'Overall impression %'};
  const label=k=>detailLabels[k]||k.replaceAll('_',' ').replace(/\b\w/g,c=>c.toUpperCase());
  const fieldsFor=r=>[...Object.keys(detailLabels),...Object.keys(r).filter(k=>!Object.hasOwn(detailLabels,k)&&k!=='raw_json')].filter((k,i,a)=>a.indexOf(k)===i);
  const details=r=>fieldsFor(r).map(k=>`<div><dt>${esc(label(k))}</dt><dd>${esc(k.endsWith('_percent')&&typeof r[k]==='number'?`${(r[k]<=1?r[k]*100:r[k]).toFixed(2)}%`:r[k]??'—')}</dd></div>`).join('');
  const pageButton=(id,label,path,disabled)=>`<button type="button" class="secondary-btn record-nav-icon" id="${id}" aria-label="${label}" title="${label}" ${disabled?'disabled':''}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg></button>`;
  const jumpForm=(kind,current,total)=>`<form class="record-jump" id="${kind}JumpForm"><label for="${kind}Jump">Go to ${kind}</label><input id="${kind}Jump" type="number" min="1" max="${total}" value="${current}" ${total?'':'disabled'}><span>of ${total.toLocaleString()}</span><button type="submit" ${total?'':'disabled'}>Go</button><span id="${kind}JumpError" role="alert"></span></form>`;
  const bindJump=(kind,total,move)=>{q(`#${kind}JumpForm`).onsubmit=e=>{e.preventDefault();const input=q(`#${kind}Jump`),n=Number(input.value);if(!Number.isInteger(n)||n<1||n>total){q(`#${kind}JumpError`).textContent=`Enter a number from 1 to ${total}.`;input.focus();return}move(n-1)}};
  const renderList=()=>{
    const pages=Math.ceil(filtered.length/pageSize);page=Math.max(0,Math.min(page,Math.max(0,pages-1)));const start=page*pageSize,rows=filtered.slice(start,start+pageSize);
    const capturer=window.authUser?.role==='data_capturer';
    display(browserCapturerUserId?'This data capturer’s records':capturer?'My records':'All learner records',`<div class="full-records-toolbar"><label>Search records <input id="recordSearch" type="search" value="${esc(term)}" placeholder="Search any field"></label><span id="recordCount">${filtered.length.toLocaleString()} matching / ${all.length.toLocaleString()} total records</span><button type="button" class="secondary-btn" id="addRecordFromList">+ Add record</button>${capturer?'':'<button type="button" class="secondary-btn" id="openRecycleBin">Recycle bin</button>'}</div><div class="record-list-table"><table><thead><tr><th>LEARNER</th><th>SESSION</th><th>PROVINCE</th><th>DATE</th><th>ASSESSMENT</th><th>STATUS</th><th>ACTIONS</th></tr></thead><tbody>${rows.map(r=>`<tr data-browser-id="${esc(r.id)}" tabindex="0"><td><button class="text-link" type="button">${esc([r.learner_name,r.learner_surname].filter(Boolean).join(' ')||'Unnamed learner')}</button></td><td>${esc(r.session_number||'—')}</td><td>${esc(r.province||'—')}</td><td>${esc(r.session_date||'—')}</td><td>${esc(r.post_assessment_percent==null?'—':`${(Number(r.post_assessment_percent)<=1?Number(r.post_assessment_percent)*100:Number(r.post_assessment_percent)).toFixed(2)}%`)}</td><td>${esc(capturer?(r.capture_status==='draft'?'Draft':'Submitted'):(r.validation_status||'Validated'))}</td><td>${!capturer||r.capture_status==='draft'?`<button type="button" class="secondary-btn danger" data-delete-record="${esc(r.id)}" aria-label="Delete ${esc([r.learner_name,r.learner_surname].filter(Boolean).join(' ')||'record')}">Delete</button>`:'<span class="record-locked">Locked</span>'}</td></tr>`).join('')||'<tr><td colspan="7">No records match your search.</td></tr>'}</tbody></table></div><p id="recordDeleteStatus" role="status"></p><div class="record-browser-controls"><button class="secondary-btn" id="firstPage" ${page===0?'disabled':''}>First page</button><button class="secondary-btn" id="prevPage" ${page===0?'disabled':''}>Previous page</button><span id="pageSummary">${filtered.length?`Records ${start+1}–${Math.min(start+pageSize,filtered.length)} of ${filtered.length.toLocaleString()}`:'No records'} · Page ${pages?page+1:0} of ${pages}</span><button class="secondary-btn" id="nextPage" ${page+1>=pages?'disabled':''}>Next page</button><button class="secondary-btn" id="lastPage" ${page+1>=pages?'disabled':''}>Last page</button>${jumpForm('page',pages?page+1:0,pages)}</div>`,'RECORD VIEWER');
    q('#addRecordFromList').onclick=()=>window.openNewRecord(true);
    if(q('#openRecycleBin'))q('#openRecycleBin').onclick=openRecycleBin;
    const pageIcons={firstPage:['First page','M11 6 5 12 11 18M19 6 13 12 19 18'],prevPage:['Previous page','M14 6 8 12 14 18'],nextPage:['Next page','M10 6 16 12 10 18'],lastPage:['Last page','M5 6 11 12 5 18M13 6 19 12 13 18']};
    Object.entries(pageIcons).forEach(([id,[label,path]])=>{const button=q(`#${id}`);if(!button)return;button.classList.add('record-nav-icon');button.setAttribute('aria-label',label);button.title=label;button.textContent='';button.innerHTML=`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg>`});
    q('#recordSearch').oninput=e=>{term=e.target.value;const needle=term.toLowerCase();filtered=all.filter(r=>Object.entries(r).some(([k,v])=>k!=='raw_json'&&String(v??'').toLowerCase().includes(needle)));page=0;renderList()};
    q('#firstPage').onclick=()=>{page=0;renderList()};q('#prevPage').onclick=()=>{page--;renderList()};q('#nextPage').onclick=()=>{page++;renderList()};q('#lastPage').onclick=()=>{page=pages-1;renderList()};bindJump('page',pages,n=>{page=n;renderList()});
    q('#utilityBody').querySelectorAll('[data-browser-id]').forEach(row=>{const openRow=()=>{index=filtered.findIndex(r=>String(r.id)===row.dataset.browserId);showRecord()};row.onclick=e=>{if(!e.target.closest('[data-delete-record]'))openRow()};row.onkeydown=e=>{if(e.target.closest('[data-delete-record]'))return;if(e.key==='Enter'||e.key===' '){e.preventDefault();openRow()}}});
    q('#utilityBody').querySelectorAll('[data-delete-record]').forEach(button=>button.onclick=event=>{event.stopPropagation();deleteRecord(all.find(r=>String(r.id)===button.dataset.deleteRecord),button);});
  };
  const editor=(r)=>{const hidden=new Set(['session_number','dataset_id','id','import_id','record_number','supplier_name','register_number','file_code','raw_json','created_by_user_id','capture_status','submitted_at']);const keys=fieldsFor(r).filter(k=>!hidden.has(k));return `<form id="recordEditor"><div class="editor-grid">${keys.map(k=>`<label>${esc(label(k))}<input name="${esc(k)}" value="${esc(r[k]??'')}" ${['age','gender'].includes(k)?'readonly aria-readonly="true"':''}></label>`).join('')}</div><p id="recordSaveError" role="alert"></p><div class="editor-actions"><button type="button" class="secondary-btn" id="cancelRecordEdit">Cancel</button><button class="primary-btn" type="submit">Save record</button></div></form>`};
  const recordNavButton=(id,label,direction,edge,disabled)=>`<button type="button" class="secondary-btn record-nav-icon" id="${id}" aria-label="${label}" title="${label}" ${disabled?'disabled':''}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${edge?(direction==='left'?'<path d="m11 6-6 6 6 6M19 6l-6 6 6 6"/>':'<path d="m5 6 6 6-6 6M13 6l6 6-6 6"/>'):(direction==='left'?'<path d="m14 6-6 6 6 6"/>':'<path d="m10 6 6 6-6 6"/>')}</svg></button>`;
  const showRecord=(editing=false)=>{
    const r=filtered[index];if(!r)return;
    if(browserCapturerUserId&&r.dataset_id)browserDatasetId=r.dataset_id;
    const canEdit=window.authUser?.role!=='data_capturer'||r.capture_status==='draft';
    if(editing&&!canEdit)editing=false;
    const pos=index+1,total=filtered.length;
    display(editing?'Edit record':'Record details',`<div class="record-browser-controls"><button class="secondary-btn" id="backToRecords">Back to all records</button>${recordNavButton('firstRecord','First record','left',true,index===0||editing)}${recordNavButton('previousRecord','Previous record','left',false,index===0||editing)}<span>Record ${pos.toLocaleString()} of ${total.toLocaleString()}</span>${recordNavButton('nextRecord','Next record','right',false,index===total-1||editing)}${recordNavButton('lastRecord','Last record','right',true,index===total-1||editing)}${jumpForm('record',pos,total)}</div>${editing?editor(r):`<h3>${esc([r.learner_name,r.learner_surname].filter(Boolean).join(' ')||'Unnamed learner')}</h3>${canEdit?'':'<p class="record-lock-notice">Submitted — only an administrator can edit this record.</p>'}<dl class="record-details">${details(r)}</dl>${canEdit?'<div class="editor-actions"><button class="secondary-btn" id="switchToEdit">Edit record</button><button type="button" class="secondary-btn danger" id="deleteViewedRecord">Delete record</button></div>':''}<p id="recordDeleteStatus" role="status"></p>`}`,'RECORD VIEWER',800);
    q('#backToRecords').onclick=()=>renderList();q('#firstRecord').onclick=()=>{index=0;showRecord()};q('#previousRecord').onclick=()=>{index--;showRecord()};q('#nextRecord').onclick=()=>{index++;showRecord()};q('#lastRecord').onclick=()=>{index=total-1;showRecord()};bindJump('record',total,n=>{index=n;showRecord()});
    q('#deleteViewedRecord')?.addEventListener('click',event=>deleteRecord(r,event.currentTarget));
    q('#switchToEdit')?.addEventListener('click',()=>showRecord(true));q('#cancelRecordEdit')?.addEventListener('click',()=>showRecord());
    if(q('#recordEditor'))bindIdentityFields(q('#recordEditor'),q('#recordSaveError'));
    q('#recordEditor')?.addEventListener('submit',async e=>{e.preventDefault();const button=e.submitter;button.disabled=true;try{const payload=Object.fromEntries(new FormData(e.target));await api(`/api/records/${r.id}`,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});Object.assign(r,payload);await load();showRecord()}catch(error){q('#recordSaveError').textContent=`Could not save this record: ${error.message}`;button.disabled=false}});
  };
  const open=async(recordId,explicitDatasetId,capturerUserId)=>{const version=++browserVersion;browserUsesExplicitDataset=Boolean(explicitDatasetId);browserCapturerUserId=capturerUserId||null;browserDatasetId=explicitDatasetId||window.selectedDataset();const datasetId=browserDatasetId;const isCurrent=()=>version===browserVersion&&(browserUsesExplicitDataset?browserDatasetId===datasetId:datasetId===window.selectedDataset());display('Loading records','<p role="status">Loading this data capturer’s records…</p>','RECORD VIEWER');try{const rows=[];for(let offset=0;;offset+=1000){let batch;if(capturerUserId){const response=await fetch(`/auth/users/${encodeURIComponent(capturerUserId)}/captured-records/details?limit=1000&offset=${offset}`);batch=await response.json();if(!response.ok)throw Error(batch.detail||'Could not load this data capturer’s records')}else batch=await api(`/api/records?limit=1000&offset=${offset}`);if(!isCurrent())return;rows.push(...batch);if(batch.length<1000)break}all=rows;term='';filtered=all;page=0;if(recordId!==undefined){index=filtered.findIndex(r=>String(r.id)===String(recordId));if(index<0)throw Error('This record is not in this data capturer’s records.');showRecord()}else renderList()}catch(error){if(!isCurrent())return;console.error('Could not load records',error);display('Could not load records',`<p role="alert">${esc(error.message)}. Try again.</p><button class="secondary-btn" id="retryRecords">Try again</button>`,'RECORD VIEWER');q('#retryRecords').onclick=()=>open(recordId,explicitDatasetId,capturerUserId)}};
  const openRecycleBin=async()=>{
    const version=++browserVersion;
    browserDatasetId=window.selectedDataset();
    const datasetId=browserDatasetId;
    display('Recycle bin','<p role="status">Loading deleted records...</p>','DELETED RECORDS');
    try{
      const deleted=await window.datasetRequest('/api/recycle-bin',undefined,datasetId);
      if(version!==browserVersion || datasetId!==window.selectedDataset())return;
      const date=value=>new Date(value).toLocaleString('en-ZA');
      display('Recycle bin',`<div class="record-browser-controls"><button type="button" class="secondary-btn" id="binBackToRecords">Back to all records</button><span>${esc(window.datasetName())}</span></div><p>Deleted records can be restored for 30 days. Expired records are permanently removed. Restoring returns the record to this dataset and updates its totals.</p><p id="recycleBinStatus" role="status"></p><div class="record-list-table"><table><thead><tr><th>Learner</th><th>Session</th><th>Province</th><th>Deleted</th><th>Expires</th><th>Action</th></tr></thead><tbody>${deleted.map(r=>`<tr><td>${esc([r.learner_name,r.learner_surname].filter(Boolean).join(' ')||'Unnamed learner')}</td><td>${esc(r.session_number||'—')}</td><td>${esc(r.province||'—')}</td><td>${esc(date(r.deleted_at))}</td><td>${esc(date(r.expires_at))}</td><td><button type="button" class="secondary-btn" data-restore-record="${r.id}">Restore</button></td></tr>`).join('')||'<tr><td colspan="6">No deleted records in this dataset.</td></tr>'}</tbody></table></div>`,'DELETED RECORDS');
      q('#binBackToRecords').onclick=()=>open();
      q('#utilityBody').querySelectorAll('[data-restore-record]').forEach(button=>button.onclick=async()=>{
        if(button.disabled)return;
        button.disabled=true;
        try{
          await window.datasetRequest(`/api/recycle-bin/${button.dataset.restoreRecord}/restore`,{method:'POST'},datasetId);
          if(version!==browserVersion || datasetId!==window.selectedDataset())return;
          await openRecycleBin();
          if(datasetId===window.selectedDataset() && q('#recycleBinStatus'))q('#recycleBinStatus').textContent='Record restored.';
          try{await window.load();}catch{if(q('#recycleBinStatus'))q('#recycleBinStatus').textContent='Record restored. Refresh the dashboard to update totals.';}
          document.dispatchEvent(new CustomEvent('recordschange'));
        }catch(error){
          if(version===browserVersion && datasetId===window.selectedDataset() && q('#recycleBinStatus'))q('#recycleBinStatus').textContent=`Could not restore this record: ${error.message}`;
          button.disabled=false;
        }
      });
    }catch(error){
      if(version!==browserVersion || datasetId!==window.selectedDataset())return;
      display('Recycle bin',`<p id="recycleBinStatus" role="alert">Could not load deleted records: ${esc(error.message)}</p><button type="button" class="secondary-btn" id="retryRecycleBin">Try again</button>`,'DELETED RECORDS');
      q('#retryRecycleBin').onclick=openRecycleBin;
    }
  };
  const binNav=document.createElement('a');
  binNav.href='#recycle-bin';binNav.id='recycleBinNav';
  binNav.innerHTML='<svg class="ui-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7"/></svg> Recycle bin';
  binNav.onclick=event=>{event.preventDefault();openRecycleBin();};
  document.querySelector('.sidebar nav').append(binNav);
  window.openRecordViewer = (recordId,datasetId,capturerUserId) => open(recordId,datasetId,capturerUserId);
  document.addEventListener('datasetchange',()=>{
    browserVersion++;browserDatasetId=null;browserUsesExplicitDataset=false;browserCapturerUserId=null;all=[];filtered=[];
    if(q('#recordCount') || q('#backToRecords') || q('#recycleBinStatus') || q('#newFullRecordForm'))q('#utilityModal').classList.add('hidden');
  });
  q('#viewAllBtn')?.addEventListener('click',()=>open());
  document.addEventListener('click',e=>{const row=e.target.closest('#recordsBody tr[data-record-id]');if(row)open(row.dataset.recordId)});
  document.addEventListener('keydown',e=>{if(e.key==='Escape')q('#utilityModal')?.classList.add('hidden')});
  const css=document.createElement('style');css.textContent='.record-browser-controls{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin:16px 0;color:#111!important}.record-browser-controls>span,.record-browser-controls .record-jump,.record-jump label,.record-jump span{color:#111!important}.record-browser-controls button,.record-jump button{color:#111!important}.record-browser-controls button:disabled{opacity:.45;cursor:not-allowed}.record-list-table{overflow:auto;max-height:55vh}.record-list-table table{width:100%;min-width:780px;border-collapse:collapse}.record-list-table th,.record-list-table td{padding:10px;border-bottom:1px solid #eaecf0;text-align:left}.record-list-table th{font-size:10px;color:#667085;letter-spacing:.6px}.record-list-table tr[data-browser-id]{cursor:pointer}.record-list-table tr[data-browser-id]:hover{background:#f9fafb}.full-records-toolbar{display:flex;justify-content:space-between;align-items:center;gap:14px;margin:10px 0 16px;color:#667085;font-size:12px}.full-records-toolbar input{display:block;width:min(340px,75vw);margin-top:6px;padding:9px 11px;border:1px solid #d0d5dd;border-radius:8px}.record-details{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}.record-details div{min-width:0;padding:12px;background:#f9fafb;border:1px solid #eaecf0;border-radius:8px}.record-details dt{font-size:11px;color:#667085}.record-details dd{margin:6px 0 0;white-space:pre-wrap;overflow-wrap:anywhere;color:#101828}.record-jump{display:flex;align-items:center;gap:6px;font-size:11px;color:#111!important}.record-jump input{width:64px;padding:7px;border:1px solid #d0d5dd;border-radius:7px}.record-jump button{border:1px solid #d0d5dd;background:#fff;border-radius:7px;padding:7px 9px}.record-jump-error{color:#b42318}.editor-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}.editor-grid label{font-size:11px;font-weight:600;color:#344054}.editor-grid input{display:block;width:100%;margin-top:6px;padding:9px;border:1px solid #d0d5dd;border-radius:8px}.editor-actions{display:flex;justify-content:flex-end;gap:8px;margin-top:18px}#recordSaveError{color:#b42318}@media(max-width:700px){.record-details,.editor-grid{grid-template-columns:1fr}.full-records-toolbar{align-items:flex-start;flex-direction:column}}';document.head.appendChild(css);
  const recordTypography=document.createElement('style');recordTypography.textContent='.record-details dt{font-family:Inter,"Segoe UI",sans-serif;font-size:18px;font-weight:400;color:#101828}.record-details dd{font-family:Inter,"Segoe UI",sans-serif;font-size:20px;font-weight:400;line-height:1.4}.record-nav-icon{display:inline-flex!important;align-items:center;justify-content:center;width:46px;height:42px;padding:8px!important}.record-nav-icon svg{width:22px;height:22px;fill:none;stroke:currentColor;stroke-width:1.6;stroke-linecap:round;stroke-linejoin:round}.record-nav-icon:disabled{opacity:.45;cursor:not-allowed}';document.head.appendChild(recordTypography);
})();
