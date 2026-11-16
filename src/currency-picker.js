import {currencies} from './finance.js';
import {locale,t} from './i18n.js';

const names = new Map();
function currencyName(code, language) {
  if (!names.has(language)) names.set(language,new Intl.DisplayNames(language,{type:'currency'}));
  return names.get(language).of(code);
}
const searchKey = text => text.normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase();

export function currencyField(selected, {disabled=false, id, name='currency'}={}) {
  return `<div class="currency-field">
    ${disabled?'':`<label>${t('Поиск валюты')}<input type="search" data-currency-search autocomplete="off"></label>`}
    <label>${t('Валюта')}<select ${id?`id="${id}"`:''} name="${name}" ${disabled?'disabled':'required'}>
      ${currencies.map(code=>`<option value="${code}" ${selected===code?'selected':''}>${code} · ${currencyName(code,locale())}</option>`).join('')}
    </select></label>
    <p class="fine" data-currency-empty role="status" hidden>${t('Валюты не найдены')}</p>
  </div>`;
}

export function bindCurrencyField(scope) {
  for (const field of scope.querySelectorAll('.currency-field')) {
    const search=field.querySelector('[data-currency-search]');
    if (!search) continue;
    const select=field.querySelector('select');
    const options=[...select.options];
    let selected=select.value;
    select.addEventListener('change',()=>{selected=select.value;});
    search.oninput=()=>{
      const terms=searchKey(search.value.trim()).split(/\s+/);
      const matches=options.filter(({value,textContent})=>{
        const haystack=searchKey(`${textContent} ${currencyName(value,'en')} ${currencyName(value,'ru')}`);
        return terms.every(term=>haystack.includes(term));
      });
      // Filtering is read-only. Select a result explicitly before creating or editing a record.
      select.replaceChildren(...matches);
      select.value=selected;
      field.querySelector('[data-currency-empty]').hidden=matches.length>0;
    };
  }
}

export function currencySwitcher(selected) {
  return `<div class="currency-switcher">
    <div class="segmented" aria-label="${t('Валюта')}">
      ${['UZS','USD'].map(code=>`<button type="button" data-currency="${code}" aria-pressed="${code===selected}" class="${code===selected?'selected':''}">${code}</button>`).join('')}
    </div>
    <details>
      <summary title="${t('Поиск валюты')}">${selected==='UZS'||selected==='USD'?t('Другие валюты'):selected}</summary>
      ${currencyField(selected,{id:'display-currency'})}
    </details>
  </div>`;
}
