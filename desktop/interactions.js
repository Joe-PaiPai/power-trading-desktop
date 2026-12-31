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
  // WebView2 can round a fractional device pixel back to an adjacent CSS pixel.
  const matches=(actual,expected)=>actual===expected||
   (expected*scale%100!==0&&Math.abs(actual-expected)===1)
  check(matches(innerWidth,w)&&matches(innerHeight,h)&&Math.abs(devicePixelRatio-scale/100)<.01,key+' metrics '+[innerWidth,innerHeight,devicePixelRatio])
  function fits(name){
   const root=document.documentElement
   check(root.scrollWidth<=root.clientWidth+1,key+' overflow '+name+' '+root.scrollWidth)
   for(const node of document.querySelectorAll('aside,.card,.tools,dialog[open],.tabs')){
    check(node.scrollWidth<=node.clientWidth+1,key+' clipped '+name+' '+node.className+' '+node.tagName)
   }
  }
  fits('after resize')
  go(7);fits('purchase costs')
  for(let i=0;i<7;i++){go(i);fits('view '+i)}
  if(w===544||w===1366){
   go(5);if(w===1366)await request('overview');positions.change('all');fits('all products')
   positions.change('tab',2);fits('curves')
   positions.change('kind',13);fits('annual details');if(w===1366)await request('detail')
   go(6)
  }
  previewMode=5;render();fits('loads')
  previewMode=4;render();fits('monthly')
  previewMode=2;render();fits('batches')
  openBatch();fits('editor')
  check(el('bk').options.length===13,'13 products')
  el('bk').value='月度绿电交易';kindChange(true)
  check(el('bs').options.length===1&&el('scope').textContent.includes('仅月度'),'green scope')
  check(!el('monthlyGreenLabel').hidden&&el('monthlyGreenScope').value==='月度','green default')
  el('monthlyGreenScope').value='年度'
  batchPreview()
  check(formBatch().period==='年度'&&el('scope').textContent.includes('75%'),'both scopes')
  el('monthlyGreenScope').value='月度'
  el('monthlyGreenScope').dispatchEvent(new Event('change',{bubbles:true}))
  check(formBatch().period==='月度'&&el('scope').textContent==='仅月度 90%','monthly choice')
  fits('monthly choice')
  if(w===1366){
   await new Promise(resolve=>setTimeout(resolve,350))
   await request('green')
  }
  el('bk').value='多日(年度)用电合同转让交易';kindChange(true)
  check(el('monthlyGreenLabel').hidden&&!formBatch().period,'green isolated')
  el('bs').value='转出';batchPreview();fits('transfer')
  check(!el('capLabel').hidden,'transfer cap')
  el('cap').focus()
  check(document.activeElement===el('cap')&&el('cap').labels.length,'cap label and focus')
  if(w===1366)await request('editor')
  el('batchDialog').close()
  if(w===1366){go(0);await request('summary');go(6)}
  showBackup();fits('backup');el('batchDialog').close()
  previewMode=false;go(5)
  if(w===544)await request('capture')
 }
}
async function testMonthly(check){
 await new Promise((resolve,reject)=>{
  const s=document.createElement('script')
  s.src='exceljs.min.js';s.onload=resolve;s.onerror=reject;document.head.append(s)
 })
 const book=new ExcelJS.Workbook(),sheet=book.addWorksheet('sheet1')
 sheet.addRow(['月份','日期','交易计划编号','交易合同编号','用电侧企业编号','用电侧交易单元编号','售电方企业编号','购电方企业编号','交易品种','交易类型','交易方式','交易序列ID','数据类型','日合约',...range(0,24).map(h=>String(h).padStart(2,'0')+':00')])
 function add(id,qty){
  for(const tag of ['电量','电价']){
   const x=tag==='电量'?qty:10
   sheet.addRow(['2027-02','2027-02-01','P',id,'U','UNIT','S','U','年度市场电量交易','2027年年度市场电量交易（集中竞价）','集中竞价','X',tag,x,x,...Array(23).fill('')])
  }
 }
 async function select(){
  const dt=new DataTransfer()
  dt.items.add(new File([await book.xlsx.writeBuffer()],'sample.xlsx'))
  const input=el('monthFile')
  input.files=dt.files
  await input.onchange()
 }
 previewMode=4;go(6,1)
 add('a',12)
 await select()
 check(el('batchDialog').open,'monthly preview '+el('monthStatus').textContent)
 check(document.activeElement===el('cancelMonth'),'cancel focus')
 el('cancelMonth').click()
 check(!monthImports[1],'cancel import')
 await select()
 el('applyMonth').click()
 check(months[1][6]===12&&days[31][0][0]===12&&days[32][0][0]===0,'replace daily')
 await select()
 check(el('monthStatus').textContent.includes('无变化'),'repeat')
 add('b',5)
 await select()
 await new Promise(resolve=>setTimeout(resolve,350))
 chrome.webview.postMessage('monthly')
 await new Promise(resolve=>chrome.webview.addEventListener('message',resolve,{once:true}))
 el('applyMonth').click()
 check(months[1][6]===17,'second version '+el('monthError').textContent)
 const request=msg=>new Promise(resolve=>{
  chrome.webview.addEventListener('message',resolve,{once:true})
  chrome.webview.postMessage(msg)
 })
 await request('viewport:544:360:150')
 el('rollbackMonth').click()
 await new Promise(resolve=>setTimeout(resolve,350))
 check(el('batchDialog').scrollWidth<=el('batchDialog').clientWidth+1,'narrow preview')
 el('allowMissing').focus()
 await request('narrow')
 check(el('applyMonth').disabled,'guard missing')
 el('allowMissing').click();el('applyMonth').click()
 check(months[1][6]===12,'rollback')
 go(5,1)
 positions.change('kind',1)
 const detail=()=>document.querySelector('.pos-year tr[data-day="31"]')
 check(document.querySelectorAll('.pos-year tr[data-day]').length===365&&detail().cells[3].textContent==='12','annual product')
 detail().cells[3].click()
 check(el('batchDialog').textContent.includes('合同 a'),'source contract')
 el('batchDialog').close()
 const exported=new ExcelJS.Workbook()
 await exported.xlsx.load(await positions.download())
 check(exported.worksheets[0].getCell('C380').value===12,'export annual total')
 positions.change('metric',1)
 check(detail().cells[2].textContent==='10'&&detail().cells[3].textContent==='10','contract price')
 positions.change('metric',2)
 check(detail().cells[2].textContent==='120.00','contract amount')
 await exported.xlsx.load(await positions.download())
 check(exported.worksheets[0].getCell('C380').value===120,'annual cost export')
 positions.change('metric',0)
 positions.change('scope',1)
 check(document.querySelectorAll('.pos-year tr[data-day]').length===28,'February details')
 positions.change('fold',1)
 check(!detail(),'collapse')
 go(0);go(5,0)
 check(el('tabs').querySelector('.primary').textContent==='持仓总览','reopen overview')
 await request('viewport:1440:850:100')
 go(7)
 const costRows=()=>el('sheet').querySelectorAll('tbody tr')
 check(costRows().length===12&&costRows()[1].cells[9].textContent==='120.00','monthly cost')
 check(costRows()[0].cells[9].textContent==='—','unpriced snapshot')
 costView.drill(1)
 check(costRows().length===28&&costRows()[0].cells[2].textContent==='10','daily average')
 costView.drill(0)
 check(costRows().length===24&&costRows()[0].cells[3].textContent==='120.00','hour amount')
 costView.change('unit',1)
 check(costRows()[0].cells[2].textContent==='0.01'&&costRows()[0].cells[3].textContent==='120.00','price units')
 costView.change('unit',0)
 costView.change('tab',3)
 check(costRows()[1].cells[9].textContent==='120.00','product cost')
 costView.change('tab',4)
 check(costRows()[0].cells[9].textContent==='120.00','period cost')
 costView.change('tab',0)
 check(plan[0][0]===0&&months[0][6]===4464,'monthly isolation')
 previewMode=false;go(5,0)
}
async function testLoads(check){
 let book,sh
 function resetSheet(){
  book=new ExcelJS.Workbook()
  sh=book.addWorksheet('负荷')
  sh.addRow(['日分时电量预测']);sh.addRow([])
  sh.addRow(['月份','日期','数据类型','合计',...range(0,24).map(i=>String(i).padStart(2,'0')+':00')])
 }
 resetSheet()
 function add(j,v,label){
  const day=new Date(Date.UTC(2027,0,j+1))
  sh.addRow([202701+day.getUTCMonth(),day,label,v*24,...Array(24).fill(v)])
 }
 async function select(){
  const dt=new DataTransfer()
  dt.items.add(new File([await book.xlsx.writeBuffer()],'load.xlsx'))
  const input=el('loadFile')
  input.files=dt.files;await input.onchange()
 }
 function request(msg){
  return new Promise(resolve=>{
   chrome.webview.addEventListener('message',resolve,{once:true})
   chrome.webview.postMessage(msg)
  })
 }
 previewMode=5;go(6,0)
 add(0,10,'日分时预估')
 await select()
 check(el('loadStatus').textContent.includes('365'),'reject incomplete year '+el('loadStatus').textContent)
 for(let j=1;j<365;j++)add(j,10,'日分时预估')
 await select()
 check(el('batchDialog').open,'load preview '+el('loadStatus').textContent)
 check(document.activeElement===el('cancelLoad'),'load focus')
 await new Promise(resolve=>setTimeout(resolve,350))
 await request('forecast')
 el('cancelLoad').click()
 check(!ledger.hasForecast,'cancel forecast')
 await select();el('applyLoad').click()
 check(ledger.hasForecast&&days[0][1][0]===10&&days[0][0][0]===7,'load isolated')
 document.querySelector('input[value="actual"]').click()
 check(document.activeElement.value==='actual','radio focus')
 resetSheet()
 add(0,0,'实际负荷')
 await select();el('applyLoad').click()
 check(ledger.actual[0]?.[0]===0&&ledger.measured[0].usage==null,'zero and incomplete '+el('loadStatus').textContent)
 await select()
 check(el('loadStatus').textContent.includes('无变化'),'duplicate actual')
 resetSheet()
 for(let j=1;j<31;j++)add(j,9,'实际负荷')
 await request('viewport:544:360:150')
 await select()
 await new Promise(resolve=>setTimeout(resolve,350))
 check(el('batchDialog').open&&el('batchDialog').scrollWidth<=el('batchDialog').clientWidth+1,'actual preview width '+el('loadStatus').textContent)
 const action=el('applyLoad').getBoundingClientRect()
 check(action.bottom<=innerHeight&&action.top>=0,'visible load actions')
 await request('actual')
 el('applyLoad').click()
 check(ledger.measured[0].usage===6480&&ledger.actual[0][0]===0&&months[0][1]===7440,'measured month')
 go(0);check(el('sheet').textContent.includes('31 / 31'),'measured summary')
 go(2);check(el('sheet').textContent.includes('实测减预测'),'daily actual')
 go(6)
 el('undoLoad').click();el('applyLoad').click()
 check(ledger.measured[0].count===1&&ledger.actual[0][0]===0&&ledger.hasForecast,'actual rollback')
 await request('viewport:1440:850:100')
 previewMode=false;go(5,0)
}
async function testNavigation(check){
 const nav=document.querySelector('nav')
 const order=()=>[...nav.children].map(b=>b.dataset.view).join()
 const delay=ms=>new Promise(done=>setTimeout(done,ms))
 const mouse=(action,i)=>new Promise(resolve=>{
  const rect=nav.children[i].getBoundingClientRect()
  chrome.webview.addEventListener('message',resolve,{once:true})
  chrome.webview.postMessage(['navMouse',action,Math.round(rect.left+rect.width/2),Math.round(rect.top+rect.height/2)].join(':'))
 })
 if(testMode==='--read-test'){
  check(order()==='0,5,4,3,7,2,6,1'&&view===0,'navigation restart')
  return
 }
 // Let the embedded window present its first frame before dispatching native input.
 await delay(250)
 check(order()==='4,0,5,3,7,2,6,1','default navigation')
 await mouse('down',0)
 await mouse('up',0)
 check(view===4,'short click')
 go(0)
 await mouse('down',0)
 await delay(500)
 check(nav.querySelector('.nav-hold')&&!nav.querySelector('.nav-slot'),'hold threshold')
 await delay(1100)
 check(nav.querySelector('.nav-slot'),'drag started')
 await mouse('move',2)
 await delay(80)
 check(nav.children[0].style.order==='2','drag preview')
 window.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}))
 await mouse('up',0)
 check(order()==='4,0,5,3,7,2,6,1'&&view===0,'cancel without navigation')
 await mouse('down',0)
 await delay(1600)
 await mouse('move',2)
 await delay(80)
 await mouse('up',0)
 check(order()==='0,5,4,3,7,2,6,1'&&view===0,'move without navigation')
}
async function smoke(){
 const check=(ok,name)=>{if(!ok)throw Error(name)}
 check(!referenceText&&view===0&&el('heading').textContent==='交易汇总','initial view')
 await testNavigation(check)
 go(5)
 await Promise.resolve()
 check(document.querySelectorAll('#sheet tbody tr').length===24,'hourly overview')
 check(el('sourceLabel').textContent.includes(testMode==='--write-test'?'合成演示数据':'全年预测'),'source label')
 const hour=el('chart').querySelectorAll('g')[12]
 hour.onpointerenter()
 check(el('sheet').querySelector('tr.inspecting').cells[0].textContent==='12:00','hour link')
 hour.onpointerleave()
 if(testMode==='--write-test'){
  document.querySelector('#dhStart').closest('dialog').showModal()
  el('dhIp').value='127.0.0.1'
  el('dhKey').value='ab'.repeat(32)
  el('dhDate').value='2027-01-01'
  const sampleCalendar='date,start,end,item,target,tag\n2027-01-06,16:00,17:00,直接交易,,'
  const files=new DataTransfer()
  files.items.add(new File([sampleCalendar],'sample.csv'))
  el('dhFile').files=files.files
  await el('dhFile').onchange({target:el('dhFile')})
  check(el('dhCount').textContent.includes('1 个窗口'),'screen schedule preview')
  await el('dhDay').onclick()
  check(el('dhDay').getAttribute('aria-pressed')==='true','day mode')
  await el('dhStart').onclick()
  await el('dhNight').onclick()
  check(el('dhNight').getAttribute('aria-pressed')==='true'&&el('dhDay').getAttribute('aria-pressed')==='false','night mode')
  check(el('dhMsg').textContent.includes('已发送'),'screen send: '+el('dhMsg').textContent)
  el('dhStop').click()
  await el('dhSave').onclick()
  const screen=chrome.webview.hostObjects.sync.screen
  if(el('dhState').classList.contains('online')){
   check(screen.Recall()==='127.0.0.1|'+el('dhKey').value,'verified pairing')
   // A second challenge tells the loopback harness the UI accepted its response.
   await el('dhRetry').onclick()
  }else{
   check(!screen.Recall(),'offline pairing blocked')
   screen.Remember('127.0.0.1',el('dhKey').value)
  }
  el('dhClose').click()
  await checkLayouts(check)
  await testMonthly(check)
 }else{
  check(el('dhIp').value==='127.0.0.1'&&el('dhKey').value==='ab'.repeat(32),'recalled device')
  check(el('dhMsg').textContent==='未启动','sync remains manual')
  el('dhForget').click()
  check(!chrome.webview.hostObjects.sync.screen.Recall()&&!el('dhKey').value,'forget device')
 }
 for(let i=0;i<7;i++)go(i)
 check(!tabs.textContent.includes('Excel'),'import disabled')
 await new Promise(resolve=>setTimeout(resolve,50))
 check(tabs.querySelector('.leaf')&&tabs.querySelector('button').getAttribute('aria-pressed')==='true','tabs')
 const id=await referenceId()
 if(testMode==='--write-test'){
  check(months[0][8]===-976.872,'baseline')
  go(0)
  el('usage').value='0';actualTrial()
  check(el('trialResult').textContent.includes('大于零'),'invalid usage')
  el('usage').value='7440';actualTrial()
  check(el('trialResult').textContent.includes('93.13%'),'actual usage')
  previewMode=2;go(6,0,0);openBatch()
  el('bk').value='月度绿电交易';kindChange(true)
  check(formBatch().period==='月度','new monthly default')
  el('bc').value='合成绿电';el('br').value=Array(24).fill('31').join(' ')
  el('bp').value='350'
  submitBatch()
  openBatch(0)
  check(el('monthlyGreenScope').value==='月度','draft scope')
  el('batchDialog').close()
  previewPosting(0);el('verified').checked=true;el('commitPosting').click()
  check(months[0][3]===3720&&months[0][8]===-1720.872,'monthly only')
  go(7)
  check(el('sheet').querySelector('tbody tr').cells[9].textContent==='260,400.00','manual price')
  costView.drill(0)
  await new Promise(resolve=>setTimeout(resolve,350))
  await new Promise(resolve=>{
   chrome.webview.addEventListener('message',resolve,{once:true})
   chrome.webview.postMessage('cost')
  })
  costView.change('tab',0)
  go(6)
  restoreBackup(JSON.parse(JSON.stringify(snapshot(id))),id)
  check(batchList[0].price==='350'&&ledger.sources[0].some(s=>s.prices?.[0]==='350'),'price restored')
  check(batchList[0].period==='月度'&&months[0][3]===3720,'monthly restore')
  previewPosting(0);el('verified').checked=true;el('commitPosting').click()
  check(!batchList[0].posted&&batchList[0].period==='月度'&&months[0][8]===-976.872,'monthly reversal')
  go(7)
  check(el('sheet').querySelector('tbody tr').cells[9].textContent==='—','cost reversal')
  go(6)
  openBatch(0)
  el('monthlyGreenScope').value='年度';submitBatch()
  openBatch(0)
  check(el('monthlyGreenScope').value==='年度','saved explicit annual scope')
  el('batchDialog').close()
  storeBatches([])
  go(3,0,0);applyPlan('fill')
  check(plan[0][0]===-2&&days[0][2][0]===2&&months[0][9]===1488,'fixed mechanism')
  check(roll([0])[7]===0,'plan after gap')
  applyPlan('undo')
  check(plan[0][0]===0,'undo plan')
  plan[0][0]=-2;saveDraft()
  tradeAdapters.set('test',()=>[{code:'合成测试',month:0,kind:kinds[0],start:1,end:31,side:'买入',contract:'',raw:Array(24).fill('31').join(' '),posted:true}])
  tradeAdapters.set('green',()=>[{code:'合成月绿',month:0,kind:'月度绿电交易',start:1,end:1,side:'买入',raw:Array(24).fill('1').join(' ')}])
  const [greenPreview]=await previewTradeFile('green',null)
  check(greenPreview.draft.period==='月度','adapter scope')
  const [{draft}]=await previewTradeFile('test',null)
  check(!draft.posted&&!batchList.length,'preview only')
  storeBatches([draft])
  const {next,state}=postingChange(0,false,'')
  storeBatches(next);installLedger(state)
  restoreBackup(snapshot(id),id)
  await testLoads(check)
 }else{
  check(ledger.hasForecast&&ledger.actual[0][0]===0&&ledger.actual[1]===null,'loads restart')
  check(months[1][6]===12&&days[31][0][0]===12,'monthly restart')
  check(batchList[0].code==='合成测试'&&months[0][8]===-1720.872&&plan[0][0]===-2&&storage().getItem(previousKey),'restart')
  const {next,state}=postingChange(0,true,'')
  storeBatches(next);installLedger(state)
  check(months[0][8]===-976.872&&months[0][9]===1488,'reversal')
 }
 chrome.webview.postMessage('pass')
}
if(window.testMode)smoke().catch(e=>chrome.webview.postMessage(String(e)+' '+e.stack))
else chrome.webview.postMessage('ready')
