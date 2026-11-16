import {languages} from './locales.js';
// UZS plus the first 30 individual currencies in the BIS April 2025 FX survey (table 25.2).
export const currencies = [
  'UZS','USD','EUR','JPY','GBP','CNY','CHF','AUD','CAD','HKD','SGD','INR','KRW','SEK','NZD','MXN',
  'NOK','TWD','BRL','ZAR','PLN','DKK','IDR','TRY','THB','ILS','HUF','CZK','CLP','PHP','COP',
];
export const expenseCategories=['Еда','Транспорт','Покупки','Жильё','Здоровье','Развлечения','Подписки','Продукты','Кафе и рестораны','Такси и каршеринг','Топливо и парковка','Коммунальные услуги','Связь и интернет','Образование','Путешествия','Одежда и обувь','Дом и ремонт','Спорт','Питомцы','Дети и семья','Страхование','Налоги и сборы','Благотворительность','Другое'];
export const incomeCategories=['Зарплата','Подработка','Подарки','Фриланс','Премии','Продажи','Арендный доход','Проценты','Дивиденды','Возвраты','Стипендия','Пенсия и пособия','Другое'];
export function toMinor(value){
 const s=String(value).replace(/\s/g,'').replace(',','.');
 if(!/^-?\d+(\.\d{1,2})?$/.test(s)) throw Error('Введите сумму с точностью до двух знаков');
 const neg=s.startsWith('-'); const [a,b='']=s.replace('-','').split('.');
 const result=Number(a)*100+Number(b.padEnd(2,'0'));
 if(!Number.isSafeInteger(result)||result>900000000000000)throw Error('Сумма слишком большая');
 return neg?-result:result;
}
export function balance(account,operations){return operations.reduce((sum,o)=>sum+(o.account_id===account.id?(o.kind==='income'?Number(o.amount_minor):-Number(o.amount_minor)):0)+(o.to_account_id===account.id?Number(o.received_minor):0),Number(account.opening_minor));}
export function summary(accounts,operations,month,currency){
 const accountCurrencies=new Map(accounts.map(a=>[a.id,a.currency]));
 const selected=operations.filter(o=>o.occurred_on.startsWith(month)&&accountCurrencies.get(o.account_id)===currency&&o.kind!=='transfer');
 return {income:selected.filter(o=>o.kind==='income').reduce((n,o)=>n+Number(o.amount_minor),0),expense:selected.filter(o=>o.kind==='expense').reduce((n,o)=>n+Number(o.amount_minor),0),categories:Object.fromEntries(selected.filter(o=>o.kind==='expense').reduce((m,o)=>(m.set(o.category,(m.get(o.category)||0)+Number(o.amount_minor)),m),new Map()))};
}
const moneyFormatters = Object.fromEntries(Object.entries(languages).map(([language, info]) => [language, new Intl.NumberFormat(info.locale, {maximumFractionDigits:2})]));
export function money(minor,currency='UZS',language='ru'){return (moneyFormatters[language]||moneyFormatters.ru).format(Number(minor)/100)+' '+currency;}
export function localDate(){return new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tashkent'}).format(new Date());}
export function csv(rows){return '\uFEFF'+rows.map(row=>row.map(v=>{let s=String(v??'');if(/^[=+@\-\t\r]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"';}).join(';')).join('\r\n');}
export function previousMonth(month){const [y,m]=month.split('-').map(Number);return m===1?`${y-1}-12`:`${y}-${String(m-1).padStart(2,'0')}`;}
export function expenseTrend(current,previous){return {delta:current-previous,percent:previous>0?(current-previous)/previous*100:null};}
export function budgetStatus(expense,limit){return {remaining:limit>0?limit-expense:null,percent:limit>0?expense/limit*100:null,over:limit>0&&expense>limit};}

export function monthlyActivity(accounts, operations, month, currency) {
  const [year, monthNumber] = month.split('-').map(Number);
  const daysInMonth = new Date(year, monthNumber, 0).getDate();
  const accountIds = new Set(accounts.filter(account => account.currency === currency).map(account => account.id));
  const series = () => ({days: Array(daysInMonth).fill(0), categories: new Map(), total: 0});
  const activity = {expense: series(), income: series()};

  for (const operation of operations) {
    if ((operation.kind !== 'expense' && operation.kind !== 'income') ||
        !accountIds.has(operation.account_id) || !operation.occurred_on.startsWith(month + '-')) continue;
    const day = Number(operation.occurred_on.slice(8));
    if (day < 1 || day > daysInMonth || !Number.isInteger(day)) continue;
    const amount = Number(operation.amount_minor);
    const entry = activity[operation.kind];
    entry.days[day - 1] += amount;
    entry.total += amount;
    entry.categories.set(operation.category, (entry.categories.get(operation.category) || 0) + amount);
  }

  for (const entry of Object.values(activity)) {
    entry.categories = [...entry.categories].sort((a, b) => b[1] - a[1]);
  }
  return activity;
}

export function recurringExpenses(operations, accountIds, month) {
  const earliest = previousMonth(previousMonth(previousMonth(month)));
  const latest = previousMonth(month);
  const today = localDate();
  const groups = new Map();
  for (const entry of operations) {
    const entryMonth = entry.occurred_on.slice(0,7);
    if (entry.kind!=='expense' || !accountIds.has(entry.account_id) ||
        entryMonth<earliest || entryMonth>month || entry.occurred_on>today) continue;
    const note = entry.note?.trim().replace(/\s+/g,' ').toLowerCase();
    if (!note) continue;
    const key = JSON.stringify([entry.account_id,entry.category,Number(entry.amount_minor),note]);
    if (!groups.has(key)) groups.set(key,[]);
    groups.get(key).push(entry);
  }
  return [...groups.values()].flatMap(entries=>{
    const ordered = entries.sort((a,b)=>b.occurred_on.localeCompare(a.occurred_on));
    const last = ordered[0];
    const lastMonth = last.occurred_on.slice(0,7);
    if (lastMonth<latest) return [];
    const expectedMonths = [lastMonth,previousMonth(lastMonth),previousMonth(previousMonth(lastMonth))];
    const day = Number(last.occurred_on.slice(8));
    const matches = expectedMonths.every(key=>ordered.filter(entry=>entry.occurred_on.startsWith(key+'-') &&
      Math.abs(Number(entry.occurred_on.slice(8))-day)<=4).length===1);
    return matches ? [last] : [];
  }).sort((a,b)=>Number(b.amount_minor)-Number(a.amount_minor));
}

