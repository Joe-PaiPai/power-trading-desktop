const assert=require('node:assert/strict')
const {challenge,verifyReply,dayIndex,parseCalendar,calendar,appearance,importKey,encrypt}=require('./screen.js')
assert.throws(()=>appearance(2,0))
assert.deepEqual([...Buffer.from(appearance(1,1999))],[68,72,49,3,1,0,0,0,231,3,1])
const head='date,start,end,item,target,tag\n'
const line=(start,name,date='2027-01-06')=>[date,start,'17:00',name,'',''].join(',')+'\n'
assert.throws(()=>dayIndex('2027-02-29'))
assert.equal(dayIndex('2027-12-31'),364)
assert.throws(()=>parseCalendar(head+line('17:00','直接交易')))
assert.throws(()=>parseCalendar(head+line('16:00','代购交易')))
const rows=parseCalendar(head+line('16:00','直接交易')+line('09:00','用电年度合同电量转让交易')+line('11:00','用电月度合同电量转让交易')+line('14:30','绿电交易')+line('16:00','直接交易')+line('13:00','投放交易'))
assert.deepEqual(rows.map(r=>r[3]),[0,1,2,3])
const data=Buffer.from(calendar(rows,1800000000000))
assert.equal(data.length,36)
assert.equal(data.readUint16LE(8),5)
assert.equal(data.readUint16LE(10),540)
assert.equal(data.readUint16LE(12),1020)
const {createDecipheriv}=require('node:crypto')
function unpack(buf,key){
 const dec=createDecipheriv('aes-256-gcm',key,buf.subarray(0,12))
 dec.setAuthTag(buf.subarray(-16))
 return Buffer.concat([dec.update(buf.subarray(12,-16)),dec.final()])
}
async function verify(){
 const key=Buffer.alloc(32,0xab)
 const testKey=await importKey(key.toString('hex')),q=challenge()
 const reply=Buffer.concat([q,Buffer.of(1)])
 reply[3]=5
 const wire=await encrypt(testKey,reply)
 assert.equal(await verifyReply(testKey,q,wire),1)
 await assert.rejects(verifyReply(testKey,challenge(),wire))
 await assert.rejects(verifyReply(testKey,q,wire.slice(0,-4)))
 const encoded=Buffer.from(await encrypt(await importKey(key.toString('hex')),data),'base64')
 assert.deepEqual(unpack(encoded,key),data)
 encoded[19]^=1
 assert.throws(()=>unpack(encoded,key))
 console.log('Screen protocol passed')
 if(!process.argv.includes('--loopback'))return
 const sock=require('node:dgram').createSocket('udp4')
 const packets=[]
 let probes=0
 sock.on('message',async (b,peer)=>{
  const frame=unpack(b,key)
  if(frame[3]!==4){packets.push(frame);return}
  probes++
  assert.equal(frame.length,24)
  frame[3]=5
  const response=await encrypt(testKey,Buffer.concat([frame,Buffer.of(0)]))
  sock.send(Buffer.from(response,'base64'),peer.port,peer.address)
 })
 await new Promise(resolve=>sock.bind(42832,'127.0.0.1',resolve))
 try{
  const exe=require('node:path').resolve(__dirname,'../dist/Dianheng-V1.1-win-x64.exe')
  const proc=require('node:child_process').spawn(exe,['--write-test',crypto.randomUUID()],{windowsHide:true})
  const [exit]=await require('node:events').once(proc,'exit')
  assert.equal(exit,0)
  assert.equal(probes,2)
  assert.equal(packets.length,10)
  const modes=packets.filter(b=>b[3]===3)
  assert.deepEqual(modes.map(b=>b[10]),[1,0])
  const stamp=b=>b.readUInt32LE(4)*1000+b.readUInt16LE(8)
  assert.ok(stamp(modes[1])>stamp(modes[0]))
  const byDay=packets.filter(b=>b[3]===1).sort((a,b)=>a[11]-b[11])
  assert.equal(byDay.length,7)
  byDay.forEach((b,i)=>{
   assert.equal(b.length,156)
   assert.equal(b.toString('ascii',0,3),'DH1')
   assert.equal(b.readUInt16LE(8),i)
   assert.equal(b[10],1)
   assert.deepEqual(Array.from({length:6},(_,j)=>b.readFloatLE(12+4*j)),[240,144,48,60,12,48])
   assert.ok(Math.abs(b.readFloatLE(36)-93.13)<.001)
   assert.ok(Math.abs(b.readFloatLE(40)-103.13)<.001)
   assert.equal(b.readFloatLE(60),-2)
   assert.equal(b.readFloatLE(152),6)
  })
  assert.deepEqual([...packets.find(b=>b[3]===2).subarray(8)],[5,0,192,3,252,3,3])
  console.log('EXE loopback passed: 7 days + calendar + day/night')
 }finally{sock.close()}
}
verify().catch(e=>{console.error(e);process.exitCode=1})
