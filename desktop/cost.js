// Quantities are MWh, source prices are CNY/MWh. Combine numerators and
// denominators separately so a subtotal is never an average of averages.
const Cost=(()=>{
 const bucket=()=>({buy:0,sell:0,paid:0,received:0,missingBuy:0,missingSell:0})
 function add(b,item,h){
  const q=item.values[h]
  if(!q)return
  const raw=item.prices?.[h]
  const p=typeof raw==='number'?raw:typeof raw==='string'&&raw.trim()?Number(raw):NaN
  if(!Number.isFinite(p)||!Number.isFinite(q*p)){
   b[q>0?'missingBuy':'missingSell']+=Math.abs(q)
  }else if(q>0){
   b.buy+=q
   b.paid+=q*p
  }else{
   b.sell-=q
   b.received-=q*p
  }
 }
 function merge(to,from){
  for(const k in to)to[k]+=from[k]
  return to
 }
 function summary(b,side=0){
  const buy=side!==2,sell=side!==1
  const covered=(buy?b.buy:0)+(sell?b.sell:0)
  const missing=(buy?b.missingBuy:0)+(sell?b.missingSell:0)
  const volume=side===1?b.buy:side===2?b.sell:b.buy-b.sell
  const amount=covered===0?null:side===1?b.paid:side===2?b.received:b.paid-b.received
  return {covered,missing,volume,amount,average:volume>1e-8?amount/volume:null}
 }
 function read(b,side,metric){
  const s=summary(b,side)
  return metric===1?s.average:s.amount
 }
 // Group by the transaction itself, independently of assessment eligibility.
 function period(kind){
  if(kind.startsWith('多日')||kind.startsWith('月内'))return 2
  if(kind.startsWith('年度'))return 0
  if(kind.startsWith('月度')||kind.startsWith('多月'))return 1
  return 3
 }
 return {bucket,add,merge,summary,read,period}
})()
if(typeof module!=='undefined'&&module.exports)module.exports=Cost

