import test from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import {build} from 'esbuild';

test('the demo shows localized income charts and filters by the saved category', async () => {
  const bundle = await build({entryPoints:['src/app.js'],bundle:true,write:false,format:'iife',platform:'browser'});
  const dom = new JSDOM('<div id="app"></div><dialog id="modal"></dialog><div id="toast"></div>',{
    url:'https://finances.test',runScripts:'outside-only'
  });
  try {
    const {window} = dom;
    const doc = window.document;
    window.fetch = () => Promise.reject(Error('Demo does not use the network'));
    window.HTMLDialogElement.prototype.showModal = function(){this.open=true;};
    window.HTMLDialogElement.prototype.close = function(){this.open=false;};
    window.eval(bundle.outputFiles[0].text);
    await new Promise(resolve=>setTimeout(resolve,100));
    const click = selector => {
      const element = doc.querySelector(selector);
      assert.ok(element,selector);
      element.click();
    };
    doc.querySelector('#language-toggle').value = 'en';
    doc.querySelector('#language-toggle').dispatchEvent(new window.Event('change'));
    assert.equal(doc.documentElement.lang,'en');
    assert.equal(window.localStorage.getItem('finances-language'),'en');
    click('#try-demo');
    assert.match(doc.querySelector('.income-panel').textContent,/Daily income/);
    assert.equal(doc.querySelectorAll('.income-panel tbody tr').length,1);
    assert.match(doc.querySelector('.income-categories-panel').textContent,/Salary/);
    click('[data-currency="USD"]');
    assert.match(doc.querySelector('.income-panel').textContent,/No income this month/);
    assert.match(doc.querySelector('.spending-panel tbody').textContent,/12 USD/);
    const day = doc.querySelector('.spending-panel tbody th').textContent;
    click(`.spending-panel [data-chart-day="${day}"]`);
    const modal = doc.querySelector('dialog');
    assert.equal(modal.open,true);
    assert.deepEqual([...modal.querySelectorAll('.cash-flow-figures dd')].map(el=>el.textContent),[
      '0 USD','12 USD','-12 USD',
    ]);
    assert.equal(modal.querySelectorAll('.chart-day-records .transaction').length,1);
    click('#close-modal');
    click('[data-cash-flow-mode="cumulative"]');
    assert.equal(doc.querySelector('.net-chart').getAttribute('aria-label'),'Month-to-date net');
    assert.match(doc.querySelector('.net-chart .chart-day:last-child').getAttribute('aria-label'),/-12 USD/);
    const firstDay = doc.querySelector('.net-chart .chart-day');
    firstDay.focus();
    firstDay.dispatchEvent(new window.KeyboardEvent('keydown',{key:'End',bubbles:true}));
    assert.equal(doc.activeElement,doc.querySelector('.net-chart .chart-day:last-child'));
    click('[data-page="operations"]');
    const filter = doc.querySelector('#category-filter');
    filter.value = 'Еда';
    filter.dispatchEvent(new window.Event('change'));
    assert.equal(doc.querySelectorAll('#operation-results .transaction').length,1);
    click('#add');
    const form = doc.querySelector('#operation-form');
    assert.ok([...form.elements.category.options].some(option=>option.textContent==='Utilities'));
    form.querySelector('[value="income"]').click();
    assert.ok([...form.elements.category.options].some(option=>option.value==='Фриланс'&&option.textContent==='Freelance'));
  } finally { dom.window.close(); }
});

