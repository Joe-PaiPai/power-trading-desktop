// Shared by the desktop, the isolated workbook reader and Node regression tests.
const Monthly=(()=>{
 const node=typeof module!=='undefined'&&module.exports
 const hours=Array.from({length:24},(_,h)=>String(h).padStart(2,'0')+':00')
 const names=['年度双边协商','年度集中竞价','年度滚动撮合','年度绿电交易','月度集中竞价交易','月度滚动撮合交易','年度用电合同转让交易','月度绿电交易','月度用电合同转让交易','多日(年度)用电合同转让交易','多日(月度)用电合同转让交易']
 const norm=v=>v.normalize('NFKC').replace(/\s/g,'').replace(/^2027年/,'')
 const types=new Map(names.map((name,i)=>[name,i]))
 ;['年度市场电量交易(双边协商)','年度市场电量交易(集中竞价)','年度市场电量交易(滚动撮合)','年度绿色电力交易'].forEach((v,i)=>types.set(v,i))
 types.set('月度绿色电力交易',7)
 function parseRows(header,rows){
  const keys=header.map(x=>String(x??'').trim())
  const cols=['月份','日期','交易计划编号','交易合同编号','用电侧企业编号','用电侧交易单元编号','售电方企业编号','购电方企业编号','交易品种','交易类型','交易方式','交易序列ID','数据类型','日合约',...hours].map(k=>{
   const i=keys.indexOf(k)
   if(i<0||keys.lastIndexOf(k)!==i)throw Error('缺少或重复列：'+k)
   return i
  })
  const pairs=new Map(),contracts=new Map(),totals=hours.map(()=>0)
  let month,unit,footer,excluded=0,line=1
  function fail(msg){throw Error('第 '+line+' 行 · '+msg)}
  function value(x){
   if(x==null)return ''
   if(typeof x==='number'&&Number.isFinite(x)||typeof x==='string')return String(x).trim()
   fail('请使用平台原始文本或数值')
  }
  function amount(x){
   if(!/^-?\d+(\.\d{1,4})?$/.test(x)||Math.abs(Number(x))>1e9)fail('电量格式异常')
   return Math.round(Number(x)*10000)
  }
  for(const row of rows){
   line++
   if(!row||!row.some(x=>x!=null&&x!==''))continue
   if(footer)fail('合计行后存在数据')
   const [ym,date,plan,id,owner,u,seller,buyer,category,type,method,seq,tag,day,...cells]=cols.map(i=>value(row[i]))
   if(ym==='电量合计'){footer=cells;continue}
   if(!/^2027-(0[1-9]|1[012])$/.test(ym)||!date.startsWith(ym+'-')||!/^\d{4}-\d\d-\d\d$/.test(date)||isNaN(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date)fail('月份或日期无效')
   const keyUnit=JSON.stringify([owner,u])
   if(month&&month!==ym||unit&&unit!==keyUnit)fail('仅支持同一用电单元的单月文件')
   month=ym;unit=keyUnit
   if(![plan,id,owner,u,seller,buyer,category,type,method,seq].every(Boolean))fail('合同信息不完整')
   if(!['电量','电价'].includes(tag))fail('数据类型无法识别')
   const t=norm(type),pos=types.get(t)
   const skip=['多日直接交易','多日绿电交易','多日绿色电力交易'].includes(t)
   if(!skip&&pos===undefined)fail('交易类型未配置，请核对原表')
   const kind=names[pos]
   if(!skip){
    const expected=['双边协商','集中竞价','滚动撮合','双边协商','集中竞价','滚动撮合','双边协商','双边协商','滚动撮合','滚动撮合','滚动撮合'][pos]
    if(!norm(method).startsWith(expected))fail('交易类型与方式不符')
    if(pos<6&&norm(category)!==['年度市场电量交易','年度市场电量交易','年度市场电量交易','绿色电力交易','月度市场电量直接交易','月度市场电量直接交易'][pos])fail('交易品种与类型不符')
   }
   if((owner===buyer)===(owner===seller))fail('无法确定交易方向')
   const sign=owner===buyer?1:-1
   if(sign<0&&[3,4,7].includes(pos))fail('该品种只允许买入')
   const key=JSON.stringify([id,plan,seq,date])
   const meta=JSON.stringify([category,type,method,seller,buyer])
   const p=pairs.get(key)||{id,plan,seq,date,kind,sign,meta,skip}
   if(p[tag]||p.meta!==meta)fail('重复记录或价量信息不符')
   if(tag==='电量'){
    const q=cells.map(x=>x===''?null:amount(x))
    if(q.some(v=>v<0))fail('方向与负电量需人工复核')
    const sum=q.reduce((a,b)=>a+b,0)
    if(sum!==amount(day))fail('日合约与24时段合计不符')
    q.forEach((v,h)=>totals[h]+=v)
    p[tag]={q,sum}
   }else{
    if([...cells,day].some(x=>x!==''&&!/^-?\d+(\.\d+)?$/.test(x)))fail('电价格式异常')
    p[tag]={cells,day}
   }
   pairs.set(key,p)
  }
  if(footer)footer.forEach((x,h)=>{if((x?amount(x):0)!==totals[h])fail(hours[h]+' 与电量合计不符')})
  for(const p of pairs.values()){
   const q=p.电量,price=p.电价
   if(!q||!price||q.q.some((v,h)=>(v===null)!==(price.cells[h]==='')))throw Error('存在未配对的电量或电价，请核对 '+p.date)
   if(p.skip){excluded++;continue}
   const c=contracts.get(p.id)||{id:p.id,kind:p.kind,sign:p.sign,total:0,lines:[]}
   if(c.kind!==p.kind||c.sign!==p.sign)throw Error('同一合同的品种或方向冲突')
   c.total+=q.sum*p.sign
   c.lines.push([Number(p.date.slice(-2)),p.plan,p.seq,q.q,price.cells,price.day,p.meta])
   contracts.set(p.id,c)
  }
  if(!contracts.size)throw Error('没有可更新的 01–11 类合同')
  const list=[...contracts.values()].sort((a,b)=>a.id<b.id?-1:1)
  for(const c of list){
   c.total/=10000
   c.lines.sort((a,b)=>a[0]-b[0]||a[1].localeCompare(b[1])||a[2].localeCompare(b[2]))
   if(c.kind==='月度绿电交易')c.period='月度'
  }
  return {month,unit,contracts:list,excluded}
 }
 function diff(old,next){
  const prev=new Map((old?.contracts||[]).map(c=>[c.id,c]))
  const added=[]
  let same=0,changed=0
  for(const c of next?.contracts||[]){
   const prior=prev.get(c.id)
   if(!prior)added.push(c)
   else if(JSON.stringify(c)===JSON.stringify(prior))same++
   else changed++
   prev.delete(c.id)
  }
  return {added,same,changed,missing:prev.size}
 }
 async function loadBook(bytes){
  const E=node?require('../design/vendor/exceljs.min.js'):ExcelJS
  const book=new E.Workbook()
  await book.xlsx.load(bytes)
  const sheets=book.worksheets.filter(s=>s.actualRowCount)
  if(sheets.length!==1)throw Error('请只保留一个总计划工作表')
  const sheet=sheets[0]
  if(sheet.rowCount>100000||sheet.columnCount>128)throw Error('工作表超出读取范围')
  function* rows(){for(let i=2;i<=sheet.rowCount;i++)yield sheet.getRow(i).values.slice(1)}
  return parseRows(sheet.getRow(1).values.slice(1),rows())
 }
 return {parseRows,diff,loadBook}
})()
if(typeof module!=='undefined')module.exports=Monthly
if(typeof importScripts==='function'){
 importScripts('exceljs.min.js')
 onmessage=async e=>{
  try{postMessage({data:await Monthly.loadBook(e.data)})}
  catch(err){postMessage({error:err.message})}
 }
}
