(() => {
  const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const css=document.createElement('link');css.rel='stylesheet';css.href='/pipeline.css';document.head.append(css);
  window.renderPerformancePipeline = data => `<section class="card dashboard-pipeline" id="performancePipeline" aria-labelledby="performancePipelineTitle">` + `<div class="pipeline-heading"><div><h2 id="performancePipelineTitle">Pipeline</h2><p>Upcoming training sessions recorded in ${esc(data.dataset_name)}.</p></div></div><div class="pipeline-table-wrap"><table><thead><tr><th scope="col">Date</th><th scope="col">Province</th><th scope="col">Sector</th><th scope="col"># to be trained</th><th scope="col">Balance to target</th></tr></thead><tbody>${data.pipeline.length ? data.pipeline.map(session=>{
      const sector=data.regions.find(r=>r.region===session.region)?.sectors.find(s=>s.sector===session.sector);
      const balance=!sector?.target ? 'Target not set' : sector.outstanding ? Number(sector.outstanding).toLocaleString() : 'Target met';
      const date=new Date(session.date+'T12:00:00').toLocaleDateString('en-ZA',{day:'numeric',month:'long',year:'numeric'});
      return `<tr><td>${esc(date)}</td><td>${esc(session.region)}</td><td>${esc(session.sector)}</td><td>${Number(session.students).toLocaleString()}</td><td>${esc(balance)}</td></tr>`;
    }).join('') : `<tr><td colspan="5">No upcoming sessions recorded in this dataset.</td></tr>`}</tbody></table></div><p class="pipeline-note">Session counts come from records with future session dates and are already included in loaded totals. Balances show the sector target minus its current loaded count.</p></section>`;
})();
