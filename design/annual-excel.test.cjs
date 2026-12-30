const assert=require('node:assert/strict')
const {template,openWorkbook,readSheet,preview,save}=require('./annual-excel.js')
const ExcelJS=require('./vendor/exceljs.min.js')
const {headers}=require('./import-annual.js')
async function run(){
 const bytes=await template()
 const book=await openWorkbook(bytes)
 assert.equal(book.worksheets[0].name,'年度成交')
 const sh=book.worksheets[0]
 assert.deepEqual(readSheet(sh)[0],headers)
 assert(preview(sh,[],{}).errors.length)
 const row=['A','202701','年度双边协商','卖出','MWh',...Array(24).fill(31)]
 sh.getRow(2).values=row
 sh.getRow(3).values=[...row];sh.getCell('B3').value='202702'
 const restored=await openWorkbook(await book.xlsx.writeBuffer())
 const data=restored.worksheets[0]
 const source={file:'mock.xlsx',fingerprint:'abc'}
 const r=preview(data,[],source)
 assert.deepEqual(r.errors,[])
 assert.equal(r.drafts[1].source.row,3)
 let ledger=[],calls=0
 const write=x=>{ledger=x;calls++}
 save(r,ledger,write)
 assert.equal(ledger.length,2);assert.equal(calls,1)
 assert.throws(()=>save(r,ledger,write))
 const dup=preview(data,ledger,source)
 assert(dup.repeatedFile&&dup.errors.length===2)
 data.getCell('AA3').value={formula:'2+3',result:5}
 const bad=preview(data,[],source)
 assert.equal(bad.errors[0].column,27)
 assert.throws(()=>save(bad,[],write))
 assert.equal(calls,1)
 const multi=new ExcelJS.Workbook()
 multi.addWorksheet('封面').addRow(['其他'])
 multi.addWorksheet('数据').addRows([headers,row])
 const selected=(await openWorkbook(await multi.xlsx.writeBuffer())).worksheets[1]
 assert.equal(preview(selected,[],source).drafts[0].source.sheet,'数据')
 await assert.rejects(openWorkbook(new Uint8Array([1,2,3])))
 console.log('Excel import tests passed')
}
run().catch(e=>{console.error(e);process.exitCode=1})
