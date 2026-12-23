'use strict'
const desk=$('desk'),pad=$('pad'),map=$('phoneMap')
let layout=localStorage.ataLayout==='F'?'F':'Q',shift=false,caps=false,ctrl=false
let sending=false,packet=[],enabled=false,stopRepeat,repeat,drag=false
function send(kind,key='',x=0,y=0,mods=0){
 if(!enabled||desk.hidden)return
 const last=packet.at(-1)
 if(kind==='move'&&last?.Kind===kind){last.X+=x;last.Y+=y}
 else packet.push({Kind:kind,Key:key,X:x,Y:y,Mods:mods})
 if(packet.length>90){packet=[];leave();return}
 flush()
}
async function flush(){
 if(sending||!packet.length)return
 sending=true
 try{
 while(packet.length&&enabled){
 const batch=packet.splice(0,32)
 for(const e of batch){e.X=Math.max(-1200,Math.min(1200,Math.round(e.X)));e.Y=Math.max(-1200,Math.min(1200,Math.round(e.Y)))}
 await api('input',{},JSON.stringify(batch))
 }
 }catch(e){packet=[];leave();toast(e.message)}
 finally{sending=false}
}
function cancelHold(){clearTimeout(stopRepeat);clearInterval(repeat)}
function leave(){
 cancelHold();clearTimeout(longPress);fingers.clear();leftHeld=false;clearMods();drag=false;pad.classList.remove('drag');packet=[];enabled=false;desk.hidden=true
 api('stop').then(poll).catch(()=>{})
}
const legends={
 Q:['"1234567890*-',"é!'^+%&/()=?_",'qwertyuıopğü','asdfghjklşi,','<zxcvbnmöç.'],
 F:['+1234567890/-','*!"^$%&\'()=?_','fgğıodrnhpqw','uieaütkmlyşx','<jövcçzsb.,']
}
const third={'2':'£','3':'#','4':'$','5':'½','7':'{','8':'[','9':']','0':'}','*':'\\','/':'\\','-':'|','<':'|',e:'€',t:'₺',a:'â',i:'î',u:'û',ü:'~'}
let alt=false,gr=false,extra=false
function clearMods(){ctrl=alt=shift=gr=false}
function bits(){return +ctrl+2*alt+4*shift}
function paintKeyboard(){
 cancelHold()
 const area=$('keys')
 area.replaceChildren()
 for(const l of ['Q','F'])$(l.toLowerCase()+'Key').classList.toggle('sel',l===layout)
 $('extra').textContent=extra?'ABC':'Num'
 $('extra').classList.toggle('sel',extra)
 const rows=legends[layout]
 let line
 function row(cls=''){line=document.createElement('div');line.className='keyrow '+cls;area.append(line)}
 function key(label,width,action,cls='',hint='',hold=false){
  const b=document.createElement('button');b.textContent=label;b.className=cls
  b.style.gridColumn='span '+width
  if(hint){const sub=document.createElement('small');sub.textContent=hint;b.append(sub)}
  b.onpointerdown=e=>{
   if(e.button!==0)return
   e.preventDefault();cancelHold();b.setPointerCapture(e.pointerId);action()
   if(hold&&b.isConnected)stopRepeat=setTimeout(()=>repeat=setInterval(action,75),390)
  }
  b.onpointerup=b.onpointercancel=b.onlostpointercapture=cancelHold
  line.append(b);return b
 }
 function finish(){if(ctrl||alt||gr||shift){clearMods();paintKeyboard()}}
 function special(k,w=4,label=k,style=''){
  key(label,w,()=>{send('key',k,0,0,bits());finish()},'fn '+style,'',['Back','Delete','Left','Right','Down','Up'].includes(k))
 }
 function mod(name,w,on,toggle){key(name,w,()=>{toggle();paintKeyboard()},'fn '+(on?'sel':''))}
 function chars(str,upper,span=4){
  Array.from(str).forEach((ch,i)=>{
   const capital=ch.toLocaleUpperCase('tr-TR')
   const letter=capital!==ch
   const upperKey=upper?.[i]||({',':';','.':':','<':'>'})[ch]||capital
   const extraKey=ch===(layout==='Q'?'q':'f')?'@':layout==='F'&&ch==='w'?'~':third[ch]
   const out=gr&&extraKey?extraKey:(letter?shift!==caps:shift)?upperKey:ch
   const label=gr&&extraKey?extraKey:letter?capital:out
   const hint=gr?'':letter?extraKey:shift?ch:upperKey
   key(label,span,()=>{
    const vk=ch.toUpperCase()
    if((ctrl||alt)&&/^[A-Z0-9]$/.test(vk))send('shortcut',vk,0,0,bits())
    else send('text',out)
    finish()
   },letter?'letter':'symbol',hint||'',true)
  })
 }
 row('functions');special('Esc',5)
 for(let i=1;i<=12;i++)special('F'+i,i===4||i===8||i===12?5:4)
 special('Delete',4,'Del')
 if(extra){
  row();special('Print',8,'PrtSc');special('Scroll',8,'ScrLk');special('Pause',8);chars('/*-+',null,9)
  row();special('Insert',8,'Ins');special('Home',8);special('PgUp',8);chars('789',null,9);special('Back',9,'⌫')
  row();special('Delete',8,'Del');special('End',8);special('PgDn',8);chars('456',null,9);special('Enter',9)
  row();mod('Ctrl',8,ctrl,()=>ctrl=!ctrl);special('Up',8,'↑');mod('Shift',8,shift,()=>shift=!shift);chars('123',null,9);special('Tab',9)
  row();special('Left',8,'←');special('Down',8,'↓');special('Right',8,'→');chars('0',null,18);chars(',.',null,9)
  return
 }
 row();chars(rows[0],rows[1]);special('Back',8,'⌫','backspace')
 row();special('Tab',6,'Tab ↹');chars(rows[2]);special('Enter',6,'↵','enterUpper')
 row();mod('Caps',7,caps,()=>caps=!caps);chars(rows[3]);special('Enter',5,'Enter','enterLower')
 row();mod('⇧ Shift',5,shift,()=>shift=!shift);chars(rows[4]);mod('Shift ⇧',11,shift,()=>shift=!shift)
 row();mod('Ctrl',6,ctrl,()=>ctrl=!ctrl);special('Win',5,'Win');mod('Alt',5,alt,()=>alt=!alt)
 key('Boşluk',18,()=>{send('text',' ');finish()},'fn space','',true)
 mod('Alt Gr',6,gr,()=>gr=!gr);mod('Ctrl',5,ctrl,()=>ctrl=!ctrl)
 special('Left',5,'←')
 const bottom=line;line=document.createElement('div');line.className='arrows';bottom.append(line)
 special('Up',5,'↑');special('Down',5,'↓');line=bottom;special('Right',5,'→')
}
for(const l of ['Q','F'])$(l.toLowerCase()+'Key').onclick=()=>{localStorage.ataLayout=layout=l;extra=false;clearMods();paintKeyboard()}
$('extra').onclick=()=>{extra=!extra;clearMods();paintKeyboard()}
$('back').onclick=leave
$('help').onclick=()=>modal('Klavye ve fare','Tek dokunuş sol tık, iki parmak sağ tık. İki parmakla kaydır. Sürüklemek için Sol tuşunu basılı tutup diğer parmağını gezdir veya touchpad üzerinde basılı tut. Kısayol için önce Ctrl, Alt veya Shift’e, sonra tuşa dokun. Num ile sayısal tuşlara geç.','Tamam','',async()=>{})
desk.oncontextmenu=e=>e.preventDefault()
const fingers=new Map()
let origin,started,multi,moved,longPress,wheel=0
function point(e){return matchMedia('(orientation: portrait)').matches?[e.clientY,-e.clientX]:[e.clientX,e.clientY]}
function startDrag(){if(drag)return;drag=true;pad.classList.add('drag');send('down')}
function endDrag(){if(drag)send('up');drag=false;pad.classList.remove('drag')}
pad.onpointerdown=e=>{
 if(!enabled||e.button!==0)return
 pad.setPointerCapture(e.pointerId);clearTimeout(longPress)
 const p=point(e);fingers.set(e.pointerId,p)
 if(fingers.size===1){
 origin=p;started=performance.now();multi=moved=false;wheel=0
 longPress=setTimeout(()=>{if(!multi&&!moved&&fingers.size===1)startDrag()},410)
 }else multi=true
}
pad.onpointermove=e=>{
 const last=fingers.get(e.pointerId);if(!last)return
 const p=point(e),dx=p[0]-last[0],dy=p[1]-last[1]
 fingers.set(e.pointerId,p)
 if(multi?Math.abs(dx)+Math.abs(dy)>1:Math.hypot(p[0]-origin[0],p[1]-origin[1])>4)moved=true
 if(multi){
 if(fingers.size<2)return
 wheel+=dy/2
 if(Math.abs(wheel)>=15){const steps=Math.trunc(wheel/15);send('wheel','',0,steps*120);wheel-=steps*15}
 }else if(moved||drag||leftHeld){
 const speed=Math.min(4,1.5+Math.hypot(dx,dy)*.1)
 send('move','',dx*speed,dy*speed)
 }
}
pad.onpointerup=pad.onpointercancel=e=>{
 if(!fingers.delete(e.pointerId))return
 clearTimeout(longPress)
 if(!fingers.size){
 if(drag)endDrag()
 else if(!leftHeld&&e.type==='pointerup'&&!moved&&performance.now()-started<410)send(multi?'right':'left')
 }
}
let leftHeld=false
$('left').onpointerdown=e=>{e.preventDefault();$('left').setPointerCapture(e.pointerId);leftHeld=true;send('down')}
$('left').onpointerup=$('left').onpointercancel=$('left').onlostpointercapture=()=>{if(leftHeld)send('up');leftHeld=false}
$('right').onclick=()=>send('right')
setInterval(()=>{if(drag||leftHeld)send('keep')},500)
setInterval(()=>{if(enabled&&!desk.hidden)send('keep')},6000)
document.addEventListener('visibilitychange',()=>{if(document.hidden&&!desk.hidden)leave()})
let mirroring=false,lastView='',rev=0,shown=null,inputSince=0
const start=$('remoteStart'),share=$('share')
start.textContent=pc?'Telefon dokunmatiği':'Klavye ve fare'
share.textContent=pc?'Klavye ve fare açık':'PC’den dokunmaya izin ver'
start.onclick=async()=>{
 if(!state.Connected)return toast('Önce telefonu eşleştir')
 if(pc){
 if(!state.Sharing)return toast('Telefonda Kumanda → PC’den dokunmaya izin ver')
 $('mirror').hidden=!$('mirror').hidden
 if(!$('mirror').hidden){map.replaceChildren();shown=null;map.style.height='250px';map.style.width='150px';$('mirror').scrollIntoView({block:'nearest'})}
 return
 }
 if(state.Blocked)return toast('PC’de klavye ve fare kapalı')
 start.disabled=true
 try{
 await api('begin');inputSince=performance.now()
 extra=false;clearMods();paintKeyboard();desk.hidden=false;enabled=true
 $('live').textContent='● Bağlı'
 }catch(e){toast(e.message)}finally{start.disabled=false}

}
$('closeMirror').onclick=()=>$('mirror').hidden=true
share.onclick=()=>{
 if(pc){api(state.Blocked?'unblock':'block').then(poll).catch(e=>toast(e.message));return}
 if(!state.Connected)return toast('Önce telefonu eşleştir')
 if(state.Sharing){api('unshare').then(poll).catch(e=>toast(e.message));return}
 modal('PC’den dokunma','10 dakika boyunca sadece ATA Remote içindeki sekmeler, medya tuşları, ses ve kaydırma PC’den yönetilebilir. Diğer uygulamalara erişilmez.','İzin ver','Vazgeç',async yes=>{if(yes){await api('share');await poll()}})
}
$('revoke').onclick=()=>api('block').then(poll).catch(e=>toast(e.message))
window.updateControls=s=>{
 if(pc){
 $('access').hidden=!s.Allowed
 $('accessLabel').textContent='Telefon klavye ve fareyi kontrol ediyor'
 share.textContent=s.Blocked?'Klavye ve fareyi aç':'Klavye ve fareyi kapat'
 start.textContent=s.Sharing?'Telefon dokunmatiği • Hazır':'Telefon dokunmatiği'
 if(!s.Sharing)$('mirror').hidden=true
 }else{
 if(enabled&&(s.Blocked||!s.Connected||!s.Allowed&&performance.now()-inputSince>1400)){
  cancelHold();clearTimeout(longPress);leftHeld=drag=enabled=false;pad.classList.remove('drag');fingers.clear();packet=[];desk.hidden=true;toast('Klavye ve fare kapandı')
 }
 share.textContent=s.Sharing?'Dokunma iznini kapat':'PC’den dokunmaya izin ver'
 }
 mirroring=!!s.Sharing
}
function describe(){
 const W=innerWidth,H=innerHeight,items=[],targets=[]
 if(!gallery.open&&!dialog.open&&desk.hidden&&!document.hidden){
 for(const el of document.querySelectorAll('nav button,#media button,#mute,#level')){
 const rect=el.getBoundingClientRect()
 if(!rect.width||!rect.height||el.disabled||rect.bottom<=0||rect.top>=H)continue
 const x=rect.left+rect.width/2,y=rect.top+rect.height/2
 if(!el.contains(document.elementFromPoint(x,y)))continue
 const label=el===slider?'Ses %'+slider.value:el.title||el.textContent
 items.push(el)
 targets.push({Label:label.slice(0,32),X:Math.round(rect.left),Y:Math.round(rect.top),W:Math.round(rect.width),H:Math.round(rect.height)})
 }
 }
 const body={W,H,Targets:targets}
 const sign=JSON.stringify(body)
 if(sign!==lastView){rev++;lastView=sign}
 body.Rev=rev
 return {body,items}
}
async function transmit(){
 const v=describe()
 const actions=await api('view',{},JSON.stringify(v.body))
 for(const a of actions||[]){
 if(a.Rev!==describe().body.Rev||gallery.open||dialog.open||!desk.hidden||document.hidden)continue
 if(a.Scroll){window.scrollBy(0,a.Scroll);continue}
 const el=v.items[a.Index]
 if(el===slider){slider.value=String(Math.max(0,Math.min(100,a.Level)));slider.oninput();slider.onchange()}
 else if(el)el.click()
 }
}
async function drawMap(){
 const v=await api('screen')
 if(!v.W||!v.H)return
 const scale=Math.min(innerHeight*.63/v.H,innerWidth*.32/v.W,1)
 map.style.width=v.W*scale+'px';map.style.height=v.H*scale+'px'
 if(shown?.Rev===v.Rev)return
 shown=v;map.replaceChildren()
 if(!v.Targets?.length){map.textContent='Telefon ekranını açık tut';return}
 for(const t of v.Targets){
 const item=document.createElement('span');item.textContent=t.Label
 Object.assign(item.style,{left:100*t.X/v.W+'%',top:100*t.Y/v.H+'%',width:100*t.W/v.W+'%',height:100*t.H/v.H+'%'})
 map.append(item)
 }
}
let pointer
function tap(index,scroll,level=0){
 if(!shown)return
 api('touch',{},JSON.stringify({Index:index,Rev:shown.Rev,Scroll:Math.round(scroll),Level:Math.round(level)})).catch(()=>toast('Telefon ekranını kontrol et'))
}
map.onpointerdown=e=>{map.setPointerCapture(e.pointerId);pointer=e.clientY}
map.onpointerup=e=>{
 if(!shown||pointer==null)return
 const r=map.getBoundingClientRect(),dy=(pointer-e.clientY)*shown.H/r.height
 pointer=null
 if(Math.abs(dy)>12)return tap(-1,dy)
 const x=(e.clientX-r.left)*shown.W/r.width,y=(e.clientY-r.top)*shown.H/r.height
 const idx=shown.Targets?.findIndex(t=>x>=t.X&&x<=t.X+t.W&&y>=t.Y&&y<=t.Y+t.H)
 if(idx>=0){const t=shown.Targets[idx];tap(idx,0,100*(x-t.X)/t.W)}
}
map.onwheel=e=>{e.preventDefault();tap(-1,Math.sign(e.deltaY)*110)}
async function mirrorLoop(){
 try{if(mirroring&&!document.hidden){
 if(!pc)await transmit()
 else if(tab===2&&!$('mirror').hidden)await drawMap()
 }}catch{}
 setTimeout(mirrorLoop,mirroring?160:500)
}
mirrorLoop()
