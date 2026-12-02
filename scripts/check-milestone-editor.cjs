// Browser verification for the editable milestone document; no third-party packages required.
const {spawn} = require('node:child_process');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const assert = require('node:assert/strict');
(async () => {
  const profile=await fs.mkdtemp(path.join(os.tmpdir(),'eruditio-report-check-'));
  const chrome=spawn('C:/Program Files/Google/Chrome/Application/chrome.exe',
    ['--headless=new','--disable-gpu','--disable-background-networking','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],
    {windowsHide:true,stdio:'ignore'});
  let socket;
  try {
    let port;
    for(let i=0;i<100;i++){
      try{port=Number((await fs.readFile(path.join(profile,'DevToolsActivePort'),'utf8')).split('\n')[0]);break;}catch{}
      await new Promise(resolve=>setTimeout(resolve,100));
    }
    assert(port,'Chrome debugging port is available');
    const targets=await (await fetch('http://127.0.0.1:'+port+'/json')).json();
    const target=targets.find(item=>item.type==='page');
    socket=new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((resolve,reject)=>{socket.onopen=resolve;socket.onerror=reject;});
    let id=0;const pending=new Map();const errors=[];const aiRequests=[];
    socket.onmessage=message=>{
      const data=JSON.parse(message.data);
      if(data.method==='Network.requestWillBeSent' && data.params.request.url.includes('/api/ai/assistant'))aiRequests.push(data.params.request.url);
      if(data.method==='Runtime.exceptionThrown')errors.push(data.params.exceptionDetails.text+': '+(data.params.exceptionDetails.exception?.description||''));
      if(data.id){const waiter=pending.get(data.id);pending.delete(data.id);data.error?waiter.reject(new Error(data.error.message)):waiter.resolve(data.result);}
    };
    const send=(method,params={})=>new Promise((resolve,reject)=>{const request=++id;pending.set(request,{resolve,reject});socket.send(JSON.stringify({id:request,method,params}));});
    const evaluate=async expression=>{
      const result=await send('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});
      if(result.exceptionDetails)throw new Error(result.exceptionDetails.exception?.description||result.exceptionDetails.text);
      return result.result.value;
    };
    await send('Runtime.enable');await send('Page.enable');
    if(process.argv[2]==='--assistant'){
      await send('Network.enable');
      await send('Page.navigate',{url:'http://127.0.0.1:8000/'});
      const waitFor=async expression=>{for(let i=0;i<150;i++){if(await evaluate(expression))return;await new Promise(resolve=>setTimeout(resolve,100));}throw new Error('Browser condition timed out: '+expression);};
      await waitFor("Boolean(document.querySelector('#aiAssistantNav') && window.datasetName?.())");
      await evaluate("document.querySelector('#aiAssistantNav').click()");
      await evaluate("document.querySelector('.assistant-compose textarea').value='Generate an Eruditio Milestone Report';document.querySelector('.assistant-compose').requestSubmit()");
      await waitFor("Boolean(document.querySelector('.assistant-milestone-preview')?.contentDocument?.querySelectorAll('.milestone-page').length===11)");
      assert.equal(aiRequests.length,0);
      assert.equal(await evaluate("document.querySelectorAll('.assistant-message-body pre').length"),0);
      console.log('Answer-mode milestone request opens 11 editable HTML pages without calling the generic AI endpoint.');
      await evaluate("localStorage.setItem('eruditio-assistant-default',JSON.stringify({current:[{role:'user',content:'Milestone report'},{role:'assistant',content:'Save the following as HTML: <title>Eruditio Milestone Report</title><html>old generated code</html>'}],archived:[]}))");
      await send('Page.reload');
      await waitFor("Boolean(document.querySelector('#aiAssistantNav') && window.datasetName?.())");
      await evaluate("document.querySelector('#aiAssistantNav').click()");
      await waitFor("Boolean(document.querySelector('.assistant-milestone-preview')?.contentDocument?.querySelectorAll('.milestone-page').length===11)");
      assert.equal(await evaluate("document.querySelector('.assistant-answer-list').textContent.includes('old generated code')"),false);
      console.log('Historical HTML-code response is replaced by the editable report viewer.');
      return;
    }
    await send('Page.navigate',{url:pathToFileURL(path.resolve(process.argv[2]||'data/milestone-html-preview.html')).href});
    for(let i=0;i<100;i++){
      if(await evaluate("document.querySelectorAll('.chart-svg svg').length === 8"))break;
      await new Promise(resolve=>setTimeout(resolve,100));
    }
    const state=await evaluate("({pages:document.querySelectorAll('.milestone-page').length,charts:document.querySelectorAll('.chart-svg svg').length,editable:document.querySelectorAll('[contenteditable=true]').length,overflow:[...document.querySelectorAll('.text-overflow')].map(x=>({text:x.textContent,size:x.style.fontSize})),iframes:document.querySelectorAll('iframe').length})");
    assert.equal(state.pages,11);assert.equal(state.charts,8);assert(state.editable>100);assert.equal(state.iframes,0);assert.deepEqual(state.overflow,[]);
    console.log('Native HTML rendering:',JSON.stringify(state));
    const edited=await evaluate(`(async()=>{
      const text=document.querySelector('.cover-title'),original=text.textContent;
      const cell=document.querySelector('.report-table tbody td'),originalCell=cell.textContent;
      cell.textContent='Edited province';
      text.textContent='Edited milestone title';text.dispatchEvent(new Event('input',{bubbles:true}));
      document.querySelector('#saveReportDraft').click();
      text.textContent='Temporary';
      document.querySelector('#restoreReportDraft').click();
      const restored=text.textContent==='Edited milestone title';
      const tableRestored=cell.textContent==='Edited province';
      cell.textContent=originalCell;
      text.textContent=original;text.dispatchEvent(new Event('input',{bubbles:true}));
      const figure=document.querySelector('.report-chart'),before=figure.dataset.chart;
      figure.querySelector('.chart-edit').click();
      const value=document.querySelector('[name="value-0-0"]');value.value='1234';
      document.querySelector('#chartEditorForm').requestSubmit();
      const changed=JSON.parse(figure.dataset.chart).series[0].values[0]===1234 && figure.querySelector('svg').textContent.includes('1,234');
      const download=URL.createObjectURL;
      let exportBlob;
      URL.createObjectURL=blob=>{exportBlob=blob;return download(blob);};
      const anchorClick=HTMLAnchorElement.prototype.click;
      HTMLAnchorElement.prototype.click=function(){};
      document.querySelector('#downloadReportHtml').click();
      const html=await exportBlob.text();
      URL.createObjectURL=download;HTMLAnchorElement.prototype.click=anchorClick;
      const result={restored,tableRestored,changed,exportHasEditor:html.includes('contenteditable="true"'),exportHasElevenPages:(html.match(/class="page-shell"/g)||[]).length===11,exportHasEditedChart:html.includes('1234')};
      figure.dataset.chart=before;
      figure.querySelector('.chart-edit').click();
      document.querySelector('#chartEditorForm').requestSubmit();
      return result;
    })()`);
    assert(edited.restored && edited.tableRestored && edited.changed && edited.exportHasEditor && edited.exportHasElevenPages && edited.exportHasEditedChart);
    console.log('Editing, draft restore, chart editing, HTML export:',JSON.stringify(edited));
    assert.deepEqual(errors,[]);
    const pdf=await send('Page.printToPDF',{printBackground:true,preferCSSPageSize:true,displayHeaderFooter:false});
    await fs.writeFile(path.resolve('data/milestone-html-browser.pdf'),Buffer.from(pdf.data,'base64'));
    console.log('Printed PDF: data/milestone-html-browser.pdf');
  } finally {
    if(socket)socket.close();
    chrome.kill();
  }
})().catch(error=>{console.error(error);process.exitCode=1;});

