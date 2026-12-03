(() => {
  const registerCss = document.createElement('link'); registerCss.rel = 'stylesheet'; registerCss.href = '/register-library.css?v=20261203-compact-selects-1'; document.head.append(registerCss);
  const registerScript = document.createElement('script'); registerScript.src = '/register-library.js?v=20261130-5'; document.body.append(registerScript);
  const nav = document.querySelector('.sidebar nav');
  const actions = document.querySelector('.topbar .top-actions');
  if (!nav || !actions) return;

  const dialog = document.createElement('dialog');
  dialog.className = 'forms-library-dialog';
  dialog.setAttribute('aria-labelledby', 'formsLibraryTitle');
  dialog.innerHTML = '<header class="forms-library-header"><div><span class="forms-library-label">ERUDITIO</span><h2 id="formsLibraryTitle">Forms</h2><p>Choose a form to complete and print.</p></div><button type="button" class="forms-library-close" aria-label="Close Forms"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button></header><div class="forms-library-body"><div class="forms-library-list"><button type="button" class="forms-library-item"><strong>Bubomi Pre and Post Assessment</strong><span>Editable assessment and course rating</span></button></div><div class="forms-library-assessment" hidden><div class="forms-library-toolbar"><button type="button" class="forms-library-list-back">Back to forms</button><button type="button" class="forms-library-print">Print / Save as PDF</button></div><p class="forms-library-note">Answers are not saved in the app. Print or save as PDF before refreshing. Scroll horizontally on smaller screens.</p><div class="forms-signature-controls"><input id="bubomiSignatureUpload" type="file" accept="image/png,image/jpeg,image/webp"><label class="forms-signature-upload" for="bubomiSignatureUpload"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 16V4m-5 5 5-5 5 5M4 17v3h16v-3"/></svg>Choose signature image</label><button type="button" class="forms-signature-remove" hidden>Remove image / use typed signature</button><p class="forms-signature-status" role="status">Type a signature in the form or upload a dark signature on a light, plain background. Image processing stays on this device.</p></div><p class="forms-library-error" role="alert" hidden>The form could not be loaded. Refresh the app and try again.</p><div class="bubomi-scroll"></div></div></div>';
  document.body.append(dialog);
  dialog.querySelector('.forms-library-close').addEventListener('click', () => dialog.close());
  const list = dialog.querySelector('.forms-library-list');
  const assessment = dialog.querySelector('.forms-library-assessment');
  const printPageStyle = document.createElement('style');
  printPageStyle.textContent = '@page { size: A4; margin: 0; }';
  dialog.addEventListener('close', () => printPageStyle.remove());
  dialog.querySelector('.bubomi-scroll').append(window.createBubomiAssessment());
  const pageError = dialog.querySelector('.forms-library-error');
  dialog.querySelectorAll('.bubomi-page-background').forEach(image => {
    image.addEventListener('error', () => {
      pageError.hidden = false;
      dialog.querySelector('.forms-library-print').disabled = true;
    });
  });
  const signatureFile = dialog.querySelector('#bubomiSignatureUpload');
  const signatureInput = dialog.querySelector('input[name="signature"]');
  const signatureImage = dialog.querySelector('.bubomi-signature-image');
  const signatureRemove = dialog.querySelector('.forms-signature-remove');
  const signatureStatus = dialog.querySelector('.forms-signature-status');
  const printButton = dialog.querySelector('.forms-library-print');
  let signatureRequest = 0;
  const processSignature = async file => {
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      throw new Error('Choose a PNG, JPEG or WebP image.');
    }
    if (file.size > 5 * 1024 * 1024) throw new Error('Choose an image smaller than 5 MB.');
    const url = URL.createObjectURL(file);
    try {
      const source = new Image();
      source.src = url;
      await source.decode();
      const scale = Math.min(1, 2048 / Math.max(source.naturalWidth, source.naturalHeight));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(source.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(source.naturalHeight * scale));
      const context = canvas.getContext('2d', { willReadFrequently: true });
      if (!context) throw new Error('Image processing is unavailable in this browser.');
      context.drawImage(source, 0, 0, canvas.width, canvas.height);
      const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
      const bounds = window.removeSignatureBackground(pixels, canvas.width, canvas.height);
      context.putImageData(pixels, 0, 0);
      const cropped = document.createElement('canvas');
      cropped.width = bounds.width;
      cropped.height = bounds.height;
      const croppedContext = cropped.getContext('2d');
      if (!croppedContext) throw new Error('Image processing is unavailable in this browser.');
      croppedContext.drawImage(canvas, bounds.left, bounds.top, cropped.width, cropped.height, 0, 0, cropped.width, cropped.height);
      return cropped.toDataURL('image/png');
    } finally {
      URL.revokeObjectURL(url);
    }
  };
  signatureFile.addEventListener('change', async () => {
    const file = signatureFile.files[0];
    if (!file) return;
    const request = ++signatureRequest;
    printButton.disabled = true;
    signatureStatus.textContent = 'Processing signature image…';
    try {
      const image = await processSignature(file);
      const preview = new Image();
      preview.src = image;
      await preview.decode();
      if (request !== signatureRequest) return;
      signatureImage.src = image;
      signatureImage.hidden = false;
      signatureInput.hidden = true;
      signatureRemove.hidden = false;
      signatureStatus.textContent = 'Signature image added. Check the preview; light backgrounds work best.';
    } catch (error) {
      if (request !== signatureRequest) return;
      signatureStatus.textContent = `Could not use signature image: ${error.message}`;
    } finally {
      if (request === signatureRequest) {
        signatureFile.value = '';
        printButton.disabled = !pageError.hidden;
      }
    }
  });
  signatureRemove.addEventListener('click', () => {
    signatureRequest++;
    signatureImage.hidden = true;
    signatureImage.removeAttribute('src');
    signatureInput.hidden = false;
    signatureRemove.hidden = true;
    signatureFile.value = '';
    printButton.disabled = !pageError.hidden;
    signatureStatus.textContent = 'Image removed. You can type a signature or upload another image.';
    signatureInput.focus();
  });
  dialog.querySelector('.forms-library-item').addEventListener('click', () => {
    list.hidden = true;
    assessment.hidden = false;
    document.head.append(printPageStyle);
    dialog.scrollTop = 0;
  });
  dialog.querySelector('.forms-library-list-back').addEventListener('click', () => {
    assessment.hidden = true;
    list.hidden = false;
    printPageStyle.remove();
    dialog.querySelector('.forms-library-item').focus();
  });
  const commentWarning = document.createElement('p');
  commentWarning.className = 'forms-library-error';
  commentWarning.setAttribute('role', 'alert');
  commentWarning.hidden = true;
  commentWarning.textContent = 'A course rating comment is too long to fit when printed. Shorten it before printing.';
  dialog.querySelector('.forms-library-note').after(commentWarning);
  const comments = dialog.querySelectorAll('.bubomi-comment');
  const overflowingComment = () => Array.from(comments).find(field => field.scrollHeight > field.clientHeight);
  comments.forEach(field => field.addEventListener('input', () => {
    if (!overflowingComment()) commentWarning.hidden = true;
  }));
  printButton.addEventListener('click', () => {
    const overflow = overflowingComment();
    commentWarning.hidden = !overflow;
    if (overflow) {
      overflow.focus();
      return;
    }
    window.print();
  });
  window.addEventListener('beforeprint', () => {
    if (dialog.open && !assessment.hidden) document.body.classList.add('bubomi-printing');
  });
  window.addEventListener('afterprint', () => document.body.classList.remove('bubomi-printing'));

  const openForms = event => {
    event.preventDefault();
    event.stopPropagation();
    list.hidden = true;
    assessment.hidden = false;
    document.head.append(printPageStyle);
    if (!dialog.open) dialog.showModal();
    dialog.scrollTop = 0;
  };

  const link = document.createElement('a');
  link.id = 'formsLibraryNav';
  link.href = '#forms-library';
  link.setAttribute('aria-haspopup', 'dialog');
  link.innerHTML = '<svg class="ui-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 7V5a1 1 0 0 1 1-1h5l2 3h9a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V7Z"/><path d="M3 10h18M12 13v4M10 15h4"/></svg><span>Forms</span>';
  link.addEventListener('click', openForms);
  nav.querySelector('#rulesNav').before(link);

  const mobileLink = document.createElement('button');
  mobileLink.type = 'button';
  mobileLink.className = 'forms-library-mobile-link';
  mobileLink.setAttribute('aria-haspopup', 'dialog');
  mobileLink.textContent = 'Forms';
  mobileLink.addEventListener('click', openForms);
  actions.prepend(mobileLink);
})();
document.addEventListener('DOMContentLoaded',()=>{document.querySelectorAll('.forms-library-item strong').forEach(node=>{node.textContent=node.textContent.replace(/^Bubomi\s+/,'')})});
