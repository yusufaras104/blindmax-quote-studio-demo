'use strict';
let teamBooted=false,chatTimer=null,chatChannel='team',proposal=null,undoStack=[],assistantTurns=[],historySequence=0;
function draftKey(){return 'blindmax-quote-draft:'+state.user.id;}
function undoKey(){return 'blindmax-ai-undo:'+state.user.id;}
function saveUndo(){try{localStorage.setItem(undoKey(),JSON.stringify(undoStack.slice(-20)));}catch{}$('#undoAi').disabled=!undoStack.length;}
function auditAction(action){api('/api/activity',{action,quoteId:state.quote?.id||''}).catch(()=>{});}
function refreshUser(user){state.user=user;$('#accountBadge').textContent=(user.firstName||user.username)+(user.role==='admin'?' · Yönetici':'');$('#adminButton').hidden=true;$('#adminChannel').hidden=user.role!=='admin';if($('#taskChannel'))$('#taskChannel').hidden=user.role!=='admin';if($('#accountNav'))$('#accountNav').textContent=user.role==='admin'?'Yönetim':'Profilim';}
function decorateItemExtras(){
  $$('.item-card').forEach((card,index)=>{
    const item=state.quote.items[index];if(!item||card.querySelector('.item-extras'))return;
    const div=document.createElement('div');div.className='item-extras fields-grid';
    div.innerHTML=`<label class="mini-field"><span>Kat / Bölge</span><input data-extra="floor" value="${esc(item.floor||'')}" aria-label="Kat ${index+1}"></label><label class="mini-field"><span>Oda / Konum</span><input data-extra="room" value="${esc(item.room||'')}" aria-label="Oda ${index+1}"></label><label class="mini-field"><span>Fiyat türü</span><select data-extra="priceMode" aria-label="Fiyat türü ${index+1}"><option value="adet">Adet</option><option value="m2" ${item.priceMode==='m2'?'selected':''}>m²</option></select></label>`;
    card.append(div);$$('[data-extra]',div).forEach(input=>input.addEventListener('input',()=>{item[input.dataset.extra]=input.value;changed();}));
  });
}
function downloadJson(){
  if(!state.quote)return;const body={schema:'blindmax.quote-studio',version:3,exportedAt:new Date().toISOString(),quote:state.quote};
  const url=URL.createObjectURL(new Blob([JSON.stringify(body,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download=(state.quote.meta.number||'BlindMax')+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),10000);auditAction('quote.exported');
}
async function importJson(file){
  if(!file)return;
  try{
    if(file.size>5_000_000)throw new Error('JSON dosyası en fazla 5 MB olabilir.');
    const raw=JSON.parse(await file.text());const content=raw?.quote||raw;if(!content||typeof content!=='object'||Array.isArray(content)||!['rows','items','meta','customer'].some(k=>Object.hasOwn(content,k)))throw new Error('Bu dosyada teklif verisi bulunamadı.');const result=await api('/api/validate',raw);
    localStorage.setItem(draftKey()+':previous',JSON.stringify(state.quote));
    result.quote.id=null;loadQuote(result.quote);undoStack=[];saveUndo();auditAction('quote.imported');toast('JSON yüklendi. Ölçüler, adetler ve fiyatlar aktarıldı. Kaydet ile arşivleyebilirsin.');
  }catch(e){toast('JSON yüklenemedi: '+e.message,true);}finally{$('#jsonFile').value='';}
}
async function save(){
  const button=$('#saveButton');button.disabled=true;
  try{const revision=state.revision;const savingQuote=state.quote;const result=await api('/api/quotes',{quote:savingQuote,version:state.serverVersion??0});if(state.quote!==savingQuote){toast('Önceki teklif arşive kaydedildi.');return;}state.quote.id=result.quote.id;state.serverVersion=result.version;state.savedRevision=revision;writeDraft();updateTotals();toast(`Teklif kaydedildi · Revizyon ${result.version}`);}
  catch(e){toast(e.message,true);}finally{button.disabled=false;}
}
async function history(){
  const sequence=++historySequence;
  if(!$('#historyDialog').open)$('#historyDialog').show();$('#historyList').textContent='Teklifler yükleniyor…';
  try{
    const records=await api('/api/quotes?q='+encodeURIComponent($('#historySearch').value.trim()));if(sequence!==historySequence)return;
    $('#historyList').innerHTML=records.length?records.map(q=>`<article class="history-card"><div><strong>${esc(q.customer||'İsimsiz müşteri')}</strong><span>${esc(q.number)} · ${esc(q.ownerName)} · R${q.version}<br>${esc(new Date(q.updated).toLocaleString('tr-TR'))}</span></div><div class="history-actions"><button class="button outline" data-open="${esc(q.id)}">Aç</button><button class="button outline" data-revisions="${esc(q.id)}">Revizyonlar</button><button class="button outline" data-clone="${esc(q.id)}">Kopyala</button></div></article>`).join(''):'<div class="empty-history">Eşleşen teklif bulunamadı.</div>';
    $$('[data-open],[data-clone]').forEach(button=>button.addEventListener('click',async()=>{
      try{button.disabled=true;const record=await api('/api/quotes/'+encodeURIComponent(button.dataset.open||button.dataset.clone));const q=record.quote;
      if(button.dataset.clone){q.id=null;q.meta.number+='-COPY';loadQuote(q);}else{q._serverVersion=record.version;loadQuote(q,{saved:true});}
      undoStack=[];saveUndo();$('#historyDialog').close();}catch(e){toast(e.message,true);}finally{button.disabled=false;}
    }));
    $$('[data-revisions]').forEach(b=>b.addEventListener('click',()=>showRevisions(b.dataset.revisions)));
  }catch(e){$('#historyList').textContent=e.message;}
}
async function showRevisions(id){
  try{const revisions=await api('/api/quotes/'+encodeURIComponent(id)+'/revisions');$('#revisionsDialog').show();
  $('#revisionsList').innerHTML=revisions.length?revisions.map((r,i)=>`<article class="revision-row"><div><strong>Revizyon ${r.version} · ${esc(r.quote.meta.number)}</strong><small>${esc(r.updatedBy)} · ${esc(new Date(r.updated).toLocaleString('tr-TR'))}</small></div><button class="button outline" data-restore-revision="${i}">Forma getir</button></article>`).join(''):'Henüz kayıtlı revizyon yok.';
  $$('[data-restore-revision]').forEach(b=>b.addEventListener('click',async()=>{try{const record=await api('/api/quotes/'+encodeURIComponent(id));const r=revisions[Number(b.dataset.restoreRevision)];state.serverVersion=record.version;r.quote._serverVersion=record.version;loadQuote(r.quote,{saved:true});state.savedRevision=-1;updateTotals();auditAction('quote.revision_restored');$('#revisionsDialog').close();$('#historyDialog').close();toast('Eski revizyon forma alındı. Kaydet ile yeni revizyon oluştur.');}catch(e){toast(e.message,true);}}));
  }catch(e){toast(e.message,true);}
}
function collectDiff(before,after,path=''){
  const changes=[];const keys=new Set([...Object.keys(before||{}),...Object.keys(after||{})]);
  for(const key of keys){if(['id','extensions','skipped'].includes(key))continue;const a=before?.[key],b=after?.[key],p=path?path+'.'+key:key;
    if(JSON.stringify(a)===JSON.stringify(b))continue;
    if(a&&b&&typeof a==='object'&&typeof b==='object'&&!Array.isArray(a)&&!Array.isArray(b))changes.push(...collectDiff(a,b,p));else changes.push({path:p,before:a,after:b});}
  return changes;
}
function reviewAi(candidate,reply,revision){
  const changes=collectDiff(state.quote,candidate);if(!changes.length){message('assistant',reply||'Değişiklik önerilmedi.');return;}
  proposal={candidate,revision};$('#aiReviewSummary').textContent=reply;
  const show=v=>typeof v==='object'?JSON.stringify(v,null,2):String(v??'Boş');
  $('#aiDiff').innerHTML=changes.map(c=>`<div class="ai-diff-row"><strong>${esc(c.path)}</strong><pre class="before">Önce: ${esc(show(c.before))}</pre><pre>Sonra: ${esc(show(c.after))}</pre></div>`).join('');$('#aiReviewDialog').showModal();
}
async function generate(){
  if(state.generating)return;
  const recentConversation=clone(assistantTurns);const text=$('#promptInput').value.trim(),mode=$('#assistantMode').value,provider=$('#aiProvider').value;
  if(!text&&!state.attachments.length){toast('Bir mesaj yazın veya görsel ekleyin.',true);return;}
  if(!$('#aiConsent').checked){toast('Seçili sağlayıcıya içerik gönderme onayını işaretleyin.',true);return;}
  if(state.attachments.length&&(mode==='consult'||provider!=='evren')){toast('Fotoğraflar için EVREN ve Sıfırdan oluştur modunu seçin. Mevcut teklifin metniyle danışabilirsiniz.',true);return;}
  state.generating=true;$('#generateButton').disabled=true;message('user',text||'Ölçü fotoğrafından teklif oluştur.');const pending=message('assistant','Önerini hazırlıyorum…');const revision=state.revision;
  try{
    let candidate,reply;
    if(state.attachments.length){const result=await api('/api/extract',{text,images:state.attachments.map(a=>a.data),model:$('#visionModel').value,useNvidia:$('#useNvidia').checked,consent:true});candidate=result.quote;candidate.id=null;reply=result.summary+' '+result.warnings.join(' ');}
    else{const base=mode==='create'?{...clone(state.defaults),meta:clone(state.quote.meta),appearance:clone(state.quote.appearance),terms:clone(state.quote.terms)}:clone(state.quote);const result=await api('/api/assist',{text,mode,provider,model:$('#visionModel').value,quote:base,consent:true,history:recentConversation,assistantQuoteId:state.quote.id});candidate=result.candidate;reply=result.reply;}
    pending.remove();message('assistant','Öneri hazır; henüz uygulanmadı. '+reply);assistantTurns.push({role:'user',content:text},{role:'assistant',content:reply});try{localStorage.setItem(conversationKey(),JSON.stringify(assistantTurns.slice(-20)));}catch{}
    if(revision!==state.revision){toast('Form değişti; öneriyi güncel form için tekrar isteyin.',true);return;}
    reviewAi(candidate,'Henüz uygulanmadı. '+reply,revision);
  }catch(e){pending.remove();message('assistant',e.message);toast('Mevcut teklifiniz korunuyor.',true);}
  finally{state.generating=false;$('#generateButton').disabled=false;}
}
async function loadUsers(){
  const users=await api('/api/users');$('#userList').innerHTML=users.map((u,i)=>`<article class="user-row"><div><strong>${esc(u.firstName+' '+u.lastName)} <span class="mono">@${esc(u.username)}</span></strong><small>${u.role==='admin'?'Yönetici':'Kullanıcı'} · ${u.active?'Aktif':'Pasif'} · ${esc(u.email||u.phone||'İletişim girilmemiş')}</small></div><button class="button outline" data-edit-user="${i}">Düzenle</button></article>`).join('');
  $$('[data-edit-user]').forEach(b=>b.addEventListener('click',()=>{const u=users[Number(b.dataset.editUser)];$('#editUserId').value=u.id;for(const [field,key]of Object.entries({newUsername:'username',newFirstName:'firstName',newLastName:'lastName',newPhone:'phone',newEmail:'email',newRole:'role'}))$('#'+field).value=u[key]||'';$('#newPassword').value='';$('#newActive').checked=u.active;$('#userForm').scrollIntoView({block:'start'});}));
}
async function loadActivity(){const events=await api('/api/activity');$('#activityList').innerHTML=events.map(e=>`<div class="event-row"><code>${esc(e.action)}</code><div><strong>${esc(e.actor)}</strong><small>${esc(new Date(e.at).toLocaleString('tr-TR'))} · ${esc(e.target)} ${esc(e.details?.number||'')}</small>${e.details?.prompt?`<details><summary>Asistan konuşması</summary><p>${esc(e.details.prompt)}</p><p>${esc(e.details.reply||'')}</p></details>`:''}</div></div>`).join('')||'Henüz işlem yok.';}
async function refreshChat(){
  if($('#teamChat').hidden||document.hidden)return;
  try{const messages=await api('/api/messages?channel='+chatChannel);const box=$('#chatMessages');const signature=messages.map(m=>m.id).join('|');if(box.dataset.signature!==signature){box.innerHTML=messages.map(m=>`<article class="chat-message"><strong>${esc(m.name)}</strong><p>${esc(m.text)}</p><small>${esc(new Date(m.at).toLocaleString('tr-TR'))}</small></article>`).join('')||'<p class="section-description">İlk mesajı sen yaz.</p>';box.dataset.signature=signature;box.scrollTop=box.scrollHeight;}}
  catch(e){if(e.message.includes('yetki')){$('#teamChat').hidden=true;}else $('#chatUnread').textContent='Bağlantı yok';}
}
function selectChannel(channel){chatChannel=channel;$('#teamChannel').classList.toggle('active',channel==='team');$('#adminChannel').classList.toggle('active',channel==='admin');refreshChat();}
function resetUserForm(){$('#userForm').reset();$('#editUserId').value='';$('#userError').textContent='';}
function setupTeam(){
  if(teamBooted)return;teamBooted=true;
  $('#jsonDownload').addEventListener('click',downloadJson);$('#jsonUpload').addEventListener('click',()=>$('#jsonFile').click());$('#jsonFile').addEventListener('change',e=>importJson(e.target.files[0]));$('#latexDownload').addEventListener('click',()=>download('tex'));
  $('#newButton').addEventListener('click',()=>{state.serverVersion=null;undoStack=[];saveUndo();});
  $('#refreshHistory').addEventListener('click',history);$('#historySearch').addEventListener('keydown',e=>{if(e.key==='Enter')history();});
  $$('[data-close]').forEach(b=>b.addEventListener('click',()=>$('#'+b.dataset.close).close()));
  $('#logoutButton').addEventListener('click',async()=>{writeDraft();await api('/api/logout',{});location.reload();});
  $('#adminButton').addEventListener('click',async()=>{try{await loadUsers();$('#adminDialog').show();}catch(e){toast(e.message,true);}});
  $('#showUsers').addEventListener('click',()=>{$('#userManagement').hidden=false;$('#activityList').hidden=true;loadUsers().catch(e=>toast(e.message,true));});
  $('#showActivity').addEventListener('click',()=>{$('#userManagement').hidden=true;$('#activityList').hidden=false;loadActivity().catch(e=>toast(e.message,true));});
  $('#cancelUserEdit').addEventListener('click',resetUserForm);
  $('#userForm').addEventListener('submit',async e=>{e.preventDefault();const body={id:$('#editUserId').value||null,username:$('#newUsername').value,password:$('#newPassword').value,firstName:$('#newFirstName').value,lastName:$('#newLastName').value,phone:$('#newPhone').value,email:$('#newEmail').value,role:$('#newRole').value,active:$('#newActive').checked};try{await api('/api/users',body);resetUserForm();await loadUsers();toast('Kullanıcı kaydedildi.');}catch(error){$('#userError').textContent=error.message;}});
  $('#approveAi').addEventListener('click',()=>{if(!proposal)return;if(proposal.revision!==state.revision){toast('Form değişti; öneriyi yeniden oluşturun.',true);$('#aiReviewDialog').close();return;}undoStack.push({quote:clone(state.quote),version:state.serverVersion,after:clone(proposal.candidate),at:Date.now()});const version=state.serverVersion;const id=state.quote.id;loadQuote(proposal.candidate);state.quote.id=id;state.serverVersion=version;writeDraft();saveUndo();auditAction('ai.applied');proposal=null;$('#aiReviewDialog').close();toast('AI önerisi uygulandı. Geri al düğmesiyle dönebilirsin.');});
  $('#undoAi').addEventListener('click',()=>{const previous=undoStack.pop();if(!previous)return;const version=state.serverVersion;const current=clone(state.quote);for(const c of collectDiff(previous.quote,previous.after||state.quote)){const parts=c.path.split('.');let target=current;for(const part of parts.slice(0,-1))target=target[part];target[parts.at(-1)]=clone(c.before);}loadQuote(current);state.serverVersion=version;saveUndo();auditAction('ai.undone');toast('AI işlemi öncesindeki teklif geri getirildi.');});
  $('#assistantMode').addEventListener('change',()=>{$('#generateButton').textContent=$('#assistantMode').value==='consult'?'Danış / Değişiklik öner':'Taslak oluştur';});
  $('#languageTerms').addEventListener('click',()=>{if(state.quote.meta.language==='tr'){state.quote.terms={notes:'Ölçü ve ürün özellikleri üretim öncesinde teyit edilecektir.',installation:'Ürünlerin tedariki ve kurulumu BlindMax tarafından yapılacaktır.',payment:`%${state.quote.finance.deposit} kapora üretim öncesinde, kalan bakiye teslimatta ödenir.`,delivery:'Tahmini teslimat, kapora sonrasında planlamaya bağlı olarak 7–14 gündür.'};}else state.quote.terms=clone(state.defaults.terms);fillFields();changed();toast('Standart koşullar seçilen dilde uygulandı.');});
  $('#teamChatToggle').addEventListener('click',()=>{$('#teamChat').hidden=!$('#teamChat').hidden;if(!$('#teamChat').hidden)selectChannel(chatChannel);});$('#closeChat').addEventListener('click',()=>$('#teamChat').hidden=true);
  $('#teamChannel').addEventListener('click',()=>selectChannel('team'));$('#adminChannel').addEventListener('click',()=>selectChannel('admin'));
  $('#chatForm').addEventListener('submit',async e=>{e.preventDefault();const text=$('#chatText').value;try{await api('/api/messages',{channel:chatChannel,text});$('#chatText').value='';await refreshChat();}catch(error){toast(error.message,true);}});
  chatTimer=setInterval(refreshChat,5000);setInterval(async()=>{if(document.hidden)return;try{const session=await api('/api/session');if(!session.user){writeDraft();location.reload();return;}refreshUser(session.user);state.token=session.token;}catch{}},30000);
}
async function enterWorkspace(session){
  if(state.workspaceStarting||state.workspaceReady)return;state.workspaceStarting=true;
  try{
  state.user=session.user;state.token=session.token;refreshUser(session.user);$('#loginPassword').value='';$('#loginSubmit').disabled=true;
  await init();setupTeam();initFeatures();$('#loginScreen').hidden=true;$('#studioWorkspace').hidden=false;document.body.classList.remove('locked');$('#loginSubmit').disabled=false;await loadAssistantConversation();try{undoStack=JSON.parse(localStorage.getItem(undoKey())||'[]');}catch{undoStack=[];}saveUndo();state.workspaceReady=true;
  }finally{state.workspaceStarting=false;}
}
$('#studioLogin').addEventListener('submit',async e=>{e.preventDefault();$('#loginSubmit').disabled=true;$('#loginError').textContent='';try{const result=await api('/api/login',{username:$('#loginUsername').value,password:$('#loginPassword').value});await enterWorkspace(result);}catch(error){$('#loginError').textContent=error.message;}finally{$('#loginSubmit').disabled=false;}});
(async()=>{try{const session=await api('/api/session');if(session.user)await enterWorkspace(session);}catch(error){$('#loginError').textContent=error.message;$('#loginSubmit').disabled=false;}})();

function conversationKey(){return 'blindmax-ai-conversation:'+state.user.id+':'+(state.quote.id||state.quote.meta.number);}
async function loadAssistantConversation(){
  if(!state.user||!state.quote)return;const ident=state.quote.id;
  try{assistantTurns=JSON.parse(localStorage.getItem(conversationKey())||'[]');}catch{assistantTurns=[];}
  if(ident){try{const events=await api('/api/assistant-history?quoteId='+encodeURIComponent(ident));if(state.quote.id!==ident)return;if(events.length)assistantTurns=events.flatMap(e=>[{role:'user',content:e.details.prompt},{role:'assistant',content:e.details.reply}]);}catch{}}
  $('#conversation').innerHTML='';if(assistantTurns.length)assistantTurns.slice(-20).forEach(m=>message(m.role,m.content));else message('assistant','Ürün ve ölçülerden teklif oluşturabilir veya mevcut teklifin koşulları ve görünümü hakkında danışabilirsin. Öneriler onayından sonra uygulanır.');
}
