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
})();
