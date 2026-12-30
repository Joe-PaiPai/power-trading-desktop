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
