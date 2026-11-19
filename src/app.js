import {syncAdvertisement} from './advertising.js';
import {t, categoryLabel, locale, currentLanguage, languages, setLanguage, isKnownMessage} from './i18n.js';
import {bindPasswordAccount} from './password-account.js';
import {reportsPanel} from './reports.js';
import {categoryGroups, categorySearchText} from './categories.js';
import {adminRoute, bindStaff, canReadBackups, staffPanel} from './staff.js';
import {bindCurrencyField, currencyField, currencySwitcher} from './currency-picker.js';
import {bindSharing, sharingButton} from './sharing.js';
import {parseConfirmationToken} from './auth.js';
import {createClient} from '@supabase/supabase-js';
import {createElement,House,ArrowLeftRight,Wallet,Settings,Plus,ArrowUpRight,ArrowDownLeft,ChevronLeft,ChevronRight,X,LogOut,Download,Search,Pencil,Trash2,ArrowRight,ShieldCheck,ChartColumn,Utensils,Car,ShoppingBag,Ellipsis,Check,Eye,Mail,Lock,Repeat} from 'lucide';
import {toMinor,balance,summary,money as formatMoney,localDate,expenseCategories,incomeCategories,previousMonth,expenseTrend,budgetStatus, monthlyActivity} from './finance.js';
const URL='https://gzddhjuixuklmhcahdcl.supabase.co';
const PUBLIC_KEY='sb_publishable_UC_6_zeaLsEDQ83MOj05cg_9j2XO8bo';
const db=createClient(URL,PUBLIC_KEY);
const telegramApp = window.Telegram?.WebApp;
if (telegramApp?.initData) {
  document.documentElement.classList.add('telegram-web-app');
  telegramApp.ready();
  telegramApp.expand();
}
const icons={home:House,operations:ArrowLeftRight,accounts:Wallet,settings:Settings,plus:Plus,up:ArrowUpRight,down:ArrowDownLeft,left:ChevronLeft,right:ChevronRight,x:X,logout:LogOut,download:Download,search:Search,edit:Pencil,delete:Trash2,arrow:ArrowRight,shield:ShieldCheck,chart:ChartColumn,reports:ChartColumn,food:Utensils,car:Car,bag:ShoppingBag,other:Ellipsis,check:Check,eye:Eye,mail:Mail,lock:Lock,transfer:Repeat};
const iconCache=new Map();
const icon=(name,size=20)=>{const key=name+size;if(!iconCache.has(key))iconCache.set(key,createElement(icons[name]||Ellipsis,{width:size,height:size,'stroke-width':1.7,'aria-hidden':'true'}).outerHTML);return iconCache.get(key);};
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let state={user:null,demo:false,page:'home',currency:'UZS',month:localDate().slice(0,7),accounts:[],operations:[],search:'',accountFilter:'',kindFilter:'',categoryFilter:'',showArchived:false,deletionBackups:[],budgets:[],dateRange:'month',customPeriod:null,operationLimit:50};
const money = (amount, currency) => formatMoney(amount, currency, currentLanguage());
const brandMark='<img class="brand-mark" src="/logo.svg" width="30" height="30" alt="">';
function profileInitials() {
  if (state.demo) return t('Д');
  const profile = state.user?.user_metadata;
  const name = profile?.full_name || profile?.name || state.user?.email?.split('@')[0] || 'MF';
  const parts = String(name).trim().split(/[\s._-]+/u).filter(Boolean);
  const initials = parts.length > 1 ? parts.slice(0,2).map(part=>Array.from(part)[0]).join('') :
    Array.from(parts[0] || 'MF').slice(0,2).join('');
  return esc(initials.toLocaleUpperCase());
}
function languageButton(){
  return `<select class="language-toggle" id="language-toggle" aria-label="${t('Язык')}">${Object.entries(languages).map(([code,info])=>`<option value="${code}" lang="${code}" ${currentLanguage()===code?'selected':''}>${info.name}</option>`).join('')}</select>`;
}
function bindLanguage(){
  document.querySelector('#language-toggle')?.addEventListener('change',event=>{
    setLanguage(event.target.value);
    render();
    document.querySelector('#language-toggle')?.focus();
  });
}
const app=document.querySelector('#app'),modal=document.querySelector('#modal');
let toastTimer;
let renderedView;
function clearToast(){clearTimeout(toastTimer);const el=document.querySelector('#toast');el.className='';el.textContent='';}
let continueOperationAfterAccount=false;
let loadSequence=0;
function toast(text,error=false){const el=document.querySelector('#toast');el.textContent=text;el.className='visible'+(error?' error':'');clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.className='',4500);}
function ensureUser(uid){if(!uid||state.user?.id!==uid||state.demo)throw Error('Аккаунт изменился. Повтори действие.');}
function friendly(e){if(e?.message?.includes('Invalid login'))return t('Неверная почта или пароль');if(e?.message?.includes('foreign key'))return t('Сначала удалите или перенесите операции этого счёта');if(e?.message?.includes('fetch'))return t('Нет связи с сервером. Попробуй ещё раз.');const message=e?.message;return isKnownMessage(message)?t(message):t('Не удалось выполнить действие');}
function demo(){const d=localDate(),m=d.slice(0,7);state.demo=true;state.page='home';state.user=null;state.showArchived=false;state.deletionBackups=[];state.budgets=[];state.accounts=[{id:'a',name:'Основная карта',currency:'UZS',opening_minor:700000000,last_four:'4821'},{id:'b',name:'Вторая карта',currency:'UZS',opening_minor:465000000,last_four:'7136'},{id:'c',name:'Валютная карта',currency:'USD',opening_minor:86200,last_four:'2394'}];state.operations=[{id:'1',kind:'income',account_id:'a',amount_minor:800000000,category:'Зарплата',note:'',occurred_on:m+'-01'},{id:'2',kind:'expense',account_id:'a',amount_minor:18500000,category:'Еда',note:'Продукты',occurred_on:d},{id:'3',kind:'expense',account_id:'a',amount_minor:2400000,category:'Транспорт',note:'Такси',occurred_on:d},{id:'4',kind:'expense',account_id:'c',amount_minor:1200,category:'Подписки',note:'Подписка',occurred_on:d}];render();}
async function signInWithGoogle(event) {
  const button = event.currentTarget;
  button.disabled = true;
  try {
    if (adminRoute()) sessionStorage.setItem('finances-admin-login',location.hash||'/admin');
    const {error} = await db.auth.signInWithOAuth({
      provider: 'google',
      options: {redirectTo: location.origin}
    });
    if (error) throw error;
  } catch {
    sessionStorage.removeItem('finances-admin-login');
    button.disabled = false;
    toast(t("Не удалось войти через Google. Попробуй ещё раз."), true);
  }
}
function login(){syncAdvertisement({...state,user:null});renderedView=undefined;clearToast();Object.assign(state,{page:'home',search:'',accountFilter:'',kindFilter:'',categoryFilter:'',showArchived:false,operationLimit:50,currency:'UZS'});app.innerHTML=`<main class="auth"><section class="auth-story"><a class="brand" href="/">${brandMark} My Finances<span class="beta">${t("ЛИЧНЫЕ ФИНАНСЫ")}</span></a><div><span class="eyebrow">${t("ПРОСТО. ПОНЯТНО. ПОД КОНТРОЛЕМ.")}</span><h1>${t("Твои деньги.")}<br>${t("Твоя")} <em>${t("ясность.")}</em></h1><p>${t("Доходы, расходы и все твои счета —")}<br>${t("в одном спокойном пространстве.")}</p></div><small>${icon('shield',16)} ${t("Твои данные доступны только в твоём аккаунте.")}</small></section><section class="auth-panel"><div class="auth-tools">${languageButton()}<button class="secondary theme-toggle" id="theme-toggle" type="button">${t("Сменить тему")}</button></div><div class="auth-form"><span class="eyebrow">${t("ДОБРО ПОЖАЛОВАТЬ")}</span><h2>${t("С возвращением")}</h2><p>${t("Войди, чтобы продолжить учёт финансов.")}</p><form id="login-form"><label>${t("Электронная почта")}<input name="email" type="email" autocomplete="email" placeholder="you@example.com" required maxlength="254"></label><label>${t("Пароль")}<input name="password" type="password" autocomplete="current-password" minlength="1" maxlength="128" placeholder="${t("Твой пароль")}" required></label><button class="primary wide" type="submit">${t("Войти")} ${icon('arrow')}</button><div class="form-error" role="alert"></div></form><button class="secondary wide" id="login-google" type="button">${t("Войти через Google")}</button><details class="auth-options">
  <summary>${t("Вход по логину и помощь")}</summary>
  <div class="auth-option-list">
    <button class="text-btn" type="button" data-password-account="login">${t("Войти по логину")}</button>
    <button class="text-btn" type="button" data-password-account="recover">${t("Восстановить доступ по коду")}</button>
    <button class="text-btn" id="show-verification" type="button">${t("Подтвердить почту")}</button>
  </div>
</details>
<details class="auth-options">
  <summary>${t("Создать аккаунт")}</summary>
  <div class="auth-option-list">
    <button class="text-btn" type="button" data-password-account="register">${t("Регистрация по логину")}</button>
    <button class="text-btn" id="show-signup" type="button">${t("Создать аккаунт по email")}</button>
  </div>
</details>
<button class="text-btn" id="try-demo" type="button">${icon("eye",16)} ${t("Посмотреть демоверсию")}</button></div><small class="version">My Finances · v4.5.0</small></section></main>`;
bindTheme();bindLanguage();bindPasswordControls();
const demoButton=document.querySelector('#try-demo');
if(adminRoute()) demoButton.remove();
else demoButton.onclick=demo;
document.querySelector('#login-google').onclick=signInWithGoogle;
document.querySelector('#show-signup').onclick=signupModal;document.querySelector('#show-verification').onclick=()=>verificationModal('');
document.querySelector('#login-form').onsubmit=async e=>{e.preventDefault();const f=e.target,btn=f.querySelector('button');btn.disabled=true;f.querySelector('.form-error').textContent='';try{const data=Object.fromEntries(new FormData(f));const {data:auth,error}=await db.auth.signInWithPassword(data);if(error)throw error;const live=await db.auth.getSession();if(live.data.session?.user.id!==auth.user.id)throw Error('Аккаунт изменился. Войди ещё раз.');state.user=auth.user;state.demo=false;await loadAfterSignIn();}catch(err){f.querySelector('.form-error').textContent=friendly(err);}finally{btn.disabled=false;}};}
async function load(){if(adminRoute())return render();const loadUserId=state.user?.id,sequence=++loadSequence;const [a,first,budgets]=await Promise.all([db.from('accounts').select('*').order('created_at'),db.from('operations').select('*').order('occurred_on',{ascending:false}).order('created_at',{ascending:false}).order('id').range(0,999),db.from('monthly_budgets').select('*')]);if(state.user?.id!==loadUserId||sequence!==loadSequence||state.demo)return;if(a.error||first.error||budgets.error)throw a.error||first.error||budgets.error;const operations=[...first.data];if(first.data.length===1000){for(let from=1000;;from+=1000){const page=await db.from('operations').select('*').order('occurred_on',{ascending:false}).order('created_at',{ascending:false}).order('id').range(from,from+999);if(state.user?.id!==loadUserId||sequence!==loadSequence||state.demo)return;if(page.error)throw page.error;operations.push(...page.data);if(page.data.length<1000)break;}}if(state.user?.id!==loadUserId||sequence!==loadSequence||state.demo)return;if(a.data.length&&!a.data.some(account=>account.currency===state.currency))state.currency=a.data[0].currency;state.accounts=a.data;state.operations=operations;state.budgets=budgets.data;render();}
async function loadAfterSignIn() {
  const user = state.user;
  await load();
  void offerUsername(user);
}

