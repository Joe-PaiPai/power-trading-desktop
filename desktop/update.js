// Each month owns an independent chain of snapshots in the current SQLite database.
const monthStore=chrome.webview.hostObjects.sync.records
globalThis.monthImports=Array.from({length:12},(_,i)=>JSON.parse(monthStore.Snapshot(i,0)||'null'))
const loadSlots={forecast:12,actual:13}
globalThis.loadData={
 forecast:JSON.parse(monthStore.Snapshot(loadSlots.forecast,0)||'null'),
 actual:JSON.parse(monthStore.Snapshot(loadSlots.actual,0)||'null')
}
function readWorkbook(bytes,mode){
 return new Promise((resolve,reject)=>{
  const worker=new Worker(mode?'load.js':'monthly.js')
  const stop=()=>{worker.terminate();clearTimeout(timer)}
  const timer=setTimeout(()=>{stop();reject(Error('读取超时，请核对文件大小。'))},90000)
  worker.onmessage=e=>{stop();e.data.error?reject(Error(e.data.error)):resolve(e.data.data)}
  worker.onerror=e=>{e.preventDefault();stop();reject(Error('无法读取工作簿，请检查文件格式。'))}
  worker.postMessage(mode?{bytes,mode}:bytes,[bytes])
 })
}
function monthlyPage(message=''){
 const index=m
 const versions=monthStore.Versions(index).split('|').filter(Boolean).map(v=>v.split(','))
 const prior=Number(versions[0]?.[0]||0)
 const current=monthImports[index]
 el('title').textContent='总计划 · 合约量价'
 el('hint').textContent='按交割月更新 01–11 类交易'
 el('cards').innerHTML=''
 el('sheet').innerHTML=''
 el('notes').textContent='选择完整的单月文件。更新将替换本月参考持仓，保留独立录入的多日直接交易、多日绿电和手工计划。版本仅保存在本机。'
 el('chart').innerHTML='<section><button class="primary" id="chooseMonth">选择总计划文件</button><input hidden id="monthFile" type="file" accept=".xlsx"><span>'+ (index+1)+' 月 · '+(current?current.contracts.length+' 份合同':'尚未导入')+'</span></section>'+
  (versions.length?'<section><label>回退至 <select id="oldMonth">'+versions.slice(1).map(([id,time])=>'<option value="'+id+'">#'+id+' · '+time+'</option>').join('')+'<option value="0">首次导入前</option></select></label><button id="rollbackMonth">预览回退</button></section>':'')+
  '<p role="status" id="monthStatus"></p>'
 const status=el('monthStatus'),file=el('monthFile'),choose=el('chooseMonth')
 status.textContent=message
 choose.onclick=()=>file.click()
 file.onchange=async()=>{
  const f=file.files[0]
  if(!f)return
  file.value=''
  choose.disabled=true
  status.textContent='正在本机解析量价并逐时核对…'
  try{
   if(!/\.xlsx$/i.test(f.name)||f.size>30*1024*1024)throw Error('请选择不超过 30 MB 的 .xlsx 文件。')
   const next=await readWorkbook(await f.arrayBuffer())
   if(!status.isConnected)return
   if(Number(next.month.slice(-2))!==index+1)throw Error('文件属于 '+next.month+'，请先切换右上角月份。')
   for(const c of next.contracts){
    if(c.kind==='月度绿电交易')c.period=current?.contracts.find(x=>x.id===c.id&&x.kind===c.kind)?.period||'月度'
   }
   preview(next,false)
  }catch(e){status.textContent=e.message}
  finally{choose.disabled=false}
 }
 if(versions.length)el('rollbackMonth').onclick=()=>{
  try{
   const id=Number(el('oldMonth').value)
   preview(id?JSON.parse(monthStore.Snapshot(index,id)):null,true)
  }catch(e){status.textContent=e.message}
 }
 function preview(next,rollback){
  if(batchError)throw Error(batchError)
  if(next&&monthImports.some(s=>s&&s.unit!==next.unit))throw Error('用电单元与现有总计划不符。')
  const box=el('batchDialog')
  status.textContent=''
  const daysIn=file=>new Set((file?.contracts||[]).flatMap(c=>c.lines.map(line=>line[0])))
  if(!rollback&&current){
   const coverage=daysIn(next)
   if([...daysIn(current)].some(day=>!coverage.has(day)))throw Error('新表缺少原有交割日，请核实是否为完整的单月总计划。')
  }
  const oldIds=new Set(current?.contracts.filter(c=>c.kind==='月度绿电交易').map(c=>c.id))
  const greens=rollback?[]:next.contracts.filter(c=>c.kind==='月度绿电交易'&&!oldIds.has(c.id))
  const {added,changed,same,missing}=Monthly.diff(current,next)
  if(!added.length&&!changed&&!missing){status.textContent='数据无变化，未写入新版本。';return}
  const grouped=new Map()
  for(const c of added){
   const group=grouped.get(c.kind)||[0,0]
   group[0]++;group[1]+=c.total
   grouped.set(c.kind,group)
  }
  const summary=[['原有合同',current?.contracts.length||0],['新增合同',added.length],['发生变更',changed],['未发生变更',same],['新文件缺失',missing]]
  const data=[...grouped].map(([kind,[count,total]])=>[kind,count,total])
  data.push(['合计',added.length,sum(added.map(c=>c.total))])
  box.innerHTML='<h2 id="monthHeading">2027 年 '+(index+1)+' 月 · 交易数据'+(rollback?'回退':'更新')+'预览</h2>'+
   '<dl class="month-counts">'+summary.map(([label,n])=>'<div><dt>'+label+'</dt><dd>'+n+' 份</dd></div>').join('')+'</dl>'+
   '<h3>新增合同分类</h3>'+grid('交易品种 合同数 新增净电量（MWh）',data.map(([kind,n,v])=>'<tr>'+cell(kind)+cell(n)+cell((v>0?'+':'')+num(v))+'</tr>').join(''))+
   (greens.length?'<label>新增月度绿电考核归属 <select id="importScope"><option value="月度">仅月度</option><option value="年度">年度和月度</option></select></label>':'')+
   (next?.excluded?'<p>已跳过 12、13 类 '+next.excluded+' 组量价记录。</p>':'')+
   (missing?'<p><label><input type="checkbox" id="allowMissing"> 我已核实，允许移除缺失的 '+missing+' 份合同</label></p>':'')+
   '<p id="monthError" role="alert"></p><section><button class="end" id="cancelMonth">取消</button><button class="primary" id="applyMonth">'+(rollback?'确认回退':'确认更新')+'</button></section>'
  box.setAttribute('aria-labelledby','monthHeading')
  box.addEventListener('close',()=>box.removeAttribute('aria-labelledby'),{once:true})
  el('cancelMonth').onclick=()=>box.close()
  const apply=el('applyMonth')
  if(missing){
   apply.disabled=true
   el('allowMissing').onchange=e=>apply.disabled=!e.target.checked
  }
  apply.onclick=()=>{
   if(apply.disabled||missing&&!el('allowMissing').checked)return
   try{
    for(const c of greens)c.period=el('importScope').value
    const files=monthImports.slice()
    files[index]=next
    const state=buildLedger(reference,batchList,files)
    monthStore.AppendMonth(index,prior,JSON.stringify(next))
    monthImports[index]=next
    installLedger(state)
    box.close()
    monthlyPage((index+1)+' 月已'+(rollback?'回退':'更新')+'，持仓与考核已重新计算。')
    el('chooseMonth').focus()
   }catch(e){el('monthError').textContent=e.message}
  }
  box.showModal()
  el('cancelMonth').focus({preventScroll:true})
  box.scrollTop=0
 }
}

