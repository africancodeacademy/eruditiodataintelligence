(() => {
  const number = value => Number(value || 0).toLocaleString();
  const esc = value => String(value ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
  const tileInsight = (label, s) => {
    const rows = (items, prefix = '') => (items || []).map(item => [`${prefix}${item.category}`, item.count]);
    const n = value => Number(value || 0);
    const groupRecords = field => {
      const groups = new Map();
      (window.rows || []).forEach(record => {
        const value = String(record[field] ?? '').trim();
        if (!value) return;
        const key = value.toLocaleLowerCase();
        const group = groups.get(key) || { category: value, count: 0 };
        group.count += 1;
        groups.set(key, group);
      });
      return [...groups.values()].sort((a, b) => b.count - a.count || a.category.localeCompare(b.category));
    };
    if (/ETHNIC GROUP/i.test(label)) return { rows: rows(s.ethnic_group_counts), fact: `${(s.ethnic_group_counts || []).length} ethnic groups in ${number(s.records)} learner records.`, method: 'Counts learner records by the imported ethnic group field. Learners with a blank field are excluded from the category breakdown.' };
    if (/GENDER/i.test(label)) return { rows: rows(s.gender_counts), fact: `${(s.gender_counts || []).length} gender categories recorded across ${number(s.records)} learner records.`, method: 'Counts learner records by the imported gender field. Blank gender values are excluded from category counts.' };
    if (/URBAN \/ RURAL/i.test(label)) return { rows: rows(s.urban_rural_counts), fact: `${(s.urban_rural_counts || []).length} area categories recorded.`, method: 'Counts learner records by the imported urban/rural field. Blank values are excluded from category counts.' };
    if (/PROVINCES COVERED/i.test(label)) { const groups = s.province_counts || groupRecords('province'); return { rows: rows(groups), fact: `${number(s.provinces)} provinces are represented in ${number(s.records)} records.`, method: 'Counts distinct non-blank provinces in the selected dataset; the bars show the record count for each province.' }; }
    if (/ACTIVE SESSIONS/i.test(label)) {
      const groups = s.session_counts || groupRecords('session_number');
      const bySession = new Map();
      (window.rows || []).forEach(record => {
        const name = String(record.session_number ?? '').trim();
        if (!name) return;
        const key = name.toLocaleLowerCase();
        const item = bySession.get(key) || { name, validated: 0, rejected: 0, provinces: new Set(), dates: new Set(), scores: [] };
        if (String(record.validation_status || 'validated').toLowerCase() === 'rejected') item.rejected++;
        else item.validated++;
        if (record.province) item.provinces.add(String(record.province).trim());
        if (record.session_date) item.dates.add(String(record.session_date).trim());
        const score = Number(record.post_assessment_percent ?? record.post_assessment);
        if (Number.isFinite(score)) item.scores.push(score <= 1 ? score * 100 : score);
        bySession.set(key, item);
      });
      const details = groups.map(group => {
        const item = bySession.get(String(group.category).toLocaleLowerCase()) || { validated: 0, rejected: 0, provinces: new Set(), dates: new Set(), scores: [] };
        return { ...item, name: group.category, records: Number(group.count), share: s.records ? Number(group.count) / Number(s.records) * 100 : 0, averageScore: item.scores.length ? item.scores.reduce((sum, score) => sum + score, 0) / item.scores.length : null };
      }).sort((a, b) => b.records - a.records || a.name.localeCompare(b.name));
      const totalSessions = Number(s.sessions || details.length);
      const average = totalSessions ? Number(s.records || 0) / totalSessions : 0;
      const largest = details[0], smallest = details.at(-1);
      return { rows: details.map(item => [item.name, item.records]), sessionDetails: details,
        fact: `A session is one training delivery identified by its session number in the imported records. Different learners can share the same identifier when they attended that delivery. ${number(totalSessions)} identifiers account for ${number(s.records)} learner records, averaging ${number(average.toFixed(1))} records per session. ${largest ? `${largest.name} has the most (${number(largest.records)}); ${smallest.name} has the fewest (${number(smallest.records)}).` : ''}`,
        method: 'The session number groups learner records from the same training delivery; it is not a count of individual learners or training days. Session share is each session’s record count divided by all dataset records. The detailed breakdown includes validation counts, recorded provinces and dates, and average assessment score where those fields are available. Blank session identifiers are excluded.' };
    }
    if (/TOTAL UNIQUE RECORDS/i.test(label)) return { rows: [['All learner records', s.records], ['Unique learner IDs', s.unique_records], ['Records beyond unique IDs', Math.max(0, n(s.records) - n(s.unique_records))]], fact: `${number(s.unique_records)} unique learner identifiers among ${number(s.records)} records.`, method: 'Unique IDs are counted from non-blank ID numbers; records with a blank ID are counted individually.' };
    if (/VALIDATION RATE/i.test(label)) return { rows: [['Validated records', s.valid_records], ['Rejected records', s.rejected_records]], fact: `${s.records ? Math.round(n(s.valid_records) / n(s.records) * 100) : 0}% of learner records are validated (${number(s.valid_records)} of ${number(s.records)}).`, method: 'Validation rate is validated records divided by all records in the selected dataset.' };
    if (/ROWS CLEANED/i.test(label)) return { rows: [['Already standardized', s.clean_rows], ['Not yet standardized', Math.max(0, n(s.records) - n(s.clean_rows))]], fact: `${number(s.clean_rows)} records currently match the app’s standard formatting rules.`, method: 'This is the current count of records whose checked text fields already match the standard formatting rules; it is not a historical count of edits.' };
    if (/REJECTED ROWS/i.test(label)) return { rows: [['Rejected records', s.rejected_records]], fact: `${number(s.rejected_records)} records are marked rejected in the selected dataset.`, method: 'Counts records whose validation status is rejected.' };
    if (/DUPLICATE IDS/i.test(label)) return { rows: [['Duplicate matches flagged', s.duplicate_errors]], fact: `${number(s.duplicate_errors)} duplicate-related matches were flagged during imports.`, method: 'This is the number of duplicate-related import error entries, not necessarily the number of distinct duplicate learner IDs.' };
    if (/VALIDATION ERRORS/i.test(label)) return { rows: [['Validation/import issues', s.validation_errors]], fact: `${number(s.validation_errors)} issue entries are recorded for this dataset.`, method: 'Counts error entries associated with imports in this dataset. A record may have more than one issue.' };
    if (/TOTAL \+ DUPLICATES/i.test(label)) return { rows: [['Unique learner IDs', s.unique_records], ['Duplicate matches flagged', s.duplicate_errors], ['Combined count', s.total_with_duplicates]], fact: `${number(s.total_with_duplicates)} is the unique learner count plus duplicate matches flagged during import.`, method: 'This combined indicator adds distinct learner identifiers to duplicate-related import error entries; it is not a distinct-record total.' };
    if (/AVERAGE AGE/i.test(label)) return { rows: [['Average age (years)', s.average_age], ['Youngest recorded age', s.min_age], ['Oldest recorded age', s.max_age]], fact: `Average recorded age: ${s.average_age == null ? 'no age data' : `${number(s.average_age)} years`}.`, method: 'Calculated from non-blank age values in the selected dataset.' };
    if (/AGE RANGE/i.test(label)) return { rows: [['Youngest age', s.min_age], ['Average age', s.average_age], ['Oldest age', s.max_age]], fact: s.min_age == null ? 'No age data is recorded.' : `Recorded ages range from ${number(s.min_age)} to ${number(s.max_age)} years.`, method: 'Uses the minimum and maximum non-blank age values in the selected dataset.' };
    if (/DATE RANGE/i.test(label)) return { rows: [['First session date', s.first_date || '—'], ['Last session date', s.last_date || '—'], ['Active dates', s.active_dates]], fact: s.first_date && s.last_date ? `Records span ${s.first_date} to ${s.last_date}, across ${number(s.active_dates)} active dates.` : 'No session dates are recorded.', method: 'The first and last dates are the earliest and latest session dates in this dataset. Active dates counts distinct dates that have records.' };
    return { rows: [['Records', s.records]], fact: `${number(s.records)} learner records in the selected dataset.`, method: 'Live summary for the selected dataset.' };
  };
  const dataContext = (label, s) => {
    const total = number(s.records);
    if (/ETHNIC GROUP/i.test(label)) return `These counts show how learners are distributed across the ethnic-group values recorded on their forms. They can help identify which groups are represented, but should not be interpreted as population-wide proportions.`;
    if (/GENDER/i.test(label)) return `These counts show the gender values recorded for learners in this dataset. They describe the submitted records and do not imply anything about learners whose gender was left blank.`;
    if (/URBAN \/ RURAL/i.test(label)) return `These counts show how learner records are classified by urban or rural location. Compare the categories to see how training participants are represented across locations.`;
    if (/PROVINCES COVERED/i.test(label)) return `The province total tells you how many distinct provinces appear in the learner records. The breakdown shows where records are concentrated and does not measure provincial population size.`;
    if (/ACTIVE SESSIONS/i.test(label)) return `A session is counted once even when many learners attended it. The breakdown helps show how records are distributed across delivery sessions.`;
    if (/TOTAL UNIQUE RECORDS/i.test(label)) return `The unique count helps distinguish individual learner identifiers from the number of submitted rows. A learner may still appear more than once if the same person was recorded under different or missing ID values.`;
    if (/VALIDATION RATE/i.test(label)) return `A higher rate means a larger share of the current records passed validation checks. It does not mean every field is complete or that the information has been independently verified.`;
    if (/ROWS CLEANED/i.test(label)) return `This is a snapshot of records that currently follow the app’s formatting rules. A clean-format record may still contain missing or incorrect information that requires review.`;
    if (/REJECTED ROWS/i.test(label)) return `Rejected records did not pass the import or validation process and may be excluded from accepted data. Review the associated issues before correcting or re-importing them.`;
    if (/DUPLICATE IDS/i.test(label)) return `A duplicate match indicates that an import check found a possible repeated learner entry. Review the underlying records before removing anything, since people can legitimately attend multiple sessions.`;
    if (/VALIDATION ERRORS/i.test(label)) return `This counts issue entries, so one record can contribute more than one issue. Use the import’s error details to see which fields need correction.`;
    if (/TOTAL \+ DUPLICATES/i.test(label)) return `This combines unique learner identifiers with duplicate matches flagged during import. It is a monitoring figure, not the number of distinct people or accepted records.`;
    if (/AVERAGE AGE/i.test(label)) return `The average summarizes ages that were entered and could be read as numbers. It can hide variation between learners, so consider it alongside the age range.`;
    if (/AGE RANGE/i.test(label)) return `The minimum and maximum show the youngest and oldest recorded ages. Check unusual values in the source records, because a single entry can widen the range.`;
    if (/DATE RANGE/i.test(label)) return `The date span shows when dated records were collected, while active dates counts distinct dates with records. It does not indicate how many training sessions occurred on each date.`;
    return `${total} is the number of learner records currently stored in this dataset. Each row represents a submitted record and may not correspond to a different learner.`;
  };

  function install() {
    const grid = document.querySelector('#analyticsTiles');
    if (!grid || grid.dataset.panelReady) return;
    grid.dataset.panelReady = 'true';

    const analyticsToggle = document.createElement('div');
    analyticsToggle.className = 'analytics-toggle';
    analyticsToggle.innerHTML = '<span>Dataset analytics</span><button type="button" aria-controls="analyticsTiles" aria-expanded="false">Show</button>';
    grid.before(analyticsToggle);
    const toggleButton = analyticsToggle.querySelector('button');
    let analyticsVisible = false;
    try { analyticsVisible = localStorage.getItem('eruditio_analytics_visible') === 'true'; } catch {}
    const setAnalyticsVisible = visible => {
      analyticsVisible = visible;
      grid.hidden = !visible;
      toggleButton.textContent = visible ? 'Hide' : 'Show';
      toggleButton.setAttribute('aria-expanded', String(visible));
      try { localStorage.setItem('eruditio_analytics_visible', String(visible)); } catch {}
    };
    setAnalyticsVisible(analyticsVisible);
    toggleButton.addEventListener('click', () => setAnalyticsVisible(!analyticsVisible));

    const panel = document.createElement('section');
    panel.className = 'stats-explorer';
    panel.id = 'statsExplorer';
    panel.hidden = true;
    panel.setAttribute('aria-label', 'Interactive dataset statistics');
    panel.innerHTML = '<div class="stats-visual"><div class="stats-panel-heading"><div><span class="stats-eyebrow">SELECTED DATASET</span><h2 class="stats-chart-title">Statistics explorer</h2></div><button class="stats-close" type="button" aria-label="Close statistics explorer">×</button></div><div class="stats-chart" role="img" aria-label="Selected tile statistics"></div></div><div class="stats-insights"><span class="stats-eyebrow">TILE-SPECIFIC INSIGHT</span><h2>What this metric means</h2><div class="stats-fact"><span>Summary</span><p></p></div><button class="stats-more" type="button" aria-expanded="false">How it is calculated</button><div class="stats-expanded" hidden></div></div>';
    const closeButton = panel.querySelector('.stats-close');
    closeButton.removeAttribute('title');
    closeButton.removeAttribute('data-tooltip');
    closeButton.removeAttribute('aria-describedby');
    closeButton.dataset.noTooltip = 'true';
    grid.after(panel);

    let selectedLabel = '';

    function render() {
      const s = window.dashboardStats || {};
      const insight = tileInsight(selectedLabel, s);
      insight.method += ` ${dataContext(selectedLabel, s)}`;
      const values = (insight.rows || []).filter(([, value]) => value !== null && value !== undefined && value !== '');
      const selected = [...document.querySelectorAll('#analyticsTiles .analytics-tile, .kpi-grid .kpi-card')]
        .find(tile => (tile.querySelector('.analytics-label,.kpi-label')?.textContent || '').trim() === selectedLabel);
      const max = Math.max(1, ...values.map(([, value]) => Number.isFinite(Number(value)) ? Number(value) : 0));
      panel.querySelector('.stats-chart-title').textContent = selectedLabel || 'Statistics explorer';
      panel.classList.toggle('stats-explorer-sessions', /ACTIVE SESSIONS/i.test(selectedLabel));
      panel.querySelector('.stats-chart').innerHTML = values.length
        ? values.map(([label, value]) => { const numeric=Number.isFinite(Number(value)); return `<div class="stats-bar-row"><div class="stats-bar-caption"><span>${esc(label)}</span><strong>${numeric?number(value):esc(value)}</strong></div>${numeric?`<div class="stats-bar-track"><i style="width:${Math.max(2, Number(value) / max * 100)}%"></i></div>`:''}</div>`; }).join('')
        : '<p class="stats-empty">No data is available for this theme in the selected dataset.</p>';
      const fact = panel.querySelector('.stats-fact p');
      fact.textContent = insight.fact;
      const expanded = panel.querySelector('.stats-expanded');
      if (insight.sessionDetails) {
        const scoreLabel = item => item.averageScore == null ? '—' : `${item.averageScore.toFixed(1)}%`;
        expanded.innerHTML = `<p>${esc(insight.method)}</p><div class="session-detail-table-wrap"><table class="session-detail-table"><thead><tr><th>Session</th><th>Records</th><th>Share</th><th>Validated</th><th>Rejected</th><th>Provinces</th><th>Dates</th><th>Avg. assessment</th></tr></thead><tbody>${insight.sessionDetails.map(item => `<tr><th scope="row">${esc(item.name)}</th><td>${number(item.records)}</td><td>${item.share.toFixed(1)}%</td><td>${number(item.validated)}</td><td>${number(item.rejected)}</td><td>${number(item.provinces.size)}</td><td>${number(item.dates.size)}</td><td>${scoreLabel(item)}</td></tr>`).join('')}</tbody></table></div>`;
      } else expanded.textContent = insight.method;
      panel.querySelector('.stats-more').setAttribute('aria-expanded', String(!panel.querySelector('.stats-expanded').hidden));
    }

    const activateTile = tile => {
      if (!tile) return;
      document.querySelectorAll('.analytics-tile.is-selected,.kpi-card.is-selected').forEach(item => item.classList.remove('is-selected'));
      tile.classList.add('is-selected');
      selectedLabel = (tile.querySelector('.analytics-label,.kpi-label')?.textContent || '').trim();
      panel.hidden = false;
      render();
      panel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    };
    const bindTileEvents = root => {
      root.addEventListener('mousedown', event => {
        const tile = event.target.closest('.analytics-tile,.kpi-card');
        if (event.button === 0 && tile) {
          event.preventDefault();
          tile.focus({ preventScroll: true });
        }
      });
      root.addEventListener('click', event => activateTile(event.target.closest('.analytics-tile,.kpi-card')));
      root.addEventListener('keydown', event => {
      if ((event.key === 'Enter' || event.key === ' ') && event.target.matches('.analytics-tile,.kpi-card')) {
        event.preventDefault();
        activateTile(event.target);
      }
      });
    };
    bindTileEvents(grid);
    const kpiGrid = document.querySelector('.kpi-grid');
    if (kpiGrid) bindTileEvents(kpiGrid);
    const enhanceTiles = () => document.querySelectorAll('#analyticsTiles .analytics-tile,.kpi-grid .kpi-card').forEach(tile => {
      tile.tabIndex = 0;
      tile.setAttribute('role', 'button');
      tile.setAttribute('aria-haspopup', 'region');
      tile.setAttribute('aria-controls', 'statsExplorer');
    });
    const titleCaseTileLabels=()=>document.querySelectorAll('.kpi-label,.analytics-label').forEach(label=>{const text=label.textContent.trim();if(text&&text===text.toLocaleUpperCase())label.textContent=text.toLocaleLowerCase().replace(/\b[a-z]/g,letter=>letter.toLocaleUpperCase())});
    const refreshTilePresentation=()=>{enhanceTiles();titleCaseTileLabels()};
    refreshTilePresentation();
    new MutationObserver(refreshTilePresentation).observe(document.querySelector('.kpi-grid'), { childList: true, subtree: true });
    new MutationObserver(refreshTilePresentation).observe(grid, { childList: true, subtree: true });
    panel.querySelector('.stats-close').addEventListener('click', () => {
      panel.hidden = true;
      document.querySelectorAll('.analytics-tile.is-selected,.kpi-card.is-selected').forEach(item => item.classList.remove('is-selected'));
    });
    panel.querySelector('.stats-more').addEventListener('click', event => {
      const content = panel.querySelector('.stats-expanded');
      content.hidden = !content.hidden;
      event.currentTarget.setAttribute('aria-expanded', String(!content.hidden));
      event.currentTarget.textContent = content.hidden ? 'Learn more' : 'Show less';
    });
  }

  function installStyles() {
    const style = document.createElement('style');
    style.textContent = '.analytics-grid[hidden]{display:none!important}.analytics-toggle{display:flex;align-items:center;justify-content:space-between;gap:12px;margin:10px 0;padding:8px 2px;color:#667085;font-size:12px}.analytics-toggle button{border:1px solid #d0d5dd;border-radius:7px;padding:6px 11px;background:#fff;color:#344054;font:600 12px Inter,sans-serif;cursor:pointer}.analytics-toggle button:hover{background:#f9fafb}.analytics-tile[role="button"]{cursor:pointer;transition:transform .16s ease,box-shadow .16s ease,border-color .16s ease}.analytics-tile[role="button"]:hover,.analytics-tile[role="button"]:focus-visible{transform:translateY(-2px);border-color:#667085;box-shadow:0 5px 16px #18223014;outline:none}.stats-explorer{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);min-height:330px;margin:0 0 22px;border-radius:12px;overflow:hidden;background:#303030;color:#fff;box-shadow:0 2px 10px #18223012}.stats-explorer[hidden]{display:none}.stats-visual{background:#fff;color:#182230;padding:26px 30px;min-width:0}.stats-panel-heading{display:flex;align-items:flex-start;justify-content:space-between;gap:16px}.stats-eyebrow{font-size:10px;letter-spacing:.12em;font-weight:700;color:#8a94a6}.stats-chart-title,.stats-insights h2{font-size:23px;line-height:1.2;margin:7px 0 22px;color:inherit}.stats-close{border:0;background:transparent;color:#697586;font-size:24px;line-height:1;cursor:pointer}.stats-chart{display:grid;gap:18px;padding-top:8px}.stats-bar-caption{display:flex;justify-content:space-between;gap:14px;margin-bottom:7px;font-size:12px;color:#475467}.stats-bar-caption strong{color:#182230}.stats-bar-track{height:8px;background:#eaecf0;border-radius:20px;overflow:hidden}.stats-bar-track i{display:block;height:100%;border-radius:20px;background:#667085}.stats-empty{color:#667085;font-size:13px}.stats-insights{padding:28px 30px}.stats-insights h2{color:#fff;margin-bottom:22px}.stats-tabs{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:25px}.stats-tabs button{border:1px solid transparent;border-radius:30px;padding:9px 15px;background:#242424;color:#fff;font:500 13px inherit;cursor:pointer}.stats-tabs button[aria-selected="true"]{background:#fff;color:#252525}.stats-fact>span{font-size:18px}.stats-fact p{font-size:14px;line-height:1.65;color:#f1f1f1;margin:9px 0 18px}.stats-more{border:1px solid #667085;border-radius:5px;background:#fff;color:#182230;padding:8px 13px;font:600 13px inherit;cursor:pointer}.stats-expanded{font-size:12px;line-height:1.6;color:#ddd;margin-top:14px}.stats-expanded[hidden]{display:none}@media(max-width:760px){.stats-explorer{grid-template-columns:1fr}.stats-visual,.stats-insights{padding:22px}.stats-tabs{gap:6px}.stats-tabs button{font-size:12px;padding:8px 11px}}';
    document.head.append(style);
    const refinements = document.createElement('style');
    refinements.textContent = '.kpi-grid .kpi-card[role="button"]{cursor:pointer;transition:transform .16s ease,box-shadow .16s ease,border-color .16s ease}.kpi-grid .kpi-card[role="button"]:hover,.kpi-grid .kpi-card[role="button"]:focus-visible,.analytics-tile.is-selected,.kpi-card.is-selected{transform:translateY(-2px);border-color:#667085;box-shadow:0 5px 16px #18223014;outline:none}.stats-tabs button{font-family:inherit}.stats-more{font-family:inherit;background:#fff;color:#182230;border-color:#fff;font-weight:600}.stats-more:hover{background:#f2f4f7;border-color:#f2f4f7}';
    document.head.append(refinements);
    const tileTheme = document.createElement('style');
    tileTheme.textContent = '.kpi-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:0;border:1px solid #dfe5ed;border-radius:18px;overflow:hidden;background:#fff}.kpi-grid .kpi-card{box-sizing:border-box;min-width:0;min-height:102px;padding:16px 18px;background:#fff;border:0;border-right:1px solid #dfe5ed;border-bottom:1px solid #dfe5ed;border-radius:0;box-shadow:none;color:#17191d;display:grid;grid-template-columns:minmax(0,1fr) 1px minmax(70px,auto);grid-template-rows:1fr 1fr;align-items:center;column-gap:12px}.kpi-grid .kpi-card:after{content:"";grid-column:2;grid-row:1/3;width:1px;height:70%;background:#dfe5ed}.kpi-label{grid-column:1;grid-row:1;align-self:end;color:#344a63;font-size:13px;font-weight:600;letter-spacing:0}.kpi-value{grid-column:3;grid-row:1/3;align-self:center;margin:0;color:#17191d;font-size:clamp(34px,3vw,48px);line-height:1;font-weight:700;text-align:right;white-space:nowrap}.kpi-foot,.kpi-foot.positive,.kpi-foot.neutral{grid-column:1;grid-row:2;align-self:start;min-width:0;margin-top:8px;color:#596b80;font-size:12px;line-height:1.35;white-space:normal;overflow-wrap:anywhere}.analytics-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:0;border:1px solid #dfe5ed;border-radius:18px;overflow:hidden;background:#fff}.analytics-grid .analytics-tile{box-sizing:border-box;height:112px;min-height:112px;padding:14px 16px;background:#fff;border:0;border-right:1px solid #dfe5ed;border-bottom:1px solid #dfe5ed;border-radius:0;box-shadow:none;color:#17191d;display:grid;grid-template-columns:minmax(0,1fr) 1px minmax(66px,auto);grid-template-rows:1fr 1fr;align-items:center;column-gap:10px}.analytics-grid .analytics-tile:after{content:"";grid-column:2;grid-row:1/3;width:1px;height:70%;background:#dfe5ed}.analytics-label{grid-column:1;grid-row:1;align-self:end;color:#344a63;font-size:12px;font-weight:600;letter-spacing:0}.analytics-value{grid-column:3;grid-row:1/3;align-self:center;text-align:right;color:#17191d;font-size:clamp(30px,2.7vw,44px);font-weight:700;line-height:1;white-space:nowrap}.analytics-detail{grid-column:1;grid-row:2;align-self:start;width:100%;min-width:0;margin-top:7px;color:#596b80;font-size:11px;line-height:1.3;white-space:normal;overflow:visible;text-overflow:clip;overflow-wrap:anywhere}.ethnic-group-tile{height:112px!important;min-height:112px!important;padding:14px 16px!important}.ethnic-group-tile .analytics-detail{display:flex;flex-direction:column;gap:0;margin-top:3px;line-height:1.15}.kpi-grid .kpi-card:nth-child(4n),.analytics-grid .analytics-tile:nth-child(4n){border-right:0}.kpi-grid .kpi-card:nth-last-child(-n+4),.analytics-grid .analytics-tile:nth-last-child(-n+4){border-bottom:0}@media(max-width:1050px){.kpi-grid,.analytics-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.kpi-grid .kpi-card:nth-child(4n),.analytics-grid .analytics-tile:nth-child(4n){border-right:1px solid #dfe5ed}.kpi-grid .kpi-card:nth-child(2n),.analytics-grid .analytics-tile:nth-child(2n){border-right:0}.kpi-grid .kpi-card:nth-last-child(-n+4),.analytics-grid .analytics-tile:nth-last-child(-n+4){border-bottom:1px solid #dfe5ed}.kpi-grid .kpi-card:nth-last-child(-n+2),.analytics-grid .analytics-tile:nth-last-child(-n+2){border-bottom:0}}@media(max-width:760px){.kpi-grid,.analytics-grid{grid-template-columns:1fr}.kpi-grid .kpi-card,.analytics-grid .analytics-tile{border-right:0!important;border-bottom:1px solid #dfe5ed!important}.kpi-grid .kpi-card:last-child,.analytics-grid .analytics-tile:last-child{border-bottom:0!important}.kpi-grid .kpi-card{min-height:96px}.analytics-grid .analytics-tile,.ethnic-group-tile{height:104px!important;min-height:104px!important}}@media(max-width:480px){.kpi-grid .kpi-card,.analytics-grid .analytics-tile{grid-template-columns:minmax(0,1fr) 1px minmax(58px,auto);column-gap:8px;padding-left:12px;padding-right:12px}.kpi-value{font-size:34px}.analytics-value{font-size:30px}.kpi-foot,.analytics-detail{font-size:10px}}';
    tileTheme.textContent += '.stats-explorer{grid-template-columns:minmax(0,1fr) minmax(0,1fr);background:#fff;color:#17191d;border:1px solid #dfe5ed;border-radius:18px;box-shadow:none}.stats-visual,.stats-insights{background:#fff;color:#17191d;padding:24px 26px}.stats-visual{border-right:1px solid #dfe5ed}.stats-eyebrow{color:#596b80}.stats-chart-title,.stats-insights h2{color:#17191d;font-size:19px;margin:7px 0 16px}.stats-close{color:#596b80}.stats-bar-caption{color:#596b80}.stats-bar-caption strong{color:#17191d}.stats-bar-track{background:#eef1f5}.stats-bar-track i{background:#667085}.stats-tabs{gap:0;border-bottom:1px solid #dfe5ed;margin:0 0 18px}.stats-tabs button{border:0;border-bottom:2px solid transparent;border-radius:0;padding:9px 12px;background:transparent;color:#596b80;font:600 12px inherit}.stats-tabs button[aria-selected="true"]{border-bottom-color:#344a63;background:transparent;color:#17191d}.stats-fact>span{font-size:15px;font-weight:600;color:#344a63}.stats-fact p{font-size:13px;line-height:1.55;color:#596b80;margin:8px 0 14px}.stats-more{border:1px solid #dfe5ed;border-radius:7px;background:#fff;color:#344a63;padding:7px 11px;font:600 12px inherit}.stats-more:hover{background:#f8fafc;border-color:#cbd5e1}.stats-expanded{font-size:12px;line-height:1.55;color:#596b80;margin-top:12px}.stats-empty{color:#596b80}@media(max-width:760px){.stats-explorer{grid-template-columns:1fr}.stats-visual,.stats-insights{padding:20px}.stats-visual{border-right:0;border-bottom:1px solid #dfe5ed}.stats-tabs button{padding:8px 10px}}';
    document.head.append(tileTheme);
    const metricSizeFix = document.createElement('style');
    metricSizeFix.textContent = '.analytics-grid .analytics-value{font-size:clamp(30px,2.7vw,44px)!important;font-weight:700!important;line-height:1!important;white-space:nowrap!important}.analytics-grid .analytics-tile:nth-child(5) .analytics-value{font-size:clamp(30px,2.7vw,44px)!important}.analytics-grid .analytics-tile:nth-child(12) .analytics-value{font-size:clamp(30px,2.7vw,44px)!important}@media(max-width:480px){.analytics-grid .analytics-value,.analytics-grid .analytics-tile:nth-child(5) .analytics-value,.analytics-grid .analytics-tile:nth-child(12) .analytics-value{font-size:30px!important}}';
    metricSizeFix.textContent += '.analytics-grid{grid-auto-rows:112px!important}.analytics-grid .analytics-tile{height:112px!important;min-height:112px!important;grid-template-columns:minmax(0,1fr) 1px minmax(82px,auto)!important;grid-template-rows:1fr 1fr!important;align-items:center!important;column-gap:12px!important}.analytics-grid .analytics-tile:after{grid-column:2!important;grid-row:1/3!important;align-self:center!important;height:72%!important}.analytics-grid .analytics-label{grid-column:1!important;grid-row:1!important;align-self:end!important;min-width:0!important;overflow-wrap:normal!important;word-break:keep-all!important}.analytics-grid .analytics-detail{grid-column:1!important;grid-row:2!important;align-self:start!important;min-width:0!important;margin-top:6px!important;overflow-wrap:normal!important;word-break:keep-all!important}.analytics-grid .analytics-value{grid-column:3!important;grid-row:1/3!important;align-self:center!important;text-align:right!important}.analytics-grid .ethnic-group-tile .analytics-detail{display:flex!important;flex-direction:column!important;align-items:flex-start!important;gap:0!important;white-space:nowrap!important;overflow-wrap:normal!important;word-break:keep-all!important;line-height:1.15!important;margin-top:2px!important}.analytics-grid .ethnic-group-tile .analytics-value{grid-column:3!important;grid-row:1/3!important}@media(max-width:1050px){.analytics-grid{grid-auto-rows:112px!important}}@media(max-width:760px){.analytics-grid .analytics-tile{grid-template-columns:minmax(0,1fr) 1px minmax(72px,auto)!important}}@media(max-width:480px){.analytics-grid .analytics-tile{grid-template-columns:minmax(0,1fr) 1px minmax(64px,auto)!important;column-gap:8px!important}.analytics-grid .analytics-value,.analytics-grid .analytics-tile:nth-child(5) .analytics-value,.analytics-grid .analytics-tile:nth-child(12) .analytics-value{font-size:30px!important}}';
    metricSizeFix.textContent += '.stats-panel-heading .stats-close{display:inline-flex!important;align-items:center;justify-content:center;width:28px;height:28px;padding:0;border:0;background:transparent;color:#596b80;font-size:22px;line-height:1;cursor:pointer}.stats-insights .stats-close{display:none!important}.stats-explorer{grid-template-columns:minmax(0,1fr) minmax(0,1fr);min-height:330px;overflow:hidden!important}.stats-visual{position:relative;padding:26px 30px!important;border:0!important}.stats-panel-heading{position:relative;top:auto;right:auto;width:auto}.stats-panel-heading>div{display:block}.stats-close{width:24px!important;height:24px!important}.stats-chart{display:grid!important;grid-template-columns:1fr!important;grid-auto-rows:auto!important;gap:18px!important;padding:8px 0 0!important;border:0!important;border-radius:0!important;overflow:visible!important;background:none!important}.stats-bar-row{box-sizing:border-box;min-width:0;height:auto;padding:0;display:block;border:0!important}.stats-bar-caption{display:flex!important;justify-content:space-between;gap:14px;margin-bottom:7px;font-size:12px;color:#475467}.stats-bar-caption>span{min-width:0;color:#344a63;font-size:12px;font-weight:500;line-height:1.35}.stats-bar-caption>strong{color:#17191d;font-size:14px;line-height:1;font-weight:700;text-align:right;white-space:nowrap}.stats-bar-track{display:block;width:100%;height:8px;margin:0;background:#eef1f5;border-radius:20px;overflow:hidden}.stats-bar-track i{display:block;height:100%;border-radius:20px;background:#667085}.stats-insights{padding:28px 30px!important;border:0!important}.stats-insights h2{margin:7px 0 16px!important;font-size:19px!important}.stats-fact>span{font-size:15px!important}.stats-fact p{margin:8px 0 14px!important;font-size:13px!important;line-height:1.55!important}.stats-more{padding:7px 11px!important;font-size:12px!important}.stats-expanded{font-size:12px!important;margin-top:12px!important}.stats-chart-title{display:block!important}@media(max-width:760px){.stats-explorer{grid-template-columns:1fr}.stats-visual,.stats-insights{padding:22px!important}.stats-visual{border-right:0;border-bottom:0!important}}';
    metricSizeFix.textContent += '.stats-insights{background:#fff!important;color:#17191d!important;border-left:1px solid #dfe5ed!important;padding:24px!important;align-self:stretch}.stats-insights .stats-eyebrow{color:#596b80!important}.stats-insights h2{color:#17191d!important}.stats-insights .stats-fact>span{color:#344a63!important}.stats-insights .stats-fact p,.stats-insights .stats-expanded{color:#596b80!important}.stats-insights .stats-more{background:#fff!important;color:#344a63!important;border-color:#dfe5ed!important}.stats-explorer{background:#fff!important;border-color:#dfe5ed!important;box-shadow:none!important}@media(max-width:760px){.stats-insights{border-left:0!important;border-top:1px solid #dfe5ed!important}}';
    metricSizeFix.textContent += '.stats-chart{max-height:none!important;overflow:visible!important}.stats-insights{min-width:0!important;overflow:auto!important}.session-detail-table-wrap{max-width:100%;overflow:auto;margin-top:10px}.session-detail-table{border-collapse:collapse;width:100%;min-width:620px;font-size:11px;color:#344a63}.session-detail-table th,.session-detail-table td{padding:7px 8px;text-align:left;border-bottom:1px solid #dfe5ed;white-space:nowrap}.session-detail-table thead th{font-weight:600;color:#344a63}.session-detail-table tbody th{font-weight:500;color:#17191d}.stats-expanded>p{margin:0 0 10px}';
    const chartStyle = document.createElement('style');
    chartStyle.textContent = '.stats-visual{background:#fff!important;color:#101828!important}.stats-chart-title{margin:7px 0 22px!important;color:#101828!important;font-size:20px!important;font-weight:600!important}.stats-chart{display:grid!important;grid-template-columns:1fr!important;gap:20px!important;padding:8px 0!important}.stats-bar-row{display:block!important;min-width:0!important;padding:0!important;border:0!important}.stats-bar-caption{display:flex!important;align-items:center!important;justify-content:space-between!important;gap:14px!important;margin:0 0 8px!important;color:#667085!important;font-size:12px!important;line-height:1.4!important}.stats-bar-caption span{min-width:0!important;color:#667085!important;overflow-wrap:anywhere}.stats-bar-caption strong{flex:0 0 auto!important;color:#101828!important;font-size:12px!important;font-weight:600!important;text-align:right!important}.stats-bar-track{display:block!important;width:100%!important;height:9px!important;margin:0!important;overflow:hidden!important;border:0!important;border-radius:999px!important;background:#e8eef6!important}.stats-bar-track i{display:block!important;height:100%!important;min-width:0!important;border-radius:999px!important;background:#0878e8!important;transition:width .25s ease!important}.stats-empty{padding:12px 0!important;color:#667085!important;font-size:13px!important}@media(max-width:760px){.stats-chart{gap:16px!important}.stats-bar-track{height:8px!important}}';
    document.head.append(chartStyle);
    document.head.append(metricSizeFix);
  }

  installStyles();
  const observer = new MutationObserver(() => {
    if (document.querySelector('#analyticsTiles') && window.dashboardStats) install();
  });
  observer.observe(document.body, { childList: true, subtree: true });
  if (document.querySelector('#analyticsTiles') && window.dashboardStats) install();
})();
