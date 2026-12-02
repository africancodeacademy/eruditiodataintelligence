const form = document.getElementById('loginForm');
const email = document.getElementById('email');
const password = document.getElementById('password');
const error = document.getElementById('error');
const submit = document.getElementById('submit');
const toggle = document.getElementById('togglePassword');
const displayName = document.getElementById('displayName');
let setupRequired = false;

fetch('/auth/status').then(response => response.json()).then(status => {
  setupRequired = Boolean(status.setup_required);
  if (!setupRequired) return;
  document.getElementById('formTitle').textContent = 'Create your account';
  document.getElementById('formIntro').textContent = 'Set up the administrator for Eruditio Data Intelligence';
  document.getElementById('nameField').hidden = false;
  displayName.required = true;
  password.minLength = 14;
  submit.textContent = 'Create account';
});

toggle.addEventListener('click', () => {
  const visible = password.type === 'text';
  password.type = visible ? 'password' : 'text';
  toggle.textContent = visible ? 'Show' : 'Hide';
  toggle.setAttribute('aria-label', visible ? 'Show password' : 'Hide password');
});

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  error.textContent = '';
  if (!form.reportValidity()) return;
  submit.disabled = true;
  submit.textContent = setupRequired ? 'Creating…' : 'Signing in…';
  try {
    const response = await fetch(setupRequired ? '/auth/setup' : '/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: email.value.trim(), password: password.value, display_name: displayName.value.trim() })
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(body.detail || 'Unable to sign in');
    if (setupRequired) {
      setupRequired = false;
      document.getElementById('formTitle').textContent = 'Account created';
      document.getElementById('formIntro').textContent = 'Your administrator account is ready. Sign in to continue.';
      document.getElementById('nameField').hidden = true;
      displayName.required = false;
      submit.textContent = 'Sign in';
      return;
    }
    window.location.replace('/');
  } catch (problem) {
    error.textContent = problem.message;
    password.focus();
  } finally {
    submit.disabled = false;
    submit.textContent = setupRequired ? 'Create account' : 'Sign in';
  }
});
