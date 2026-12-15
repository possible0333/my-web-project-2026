const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const B=require('../bonus-plan.js');
const person=(id,target,type='ABO',parentId='self',extra={})=>({id,target,type,parentId,status:'ordered',...extra});
const run=(self,members=[])=>B.calculate({self:person('self',self.target??10000,'ABO',null,self),members});
for(const [pv,r] of [[0,0],[29999,0],[30000,3],[89999,3],[90000,6],[180000,9],[360000,12],[600000,15],[1000000,18],[1500000,21]])assert.equal(B.rate(pv),r);
for(let n=0;n<=12;n++){
  const x=run({target:300000,bronze9Count:n,bronze15Count:n},[person('a',100000),person('b',100000),person('c',100000)]);
  assert.equal(x.items.bronze9,n===12?0:5000+Math.floor(n/3)*5000);
  assert.equal(x.items.bronze15,n===12?0:30000+Math.floor(n/3)*5000);
}
assert.equal(run({target:179999}).items.bronze9,0);
assert.equal(run({target:599999}).items.bronze15,0);
assert.equal(run({target:600000}).items.bronze9,0);
assert.equal(run({target:300000},[person('a',100000),person('b',100000)]).items.bronze9,0);
assert.equal(run({target:300000},[person('a',100000),person('b',100000),person('c',29999)]).items.bronze9,0);
assert.equal(run({target:300000},[person('a',100000),person('b',100000),person('c',89999)]).items.bronze15,0);
assert.equal(run({target:300000},[person('a',100000),person('b',100000),person('c',100000,'カスタマー')]).items.bronze9,0);
assert.equal(run({target:300000},[person('a',100000),person('b',100000,'ABO','a'),person('c',100000,'ABO','a')]).items.bronze9,0);
assert.equal(run({target:9999},[person('a',200000),person('b',200000),person('c',200000)]).items.bronze15,0);
assert.equal(run({target:600000},[person('a',100000),person('b',100000),person('c',100000,'ABO','self',{status:'next-month'})]).items.bronze9,5000);
assert.equal(run({target:10000},[person('a',0),person('a1',200000,'ABO','a'),person('b',200000),person('c',200000)]).items.bronze15,30000);
// FY2027 BSI table, tax-inclusive; direct sponsorship and personal PV only.
for(let n=0;n<=8;n++)assert.equal(run({},Array.from({length:n},(_,i)=>person('p'+i,10000,i%2?'カスタマー':'ABO','self',{bsiEligible:true}))).items.bsi,[0,2000,4000,9000,12000,15000,18000][Math.min(n,6)]);
assert.equal(run({target:9999},[person('p',10000,'ABO','self',{bsiEligible:true})]).items.bsi,0);
assert.equal(run({},[person('a',0),person('b',10000,'ABO','a',{bsiEligible:true})]).items.bsi,0);
assert.equal(run({},[person('a',9999,'ABO','self',{bsiEligible:true}),person('b',10000,'プロスペ','self',{bsiEligible:true}),person('c',10000,'カスタマー','self',{bsiEligible:true,status:'next-month'})]).items.bsi,2000);
// Contract bronze example: 180k group, 140k at 3%; actual 1.446*1.1 (not rounded 1.59).
const example=run({target:30000},[person('a',60000),person('b',50000),person('c',30000),person('d',10000,'カスタマー','self',{bsiEligible:true})]);
assert.equal(example.items.performance,19087);
assert.equal(Math.round(example.performanceGross),25768);
assert.equal(Math.round(example.performanceDistributed),6681);
assert.equal(example.items.bsi,2000);assert.equal(example.items.bronze9,5000);
assert.equal(example.totalIncome,26087);
// Customer volume is not deducted as if the customer were an ABO.
assert.equal(run({target:30000},[person('c',60000,'カスタマー')]).items.performance,8589);
assert.equal(run({target:30000},[person('c',60000,'ABO')]).items.performance,5726);
const nested=run({target:30000},[person('a',30000),person('b',60000,'ABO','a')]);
assert.equal(nested.items.performance,2863); // deduct direct group's gross, not its net payout
const sp1=run({target:1500000,spBonusEligible:true},[person('b',1500000)]);
assert.equal(sp1.award,1500000);assert.equal(sp1.items.leadership,143154);assert.equal(sp1.items.monthlyQ,100000);
const sp2=run({target:600000,spBonusEligible:true},[person('b',1500000)]);
assert.equal(sp2.sp,'II');assert.equal(sp2.items.leadership,57262);assert.equal(sp2.items.monthlyQ,20000);
assert.equal(run({target:600000},[person('b',1500000)]).items.monthlyQ,0);
const sp3=run({target:100000,spBonusEligible:true},[person('a',1500000),person('b',1500000)]);
assert.equal(sp3.sp,'III');assert.equal(sp3.items.monthlyQ,0);assert.equal(sp3.items.leadership,152698);
const throughSps=run({target:1500000,spBonusEligible:true},[person('a',100000),person('b',1500000,'ABO','a')]);
assert.equal(throughSps.items.leadership,152698);
const sps=run({target:100000,spBonusEligible:true},[person('b',1500000)]);
assert.equal(sps.items.leadership,0);assert.equal(sps.items.monthlyQ,0);
const repeat=run({repeatOrderEligible:true,repeatOrderMonth:3});assert.equal(repeat.items.repeatOrder,1000);
assert.equal(run({repeatOrderEligible:true,repeatOrderMonth:4}).items.repeatOrder,0);
assert.equal(run({repeatOrderMonth:3}).items.repeatOrder,0);
assert.equal(B.fields({bronze9Count:Infinity}).bronze9Count,0);
assert.equal(B.fields({type:'ABO',bsiEligible:'false'}).bsiEligible,false);
assert(run({},[person('orphan',99999,'ABO','missing')]).warnings.length);
// Shared serializer + actual restore mapper preserve settings/checkboxes.
const context={console,BonusPlan:B,ProspectActivity:require('../prospect-activity.js'),document:{readyState:'loading',addEventListener(){}},navigator:{userAgent:''}};context.window=context;
vm.createContext(context);
const share=fs.readFileSync(require.resolve('../v136-share.js'),'utf8').replace(/  if\(document\.readyState==='loading'\) document\.addEventListener\('DOMContentLoaded',bind,\{once:true\}\); else bind\(\);/,'  window.sharedPerson=sharedPerson;');
vm.runInContext(share,context);
const src=person('self',30000,'ABO',null,{cardUpdatedAt:1700000000000,bronze9Count:4,bronze15Count:7,otherMonthlyBonus:1234,repeatOrderEligible:true,repeatOrderMonth:6,spBonusEligible:true});
const saved=context.sharedPerson(src);
for(const [key,value] of Object.entries(B.fields(src)))assert.equal(saved[key],value,key);
const member=context.sharedPerson(person('m',10000,'カスタマー','self',{bsiEligible:true}));assert.equal(member.bsiEligible,true);
const app2=fs.readFileSync(require.resolve('../v103-app-2.js'),'utf8');
const start=app2.indexOf('function operationalMapToState('),end=app2.indexOf('\nfunction ',start+1);
vm.runInContext(app2.slice(start,end),context);
context.uid=()=>Math.random().toString();context.DEFAULT_SELF={};
const restored=context.operationalMapToState({people:[saved,member]});
for(const [key,value] of Object.entries(B.fields(src)))assert.equal(restored.self[key],value,key);
assert.equal(restored.members[0].bsiEligible,true);
const app1=fs.readFileSync(require.resolve('../v103-app-1.js'),'utf8');
const migrateStart=app1.indexOf('function migrate('),migrateEnd=app1.indexOf('\nfunction ',migrateStart+1);
context.statusMap={'appointment-open':true};
vm.runInContext(app1.slice(migrateStart,migrateEnd),context);
const migrated=context.migrate(restored);
assert.equal(migrated.self.bronze9Count,4);assert.equal(migrated.members[0].bsiEligible,true);
assert.equal(saved.cardUpdatedAt,1700000000000);assert.equal(restored.self.cardUpdatedAt,1700000000000);assert.equal(migrated.self.cardUpdatedAt,1700000000000);
vm.runInContext(fs.readFileSync(require.resolve('../bonus-ui.js'),'utf8'),context);
const html=context.BonusUI.panel({self:person('self',180000),members:[]});
assert(html.includes('現在9％'));assert(!html.includes('<p'));assert(!html.includes('PV→BV'));
assert.equal((html.match(/<b>/g)||[]).length,8);
console.log('Bonus boundaries, BSI, tax, differential, SP, persistence: passed');

