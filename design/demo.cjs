// Build a self-contained demo in a fresh temporary directory, without reading data/.
const fs = require('node:fs')
const path = require('node:path')
const os = require('node:os')
const read = name => fs.readFileSync(path.join(__dirname, name), 'utf8')
const fixture = `
const days=[], months=[], rows=[]
for (let m=0; m<12; m++) {
  const count=new Date(2027,m+1,0).getDate(), first=days.length, hours=24*count
  for(let j=0;j<count;j++){
    const load=Array.from({length:24},(_,h)=>[6,10,10,14][Math.floor(h/6)])
    const flat=v=>Array(24).fill(v)
    days.push([flat(6),load,flat(2),load.map(v=>v-8),flat(1),load.slice()])
  }
  months.push([m+1,10*hours,10*hours,5*hours,hours,0,6*hours,2*hours,hours,2*hours,first,count])
  rows.push([10*hours,10*hours,5*hours,0.2,hours,0,0,0])
}
`
let html=read('index.html')
for (const [name,code] of [['backup.js',read('backup.js')],['ledger.js',read('ledger.js')],['../data/reference.js',fixture]]) {
  const tag='<script src="'+name+'"></script>'
  if(!html.includes(tag)) throw Error('Missing script tag: '+name)
  html=html.replace(tag,()=>'<script>'+code+'</script>')
}
html=html.replaceAll('dianheng:gx:', 'dianheng:demo:')
  .replaceAll('第三方参考数据','合成演示数据')
  .replaceAll('参考表 + ','合成演示数据 + ')
  .replace('全年参考数据','合成演示数据')
  .replace(/<a [^>]*href="\.\.\/data\/[^"]+"[^>]*>[^<]*<\/a>/g,'')
  .replace('规则试算及比例拆解仅展示原始参考数据，不含本地入账。','演示数据仅供开发验证。')
if(html.includes('../data/')) throw Error('Unexpected dependency on private files')
const output=path.join(fs.mkdtempSync(path.join(os.tmpdir(),'dianheng-demo-')),'index.html')
fs.writeFileSync(output,html)
console.log(output)