async function offerUsername(user) {
  const canOpen = () => state.user === user && !state.demo && state.page === 'home' && !modal.open;
  if (!user || adminRoute() || !canOpen()) return;
  const {data:username,error} = await db.rpc('sharing_username',{});
  if (error || username || !canOpen()) return;

  openModal(t('Выбери имя пользователя'), `<form id="choose-username">
    <label>${t('Имя пользователя')}<input name="username" autocomplete="off" autocapitalize="off" spellcheck="false"
      required pattern="[A-Za-z0-9_]{3,24}" maxlength="24" value="${esc(user.app_metadata?.finances_login)}"></label>
    <p class="fine">${t('От 3 до 24 символов: латинские буквы, цифры и подчёркивание.')}</p>
    <div class="form-error" role="alert"></div>
    <div class="modal-actions">
      <button class="secondary" type="button" id="skip-username">${t('Позже')}</button>
      <button class="primary" type="submit">${t('Сохранить')}</button>
    </div>
  </form>`);
  const form = document.querySelector('#choose-username');
  form.querySelector('#skip-username').onclick = () => modal.close();
  form.onsubmit = event => {
    event.preventDefault();
    return submit(form,async () => {
      ensureUser(user.id);
      const {error} = await db.rpc('sharing_username',{new_username:form.elements.username.value});
      ensureUser(user.id);
      if (error) throw Error(error.message === 'sharing_username_taken' ? 'Имя пользователя уже занято' : 'Не удалось выполнить действие');
      if (!form.isConnected || !modal.open) return;
      modal.close();
      toast(t('Имя пользователя сохранено'));
    });
  };
}

function activeAccounts(){return state.accounts.filter(a=>!a.archived);}
function renderAdmin() {
  app.innerHTML=`<main class="admin-page"><header>
    <div><a class="brand" href="/">${brandMark} My Finances</a><h1>${t('Панель команды')}</h1></div>
    <div class="header-actions">${languageButton()}<button class="secondary" id="admin-signout" type="button">${t('Выйти из аккаунта')}</button></div>
  </header>${staffPanel(state)}</main>`;
  applyTheme();
  bindLanguage();
  document.querySelector('#admin-signout').onclick=async()=>{
    const {error}=await db.auth.signOut();
    if (error) toast(friendly(error),true);
  };
  bindStaff({db,state,render,toast,ensureUser,esc});
  document.querySelector('#backups')?.addEventListener('click',showBackups);
  document.querySelector('#deletion-copies')?.addEventListener('click',showDeletionCopies);
}

function restoreAdminRoute() {
  const route=sessionStorage.getItem('finances-admin-login');
  if (!route) return;
  sessionStorage.removeItem('finances-admin-login');
  if (route==='/admin'||/^#invite=[a-f0-9]{32}$/i.test(route)) {
    history.replaceState(null,'','/admin'+(route.startsWith('#')?route:''));
  }
}
function accountName(account){return state.demo&&['a','b','c'].includes(account?.id)?t(account.name):account?.name;}
function accountBy(id){return state.accounts.find(a=>a.id===id);}
function monthLabel(){return new Date(state.month+'-15T12:00:00').toLocaleDateString(locale(),{month:'long',year:'numeric'}).replace(' '+t("г."),'');}
function nav(){return `<aside class="sidebar"><a href="#" class="brand" data-page="home">${brandMark} <span>My Finances</span></a><nav>${[['home',t("Обзор")],['operations',t("Операции")],['accounts',t("Счета")],['reports',t("Отчёты")]].map(([p,t])=>`<button data-page="${p}" class="nav-item ${state.page===p?'active':''}">${icon(p)}<span>${t}</span>${state.page===p?'<i></i>':''}</button>`).join('')}</nav><div class="sidebar-bottom"><div class="privacy">${icon('shield')}<span>${t("Только твои финансы")}<small>${t("Всё под твоим контролем")}</small></span></div><span class="version">v4.5.0</span></div></aside>`;}
function render(){syncAdvertisement(state,{admin:adminRoute(),telegram:!!telegramApp?.initData});if(!state.user&&!state.demo)return login();if(adminRoute())return renderAdmin();const previous=renderedView;renderedView={page:state.page,month:state.month,currency:state.currency};const entering=previous?.page!==state.page;const refreshing=!!previous&&!entering&&state.page==='home'&&(previous.month!==state.month||previous.currency!==state.currency);if(previous&&entering)clearToast();const titles={reports:[t('Аналитика'),t('Отчёты')],home:[t("Обзор"),t("Деньги под контролем")],operations:[t("История"),t("Все операции")],accounts:[t("Кошелёк"),t("Твои счета")],settings:[t("Личное пространство"),t("Настройки")]};app.innerHTML=`${nav()}<main class="main">${state.demo?`<div class="demo-banner">${icon('eye',16)} ${t("Демоверсия · изменения не сохраняются в базе")} <button id="exit-demo">${t("Войти в свой аккаунт")} ${icon('arrow',16)}</button></div>`:''}<header><div><span class="eyebrow">${titles[state.page][0]}</span><h1>${titles[state.page][1]}</h1></div><div class="header-actions"><button type="button" class="profile-trigger" data-page="settings" aria-current="${state.page==='settings'?'page':'false'}" aria-label="${t("Профиль и настройки")}"><span class="avatar">${profileInitials()}</span></button>${['home','operations','reports'].includes(state.page)&&!(state.page==='home'&&!state.accounts.length)?`<div class="month-picker"><button id="prev-month" aria-label="${t("Предыдущий месяц")}">${icon('left',16)}</button><input type="month" id="month" value="${state.month}" aria-label="${t("Месяц")}"><button id="next-month" aria-label="${t("Следующий месяц")}">${icon('right',16)}</button></div>`:''}${['home','operations'].includes(state.page)&&!(state.page==='home'&&!state.accounts.length)?`<button class="primary" id="add">${icon('plus')} <span>${t("Добавить операцию")}</span></button>`:''}</div></header><div class="page-content${entering?' page-enter':refreshing?' data-enter':''}">${state.page==='home'?home():state.page==='operations'?operationsPage():state.page==='accounts'?accountsPage():state.page==='reports'?reports():settingsPage()}</div><footer><span>${icon('shield',13)} ${state.demo?t("Демонстрационные данные"):t("Личные данные · защищённый доступ")}</span><span>Finances <span class="muted">/</span> ${t("меньше шума, больше ясности")}</span></footer></main>`;bind();}
function home(){if(!state.accounts.length)return welcome();const s=summary(state.accounts,state.operations,state.month,state.currency);const total=c=>activeAccounts().filter(a=>a.currency===c).reduce((n,a)=>n+balance(a,state.operations),0);const secondary=state.currency==='UZS'?'USD':'UZS';const recent=filteredOperations().slice(0,5);return `<div class="dashboard"><section class="balance-card"><div class="section-top"><span class="muted">${t("Баланс по активным счетам")}</span>${currencySwitcher(state.currency)}</div><div class="big-number">${money(total(state.currency),state.currency).replace(' '+state.currency,` <small>${state.currency}</small>`)}</div><div class="balance-foot"><span class="status-dot"></span> ${t("Текущий остаток")} <span class="other-balance">${secondary}: <b>${money(total(secondary),secondary).replace(' '+secondary,'')}</b></span></div><svg class="balance-wave" viewBox="0 0 400 150" aria-hidden="true"><path d="M0 150 C140 150 165 100 230 125 S340 15 400 35 L400 150Z" fill="#89f0ee" fill-opacity=".08"/><path d="M0 150 C140 150 165 100 230 125 S340 15 400 35" fill="none" stroke="#89f0ee" stroke-opacity=".2"/></svg></section><section class="panel wallet-panel"><div class="section-top"><h2>${t("Мои счета")}</h2></div>${activeAccounts().length?activeAccounts().slice(0,3).map((a,i)=>`<button class="mini-account" data-account="${a.id}"><span class="account-icon color-${i%3}">${icon('accounts')}</span><span>${esc(accountName(a))}<small>${a.last_four?'•••• '+esc(a.last_four):a.currency}</small></span><b>${money(balance(a,state.operations),a.currency)}</b></button>`).join(''):`<div class="empty compact">${icon('accounts',30)}<p>${t("Активных счетов нет. Создай новый или открой архив")}</p><button class="text-btn" id="first-account">${t("Создать счёт")} ${icon('arrow',16)}</button></div>`}<button class="text-btn all-accounts" data-page="accounts">${t("Все счета")} ${icon('arrow',16)}</button></section><section class="flow-strip"><div><span class="flow-icon income">${icon('down')}</span><span><small>${t("Доходы за месяц")} · ${state.currency}</small><b>${money(s.income,state.currency)}</b></span></div><div><span class="flow-icon expense">${icon('up')}</span><span><small>${t("Расходы за месяц")} · ${state.currency}</small><b>${money(s.expense,state.currency)}</b></span></div><div class="difference"><small>${t("Разница")}</small><b>${s.income-s.expense>0?'+':''}${money(s.income-s.expense,state.currency)}</b></div></section>${s.income||s.expense?cashFlowPanel(monthlyActivity(state.accounts,state.operations,state.month,state.currency)):''}<section class="panel recent-panel"><div class="section-top"><h2>${t("Последние операции")}</h2><button class="text-btn" data-page="operations">${t("Все операции")} ${icon('arrow',16)}</button></div>${recent.length?operationList(recent):`<p class="muted">${t("Пока нет операций")}</p>`}</section></div>`;}
function welcome() {
  return `<section class="welcome-panel welcome-first-account">
    <div class="welcome-symbol">${icon('accounts',29)}</div>
    <h2>${t("Добавить первый счёт")}</h2>
    <p>${t("Добавь карту или наличные и укажи, сколько денег на них сейчас. Это станет началом твоей истории.")}</p>
    <button class="primary" id="first-account">${icon('plus',18)} ${t("Добавить счёт")}</button>
  </section>`;
}
function categoryIcon(c){return c==='Еда'?'food':c==='Транспорт'?'car':c==='Покупки'?'bag':c==='Перевод'?'transfer':'other';}
function cashFlowFigures(income, expense) {
  const net = income - expense;
  return `<dl class="cash-flow-figures">
    <div><dt>${t('Доходы')}</dt><dd class="cash-positive">${money(income,state.currency)}</dd></div>
    <div><dt>${t('Расходы')}</dt><dd class="cash-negative">${money(expense,state.currency)}</dd></div>
    <div><dt>${t('Доходы минус расходы')}</dt><dd>${net>0?'+':''}${money(net,state.currency)}</dd></div>
  </dl>`;
}

