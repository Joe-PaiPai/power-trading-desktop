const fs=require('node:fs')
const read=n=>fs.readFileSync(n,'utf8')
const out='dist/Dianheng/ui/'
fs.mkdirSync(out,{recursive:true})
let html=read('design/index.html')
  .replace(/<a [^>]*href="\.\.\/data\/[^"]+"[^>]*>[^<]*<\/a>/g,'')
  .replace(/<script src="(?:vendor\/exceljs\.min|annual-excel|import-ui)\.js"><\/script>/g,'')
  .replace('<script src="../data/reference.js"></script>','<script src="bridge.js"></script><script src="monthly.js"></script><script src="load.js"></script><script src="update.js"></script>')
  .replace('离线设计原型　v0.9','桌面版　V1.0')
  .replace('全年参考数据 · 单户代理','SQLite · 本机保存')
  .replace('当前浏览器本地','本机数据库')
  .replace('规则试算及比例拆解仅展示原始参考数据，不含本地入账。','')
  .replace('导入核对','录入核对')
  .replaceAll('浏览器存储权限','本机数据目录和剩余空间')
  .replace('<aside>', '<link rel="stylesheet" href="theme.css"><aside>')
  .replace('</html>', '<script src="interactions.js"></script></html>')
  .replace('<title>',`<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'"><title>`)
if(html.includes('../data/')||html.includes('exceljs'))throw Error('Unexpected dependency')
fs.writeFileSync(out+'index.html',html)
for(const file of ['ledger.js','import-annual.js','backup.js']){
  fs.writeFileSync(out+file,read('design/'+file)
    .replace('浏览器仅保留最近一次恢复前的副本，清除站点数据时会一并删除。','本机数据库仅保留最近一次恢复前的副本。')
    .replace('浏览器下载记录','下载目录'))
}
for(const file of ['exceljs.min.js','ExcelJS-LICENSE.txt'])fs.copyFileSync('design/vendor/'+file,out+file)
for(const file of ['theme.css','interactions.js','monthly.js','load.js','update.js'])fs.copyFileSync('desktop/'+file,out+file)
// Optional private build asset. Bundle numeric values only, never the workbook.
const privateFile='data/mechanism-2027.json'
const curve=fs.existsSync(privateFile)?JSON.parse(read(privateFile)):null
if(curve!==null&&(!Array.isArray(curve)||curve.length!==365||curve.some(row=>
 !Array.isArray(row)||row.length!==24||row.some(v=>!Number.isFinite(v)||v<0))))throw Error('机制电量须为 365 × 24 个有效非负数值')
console.log(curve?'Private build: 8760 mechanism values embedded':'No private mechanism curve')
const script=read('desktop/bridge.js').replace('/* synthetic */',read('design/fixture.js'))
fs.writeFileSync(out+'bridge.js',script+'\nglobalThis.fixedMechanism=window.testMode?Array.from({length:365},()=>Array(24).fill(2)):'+JSON.stringify(curve)+';\n')
