(()=>{
  const api=(url,options)=>fetch(url,options).then(response=>{if(!response.ok)throw Error('request failed');return response.json()});
  const esc=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
  const radioQuestions=(prefix,items,options,offset=0)=>items.map((question,index)=>`<fieldset class="g-question"><legend class="g-numbered-legend"><span class="g-question-number">${index+offset+1}.</span><span>${esc(question).replace(/\n/g,'<br>')}</span><b>*</b></legend><div class="g-scale${options.length===5&&options.every((option,optionIndex)=>option===String(optionIndex+1))?' g-scale-five':''}${prefix==='form3_attitudes'?' g-star-scale':''}">${options.map(option=>`<label><input required type="radio" name="preassessment_${prefix}_q${index+offset+1}" value="${esc(option)}">${prefix==='form3_attitudes'?`<span class="g-rating-star" aria-label="${esc(option)}">★</span>`:esc(option)}</label>`).join('')}</div></fieldset>`).join('');
  const field=(key,label,type='text',options=null,required=true)=>(type==='textarea'||key.endsWith('workshop_comments'))?`<label class="g-comment"><span>${esc(label)} ${required?'<b>*</b>':''}</span><textarea name="preassessment_${key}" rows="5" ${required?'required':''}></textarea></label>`:`<label>${esc(label)} ${required?'<b>*</b>':''}${options?`<select name="preassessment_${key}" ${required?'required':''}><option value="">Choose</option>${options.map(option=>`<option value="${esc(option)}">${esc(option)}</option>`).join('')}</select>`:`<input name="preassessment_${key}" type="${type}" ${required?'required':''}>`}</label>`;
  const section=(title,content,instructions='')=>`<section><h3>${esc(title)}</h3>${title==='Post-assessment · Capital management'?instructionCard('Financial Reports',['Read each of the statements below and decide whether they are TRUE or FALSE.','Indicate your answer by selecting the appropriate option.']):title==='Pre-assessment · Managing money'?instructionCard('Working wisely with my money',['Read each of the sentences below.','You will need to decide if you want to AGREE or DISAGREE with each sentence.','Select your answer from the options provided.']):title==='Post-assessment · Credit'?instructionCard('Using Credit wisely',['Read each of the statements below and decide whether they are TRUE or FALSE.','Indicate your answer by selecting the appropriate option.']):title.includes('Attitudes towards financial management')?instructionCard('Section 1: Attitudes towards financial management',['Instructions: Indicate your level of agreement with the following statements. (1-Strongly disagree, 5-Strongly agree)']):''}${instructions?`<p class="g-help">${esc(instructions)}</p>`:''}${content}</section>`;
  const instructionCard=(title,items)=>`<section class="g-instruction-card"><h3>${esc(title)}</h3><ul>${items.map(item=>`<li>${esc(item)}</li>`).join('')}</ul></section>`;
  const form1Pre=[
    'Budgeting enables the business to measure finance operations against its forecast',
    'The budget process has four steps:\n1. Identify goals\n2. Review what you have\n3. Define cost\n4. Create a budget',
    'To budget efficiently, a small business uses software tools, hires help or creates/reviews schedules',
    'The disadvantage of internal financing is that there is no increase in Capital.',
    'To qualify for external funding, a business must have been trading for and making revenues for at least 6 months',
    'Capital is the investment the owner(s) have put into the business',
    'Record keeping is a legal requirement if you are a small business',
    'If risk is not effectively managed, it could end in the closure of the business',
    'Short-term insurance is immediate cover for loss or damage of assets',
    'The best tip for small business when managing debtors is “Cash is King”'
  ];
  const form1Post=[
    'Gross Profit = Net sales - Cost of goods sold',
    'A profit from business operations before deduction of interest and taxes',
    'Depreciation is the reduction in the value of assets over time due to wear and tear',
    'The Balance Sheet is a financial statement that shows what the business is worth at a point in time',
    'Assets are the financial obligations or debts of the business and include claims that creditors have on resources of the business.',
    'Assets = Liabilities + Equity'
  ];
  const form2Pre=[
    'I will budget so that I can see what I can afford to do with my money',
    'I think a bank account will help me keep my money safe',
    'I will avoid buying things on account just because I can',
    'I will make sure that I really need something before I buy it',
    'I will open a bank account and learn how to use it',
    'I will work towards achieving my goals by controlling the way I spend my money',
    'I will save money every month, even if it is just a little for a brighter future',
    'I will pay all my bills, on time, every month',
    'I will ask for my free credit report every year',
    'If I am unable to pay my bills, I will immediately speak to my creditors'
  ];
  const individualPreMoney=[
    'When you don’t have the things you want, you don’t have quality of life, your standards of living are compromised – so always buy the things you want and desire.',
    'Keep your money safe by locking it in a cupboard and making sure that you are the only one with a key.',
    'Whenever you see a sale – buy something! This will help you save money over the long run.',
    'To help you save money, make a shopping list of the things you need, and take enough money with you to buy items that might be on sale.',
    'Going from shop to shop comparing prices wastes time and creates the risk that the items you wanted to buy will be sold out by the time you return.',
    'Having a monthly budget is just a theory – the most important thing that will help you work wisely with your money is to know what you want to buy.',
    'It’s difficult to save money monthly when you only have a small amount like R20 left at the end of the month.',
    'It is important to pay all your accounts on time, except when you can see that you are running short of money.',
    'It is not necessary for you to know what your credit report says about you.',
    'If you have accounts and you have skipped some payments, it is not important to contact your creditors and make an arrangement to catch up.'
  ];
  const form2Post=[
    'I find it useful to have access to credit in times of unforeseen emergencies like a family crisis',
    'I pay the amount due on my credit in full each month',
    'I get large items like appliances immediately, even though I am still paying for them via credit',
    'I don’t need to understand my responsibilities that are listed in a credit agreement',
    'I am protected by the National Credit Act and it helps me from borrowing more than what I can repay',
    'I will use credit wisely'
  ];
  const form1Evaluation=['Did the activities help you to understand how to manage your money better?','Did the stories/examples make the learning more interesting?','Did you learn lots of new information?','Will the information help you to manage your company’s finances better in the future?','What is your overall impression about the way your facilitator ran the session?'];
  const form2Evaluation=['Did the activities help you to understand how to manage your money better?','Did the story make the learning more interesting?','Did you learn lots of new information?','Will the information help you to manage your money better in the future?','What is your overall impression about the way your facilitator ran the session?'];
  const attitudes=['I feel confident managing money.','Saving money regularly is important to me.','I believe borrowing money should be avoided whenever possible.','Investing can help me have a better future.','Making plans for my money feels hard and complex.'];
  const financialHabits=['Do you currently have a personal budget that you actively follow?','Do you have an emergency fund set aside for unexpected expenses?','How often do you check your money goals?','In the last year, have you tried to lower your debt? (N/A if you have no debt)','Do you ever search for advice or education about money matters?'];
  const wellbeing=['How do you feel about how much you have in savings?','How ready do you feel to handle a big money problem?','How much does money stress affect your daily life?','How hopeful do you feel about your financial future?','How hard is it to manage your debt?'];
  const five=['1','2','3','4','5'];

  const form1Details=[
    field('form1_date_of_training','Date of Training','date'),field('form1_name_and_surname','Name and Surname'),field('form1_id_number','ID Number'),
    field('form1_company_name','Company Name'),field('form1_company_registration_number','Company Registration Number'),
    field('form1_which_province','Which province are you from?','text',['Free State','Northern Cape','North West','Gauteng']),
    field('form1_sector','Sector','text',['SMME','Tourism']),field('form1_facilitator_name',"Facilitator's Name",'text',['Ntsako Shibambo','Dimpho Machakela']),
    field('form1_which_province_again','Which Province are you from?','text',['Free State','Northern Cape','North West','Gauteng'])
  ].join('');
  const form2Details=[field('form2_date_of_training','Date of Training','date'),field('form2_name_and_surname','Name and Surname'),field('form2_id_number','ID Number'),field('form2_province','Province','text',['Free State','Northern Cape','North West','Gauteng']),field('form2_sector','Sector','text',['Personal Banking','Public Sector','Agri Business','Corporate Citizenship','Tourism','SMME'])].join('');
  const individualDetails=[field('individual_date_of_training','Date of Training','date'),field('individual_name','Name'),field('individual_surname','Surname'),field('individual_id_number','ID Number'),field('individual_province','Province','text',['Free State','Northern Cape','North West','Gauteng']),field('individual_sector','Sector','text',['Personal Banking','Public Sector','Agri Business','Corporate Citizenship','Tourism','SMME']),field('individual_facilitator_name',"Facilitator's Name",'text',['Ntsako Shibambo','Dimpho Machakela','Asavela Sigeje'])].join('');
  const stageField=`<div class="g-grid"><label>Assessment stage <b>*</b><select name="preassessment_assessment_stage" required><option value="">Choose</option><option value="pre">Pre-assessment</option><option value="post">Post-assessment</option></select></label></div>`;
  const individualMarkup=`${stageField}<div class="g-grid">${individualDetails}</div>${section('Pre-assessment · Working wisely with my money',radioQuestions('individual_pre_money',individualPreMoney,['Agree','Disagree']))}${section('Pre-assessment · Using credit wisely',radioQuestions('individual_pre_credit',form2Post,['True','False']))}${section('Post-assessment · Working wisely with my money',radioQuestions('individual_post_money',form2Pre,['Agree','Disagree']))}${section('Post-assessment · Using credit wisely',radioQuestions('individual_post_credit',form2Post,['True','False']))}`;
  const form3Details=[field('form3_name_and_surname','Name and Surname'),field('form3_id_number','ID Number'),field('form3_date_of_training','Date of Training'),field('form3_facilitator_name',"Facilitators Name",'text',['Dimpho Machakela','Ntsako Shibambo','Asavela Sigeje']),field('form3_province','Province','text',['Gauteng','Free State','Northern Cape','North West'])].join('');
  const form1Markup=`<div class="g-grid">${form1Details}</div>${instructionCard('Budgeting, Investing and Borrowing, Capital Management, Insurance, Risk Management and Managing Debtors and Expenses',['Read each of the sentences below.','You will need to decide if you want to AGREE or DISAGREE with each sentence.','Select your answer from the options provided.'])}${section('Pre-assessment · Budgeting, investing and borrowing',radioQuestions('form1_pre',form1Pre,['Agree','Disagree']))}${section('Post-assessment · Capital management',radioQuestions('form1_post',form1Post,['True','False']))}${section('Workshop evaluation',radioQuestions('form1_evaluation',form1Evaluation,five),'1 = Poor · 2 = Fair · 3 = Good · 4 = Very Good · 5 = Excellent')}${section('Overall workshop impression',`<fieldset class="g-question"><legend>What is your overall impression of the workshop? (1 - lowest, 5-highest) <b>*</b></legend><div class="g-scale">${five.map(n=>`<label><input required type="radio" name="preassessment_form1_overall_impression" value="${n}">${n}</label>`).join('')}</div></fieldset>`)}${section('Comments',field('form1_workshop_comments','Comments about the workshop?','text',null,false))}`;
  const form2Markup=`<div class="g-grid">${form2Details}</div>${section('Pre-assessment · Managing money',radioQuestions('form2_pre',form2Pre,['Agree','Disagree']))}${section('Post-assessment · Credit',radioQuestions('form2_post',form2Post,['True','False']))}${section('Workshop evaluation',radioQuestions('form2_evaluation',form2Evaluation,five),'1 = Poor · 2 = Fair · 3 = Good · 4 = Very Good · 5 = Excellent')}${section('Comments',field('form2_workshop_comments','Comments about the workshop?','text',null,false))}`;
  const habitMarkup=radioQuestions('form3_habits',financialHabits.slice(0,2),['Yes','No'])+
    `<fieldset class="g-question"><legend class="g-numbered-legend"><span class="g-question-number">3.</span><span>${esc(financialHabits[2])}</span><b>*</b></legend><div class="g-scale">${['Weekly','Monthly','Annually','Rarely/Never'].map(x=>`<label><input required type="radio" name="preassessment_form3_habits_q3" value="${esc(x)}">${esc(x)}</label>`).join('')}</div></fieldset>`+
    `<fieldset class="g-question"><legend class="g-numbered-legend"><span class="g-question-number">4.</span><span>${esc(financialHabits[3])}</span><b>*</b></legend><div class="g-scale">${['Yes','No','N/A'].map(x=>`<label><input required type="radio" name="preassessment_form3_habits_q4" value="${x}">${x}</label>`).join('')}</div></fieldset>`+
    radioQuestions('form3_habits',financialHabits.slice(4),['Yes','No'],4);
  const form3Markup=`<div class="g-grid">${form3Details}</div>${section('Section 1 · Attitudes towards financial management',radioQuestions('form3_attitudes',attitudes,five),'Indicate your level of agreement. 1 = Strongly disagree; 5 = Strongly agree.')}${section('Section 2 · Financial behaviours',habitMarkup)}${section('Section 3 · Financial wellbeing',radioQuestions('form3_wellbeing',wellbeing,five),'Rate each item on the 1 to 5 scale shown in the form.')}${section('Closing section · Goals for participation',`<label class="g-comment">What are the main goals you want to achieve by attending the consumer education session? (Please specify) <b>*</b><textarea required name="preassessment_form3_participation_goals" rows="4"></textarea></label>`)}`;

  const nav=document.createElement('a');nav.href='#forms';nav.id='formsNav';nav.innerHTML='<svg class="ui-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7"/><path d="m16 3 3 3-8 8-4 1 1-4 8-8ZM8 18h8"/></svg> Capture forms';nav.dataset.iconReady='true';document.querySelector('#rulesNav')?.before(nav);
  const modal=document.createElement('div');modal.className='combined-modal hidden';modal.innerHTML=`<div class="combined-backdrop"></div><div class="google-form"><button class="g-close" type="button">×</button><div class="g-body"><span class="section-label">ERUDITIO DATA CAPTURE</span><h2>Individual assessment capture</h2><p class="g-description">Capture one assessment at a time. Use the same learner details and select Pre-assessment or Post-assessment for reporting. Questions and answer choices follow the Individual assessment in Forms.</p><form id="combinedForm"><div class="g-dataset"><label>Save responses to<select id="combinedDataset" required></select></label><label>Create new dataset<input id="combinedDatasetName" placeholder="Optional dataset name"></label></div>${individualMarkup}<div class="g-actions"><button class="primary-btn" type="submit">Submit response</button><span id="combinedMessage" role="status"></span></div></form></div></div>`;document.body.appendChild(modal);
  const stageSelect=modal.querySelector('[name="preassessment_assessment_stage"]');
  const stageSections=[...modal.querySelectorAll('.g-body section')].filter(item=>/^Pre-assessment|^Post-assessment/.test(item.querySelector('h3')?.textContent||''));
  const updateStageSections=()=>stageSections.forEach(item=>{item.hidden=!item.querySelector('h3').textContent.toLowerCase().startsWith(stageSelect.value==='post'?'post-assessment':'pre-assessment')});
  stageSelect.addEventListener('change',updateStageSections);
  const ds=modal.querySelector('#combinedDataset');
  const facilitatorSelects=[...modal.querySelectorAll('select[name$="facilitator_name"]')];
  const facilitatorKey='eruditio_saved_facilitators_v1';
  let savedFacilitators=[];
  try{savedFacilitators=JSON.parse(localStorage.getItem(facilitatorKey)||'[]').filter(name=>typeof name==='string')}catch{}
  const facilitatorBox=document.createElement('div');facilitatorBox.className='g-facilitators';facilitatorBox.innerHTML='<label for="newFacilitatorName">Add facilitator</label><div class="g-facilitator-controls"><input id="newFacilitatorName" type="text" autocomplete="name" placeholder="Enter facilitator full name"><button id="addFacilitatorBtn" type="button" aria-label="Add facilitator">+</button></div><span id="facilitatorMessage" class="facilitator-sr-only" role="status" aria-live="polite"></span>';
  modal.querySelector('.g-dataset').insertAdjacentElement('afterend',facilitatorBox);
  const addFacilitatorOption=name=>facilitatorSelects.forEach(select=>{if(![...select.options].some(option=>option.value.toLocaleLowerCase()===name.toLocaleLowerCase()))select.add(new Option(name,name))});
  const builtInFacilitators=facilitatorSelects.map(select=>new Set([...select.options].map(option=>option.value.toLocaleLowerCase())));
  savedFacilitators.forEach(addFacilitatorOption);
  const removeSavedFacilitator=name=>{savedFacilitators=savedFacilitators.filter(saved=>saved.toLocaleLowerCase()!==name.toLocaleLowerCase());facilitatorSelects.forEach((select,index)=>{[...select.options].forEach(option=>{if(option.value.toLocaleLowerCase()===name.toLocaleLowerCase()&&!builtInFacilitators[index].has(name.toLocaleLowerCase()))option.remove()});select.dispatchEvent(new Event('change',{bubbles:true}))});try{localStorage.setItem(facilitatorKey,JSON.stringify(savedFacilitators))}catch{}window.refreshCombinedSelects?.()};
  facilitatorBox.querySelector('#addFacilitatorBtn').addEventListener('click',()=>{const input=facilitatorBox.querySelector('#newFacilitatorName');const name=input.value.trim();const message=facilitatorBox.querySelector('#facilitatorMessage');if(!name){message.textContent='Enter a facilitator name first.';input.focus();return}if(facilitatorSelects.every(select=>[...select.options].some(option=>option.value.toLocaleLowerCase()===name.toLocaleLowerCase()))){message.textContent='That facilitator is already in both dropdowns.';return}addFacilitatorOption(name);if(!savedFacilitators.some(saved=>saved.toLocaleLowerCase()===name.toLocaleLowerCase()))savedFacilitators.push(name);try{localStorage.setItem(facilitatorKey,JSON.stringify(savedFacilitators));message.textContent=`${name} added to the facilitator dropdowns.`}catch{message.textContent=`${name} added for this session.`}input.value='';window.refreshCombinedSelects?.()});
  facilitatorBox.querySelector('#newFacilitatorName').addEventListener('keydown',event=>{if(event.key==='Enter'){event.preventDefault();facilitatorBox.querySelector('#addFacilitatorBtn').click()}});
  const facilitatorStyle=document.createElement('style');facilitatorStyle.textContent='.g-facilitators{margin:8px 0 12px;padding:0;background:transparent;border:0}.g-facilitators>label{display:block;margin-bottom:5px;font:500 11px/1.4 Inter,sans-serif;color:#667085}.g-facilitator-controls{display:flex;gap:6px;max-width:460px}.g-facilitator-controls input{flex:1;min-width:0;height:34px;padding:6px 9px;border:1px solid #eaecf0;border-radius:7px;font:12px Inter,sans-serif;color:#101828;background:#fff;box-shadow:none;outline:none}.g-facilitator-controls input:autofill,.g-facilitator-controls input:-webkit-autofill,.g-facilitator-controls input:-webkit-autofill:hover,.g-facilitator-controls input:-webkit-autofill:focus{border:1px solid #eaecf0!important;outline:none!important;box-shadow:0 0 0 1000px #fff inset!important;-webkit-text-fill-color:#101828!important;caret-color:#101828!important}.g-facilitator-controls input:focus{border-color:#cbd5e1;box-shadow:0 0 0 2px #e8edf3}.g-facilitator-controls button{width:34px;height:34px;padding:0;border:1px solid #eaecf0;border-radius:7px;background:#fff;color:#667085;font:400 18px Inter,sans-serif;cursor:pointer}.g-facilitator-controls button:hover{background:#f9fafb}.facilitator-sr-only{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}.ui-select-option{position:relative;padding-right:30px!important}.facilitator-option-remove{position:absolute;right:6px;top:50%;transform:translateY(-50%);width:19px;height:19px;display:grid;place-items:center;border-radius:4px;color:#98a2b3;font:400 14px/1 Inter,sans-serif;opacity:.45;cursor:pointer}.facilitator-option-remove:hover,.facilitator-option-remove:focus-visible{opacity:1;background:#f2f4f7;color:#475467;outline:none}';document.head.appendChild(facilitatorStyle);
  const selectControls=[];
  const closeMenus=except=>selectControls.forEach(control=>{if(control!==except)control.close()});
  const enhanceSelect=select=>{
    if(select.hidden||select.multiple||select.size>1||select.closest('.ui-select-shell'))return;
    const shell=document.createElement('span');shell.className='ui-select-shell';select.replaceWith(shell);shell.appendChild(select);select.classList.add('ui-select-native');select.tabIndex=-1;select.setAttribute('aria-hidden','true');
    const trigger=document.createElement('button');trigger.type='button';trigger.className='ui-select-trigger';trigger.id=`custom-${select.id||Math.random().toString(36).slice(2)}`;trigger.setAttribute('role','combobox');trigger.setAttribute('aria-haspopup','listbox');trigger.setAttribute('aria-expanded','false');
    if(select.hasAttribute('aria-label'))trigger.setAttribute('aria-label',select.getAttribute('aria-label'));
    const value=document.createElement('span');value.className='ui-select-value';const chevron=document.createElement('span');chevron.className='ui-select-chevron';chevron.setAttribute('aria-hidden','true');trigger.append(value,chevron);shell.appendChild(trigger);
    const list=document.createElement('div');list.className='ui-select-menu';list.setAttribute('role','listbox');list.hidden=true;shell.appendChild(list);
    const label=select.closest('label');
    if(label){
      const labelCopy=label.cloneNode(true);
      labelCopy.querySelector('.ui-select-shell')?.remove();
      const labelText=labelCopy.textContent.replace(/\s+/g,' ').trim();
      const otherControls=[...label.querySelectorAll('input,select,textarea,button')].filter(control=>control!==select&&!control.closest('.ui-select-shell'));
      if(otherControls.length===0)label.htmlFor=trigger.id;
      else if(labelText&&!trigger.hasAttribute('aria-label'))trigger.setAttribute('aria-label',labelText);
    }
    const listId=`${trigger.id}-options`;list.id=listId;trigger.setAttribute('aria-controls',listId);
    const control={
      select,shell,trigger,list,value,
      refresh(){
        const chosen=[...select.options].find(option=>option.value===select.value);
        value.textContent=chosen?.textContent||'Choose';
        list.replaceChildren();
        [...select.options].forEach(option=>{
          const item=document.createElement('button');
          item.type='button';item.className='ui-select-option';item.setAttribute('role','option');
          item.setAttribute('aria-selected',String(option.value===select.value));
          item.textContent=option.textContent.trim()||'Choose';
          item.disabled=option.disabled||option.parentElement?.disabled||false;
          item.onclick=()=>{
            select.value=option.value;
            select.dispatchEvent(new Event('input',{bubbles:true}));
            select.dispatchEvent(new Event('change',{bubbles:true}));
            control.refresh();control.close();trigger.focus()
          };
          list.appendChild(item)
        });
        trigger.disabled=select.disabled||list.querySelectorAll('.ui-select-option:not(:disabled)').length===0
      },
      open(){
        closeMenus(control);
        const rect=trigger.getBoundingClientRect();
        shell.classList.toggle('opens-up',rect.bottom+Math.min(240,list.scrollHeight||240)>innerHeight&&rect.top>240);
        list.hidden=false;trigger.setAttribute('aria-expanded','true');shell.classList.add('is-open')
      },
      close(){list.hidden=true;trigger.setAttribute('aria-expanded','false');shell.classList.remove('is-open','opens-up')}
    };
    control.refresh();
    trigger.onclick=()=>list.hidden?control.open():control.close();
    trigger.onkeydown=event=>{
      if(['ArrowDown','ArrowUp','Enter',' '].includes(event.key)){
        event.preventDefault();
        if(list.hidden)control.open();
        list.querySelector('.ui-select-option:not(:disabled)')?.focus()
      }else if(event.key==='Escape')control.close()
    };
    list.onkeydown=event=>{
      const options=[...list.querySelectorAll('.ui-select-option:not(:disabled)')],at=options.indexOf(document.activeElement);
      if(event.key==='Escape'){control.close();trigger.focus()}
      else if(event.key==='ArrowDown'||event.key==='ArrowUp'){
        event.preventDefault();options[Math.max(0,Math.min(options.length-1,at+(event.key==='ArrowDown'?1:-1)))]?.focus()
      }else if(event.key==='Home'){event.preventDefault();options[0]?.focus()}
      else if(event.key==='End'){event.preventDefault();options.at(-1)?.focus()}
    };
    select.addEventListener('change',()=>control.refresh());
    select.form?.addEventListener('reset',()=>setTimeout(()=>control.refresh(),0));
    selectControls.push(control);
  };
  document.querySelectorAll('select').forEach(enhanceSelect);
  const decorateFacilitatorMenus=()=>selectControls.filter(control=>facilitatorSelects.includes(control.select)).forEach(control=>control.list.querySelectorAll('.ui-select-option').forEach(item=>{const name=item.textContent.trim();if(!savedFacilitators.some(saved=>saved.toLocaleLowerCase()===name.toLocaleLowerCase())||item.querySelector('.facilitator-option-remove'))return;const remove=document.createElement('span');remove.className='facilitator-option-remove';remove.textContent='×';remove.setAttribute('role','button');remove.setAttribute('tabindex','0');remove.setAttribute('aria-label',`Remove ${name} from facilitator options`);const removeEvent=event=>{event.preventDefault();event.stopPropagation();removeSavedFacilitator(name);control.trigger.focus()};remove.addEventListener('click',removeEvent);remove.addEventListener('keydown',event=>{if(event.key==='Enter'||event.key===' '){removeEvent(event)}});item.append(remove)}));
  selectControls.filter(control=>facilitatorSelects.includes(control.select)).forEach(control=>{const refresh=control.refresh.bind(control);control.refresh=()=>{refresh();decorateFacilitatorMenus()}});
  const controlForSelect=select=>selectControls.find(control=>control.select===select);
  const refreshDropdown=select=>controlForSelect(select)?.refresh();
  const dropdownObserver=new MutationObserver(records=>{
    const addedSelects=new Set();
    const changedSelects=new Set();
    for(const record of records){
      const owner=record.target instanceof Element?record.target.closest('select'):null;
      if(owner)changedSelects.add(owner);
      if(record.type!=='childList')continue;
      for(const node of record.addedNodes){
        if(!(node instanceof Element))continue;
        if(node.matches('select'))addedSelects.add(node);
        node.querySelectorAll('select').forEach(select=>addedSelects.add(select));
      }
    }
    addedSelects.forEach(select=>{
      if(!select.closest('.ui-select-shell'))enhanceSelect(select);
      else changedSelects.add(select);
    });
    changedSelects.forEach(refreshDropdown);
  });
  dropdownObserver.observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['disabled','selected','value']});
  document.addEventListener('invalid',event=>{
    const control=controlForSelect(event.target);
    if(!control)return;
    event.preventDefault();
    control.trigger.setAttribute('aria-invalid','true');
    control.trigger.focus();
  },true);
  document.addEventListener('change',event=>{
    const control=controlForSelect(event.target);
    if(control)control.trigger.removeAttribute('aria-invalid');
  });
  const dropdownUiStyle=document.createElement('style');
  dropdownUiStyle.textContent='.ui-select-trigger:focus-visible{outline:none!important;box-shadow:none!important;border-color:#d0d5dd!important;background:#f9fafb!important}.ui-select-trigger[aria-invalid="true"]{border-color:#d92d20!important}.ui-select-option:hover,.ui-select-option:focus-visible{outline:none!important;border:0!important;background:#f2f4f7!important}.ui-select-option[aria-selected="true"]{background:#e9edf3!important;color:#344054!important}';
  document.head.appendChild(dropdownUiStyle);
  modal.querySelectorAll('#combinedForm .g-scale').forEach(scale=>{const values=[...scale.querySelectorAll('input[type="radio"]')].map(input=>input.value);if(values.length===5&&values.every((value,index)=>value===String(index+1)))scale.classList.add('g-scale-five')});
  const combinedForm=modal.querySelector('#combinedForm');const radioWasChecked=new WeakMap();const radioForTarget=target=>target.closest('input[type="radio"]')||target.closest('label')?.querySelector('input[type="radio"]');combinedForm.addEventListener('pointerdown',event=>{const radio=radioForTarget(event.target);if(radio)radioWasChecked.set(radio,radio.checked)},true);combinedForm.addEventListener('keydown',event=>{const radio=radioForTarget(event.target);if(radio&&event.code==='Space')radioWasChecked.set(radio,radio.checked)},true);combinedForm.addEventListener('click',event=>{const radio=radioForTarget(event.target);if(radio&&radioWasChecked.get(radio)){event.preventDefault();setTimeout(()=>{radio.checked=false;radio.dispatchEvent(new Event('input',{bubbles:true}));radio.dispatchEvent(new Event('change',{bubbles:true}))},0)}if(radio)radioWasChecked.delete(radio)});
  document.addEventListener('click',event=>{if(!event.target.closest('.ui-select-shell'))closeMenus()});
  window.refreshCombinedSelects=()=>selectControls.forEach(control=>control.refresh());
  api('/api/datasets').then(items=>{ds.innerHTML=items.map(item=>`<option value="${esc(item.id)}">${esc(item.name)}</option>`).join('');window.refreshCombinedSelects()}).catch(()=>{ds.innerHTML='<option value="">Could not load datasets</option>';window.refreshCombinedSelects()});
  modal.querySelector('#combinedForm').addEventListener('submit',async event=>{event.preventDefault();const message=modal.querySelector('#combinedMessage');try{let datasetId=ds.value;const name=modal.querySelector('#combinedDatasetName').value.trim();if(name){const created=await api('/api/datasets',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name})});datasetId=created.id}await api('/api/form-responses?dataset_id='+encodeURIComponent(datasetId),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(Object.fromEntries(new FormData(event.target)))});message.textContent='Response submitted successfully.';event.target.reset()}catch(error){message.textContent='Could not submit response.'}});

  const openCombinedForm=()=>modal.classList.remove('hidden');nav.onclick=event=>{event.preventDefault();openCombinedForm()};modal.querySelector('.g-close').onclick=()=>modal.classList.add('hidden');modal.querySelector('.combined-backdrop').onclick=()=>modal.classList.add('hidden');
  const style=document.createElement('style');style.textContent='.combined-modal,.forms-modal{position:fixed;inset:0;z-index:80;display:grid;place-items:center;padding:12px;overflow:hidden}.combined-modal.hidden,.forms-modal.hidden{display:none}.combined-backdrop,.forms-backdrop{position:absolute;inset:0;background:#10182899}.google-form,.forms-card{position:relative;width:min(920px,calc(100% - 24px));height:min(820px,calc(100vh - 24px));overflow:hidden;background:#f9fafb;border:1px solid #eaecf0;border-radius:12px;box-shadow:0 24px 48px #10182833}.g-body{height:100%;overflow:auto;padding:24px 28px}.g-close,.forms-close{position:absolute;right:18px;top:12px;border:0;background:none;color:#98a2b3;font-size:22px;cursor:pointer;z-index:2}.google-form h2,.forms-card h2{font:700 24px Inter;color:#101828}.g-description,.g-help{color:#667085;font:12px/1.5 Inter}.g-dataset,section{background:#fff;border:1px solid #eaecf0;border-radius:8px;padding:18px;margin-top:14px}.g-dataset,.g-grid{display:grid;grid-template-columns:1fr 1fr;gap:14px}.g-dataset label,.g-grid label,.g-comment{display:block;min-width:0;font:600 12px/1.45 Inter;color:#344054}.g-dataset input,.g-dataset select,.g-grid input,.g-grid select,.g-comment textarea{display:block;width:100%;margin-top:7px;padding:8px 10px;border:1px solid #d0d5dd;border-radius:8px;font:12px/18px Inter;color:#101828;background:#fff;box-sizing:border-box;min-height:42px}.g-dataset select,.g-grid select{cursor:pointer}.g-dataset select:hover,.g-grid select:hover{border-color:#98a2b3}.g-dataset select:focus,.g-grid select:focus,.g-grid input:focus,.g-dataset input:focus{outline:0;border-color:#667085;box-shadow:0 0 0 3px #66708522}.g-question{border:0;border-top:1px solid #eaecf0;padding:16px 0}.g-question legend{font:12px/1.55 Inter;color:#344054}.g-question b,.g-grid b,.g-comment b{color:#d92d20}.g-scale{display:flex;flex-direction:column;gap:9px;margin-top:12px}.g-scale label{display:flex;align-items:center;gap:9px;font:12px Inter;color:#344054}.g-scale input{width:16px;height:16px;accent-color:#667085}.g-comment textarea{resize:vertical}.g-actions{display:flex;align-items:center;gap:12px;padding:18px 0}.g-actions span{color:#039855;font-size:11px}.forms-card{padding:24px;display:flex;flex-direction:column}.forms-card h2{font-size:20px;margin:7px 0 12px}.form-tabs{display:flex;gap:6px;margin:4px 0 12px}.form-tabs button{border:1px solid #d0d5dd;background:#fff;color:#344054;border-radius:8px;padding:7px 11px;font:600 11px Inter;cursor:pointer}.form-tabs button.active{background:#667085;border-color:#667085;color:#fff}.forms-card iframe{display:block;width:100%;height:100%;min-height:0;flex:1;border:1px solid #eaecf0;border-radius:8px}@media(max-width:500px){.g-body{padding:18px 14px}.g-dataset,.g-grid{grid-template-columns:1fr}.google-form h2{font-size:20px}}';document.head.appendChild(style);
  const instructionsStyle=document.createElement('style');instructionsStyle.textContent='.g-instruction-card{padding:30px 30px 34px;margin:14px 0 16px}.g-instruction-card h3{font:700 18px/1.5 Inter,sans-serif;color:#262626;margin:0 0 16px}.g-instruction-card ul{margin:0;padding-left:25px;color:#262626;font:16px/1.6 Inter,sans-serif}.g-instruction-card li{padding-left:2px}';document.head.appendChild(instructionsStyle);
  const dropdownStyle=document.createElement('style');dropdownStyle.textContent='.ui-select-shell{position:relative;display:block;width:100%;margin-top:7px;z-index:1}.ui-select-shell.is-open{z-index:50}.ui-select-native{position:absolute!important;width:1px!important;height:1px!important;opacity:0!important;pointer-events:none!important;clip-path:inset(50%)!important}.ui-select-trigger{display:flex;align-items:center;justify-content:space-between;width:100%;min-height:48px;padding:0 12px;background:#fff;border:1px solid #d0d5dd;border-radius:8px;color:#475467;text-align:left;font:400 14px Inter;cursor:pointer;box-sizing:border-box}.ui-select-trigger:hover{border-color:#98a2b3}.ui-select-trigger:focus-visible{outline:0;border-color:#d0d5dd;box-shadow:0 0 0 2px #d0d5dd55}.ui-select-chevron{width:7px;height:7px;margin:0 5px 4px 12px;border-right:1.7px solid #667085;border-bottom:1.7px solid #667085;transform:rotate(45deg);transition:transform .15s}.ui-select-shell.is-open .ui-select-chevron{margin-bottom:-4px;transform:rotate(225deg)}.ui-select-menu{position:absolute;top:calc(100% + 8px);left:0;right:0;max-height:220px;overflow:auto;padding:6px;background:#fff;border:1px solid #eaecf0;border-radius:13px;box-shadow:0 12px 24px rgba(16,24,40,.14);z-index:100}.ui-select-shell.opens-up .ui-select-menu{top:auto;bottom:calc(100% + 8px)}.ui-select-menu[hidden]{display:none}.ui-select-option{display:block;width:100%;min-height:40px;padding:0 12px;border:0;border-radius:9px;background:#fff;color:#475467;text-align:left;font:400 14px Inter;cursor:pointer}.ui-select-option:hover,.ui-select-option:focus-visible{outline:0;background:#fff}.ui-select-option[aria-selected=true]{background:#fff;color:#344054;font-weight:600}.g-dataset label .ui-select-shell,.g-grid label .ui-select-shell{margin-top:8px}.g-grid label:focus-within{position:relative;z-index:20}.g-comment>span{display:block;margin-bottom:8px}.g-comment textarea{display:block;width:100%;height:172px;min-height:172px;border:1px solid #d0d5dd;border-radius:8px;padding:12px;font:12px/1.5 Inter;box-sizing:border-box;background:#fff;resize:vertical}.g-comment textarea:focus{outline:0;border-color:#d0d5dd;box-shadow:0 0 0 2px #d0d5dd55}@media(min-width:401px){.g-grid{grid-template-columns:repeat(2,minmax(0,1fr))!important}}';document.head.appendChild(dropdownStyle);const matchingControls=document.createElement('style');matchingControls.textContent='.g-dataset input,.g-grid input{height:48px;min-height:48px;border:1px solid #d0d5dd;border-radius:8px;background:#fff;box-sizing:border-box}';document.head.appendChild(matchingControls);const questionType=document.createElement('style');questionType.textContent='.g-question legend{font-size:16px;line-height:1.55}.g-scale label{font-size:16px}.g-scale input{width:20px;height:20px}';document.head.appendChild(questionType);
  const hangingIndent=document.createElement('style');hangingIndent.textContent='.g-question legend.g-numbered-legend{display:grid;grid-template-columns:2.2ch minmax(0,1fr) auto;column-gap:4px;align-items:start}.g-question-number{white-space:nowrap}.g-numbered-legend+.g-scale{margin-left:calc(2.2ch + 4px)}.g-question .g-scale{margin-top:2px}.g-question{margin-bottom:16px;padding-bottom:20px}.g-scale-five{flex-direction:row;align-items:center;gap:20px;flex-wrap:wrap}.g-scale-five label{flex:0 0 auto}';document.head.appendChild(hangingIndent);
  const attitudesRatingStyle=document.createElement('style');attitudesRatingStyle.textContent='.g-attitudes-instructions{margin:0 0 14px!important;padding:14px 16px!important}.g-attitudes-instructions h3{margin:0 0 5px!important;font-size:14px!important}.g-attitudes-instructions p{margin:0;color:#344054;font:12px/1.5 Inter,sans-serif}.g-star-scale{display:flex!important;flex-direction:row!important;justify-content:space-between;align-items:flex-start;gap:0!important;max-width:540px;margin-top:20px!important}.g-star-scale label{display:flex!important;flex:1 1 0!important;flex-direction:column;align-items:center;gap:8px!important;font:12px Inter,sans-serif;cursor:default!important;user-select:none!important;-webkit-user-select:none!important}.g-star-scale label:before{content:attr(data-rating);color:#344054}.g-star-scale input{position:absolute;opacity:0;width:1px!important;height:1px!important;clip-path:inset(50%);caret-color:transparent!important}.g-star-scale .g-rating-star{color:#667085;font-size:34px;line-height:1;cursor:default!important;user-select:none!important;-webkit-user-select:none!important;transition:color .12s}.g-star-scale label:has(input:focus-visible) .g-rating-star{outline:2px solid #667085;outline-offset:3px;border-radius:3px}.g-star-scale label.is-active .g-rating-star{color:#fdb022!important}.g-star-scale label:not(.is-active) .g-rating-star{color:#667085!important}.g-star-scale,.g-star-scale *{caret-color:transparent!important;cursor:default!important}';document.head.appendChild(attitudesRatingStyle);modal.querySelectorAll('.g-star-scale label').forEach(label=>{label.dataset.rating=label.querySelector('input')?.value||''});modal.querySelectorAll('.g-star-scale').forEach(scale=>{const updateStars=()=>{const chosen=Number(scale.querySelector('input:checked')?.value||0);scale.querySelectorAll('label').forEach(item=>item.classList.toggle('is-active',chosen>0&&Number(item.dataset.rating)<=chosen))};scale.addEventListener('click',event=>{const label=event.target.closest('label');const radio=label?.querySelector('input[type="radio"]');if(!radio)return;event.preventDefault();event.stopPropagation();const wasChecked=radio.checked;scale.querySelectorAll('input[type="radio"]').forEach(input=>{input.checked=false});if(!wasChecked)radio.checked=true;updateStars();radio.dispatchEvent(new Event('input',{bubbles:true}));radio.dispatchEvent(new Event('change',{bubbles:true}))})});
  const compactBlackFormText=document.createElement('style');compactBlackFormText.textContent=`
    .combined-modal .g-body { color:#101010; }
    .combined-modal .g-body h2 { font-size:22px!important; color:#101010!important; }
    .combined-modal .g-body h3 { font-size:16px!important; color:#101010!important; }
    .combined-modal .g-body p,
    .combined-modal .g-body li,
    .combined-modal .g-body .g-description,
    .combined-modal .g-body .g-help { color:#101010!important; font-size:11px!important; }
    .combined-modal .g-body .g-question legend { color:#101010!important; font-size:14px!important; line-height:1.5!important; }
    .combined-modal .g-body .g-scale label { color:#101010!important; font-size:14px!important; }
    .combined-modal .g-body .g-dataset label,
    .combined-modal .g-body .g-grid label,
    .combined-modal .g-body .g-comment { color:#101010!important; font-size:11px!important; }
    .combined-modal .g-body .g-dataset input,
    .combined-modal .g-body .g-dataset select,
    .combined-modal .g-body .g-grid input,
    .combined-modal .g-body .g-grid select,
    .combined-modal .g-body .g-comment textarea,
    .combined-modal .g-body .ui-select-trigger,
    .combined-modal .g-body .ui-select-option { color:#101010!important; font-size:13px!important; }
    .combined-modal .g-body .g-attitudes-instructions p { color:#101010!important; font-size:11px!important; }
    .combined-modal .g-body .g-attitudes-instructions h3 { font-size:13px!important; }
    .combined-modal .g-body .g-question b,
    .combined-modal .g-body .g-grid b,
    .combined-modal .g-body .g-comment b { color:#d92d20!important; }
    .combined-modal .g-body .g-star-scale label:before { color:#101010!important; }
    .combined-modal .g-body .g-actions span { color:#101010!important; }
  `;document.head.appendChild(compactBlackFormText);
})();
