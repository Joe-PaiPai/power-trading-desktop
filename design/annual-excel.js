const AnnualExcel=(()=>{
 const server=typeof module!=='undefined'&&module.exports
 const Excel=server?require('./vendor/exceljs.min.js'):ExcelJS
 const parser=server?require('./import-annual.js'):AnnualImport
 const maxRows=2000
 async function template(){
  const book=new Excel.Workbook()
  const sh=book.addWorksheet('年度成交',{views:[{state:'frozen',xSplit:5,ySplit:1}]})
  sh.addRow(parser.headers)
  sh.getRow(1).height=28
  sh.getRow(1).eachCell((cell,index)=>{
   cell.font={bold:true,color:{argb:'FFFFFFFF'}}
   cell.fill={type:'pattern',pattern:'solid',fgColor:{argb:index>5?'FF096F68':'FF163950'}}
   cell.alignment={vertical:'middle',horizontal:'center'}
   const col=sh.getColumn(index)
   col.width=[22,15,24,12,12][index-1]||14
  })
  for(let c=1;c<=5;c++)sh.getColumn(c).numFmt='@'
  for(const [col,values] of [['C',parser.types],['D',['买入','卖出']],['E',['MWh']]]){
   sh.dataValidations.add(col+'2:'+col+(maxRows+1),{type:'list',allowBlank:false,formulae:['"'+values.join(',')+'"'],showErrorMessage:true,error:'请使用下拉选项'})
  }
  const guide=book.addWorksheet('填写说明')
  guide.getColumn(1).width=24;guide.getColumn(2).width=96
  guide.addRows([
   ['电衡 · 年度成交','自定义模板 v1，填写第一张工作表，每行一批、一个交割月。'],
   ['批次编号','按文本填写。同月同品种编号唯一，同批跨月按月分行。'],
   ['交割年月','例如 202701。仅接受 2027 年。'],
   ['品种',parser.types.join('、')],
   ['方向与单位','买入或卖出，单位 MWh。数值一律非负，方向由系统处理。'],
   ['00:00 到 23:00','时段起始时间。填写整月对应时段总量，最多四位小数。无成交填 0，不允许空白。'],
   ['注意','保留第一行标题。只粘贴值，不使用公式、不加合计列。每次最多 2000 行。'],
   ['保存后','先进入批次草稿。核实是否已包含在持仓中，再逐批预览入账。']
  ])
  guide.getRow(1).font={bold:true,color:{argb:'FF096F68'}}
  guide.eachRow(row=>{row.height=25})
  return book.xlsx.writeBuffer()
 }
 async function openWorkbook(bytes){
  const data=new Uint8Array(bytes)
  if(data.length>10*1024*1024)throw Error('文件超过 10 MB，请拆分后导入。')
  if(data[0]!==80||data[1]!==75)throw Error('请选择未加密的 .xlsx 工作簿。')
  const book=new Excel.Workbook()
  try{await book.xlsx.load(data,{ignoreNodes:['drawing','picture','dataValidations','hyperlinks','conditionalFormatting']})}
  catch{throw Error('无法读取工作簿，请用 Excel 另存为未加密 .xlsx 后重试。')}
  if(!book.worksheets.length)throw Error('工作簿中没有工作表。')
  return book
 }
 function readSheet(sh){
  const matrix=[]
  sh.eachRow((row,n)=>{
   if(n>maxRows+1||row.cellCount>100)throw Error('工作表超出模板范围，请检查空行、列数或拆分文件。')
   const values=[]
   row.eachCell((cell,j)=>{
    const v=cell.value
    if(n===1&&v instanceof Date&&v.getUTCMinutes()===0&&v.getUTCSeconds()===0&&v.getUTCFullYear()===1899)
     values[j-1]=parser.hours[v.getUTCHours()]
    else if(v!==null&&typeof v==='object')values[j-1]=v.richText?v.richText.map(t=>t.text).join(''):'[非静态值]'
    else values[j-1]=v
   })
   matrix[n-1]=values
  })
  return matrix
 }
 function preview(sh,existing,source){
  const matrix=readSheet(sh)
  const r=parser.parse(matrix,{existing,...source,sheet:sh.name})
  matrix.forEach((row,i)=>row.forEach((v,j)=>{
   if(v==='[非静态值]')r.errors.push({row:i+1,column:j+1,message:'仅支持静态值。公式、日期或链接请先转换为模板文本或数值。'})
  }))
  r.repeatedFile=!!source.fingerprint&&existing.some(b=>b.source?.fingerprint===source.fingerprint)
  return r
 }
 function save(report,existing,write){
  if(report.errors.length||!report.drafts.length)throw Error('请先修正全部错误。')
  const ids=new Set(existing.filter(b=>!b.cancelled).map(parser.key))
  for(const b of report.drafts){
   if(ids.has(parser.key(b)))throw Error('批次已存在，请重新预览。')
   ids.add(parser.key(b))
  }
  write([...existing,...report.drafts])
 }
 return {template,openWorkbook,readSheet,preview,save}
})()
if(typeof module!=='undefined')module.exports=AnnualExcel