function chartDay(day, count, label, graphic) {
  return `<button type="button" class="day-bar chart-day" data-chart-day="${day}" tabindex="${day===1?0:-1}"
    aria-label="${esc(label)}" title="${esc(label)}">${graphic}
    <span aria-hidden="true">${day===1 || day%5===0 || day===count?day:''}</span></button>`;
}

function cashFlowPanel(activity) {
  const {income, expense} = activity;
  const net = income.days.map((value,index)=>value-expense.days[index]);
  const cumulative = state.cashFlowMode === 'cumulative';
  let running = 0;
  const values = cumulative ? net.map(amount=>(running+=amount)) : net;
  const chartLabel = t(cumulative?'Итог с начала месяца':'Разница за день');
  const scale = Math.max(1,...values.map(Math.abs));
  const bars = values.map((amount,index)=>chartDay(index+1,values.length,
    `${index+1} · ${chartLabel}: ${money(amount,state.currency)}`,
    `<div class="net-column" aria-hidden="true"><i class="${amount>0?'cash-positive':amount<0?'cash-negative':'net-zero'}"
      style="--bar-height:${Math.abs(amount)/scale*50}%"></i></div>`)).join('');
  return `<section class="panel cash-flow-panel">
    <div class="section-top"><h2>${t('Денежный поток')}</h2><span class="muted small">${esc(monthLabel())} · ${state.currency}</span></div>
    ${cashFlowFigures(income.total,expense.total)}
    <div class="segmented cash-flow-modes">
      <button type="button" data-cash-flow-mode="daily" aria-pressed="${!cumulative}" class="${!cumulative?'selected':''}">${t('Разница за день')}</button>
      <button type="button" data-cash-flow-mode="cumulative" aria-pressed="${cumulative}" class="${cumulative?'selected':''}">${t('Итог с начала месяца')}</button>
    </div>
    <p class="fine chart-hint">${t('Выбери день, чтобы посмотреть суммы и операции.')}</p>
    <div class="chart net-chart" role="group" aria-label="${chartLabel}">${bars}</div>
  </section>`;
}

function showChartDay(day) {
  const date = state.month+'-'+String(day).padStart(2,'0');
  const activity = monthlyActivity(state.accounts,state.operations,state.month,state.currency);
  if (!Number.isInteger(day) || day<1 || day>activity.income.days.length) return;
  const accountIds = new Set(state.accounts.filter(account=>account.currency===state.currency).map(account=>account.id));
  const operations = state.operations.filter(operation=>operation.occurred_on===date &&
    accountIds.has(operation.account_id) && ['income','expense'].includes(operation.kind));
  const cumulative = activity.income.days.slice(0,day)
    .reduce((net,income,index)=>net+income-activity.expense.days[index],0);
  const title = new Intl.DateTimeFormat(locale(),{dateStyle:'long',timeZone:'UTC'}).format(new Date(date+'T12:00:00Z'));
  openModal(esc(title)+' · '+state.currency,`
    ${cashFlowFigures(activity.income.days[day-1],activity.expense.days[day-1])}
    <p class="muted">${t('Итог с начала месяца')} · <strong>${money(cumulative,state.currency)}</strong></p>
    <section class="chart-day-records"><h3>${t('Операции за день')}</h3>
      ${operations.length?operationList(operations):`<p class="muted">${t('За этот день нет доходов и расходов.')}</p>`}
    </section>`);
}

function bindChartDays() {
  for (const button of document.querySelectorAll('[data-cash-flow-mode]')) {
    button.onclick = () => {
      state.cashFlowMode = button.dataset.cashFlowMode;
      render();
      document.querySelector(`[data-cash-flow-mode="${state.cashFlowMode}"]`)?.focus();
    };
  }
  for (const chart of document.querySelectorAll('.chart:has([data-chart-day])')) {
    const days = [...chart.querySelectorAll('[data-chart-day]')];
    const select = target => days.forEach(day=>{day.tabIndex=day===target?0:-1;});
    chart.addEventListener('click',event=>{
      const target = event.target.closest('[data-chart-day]');
      if (!target) return;
      select(target);
      showChartDay(Number(target.dataset.chartDay));
    });
    chart.addEventListener('keydown',event=>{
      const index = days.indexOf(event.target);
      if (index<0) return;
      const next = {ArrowLeft:index-1,ArrowRight:index+1,Home:0,End:days.length-1}[event.key];
      if (next===undefined) return;
      event.preventDefault();
      const target = days[Math.max(0,Math.min(days.length-1,next))];
      select(target);
      target.focus();
    });
  }
}

function reports() {
  const breakdownOpen = document.querySelector('.report-breakdown')?.open ?? false;
  const totals = summary(state.accounts,state.operations,state.month,state.currency);
  return reportsPanel(state,money,esc,{
    budget:budgetPanel(totals),
    breakdown:comparisonPanel(totals)+activityPanels(monthlyActivity(state.accounts,state.operations,state.month,state.currency)),
    breakdownOpen,
  });
}

function activityPanels(activity) {
  return ['expense', 'income'].map(kind => {
    const income = kind === 'income';
    const {days, categories, total} = activity[kind];
    const title = income ? t('Доходы по дням') : t('Расходы по дням');
    const empty = income ? t('За этот месяц доходов пока нет') : t('За этот месяц расходов пока нет');
    const breakdown = income ? t('Источники доходов') : t('Расходы по категориям');
    const max = Math.max(...days);
    const bars = days.map((amount, index) => {
      const day = index + 1;
      const label = `${day} · ${title}: ${money(amount,state.currency)}`;
      return chartDay(day,days.length,label,`<div class="bar-space" aria-hidden="true">
        <i style="height:${amount ? Math.max(2, amount/max*100) : 2}%" class="${amount?'':'zero'}"></i>
      </div>`);
    }).join('');
    const rows = days.map((amount,index)=>amount ? `<tr><th scope="row">${index+1}</th><td>${money(amount,state.currency)}</td></tr>` : '').join('');
    const groups = categories.map(([category,amount])=>`<div class="category">
      <span class="category-icon">${icon(income ? 'down' : categoryIcon(category))}</span>
      <div><div class="category-label"><span>${esc(categoryLabel(category))}</span><b>${money(amount,state.currency)}</b></div>
      <div class="bar-track"><i style="width:${amount/total*100}%"></i></div><small>${Math.round(amount/total*100)}%</small></div>
    </div>`).join('');
    return `<section class="panel ${income?'income-panel':'spending-panel'}">
      <div class="section-top"><h2>${title}</h2><span class="muted small">${esc(monthLabel())} · ${state.currency}</span></div>
      ${total?`<div class="chart ${income?'income-chart':''}" role="group" aria-label="${title}">${bars}</div>`:`<p class="muted">${empty}</p>`}
      ${total?`<details class="chart-details"><summary>${t('Список по дням')}</summary>
        <table aria-label="${title}"><thead><tr><th scope="col">${t('День')}</th><th scope="col">${t('Сумма')}</th></tr></thead><tbody>${rows}</tbody></table>
      </details>`:''}
    </section><section class="panel ${income?'income-categories-panel':'categories-panel'}">
      <div class="section-top"><h2>${breakdown}</h2><span class="muted small">${state.currency}</span></div>
      ${groups||`<p class="muted">${empty}</p>`}
    </section>`;
  }).join('');
}

