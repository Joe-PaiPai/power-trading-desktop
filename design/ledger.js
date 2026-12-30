// Reference data is immutable. Rebuild each scenario from its original snapshot.
function buildLedger(source, batches) {
  const daily = source.days.map(day => day.map(series => series.slice()))
  const monthly = source.months.map(row => row.slice())
  const products = source.rows.map(row => [...row.slice(0,8),0,0])
  const eligible = monthly.map(row => row[6])
  const mechanism = new Set()
  const seen = new Set()
  const active = batches.filter(b => b.posted && !b.cancelled)
  for (const b of active) {
    const key = JSON.stringify([b.month,b.kind,b.code.trim().toUpperCase()])
    if (seen.has(key)) throw Error('重复入账，请检查批次编号。')
    seen.add(key)
    const {total,split,sign,n} = batchValue(b)
    const row = monthly[b.month], p = products[b.month]
    const isMechanism = b.kind === '机制综合电量'
    if (isMechanism) {
      if (mechanism.has(b.month)) throw Error('该月已有机制批次，请先冲销原批次，再录入新的整月总量。')
      mechanism.add(b.month)
      row[7] = total
      p[3] = total / row[1]
    } else {
      const green = b.kind === '绿色电力'
      if (green && !['年度','月度','月内'].includes(b.period)) throw Error('请选择绿电的签约归属。')
      const annual = b.kind.startsWith('年度') || (green && b.period==='年度')
      const intra = b.kind==='月内滚动撮合' || (green && b.period==='月内')
      const column = green ? 9 : annual ? 2 : ({
        '多月滚动撮合':4,'多月集中竞价':5,'月度合同转让':6,'月内合同转让':7,'月内滚动撮合':8
      })[b.kind]
      if (column===undefined) throw Error('未配置该品种的入账方式。')
      p[column]+=total
      row[6]+=total
      if (annual) row[3]+=total
      else if (b.kind==='月内合同转让') row[5]+=total
      else if (!intra) row[4]+=total
      if (!intra) eligible[b.month]+=total
    }
    for(let j=0;j<n;j++){
      const day=daily[row[10]+b.start-1+j]
      for(let h=0;h<24;h++){
        const value=sign*split[h][j]/10000
        if(isMechanism) day[2][h]=value
        else day[0][h]+=value
        day[3][h]=day[1][h]-day[0][h]-day[2][h]
      }
    }
  }
  for (const i of new Set(active.map(b=>b.month))) {
    const r=monthly[i]
    r[8]=Number((r[1]*.9-eligible[i]-r[7]).toFixed(8))
    r[9]=Number((r[2]-r[6]-r[7]).toFixed(8))
    const totals=[0,2,3].map(k=>sum(daily.slice(r[10],r[10]+r[11]).map(day=>sum(day[k]))))
    if(totals.some((x,j)=>!Number.isFinite(x)||Math.abs(x-r[[6,7,9][j]])>1e-5))
      throw Error('分时回算与月合计不一致，已停止入账。')
  }
  return {daily,monthly,products,eligible,mechanism,active}
}

function installLedger(state){
  days.splice(0,days.length,...state.daily)
  months.splice(0,months.length,...state.monthly)
  rows.splice(0,rows.length,...state.products)
  ledger=state
  el('sourceLabel').textContent=state.active.length?(globalThis.syntheticDemo?'合成演示数据 + ':'参考表 + ')+state.active.length+' 笔本地入账':(globalThis.syntheticDemo?'合成演示数据 · 单户代理':'第三方参考数据 · 单户代理')
}

function postingChange(index,reverse,period){
  const b=batchList[index]
  if(!b || b.cancelled || Boolean(b.posted)!==reverse)throw Error('批次状态已改变，请刷新核对。')
  if(!reverse)checkBatch(b,index)
  const action=reverse?'冲销':'入账'
  const history=[...(b.history||[]),{action,time:new Date().toISOString(),period,code:b.code,kind:b.kind,side:b.side,total:batchValue(b).total,contract:b.contract,start:b.start,end:b.end,raw:b.raw}]
  const next=batchList.map((x,i)=>i===index?{...b,posted:!reverse,period,history}:x)
  return {next,state:buildLedger(reference,next)}
}

function previewPosting(index){
  const b=batchList[index],reverse=!!b.posted,box=el('batchDialog')
  const green=b.kind==='绿色电力'
  const verb=reverse?'冲销':'入账'
  box.innerHTML='<section><h2>'+verb+'预览 · '+escapeText(b.code)+'</h2><button class="end" onclick="el(&quot;batchDialog&quot;).close()">关闭</button></section>'+
    '<p>2027 年 '+(b.month+1)+' 月 '+b.start+' 至 '+b.end+' 日　'+b.kind+'　'+b.side+'　'+num(batchValue(b).total)+'</p>'+
    (green?'<label>绿电签约归属 <select id="greenPeriod" '+(reverse?'disabled':'')+'><option value="">请选择</option>'+options(['年度','月度','月内'])+'</select></label>':'')+
    '<div id="impact"></div><p id="postingProblem" class="buy"></p>'+
    '<label><input style="width:auto" type="checkbox" id="verified"> '+(reverse?'确认冲销并退回草稿，保留操作记录':b.kind==='机制综合电量'?'确认以本批整月机制量替换该月参考估算，不叠加':'已核对该批次未包含在参考表或其他已入账记录中')+'</label>'+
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
        return [r[6],r[7],(r[3]+r[7])/r[1],(x.eligible[k]+r[7])/r[1],r[8],r[9]]
      }
      const before=metrics(ledger),after=metrics(state)
      const format=(v,i)=>[2,3].includes(i)?pct(v):num(v)
      const warning=!reverse&&checkBatch(b,index)
      const ref=reference.months[k]
      const same=!reverse&&b.kind!=='机制综合电量'&&[ref[3],ref[4],ref[6],...reference.rows[k].slice(4)].some(n=>n>0&&Math.abs(n-Math.abs(batchValue(b).total))<1e-6)
      const affectedPlan=range(months[k][10]+b.start-1,b.end-b.start+1).some(j=>plan[j].some(v=>v!==0))
      el('impact').innerHTML=grid('指标 当前 '+verb+'后',['中长期持仓','机制综合量','年度含机制比例','月度及以上含机制比例','90% 签约差额','滚撮净差额'].map((name,i)=>'<tr>'+cell(name)+cell(format(before[i],i))+cell(format(after[i],i))+'</tr>').join(''))+
        '<div class="note">仅更新本地工作台，不修改原表或提交市场申报。冲销将按剩余批次重新计算。'+(affectedPlan?'交割期已有计划，操作后请复核计划，原计划不会自动扣减。':'')+(b.kind.includes('转让')?' 原合同 '+escapeText(b.contract)+' 的可转额度尚未核验。':'')+'</div>'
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
