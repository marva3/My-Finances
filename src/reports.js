import {monthlyActivity, previousMonth, recurringExpenses} from './finance.js';
import {categoryLabel, locale, t} from './i18n.js';

export function reportsPanel(state, money, esc, {budget, breakdown, breakdownOpen}) {
  const {accounts,operations,month,currency} = state;
  const monthly = [];
  for (let period=month; monthly.length<6; period=previousMonth(period)) {
    monthly.push({period,...monthlyActivity(accounts,operations,period,currency)});
  }
  const [current,previous] = monthly;
  const amount = value=>money(value,currency);
  const percent = new Intl.NumberFormat(locale(),{style:'percent',maximumFractionDigits:1});
  const dateFormat = new Intl.DateTimeFormat(locale(),{month:'short',year:'numeric',timeZone:'UTC'});
  const monthName = value=>dateFormat.format(new Date(value+'-15T12:00:00Z'));
  const dayFormat = new Intl.DateTimeFormat(locale(),{dateStyle:'medium',timeZone:'UTC'});
  const noData = `<p class="muted">${t('За этот период нет данных.')}</p>`;

  const maxExpense = Math.max(1,...current.expense.days);
  const compact = new Intl.NumberFormat(locale(),{notation:'compact',maximumFractionDigits:1});
  const monthStart = new Date(month+'-01T12:00:00Z');
  const offset = (monthStart.getUTCDay()+6)%7;
  const weekday = new Intl.DateTimeFormat(locale(),{weekday:'short',timeZone:'UTC'});
  const weekdays = Array.from({length:7},(_,index)=>weekday.format(new Date(Date.UTC(2024,0,index+1))));
  const calendar = `<div class="report-calendar">
    ${weekdays.map(label=>`<span class="muted">${esc(label)}</span>`).join('')}
    ${'<span aria-hidden="true"></span>'.repeat(offset)}
    ${current.expense.days.map((expense,index)=>{
      const day=index+1;
      const intensity=expense?12+Math.round(expense/maxExpense*33):0;
      const date=dayFormat.format(new Date(month+'-'+String(day).padStart(2,'0')+'T12:00:00Z'));
      return `<button type="button" data-report-day="${day}" style="--intensity:${intensity}%"
        aria-label="${esc(date+' · '+t('Расходы')+' '+amount(expense))}">
        <span>${day}</span>${expense?`<small class="calendar-amount">${esc(amount(expense).replace(' '+currency,''))}</small>
        <small class="calendar-compact">${esc(compact.format(expense/100))}</small>`:''}</button>`;
    }).join('')}
  </div>`;

  const scale = Math.max(1,...monthly.flatMap(({income,expense})=>[income.total,expense.total]));
  const trend = monthly.slice().reverse().map(({period,income,expense})=>`<div class="trend-row">
    <h3>${esc(monthName(period))}</h3>
    <div class="trend-pair">
      <div><span>${t('Доходы')}</span><strong>${amount(income.total)}</strong><i class="trend-income" style="--value:${income.total/scale*100}%"></i></div>
      <div><span>${t('Расходы')}</span><strong>${amount(expense.total)}</strong><i class="trend-expense" style="--value:${expense.total/scale*100}%"></i></div>
    </div>
  </div>`).join('');

  const before = new Map(previous.expense.categories);
  const now = new Map(current.expense.categories);
  const categoryRows = [...new Set([...now.keys(),...before.keys()])]
    .map(key=>({key,current:now.get(key)??0,previous:before.get(key)??0}))
    .sort((a,b)=>Math.abs(b.current-b.previous)-Math.abs(a.current-a.previous));
  const categoryTable = categoryRows.length?`<div class="report-table-scroll"><table class="report-table">
    <thead><tr><th scope="col">${t('Категория')}</th><th scope="col">${esc(monthName(previous.period))}</th>
      <th scope="col">${esc(monthName(month))}</th><th scope="col">${t('Изменение')}</th></tr></thead>
    <tbody>${categoryRows.map(({key,current,previous})=>`<tr><th scope="row">${esc(categoryLabel(key))}</th>
      <td>${amount(previous)}</td><td>${amount(current)}</td>
      <td class="${current>previous?'cash-negative':current<previous?'cash-positive':''}">${current>previous?'+':''}${amount(current-previous)}</td></tr>`).join('')}</tbody>
  </table></div>`:noData;

  const net = current.income.total-current.expense.total;
  const rate = current.income.total>0?percent.format(net/current.income.total):'—';
  const accountNames = new Map(accounts.filter(a=>a.currency===currency).map(a=>[a.id,a.name]));
  const recurring = recurringExpenses(operations,new Set(accountNames.keys()),month);
  return `<div class="reports-layout">
    <div class="segmented report-currencies" aria-label="${t('Валюта')}">
      ${['UZS','USD'].map(code=>`<button type="button" data-currency="${code}" aria-pressed="${code===currency}"
        class="${code===currency?'selected':''}">${code}</button>`).join('')}
    </div>
    <section class="panel report-calendar-panel">
      <div class="section-top">
        <h2>${t('Календарь расходов')}</h2>
        <span class="muted small">${esc(monthName(month))} · ${currency}</span>
      </div>
      <p class="fine">${t('Нажми на день, чтобы увидеть суммы и операции. Чем темнее ячейка, тем больше расходы.')}</p>
      ${calendar}
    </section>
    ${budget}
    <section class="panel"><h2>${t('Доля сбережений')}</h2>
      <dl class="cash-flow-figures"><div><dt>${t('Доходы')}</dt><dd>${amount(current.income.total)}</dd></div>
        <div><dt>${t('Доходы минус расходы')}</dt><dd>${amount(net)}</dd></div>
        <div><dt>${t('Доля сбережений')}</dt><dd id="report-savings-rate">${rate}</dd></div></dl>
      <p class="fine">${t(current.income.total>0?'Доля дохода, оставшаяся после расходов.':'Доля рассчитывается, когда есть доход.')}</p>
    </section>
    <section class="panel"><h2>${t('Доходы и расходы за 6 месяцев')}</h2><div class="report-trend">${trend}</div></section>
    <section class="panel"><h2>${t('Расходы по категориям: месяц к месяцу')}</h2>${categoryTable}</section>
    <section class="panel"><h2>${t('Возможные регулярные платежи')}</h2>
      <p class="fine">${t('Ищем расходы с одинаковой суммой и заметкой за три месяца подряд.')}</p>
      ${recurring.length?`<ul class="report-recurring">${recurring.map(entry=>`<li><div>
        <strong>${esc(entry.note)}</strong>
        <small>${esc(categoryLabel(entry.category))} · ${esc(accountNames.get(entry.account_id)??'')} · ${esc(dayFormat.format(new Date(entry.occurred_on+'T12:00:00Z')))}</small>
      </div><b>${amount(entry.amount_minor)}</b></li>`).join('')}</ul>`:`<p class="muted">${t('Похожих ежемесячных расходов пока нет.')}</p>`}
    </section>
    <details class="report-breakdown"${breakdownOpen?' open':''}>
      <summary>${t('Подробные графики и категории')}</summary>
      <div class="report-breakdown-grid">${breakdown}</div>
    </details>
  </div>`;
}
