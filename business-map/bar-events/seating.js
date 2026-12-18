(function(){
'use strict';
const tables={balcony:['バルコニー',14],black:['黒長テ',4],round:['丸白テ',6],stand:['立ちテ',4],pair:['2人席',2],white:['白長テ',10]};
const $=id=>document.getElementById(id);
const staff={kitchen1:['1部 キッチン'],drinks1:['1部 酒'],kitchen2:['2部 キッチン'],drinks2:['2部 酒']};
const positions={...tables,...staff,kitchen:['部未定 キッチン'],drinks:['部未定 酒']};
const part=s=>['A','B','AB'].includes(s)?'AB':['C','D','CD'].includes(s)?'CD':'unset';
const parts={AB:'AB（1部）',CD:'CD（2部）',unset:'時間未定'};
const slotOf=e=>e.slots?.[0]||'unset';
const valid=e=>e.status==='yes'&&!e.cancelled&&!e.adminDeleted;
window.createBarSeating=function({esc,labels,admin,password,render}){
 let date='',plan={},revision=0,draft=null,people=[],ready=false,saving=false,token=0,notice='';
 const controls=$('seatControls'),map=$('seatMap');
 function reset(){draft=null;notice='';}
 function value(e,source=plan){
  const v=source[e.id],slot=slotOf(e);
  if(!v)return {seat:'',task:'',slot};
  let seat=v.seat;
  if(seat==='kitchen'||seat==='drinks')seat+=({AB:'1',CD:'2'}[part(v.slot)]||'');
  if(seat&&!tables[seat])return {...v,seat:e.kind==='member'?seat:'',slot};
  return v.slot===slot?v:{seat:'',task:'',slot};
 }
 function staffPicker(e){
  if(!draft||!admin()||!valid(e)||e.kind!=='member')return '';
  const current=value(e,draft).seat;
  return '<select class="staff-picker" data-id="'+esc(e.id)+'" aria-label="'+esc(e.name)+'のスタッフ担当"><option value="">スタッフなし</option>'+Object.entries(staff).map(([k,[label]])=>'<option value="'+k+'" '+(current===k?'selected':'')+'>'+label+'</option>').join('')+'</select>';
 }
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
 function sync(event,confirmed){
  const next=event?.date||'';
  if(next!==date){date=next;reset();plan={};revision=0;ready=false;token++;if(date)load();}
  if(!admin()&&draft)reset();
  people=confirmed.filter(valid);

  controls.innerHTML=(admin()&&ready&&people.length?(draft?'<button data-seat-save class="primary">配置・担当を保存</button><button data-seat-cancel>キャンセル</button>':'<button data-seat-edit>配置・担当を編集</button>'):'')+'<span role="status">'+esc(notice||(!ready&&date?'配置を読み込み中…':draft?'スタッフと座席はどちらか一方を選択。保存すると全員に共有されます。':''))+'</span>';
  controls.classList.toggle('editing',!!draft);
  draw();
 }
 function row(e){
  if(!valid(e)||!ready)return '';
  const v=value(e,draft||plan);
  if(!draft||!admin())return '<div class="seat-info"><span>'+esc(positions[v.seat]?.[0]||'未配置')+'</span>'+esc(v.task)+'</div>';
  return '<div class="seat-edit" data-id="'+esc(e.id)+'"><select aria-label="'+esc(e.name)+'の配置"><option value="">未配置</option>'+Object.entries(tables).map(([k,[name]])=>'<option value="'+k+'" '+(v.seat===k?'selected':'')+'>'+name+(k==='white'?'（女子専用）':'')+'</option>').join('')+'</select><input maxlength="80" aria-label="'+esc(e.name)+'の担当" placeholder="担当・何をする？" value="'+esc(v.task)+'"></div>';
 }
 function draw(){
  const list=people.slice().sort((a,b)=>slotOf(a).localeCompare(slotOf(b))||a.name.localeCompare(b.name,'ja')),seated=k=>list.filter(e=>value(e).seat===k);
  const names=arr=>arr.map(e=>'<span class="seat-name '+(e.kind==='prospect'?'pink':'')+'">'+esc((slotOf(e)==='unset'?'未 · ':slotOf(e)+' · ')+e.name)+'</span>').join('');

  const crew='<aside class="bar-crew"><strong>スタッフ</strong>'+Object.entries(positions).filter(([key])=>staff[key]||(!tables[key]&&seated(key).length)).map(([key,[label]])=>'<section class="'+key+'"><b>'+label+'</b>'+(names(seated(key))||'<small>未配置</small>')+'</section>').join('')+'</aside>';
  map.innerHTML='<div class="row"><h2 class="grow">座席レイアウト</h2><span class="muted">保存済みの配置</span></div><p class="seat-count">全時間帯　'+list.length+'人 ／ 未配置 '+seated('').length+'人</p><div class="seat-scroll"><div class="floor">'+crew+'<div class="counter">カウンター　使用不可</div>'+Object.entries(tables).map(([k,[name,cap]])=>{
   const guests=seated(k);
   return '<section class="desk '+k+'"><strong>'+name+(k==='white'?' ・ 女子専用':'')+'</strong><small>'+'各部 '+(k==='white'?'8〜10':cap)+'人</small><div>'+names(guests)+'</div></section>';
  }).join('')+'</div></div>'+(seated('').length?'<div class="seat-wait"><strong>未配置</strong>'+names(seated(''))+'</div>':'');
 }

 $('viewRows').addEventListener('input',ev=>{
  if(!admin()||!draft||saving)return;
  const picker=ev.target.closest('.staff-picker');
  if(picker){
   const e=people.find(x=>x.id===picker.dataset.id&&x.kind==='member');
   if(!e||picker.value&&!staff[picker.value])return;
   const box=picker.closest('td').querySelector('.seat-edit');
   box.querySelector('select').value='';
   draft[e.id]={seat:picker.value,task:box.querySelector('input').value,slot:slotOf(e),confirmed:false};
   return;
  }
  const box=ev.target.closest('.seat-edit');if(!box)return;
  const e=people.find(x=>x.id===box.dataset.id);if(!e)return;
  const select=box.querySelector('select'),old=value(e,draft),seat=ev.target===select?select.value:old.seat;
  if(seat!==old.seat&&seat==='white'&&!confirm('白長テは女子専用です。'+e.name+'さんをこの席に配置してよいですか？')){select.value=old.seat;return;}
  const role=box.closest('td').querySelector('.staff-picker');
  if(role&&tables[seat])role.value='';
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
   if(tables[v.seat]&&(counts[key]=(counts[key]||0)+1)>tables[v.seat][1]){
    controls.querySelector('span').textContent=parts[part(v.slot)]+' の'+tables[v.seat][0]+'が定員を超えています。';return;
   }
   if(v.seat||v.task.trim())next[e.id]={...v,task:v.task.trim()};
  }
  const current=date; saving=true;token++;
  controls.querySelector('span').textContent='保存中…';
  document.querySelectorAll('.staff-picker,.seat-edit input,.seat-edit select,#seatControls button').forEach(x=>x.disabled=true);
  try{
   const {client}=await BarCloud.connect();
   if(!admin()||date!==current||!draft)throw Error('管理者モードと開催日を確認してください');
   const {data,error}=await client.rpc('bar_save_seating',{p_password:password(),p_date:date,p_revision:revision,p_plan:next});
   if(error||!data?.revision)throw Error(data?.error||error?.message||'保存できませんでした');
   if(current===date){plan=next;revision=data.revision;reset();notice='配置・担当を保存しました';}
  }catch(err){if(current===date)notice=err.message;}
  finally{saving=false;render();}
 };
 return {sync,row,staffPicker,load,editing:()=>!!draft};
};
})();
