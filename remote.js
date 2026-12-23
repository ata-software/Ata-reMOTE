'use strict'
const hub=$('hub'),surface=$('surface'),content=$('content'),cinema=$('cinema')
let mode='',streamCam,session=0,displaying=0,picURL='',camBusy=false,teleBusy=false,connecting=false,qrPending=false
function el(tag,text='',cls=''){const n=document.createElement(tag);n.textContent=text;n.className=cls;return n}
function action(label,fn,cls=''){const n=el('button',label,cls);n.onclick=()=>Promise.resolve().then(fn).catch(e=>toast(e.message));return n}
async function remote(op,params={},body=null,raw=false){
 const a=new AbortController(),t=setTimeout(()=>a.abort(),op==='frame'?5500:12000)
 try{
 const r=await fetch(backend+'/remote/'+op+'?'+new URLSearchParams(params),{method:'POST',headers:{'X-Link':key},body,signal:a.signal,cache:'no-store'})
 if(!r.ok)throw Object.assign(Error(await r.text()),{status:r.status})
 if(op==='frame')return await r.blob()
 return raw?r:r.json()
 }finally{clearTimeout(t)}
}
$('pcPanel').hidden=!pc;$('pairPhone').hidden=pc;$('boards').hidden=!pc
$('connection').textContent=pc?'PC hazır':'Bağlı değil'
async function installApp(){
 if(pc)return
 try{
 if(!isSecureContext||!navigator.serviceWorker)throw Error()
 await navigator.serviceWorker.register('./sw.js',{scope:'./'})
 await navigator.serviceWorker.ready
 $('offline').textContent='✓ Arayüz telefona kaydedildi. PC bağlantısı ayrıca kurulur.'
 navigator.storage?.persist?.().catch(()=>{})
 }catch{$('offline').textContent='Çevrimdışı kurulum tamamlanmadı. HTTPS bağlantısını kontrol et.'}
}
installApp()
function stopCamera(){
 if(streamCam){streamCam.getTracks().forEach(t=>t.stop());streamCam=null}
}
function closeSurface(){
 if(mode==='camera')remote('camstop').catch(()=>{})
 session++;stopCamera();surface.hidden=true;mode='';content.replaceChildren()
}
$('leaveSurface').onclick=closeSurface
function openSurface(name,title){
 closeSurface();mode=name;surface.hidden=false;content.scrollTop=0;$('surfaceTitle').textContent=title;$('feedback').textContent=''
 return session
}
async function camera(facing){
 const st=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:facing},width:{ideal:1280}},audio:false})
 return st
}
async function connectCode(value){
 if(connecting)return
 const parts=value.trim().split('|')
 if(parts.length!==3||parts[0]!=='ATAR1'||!/^https:\/\/(?:192\.168\.|10\.|172\.(?:1[6-9]|2[0-9]|3[01])\.|127\.0\.0\.1:)[\d.:]+$/.test(parts[1])||!/^[a-f0-9]{48}$/.test(parts[2]))throw Error('PC’deki eşleşme kodunu okut')
 const u=new URL(parts[1]);if(u.port!=='19723')throw Error('Kod geçersiz')
 connecting=true;closeSurface()
 $('pairText').textContent='PC’ye bağlanılıyor…'
 try{
 while(busy)await delay(80)
 backend=u.origin;key=parts[2]
 key=await api('pair')
 qrPending=true
 localStorage.setItem(storageKey,key);localStorage.setItem(storageKey+'.base',backend)
 $('pairText').textContent='PC’deki isteği onayla.'
 }catch(e){
 key='';$('name').textContent='PC bağlı değil';$('status').textContent='Eşleşme adımlarını aç';$('pairText').textContent=e.status===403?'Kod geçersiz veya PC zaten eşleşmiş. Eşleşmeyi kaldırıp tekrar okut.':'PC’ye ulaşılamadı. İlk kurulumdaki sertifikayı yükleyip tam güven verdiysen aynı ağda olduğunu, yerel ağ iznini ve Windows güvenlik duvarını kontrol et.'
 }finally{connecting=false}
}
async function useCamera(scan,facing='environment'){
 const id=openSurface(scan?'scanner':'camera',scan?'Eşleşme kodunu okut':'Kablosuz kamera')
 const vid=el('video');vid.autoplay=true;vid.muted=true;vid.playsInline=true;content.append(vid)
 if(!scan)content.append(action('Kamerayı değiştir',()=>useCamera(false,facing==='environment'?'user':'environment')))
 const note=el('p',scan?'PC’deki ATA Remote eşleşme kodunu çerçeveye al.':'Görüntü yalnızca eşleşen PC’ye gider.');content.append(note)
 try{
 const st=await camera(facing);if(id!==session){st.getTracks().forEach(t=>t.stop());return}
 streamCam=st;vid.srcObject=st;await vid.play()
 }catch{note.textContent='Kamerayı kullanmak için kamera iznini aç. HTTPS bağlantısı gerekli.';return}
 const cv=el('canvas'),ctx=cv.getContext('2d',{willReadFrequently:scan})
 while(id===session){
 const w=Math.min(960,vid.videoWidth)
 if(!w){await delay(100);continue}
 cv.width=w;cv.height=Math.round(w*vid.videoHeight/vid.videoWidth)
 ctx.drawImage(vid,0,0,w,cv.height)
 try{
 if(scan){
 const hit=jsQR(ctx.getImageData(0,0,w,cv.height).data,w,cv.height,{inversionAttempts:'dontInvert'})
 if(hit){await connectCode(hit.data);return}
 }else{
 const b=await new Promise(resolve=>cv.toBlob(resolve,'image/jpeg',.72))
 if(id===session&&b)await remote('camera',{},b)
 }
 }catch(e){note.textContent=e.message}
 await delay(scan?135:85)
 }
}
bind('scanNow',()=>useCamera(true))
bind('retryPair',()=>poll())
bind('remember',()=>modal('Bu telefona güvenilsin mi?','Bu tarayıcı 30 gün boyunca QR okutulmadan bağlanabilir. Yalnızca kendi telefonun için kullan.','Güven','İptal',async ok=>{if(ok){await api('remember');toast('Telefon kaydedildi')}}))
bind('forget',()=>modal('Telefonu kaldır','Eşleşme ve otomatik bağlantı silinecek.','Kaldır','İptal',async ok=>{if(ok){await api('forget');poll()}}))
function hideSetup(){
 $('install').hidden=true;$('setup').textContent='İlk kurulum';$('code').hidden=false;$('scan').hidden=false
}
bind('setup',async()=>{
 if(!$('install').hidden){await api('enroll',{close:1});hideSetup();return}
 await api('enroll')
 $('install').hidden=false;$('setup').textContent='Kurulumu kapat';$('code').hidden=true;$('scan').hidden=true
 const base=$('ips').value
 const dest='http://'+new URL(base).hostname+':19724'+state.Setup
 $('certQr').hidden=!state.Setup
 if(state.Setup)qr.toCanvas($('certQr'),dest,{width:600,margin:4})
 $('finger').textContent='SHA-256 · '+state.Cert.match(/.{4}/g).join(' ')+' · '+state.CertEnd
})
bind('certFolder',()=>api('certfolder'))
bind('kill',()=>api('block'))
let pollMisses=0
window.onRemote=s=>{
 pollMisses=0
 const ok=s.Connected&&s.Online
 $('connection').textContent=ok?s.Blocked?'Kontrol kapalı':'● Bağlı':pc?'PC hazır':'Bağlanıyor'
 $('connection').classList.toggle('ok',ok)
 if(pc){
 if(s.Connected&&!$('install').hidden)hideSetup()
 $('pcTitle').textContent=s.Connected?s.Device:'Telefonunu eşleştir'
 $('pcText').textContent=!$('install').hidden?'Bu adım için iPhone’un Kamera uygulamasını kullan.':s.Connected?(s.Remembered?'Güvenilir cihaz · 30 gün':'Bu oturum için eşleşti'):'İlk kullanımdan önce sertifika kurulumunu tamamla. Ardından telefondaki ATA Remote ile bu kodu okut.'
 $('remember').hidden=!s.Connected||s.Remembered;$('forget').hidden=!s.Connected&&!s.Remembered
 $('badge').hidden=!s.Live||s.Blocked
 $('code').style.visibility=s.Connected?'hidden':'visible'
 $('pcQr').classList.toggle('paired',s.Connected)
 }else{
 $('pairPhone').hidden=s.Connected;$('boards').hidden=!s.Connected
 if(s.Connected){qrPending=false;$('retryPair').hidden=true}
 if(s.Blocked){if(!cinema.hidden)closeView();if(mode)closeSurface()}
 }
}
window.lostRemote=e=>{
 if(!pc&&!connecting){
 if(!cinema.hidden&&state.Connected&&e.status!==403&&++pollMisses<3)return
 if(state.Connected){closeView();closeSurface();window.updateControls({});checkGallery({});$('current').replaceChildren();$('history').replaceChildren();lastList='';$('shared').textContent='';show(1)}
 state={};$('dot').className='';$('name').textContent='PC bağlı değil';$('status').textContent='Eşleşme adımlarını aç';$('connection').textContent='Bağlı değil';$('pairPhone').hidden=false;$('boards').hidden=true
 $('pairText').textContent=e.status===403?'Eşleşme sona erdi. QR kodunu okut.':'PC’ye ulaşılamıyor. EXE açıkken aynı yerel ağa bağlan.'
 if(e.status===403){localStorage.removeItem(storageKey);key=''}
 $('retryPair').hidden=!key
 }
}
const tileData=[
 ['monitor-play','Canlı ekran','Monitör seç',()=>watch(false)],
 ['keyboard','Klavye ve fare','Türkçe Q / F',()=>$('remoteStart').click()],
 ['gamepad-2','Oyun kolu','Ekranla oyna',()=>watch(true)],
 ['camera','Kamera','Telefondan yayın',()=>useCamera(false)],
 ['folder-open','Dosya gezgini','Paylaşılan klasör',()=>browse('')],
 ['app-window','Uygulamalar','PC’de çalıştır',appList],
 ['headphones','Medya','Müzik ve ses',()=>show(2)],
 ['power','Güç','Kilitle ve kapat',powerPanel]
]
for(const [icon,label,detail,fn] of tileData){
 if(pc&&['keyboard','gamepad-2','app-window','power'].includes(icon))continue
 const t=action(label,async()=>{
 if(!pc&&(!state.Connected||state.Blocked))return toast('PC kontrolü kapalı')
 if(pc&&icon==='camera')return toast('Telefonda Kamera’yı aç. Yayın burada görünecek.')
 if(pc&&icon==='folder-open')return folders()
 await fn()
 },'glass tile')
 t.replaceChildren();t.insertAdjacentHTML('afterbegin',icons[icon]);t.append(el('b',label),el('small',pc&&icon==='camera'?'Yayın bekleniyor':detail));$('tiles').append(t)
}
function folders(){
 openSurface('folder','Klasör paylaşımı')
 const path=el('input');path.value=state.Root||state.Folder;path.placeholder='Klasörün tam yolu'
 content.append(el('p','Telefon yalnızca seçtiğin klasör ve alt klasörlerini okuyabilir. Paylaşım bu oturumla sınırlıdır.'),path,action('Klasörü paylaş',async()=>{await remote('folder',{path:path.value});closeSurface();toast('Klasör açıldı')},'primary'),action('Paylaşımı kapat',async()=>{await remote('folder',{path:''});closeSurface()}))
}
async function browse(path){
 const entries=await remote('list',{path})
 openSurface('files','Dosya gezgini')
 content.append(el('p',path||'Paylaşılan klasör'))
 if(path)content.append(action('↑ Üst klasör',()=>browse(path.split('/').slice(0,-1).join('/'))))
 entries.sort((a,b)=>Number(b.dir)-Number(a.dir)||a.name.localeCompare(b.name,'tr'))
 for(const e of entries){
 const child=path?path+'/'+e.name:e.name
 const item=action((e.dir?'▸  ':'↓  ')+e.name,async()=>{
 if(e.dir)return browse(child)
 $('feedback').textContent='Alınıyor…'
 try{
 const b=await (await remote('read',{path:child},null,true)).blob()
 const url=URL.createObjectURL(b);const a=el('a','İndir');a.download=e.name;a.href=url;item.after(a);a.click();setTimeout(()=>{URL.revokeObjectURL(url);a.remove()},60000)
 }finally{$('feedback').textContent=''}
 })
 content.append(item)
 }
}
async function appList(){
 const entries=await remote('apps')
 openSurface('apps','Uygulamalar')
 if(!entries?.length){content.append(el('p','Başlat menüsü kısayolu bulunamadı veya liste henüz hazırlanıyor.'));return}
 const grid=el('div','','appGrid')
 entries.forEach((a,id)=>{
 const b=action(a.Name,async()=>{await remote('launch',{id});toast('Başlatıldı')})
 if(a.Icon){const img=el('img');img.src='data:image/png;base64,'+a.Icon;b.prepend(img)}
 grid.append(b)
 });content.append(grid)
}
function powerPanel(){
 openSurface('power','Güç seçenekleri')
 for(const [id,name] of [['lock','Kilitle'],['restart','Yeniden başlat'],['off','Bilgisayarı kapat']]){
 content.append(action(name,()=>modal(name, id==='lock'?'Windows oturumu kilitlenecek.':'Açık belgelerini kaydet. Bu işlem hemen başlar.',name,'İptal',async ok=>{if(ok){await remote('power',{action:id,confirm:'yes'});closeSurface()}})))
 }
}
async function updateInfo(){
 if(teleBusy||document.hidden||!onlineRemote||![1,2].includes(tab)||!cinema.hidden)return
 teleBusy=true
 try{
 const s=await remote('info')
 $('stats').replaceChildren()
 for(const [k,v,unit] of [['CPU',s.CPU,'%'],['RAM',s.RAM,'%'],['GPU',s.GPU,'%'],['Sıcaklık',s.Temp,'°C']]){
 const cell=el('div');cell.append(el('small',k),el('b',v>=0?Math.round(v)+unit:'—'));$('stats').append(cell)
 }
 $('songTitle').textContent=s.Title||'Medya oynatılmıyor';$('artist').textContent=s.Artist||''
 $('artwork').hidden=!s.Cover;if(s.Cover)$('artwork').src='data:image/jpeg;base64,'+s.Cover
 $('timeline').max=s.Duration||1;$('timeline').value=Math.max(0,s.Position||0)
 }catch{}finally{teleBusy=false}
}
setInterval(updateInfo,3000)
function frameError(label){return Object.assign(new Error(label),{frameLabel:label})}
function loadJpeg(blob,compat){
 return new Promise((resolve,reject)=>{
 const img=new Image()
 let src='',done=false
 const finish=ok=>{
 if(done)return
 done=true;clearTimeout(timer)
 img.onload=img.onerror=null
 if(src)URL.revokeObjectURL(src)
 if(ok&&img.naturalWidth)resolve(img)
 else reject(frameError('JPG açılamadı'))
 }
 const timer=setTimeout(()=>finish(false),3000)
 img.onload=()=>finish(true);img.onerror=()=>finish(false)
 if(compat){
 const reader=new FileReader()
 reader.onload=()=>{if(!done)img.src=reader.result}
 reader.onerror=()=>finish(false)
 reader.readAsDataURL(blob)
 }else{src=URL.createObjectURL(blob);img.src=src}
 })
}
let backupView=null
function paintFrame(img){
 const w=img.naturalWidth,h=img.naturalHeight
 if(picture.width!==w||picture.height!==h){picture.width=w;picture.height=h}
 if(!backupView){
 try{
 const ctx=picture.getContext('2d',{alpha:false})
 if(ctx&&!ctx.isContextLost?.()){ctx.drawImage(img,0,0);return}
 }catch{}
 }
 img.style.cssText='position:absolute;max-width:100%;max-height:100%;pointer-events:none'
 if(backupView)backupView.replaceWith(img)
 else{picture.after(img);picture.style.opacity='0'}
 backupView=img
}
async function watch(game){
 if(!cinema.hidden)return
 const ms=await remote('monitors')
 if(!ms?.length)return toast('Monitör bulunamadı')
 $('display').replaceChildren();ms.forEach((m,i)=>$('display').add(new Option('Ekran '+(i+1)+' · '+m.W+'×'+m.H,i)))
 cinema.hidden=false;$('game').hidden=!game
 setMouse(!pc&&!game&&localStorage.liveMouse!=='off')
 $('signal').hidden=false;$('signal').textContent='Görüntü bekleniyor…'
 document.body.classList.add('watching')
 const run=++displaying;let start=performance.now(),n=0
 $('fps').textContent='… fps'
 // Overlap the next capture with decoding. Keep only one request in flight.
 const nextFrame=async()=>{
 const m=$('display').value,quality=$('quality').value
 try{
 const b=await remote('frame',{m,quality},null,true)
 return {m,quality,b}
 }catch(error){return {error}}
 }
 let next=null,failures=0,compat=false,serial=false
 while(run===displaying){
 if(document.hidden){next=null;await delay(300);continue}
 try{
 const {m,quality,b,error}=await (next||nextFrame())
 next=null
 if(run!==displaying)break

 if(error)throw error
 if(document.hidden||m!==$('display').value||quality!==$('quality').value)continue
 if(!b.size)throw frameError('PC boş kare gönderdi')
 if(!serial)next=nextFrame()
 let img
 try{img=await loadJpeg(b,compat)}
 catch(err){
 if(compat)throw err
 compat=true;img=await loadJpeg(b,true)
 }
 if(run!==displaying)break
 if(m!==$('display').value||quality!==$('quality').value)continue
 paintFrame(img)
 picture.dataset.monitor=m
 failures=0;$('signal').hidden=true
 n++;if(performance.now()-start>1000){$('fps').textContent=Math.round(n*1000/(performance.now()-start))+' fps';start=performance.now();n=0}
 }catch(e){
 if(run!==displaying)break
 if(e.status===403||e.status===400){closeView();toast(e.message);break}
 failures++
 if(failures>=2){
 serial=true
 const reason=e.frameLabel||(e.status===429?'PC meşgul · PC önizlemesini kapat':e.status?'PC '+e.status+' · '+e.message.trim().slice(0,90):e.name==='AbortError'?'Kare zaman aşımı':'Görüntü bağlantısı kesildi')
 if(failures===3&&e.status!==429&&$('quality').value!=='fast')$('quality').value='fast'
 $('signal').textContent=reason+' · Tekrar deneniyor';$('signal').hidden=false;$('fps').textContent='— fps';releaseDrag();resetMouse()}
 await delay(Math.min(1200,failures*90))
 }

 }
}
function closeView(){
 if(cinema.hidden)return
 releaseDrag();displaying++;cinema.hidden=true;document.body.classList.remove('watching')
 backupView?.remove();backupView=null;picture.style.opacity=''
 resetMouse();picture.width=1;picture.height=1;delete picture.dataset.monitor
 releasePad();if(document.fullscreenElement)document.exitFullscreen().catch(()=>{})
}
$('closeView').onclick=closeView
$('delNow').hidden=pc
bind('delNow',()=>{
 if(dragPoint||!$('signal').hidden||!picture.dataset.monitor)return
 const run=displaying
 modal('Delete tuşu gönderilsin mi?','PC’de etkin penceredeki seçimi kontrol et. Silme işlemi geri alınamayabilir.','Delete gönder','Vazgeç',async ok=>{
 if(!ok||run!==displaying||cinema.hidden)return
 await chain
 if(run===displaying)await remote('del')
 })
})
$('typeNow').onclick=()=>{if(pc)return toast('Klavyeyi telefonda aç');$('remoteStart').click()}
$('playNow').onclick=()=>{releaseDrag();setMouse(!pc&&!$('game').hidden&&localStorage.liveMouse!=='off');$('game').hidden=!$('game').hidden;releasePad()}
$('expand').onclick=()=>{if(document.fullscreenElement)document.exitFullscreen();else if(document.documentElement.requestFullscreen)document.documentElement.requestFullscreen().catch(()=>toast('Telefonu yan çevir'));else toast('Telefonu yan çevir')}
let dragPoint=null,chain=Promise.resolve()
function atPoint(e,action,delta=0){
 const r=$('desktopImage').getBoundingClientRect()
 const xy=(x,w)=>Math.round(Math.max(0,Math.min(1,x/w))*10000)
 const payload={x:xy(e.clientX-r.left,r.width),y:xy(e.clientY-r.top,r.height),m:$('display').value,action,delta}
 const run=displaying
 chain=chain.then(()=>run===displaying?remote('point',payload):null).catch(()=>{})
}
const picture=$('desktopImage')
// PC clicks use pointerup. Suppress WebKit's separate native double-tap gesture.
const livePane=picture.parentElement
const stopLocalZoom=e=>{if(!cinema.hidden&&e.cancelable)e.preventDefault()}
livePane.addEventListener('touchend',stopLocalZoom,{passive:false,capture:true})
cinema.addEventListener('dblclick',stopLocalZoom,{passive:false,capture:true})
picture.oncontextmenu=e=>e.preventDefault()
picture.onpointerdown=e=>{if(pc||dragPoint||!$('signal').hidden||!picture.dataset.monitor||picture.dataset.monitor!==$('display').value)return;e.preventDefault();picture.setPointerCapture(e.pointerId);dragPoint={x:e.clientX,y:e.clientY,t:performance.now(),id:e.pointerId,down:false,start:e}}
picture.onpointermove=e=>{
 const p=dragPoint;if(!p||p.id!==e.pointerId)return
 if(!p.down&&Math.hypot(e.clientX-p.x,e.clientY-p.y)>6){p.down=true;atPoint(p.start,'down')}
 if(p.down&&performance.now()-(p.last||0)>33){p.last=performance.now();atPoint(e,'move')}
}
picture.onpointerup=picture.onpointercancel=e=>{
 const p=dragPoint;if(!p||p.id!==e.pointerId)return
 if(p.down)atPoint(e,'up')
 else if(e.type==='pointerup')atPoint(e,performance.now()-p.t>500||e.button===2?'right':'left')
 dragPoint=null
}
setInterval(()=>{
 if(dragPoint?.down&&!document.hidden&&!cinema.hidden)remote('hold').catch(()=>{})
},600)
function releaseDrag(){
 if(dragPoint?.down)chain=chain.then(()=>remote('release')).catch(()=>{})
 dragPoint=null
}
$('display').onchange=()=>{releaseDrag();resetMouse()}
document.addEventListener('visibilitychange',()=>{if(document.hidden){releaseDrag();resetMouse()}})
picture.onwheel=e=>{if(pc)return;e.preventDefault();atPoint(e,'wheel',-Math.sign(e.deltaY)*120)}
const padHeld=new Set(),dirHeld=new Set()
let padSending=false,padRetry=false
async function pushPad(){
 if(padSending){padRetry=true;return}
 padSending=true
 try{await remote('pad',{keys:[...padHeld,...dirHeld].join(',')})}catch{}
 padSending=false;if(padRetry){padRetry=false;pushPad()}
}
function releasePad(){padHeld.clear();dirHeld.clear();$('stick').firstChild.style.transform='';pushPad();dragPoint=null}
setInterval(()=>{if(padHeld.size||dirHeld.size)pushPad()},250)
for(const [label,k] of [['Y','R'],['X','E'],['B','Shift'],['A','Space']]){
 const b=el('button',label);b.title=k
 b.onpointerdown=e=>{b.setPointerCapture(e.pointerId);padHeld.add(k);pushPad()}
 b.onlostpointercapture=b.onpointerup=b.onpointercancel=()=>{if(padHeld.delete(k))pushPad()}
 $('abxy').append(b)
}
const stick=$('stick')
stick.onpointerdown=e=>{stick.setPointerCapture(e.pointerId);stick.onpointermove(e)}
stick.onpointermove=e=>{
 if(!stick.hasPointerCapture(e.pointerId))return
 const r=stick.getBoundingClientRect(),x=(e.clientX-r.left-r.width/2)/r.width,y=(e.clientY-r.top-r.height/2)/r.height
 const s=Math.max(1,Math.hypot(x,y)*3)
 stick.firstChild.style.transform='translate('+x*r.width/s+'px,'+y*r.height/s+'px)'
 const old=[...dirHeld].join();dirHeld.clear()
 if(Math.abs(x)>.13)dirHeld.add(x<0?'A':'D');if(Math.abs(y)>.13)dirHeld.add(y<0?'W':'S')
 if(old!==[...dirHeld].join())pushPad()
}
stick.onpointerup=stick.onpointercancel=()=>{dirHeld.clear();stick.firstChild.style.transform='';pushPad()}
document.addEventListener('visibilitychange',()=>{if(document.hidden){if(!cinema.hidden)releasePad();if(streamCam)closeSurface()}})
async function cameraOnPC(){
 if(!pc||!state.Connected||camBusy||document.hidden||tab!==1)return
 camBusy=true
 try{
 const r=await remote('cam',{},null,true)
 $('cameraView').hidden=r.status===204
 if(r.status!==204){const url=URL.createObjectURL(await r.blob());$('camImage').src=url;if(picURL)URL.revokeObjectURL(picURL);picURL=url}
 }catch{}finally{camBusy=false}
}
$('camOff').onclick=()=>{api('block');$('cameraView').hidden=true}
if(pc)setInterval(cameraOnPC,200)
poll();setInterval(()=>{if(!connecting)poll()},900)

