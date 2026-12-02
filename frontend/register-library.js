(() => {
  const nav = document.querySelector('.sidebar nav');
  if (!nav || document.querySelector('#registerNav')) return;
  const link = document.createElement('a');
  link.id = 'registerNav'; link.href = '#register';
  link.innerHTML = '<svg class="ui-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 3h13a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H6V3ZM3 7h4M3 12h4M3 17h4"/><circle cx="13" cy="9" r="2"/><path d="M9.5 16v-1a3.5 3.5 0 0 1 7 0v1"/></svg><span>Register</span>';
  nav.append(link);
  const removeForDataCapturer = user => {
    if (user?.role === 'data_capturer') link.remove();
  };
  removeForDataCapturer(window.authUser);
  document.addEventListener('authuserchange', event => removeForDataCapturer(event.detail?.user), { once: true });
  const field = (name, label) => name === 'language'
    ? '<select name="language" aria-label="Session language"><option value=""></option>' + ['Afrikaans','English','isiNdebele','isiXhosa','isiZulu','Sepedi','Sesotho','Setswana','siSwati','Tshivenda','\u0058itsonga'].map(language => '<option>' + language + '</option>').join('') + '</select>'
    : name === 'province'
    ? '<select name="province" aria-label="Province"><option value=""></option>' + ['Eastern Cape','Free State','Gauteng','KwaZulu-Natal','Limpopo','Mpumalanga','North West','Northern Cape','Western Cape'].map(province => '<option>' + province + '</option>').join('') + '</select>'
    : '<input type="' + (name === 'date' ? 'date' : 'text') + '" autocomplete="off" name="' + name + '" aria-label="' + label + '">';
  const choices = (name, options) => '<div class="register-choices">' + options.map(value => '<label><input type="checkbox" name="' + name + '" value="' + value + '" aria-label="' + value + '"><span>' + value + '</span></label>').join('') + '</div>';
  const contact = (name, count = 11) => '<div class="register-digits' + (count === 13 ? ' register-id-digits' : '') + '">' + Array.from({length:count}, (_, index) => '<input type="text" inputmode="numeric" pattern="[0-9]" maxlength="1" autocomplete="off" name="' + name + '_' + index + '" aria-label="' + (count === 13 ? 'ID number' : 'Contact number') + ' digit ' + (index + 1) + '">').join('') + '</div>';
  const widths = [28,262,255,36,69,109,52,157,212,91,148];
  const headings = ['#','Name and Surname','ID Number OR Date of Birth','Age','Gender','Ethnic Group','Income per<br>month<hr>Zero to<br>R20833','Employment Status','Contact Number','Do you have a<br>bank account?','Signature'];
  const rows = Array.from({length:32}, (_, i) => {
    const prefix = 'learner_' + (i+1) + '_';
    return '<tr><th scope="row">' + (i+1) + '</th>' +
      ['name','id','age','gender','ethnic','income','employment','contact','bank','signature'].map(key => {
        const content = key === 'gender' ? choices(prefix+key,['F','M']) : key === 'ethnic' ? choices(prefix+key,['B','C','I','W']) : key === 'bank' ? choices(prefix+key,['Y','N']) : key === 'contact' ? contact(prefix+key) : key === 'id' ? contact(prefix+key,13) : key === 'employment' ? '<select name="'+prefix+key+'" aria-label="Learner '+(i+1)+' employment status"><option value=""></option>'+['Employed','Unemployed','Self-employed','Student','Retired','Other'].map(value => '<option>'+value+'</option>').join('')+'</select>' : field(prefix+key,'Learner '+(i+1)+' '+key);
        return '<td class="register-cell-' + key + '">' + content + '</td>';
      }).join('') + '</tr>';
  }).join('');
  const dialog = document.createElement('dialog');
  dialog.className = 'register-dialog';
  dialog.innerHTML = '<header class="register-header"><div><h2>Attendance Register</h2></div><button type="button" class="register-close" aria-label="Close register">&times;</button></header><div class="register-toolbar"><button type="button" class="register-print">Print / Save as PDF</button></div><div class="register-scroll"><div class="register-scale"><form class="register-sheet"><div class="register-top"><strong>Consumer Education Attendance Register</strong><label>Session Language:'+field('language','Session language')+'</label><label>Facilitator Name:'+field('facilitator','Facilitator name')+'</label><label>Facilitator Signature:'+field('facilitator_signature','Facilitator signature')+'</label></div><div class="register-absa" aria-label="Absa">absa</div><div class="register-meta"><label class="reg-venue">Venue:'+field('venue','Venue')+'</label><label class="reg-date">Date:'+field('date','Date')+'</label><label class="reg-town">Village / Town:'+field('town','Village or town')+'</label><label class="reg-municipality">Municipality :'+field('municipality','Municipality')+'</label><label class="reg-province">Province:'+field('province','Province')+'</label><label class="reg-session"><span>Session<br>Number:</span>'+field('session_number','Session number')+'</label><div class="reg-area">'+choices('area',['Urban','Rural'])+'</div></div><table class="register-table"><colgroup>'+widths.map(w=>'<col style="width:'+w+'px">').join('')+'</colgroup><thead><tr>'+headings.map(h=>'<th scope="col">'+h+'</th>').join('')+'</tr></thead><tbody>'+rows+'</tbody></table><p class="register-note">Please note that the collection of your personal information is solely for Absa’s internal reporting and audit purposes</p></form></div></div>';
  document.body.append(dialog);
  const signatureTools = document.createElement('div');
  signatureTools.className = 'register-signature-tools';
  signatureTools.innerHTML = '<label class="register-signature-upload">&#8593; Choose signature image<input type="file" accept="image/png,image/jpeg,image/webp" hidden></label><button type="button" hidden>Remove signature</button><span role="status"></span>';
  dialog.querySelector('.register-toolbar').prepend(signatureTools);
  const signatureInput = dialog.querySelector('input[name="facilitator_signature"]');
  const signatureImage = document.createElement('img');
  signatureImage.className = 'register-signature-image'; signatureImage.alt = 'Facilitator signature'; signatureImage.hidden = true;
  signatureInput.after(signatureImage);
  const signatureFile = signatureTools.querySelector('input');
  const removeSignature = signatureTools.querySelector('button');
  signatureFile.addEventListener('change', async () => {
    const file = signatureFile.files[0]; if (!file) return;
    const message = signatureTools.querySelector('[role="status"]');
    const print = dialog.querySelector('.register-print');
    print.disabled = true; message.textContent = 'Processing signature…';
    const url = URL.createObjectURL(file);
    try {
      if (!['image/png','image/jpeg','image/webp'].includes(file.type)) throw new Error('Choose a PNG, JPG or WebP image.');
      const source = new Image(); source.src = url; await source.decode();
      const scale = Math.min(1,2048/Math.max(source.naturalWidth,source.naturalHeight));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1,Math.round(source.naturalWidth*scale)); canvas.height = Math.max(1,Math.round(source.naturalHeight*scale));
      const context = canvas.getContext('2d',{willReadFrequently:true});
      context.drawImage(source,0,0,canvas.width,canvas.height);
      const pixels = context.getImageData(0,0,canvas.width,canvas.height);
      const bounds = window.removeSignatureBackground(pixels,canvas.width,canvas.height);
      context.putImageData(pixels,0,0);
      const crop = document.createElement('canvas'); crop.width = bounds.width; crop.height = bounds.height;
      crop.getContext('2d').drawImage(canvas,bounds.left,bounds.top,bounds.width,bounds.height,0,0,bounds.width,bounds.height);
      signatureImage.src = crop.toDataURL('image/png'); signatureImage.hidden = false; signatureInput.hidden = true;
      removeSignature.hidden = false; message.textContent = 'Facilitator signature added.';
    } catch (error) { message.textContent = error.message; }
    finally { URL.revokeObjectURL(url); signatureFile.value = ''; print.disabled = false; }
  });
  removeSignature.onclick = () => { signatureImage.hidden = true; signatureImage.removeAttribute('src'); signatureInput.hidden = false; removeSignature.hidden = true; signatureTools.querySelector('[role="status"]').textContent = ''; };
  const bulkEmployment = document.createElement('label');
  bulkEmployment.className = 'register-bulk-employment';
  bulkEmployment.innerHTML = '<span>Set all employment statuses</span><select aria-label="Set employment status for all rows"><option value="">Choose status</option>' + ['Employed','Unemployed','Self-employed','Student','Retired','Other'].map(value => '<option>' + value + '</option>').join('') + '</select>';
  dialog.querySelector('.register-toolbar').prepend(bulkEmployment);
  const bulkEthnic = document.createElement('label');
  bulkEthnic.className = 'register-bulk-employment';
  bulkEthnic.innerHTML = '<span>Set all ethnic groups</span><select aria-label="Set ethnic group for all rows"><option value="">Choose group</option><option value="B">Black (B)</option><option value="C">Coloured (C)</option><option value="I">Indian (I)</option><option value="W">White (W)</option></select>';
  bulkEmployment.after(bulkEthnic);
  const bulkBank = document.createElement('label');
  bulkBank.className = 'register-bulk-employment';
  bulkBank.innerHTML = '<span>Set all bank accounts</span><select aria-label="Set bank account answer for all rows"><option value="">Choose answer</option><option value="Y">Yes</option><option value="N">No</option></select>';
  bulkEthnic.after(bulkBank);
  bulkBank.querySelector('select').addEventListener('change', event => {
    const value = event.target.value;
    if (!value) return;
    dialog.querySelectorAll('.register-cell-bank input').forEach(option => { option.checked = option.value === value; });
    event.target.value = '';
  });
  bulkEthnic.querySelector('select').addEventListener('change', event => {
    const value = event.target.value;
    if (!value) return;
    dialog.querySelectorAll('.register-cell-ethnic input').forEach(option => { option.checked = option.value === value; });
    event.target.value = '';
  });
  bulkEmployment.querySelector('select').addEventListener('change', event => {
    if (!event.target.value) return;
    dialog.querySelectorAll('.register-cell-employment select').forEach(select => {
      select.value = event.target.value;
      select.dispatchEvent(new Event('change', {bubbles:true}));
    });
    event.target.value = '';
  });
  const status = document.createElement('p');
  status.className = 'register-validation'; status.setAttribute('role','status');
  dialog.querySelector('.register-toolbar').prepend(status);
  const validateId = group => {
    const boxes = [...group.querySelectorAll('input')];
    const value = boxes.map(box => box.value).join('');
    let error = '';
    if (value && value.length !== 13) error = 'Enter all 13 ID digits.';
    if (value.length === 13) {
      const yy = Number(value.slice(0,2)), month = Number(value.slice(2,4)), day = Number(value.slice(4,6));
      const now = new Date();
      const validDate = [1900+yy,2000+yy].some(year => { const birth = new Date(year,month-1,day); return birth.getFullYear() === year && birth.getMonth() === month-1 && birth.getDate() === day && birth <= now; });
      let sum = 0;
      for (let index = 0; index < 13; index++) { let digit = Number(value[index]); if (index % 2 === 1) { digit *= 2; if (digit > 9) digit -= 9; } sum += digit; }
      if (!validDate) error = 'ID number contains an invalid date of birth.';
      else if (!/[01]/.test(value[10])) error = 'ID number contains an invalid citizenship digit.';
      else if (sum % 10 !== 0) error = 'ID number checksum is invalid.';
    }
    boxes.forEach(box => { box.setCustomValidity(error); box.setAttribute('aria-invalid',String(Boolean(error))); });
    group.classList.toggle('register-id-invalid',Boolean(error));
    group.dataset.error = error;
    const row = group.closest('tr');
    const ageField = row.querySelector('.register-cell-age input');
    const genderOptions = [...row.querySelectorAll('.register-cell-gender input')];
    if (value.length === 13 && !error) {
      const today = new Date();
      const yy = Number(value.slice(0,2));
      const month = Number(value.slice(2,4));
      const day = Number(value.slice(4,6));
      let year = 2000 + yy;
      if (new Date(year,month-1,day) > today) year -= 100;
      let age = today.getFullYear() - year;
      if (today.getMonth() + 1 < month || (today.getMonth() + 1 === month && today.getDate() < day)) age--;
      ageField.value = String(age);
      const gender = Number(value.slice(6,10)) >= 5000 ? 'M' : 'F';
      genderOptions.forEach(option => { option.checked = option.value === gender; });
      group.dataset.autocompleted = 'true';
    } else if (group.dataset.autocompleted) {
      ageField.value = '';
      genderOptions.forEach(option => { option.checked = false; });
      delete group.dataset.autocompleted;
    }
    return error;
  };
  dialog.addEventListener('focusout', event => {
    const group = event.target.closest('.register-id-digits');
    if (group && !group.contains(event.relatedTarget)) { const error = validateId(group); status.textContent = error ? 'Row ' + group.closest('tr').querySelector('th').textContent + ': ' + error : ''; }
  });
  dialog.addEventListener('change', event => {
    const option = event.target.closest('.register-choices input');
    if (option?.checked) option.closest('.register-choices').querySelectorAll('input').forEach(other => { if (other !== option) other.checked = false; });
  });
  const fillDigits = (target, value) => {
    const digits = value.replace(/\D/g, '');
    if (!digits) { target.value = ''; if (target.closest('.register-id-digits')) validateId(target.parentElement); return; }
    const boxes = [...target.parentElement.querySelectorAll('input')];
    const start = boxes.indexOf(target);
    const count = Math.min(digits.length, boxes.length - start);
    for (let index = 0; index < count; index++) boxes[start + index].value = digits[index];
    const next = boxes[Math.min(start + count, boxes.length - 1)];
    next.focus(); next.select();
    if (target.closest('.register-id-digits')) {
      const group = target.parentElement;
      const error = validateId(group);
      status.textContent = group.querySelectorAll('input').length === [...group.querySelectorAll('input')].filter(box => box.value).length && error ? error : '';
    }
  };
  dialog.addEventListener('input', event => { if (event.target.matches('.register-digits input')) fillDigits(event.target, event.target.value); });
  dialog.addEventListener('paste', event => {
    if (!event.target.matches('.register-digits input')) return;
    event.preventDefault(); fillDigits(event.target, event.clipboardData.getData('text'));
  });
  dialog.addEventListener('keydown', event => {
    const target = event.target;
    if (!target.matches('.register-digits input')) return;
    let next;
    if (event.key === 'Backspace' && !target.value) next = target.previousElementSibling;
    if (event.key === 'ArrowLeft') next = target.previousElementSibling;
    if (event.key === 'ArrowRight') next = target.nextElementSibling;
    if (next) { event.preventDefault(); next.focus(); next.select(); }
  });
  const sheet = dialog.querySelector('.register-sheet'), frame = dialog.querySelector('.register-scale');
  const preparePrint = () => {
    if (!dialog.open) return;
    const table = sheet.querySelector('.register-table');
    const note = sheet.querySelector('.register-note');
    const noteTop = table.offsetTop + table.offsetHeight + 14;
    note.style.top = noteTop + 'px';
    const width = 1418.54, height = noteTop + note.offsetHeight - 92.3;
    const pageWidth = 297 * 96 / 25.4, pageHeight = 210 * 96 / 25.4;
    const margin = 12;
    const scale = Math.min((pageWidth - margin * 2)/width,(pageHeight - margin * 2)/height);
    sheet.style.setProperty('--register-print-scale',String(scale));
    sheet.style.setProperty('--register-print-x',((pageWidth-width*scale)/2-51.92*scale)+'px');
    sheet.style.setProperty('--register-print-y',((pageHeight-height*scale)/2-92.3*scale)+'px');
    document.body.classList.add('register-printing');
  };
  window.addEventListener('beforeprint',preparePrint);
  window.addEventListener('afterprint',()=>document.body.classList.remove('register-printing'));
  const resize = () => {
    const table = sheet.querySelector('.register-table');
    const note = sheet.querySelector('.register-note');
    const noteTop = table.offsetTop + table.offsetHeight + 14;
    note.style.top = noteTop + 'px';
    const pageHeight = Math.max(1176.92, noteTop + note.offsetHeight + 40);
    sheet.style.setProperty('height', pageHeight + 'px', 'important');
    const scale = Math.min(1, frame.clientWidth/1523.08);
    sheet.style.transform='scale('+scale+')'; frame.style.height=(pageHeight*scale)+'px';
  };
  new ResizeObserver(resize).observe(frame);
  new ResizeObserver(resize).observe(sheet.querySelector('.register-table'));
  link.addEventListener('click', event => {event.preventDefault(); dialog.showModal(); resize();});
  dialog.querySelector('.register-close').onclick=()=>dialog.close();
  dialog.querySelector('.register-print').onclick=()=>{
    const invalid = [...dialog.querySelectorAll('.register-id-digits')].find(group => validateId(group));
    if (invalid) { status.textContent = 'Row ' + invalid.closest('tr').querySelector('th').textContent + ': ' + invalid.dataset.error; invalid.querySelector('input').focus(); return; }
    status.textContent = ''; preparePrint(); window.print();
  };
  dialog.addEventListener('click',event=>{if(event.target===dialog)dialog.close();});
  dialog.querySelector('form').onsubmit=event=>event.preventDefault();
})();

