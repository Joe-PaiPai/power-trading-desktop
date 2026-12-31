/* DH1 packets. Only aggregate metrics leave the desktop. */
const DeskScreen=(()=>{
 const dayIndex=date=>{
  if(!/^2027-\d\d-\d\d$/.test(date))throw Error('需要 2027 年交易日期')
  const ms=Date.parse(date+'T00:00:00Z')
  if(!Number.isFinite(ms)||new Date(ms).toISOString().slice(0,10)!==date)throw Error('日期无效')
  return (ms-Date.UTC(2027,0,1))/86400000
 }
 function minutes(s){
  if(!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(s))throw Error('交易时间应为 HH:mm')
  return Number(s.slice(0,2))*60+Number(s.slice(3))
 }
 function parseCalendar(csv){
  const [head,...lines]=csv.trim().split(/\r?\n/)
  if(head.trim()!=='date,start,end,item,target,tag')throw Error('需要原日历服务的六列 schedule.csv')
  const unique=new Map()
  for(const line of lines){
   if(!line.trim())continue
   const [date,start,end,item]=line.split(',').map(s=>s.trim())
   if(!item)throw Error('缺少交易名称')
   if(/发电|代购|投放/.test(item))continue
   const kind=/用电.*转让/.test(item)?(/年度/.test(item)?0:/月度/.test(item)?1:4):/绿电交易/.test(item)?2:/直接交易/.test(item)?3:-1
   if(kind<0)continue
   const event=[dayIndex(date),minutes(start),minutes(end),kind]
   if(event[1]>=event[2])throw Error('结束时间应晚于起始时间')
   unique.set(event.join(),event)
  }
  if(!unique.size||unique.size>180)throw Error('需包含 1 至 180 个适用窗口，请核对名称或缩短日期范围')
  return [...unique.values()].sort((a,b)=>a[0]-b[0]||a[1]-b[1]||a[2]-b[2])
 }
 function packet(type,size,now){
  const v=new DataView(new ArrayBuffer(size))
  new Uint8Array(v.buffer).set([68,72,49,type])
  v.setUint32(4,Math.floor(now/1000),true)
  return v
 }
 function appearance(mode,now){
  if(mode!==0&&mode!==1)throw Error('无效的显示模式')
  const v=packet(3,11,now)
  v.setUint16(8,now%1000,true)
  v.setUint8(10,mode)
  return v.buffer
 }
 function calendar(events,now){
  const v=packet(2,8+7*events.length,now)
  events.forEach((row,i)=>{
   for(let k=0;k<3;k++)v.setUint16(8+7*i+2*k,row[k],true)
   v.setUint8(14+7*i,row[3])
  })
  return v.buffer
 }
 function daily(j,first,now){
  if(!ledger.hasCurve||batchError||j<0||j>=365)throw Error('当前账本不可用')
  const i=months.findIndex(r=>j>=r[10]&&j<r[10]+r[11])
  const r=months[i],a=roll([j]),annual=r[3]+r[7],signed=ledger.eligible[i]+r[7]
  const pct=(n,d)=>d>0?100*n/d:NaN
  const values=[...a.slice(0,6),pct(annual,r[1]),pct(signed,r[1]),pct(r[7],r[1]),
    r[1]>0?Math.max(0,.75*r[1]-annual):NaN,r[1]>0?Math.max(0,r[8]):NaN,pct(a[1]+a[2],a[0]),...days[j][3]]
  const v=packet(1,156,now)
  v.setUint16(8,j,true)
  v.setUint8(10,syntheticDemo&&(!ledger.hasForecast||!monthImports[i])?1:0)
  v.setUint8(11,j-first)
  values.forEach((n,k)=>v.setFloat32(12+4*k,n,true))
  return v.buffer
 }
 async function encrypt(key,body){
  const iv=crypto.getRandomValues(new Uint8Array(12))
  const cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,body)
  return btoa(String.fromCharCode(...iv,...new Uint8Array(cipher)))
 }
 async function importKey(hex){
  if(!/^[0-9a-f]{64}$/i.test(hex))throw Error('配对码应为 64 位十六进制字符')
  return crypto.subtle.importKey('raw',Uint8Array.from(hex.match(/../g),s=>parseInt(s,16)),'AES-GCM',false,['encrypt','decrypt'])
 }
 function challenge(){
  const bytes=new Uint8Array(packet(4,24,Date.now()).buffer)
  crypto.getRandomValues(bytes.subarray(8))
  return bytes
 }
 async function verifyReply(key,query,base64){
  const data=Uint8Array.from(atob(base64),c=>c.charCodeAt(0))
  if(data.length!==53)throw Error('回复长度错误')
  const plain=new Uint8Array(await crypto.subtle.decrypt({name:'AES-GCM',iv:data.slice(0,12)},key,data.slice(12)))
  if(!query.every((v,i)=>plain[i]===(i===3?5:v))||plain[24]>1)throw Error('回复不匹配')
  return plain[24]
 }
 return {challenge,verifyReply,dayIndex,parseCalendar,calendar,appearance,daily,encrypt,importKey}
})()
if(typeof module!=='undefined')module.exports=DeskScreen
else (()=>{
 const button=document.createElement('button'),box=document.createElement('dialog')
 button.textContent='桌屏联动'
 el('sourceLabel').after(button)
 document.body.append(box)
 box.innerHTML='<section><h2>ESP32 桌屏</h2><button class="end" id="dhClose">关闭</button></section>'+
 '<label>开发板局域网 IPv4 <input id="dhIp" placeholder="192.168.1.25" style="width:155px"></label><p><label>交割起日 <input type="date" style="width:165px" id="dhDate" min="2027-01-01" max="2027-12-31"></label>　连续最多 7 天</p>'+
 '<label>配对码 <input type="password" autocomplete="off" style="width:180px" id="dhKey"></label> <button id="dhGen">生成并复制</button> <button id="dhShow">显示</button>'+
 '<div class="dhConnect"><button id="dhSave" class="primary">连接并记住</button><button id="dhRetry">检测连接</button><button id="dhForget" hidden>忘记设备</button></div>'+
 '<div id="dhState" role="status">记住后随电衡启动自动连接，仅保存在本机 Windows 账户。</div>'+
 '<div class="dhModes" role="group" aria-label="桌屏显示模式"><strong>桌屏显示</strong>'+
 '<button id="dhDay" aria-pressed="false"><svg aria-hidden="true" viewBox="0 0 24 24"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/></svg>白天</button>'+
 '<button id="dhNight" aria-pressed="false"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M20.5 14A9 9 0 0 1 10 3.5 9 9 0 1 0 20.5 14Z"/></svg>黑夜</button></div>'+
 '<div id="dhModeMsg" role="status"></div>'+
 '<p><label>可选交易日历 · schedule.csv<br><input style="width:100%" id="dhFile" type="file" accept=".csv"></label></p><div id="dhCount"></div>'+
 '<p class="note">每 30 秒加密发送日持仓、分时缺口和比例。选择日历将替换板上全部日程，未选择则保留。关闭弹窗继续发送，退出电衡后停止。</p>'+
 '<section><button class="primary" id="dhStart">开始同步</button><button id="dhStop">停止</button></section><div role="status" id="dhMsg">未启动</div>'
 const msg=s=>el('dhMsg').textContent=s
 let session=null,events=null,sequence=0
 button.onclick=()=>{
  if(!el('dhDate').value)el('dhDate').value=new Date(Date.UTC(2027,0,d+1)).toISOString().slice(0,10)
  box.showModal()
  if(remembered&&retry)connect()
 }
 function hideKey(){el('dhKey').type='password';el('dhShow').textContent='显示'}
 el('dhShow').onclick=()=>{
  if(el('dhKey').type==='text')hideKey()
  else{el('dhKey').type='text';el('dhShow').textContent='隐藏'}
 }
 box.onclose=hideKey
 el('dhClose').onclick=()=>box.close()
 function stop(){
  clearInterval(session?.timer);session=null;sequence++
  button.textContent='桌屏联动'
  msg('已停止')
 }
 el('dhStop').onclick=stop
 let request=0,lastTime=0
 const modes=[el('dhNight'),el('dhDay')]
 function resetMode(){
  request++
  modes.forEach(b=>b.setAttribute('aria-pressed','false'))
  el('dhModeMsg').textContent='点击即发送，桌屏会记住选择。无需启动同步。'
 }
 resetMode()
 modes.forEach((b,mode)=>b.onclick=async()=>{
  const id=++request,ip=el('dhIp').value.trim(),status=el('dhModeMsg')
  if(!ip||!el('dhKey').value.trim()){
   status.textContent='请先填写开发板地址和配对码。'
   return
  }
  const now=lastTime=Math.max(Date.now(),lastTime+1)
  try{
   const key=await DeskScreen.importKey(el('dhKey').value.trim())
   const payload=await DeskScreen.encrypt(key,DeskScreen.appearance(mode,now))
   if(id!==request)return
   chrome.webview.hostObjects.sync.screen.Send(ip,payload)
   modes.forEach(item=>item.setAttribute('aria-pressed',String(item===b)))
   status.textContent='已发送'+b.textContent+'模式，请在桌屏确认。'
   if(remembered)connect()
  }catch(e){
   if(id===request)status.textContent='发送失败，请核对局域网地址和 64 位配对码。'
  }
 })
 const link=chrome.webview.hostObjects.sync.screen,state=el('dhState')
 let generation=0,retry,remembered=false
 function showState(text,online=false){
  state.textContent=text
  state.classList.toggle('online',online)
  button.title=text
  button.classList.toggle('dhOnline',online)
  if(!online&&el('dhModeMsg').textContent.startsWith('桌屏当前'))resetMode()
 }
 function cancelCheck(){
  generation++
  clearTimeout(retry);retry=null
  link.CancelProbe()
 }
 function changedDevice(){
  stop();resetMode();cancelCheck();remembered=false
  showState('请点「连接并记住」保存当前设备。')
 }
 async function connect(save=false){
  cancelCheck()
  const id=generation,ip=el('dhIp').value.trim(),hex=el('dhKey').value.trim()
  if(!ip||!/^[a-f0-9]{64}$/i.test(hex)){
   showState('请填写局域网 IPv4 和原来的 64 位配对码。')
   return
  }
  if(!state.classList.contains('online'))showState('正在检测桌屏…')
  const query=DeskScreen.challenge(),modeRequest=request
  let sent=false
  try{
   const key=await DeskScreen.importKey(hex)
   const payload=await DeskScreen.encrypt(key,query)
   if(id!==generation)return
   link.Probe(ip,payload)
   sent=true
   for(let i=0;i<20;i++){
    await new Promise(resolve=>setTimeout(resolve,100))
    if(id!==generation)return
    const reply=link.Poll()
    if(!reply)continue
    let mode
    try{mode=await DeskScreen.verifyReply(key,query,reply)}catch{continue}
    if(id!==generation)return
    if(modeRequest===request){
     modes.forEach((item,i)=>item.setAttribute('aria-pressed',String(i===mode)))
     el('dhModeMsg').textContent='桌屏当前为'+modes[mode].textContent+'模式'
    }
    if(save){
     try{link.Remember(ip,hex);remembered=true;el('dhForget').hidden=false}
     catch{showState('桌屏在线 · 保存失败，请检查本机目录权限。',true);return}
    }
    showState('桌屏在线 · '+(remembered?'已记住 · 启动时自动连接':'仅本次连接'),true)
    return
   }
   throw Error('timeout')
  }catch{
   if(id===generation)showState(sent?'未收到回复，请检查网络、地址和配对码。'+(remembered?'将自动重试。':''):'无法连接，请核对局域网 IPv4。')
  }finally{
   if(id===generation){
    link.CancelProbe()
    if(remembered)retry=setTimeout(()=>connect(),15000)
   }
  }
 }
 el('dhSave').onclick=()=>connect(true)
 el('dhRetry').onclick=()=>connect()
 el('dhForget').onclick=()=>{
  changedDevice()
  hideKey()
  el('dhKey').value=el('dhIp').value=''
  try{link.Forget();el('dhForget').hidden=true;showState('已忘记本机设备，自动连接已关闭。')}
  catch{showState('删除失败，请检查本机目录权限。')}
 }
 try{
  const saved=link.Recall()
  if(saved){
   el('dhForget').hidden=false
   const [ip,hex]=saved.split('|')
   el('dhIp').value=ip
   el('dhKey').value=hex
   remembered=true
   connect()
  }
 }catch{el('dhForget').hidden=false;showState('无法读取设备，请重新配对或忘记设备。')}
 el('dhDate').oninput=stop
 for(const id of ['dhKey','dhIp'])el(id).oninput=changedDevice
 el('dhGen').onclick=async()=>{
  changedDevice()
  hideKey()
  const hex=Array.from(crypto.getRandomValues(new Uint8Array(32)),v=>v.toString(16).padStart(2,'0')).join('')
  el('dhKey').value=hex
  try{await navigator.clipboard.writeText(hex);msg('已复制。请写入开发板私有配置并妥善保存。')}
  catch{msg('复制失败，请点显示后手动复制配对码')}
 }
 el('dhFile').onchange=async e=>{
  stop();events=null
  const file=e.target.files[0]
  el('dhCount').textContent=''
  if(!file)return
  try{
   if(file.size>524288)throw Error('日历文件过大')
   const csv=await file.text()
   if(file!==e.target.files[0])return
   events=DeskScreen.parseCalendar(csv)
   el('dhCount').textContent='将替换为 '+events.length+' 个窗口，首日 '+new Date(Date.UTC(2027,0,events[0][0]+1)).toISOString().slice(0,10)
  }catch(err){msg(err.message)}
 }
 async function push(s){
  try{
   const now=Date.now(),frames=[]
   for(let j=s.first;j<Math.min(365,s.first+7);j++)frames.push(DeskScreen.daily(j,s.first,now))
   if(s.events)frames.push(DeskScreen.calendar(s.events,now))
   for(const frame of frames){
    const payload=await DeskScreen.encrypt(s.key,frame)
    if(session!==s)return
    chrome.webview.hostObjects.sync.screen.Send(s.ip,payload)
   }
   msg('已发送 · '+new Date(now).toLocaleTimeString()+'，请在桌屏核对接收时间')
  }catch(e){if(session===s){stop();msg('发送失败，请核对局域网地址及账本状态。')}}
 }
 el('dhStart').onclick=async()=>{
  stop()
  const id=sequence
  try{
   if(el('dhFile').files.length&&!events)throw Error('日历尚未通过校验')
   const first=DeskScreen.dayIndex(el('dhDate').value),ip=el('dhIp').value.trim()
   const key=await DeskScreen.importKey(el('dhKey').value.trim())
   if(id!==sequence)return
   const s=session={ip,first,key,events}
   button.textContent='桌屏发送中'
   s.timer=setInterval(()=>push(s),30000)
   await push(s)
  }catch(e){msg(e.message)}
 }
})()