// Same template, separate version histories. Only a confirmed preview may write.
let loadMode='forecast'
function loadPage(message=''){
 const mode=loadMode,forecast=mode==='forecast',slot=loadSlots[mode]
 const title=forecast?'负荷预测':'实际负荷'
 const versions=monthStore.Versions(slot).split('|').filter(Boolean).map(x=>x.split(','))
 const prior=Number(versions[0]?.[0]||0),before=loadData[mode]
 const count=v=>v?.filter(Boolean).length||0
 const date=j=>new Date(Date.UTC(2027,0,j+1)).toISOString().slice(0,10)
 el('cards').innerHTML=''
 el('title').textContent='负荷导入'
 el('hint').textContent='2027 年 · MWh'
 el('sheet').innerHTML=''
 el('chart').innerHTML='<section class="load-controls" role="radiogroup" aria-label="负荷类型">'+
  ['forecast','actual'].map((k,i)=>'<label><input type="radio" name="loadMode" value="'+k+'" '+(mode===k?'checked':'')+'> '+(i?'实际负荷':'负荷预测')+'</label>').join('')+'</section>'+
  '<section><button class="primary" id="chooseLoad">选择 Excel 文件</button><input hidden id="loadFile" type="file" accept=".xlsx"><span>'+(forecast?'全年覆盖 · '+(before?'已导入 365 天':'尚未导入'):'按日更新 · 累计实测 '+count(before)+' / 365 天')+'</span></section>'+
  (prior?'<section><label>回退至 <select id="oldLoad">'+versions.slice(1).map(([id,time])=>'<option value="'+id+'">#'+id+' · '+time+'</option>').join('')+'<option value="0">首次导入前</option></select></label><button id="undoLoad">预览回退</button></section>':'')+
  '<p id="loadStatus" role="status"></p>'
 el('notes').textContent=(forecast?'需要完整的 365 天，确认后替换全年预测，实际负荷不变。':'只更新文件中有完整 24 时段的日期，整日空白跳过，零值保留。预测不变。')+' 第 3 行为表头，合计须与 00:00–23:00 一致。'
 const status=el('loadStatus'),file=el('loadFile'),choose=el('chooseLoad')
 status.textContent=message
 for(const radio of document.querySelectorAll('input[name="loadMode"]')){
  radio.onchange=()=>{
   loadMode=radio.value
   loadPage()
   document.querySelector('input[name="loadMode"]:checked').focus()
  }
 }
 choose.onclick=()=>file.click()
 file.onchange=async()=>{
  const f=file.files[0]
  if(!f)return
  file.value=''
  choose.disabled=true
  status.textContent='正在核对日期、合计和分时电量…'
  try{
   if(!/\.xlsx$/i.test(f.name)||f.size>10*1024*1024)throw Error('请选择不超过 10 MB 的 .xlsx 文件。')
   const {data,conflict}=await readWorkbook(await f.arrayBuffer(),mode)
   if(status.isConnected)preview(LoadFile.merge(before,data,mode),false,conflict)
  }catch(err){status.textContent=err.message}
  finally{choose.disabled=false}
 }
 if(prior)el('undoLoad').onclick=()=>{
  const id=Number(el('oldLoad').value)
  try{preview(id?JSON.parse(monthStore.Snapshot(slot,id)):null,true,false)}
  catch(err){status.textContent=err.message}
 }
 function preview(next,undo,conflict){
  if(batchError)throw Error(batchError)
  const changed=range(0,365).filter(j=>JSON.stringify(before?.[j]??null)!==JSON.stringify(next?.[j]??null))
  if(!changed.length){status.textContent='数据无变化，未写入新版本。';return}
  const field=forecast?range(0,365):changed
  const span=date(field[0])+(field.length>1?' 至 '+date(field.at(-1)):'')
  const added=changed.filter(j=>!before?.[j]).length,removed=changed.filter(j=>!next?.[j]).length
  const box=el('batchDialog')
  const rows=[['更新方式',undo?'历史版本回退':forecast?'全年覆盖':'按日更新'],['涉及日期',span],['变更天数',changed.length+' 天（新增 '+added+'，覆盖 '+(changed.length-added-removed)+'，移除 '+removed+'）'],[forecast?'更新后预测':'累计实测',count(next)+' / 365 天 · '+count(next)*24+' 时段']]
  status.textContent=''
  box.innerHTML='<h2 id="loadHeading">'+title+' · '+(undo?'回退':'更新')+'预览</h2>'+
   '<dl class="load-preview">'+rows.map(([a,b])=>'<div><dt>'+a+'</dt><dd>'+b+'</dd></div>').join('')+'</dl>'+
   '<p class="note">'+(forecast?'本次仅替换预测，保留实际负荷。':'本次仅更新实测记录，保留全年预测。')+'历史版本保存在本机。</p>'+
   (conflict?'<label class="load-check"><input type="checkbox" id="loadConfirm"> 文件类型标记与所选类型不符或未识别，已核实为'+title+'</label>':'')+
   '<p id="loadError" role="alert"></p><section><button class="end" id="cancelLoad">取消</button><button class="primary" id="applyLoad">'+(undo?'确认回退':'确认更新')+'</button></section>'
  box.setAttribute('aria-labelledby','loadHeading')
  box.addEventListener('close',()=>box.removeAttribute('aria-labelledby'),{once:true})
  const apply=el('applyLoad')
  apply.disabled=conflict
  if(conflict)el('loadConfirm').onchange=e=>apply.disabled=!e.target.checked
  el('cancelLoad').onclick=()=>box.close()
  apply.onclick=()=>{
   if(apply.disabled)return
   try{
    const state=buildLedger(reference,batchList,monthImports,{...loadData,[mode]:next})
    monthStore.AppendMonth(slot,prior,JSON.stringify(next))
    loadData[mode]=next
    installLedger(state)
    box.close()
    loadPage(title+'已'+(undo?'回退':'更新')+'，共变更 '+changed.length+' 天。')
    el('chooseLoad').focus()
   }catch(err){el('loadError').textContent=err.message}
  }
  box.showModal()
  el('cancelLoad').focus({preventScroll:true})
  box.scrollTop=0
 }
}
