window.positions=(()=>{
 const colors=['#356ba4','#268178','#7359ad','#79a342','#bd7727','#327f9a','#a6546e','#4e9059','#ba5142','#7476bf','#a88349','#436279','#43877e','#71849c','#41b8a5']
 const hours=Array.from({length:24},(_,i)=>i)
 const pad=i=>String(i).padStart(2,'0')
 const base='未拆分持仓',mechanism='机制电量'
 let tab=0,chosen=base,scope=-1,side=0,unit=1,all=false
 const folded=new Set(),hidden=new Set()
 const sticky=new ResizeObserver(entries=>{
  for(const {target} of entries){
   const cells=[...target.querySelectorAll('thead th')]
   if(cells.length<3)continue
   const widths=cells.map(c=>c.getBoundingClientRect().width)
   target.style.setProperty('--first',widths[0]+'px')
   target.style.setProperty('--two',widths[0]+widths[1]+'px')
   target.style.setProperty('--last',widths.at(-1)+'px')
   target.style.setProperty('--pair',widths.at(-1)+widths.at(-2)+'px')
  }
 })
 const title=['持仓总览','分品种明细','分时持仓曲线']
 let cachedLedger,productList
 function kinds(){
  if(cachedLedger===ledger)return productList
  cachedLedger=ledger
  return productList=[...currentKinds,base,mechanism,...new Set(ledger.active.map(b=>b.kind).filter(k=>!currentKinds.includes(k)&&k!=='机制综合电量'))]
 }
 const color=k=>colors[kinds().indexOf(k)%colors.length]
 const label=()=>unit===1?'MWh':'万千瓦时'
 const fmt=v=>v==null?'—':Number((v/unit).toFixed(8)).toLocaleString('zh-CN',{maximumFractionDigits:unit===1?4:5})
 const select=(name,values,index,action)=>'<select aria-label="'+name+'" onchange="'+action+'">'+values.map((v,i)=>'<option value="'+i+'" '+(index===i?'selected':'')+'>'+v+'</option>').join('')+'</select>'
 function entries(j){
  return ledger.sources[j].concat({kind:mechanism,label:'内置分时机制估算',values:days[j][2]})
 }
 function include(v){return side===0?v:side===1?Math.max(0,v):Math.max(0,-v)}
 function rowAt(j){
  const a=hours.map(()=>0)
  for(const item of entries(j))if(item.kind===chosen)item.values.forEach((v,h)=>a[h]+=include(v))
  return a
 }
 function change(key,v){
  if(key==='tab'){
   tab=v
   if(tab===1&&chosen===base&&!entries(d).some(e=>e.kind===base))
    chosen=entries(d).find(e=>e.kind!==mechanism)?.kind||currentKinds[0]
  }
  if(key==='kind'){chosen=kinds()[v];tab=1;scope=-1;side=0;folded.clear()}
  if(key==='scope'){scope=v;folded.clear()}
  if(key==='side')side=v
  if(key==='unit')unit=v?10:1
  if(key==='all')all=!all
  if(key==='hide'){const k=kinds()[v];if(hidden.has(k))hidden.delete(k);else hidden.add(k)}
  if(key==='fold'){
   const box=el('sheet').querySelector('.scroll'),y=box.scrollTop,x=box.scrollLeft
   if(folded.has(v))folded.delete(v);else folded.add(v)
   details();sticky.disconnect();sticky.observe(el('sheet').firstElementChild);boxAfterScroll(x,y);return
  }
  render()
 }
 function boxAfterScroll(x,y){el('sheet').querySelector('.scroll').scrollTo(x,y)}
 function trace(j,h,index){
  const name=kinds()[index],dialog=el('batchDialog')
  const rows=entries(j).filter(e=>e.kind===name&&e.values[h]!==0&&(tab!==1||include(e.values[h])!==0))
  const date=new Date(Date.UTC(2027,0,j+1)).toISOString().slice(0,10)
  dialog.innerHTML='<section><h2>持仓来源</h2><button class="end" onclick="this.closest(\'dialog\').close()">关闭</button></section><b>'+name+'　'+date+'　'+pad(h)+':00</b>'+
   grid('来源 电量（'+label()+'） 电价',rows.map(e=>'<tr><td>'+escapeText(e.label)+'</td><td>'+fmt(e.values[h])+'</td><td>'+escapeText(String(e.prices?.[h]||'—'))+'</td></tr>').join(''))+
   '<p>来源净量 '+fmt(sum(rows.map(e=>e.values[h])))+' '+label()+'。电价沿用总计划原值，未提供时显示 —。</p>'
  dialog.showModal()
 }
 function point(j,h,k,value,active){
  return '<td'+(active?' class="pos-link" onclick="positions.trace('+j+','+h+','+kinds().indexOf(k)+')" title="查看持仓来源"':'')+'>'+fmt(value)+'</td>'
 }
 function cards(labels,values){
  el('cards').innerHTML=labels.map((s,i)=>'<div class="card">'+s+'<strong>'+fmt(values[i])+'</strong></div>').join('')
 }
 function daily(){
  const list=entries(d),[pos,load,mech,gap]=days[d]
  const series=kinds().map(kind=>{
   const items=list.filter(e=>e.kind===kind)
   return {kind,items,values:hours.map(h=>sum(items.map(e=>e.values[h]))),color:color(kind)}
  }).filter(s=>all||s.items.some(e=>e.values.some(Boolean)))
  const selected=series.filter(s=>tab===0||!hidden.has(s.kind))
  const a=roll([d])
  cards(['预测负荷','中长期持仓','机制电量','含机制总持仓','剩余净缺口'],[a[0],a[1],a[2],a[1]+a[2],a[5]])
  el('title').textContent=tab===0?'24 小时持仓构成':'分时对比'
  el('hint').innerHTML='<button onclick="positions.change(\'all\')">'+(all?'隐藏无成交品种':'显示全部品种')+'</button> <button class="primary" onclick="go(3,m,d)">制定当天计划</button>'
  const legend=series.map(s=>'<button class="pos-legend" style="--ink:'+s.color+'" aria-pressed="'+selected.includes(s)+'" onclick="positions.change(\''+(tab===0?'kind':'hide')+'\','+kinds().indexOf(s.kind)+')">'+s.kind+'</button>').join('')
  const total=h=>sum(selected.map(s=>s.values[h]))
  const top=h=>tab===0?sum(selected.map(s=>Math.max(0,s.values[h]))):Math.max(0,...selected.map(s=>s.values[h]))
  const bottom=h=>tab===0?sum(selected.map(s=>Math.min(0,s.values[h]))):Math.min(0,...selected.map(s=>s.values[h]))
  const max=Math.max(1,...hours.map(top),...load),min=Math.min(0,...hours.map(bottom),...load)
  const x=h=>60+h*39,y=v=>202-176*(v-min)/(max-min)
  const line=(vs,c)=>'<polyline stroke="'+c+'" stroke-width="2.5" fill="none" points="'+hours.map(h=>x(h)+','+y(vs[h])).join(' ')+'"/>'
  let svg=''
  for(let i=0;i<=4;i++){
   const v=min+(max-min)*i/4
   svg+='<path d="M38 '+y(v)+'H982" stroke="#e5eceb"/><text x="30" y="'+(y(v)+4)+'" text-anchor="end">'+fmt(v)+'</text>'
  }
  for(const h of hours){
   let up=0,down=0
   svg+='<g><title>'+pad(h)+':00　预测 '+fmt(load[h])+(tab===0?'　含机制 ':'　选中合计 ')+fmt(total(h))+'</title>'
   if(tab===0)for(const s of selected){
    const v=s.values[h],start=v>=0?up:down
    if(v>=0)up+=v;else down+=v
    if(v)svg+='<rect x="'+(x(h)-12)+'" y="'+y(Math.max(start,start+v))+'" width="24" height="'+Math.abs(y(start)-y(start+v))+'" fill="'+s.color+'"/>'
   }
   svg+='<text x="'+x(h)+'" y="222" text-anchor="middle">'+h+'</text></g>'
  }
  if(tab===2)for(const s of selected)svg+=line(s.values,s.color)
  el('chart').innerHTML='<div class="pos-key">'+legend+'<span>━ 预测负荷</span></div><svg viewBox="0 0 1000 240">'+svg+line(load,'#172522')+'</svg>'
  const head=selected.map(s=>'<th><button onclick="positions.change(\'kind\','+kinds().indexOf(s.kind)+')">'+s.kind+'</button></th>').join('')
  const extra=tab===2?['中长期','实际负荷','实测减预测','计划净量','计划后差额']:[]
  const actual=ledger.actual[d]
  const values=h=>[pos[h],actual?.[h],actual?actual[h]-load[h]:null,plan[d][h],gap[h]-plan[d][h]]
  const body=hours.map(h=>'<tr><td>'+pad(h)+':00</td>'+selected.map(s=>point(d,h,s.kind,s.values[h],s.items.some(e=>e.values[h]))).join('')+
   extra.map((_,i)=>'<td>'+fmt(values(h)[i])+'</td>').join('')+
   '<td>'+fmt(pos[h]+mech[h])+'</td><td>'+fmt(load[h])+'</td><td class="'+(gap[h]>0?'buy':gap[h]<0?'sell':'')+'">'+fmt(gap[h])+'</td></tr>').join('')
  const totals=[...selected.map(s=>sum(s.values)),...extra.map((_,i)=>values(0)[i]==null?null:sum(hours.map(h=>values(h)[i]))),a[1]+a[2],a[0],a[5]]
  el('sheet').innerHTML='<div class="scroll pos-day"><table><thead><tr><th>时段</th>'+head+extra.map(k=>'<th>'+k+'</th>').join('')+'<th>总持仓</th><th>预测负荷</th><th>缺口</th></tr></thead><tbody>'+body+'</tbody><tfoot><tr><td>合计</td>'+totals.map(v=>'<td>'+fmt(v)+'</td>').join('')+'</tr></tfoot></table></div>'
  el('notes').textContent=(tab===0?'点击品种查看全年，点击有成交的数值查看来源。':'点击图例切换曲线。总持仓与缺口始终按全部品种计算。')+'总持仓含机制，不含计划。参考快照无法逐时拆分，单列为未拆分持仓。'
 }
 function matrixRows(){
  const rows=[],annual=hours.map(()=>0)
  months.forEach((r,i)=>{
   if(scope!==-1&&i!==scope)return
   const subtotal=hours.map(()=>0)
   for(let j=r[10];j<r[10]+r[11];j++){
    const v=rowAt(j)
    v.forEach((x,h)=>{subtotal[h]+=x;annual[h]+=x})
    rows.push({i,j,date:pad(i+1)+'-'+pad(j-r[10]+1),week:'周'+'日一二三四五六'[new Date(Date.UTC(2027,0,j+1)).getUTCDay()],v})
   }
   rows.push({i,date:(i+1)+' 月小计',v:subtotal})
  })
  if(scope===-1)rows.push({date:'全年合计',v:annual})
  return rows
 }
 const headers=['日期','星期','合计',...hours.map(h=>pad(h)+':00')]
 function details(){
  const rows=matrixRows(),dailyRows=rows.filter(r=>r.j!=null)
  const values=dailyRows.flatMap(r=>r.v)
  cards(['区间合计','日均电量','最大时段电量','最小时段电量','日最大合计'],[sum(values),sum(values)/dailyRows.length,Math.max(...values),Math.min(...values),Math.max(...dailyRows.map(r=>sum(r.v)))])
  el('title').textContent=chosen
  el('hint').innerHTML=select('交割范围',['全年 365 天',...months.map(r=>r[0]+' 月')],scope+1,"positions.change('scope',+this.value-1)")+' '+
   select('电量方向',['净持仓','买入 / 转入','卖出 / 转出'],side,"positions.change('side',+this.value)")+
   ' <button onclick="positions.download()">导出明细</button> <button id="copyArea">复制区域</button>'
  const hasBase=rows.some(r=>r.j!=null&&ledger.sources[r.j].some(e=>e.kind===base))
  el('chart').innerHTML=hasBase&&chosen!==base&&chosen!==mechanism?'<div class="note">所选范围含未拆分的参考快照。下表仅统计可识别的合同与已入账批次，零值不代表该品种没有持仓。</div>':''
  const body=rows.map(r=>{
   if(r.j==null){
    const toggle=r.i==null?r.date:'<button aria-expanded="'+!folded.has(r.i)+'" onclick="positions.change(\'fold\','+r.i+')">'+(folded.has(r.i)?'＋':'−')+r.date+'</button>'
    return '<tr class="pos-sub"><td>'+toggle+'</td><td></td><td>'+fmt(sum(r.v))+'</td>'+r.v.map(v=>'<td>'+fmt(v)+'</td>').join('')+'</tr>'
   }
   if(folded.has(r.i))return ''
   const items=entries(r.j).filter(e=>e.kind===chosen)
   return '<tr data-day="'+r.j+'"><td>'+r.date+'</td><td>'+r.week+'</td><td>'+fmt(sum(r.v))+'</td>'+r.v.map((v,h)=>point(r.j,h,chosen,v,items.some(e=>include(e.values[h])))).join('')+'</tr>'
  }).join('')
  el('sheet').innerHTML='<div class="scroll pos-year"><table><thead><tr>'+headers.map(h=>'<th>'+h+'</th>').join('')+'</tr></thead><tbody>'+body+'</tbody></table></div>'
  el('notes').textContent='点击月小计折叠或展开。卖出与转出单独查看时显示正数。未拆分持仓仅能按净量区分方向。参考快照未拆分到具体品种，品种为零仅表示没有已识别的记录。'
  const table=el('sheet').querySelector('table'),button=el('copyArea')
  let first=null
  button.onclick=()=>{
   if(button.dataset.active)return
   button.dataset.active='1'
   first=null
   table.querySelectorAll('.pos-mark').forEach(c=>c.classList.remove('pos-mark'))
   button.textContent='点击起点，再点击终点'
   table.addEventListener("click",async function pick(event){
    const c=event.target.closest('td,th')
    if(!c)return
    event.stopPropagation()
    c.classList.add('pos-mark')
    if(!first){first=c;button.textContent='点击终点复制';return}
    table.removeEventListener("click",pick,true)
    delete button.dataset.active
    const [a,b]=[first.parentNode.rowIndex,c.parentNode.rowIndex].sort((x,y)=>x-y)
    const [x,y]=[first.cellIndex,c.cellIndex].sort((x,y)=>x-y)
    const text=Array.from(table.rows).slice(a,b+1).map(row=>Array.from(row.cells).slice(x,y+1).map(cell=>{
     cell.classList.add('pos-mark')
     return cell.textContent.replaceAll(',','')
    }).join('\t')).join('\n')
    try{await navigator.clipboard.writeText(text);button.textContent='已复制 · 重新选择'}
    catch{button.textContent='复制失败 · 重试'}
   },true)
  }
 }
 async function download(){
  const name='2027-'+chosen+'-'+(scope<0?'全年':(scope+1)+'月')+'-'+['净持仓','买入转入','卖出转出'][side]+'-'+label()
  const rows=matrixRows(),scale=unit
  try{
   if(!window.ExcelJS)await new Promise((ok,fail)=>{
    const s=document.createElement('script')
    s.src='exceljs.min.js';s.onload=ok;s.onerror=fail;document.head.append(s)
   })
   const book=new ExcelJS.Workbook(),sheet=book.addWorksheet('分时明细',{views:[{state:'frozen',xSplit:3,ySplit:2}]})
   sheet.addRow([name]);sheet.mergeCells('A1:AA1');sheet.addRow(headers)
   for(const r of rows){
    const row=sheet.addRow([r.date,r.week||'',...[sum(r.v),...r.v].map(x=>Number((x/scale).toFixed(8)))])
    if(r.j==null)row.font={bold:true}
   }
   sheet.columns.forEach(c=>c.width=16)
   const bytes=await book.xlsx.writeBuffer()
   if(window.testMode)return bytes
   const a=document.createElement('a')
   a.download=name+'.xlsx';a.href=URL.createObjectURL(new Blob([bytes],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}))
   a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
  }catch(e){if(window.testMode)throw e;alert('明细导出失败，请重试。')}
 }
 function show(){
  const options=kinds()
  if(!options.includes(chosen))chosen=base
  el('tabs').innerHTML=title.map((s,i)=>'<button class="'+(tab===i?'primary':'')+'" onclick="positions.change(\'tab\','+i+')">'+s+'</button>').join('')
  const date=tab===1?'':el('pick').innerHTML
  el('pick').innerHTML=select('查看品种全年明细',['选择品种查看全年',...options],tab===1?options.indexOf(chosen)+1:0,"if(+this.value)positions.change('kind',+this.value-1)")+' '+date+' '+select('电量单位',['MWh','万千瓦时'],unit===1?0:1,"positions.change('unit',+this.value)")
  if(tab===1)details();else daily()
  sticky.disconnect()
  sticky.observe(el('sheet').firstElementChild)
 }
 return {show,change,trace,download,reset(){tab=0;all=false;hidden.clear();folded.clear();scope=-1;side=0}}
})()
