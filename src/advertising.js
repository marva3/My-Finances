import {currentLanguage} from './i18n.js';

const labels={
  ru:'Реклама',en:'Advertisement',es:'Publicidad',fr:'Publicité',
  de:'Werbung',pt:'Publicidade',it:'Pubblicità',
};
let host;
let owner;
let requested=false;

export function syncAdvertisement(state, {admin=false,telegram=false}={}) {
  const uid=state.demo?null:state.user?.id;
  if (owner!==uid) {
    host?.remove();
    host=undefined;
    owner=uid;
    requested=false;
  }
  const visible=!!uid && !admin && !telegram && state.accounts.length>0 &&
    ['home','reports'].includes(state.page);
  if (!visible) {
    if (host) host.hidden=true;
    return;
  }
  if (!host) {
    host=document.createElement('aside');
    host.className='finance-ad';
    // Keep one DOM node outside the rerendered app so navigation never refreshes the ad.
    host.innerHTML=`<small class="finance-ad-label"></small>
      <ins class="adsbygoogle" style="display:block;width:100%;height:160px"
        data-ad-client="ca-pub-1723984454731145" data-ad-slot="3485523165"
        data-ad-format="auto" data-full-width-responsive="true"></ins>`;
    document.body.append(host);
  }
  host.hidden=false;
  const label=labels[currentLanguage()]??labels.en;
  host.setAttribute('aria-label',label);
  host.querySelector('.finance-ad-label').textContent=label;
  if (requested) return;
  requested=true;
  const target=host;
  const schedule=window.requestAnimationFrame?.bind(window) ?? (callback=>setTimeout(callback,0));
  schedule(()=>{
    if (host!==target || !target.isConnected) return;
    if (target.hidden) {
      requested=false;
      return;
    }
    try {
      (window.adsbygoogle=window.adsbygoogle||[]).push({});
    } catch {
      // Blocked or unavailable advertising must never interrupt financial operations.
      target.hidden=true;
    }
  });
}