function operationInPeriod(day, today, weekStart) {
  if (state.dateRange === 'custom') return day >= state.customPeriod.from && day <= state.customPeriod.to;
  if (state.dateRange === 'today') return day === today;
  if (state.dateRange === 'week') return day >= weekStart && day <= today;
  return day.startsWith(state.month);
}
function filteredOperations(){
  const today = localDate();
  const start = new Date(today + 'T00:00:00Z');
  start.setUTCDate(start.getUTCDate() - 6);
  const weekStart = start.toISOString().slice(0,10);
  return state.operations.filter(o=>operationInPeriod(o.occurred_on,today,weekStart)&&(!state.accountFilter||o.account_id===state.accountFilter||o.to_account_id===state.accountFilter)&&(!state.kindFilter||o.kind===state.kindFilter)&&(!state.categoryFilter||o.category===state.categoryFilter)&&(!state.search||[o.note,o.category,categoryLabel(o.category),accountName(accountBy(o.account_id))].join(' ').toLowerCase().includes(state.search.toLowerCase()))).sort((a,b)=>b.occurred_on.localeCompare(a.occurred_on)||String(b.created_at||b.id).localeCompare(String(a.created_at||a.id)));}
function operationList(ops,actions=false){if(!ops.length&&(state.search||state.accountFilter||state.kindFilter||state.categoryFilter))return `<div class="empty">${icon('search',30)}<p>${t("Пока нет операций по этим условиям")}</p><small>${t("Измени запрос или выбери другой счёт")}</small></div>`;if(!ops.length)return `<div class="empty">${icon('operations',32)}<p>${t("Пока нет операций")}</p><small>${t("Добавь доход, расход или перевод между счетами")}</small><button class="secondary" id="empty-add">${icon('plus',16)} ${t("Добавить операцию")}</button></div>`;return `<div class="transaction-list">${ops.map(o=>{const a=accountBy(o.account_id);return `<div class="transaction"><span class="transaction-icon ${o.kind}">${icon(o.kind==='income'?'down':o.kind==='transfer'?'transfer':categoryIcon(o.category))}</span><div class="transaction-info"><b>${esc((state.demo&&['2','3','4'].includes(o.id)?t(o.note):o.note)||categoryLabel(o.category))}</b><small>${esc(accountName(a)||t("Счёт"))} ${o.kind==='transfer'?'→ '+esc(accountBy(o.to_account_id)?.name):'· '+esc(categoryLabel(o.category))} · ${new Date(o.occurred_on+'T12:00:00').toLocaleDateString(locale(),{day:'numeric',month:'short'})}</small></div><div class="transaction-amount ${o.kind}">${o.kind==='income'?'+':o.kind==='expense'?'−':''}${money(o.amount_minor,a?.currency)}${o.kind==='transfer'?`<small>→ ${money(o.received_minor,accountBy(o.to_account_id)?.currency)}</small>`:''}</div>${actions?`<button class="icon-btn" data-duplicate="${o.id}" aria-label="${t("Повторить операцию")}">${icon('transfer',16)}</button><button class="icon-btn" data-edit="${o.id}" aria-label="${t("Изменить операцию")}">${icon('edit',16)}</button><button class="icon-btn danger-hover" data-delete="${o.id}" aria-label="${t("Удалить операцию")}">${icon('delete',16)}</button>`:''}</div>`;}).join('')}</div>`;}
function operationsPage(){return `<section class="panel"><div class="period-filters" aria-label="${t('Дата')}">${[['today','Сегодня'],['week','Последние 7 дней'],['month','Месяц'],['custom','Выбрать период']].map(([period,label])=>`<button type="button" class="secondary" data-operation-period="${period}" aria-pressed="${state.dateRange===period}">${t(label)}</button>`).join('')}</div>${state.dateRange==='custom'?`<p class="muted active-period">${state.customPeriod.from} — ${state.customPeriod.to}</p>` : ''}<div class="filters"><label class="search-field">${icon('search',18)}<input id="search" placeholder="${t("Поиск по операциям")}" value="${esc(state.search)}" aria-label="${t("Поиск")}"></label><select id="account-filter" aria-label="${t("Счёт")}"><option value="">${t("Все счета")}</option>${state.accounts.map(a=>`<option value="${a.id}" ${state.accountFilter===a.id?'selected':''}>${esc(accountName(a))}</option>`).join('')}</select><select id="kind-filter" aria-label="${t("Тип операции")}"><option value="">${t("Все операции")}</option>${[['expense',t("Расходы")],['income',t("Доходы")],['transfer',t("Переводы")]].map(([v,n])=>`<option value="${v}" ${state.kindFilter===v?'selected':''}>${n}</option>`).join('')}</select><select id="category-filter" aria-label="${t("Категория")}"><option value="">${t("Все категории")}</option>${[...new Set(state.operations.filter(o=>o.kind!=='transfer').map(o=>o.category))].sort((a,b)=>categoryLabel(a).localeCompare(categoryLabel(b),locale())).map(c=>`<option value="${esc(c)}" ${state.categoryFilter===c?'selected':''}>${esc(categoryLabel(c))}</option>`).join('')}</select><button class="secondary" id="export-excel">${icon('download',16)} Excel</button></div>${sharingButton(state)}<div id="operation-results">${operationResults()}</div></section>`;}
function accountsPage(){return `<p class="page-intro">${t("Карты, наличные и накопления. Архив сохраняет историю.")}</p><label class="archive-toggle"><input type="checkbox" id="show-archived" ${state.showArchived?'checked':''}> ${t("Показывать архив")} (${state.accounts.filter(a=>a.archived).length})</label><div class="accounts-grid">${state.accounts.filter(a=>state.showArchived||!a.archived).map((a,i)=>`<section class="account-card color-${i%3} ${a.archived?'archived':''}"><div class="section-top">${icon('accounts',26)}<span class="currency-label">${a.currency}</span></div><h2>${esc(accountName(a))} ${a.archived?`<small class="archive-badge">${t("В архиве")}</small>`:''}</h2><div class="account-number">${a.last_four?'•••• '+esc(a.last_four):t("Личный счёт")}</div><div class="account-balance">${money(balance(a,state.operations),a.currency)}</div><div class="section-top"><small>${t("Начальный остаток")}: ${money(a.opening_minor,a.currency)}</small><button class="icon-btn" data-account="${a.id}" aria-label="${t("Изменить счёт")}">${icon('edit',16)}</button></div></section>`).join('')}<button class="new-account" id="new-account">${icon('plus',28)}<b>${t("Добавить счёт")}</b><small>${t("Карта, наличные или накопления")}</small></button></div>`;}
function settingsPage(){return `<div class="settings-grid"><section class="panel"><div class="section-top"><h2>${icon('shield')} ${t("Личный аккаунт")}</h2></div><p class="profile-line"><span class="avatar">${profileInitials()}</span><span class="muted">${state.demo?t("Демонстрационный режим"):esc(state.user?.app_metadata?.finances_login || state.user?.email)}</span></p><div class="button-row"><button class="secondary" id="change-password">${icon('lock',16)} ${t("Изменить пароль")}</button>${!state.demo && state.user?.app_metadata?.finances_login ? `<button class="secondary" type="button" data-password-account="renew">${t("Сменить код восстановления")}</button>` : ''}<button class="secondary" id="settings-signout">${icon('logout',16)} ${state.demo?t("Выйти из демоверсии"):t("Выйти из аккаунта")}</button></div><div class="button-row profile-preferences">${languageButton()}<button class="secondary theme-toggle" id="theme-toggle" type="button" aria-label="${t("Сменить тему")}">${t("Тема")}</button></div></section><section class="panel"><h2>Telegram</h2><p>${t("Открывает My Finances прямо в Telegram.")}</p><a class="secondary button-link" href="https://t.me/my_finances_app" target="_blank" rel="noopener">${t("Открыть My Finances в Telegram")}</a>${telegramBrandingControls()}</section><section class="panel"><h2>${t("Твои данные")}</h2><p>${t("Скачай операции в формате Excel.")}</p><div class="button-row"><button class="secondary" id="export-all">${icon('download',16)} ${t("Все операции")} · Excel</button></div></section><section class="panel"><h2>${t("Как считаются деньги")}</h2><p>${t("Валюты учитываются отдельно. Переводы между своими счетами меняют остатки, но не увеличивают доходы или расходы.")}</p><p class="fine">Finances · v4.5.0 · ${t("Часовой пояс: Ташкент")}</p></section></div>`;}
function datePeriodModal() {
  const {from, to} = state.customPeriod ?? {from:state.month+'-01', to:localDate()};
  openModal(t('Выбрать период'), `<form id="operation-period-form">
    <div class="form-row">
      <label>${t('Дата начала')}<input type="date" name="from" required value="${esc(from)}"></label>
      <label>${t('Дата окончания')}<input type="date" name="to" required value="${esc(to < from ? from : to)}"></label>
    </div>
    <div class="form-error" role="alert"></div>
    <div class="modal-actions"><button type="submit" class="primary">${t('Применить')}</button></div>
  </form>`);
  const form = document.querySelector('#operation-period-form');
  form.onsubmit = event => {
    event.preventDefault();
    const {from, to} = Object.fromEntries(new FormData(form));
    if (!from || !to || to < from) {
      form.querySelector('.form-error').textContent = t('Дата окончания должна быть не раньше даты начала.');
      return;
    }
    state.customPeriod = {from,to};
    state.dateRange = 'custom';
    state.operationLimit = 50;
    modal.close();
    render();
    document.querySelector('[data-operation-period="custom"]')?.focus();
  };
}
function bind(){
  bindPasswordControls();
  document.querySelectorAll('[data-report-day]').forEach(button=>{
    button.onclick=()=>showChartDay(Number(button.dataset.reportDay));
  });
  bindChartDays();
  document.querySelectorAll('[data-operation-period]').forEach(button=>button.onclick=()=>{
    if (button.dataset.operationPeriod==='custom') return datePeriodModal();
    state.dateRange=button.dataset.operationPeriod;
    if (state.dateRange==='month') state.month=localDate().slice(0,7);
    state.operationLimit=50;
    render();
  });
  bindTheme();bindLanguage();bindTelegramBranding();bindCurrencyField(app);document.querySelector('#display-currency')?.addEventListener('change',e=>{state.currency=e.target.value;render();});bindSharing({db,state,openModal,submit,toast,ensureUser,activeAccounts,esc,money,load});document.querySelector('#edit-budget')?.addEventListener('click',budgetModal);document.querySelector('#show-archived')?.addEventListener('change',e=>{state.showArchived=e.target.checked;render();});document.querySelector('#deletion-copies')?.addEventListener('click',showDeletionCopies);document.querySelectorAll('[data-page]').forEach(el=>el.onclick=e=>{e.preventDefault();state.page=el.dataset.page;state.search='';state.accountFilter='';state.kindFilter='';state.categoryFilter='';state.operationLimit=50;render();});document.querySelector('#settings-signout')?.addEventListener('click',async()=>{if(state.demo){state.demo=false;login();return;}const {error}=await db.auth.signOut();if(error)return toast(friendly(error),true);state.user=null;state.accounts=[];state.operations=[];login();});document.querySelector('#exit-demo')?.addEventListener('click',()=>{state.demo=false;login();});document.querySelector('#add')?.addEventListener('click',()=>operationModal());for(const id of ['first-account','new-account'])document.getElementById(id)?.addEventListener('click',()=>accountModal());document.querySelectorAll('[data-account]').forEach(el=>el.onclick=()=>accountModal(accountBy(el.dataset.account)));document.querySelectorAll('[data-currency]').forEach(el=>el.onclick=()=>{state.currency=el.dataset.currency;render();});document.querySelector('#month')?.addEventListener('change',e=>{if(/^\d{4}-\d{2}$/.test(e.target.value)){state.month=e.target.value;state.dateRange='month';render();}});for(const [id,delta]of [['prev-month',-1],['next-month',1]])document.getElementById(id)?.addEventListener('click',()=>{const d=new Date(state.month+'-15T12:00:00');d.setMonth(d.getMonth()+delta);state.month=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0');state.dateRange='month';render();});document.querySelector('#search')?.addEventListener('input',e=>{state.search=e.target.value;state.operationLimit=50;document.querySelector('#operation-results').innerHTML=operationResults();bindOperationActions();});for(const [id,key]of [['account-filter','accountFilter'],['kind-filter','kindFilter'],['category-filter','categoryFilter']])document.getElementById(id)?.addEventListener('change',e=>{state[key]=e.target.value;state.operationLimit=50;render();});bindOperationActions();document.querySelector('#export-excel')?.addEventListener('click',()=>exportExcel(filteredOperations()));document.querySelector('#export-all')?.addEventListener('click',()=>exportExcel(state.operations));document.querySelector('#change-password')?.addEventListener('click',passwordModal);document.querySelector('#backups')?.addEventListener('click',showBackups);}
function bindOperationActions(){document.querySelector('#more-operations')?.addEventListener('click',()=>{state.operationLimit+=50;document.querySelector('#operation-results').innerHTML=operationResults();bindOperationActions();});document.querySelectorAll('[data-duplicate]').forEach(el=>el.onclick=()=>{const original=state.operations.find(o=>o.id===el.dataset.duplicate);const copy={...original,id:null,occurred_on:localDate()};if(accountBy(copy.account_id)?.archived){const same=activeAccounts().find(a=>a.currency===accountBy(copy.account_id)?.currency);copy.account_id=same?.id||activeAccounts()[0]?.id;if(!same){copy.amount_minor=null;copy.received_minor=null;toast(t("Валюта счёта изменилась. Введи сумму заново"));}}if(accountBy(copy.to_account_id)?.archived){copy.to_account_id=null;copy.received_minor=null;}operationModal(copy);});document.querySelectorAll('[data-edit]').forEach(el=>el.onclick=()=>operationModal(state.operations.find(o=>o.id===el.dataset.edit)));document.querySelectorAll('[data-delete]').forEach(el=>el.onclick=()=>deleteOperation(el.dataset.delete));document.querySelector('#empty-add')?.addEventListener('click',()=>operationModal());}
function openModal(title,body){modal.innerHTML=`<div class="modal-head"><h2>${title}</h2><button class="icon-btn" id="close-modal" aria-label="${t("Закрыть")}">${icon('x')}</button></div>${body}`;if(!modal.open)modal.showModal();document.querySelector('#close-modal').onclick=()=>{continueOperationAfterAccount=false;modal.close();};modal.oncancel=()=>{continueOperationAfterAccount=false;};modal.onclick=e=>{if(e.target===modal){const b=modal.getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom){continueOperationAfterAccount=false;modal.close();}}};}
function accountModal(a,continueAfter=false){continueOperationAfterAccount=continueAfter;openModal(a?t("Изменить счёт"):t("Новый счёт"),`<form id="account-form"><label>${t("Название")}<input name="name" value="${esc(accountName(a)||'')}" placeholder="${t("Например, основная карта")}" required maxlength="80"></label><div class="form-row">${currencyField(a?.currency??state.currency,{disabled:!!a&&state.operations.some(o=>o.account_id===a.id||o.to_account_id===a.id)})}<label>${t("Последние 4 цифры · необязательно")}<input name="last_four" value="${esc(a?.last_four||'')}" inputmode="numeric" pattern="[0-9]{4}|" maxlength="4" placeholder="1234"></label></div><label>${t("Начальный остаток")}<input name="opening" value="${a?Number(a.opening_minor)/100:'0'}" inputmode="decimal" required></label><p class="fine">${t("Остаток до начала учёта. Полный номер карты и банковские пароли не нужны.")}</p><div class="form-error" role="alert"></div><div class="modal-actions">${a?`<div class="account-tools"><button type="button" class="secondary" id="${a.archived?'restore-account':'archive-account'}">${a.archived?t("Восстановить"):t("В архив")}</button><button type="button" class="danger-btn" id="delete-account">${t("Удалить счёт")}</button></div>`:''}<button class="primary" type="submit">${icon('check',17)} ${t("Сохранить")}</button></div></form>`);bindCurrencyField(modal);document.querySelector('#account-form').onsubmit=async e=>{e.preventDefault();const f=e.target;await submit(f,async()=>{const capturedUser=state.user?.id;const d=Object.fromEntries(new FormData(f));const firstAccount=!a&&!state.accounts.length;const payload={name:d.name.trim(),currency:d.currency||a.currency,last_four:d.last_four,opening_minor:toMinor(d.opening)};if(!payload.name)throw Error('Укажи название счёта');if(state.demo){if(a)Object.assign(a,payload);else state.accounts.push({...payload,id:crypto.randomUUID()});}else{const {data,error}=a?await db.from('accounts').update(payload).eq('id',a.id).select().single():await db.from('accounts').insert(payload).select().single();if(error)throw error;ensureUser(capturedUser);if(a)Object.assign(a,data);else state.accounts.push(data);}if(firstAccount)state.currency=payload.currency;await saved(t("Счёт сохранён"));if(continueOperationAfterAccount){continueOperationAfterAccount=false;operationModal();}});};document.querySelector('#archive-account')?.addEventListener('click',()=>archiveAccount(a));document.querySelector('#restore-account')?.addEventListener('click',()=>setArchive(a,false));document.querySelector('#delete-account')?.addEventListener('click',()=>deleteAccountModal(a));}

function operationModal(o){if(!o?.id&&!activeAccounts().length){toast(t("Нужен активный счёт: создай новый или восстанови из архива"));return accountModal(undefined,true);}const accountOptions=(id)=>state.accounts.filter(a=>!a.archived||(o?.id&&(a.id===o.account_id||a.id===o.to_account_id))).map(a=>`<option value="${a.id}" ${id===a.id?'selected':''}>${esc(accountName(a))} · ${a.currency}</option>`).join('');openModal(o?.id?t("Изменить операцию"):o?t("Повторить операцию"):t("Новая операция"),`<form id="operation-form"><div class="kind-switch">${[['expense',t("Расход")],['income',t("Доход")],['transfer',t("Перевод")]].map(([k,t])=>`<label><input type="radio" name="kind" value="${k}" ${(o?.kind||'expense')===k?'checked':''}><span>${t}</span></label>`).join('')}</div><label>${t("Счёт списания / зачисления")}<select name="account_id">${accountOptions(o?.account_id)}</select></label><div class="form-row"><label>${t("Сумма")}<input name="amount" inputmode="decimal" value="${o?.amount_minor!=null?Number(o.amount_minor)/100:''}" placeholder="0" required></label><label>${t("Дата")}<input type="date" name="occurred_on" value="${o?.occurred_on||localDate()}" required></label></div><div id="transfer-fields"><label>${t("На счёт")}<select name="to_account_id"><option value="">${t("Выбери счёт")}</option>${accountOptions(o?.to_account_id)}</select></label><label>${t("Сумма зачисления")}<input name="received" inputmode="decimal" value="${o?.received_minor?Number(o.received_minor)/100:''}" placeholder="${t("Сумма зачисления")}"></label><p class="fine">${t("Для разных валют укажи фактически полученную сумму. Для одной валюты суммы должны совпадать.")}</p></div><fieldset id="category-field" class="category-picker"><legend>${t("Категория")}</legend><div class="category-controls"><label>${t("Группа")}<select name="category_group"></select></label><label>${t("Поиск категории")}<input name="category_search" type="search" autocomplete="off"></label></div><label><span class="sr-only">${t("Категория")}</span><select name="category" required></select></label><p class="fine" id="category-empty" role="status" hidden>${t("Категории не найдены")}</p></fieldset><button type="button" class="text-btn custom-category-button" id="custom-category-toggle">${t("Своя категория")}</button><label id="custom-category-field" hidden>${t("Название категории")}<input name="custom_category" maxlength="80" placeholder="${t("Например, обучение")}"></label><label>${t("Заметка · необязательно")}<input name="note" value="${esc(o?.note||'')}" placeholder="${t("На что потратил или откуда получил")}" maxlength="500"></label><div class="form-error" role="alert"></div><div class="modal-actions"><button class="primary" type="submit">${icon('check',17)} ${t("Сохранить")}</button></div></form>`);const form=document.querySelector('#operation-form');let groups = [];
function updateCategories(preferred = form.elements.category.value) {
  const query = categorySearchText(form.elements.category_search.value);
  const group = form.elements.category_group.value;
  const results = groups.flatMap(([name, categories], index) => {
    if (!query && group !== '' && Number(group) !== index) return [];
    const matches = categories.filter(category => !query || [category, categoryLabel(category), t(name)]
      .some(text=>categorySearchText(text).includes(query)));
    return matches.length ? [[name, matches]] : [];
  });
  const select = form.elements.category;
  select.innerHTML = results.map(([name, matches])=>'<optgroup label="'+esc(t(name))+'">'+matches.map(category=>
    '<option value="'+esc(category)+'">'+esc(categoryLabel(category))+'</option>').join('')+'</optgroup>').join('');
  if (results.some(([,matches])=>matches.includes(preferred))) select.value = preferred;
  form.querySelector('#category-empty').hidden = results.length > 0;
}
form.elements.category_search.oninput = () => updateCategories();
form.elements.category_group.onchange = () => {
  form.elements.category_search.value = '';
  updateCategories();
};
function changeKind(){const k=new FormData(form).get('kind');form.querySelector('#transfer-fields').hidden=k!=='transfer';form.querySelector('#category-field').hidden=k==='transfer';form.elements.category.required=k!=='transfer';form.elements.to_account_id.required=k==='transfer';form.elements.received.required=k==='transfer';
  form.elements.category_search.value = '';
  const saved = state.operations.filter(row=>row.kind===k).map(row=>row.category);
  if (o?.category && o.kind === k) saved.push(o.category);
  groups = categoryGroups(k, saved);
  const group = form.elements.category_group;
  group.innerHTML = '<option value="">'+esc(t('Все категории'))+'</option>' +
    groups.map(([name],i)=>'<option value="'+i+'">'+esc(t(name))+'</option>').join('');
  const existing = groups.findIndex(([,items])=>items.includes(o?.category));
  group.value = existing >= 0 && o?.kind === k ? String(existing) : '';
  updateCategories(o?.kind === k ? o.category : '');
form.querySelector('#custom-category-toggle').hidden=k==='transfer';form.querySelector('#custom-category-field').hidden=true;form.elements.custom_category.required=false;form.elements.custom_category.value='';form.elements.category.disabled=false;}form.querySelectorAll('[name=kind]').forEach(el=>el.onchange=changeKind);changeKind();form.querySelector('#custom-category-toggle').onclick=()=>{const field=form.querySelector('#custom-category-field');field.hidden=!field.hidden;form.elements.custom_category.required=!field.hidden;form.elements.category.disabled=!field.hidden;if(!field.hidden)form.elements.custom_category.focus();};form.onsubmit=async e=>{e.preventDefault();await submit(form,async()=>{const capturedUser=state.user?.id;const d=Object.fromEntries(new FormData(form)),amount=toMinor(d.amount);if(amount<=0)throw Error('Сумма должна быть больше нуля');const payload={kind:d.kind,account_id:d.account_id,amount_minor:amount,category:d.kind==='transfer'?'Перевод':(form.querySelector('#custom-category-field').hidden?d.category:d.custom_category.trim()),note:d.note.trim(),occurred_on:d.occurred_on,to_account_id:null,received_minor:null};if(!payload.category||payload.category.length>80)throw Error('Укажи категорию от 1 до 80 символов');if(!o?.id&&accountBy(d.account_id)?.archived)throw Error('Выбери активный счёт');if(d.kind==='transfer'){if(!o?.id&&accountBy(d.to_account_id)?.archived)throw Error('Выбери активный счёт получателя');if(d.account_id===d.to_account_id)throw Error('Выбери разные счета');payload.to_account_id=d.to_account_id;payload.received_minor=toMinor(d.received);if(payload.received_minor<=0)throw Error('Сумма зачисления должна быть больше нуля');if(accountBy(d.account_id).currency===accountBy(d.to_account_id).currency&&amount!==payload.received_minor)throw Error('В одной валюте суммы перевода должны совпадать');}if(state.demo){if(o?.id)Object.assign(o,payload);else state.operations.unshift({...payload,id:crypto.randomUUID()});}else{const {data,error}=o?.id?await db.from('operations').update(payload).eq('id',o.id).select().single():await db.from('operations').insert(payload).select().single();if(error)throw error;ensureUser(capturedUser);if(o?.id)Object.assign(o,data);else state.operations.unshift(data);}state.month=d.occurred_on.slice(0,7);state.dateRange='month';await saved(t("Операция сохранена"));});};}
async function submit(form,fn){const btn=form.querySelector('[type=submit]');btn.disabled=true;form.querySelector('.form-error').textContent='';try{await fn();}catch(e){form.querySelector('.form-error').textContent=friendly(e);}finally{btn.disabled=false;}}
async function saved(message){render();modal.close();toast(state.demo?t(message)+' · '+t('демоверсия'):t(message));}
async function deleteOperation(id){const capturedUser=state.user?.id;if(!confirm(t("Удалить операцию? Остаток на счёте будет пересчитан.")))return;try{if(state.demo){state.operations=state.operations.filter(o=>o.id!==id);render();}else{const {error}=await db.from('operations').delete().eq('id',id);if(error)throw error;ensureUser(capturedUser);state.operations=state.operations.filter(o=>o.id!==id);render();}toast(t("Операция удалена"));}catch(e){toast(friendly(e),true);}}
function download(content,name,type){const url=window.URL.createObjectURL(new Blob([content],{type}));const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>window.URL.revokeObjectURL(url),1000);}
async function exportExcel(operations) {
  const user = state.user?.id;
  try {
    const {operationsWorkbook, excelMime} = await import('./excel.js');
    const content = await operationsWorkbook(operations, accountBy, categoryLabel, t);
    if (user !== state.user?.id) return;
    const filename = 'my-finances-' + localDate() + '.xlsx';
    const telegram = window.Telegram?.WebApp;
    if (!telegram?.initData || state.demo) {
      download(content, filename, excelMime);
      return;
    }
    const {data, error} = await db.auth.getSession();
    if (error || data.session?.user.id !== user) throw Error('Session changed');
    const response = await fetch('/api/telegram-report', {
      method: 'POST',
      headers: {
        Authorization: 'Bearer ' + data.session.access_token,
        'X-Telegram-Init-Data': telegram.initData,
        'Content-Type': excelMime,
      },
      body: content,
    });
    if (!response.ok) throw Error('Delivery failed');
    toast(t('Отчёт отправлен в чат Telegram'));
  } catch {
    toast(t('Не удалось выгрузить отчёт. Попробуй ещё раз.'),true);
  }
}
function passwordModal(){if(state.demo)return toast(t("Изменение пароля доступно после входа"));openModal(t("Изменить пароль"),`<form id="password-form"><label>${t("Текущий пароль")}<input type="password" name="current" autocomplete="current-password" required></label><label>${t("Новый пароль")}<input type="password" name="password" minlength="8" maxlength="128" autocomplete="new-password" required></label><p class="fine">${t("Не менее 8 символов. Сохрани пароль в менеджере паролей.")}</p><div class="form-error" role="alert"></div><button type="submit" class="primary wide">${t("Сохранить пароль")}</button></form>`);document.querySelector('#password-form').onsubmit=async e=>{e.preventDefault();await submit(e.target,async()=>{const capturedUser=state.user.id,email=state.user.email,f=new FormData(e.target);const isolated=createClient(URL,'sb_publishable_UC_6_zeaLsEDQ83MOj05cg_9j2XO8bo',{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false,storageKey:'finances-password-check-'+crypto.randomUUID()}});try{const check=await isolated.auth.signInWithPassword({email,password:f.get('current')});if(check.error)throw check.error;ensureUser(capturedUser);if(check.data.user.id!==capturedUser)throw Error('Аккаунт изменился');const {error}=await isolated.auth.updateUser({password:f.get('password')});if(error)throw error;ensureUser(capturedUser);modal.close();toast(t("Пароль изменён"));}finally{await isolated.auth.signOut({scope:'local'});}});};}
async function showBackups() {
  if (!canReadBackups(state)) return;
  const uid = state.user.id;
  const list = document.querySelector('#backup-list');
  const bucket = db.storage.from('finance-backups');
  list.textContent = t('Загружаем список…');
  try {
    const {data,error} = await bucket.list('all',{sortBy:{column:'name',order:'desc'}});
    ensureUser(uid);
    if (error) throw error;
    if (!list.isConnected) return;
    list.replaceChildren();
    for (const {name} of data) {
      if (!/^\d{4}-\d{2}-\d{2}\.json$/.test(name)) continue;
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'text-btn backup-file';
      button.textContent = name;
      button.onclick = async () => {
        try {
          ensureUser(uid);
          const {data,error} = await bucket.download('all/'+name);
          if (error) throw error;
          const content = await data.text();
          ensureUser(uid);
          if (list.isConnected) download(content,'my-finances-all-'+name,'application/json');
        } catch {
          if (list.isConnected) toast(t('Не удалось скачать копию'),true);
        }
      };
      list.append(button);
    }
    if (!list.childElementCount) list.textContent = t('Первая копия появится после ночного резервного копирования.');
  } catch {
    if (list.isConnected) list.textContent = t('Не удалось загрузить копии');
  }
}
async function boot(){try{const {data,error}=await db.auth.getSession();if(error)throw error;if(data.session){restoreAdminRoute();state.user=data.session.user;await loadAfterSignIn();}else login();}catch(e){login();toast(t("Не удалось загрузить аккаунт. Попробуй войти ещё раз."),true);}}
db.auth.onAuthStateChange((event,session)=>{
 if(state.demo)return;
 if(event==='SIGNED_OUT'){modal.close();modal.innerHTML='';loadSequence++;state.user=null;state.accounts=[];state.operations=[];state.budgets=[];state.deletionBackups=[];login();}
 if(event==='SIGNED_IN'&&session?.user&&session.user.id!==state.user?.id){
  const incoming=session.user;
  if(state.user){modal.close();modal.innerHTML='';loadSequence++;state.user=null;state.accounts=[];state.operations=[];state.budgets=[];state.deletionBackups=[];login();}
  setTimeout(async()=>{if(state.demo||state.user?.id===incoming.id)return;try{const {data}=await db.auth.getSession();if(data.session?.user.id!==incoming.id)return;restoreAdminRoute();state.user=incoming;await loadAfterSignIn();}catch{if(state.user?.id===incoming.id){state.user=null;login();toast(t("Не удалось загрузить аккаунт"),true);}}},0);
 }
});
boot();
function archiveAccount(a){openModal(t("Убрать счёт в архив?"),`<p>${t("Счёт")} «${esc(accountName(a))}». ${t("Счёт исчезнет из списка активных. История операций сохранится.")}</p><p class="lifecycle-note">${t("Текущий остаток")}: <b>${money(balance(a,state.operations),a.currency)}</b>. ${t("Сумма перестанет учитываться в общем балансе. Счёт можно восстановить.")}</p><div class="modal-actions"><button class="secondary" id="archive-cancel">${t("Отмена")}</button><button class="primary" id="archive-confirm">${t("В архив")}</button></div>`);document.querySelector('#archive-cancel').onclick=()=>accountModal(a);document.querySelector('#archive-confirm').onclick=()=>setArchive(a,true);}
async function setArchive(a,archived){const capturedUser=state.user?.id;const buttons=modal.querySelectorAll('button');buttons.forEach(b=>b.disabled=true);try{if(!state.demo){const {data,error}=await db.from('accounts').update({archived}).eq('id',a.id).select().single();if(error)throw error;ensureUser(capturedUser);Object.assign(a,data);}else a.archived=archived;state.showArchived=archived;await saved(archived?t("Счёт в архиве. История сохранена"):t("Счёт восстановлен"));}catch(e){buttons.forEach(b=>b.disabled=false);toast(friendly(e),true);}}
function deleteAccountModal(a){const related=state.operations.filter(o=>o.account_id===a.id||o.to_account_id===a.id),transfers=related.filter(o=>o.kind==='transfer').length;
openModal(t("Удалить счёт навсегда?"),`<p>${t("Счёт")} «<b>${esc(accountName(a))}</b>» · ${t("Остаток")} <b>${money(balance(a,state.operations),a.currency)}</b>.</p><p class="lifecycle-note">${t("Будут удалены счёт и все его операции.")} (${related.length})${transfers?` ${t("Связанные переводы тоже удалятся. Остатки других счетов изменятся.")}`:''} ${t("Удаление необратимо в приложении.")}</p><div class="button-row"><button class="secondary" id="delete-archive">${a.archived?t("Оставить в архиве"):t("Лучше архивировать")}</button></div><form id="delete-account-form"><label>${t("Для подтверждения введи название счёта")}<input name="confirmation" autocomplete="off" required placeholder="${esc(accountName(a))}"></label><div class="form-error" role="alert"></div><div class="modal-actions"><button type="button" class="secondary" id="delete-cancel">${t("Отмена")}</button><button type="submit" class="danger-solid">${t("Удалить навсегда")}</button></div></form>`);
document.querySelector('#delete-cancel').onclick=()=>accountModal(a);document.querySelector('#delete-archive').onclick=()=>a.archived?modal.close():archiveAccount(a);
document.querySelector('#delete-account-form').onsubmit=async e=>{e.preventDefault();await submit(e.target,async()=>{const capturedUser=state.user?.id;if(new FormData(e.target).get('confirmation')!==accountName(a))throw Error('Название счёта не совпадает');if(state.demo){state.deletionBackups.unshift({id:crypto.randomUUID(),created_at:new Date().toISOString(),account_name:a.name,snapshot:{version:1,accounts:state.accounts.map(x=>({...x})),operations:related.map(x=>({...x}))}});}else{const {error}=await db.rpc('delete_finance_account',{target_account:a.id,confirmation:a.name});if(error)throw error;ensureUser(capturedUser);}state.operations=state.operations.filter(o=>o.account_id!==a.id&&o.to_account_id!==a.id);state.accounts=state.accounts.filter(x=>x.id!==a.id);if(state.accountFilter===a.id)state.accountFilter='';await saved(t("Счёт удалён. Копия доступна в настройках"));});};}
async function showDeletionCopies(){const capturedUser=state.user?.id;const el=document.querySelector('#deletion-list');el.textContent=t("Загружаем копии…");try{let rows=state.deletionBackups;if(!state.demo){const {data,error}=await db.from('account_deletion_backups').select('id,created_at,account_name').order('created_at',{ascending:false}).limit(50);if(error)throw error;ensureUser(capturedUser);rows=data;}el.innerHTML=rows.length?rows.map(r=>`<button class="text-btn backup-file" data-deletion-copy="${r.id}">${icon('download',15)} ${esc(r.account_name)} · ${new Date(r.created_at).toLocaleDateString(locale())}</button>`).join(''):t("Удалений с копиями пока нет.");el.querySelectorAll('[data-deletion-copy]').forEach(b=>b.onclick=async()=>{try{let row=state.deletionBackups.find(r=>r.id===b.dataset.deletionCopy);if(!state.demo){const {data,error}=await db.from('account_deletion_backups').select('*').eq('id',b.dataset.deletionCopy).single();if(error)throw error;ensureUser(capturedUser);row=data;}download(JSON.stringify(row.snapshot,null,2),'finances-before-delete-'+row.id+'.json','application/json');}catch(e){toast(friendly(e),true);}});}catch(e){el.textContent=t("Не удалось загрузить копии. Попробуй ещё раз.");}}
let currentTheme='light';try{currentTheme=localStorage.getItem('finances-theme')==='dark'?'dark':'light';}catch{}
function applyTheme(){document.documentElement.dataset.theme=currentTheme;document.querySelector('meta[name="theme-color"]')?.setAttribute('content',currentTheme==='dark'?'#0e1925':'#f4f7f8');}
function bindTheme(){applyTheme();const b=document.querySelector('#theme-toggle');if(!b)return;b.innerHTML=icon('eye',17)+(currentTheme==='dark'?' '+t("Светлая"):' '+t("Тёмная"));b.setAttribute('aria-label',currentTheme==='dark'?t("Включить светлую тему"):t("Включить тёмную тему"));b.onclick=()=>{currentTheme=currentTheme==='dark'?'light':'dark';try{localStorage.setItem('finances-theme',currentTheme);}catch{}bindTheme();};}
applyTheme();
function budgetPanel(s){const budget=state.budgets.find(b=>b.month.slice(0,7)===state.month&&b.currency===state.currency),status=budgetStatus(s.expense,budget?.limit_minor);return `<section class="panel budget-panel"><div class="section-top"><h2>${t("План расходов")}</h2><button id="edit-budget" class="text-btn">${budget?t("Изменить"):t("Задать лимит")}</button></div><p class="muted small">${esc(monthLabel())} · ${state.currency} · ${t("по всем счетам, включая архив")}</p>${budget?`<div class="budget-meta"><b>${money(s.expense,state.currency)}</b><span>${t("из")} ${money(budget.limit_minor,state.currency)}</span></div><div class="budget-meter ${status.over?'over':''}" role="progressbar" aria-label="${t("Расходы относительно лимита")}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.min(100,Math.round(status.percent))}" aria-valuetext="${Math.round(status.percent)}% ${t("лимита")}"><i style="width:${Math.min(100,status.percent)}%"></i></div><p class="budget-status ${status.over?'over':''}">${status.over?t("Превышение на")+' '+money(-status.remaining,state.currency):t("Осталось")+' '+money(status.remaining,state.currency)} · ${Math.round(status.percent)}%</p>`:`<div class="budget-empty"><p>${t("Пусть у расходов будет ориентир.")}</p><small>${t("Необязательный лимит на месяц. Деньги не блокируются, переводы не учитываются.")}</small></div>`}</section>`;}
function comparisonPanel(s){const previous=previousMonth(state.month),prior=summary(state.accounts,state.operations,previous,state.currency),trend=expenseTrend(s.expense,prior.expense);return `<section class="panel comparison-panel"><div class="section-top"><h2>${t("Расходы в сравнении")}</h2><span class="muted small">${state.currency}</span></div><div class="trend-number ${trend.delta>0?'up':'down'}">${trend.percent===null?t("Нет базы для сравнения"):(trend.percent>0?'+':'')+Math.round(trend.percent)+'%'}</div><p>${trend.percent===null?t("В предыдущем месяце расходов не было."):trend.delta>0?t("Расходы выше на")+' '+money(trend.delta,state.currency):trend.delta<0?t("Расходы ниже на")+' '+money(-trend.delta,state.currency):t("Расходы не изменились.")}</p><small class="muted">${t("Сравниваем выбранный месяц с полным предыдущим")} (${previous}). ${t("Переводы исключены.")}</small></section>`;}
function budgetModal(){const existing=state.budgets.find(b=>b.month.slice(0,7)===state.month&&b.currency===state.currency);openModal(t("Лимит расходов на месяц"),`<p class="muted">${esc(monthLabel())} · ${state.currency}</p><form id="budget-form"><label>${t("Лимит в")} ${state.currency}<input name="limit" inputmode="decimal" value="${existing?Number(existing.limit_minor)/100:''}" required placeholder="${t("Лимит расходов на месяц")}"></label><p class="fine">${t("У каждой валюты и каждого месяца свой лимит. Он не ограничивает добавление операций.")}</p><div class="form-error" role="alert"></div><div class="modal-actions">${existing?`<button class="danger-btn" id="remove-budget" type="button">${t("Убрать лимит")}</button>`:''}<button type="submit" class="primary">${t("Сохранить")}</button></div></form>`);const f=document.querySelector('#budget-form');f.onsubmit=async e=>{e.preventDefault();await submit(f,async()=>{const capturedUser=state.user?.id;const limit=toMinor(new FormData(f).get('limit'));if(limit<=0)throw Error('Лимит должен быть больше нуля');let row={month:state.month+'-01',currency:state.currency,limit_minor:limit};if(!state.demo){const {data,error}=await db.from('monthly_budgets').upsert({...row,user_id:state.user.id},{onConflict:'user_id,month,currency'}).select().single();if(error)throw error;ensureUser(capturedUser);row=data;}state.budgets=state.budgets.filter(b=>b.month!==row.month||b.currency!==row.currency);state.budgets.push(row);await saved(t("Лимит сохранён"));});};document.querySelector('#remove-budget')?.addEventListener('click',async()=>{const capturedUser=state.user?.id;const buttons=f.querySelectorAll('button');buttons.forEach(b=>b.disabled=true);try{if(!state.demo){const {error}=await db.from('monthly_budgets').delete().eq('month',existing.month).eq('currency',existing.currency);if(error)throw error;ensureUser(capturedUser);}state.budgets=state.budgets.filter(b=>b!==existing);await saved(t("Лимит убран"));}catch(e){f.querySelector('.form-error').textContent=friendly(e);buttons.forEach(b=>b.disabled=false);}});}
function authError(error) {
  if (error?.code==='otp_expired') return t('Код или ссылка устарели. Запроси новое письмо.');
  if (error?.code==='over_email_send_rate_limit') return t('Слишком много запросов. Попробуй отправить письмо позже.');
  if (['email_address_not_authorized','unexpected_failure'].includes(error?.code) || /email.*authoriz/i.test(error?.message||'')) {
    return t('Не удалось отправить письмо. Попробуй позже.');
  }
  if (error?.code==='signup_disabled') return t('Регистрация временно недоступна');
  if (error?.code==='email_not_confirmed') return t('Подтверди почту, чтобы войти.');
  return friendly(error);
}

