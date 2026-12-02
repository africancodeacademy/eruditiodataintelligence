(() => {
  'use strict';
  const root = document.querySelector('.report-pages');
  const status = document.querySelector('#editorStatus');
  const snapshot = document.body.dataset.snapshot;
  const draftKey = 'eruditio-milestone-editable-v1:' + document.body.dataset.datasetId + ':' + snapshot;
  const SVG = 'http://www.w3.org/2000/svg';
  let activeChart = null;
  let undoAction = null;
  let deletedPlaceholder = null;
  let saveTimer;
  const notify = (text,error=false) => {status.textContent=text;status.dataset.error=String(error);};
  const svgNode = (tag,attributes={},text) => {
    const node=document.createElementNS(SVG,tag);
    Object.entries(attributes).forEach(([key,value])=>node.setAttribute(key,String(value)));
    if(text !== undefined)node.textContent=text;
    return node;
  };
  function drawChart(figure) {
    const model=JSON.parse(figure.dataset.chart);
    const w=parseFloat(figure.style.width),h=parseFloat(figure.style.height);
    const svg=svgNode('svg',{viewBox:'0 0 '+w+' '+h,role:'img','aria-label':model.title});
    const id=figure.dataset.editId;
    const defs=svgNode('defs');
    const gradient=svgNode('radialGradient',{id:id+'-bg',cx:'50%',cy:'50%',r:'75%'});
    gradient.append(svgNode('stop',{offset:'0%','stop-color':'#62666a'}),svgNode('stop',{offset:'100%','stop-color':'#35393c'}));defs.append(gradient);
    const colors=['#299c7e','#ff801a','#b4b4b4','#e5b62e','#5195b5','#a070ad','#7b9b54'];
    ['green','orange'].forEach((name,index)=>{
      const bar=svgNode('linearGradient',{id:id+'-'+name,x1:0,y1:0,x2:1,y2:0});
      bar.append(svgNode('stop',{offset:'0%','stop-color':index?'#bf600f':'#19735d'}),svgNode('stop',{offset:'8%','stop-color':index?'#ff9f43':'#51b79b'}),svgNode('stop',{offset:'18%','stop-color':index?'#ff801a':'#299c7e'}),svgNode('stop',{offset:'100%','stop-color':index?'#ed7616':'#258f75'}));defs.append(bar);
    });
    svg.append(defs,svgNode('rect',{width:w,height:h,fill:'url(#'+id+'-bg)'}));
    svg.append(svgNode('text',{x:w/2,y:23,fill:'#e5e5e5','text-anchor':'middle','font-family':'Calibri,Arial,sans-serif','font-size':18},model.title));
    const all=model.series.flatMap(series=>series.values).filter(value=>value !== null && Number.isFinite(Number(value))).map(Number);
    const left=34,right=w-10,top=40,bottom=h-(model.grouped?48:24);
    const high=Math.max(1,...all),low=Math.min(0,...all);
    const rough=(high-low)/5;
    const magnitude=10**Math.floor(Math.log10(rough));
    const fraction=rough/magnitude;
    const step=(fraction<=1?1:fraction<=2?2:fraction<=2.5?2.5:fraction<=5?5:10)*magnitude;
    const max=Math.ceil(high/step)*step,min=low<0?Math.floor(low/step)*step:0;
    const y=value=>bottom-(value-min)/(max-min)*(bottom-top);
    for(let value=min;value<=max+step*.01;value+=step){
      const py=y(value);
      svg.append(svgNode('line',{x1:left,y1:py,x2:right,y2:py,stroke:'#94999b','stroke-opacity':'.25','stroke-width':'.6'}));
      svg.append(svgNode('text',{x:left-7,y:py+3,fill:'#d9dcde','text-anchor':'end','font-family':'Calibri,Arial,sans-serif','font-size':9},Number(value.toFixed(2)).toLocaleString()+(model.percent?'%':'')));
    }
    svg.append(svgNode('line',{x1:left,y1:y(0),x2:right,y2:y(0),stroke:'#b7babc','stroke-width':'.7'}));
    const slot=(right-left)/Math.max(1,model.categories.length);
    const count=model.grouped?Math.max(1,model.series.length):1;
    const barWidth=slot*(model.grouped?.7:.52)/count;
    model.categories.forEach((category,index)=>{
      model.series.forEach((series,seriesIndex)=>{
        const raw=series.values[index];
        const x=left+index*slot+(slot-barWidth*count)/2+seriesIndex*barWidth;
        if(raw===null || raw === ''){
          svg.append(svgNode('text',{x:x+barWidth/2,y:y(0)-7,fill:'#ddd','text-anchor':'middle','font-size':8},'N/A'));return;
        }
        const value=Number(raw),py=y(value),zero=y(0);
        if(!Number.isFinite(value))return;
        const bar=svgNode('rect',{x,y:Math.min(py,zero),width:Math.max(1,barWidth-1),height:Math.abs(zero-py),fill:model.grouped?colors[seriesIndex%colors.length]:'url(#'+id+'-'+(index===model.categories.length-1 && model.categories.length>1?'orange':'green')+')',stroke:model.grouped?'none':'#ffffff25','stroke-width':'.7'});
        svg.append(bar,svgNode('text',{x:x+barWidth/2,y:value>=0?py-7:py+11,fill:'#e2e2e2','text-anchor':'middle','font-size':model.grouped?7:9,'font-family':'Calibri,Arial,sans-serif'},(model.percent?value.toFixed(2)+'%':value.toLocaleString())));
      });
      const label=svgNode('text',{x:left+index*slot+slot/2,y:bottom+13,fill:'#e4e4e4','text-anchor':'middle','font-size':Math.min(9,model.categories.length>6?7.5:9),'font-family':'Calibri,Arial,sans-serif'});
      const words=String(category).split(' ');
      if(String(category).length>12 && words.length>1){
        const middle=Math.ceil(words.length/2);
        label.append(svgNode('tspan',{x:left+index*slot+slot/2,dy:0},words.slice(0,middle).join(' ')),svgNode('tspan',{x:left+index*slot+slot/2,dy:10},words.slice(middle).join(' ')));
      }else label.textContent=category;
      svg.append(label);
    });
    if(model.grouped){
      const legendSlot=(right-left)/Math.max(1,model.series.length);
      model.series.forEach((series,index)=>{
        const x=left+index*legendSlot;
        svg.append(svgNode('rect',{x,y:h-13,width:6,height:6,fill:colors[index%colors.length]}),svgNode('text',{x:x+9,y:h-7,fill:'#ddd','font-size':8,'font-family':'Calibri,Arial,sans-serif'},series.name));
      });
    }
    figure.querySelector('.chart-svg').replaceChildren(svg);
  }
  function fitText(element) {
    if(!element.classList.contains('report-text'))return;
    let size=Number(element.dataset.fontSize);
    element.style.fontSize=size+'px';
    while(element.scrollHeight>element.clientHeight+1 && size>8){
      size=Math.max(8,size-.2);element.style.fontSize=size+'px';
    }
    element.classList.toggle('text-overflow',element.scrollHeight>element.clientHeight+1);
  }
  function fitAll(){root.querySelectorAll('.report-text').forEach(fitText);}
  root.querySelectorAll('.gallery-slot').forEach(slot=>{
    slot.dataset.originalWidth ||= slot.style.width;
    slot.dataset.originalHeight ||= slot.style.height;
    slot.dataset.originalLeft ||= slot.style.left;
    slot.dataset.originalTop ||= slot.style.top;
    if(!slot.querySelector('.gallery-reset-size')){
      const reset=document.createElement('button');
      reset.type='button';reset.className='gallery-reset-size';
      reset.title='Restore original size and position';reset.setAttribute('aria-label','Restore original size and position');
      reset.innerHTML='<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M4 9V4m0 0h5M4 4l5 5m11 6v5m0 0h-5m5 0-5-5" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>';
      slot.append(reset);
    }
    if(window.ResizeObserver){new ResizeObserver(()=>scheduleSave()).observe(slot);}
  });
  function saveDraft(){
    const values={};
    root.querySelectorAll('[data-edit-id]').forEach(element=>{
      const id=element.dataset.editId;
      if(element.classList.contains('report-text'))values[id]={text:element.innerText};
      else if(element.classList.contains('report-table'))values[id]={cells:[...element.querySelectorAll('th,td')].map(cell=>cell.innerText)};
      else if(element.classList.contains('report-chart'))values[id]={chart:JSON.parse(element.dataset.chart)};
      else if(element.classList.contains('gallery-slot'))values[id]={photo:element.querySelector('img').hidden?null:element.querySelector('img').src,width:element.offsetWidth,height:element.offsetHeight,left:element.offsetLeft,top:element.offsetTop,rotation:Number(element.dataset.rotation||0)};
    });
    try{localStorage.setItem(draftKey,JSON.stringify({snapshot,values}));const restore=document.querySelector('#restoreReportDraft');if(restore)restore.disabled=false;notify('Draft saved on this device.');}
    catch{notify('Draft could not be saved. Download HTML to keep your edits.',true);}
  }
  function scheduleSave(){clearTimeout(saveTimer);saveTimer=setTimeout(saveDraft,700);}
  function restoreDraft(){
    try{
      const saved=JSON.parse(localStorage.getItem(draftKey)||'null');if(!saved || saved.snapshot !== snapshot)return;
      root.querySelectorAll('[data-edit-id]').forEach(element=>{
        const value=saved.values[element.dataset.editId];if(!value)return;
        if('text' in value)element.textContent=value.text;
        if(value.cells)element.querySelectorAll('th,td').forEach((cell,index)=>cell.textContent=value.cells[index]??'');
        if(value.chart){element.dataset.chart=JSON.stringify(value.chart);drawChart(element);}
        if('photo' in value){const image=element.querySelector('img');image.hidden=!value.photo;if(value.photo)image.src=value.photo;else image.removeAttribute('src');element.querySelector('.gallery-remove').hidden=!value.photo;}
        if(value.width&&value.height){element.style.width=value.width+'px';element.style.height=value.height+'px';}
        if(value.left!=null&&value.top!=null){element.style.left=value.left+'px';element.style.top=value.top+'px';}
        if(value.rotation){element.dataset.rotation=value.rotation;element.querySelector('img').style.transform=`rotate(${value.rotation}deg)`;}
      });
      fitAll();notify('Saved draft restored.');
    }catch{notify('Could not restore the saved draft.',true);}
  }
  function printReport(){
    root.querySelectorAll('.gallery-slot.is-selected').forEach(slot=>slot.classList.remove('is-selected'));
    fitAll();
    if(root.querySelector('.text-overflow')){notify('Some text exceeds its page space. Shorten the highlighted text before printing.',true);root.querySelector('.text-overflow').focus();return;}
    window.print();
  }
  function downloadHtml(){
    clearTimeout(saveTimer);
    const clone=document.documentElement.cloneNode(true);
    clone.classList.add('downloaded-report');
    clone.querySelectorAll('.gallery-slot.is-selected').forEach(slot=>slot.classList.remove('is-selected'));
    clone.querySelectorAll('.text-overflow').forEach(element=>element.classList.remove('text-overflow'));
    clone.querySelector('#editorStatus').textContent='';
    clone.querySelector('#chartEditor').removeAttribute('open');
    const blob=new Blob(['<!doctype html>\n'+clone.outerHTML],{type:'text/html;charset=utf-8'});
    const url=URL.createObjectURL(blob),link=document.createElement('a');
    link.href=url;link.download='eruditio-milestone-report-editable.html';link.click();
    setTimeout(()=>URL.revokeObjectURL(url),30000);
    notify('Editable HTML downloaded.');
  }
  const chartDialog=document.querySelector('#chartEditor');
  document.querySelector('#cancelChartEdit').onclick=()=>chartDialog.close();
  root.addEventListener('click',event=>{
    const reset=event.target.closest('.gallery-reset-size');
    if(reset){const slot=reset.closest('.gallery-slot');slot.style.width=slot.dataset.originalWidth;slot.style.height=slot.dataset.originalHeight;slot.style.left=slot.dataset.originalLeft;slot.style.top=slot.dataset.originalTop;scheduleSave();return;}
    const image=event.target.closest('.gallery-slot img');
    if(image&&!image.hidden){root.querySelectorAll('.gallery-slot.is-selected').forEach(slot=>slot.classList.remove('is-selected'));image.closest('.gallery-slot').classList.add('is-selected');return;}
    const gallery=event.target.closest('.gallery-slot');
    if(gallery&&!event.target.closest('.gallery-upload,.gallery-remove,.image-handle')){root.querySelectorAll('.gallery-slot.is-selected').forEach(slot=>slot.classList.remove('is-selected'));gallery.classList.add('is-selected');return;}
    const button=event.target.closest('.chart-edit');
    if(button){
      activeChart=button.closest('.report-chart');
      const model=JSON.parse(activeChart.dataset.chart),fields=document.querySelector('#chartEditorFields');
      chartDialog.querySelector('[name=chartTitle]').value=model.title;
      fields.replaceChildren();
      const table=document.createElement('table'),header=document.createElement('tr');
      ['Category',...model.series.map(series=>series.name)].forEach(name=>{const th=document.createElement('th');th.textContent=name;header.append(th);});table.append(header);
      model.categories.forEach((category,index)=>{
        const row=document.createElement('tr'),label=document.createElement('td'),input=document.createElement('input');
        input.value=category;input.name='category-'+index;input.required=true;input.setAttribute('aria-label','Category '+(index+1));label.append(input);row.append(label);
        model.series.forEach((series,seriesIndex)=>{
          const cell=document.createElement('td'),value=document.createElement('input');
          value.type='number';value.step='any';value.value=series.values[index]??'';value.name='value-'+seriesIndex+'-'+index;value.setAttribute('aria-label',series.name+' for '+category);cell.append(value);row.append(cell);
        });table.append(row);
      });
      fields.append(table);document.querySelector('#chartError').textContent='';chartDialog.showModal();
    }
    const remove=event.target.closest('.gallery-remove');
    if(remove){const slot=remove.closest('.gallery-slot'),image=slot.querySelector('img'),src=image.src;image.hidden=true;image.removeAttribute('src');remove.hidden=true;undoAction=()=>{image.src=src;image.hidden=false;remove.hidden=false;};document.querySelector('#undoEditor').hidden=false;scheduleSave();}
  });
  document.addEventListener('click',event=>{if(!event.target.closest('.gallery-slot'))root.querySelectorAll('.gallery-slot.is-selected').forEach(slot=>slot.classList.remove('is-selected'));});
  root.addEventListener('pointerdown',event=>{
    const image=event.target.closest('.gallery-slot img');
    if(image&&!image.hidden){
      root.querySelectorAll('.gallery-slot.is-selected').forEach(slot=>slot.classList.remove('is-selected'));
      image.closest('.gallery-slot').classList.add('is-selected');
    }
    const gallery=event.target.closest('.gallery-slot');
    if(gallery&&!event.target.closest('.gallery-upload,.gallery-remove,.image-handle')){
      root.querySelectorAll('.gallery-slot.is-selected').forEach(slot=>slot.classList.remove('is-selected'));
      gallery.classList.add('is-selected');
    }
  });
  root.addEventListener('pointerdown',event=>{
    const handle=event.target.closest('.image-handle');if(!handle)return;
    const slot=handle.closest('.gallery-slot'),startX=event.clientX,startY=event.clientY,startW=slot.offsetWidth,startH=slot.offsetHeight;
    const page=slot.closest('.milestone-page'),startLeft=slot.offsetLeft,startTop=slot.offsetTop;
    const scale=page.getBoundingClientRect().width/page.offsetWidth;
    event.preventDefault();
    const pos=handle.dataset.resize;
    const move=e=>{
      const dx=(e.clientX-startX)/scale,dy=(e.clientY-startY)/scale;
      let left=startLeft,top=startTop,right=startLeft+startW,bottom=startTop+startH;
      if(pos.includes('e'))right=Math.min(page.clientWidth,Math.max(left+90,right+dx));
      if(pos.includes('s'))bottom=Math.min(page.clientHeight,Math.max(top+70,bottom+dy));
      if(pos.includes('w'))left=Math.max(0,Math.min(right-90,startLeft+dx));
      if(pos.includes('n'))top=Math.max(0,Math.min(bottom-70,startTop+dy));
      slot.style.width=(right-left)+'px';slot.style.height=(bottom-top)+'px';
      slot.style.left=left+'px';slot.style.top=top+'px';
    };
    const stop=()=>{window.removeEventListener('pointermove',move);window.removeEventListener('pointerup',stop);scheduleSave();};
    window.addEventListener('pointermove',move);window.addEventListener('pointerup',stop,{once:true});
  });
  root.addEventListener('pointerdown',event=>{
    const slot=event.target.closest('.gallery-slot');
    if(!slot||event.target.closest('.gallery-resize,.gallery-remove,.gallery-upload,.gallery-reset-size,.image-handle'))return;
    const startX=event.clientX,startY=event.clientY,startLeft=slot.offsetLeft,startTop=slot.offsetTop;
    const page=slot.closest('.milestone-page'),scale=page.getBoundingClientRect().width/page.offsetWidth;
    slot.setPointerCapture?.(event.pointerId);event.preventDefault();
    const move=e=>{slot.style.left=Math.max(0,Math.min(page.clientWidth-slot.offsetWidth,startLeft+(e.clientX-startX)/scale))+'px';slot.style.top=Math.max(0,Math.min(page.clientHeight-slot.offsetHeight,startTop+(e.clientY-startY)/scale))+'px';};
    const stop=()=>{slot.removeEventListener('pointermove',move);slot.removeEventListener('pointerup',stop);scheduleSave();};
    slot.addEventListener('pointermove',move);slot.addEventListener('pointerup',stop);
  });
  document.querySelector('#chartEditorForm').onsubmit=event=>{
    event.preventDefault();if(!activeChart)return;
    const model=JSON.parse(activeChart.dataset.chart),form=event.target;
    model.title=form.elements.chartTitle.value;
    model.categories.forEach((_,index)=>{
      model.categories[index]=form.elements['category-'+index].value;
      model.series.forEach((series,seriesIndex)=>{const raw=form.elements['value-'+seriesIndex+'-'+index].value;series.values[index]=raw===''?null:Number(raw);});
    });
    activeChart.dataset.chart=JSON.stringify(model);drawChart(activeChart);chartDialog.close();scheduleSave();
  };
  root.addEventListener('change',async event=>{
    if(!event.target.matches('.gallery-upload input'))return;
    const file=event.target.files[0];if(!file)return;
    if(!['image/png','image/jpeg','image/webp'].includes(file.type)){notify('Choose a PNG, JPG or WebP photograph.',true);return;}
    const url=URL.createObjectURL(file);
    try{
      const image=new Image();image.src=url;await image.decode();
      const scale=Math.min(1,1600/Math.max(image.naturalWidth,image.naturalHeight));
      const canvas=document.createElement('canvas');canvas.width=Math.round(image.naturalWidth*scale);canvas.height=Math.round(image.naturalHeight*scale);
      canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height);
      const slot=event.target.closest('.gallery-slot'),preview=slot.querySelector('img');
      preview.src=canvas.toDataURL('image/jpeg',.88);preview.hidden=false;slot.querySelector('.gallery-remove').hidden=false;scheduleSave();
    }catch{notify('Could not load the photograph.',true);}
    finally{URL.revokeObjectURL(url);event.target.value='';}
  });
  root.addEventListener('input',event=>{const text=event.target.closest('.report-text');if(text)fitText(text);scheduleSave();});
  root.addEventListener('paste',event=>{
    if(!event.target.closest('[contenteditable]'))return;
    event.preventDefault();
    const text=event.clipboardData.getData('text/plain');
    const selection=window.getSelection();if(!selection.rangeCount)return;
    const range=selection.getRangeAt(0);range.deleteContents();const node=document.createTextNode(text);range.insertNode(node);range.setStartAfter(node);range.collapse(true);selection.removeAllRanges();selection.addRange(range);
    event.target.dispatchEvent(new Event('input',{bubbles:true}));
  });
  const zoom=document.querySelector('#reportZoom');
  function setZoom(){const value=zoom.value==='fit'?Math.max(.25,Math.min(1.5,(window.innerWidth-48)/612)):Number(zoom.value);document.documentElement.style.setProperty('--report-zoom',String(value));}
  zoom.onchange=setZoom;window.addEventListener('resize',()=>{if(zoom.value==='fit')setZoom();});
  document.querySelector('#saveReportDraft').onclick=()=>{clearTimeout(saveTimer);saveDraft();};
  document.querySelector('#restoreReportDraft').onclick=restoreDraft;
  document.querySelector('#downloadReportHtml').onclick=downloadHtml;
  document.querySelector('#printReportHtml').onclick=printReport;
  document.querySelector('#addPhotoPlaceholder').onclick=()=>{
    if(deletedPlaceholder){
      deletedPlaceholder.slot.classList.remove('is-selected');deletedPlaceholder.parent.insertBefore(deletedPlaceholder.slot,deletedPlaceholder.next);
      deletedPlaceholder=null;notify('Photo placeholder added.');scheduleSave();return;
    }
    const source=root.querySelector('.gallery-slot');
    if(!source){notify('No photo placeholder template is available.',true);return;}
    const slot=source.cloneNode(true), id='photo-'+Date.now();
    slot.dataset.editId=id;slot.style.left='40px';slot.style.top='620px';
    const image=slot.querySelector('img');image.hidden=true;image.removeAttribute('src');
    slot.querySelector('.gallery-remove').hidden=true;slot.classList.remove('is-selected');
    const page=root.querySelector('.milestone-page:not(.milestone-cover)')||root.querySelector('.milestone-page');page.append(slot);notify('Photo placeholder added.');scheduleSave();
  };
  document.querySelector('#deletePhotoPlaceholder').onclick=()=>{
    const slot=root.querySelector('.gallery-slot.is-selected');
    if(!slot){notify('Select a photo placeholder first.',true);return;}
    const parent=slot.parentNode,next=slot.nextSibling;slot.remove();deletedPlaceholder={slot,parent,next};undoAction=()=>{parent.insertBefore(slot,next);deletedPlaceholder=null;};document.querySelector('#undoEditor').hidden=false;notify('Photo placeholder deleted.');scheduleSave();
  };
  document.querySelector('#undoEditor').onclick=()=>{if(!undoAction)return;undoAction();undoAction=null;document.querySelector('#undoEditor').hidden=true;notify('Last deletion undone.');scheduleSave();};
  window.addEventListener('message',event=>{
    if(event.source !== window.parent && event.source !== window.opener)return;
    if(event.data?.type==='milestone-print')printReport();
    if(event.data?.type==='milestone-download')downloadHtml();
  });
  root.querySelectorAll('.report-chart').forEach(drawChart);
  Promise.resolve(document.fonts?.ready).then(fitAll);
  window.addEventListener('beforeprint',fitAll);
  try{document.querySelector('#restoreReportDraft').disabled=!localStorage.getItem(draftKey);}catch{}
  setZoom();
})();

