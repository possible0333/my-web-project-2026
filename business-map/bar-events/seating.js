(function(){
'use strict';
const tables={balcony:['バルコニー',14],black:['黒長テ',4],round:['丸白テ',6],stand:['立ちテ',4],pair:['2人席',2],white:['白長テ',10]};
const $=id=>document.getElementById(id);
const part=s=>['A','B','AB'].includes(s)?'AB':['C','D','CD'].includes(s)?'CD':'unset';
const parts={AB:'AB（1部）',CD:'CD（2部）',unset:'時間未定'};
const slotOf=e=>e.slots?.[0]||'unset';
const valid=e=>e.status==='yes'&&!e.cancelled&&!e.adminDeleted;
window.createBarSeating=function({esc,labels,admin,password,render}){
 let date='',plan={},revision=0,draft=null,people=[],ready=false,saving=false,token=0,selected='AB',notice='',lastFilter='';
 const controls=$('seatControls'),map=$('seatMap');
 function reset(){draft=null;notice='';}
 function value(e,source=plan){const v=source[e.id];return v?.slot===slotOf(e)?v:{seat:'',task:'',slot:slotOf(e)};}
 async function load(){
  if(!date||draft||saving)return;
  const request=++token;
  try{
   const {client}=await BarCloud.connect();
   const {data,error}=await client.from('bar_seating').select('plan,revision').eq('event_date',date).maybeSingle();
   if(request!==token||draft)return;
   if(error)throw error;
   plan=data?.plan||{};revision=data?.revision||0;ready=true;notice='';
  }catch{if(request!==token)return;ready=false;notice='配置を取得できませんでした。一覧を更新してください。';}
  render();
 }
 function sync(event,confirmed,filter){
  const next=event?.date||'';
  if(next!==date){date=next;reset();plan={};revision=0;ready=false;token++;lastFilter='';if(date)load();}
  if(!admin()&&draft)reset();
  people=confirmed.filter(valid);
  if(lastFilter!==filter){lastFilter=filter;selected=filter==='all'?'AB':part(filter);}
  controls.innerHTML=(admin()&&ready&&people.length?(draft?'<button data-seat-save class="primary">配置・担当を保存</button><button data-seat-cancel>キャンセル</button>':'<button data-seat-edit>配置・担当を編集</button>'):'')+'<span role="status">'+esc(notice||(!ready&&date?'配置を読み込み中…':draft?'保存すると全員に共有されます。':''))+'</span>';
  controls.classList.toggle('editing',!!draft);
  draw();
 }
 function row(e){
  if(!valid(e)||!ready)return '';
  const v=value(e,draft||plan);
  if(!draft||!admin())return '<div class="seat-info"><span>'+esc(tables[v.seat]?.[0]||'未配置')+'</span>'+esc(v.task)+'</div>';
  return '<div class="seat-edit" data-id="'+esc(e.id)+'"><select aria-label="'+esc(e.name)+'の配置"><option value="">未配置</option>'+Object.entries(tables).map(([k,[name]])=>'<option value="'+k+'" '+(v.seat===k?'selected':'')+'>'+name+(k==='white'?'（女子専用）':'')+'</option>').join('')+'</select><input maxlength="80" aria-label="'+esc(e.name)+'の担当" placeholder="担当・何をする？" value="'+esc(v.task)+'"></div>';
 }
 function draw(){
  const list=people.filter(e=>part(slotOf(e))===selected),seated=k=>list.filter(e=>value(e).seat===k);
  const names=arr=>arr.map(e=>'<span class="seat-name '+(e.kind==='prospect'?'pink':'')+'">'+esc((slotOf(e)==='unset'?'':slotOf(e)+' · ')+e.name)+'</span>').join('');
  const tabs={AB:parts.AB,CD:parts.CD};if(people.some(e=>!e.slots?.length)||selected==='unset')tabs.unset='時間未定';
  map.innerHTML='<div class="row"><h2 class="grow">座席レイアウト</h2><span class="muted">保存済みの配置</span></div><div class="seat-tabs">'+Object.keys(tabs).map(k=>'<button data-time-seat="'+k+'" aria-pressed="'+(selected===k)+'">'+tabs[k]+'</button>').join('')+'</div><p class="seat-count">'+esc(tabs[selected])+'　'+list.length+'人 ／ 未配置 '+seated('').length+'人</p><div class="seat-scroll"><div class="floor"><div class="counter">カウンター　使用不可</div>'+Object.entries(tables).map(([k,[name,cap]])=>{
   const guests=seated(k);
   return '<section class="desk '+k+'"><strong>'+name+(k==='white'?' ・ 女子専用':'')+'</strong><small>'+guests.length+' / '+(k==='white'?'8〜10':cap)+'人</small><div>'+names(guests)+'</div></section>';
  }).join('')+'</div></div>'+(seated('').length?'<div class="seat-wait"><strong>未配置</strong>'+names(seated(''))+'</div>':'');
 }
 map.onclick=ev=>{const b=ev.target.closest('[data-time-seat]');if(b){selected=b.dataset.timeSeat;draw();}};
 $('viewRows').addEventListener('input',ev=>{
  const box=ev.target.closest('.seat-edit');if(!box||!admin()||!draft||saving)return;
  const e=people.find(x=>x.id===box.dataset.id);if(!e)return;
  const select=box.querySelector('select'),old=value(e,draft),seat=select.value;
  if(seat!==old.seat&&seat==='white'&&!confirm('白長テは女子専用です。'+e.name+'さんをこの席に配置してよいですか？')){select.value=old.seat;return;}
  draft[e.id]={seat,task:box.querySelector('input').value,slot:slotOf(e),confirmed:seat==='white'};
 });
 controls.onclick=async ev=>{
  if(!admin()||!ready||saving||!people.length)return;
  if(ev.target.hasAttribute('data-seat-edit')){token++;draft={...plan};notice='';render();return;}
  if(ev.target.hasAttribute('data-seat-cancel')){reset();render();load();return;}
  if(!ev.target.hasAttribute('data-seat-save')||!draft)return;
  const next={},counts={};
  for(const e of people){
   const v=value(e,draft),key=part(v.slot)+v.seat;
   if(v.seat&&(counts[key]=(counts[key]||0)+1)>tables[v.seat][1]){
    controls.querySelector('span').textContent=parts[part(v.slot)]+' の'+tables[v.seat][0]+'が定員を超えています。';return;
   }
   if(v.seat||v.task.trim())next[e.id]={...v,task:v.task.trim()};
  }
  const current=date; saving=true;token++;
  controls.querySelector('span').textContent='保存中…';
  document.querySelectorAll('.seat-edit input,.seat-edit select,#seatControls button').forEach(x=>x.disabled=true);
  try{
   const {client}=await BarCloud.connect();
   if(!admin()||date!==current||!draft)throw Error('管理者モードと開催日を確認してください');
   const {data,error}=await client.rpc('bar_save_seating',{p_password:password(),p_date:date,p_revision:revision,p_plan:next});
   if(error||!data?.revision)throw Error(data?.error||error?.message||'保存できませんでした');
   if(current===date){plan=next;revision=data.revision;reset();notice='配置・担当を保存しました';}
  }catch(err){if(current===date)notice=err.message;}
  finally{saving=false;render();}
 };
 return {sync,row,load,editing:()=>!!draft};
};
})();