function bindPasswordControls() {
  bindPasswordAccount({db,url:URL,key:PUBLIC_KEY,state,openModal,toast,esc,onLogin:async tokens=>{
    const {data,error} = await db.auth.setSession(tokens);
    if (error) throw error;
    await completeSignIn(data.user,t('Вход выполнен'));
  }});
}

function signupModal() {
  openModal(t('Создать аккаунт'),`<form id="signup-form">
    <label>${t('Электронная почта')}<input type="email" name="email" autocomplete="email" required maxlength="254"></label>
    <label>${t('Пароль')}<input type="password" name="password" autocomplete="new-password" minlength="8" maxlength="128" required></label>
    <label>${t('Повтори пароль')}<input type="password" name="password_confirmation" autocomplete="new-password" minlength="8" maxlength="128" required></label>
    <p class="fine">${t('Не менее 8 символов. Для завершения регистрации нужно подтвердить почту.')}</p>
    <div class="form-error" role="alert"></div>
    <button class="primary wide" type="submit">${t('Зарегистрироваться')}</button>
  </form>`);
  const form = document.querySelector('#signup-form');
  form.onsubmit = async event => {
    event.preventDefault();
    await submit(form,async()=>{
      const fields = new FormData(form);
      const email = fields.get('email').trim();
      const password = fields.get('password');
      if (password!==fields.get('password_confirmation')) throw Error('Пароли не совпадают');
      const {data,error} = await db.auth.signUp({email,password,options:{emailRedirectTo:location.origin}});
      if (error) throw Error(authError(error));
      if (!data.session) {
        if (form.isConnected && modal.open && !state.user) verificationModal(email);
        return;
      }
      await completeSignIn(data.user,t('Аккаунт создан'));
    });
  };
}