const dual={self:person('self',20000,'ABO',null,{actual:10000,status:'befriend'}),members:[person('a',200000,'ABO','self',{actual:90000,status:'next-month',bsiEligible:true}),person('b',10000,'カスタマー','self',{actual:10000,status:'appointment-open',bsiEligible:true})]};
const actual=B.calculate(dual,'actual');
const equivalent={self:{...dual.self,target:dual.self.actual,status:'ordered'},members:dual.members.map(p=>({...p,target:p.actual,status:'ordered'}))};
assert.equal(actual.personalPv,20000);assert.equal(actual.items.bsi,4000);
assert.equal(actual.total,110000);assert.equal(actual.percent,6);assert.equal(actual.bsiCount,2);
assert.equal(actual.items.performance,Math.round((110000*.06-90000*.06)*1.446*1.1));
assert.equal(B.calculate({self:person('self',200000),members:[]},'actual').totalIncome,0);
const before=JSON.stringify(dual);B.calculate(dual,'actual');assert.equal(JSON.stringify(dual),before);
assert(html.includes('data-bonus-basis="plan"'));assert(html.includes('data-bonus-basis="actual"'));
console.log('Actual PV, status independence, branch distribution, BSI and plan isolation: passed');

// Personal PV qualification includes direct customers, not ABO group volume.
const personalState={self:person('self',0,'ABO',null,{actual:0}),members:[
  person('c',10000,'カスタマー','self',{actual:10000,bsiEligible:true}),
  person('a',0,'ABO','self',{actual:0,bsiEligible:true}),
  person('ac',10000,'カスタマー','a',{actual:10000})
]};
for(const basis of ['plan','actual']){
  const r=B.calculate(personalState,basis);
  assert.equal(r.personalPv,10000);assert.equal(r.bsiCount,2);assert.equal(r.items.bsi,4000);
  assert.equal(r.total,20000); // qualification must not double-count purchases
}
const bronzeCustomers={self:person('self',0),members:[person('c',10000,'カスタマー'),person('a',200000),person('b',200000),person('d',200000)]};
assert.equal(B.calculate(bronzeCustomers).items.bronze9,5000);
assert.equal(B.calculate(bronzeCustomers).items.bronze15,30000);
const inactive=JSON.parse(JSON.stringify(personalState));inactive.members[0].status='befriend';
assert.equal(B.calculate(inactive).items.bsi,4000);
assert.equal(B.calculate(inactive,'actual').items.bsi,4000);
const noCustomer=JSON.parse(JSON.stringify(personalState));noCustomer.members[0].type='プロスペ';
assert.equal(B.calculate(noCustomer).personalPv,0);
console.log('Personal PV qualification: direct customer, ABO exclusion, status and both bases passed');

