const AnnualImport=(()=>{
 const hours=Array.from({length:24},(_,i)=>String(i).padStart(2,'0')+':00')
 const headers=['批次编号','交割年月','品种','方向','单位',...hours]
 const types=['年度集中竞价','年度双边协商','年度滚动撮合']
 const daysInMonth=(year,month)=>new Date(Date.UTC(year,month,0)).getUTCDate()
 function split(amount,count){
  const floor=Math.floor(amount/count)
  return Array.from({length:count},(_,i)=>floor+(i<amount%count?1:0))
 }
 const text=x=>x==null?'':String(x).trim()
 const key=b=>JSON.stringify([b.month,b.kind,b.code.trim().toUpperCase()])
 const signature=b=>JSON.stringify([b.month,b.kind,b.side,...b.raw.trim().split(/\s+/).map(v=>Number(v.replaceAll(',','')))])
 function amount(value){
  if(!['number','string'].includes(typeof value))return null
  const match=/^(\d+)(?:\.(\d{1,4}))?$/.exec(text(value))
  if(!match)return null
  const units=Number(match[1])*10000+Number((match[2]||'').padEnd(4,'0'))
  return Number.isSafeInteger(units)&&units<=Number.MAX_SAFE_INTEGER/24?units:null
 }
 function parse(matrix,{existing=[],sheet='',file='',fingerprint=''}={}){
  const report={drafts:[],errors:[],warnings:[]}
  const {errors,drafts,warnings}=report
  const seen=new Map(),curves=new Map()
  for(const b of existing.filter(b=>!b.cancelled&&types.includes(b.kind))){
   seen.set(key(b),'已有批次')
   curves.set(signature(b),b.code)
  }
  const head=Array.from(matrix[0]||[],text)
  const fields=new Map()
  for(const name of headers){
   const i=head.indexOf(name)
   if(i<0)errors.push({row:1,column:null,message:'缺少列 '+name})
   else if(head.lastIndexOf(name)!==i)errors.push({row:1,column:head.lastIndexOf(name)+1,message:'重复列 '+name})
   else fields.set(name,i)
  }
  head.forEach((name,i)=>{if(name&&!headers.includes(name))errors.push({row:1,column:i+1,message:'未识别列 '+name})})
  if(errors.length)return report
  for(let i=1;i<matrix.length;i++){
   const line=matrix[i]||[]
   if(!line.some(v=>text(v)))continue
   const start=errors.length
   const get=name=>line[fields.get(name)]
   const error=(name,message)=>errors.push({row:i+1,column:fields.get(name)+1,message})
   line.forEach((v,j)=>{if(text(v)&&!head[j])errors.push({row:i+1,column:j+1,message:'数据列缺少标题'})})
   const [code,ym,kind,side,unit]=headers.slice(0,5).map(name=>text(get(name)))
   if(!code||code.length>80||typeof get('批次编号')==='object')error('批次编号','请填写 1–80 字符的批次编号')
   const match=/^2027-?(0[1-9]|1[0-2])$/.exec(ym)
   if(!match)error('交割年月','限 202701 至 202712，也可填写 2027-01 格式')
   if(!types.includes(kind))error('品种','仅支持 '+types.join('、'))
   if(!['买入','卖出'].includes(side))error('方向','请填写买入或卖出')
   if(unit!=='MWh')error('单位','仅支持 MWh，请先核对并换算')
   const values=hours.map(name=>{
    const v=amount(get(name))
    if(v===null)error(name,name+' 需为非负电量，最多四位小数，空白请核实')
    return v
   })
   if(errors.length!==start)continue
   if(values.every(x=>x===0)){error('00:00','整行电量均为零');continue}
   const month=Number(match[1])-1
   const b={code,kind,side,month,start:1,end:daysInMonth(2027,month+1),contract:'',cancelled:false,
    raw:values.map(v=>(v/10000).toFixed(4).replace(/\.?0+$/,'')).join('\t'),
    source:{file,sheet,row:i+1,unit,fingerprint,template:'annual-v1'}}
   const k=key(b),sig=signature(b)
   if(seen.has(k)){error('批次编号','同月同品种编号重复，见'+seen.get(k));continue}
   if(curves.has(sig))warnings.push({row:i+1,column:fields.get('批次编号')+1,message:'方向与分时曲线相同，请核实批次 '+curves.get(sig)})
   seen.set(k,'第 '+(i+1)+' 行');curves.set(sig,code)
   drafts.push(b)
  }
  if(!drafts.length&&!errors.length)errors.push({row:2,column:1,message:'没有有效数据行'})
  return report
 }
 return {headers,hours,types,daysInMonth,split,parse,key}
})()
if(typeof module!=='undefined')module.exports=AnnualImport
