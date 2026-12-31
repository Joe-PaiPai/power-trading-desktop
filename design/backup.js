function storage(){return globalThis.desktopStore ?? localStorage}
const previousKey='dianheng:gx:2027:single:before-restore:v1'
const backupFormat='dianheng-gx-2027-v1'
let pendingRestore=null
let draftReadError=false
let savedPlanRaw=null

async function referenceId(){
 const bytes=new TextEncoder().encode(JSON.stringify(reference))
 const hash=await crypto.subtle.digest('SHA-256',bytes)
 return Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('')
}
function checkContents(data,id){
 if(!data||data.format!==backupFormat||data.source!==id)throw Error('备份版本、年份或参考表不一致，无法恢复。')
 if(typeof data.time!=='string'||!Number.isFinite(Date.parse(data.time)))throw Error('备份日期无效。')
 if(!Array.isArray(data.plan)||data.plan.length!==reference.days.length||
   data.plan.some(row=>!Array.isArray(row)||row.length!==24||row.some(x=>!Number.isFinite(x)||Math.abs(x)>1e12)))throw Error('计划应包含全年每天 24 个有效数值。')
 if(!Array.isArray(data.batches))throw Error('缺少批次清单。')
 const seen=new Set()
 for(const b of data.batches){
  if(!b||!Number.isInteger(b.month)||b.month<0||b.month>11||
     typeof b.code!=='string'||!b.code.trim()||typeof b.contract!=='string'||
     typeof b.raw!=='string'||typeof b.cancelled!=='boolean'||
     (b.posted!==undefined&&typeof b.posted!=='boolean')||(b.cancelled&&b.posted)||
     (b.history!==undefined&&(!Array.isArray(b.history)||b.history.some(h=>!h||typeof h!=='object'||!Number.isFinite(h.total)||!['入账','冲销'].includes(h.action)))))
     throw Error('批次字段或操作记录有误。')
  if(!batchValue(b).total||(b.kind.includes('转让')&&!b.contract.trim()))throw Error('存在无电量或未关联原合同的转让记录。')
  if(!b.cancelled){
   const key=JSON.stringify([b.month,b.kind,b.code.trim().toUpperCase()])
   if(seen.has(key))throw Error('存在重复的有效批次编号。')
   seen.add(key)
  }
 }
 return buildLedger(reference,data.batches)
}
function snapshot(id){
 if(batchError||draftReadError)throw Error('当前记录未能完整读取，请保留现有文件，避免覆盖。')
 return {format:backupFormat,source:id,time:new Date().toISOString(),batches:batchList,plan}
}
function currentStorage(){
 const raw=storage().getItem(batchKey)
 const saved=storage().getItem(draftKey)
 if(JSON.stringify(JSON.parse(raw||'[]'))!==JSON.stringify(batchList)||saved!==savedPlanRaw)
   throw Error('本机记录已在另一页面更改，请先刷新。')
 return {raw,saved}
}
function showBackup(){
 pendingRestore=null
 const dialog=el('batchDialog')
 let previous=false
 try{previous=!!storage().getItem(previousKey)}catch{}
 dialog.innerHTML='<section><h2>本地备份与恢复</h2><button class="end" onclick="el(&quot;batchDialog&quot;).close()">关闭</button></section>'+
 '<p>备份包含批次、入账与冲销记录、全年逐时计划。总计划及负荷版本单独保存在本机，不随此备份导出或回退。参考表不随文件导出，恢复时需使用相同的参考表。</p>'+
 '<div class="tools"><button class="primary" id="exportBackup">下载备份</button><button id="selectBackup">从文件恢复</button><input hidden type="file" accept=".json" id="backupFile">'+
 (previous?'<button id="restoreLast">查看上次恢复前的副本</button>':'')+'</div>'+
 '<div class="note">JSON 文件为明文，含交易信息，请保存在受控目录。浏览器仅保留最近一次恢复前的副本，清除站点数据时会一并删除。</div>'+
 '<p id="backupMessage" role="status"></p><div id="restorePreview"></div>'
 el('exportBackup').onclick=downloadBackup
 el('selectBackup').onclick=()=>el('backupFile').click()
 if(previous)el('restoreLast').onclick=()=>previewRestore(()=>storage().getItem(previousKey))
 el('backupFile').onchange=e=>{
  const file=e.target.files[0]
  if(!file)return
  e.target.value=''
  previewRestore(()=>file.text())
 }
 dialog.showModal()
}
async function downloadBackup(){
 const msg=el('backupMessage')
 try{
  const id=await referenceId()
  const data=snapshot(id)
  checkContents(data,id)
  const url=URL.createObjectURL(new Blob([JSON.stringify(data)],{type:'application/json'}))
  const a=document.createElement('a')
  a.href=url
  a.download='电衡备份-2027-'+data.time.replace(/[:.]/g,'-')+'.json'
  a.click()
  setTimeout(()=>URL.revokeObjectURL(url),30000)
  msg.textContent='已发起下载，请核对浏览器下载记录。'
 }catch(e){msg.textContent=e.message}
}
async function previewRestore(read){
 const msg=el('backupMessage'),panel=el('restorePreview')
 panel.innerHTML=''
 const token={}
 pendingRestore=token
 msg.textContent='正在核对备份…'
 try{
  const id=await referenceId(),data=JSON.parse(await read())
  if(pendingRestore!==token)return
  const state=checkContents(data,id)
  const current=snapshot(id)
  currentStorage()
  const stats=x=>[x.batches.length,x.batches.filter(b=>b.posted).length,x.batches.filter(b=>b.cancelled).length,x.plan.flat().filter(v=>v!==0).length,sum(x.plan.flat())]
  const a=stats(current),b=stats(data)
  const changed=months.filter((r,i)=>JSON.stringify(r)!==JSON.stringify(state.monthly[i])).map(r=>r[0]+' 月')
  const edits=data.plan.flat().filter((v,i)=>v!==plan[Math.floor(i/24)][i%24]).length
  msg.textContent='备份时间 '+new Date(data.time).toLocaleString('zh-CN')+'。计划变化 '+edits+' 个时段。月度汇总变化：'+(changed.join('、')||'无')+'。'
  panel.innerHTML=grid('项目 当前 备份',['批次总数','已入账','已撤销','非零计划时段','计划净量'].map((s,i)=>'<tr>'+cell(s)+cell(a[i])+cell(b[i])+'</tr>').join(''))+
    '<p>恢复将整批替换当前记录，不会叠加。系统会先在本机保留恢复前的副本。</p><button class="primary" id="applyBackup">确认替换并恢复</button>'
  el('applyBackup').onclick=()=>{
   if(pendingRestore!==token)return
   try{
    restoreBackup(data,id)
    pendingRestore=null;panel.innerHTML=''
    msg.textContent='恢复完成。已保留恢复前的本地副本。'
    render()
   }catch(e){msg.textContent=e.message}
  }
 }catch(e){if(pendingRestore===token)msg.textContent='未恢复。'+e.message}
}
function restoreBackup(data,id){
 const state=checkContents(data,id)
 const current=snapshot(id)
 const {raw}=currentStorage()
 const planText=JSON.stringify(data.plan)
 if(storage().restore){
  storage().restore(JSON.stringify(current),JSON.stringify(data.batches),planText)
 }else{
 storage().setItem(previousKey,JSON.stringify(current))
 storage().setItem(batchKey,JSON.stringify(data.batches))
 try{storage().setItem(draftKey,planText)}
 catch(e){
  if(raw===null)storage().removeItem(batchKey)
  else storage().setItem(batchKey,raw)
  throw Error('空间不足，已回退本次写入。')
 }
 }
 savedPlanRaw=planText
 batchList=data.batches
 plan.splice(0,plan.length,...data.plan)
 undo=null
 batchFilter=''
 installLedger(state)
 el('saveState').textContent='本地备份已恢复'
}