// Desktop only. The source list is rebuilt by installLedger after posting or rollback.
if(typeof window!=='undefined')window.costView=(()=>{
 let tab=0,month=-1,day=-1,kind='',scale=1
 const tabs=['月度成本','逐日成本','24 点成本','品种对比','交易周期']
 const pad=n=>String(n).padStart(2,'0')
 const money=v=>v==null?'—':v.toLocaleString('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:2})
 const price=v=>v==null?'—':(v/scale).toLocaleString('zh-CN',{maximumFractionDigits:scale===1?4:7})
 const priceUnit=()=>scale===1?'元/MWh':'元/kWh'
 const quantity=v=>num(+v.toFixed(6))
 const products=()=>[...new Set([...currentKinds,...ledger.sources.flat().map(s=>s.kind)])]
 function select(label,values,index,key){
  return '<select aria-label="'+label+'" onchange="costView.change(\''+key+'\',+this.value)">'+values.map((s,i)=>'<option value="'+i+'" '+(index===i?'selected':'')+'>'+s+'</option>').join('')+'</select>'
 }
 function change(key,i){
  if(key==='tab'){
   tab=i
   if(tab===0)month=-1
   if((tab===1||tab===2)&&month<0)month=m
   if(tab>=3)kind=''
   if(tab!==2)day=-1
  }
  if(key==='month'){month=i-1;day=-1;if(month<0&&tab===1)tab=0}
  if(key==='day')day=i-1
  if(key==='kind')kind=products()[i-1]||''
  if(key==='unit')scale=i?1000:1
  render()
 }
 function drill(i){
  if(tab===0){tab=1;month=i}
  else if(tab===1){tab=2;day=i}
  else if(tab===3){kind=products()[i];tab=month<0?0:1}
  else return
  render()
 }
 function trend(rows){
  const entries=rows.flatMap((r,i)=>[1,2].map(side=>({i,side,v:Cost.read(r.b,side,1)}))).filter(p=>p.v!=null)
  if(!entries.length)return '<div class="cost-empty">本期没有可计价的成交。可导入总计划，或在手工批次中填写成交电价并入账。 <button onclick="previewMode=4;go(6)">总计划导入</button> <button onclick="previewMode=2;go(6)">批次管理</button></div>'
  if(tab>=3)return ''
  const vs=entries.map(p=>p.v),high=Math.max(...vs),low=Math.min(...vs)
  const margin=Math.max((high-low)*.12,Math.abs(high)*.01,0.1)
  const min=low-margin,max=high+margin
  const x=i=>110+i*850/(rows.length-1),y=v=>145-(v-min)*120/(max-min)
  let svg=''
  for(let n=0;n<=3;n++){
   const v=min+(max-min)*n/3
   svg+='<path stroke="#e6edeb" d="M100 '+y(v)+'H980"/><text x="88" y="'+(y(v)+4)+'" text-anchor="end">'+price(v)+'</text>'
  }
  rows.forEach((r,i)=>{
   if(i%2===0||rows.length<=12||i===rows.length-1)svg+='<text x="'+x(i)+'" y="171" text-anchor="middle">'+r.label.replace(':00','')+'</text>'
  })
  for(const side of [1,2]){
   const color=side===1?'#007c70':'#bd6027'
   let prev
   for(const point of entries.filter(p=>p.side===side)){
    const {i,v}=point
    if(prev&&prev.i===i-1)svg+='<path d="M'+x(i-1)+' '+y(prev.v)+'L'+x(i)+' '+y(v)+'" stroke="'+color+'" stroke-width="2.5"/>'
    svg+='<circle cx="'+x(i)+'" cy="'+y(v)+'" r="4" fill="'+color+'"><title>'+rows[i].label+' · '+(side===1?'买入':'卖出')+' '+price(v)+' '+priceUnit()+'</title></circle>'
    prev=point
   }
  }
  return '<div class="cost-key">分时量加权均价（'+priceUnit()+'）　<b>● 买入</b>　<strong>● 卖出</strong></div><svg viewBox="0 0 1000 185" role="img" aria-label="买卖成交均价趋势">'+svg+'</svg>'
 }
 function show(){
  const names=products()
  if(!names.includes(kind))kind=''
  const single=month>=0,count=single?months[month][11]:365
  const labels=tab===0?months.map(r=>r[0]+' 月'):tab===1?range(1,count).map(i=>i+' 日'):tab===2?range(0,24).map(i=>pad(i)+':00'):tab===3?names:['年度','月度 / 多月','月内 / 多日','未分类']
  const rows=labels.map((label,i)=>({label,i,b:Cost.bucket()})),total=Cost.bucket()
  months.forEach((r,i)=>{
   if(single&&month!==i)return
   for(let j=0;j<r[11];j++){
    if(day>=0&&day!==j)continue
    for(const item of ledger.sources[r[10]+j]){
     if(kind&&kind!==item.kind)continue
     const index=tab===0?i:tab===1?j:tab===4?Cost.period(item.kind):names.indexOf(item.kind)
     for(let h=0;h<24;h++)Cost.add(rows[tab===2?h:index].b,item,h)
    }
   }
  })
  rows.forEach(r=>Cost.merge(total,r.b))
  const t=Cost.summary(total),unit=priceUnit()
  const period=single?(month+1)+' 月'+(day>=0?' '+(day+1)+' 日':''):'全年'
  const pct=t.covered+t.missing?quantity(100*t.covered/(t.covered+t.missing))+'%':'—'
  el('tabs').innerHTML=tabs.map((v,i)=>'<button class="'+(i===tab?'primary':'')+'" onclick="costView.change(\'tab\','+i+')">'+v+'</button>').join('')
  el('pick').innerHTML=(tab!==0?select('交割月',['全年',...months.map(r=>r[0]+' 月')],month+1,'month'):'')+
   (tab===2&&single?select('日期',['全月同小时',...range(1,count).map(i=>i+' 日')],day+1,'day'):'')+
   (tab<3?select('交易品种',['全部品种',...names],names.indexOf(kind)+1,'kind'):'')+
   select('显示电价',['元/MWh','元/kWh'],scale===1?0:1,'unit')
  el('cards').innerHTML=[['买入金额 · 元',money(Cost.read(total,1,2))],['卖出金额 · 元',money(Cost.read(total,2,2))],['买入均价 · '+unit,price(Cost.read(total,1,1))],['净购电单价 · '+unit,price(t.average)],['净购电成本 · 元',money(t.amount)]].map(([s,v])=>'<div class="card">'+s+'<strong>'+v+'</strong></div>').join('')
  el('title').textContent='2027 年 · '+period+' · '+(kind||'全部品种')
  el('hint').textContent=['点击月份查看每日成本','点击日期查看 24 点','按时段起点汇总','点击品种查看成本走势','按交易品种分类，与签约考核归属分开'][tab]
  el('chart').innerHTML='<div class="cost-coverage '+(t.missing?'incomplete':'')+'">计价覆盖率 '+pct+'　已计价 '+quantity(t.covered)+' MWh　缺价 '+quantity(t.missing)+' MWh'+(t.missing?'　仅统计有价部分，缺价电量未计入金额和均价。':'')+'</div>'+trend(rows)
  const head=[['交割月','交割日','时段','品种','交易周期'][tab],'买入量','买入均价','买入金额','卖出量','卖出均价','卖出金额','净电量','净购电单价','净购电成本','缺价量']
  function cells(b){
   const s=Cost.summary(b)
   return [quantity(b.buy),price(Cost.read(b,1,1)),money(Cost.read(b,1,2)),quantity(b.sell),price(Cost.read(b,2,1)),money(Cost.read(b,2,2)),quantity(s.volume),price(s.average),money(s.amount),quantity(s.missing)].map(v=>'<td>'+v+'</td>').join('')
  }
  const body=rows.map(r=>'<tr><td>'+(tab===2||tab===4?r.label:'<button onclick="costView.drill('+r.i+')">'+r.label+'</button>')+'</td>'+cells(r.b)+'</tr>').join('')
  el('sheet').innerHTML='<div class="scroll cost-grid"><table><thead><tr>'+head.map(s=>'<th>'+s+'</th>').join('')+'</tr></thead><tbody>'+body+'</tbody><tfoot><tr><td>合计</td>'+cells(total)+'</tr></tfoot></table></div>'
  el('notes').textContent='电量 MWh，电价 '+unit+'，金额元。买入含转入，卖出含转出。除缺价量外各列仅统计已计价成交，覆盖率按买卖绝对电量计算。净购电成本＝买入金额－卖出金额，净购电单价＝净成本÷净买入量，净量不为正时不计算。未计入机制估算、交易计划、偏差结算及其他费用。'
 }
 return {show,change,drill}
})()
