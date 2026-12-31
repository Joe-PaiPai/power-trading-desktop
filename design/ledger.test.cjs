// Run with node design/ledger.test.cjs. Uses synthetic inputs only.
const fs = require('node:fs')
const vm = require('node:vm')
const assert = require('node:assert/strict')
const path = require('node:path')
const file = name => fs.readFileSync(path.join(__dirname,name),'utf8')
const html = file('index.html')
const nodes = new Map()
function element(key){
  if(!nodes.has(key))nodes.set(key,{showModal(){},close(){}})
  return nodes.get(key)
}
const storage=new Map()
const context=vm.createContext({
  assert, document:{getElementById:element,querySelector:element},
  localStorage:{getItem:k=>storage.get(k)??null,removeItem:k=>storage.delete(k),setItem:(k,v)=>storage.set(k,v)}
})
vm.runInContext(`
const days=[], months=[], rows=[]
for(let m=0;m<12;m++){
 const n=new Date(2027,m+1,0).getDate(),hours=n*24
 months.push([m+1,10*hours,10*hours,5*hours,0,0,5*hours,2*hours,2*hours,3*hours,days.length,n])
 rows.push([10*hours,10*hours,5*hours,.2,0,0,0,0])
 for(let j=0;j<n;j++)days.push([5,10,2,3,1,10].map(n=>Array(24).fill(n)))
}
`,context)
vm.runInContext(file('import-annual.js'),context)
vm.runInContext(file('backup.js'),context)
vm.runInContext(file('ledger.js'),context)
vm.runInContext(html.split('<script>')[1].split('</script>')[0],context)
vm.runInContext(`
const initial=JSON.stringify({days,months})
const entry={month:0,start:1,end:31,kind:kinds[0],code:'A',side:'买入',raw:Array(24).fill(31).join(' '),contract:'',cancelled:false}
storeBatches([entry])
previewMode=2;go(6)
previewPosting(0)
el('commitPosting').onclick()
assert(!batchList[0].posted)
el('verified').checked=true
el('commitPosting').onclick()
assert.equal(days[0][0][0],6)
assert.equal(days[30][3][23],null)
assert.equal(days[31][0][0],5)
assert.equal(months[0][8],-976.872)
assert.throws(()=>postingChange(0,false,''))
readBatches()
installLedger(buildLedger(reference,batchList))
assert.equal(days[0][0][0],6)
const posted=batchList[0]
const priced={...posted,price:Array.from({length:24},(_,h)=>h-1).join(' ')}
assert.equal(batchCostText(priced),'买入金额 7,812.00 元')
assert.equal(buildLedger(reference,[priced]).sources[1][1].prices[1],'0')
assert.equal(batchCostText({...posted,price:'350'}),'买入金额 260,400.00 元')
assert.throws(()=>batchValue({...posted,price:'350 100'}))
assert.throws(()=>batchValue({...posted,price:'abc'}))
const offset=buildLedger(reference,[posted,{...posted,code:'B',side:'卖出'}])
assert.equal(offset.sources[0].length,3)
assert.equal(offset.sources[0][1].values[0],1)
assert.equal(offset.sources[0][2].values[0],-1)
for(const [j,items] of offset.sources.entries())
 for(let h=0;h<24;h++)assert.equal(sum(items.map(s=>s.values[h])),offset.daily[j][0][h])
assert.throws(()=>buildLedger(reference,[posted,posted]))
const mech={...posted,kind:'机制综合电量',side:'计入',raw:'744',code:'B'}
const intra={...posted,kind:'月内滚动撮合',code:'C',start:2,end:2,raw:Array(24).fill(1).join(' ')}
const transfer={...intra,kind:'月度合同转让',side:'转出',contract:'X',code:'D'}
const green={...intra,kind:'绿色电力',code:'E'}
for(const [kind,side,a,q] of [
 ['年度用电合同转让交易','转入',24,24],['月度绿电交易','买入',24,24],
 ['月度集中竞价交易','买入',0,24],['月度滚动撮合交易','卖出',0,-24],
 ['月度用电合同转让交易','转入',0,24],['多日(年度)用电合同转让交易','转入',24,24],
 ['多日(月度)用电合同转让交易','转入',0,24],['多日直接交易','买入',0,0],['多日绿电交易','买入',0,0]
]){
 const b={...intra,kind,side,contract:'C'}
 const s=buildLedger(reference,[b])
 assert.equal(s.monthly[0][3]-reference.months[0][3],a)
 assert.equal(s.eligible[0]-reference.months[0][6],q)
 assert.equal(s.monthly[0][6]-reference.months[0][6],side==='卖出'?-24:24)
 if(kind.includes('绿电')||kind.includes('竞价'))assert.throws(()=>batchValue({...b,side:'卖出'}))
}
assert.deepEqual([assessment(75,90,100),assessment(75,89,100),assessment(74,90,100),assessment(74,89,100)].map(x=>x.factor),['无不足','1.05','1.08','1.10'])
assert.throws(()=>assessment(1,1,0))
const monthlyGreen={...intra,kind:'月度绿电交易',period:'月度'}
const onlyMonth=buildLedger(reference,[monthlyGreen])
const both=buildLedger(reference,[{...monthlyGreen,period:'年度'}])
assert.equal(onlyMonth.monthly[0][3],reference.months[0][3])
assert.equal(both.monthly[0][3],onlyMonth.monthly[0][3]+24)
assert.equal(onlyMonth.monthly[0][8],both.monthly[0][8])
assert.equal(onlyMonth.monthly[0][6],both.monthly[0][6])
assert.throws(()=>buildLedger(reference,[{...monthlyGreen,period:'月内'}]),/归属/)
const out={...transfer,kind:'多日(年度)用电合同转让交易',limit:intra.raw}
assert.equal(buildLedger(reference,[out]).monthly[0][3],reference.months[0][3]-24)
assert.throws(()=>buildLedger(reference,[{...out,limit:''}]),/额度/)
assert.throws(()=>buildLedger(reference,[out,{...out,code:'Z'}]),/超出/)
assert.throws(()=>buildLedger(reference,[out,{...out,code:'Z',limit:Array(24).fill(3).join(' ')}]),/不一致/)
buildLedger(reference,[{...out,posted:false},{...out,code:'Z'}])
assert.throws(()=>buildLedger(reference,[green]))
assert.throws(()=>buildLedger(reference,[mech,{...mech,code:'F'}]))
const next=buildLedger(reference,[posted,intra,mech,transfer,{...green,period:'年度'}])
assert.equal(currentKinds.length,13)
for(const kind of currentKinds.slice(0,4)){
 const result=buildLedger(reference,[{...posted,kind}])
 assert.equal(result.monthly[0][3],4464)
 assert.equal(result.eligible[0],4464)
}
assert.equal(batchValue(mech).split,undefined)
assert.equal(next.monthly[0][7],3208.872)
assert(next.daily.every(day=>day[2].every(v=>v===null)&&day[3].every(v=>v===null)))
assert.deepEqual(next.monthly.map(r=>Math.round(r[7]/r[1]*10000)),[4313,5042,4717,4290,4291,4295,4350,4392,4346,5018,4083,3209])
assert.equal(next.daily[1][0][12],7)
assert.equal(next.monthly[0][3],744*6+24)
assert.equal(next.monthly[0][8],-976.872)
assert.equal(next.monthly[0][9],-256.872)
assert.equal(next.eligible[0],744*6)
installLedger(next)
for(let v=0;v<7;v++)go(v,0,0)
previewMode=false;go(6)
assert.equal(el('sheet').innerHTML.split('一致').length-1,12)
installLedger(buildLedger(reference,batchList))
previewPosting(0)
el('verified').checked=true
el('commitPosting').onclick()
assert.equal(batchList[0].history.length,2)
assert.equal(JSON.stringify({days,months}),initial)
assert.throws(()=>postingChange(0,true,''))
const cp=x=>JSON.parse(JSON.stringify(x))
const backup=cp(snapshot('sample'))
const incoming={...cp(backup),batches:[posted]}
incoming.plan[12][3]=36
assert.throws(()=>restoreBackup(incoming,'wrong-source'))
const malformed=cp(incoming)
malformed.plan[99]=[]
assert.throws(()=>restoreBackup(malformed,'sample'))
assert.throws(()=>restoreBackup({...incoming,batches:[posted,posted]},'sample'))
assert.equal(JSON.stringify(snapshot('sample').batches),JSON.stringify(backup.batches))
restoreBackup(incoming,'sample')
assert.equal(plan[12][3],36)
assert.equal(days[0][0][0],6)
restoreBackup(JSON.parse(localStorage.getItem(previousKey)),'sample')
assert.equal(plan[12][3],0)
assert.equal(JSON.stringify({days,months}),initial)
const realWrite=localStorage.setItem
localStorage.setItem=(k,v)=>{if(k===draftKey)throw Error('quota');realWrite(k,v)}
assert.throws(()=>restoreBackup(incoming,'sample'))
assert.equal(JSON.stringify(batchList),localStorage.getItem(batchKey))
assert.equal(plan[12][3],0)
localStorage.setItem=realWrite
localStorage.setItem(batchKey,'[]')
assert.throws(()=>storeBatches([posted]))
assert.equal(JSON.stringify({days,months}),initial)
`,context)
console.log('Ledger tests passed')
