// User-supplied combined shares in basis points. Never allocate them to hours.
const mechanismBP=[4313,5042,4717,4290,4291,4295,4350,4392,4346,5018,4083,3209]
const products2027={
 '年度双边协商':['年度',2],
 '年度集中竞价':['年度',2],
 '年度滚动撮合':['年度',2],
 '年度绿电交易':['年度',9,true],
 '月度集中竞价交易':['月度',5,true],
 '月度滚动撮合交易':['月度',4],
 '年度用电合同转让交易':['年度',10],
 '月度绿电交易':['年度',9,true],
 '月度用电合同转让交易':['月度',6],
 '多日(年度)用电合同转让交易':['年度',10],
 '多日(月度)用电合同转让交易':['月度',7],
 '多日直接交易':['现货',8],
 '多日绿电交易':['绿电',9,true]
}
const legacyProducts={'多月集中竞价':5,'多月滚动撮合':4,'月内滚动撮合':8,'月度合同转让':6,'月内合同转让':7,'绿色电力':9,'机制综合电量':3}
function monthlyGreenScope(b){
 if(b.period===undefined||b.period==='')return '年度'
 if(!['年度','月度'].includes(b.period))throw Error('月度绿电考核归属无效。')
 return b.period
}
function scopeText(kind,b){
 if(kind==='月度绿电交易'){
  if(!b)return '年度和月度 / 仅月度'
  return monthlyGreenScope(b)==='月度'?'仅月度 90%':'年度 75% 和月度 90%'
 }
 const scope=products2027[kind]?.[0]
 return {年度:'年度 75% · 同计 90%',月度:'月度及以上 90%',现货:'现货 · 仅持仓',绿电:'绿电 · 仅持仓'}[scope]||'旧记录 · 待核对'
}
function assessment(annual,eligible,usage){
 if(!Number.isFinite(usage)||usage<=0)throw Error('请输入大于零的月用电量。')
 const a=Number((usage*.75-annual).toFixed(8)),q=Number((usage*.9-eligible).toFixed(8))
 return {a,q,factor:a>0?(q>0?'1.10':'1.08'):(q>0?'1.05':'无不足')}
}
function checkTransfers(active){
 const slots=new Map()
 for(const b of active.filter(x=>x.side==='转出')){
  const {split,n}=batchValue(b)
  const modern=!!products2027[b.kind]
  const limits=modern?String(b.limit||'').trim().split(/\r?\n/).map(line=>{
   if(!line.trim())throw Error('请补充原合同逐日分时额度。')
   return parseCurve(line)
  }):null
  if(modern&&limits.length!==n)throw Error('额度须每天一行，共 '+n+' 行。')
  for(let j=0;j<n;j++)for(let h=0;h<24;h++){
   const key=JSON.stringify([b.contract.trim().toUpperCase(),b.month,b.start+j,h])
   const item=slots.get(key)||{used:0}
   if(modern){
    if(item.cap!=null&&item.cap!==limits[j][h])throw Error('同一合同分时额度不一致。')
    item.cap=limits[j][h]
   }
   item.used+=split[h][j]
   if(item.used>item.cap)throw Error((b.start+j)+' 日 '+h+' 时累计转出超出原合同额度。')
   slots.set(key,item)
  }
 }
}
function buildLedger(source,batches,imports=globalThis.monthImports||[],loads=globalThis.loadData||{}){
 const daily=source.days.map(day=>day.map((series,k)=>k===2||k===3?Array(24).fill(null):series.slice()))
 const fixed=globalThis.fixedMechanism
 const monthly=source.months.map(row=>row.slice())
 const products=source.rows.map(row=>[...row.slice(0,8),0,0,0])
 const eligible=monthly.map(r=>r[6]),seen=new Set()
 const active=batches.filter(b=>b.posted&&!b.cancelled)
 const imported=[]
 const sources=daily.map(()=>[])
 monthly.forEach((r,i)=>{
  if(imports[i])return
  for(let j=r[10];j<r[10]+r[11];j++)
   sources[j].push({kind:'未拆分持仓',label:'参考快照',values:source.days[j][0]})
 })
 imports.forEach((file,i)=>{
  if(!file)return
  const r=monthly[i]
  r.fill(0,3,7)
  products[i].fill(0,2)
  eligible[i]=0
  for(let j=0;j<r[11];j++)daily[r[10]+j][0].fill(0)
  for(const c of file.contracts){
   const rule=products2027[c.kind],scope=c.period||rule[0]
   products[i][rule[1]]+=c.total
   r[6]+=c.total
   eligible[i]+=c.total
   r[scope==='年度'?3:rule[1]===7?5:4]+=c.total
   for(const [day,planId,,curve,prices] of c.lines){
    const pos=daily[r[10]+day-1][0]
    sources[r[10]+day-1].push({kind:c.kind,label:'合同 '+c.id+' · 计划 '+planId,
      values:curve.map(v=>v==null?0:c.sign*v/10000),prices})
    curve.forEach((v,h)=>{if(v!=null)pos[h]+=c.sign*v/10000})
   }
   imported.push(c)
  }
 })
 checkTransfers(active)
 for(const b of active){
  if(imports[b.month]&&!['多日直接交易','多日绿电交易','月内滚动撮合','机制综合电量'].includes(b.kind)&&!(b.kind==='绿色电力'&&b.period==='月内'))
   throw Error('该月已有总计划与手工成交重叠，请先冲销 01–11 类手工入账或回退总计划。')
  const key=JSON.stringify([b.month,b.kind,b.code.trim().toUpperCase()])
  if(seen.has(key))throw Error('重复入账，请检查批次编号。')
  seen.add(key)
  const {total,split,sign,n}=batchValue(b)
  if(b.kind==='机制综合电量'){
   const id='legacy-mechanism-'+b.month
   if(seen.has(id))throw Error('旧备份中存在重复机制批次。')
   seen.add(id)
   continue
  }
  const row=monthly[b.month],rule=products2027[b.kind]
  if(b.kind==='绿色电力'&&!['年度','月度','月内'].includes(b.period))throw Error('旧绿电归属缺失。')
  const column=rule?.[1]??legacyProducts[b.kind]
  const scope=b.kind==='月度绿电交易'?monthlyGreenScope(b):rule?.[0]??(b.kind==='绿色电力'?b.period:column===8?'月内':'月度')
  products[b.month][column]+=total
  row[6]+=total
  if(scope==='年度')row[3]+=total
  if(scope==='月度')row[column===7?5:4]+=total
  if(scope==='年度'||scope==='月度')eligible[b.month]+=total
  const prices=batchPrices(b)
  for(let j=0;j<n;j++){
   const day=daily[row[10]+b.start-1+j]
   sources[row[10]+b.start-1+j].push({kind:b.kind,prices,label:'批次 '+b.code+(b.contract?' · 原合同 '+b.contract:''),
     values:split.map(hours=>sign*hours[j]/10000)})
   for(let h=0;h<24;h++)day[0][h]+=sign*split[h][j]/10000
  }
 }
 const physical=[]
 monthly.forEach((r,i)=>{
  if(loads.forecast){
   let total=0
   for(let j=r[10];j<r[10]+r[11];j++){
    daily[j][1]=loads.forecast[j].slice()
    total+=sum(daily[j][1])
   }
   r[1]=r[2]=products[i][0]=products[i][1]=Number(total.toFixed(10))
  }
  products[i][3]=mechanismBP[i]/10000
  r[7]=Number((r[1]*mechanismBP[i]/10000).toFixed(8))
  r[8]=Number((r[1]*.9-eligible[i]-r[7]).toFixed(8))
  physical[i]=r[7]
  if(fixed){
   physical[i]=0
   for(let j=r[10];j<r[10]+r[11];j++){
    const day=daily[j]
    day[2]=fixed[j].slice()
    day[3]=day[1].map((v,h)=>v-day[0][h]-day[2][h])
    physical[i]+=sum(day[2])
   }
  }
  r[9]=Number((r[2]-r[6]-physical[i]).toFixed(8))
  const total=sum(daily.slice(r[10],r[10]+r[11]).map(day=>sum(day[0])))
  if(!Number.isFinite(total)||Math.abs(total-r[6])>1e-5)throw Error('分时回算与月合计不一致，已停止入账。')
 })
 const actual=loads.actual||Array(365).fill(null)
 const measured=monthly.map((r,i)=>{
  const records=actual.slice(r[10],r[10]+r[11]).filter(Boolean)
  const count=records.length
  if(count!==r[11])return {count}
  const usage=sum(records.map(sum)),mechanism=usage*mechanismBP[i]/10000
  if(!usage)return {count,usage,mechanism}
  return {count,usage,mechanism,annual:(r[3]+mechanism)/usage,ratio:(eligible[i]+mechanism)/usage,
   ...assessment(r[3]+mechanism,eligible[i]+mechanism,usage)}
 })
 return {daily,monthly,products,eligible,active,imported,actual,measured,sources,hasForecast:!!loads.forecast,physical,hasCurve:!!fixed}
}