// Live desktop touchpad uses the same approved input session as the keyboard.
const contacts=new Map(),mouseBar=$('livePad'),mouseQueue=[]
let pumping=false,mouseReady=0,mouseHeld=false,scrollPixels=0,gestureStart=0,changed=false,multiTap=false,railY=null
$('mouseNow').hidden=pc
function setMouse(open){
 resetMouse()
 mouseBar.hidden=!open
 $('mouseNow').setAttribute('aria-pressed',String(open))
}
$('mouseNow').onclick=()=>{
 if(!$('game').hidden){$('game').hidden=true;releasePad()}
 setMouse(mouseBar.hidden)
 localStorage.liveMouse=mouseBar.hidden?'off':'on'
}
function canMove(){return !pc&&!cinema.hidden&&!mouseBar.hidden&&$('signal').hidden&&picture.dataset.monitor===$('display').value&&desk.hidden&&!document.hidden}
function mouseSend(Kind,X=0,Y=0){
 if(Kind!=='up'&&!canMove())return
 const last=mouseQueue.at(-1)
 if((Kind==='move'||Kind==='wheel')&&last?.Kind===Kind){last.X+=X;last.Y+=Y}
 else mouseQueue.push({Kind,X,Y})
 pumpMouse()
}
async function pumpMouse(){
 if(pumping)return
 pumping=true
 try{
 while(mouseQueue.length){
 if(performance.now()>=mouseReady)await api('begin')
 if(!mouseQueue.length)break
 const batch=mouseQueue.splice(0,32)
 for(const e of batch)for(const axis of ['X','Y'])e[axis]=Math.max(-1200,Math.min(1200,Math.round(e[axis])))
 await api('input',{},JSON.stringify(batch))
 mouseReady=performance.now()+18000
 }
 }catch(e){mouseReady=0;mouseQueue.length=0;mouseHeld=false;if(!cinema.hidden)toast('Fare bağlantısını kontrol et')}
 finally{pumping=false}
}
function resetMouse(){
 contacts.clear();railY=null;scrollPixels=0;mouseReady=0
 const heldNow=mouseHeld||mouseQueue.some(e=>e.Kind==='up')
 mouseQueue.length=0;mouseHeld=false
 if(heldNow)mouseSend('up')
}
function scrollByFinger(dy){
 scrollPixels+=dy
 const ticks=Math.trunc(scrollPixels/16)
 if(ticks){scrollPixels-=16*ticks;mouseSend('wheel',0,-ticks*120)}
}
mouseBar.oncontextmenu=e=>e.preventDefault()
const glide=$('glide'),rail=$('rail')
glide.onpointerdown=e=>{
 if(!canMove())return
 e.preventDefault();glide.setPointerCapture(e.pointerId)
 if(!contacts.size){changed=false;multiTap=false;gestureStart=performance.now();scrollPixels=0}
 else multiTap=true
 contacts.set(e.pointerId,{x:e.clientX,y:e.clientY,sx:e.clientX,sy:e.clientY})
}
glide.onpointermove=e=>{
 const p=contacts.get(e.pointerId);if(!p)return
 const dx=e.clientX-p.x,dy=e.clientY-p.y;p.x=e.clientX;p.y=e.clientY
 if(Math.hypot(p.x-p.sx,p.y-p.sy)>3)changed=true
 if(!changed)return
 if(contacts.size>=2)scrollByFinger(dy/contacts.size)
 else if(!multiTap){
 const gain=Math.min(3.5,1.1+Math.hypot(dx,dy)/8)
 mouseSend('move',dx*gain,dy*gain)
 }
}
glide.onpointerup=glide.onpointercancel=glide.onlostpointercapture=e=>{
 if(!contacts.delete(e.pointerId))return
 if(e.type!=='pointerup')changed=true
 if(!contacts.size&&!changed&&!mouseHeld&&performance.now()-gestureStart<400)mouseSend(multiTap?'right':'left')
}
rail.onpointerdown=e=>{e.preventDefault();rail.setPointerCapture(e.pointerId);railY=e.clientY;scrollPixels=0}
rail.onpointermove=e=>{if(railY!==null){scrollByFinger(e.clientY-railY);railY=e.clientY}}
rail.onlostpointercapture=()=>{railY=null}
$('lmb').onpointerdown=e=>{if(!canMove()||mouseHeld)return;e.preventDefault();$('lmb').setPointerCapture(e.pointerId);mouseHeld=true;mouseSend('down')}
$('lmb').onpointerup=$('lmb').onpointercancel=$('lmb').onlostpointercapture=()=>{if(mouseHeld){mouseHeld=false;mouseSend('up')}}
$('rmb').onclick=()=>mouseSend('right')
setInterval(()=>{if(mouseHeld)mouseSend('keep')},550)
