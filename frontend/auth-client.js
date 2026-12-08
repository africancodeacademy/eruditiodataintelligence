window.authReady = (async () => {
  const response = await fetch('/auth/me');
  if (response.status === 401) {
    window.location.replace('/login');
    return;
  }
  if (!response.ok) { document.body.classList.remove('auth-pending'); return; }
  const { user } = await response.json();
  window.authUser = user;
  const sendHeartbeat = async () => {
    if (document.visibilityState !== 'visible') return;
    try { await fetch('/auth/heartbeat', {method:'POST'}); } catch { /* Retry at the next heartbeat. */ }
  };
  sendHeartbeat();
  setInterval(sendHeartbeat, 60000);
  document.addEventListener('visibilitychange', sendHeartbeat);
  document.body.classList.add(`role-${String(user.role || 'user').replaceAll('_', '-')}`);
  document.dispatchEvent(new CustomEvent('authuserchange', { detail: { user } }));
  const name = user.display_name || user.email;
  const profile = document.querySelector('.profile');
  let openProfileOptions;
  const renderAvatar = () => {
    if (!profile) return;
    const avatar = profile.querySelector('span');
    avatar.replaceChildren();
    if (user.profile_image) {
      const image = document.createElement('img');
      image.src = user.profile_image;
      image.alt = '';
      image.style.cssText = 'width:100%;height:100%;object-fit:cover;border-radius:inherit';
      avatar.append(image);
    } else avatar.textContent = (user.display_name || user.email).split(/\s+/).map(part=>part[0]).join('').slice(0,2).toUpperCase();
  };
  if (profile) {
    const initials = name.split(/\s+/).map(part => part[0]).join('').slice(0, 2).toUpperCase();
    profile.querySelector('span').textContent = initials;
    profile.querySelector('b').textContent = name;
    profile.querySelector('small').textContent = user.role === 'admin' ? 'Administrator' : user.role;
    renderAvatar();
    profile.title = user.role === 'admin' ? 'Open my profile' : 'Select to sign out';
    profile.tabIndex = 0;
    profile.setAttribute('role', 'button');
    const signOut = async () => {
      await fetch('/auth/logout', { method: 'POST' });
      window.location.replace('/login');
    };
    const activateProfile = () => user.role === 'admin' ? openProfileOptions?.() : signOut();
    profile.addEventListener('click', activateProfile);
    profile.addEventListener('keydown', event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); activateProfile(); } });
  }
  const greeting = document.querySelector('.welcome h1');
  if (greeting) greeting.textContent = `${greeting.textContent.split(',')[0]}, ${name.split(/\s+/)[0]}.`;

  const waitFor = (test, callback, attempts = 80) => {
    if (test()) return callback();
    if (attempts > 0) setTimeout(() => waitFor(test, callback, attempts - 1), 100);
  };

  if (user.role === 'data_capturer') {
    const navigation = document.querySelector('.sidebar nav');
    const clearCapturerNavigation = () => navigation?.querySelectorAll('a').forEach(item => item.remove());
    clearCapturerNavigation();
    const content = document.querySelector('.content');
    const workspace = document.createElement('section');
    workspace.id = 'capturerWorkspace';
    workspace.innerHTML = `<div class="capturer-heading"><div><span class="section-label">DATA CAPTURE</span><h1>Welcome, ${name.replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}</h1><p id="capturerDataset">Loading your assigned dataset…</p></div><button class="primary-btn" id="capturerAdd">+ Add record</button></div><div class="capturer-stats"><article><span>Total entered</span><strong id="capturerTotal">—</strong></article><article><span>Drafts to review</span><strong id="capturerDrafts">—</strong></article><article><span>Submitted</span><strong id="capturerSubmitted">—</strong></article></div><div class="capturer-actions"><button class="secondary-btn" id="capturerReview">Review my records</button><button class="primary-btn" id="capturerSubmit">Submit all drafts</button></div><p class="capturer-note">You can edit or delete draft records. Once submitted, a record is locked and only an administrator can change it.</p><p id="capturerStatus" role="status"></p>`;
    content.prepend(workspace);
    const captureDatasetId = () => {
      const assigned = user.assigned_dataset_ids || [user.assigned_dataset_id].filter(Boolean);
      const selected = window.selectedDataset?.();
      return assigned.includes(selected) ? selected : assigned[0];
    };
    const refresh = async () => {
      try {
        const datasetId = captureDatasetId();
        const response = await fetch(`/api/capture/summary?dataset_id=${encodeURIComponent(datasetId)}`);
        const data = await response.json();
        if (!response.ok) throw Error(data.detail || 'Could not load your capture totals');
        document.querySelector('#capturerDataset').textContent = `Assigned dataset: ${data.dataset.name}`;
        document.querySelector('#capturerTotal').textContent = Number(data.total).toLocaleString();
        document.querySelector('#capturerDrafts').textContent = Number(data.drafts).toLocaleString();
        document.querySelector('#capturerSubmitted').textContent = Number(data.submitted).toLocaleString();
        document.querySelector('#capturerSubmit').disabled = false;
      } catch (error) { document.querySelector('#capturerStatus').textContent = error.message; }
    };
    waitFor(() => typeof window.openNewRecord === 'function', () => {
      document.querySelector('#capturerAdd').onclick = () => window.openNewRecord(false);
      document.querySelector('#capturerReview').onclick = () => window.openRecordViewer();
    });
    document.querySelector('#capturerSubmit').onclick = async event => {
      const button = event.currentTarget;
      const status = document.querySelector('#capturerStatus');
      button.disabled = true;
      status.textContent = '';
      try {
      const datasetId = captureDatasetId();
      const summaryResponse = await fetch(`/api/capture/summary?dataset_id=${encodeURIComponent(datasetId)}`);
        const summary = await summaryResponse.json();
        if (!summaryResponse.ok) throw Error(summary.detail || 'Could not check for drafts');
        if (!summary.drafts) {
          status.textContent = 'There are no draft records to submit.';
          return;
        }
        const accepted = window.confirmActionInPage
          ? await window.confirmActionInPage('Submit all draft records? You will no longer be able to edit or delete them.', 'Submit drafts')
          : window.confirm('Submit all draft records? You will no longer be able to edit or delete them.');
        if (!accepted) return;
        const response = await fetch(`/api/records/submit?dataset_id=${encodeURIComponent(datasetId)}`, { method: 'POST' });
        const data = await response.json();
        if (!response.ok) throw Error(data.detail || 'Submission failed');
        status.textContent = `${data.submitted} record${data.submitted === 1 ? '' : 's'} submitted.`;
      } catch (error) {
        status.textContent = error.message || 'Submission failed. Please try again.';
      } finally {
        await refresh();
      }
    };
    document.addEventListener('recordschange', refresh);
    document.addEventListener('datasetchange', refresh);
    refresh();
  }

  if (user.role === 'admin') {
    waitFor(() => document.querySelector('#utilityModal') && document.querySelector('.sidebar nav'), () => {
      const link = document.createElement('a');
      link.id = 'dataCapturersNav';
      link.href = '#data-capturers';
      link.innerHTML = '<svg class="ui-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="3"/><path d="M6.5 19v-1.5a5.5 5.5 0 0 1 11 0V19"/></svg><span>Data capturers</span>';
      const navigation = document.querySelector('.sidebar nav');
      const accountLink = document.createElement('a');
      accountLink.href = '#account';
      accountLink.innerHTML = '<svg class="ui-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21v-2a8 8 0 0 1 16 0v2"/></svg><span>My account</span>';
      openProfileOptions = () => accountLink.click();
      accountLink.onclick = event => {
        event.preventDefault();
        const modal = document.querySelector('#utilityModal');
        const body = document.querySelector('#utilityBody');
        modal.classList.remove('capturer-management-modal');
        document.body.classList.remove('capturer-management-view');
        document.querySelector('#utilityTitle').textContent = 'My profile';
        document.querySelector('#utilityLabel').textContent = 'ACCOUNT SETTINGS';
        body.innerHTML = '<form id="accountSettingsForm" class="dataset-builder"><label>Full name<input name="display_name" required minlength="2" maxlength="100" autocomplete="name"></label><label>Email address<input name="email" type="email" required maxlength="254" autocomplete="email"></label><label>Current password<input name="current_password" type="password" required maxlength="256" autocomplete="current-password"></label><label>New password<input name="new_password" type="password" minlength="14" maxlength="256" autocomplete="new-password"><small>Leave blank to keep your password. New passwords need at least 14 characters.</small></label><label>Confirm new password<input name="confirm_password" type="password" maxlength="256" autocomplete="new-password"></label><button class="primary-btn" type="submit">Save changes</button><p id="accountSettingsStatus" role="status"></p></form>';
        const form = body.querySelector('form');
        form.insertAdjacentHTML('beforebegin', '<section class="dataset-builder"><label>Profile image<input id="profileImageUpload" type="file" accept="image/jpeg,image/png,image/webp"><small>Choose a JPG, PNG or WebP image up to 5 MiB.</small></label><p id="profileImageStatus" role="status"></p></section>');
        const imageInput = body.querySelector('#profileImageUpload');
        imageInput.onchange = async () => {
          const file = imageInput.files[0];
          if (!file) return;
          const status = body.querySelector('#profileImageStatus');
          if (file.size > 5 * 1024 * 1024 || !['image/jpeg','image/png','image/webp'].includes(file.type)) {
            status.textContent = 'Choose a JPG, PNG or WebP image up to 5 MiB.';
            imageInput.value = '';
            return;
          }
          imageInput.disabled = true;
          status.textContent = 'Uploading image…';
          let bitmap;
          try {
            bitmap = await createImageBitmap(file);
            const canvas = document.createElement('canvas');
            canvas.width = canvas.height = 256;
            const context = canvas.getContext('2d');
            const side = Math.min(bitmap.width, bitmap.height);
            context.fillStyle = '#fff';
            context.fillRect(0,0,256,256);
            context.drawImage(bitmap,(bitmap.width-side)/2,(bitmap.height-side)/2,side,side,0,0,256,256);
            const response = await fetch('/auth/profile-image', {method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({image:canvas.toDataURL('image/jpeg',0.85)})});
            const data = await response.json();
            if (!response.ok) throw new Error(typeof data.detail === 'string' ? data.detail : 'Could not upload image.');
            user.profile_image = data.profile_image;
            renderAvatar();
            status.textContent = 'Profile image updated.';
          } catch (error) { status.textContent = error.message || 'Could not upload image.'; }
          finally { bitmap?.close(); imageInput.disabled = false; imageInput.value = ''; }
        };
        const signOutButton = document.createElement('button');
        signOutButton.type = 'button';
        signOutButton.className = 'secondary-btn';
        signOutButton.textContent = 'Sign out';
        signOutButton.onclick = async () => { await fetch('/auth/logout', {method:'POST'}); window.location.replace('/login'); };
        const profileActions = document.createElement('div');
        profileActions.className = 'profile-actions';
        const saveAccount = form.querySelector('button[type="submit"]');
        saveAccount.before(profileActions);
        profileActions.append(signOutButton, saveAccount);
        form.elements.display_name.value = window.authUser.display_name;
        form.elements.email.value = window.authUser.email;
        modal.classList.remove('hidden');
        form.onsubmit = async submitEvent => {
          submitEvent.preventDefault();
          const status = form.querySelector('#accountSettingsStatus');
          const values = Object.fromEntries(new FormData(form));
          if (values.new_password !== values.confirm_password) { status.textContent = 'New passwords do not match.'; return; }
          delete values.confirm_password;
          if (!values.new_password) delete values.new_password;
          const button = form.querySelector('button[type="submit"]');
          button.disabled = true;
          status.textContent = 'Saving changes…';
          try {
            const response = await fetch('/auth/account', {method:'PUT', headers:{'Content-Type':'application/json'}, body:JSON.stringify(values)});
            const data = await response.json();
            if (!response.ok) throw new Error(typeof data.detail === 'string' ? data.detail : 'Could not update account.');
            Object.assign(user, data.user);
            if (profile) {
              profile.querySelector('b').textContent = user.display_name;
              renderAvatar();
            }
            form.elements.current_password.value = '';
            form.elements.new_password.value = '';
            form.elements.confirm_password.value = '';
            document.dispatchEvent(new CustomEvent('authuserchange', {detail:{user}}));
            status.textContent = 'Account updated.';
            modal.classList.add('hidden');
          } catch (error) { status.textContent = error.message; }
          finally { button.disabled = false; }
        };
      };
      const adminsLink = document.createElement('a');
      adminsLink.id = 'administratorsNav';
      adminsLink.href = '#administrators';
      adminsLink.innerHTML = '<svg class="ui-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="m12 3 8 3v5c0 5-4 8-8 10-4-2-8-5-8-10V6l8-3Z"/><path d="m8 12 3 3 5-6"/></svg><span>Administrators</span>';
      navigation.append(adminsLink);
      adminsLink.onclick = async event => {
        event.preventDefault();
        const modal = document.querySelector('#utilityModal');
        const body = document.querySelector('#utilityBody');
        modal.classList.remove('capturer-management-modal');
        document.body.classList.remove('capturer-management-view');
        document.querySelector('#utilityTitle').textContent = 'Administrators';
        document.querySelector('#utilityLabel').textContent = 'USER MANAGEMENT';
        body.innerHTML = '<p>Loading administrators…</p>';
        modal.classList.remove('hidden');
        try {
          body.innerHTML = `<p>Administrators have full access to datasets and account management.</p><div class="administrator-columns"><section class="administrator-create"><h3>Add administrator</h3><form id="adminCreateForm" class="dataset-builder"><label>Full name<input name="display_name" required minlength="2" maxlength="100" autocomplete="name"></label><label>Email address<input name="email" type="email" required maxlength="254" autocomplete="email"></label><label>Password<input name="password" type="password" required minlength="14" maxlength="256" autocomplete="new-password"><small>At least 14 characters</small></label><button class="primary-btn" type="submit">Create administrator</button><p role="status" id="adminCreateStatus"></p></form></section><section class="administrator-directory" aria-labelledby="administratorListTitle"><h3 id="administratorListTitle">Administrators</h3><p class="administrator-presence-note">Online means active in the last 3 minutes. Times are shown in South African time.</p><p id="administratorListStatus" role="status"></p><div id="administratorList"></div></section></div>`;
          const list = body.querySelector('#administratorList');
          const listStatus = body.querySelector('#administratorListStatus');
          const escape = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
          const lastSeen = value => {
            if (!value) return 'Never signed in';
            const date = new Date(value);
            return Number.isNaN(date.getTime()) ? 'Not recorded' : date.toLocaleString('en-ZA', {timeZone:'Africa/Johannesburg',day:'2-digit',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'});
          };
          let refreshing = false;
          const refreshAdministrators = async () => {
            if (refreshing || !list.isConnected || modal.classList.contains('hidden')) return;
            refreshing = true;
            try {
              const response = await fetch('/auth/users', {cache:'no-store'});
              const users = await response.json();
              if (!response.ok) throw Error(typeof users.detail === 'string' ? users.detail : 'Could not load administrators.');
              if (!list.isConnected) return;
              const administrators = users.filter(account => account.role === 'admin');
              body.querySelector('#administratorListTitle').textContent = `Administrators (${administrators.length})`;
              list.innerHTML = administrators.map(account => {
                const available = account.presence_available !== false;
                const state = !account.active ? 'Inactive' : !available ? 'Status unavailable' : account.is_online ? 'Online' : 'Offline';
                const initials = (account.display_name || account.email || '?').trim().split(/\s+/).map(part => part[0]).join('').slice(0, 2).toUpperCase();
                const photo = typeof account.profile_image === 'string' && account.profile_image.startsWith('data:image/jpeg;base64,')
                  ? `<img src="${escape(account.profile_image)}" alt="" loading="lazy">` : escape(initials);
                return `<article class="administrator-entry"><div class="administrator-entry-heading"><div class="administrator-identity"><span class="administrator-avatar" aria-hidden="true">${photo}</span><strong>${escape(account.display_name)}</strong></div><span class="administrator-presence ${account.is_online ? 'is-online' : ''}"><i aria-hidden="true"></i>${state}</span></div><p class="administrator-email">${escape(account.email)}</p><small>Last online: ${escape(available ? lastSeen(account.last_seen_at) : 'Not recorded')}</small>${user.is_superuser && !account.is_superuser && account.id !== user.id ? `<button type="button" class="text-link administrator-delete" data-admin-id="${escape(account.id)}" data-admin-name="${escape(account.display_name || account.email)}">Delete administrator</button>` : ''}</article>`;
              }).join('') || '<p>No administrators found.</p>';
              listStatus.textContent = '';
            } catch (error) { if (list.isConnected) listStatus.textContent = error.message; }
            finally { refreshing = false; }
          };
          listStatus.textContent = 'Loading administrators…';
          refreshAdministrators();
          const presenceTimer = setInterval(() => {
            if (!list.isConnected || modal.classList.contains('hidden')) { clearInterval(presenceTimer); return; }
            if (document.visibilityState === 'visible') refreshAdministrators();
          }, 30000);
          list.addEventListener('click', async event => {
            const button = event.target.closest('[data-admin-id]');
            if (!button || button.disabled) return;
            button.disabled = true;
            try {
              const message = `Delete administrator ${button.dataset.adminName}? Their access will be removed. Stored records will be kept.`;
              const accepted = window.confirmActionInPage
                ? await window.confirmActionInPage(message, 'Delete administrator')
                : window.confirm(message);
              if (!accepted) return;
              const response = await fetch(`/auth/admins/${encodeURIComponent(button.dataset.adminId)}`, {method:'DELETE'});
              const result = await response.json();
              if (!response.ok) throw Error(typeof result.detail === 'string' ? result.detail : 'Could not delete administrator.');
              await refreshAdministrators();
            } catch (error) { listStatus.textContent = error.message; }
            finally { button.disabled = false; }
          });
          const form = body.querySelector('#adminCreateForm');
          form.onsubmit = async submitEvent => {
            submitEvent.preventDefault();
            if (!form.reportValidity()) return;
            const button = form.querySelector('button');
            const status = form.querySelector('#adminCreateStatus');
            button.disabled = true;
            status.textContent = 'Creating administrator…';
            try {
              const result = await fetch('/auth/admins', {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(Object.fromEntries(new FormData(form)))});
              const data = await result.json();
              if (!result.ok) throw new Error(typeof data.detail === 'string' ? data.detail : 'Could not create administrator.');
              form.reset();
              status.textContent = 'Administrator created. They can now sign in.';
              await refreshAdministrators();
            } catch (error) { status.textContent = error.message; }
            finally { button.disabled = false; }
          };
        } catch (error) { body.textContent = error.message; }
      };
      navigation.append(link);
      const keepLast = new MutationObserver(() => {
        if (navigation.lastElementChild !== link) navigation.append(link);
      });
      keepLast.observe(navigation, { childList: true });
      link.onclick = async event => {
        event.preventDefault();
        const modal = document.querySelector('#utilityModal'), body = document.querySelector('#utilityBody');
        modal.classList.add('capturer-management-modal');
        document.body.classList.add('capturer-management-view');
        const leaveCapturerView = () => { modal.classList.remove('capturer-management-modal'); document.body.classList.remove('capturer-management-view'); };
        modal.querySelector('#utilityClose')?.addEventListener('click', leaveCapturerView, { once: true });
        modal.querySelector('.modal-backdrop')?.addEventListener('click', leaveCapturerView, { once: true });
        document.querySelector('#utilityLabel').textContent = 'USER MANAGEMENT';
        document.querySelector('#utilityTitle').textContent = 'Data capturer dashboard';
        body.innerHTML = '<p>Loading users and datasets…</p>'; modal.classList.remove('hidden');
        try {
          const [dashboardResponse, datasetsResponse] = await Promise.all([fetch('/auth/capture-dashboard', {cache:'no-store'}), fetch('/api/datasets', {cache:'no-store'})]);
          if (!dashboardResponse.ok || !datasetsResponse.ok) throw new Error('Could not load current users and datasets.');
          const capturers = await dashboardResponse.json(), datasets = await datasetsResponse.json();
          const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
          const date = value => value ? new Date(value).toLocaleString('en-ZA', {dateStyle:'medium', timeStyle:'short'}) : 'No records yet';
          body.innerHTML = `<div class="capturer-dashboard-toolbar"><label>Search data capturers<input id="capturerDashboardSearch" type="search" placeholder="Search any field"></label><span id="capturerDashboardCount">${capturers.length.toLocaleString()} data capturer${capturers.length===1?'':'s'} · ${capturers.reduce((sum,item)=>sum+Number(item.total_records||0),0).toLocaleString()} records</span><button type="button" class="secondary-btn" id="showCapturerCreate">+ Add data capturer</button></div><form id="capturerCreateForm" class="capturer-create" autocomplete="off" hidden><label>Full name<input name="display_name" required minlength="2" autocomplete="off"></label><label>Email address<input name="email" type="email" required autocomplete="off"></label><label>Temporary password<input name="password" type="password" required minlength="14" autocomplete="new-password"><small>At least 14 characters</small></label><fieldset class="dataset-assignments"><legend>Assigned datasets</legend><div>${datasets.map(item => `<label><input type="checkbox" name="assigned_dataset_ids" value="${esc(item.id)}"> ${esc(item.name)}</label>`).join('')}</div></fieldset><button class="primary-btn" type="submit">Create data capturer</button><button class="secondary-btn" type="button" id="cancelCapturerCreate">Cancel</button><p id="capturerCreateStatus" role="status"></p></form><section class="capturer-dashboard"><div class="capturer-dashboard-table"><table><thead><tr><th>DATA CAPTURER</th><th>ASSIGNED DATASETS</th><th>TOTAL RECORDS</th><th>DRAFTS</th><th>SUBMITTED</th><th>LAST CAPTURE</th><th>ACTIONS</th></tr></thead><tbody>${capturers.map(item=>`<tr data-capturer-row data-search="${esc([item.display_name,item.email,item.dataset_name,item.total_records,item.draft_records,item.submitted_records].join(' ').toLowerCase())}"><td><b>${esc(item.display_name)}</b><small>${esc(item.email)}</small></td><td>${esc(item.dataset_name||'Not assigned')}</td><td>${Number(item.total_records||0).toLocaleString()}</td><td>${Number(item.draft_records||0).toLocaleString()}</td><td>${Number(item.submitted_records||0).toLocaleString()}</td><td>${esc(date(item.last_capture_at))}</td><td><button type="button" class="secondary-btn" data-edit-capturer="${item.id}">Manage datasets</button><button type="button" class="secondary-btn" data-view-capturer="${item.id}">View records</button></td></tr>`).join('')||'<tr><td colspan="7">No data capturers created yet.</td></tr>'}</tbody></table></div></section>`;
          const createForm = document.querySelector('#capturerCreateForm');
          document.querySelector('#showCapturerCreate').onclick = async event => {
            const button = event.currentTarget;
            button.disabled = true;
            try {
              const response = await fetch('/api/datasets', {cache:'no-store'});
              if (!response.ok) throw new Error('Could not load available datasets. Try again.');
              const available = await response.json();
              datasets.splice(0, datasets.length, ...available);
              createForm.querySelector('.dataset-assignments > div').innerHTML = available.map(item => `<label><input type="checkbox" name="assigned_dataset_ids" value="${esc(item.id)}"> ${esc(item.name)}</label>`).join('') || '<p>No datasets available. Create a dataset first.</p>';
              createForm.querySelector('button[type="submit"]').disabled = !available.length;
              createForm.hidden = false;
              button.hidden = true;
              createForm.elements.display_name.focus();
            } catch (error) {
              createForm.hidden = false;
              createForm.querySelector('.dataset-assignments > div').replaceChildren();
              createForm.querySelector('button[type="submit"]').disabled = true;
              createForm.querySelector('#capturerCreateStatus').textContent = error.message;
            } finally { button.disabled = false; }
          };
          document.querySelector('#cancelCapturerCreate').onclick = () => { createForm.hidden = true; document.querySelector('#showCapturerCreate').hidden = false; };
          document.querySelector('#capturerDashboardSearch').oninput = searchEvent => {
            const term = searchEvent.target.value.trim().toLowerCase(); let visible = 0;
            body.querySelectorAll('[data-capturer-row]').forEach(row => { const match = row.dataset.search.includes(term); row.hidden = !match; if(match) visible++; });
            document.querySelector('#capturerDashboardCount').textContent = `${visible.toLocaleString()} matching / ${capturers.length.toLocaleString()} total data capturers`;
          };
          document.querySelector('#capturerCreateForm').onsubmit = async submitEvent => {
            submitEvent.preventDefault(); const button = submitEvent.submitter; button.disabled = true;
            const formData = new FormData(submitEvent.target), payload = Object.fromEntries(formData);
            payload.assigned_dataset_ids = formData.getAll('assigned_dataset_ids');
            if (!payload.assigned_dataset_ids.length) { document.querySelector('#capturerCreateStatus').textContent = 'Select at least one dataset.'; button.disabled = false; return; }
            const createResponse = await fetch('/auth/users', {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(payload)});
            const result = await createResponse.json();
            document.querySelector('#capturerCreateStatus').textContent = createResponse.ok ? 'Data capturer created.' : (result.detail || 'Could not create user');
            if (createResponse.ok) setTimeout(() => link.click(), 500); else button.disabled = false;
          };
          body.querySelectorAll('[data-edit-capturer]').forEach(button => button.onclick = async () => {
            const target = capturers.find(item => String(item.id) === button.dataset.editCapturer);
            if (!target) return;
            button.disabled = true;
            try {
              const response = await fetch('/api/datasets', {cache:'no-store'});
              const latestDatasets = await response.json();
              if (!response.ok) throw Error(latestDatasets.detail || 'Could not load the current dataset list');
              datasets.splice(0, datasets.length, ...latestDatasets);
            } catch (error) {
              window.alert(error.message);
              button.disabled = false;
              return;
            }
            button.disabled = false;
            document.querySelector('#utilityTitle').textContent = `Datasets for ${target.display_name}`;
            body.innerHTML = `<button type="button" id="capturerAssignmentsBack" class="secondary-btn">Back to dashboard</button><p class="assignment-help">Choose the datasets this data capturer should be able to access. They can switch between assigned datasets when entering records.</p><form id="capturerAssignmentsForm" class="capturer-create"><fieldset class="dataset-assignments"><legend>Assigned datasets</legend><div>${datasets.map(item => `<label><input type="checkbox" name="assigned_dataset_ids" value="${esc(item.id)}" ${(target.assigned_dataset_ids||[target.assigned_dataset_id]).includes(item.id)?'checked':''}> <span>${esc(item.name)}</span></label>`).join('')}</div></fieldset><button class="primary-btn" type="submit">Save assignments</button><p id="capturerAssignmentsStatus" role="status"></p></form>`;
            document.querySelector('#capturerAssignmentsBack').onclick = () => link.click();
            document.querySelector('#capturerAssignmentsForm').onsubmit = async event => {
              event.preventDefault();
              const formData = new FormData(event.currentTarget), assigned_dataset_ids = formData.getAll('assigned_dataset_ids');
              const saveButton = event.submitter; saveButton.disabled = true;
              if (!assigned_dataset_ids.length) { document.querySelector('#capturerAssignmentsStatus').textContent = 'Select at least one dataset.'; saveButton.disabled = false; return; }
              try {
                const response = await fetch(`/auth/users/${target.id}/datasets`, {method:'PUT', headers:{'Content-Type':'application/json'}, body:JSON.stringify({assigned_dataset_ids})});
                const result = await response.json();
                if (!response.ok) throw Error(result.detail || 'Could not save dataset assignments');
                document.querySelector('#capturerAssignmentsStatus').textContent = 'Dataset assignments saved.';
                setTimeout(() => link.click(), 400);
              } catch (error) { document.querySelector('#capturerAssignmentsStatus').textContent = error.message; saveButton.disabled = false; }
            };
          });
          body.querySelectorAll('[data-view-capturer]').forEach(button => button.onclick = async () => {
            button.disabled = true;
            const response = await fetch(`/auth/users/${button.dataset.viewCapturer}/captured-records`);
            const data = await response.json();
            if (!response.ok) { button.disabled = false; return; }
            document.querySelector('#utilityTitle').textContent = `${data.capturer.display_name}'s records`;
            body.innerHTML = `<button type="button" id="captureDashboardBack">Back to dashboard</button><div class="capturer-record-summary"><b>${data.records.length.toLocaleString()} captured records</b><span>${esc(capturers.find(item=>item.id===data.capturer.id)?.dataset_name||'Assigned dataset')}</span></div><div class="capturer-dashboard-table"><table><thead><tr><th>LEARNER</th><th>ID NUMBER</th><th>SESSION</th><th>PROVINCE</th><th>CAPTURED</th><th>STATUS</th><th></th></tr></thead><tbody>${data.records.map(record=>`<tr><td>${esc([record.learner_name,record.learner_surname].filter(Boolean).join(' ')||'Unnamed learner')}</td><td>${esc(record.id_number||'—')}</td><td>${esc(record.session_number||'—')}</td><td>${esc(record.province||'—')}</td><td>${esc(date(record.captured_at||record.submitted_at||record.session_date))}</td><td><span class="capture-status ${record.capture_status}">${esc(record.capture_status||'submitted')}</span></td><td><button type="button" class="text-link" data-open-captured-record="${record.id}" data-dataset-id="${esc(record.dataset_id||data.capturer.assigned_dataset_id)}" data-capturer-user-id="${data.capturer.id}">Open</button></td></tr>`).join('')||'<tr><td colspan="7">No records captured yet.</td></tr>'}</tbody></table></div>`;
            document.querySelector('#captureDashboardBack').onclick = () => link.click();
            body.querySelectorAll('[data-open-captured-record]').forEach(openButton => openButton.onclick = () => window.openRecordViewer?.(openButton.dataset.openCapturedRecord, openButton.dataset.datasetId, openButton.dataset.capturerUserId));
          });
        } catch { body.innerHTML = '<p role="alert">Could not load data capturers.</p>'; }
      };
    });
  }
  document.body.classList.remove('auth-pending');
})().catch(error => {
  console.error('Could not initialize the signed-in page', error);
  document.body.classList.remove('auth-pending');
});
