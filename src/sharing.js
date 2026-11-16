import {t, categoryLabel, locale} from './i18n.js';
import {currencies, expenseCategories, incomeCategories, toMinor, localDate} from './finance.js';

const errorMessages = {
  sharing_sign_in:'Обмен записями доступен после входа',
  sharing_choose_username:'Сначала задай своё имя пользователя',
  sharing_invalid_username:'Укажи имя пользователя из 3–24 латинских букв, цифр или подчёркиваний',
  sharing_username_taken:'Имя пользователя уже занято',
  sharing_recipient_missing:'Получатель с таким именем не найден',
  sharing_self:'Нельзя отправить запись себе',
  sharing_pending_limit:'У тебя уже есть ожидающая запись для этого получателя. Попробуй позже.',
  sharing_rate_limit:'Слишком много отправленных записей. Попробуй позже.',
  sharing_invalid_entry:'Недопустимые данные записи',
  sharing_unavailable:'Запись уже обработана или недоступна',
  sharing_account:'Выбери активный счёт в валюте записи'
};
const kinds = {expense:'Расход',income:'Доход'};
const statuses = {pending:'Ожидает ответа',accepted:'Принята',declined:'Отклонена'};
export const sharingButton = state => state.demo ? '' :
  `<button type="button" class="secondary sharing-button" id="open-sharing">${t('Отправить транзакцию')}</button>`;

