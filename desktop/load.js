const LoadFile=(()=>{
 const hours=Array.from({length:24},(_,h)=>String(h).padStart(2,'0')+':00')
 const empty=v=>v==null||typeof v==='string'&&!v.trim()
 function parse(rows,mode){
  const data=Array(365).fill(null)
  rows.forEach((row,i)=>{
   if(!row||row.every(empty))return
   const fail=msg=>{throw Error('第 '+(i+4)+' 行 · '+msg)}
   const [month,day,,total,...rest]=row
   const cells=hours.map((_,h)=>rest[h])
   if(cells.every(empty)&&empty(total)&&mode==='actual')return
   const date=day instanceof Date?day.toISOString().slice(0,10):String(day).trim().replaceAll('/','-')
   const match=/^2027-(\d{1,2})-(\d{1,2})$/.exec(date)
   if(!match)fail('需要 2027 年的有效日期')
   const m=Number(match[1]),d=Number(match[2]),time=Date.UTC(2027,m-1,d)
   const j=(time-Date.UTC(2027,0,1))/86400000
   if(j<0||j>=365||new Date(time).getUTCDate()!==d)fail('日期无效')
   if(![m,202700+m].includes(Number(String(month).replace(/[-年月份]/g,''))))fail('月份与日期不符')
   if(data[j])fail('日期重复')
   function numeric(v,label){
    if(empty(v)||!['number','string'].includes(typeof v)||typeof v==='string'&&!/^\d+(\.\d+)?$/.test(v.trim())||!Number.isFinite(+v)||+v<0||+v>1e9)
     fail(label+' 需要非负电量，缺失不能代替零')
    return +v
   }
   const values=cells.map((v,h)=>numeric(v,hours[h]))
   if(Math.abs(values.reduce((x,y)=>x+y,0)-numeric(total,'合计'))>0.0001)fail('合计与逐时电量不一致')
   data[j]=values
  })
  if(mode==='forecast'&&data.some(v=>!v))throw Error('全年覆盖需要完整的 365 天，目前 '+data.filter(Boolean).length+' 天。')
  if(!data.some(Boolean))throw Error('没有完整的负荷数据。')
  return data
 }
 async function read(bytes,mode){
  const E=typeof module!=='undefined'?require('../design/vendor/exceljs.min.js'):ExcelJS
  const book=new E.Workbook()
  await book.xlsx.load(bytes)
  const sheets=book.worksheets.filter(s=>s.actualRowCount)
  if(sheets.length!==1)throw Error('请保留一个负荷工作表。')
  const s=sheets[0]
  if(s.rowCount>5000||s.columnCount>256)throw Error('工作表超出负荷模板范围。')
  const headers=s.getRow(3).values.map(v=>String(v).trim())
  const cols=['月份','日期','数据类型','合计',...hours].map(k=>{
   const i=headers.indexOf(k)
   if(i<1||headers.lastIndexOf(k)!==i)throw Error('第 3 行缺少或重复列：'+k)
   return i
  })
  const rows=[]
  for(let i=4;i<=s.rowCount;i++){
   const row=s.getRow(i).values
   rows.push(cols.map(k=>row[k]))
  }
  const data=parse(rows,mode)
  const labels=new Set(rows.filter(r=>!empty(r[3])).map(r=>String(r[2]||'')))
  if(labels.size>1)throw Error('文件内包含不同的数据类型，请分开导入。')
  const label=[...labels][0]
  return {data,conflict:mode==='actual'?!/实际|实测|真实/.test(label):!/预估|预测/.test(label)}
 }
 function merge(before,incoming,mode){
  return incoming.map((v,j)=>mode==='actual'&&!v?before?.[j]??null:v)
 }
 return {parse,read,merge}
})()
if(typeof module!=='undefined')module.exports=LoadFile
if(typeof importScripts==='function'){
 importScripts('exceljs.min.js')
 onmessage=async e=>{
  try{postMessage({data:await LoadFile.read(e.data.bytes,e.data.mode)})}
  catch(err){postMessage({error:err.message})}
 }
}
