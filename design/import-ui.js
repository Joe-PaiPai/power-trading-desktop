let excelSession=null
function excelImportPage(){
 const session=excelSession={}
 el('cards').innerHTML=''
 el('title').textContent='年度成交 · Excel 导入'
 el('hint').textContent='自定义模板 v1　/　仅生成草稿'
 el('chart').innerHTML='<div class="note">每行对应一个批次的一个交割月。填写 00:00 至 23:00 的分时月总量，单位 MWh。卖出也填正数。仅支持静态值和 2027 年交割数据。</div>'+
 '<div class="tools"><button id="downloadTemplate">下载空白模板</button><button class="primary" id="pickFile">选择 .xlsx 文件</button><input hidden id="excelFile" type="file" accept=".xlsx"><span id="excelName"></span><select hidden id="excelSheet" aria-label="工作表"></select></div><p id="excelStatus" role="status"></p>'
 el('sheet').innerHTML=''
 el('notes').textContent='文件仅在本机读取。工作表最多 2,000 行成交记录。选择工作表后请核对品种和方向，保存草稿不会改变当前持仓。'
 const status=el('excelStatus'),selector=el('excelSheet'),panel=el('sheet')
 el('downloadTemplate').onclick=async()=>{
  try{
   const bytes=await AnnualExcel.template()
   const url=URL.createObjectURL(new Blob([bytes],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}))
   const link=document.createElement('a')
   link.href=url;link.download='电衡-2027年度成交模板.xlsx';link.click()
   setTimeout(()=>URL.revokeObjectURL(url),30000)
  }catch(e){status.textContent='模板生成失败：'+e.message}
 }
 el('pickFile').onclick=()=>el('excelFile').click()
 el('excelFile').onchange=async event=>{
  const file=event.target.files[0]
  if(!file)return
  event.target.value=''
  const token=session.token={}
  selector.hidden=true;selector.onchange=null;selector.innerHTML=''
  el('excelName').textContent=file.name
  panel.innerHTML='';status.textContent='正在读取…'
  try{
   if(!/\.xlsx$/i.test(file.name)||file.size>10*1024*1024)throw Error('请选择 10 MB 以内的 .xlsx 文件。')
   const bytes=await file.arrayBuffer()
   const [book,digest]=await Promise.all([AnnualExcel.openWorkbook(bytes),crypto.subtle.digest('SHA-256',bytes)])
   if(excelSession!==session||token!==session.token)return
   const fingerprint=Array.from(new Uint8Array(digest),v=>v.toString(16).padStart(2,'0')).join('')
   const sheets=book.worksheets.filter(sh=>sh.state!=='hidden'&&sh.state!=='veryHidden')
   if(!sheets.length)throw Error('未找到可见工作表。')
   sheets.forEach((sh,i)=>selector.add(new Option(sh.name,String(i))))
   selector.hidden=false
   selector.onchange=()=>{
    panel.innerHTML=''
    try{
     const report=AnnualExcel.preview(sheets[Number(selector.value)],batchList,{file:file.name,fingerprint})
     showExcelReport(report,panel,status)
    }catch(e){status.textContent=e.message}
   }
   selector.onchange()
  }catch(e){if(token===session.token)status.textContent=e.message}
 }
}
function excelColumn(n){
 let s=''
 while(n){n--;s=String.fromCharCode(65+n%26)+s;n=Math.floor(n/26)}
 return s
}
function showExcelReport(report,panel,status){
 const {drafts,errors,warnings,repeatedFile}=report
 const details=drafts.map(b=>batchValue(b).total)
 const plus=sum(details.filter(v=>v>0)),minus=-sum(details.filter(v=>v<0))
 status.textContent='候选 '+drafts.length+' 笔　·　错误 '+errors.length+' 项　·　需复核 '+warnings.length+' 项　·　买入 '+num(plus)+'　卖出 '+num(minus)+' MWh'
 const messages=[...errors,...warnings]
 const location=p=>p.column?excelColumn(p.column)+p.row:'第 '+p.row+' 行'
 let html=repeatedFile?'<p class="buy">该文件曾导入过。请核对是否选择了不同的工作表，避免重复入账。</p>':''
 if(messages.length)html+=grid('类型 位置 说明',messages.slice(0,100).map((x,i)=>'<tr>'+cell(i<errors.length?'错误':'复核')+cell(location(x))+cell(escapeText(x.message))+'</tr>').join(''))+(messages.length>100?'<p>仅显示前 100 项。</p>':'')
 if(drafts.length)html+=grid('来源行 批次编号 交割月 品种 方向 天数 净量（MWh）',drafts.map((b,i)=>'<tr>'+cell(b.source.row)+cell(escapeText(b.code))+cell((b.month+1)+' 月')+cell(b.kind)+cell(b.side)+cell(b.end)+cell(details[i])+'</tr>').join(''))
 if(errors.length||!drafts.length){
  panel.innerHTML=html+'<p class="buy">未写入任何草稿。请修正工作表后重新选择文件。</p>'
  return
 }
 const review=warnings.length||repeatedFile
 panel.innerHTML=html+'<div class="tools">'+(review?'<label><input type="checkbox" style="width:auto" id="checkedExcel"> 已核对重复提示</label>':'')+'<button class="primary end" id="saveExcel">保存全部 '+drafts.length+' 笔草稿</button></div>'
 el('saveExcel').onclick=()=>{
  if(review&&!el('checkedExcel').checked){status.textContent='请先复核重复提示。';return}
  try{
   AnnualExcel.save(report,batchList,storeBatches)
   batchFilter='';previewMode=2;go(6,drafts[0].month)
   el('notes').textContent='已保存 '+drafts.length+' 笔草稿，涉及 '+[...new Set(drafts.map(b=>b.month+1))].sort((a,b)=>a-b).join('、')+' 月。按右上角月份查看。尚未入账。'
  }catch(e){status.textContent=e.message}
 }
}