// Both plan and actual are incremental: sponsor owns only its own purchase input.
const combined={self:person('self',30000,'ABO',null,{actual:30000}),members:[
 person('customer',20000,'カスタマー','self',{actual:20000,bsiEligible:true}),
 person('retail',10000,'小売','self',{actual:10000}),
 person('abo',20000,'ABO','self',{actual:20000,bsiEligible:true}),
 person('aboCustomer',80000,'カスタマー','abo',{actual:80000})
]};
for(const basis of ['plan','actual']){
 const r=B.calculate(combined,basis);
 assert.equal(r.total,160000);assert.equal(r.personalPv,60000);
 assert.equal(r.percent,6);assert.equal(r.items.performance,5726);
 assert.equal(r.bsiCount,2);assert.equal(r.items.bsi,4000);
}
const changedDetail=structuredClone(combined);changedDetail.members[0].actual=30000;
assert.equal(B.calculate(changedDetail,'actual').total,170000);
assert.equal(B.calculate(changedDetail,'actual').items.performance,6681);
const groupContext={window:{BonusPlan:B},document:{readyState:'loading',addEventListener(){}},state:combined};
groupContext.getPerson=id=>id==='self'?combined.self:combined.members.find(p=>p.id===id);
vm.createContext(groupContext);
const groupSource=fs.readFileSync(require.resolve('../v126-pv-consistency.js'),'utf8').replace('  function currentTeamSummary(){','  window.testGroupPv=calculateGroupPv;\n  function currentTeamSummary(){');
vm.runInContext(groupSource,groupContext);
assert.equal(groupContext.window.testGroupPv('self').actual,160000);
assert.equal(groupContext.window.testGroupPv('self').target,160000);
assert.equal(groupContext.window.testGroupPv('abo').actual,100000);
assert.equal(groupContext.window.testGroupPv('customer').actual,20000);
console.log('Incremental actual and plan: group PV, rates, distribution and BSI passed');

for(const status of ['befriend','appointment-open','next-month','prospecting']){
  const cards=['ABO','プロスペ','小売','カスタマー'].map((type,i)=>person('t'+i,10000,type,'self',{status,actual:10000}));
  const sample={self:person('self',0),members:cards};
  assert.equal(B.calculate(sample).total,30000);
  assert.equal(B.calculate(sample,'actual').total,40000);
}
const nestedPlan={self:person('self',0),members:[
  person('front',30000),person('second',97890,'プロスペ','front',{status:'appointment-open'}),
  person('other',30000,'ABO','self',{status:'prospecting'}),person('guest',30000,'プロスペ','self',{status:'appointment-set'})
]};
groupContext.state=nestedPlan;
groupContext.getPerson=id=>id==='self'?nestedPlan.self:nestedPlan.members.find(p=>p.id===id);
assert.equal(groupContext.window.testGroupPv('front').target,30000);
assert.equal(groupContext.window.testGroupPv('self').target,90000);
assert.equal(B.calculate(nestedPlan).total,90000);
nestedPlan.members[1].status='prospecting';
nestedPlan.members[1].actual=97890;
assert.equal(groupContext.window.testGroupPv('front').target,30000);
assert.equal(groupContext.window.testGroupPv('self').target,90000);
assert.equal(B.calculate(nestedPlan).total,90000);
assert.equal(groupContext.window.testGroupPv('self').actual,97890);
assert.equal(B.calculate(nestedPlan,'actual').total,97890);
for(const status of ['ordered','forecast','appointment-set','custom']){
  nestedPlan.members[1].status=status;
  assert.equal(groupContext.window.testGroupPv('front').target,127890);
  assert.equal(B.calculate(nestedPlan).total,187890);
}
nestedPlan.members[1].type='カスタマー';
nestedPlan.members[1].status='appointment-open';
assert.equal(groupContext.window.testGroupPv('front').target,127890);
assert.equal(groupContext.window.testGroupPv('self').target,187890);
assert.equal(B.calculate(nestedPlan).total,187890);
