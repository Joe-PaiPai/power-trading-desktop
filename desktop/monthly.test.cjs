const assert=require('node:assert/strict')
const {parseRows,diff,loadBook}=require('./monthly.js')
const hours=Array.from({length:24},(_,i)=>String(i).padStart(2,'0')+':00')
const head=['月份','日期','交易计划编号','交易合同编号','用电侧企业编号','用电侧交易单元编号','售电方企业编号','购电方企业编号','交易品种','交易类型','交易方式','交易序列ID','数据类型','日合约',...hours]
function pair(id='A',price=10){
 return ['电量','电价'].map((type,i)=>['2027-01','2027-01-01','plan',id,'u','unit','s','u','年度市场电量交易','2027年年度市场电量交易（集中竞价）','集中竞价','x',type,i?price:2,i?price:2,...Array(23).fill('')])
}
const parse=(...rows)=>parseRows(head,rows)
const a=parse(...pair())
assert.equal(a.contracts[0].total,2)
assert.equal(diff(a,parse(...pair().reverse())).same,1)
assert.equal(diff(a,parse(...pair('A',11))).changed,1)
assert.equal(diff(a,parse(...pair('B'))).missing,1)
assert.equal(diff(null,a).added.length,1)
assert.throws(()=>parse(pair()[0]))
assert.throws(()=>parse(...pair(),...pair()))
const bad=pair();bad[0][13]=5
assert.throws(()=>parse(...bad))
const unknown=pair();unknown.forEach(r=>r[9]='未知')
assert.throws(()=>parse(...unknown))
const extra=['年度用电合同转让交易','月度绿电交易','月度用电合同转让交易','多日(年度)用电合同转让交易','多日(月度)用电合同转让交易','多日直接交易','多日绿电交易']
const mixed=parse(...extra.flatMap((kind,i)=>pair('test'+i).map(r=>{
 r[8]=kind;r[9]='2027年'+kind;r[10]=i<2?'双边协商':'滚动撮合'
 if(i===2)[r[6],r[7]]=[r[7],r[6]]
 return r
})))
assert.equal(mixed.contracts.length,5)
assert.equal(mixed.excluded,2)
assert.equal(mixed.contracts[1].period,'月度')
assert.equal(mixed.contracts[2].total,-2)
const footer=['电量合计',...Array(13).fill(''),3,...Array(23).fill('')]
assert.throws(()=>parse(...pair(),footer),/合计不符/)
const wrongMonth=pair('other')
wrongMonth.forEach(row=>{row[0]='2027-02';row[1]='2027-02-01'})
assert.throws(()=>parse(...pair(),...wrongMonth),/单月/)
if(process.argv[2])loadBook(require('fs').readFileSync(process.argv[2])).then(s=>{
 assert(s.contracts.length>0&&s.contracts.every(c=>c.lines.length>0))
 const vm=require('node:vm'),fs=require('node:fs')
 const ctx=vm.createContext({s,assert})
 vm.runInContext(fs.readFileSync('design/fixture.js','utf8')+'\n'+fs.readFileSync('design/ledger.js','utf8')+`
 const sum=a=>a.reduce((s,x)=>s+x,0)
 const index=Number(s.month.slice(-2))-1,imports=[]
 imports[index]=s
 const state=buildLedger({months,days,rows},[],imports)
 assert.equal(state.imported.length,s.contracts.length)
 for(let d=0;d<months[index][11];d++)for(let h=0;h<24;h++){
  const q=s.contracts.flatMap(c=>c.lines.filter(l=>l[0]===d+1).map(l=>c.sign*l[3][h]))
  assert(Math.abs(sum(q)/10000-state.daily[months[index][10]+d][0][h])<1e-7)
 }
 months.forEach((row,i)=>{if(i!==index)assert.equal(state.monthly[i][6],row[6])})
 `,ctx)
 console.log('Verified local workbook')
}).catch(e=>{console.error(e.message);process.exitCode=1})
console.log('Monthly tests passed')