function installLedger(state){
  days.splice(0,days.length,...state.daily)
  months.splice(0,months.length,...state.monthly)
  rows.splice(0,rows.length,...state.products)
  ledger=state
  if(state.hasForecast){
   el('sourceLabel').textContent='全年预测 · '+(state.imported.length?'总计划 '+state.imported.length+' 份':globalThis.syntheticDemo?'演示持仓':'参考持仓')
   return
  }
  el('sourceLabel').textContent=state.imported.length?'总计划 '+state.imported.length+' 份 · '+(globalThis.syntheticDemo?'负荷为演示数据':'参考负荷'):state.active.length?(globalThis.syntheticDemo?'合成演示数据 + ':'参考表 + ')+state.active.length+' 笔本地入账':(globalThis.syntheticDemo?'合成演示数据 · 单户代理':'第三方参考数据 · 单户代理')
}

function postingChange(index,reverse,period){
  const b=batchList[index]
  if(!b || b.cancelled || Boolean(b.posted)!==reverse)throw Error('批次状态已改变，请刷新核对。')
  if(!reverse&&!Object.hasOwn(products2027,b.kind))throw Error('请先修改旧草稿，选择对应的正式品种。')
  if(!reverse)checkBatch(b,index)
  if(b.kind==='月度绿电交易')period=monthlyGreenScope(b)
  const action=reverse?'冲销':'入账'
  const history=[...(b.history||[]),{action,time:new Date().toISOString(),period,code:b.code,kind:b.kind,side:b.side,total:batchValue(b).total,contract:b.contract,start:b.start,end:b.end,raw:b.raw,price:b.price}]
  const next=batchList.map((x,i)=>i===index?{...b,posted:!reverse,period,history}:x)
  return {next,state:buildLedger(reference,next)}
}

