'use strict';
const $ = (s, root = document) => root.querySelector(s);
const $$ = (s, root = document) => [...root.querySelectorAll(s)];
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const clone = v => structuredClone(v);
const ordered = v => Array.isArray(v)?v.map(ordered):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,ordered(v[k])])):v;
const equalData = (a,b) => JSON.stringify(ordered(a))===JSON.stringify(ordered(b));
const paths = {
  plus:'M12 5v14M5 12h14', close:'m6 6 12 12M6 18 18 6', check:'m5 12 4 4L19 6',
  sparkles:'m12 3 2.4 6.6L21 12l-6.6 2.4L12 21l-2.4-6.6L3 12l6.6-2.4L12 3ZM20 2v4M18 4h4',
  file:'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8l-6-6ZM14 2v6h6M8 13h8M8 17h5',
  image:'M4 3h16a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1ZM3 16l5-5 4 4 4-6 5 7M8 7h.01',
  download:'M12 3v12m-5-5 5 5 5-5M5 16v5h14v-5', save:'M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h12l4 4v12a2 2 0 0 1-2 2ZM7 3v6h10V3M7 21v-8h10v8',
  history:'M3 11a9 9 0 1 1 2.6 7M3 4v7h7M12 7v5l3 2', sun:'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5',
  sliders:'M4 6h7m4 0h5M4 12h2m4 0h10M4 18h10m4 0h2M11 3v6M6 9v6m8 0v6', text:'M4 5h16M4 10h16M4 15h10M4 20h6',
  book:'M12 4v17M3 3c4 0 6 0 9 2 3-2 5-2 9-2v16c-4 0-6 0-9 2-3-2-5-2-9-2V3Z',
  zap:'m13 2-9 12h7l-1 8 10-12h-7l1-8', printer:'M6 9V3h12v6M6 17H3V9h18v8h-3M6 14h12v7H6v-7ZM17 11h.01',
  code:'m8 7-5 5 5 5m8-10 5 5-5 5M14 4l-4 16', copy:'M9 9h12v12H9V9ZM15 9V3H3v12h6',
  trash:'M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7', up:'m6 14 6-6 6 6', down:'m6 10 6 6 6-6', grip:'M8 5h.01M16 5h.01M8 12h.01M16 12h.01M8 19h.01M16 19h.01'
};
const icon = (name, cls='') => `<svg class="icon ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[name] || paths.file}"/></svg>`;
function decorate(root=document) { $$('[data-icon]', root).forEach(el => { if (!el.querySelector('svg')) el.insertAdjacentHTML('afterbegin',icon(el.dataset.icon)); }); }
decorate();
const state = {quote:null, defaults:null, token:'', catalogue:[], revision:0, savedRevision:-1, renderBusy:false, needsRender:false, lastRender:null, renderedRevision:-1, renderTimer:null, attachments:[], isSample:false, generating:false, apiCalls:0, dragId:null};
const numPaths = new Set(['meta.validDays','finance.vatRate','finance.discount','finance.deposit','appearance.logoSize']);
function get(path) { return path.split('.').reduce((v,k) => v?.[k], state.quote); }
function set(path, value) {
  const parts = path.split('.');
  if (parts.some(p => ['__proto__','constructor','prototype'].includes(p))) return;
  let target = state.quote;
  for (const part of parts.slice(0,-1)) { if (!target || !(part in target)) return; target=target[part]; }
  target[parts.at(-1)] = value;
}
function toast(text, error=false) { const el=$('#toast');el.textContent=text;el.classList.toggle('error',error);el.classList.add('visible');clearTimeout(toast.timer);toast.timer=setTimeout(()=>el.classList.remove('visible'),4500); }
async function api(path, body) {
  const result=await fetch(path,{method:body===undefined?'GET':'POST',headers:body===undefined?{}:{'Content-Type':'application/json','X-Quote-Token':state.token},body:body===undefined?undefined:JSON.stringify(body)});
  const data=await result.json();
  if(!result.ok) throw new Error(data.error || 'İşlem tamamlanamadı.');
  return data;
}
function money(pence) { return pence===null ? '—' : new Intl.NumberFormat('en-GB',{style:'currency',currency:state.quote?.meta.currency || 'GBP'}).format(pence/100); }
function scaled(value) {
  if(value===null||value===''||!Number.isFinite(Number(value))||Number(value)<0) return null;
  const str=Number(value).toFixed(6), [whole,fraction='']=str.split('.');
  return Number(whole)*100+Number((fraction+'00').slice(0,2))+(Number(fraction[2]||0)>=5?1:0);
}
function percent(amount,rate) { return Number((BigInt(amount)*BigInt(scaled(rate) ?? 0)+5000n)/10000n); }
function calculate() {
  const q=state.quote;
  const lines=q.items.map(i=>i.unitPrice===null||(i.priceMode==='m2'&&(!i.width||!i.height))||!i.quantity||Number(i.quantity)<1||scaled(i.unitPrice)===null?null:Math.round(scaled(i.unitPrice)*Number(i.quantity)*(i.priceMode==='m2'?Number(i.width)*Number(i.height)/(i.unit==='cm'?10000:1000000):1)));
  const subtotal=lines.reduce((a,b)=>a+(b??0),0), discount=percent(subtotal,q.finance.discount), vat=q.finance.vatEnabled?percent(subtotal-discount,q.finance.vatRate):0;
  const total=subtotal-discount+vat, deposit=percent(total,q.finance.deposit);
  return {lines,subtotal,discount,vat,total,deposit,balance:total-deposit,complete:lines.length>0&&lines.every(v=>v!==null)};
}
function updateTotals() {
  const q=state.quote,c=calculate(),show=v=>c.complete?money(v):'—';
  q.terms.payment=q.terms.payment.replace(/^\d+(?:\.\d+)?%\s+deposit\b/,`${q.finance.deposit}% deposit`).replace(/^%\d+(?:\.\d+)?\s+kapora/,`%${q.finance.deposit} kapora`);
  const paymentField=$('[data-field="terms.payment"]');if(paymentField&&document.activeElement!==paymentField)paymentField.value=q.terms.payment;
  $('#grandTotal').textContent=show(c.total);$('#depositTotal').textContent=show(c.deposit);
  $('#priceLines').innerHTML=`<div><span>Ara toplam</span><b>${show(c.subtotal)}</b></div>${q.finance.discount>0?`<div><span>İndirim (${esc(q.finance.discount)}%)</span><b>−${show(c.discount)}</b></div>`:''}${q.finance.vatEnabled?`<div><span>VAT (${esc(q.finance.vatRate)}%)</span><b>${show(c.vat)}</b></div>`:''}<div><span>Kapora (${esc(q.finance.deposit)}%)</span><b>${show(c.deposit)}</b></div><div><span>Kalan bakiye</span><b>${show(c.balance)}</b></div>`;
  $$('.line-amount').forEach((el,i)=>el.textContent=money(c.lines[i]));
  $('#itemCount').textContent=`${q.items.length} kalem`;
  $('#quoteReference').textContent=q.meta.number;
  $('#workspaceName').textContent=q.customer.name || (state.isSample?'Örnek teklif':'Yeni teklif');
  $('#accentValue').textContent=q.appearance.accent.toUpperCase();$('#logoSizeValue').textContent=q.appearance.logoSize+' mm';
  document.documentElement.style.setProperty('--document-accent',q.appearance.accent);
  $('#saveState').textContent=state.revision===state.savedRevision?'Kaydedildi':'Kaydedilmedi';
  $('#saveState').classList.toggle('saved',state.revision===state.savedRevision);
  $('#printButton').disabled=state.renderedRevision!==state.revision;
}
function writeDraft() { try{localStorage.setItem(draftKey(),JSON.stringify({...state.quote,_serverVersion:state.serverVersion??0}));}catch{} }
function changed({cards=false}={}) {
  state.revision++;state.isSample=false;updateTotals();writeDraft();
  if(cards) renderQuestions();
  $('#previewStatus').innerHTML='<i class="working"></i>Güncelleniyor…';
  clearTimeout(state.renderTimer);state.renderTimer=setTimeout(requestRender,900);
}
function fillFields() { $$('[data-field]').forEach(input=>{const v=get(input.dataset.field);if(input.type==='checkbox')input.checked=!!v;else input.value=v??'';}); }
function bindFields() {
  $$('[data-field]').forEach(input=>input.addEventListener('input',()=>{
    const path=input.dataset.field;
    let value=input.type==='checkbox'?input.checked:numPaths.has(path)?(input.value===''?0:Number(input.value)):input.value;
    if(numPaths.has(path)){
      const minimum=input.min===''?0:Number(input.min),maximum=input.max===''?1000000:Number(input.max);
      value=Math.min(maximum,Math.max(minimum,Number.isFinite(value)?value:minimum));
      if(path==='meta.validDays')value=Math.round(value);
      if(String(value)!==input.value)input.value=value;
    }
    set(path,value);changed({cards:path.startsWith('customer.')});
  }));
}
function itemMarkup(item,index) {
  const options=[...new Set(['',item.system,...state.catalogue.map(c=>c.system)])];
  const input=(key,label,extra='')=>`<label class="mini-field"><span>${label}</span><input data-item-field="${key}" ${extra} value="${esc(item[key]??'')}"></label>`;
  return `<article class="item-card" data-row="${esc(item.id)}"><div class="item-card-head"><span class="drag-handle" draggable="true" title="Sürükleyerek sırala" aria-label="Kalemi taşı">${icon('grip')}</span><span class="row-number">${String(index+1).padStart(2,'0')}</span><input class="product-name" list="productsList" data-item-field="product" value="${esc(item.product)}" placeholder="Ürün veya hizmet adı" aria-label="${index+1}. kalem ürün adı"><div class="row-actions"><button class="tiny-button" data-row-action="up" title="Yukarı taşı" aria-label="Yukarı taşı">${icon('up')}</button><button class="tiny-button" data-row-action="copy" title="Kopyala" aria-label="Kalemi kopyala">${icon('copy')}</button><button class="tiny-button delete" data-row-action="delete" title="Sil" aria-label="Kalemi sil">${icon('trash')}</button></div></div><div class="item-type-row"><label><span>Sistem</span><select data-item-field="system">${options.map(s=>`<option value="${esc(s)}" ${s===item.system?'selected':''}>${esc(s||'Seçiniz')}</option>`).join('')}</select></label><label><span>Renk</span><input data-item-field="colour" value="${esc(item.colour)}" placeholder="Belirlenmedi"></label><label class="unit-select"><span>Birim</span><select data-item-field="unit"><option ${item.unit==='mm'?'selected':''}>mm</option><option ${item.unit==='cm'?'selected':''}>cm</option></select></label></div><div class="item-measurements">${input('width','Genişlik','type="number" min="0" step="0.1" placeholder="—"')}${input('height','Yükseklik','type="number" min="0" step="0.1" placeholder="—"')}${input('quantity','Adet','type="number" min="1" step="1" placeholder="—"')}${input('unitPrice','Birim fiyat','type="number" min="0" step="0.01" placeholder="—"')}</div><div class="item-total"><span>Satır toplamı</span><b class="line-amount">—</b></div></article>`;
}
function renderItems() {
  $('#itemsEditor').innerHTML=state.quote.items.map(itemMarkup).join('') || '<div class="empty-items"><span>Henüz bir kalem yok.</span><p>AI ile taslak oluştur veya bir kalem ekle.</p></div>';
  $$('.item-card').forEach(card=>{
    const id=card.dataset.row;
    $$('[data-item-field]',card).forEach(input=>input.addEventListener('input',()=>{
      const item=state.quote.items.find(i=>i.id===id),key=input.dataset.itemField;
      item[key]=['width','height','quantity','unitPrice'].includes(key)?(input.value===''?null:Number(input.value)):input.value;
      if(['width','height'].includes(key)&&(item[key]===null||item[key]<=0||item[key]>1000000))item[key]=null;
      if(key==='quantity'&&(!Number.isInteger(item[key])||item[key]<1||item[key]>10000))item[key]=null;
      if(key==='unitPrice'&&(item[key]<0||item[key]>1000000))item[key]=null;
      if(key==='product') {const found=state.catalogue.find(c=>c.name===item.product);if(found){item.system=found.system;$('[data-item-field="system"]',card).value=found.system;}}
      changed();renderQuestions();showCatalogueWarnings();
    }));
    $$('[data-row-action]',card).forEach(button=>button.addEventListener('click',()=>{
      const index=state.quote.items.findIndex(i=>i.id===id),action=button.dataset.rowAction;
      if(action==='delete')state.quote.items.splice(index,1);
      if(action==='copy'){if(state.quote.items.length>=200){toast('Bu demo en fazla 200 kalem destekler.',true);return;}state.quote.items.splice(index+1,0,{...clone(state.quote.items[index]),id:crypto.randomUUID()});}
      if(action==='up'&&index>0)[state.quote.items[index-1],state.quote.items[index]]=[state.quote.items[index],state.quote.items[index-1]];
      state.quote.skipped=state.quote.skipped.filter(p=>!p.startsWith('items.'));
      renderItems();changed({cards:true});showCatalogueWarnings();
    }));
    $('.drag-handle',card).addEventListener('dragstart',event=>{state.dragId=id;event.dataTransfer.setData('application/x-blindmax-item',id);event.dataTransfer.effectAllowed='move';card.classList.add('dragging');});
    card.addEventListener('dragover',event=>{if(state.dragId){event.preventDefault();card.classList.add('drag-over');}});
    card.addEventListener('dragleave',()=>card.classList.remove('drag-over'));
    card.addEventListener('drop',event=>{
      if(!state.dragId)return;event.preventDefault();const from=state.quote.items.findIndex(i=>i.id===state.dragId),to=state.quote.items.findIndex(i=>i.id===id);
      if(from>=0&&to>=0){const [item]=state.quote.items.splice(from,1);state.quote.items.splice(to,0,item);state.quote.skipped=state.quote.skipped.filter(p=>!p.startsWith('items.'));renderItems();changed({cards:true});}
      state.dragId=null;
    });
    card.addEventListener('dragend',()=>{state.dragId=null;$$('.drag-over,.dragging').forEach(el=>el.classList.remove('drag-over','dragging'));});
  });
  decorateItemExtras();updateTotals();
}
function addItem() {
  if(state.quote.items.length>=200){toast('Bu demo en fazla 200 kalem destekler.',true);return;}
  state.quote.items.push({priceMode:'adet',floor:'',room:'',note:'',id:crypto.randomUUID(),product:'',system:'',colour:'',width:null,height:null,unit:'mm',quantity:1,unitPrice:null});
  renderItems();changed({cards:true});$('.item-card:last-child')?.scrollIntoView({behavior:'smooth',block:'nearest'});$('.item-card:last-child .product-name')?.focus();
}
function questions() {
  const q=state.quote,list=[];
  const add=(path,label,kind='text',options=[])=>{if(!q.skipped.includes(path))list.push({path,label,kind,options});};
  if(!q.customer.name)add('customer.name','Teklif kimin adına hazırlanacak?');
  q.items.forEach((item,i)=>{
    if(!item.product)add(`items.${i}.product`,`${i+1}. kalem için ürün hangisi?`,'text',state.catalogue.slice(0,3).map(c=>c.name));
    if(item.quantity===null)add(`items.${i}.quantity`,`${i+1}. kalem kaç adet?`,'number',['1','2','4']);
    if(item.unitPrice===null)add(`items.${i}.unitPrice`,`${i+1}. kalemin birim fiyatı nedir?`,'number');
    if(/blind|screen|perde|sineklik|honeycomb/i.test(item.product+' '+item.system)){
      if(item.width===null)add(`items.${i}.width`,`${i+1}. kalemin genişliği kaç ${item.unit}?`,'number');
      if(item.height===null)add(`items.${i}.height`,`${i+1}. kalemin yüksekliği kaç ${item.unit}?`,'number');
    }
  });
  return list;
}
function renderQuestions() {
  const cards=questions();
  if($('#questions').closest('details'))$('#questions').closest('details').hidden=!cards.length;
  $('#questions').innerHTML=cards.length?`<div class="questions-heading"><span class="green-dot"></span>NETLEŞTİRELİM <b>${cards.length}</b></div>`+cards.map((c,i)=>`<div class="question-card" data-card="${i}"><span class="question-number">${String(i+1).padStart(2,'0')}</span><p>${esc(c.label)}</p>${c.options.length?`<div class="quick-options">${c.options.map(v=>`<button data-answer="${esc(v)}">${esc(v)}</button>`).join('')}</div>`:''}<div class="question-answer"><input type="${c.kind==='number'?'number':'text'}" placeholder="Yanıtını yaz" aria-label="${esc(c.label)}" ${c.kind==='number'?'min="0" step="0.01"':''}><button class="icon-button" data-submit-answer aria-label="Yanıtı uygula">${icon('check')}</button></div><button class="skip-button" data-skip>Boş bırak / Geç ↗</button></div>`).join(''):'';
  $$('.question-card').forEach(el=>{
    const c=cards[Number(el.dataset.card)];
    const answer=value=>{if(value==='')return;const n=Number(value);if(c.kind==='number'&&(!Number.isFinite(n)||n<0||(c.path.endsWith('.quantity')&&(!Number.isInteger(n)||n<1)))){toast('Geçerli bir değer girin.',true);return;}set(c.path,c.kind==='number'?n:value);if(c.path.endsWith('.product')){const found=state.catalogue.find(p=>p.name===value);if(found)set(c.path.replace(/product$/,'system'),found.system);}fillFields();renderItems();changed({cards:true});showCatalogueWarnings();};
    $$('[data-answer]',el).forEach(b=>b.addEventListener('click',()=>answer(b.dataset.answer)));
    $('[data-submit-answer]',el).addEventListener('click',()=>answer($('input',el).value));
    $('input',el).addEventListener('keydown',e=>{if(e.key==='Enter')answer(e.target.value);});
    $('[data-skip]',el).addEventListener('click',()=>{set(c.path,c.kind==='number'?null:'');state.quote.skipped.push(c.path);fillFields();renderItems();changed({cards:true});});
  });
}
function showCatalogueWarnings() {
  const list=[];
  state.quote.items.forEach((item,i)=>{
    const c=state.catalogue.find(c=>c.name===item.product);
    if(c?.maxWidth&&item.width*(item.unit==='cm'?10:1)>c.maxWidth)list.push(`${i+1}. kalem: kayıtlı azami genişlik ${c.maxWidth} mm. Ölçüyü doğrulayın.`);
    if(c?.colours.length&&item.colour&&!c.colours.includes(item.colour))list.push(`${i+1}. kalem: renk ürün kaydında doğrulanmamış.`);
  });
  $('#catalogueWarnings').innerHTML=list.map(s=>`<p>${icon('book')}${esc(s)}</p>`).join('');
}
function fillAll() {fillFields();renderItems();renderQuestions();showCatalogueWarnings();updateTotals();}
function sample() {
  const q=clone(state.defaults);
  q.customer.name='Örnek Müşteri';q.customer.address='Sample Street, London';q.meta.number='BM-DEMO-001';
  q.items=[810,840,840,820].map((height,i)=>({id:crypto.randomUUID(),product:'Honeycomb Pleated Blinds',system:'Honeycomb',colour:'',width:2720,height,unit:'mm',quantity:1,unitPrice:357.49}));
  q.terms.notes='Four individual honeycomb blinds. Final measurements and opening direction to be confirmed before manufacture.';
  return q;
}
function loadQuote(q,{sample=false,saved=false}={}) {
  const same=state.quote?.id===q.id&&state.quote?.meta.number===q.meta.number;if(!same){state.attachments=[];renderAttachments();$('#promptInput').value='';$('#aiConsent').checked=false;}
  state.quote=clone(q);state.serverVersion=saved?(q._serverVersion||state.serverVersion):null;delete state.quote._serverVersion;state.isSample=sample;state.revision++;state.savedRevision=saved?state.revision:-1;fillAll();writeDraft();requestRender();loadAssistantConversation();
}
async function requestRender() {
  clearTimeout(state.renderTimer);
  if(state.renderBusy){state.needsRender=true;return;}
  if(state.renderedRevision===state.revision)return;
  state.renderBusy=true;state.needsRender=false;const revision=state.revision,payload=clone(state.quote);
  $('#previewStatus').innerHTML='<i class="working"></i>LaTeX derleniyor…';$('#previewError').hidden=true;$('#downloadButton').classList.add('pending');
  try{
    const result=await api('/api/render',payload);
    if(revision!==state.revision){state.needsRender=true;return;}
    state.lastRender=result;state.renderedRevision=revision;
    const stage=$('#documentStage');
    if(result.images?.length){
      stage.innerHTML='';
      await Promise.all(result.images.map((src,i)=>new Promise((resolve,reject)=>{
        const page=new Image();page.className='pdf-page';page.alt=`Teklif PDF önizlemesi, sayfa ${i+1}`;page.setAttribute('role','img');
        let retry=0;page.onload=()=>resolve();page.onerror=()=>{if(retry++<1)page.src=src+'?retry='+Date.now();else reject(new Error('PDF sayfası yüklenemedi. Bağlantıyı kontrol edip PDF indir ile yeniden deneyin.'));};stage.append(page);page.src=src;
      })));
    }
    else stage.innerHTML=`<iframe class="pdf-frame" src="${esc(result.url)}#toolbar=0&navpanes=0&view=FitH" title="Gerçek LaTeX PDF önizlemesi"></iframe>`;
    $('#previewStatus').innerHTML='<i></i>Önizleme güncel';$('#pageCount').textContent=`A4 · ${result.pages || 1} sayfa`;
    $('#printButton').disabled=false;
  }catch(error){$('#previewError').hidden=false;$('#previewError').textContent=error.message;$('#previewStatus').innerHTML='<i class="error-dot"></i>Önizleme güncellenemedi';}
  finally{state.renderBusy=false;$('#downloadButton').classList.remove('pending');if(state.needsRender){state.needsRender=false;setTimeout(requestRender,150);}}
}
function message(role,body,extra='') {
  const el=document.createElement('div');el.className='message '+role;
  el.innerHTML=`<span class="message-avatar">${role==='assistant'?icon('sparkles'):'S'}</span><div><strong>${role==='assistant'?'BlindMax Asistan':'Sen'}</strong><p>${esc(body)}</p>${extra}</div>`;
  $('#conversation').append(el);el.scrollIntoView({behavior:'smooth',block:'nearest'});return el;
}
async function generate() {
  if(state.generating)return;
  const text=$('#promptInput').value.trim();
  if(!text&&!state.attachments.length){toast('Bir not yaz veya fotoğraf ekle.',true);return;}
  state.generating=true;$('#generateButton').disabled=true;$('#generateButton').innerHTML='<span class="button-spinner"></span>Taslak hazırlanıyor…';
  message('user',text || `${state.attachments.length} fotoğraf ekledim.`);
  const pending=message('assistant','Fotoğrafları ve notlarını okuyorum…');pending.classList.add('thinking');
  const initialRevision=state.revision;
  try{
    const result=await api('/api/extract',{text,images:state.attachments.map(a=>a.data),model:$('#visionModel').value,useNvidia:$('#useNvidia').checked});
    state.apiCalls=result.apiCalls;$('#apiCounter').textContent=`${state.apiCalls} AI isteği`;
    pending.remove();
    const apply=()=>{
      const base=state.isSample?clone(state.defaults):clone(state.quote);
      for(const [key,value] of Object.entries(result.quote.customer)){if(value || !base.customer[key])base.customer[key]=value;}
      if(result.quote.items.length)base.items=result.quote.items;
      if(result.financeFields)for(const [key,value] of Object.entries(result.financeFields)){if(Object.hasOwn(base.finance,key))base.finance[key]=value;}
      base.skipped=[];loadQuote(base);state.isSample=false;
      $('#promptInput').value='';state.attachments=[];renderAttachments();
      const warning=result.warnings.length?' '+result.warnings.join(' '):'';
      message('assistant',result.summary+` ${questions().length?questions().length+' alanı netleştirebilir veya boş bırakabilirsin.':'Tüm alanları elle düzenleyebilirsin.'}`+warning,`<span class="provider-trace">${esc(result.providers.join(' → '))} → Yerel kontrol</span>`);
    };
    if(initialRevision!==state.revision){const m=message('assistant','Taslak hazır. Bu sırada formu düzenledin; yeni taslağı uygulamak için aşağıya tıkla.','<button class="button outline apply-draft">Taslağı uygula</button>');$('.apply-draft',m).addEventListener('click',()=>{apply();m.remove();});}
    else apply();
  }catch(error){pending.remove();message('assistant',error.message);toast('Taslak oluşturulamadı; mevcut form korunuyor.',true);try{const s=await api('/api/status');state.apiCalls=s.apiCalls;$('#apiCounter').textContent=`${s.apiCalls} AI isteği`;}catch{}}
  finally{state.generating=false;$('#generateButton').disabled=false;$('#generateButton').innerHTML=icon('sparkles')+'Taslak oluştur <span class="button-arrow">↗</span>';}
}
async function addFiles(files) {
  for(const file of files){
    if(state.attachments.length>=4){toast('En fazla 4 fotoğraf ekleyebilirsin.',true);break;}
    if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>6_000_000){toast('JPG, PNG veya WebP seç; dosya en fazla 6 MB olmalı.',true);continue;}
    const data=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=reject;reader.readAsDataURL(file);});
    state.attachments.push({name:file.name,data,id:crypto.randomUUID()});
  }
  renderAttachments();$('#imageInput').value='';
}
function renderAttachments(){
  $('#attachments').innerHTML=state.attachments.map(a=>`<div class="attachment"><img src="${a.data}" alt="Yüklenen fotoğraf"><span>${esc(a.name)}</span><button class="tiny-button" data-remove="${a.id}" aria-label="Fotoğrafı kaldır">${icon('close')}</button></div>`).join('');
  $$('[data-remove]').forEach(b=>b.addEventListener('click',()=>{state.attachments=state.attachments.filter(a=>a.id!==b.dataset.remove);renderAttachments();}));
}
async function save() {
  try{const revision=state.revision,result=await api('/api/quotes',state.quote);state.quote.id=result.quote.id;state.savedRevision=revision;updateTotals();writeDraft();toast('Teklif bu bilgisayara kaydedildi.');}
  catch(error){toast(error.message,true);}
}
async function history() {
  $('#historyDialog').showModal();$('#historyList').textContent='Kayıtlar yükleniyor…';
  try{
    const quotes=await api('/api/quotes');
    $('#historyList').innerHTML=quotes.length?quotes.map(q=>`<article class="history-card"><div><strong>${esc(q.customer||'İsimsiz müşteri')}</strong><span>${esc(q.number)} · ${esc(q.updated.replace('T',' '))}</span></div><button class="button outline" data-open="${q.id}">Aç</button><button class="icon-button" data-clone="${q.id}" aria-label="Teklifi kopyala">${icon('copy')}</button></article>`).join(''):'<div class="empty-history">Henüz kaydedilmiş teklif yok.<p>“Kaydet” ile ilk teklifini arşivle.</p></div>';
    $$('[data-open],[data-clone]').forEach(b=>b.addEventListener('click',async()=>{try{const q=await api('/api/quotes/'+(b.dataset.open||b.dataset.clone));if(b.dataset.clone){q.id=null;q.meta.number+='-COPY';}loadQuote(q,{saved:!!b.dataset.open});$('#historyDialog').close();}catch(e){toast(e.message,true);}}));
  }catch(e){$('#historyList').textContent=e.message;}
}
async function download(kind='pdf') {
  const button=kind==='pdf'?$('#downloadButton'):$('#texButton');button.disabled=true;
  try{
    if(state.renderedRevision!==state.revision){await requestRender();for(let n=0;n<125&&state.renderBusy;n++)await new Promise(r=>setTimeout(r,1000));}
    if(state.renderedRevision!==state.revision||!state.lastRender)throw new Error('Önizleme henüz güncel değil. Derleme tamamlanınca tekrar dene.');
    let blob;
    if(state.lastRender.pdfBase64&&kind==='pdf')blob=new Blob([Uint8Array.from(atob(state.lastRender.pdfBase64),c=>c.charCodeAt(0))],{type:'application/pdf'});
    else if(state.lastRender.texSource&&kind==='tex')blob=new Blob([state.lastRender.texSource],{type:'application/x-tex'});
    else{const response=await fetch(kind==='pdf'?state.lastRender.url:state.lastRender.texUrl);if(!response.ok)throw new Error('Dosya alınamadı.');blob=await response.blob();}
    const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=(state.quote.meta.number||'BlindMax-Quotation').replace(/[^a-zA-Z0-9_-]/g,'_')+'.'+kind;a.click();auditAction(kind==='pdf'?'quote.pdf_downloaded':'quote.latex_downloaded');setTimeout(()=>URL.revokeObjectURL(url),10000);
  }catch(e){toast(e.message,true);}finally{button.disabled=false;}
}
function setupEvents() {
  bindFields();
  $('#addItemButton').addEventListener('click',addItem);$('#addItemBottom').addEventListener('click',addItem);
  $('#sampleButton').addEventListener('click',()=>{loadQuote(sample(),{sample:true});toast('Örnek teklif açıldı. İstediğin alanı değiştirebilirsin.');});
  $('#newButton').addEventListener('click',()=>{loadQuote(state.defaults);toast('Yeni teklif açıldı.');});
  $('#examplePrompt').addEventListener('click',()=>{$('#promptInput').value='Demo Müşteri için teklif: 2 adet Honeycomb Pleated Blinds, her biri 85 cm genişlik × 200 cm yükseklik, tanesi £125. Ayrıca montaj £80.';$('#promptInput').focus();});
  $('#sampleImageButton').addEventListener('click',async()=>{try{const r=await fetch('/demo-measurements.png');if(!r.ok)throw new Error('Örnek fotoğraf alınamadı.');await addFiles([new File([await r.blob()],'demo-measurements.png',{type:'image/png'})]);toast('Örnek fotoğraf eklendi. Taslak oluştur ile deneyebilirsin.');}catch(e){toast(e.message,true);}});
  $('#generateButton').addEventListener('click',generate);$('#promptInput').addEventListener('keydown',e=>{if((e.metaKey||e.ctrlKey)&&e.key==='Enter'){e.preventDefault();generate();}});
  $('#dropzone').addEventListener('click',()=>$('#imageInput').click());$('#dropzone').addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();$('#imageInput').click();}});
  $('#imageInput').addEventListener('change',e=>addFiles(e.target.files));
  $('#dropzone').addEventListener('dragover',e=>{e.preventDefault();$('#dropzone').classList.add('over');});$('#dropzone').addEventListener('dragleave',()=>$('#dropzone').classList.remove('over'));
  $('#dropzone').addEventListener('drop',e=>{e.preventDefault();$('#dropzone').classList.remove('over');addFiles(e.dataTransfer.files);});
  $$('.tab').forEach(button=>button.addEventListener('click',()=>{$$('.tab').forEach(b=>b.classList.toggle('active',b===button));$$('.tab-content').forEach(p=>p.classList.toggle('active',p.dataset.content===button.dataset.tab));$('#editorScroll').scrollTop=0;}));
  $('#themeButton').addEventListener('click',()=>{const theme=document.documentElement.dataset.theme==='dark'?'light':'dark';document.documentElement.dataset.theme=theme;localStorage.setItem('blindmax-ui-theme',theme);});
  $('#saveButton').addEventListener('click',save);$('#historyButton').addEventListener('click',history);$('#closeHistory').addEventListener('click',()=>$('#historyDialog').close());
  $('#historyDialog').addEventListener('click',e=>{if(e.target===$('#historyDialog'))$('#historyDialog').close();});
  $('#downloadButton').addEventListener('click',()=>download('pdf'));
  $('#printButton').addEventListener('click',()=>{if(state.renderedRevision!==state.revision)return;const win=window.open(state.lastRender.url,'_blank');if(win)win.addEventListener('load',()=>win.print(),{once:true});});
  $$('[data-preset]').forEach(b=>b.addEventListener('click',()=>{state.quote.terms.payment='50% deposit before production; remaining balance payable '+(b.dataset.preset==='fitting'?'on completion of installation.':'on delivery.');state.quote.terms.installation=b.dataset.preset==='fitting'?'Installation included only where itemised in this quotation. Final access and fitting arrangements to be confirmed.':'';fillFields();changed();}));
}
async function init() {
  document.documentElement.dataset.theme=localStorage.getItem('blindmax-ui-theme')||'dark';
  try{
    const status=await api('/api/status');state.user=status.user;state.token=status.token;state.catalogue=status.catalogue;state.defaults=status.defaultQuote;state.apiCalls=status.apiCalls;
    $('#productsList').innerHTML=state.catalogue.map(c=>`<option value="${esc(c.name)}"></option>`).join('');
    $('#connectionIndicator').innerHTML=`<i class="${status.nvidia?'':'error-dot'}"></i>${status.nvidia?'NVIDIA hazır':'Elle düzenleme modu'}`;
    $('#apiCounter').textContent=`${state.apiCalls} AI isteği`;$('#useNvidia').checked=status.nvidia;
    let restored;try{restored=JSON.parse(localStorage.getItem(draftKey()) || (state.user?.username==='admin'?localStorage.getItem('blindmax-quote-draft'):null));}catch{}
    if(restored){const valid=await api('/api/validate',restored);state.quote=valid.quote;if(state.quote.id){try{const saved=await api('/api/quotes/'+state.quote.id);const same=equalData(saved.quote,valid.quote);state.serverVersion=restored._serverVersion??(same?saved.version:0);if(same)state.savedRevision=state.revision;}catch{}}}else{state.quote=clone(state.defaults);state.isSample=false;}
    setupEvents();fillAll();requestRender();
    if(!status.compiler)toast('LaTeX derleyicisi bulunamadı; form ve kayıt işlemleri kullanılabilir.',true);
  }catch(error){toast('Sunucu bağlantısı kurulamadı: '+error.message,true);$('#connectionIndicator').textContent='Sunucu çevrimdışı';throw error;}
}
// Session bootstrap is in team.js.