async function completeSignIn(user,message) {
  const live = await db.auth.getSession();
  if (!user || live.data.session?.user.id!==user.id) throw Error('Аккаунт изменился');
  state.user=user;
  state.demo=false;
  await load();
  ensureUser(user.id);
  modal.close();
  toast(message);
  void offerUsername(user);
}

function verificationModal(email) {
  openModal(t('Подтвердить почту'),`<p>${t('Открой письмо My Finances и перейди по ссылке или введи код ниже.')}</p>
    <p class="fine">${t('Если письма нет, проверь папку «Спам» или запроси новое.')}</p>
    <form id="verify-form">
      <label>${t('Электронная почта')}<input name="email" type="email" autocomplete="email" value="${esc(email)}" required maxlength="254"></label>
      <label>${t('Код или ссылка из письма')}<input name="confirmation" autocomplete="one-time-code" maxlength="4096" required></label>
      <div class="form-error" role="alert"></div><p class="fine" role="status" id="resend-status"></p>
      <div class="button-row"><button class="primary" type="submit">${t('Подтвердить и войти')}</button>
      <button class="secondary" type="button" id="resend-confirmation">${t('Отправить письмо ещё раз')}</button></div>
    </form>`);
  const form = document.querySelector('#verify-form');
  const resend = form.querySelector('#resend-confirmation');
  const status = form.querySelector('#resend-status');
  const verify = form.querySelector('[type=submit]');
  form.onsubmit = async event => {
    event.preventDefault();
    if (verify.disabled) return;
    const resendWasDisabled = resend.disabled;
    resend.disabled = true;
    try {
      await submit(form,async()=>{
        const fields = new FormData(form);
        const params = parseConfirmationToken(fields.get('confirmation'),fields.get('email').trim());
        const {data,error} = await db.auth.verifyOtp(params);
        if (error) throw Error(authError(error));
        if (!data.session) throw Error('Почта подтверждена. Вернись к форме входа.');
        await completeSignIn(data.user,t('Почта подтверждена'));
      });
    } finally { resend.disabled = resendWasDisabled; }
  };
  resend.onclick = async () => {
    if (resend.disabled || !form.elements.email.reportValidity()) return;
    resend.disabled = verify.disabled = true;
    status.textContent = '';
    const feedback = form.querySelector('.form-error');
    feedback.textContent = '';
    let sent = false;
    try {
      const {error} = await db.auth.resend({type:'signup',email:form.elements.email.value.trim(),options:{emailRedirectTo:location.origin}});
      if (error) throw Error(authError(error));
      sent = true;
      status.textContent = t('Если адрес ждёт подтверждения, мы отправили новое письмо.');
    } catch(error) {
      feedback.textContent = friendly(error);
    } finally {
      verify.disabled = false;
      if (sent) setTimeout(()=>{resend.disabled=false;},60_000);
      else resend.disabled = false;
    }
  };
}

