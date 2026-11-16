import {locale, t} from './i18n.js';

export const isFinanceOwner = state =>
  !state.demo && state.user?.id === 'd1264d8b-5415-4f93-9c6c-7af335290778';

export const canReadBackups = state =>
  isFinanceOwner(state) || (!state.demo && state.user?.app_metadata?.finance_role === 'moderator');

export const adminRoute = () => /^\/admin\/?$/.test(location.pathname);
const invitationCode = () => /^#invite=([a-f0-9]{32})$/i.exec(location.hash)?.[1]?.toLowerCase();

export function staffPanel(state) {
  if (!canReadBackups(state)) return `<section class="panel">
    ${invitationCode()?`<form id="redeem-moderator-invite">
      <div class="form-error" role="alert"></div>
      <button type="submit" class="primary">${t('Принять приглашение модератора')}</button>
    </form>`:`<h2>${t('Доступ закрыт')}</h2>
      <p>${t('Панель доступна владельцу и модераторам.')}</p>`}
  </section>`;
  return `<div class="settings-grid">
    <section class="panel">
      <h2>${t('Статистика приложения')}</h2>
      <dl class="staff-stats" id="staff-overview" aria-live="polite"></dl>
    </section>
    <div class="staff-charts" id="staff-charts"></div>
    <section class="panel">
      <h2>${t('Резервные копии')}</h2>
      <p>${t('Один файл финансовых данных всех пользователей за день.')}</p>
      <button type="button" class="secondary" id="backups">${t('Посмотреть копии')}</button>
      <div id="backup-list" aria-live="polite"></div>
      <hr>
      <h3>${t('Копии перед удалением счетов')}</h3>
      <button type="button" class="secondary" id="deletion-copies">${t('Показать копии')}</button>
      <div id="deletion-list" aria-live="polite"></div>
    </section>
    ${isFinanceOwner(state) ? `<section class="panel">
      <h2>${t('Доступ модераторов')}</h2>
      <p>${t('Приглашение действует час и подходит только указанному аккаунту.')}</p>
      <form id="moderator-invite">
        <label>${t('Электронная почта')}<input name="email" type="email" required maxlength="254"></label>
        <div class="form-error" role="alert"></div>
        <div class="button-row">
          <button class="primary" type="submit" value="invite">${t('Создать приглашение')}</button>
          <button class="secondary" type="submit" value="revoke">${t('Отозвать доступ')}</button>
        </div>
      </form>
      <output class="staff-code" id="moderator-code" aria-live="polite"></output>
    </section>` : ''}
  </div>`;
}

function renderCharts(data, format, esc) {
  const days=data.daily??[];
  const date=new Intl.DateTimeFormat(locale(),{day:'numeric',month:'short',timeZone:'UTC'});
  const dailyRows=key=>days.map(row=>[date.format(new Date(row.day+'T12:00:00Z')),row[key]]);
  const kindNames={income:'Доходы',expense:'Расходы',transfer:'Переводы'};
  const charts=[
    ['Регистрации за 30 дней',dailyRows('registrations')],
    ['Операции за 30 дней',dailyRows('operations')],
    ['Операции по типам за 30 дней',Object.entries(data.kinds??{}).map(([key,value])=>[t(kindNames[key]),value])],
    ['Счета по валютам',(data.currencies??[]).map(row=>[row.currency,row.accounts])],
  ];
  return charts.map(([heading,rows],index)=>{
    const max=Math.max(1,...rows.map(([,count])=>count));
    return `<section class="panel"><h2>${t(heading)}</h2>
      ${rows.some(([,count])=>count>0)?`<ul class="${index<2?'staff-timeline':'staff-bars'}" aria-label="${t(heading)}">
        ${rows.map(([label,count])=>`<li title="${esc(label)} · ${format.format(count)}">
          <span>${esc(label)}</span><strong>${format.format(count)}</strong>
          <meter aria-hidden="true" max="${max}" value="${Number(count)}"></meter>
        </li>`).join('')}
      </ul>`:`<p class="fine">${t('За этот период нет данных.')}</p>`}
    </section>`;
  }).join('');
}

export function bindStaff({db, state, render, toast, ensureUser, esc}) {
  const id = state.user?.id;
  const overview = document.querySelector('#staff-overview');
  if (overview && canReadBackups(state)) {
    overview.textContent = t('Загружаем список…');
    void (async () => {
      try {
        const {data, error} = await db.rpc('finance_staff_overview');
        ensureUser(id);
        if (error) throw error;
        const format = new Intl.NumberFormat(locale());
        const metrics = [
          ['Пользователи', data.users], ['Счета', data.accounts], ['Операции', data.operations],
          ['Новые операции за 7 дней', data.recentOperations], ['Модераторы', data.moderators],
        ];
        if (overview.isConnected) {
          overview.innerHTML = metrics.map(([label,value]) =>
            `<div><dt>${esc(t(label))}</dt><dd>${format.format(value)}</dd></div>`).join('');
          document.querySelector('#staff-charts').innerHTML=renderCharts(data,format,esc);
        }
      } catch {
        if (overview.isConnected) overview.textContent = t('Не удалось загрузить статистику');
      }
    })();
  }

  const invite = document.querySelector('#moderator-invite');
  if (invite) invite.onsubmit = async event => {
    event.preventDefault();
    const email = invite.elements.email.value.trim();
    const revoke = event.submitter?.value === 'revoke';
    if (revoke && !confirm(t('Отозвать доступ модератора?'))) return;
    const errorLine = invite.querySelector('.form-error');
    const output = document.querySelector('#moderator-code');
    errorLine.textContent = '';
    output.textContent = '';
    const buttons = [...invite.querySelectorAll('button')];
    buttons.forEach(button => button.disabled = true);
    try {
      const {data,error} = await db.rpc('finance_moderator_invite', {email,revoke_access:revoke});
      ensureUser(id);
      if (error) throw error;
      if (output.isConnected) output.textContent = revoke ? t('Доступ отозван') : new URL('/admin#invite='+data,location.origin).href;
    } catch {
      errorLine.textContent = t('Проверь адрес подтверждённого аккаунта.');
    } finally {
      buttons.forEach(button => button.disabled = false);
    }
  };

  const redeem = document.querySelector('#redeem-moderator-invite');
  if (redeem) redeem.onsubmit = async event => {
    event.preventDefault();
    const code = invitationCode();
    if (!code) return;
    const errorLine = redeem.querySelector('.form-error');
    const button = redeem.querySelector('button');
    errorLine.textContent = '';
    button.disabled = true;
    try {
      const result = await db.rpc('finance_accept_moderator_invite', {code});
      ensureUser(id);
      if (result.error) throw result.error;
      if (!result.data) {
        errorLine.textContent = t('Код недействителен или истёк.');
        return;
      }
      const {data,error} = await db.auth.refreshSession();
      ensureUser(id);
      if (error || data.user?.id !== id) throw error ?? Error('Session changed');
      state.user = data.user;
      history.replaceState(null,'','/admin');
      render();
      toast(t('Доступ модератора открыт'));
    } catch {
      errorLine.textContent = t('Не удалось активировать приглашение. Обнови страницу и проверь доступ.');
    } finally {
      button.disabled = false;
    }
  };
}
