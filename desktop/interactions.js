// Leaf Tabs for dynamic labels and variable widths
const tabs=el('tabs')
let last
function paintTabs(){
 const active=tabs.querySelector('.primary')
 if(!active){last=null;return}
 for(const b of tabs.querySelectorAll('button'))b.setAttribute('aria-pressed',String(b===active))
 const pos={left:active.offsetLeft,top:active.offsetTop,width:active.offsetWidth}
 const leaf=document.createElement('span')
 leaf.className='leaf'
 Object.assign(leaf.style,{left:pos.left+'px',top:pos.top+'px',width:pos.width+'px',height:active.offsetHeight+'px'})
 tabs.append(leaf)
 if(last&&last.left!==pos.left&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
  const dx=last.left-pos.left
  leaf.animate([
   {transform:'translate('+dx+'px,'+(last.top-pos.top)+'px) scaleX('+last.width/pos.width+')'},
   {transform:'translateX('+dx/2+'px) rotateY('+(dx>0?90:-90)+'deg)'},
   {transform:'rotateY('+(dx>0?180:-180)+'deg)'}
  ],{duration:290,easing:'cubic-bezier(.2,.75,.25,1)'})
 }
 last=pos
}
new MutationObserver(records=>{
 if(records.some(r=>Array.from(r.addedNodes).some(n=>n.tagName==='BUTTON')||!tabs.children.length))paintTabs()
}).observe(tabs,{childList:true})
tabs.addEventListener('keydown',e=>{
 const buttons=[...tabs.querySelectorAll('button')]
 if(!['ArrowLeft','ArrowRight'].includes(e.key))return
 e.preventDefault()
 const i=(buttons.indexOf(e.target)+(e.key==='ArrowRight'?1:-1)+buttons.length)%buttons.length
 buttons[i].click()
 tabs.querySelectorAll('button')[i].focus()
})
function fitAxis(){
 const svg=el('chart').querySelector('svg')
 if(view!==5||!svg)return
 const labels=svg.querySelectorAll('text[x="30"]')
 const extra=Math.max(0,...Array.from(labels,t=>Math.ceil(t.getComputedTextLength())-26))
 svg.setAttribute('viewBox',[-extra,0,1000+extra,240].join(' '))
}
window.addEventListener('resize',()=>{
 tabs.querySelector('.leaf')?.remove()
 last=null
 paintTabs()
 fitAxis()
})
function connectHours(){
 if(view!==5)return
 const bars=[...el('chart').querySelectorAll('svg g')]
 const lines=[...el('sheet').querySelectorAll('tbody tr')]
 if(bars.length!==24||lines.length!==24)return
 fitAxis()
 const tip=document.createElement('div')
 tip.className='hour-tip'
 tip.hidden=true
 el('chart').append(tip)
 function highlight(i,show){
  bars[i].classList.toggle('inspecting',show)
  lines[i].classList.toggle('inspecting',show)
  tip.hidden=!show
  if(!show)return
  tip.textContent=bars[i].getAttribute('aria-label')
  tip.style.left=Math.max(8,Math.min(bars[i].getBoundingClientRect().left-el('chart').getBoundingClientRect().left-tip.offsetWidth/2+12,el('chart').clientWidth-tip.offsetWidth-8))+'px'
 }
 bars.forEach((bar,i)=>{
  const label=bar.querySelector('title')
  bar.setAttribute('aria-label',label.textContent)
  label.remove()
  const hit=document.createElementNS('http://www.w3.org/2000/svg','rect')
  for(const [name,value] of Object.entries({x:41+i*39,y:24,width:38,height:204,fill:'transparent'}))hit.setAttribute(name,value)
  bar.append(hit)
  for(const node of [bar,lines[i]]){
   node.onpointerenter=()=>highlight(i,true)
   node.onpointerleave=()=>highlight(i,false)
  }
  bar.onclick=()=>lines[i].scrollIntoView({block:'nearest'})
 })
}
new MutationObserver(records=>{
 if(records.some(r=>Array.from(r.addedNodes).some(n=>n.tagName==='svg')))connectHours()
}).observe(el('chart'),{childList:true})
connectHours()
async function checkLayouts(check){
 const request=message=>new Promise(resolve=>{
  chrome.webview.addEventListener('message',resolve,{once:true})
  chrome.webview.postMessage(message)
 })
 for(const [w,h,scale] of [[1366,700,100],[1093,550,125],[1280,650,150],[1920,1010,200],[960,620,100],[780,520,125],[544,360,150],[1440,850,100]]){
  await request('viewport:'+w+':'+h+':'+scale)
  await new Promise(resolve=>setTimeout(resolve,70))
  const key=w+'x'+h+' @'+scale
  check(innerWidth===w&&innerHeight===h&&Math.abs(devicePixelRatio-scale/100)<.01,key+' metrics '+[innerWidth,innerHeight,devicePixelRatio])
  function fits(name){
   const root=document.documentElement
   check(root.scrollWidth<=root.clientWidth+1,key+' overflow '+name+' '+root.scrollWidth)
   for(const node of document.querySelectorAll('aside,.card,.tools,dialog[open],.tabs')){
    check(node.scrollWidth<=node.clientWidth+1,key+' clipped '+name+' '+node.className+' '+node.tagName)
   }
  }
  fits('after resize')
  for(let i=0;i<7;i++){go(i);fits('view '+i)}
  previewMode=2;render();fits('batches')
  openBatch();fits('editor');el('batchDialog').close()
  showBackup();fits('backup');el('batchDialog').close()
  previewMode=false;go(5)
  if(w===544)await request('capture')
 }
}
async function smoke(){
 const check=(ok,name)=>{if(!ok)throw Error(name)}
 check(!referenceText&&view===5&&document.querySelectorAll('#sheet tbody tr').length===24,'initial view')
 check(el('sourceLabel').textContent.includes('合成演示数据'),'demo label')
 const hour=el('chart').querySelectorAll('g')[12]
 hour.onpointerenter()
 check(el('sheet').querySelector('tr.inspecting').cells[0].textContent==='12:00','hour link')
 hour.onpointerleave()
 if(testMode==='--write-test'){
  await checkLayouts(check)
 }
 for(let i=0;i<7;i++)go(i)
 check(!tabs.textContent.includes('Excel'),'import disabled')
 await new Promise(resolve=>setTimeout(resolve,50))
 check(tabs.querySelector('.leaf')&&tabs.querySelector('button').getAttribute('aria-pressed')==='true','tabs')
 const id=await referenceId()
 if(testMode==='--write-test'){
  check(months[0][8]===744,'baseline')
  go(3,0,0);applyPlan('fill')
  tradeAdapters.set('test',()=>[{code:'合成测试',month:0,kind:kinds[0],start:1,end:31,side:'买入',contract:'',raw:Array(24).fill('31').join(' '),posted:true}])
  const [{draft}]=await previewTradeFile('test',null)
  check(!draft.posted&&!batchList.length,'preview only')
  storeBatches([draft])
  const {next,state}=postingChange(0,false,'')
  storeBatches(next);installLedger(state)
  restoreBackup(snapshot(id),id)
 }else{
  check(batchList[0].code==='合成测试'&&months[0][8]===0&&plan[0][0]===-2&&storage().getItem(previousKey),'restart')
  const {next,state}=postingChange(0,true,'')
  storeBatches(next);installLedger(state)
  check(months[0][8]===744&&months[0][9]===1488,'reversal')
 }
 chrome.webview.postMessage('pass')
}
if(window.testMode)smoke().catch(e=>chrome.webview.postMessage(String(e)+' '+e.stack))
else chrome.webview.postMessage('ready')
