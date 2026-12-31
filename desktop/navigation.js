// Hold-to-reorder for both the sidebar and the compact top navigation.
;(()=>{
 const nav=document.querySelector('nav'),rail=nav.parentElement
 const key='dianheng:ui:navigation:v1',defaults=menu.slice()
 const duration=1500
 nav.style.setProperty('--hold-time',duration+'ms')
 nav.title='长按 1.5 秒拖动排序 · Esc 取消 · Alt + 方向键移动'
 const status=document.createElement('div')
 status.className='nav-feedback'
 status.setAttribute('role','status')
 document.body.append(status)
 let timer,gesture,blockClick=false
 function notify(text){
  clearTimeout(timer)
  status.textContent=text
  if(text)timer=setTimeout(()=>status.textContent='',1800)
 }
 function install(ids){
  const entries=new Map(defaults.map(entry=>[entry[0],entry]))
  const order=[...new Set([...ids,...entries.keys()])].filter(id=>entries.has(id))
  menu.splice(0,menu.length,...order.map(id=>entries.get(id)))
  renderMenu()
 }
 try{
  const saved=JSON.parse(localStorage.getItem(key))
  if(Array.isArray(saved))install(saved)
 }catch{notify('导航顺序读取失败，使用默认顺序')}
 function save(ids,id){
  if(ids.every((v,i)=>menu[i][0]===v))return
  install(ids)
  nav.querySelector('[data-view="'+id+'"]').focus({preventScroll:true})
  try{
   localStorage.setItem(key,JSON.stringify(ids))
   notify('导航顺序已保存')
  }catch{notify('未能保存顺序，仅本次生效')}
 }
 nav.addEventListener('keydown',e=>{
  if(!e.altKey||gesture||!e.target.matches('button'))return
  const step={ArrowUp:-1,ArrowLeft:-1,ArrowDown:1,ArrowRight:1}[e.key]
  if(!step)return
  e.preventDefault()
  const ids=menu.map(r=>r[0]),id=Number(e.target.dataset.view),i=ids.indexOf(id)
  if(i+step>=0&&i+step<ids.length){
   ids.splice(i,1);ids.splice(i+step,0,id);save(ids,id)
   nav.querySelector(':focus')?.scrollIntoView({block:'nearest'})
  }
 })
 function move(g){
  const {x,y,ghost,button}=g
  const horizontal=getComputedStyle(nav).display==='grid'
  const area=rail.getBoundingClientRect()
  if(!horizontal){
   if(y<area.top+26)rail.scrollTop-=7
   if(y>area.bottom-26)rail.scrollTop+=7
  }
  const rect=button.getBoundingClientRect()
  ghost.style.left=(horizontal?x-g.dx:rect.left)+'px'
  ghost.style.top=(horizontal?y-g.dy:Math.max(0,Math.min(innerHeight-rect.height,y-g.dy)))+'px'
  let nearest=0,min=Infinity
  g.items.forEach((b,i)=>{
   const r=b.getBoundingClientRect()
   const distance=Math.hypot(horizontal?x-r.left-r.width/2:0,y-r.top-r.height/2)
   if(distance<min){min=distance;nearest=i}
  })
  const index=g.items.indexOf(button)
  if(nearest!==index){
   g.items.splice(index,1)
   g.items.splice(nearest,0,button)
   g.items.forEach((b,i)=>b.style.order=i)
  }
 }
 function begin(g){
  if(g!==gesture)return
  if(!g.button.isConnected){finish(false);return}
  const b=g.button,r=b.getBoundingClientRect()
  g.items=[...nav.children]
  const ghost=g.ghost=b.cloneNode(true)
  ghost.removeAttribute('onclick')
  ghost.setAttribute('aria-hidden','true')
  ghost.tabIndex=-1
  ghost.className='nav-ghost'
  Object.assign(ghost.style,{width:r.width+'px',height:r.height+'px'})
  rail.append(ghost)
  b.classList.remove('nav-hold')
  b.classList.add('nav-slot')
  nav.classList.add('nav-drag')
  blockClick=true
  notify('拖动排序，松开保存 · Esc 取消')
  function frame(){
   if(gesture!==g)return
   if(!b.isConnected){finish(false);return}
   move(g)
   requestAnimationFrame(frame)
  }
  frame()
 }
 function finish(commit){
  const g=gesture
  if(!g)return
  gesture=null
  clearTimeout(g.timer)
  g.button.classList.remove('nav-hold','nav-slot')
  if(g.ghost){
   if(commit)move(g)
   g.ghost.remove()
   nav.classList.remove('nav-drag')
   g.items.forEach(b=>b.style.removeProperty('order'))
   notify(commit?'':'已取消排序')
   if(commit)save(g.items.map(b=>Number(b.dataset.view)),Number(g.button.dataset.view))
  }
 }
 nav.addEventListener('pointerdown',e=>{
  const button=e.target.closest('button')
  if(!button||!e.isPrimary||e.button!==0||gesture)return
  blockClick=false
  const r=button.getBoundingClientRect()
  const g=gesture={button,id:e.pointerId,x:e.clientX,y:e.clientY,startX:e.clientX,startY:e.clientY,dx:e.clientX-r.left,dy:e.clientY-r.top}
  button.setPointerCapture(e.pointerId)
  button.classList.add('nav-hold')
  g.timer=setTimeout(()=>begin(g),duration)
 })
 nav.addEventListener('pointermove',e=>{
  const g=gesture
  if(!g||g.id!==e.pointerId)return
  g.x=e.clientX;g.y=e.clientY
  if(!g.ghost&&Math.hypot(g.x-g.startX,g.y-g.startY)>9){
   blockClick=true;finish(false)
  }
 })
 nav.addEventListener('pointerup',e=>{
  if(gesture?.id!==e.pointerId)return
  gesture.x=e.clientX;gesture.y=e.clientY
  finish(true)
 })
 for(const event of ['pointercancel','lostpointercapture'])nav.addEventListener(event,e=>{
  if(gesture?.id===e.pointerId)finish(false)
 })
 nav.addEventListener('click',e=>{
  if(blockClick&&e.detail){e.preventDefault();e.stopImmediatePropagation()}
  blockClick=false
 },true)
 nav.addEventListener('contextmenu',e=>e.preventDefault())
 for(const event of ['blur','resize'])window.addEventListener(event,()=>finish(false))
 window.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&gesture){blockClick=true;finish(false)}
 })
})()
