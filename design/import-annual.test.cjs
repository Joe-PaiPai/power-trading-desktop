const assert=require('node:assert/strict')
const {headers,parse,split,daysInMonth}=require('./import-annual.js')
const row=['A001',202701,'年度集中竞价','买入','MWh',...Array(24).fill('31.0001')]
const changed=(i,x)=>row.map((v,j)=>j===i?x:v)
const input=[headers,row,changed(1,'2027-02')]
const before=JSON.stringify(input)
const report=parse(input)
assert.deepEqual(report.errors,[])
assert.equal(JSON.stringify(input),before)
assert.equal(report.drafts.length,2)
assert.equal(report.drafts[1].month,1)
assert.equal(report.drafts[1].end,28)
assert.equal(report.drafts[0].source.row,2)
assert.equal(report.drafts[1].source.unit,'MWh')
assert.equal(daysInMonth(2028,2),29)
for(const n of [28,29,30,31])for(const q of [0,1,310001,123456789]){
 const v=split(q,n)
 assert.equal(v.reduce((a,b)=>a+b,0),q)
 assert(Math.max(...v)-Math.min(...v)<=1)
}
const mixed=[headers.slice().reverse(),changed(5,0).reverse()]
assert.equal(parse(mixed).drafts[0].raw.split('\t')[0],'0')
assert.equal(parse([headers,changed(3,'卖出')]).drafts[0].side,'卖出')
for(const [i,value] of [[0,''],[1,202802],[1,202713],[2,'未知'],[3,'售出'],[4,'kWh'],[5,-1],[6,''],[7,'0.00001'],[28,NaN],[5,false],[6,'1e3']]){
 const r=parse([headers,changed(i,value)])
 assert.equal(r.drafts.length,0)
 assert.equal(r.errors[0].row,2)
 assert.equal(r.errors[0].column,i+1)
}
assert(parse([headers.slice(0,-1),row]).errors.length)
assert(parse([[...headers,headers[5]],row]).errors.length)
assert(parse([headers,row,row]).errors.length)
assert(parse([headers,row],{existing:report.drafts}).errors.length)
assert(parse([headers,changed(0,'B')],{existing:report.drafts}).warnings.length)
assert.equal(parse([headers,row],{existing:[{...report.drafts[0],cancelled:true}]}).errors.length,0)
assert(parse([headers]).errors.length)
console.log('Annual parser tests passed')
