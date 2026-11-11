export const currencies=['UZS','USD'];
export const expenseCategories=['Еда','Транспорт','Покупки','Жильё','Здоровье','Развлечения','Подписки','Другое'];
export const incomeCategories=['Зарплата','Подработка','Подарки','Другое'];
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
const moneyFormatter=new Intl.NumberFormat('ru-RU',{maximumFractionDigits:2});
export function money(minor,currency='UZS'){return moneyFormatter.format(Number(minor)/100)+' '+currency;}
export function localDate(){return new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tashkent'}).format(new Date());}
export function csv(rows){return '\uFEFF'+rows.map(row=>row.map(v=>{let s=String(v??'');if(/^[=+@\-\t\r]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"';}).join(';')).join('\r\n');}
export function previousMonth(month){const [y,m]=month.split('-').map(Number);return m===1?`${y-1}-12`:`${y}-${String(m-1).padStart(2,'0')}`;}
export function expenseTrend(current,previous){return {delta:current-previous,percent:previous>0?(current-previous)/previous*100:null};}
export function budgetStatus(expense,limit){return {remaining:limit>0?limit-expense:null,percent:limit>0?expense/limit*100:null,over:limit>0&&expense>limit};}