function previewPosting(index){
  const b=batchList[index],reverse=!!b.posted,box=el('batchDialog')
  const green=b.kind==='绿色电力'
  const verb=reverse?'冲销':'入账'
  box.innerHTML='<section><h2>'+verb+'预览 · '+escapeText(b.code)+'</h2><button class="end" onclick="el(&quot;batchDialog&quot;).close()">关闭</button></section>'+
    '<p>2027 年 '+(b.month+1)+' 月 '+b.start+' 至 '+b.end+' 日　'+b.kind+'　'+scopeText(b.kind,b)+'　'+b.side+'　'+num(batchValue(b).total)+'</p>'+
    '<p>'+batchCostText(b)+'</p>'+
    (green?'<label>绿电签约归属 <select id="greenPeriod" '+(reverse?'disabled':'')+'><option value="">请选择</option>'+options(['年度','月度','月内'])+'</select></label>':'')+
    '<div id="impact"></div><p id="postingProblem" class="buy"></p>'+
    '<label><input style="width:auto" type="checkbox" id="verified"> '+(reverse?'确认冲销并退回草稿，保留操作记录':'已核对该批次未包含在参考表或其他已入账记录中')+'</label>'+
    '<button class="primary" style="display:block;margin-top:14px" id="commitPosting">确认'+verb+'</button>'
  const period=()=>green?el('greenPeriod').value:''
  function refreshImpact(){
    el('verified').checked=false
    el('commitPosting').disabled=true
    el('impact').innerHTML=''
    el('postingProblem').textContent=''
    try{
      const {state}=postingChange(index,reverse,period())
      const k=b.month
      const metrics=x=>{
        const r=x.monthly[k]
        return [r[6],r[7],(r[3]+r[7])/r[1],(x.eligible[k]+r[7])/r[1],r[8],r[9],Number((r[1]*.75-r[3]-r[7]).toFixed(8))]
      }
      const before=metrics(ledger),after=metrics(state)
      const format=(v,i)=>[2,3].includes(i)?pct(v):num(v)
      const warning=!reverse&&checkBatch(b,index)
      const ref=reference.months[k]
      const same=!reverse&&b.kind!=='机制综合电量'&&[ref[3],ref[4],ref[6],...reference.rows[k].slice(4)].some(n=>n>0&&Math.abs(n-Math.abs(batchValue(b).total))<1e-6)
      const affectedPlan=range(months[k][10]+b.start-1,b.end-b.start+1).some(j=>plan[j].some(v=>v!==0))
      el('impact').innerHTML=grid('指标 当前 '+verb+'后',['中长期持仓','签约机制量','年度含机制比例','月度及以上含机制比例','90% 签约差额','月滚撮净差额','75% 签约差额'].map((name,i)=>'<tr>'+cell(name)+cell(format(before[i],i))+cell(format(after[i],i))+'</tr>').join(''))+
        '<div class="note">仅更新本地工作台，不修改原表或提交市场申报。冲销将按剩余批次重新计算。'+(affectedPlan?'交割期已有计划，操作后请复核计划，原计划不会自动扣减。':'')+(b.kind.includes('转让')?' 原合同 '+escapeText(b.contract)+' 的额度仅按手填值核对，请复核履约情况。':'')+'</div>'
      el('postingProblem').textContent=[warning?'存在相同方向、范围和曲线的其他批次，请复核。':'',same?'本批电量与参考表已有电量相同，可能重复。':''].join(' ')
      el('commitPosting').disabled=false
    }catch(e){el('postingProblem').textContent=e.message}
  }
  if(green){el('greenPeriod').value=b.period||'';el('greenPeriod').onchange=refreshImpact}
  el('commitPosting').onclick=()=>{
    if(!el('verified').checked){el('postingProblem').textContent='请先核对并勾选确认项。';return}
    try{
      const {next,state}=postingChange(index,reverse,period())
      storeBatches(next)
      installLedger(state)
      box.close()
      render()
    }catch(e){el('postingProblem').textContent=e.message}
  }
  refreshImpact()
  box.showModal()
}