function telegramBrandingControls() {
  if (state.user?.id !== 'd1264d8b-5415-4f93-9c6c-7af335290778' || state.demo) return '';
  return `<div class="button-row"><button class="secondary" id="telegram-branding">${t('Обновить профиль бота')}</button></div>
    <p class="fine" id="telegram-branding-status" role="status"></p>`;
}

function bindTelegramBranding() {
  const button = document.querySelector('#telegram-branding');
  if (!button) return;
  const status = document.querySelector('#telegram-branding-status');
  button.onclick = async () => {
    const userId = state.user?.id;
    button.disabled = true;
    status.textContent = t('Обновляем профиль бота…');
    try {
      const {data,error} = await db.auth.getSession();
      if (error || data.session?.user.id!==userId) throw Error();
      ensureUser(userId);
      const response = await fetch('/api/telegram-setup?action=branding',{
        method:'POST',headers:{Authorization:'Bearer '+data.session.access_token}
      });
      ensureUser(userId);
      if (!response.ok) throw Error();
      status.textContent = t('Фото и описание бота обновлены.');
    } catch {
      status.textContent = t('Не удалось обновить профиль бота. Попробуй ещё раз.');
    } finally {button.disabled=false;}
  };
}

function operationResults(){const all=filteredOperations(),shown=all.slice(0,state.operationLimit);return operationList(shown,true)+(all.length>shown.length?`<div class="operation-pagination"><p class="muted small">${t("Показано")} ${shown.length} ${t("из")} ${all.length}</p><button class="secondary" id="more-operations">${t("Показать ещё 50")}</button></div>`:'');}
