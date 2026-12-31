const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict')
const {execFileSync}=require('node:child_process')
const path=require('node:path')
const output=execFileSync(process.execPath,[path.join(__dirname,'demo.cjs')],{encoding:'utf8'}).trim()
const html=fs.readFileSync(output,'utf8')
const els={},get=k=>els[k]??={add(o){this.value??=o.value},showModal(){},close(){}}
const storage=new Map()
const context=vm.createContext({assert,crypto:require("node:crypto").webcrypto,Option:class{constructor(name,value){this.value=value}},setTimeout,clearTimeout,TextDecoder,TextEncoder,console,ArrayBuffer,Uint8Array,setImmediate,clearImmediate,document:{createElement:()=>({}),getElementById:get,querySelector:get},localStorage:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v)}})
context.window=context;context.self=context;for(const [,code] of html.matchAll(/<script>([\s\S]*?)<\/script>/g))vm.runInContext(code,context)
vm.runInContext(`
assert.equal(view,0);assert(el('sourceLabel').textContent.includes('合成演示数据'))
assert.equal(days.length,365)
assert.equal(months[0][8],-976.872);assert.equal(months[0][9],-232.872)
for(let i=0;i<7;i++)go(i)
const b={code:'DEMO',month:0,kind:kinds[0],start:1,end:31,side:'买入',contract:'',raw:Array(24).fill('31').join(' '),cancelled:false}
storeBatches([b])
for(const reverse of [false,true]){
 const {next,state}=postingChange(0,reverse,'')
 storeBatches(next);installLedger(state)
 assert.equal(months[0][8],reverse?-976.872:-1720.872)
 assert.equal(months[0][9],reverse?-232.872:-976.872)
}
`,context)
vm.runInContext(`
;(async()=>{
previewMode=3;go(6)
const book=await AnnualExcel.openWorkbook(await AnnualExcel.template())
const sheet=book.worksheets[0]
sheet.getRow(2).values=['IMPORT','202701','年度集中竞价','卖出','MWh',...Array(24).fill('31')]
const bytes=await book.xlsx.writeBuffer()
await el('excelFile').onchange({target:{files:[{name:'mock.xlsx',size:bytes.length,arrayBuffer:async()=>bytes}]}})
assert(el('excelStatus').textContent.includes('候选 1 笔'))
el('saveExcel').onclick()
assert.equal(batchList.length,2)
assert.equal(batchList[1].source.row,2)
assert.equal(months[0][8],-976.872)
assert.equal(postingChange(1,false,'').state.monthly[0][8],-232.872)
console.log('Full demo passed')
})().catch(e=>{console.error(e.message);throw e})`,context)
