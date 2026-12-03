(() => {
  // Tooltips are intentionally disabled globally. Keep controls self-explanatory
  // in their visible labels and accessible names instead of showing hover popups.
  const removeTooltips = root => {
    root.querySelectorAll?.('[title], [data-tooltip], #actionTooltip, .chart-tooltip, .metric-tooltip').forEach(element => {
      if (element.id === 'actionTooltip' || element.matches('.chart-tooltip, .metric-tooltip')) element.remove();
      else {
        element.removeAttribute('title');
        element.removeAttribute('data-tooltip');
        element.removeAttribute('aria-describedby');
      }
    });
  };
  removeTooltips(document);
  new MutationObserver(mutations => mutations.forEach(mutation => mutation.addedNodes.forEach(node => {
    if (node.nodeType === Node.ELEMENT_NODE) removeTooltips(node);
  }))).observe(document.documentElement, { childList: true, subtree: true });

  let finishConfirmation = null;
  document.addEventListener('datasetchange', () => { if (finishConfirmation) finishConfirmation(false); });
  window.confirmActionInPage = (message, actionLabel = 'Continue') => {
    if (finishConfirmation) return Promise.resolve(false);
    return new Promise(resolve => {
      const previousFocus = document.activeElement;
      const panel = document.createElement('section');
      panel.id = 'actionConfirmation';
      panel.setAttribute('role', 'region');
      panel.setAttribute('aria-label', 'Confirm action');
      const text = document.createElement('p');
      text.textContent = message;
      text.setAttribute('role', 'status');
      const controls = document.createElement('div');
      controls.className = 'confirmation-actions';
      const cancel = document.createElement('button');
      cancel.id = 'cancelAction';
      cancel.className = 'secondary-btn';
      cancel.textContent = 'Cancel';
      const proceed = document.createElement('button');
      proceed.id = 'confirmAction';
      proceed.className = 'secondary-btn';
      proceed.textContent = actionLabel;
      controls.append(cancel, proceed);
      panel.append(text, controls);
      document.body.appendChild(panel);
      const onEscape = event => {
        if (event.key === 'Escape') { event.preventDefault(); finishConfirmation(false); }
      };
      finishConfirmation = accepted => {
        panel.remove();
        document.removeEventListener('keydown', onEscape);
        finishConfirmation = null;
        if (previousFocus?.isConnected) previousFocus.focus();
        resolve(accepted);
      };
      cancel.onclick = () => finishConfirmation(false);
      proceed.onclick = () => finishConfirmation(true);
      document.addEventListener('keydown', onEscape);
      cancel.focus();
    });
  };

  // Follow actual async handlers so feedback lasts for the operation, not a timer.
  const runBusy = (control, operation) => {
    control.setAttribute('aria-busy', 'true');
    control.classList.add('action-loading');
    return Promise.resolve(operation).finally(() => {
      control.removeAttribute('aria-busy');
      control.classList.remove('action-loading');
    });
  };
  const wrapHandler = (element, property, control) => {
    const original = element[property];
    if (!original || original.busyWrapped) return;
    const wrapped = function(event) {
      const result = original.call(this, event);
      if (result && typeof result.then === 'function') {
        return runBusy(control || event.submitter || element.querySelector('button[type="submit"]'), result);
      }
      return result;
    };
    wrapped.busyWrapped = true;
    element[property] = wrapped;
  };
  document.addEventListener('click', event => {
    const control = event.target.closest('button, a.secondary-btn, .profile, .icon-btn, .help-btn');
    if (!control) return;
    if (control.classList.contains('action-loading')) {
      event.preventDefault(); event.stopImmediatePropagation(); return;
    }
    wrapHandler(control, 'onclick', control);
    const href = control.getAttribute('href');
    const downloadPath = href ? new URL(href, location.origin).pathname : '';
    if (control.matches('a') && ['/api/template', '/api/powerbi/records.csv'].includes(downloadPath)) {
      event.preventDefault(); event.stopImmediatePropagation();
      const download = async () => {
        let url;
        try {
          const response = await fetch(href);
          if (!response.ok) throw new Error('Could not prepare the download. Please try again.');
          url = URL.createObjectURL(await response.blob());
          const link = document.createElement('a');
          link.href = url; link.download = downloadPath === '/api/powerbi/records.csv' ? 'eruditio-powerbi-records.csv' : 'eruditio-template.xlsx';
          document.body.append(link); link.click(); link.remove();
        } catch (error) {
          const message = document.createElement('p');
          message.setAttribute('role', 'alert'); message.textContent = error.message;
          control.after(message);
        } finally { if (url) setTimeout(() => URL.revokeObjectURL(url), 60000); }
      };
      runBusy(control, download());
    }
  }, true);
  document.addEventListener('submit', event => {
    const form = event.target;
    const button = event.submitter || form.querySelector('button[type="submit"]');
    if (!button) return;
    if (button.classList.contains('action-loading')) { event.preventDefault(); event.stopImmediatePropagation(); return; }
    wrapHandler(form, 'onsubmit', button);
  }, true);
})();
