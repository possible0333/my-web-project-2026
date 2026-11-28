(function(){
  'use strict';
  const fields=[
    ['marketing','マーケ'],['economy','経済'],['supplements','サプリ'],['art','化粧品'],
    ['hair','ﾍｱｹｱ'],['gh','G&H'],['xs','XS'],['food','食品'],['detergent','洗剤'],
    ['water','浄水器'],['air','空気'],['bath','バス浄'],['qcw','QCW']
  ];
  const levels=['初めて聞く','名前は知っている','聞いたことがある','基本を覚えている途中','概要を理解している','資料を見ながら説明できる','自分の言葉で説明できる','基本的な質問に答えられる','人に教えられる','自信を持って教え、実践を支援できる','絶大な自信あり'];
  const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const band=value=>Number.isInteger(value)&&value>=0&&value<=10?Math.floor(value/2):-1;
  let panel,connect,people=[],records=new Map(),loading=false,saving=false,editing=null;

  let sortKey='name',sortDirection='asc';
  const nameOrder=(a,b)=>String(a.name||'').localeCompare(String(b.name||''),'ja')||String(a.id).localeCompare(String(b.id));

  function comparePeople(a,b){
    if(sortKey==='name')return nameOrder(a,b)*(sortDirection==='asc'?1:-1);
    const left=records.get(a.id)?.[sortKey],right=records.get(b.id)?.[sortKey];
    const leftMissing=band(left)<0,rightMissing=band(right)<0;
    if(leftMissing!==rightMissing)return leftMissing?1:-1;
    if(leftMissing)return nameOrder(a,b);
    return (left-right)*(sortDirection==='asc'?1:-1)||nameOrder(a,b);
  }

  function heading(key,label){
    const order=sortKey===key?(sortDirection==='asc'?'ascending':'descending'):'none';
    return '<th scope="col" aria-sort="'+order+'"><span>'+label+'</span><div class="skills-sort">'+['asc','desc'].map(direction=>{
      const description=key==='name'?(direction==='asc'?'五十音順':'五十音逆順'):(direction==='asc'?'点数が低い順':'点数が高い順');
      return '<button type="button" data-skill-sort="'+key+'" data-direction="'+direction+'" aria-label="'+label+'を'+description+'に並べ替え" aria-pressed="'+(sortKey===key&&sortDirection===direction)+'" title="'+description+'">'+(direction==='asc'?'▲':'▼')+'</button>';
    }).join('')+'</div></th>';
  }

  function mount(element,getClient){
    if(panel)return;
    panel=element;connect=getClient;
    panel.innerHTML=`<div class="skills-toolbar"><label>名前で検索<input type="search" id="skillsSearch" placeholder="名前を入力"></label><button type="button" class="btn" id="skillsReload">更新</button></div>
      <p id="skillsState" role="status"></p><div class="skills-scroll" tabindex="0" aria-label="スキル一覧。横にスクロールできます"></div>
      <div class="skills-legend">${levels.map((text,i)=>`<span class="skill-band-${band(i)}"><b>${i}点</b> ${text}</span>`).join('')}<span>— 未採点</span></div>
      <dialog id="skillsDialog"><form id="skillsForm"><h3 id="skillsPerson"></h3><div class="skills-actions"><button type="button" class="btn" id="skillsCancelTop">キャンセル</button><button class="btn primary" id="skillsSaveTop" type="submit">保存</button></div><p>0〜10点で採点してください。保存すると全員に共有されます。</p><div class="skills-inputs"></div><p id="skillsError" role="alert"></p><div class="skills-actions"><button type="button" class="btn" id="skillsCancel">キャンセル</button><button class="btn primary" id="skillsSave" type="submit">保存</button></div></form></dialog>`;
    panel.querySelector('#skillsSearch').addEventListener('input',render);
    panel.querySelector('#skillsReload').addEventListener('click',reload);
    panel.querySelectorAll('#skillsCancel,#skillsCancelTop').forEach(button=>button.addEventListener('click',()=>{if(!saving)panel.querySelector('dialog').close();}));
    panel.querySelector('dialog').addEventListener('cancel',e=>{if(saving)e.preventDefault();});
    panel.querySelector('#skillsForm').addEventListener('submit',save);
    panel.querySelector('.skills-scroll').addEventListener('click',e=>{
      const sortButton=e.target.closest('[data-skill-sort]');
      if(sortButton){
        sortKey=sortButton.dataset.skillSort;sortDirection=sortButton.dataset.direction;
        const scroll=panel.querySelector('.skills-scroll'),left=scroll.scrollLeft,top=scroll.scrollTop;
        render();
        panel.querySelector('[data-skill-sort="'+sortKey+'"][data-direction="'+sortDirection+'"]').focus({preventScroll:true});
        scroll.scrollLeft=left;scroll.scrollTop=top;
        return;
      }
      const button=e.target.closest('[data-skill-edit]');
      if(button)edit(button.dataset.skillEdit);
    });
  }

  function setPeople(items){
    people=items.filter(p=>p.id).slice().sort((a,b)=>String(a.name||'').localeCompare(String(b.name||''),'ja'));
    if(panel&&!panel.hidden)reload();
  }

  function render(){
    const query=panel.querySelector('#skillsSearch').value.trim().toLocaleLowerCase();
    const filtered=people.filter(p=>String(p.name||'').toLocaleLowerCase().includes(query)).sort(comparePeople);
    panel.querySelector('.skills-scroll').innerHTML=filtered.length?`<table class="skills-table"><thead><tr>${heading('name','名前')}${fields.map(([key,label])=>heading(key,label)).join('')}</tr></thead><tbody>${filtered.map(person=>{
      const row=records.get(person.id)||{};
      return `<tr><th scope="row"><span>${esc(person.name||'名前未設定')}</span><button type="button" class="btn" data-skill-edit="${esc(person.id)}" aria-label="${esc(person.name)}のスキルを修正">修正</button></th>${fields.map(([key,label])=>{
        const value=row[key],level=band(value);
        return `<td><span class="skill-score skill-band-${level}" aria-label="${label} ${level<0?'未採点':value+'点'}">${level<0?'—':value}</span></td>`;
      }).join('')}</tr>`;
    }).join('')}</tbody></table>`:'<p class="skills-empty">該当するアップロード済みマップがありません。</p>';
  }

  async function client(){
    const session=await connect();
    if(!session?.client)throw Error('共有サーバーに接続できません。接続を確認して更新してください。');
    return session.client;
  }

  async function reload(){
    if(loading||!panel)return;
    loading=true;
    panel.querySelector('#skillsReload').disabled=true;
    panel.querySelector('#skillsState').textContent='スキルチェックを読み込み中…';
    try{
      const db=await client(),rows=[];
      for(let offset=0;;offset+=500){
        const result=await db.from('business_map_skills').select('*').order('user_id').range(offset,offset+499);
        if(result.error)throw result.error;
        rows.push(...result.data);
        if(result.data.length<500)break;
      }
      records=new Map(rows.map(row=>[row.user_id,row]));
      render();
      panel.querySelector('#skillsState').textContent='誰でも「修正」から採点できます。表は横にスクロールできます。';
    }catch(error){
      panel.querySelector('#skillsState').textContent='読み込めませんでした：'+error.message;
      panel.querySelector('.skills-scroll').replaceChildren();
    }finally{
      loading=false;panel.querySelector('#skillsReload').disabled=false;
    }
  }

  function edit(id){
    const person=people.find(p=>p.id===id);
    if(!person||loading)return;
    editing={id,original:records.get(id)};
    panel.querySelector('#skillsPerson').textContent=person.name+'のスキルチェック';
    panel.querySelector('#skillsError').textContent='';
    panel.querySelector('.skills-inputs').innerHTML=fields.map(([key,label])=>{
      const value=editing.original?.[key];
      return `<label>${label}<select name="${key}"><option value="" ${value==null?'selected':''}>未採点</option>${Array.from({length:11},(_,n)=>`<option value="${n}" ${value===n?'selected':''}>${n}点 ${levels[n]}</option>`).join('')}</select></label>`;
    }).join('');
    panel.querySelector('dialog').showModal();
  }

  async function save(event){
    event.preventDefault();
    if(saving||!editing)return;
    saving=true;
    const buttons=panel.querySelectorAll('#skillsSave,#skillsSaveTop');
    buttons.forEach(button=>{button.disabled=true;button.textContent='保存中…';});
    panel.querySelectorAll('#skillsCancel,#skillsCancelTop').forEach(button=>button.disabled=true);
    panel.querySelector('#skillsError').textContent='';
    try{
      const values={};
      for(const [key] of fields){
        const raw=panel.querySelector(`select[name="${key}"]`).value;
        const value=raw===''?null:Number(raw);
        if(value!==null&&band(value)<0)throw Error('点数は0〜10の整数で入力してください。');
        values[key]=value;
      }
      const db=await client();
      const query=editing.original
        ?db.from('business_map_skills').update(values).eq('user_id',editing.id).eq('revision',editing.original.revision)
        :db.from('business_map_skills').insert({user_id:editing.id,...values});
      const result=await query.select('*');
      if(result.error?.code==='23505'||!result.error&&result.data?.length!==1){
        throw Error('別の人が先に更新しました。キャンセルして一覧の「更新」後に、もう一度修正してください。');
      }
      if(result.error)throw result.error;
      records.set(editing.id,result.data[0]);
      panel.querySelector('dialog').close();
      render();
      panel.querySelector('#skillsState').textContent='保存しました。他の端末でも「更新」で確認できます。';
    }catch(error){
      panel.querySelector('#skillsError').textContent='保存できませんでした：'+error.message;
    }finally{
      saving=false;buttons.forEach(button=>{button.disabled=false;button.textContent='保存';});
      panel.querySelectorAll('#skillsCancel,#skillsCancelTop').forEach(button=>button.disabled=false);
    }
  }
  async function backup(){
    const db=await client(),maps=[],scores=[];
    for(let offset=0;;offset+=500){
      const result=await db.from('business_maps').select('user_id,name')
        .or('map_data->>schema.neq.bar-events-upload-v1,map_data->>schema.is.null')
        .order('user_id').range(offset,offset+499);
      if(result.error)throw result.error;
      maps.push(...result.data);
      if(result.data.length<500)break;
    }
    for(let offset=0;;offset+=500){
      const result=await db.from('business_map_skills').select('user_id,updated_at,'+fields.map(([key])=>key).join(','))
        .order('user_id').range(offset,offset+499);
      if(result.error)throw result.error;
      scores.push(...result.data);
      if(result.data.length<500)break;
    }
    const byId=new Map(scores.map(row=>[row.user_id,row]));
    return {
      schema:'business-map-skills-backup-v1',exportedAt:new Date().toISOString(),
      fields:fields.map(([key,label])=>({key,label})),
      levels:levels.map((label,score)=>({score,label})),
      people:maps.map(person=>{
        const row=byId.get(person.user_id)||{};
        return {userId:person.user_id,name:person.name,updatedAt:row.updated_at||null,
          scores:Object.fromEntries(fields.map(([key])=>[key,band(row[key])>=0?row[key]:null]))};
      })
    };
  }
  window.SkillCheck={mount,setPeople,reload,backup};
})();
