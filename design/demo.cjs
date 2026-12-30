// Build a self-contained demo in a fresh temporary directory, without reading data/.
const fs = require('node:fs')
const path = require('node:path')
const os = require('node:os')
const read = name => fs.readFileSync(path.join(__dirname, name), 'utf8')
const fixture = read('fixture.js')
let html=read('index.html')
for (const [name,code] of [...["vendor/exceljs.min.js","import-annual.js","annual-excel.js","import-ui.js"].map(n=>[n,read(n)]),['backup.js',read('backup.js')],['ledger.js',read('ledger.js')],['../data/reference.js',fixture]]) {
  const tag='<script src="'+name+'"></script>'
  if(!html.includes(tag)) throw Error('Missing script tag: '+name)
  html=html.replace(tag,()=>'<script>'+code+'\n</script>')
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