export function bindSharing({db,state,openModal,submit,toast,ensureUser,activeAccounts,esc,money,load}) {
  const button = document.querySelector('#open-sharing');
  if (!button) return;
  button.onclick = () => {
    const uid = state.user?.id;
    if (!uid || state.demo) return;
    openModal(t('Отправить транзакцию'), '<div id="sharing-content"></div>');
    const content = document.querySelector('#sharing-content');
    const current = () => content.isConnected && content.closest('dialog').open && state.user?.id===uid && !state.demo;
    const rpc = async (name,args) => {
      ensureUser(uid);
      const {data,error} = await db.rpc(name,args);
      ensureUser(uid);
      if (error) throw Error(errorMessages[error.message] || 'Не удалось выполнить действие');
      return data;
    };
    function record(row, incoming) {
      const date = new Date(row.occurred_on+'T12:00:00').toLocaleDateString(locale());
      const accounts = activeAccounts().filter(account=>account.currency===row.currency);
      const options = accounts.map(account=>`<option value="${esc(account.id)}">${esc(account.name)}</option>`).join('');
      const actions = incoming && row.status==='pending' ? `<form class="sharing-response" data-entry="${esc(row.id)}">
        ${options ? `<label>${t('Счёт')}<select name="account" required><option value="">${t('Выбери счёт')}</option>${options}</select></label>` :
          `<p class="fine">${t('Добавь активный счёт в валюте записи, чтобы принять её.')}</p>`}
        <div class="form-error" role="alert"></div><div class="button-row">
          <button class="primary" type="submit" ${options?'':'disabled'}>${t('Принять')}</button>
          <button class="secondary" type="button" data-decline>${t('Отклонить')}</button>
        </div></form>` : '';
      return `<article class="shared-record"><b>@${esc(incoming?row.sender_username:row.recipient_username)} · ${money(row.amount_minor,row.currency)}</b>
        <p>${t(kinds[row.kind])} · ${esc(categoryLabel(row.category))} · ${date} · ${t(statuses[row.status])}</p>
        ${row.note?`<p class="shared-note">${esc(row.note)}</p>`:''}${actions}</article>`;
    }
    let refreshId = 0;
    async function refresh() {
      const id = ++refreshId;
      try {
        const [username,inbox,outbox] = await Promise.all([
          rpc('sharing_username',{}),
          db.from('shared_transactions').select('*').eq('recipient_id',uid).order('status',{ascending:false}).order('created_at',{ascending:false}).limit(50),
          db.from('shared_transactions').select('*').eq('sender_id',uid).order('created_at',{ascending:false}).limit(50)
        ]);
        if (!current() || id !== refreshId) return;
        if (inbox.error || outbox.error) throw Error();
        content.innerHTML = `<form id="sharing-profile">
          <label>${t('Имя пользователя')}<input name="username" value="${esc(username||'')}" autocomplete="off" required pattern="[A-Za-z0-9_]{3,24}" maxlength="24"></label>
          <p class="fine">${t('От 3 до 24 символов: латинские буквы, цифры и подчёркивание.')}</p>
          <div class="form-error" role="alert"></div><button class="secondary" type="submit">${t('Сохранить')}</button>
        </form>
        ${username ? `<form id="sharing-send">
          <h3>${t('Отправить запись')}</h3>
          <label>${t('Имя получателя')}<input name="recipient" placeholder="@username" autocomplete="off" maxlength="25" required></label>
          <div class="button-row"><button class="secondary" type="button" data-check-recipient>${t('Проверить получателя')}</button><span role="status" data-recipient-status></span></div>
          <label>${t('Запись для получателя')}<select name="kind"><option value="expense">${t('Расход')}</option><option value="income">${t('Доход')}</option></select></label>
          <div class="form-row"><label>${t('Сумма')}<input name="amount" inputmode="decimal" required></label>
            <label>${t('Валюта')}<select name="currency">${currencies.map(currency=>`<option>${currency}</option>`).join('')}</select></label></div>
          <label>${t('Категория')}<select name="category"></select></label>
          <label>${t('Дата')}<input name="date" type="date" value="${localDate()}" required></label>
          <label>${t('Заметка · необязательно')}<input name="note" maxlength="500"></label>
          <p class="fine">${t('Запись добавится получателю после подтверждения.')}</p>
          <div class="form-error" role="alert"></div><button class="primary" type="submit">${t('Отправить запись')}</button>
        </form>` : `<p class="fine">${t('Задай имя пользователя, чтобы отправлять и получать записи.')}</p>`}
        ${[[inbox.data,true,'Входящие'],[outbox.data,false,'Отправленные']].map(([rows,incoming,title])=>`
          <section class="shared-list"><h3>${t(title)}</h3>${rows.length?rows.map(row=>record(row,incoming)).join(''):`<p class="muted">${t('Нет записей')}</p>`}</section>
        `).join('')}`;
        const profile = content.querySelector('#sharing-profile');
        profile.onsubmit = event => {
          event.preventDefault();
          submit(profile,async()=>{
            await rpc('sharing_username',{new_username:profile.elements.username.value});
            if (current()) { toast(t('Имя пользователя сохранено')); await refresh(); }
          });
        };
        const send = content.querySelector('#sharing-send');
        if (send) {
          const recipient = send.elements.recipient;
          const status = send.querySelector('[data-recipient-status]');
          const check = send.querySelector('[data-check-recipient]');
          recipient.oninput = () => { status.textContent = ''; };
          check.onclick = async () => {
            const name = recipient.value.trim().replace(/^@/, '').toLowerCase();
            if (!/^[a-z0-9_]{3,24}$/.test(name)) {
              status.textContent = t(errorMessages.sharing_invalid_username);
              return;
            }
            const inputValue = recipient.value;
            check.disabled = true;
            try {
              const exists = await rpc('sharing_recipient_exists', {recipient: name});
              if (current() && recipient.value === inputValue) {
                status.textContent = exists ? t('Получатель найден') : t(errorMessages.sharing_recipient_missing);
              }
            } catch {
              if (current()) status.textContent = t('Не удалось выполнить действие');
            } finally {
              check.disabled = false;
            }
          };
          const updateCategories = () => {
            const categories = send.elements.kind.value==='income' ? incomeCategories : expenseCategories;
            send.elements.category.innerHTML = categories.map(category=>`<option value="${esc(category)}">${esc(categoryLabel(category))}</option>`).join('');
          };
          send.elements.kind.onchange = updateCategories;
          updateCategories();
          send.onsubmit = event => {
            event.preventDefault();
            submit(send,async()=>{
              const fields = new FormData(send);
              const amount = toMinor(fields.get('amount'));
              if (amount<=0) throw Error('Сумма должна быть больше нуля');
              await rpc('share_transaction',{
                recipient:fields.get('recipient').trim().replace(/^@/,''),
                entry_kind:fields.get('kind'), entry_currency:fields.get('currency'),
                entry_amount:amount, entry_category:fields.get('category'),
                entry_note:fields.get('note').trim(), entry_date:fields.get('date')
              });
              if (current()) { toast(t('Запись отправлена')); await refresh(); }
            });
          };
        }
        for (const form of content.querySelectorAll('.sharing-response')) {
          const decline = form.querySelector('[data-decline]');
          const respond = async accept => {
            const approve = form.querySelector('[type=submit]');
            const initiallyDisabled = approve.disabled;
            approve.disabled = decline.disabled = true;
            form.querySelector('.form-error').textContent = '';
            try {
              await rpc('respond_to_shared_transaction',{
                entry_id:form.dataset.entry, accept_entry:accept,
                target_account:accept ? form.elements.account?.value : null
              });
              if (current()) {
                toast(t(accept?'Запись принята':'Запись отклонена'));
                await refresh();
              }
              if (accept && state.user?.id===uid && !state.demo) await load();
            } catch(error) {
              form.querySelector('.form-error').textContent = t(error.message);
            } finally { approve.disabled=initiallyDisabled; decline.disabled=false; }
          };
          form.onsubmit = event => {event.preventDefault(); if (!decline.disabled) void respond(true);};
          decline.onclick = () => {void respond(false);};
        }
      } catch {
        if (current() && id === refreshId) content.textContent = t('Не удалось загрузить обмен записями. Попробуй ещё раз.');
      }
    }
    content.textContent = t('Загружаем список…');
    void refresh();
  };
}
