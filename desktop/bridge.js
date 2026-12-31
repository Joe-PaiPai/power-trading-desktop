function startupError(event){chrome.webview.postMessage('工作台加载失败。'+event.message)}
window.addEventListener('error',startupError,{once:true})
window.addEventListener('load',()=>window.removeEventListener('error',startupError),{once:true})
const nativeStore=chrome.webview.hostObjects.sync.records
const slots=['reference','batches','before-restore']
function slot(key){
 const i=slots.findIndex(name=>key==='dianheng:gx:2027:single:'+name+':v1')
 if(i<0)throw Error('未知存储项')
 return i
}
window.desktopStore={
 getItem:key=>nativeStore.Read(slot(key))||null,
 setItem:(key,value)=>nativeStore.Write(slot(key),value),
 restore:(prior,batches,plan)=>nativeStore.Restore(prior,batches,plan)
}
// A future format adapter can supply drafts for the existing validation and preview flow.
window.tradeAdapters=new Map()
async function previewTradeFile(format,bytes){
 const adapter=window.tradeAdapters.get(format)
 if(!adapter)throw Error('暂未接入该文件格式')
 const drafts=await adapter(bytes)
 if(!Array.isArray(drafts))throw Error('需要批次草稿列表')
 const seen=new Set()
 return drafts.map(({code,kind,side,contract='',month,start,end,raw,period,limit})=>{
  const draft={code,kind,side,contract,month,start,end,raw,...(kind==='月度绿电交易'?{period:period??'月度'}:{}),...(side==='转出'?{limit}:{}),cancelled:false,posted:false}
  const warning=checkBatch(draft,-1)
  const key=JSON.stringify([month,kind,code.trim().toUpperCase()])
  if(seen.has(key))throw Error('文件内批次重复')
  seen.add(key)
  return {draft,warning}
 })
}
function loadReference(text){
 if(!text){
  /* synthetic */
  return {months,days,rows}
 }
 const match=text.match(/^\s*const\s+months\s*=\s*(\[[^;]*?\])\s*,\s*days\s*=\s*(\[[^;]*?\])\s*;?\s*const\s+rows\s*=\s*(\[[^;]*?\])\s*;?\s*$/)
 if(!match)throw Error('参考快照格式不符')
 const [months,days,rows]=match.slice(1).map(v=>JSON.parse(v))
 const vector=(v,n)=>Array.isArray(v)&&v.length===n&&v.every(Number.isFinite)
 if(months.length!==12||rows.length!==12||days.length!==365||
   !months.every((v,i)=>vector(v,12)&&v[0]===i+1&&v[10]===(Date.UTC(2027,i,1)-Date.UTC(2027,0,1))/86400000&&v[11]===new Date(2027,i+1,0).getDate())||
   !rows.every(v=>vector(v,8))||!days.every(day=>day.length===6&&day.every(v=>vector(v,24))))throw Error('参考快照维度或数值异常')
 return {months,days,rows}
}
const referenceText=nativeStore.Reference()
const {months,days,rows}=loadReference(referenceText)
if(!referenceText)document.getElementById('sourceLabel').textContent='合成演示数据 · 单户代理'
window.syntheticDemo=!referenceText
