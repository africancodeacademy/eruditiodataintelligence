(() => {
  const reportsFor = stats => {
    const reports = [
      ['Eruditio Milestone Report', 'Generate an editable HTML Eruditio Milestone Report matching the supplied milestone reference layout and the currently selected dataset. Use verified dataset figures only; do not reuse historical targets, testimonials or photographs.'],
      ['Programme data analysis report', 'Create a programme data analysis report from the selected dataset. Cover record volume, validation, geography, sessions, demographics, age and dates only where those fields are present. Use exact figures and explain limitations.'],
      ['Data quality review', 'Prepare a data quality report for the selected dataset. Summarize valid, rejected, duplicate and validation-issue counts that are available; identify practical review priorities without inventing causes.'],
      ['Executive summary', 'Write a concise executive summary of the selected dataset: verified key figures, notable patterns, limitations and three practical next steps. Use only the supplied live dataset aggregates.']
    ];
    if (Number(stats?.sessions) > 0) reports.push(['Sessions and records report', 'Report the selected dataset’s recorded session identifiers and record counts by session. Explain that a session identifier groups records and does not, by itself, prove attendance or a unique attendee count.']);
    if (Number(stats?.provinces) > 0) reports.push(['Geographic coverage report', 'Summarize the selected dataset’s recorded provincial coverage and record distribution by province, using only geographic fields and counts that are available.']);
    if (stats?.gender_counts?.length || stats?.ethnic_group_counts?.length || stats?.average_age != null) reports.push(['Learner demographics report', 'Summarize the demographic fields available in the selected dataset, such as age, gender, ethnic group and urban/rural categories. Use aggregate counts only and note missing fields.']);
    const assessmentPresent = (window.rows || []).some(row => Object.keys(row).some(key => /assessment|impression/i.test(key) && row[key] != null && String(row[key]).trim() !== ''));
    if (assessmentPresent) reports.push(['Assessment outcomes report', 'Summarize the assessment fields present in this dataset. Report available pre/post assessment or impression measures, compare only compatible measures, and include cognitive gain from valid paired pre/post scores with the paired record count, paired averages and gain in percentage points. Note missing values and interpretation limits.']);
    let saved = {};
    try { saved = JSON.parse(localStorage.getItem('eruditio-report-prompts-v1') || '{}'); } catch {}
    try {
      if (!localStorage.getItem('eruditio-milestone-restored-v1')) {
        if (saved['Eruditio Milestone Report'] === null) {
          delete saved['Eruditio Milestone Report'];
          localStorage.setItem('eruditio-report-prompts-v1',JSON.stringify(saved));
        }
        localStorage.setItem('eruditio-milestone-restored-v1','true');
      }
    } catch (error) {
      console.error('Could not restore the Milestone Report template',error);
    }
    return reports.filter(([title]) => saved[title] !== null).map(([title, prompt]) => [title, saved[title] || prompt]);
  };
  const saveReportPrompt = (title, prompt) => {
    try {
      const saved = JSON.parse(localStorage.getItem('eruditio-report-prompts-v1') || '{}');
      saved[title] = prompt;
      localStorage.setItem('eruditio-report-prompts-v1', JSON.stringify(saved));
    } catch (error) {
      console.error('Could not save report prompt', error);
      throw new Error('Could not save prompt changes. Browser storage may be unavailable.');
    }
  };
  const restoreReportPrompts = () => {
    try {
      const key = 'eruditio-report-prompts-v1';
      const saved = JSON.parse(localStorage.getItem(key) || '{}');
      Object.keys(saved).forEach(title => {
        if (saved[title] === null) delete saved[title];
      });
      localStorage.setItem(key, JSON.stringify(saved));
    } catch (error) {
      console.error('Could not restore report prompts', error);
      throw new Error('Could not restore report prompts. Browser storage may be unavailable.');
    }
  };
  const chartColors = ['#258e70', '#f07024', '#d2a42c', '#046bd2', '#b75535', '#438f89', '#9c703c', '#627b8c'];
  const reportChart = (title, items, valueLabel = value => value.toLocaleString(), scale = null) => {
    const categories = items.filter(item => item.value !== null && item.value !== undefined && item.value !== '' && Number.isFinite(Number(item.value)) && Number(item.value) >= 0)
      .sort((a, b) => Number(b.value) - Number(a.value));
    if (!categories.length || !categories.some(item => Number(item.value) > 0)) return '';
    const visible = categories.slice(0, 7);
    if (categories.length > 7) visible.push({ label: 'Other', value: categories.slice(7).reduce((total, item) => total + Number(item.value), 0) });
    const total = categories.reduce((sum, item) => sum + Number(item.value), 0);
    const peak = Math.max(...visible.map(item => Number(item.value)));
    const rawStep = peak * 1.18 / 5;
    const unit = 10 ** Math.floor(Math.log10(rawStep));
    const step = scale ? scale / 5 : [1,2,5,10].find(n => n * unit >= rawStep) * unit;
    const ceiling = scale || Math.ceil(peak * 1.18 / step) * step;
    const width = Math.max(500, visible.length * 88 + 64), left = 56, right = width - 12, top = 32, bottom = 244;
    const y = value => bottom - Math.min(value,ceiling) / ceiling * (bottom-top);
    const group = (right-left) / visible.length, barWidth = Math.min(54,group*.6);
    const ticks = Array.from({length:Math.round(ceiling/step)+1},(_,i)=>i*step);
    return `<figure class="report-chart report-column"><figcaption>${escapeText(title)}</figcaption><svg class="report-column-svg" viewBox="0 0 ${width} 328" role="img" aria-label="${escapeText(title)}: vertical bars with totals above each bar"><title>${escapeText(title)}</title>
      ${ticks.map(value=>`<line class="report-column-grid" x1="${left}" x2="${right}" y1="${y(value)}" y2="${y(value)}"/><text class="report-column-axis-label" x="${left-9}" y="${y(value)+4}" text-anchor="end">${escapeText(scale ? value+'%' : value.toLocaleString())}</text>`).join('')}
      <path class="report-column-axis" d="M${left} ${top}V${bottom}H${right}"/>
      ${visible.map((item,index)=>{
        const value=Number(item.value), centre=left+group*(index+.5);
        const words=String(item.label).split(/\s+/), lines=[];
        words.forEach(word=>{if(lines.length && (lines.at(-1)+' '+word).length<=16)lines[lines.length-1]+=' '+word;else lines.push(word);});
        const short=lines.slice(0,3);if(lines.length>3)short[2]+='…';
        return `<g><rect class="report-column-bar" x="${centre-barWidth/2}" y="${y(value)}" width="${barWidth}" height="${bottom-y(value)}" fill="${index%2 ? '#218f73' : '#ebd0ac'}"><title>${escapeText(item.label)}: ${escapeText(valueLabel(value))}${scale ? '' : ' ('+(value/total*100).toFixed(1)+'%)'}</title></rect><text class="report-column-total" x="${centre}" y="${y(value)-9}" text-anchor="middle">${escapeText(valueLabel(value))}</text><text class="report-column-axis-label" x="${centre}" y="265" text-anchor="middle">${short.map((line,i)=>`<tspan x="${centre}" dy="${i ? 14 : 0}">${escapeText(line)}</tspan>`).join('')}</text>${scale ? '' : `<text class="report-column-share" x="${centre}" y="317" text-anchor="middle">${(value/total*100).toFixed(1)}%</text>`}</g>`;
      }).join('')}</svg><p class="report-chart-note">${scale ? 'Scores use a 0–100% scale.' : 'Totals appear above bars; percentages show each category’s share.'}</p></figure>`;
  };
  const cognitiveGainVisual = (stats = {}) => {
    const gain = stats.cognitive_gain || {};
    if (!gain.paired_records || gain.gain_percentage_points == null) return '<p>Cognitive gain is unavailable: no valid paired assessment scores.</p>';
    const bars = [
      ['Paired pre-assessment', gain.pre_average_percent, '%'],
      ['Paired post-assessment', gain.post_average_percent, '%'],
      ['Cognitive gain', gain.gain_percentage_points, ' pp'],
    ];
    const floor = Math.min(0, Number(gain.gain_percentage_points));
    const y = value => 32 + (100 - value) / (100 - floor) * 190;
    const baseline = y(0);
    return `<figure class="report-chart"><figcaption>Paired assessment scores and cognitive gain</figcaption><svg class="report-column-svg" viewBox="0 0 600 290" role="img" aria-label="Cognitive gain from ${Number(gain.paired_records).toLocaleString()} paired records"><path class="report-column-axis" d="M30 ${baseline}H580"/>${bars.map(([label, value, unit], i) => {
      const x = 70 + i * 180;
      return `<rect x="${x}" y="${Math.min(y(value), baseline)}" width="90" height="${Math.max(1, Math.abs(y(value)-baseline))}" fill="${i === 2 ? '#f58220' : '#218f73'}"/><text x="${x+45}" y="${value < 0 ? y(value)+17 : y(value)-8}" text-anchor="middle">${Number(value).toFixed(2)}${unit}</text><text x="${x+45}" y="260" text-anchor="middle" font-size="12">${label}</text>`;
    }).join('')}</svg><p class="report-chart-note">${Number(gain.paired_records).toLocaleString()} paired records. Scores are percentages; cognitive gain is post minus pre in percentage points (pp).</p></figure>`;
  };
  const reportCharts = (title, stats = {}) => {
    const status = [
      { label: 'Validated / unflagged', value: Number(stats.valid_records) || 0 },
      { label: 'Rejected', value: Number(stats.rejected_records) || 0 },
      { label: 'Other / unclassified', value: Math.max(0, (Number(stats.records) || 0) - (Number(stats.valid_records) || 0) - (Number(stats.rejected_records) || 0)) },
    ];
    const charts = [];
    if (title === 'Data quality review') {
      charts.push(reportChart('Stored record validation', status));
      charts.push(reportChart('Import issue rows', [
        { label: 'Duplicate rows', value: Number(stats.duplicate_errors) || 0 },
        { label: 'Other validation issues', value: Math.max(0, (Number(stats.validation_errors) || 0) - (Number(stats.duplicate_errors) || 0)) },
      ]));
    } else if (title === 'Sessions and records report') {
      charts.push(reportChart('Records by session', (stats.session_counts || []).map(item => ({ label: item.category, value: item.count }))));
    } else if (title === 'Geographic coverage report') {
      charts.push(reportChart('Records by province', (stats.province_counts || []).map(item => ({ label: item.category, value: item.count }))));
    } else if (title === 'Learner demographics report') {
      charts.push(reportChart('Gender distribution', (stats.gender_counts || []).map(item => ({ label: item.category, value: item.count }))));
      charts.push(reportChart('Urban / rural distribution', (stats.urban_rural_counts || []).map(item => ({ label: item.category, value: item.count }))));
      charts.push(reportChart('Ethnic group distribution', (stats.ethnic_group_counts || []).map(item => ({ label: item.category, value: item.count }))));
    } else if (title === 'Assessment outcomes report') {
      const measures = Object.values(stats.assessment_aggregates || {}).map(item => ({ label: item.label, value: item.average_percent }));
      charts.push(reportChart('Average assessment scores', measures, value => `${value.toFixed(2)}%`, 100));
      charts.push(cognitiveGainVisual(stats));
    } else if (title === 'Executive summary') {
      charts.push(reportChart('Stored record validation', status));
      charts.push(reportChart('Records by province', (stats.province_counts || []).map(item => ({ label: item.category, value: item.count }))));
    } else {
      charts.push(reportChart('Stored record validation', status));
      charts.push(reportChart('Records by province', (stats.province_counts || []).map(item => ({ label: item.category, value: item.count }))));
      charts.push(reportChart('Records by sector', (stats.sector_counts || []).map(item => ({ label: item.category, value: item.count }))));
      charts.push(reportChart('Records by session', (stats.session_counts || []).map(item => ({ label: item.category, value: item.count }))));
      charts.push(reportChart('Gender distribution', (stats.gender_counts || []).map(item => ({ label: item.category, value: item.count }))));
      charts.push(reportChart('Urban / rural distribution', (stats.urban_rural_counts || []).map(item => ({ label: item.category, value: item.count }))));
      charts.push(reportChart('Average assessment scores', Object.values(stats.assessment_aggregates || {}).map(item => ({ label: item.label, value: item.average_percent })), value => `${value.toFixed(2)}%`, 100));
    }
    const available = charts.filter(Boolean);
    return available.length ? `<section class="report-visualizations"><h2>Visual summary</h2><div class="report-chart-grid">${available.join('')}</div></section>` : '';
  };
  const isDatasetSummary = prompt =>
    /^\s*(?:(?:a|give me a|provide a|write a|show me a|create a)\s+)?(?:short\s+|brief\s+)?(?:summary|overview)(?:\s+of\s+(?:the\s+)?(?:selected\s+)?(?:data|dataset|records|programme|program))?\s*[?.!]?\s*$/i.test(prompt) ||
    /^\s*summari[sz]e\s+(?:the\s+)?(?:selected\s+)?(?:data|dataset|records|programme|program)\s*[?.!]?\s*$/i.test(prompt);
  const summaryTable = (stats, name) => {
    const number = value => value == null ? 'Not available' : Number(value).toLocaleString();
    const dateRange = stats.first_date && stats.last_date ? `${stats.first_date} to ${stats.last_date}` : 'Not available';
    const measures = Object.values(stats.assessment_aggregates || {}).filter(item => item.average_percent != null);
    const fields = [
      ['Stored records', number(stats.records)],
      ['Validated / unflagged records', number(stats.valid_records)],
      ['Rejected stored records', number(stats.rejected_records)],
      ['Unique records by ID or row', number(stats.unique_records)],
      ['Duplicate import issues', number(stats.duplicate_errors)],
      ['Validation issues (includes duplicates)', number(stats.validation_errors)],
      ['Provinces', number(stats.provinces)],
      ['Session identifiers', number(stats.sessions)],
      ['Active session dates', number(stats.active_dates)],
      ['Recorded date range', dateRange],
      ['Average recorded age', stats.average_age == null ? 'Not available' : `${number(stats.average_age)} years`],
      ...measures.map(item => [`Average ${item.label.toLowerCase()}`, `${Number(item.average_percent).toFixed(2)}% (${number(item.record_count)} recorded values)`]),
    ];
    return `<section class="report-summary"><h2>Dataset summary</h2><p>Selected dataset: <strong>${escapeText(name)}</strong></p><div class="report-summary-table-wrap"><table class="report-summary-table"><thead><tr><th scope="col">Measure</th><th scope="col">Value</th></tr></thead><tbody>${fields.map(([label, value]) => `<tr><th scope="row">${escapeText(label)}</th><td>${escapeText(value)}</td></tr>`).join('')}</tbody></table></div><p class="report-summary-note">Record counts are not attendance counts or necessarily unique learners. Import issues are separate from stored records; assessment averages may use different numbers of recorded values.</p></section>`;
  };
  const section = document.createElement('section');
  section.id = 'assistantView';
  section.className = 'assistant-view';
  section.hidden = true;
  section.innerHTML = `
    <div class="assistant-brand">${botIcon()}<span>AI Assistant</span><button class="assistant-new-chat" type="button" aria-label="Start a new conversation">+ New chat</button></div>
    <div class="assistant-main">
      <h1>How can I help?</h1>
      <p class="assistant-context">Ask about the selected dataset or choose a report.</p>
      <form class="assistant-compose">
        <span class="assistant-add" aria-hidden="true">+</span>
        <textarea aria-label="Ask the AI Assistant" placeholder="Ask anything about this dataset…" rows="1" maxlength="4000" required></textarea>
        <div class="assistant-mode-picker"><button type="button" class="assistant-mode-trigger" aria-haspopup="listbox" aria-expanded="false">Answer <span aria-hidden="true">⌄</span></button><div class="assistant-mode-menu" role="listbox" hidden><button type="button" role="option" data-mode="answer" aria-selected="true"><b>Answer</b><small>Quick reply here in the chat</small><i>✓</i></button><button type="button" role="option" data-mode="report" aria-selected="false"><b>Report</b><small>Full print-ready document</small></button></div></div><label class="assistant-model-label assistant-model-picker" aria-hidden="true"><span>Model</span>
          <select class="assistant-mode-select" aria-label="Assistant mode" hidden><option value="answer">Answer</option><option value="report">Report</option></select><select class="assistant-model-select" aria-label="OpenAI model">
            <option value="gpt-6-luna">GPT-6 Luna</option>
            <option value="gpt-6.1-sol">GPT-6.1 Sol</option>
            <option value="gpt-6-astra">GPT-6 Astra</option>
          </select>
        </label>
        <button class="assistant-send" type="submit" aria-label="Send question">↑</button>
      </form>
      <div class="assistant-status" role="status" aria-live="polite"></div>
      <div class="assistant-answer-list" aria-live="polite"></div>
      <div class="assistant-report-list" aria-label="Dataset report templates"><p class="assistant-report-heading">Report templates</p><div class="assistant-report-options"></div></div>
      <div class="assistant-history-panel" hidden><div class="assistant-history-heading"><b>Chat history</b><button type="button" class="assistant-history-close">×</button></div><div class="assistant-history-list"></div></div>
    </div>`;
  const updateAssistantGreeting = () => {
    const userName = window.authUser?.display_name || window.authUser?.email;
    const firstName = userName ? (userName.includes('@') ? userName.split('@')[0] : userName.trim().split(/\s+/)[0]) : '';
    const heading = section.querySelector('.assistant-main > h1');
    if (heading) heading.textContent = firstName ? `How can I help, ${firstName}?` : 'How can I help?';
  };
  updateAssistantGreeting();
  document.addEventListener('authuserchange', updateAssistantGreeting);
  const content = document.querySelector('.content');
  const footer = content?.querySelector('footer');
  if (!content) return;
  footer ? content.insertBefore(section, footer) : content.append(section);
  const historyStyle = document.createElement('style');
  historyStyle.textContent = '.assistant-history{margin-left:auto;border:0;background:transparent;color:#667085;font:500 12px Inter,sans-serif;cursor:pointer}.assistant-history:hover{color:#101828}.assistant-history-panel{position:absolute;z-index:4;top:58px;left:0;width:min(320px,calc(100vw - 32px));max-height:60vh;overflow:auto;border:1px solid #e4e7ec;border-radius:12px;background:#fff;box-shadow:0 12px 32px #1018281a}.assistant-history-heading{display:flex;justify-content:space-between;padding:15px 16px;border-bottom:1px solid #eaecf0;color:#101828}.assistant-history-close{border:0;background:transparent;color:#667085;font-size:20px;cursor:pointer}.assistant-history-list{display:grid;gap:2px;padding:8px}.assistant-history-list button{display:grid;gap:4px;width:100%;padding:11px 10px;border:0;border-radius:8px;background:transparent;text-align:left;cursor:pointer}.assistant-history-list button:hover{background:#f8fafc}.assistant-history-list b{overflow:hidden;color:#344054;font-size:13px;text-overflow:ellipsis;white-space:nowrap}.assistant-history-list small{color:#98a2b3;font-size:11px}.assistant-history-list>p{padding:10px;color:#667085;font-size:12px}.assistant-brand{position:relative;display:flex;align-items:center;gap:10px}.assistant-new-chat{border:1px solid #d0d5dd;border-radius:7px;background:#fff;color:#344054;padding:7px 10px;font:500 12px Inter,sans-serif;cursor:pointer}.assistant-new-chat:hover{background:#f8fafc}';
  document.head.appendChild(historyStyle);
  const modeStyle = document.createElement('style');
  modeStyle.textContent = '.assistant-model-picker{display:none!important}.assistant-mode-label{gap:0;color:#667085}.assistant-mode-label>span{display:none}.assistant-mode-label .assistant-mode-select{width:auto!important;max-width:none!important;min-width:106px;height:36px;padding:0 28px 0 12px;border:1px solid #d0d5dd;border-radius:8px;background:#fff;color:#344054!important;font:500 14px Inter,"Segoe UI",sans-serif;cursor:pointer}.assistant-mode-label .assistant-mode-select:hover{border-color:#98a2b3;background:#f9fafb}.assistant-mode-label .assistant-mode-select:focus{outline:2px solid #b2ddff;outline-offset:1px}.assistant-mode-label .assistant-mode-select option{color:#101828}';
  document.head.appendChild(modeStyle);
  const popoverStyle = document.createElement('style');
  popoverStyle.textContent = '.assistant-mode-picker{display:block!important;position:relative}.assistant-mode-trigger{display:inline-flex;align-items:center;border:0;background:transparent;color:#667085;font:400 17px/1 Inter,"Segoe UI",sans-serif;cursor:pointer;padding:0}.assistant-mode-trigger span{display:inline-block;width:7px;height:7px;margin:0 0 4px 9px;border-right:1px solid #667085;border-bottom:1px solid #667085;transform:rotate(45deg);font-size:0}.assistant-mode-menu{position:absolute;right:0;bottom:48px;z-index:8;width:260px;padding:6px;border:1px solid #dfe3e8;border-radius:14px;background:#f8f8fa;box-shadow:0 10px 24px #1018281c}.assistant-mode-menu[hidden]{display:none}.assistant-mode-menu button{position:relative;display:grid;width:100%;padding:9px 12px;border:0;border-radius:9px;background:transparent;text-align:left;cursor:pointer}.assistant-mode-menu button:hover{background:#fff}.assistant-mode-menu b,.assistant-mode-menu small{display:block}.assistant-mode-menu b{color:#101828;font:500 14px/1.2 Inter,"Segoe UI",sans-serif}.assistant-mode-menu small{margin-top:2px;color:#667085;font:400 12px/1.2 Inter,"Segoe UI",sans-serif}.assistant-mode-menu i{display:none!important}';
  document.head.appendChild(popoverStyle);
  const sidebarStyle = document.createElement('style');
  sidebarStyle.textContent = '.assistant-sidebar-history{display:none!important}.assistant-sidebar[hidden]{display:none}.assistant-sidebar{display:flex!important;flex-direction:column;width:100%;max-width:100%;min-width:0;box-sizing:border-box;gap:5px;padding:0 6px;overflow:hidden;color:#667085}.assistant-sidebar button{display:block;box-sizing:border-box;flex:0 0 auto;min-width:0;width:100%;max-width:100%;overflow:hidden;border:0;background:transparent;color:#667085;font:400 14px Inter,"Segoe UI",sans-serif;cursor:pointer;padding:10px 12px;border-radius:8px;text-align:left;text-overflow:ellipsis;white-space:nowrap}.assistant-sidebar button:hover{background:#f2f4f7;color:#101828}.assistant-sidebar-header{display:flex!important;align-items:center;gap:8px;width:100%;box-sizing:border-box;padding:8px 12px 22px;color:#101828}.assistant-sidebar-header b{min-width:0;overflow:hidden;font-size:20px;text-overflow:ellipsis;white-space:nowrap}.assistant-sidebar-header span{color:#667085}.assistant-sidebar-header i{font-style:normal;font-size:22px;margin-left:8px}.assistant-sidebar-header i:first-of-type{margin-left:auto}.assistant-sidebar-new{width:100%;background:#f2f4f7!important;color:#101828!important;font-size:16px!important}.assistant-sidebar-links{display:flex!important;flex-direction:column;gap:1px;width:100%;margin-top:3px}.assistant-sidebar-links button{font-size:15px}.assistant-sidebar-section{margin-top:26px;color:#344054!important;font-weight:500!important}.assistant-sidebar-section-label{padding:30px 12px 8px;color:#344054;font-size:14px;font-weight:600}.assistant-sidebar-recents{display:flex!important;flex-direction:column;max-width:100%;gap:1px}.assistant-sidebar-recents button{width:100%;padding:8px 12px;color:#344054;font-size:14px}body.assistant-open .sidebar{background:#fff!important;overflow-x:hidden}body.assistant-open .sidebar .brand{padding-bottom:18px}body.assistant-open .sidebar .assistant-sidebar{border-top:0;padding:0 6px}';
  document.head.appendChild(sidebarStyle);
  const historyPanelStyle = document.createElement('style');
  historyPanelStyle.textContent = '.assistant-history-panel{display:none!important}';
  document.head.appendChild(historyPanelStyle);
  const newChatStyle = document.createElement('style');
  newChatStyle.textContent = 'body.assistant-open .brand small,body.assistant-open .assistant-sidebar .assistant-sidebar-new,body.assistant-open .assistant-sidebar .assistant-sidebar-dashboard,body.assistant-open .assistant-sidebar .assistant-sidebar-section-label,body.assistant-open .assistant-sidebar .assistant-sidebar-recents button{color:#101828!important}.assistant-sidebar{flex:1!important;min-height:0}.assistant-sidebar .assistant-sidebar-new,.assistant-sidebar .assistant-sidebar-dashboard{width:auto!important;padding:8px 12px!important;background:transparent!important;font-size:16px!important;font-weight:400!important}.assistant-sidebar .assistant-sidebar-dashboard{order:10;margin-top:auto!important}';
  document.head.appendChild(newChatStyle);
  const modePicker = section.querySelector('.assistant-mode-picker');
  const modeTrigger = section.querySelector('.assistant-mode-trigger');
  const modeMenu = section.querySelector('.assistant-mode-menu');
  const modeSelect = section.querySelector('.assistant-mode-select');
  modeTrigger?.setAttribute('data-no-tooltip', 'true');
  modeTrigger?.removeAttribute('title');
  modeTrigger?.removeAttribute('data-tooltip');
  modeMenu?.querySelectorAll('button').forEach(option => { option.setAttribute('data-no-tooltip', 'true'); option.removeAttribute('title'); option.removeAttribute('data-tooltip'); });
  modeTrigger?.addEventListener('click', () => { modeMenu.hidden = !modeMenu.hidden; modeTrigger.setAttribute('aria-expanded', String(!modeMenu.hidden)); });
  modeMenu?.querySelectorAll('[data-mode]').forEach(option => option.addEventListener('click', () => {
    const mode = option.dataset.mode;
    switchConversationMode(mode);
    modeSelect.value = mode;
    form.dataset.mode = mode;
    section.dataset.mode = mode;
    section.classList.toggle('report-mode', mode === 'report');
    modeTrigger.firstChild.textContent = mode === 'report' ? 'Report ' : 'Answer ';
    textarea.placeholder = mode === 'report' ? 'Ask anything about this dataset...' : 'Ask anything about this dataset...';
    modeMenu.querySelectorAll('[data-mode]').forEach(item => item.setAttribute('aria-selected', String(item === option)));
    modeMenu.hidden = true;
    modeTrigger.setAttribute('aria-expanded', 'false');
    reportList.hidden = Boolean(textarea.value.trim()) || section.classList.contains('has-messages');
    textarea.focus();
  }));
  document.addEventListener('click', event => { if (modePicker && !modePicker.contains(event.target)) { modeMenu.hidden = true; modeTrigger.setAttribute('aria-expanded', 'false'); } });

  const nav = document.querySelector('.sidebar nav');
  let navLink;
  const addNavLink = () => {
    if (!nav || nav.querySelector('#aiAssistantNav')) return;
    navLink = document.createElement('a');
    navLink.id = 'aiAssistantNav';
    navLink.href = '#ai-assistant';
    navLink.innerHTML = `${botIcon()}<span>AI Assistant</span>`;
    nav.append(navLink);
  };
  addNavLink();
  if (nav) new MutationObserver(addNavLink).observe(nav, { childList: true });
  const sidebar = document.querySelector('.sidebar');
  const assistantSidebar = document.createElement('div');
  assistantSidebar.className = 'assistant-sidebar ai-side-panel';
  assistantSidebar.innerHTML = '<div class="ai-side-panel-title">AI Assistant</div><button type="button" class="assistant-sidebar-new">+ New chat</button><button type="button" class="assistant-sidebar-answer">Answer</button><button type="button" class="assistant-sidebar-report">Report</button><div class="assistant-sidebar-section-label">Recents</div><div class="assistant-sidebar-recents"></div><button type="button" class="assistant-sidebar-dashboard">Back to dashboard</button>';
  assistantSidebar.hidden = true;
  document.body.appendChild(assistantSidebar);

  const floatingAssistantButton = document.createElement('button');
  floatingAssistantButton.type = 'button';
  floatingAssistantButton.className = 'assistant-floating-button';
  floatingAssistantButton.setAttribute('aria-label', 'Open AI Assistant');
  floatingAssistantButton.title = 'Open AI Assistant';
  floatingAssistantButton.innerHTML = `${botIcon()}<span>AI Assistant</span>`;
  document.body.appendChild(floatingAssistantButton);

  const dashboardVisibility = new Map();
  let previousNavigation = null;
  let conversation = [];
  let activeHistoryId = null;
  const modeConversations = { answer: [], report: [] };
  let conversationVersion = 0;
  const storageKey = () => `eruditio-assistant-${window.selectedDataset?.() || 'default'}`;
  const readSaved = () => { try { return JSON.parse(localStorage.getItem(storageKey()) || '{"current":[],"archived":[]}'); } catch { return { current: [], archived: [] }; } };
  const saveConversation = () => {
    try {
      const saved = readSaved();
      if (conversation.length) {
        activeHistoryId ??= Date.now();
        const thread = {
          id: activeHistoryId,
          messages: conversation.slice(),
          title: conversation.find(item => item.role === 'user')?.content || 'Conversation',
          updated: new Date().toISOString(),
        };
        saved.archived = [thread, ...(saved.archived || []).filter(item => String(item.id) !== String(activeHistoryId))].slice(0,30);
      }
      saved.current = conversation;
      saved.activeHistoryId = activeHistoryId;
      localStorage.setItem(storageKey(),JSON.stringify(saved));
      const panel = section.querySelector('.assistant-history-panel'), hidden = panel.hidden;
      renderHistory(); panel.hidden = hidden;
    } catch (error) {
      console.error('Could not save chat',error);
      status.textContent = 'Could not save this chat to Recents. Browser storage may be unavailable.';
    }
  };
  const switchConversationMode = mode => {
    const currentMode = form.dataset.mode === 'report' ? 'report' : 'answer';
    if (currentMode === mode) return;
    modeConversations[currentMode] = conversation.slice();
    conversation = modeConversations[mode].slice();
    form.dataset.mode = mode;
    section.dataset.mode = mode;
    section.classList.toggle('report-mode', mode === 'report');
    section.querySelector('.assistant-answer-list').replaceChildren();
    conversation.forEach(item => addMessage(item.role, item.content, item.model));
    section.classList.toggle('has-messages', conversation.length > 0);
    reportList.hidden = conversation.length > 0;
    textarea.value = '';
    modeTrigger.firstChild.textContent = mode === 'report' ? 'Report ' : 'Answer ';
    modeMenu.querySelectorAll('[data-mode]').forEach(item => item.setAttribute('aria-selected', String(item.dataset.mode === mode)));
    saveConversation();
  };
  const archiveConversation = () => { if (conversation.length) saveConversation(); };
  const renderSavedConversation = () => {
    const saved = readSaved();
    if (!saved.current?.length) return;
    const existing = (saved.archived || []).find(item => JSON.stringify(item.messages) === JSON.stringify(saved.current));
    activeHistoryId = saved.activeHistoryId ?? existing?.id ?? null;
    conversation = saved.current;
    section.classList.add('has-messages');
    const list = section.querySelector('.assistant-answer-list');
    list.replaceChildren();
    conversation.forEach(item => addMessage(item.role,item.content,item.model));
    section.querySelector('.assistant-report-list').hidden = true;
    saveConversation();
  };
  const deleteIcon = () => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7"/></svg>`;
  const renderHistory = () => {
    const panel = section.querySelector('.assistant-history-panel');
    const list = panel.querySelector('.assistant-history-list');
    const recent = assistantSidebar.querySelector('.assistant-sidebar-recents');
    const saved = readSaved();
    const items = (saved.archived || []).filter((item,index,all)=>index===all.findIndex(other=>JSON.stringify(other.messages)===JSON.stringify(item.messages)));
    const row = item => `<div class="assistant-history-row"><button type="button" data-history-id="${escapeText(item.id)}">${escapeText(item.title.slice(0,55))}</button><button type="button" class="assistant-delete" data-delete-history="${escapeText(item.id)}" aria-label="Delete chat: ${escapeText(item.title)}" title="Delete chat">${deleteIcon()}</button></div>`;
    list.innerHTML = items.map(row).join('') || '<p>No saved chats yet.</p>';
    recent.innerHTML = items.slice(0,8).map(row).join('') || '<small>No recent chats</small>';
    panel.hidden = false;
    [list,recent].forEach(container => {
      container.querySelectorAll('[data-history-id]').forEach(button => button.onclick = () => {
        if (sendButton.disabled) return;
        const thread = items.find(item => String(item.id) === button.dataset.historyId);
        if (!thread) return;
        activeHistoryId = thread.id;
        conversation = thread.messages.slice();
        section.querySelector('.assistant-answer-list').replaceChildren();
        conversation.forEach(item => addMessage(item.role,item.content,item.model));
        section.classList.toggle('has-messages',conversation.length > 0);
        reportList.hidden = conversation.length > 0;
        panel.hidden = true;
        saveConversation();
      });
      container.querySelectorAll('[data-delete-history]').forEach(button => button.onclick = () => {
        if (sendButton.disabled) { status.textContent = 'Wait for the response to finish before deleting a chat.'; return; }
        try {
          const next = readSaved();
          const thread = items.find(item => String(item.id) === button.dataset.deleteHistory);
          const removingCurrent = String(activeHistoryId) === button.dataset.deleteHistory || JSON.stringify(conversation) === JSON.stringify(thread.messages);
          next.archived = (next.archived || []).filter(item => JSON.stringify(item.messages) !== JSON.stringify(thread.messages));
          if (removingCurrent) { next.current = []; next.activeHistoryId = null; }
          localStorage.setItem(storageKey(),JSON.stringify(next));
          for (const mode of ['answer','report']) {
            if (JSON.stringify(modeConversations[mode]) === JSON.stringify(thread.messages)) modeConversations[mode] = [];
          }
          if (removingCurrent) {
            conversation = []; activeHistoryId = null;
            modeConversations.answer = []; modeConversations.report = [];
            resetPromptHistory();
            section.querySelector('.assistant-answer-list').replaceChildren();
            section.classList.remove('has-messages'); reportList.hidden = false;
          }
          const hidden = panel.hidden;
          renderHistory(); panel.hidden = hidden;
          status.textContent = 'Chat deleted.';
        } catch (error) { console.error('Could not delete chat',error); status.textContent = 'Could not delete the chat. Please try again.'; }
      });
    });
  };
  const showAssistant = () => {
    if (section.hidden) {
      previousNavigation = {
        active: nav?.querySelector('a.active'),
        breadcrumb: document.querySelector('.breadcrumbs strong')?.textContent,
      };
      dashboardVisibility.clear();
      Array.from(content.children).forEach(item => {
        if (item !== section) {
          dashboardVisibility.set(item, item.hidden);
          item.hidden = true;
        }
      });
    }
    document.body.classList.add('assistant-open');
    if (sidebar) { sidebar.querySelector('.workspace-label')?.style.setProperty('display', 'none', 'important'); sidebar.querySelector('.workspace')?.style.setProperty('display', 'none', 'important'); sidebar.querySelector('.system-status')?.style.setProperty('display', 'none', 'important'); }
    assistantSidebar.hidden = false; assistantSidebar.style.removeProperty('display');
    section.hidden = false;
    navLink?.classList.add('active');
    document.querySelectorAll('.sidebar nav a').forEach(link => { if (link !== navLink) link.classList.remove('active'); });
    document.querySelector('.breadcrumbs strong')?.replaceChildren(document.createTextNode('AI Assistant'));
    section.querySelector('.assistant-dataset-name')?.replaceChildren(document.createTextNode(window.datasetName?.() || 'the selected dataset'));
    section.querySelector('.assistant-context').textContent = `Ask about ${window.datasetName?.() || 'the selected dataset'} or choose a report.`;
    renderSavedConversation();
    renderHistory();
    section.querySelector('.assistant-history-panel').hidden = true;
    section.scrollIntoView({ block: 'start' });
    section.querySelector('textarea').focus({ preventScroll: true });
  };
  floatingAssistantButton.addEventListener('click', showAssistant);
  const showDashboard = () => {
    document.body.classList.remove('assistant-open');
    if (sidebar) { sidebar.querySelector('.workspace-label')?.style.removeProperty('display'); sidebar.querySelector('.workspace')?.style.removeProperty('display'); nav?.style.removeProperty('display'); sidebar.querySelector('.system-status')?.style.removeProperty('display'); }
    assistantSidebar.hidden = true; assistantSidebar.style.setProperty('display', 'none', 'important');
    section.hidden = true;
    dashboardVisibility.forEach((hidden, item) => { item.hidden = hidden; });
    dashboardVisibility.clear();
    navLink?.classList.remove('active');
    if (previousNavigation) {
      previousNavigation.active?.classList.add('active');
      if (previousNavigation.breadcrumb != null) document.querySelector('.breadcrumbs strong')?.replaceChildren(document.createTextNode(previousNavigation.breadcrumb));
      previousNavigation = null;
    }
  };
  nav?.addEventListener('click', event => {
    const link = event.target.closest('a');
    if (!link) return;
    if (link === navLink || link.id === 'aiAssistantNav') {
      event.preventDefault();
      showAssistant();
    } else {
      showDashboard();
      const labels = { '#overview': 'Overview', '#records': 'Records', '#imports': 'Imports', '#quality': 'Data quality' };
      const label = labels[link.getAttribute('href')];
      if (label) {
        nav.querySelectorAll('a').forEach(item => item.classList.toggle('active', item === link));
        document.querySelector('.breadcrumbs strong')?.replaceChildren(document.createTextNode(label));
      }
    }
  });
  document.addEventListener('datasetchange', () => {
    conversationVersion++;
    conversation = [];
    resetPromptHistory();
    section.querySelector('.assistant-answer-list').replaceChildren();
    section.classList.remove('has-messages');
    section.querySelector('.assistant-report-list').hidden = false;
    renderReportTemplates();
    lastReport = null;
    setBusy(false);
    status.textContent = setupMessage;
    section.querySelector('.assistant-dataset-name')?.replaceChildren(document.createTextNode(window.datasetName?.() || 'the selected dataset'));
    if (!section.hidden) section.querySelector('.assistant-context').textContent = `Ask about ${window.datasetName?.() || 'the selected dataset'} or choose a report.`;
  });

  section.querySelector('.assistant-history')?.addEventListener('click', renderHistory);
  section.querySelector('.assistant-history-close').onclick = () => { section.querySelector('.assistant-history-panel').hidden = true; };
  assistantSidebar.querySelector('.assistant-sidebar-new').onclick = () => section.querySelector('.assistant-new-chat').click();
  assistantSidebar.querySelector('.assistant-sidebar-answer').onclick = () => { switchConversationMode('answer'); section.querySelector('textarea')?.focus({ preventScroll: true }); };
  assistantSidebar.querySelector('.assistant-sidebar-report').onclick = () => { switchConversationMode('report'); section.querySelector('textarea')?.focus({ preventScroll: true }); };
  assistantSidebar.querySelector('.assistant-sidebar-dashboard').onclick = showDashboard;

  const form = section.querySelector('.assistant-compose');
  form.dataset.mode = 'answer';
  const textarea = form.querySelector('textarea');
  const status = section.querySelector('.assistant-status');
  form.before(status);
  const sendButton = form.querySelector('.assistant-send');
  const setBusy = busy => {
    sendButton.disabled = busy;
    sendButton.setAttribute('aria-label', busy ? 'Generating response' : 'Send question');
  };
  const reportList = section.querySelector('.assistant-report-list');
  const promptHistory = [];
  let historyIndex = 0;
  let historyDraft = '';
  const resetPromptHistory = () => {
    promptHistory.length = 0;
    historyIndex = 0;
    historyDraft = '';
  };
  textarea.addEventListener('input', () => {
    reportList.hidden = Boolean(textarea.value.trim()) || section.classList.contains('has-messages');
  });
  let lastReport = null;
  let setupMessage = '';
  const renderReportTemplates = () => {
    const reports = reportsFor(window.dashboardStats || {});
    section.querySelector('.assistant-report-options').innerHTML = reports.map(([title, prompt], i) => `<div class="assistant-report-item"><button type="button" class="assistant-report" data-report="${i}">${reportIcon(i)}<span>${escapeText(title)}</span></button><button type="button" class="assistant-report-edit" data-edit-report="${i}">Edit prompt</button><div class="assistant-prompt-editor" data-editor-report="${i}" hidden><textarea>${escapeText(prompt)}</textarea><div><button type="button" class="assistant-prompt-save" data-save-report="${i}">Save</button><button type="button" class="assistant-prompt-cancel" data-cancel-report="${i}">Cancel</button></div></div></div>`).join('');
    section.querySelectorAll('[data-edit-report]').forEach(button => {
      button.setAttribute('aria-label', `Edit prompt: ${reports[Number(button.dataset.editReport)][0]}`);
      button.title = 'Edit prompt';
      button.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m16 3 5 5M4 20l5-1L21 7a2.1 2.1 0 0 0-5-3L4 16z"/></svg>';
    });
    const restore = document.createElement('button');
    restore.type = 'button';
    restore.className = 'assistant-report-restore';
    restore.textContent = 'Restore';
    restore.setAttribute('aria-label', 'Restore deleted report templates');
    restore.title = 'Restore all deleted report templates';
    try {
      const saved = JSON.parse(localStorage.getItem('eruditio-report-prompts-v1') || '{}');
      restore.hidden = !Object.values(saved).includes(null);
    } catch (error) {
      console.error('Could not check deleted report prompts', error);
      status.textContent = 'Could not check deleted report prompts. Browser storage may be unavailable.';
    }
    restore.addEventListener('click', () => {
      try {
        restoreReportPrompts();
        renderReportTemplates();
        status.textContent = 'Deleted report templates restored with their default prompts.';
      } catch (error) {
        console.error('Could not restore report prompt',error);
        status.textContent = 'Could not restore the report prompt. Browser storage may be unavailable.';
      }
    });
    section.querySelector('.assistant-report-options').append(restore);
  };
  renderReportTemplates();
  document.addEventListener('datasetstatsready', renderReportTemplates);
  fetch('/api/ai/status').then(response => response.ok ? response.json() : null).then(info => {
    if (info && !info.configured) status.textContent = setupMessage = 'Setup required: configure OPENAI_API_KEY on the backend to enable answers and reports.';
  }).catch(() => { status.textContent = setupMessage = 'Could not check OpenAI configuration. The backend may be offline.'; });

  const addMessage = (role, text, model, summary = null) => {
    const historicalMilestone = role === 'assistant' && (/<title[^>]*>\s*Eruditio\s+Milestone(?:\s+\d+)?\s+Report/i.test(text) || /^Editable Eruditio Milestone Report generated for /i.test(text));
    const report = role === 'assistant' ? (lastReport || (historicalMilestone ? {
      title:'Eruditio Milestone Report',datasetName:window.datasetName?.() || 'Selected dataset',stats:{},
      milestoneUrl:window.datasetUrl('/api/reports/eruditio-milestone.html',window.selectedDataset())
    } : null)) : null;
    if (historicalMilestone) text = 'Open the editable milestone report below. Click report text or table cells to edit, and use the report controls to download HTML or print to PDF.';
    const article = document.createElement('article');
    article.className = `assistant-message ${role}`;
    const title = document.createElement('strong');
    title.textContent = role === 'user' ? 'You' : `AI Assistant${model ? ` · ${model}` : ''}`;
    const body = document.createElement('div');
    body.className = 'assistant-message-body';
    body.innerHTML = renderMarkdown(text, role === 'assistant');
    if (report?.title === 'Assessment outcomes report') {
      const gain = report.stats?.cognitive_gain || {};
      const tables = [...body.querySelectorAll('table')];
      const assessmentTable = tables.find(table => /pre.assessment/i.test(table.textContent) && /post.assessment/i.test(table.textContent));
      if (assessmentTable) {
        [...assessmentTable.querySelectorAll('tbody tr')].filter(row => /cognitive gain/i.test(row.cells[0]?.textContent || '')).forEach(row => row.remove());
        const row = (assessmentTable.tBodies[0] || assessmentTable.createTBody()).insertRow();
        const values = ['Cognitive gain (paired scores)', Number(gain.paired_records || 0).toLocaleString(), gain.gain_percentage_points == null ? 'Unavailable' : `${Number(gain.gain_percentage_points).toFixed(2)} pp`];
        values.forEach((value, index) => {
          const cell = row.insertCell();
          cell.textContent = value;
          cell.style.textAlign = index ? 'right' : 'left';
          if (index) cell.style.fontVariantNumeric = 'tabular-nums';
        });
      }
    }
    const table = summary || (report && ['Programme data analysis report', 'Executive summary'].includes(report.title) ? report : null);
    const visuals = `${table ? summaryTable(table.stats, table.datasetName) : ''}${report ? reportCharts(report.title, report.stats) : summary ? reportCharts('Data summary', summary.stats) : ''}`;
    if (visuals) body.insertAdjacentHTML('beforeend', visuals);
    article.append(title, body);
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'assistant-delete';
    remove.setAttribute('aria-label', role === 'user' ? 'Delete prompt' : 'Delete response');
    remove.title = role === 'user' ? 'Delete prompt' : 'Delete response';
    remove.innerHTML = deleteIcon();
    remove.onclick = () => {
      if (sendButton.disabled) { status.textContent = 'Wait for the response to finish before deleting a message.'; return; }
      const index = [...article.parentElement.children].indexOf(article);
      const next = conversation.filter((item,i) => i !== index);
      try {
        const saved = readSaved();
        saved.current = next;
        if (activeHistoryId != null) {
          const thread = (saved.archived || []).find(item => String(item.id) === String(activeHistoryId));
          if (thread) { thread.messages = next; thread.title = next.find(item => item.role === 'user')?.content || 'Conversation'; }
        }
        localStorage.setItem(storageKey(),JSON.stringify(saved));
        conversation = next;
        modeConversations[form.dataset.mode === 'report' ? 'report' : 'answer'] = next.slice();
        resetPromptHistory();
        article.remove();
        section.classList.toggle('has-messages',next.length > 0);
        reportList.hidden = next.length > 0;
        const panel = section.querySelector('.assistant-history-panel'), hidden = panel.hidden;
        renderHistory(); panel.hidden = hidden;
        status.textContent = 'Message deleted.';
      } catch (error) { console.error('Could not delete message',error); status.textContent = 'Could not delete the message. Please try again.'; }
    };
    if (role !== 'user') article.append(remove);
    if (report?.milestoneUrl) {
      const preview = document.createElement('iframe');
      preview.className = 'assistant-milestone-preview';
      preview.title = 'Editable Eruditio Milestone Report';
      preview.src = report.milestoneUrl;
      body.append(preview);
    }
    if (report) {
      article.classList.add('generated-report');
      const meta = document.createElement('div');
      meta.className = 'assistant-report-meta';
      meta.innerHTML = `<span>GENERATED REPORT</span><small>${escapeText(report.datasetName)} · ${new Intl.DateTimeFormat('en-ZA', { day: '2-digit', month: 'long', year: 'numeric' }).format(new Date())}</small>`;
      article.insertBefore(meta, body);
    }
    if (role === 'assistant') {
      const messageActions = document.createElement('div');
      messageActions.className = 'assistant-message-actions';
      const copy = document.createElement('button');
      copy.type = 'button'; copy.className = 'assistant-copy'; copy.textContent = 'Copy';
      copy.setAttribute('aria-label','Copy response');
      copy.dataset.noTooltip = 'true'; copy.removeAttribute('title'); copy.removeAttribute('data-tooltip');
      copy.onclick = async () => { try { const tableText = body.querySelector('.report-summary')?.innerText; await navigator.clipboard.writeText(tableText ? `${text}\n\n${tableText}` : text); copy.textContent = 'Copied'; setTimeout(() => { copy.textContent = 'Copy'; }, 1400); } catch { status.textContent = 'Clipboard access is unavailable in this browser.'; } };
      messageActions.append(remove,copy);
      article.append(messageActions);
    }
    if (report) {
      const actions = document.createElement('div');
      actions.className = 'assistant-report-actions';
      const download = document.createElement('button');
      download.type = 'button'; download.textContent = 'Download report';
      download.onclick = () => {
        if (report.milestoneUrl) {
          body.querySelector('.assistant-milestone-preview')?.contentWindow.postMessage({type:'milestone-download'},'*');
        } else downloadReport(report.title, text);
      };
      const visualDownload = document.createElement('button');
      visualDownload.type = 'button'; visualDownload.textContent = 'Download visual report';
      visualDownload.onclick = () => downloadVisualReport(report.title, text, visuals, report.datasetName);
      const print = document.createElement('button');
      print.type = 'button'; print.textContent = 'Print report';
      print.onclick = () => report.milestoneUrl ? body.querySelector('.assistant-milestone-preview')?.contentWindow.postMessage({type:'milestone-print'},'*') : printReport(report.title, text, visuals, report.datasetName);
      if (report.milestoneUrl) { download.textContent='Download HTML';print.textContent='Print / Save PDF';actions.append(download,print);article.append(actions); }
      else { actions.append(download, visualDownload, print);article.append(actions); }
      lastReport = null;
    }
    section.querySelector('.assistant-answer-list').append(article);
    article.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  };
  const ask = async (prompt, reportTitle = null) => {
    if (!prompt.trim() || sendButton.disabled) return;
    const model = form.querySelector('.assistant-model-select').value;
    const reportMode = form.dataset.mode === 'report';
    const wantsSummary = !reportTitle && isDatasetSummary(prompt);
    const milestonePattern = /\b(?:eruditio\s+)?milestone(?:\s+\d+)?(?:\s+report)?\b/i;
    const milestoneFollowup = conversation.slice(-6).some(item=>milestonePattern.test(item.content)) && /\b(?:editable|html|pixel|template|generate|report)\b/i.test(prompt);
    const wantsMilestone = milestonePattern.test(reportTitle || prompt) || milestoneFollowup;
    const datasetId = window.selectedDataset();
    const datasetName = window.datasetName?.() || 'Selected dataset';
    const version = conversationVersion;
    const requestHistory = conversation.slice(-20);
    addMessage('user', reportTitle || prompt);
    conversation.push({role:'user',content:prompt});
    saveConversation();
    section.classList.add('has-messages');
    reportList.hidden = true;
    const startedAt = Date.now();
    const loading=document.createElement('div');loading.className='assistant-loading';
    const loadingLabel=document.createElement('div');loadingLabel.className='assistant-loading-label';
    const loadingText=document.createElement('span');loadingText.textContent='Analysing selected dataset';
    const loadingPercent=document.createElement('span');
    const loadingBar=document.createElement('progress');loadingBar.max=100;loadingBar.setAttribute('aria-label','Estimated dataset analysis progress');
    loadingLabel.append(loadingText,loadingPercent);loading.append(loadingLabel,loadingBar);status.replaceChildren(loading);
    const updateProgress = () => {
      const percent = Math.min(95,Math.floor(5+90*(1-Math.exp(-(Date.now()-startedAt)/25000))));
      loadingPercent.textContent=`${percent}% (estimated)`;loadingBar.value=percent;
    };
    updateProgress();
    const progressTimer = setInterval(updateProgress,500);
    setBusy(true);
    try {
      const generateMilestone = async () => {
        const response = await fetch(window.datasetUrl('/api/reports/eruditio-milestone.html',datasetId), { cache: 'no-store' });
        if (!response.ok) { let detail;try{detail=await response.json();}catch{}throw new Error(detail?.detail || 'Could not generate the editable milestone report.'); }
        const blob = await response.blob();
        if (version !== conversationVersion || datasetId !== window.selectedDataset()) return;
        const milestoneUrl = URL.createObjectURL(blob);
        const answer = `Editable Eruditio Milestone Report generated for ${datasetName}. Click text and table cells to edit, use Edit chart to update chart values, and add verified photographs in the gallery. Download the edited HTML or print it to PDF using the report controls. Targets and other supporting evidence not supplied by the dataset are marked unavailable.`;
        conversation.push({role:'assistant',content:answer});saveConversation();
        lastReport = {title:'Eruditio Milestone Report',datasetName,stats:{},milestoneUrl};
        addMessage('assistant',answer);
        clearInterval(progressTimer);status.textContent='100% · Complete.';
        setTimeout(()=>{if(status.textContent==='100% · Complete.')status.textContent='';},2000);
      };
      if (wantsMilestone) { await generateMilestone(); return; }
      const reportStats = reportTitle || reportMode || wantsSummary ? await window.datasetRequest('/api/stats', undefined, datasetId) : null;
      if (version !== conversationVersion || datasetId !== window.selectedDataset()) return;
      const result = await window.datasetRequest('/api/ai/assistant', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: prompt, model, history: requestHistory, report: Boolean(reportTitle) || reportMode })
      }, datasetId);
      if (version !== conversationVersion || datasetId !== window.selectedDataset()) return;
      if (/<title[^>]*>\s*Eruditio\s+Milestone(?:\s+\d+)?\s+Report/i.test(result.answer)) { await generateMilestone(); return; }
      conversation.push({ role: 'assistant', content: result.answer });
      saveConversation();
      lastReport = reportTitle || reportMode ? { title: reportTitle || 'Generated report', stats: reportStats, datasetName } : null;
      addMessage('assistant', result.answer, result.model, wantsSummary ? { stats: reportStats, datasetName } : null);
      clearInterval(progressTimer);
      status.textContent = '100% · Complete. Answer based on the selected dataset.';
      setTimeout(() => {
        if (status.textContent === '100% · Complete. Answer based on the selected dataset.') status.textContent = '';
      }, 2000);
    } catch (error) {
      clearInterval(progressTimer);
      if (version !== conversationVersion || datasetId !== window.selectedDataset()) return;
      conversation.push({role:'assistant',content:error.message || 'Could not get a response. Please try again.'});
      saveConversation();
      addMessage('assistant', error.message || 'Could not get a response. Please try again.');
      status.textContent = 'The request could not be completed.';
    } finally {
      clearInterval(progressTimer);
      if (version === conversationVersion) {
        setBusy(false);
        textarea.focus();
      }
    }
  };
  form.addEventListener('submit', event => {
    event.preventDefault();
    const question = textarea.value.trim();
    if (!question || sendButton.disabled) return;
    promptHistory.push(question);
    if (promptHistory.length > 10) promptHistory.shift();
    historyIndex = promptHistory.length;
    historyDraft = '';
    textarea.value = '';
    ask(question);
  });
  textarea.addEventListener('keydown', event => {
    if (event.isComposing || event.keyCode === 229) return;
    if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); form.requestSubmit(); return; }
    if ((event.key !== 'ArrowUp' && event.key !== 'ArrowDown') || event.shiftKey || event.ctrlKey || event.altKey || event.metaKey || !promptHistory.length || textarea.selectionStart !== textarea.selectionEnd) return;
    const caret = textarea.selectionStart;
    if (event.key === 'ArrowUp' && textarea.value.slice(0, caret).includes('\n')) return;
    if (event.key === 'ArrowDown' && textarea.value.slice(caret).includes('\n')) return;
    if (event.key === 'ArrowUp') {
      if (historyIndex === promptHistory.length) historyDraft = textarea.value;
      historyIndex = Math.max(0, historyIndex - 1);
    } else {
      if (historyIndex === promptHistory.length) return;
      historyIndex = Math.min(promptHistory.length, historyIndex + 1);
    }
    event.preventDefault();
    textarea.value = historyIndex === promptHistory.length ? historyDraft : promptHistory[historyIndex];
    textarea.setSelectionRange(textarea.value.length, textarea.value.length);
    textarea.dispatchEvent(new Event('input', { bubbles: true }));
  });
  section.querySelector('.assistant-report-list').addEventListener('click', event => {
    const remove = event.target.closest('[data-delete-report]');
    if (remove) {
      const report = reportsFor(window.dashboardStats || {})[Number(remove.dataset.deleteReport)];
      if (!report) return;
      try { saveReportPrompt(report[0],null); renderReportTemplates(); status.textContent = 'Report prompt deleted.'; }
      catch (error) { status.textContent = error.message; }
      return;
    }
    const edit = event.target.closest('[data-edit-report]');
    if (edit) {
      const editor = section.querySelector(`[data-editor-report="${edit.dataset.editReport}"]`);
      if (editor) { editor.hidden = false; editor.querySelector('textarea').focus(); }
      return;
    }
    const cancel = event.target.closest('[data-cancel-report]');
    if (cancel) { const editor = section.querySelector(`[data-editor-report="${cancel.dataset.cancelReport}"]`); if (editor) editor.hidden = true; return; }
    const save = event.target.closest('[data-save-report]');
    if (save) {
      const index = Number(save.dataset.saveReport);
      const editor = section.querySelector(`[data-editor-report="${index}"]`);
      const report = reportsFor(window.dashboardStats || {})[index];
      const prompt = editor?.querySelector('textarea')?.value.trim();
      if (editor && report && prompt) {
        try { saveReportPrompt(report[0], prompt); editor.hidden = true; status.textContent = 'Prompt saved.'; }
        catch (error) { status.textContent = error.message; }
      }
      return;
    }
    const button = event.target.closest('.assistant-report');
    if (!button) return;
    const [title, prompt] = reportsFor(window.dashboardStats || {})[Number(button.dataset.report)];
    if (!title || !prompt) return;
    ask(prompt, title);
  });
  section.querySelector('.assistant-new-chat').addEventListener('click', () => {
    archiveConversation();
    activeHistoryId = null;
    conversationVersion++;
    conversation = [];
    modeConversations.answer = []; modeConversations.report = [];
    resetPromptHistory();
    lastReport = null;
    section.querySelector('.assistant-answer-list').replaceChildren();
    section.classList.remove('has-messages');
    section.querySelector('.assistant-report-list').hidden = false;
    renderHistory();
    status.textContent = setupMessage;
    setBusy(false);
    saveConversation();
    textarea.value = '';
    textarea.focus();
  });

  function downloadReport(title, text) {
    const dateLabel = new Intl.DateTimeFormat('en-ZA', { day: '2-digit', month: 'long', year: 'numeric' }).format(new Date());
    const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeText(title)}</title><style>body{max-width:900px;margin:40px auto;padding:0 28px;font:15px/1.65 Inter,Arial,sans-serif;color:#101828}header{padding-bottom:14px;border-bottom:1px solid #d0d5dd;color:#667085;font-size:12px}main{padding-top:4px}h1{margin:24px 0 20px;font-size:30px;line-height:1.2;letter-spacing:-.02em}h2{margin:28px 0 10px;padding-bottom:7px;border-bottom:1px solid #eaecf0;font-size:20px;line-height:1.3}h3{margin:20px 0 8px;font-size:16px;line-height:1.35}p{margin:0 0 12px}ul,ol{margin:8px 0 18px;padding-left:24px}li{margin:5px 0}strong{font-weight:700}code{padding:2px 5px;background:#f2f4f7;border-radius:4px}.assistant-table-wrap{max-width:100%;overflow-x:auto;margin:16px 0;border:1px solid #d0d5dd}.assistant-table{width:100%;border-collapse:collapse;text-align:left}.assistant-table th,.assistant-table td{padding:10px 12px;border-bottom:1px solid #eaecf0;vertical-align:top;overflow-wrap:anywhere}.assistant-table thead th{background:#f2f4f7;font-weight:600}.assistant-table tbody tr:last-child td{border-bottom:0}.assistant-table .align-right{text-align:right}.assistant-table .align-center{text-align:center}.assistant-code-block{white-space:pre-wrap;overflow-wrap:anywhere;padding:12px;background:#f2f4f7}@media print{body{margin:0 auto}h1,h2,h3{break-after:avoid}li,p{orphans:3;widows:3}}</style></head><body><header>${escapeText(title)} · ${dateLabel}</header><main>${renderMarkdown(text)}</main></body></html>`;
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.html`;
    link.click();
    URL.revokeObjectURL(link.href);
  }
  const chartStyles = '.report-visualizations{margin:28px 0 8px}.report-visualizations>h2{margin:0 0 14px;padding:0;border:0;font-size:19px;color:#000}.report-chart-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px}.report-chart{min-width:0;margin:0;padding:16px;border:1px solid #eaecf0;border-radius:12px;background:#fff;break-inside:avoid}.report-chart figcaption{margin-bottom:14px;color:#000;font-size:14px;font-weight:600}.report-column-svg{display:block;width:100%;height:auto;font-family:Inter,Arial,sans-serif}.report-column-grid{stroke:#dce5ed;stroke-width:1}.report-column-axis{stroke:#88929b;stroke-width:1;fill:none}.report-column-axis-label{font-size:12px;fill:#000}.report-column-total{font-size:13px;font-weight:600;fill:#000}.report-column-share{font-size:11px;fill:#000}.report-chart-note{margin:12px 0 0;color:#000;font-size:11px;line-height:1.5}@media(max-width:700px){.report-chart-grid{grid-template-columns:1fr}}@media print{.report-chart{-webkit-print-color-adjust:exact;print-color-adjust:exact}.report-chart-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}';
  const pieStyles = `
    .assistant-pie{margin:18px 0;padding:20px;border:1px solid #eaecf0;border-radius:10px;background:#fff;break-inside:avoid}
    .assistant-pie figcaption{font-size:15px;font-weight:600;color:#101828;margin-bottom:16px}
    .assistant-pie-content{display:flex;align-items:center;gap:24px;flex-wrap:wrap}
    .assistant-pie svg{width:180px;height:180px;flex:0 0 180px}
    .assistant-pie .assistant-pie-legend{list-style:none;padding:0;margin:0;display:grid;gap:8px;min-width:0;flex:1 1 180px}
    .assistant-pie .assistant-pie-legend li{display:flex;align-items:center;gap:8px;margin:0;font-size:13px;color:#344054}
    .assistant-pie-swatch{width:10px;height:10px;border-radius:2px;flex:0 0 10px}
    .assistant-pie-legend b{margin-left:auto;white-space:nowrap;color:#101828}
    .assistant-bar-chart{margin:18px 0;padding:20px;border:1px solid #eaecf0;border-radius:10px;background:#fff;break-inside:avoid}
    .assistant-bar-chart figcaption{font-size:15px;font-weight:600;color:#101828;margin-bottom:16px}
    .assistant-bar-axis{font-size:12px;color:#667085;margin-bottom:10px}
    .assistant-bar-row{display:grid;grid-template-columns:minmax(0,1fr) minmax(100px,2fr) auto;align-items:center;gap:12px;margin:12px 0}
    .assistant-bar-label{font-size:13px;color:#344054;overflow-wrap:anywhere}
    .assistant-bar-track{height:12px;background:#f2f4f7;border-radius:6px;overflow:hidden}
    .assistant-bar-track i{display:block;height:100%;border-radius:6px}
    .assistant-bar-row b{font-size:13px;color:#101828;white-space:nowrap}
    .assistant-bar-scale{font-size:12px;color:#667085}
    .assistant-answer-list{grid-template-columns:minmax(0,1fr)}
    .assistant-answer-list .assistant-message{min-width:0}
    .assistant-plot{margin:18px 0;padding:20px;border:1px solid #eaecf0;border-radius:10px;background:#fff;break-inside:avoid}
    .assistant-plot figcaption{font-size:15px;font-weight:600;color:#101828;margin-bottom:12px}
    .assistant-plot svg{display:block;width:100%;height:auto;overflow:visible}
    .assistant-plot svg text{font:11px Inter,Arial,sans-serif;fill:#475467}
    .assistant-plot-legend{display:flex;flex-wrap:wrap;gap:12px;margin:12px 0;color:#344054;font-size:12px}
    .assistant-plot-legend span{display:inline-flex;align-items:center;gap:6px}
    .assistant-plot-data{margin-top:12px;font-size:12px;color:#344054;overflow-x:auto}
    .assistant-plot-data table{border-collapse:collapse;width:100%;margin-top:8px}
    .assistant-plot-data th,.assistant-plot-data td{padding:6px 8px;border-bottom:1px solid #eaecf0;text-align:left;overflow-wrap:anywhere}
    .assistant-table-wrap{max-width:100%;overflow-x:auto;margin:16px 0;border:1px solid #d0d5dd}
    .assistant-table{width:100%;border-collapse:collapse;text-align:left}
    .assistant-table th,.assistant-table td{padding:10px 12px;border-bottom:1px solid #eaecf0;vertical-align:top;overflow-wrap:anywhere;letter-spacing:normal;text-transform:none;font:inherit}
    .assistant-table thead th{background:#f2f4f7;font-weight:600}
    .assistant-table tbody tr:last-child td{border-bottom:0}
    .assistant-table .align-right{text-align:right}
    .assistant-table .align-center{text-align:center}
    .assistant-code-block{white-space:pre-wrap;overflow-wrap:anywhere;padding:12px;background:#f2f4f7}
    .assistant-chart-warning{color:#9a3412;font-size:13px}
    @media(max-width:480px){.assistant-bar-row{grid-template-columns:minmax(0,1fr) minmax(70px,1fr) auto;gap:8px}}
    @media print{.assistant-pie,.assistant-bar-chart,.assistant-plot{-webkit-print-color-adjust:exact;print-color-adjust:exact}}
  `;
  const summaryStyles = `
    ${pieStyles}
    .report-summary{margin:28px 0}
    .report-summary h2{color:#101828;font-size:19px;margin:0 0 10px}
    .report-summary p{color:#667085;font-size:13px;line-height:1.5}
    .report-summary-table-wrap{overflow-x:auto;border:1px solid #d0d5dd;border-radius:0}
    .report-summary-table{width:100%;border-collapse:collapse;table-layout:fixed;text-align:left}
    .report-summary-table th,.report-summary-table td{padding:12px 16px;border-bottom:1px solid #eaecf0;vertical-align:top;text-align:left;overflow-wrap:anywhere;letter-spacing:normal;text-transform:none;font-family:inherit;font-size:14px;line-height:20px}
    .report-summary-table thead th{background:#f2f4f7;color:#344054;font-weight:600}
    .report-summary-table tbody th{color:#344054;background:#fff;font-weight:400}
    .report-summary-table tbody td{color:#101828;background:#fff;font-weight:500}
    .report-summary-table tbody tr:last-child th,.report-summary-table tbody tr:last-child td{border-bottom:0}
    .report-summary .report-summary-note{margin:10px 0 0;color:#667085;font-size:12px}
  `;
  function downloadVisualReport(title, text, visuals, datasetName) {
    const dateLabel = new Intl.DateTimeFormat('en-ZA', { day: '2-digit', month: 'long', year: 'numeric' }).format(new Date());
    const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeText(title)}</title><style>body{max-width:980px;margin:40px auto;padding:0 28px;font:15px/1.65 Inter,Arial,sans-serif;color:#101828}.print-meta{padding-bottom:14px;border-bottom:1px solid #d0d5dd;color:#667085;font-size:12px}h1{margin:24px 0 20px;font-size:30px;line-height:1.2}h2{margin:28px 0 10px;padding-bottom:7px;border-bottom:1px solid #eaecf0;font-size:20px}h3{margin:20px 0 8px;font-size:16px}p{margin:0 0 12px}ul,ol{margin:8px 0 18px;padding-left:24px}li{margin:5px 0}${chartStyles}${summaryStyles}</style></head><body><div class="print-meta">${escapeText(datasetName)} · ${dateLabel}</div><main>${renderMarkdown(text)}${visuals}</main></body></html>`;
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([html], { type: 'text/html;charset=utf-8' }));
    link.download = `${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-visual-report.html`;
    link.click();
    URL.revokeObjectURL(link.href);
  }
  function printReport(title, text, visuals, datasetName) {
    const reportWindow = window.open('', '_blank');
    if (!reportWindow) { status.textContent = 'Allow pop-ups to print this report.'; return; }
    const heading = document.createElement('div'); heading.className = 'print-meta'; heading.textContent = `${datasetName} · ${new Intl.DateTimeFormat('en-ZA', { day: '2-digit', month: 'long', year: 'numeric' }).format(new Date())}`;
    const body = document.createElement('main'); body.innerHTML = `${renderMarkdown(text)}${visuals}`;
    reportWindow.document.title = title;
    reportWindow.document.body.append(heading, body);
    const style = reportWindow.document.createElement('style');
    style.textContent = `body{max-width:980px;margin:40px auto;padding:0 28px;font:15px/1.65 Inter,sans-serif;color:#101828}.print-meta{padding-bottom:14px;border-bottom:1px solid #d0d5dd;color:#667085;font-size:12px}h1{margin:24px 0 20px;font-size:30px;line-height:1.2;letter-spacing:-.02em}h2{margin:28px 0 10px;padding-bottom:7px;border-bottom:1px solid #eaecf0;font-size:20px;line-height:1.3}h3{margin:20px 0 8px;font-size:16px;line-height:1.35}p{margin:0 0 12px}ul,ol{margin:8px 0 18px;padding-left:24px}li{margin:5px 0}code{padding:2px 5px;background:#f2f4f7;border-radius:4px}${chartStyles}${summaryStyles}@media print{body{margin:0 auto}.print-meta{margin-top:0}h1,h2,h3{break-after:avoid}li,p{orphans:3;widows:3}}`;
    reportWindow.document.head.append(style);
    reportWindow.focus();
    setTimeout(() => reportWindow.print(), 250);
  }

  function botIcon() { return '<svg class="assistant-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="7" width="16" height="13" rx="3"/><path d="M12 3v4m-4 5h.01M16 12h.01M9 16h6M2 12v4m20-4v4"/></svg>'; }
  function trashIcon() { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16M10 11v6m4-6v6M6 7l1 14h10l1-14M9 7V4h6v3"/></svg>'; }
  function reportIcon(i) {
    const icons = [
      '<path d="M4 19V5m0 14h16M8 16v-5m4 5V7m4 9v-8"/>',
      '<path d="m4 17 5-5 4 3 7-8m-5 0h5v5"/>',
      '<rect x="4" y="5" width="16" height="16" rx="2"/><path d="M8 3v4m8-4v4M4 10h16m-11 5 2 2 4-4"/>',
      '<path d="M12 3 20 6v5c0 5-3.5 8.5-8 10-4.5-1.5-8-5-8-10V6l8-3Z"/>',
      '<circle cx="12" cy="8" r="4"/><path d="m9 12-1 9 4-2 4 2-1-9"/>',
      '<path d="M8 4h12v17H5V7zM8 4V2m8 2V2M8 11h8M8 15h8"/>',
      '<rect x="3" y="7" width="18" height="14" rx="2"/><path d="M8 7V4h8v3m-13 5h18m-10-2v4"/>',
      '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>'
    ];
    return `<svg class="assistant-report-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[i]}</svg>`;
  }
  function escapeText(value) { return String(value).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]); }
  function renderPieChart(source) {
    const lines = source.split(/\r?\n/).map(line => line.trim()).filter(line => line && !line.startsWith('%%'));
    const header = (lines.shift() || '').match(/^pie(?:\s+showData)?(?:\s+title\s+(.+))?$/i);
    if (!header) return null;
    let title = (header[1] || 'Pie chart').replace(/^"(.*)"$/, '$1');
    const items = [];
    for (const line of lines) {
      const titleMatch = line.match(/^title\s+(.+)$/i);
      if (titleMatch && !items.length) { title = titleMatch[1].replace(/^"(.*)"$/, '$1'); continue; }
      const item = line.match(/^"([^"]+)"\s*:\s*(\d+(?:\.\d+)?)\s*$/);
      if (!item) return null;
      const value = Number(item[2]);
      if (!Number.isFinite(value)) return null;
      items.push({ label: item[1], value });
    }
    const total = items.reduce((sum, item) => sum + item.value, 0);
    if (!items.length || !Number.isFinite(total) || total <= 0) return null;
    let angle = -Math.PI / 2;
    const slices = items.map((item, index) => {
      if (!item.value) return '';
      const portion = item.value / total;
      const color = chartColors[index % chartColors.length];
      if (portion === 1) return `<circle cx="100" cy="100" r="95" fill="${color}"/>`;
      const end = angle + portion * 2 * Math.PI;
      const x1 = 100 + 95 * Math.cos(angle), y1 = 100 + 95 * Math.sin(angle);
      const x2 = 100 + 95 * Math.cos(end), y2 = 100 + 95 * Math.sin(end);
      angle = end;
      return `<path d="M100 100 L${x1} ${y1} A95 95 0 ${portion > .5 ? 1 : 0} 1 ${x2} ${y2} Z" fill="${color}"/>`;
    }).join('');
    const legend = items.map((item, index) => `<li><span class="assistant-pie-swatch" style="background:${chartColors[index % chartColors.length]}"></span><span>${escapeText(item.label)}</span><b>${escapeText(item.value.toLocaleString())} (${(item.value / total * 100).toFixed(1)}%)</b></li>`).join('');
    return `<figure class="assistant-pie"><figcaption>${escapeText(title)}</figcaption><div class="assistant-pie-content"><svg viewBox="0 0 200 200" role="img" aria-label="${escapeText(title)}">${slices}</svg><ul class="assistant-pie-legend">${legend}</ul></div></figure>`;
  }
  function renderStructuredChart(source) {
    let chart;
    try { chart = JSON.parse(source); } catch (error) {
      if (error instanceof SyntaxError) return null;
      throw error;
    }
    if (!chart || typeof chart !== 'object' || Array.isArray(chart)) return null;
    const type = chart.type;
    const title = chart.title;
    if (typeof title !== 'string' || !title.trim() || title.length > 200) return null;
    const text = value => typeof value === 'string' && value.length <= 200;
    const xLabel = chart.xLabel === undefined ? '' : chart.xLabel;
    const yLabel = chart.yLabel === undefined ? '' : chart.yLabel;
    if (!text(xLabel) || !text(yLabel)) return null;
    const validNumber = value => typeof value === 'number' && Number.isFinite(value) && Math.abs(value) <= 1e15;
    const labels = chart.labels;
    if (type === 'pie' || type === 'donut') {
      if (!Array.isArray(labels) || !labels.length || labels.length > 100 ||
          !labels.every(label => text(label) && label.trim()) || !Array.isArray(chart.values) ||
          chart.values.length !== labels.length || !chart.values.every(value => validNumber(value) && value >= 0)) return null;
      const sourceLines = labels.map((label, index) => `"${label.replaceAll('"', '')}" : ${chart.values[index]}`);
      if (labels.some(label => label.includes('"'))) return null;
      const pie = renderPieChart(`pie\ntitle ${title}\n${sourceLines.join('\n')}`);
      return pie && type === 'donut' ? pie.replace('</svg>', '<circle cx="100" cy="100" r="52" fill="#fff"/></svg>') : pie;
    }
    if (!['line', 'area', 'scatter', 'stacked-bar', 'histogram', 'bar'].includes(type) ||
        !Array.isArray(chart.series) || !chart.series.length || chart.series.length > 12) return null;
    const scatter = type === 'scatter';
    const series = chart.series;
    if (!series.every(item => item && typeof item === 'object' && text(item.name) && item.name.trim())) return null;
    if (scatter) {
      if (!series.every(item => Array.isArray(item.points) && item.points.length && item.points.length <= 100 &&
          item.points.every(point => point && validNumber(point.x) && validNumber(point.y)))) return null;
    } else {
      if (!Array.isArray(labels) || !labels.length || labels.length > 100 ||
          !labels.every(label => text(label) && label.trim()) ||
          !series.every(item => Array.isArray(item.values) && item.values.length === labels.length &&
            item.values.every(value => validNumber(value) && (type === 'line' || value >= 0)))) return null;
      if ((type === 'histogram' || type === 'bar') && series.length !== 1) return null;
    }
    const legend = series.map((item, index) => `<span><i class="assistant-pie-swatch" style="background:${chartColors[index % chartColors.length]}"></i>${escapeText(item.name)}</span>`).join('');
    let plot, rows;
    if (type === 'stacked-bar' || type === 'histogram' || type === 'bar') {
      const totals = labels.map((_, index) => series.reduce((sum, item) => sum + item.values[index], 0));
      const maximum = Math.max(1, ...totals);
      if (!Number.isFinite(maximum)) return null;
      plot = labels.map((label, index) => `<div class="assistant-bar-row"><span class="assistant-bar-label">${escapeText(label)}</span><span class="assistant-bar-track" style="display:flex">${series.map((item, n) => `<i style="width:${item.values[index] / maximum * 100}%;background:${chartColors[n % chartColors.length]};border-radius:0"></i>`).join('')}</span><b>${escapeText(totals[index].toLocaleString())}</b></div>`).join('');
      plot += `<div class="assistant-bar-scale">Scale: 0–${escapeText(maximum.toLocaleString())}</div>`;
    } else {
      const points = scatter ? series.flatMap(item => item.points) : [];
      const ys = scatter ? points.map(point => point.y) : series.flatMap(item => item.values);
      let ymin = Math.min(0, ...ys), ymax = Math.max(0, ...ys);
      if (ymin === ymax) ymax = ymin + 1;
      const xs = scatter ? points.map(point => point.x) : [];
      let xmin = scatter ? Math.min(...xs) : 0, xmax = scatter ? Math.max(...xs) : Math.max(1, labels.length - 1);
      if (xmin === xmax) { xmin -= 1; xmax += 1; }
      const px = value => 60 + (value - xmin) / (xmax - xmin) * 500;
      const py = value => 225 - (value - ymin) / (ymax - ymin) * 190;
      const baseline = py(0);
      const content = series.map((item, index) => {
        const color = chartColors[index % chartColors.length];
        const coordinates = scatter ? item.points.map(point => [px(point.x), py(point.y)]) : item.values.map((value, i) => [labels.length === 1 ? 310 : px(i), py(value)]);
        const dots = coordinates.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="4" fill="${color}"/>`).join('');
        if (scatter) return dots;
        const path = coordinates.map(([x, y], i) => `${i ? 'L' : 'M'}${x} ${y}`).join(' ');
        const area = type === 'area' ? `<path d="${path} L${coordinates.at(-1)[0]} ${baseline} L${coordinates[0][0]} ${baseline} Z" fill="${color}" opacity=".18"/>` : '';
        return `${area}<path d="${path}" fill="none" stroke="${color}" stroke-width="3"/>${dots}`;
      }).join('');
      const step = scatter ? 1 : Math.max(1, Math.ceil((labels.length - 1) / 5));
      const xTicks = scatter ? `<text x="60" y="245">${escapeText(xmin.toLocaleString())}</text><text x="560" y="245" text-anchor="end">${escapeText(xmax.toLocaleString())}</text>` :
        labels.map((label, index) => {
          if (index % step !== 0 && index !== labels.length - 1) return '';
          const short = label.length > 14 ? `${label.slice(0, 13)}…` : label;
          const x = labels.length === 1 ? 310 : px(index);
          const anchor = index === 0 ? 'start' : index === labels.length - 1 ? 'end' : 'middle';
          return `<text x="${x}" y="245" text-anchor="${anchor}">${escapeText(short)}</text>`;
        }).join('');
      plot = `<svg viewBox="0 0 600 260" role="img" aria-label="${escapeText(title)}"><path d="M60 35 V225 H560" fill="none" stroke="#98a2b3"/><text x="52" y="39" text-anchor="end">${escapeText(ymax.toLocaleString())}</text><text x="52" y="225" text-anchor="end">${escapeText(ymin.toLocaleString())}</text>${xTicks}${content}</svg>`;
    }
    if (scatter) {
      rows = series.flatMap(item => item.points.map(point => `<tr><td>${escapeText(item.name)}</td><td>${escapeText(point.x.toLocaleString())}</td><td>${escapeText(point.y.toLocaleString())}</td></tr>`)).join('');
    } else {
      rows = labels.map((label, index) => `<tr><td>${escapeText(label)}</td>${series.map(item => `<td>${escapeText(item.values[index].toLocaleString())}</td>`).join('')}</tr>`).join('');
    }
    const headings = scatter ? `<th>Series</th><th>${escapeText(xLabel || 'X')}</th><th>${escapeText(yLabel || 'Y')}</th>` : `<th>${escapeText(xLabel || 'Category')}</th>${series.map(item => `<th>${escapeText(item.name)}</th>`).join('')}`;
    return `<figure class="assistant-plot"><figcaption>${escapeText(title)}</figcaption>${xLabel || yLabel ? `<div class="assistant-bar-axis">${escapeText([xLabel, yLabel].filter(Boolean).join(' · '))}</div>` : ''}${plot}<div class="assistant-plot-legend">${legend}</div><details class="assistant-plot-data" open><summary>Chart data</summary><table><thead><tr>${headings}</tr></thead><tbody>${rows}</tbody></table></details></figure>`;
  }
  function renderBarChart(source) {
    const lines = source.split(/\r?\n/).map(line => line.trim()).filter(line => line && !line.startsWith('%%'));
    if (!/^xychart-beta(?:\s+(?:horizontal|vertical))?$/i.test(lines.shift() || '')) return null;
    let title = 'Bar chart', axisTitle = '', categoryTitle = '', labels, values, min = 0, max, chartKind = 'bar';
    let hasTitle = false, hasAxis = false;
    for (const line of lines) {
      const titleMatch = line.match(/^title\s+"([^"]+)"$/i);
      const labelMatch = line.match(/^x-axis(?:\s+"([^"]+)")?\s+\[(.*)\]$/i);
      const axisMatch = line.match(/^y-axis(?:\s+"([^"]+)")?(?:\s+(-?\d+(?:\.\d+)?)\s*-->\s*(-?\d+(?:\.\d+)?))?$/i);
      const valueMatch = line.match(/^(bar|line)\s+\[(.*)\]$/i);
      if (titleMatch && !hasTitle) { title = titleMatch[1]; hasTitle = true; }
      else if (labelMatch && !labels) {
        categoryTitle = labelMatch[1] || '';
        const parts = labelMatch[2].match(/(?:^|,)\s*(?:"([^"]+)"|([^,"\[\]]+))\s*(?=,|$)/g);
        if (!parts || parts.join('').replace(/\s/g, '') !== labelMatch[2].replace(/\s/g, '')) return null;
        labels = parts.map(part => part.replace(/^,\s*/, '').trim().replace(/^"([^"]+)"$/, '$1').trim());
      } else if (axisMatch && !hasAxis) {
        hasAxis = true;
        axisTitle = axisMatch[1] || '';
        if (axisMatch[2] !== undefined) { min = Number(axisMatch[2]); max = Number(axisMatch[3]); }
      } else if (valueMatch && !values) {
        const parts = valueMatch[2].split(',').map(part => part.trim());
        if (!parts.every(part => /^\d+(?:\.\d+)?$/.test(part))) return null;
        values = parts.map(Number);
        if (valueMatch[1].toLowerCase() === 'line') chartKind = 'line';
      } else return null;
    }
    if (!labels?.length || !values || labels.length !== values.length || labels.some(label => !label) ||
        values.some(value => !Number.isFinite(value)) || min !== 0) return null;
    const largest = Math.max(...values);
    if (max === undefined) max = Math.max(1, largest);
    if (!Number.isFinite(max) || max <= 0 || largest > max) return null;
    if (chartKind === 'line') return renderStructuredChart(JSON.stringify({type:'line',title,xLabel:categoryTitle,yLabel:axisTitle,labels,series:[{name:axisTitle || 'Values',values}]}));
    const rows = labels.map((label, index) => `<div class="assistant-bar-row"><span class="assistant-bar-label">${escapeText(label)}</span><span class="assistant-bar-track"><i style="width:${values[index] / max * 100}%;background:${chartColors[index % chartColors.length]}"></i></span><b>${escapeText(values[index].toLocaleString())}</b></div>`).join('');
    return `<figure class="assistant-bar-chart"><figcaption>${escapeText(title)}</figcaption>${categoryTitle || axisTitle ? `<div class="assistant-bar-axis">${escapeText([categoryTitle, axisTitle].filter(Boolean).join(' · '))}</div>` : ''}<div>${rows}</div><div class="assistant-bar-scale">Scale: 0–${escapeText(max.toLocaleString())}</div></figure>`;
  }
  function parseTableRow(line) {
    let text = line.trim();
    if (text.startsWith('|')) text = text.slice(1);
    if (text.endsWith('|') && !/(^|[^\\])(?:\\\\)*\\\|$/.test(text)) text = text.slice(0, -1);
    const cells = [];
    let cell = '', hasSeparator = false;
    for (let i = 0; i < text.length; i++) {
      if (text[i] === '\\' && text[i + 1] === '|') {
        cell += '|';
        i++;
      } else if (text[i] === '|') {
        cells.push(cell.trim());
        cell = '';
        hasSeparator = true;
      } else {
        cell += text[i];
      }
    }
    cells.push(cell.trim());
    return { cells, hasSeparator };
  }
  function renderMarkdown(value, renderCharts = true) {
    const inline = line => escapeText(line).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/`([^`]+)`/g, '<code>$1</code>');
    const blocks = [];
    let paragraph = [], list = [], listType = '';
    const flushParagraph = () => { if (paragraph.length) { blocks.push(`<p>${paragraph.map(inline).join('<br>')}</p>`); paragraph = []; } };
    const flushList = () => { if (list.length) { blocks.push(`<${listType}>${list.map(item => `<li>${inline(item)}</li>`).join('')}</${listType}>`); list = []; listType = ''; } };
    const lines = String(value).split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
      const raw = lines[i];
      const line = raw.trim();
      const fence = line.match(/^```([\w-]*)\s*$/);
      if (fence) {
        flushParagraph(); flushList();
        const code = [];
        while (++i < lines.length && !/^```\s*$/.test(lines[i].trim())) code.push(lines[i]);
        const closed = i < lines.length;
        const source = code.join('\n');
        const language = fence[1].toLowerCase();
        const chart = renderCharts && closed ? (language === 'mermaid' ? renderPieChart(source) || renderBarChart(source) : language === 'eruditio-chart' ? renderStructuredChart(source) : null) : null;
        if (chart) blocks.push(chart);
        else {
          if (renderCharts && (language === 'mermaid' || language === 'eruditio-chart')) blocks.push('<p class="assistant-chart-warning">This chart could not be displayed; its source is shown below.</p>');
          blocks.push(`<pre class="assistant-code-block"><code>${escapeText(source)}</code></pre>`);
        }
        continue;
      }
      if (!line) { flushParagraph(); flushList(); continue; }
      if (i + 1 < lines.length) {
        const header = parseTableRow(raw);
        const separator = parseTableRow(lines[i + 1]);
        if ((header.hasSeparator || line.startsWith('|')) && separator.cells.length === header.cells.length &&
            separator.cells.every(cell => /^:?-{3,}:?$/.test(cell))) {
          flushParagraph(); flushList();
          const alignments = separator.cells.map(cell => cell.startsWith(':') && cell.endsWith(':') ? 'align-center' : cell.endsWith(':') ? 'align-right' : '');
          const attributes = index => alignments[index] ? ` class="${alignments[index]}"` : '';
          const headings = header.cells.map((cell, index) => `<th scope="col"${attributes(index)}>${inline(cell)}</th>`).join('');
          const rows = [];
          i++;
          while (i + 1 < lines.length && lines[i + 1].trim()) {
            if (/^(?:```|#{1,3}\s|[-*•]\s|\d+[.)]\s)/.test(lines[i + 1].trim())) break;
            const row = parseTableRow(lines[i + 1]);
            if (!row.hasSeparator && !lines[i + 1].trim().startsWith('|')) break;
            i++;
            rows.push(`<tr>${header.cells.map((_, index) => `<td${attributes(index)}>${inline(row.cells[index] || '')}</td>`).join('')}</tr>`);
          }
          blocks.push(`<div class="assistant-table-wrap"><table class="assistant-table"><thead><tr>${headings}</tr></thead><tbody>${rows.join('')}</tbody></table></div>`);
          continue;
        }
      }
      const heading = line.match(/^(#{1,3})\s+(.+)$/);
      const bullet = line.match(/^[-*•]\s+(.+)$/);
      const ordered = line.match(/^\d+[.)]\s+(.+)$/);
      if (heading) { flushParagraph(); flushList(); const level = heading[1].length; blocks.push(`<h${level}>${inline(heading[2])}</h${level}>`); }
      else if (bullet || ordered) { flushParagraph(); const type = bullet ? 'ul' : 'ol'; if (listType && listType !== type) flushList(); listType = type; list.push((bullet || ordered)[1]); }
      else { flushList(); paragraph.push(line); }
    }
    flushParagraph(); flushList();
    return blocks.join('');
  }

  const style = document.createElement('style');
  style.textContent = `
    ${pieStyles}
    body.assistant-open{overflow:hidden}.assistant-view[hidden]{display:none!important}.content>.assistant-view{position:fixed;z-index:15;top:78px;right:0;bottom:0;left:250px;box-sizing:border-box;min-height:0;overflow-y:auto;overscroll-behavior:contain;background:#fff;border:0;padding:20px 18px 36px;margin:0}
    .assistant-brand{display:flex;align-items:center;gap:10px;color:#101828;font-size:20px;font-weight:500}.assistant-icon{width:23px;height:23px;color:#0878e8;flex:0 0 auto}.assistant-floating-button{position:fixed;right:24px;bottom:24px;z-index:14;display:inline-flex;align-items:center;justify-content:center;gap:8px;width:56px;height:56px;padding:0;border:0;border-radius:50%;background:#f5c542;color:#101828;box-shadow:0 10px 24px #10182830;cursor:pointer;transition:transform .16s ease,box-shadow .16s ease}.assistant-floating-button:hover{transform:translateY(-2px);background:#eab62f;box-shadow:0 14px 28px #1018283d}.assistant-floating-button:focus-visible{outline:3px solid #f5c542;outline-offset:3px}.assistant-floating-button .assistant-icon{width:25px;height:25px;color:currentColor}.assistant-floating-button span{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}.assistant-new-chat{display:none;margin-left:auto;padding:8px 12px;border:1px solid #dfe3e8;border-radius:8px;background:#fff;color:#344054;font:500 13px Inter,"Segoe UI",sans-serif;cursor:pointer}.assistant-new-chat:hover,.assistant-copy:hover{background:#f5f7fa}
    .assistant-main{width:min(980px,100%);margin:48px auto 0}.assistant-main h1{text-align:center;margin:0 0 12px;color:#101828;font-size:38px;line-height:1.2;font-weight:400;letter-spacing:-.035em}.assistant-context{text-align:center;color:#667085;font-size:14px;margin:0 0 20px}
    .assistant-compose{min-height:76px;display:flex;align-items:center;gap:14px;padding:10px 12px 10px 28px;border:1px solid #dfe3e8;border-radius:40px;background:#fff;box-shadow:0 1px 2px #10182808}.assistant-compose:focus-within{border-color:#aab4c0;box-shadow:0 0 0 3px #e8eef6}.assistant-compose textarea{flex:1;min-width:0;max-height:150px;resize:vertical;border:0;outline:0;padding:8px 0;background:transparent;color:#101828;font:400 17px/1.4 Inter,"Segoe UI",sans-serif}.assistant-compose textarea::placeholder{color:#667085}.assistant-model-label{display:flex;align-items:center;gap:6px;color:#667085;font-size:12px;white-space:nowrap}.assistant-model-label select{max-width:120px;border:0;background:#fff;color:#344054;font:500 12px Inter,"Segoe UI",sans-serif;outline:none}.assistant-send{width:48px;height:48px;flex:0 0 auto;border:0;border-radius:50%;background:#f5c542;color:#101828;font-size:24px;line-height:1;cursor:pointer}.assistant-send:hover{background:#eab62f}.assistant-send:disabled{opacity:.55;cursor:wait}
    .assistant-status{text-align:center;min-height:20px;margin:9px 0;color:#667085;font-size:12px}.assistant-answer-list{display:grid;gap:14px}.assistant-message{position:relative;padding:18px 20px 16px;border:1px solid #e5e7eb;border-radius:12px;background:#fff;color:#111827}.assistant-message>strong{font-size:13px}.assistant-message-body{margin-top:8px;line-height:1.7;font-size:14px;overflow-wrap:anywhere}.assistant-message-body p{margin:0 0 10px}.assistant-message-body p:last-child{margin-bottom:0}.assistant-message-body h3{margin:15px 0 7px;font-size:16px}.assistant-message-body ul,.assistant-message-body ol{margin:6px 0 10px;padding-left:24px}.assistant-message-body li{margin:3px 0}.assistant-message-body code{padding:1px 4px;border-radius:4px;background:#f2f4f7;font:12px ui-monospace,monospace}.assistant-message.user{justify-self:end;width:min(82%,700px);background:#f5f7fa;border-color:#f5f7fa;border-radius:18px;padding:13px 18px}.assistant-message.user .assistant-message-body{margin-top:5px}.assistant-copy{margin-top:12px;padding:5px 8px;border:0;border-radius:5px;background:#fff;color:#667085;font-size:11px;cursor:pointer}.assistant-report-actions{display:flex;gap:8px;margin-top:8px}.assistant-report-actions button{padding:7px 11px;background:#fff;border:1px solid #dfe3e8;border-radius:7px;color:#344054;cursor:pointer}
    .assistant-report-list{width:min(760px,100%);margin:26px auto 0;display:grid;gap:3px}.assistant-report-list[hidden]{display:none!important}.assistant-report[hidden]{display:none!important}.assistant-report{display:flex;align-items:center;gap:18px;width:100%;min-height:50px;padding:8px 14px;border:0;border-radius:8px;background:#fff;color:#111827;text-align:left;font:400 16px Inter,"Segoe UI",sans-serif;cursor:pointer}.assistant-report:hover{background:#f5f7fa}.assistant-report-icon{width:19px;height:19px;color:#344054;flex:0 0 auto}.assistant-privacy{max-width:760px;margin:34px auto 0;text-align:center;color:#667085;font-size:12px;line-height:1.6}.assistant-privacy strong{color:#344054}
    .assistant-view.has-messages .assistant-new-chat{display:inline-flex}.assistant-view.has-messages .assistant-main{display:flex;flex-direction:column;width:min(860px,100%);min-height:calc(100vh - 225px);margin:24px auto 0}.assistant-view.has-messages .assistant-main h1,.assistant-view.has-messages .assistant-context{display:none}.assistant-view.has-messages .assistant-answer-list{flex:1;align-content:start;padding:10px 0 18px}.assistant-view.has-messages .assistant-compose{position:static;order:2;flex:0 0 auto;box-shadow:none}.assistant-view.has-messages .assistant-status{order:3;margin:5px 0}.assistant-view.has-messages .assistant-privacy{order:4;margin:4px auto 0;font-size:10px}.assistant-view.has-messages .assistant-answer-list{order:1}
    .assistant-new-chat{align-items:center;gap:5px;border:0;background:transparent;color:#667085;padding:7px 10px;font-size:14px;font-weight:400}.assistant-new-chat svg{width:16px;height:16px}.assistant-new-chat:hover{background:#f5f7fa;color:#344054}
    .assistant-view.has-messages .assistant-report-list{order:2;width:100%;margin:4px auto 18px}.assistant-view.has-messages .assistant-compose{order:3}.assistant-view.has-messages .assistant-status{order:4}.assistant-view.has-messages .assistant-privacy{order:5}
    .assistant-report-list{width:min(760px,100%);margin-top:26px}.assistant-report-heading{margin:0 0 6px 14px;color:#667085;font-size:12px;font-weight:500}.assistant-message{border:0;border-radius:0;background:transparent;padding:14px 0;color:#111827}.assistant-message>strong{display:none}.assistant-message-body{margin-top:0;font-size:16px;line-height:1.65}.assistant-message.user{width:max-content;max-width:min(82%,700px);border:0;border-radius:24px;background:#0878e8;color:#fff;padding:12px 20px}.assistant-message.user .assistant-message-body{margin:0;color:#fff}.assistant-message.assistant .assistant-message-body{font-size:16px}.assistant-message-body code{background:#f2f4f7;color:#344054}.assistant-copy{margin-top:10px;padding:5px 7px;background:transparent;color:#667085}.assistant-copy:hover{background:#f5f7fa}.assistant-report-options{display:grid;gap:2px}.assistant-report{min-height:42px;padding:7px 14px}.assistant-report:hover{background:#f7f8fa}
    .assistant-message-body h1,.assistant-message-body h2,.assistant-message-body h3{color:#101828}.assistant-message-body h1{margin:20px 0 14px;font-size:26px;line-height:1.2}.assistant-message-body h2{margin:20px 0 8px;font-size:19px;line-height:1.35}.assistant-message.generated-report{box-sizing:border-box;width:100%;max-width:820px;justify-self:center;margin:8px 0 20px;padding:26px 30px;border:1px solid #e4e7ec;border-radius:14px;background:#fff;box-shadow:0 1px 3px #1018280d}.assistant-report-meta{display:flex;align-items:center;justify-content:space-between;gap:16px;margin-bottom:20px;padding-bottom:13px;border-bottom:1px solid #eaecf0}.assistant-report-meta span{color:#475467;font-size:11px;font-weight:700;letter-spacing:.1em}.assistant-report-meta small{color:#667085;font-size:12px;text-align:right}.generated-report .assistant-message-body{color:#344054;font-size:15px;line-height:1.7}.generated-report .assistant-message-body h1{margin:0 0 20px;color:#101828;font-size:28px;letter-spacing:-.025em}.generated-report .assistant-message-body h2{margin:26px 0 10px;padding-bottom:7px;border-bottom:1px solid #eaecf0;color:#101828;font-size:19px}.generated-report .assistant-message-body h3{margin:20px 0 8px;color:#101828;font-size:16px}.generated-report .assistant-message-body p{margin-bottom:12px}.generated-report .assistant-message-body ul,.generated-report .assistant-message-body ol{margin:8px 0 18px;padding-left:23px}.generated-report .assistant-message-body li{margin:5px 0}.generated-report .assistant-report-actions{margin-top:16px;padding-top:15px;border-top:1px solid #eaecf0}.generated-report .assistant-report-actions button{font:500 12px Inter,"Segoe UI",sans-serif}.generated-report .assistant-report-actions button:hover{background:#f8fafc}
    .assistant-compose{box-sizing:border-box;min-height:56px!important;height:56px;gap:12px;padding:6px 8px 6px 24px!important;border-radius:32px!important;box-shadow:none}.assistant-compose textarea{height:38px;min-height:38px;max-height:38px;resize:none;padding:8px 0!important;line-height:22px!important;overflow-y:auto}.assistant-compose textarea:focus{outline:none}.assistant-send{width:44px;height:44px;font-size:24px}.assistant-compose:focus-within{box-shadow:0 0 0 2px #e8eef6}
    .content>.assistant-view{top:0;padding:30px 30px 26px}.assistant-brand{font-size:20px;font-weight:400}.assistant-main{width:min(976px,100%);margin-top:38px}.assistant-main h1{margin-bottom:18px}.assistant-context{display:none}.assistant-add{color:#667085;font-size:23px;font-weight:300;line-height:1}.assistant-compose{height:52px!important;min-height:52px!important;padding:5px 6px 5px 22px!important;border:1px solid #dfe3e8!important;border-radius:28px!important;box-shadow:none!important}.assistant-compose:focus-within{border-color:#dfe3e8!important;box-shadow:none!important}.assistant-compose textarea{height:38px;min-height:38px;max-height:38px;padding:8px 0!important;font-size:16px}.assistant-model-label{gap:4px;font-size:14px}.assistant-model-label select{width:17px;max-width:17px;color:transparent;cursor:pointer}.assistant-model-label select option{color:#101828}.assistant-send{width:42px;height:42px;font-size:23px}.assistant-report-list{width:min(760px,100%);margin-top:28px}.assistant-report-heading{display:none}.assistant-report{min-height:48px;font-size:16px}.assistant-privacy{margin-top:26px;font-size:11px}.assistant-view.has-messages .assistant-main{width:min(976px,100%);min-height:calc(100vh - 112px);margin-top:18px}.assistant-view.has-messages .assistant-answer-list{padding:10px 0 24px}.assistant-view.has-messages .assistant-status{margin:7px 0 2px}.assistant-view.has-messages .assistant-privacy{margin-top:4px}
    .sidebar nav #aiAssistantNav{display:flex;flex-wrap:nowrap;align-items:center;gap:13px;white-space:nowrap;color:#111827!important}.sidebar nav #aiAssistantNav>span{width:auto;flex:1 1 auto;text-align:left;font-size:13px;white-space:nowrap}.sidebar nav #aiAssistantNav .assistant-icon{width:17px;height:17px;flex:0 0 17px;color:#374151}.sidebar nav #aiAssistantNav.active,.sidebar nav #aiAssistantNav:hover{background:#f3f4f6!important}
    @media(max-width:1050px){.content>.assistant-view{left:215px}}
    @media(max-width:760px){.content>.assistant-view{top:0;left:0;padding:20px 14px 24px}}
    @media(max-width:700px){.assistant-main{margin-top:44px}.assistant-main h1{font-size:29px}.assistant-compose{min-height:50px!important;height:50px;padding:5px 6px 5px 16px!important;gap:6px}.assistant-compose textarea{height:34px;min-height:34px;max-height:34px;font-size:15px;line-height:20px!important}.assistant-model-label{font-size:0}.assistant-model-label select{font-size:11px;max-width:104px}.assistant-send{width:38px;height:38px}.assistant-report{font-size:14px}.assistant-privacy{margin-top:24px}.assistant-view.has-messages .assistant-main{min-height:calc(100vh - 205px);margin-top:25px}.assistant-message.user{width:auto;max-width:90%}.assistant-view.has-messages .assistant-compose{padding-left:14px;gap:6px}.assistant-view.has-messages .assistant-model-label select{max-width:82px}.assistant-message.generated-report{padding:20px 17px}.assistant-report-meta{align-items:flex-start;flex-direction:column;gap:3px}.assistant-report-meta small{text-align:left}.generated-report .assistant-message-body h1{font-size:24px}.assistant-floating-button{right:16px;bottom:16px;width:52px;height:52px}}
  `;
  style.textContent += chartStyles;
  style.textContent += summaryStyles;
  style.textContent += `
    .assistant-history-row{display:flex;align-items:center;min-width:0;gap:4px}
    .assistant-history-row>[data-history-id]{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    body .assistant-delete,body .assistant-sidebar .assistant-delete{display:inline-flex;align-items:center;justify-content:center;flex:0 0 28px;width:28px;height:28px;padding:5px;border:0;border-radius:5px;background:transparent;color:#667085;cursor:pointer}
    body .assistant-delete svg{width:16px;height:16px}
    body .assistant-delete:hover{background:#fef3f2;color:#b42318}
    body .assistant-message.user>.assistant-delete{color:inherit}
    body .assistant-view .assistant-report-item{grid-template-columns:minmax(0,1fr) auto 28px}
  `;
  style.textContent += '.assistant-view.report-mode:not(.has-messages) .assistant-report-list:not([hidden]){display:grid!important}.assistant-view.has-messages .assistant-report-list,.assistant-view .assistant-report-list[hidden]{display:none!important}';
  style.textContent += '.assistant-compose{position:static;box-shadow:none}.assistant-compose:focus-within{box-shadow:none}.assistant-view.has-messages .assistant-compose{margin-top:12px}';
  style.textContent += '.assistant-compose textarea::placeholder{color:#98a2b3!important;font-size:14px;font-weight:300}';
  style.textContent += '.assistant-compose{border-color:#101828!important}.assistant-add{color:#101828!important;font-size:20px!important}.assistant-mode-trigger{color:#101828!important;font-size:14px!important}.assistant-mode-trigger span{border-color:#101828!important}';
  style.textContent += '.assistant-report-item{display:grid;grid-template-columns:1fr auto;align-items:center;gap:8px}.assistant-report-edit{border:0;background:transparent;color:#98a2b3;font:400 11px Inter,"Segoe UI",sans-serif;cursor:pointer;padding:5px 6px;opacity:.65}.assistant-report-edit:hover{color:#667085;opacity:1}.assistant-prompt-editor{grid-column:1/-1;padding:8px 14px 12px;background:#f8fafc;border-radius:8px}.assistant-prompt-editor textarea{display:block;width:100%;min-height:92px;box-sizing:border-box;resize:vertical;border:1px solid #d0d5dd;border-radius:7px;padding:9px;color:#101828;background:#fff;font:400 13px/1.45 Inter,"Segoe UI",sans-serif;outline:none;box-shadow:none}.assistant-prompt-editor textarea:focus{outline:none;box-shadow:none;border-color:#d0d5dd}.assistant-prompt-editor>div{display:flex;gap:8px;margin-top:8px}.assistant-prompt-save,.assistant-prompt-cancel{border:1px solid #d0d5dd;border-radius:7px;background:#fff;color:#344054;padding:7px 11px;font:500 12px Inter,"Segoe UI",sans-serif;cursor:pointer}.assistant-prompt-save{border-color:#16865b;background:#16865b;color:#fff}.assistant-prompt-save:hover{background:#0f6b48}.assistant-prompt-cancel:hover{background:#f2f4f7}';
  style.textContent += '.assistant-compose{border-color:#101828!important}.assistant-add{color:#101828!important}.assistant-send{border:0!important}';
  document.head.append(style);
})();
