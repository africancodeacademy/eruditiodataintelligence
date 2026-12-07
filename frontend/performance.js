(() => {
  const varianceStyle = document.createElement('style');
  varianceStyle.textContent = '#performance .perf-metric strong.perf-negative{color:#c51c23!important}#performance .perf-table-wrap td.perf-negative{color:#c51c23!important}';
  document.head.appendChild(varianceStyle);
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const fmt = value => Number(value || 0).toLocaleString();
  const pct = value => value == null ? 'Not set' : `${value.toLocaleString()}%`;
  const regionChoices = () => live?.available_regions || live?.regions.map(r=>r.region) || [];
  
  const panel = document.createElement('section');
  panel.id = 'performance'; panel.hidden = true;
  document.querySelector('.content').append(panel);
  const nav = document.createElement('a');
  nav.href = '#performance';
  nav.innerHTML = '<svg class="ui-icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="4" y="12" width="2" height="8" rx=".5"/><rect x="11" y="4" width="2" height="16" rx=".5"/><rect x="18" y="8" width="2" height="12" rx=".5"/></svg> Performance';
  document.querySelector('.sidebar nav').append(nav);
  const style = document.createElement('link'); style.rel='stylesheet'; style.href='/performance.css?v=20261203-static-loading-1'; document.head.append(style);
  const cognitiveStyle = document.createElement('link'); cognitiveStyle.rel='stylesheet'; cognitiveStyle.href='/cognitive-gain.css?v=20261202-2'; document.head.append(cognitiveStyle);
  let current, live, editing = false, requestVersion = 0, snapshot = false, contextVersion = 0, editorSession = 0;
  let cognitiveStats = window.dashboardStats?.dataset_id ? window.dashboardStats : null;
  const status = message => { panel.querySelector('#perfStatus').textContent = message; };
  const showLoading = () => {
    panel.innerHTML = '<div class="perf-loading" role="status" aria-live="polite"><span class="section-label">PROGRAMME DELIVERY</span><h1>Performance</h1><p>Loading performance data for the selected dataset…</p><div class="perf-loading-bar" aria-hidden="true"><i></i><i></i><i></i></div></div>';
  };
  const api = (path, options, id) => window.datasetRequest(path, options, id);
  const dateLabel = value => new Date(value + (value.length === 10 ? 'T12:00:00' : '')).toLocaleDateString('en-ZA', {day:'numeric',month:'short',year:'numeric'});
  const metric = (label,value,sub='',className='') => `<article class="perf-metric"><span>${label}</span><strong class="${className}">${value}</strong><small>${sub}</small></article>`;
  const progress = (value, label) => `<div class="perf-progress" role="progressbar" aria-label="${esc(label)}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.min(100,value || 0)}"><i style="width:${Math.min(100,value || 0)}%"></i></div>`;
  const table = (headers, rows) => `<div class="perf-table-wrap"><table><thead><tr>${headers.map(h=>`<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>`;
  const signed = n => `${n > 0 ? '+' : ''}${fmt(n)}`;

  function cognitiveGainCard(stats) {
    if (!stats) return '<section id="cognitiveGain" class="card cognitive-gain-card"><h2>Cognitive Gain</h2><p>Loading paired assessment scores for this dataset…</p></section>';
    const data=stats.cognitive_gain||{}, count=Number(data.paired_records)||0;
    const hasScores=count>0&&Number.isFinite(Number(data.pre_average_percent))&&Number.isFinite(Number(data.post_average_percent));
    const pre=hasScores?Number(data.pre_average_percent):0, post=hasScores?Number(data.post_average_percent):0, gain=hasScores?Number(data.gain_percentage_points):0;
    const minTick=hasScores&&gain<0?Math.floor(gain/20)*20:0, maxTick=hasScores&&gain>100?Math.ceil(gain/20)*20:100;
    const top=38,bottom=250,height=bottom-top,range=maxTick-minTick||100,y=value=>top+(maxTick-value)/range*height,baseline=y(0);
    const ticks=[];for(let value=maxTick;value>=minTick;value-=20)ticks.push(value);
    const bars=hasScores?[[pre,'Pre assessment','#278f7a','%'],[post,'Post assessment','#278f7a','%'],[gain,'Cognitive gain','#f58220',' pp']]:[];
    const svg=`<svg class="cognitive-gain-chart" viewBox="0 0 760 330" role="img" aria-label="${hasScores?`Average pre-assessment ${pre.toFixed(2)} percent, average post-assessment ${post.toFixed(2)} percent, cognitive gain ${gain.toFixed(2)} percentage points, from ${count.toLocaleString()} paired records`:'Cognitive gain chart. No paired assessment scores are available.'}">${ticks.map(value=>`<line x1="66" y1="${y(value)}" x2="740" y2="${y(value)}" stroke="${value===0?'#98a2ac':'#e4e7ec'}" stroke-width="${value===0?2:1}"/><text x="56" y="${y(value)+4}" text-anchor="end" class="cognitive-axis-label">${value}%</text>`).join('')}${bars.map(([value,label,color,suffix],index)=>{const x=126+index*210,barY=Math.min(y(value),baseline),barH=Math.max(1,Math.abs(baseline-y(value))),labelY=value>=0?barY-9:Math.min(bottom+14,barY+barH+16);return `<rect x="${x}" y="${barY}" width="112" height="${barH}" rx="2" fill="${color}"/><text x="${x+56}" y="${labelY}" text-anchor="middle" class="cognitive-value-label">${value>0?'+':''}${value.toFixed(2)}${suffix}</text><text x="${x+56}" y="286" text-anchor="middle" class="cognitive-category-label">${label}</text>`}).join('')}${!hasScores?'<text x="380" y="145" text-anchor="middle" class="cognitive-empty-label">No records with both valid assessment scores yet</text>':''}<text x="66" y="316" class="cognitive-axis-caption">Average score (%) · gain (percentage points)</text></svg>`;
    const insight=hasScores?`Average assessment scores changed from ${pre.toFixed(2)}% before training to ${post.toFixed(2)}% after training — a change of ${gain>0?'+':''}${gain.toFixed(2)} percentage points across ${count.toLocaleString()} paired records. Score changes are descriptive and do not prove that training caused the change.`:'This chart needs records with both a valid pre-assessment and post-assessment score. Once paired scores are available, the graph will calculate average change for those records.';
    return `<section id="cognitiveGain" class="card cognitive-gain-card" aria-labelledby="cognitiveGainTitle"><div class="cognitive-gain-heading"><div><span class="section-label">LEARNING OUTCOMES</span><h2 id="cognitiveGainTitle">Cognitive Gain</h2></div>${hasScores?`<span class="cognitive-pair-count">${count.toLocaleString()} paired records</span>`:''}</div><p class="cognitive-gain-intro">A key measure of programme learning is the change in participant knowledge and understanding. This graph compares average pre- and post-assessment scores for records that contain both scores.</p><div class="cognitive-chart-wrap">${svg}</div><p class="cognitive-insight"><strong>Key insight</strong><br>${insight}</p><details class="cognitive-method"><summary>How this is calculated</summary><p>For each record with both valid scores, the app calculates post-assessment minus pre-assessment. It then averages pre-scores and post-scores across that same paired group. Cognitive gain is the difference between those averages, shown in percentage points (pp), not as a percent increase. Records missing either score or containing values outside 0“100 are excluded.</p></details></section>`;
  }

  function regionalChart(regions) {
    if (!regions.length) return '<p>No regional records in this dataset.</p>';
    const width = Math.max(620, regions.length * 130 + 70);
    const left = 56, right = width - 12, top = 36, bottom = 264;
    const peak = Math.max(1, ...regions.flatMap(r => [r.target, r.uploaded]));
    const rawStep = peak * 1.18 / 5;
    const unit = 10 ** Math.floor(Math.log10(rawStep));
    const step = [1, 2, 5, 10].find(n => n * unit >= rawStep) * unit;
    const ceiling = Math.ceil(peak * 1.18 / step) * step;
    const y = value => bottom - value / ceiling * (bottom - top);
    const groupWidth = (right - left) / regions.length;
    const barWidth = Math.min(40, groupWidth * .32);
    const ticks = Array.from({length: Math.round(ceiling / step) + 1}, (_, i) => i * step);
    return `<div class="perf-column-scroll"><svg class="perf-column-chart" viewBox="0 0 ${width} 344" style="min-width:${width}px" role="img" aria-label="Individuals reached versus target by region, with totals above each bar">
      <title>Individuals reached vs target</title>
      ${ticks.map(value => `<line class="perf-column-grid" x1="${left}" x2="${right}" y1="${y(value)}" y2="${y(value)}"/><text class="perf-axis-label" x="${left-9}" y="${y(value)+4}" text-anchor="end">${fmt(value)}</text>`).join('')}
      <path class="perf-column-axis" d="M${left} ${top}V${bottom}H${right}"/>
      ${regions.map((r,i) => {
        const centre = left + groupWidth * (i + .5);
        const bars = [{label:'Target',value:r.target,x:centre-barWidth,fill:'#ebd0ac'}, {label:'Actual',value:r.uploaded,x:centre+2,fill:'#218f73'}];
        const words = r.region.split(' ');
        const lines = r.region.length > 17 && words.length > 1 ? [words.slice(0,-1).join(' '),words.at(-1)] : [r.region];
        return `<g>${bars.map(b=>`<rect class="perf-column-bar" x="${b.x}" y="${y(b.value)}" width="${barWidth-2}" height="${bottom-y(b.value)}" fill="${b.fill}"><title>${esc(r.region)} — ${b.label}: ${fmt(b.value)}</title></rect><text class="perf-column-value" x="${b.x+(barWidth-2)/2}" y="${y(b.value)-9}" text-anchor="middle">${fmt(b.value)}</text>`).join('')}<text class="perf-axis-label" x="${centre}" y="282" text-anchor="middle">${lines.map((line,j)=>`<tspan x="${centre}" dy="${j ? 14 : 0}">${esc(line)}</tspan>`).join('')}</text></g>`;
      }).join('')}
      <g transform="translate(${width/2-82},324)"><rect width="10" height="10" y="-9" fill="#ebd0ac"/><text class="perf-axis-label" x="16">Target</text><rect x="82" width="10" height="10" y="-9" fill="#218f73"/><text class="perf-axis-label" x="98">Actual</text></g>
    </svg></div>`;
  }

  function render(data) {
    current = data;
    const allSectors = [...new Set([...data.regions.flatMap(r=>r.sectors.map(s=>s.sector)), ...data.pipeline.map(p=>p.sector)])];
    panel.innerHTML = `<div class="perf-heading"><div><span class="section-label">PROGRAMME DELIVERY</span><h1>Performance</h1><p>${esc(data.dataset_name)} · ${snapshot ? 'Saved report' : 'Live progress'} · ${dateLabel(data.period_start)} “ ${dateLabel(data.period_end)}</p></div><div class="perf-actions"><button class="secondary-btn" id="perfRefresh">${snapshot ? 'Back to live' : 'Refresh'}</button><button class="secondary-btn" id="perfPrint">Print / PDF</button>${snapshot ? '' : '<button class="secondary-btn" id="perfSnapshot">Save fortnightly report</button><button class="primary-btn" id="perfEdit">Update plan</button>'}</div></div>
      <p id="perfStatus" role="status">${snapshot ? 'Frozen figures as at ' : 'Updated '}${esc(new Date(data.as_of).toLocaleString('en-ZA'))}</p>
      ${!data.target && !snapshot ? '<div class="perf-notice">Start with <b>Update plan</b>: enter the programme target. Onboarding totals, regional and sector counts, and sessions are calculated from this dataset automatically.</div>' : ''}
      <div class="perf-kpis">${metric('Programme target',fmt(data.target),'Planned individuals')}${metric('Students onboarded',fmt(data.onboarded),'Calculated from existing records')}${metric('Students loaded',fmt(data.uploaded),'Existing records in this dataset')}${metric('Remaining to target',fmt(data.remaining),'Target minus existing records')}</div>
      <section class="perf-upload"><div><span class="section-label">UPLOAD PROGRESS</span><h2>${fmt(data.uploaded)} of ${fmt(data.target)} target students loaded</h2><p>${data.upload_percent == null ? 'Set a programme target to track progress.' : `${pct(data.upload_percent)} uploaded · ${fmt(data.remaining)} still needed to meet target`}</p></div><strong>${pct(data.upload_percent)}</strong>${progress(data.upload_percent,'Records loaded against target')}</section>
      
      <div class="perf-section-title"><h2>Regional summary</h2><span>Uploaded learners against programme targets</span></div>
      <div class="perf-regions">${data.regions.map(r=>`<article class="perf-region"><h3>${esc(r.region)}</h3><strong>${fmt(r.uploaded)}</strong><span>Target: ${fmt(r.target)}</span><span>Onboarded: ${fmt(r.onboarded)}</span><span>Remaining to target: ${fmt(r.upload_backlog)}</span><b>${r.target ? pct(Math.round(r.uploaded/r.target*1000)/10) + ' achieved' : 'Target not set'}</b></article>`).join('')}</div>
      <div class="perf-summary-grid"><section class="perf-card"><h2>Individuals Reached vs Target</h2>${regionalChart(data.regions)}</section><section class="perf-summary"><div class="perf-total">${fmt(data.uploaded)} individuals uploaded</div><div class="perf-kpis">${metric('Target',fmt(data.target))}${metric('Achievement',pct(data.achievement))}${metric('Variance',signed(data.variance),'Uploaded minus target',data.variance<0?'perf-negative':'perf-positive')}${metric('Pipeline',fmt(data.pipeline_total),'Records with future session dates')}</div></section></div>${cognitiveGainCard(cognitiveStats?.dataset_id===window.selectedDataset()?cognitiveStats:null)}
      <div class="perf-section-title"><h2>Region and sector performance</h2><span>Variance = uploaded − target</span></div>
      ${data.regions.map(r=>`<section class="perf-detail perf-card"><h2 class="perf-region-heading">${esc(r.region)}</h2><div><div class="perf-region-total"><span>INDIVIDUALS UPLOADED</span><strong>${fmt(r.uploaded)}</strong><span>Target: ${fmt(r.target)}</span></div><p>${r.target ? pct(Math.round(r.uploaded/r.target*1000)/10) + ' of target achieved' : 'Target not set'}</p>${progress(r.target ? r.uploaded/r.target*100 : 0, r.region + ' target progress')}<p>Gap to target: <b>${fmt(r.outstanding)}</b><br>Pipeline: <b>${fmt(data.pipeline.filter(p=>p.region === r.region).reduce((sum,p)=>sum+p.students,0))}</b></p></div><div>${table(['Sector','Target','Onboarded','Uploaded','Variance','Remaining to target'],r.sectors.length ? r.sectors.map(s=>`<tr><td>${esc(s.sector)}</td><td>${fmt(s.target)}</td><td>${fmt(s.onboarded)}</td><td>${fmt(s.uploaded)}</td><td class="${s.variance<0?'perf-negative':'perf-positive'}">${signed(s.variance)}</td><td>${fmt(s.upload_backlog)}</td></tr>`) : ['<tr><td colspan="6">No targets or uploaded learners for this region.</td></tr>'])}</div></section>`).join('')}
      <section class="perf-card"><h2>Outstanding across regions</h2><p>Individuals still needed to meet each sector target. Overachievement in one sector does not cover another sector’s gap.</p>${table(['Region',...allSectors.map(esc)],data.regions.map(r=>`<tr><td>${esc(r.region)}</td>${allSectors.map(name=>{const s=r.sectors.find(s=>s.sector===name);return `<td class="${s?.target ? s.outstanding ? 'perf-negative':'perf-met':''}">${!s?.target ? '—' : s.outstanding ? fmt(s.outstanding) : 'Target met'}</td>`}).join('')}</tr>`))}</section>
      ${window.renderPerformancePipeline(data)}
      <p class="perf-note">Loaded students are counted directly from all existing records in the selected dataset, matching the Records tab. Each record contributes to its own region and sector. Figures include retained records with validation issues. Ambiguous regions stay separate until mapped in Update plan. Reporting periods label a cumulative snapshot; they do not filter learners by training date.</p>
      ${snapshot ? '' : `<section class="perf-card"><h2>Fortnightly reports</h2><p>Save a dated snapshot every two weeks. Saved reports retain their figures as uploads and plans change.</p>${table(['Period starts','Saved','Uploaded','Report'],data.history.length ? data.history.map(r=>`<tr><td>${dateLabel(r.period_start)}</td><td>${esc(new Date(r.created_at).toLocaleString('en-ZA'))}</td><td>${fmt(r.uploaded)}</td><td><button class="secondary-btn" data-report="${r.id}">View report</button></td></tr>`) : ['<tr><td colspan="4">No reports saved yet.</td></tr>'])}</section>`}`;
    const busyAction = async (button, label, action) => {
      const original = button.textContent;
      button.disabled = true;
      button.textContent = label;
      button.setAttribute('aria-busy','true');
      button.classList.add('action-loading');
      try { await action(); }
      finally {
        button.disabled = false;
        button.textContent = original;
        button.removeAttribute('aria-busy');
        button.classList.remove('action-loading');
      }
    };
    panel.querySelector('#perfRefresh').onclick = event => busyAction(event.currentTarget, 'Refreshing…', async () => {snapshot=false; await load();});
    panel.querySelector('#perfPrint').onclick = event => busyAction(event.currentTarget, 'Preparing print…', async () => {
      await document.fonts?.ready;
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      window.print();
    });
    panel.querySelector('#perfEdit')?.addEventListener('click',openEditor);
    panel.querySelector('#perfSnapshot')?.addEventListener('click',event=>busyAction(event.currentTarget, 'Saving…', async()=>{
      const id=window.selectedDataset(), context=contextVersion; const button=event.currentTarget;
      try {await api('/api/performance/reports',{method:'POST'},id); if(context===contextVersion && id===window.selectedDataset()){await load();if(context===contextVersion)status('Fortnightly report saved.');}} catch(e){if(context===contextVersion && id===window.selectedDataset()){status(e.message);button.disabled=false;}}
    }));
    panel.querySelectorAll('[data-report]').forEach(button=>button.onclick=async()=>{
      const version=++requestVersion, id=window.selectedDataset();
      try {const report=await api(`/api/performance/reports/${button.dataset.report}`,undefined,id);if(version===requestVersion && id===window.selectedDataset()){snapshot=true;render(report);panel.scrollIntoView();}} catch(e){if(version===requestVersion && id===window.selectedDataset())status(e.message);}
    });
  }

  document.addEventListener('datasetstatsready', event => {
    const nextStats=event.detail;
    if(!nextStats || nextStats.dataset_id!==window.selectedDataset())return;
    cognitiveStats=nextStats;
    const currentCard=panel.querySelector('#cognitiveGain');
    if(currentCard)currentCard.outerHTML=cognitiveGainCard(cognitiveStats);
    else if(!panel.hidden)panel.querySelector('.perf-summary-grid')?.insertAdjacentHTML('afterend',cognitiveGainCard(cognitiveStats));
  });

  async function load() {
    const version=++requestVersion;
    if (!panel.querySelector('#perfStatus')) showLoading();
    try {
      await window.datasetReady;
      if(version!==requestVersion)return;
      const id=window.selectedDataset();
      if(!id){live=null;current=null;panel.innerHTML='<h1>Performance</h1><p>No datasets available. Create a dataset to begin.</p>';return;}
      const data=await api('/api/performance',undefined,id);
      if(version!==requestVersion || id!==window.selectedDataset())return;
      live=data;
      if(!editing && !snapshot)render(data);
    } catch(e){ if(version!==requestVersion)return; if(panel.querySelector('#perfStatus'))status(`Could not refresh: ${e.message}`); else panel.innerHTML=`<h1>Performance</h1><p role="alert">${esc(e.message)}</p><button class="secondary-btn" id="perfRetry">Retry</button>`; panel.querySelector('#perfRetry')?.addEventListener('click',load); }
  }

  const editor=document.createElement('dialog'); editor.className='perf-editor';document.body.append(editor);
  const options=(items,value)=>[...new Set([...items,value].filter(Boolean))].map(v=>`<option value="${esc(v)}" ${v===value?'selected':''}>${esc(v)}</option>`).join('');
  const numberInput=(name,value,label)=>`<input name="${name}" type="number" min="0" max="10000000" step="1" required value="${value}" aria-label="${esc(label)}">`;
  function openEditor() {
    editing=true;
    const data=live, id=window.selectedDataset(), session=++editorSession, context=contextVersion;
    const targetRows=data.targets.map((t,index)=>`<tr><td>${esc(t.region)}</td><td>${esc(t.sector)}</td><td>${numberInput('sectorTarget'+index,t.target,'Target for '+t.region+' / '+t.sector)}</td><td>${fmt(t.onboarded)}</td></tr>`);
    const sessionRows=(data.sessions || []).map(p=>`<tr><td>${dateLabel(p.date)}</td><td>${esc(p.region)}</td><td>${esc(p.sector)}</td><td>${esc(p.session_number || '?')}</td><td>${fmt(p.students)}</td></tr>`);
    editor.innerHTML=`<form><datalist id="perfRegionChoices">${options(regionChoices())}</datalist><div class="perf-heading"><div><span class="section-label">ADMINISTRATION</span><h2>Update performance plan</h2><p>${esc(data.dataset_name)}</p></div><button type="button" id="perfCancel" class="secondary-btn">Close</button></div><p>Onboarding totals, regions, sectors and session counts come directly from this dataset. Set targets below.</p><div class="perf-fields"><label>Programme target${numberInput('totalTarget',data.target,'Programme target')}</label><label>Students onboarded<output>${fmt(data.onboarded)}</output><small>Calculated from dataset records</small></label><label>Fortnight starts<input name="period_start" type="date" required value="${esc(data.period_start)}"></label></div><h3>Regional and sector breakdown</h3><p>Regions, sectors and onboarding counts are calculated from existing records. Only targets are editable.</p>${table(['Region','Sector','Target','Onboarded'],targetRows.length ? targetRows : ['<tr><td colspan="4">No records in the selected dataset.</td></tr>'])}<h3>Sessions from dataset</h3><p>Session dates, regions, sectors and student counts are calculated from existing records.</p>${table(['Date','Region','Sector','Session','Students'],sessionRows.length ? sessionRows : ['<tr><td colspan="5">No dated sessions in this dataset.</td></tr>'])}<h3>Region mapping</h3><p>Optionally group source provinces into reporting regions. Counts always come from the records.</p><div class="perf-mappings">${data.source_regions.map(source=>`<label>${esc(source)}<input data-source="${esc(source)}" list="perfRegionChoices" maxlength="100" placeholder="Keep source region" value="${esc(data.region_mapping[source] || '')}"></label>`).join('')||'<p>Mappings become available after learners are uploaded.</p>'}</div><p id="perfEditorStatus" role="alert"></p><div class="perf-actions"><button type="button" id="perfResetTargets" class="secondary-btn">Reset targets</button><button type="submit" class="primary-btn">Save plan</button></div></form>`;
    editor.querySelector('#perfCancel').onclick=()=>editor.close();
    editor.querySelector('#perfResetTargets').onclick=()=>{
      const form=editor.querySelector('form');
      form.elements.totalTarget.value=data.onboarded;
      data.targets.forEach((t,index)=>{form.elements['sectorTarget'+index].value=t.onboarded;});
      editor.querySelector('#perfEditorStatus').textContent='Targets now match onboarding counts. Select Save plan to apply, or Close to discard.';
    };
    editor.querySelector('form').onsubmit=async event=>{
      event.preventDefault(); const form=event.currentTarget, button=form.querySelector('[type=submit]');
      const mapping={...data.region_mapping};editor.querySelectorAll('[data-source]').forEach(input=>{if(input.value.trim())mapping[input.dataset.source]=input.value.trim();else delete mapping[input.dataset.source];});
      const plan={target:Number(form.elements.totalTarget.value),period_start:form.elements.period_start.value,targets:data.targets.map((t,index)=>({region:t.region,sector:t.sector,target:Number(form.elements['sectorTarget'+index].value)})),region_mapping:mapping};
      button.disabled=true;
      try {const response=await fetch(window.datasetUrl('/api/performance',id),{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(plan)});const result=await response.json();if(!response.ok)throw Error(typeof result.detail==='string'?result.detail:(result.detail||[]).map(d=>d.msg).join('; '));if(session!==editorSession || context!==contextVersion || id!==window.selectedDataset())return;editor.close();live=result;render(result);status('Performance plan saved.');} catch(e){if(session===editorSession && context===contextVersion && id===window.selectedDataset()){editor.querySelector('#perfEditorStatus').textContent=e.message;button.disabled=false;}}
    };
    editor.showModal();
  }
  editor.addEventListener('close',()=>{editing=false;editorSession++;});
  function route() {
    const active=location.hash==='#performance';document.body.classList.toggle('performance-open',active);panel.hidden=!active;
    if(active){nav.classList.add('active');document.querySelectorAll('.sidebar nav a').forEach(a=>{if(a!==nav)a.classList.remove('active');});if(!snapshot)load();}
    else nav.classList.remove('active');
  }
  window.addEventListener('hashchange',route);
  document.addEventListener('recordschange',()=>{if(!panel.hidden && !editing && !snapshot)load();});
  document.addEventListener('datasetchange',()=>{requestVersion++;contextVersion++;editorSession++;snapshot=false;live=null;current=null;if(editor.open)editor.close();if(!panel.hidden)load();});

  route();
})();

