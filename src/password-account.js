import {t} from './i18n.js';

const loginPattern = '[A-Za-z0-9_]{3,24}';
const flags = {
  register: 'Регистрация по логину',
  login: 'Войти по логину',
  recover: 'Восстановить доступ по коду',
  renew: 'Сменить код восстановления',
};
const responses = {
  invalid: 'Проверь поля. Пароль должен быть не длиннее 72 байт.',
  register: 'Не удалось создать аккаунт. Попробуй другой логин и пароль.',
  login: 'Неверный логин или пароль.',
  recovery: 'Логин или код восстановления недействителен.',
  weak: 'Выбери более надёжный пароль. Код восстановления ещё действует.',
  rate: 'Слишком много попыток. Попробуй позже.',
  unavailable: 'Не удалось выполнить запрос. Попробуй позже.',
};

export function passwordAccountControls() {
  return `<div class="password-account-actions">
    <button type="button" class="secondary wide" data-password-account="register">${t(flags.register)}</button>
    <button type="button" class="text-btn" data-password-account="login">${t(flags.login)}</button>
    <button type="button" class="text-btn" data-password-account="recover">${t(flags.recover)}</button>
  </div>`;
}

export function bindPasswordAccount({db, url, key, openModal, toast, esc, state, onLogin}) {
  for (const button of document.querySelectorAll('[data-password-account]')) {
    button.onclick = () => {
      const action = button.dataset.passwordAccount;
      openForm(action,action==='renew'?(state.user?.app_metadata?.finances_login??''):'');
    };
  }

  function openForm(action, preset = '') {
    const newPassword = action==='register' || action==='recover';
    const recoveryField = action==='recover' ? `<label>${t('Код восстановления')}
      <input name="code" required autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="47">
    </label>` : '';
    openModal(t(flags[action]),`<form id="password-account-form">
      <label>${t('Логин')}<input name="login" value="${esc(preset)}" required pattern="${loginPattern}"
        maxlength="24" autocomplete="username" autocapitalize="off" spellcheck="false"></label>
      ${action==='register'?`<p class="fine">${t('От 3 до 24 символов: латинские буквы, цифры и подчёркивание.')}</p>`:''}
      ${recoveryField}
      <label>${t(newPassword?'Новый пароль':'Пароль')}<input name="password" type="password" required
        minlength="${newPassword?8:1}" maxlength="72" autocomplete="${newPassword?'new-password':'current-password'}"></label>
      ${newPassword?`<label>${t('Повтори пароль')}<input name="confirmation" type="password" required
        minlength="8" maxlength="72" autocomplete="new-password"></label>`:''}
      ${action==='renew'?`<p class="fine">${t('После смены старый код перестанет действовать.')}</p>`:''}
      <div class="form-error" role="alert"></div>
      <button class="primary wide" type="submit">${t(flags[action])}</button>
    </form>`);
    const form = document.querySelector('#password-account-form');
    const owner = state.user?.id;
    const current = () => form.isConnected && form.closest('dialog').open && state.user?.id===owner;
    form.onsubmit = async event => {
      event.preventDefault();
      const submit = form.querySelector('button[type="submit"]');
      const errorLine = form.querySelector('.form-error');
      const login = form.elements.login.value.trim().toLowerCase();
      const password = form.elements.password.value;
      const code = form.elements.code?.value.replace(/[\s-]/g,'').toLowerCase();
      if (newPassword && password!==form.elements.confirmation.value) {
        errorLine.textContent = t('Пароли не совпадают');
        return;
      }
      submit.disabled = true;
      errorLine.textContent = '';
      try {
        const response = await fetch(url+'/functions/v1/password-account',{
          method:'POST',headers:{apikey:key,'Content-Type':'application/json'},
          body:JSON.stringify({action,login,password,code}),
        });
        const result = await response.json();
        if (!current()) return;
        if (!response.ok) {
          errorLine.textContent = t(responses[result.error]??responses.unavailable);
          return;
        }
        if (result.recoveryCode) {
          showRecoveryCode(result.recoveryCode,login,action==='register');
        } else if (action==='recover') {
          openForm('login',login);
          toast(t('Пароль изменён. После входа создай новый код восстановления.'));
        } else if (action==='login') {
          await onLogin(result);
        }
      } catch {
        if (current()) errorLine.textContent = t(responses.unavailable);
      } finally {
        submit.disabled = false;
      }
    };
  }

  function showRecoveryCode(code, login, continueToLogin) {
    if (!/^[a-f0-9]{32}$/.test(code)) throw Error('Invalid recovery response');
    const display = code.match(/.{4}/g).join('-');
    openModal(t('Сохрани код восстановления'),`<p>${t('Код показывается один раз. Сохрани его в менеджере паролей или запиши в безопасном месте.')}</p>
      <p class="muted">${t('Логин')}: <strong>${esc(login)}</strong></p>
      <output class="staff-code">${esc(display)}</output>
      <div class="button-row">
        <button class="secondary" id="copy-password-recovery" type="button">${t('Скопировать код')}</button>
        ${continueToLogin?`<button class="primary" id="continue-password-login" type="button">${t('Код сохранён. Войти')}</button>`:''}
      </div>`);
    document.querySelector('#copy-password-recovery').onclick = async () => {
      try {
        await navigator.clipboard.writeText(display);
        toast(t('Код скопирован'));
      } catch {
        toast(t('Выдели и скопируй код вручную.'),true);
      }
    };
    document.querySelector('#continue-password-login')?.addEventListener('click',()=>openForm('login',login));
    const recoveryOutput = document.querySelector('dialog .staff-code');
    recoveryOutput?.closest('dialog').addEventListener('close',()=>{recoveryOutput.textContent='';},{once:true});
  }
}
