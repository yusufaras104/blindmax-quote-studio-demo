'use strict';
let activePage='dashboard',panelMode='all',dashboardData=null,quoteSearchTimer=null,featuresReady=false;
const actionNames={
  'session.login':'Giriş yaptı','session.logout':'Çıkış yaptı','system.initialized':'Çalışma alanı açıldı',
  'quote.saved':'Teklifi kaydetti','quote.opened':'Teklifi açtı','quote.imported':'JSON teklif yükledi',
  'quote.exported':'JSON teklif indirdi','quote.pdf_downloaded':'PDF teklif indirdi',
  'quote.latex_downloaded':'LaTeX dosyası indirdi','quote.revision_restored':'Eski revizyonu forma getirdi',
  'ai.request':'AI asistana danıştı','ai.applied':'AI önerisini uyguladı','ai.undone':'AI değişikliğini geri aldı',
  'user.created':'Kullanıcı oluşturdu','user.updated':'Kullanıcı bilgilerini güncelledi',
  'chat.sent':'Ekip mesajı gönderdi','task.assigned':'Görev atadı','task.accept':'Görevi kabul etti',
  'task.done':'Görevi tamamlandı olarak işaretledi','profile.requested':'Profil değişikliği istedi',
  'profile.approved':'Profil değişikliğini onayladı','profile.rejected':'Profil değişikliğini reddetti'
};
function readableTime(value){return value?new Date(value).toLocaleString('tr-TR',{dateStyle:'medium',timeStyle:'short'}):'—';}
function eventHtml(e){
  const title=actionNames[e.action]||e.action.replaceAll('.',' · ');
  const subject=e.quoteNumber||e.details?.number||e.details?.title||e.details?.username||'';
  const customer=e.customer||e.details?.customer||'';
  return `<article class="activity-line"><span class="activity-symbol">${icon(e.action?.startsWith('quote.')?'file':e.action?.startsWith('task.')?'check':'history')}</span><div><strong>${esc(title)}</strong><p>${esc(e.actor||'Sistem')}${subject?' · '+esc(subject):''}${customer?' · '+esc(customer):''}</p><small>${esc(readableTime(e.at))}</small>${e.details?.prompt?`<details><summary>Asistan konuşması</summary><p>${esc(e.details.prompt)}</p><p>${esc(e.details.reply||'')}</p></details>`:''}</div></article>`;
}
async function loadActivity(){
  const events=await api('/api/activity');$('#activityList').innerHTML=events.map(eventHtml).join('')||'<p class="empty-copy">Henüz işlem yok.</p>';
}
function layoutKey(){return 'blindmax-panel-layout:'+state.user.id;}
function setPanelMode(mode){
  if(!['all','no-ai','no-preview','editor','ai','preview'].includes(mode))mode='all';
  panelMode=mode;const work=$('.workspace');work.dataset.layout=mode;
  $('#reopenAi').hidden=!['no-ai','editor','preview'].includes(mode);
  $('#reopenPreview').hidden=!['no-preview','editor','ai'].includes(mode);
  $('#restorePanels').hidden=mode==='all';
  $$('.panel-controls button[id^="focus"]').forEach(b=>b.classList.toggle('active',b.id==='focus'+(mode==='ai'?'Ai':mode==='editor'?'Editor':mode==='preview'?'Preview':'')));
  try{localStorage.setItem(layoutKey(),mode);}catch{}
}
function showPage(page){
  if(!['dashboard','studio','quotes','account'].includes(page))return;
  activePage=page;
  for(const [key,id] of Object.entries({dashboard:'dashboardPage',studio:'studioPage',quotes:'quotesPage',account:'accountPage'}))$('#'+id).hidden=key!==page;
  $$('.app-nav [data-page]').forEach(b=>b.classList.toggle('active',b.dataset.page===page));
  document.body.dataset.page=page;
  if(page==='dashboard')loadDashboard();
  if(page==='quotes')loadQuoteArchive();
  if(page==='account')loadAccountPage();
}
function quoteCard(q){
  const amount=q.total===null?'Fiyat girilmemiş':new Intl.NumberFormat('tr-TR',{style:'currency',currency:q.currency}).format(q.total/100);
  return `<article class="quote-line"><span class="quote-monogram">${icon('file')}</span><div><strong>${esc(q.number||'Numarasız teklif')}</strong><p>${esc(q.customer||'Alıcı belirtilmemiş')} · ${esc(q.ownerName||'')}</p><small>${esc(q.date||'')} · R${esc(q.version)}</small></div><span class="quote-amount">${esc(amount)}</span><button class="button outline" data-open-quote="${esc(q.id)}">Aç</button></article>`;
}
async function openArchiveQuote(id){
  try{const r=await api('/api/quotes/'+encodeURIComponent(id));r.quote._serverVersion=r.version;loadQuote(r.quote,{saved:true});undoStack=[];saveUndo();showPage('studio');toast('Teklif düzenlemeye açıldı.');}
  catch(e){toast(e.message,true);}
}
function bindQuoteOpen(root){$$('[data-open-quote]',root).forEach(b=>b.addEventListener('click',()=>openArchiveQuote(b.dataset.openQuote)));}
async function loadQuoteArchive(){
  const box=$('#quotesList');box.innerHTML='<p class="empty-copy">Teklifler yükleniyor…</p>';
  try{const data=await api('/api/quotes?q='+encodeURIComponent($('#quotesSearch').value.trim()));
    box.innerHTML=data.length?data.map(quoteCard).join(''):'<p class="empty-copy">Eşleşen teklif bulunamadı.</p>';bindQuoteOpen(box);
  }catch(e){box.textContent=e.message;}
}
function taskHtml(task){
  const labels={assigned:'Atandı',active:'Devam ediyor',waiting:'Karşı tarafın onayı bekleniyor',archived:'Tamamlandı / arşiv'};
  let controls='';
  if(task.status==='assigned'&&task.assigneeId===state.user.id)controls='<button class="button outline" data-task-action="accept">Görevi kabul et</button>';
  if(['active','waiting'].includes(task.status)){
    const assignee=task.assigneeId===state.user.id,creator=task.creatorId===state.user.id;
    if((assignee&&!task.assigneeDoneAt)||(creator&&!task.creatorDoneAt))controls='<button class="button outline" data-task-action="done">Benim için tamamlandı</button>';
  }
  return `<article class="task-line" data-task-id="${esc(task.id)}"><div class="task-top"><strong>${esc(task.title)}</strong><span class="status-pill ${esc(task.status)}">${labels[task.status]||esc(task.status)}</span></div><p>${esc(task.note||'')}</p><small>Atayan: ${esc(task.creatorName)} · Sorumlu: ${esc(task.assigneeName)} · ${esc(readableTime(task.createdAt))}</small>${controls}</article>`;
}
function bindTaskActions(root){$$('[data-task-action]',root).forEach(button=>button.addEventListener('click',async()=>{
  button.disabled=true;try{await api('/api/tasks/update',{id:button.closest('[data-task-id]').dataset.taskId,action:button.dataset.taskAction});toast('Görev durumu güncellendi.');await Promise.all([loadDashboard(),loadAccountPage()]);}
  catch(e){toast(e.message,true);}finally{button.disabled=false;}
}));}
async function loadDashboard(){
  if(activePage!=='dashboard'&&activePage!=='account')return;
  try{const data=await api('/api/dashboard');dashboardData=data;
    $('#dashboardGreeting').textContent=`Merhaba, ${state.user.firstName||state.user.username}.`;
    $('#dashboardActivityLabel').textContent=state.user.role==='admin'?'Tüm ekip':'Kendi işlemlerin';
    const active=data.tasks.filter(t=>t.status!=='archived'&&(state.user.role==='admin'||t.assigneeId===state.user.id));
    const totals=Object.entries(data.totals).map(([currency,pence])=>new Intl.NumberFormat('tr-TR',{style:'currency',currency}).format(pence/100)).join(' · ')||'—';
    const stats=[['Toplam teklif',data.quotes.length],['Aktif görev',active.length],['Fiyatlı teklifler toplamı',totals],state.user.role==='admin'?['Ekip üyesi',data.userCount]:['Arşivlenen görev',data.tasks.filter(t=>t.status==='archived').length]];
    $('#dashboardStats').innerHTML=stats.map(([label,value])=>`<div class="stat-card"><span>${esc(label)}</span><strong>${esc(value)}</strong></div>`).join('');
    const months=Object.entries(data.months).slice(-8),peak=Math.max(1,...months.map(([,v])=>v));
    $('#dashboardChart').innerHTML=months.length?months.map(([month,value])=>`<div class="bar-item"><span>${esc(value)}</span><i style="height:${Math.max(8,value/peak*100)}%"></i><small>${esc(month)}</small></div>`).join(''):'<p class="empty-copy">Henüz teklif hareketi yok.</p>';
    $('#dashboardTasks').innerHTML=active.slice(0,4).map(taskHtml).join('')||'<p class="empty-copy">Aktif görev yok.</p>';bindTaskActions($('#dashboardTasks'));
    $('#dashboardQuotes').innerHTML=data.quotes.slice(0,5).map(quoteCard).join('')||'<p class="empty-copy">Henüz kayıtlı teklif yok.</p>';bindQuoteOpen($('#dashboardQuotes'));
    $('#dashboardActivity').innerHTML=data.events.slice(0,8).map(eventHtml).join('')||'<p class="empty-copy">Henüz işlem yok.</p>';
    $('#dashboardTeamCard').hidden=state.user.role!=='admin';
    if(state.user.role==='admin')$('#dashboardTeam').innerHTML=`<table class="team-table"><thead><tr><th>Kullanıcı</th><th>Rol</th><th>Teklif</th><th>Aktif görev</th></tr></thead><tbody>${data.team.map(u=>`<tr><td><strong>${esc(u.name)}</strong><small>@${esc(u.username)}</small></td><td>${u.role==='admin'?'Yönetici':'Kullanıcı'}</td><td>${esc(u.quotes)}</td><td>${esc(u.activeTasks)}</td></tr>`).join('')}</tbody></table>`;
  }catch(e){$('#dashboardStats').textContent=e.message;}
}
async function loadAccountPage(){
  if(activePage!=='account')return;
  $('#accountTitle').textContent=state.user.role==='admin'?'Yönetim':'Profilim';
  $('#accountDescription').textContent=state.user.role==='admin'?'Ekibi, profil taleplerini ve görevleri yönet.':'Profil değişikliklerini talep et ve görevlerini takip et.';
  for(const [id,key] of Object.entries({profileUsername:'username',profileFirstName:'firstName',profileLastName:'lastName',profilePhone:'phone',profileEmail:'email'}))$('#'+id).value=state.user[key]||'';
  $('#profilePassword').value='';
  try{
    const [tasks,requests]=await Promise.all([api('/api/tasks'),api('/api/profile-requests')]);
    $('#accountTasks').innerHTML=tasks.map(taskHtml).join('')||'<p class="empty-copy">Görev kaydı yok.</p>';bindTaskActions($('#accountTasks'));
    const mine=requests.filter(r=>r.userId===state.user.id);
    $('#myProfileRequests').innerHTML=mine.length?`<h3>Profil taleplerim</h3>`+mine.slice(0,8).map(r=>`<div class="request-line"><strong>${esc(Object.keys(r.changes).join(', '))}</strong><small>${esc(readableTime(r.createdAt))} · ${r.status==='pending'?'Onay bekliyor':r.status==='approved'?'Onaylandı':'Reddedildi'}</small></div>`).join(''):'';
    const admin=state.user.role==='admin';$$('.admin-area').forEach(el=>el.hidden=!admin);
    if(admin){
      const users=await api('/api/users');$('#adminUserSummary').innerHTML=users.map(u=>`<div class="request-line"><strong>${esc(u.firstName+' '+u.lastName||u.username)} <span class="mono">@${esc(u.username)}</span></strong><small>${u.role==='admin'?'Yönetici':'Kullanıcı'} · ${u.active?'Aktif':'Pasif'}</small></div>`).join('');
      $('#approvalList').innerHTML=requests.filter(r=>r.status==='pending').map(r=>`<article class="request-line" data-request-id="${esc(r.id)}"><strong>@${esc(r.username)}</strong><p>${esc(Object.entries(r.changes).map(([k,v])=>k==='password'?'Yeni şifre':k+': '+v).join(' · '))}</p><small>${esc(readableTime(r.createdAt))}</small><div class="request-actions"><button class="button primary" data-decision="approve">Onayla</button><button class="button outline" data-decision="reject">Reddet</button></div></article>`).join('')||'<p class="empty-copy">Bekleyen talep yok.</p>';
      $$('[data-decision]').forEach(b=>b.addEventListener('click',async()=>{try{b.disabled=true;await api('/api/profile-requests/decide',{id:b.closest('[data-request-id]').dataset.requestId,decision:b.dataset.decision});toast('Profil talebi sonuçlandırıldı.');loadAccountPage();}catch(e){toast(e.message,true);}finally{b.disabled=false;}}));
      const events=await api('/api/activity');$('#accountActivity').innerHTML=events.slice(0,60).map(eventHtml).join('')||'<p class="empty-copy">İşlem yok.</p>';
    }
  }catch(e){toast(e.message,true);}
}
async function openLatexEditor(){
  try{const result=await api('/api/latex-source',state.quote);$('#latexSource').value=result.source;updateLatexLines();$('#latexDialog').show();}
  catch(e){toast(e.message,true);}
}
function updateLatexLines(){const box=$('#latexLines'),area=$('#latexSource');box.textContent=Array.from({length:area.value.split('\n').length},(_,i)=>i+1).join('\n');}
async function applyLatex(){
  const source=$('#latexSource').value;
  if(source.length>200000||!source.trim().startsWith('\\documentclass')){toast('LaTeX kodu \\documentclass ile başlamalı ve 200 KB sınırını aşmamalı.',true);return;}
  const old=state.quote.extensions?.customLatex;
  state.quote.extensions={...(state.quote.extensions||{}),customLatex:source};
  const button=$('#applyLatex');button.disabled=true;
  try{await api('/api/render',state.quote);changed();$('#latexDialog').close();toast('LaTeX kodu bu teklife uygulandı. Kaydet ile revizyonu sakla.');}
  catch(e){if(old===undefined)delete state.quote.extensions.customLatex;else state.quote.extensions.customLatex=old;toast(e.message,true);}
  finally{button.disabled=false;}
}
async function resetLatex(){
  delete state.quote.extensions.customLatex;changed();$('#latexDialog').close();toast('Standart şablona dönüldü. Kaydet ile sakla.');
}
async function refreshChat(){
  if($('#teamChat').hidden||document.hidden||chatChannel==='task')return;
  try{const messages=await api('/api/messages?channel='+chatChannel),box=$('#chatMessages');
    const signature=JSON.stringify(messages.map(m=>[m.id,m.text,m.editedAt]));if(box.dataset.signature===signature)return;
    box.innerHTML=messages.map(m=>`<article class="chat-message" data-message-id="${esc(m.id)}"><div class="chat-message-head"><strong>${esc(m.name)}</strong>${m.mine?`<span class="chat-message-actions"><button data-message-action="edit" aria-label="Mesajı düzenle">Düzenle</button><button data-message-action="delete" aria-label="Mesajı sil">Sil</button></span>`:''}</div><p>${esc(m.text)}</p><small>${esc(readableTime(m.at))}${m.editedAt?' · düzenlendi':''}</small></article>`).join('')||'<p class="section-description">İlk mesajı sen yaz.</p>';
    box.dataset.signature=signature;box.scrollTop=box.scrollHeight;
    $$('[data-message-action]',box).forEach(b=>b.addEventListener('click',async()=>{
      const card=b.closest('[data-message-id]'),id=card.dataset.messageId,action=b.dataset.messageAction;
      if(action==='edit'){
        const previous=$('p',card).textContent;card.insertAdjacentHTML('beforeend',`<div class="message-edit"><textarea maxlength="4000">${esc(previous)}</textarea><button class="button primary">Kaydet</button></div>`);
        const edit=$('.message-edit',card);b.closest('.chat-message-actions').hidden=true;
        $('button',edit).addEventListener('click',async()=>{try{await api('/api/messages/update',{id,action:'edit',text:$('textarea',edit).value});box.dataset.signature='';refreshChat();}catch(e){toast(e.message,true);}});
      }else if(confirm('Bu mesaj silinsin mi?')){try{await api('/api/messages/update',{id,action:'delete'});box.dataset.signature='';refreshChat();}catch(e){toast(e.message,true);}}
    }));
  }catch(e){if(e.message.includes('yetki'))$('#teamChat').hidden=true;else $('#chatUnread').textContent='Bağlantı yok';}
}
function initFeatures(){
  if(featuresReady)return;featuresReady=true;
  $$('#studioWorkspace [data-page]').forEach(b=>b.addEventListener('click',()=>showPage(b.dataset.page)));
  $('#dashboardHome').addEventListener('click',()=>showPage('dashboard'));
  $('#quotesSearchButton').addEventListener('click',loadQuoteArchive);
  $('#quotesSearch').addEventListener('input',()=>{clearTimeout(quoteSearchTimer);quoteSearchTimer=setTimeout(loadQuoteArchive,350);});
  $('#openAdminPopup').addEventListener('click',async()=>{try{await loadUsers();$('#adminDialog').show();}catch(e){toast(e.message,true);}});
  $('#profileRequestForm').addEventListener('submit',async e=>{e.preventDefault();const body={username:$('#profileUsername').value,password:$('#profilePassword').value,firstName:$('#profileFirstName').value,lastName:$('#profileLastName').value,phone:$('#profilePhone').value,email:$('#profileEmail').value};try{await api('/api/profile-requests',body);$('#profilePassword').value='';toast('Değişiklik talebin yöneticilere gönderildi.');loadAccountPage();}catch(error){toast(error.message,true);}});
  $('#hideAi').addEventListener('click',()=>setPanelMode(panelMode==='no-preview'?'editor':'no-ai'));
  $('#hidePreview').addEventListener('click',()=>setPanelMode(panelMode==='no-ai'?'editor':'no-preview'));
  $('#reopenAi').addEventListener('click',()=>setPanelMode(panelMode==='editor'?'no-preview':'all'));
  $('#reopenPreview').addEventListener('click',()=>setPanelMode(panelMode==='editor'?'no-ai':'all'));
  $('#focusAi').addEventListener('click',()=>setPanelMode(panelMode==='ai'?'all':'ai'));
  $('#focusEditor').addEventListener('click',()=>setPanelMode(panelMode==='editor'?'all':'editor'));
  $('#focusPreview').addEventListener('click',()=>setPanelMode(panelMode==='preview'?'all':'preview'));
  $('#restorePanels').addEventListener('click',()=>setPanelMode('all'));
  setPanelMode(localStorage.getItem(layoutKey())||'all');
  $('#texButton').addEventListener('click',openLatexEditor);
  $('#closeLatex').addEventListener('click',()=>$('#latexDialog').close());
  $('#applyLatex').addEventListener('click',applyLatex);$('#resetLatex').addEventListener('click',resetLatex);
  $('#latexSource').addEventListener('input',updateLatexLines);
  $('#latexSource').addEventListener('scroll',()=>$('#latexLines').scrollTop=$('#latexSource').scrollTop);
  $('#taskChannel').addEventListener('click',async()=>{chatChannel='task';$('#taskForm').hidden=false;$('#chatForm').hidden=true;$('#chatMessages').hidden=true;$$('#teamChat nav button').forEach(b=>b.classList.toggle('active',b.id==='taskChannel'));try{const users=await api('/api/users');$('#taskAssignee').innerHTML=users.filter(u=>u.active).map(u=>`<option value="${esc(u.id)}">${esc(u.firstName+' '+u.lastName||u.username)} · @${esc(u.username)}</option>`).join('');}catch(e){toast(e.message,true);}});
  for(const id of ['teamChannel','adminChannel'])$('#'+id).addEventListener('click',()=>{$('#taskForm').hidden=true;$('#chatForm').hidden=false;$('#chatMessages').hidden=false;$('#taskChannel').classList.remove('active');});
  $('#taskForm').addEventListener('submit',async e=>{e.preventDefault();try{await api('/api/tasks',{title:$('#taskTitle').value,note:$('#taskNote').value,assigneeId:$('#taskAssignee').value});$('#taskForm').reset();toast('Görev atandı. Sorumlu kişi kabul edebilir.');showPage('account');}catch(error){toast(error.message,true);}});
  showPage('dashboard');
}
