'use strict';
const $=id=>document.getElementById(id),args=new URLSearchParams(location.hash.slice(1)),pc=!!args.get('pc')||(!args.has('join')&&sessionStorage.pc==='1'),role=pc?'PC':'Telefon',dialog=document.querySelector('dialog')
const storageKey='ata.remote.'+location.pathname
let backend=pc?'':localStorage.getItem(storageKey+'.base')||'', onlineRemote=false
let key=args.get('pc')||args.get('join')||(pc?sessionStorage.key:localStorage.getItem(storageKey))||'',state={},lastQR='',tab=0,timer,queue=Promise.resolve(),busy=false,expired=false
const delay=n=>new Promise(done=>setTimeout(done,n))
const thumbs=new Map()
function toast(message){$('toast').textContent=message;$('toast').hidden=false;clearTimeout(timer);timer=setTimeout(()=>$('toast').hidden=true,3300)}
async function api(op,params={},body=null){
 const control=new AbortController()
 const timeout=setTimeout(()=>control.abort(),op==='stream'?0:op==='chunk'?90000:15000)
 if(op==='stream')clearTimeout(timeout)
 let res
 try{res=await fetch(backend+'/api/'+op+'?'+new URLSearchParams(params),{method:'POST',headers:{'X-Link':key},body,signal:control.signal})}finally{clearTimeout(timeout)}
 if(!res.ok){const e=new Error((await res.text()).trim());e.status=res.status;throw e}
 return res.json()
}
function bind(id,fn){$(id).onclick=()=>Promise.resolve().then(fn).catch(e=>toast(e.message))}
function show(i){
 tab=i;if(i===2)syncSound();document.querySelectorAll('section').forEach((s,j)=>s.hidden=i!==j)
 document.querySelectorAll('nav button').forEach((s,j)=>s.classList.toggle('active',i===j))
 document.querySelector('main').scrollTop=0;window.scrollTo(0,0)
}
;['Dosyalar','Merkez','Kumanda','Geçmiş','Ayarlar'].forEach((name,i)=>{
 let b=document.createElement('button');b.innerHTML=icons[['arrow-down-up','layout-grid','monitor','history','settings'][i]]+name;b.onclick=()=>show(i);document.querySelector('nav').append(b)
})
show(1)
if(pc)$('pcQr').append(document.querySelector('.pair'))
if(pc)document.querySelector('.split').style.display='block'
$('symbol').innerHTML=icons[pc?'smartphone':'monitor'];$('arrow').innerHTML=icons['chevron-right'];$('exit').innerHTML=icons['log-out']
$('pick').textContent=pc?'Dosya seç':'Dosya gönder'
if(!pc){
 document.querySelectorAll('nav button')[3].hidden=true
 let historyButton=document.createElement('button');historyButton.textContent='Aktarım geçmişi'
 historyButton.onclick=()=>show(3);$('disconnect').before(historyButton)
}
$('open').hidden=$('quit').hidden=!pc
if(!pc){document.querySelector('.pair').remove();document.querySelector('.split').style.display='block'}
const keys=['prev','play','next']
keys.forEach((key,i)=>{
 let b=document.createElement('button');b.innerHTML=icons[['skip-back','play','skip-forward','volume-1','volume-x','volume-2'][i]];b.title=['Önceki','Oynat / Duraklat','Sonraki','Sesi azalt','Sessiz','Sesi artır'][i];b.onclick=()=>api('media',{key}).catch(e=>toast(e.message));$('media').append(b)
})
const slider=$('level'),mute=$('mute')
let soundBusy=false,wanted={},muted=false,soundTimer
function paintLevel(n){
 $('value').textContent='%'+n
 slider.style.setProperty('--filled',n+'%')
}
async function syncSound(){
 if(soundBusy||expired||tab!==2&&!Object.keys(wanted).length)return
 soundBusy=true
 const changes=wanted;wanted={}
 try{
 const a=await api('audio',changes)
 if(!Object.keys(wanted).length){
  slider.disabled=mute.disabled=false
  slider.value=a.Level;paintLevel(a.Level)
  muted=a.Muted;mute.setAttribute('aria-pressed',String(muted))
  mute.innerHTML=icons[muted?'volume-2':'volume-x']+(muted?'Sesi aç':'Sessiz')
 }
 }catch(e){$('value').textContent='Ses aygıtı yok';slider.disabled=mute.disabled=true}
 finally{soundBusy=false;if(Object.keys(wanted).length)syncSound()}
}
slider.oninput=()=>{
 paintLevel(slider.value);wanted.level=slider.value
 clearTimeout(soundTimer);soundTimer=setTimeout(syncSound,55)
}
slider.onchange=()=>{wanted.level=slider.value;syncSound()}
mute.onclick=()=>{wanted.mute=muted?0:1;mute.disabled=true;syncSound()}
setInterval(()=>{if(tab===2&&!document.hidden)syncSound()},1400)
function modal(title,body,ok,cancel,action){
 $('title').textContent=title;$('body').textContent=body;$('yes').textContent=ok;$('no').textContent=cancel;$('no').hidden=!cancel
 $('yes').onclick=()=>{dialog.close();action(true).catch(e=>toast(e.message))}
 $('no').onclick=()=>{dialog.close();action(false).catch(e=>toast(e.message))}
 dialog.oncancel=e=>e.preventDefault();if(!dialog.open)dialog.showModal()
}
function disconnect(){modal('Bağlantı kesilsin mi?','Devam eden aktarımlar ve geçici dosyalar silinecek. PC’ye kaydedilmiş dosyalar korunacak.','Bağlantıyı kes','Vazgeç',async yes=>{if(yes){await api('end');poll()}})}
bind('device',()=>show(state.Connected?4:1));bind('disconnect',disconnect)
bind('exit',()=>pc?$('quit').click():disconnect())
bind('quit',()=>modal('ATA Remote kapatılsın mı?','Devam eden aktarımlar iptal edilecek.','Kapat','Vazgeç',async yes=>{if(yes){expired=true;await api('quit');document.body.textContent='ATA Remote kapatıldı. Bu pencereyi kapatabilirsin.'}}))
bind('open',()=>api('open'))
bind('send',async()=>{await api('clip',{},$('input').value);$('input').value='';toast('Pano güncellendi');poll()})
bind('copy',async()=>{const a=document.createElement('textarea');a.value=$('shared').textContent;document.body.append(a);a.select();const ok=document.execCommand('copy');a.remove();toast(ok?'Kopyalandı':'Metne basılı tutarak kopyala')})
function drawQR(){
 const base=$('ips').value
 if(!base){$('code').hidden=true;$('scan').textContent='Yerel ağ bulunamadı';return}
 const url='ATAR1|'+base+'|'+state.Invite
 if(lastQR!==url){lastQR=url;qr.toCanvas($('code'),url,{width:640,margin:4})}
}
function bytes(v){return (v/1e6).toLocaleString('tr-TR',{maximumFractionDigits:1,minimumFractionDigits:1})+' MB'}
function row(f,parent){
 let el=document.createElement('div');el.className='glass row'
 el.innerHTML='<div class="thumb"></div><div class="details"><div class="line"><b class="filename"></b><b class="percent"></b></div><small></small><div class="bar"><div></div></div><div class="line stats"><span></span><span></span></div></div><button class="circle"></button>'
 let get=s=>el.querySelector(s),btn=get('button'),percent=f.Ready?100:Math.min(99,Math.floor(f.Done*100/(f.Size||1))),receive=f.From!==role,download=f.Ready&&receive&&!pc
 get('.filename').textContent=f.Name;get('.filename').title=f.Name;get('.percent').textContent='%'+percent
 get('small').textContent=f.Ready?(f.From==='PC'?'İndirmeye hazır':'PC’ye kaydedildi'):f.Paused?'Duraklatıldı':receive?'Alınıyor':'Gönderiliyor'
 get('.bar div').style.width=percent+'%'
 get('.stats span').textContent=f.Ready||f.Paused?bytes(f.Size):bytes(f.Speed)+'/s'
 get('.stats span:last-child').textContent=download?'İndir':f.Ready?'':f.Speed&&!f.Paused?Math.ceil((f.Size-f.Done)/f.Speed)+' sn kaldı':''
 if(thumbs.has(f.ID))get('.thumb').style.backgroundImage='url('+thumbs.get(f.ID)+')';else get('.thumb').innerHTML=icons[/\.(mov|mp4|mkv)$/i.test(f.Name)?'play':'file']
 btn.innerHTML=icons[download?'download':f.Ready?'x':f.Paused?'play':'pause']
 btn.title=download?'İndir':f.Ready?'Listeden kaldır':f.Paused?'Devam et':'Duraklat'
 if(download){
  const a=document.createElement('a')
  a.href=backend+'/get?id='+f.ID;a.download=f.Name;a.className='save';a.textContent='İndir'
  get('.stats span:last-child').textContent=''
  btn.replaceWith(a);el.classList.add('incoming');galleryAction(f,el,a,parent.id==='current'&&!parent.childElementCount)
 }else btn.onclick=()=>{
 
 if(f.Ready||f.Paused&&parent.id==='history'){
 modal('Listeden kaldırılsın mı?',f.From==='PC'?'Telefon bu dosyayı artık indiremez.':'Kaydedilen dosya korunur.','Kaldır','Vazgeç',async yes=>{if(yes){await api('remove',{id:f.ID});poll()}});return}
 api('pause',{id:f.ID}).then(poll).catch(e=>toast(e.message))
 }
 if(parent.id==='history'&&f.Paused){btn.title='İptal et';btn.innerHTML=icons.x}
 parent.append(el)
}
let lastList='',request=''
function render(){
 window.updateControls?.(state)
 const s=state
 if(pc){
 if(!$('ips').children.length){for(const ip of s.Addresses||[])$('ips').add(new Option(ip.split('/')[2].split(':')[0],ip));$('ips').hidden=$('ips').length<2;$('ips').onchange=drawQR}
 drawQR();$('path').textContent=s.Folder
 if(s.Request&&request!==s.Code){request=s.Code;modal('Bağlantı isteği',s.Device+' · '+s.Request+'\nKodlar aynı mı?  '+s.Code+'\nKaynak '+s.Origin+'\nTelefon ekranını görebilir, PC’yi yönetebilir ve kapatabilir. Yalnızca kendi cihazını onayla.','Onayla','Reddet',async ok=>{await api(ok?'accept':'deny',{code:s.Code});poll()})}
 if(s.Connected){
 $('scan').textContent='Cihaz bağlı'
 $('code').style.opacity='1'
 }else{$('code').style.opacity='1';if(s.Addresses?.length)$('scan').textContent='ATA Remote ile okut'}
 if(!s.Request&&request){request='';dialog.close()}
 }
 $('dot').className=s.Connected&&s.Online?'on':''
 $('name').textContent=s.Connected?(pc?(s.Device==='iPhone'?'Ata’nın iPhone’u':s.Device):'ATA-PC'):'Bağlantı bekleniyor'
 $('status').textContent=s.Connected?(s.Online?'Bağlı':'Yanıt bekleniyor'):'QR kodu okut'
 $('shared').textContent=s.Clip||'';$('copy').hidden=!s.Clip
 const list=s.Files||[],sig=JSON.stringify(list)
 if(sig!==lastList){
 lastList=sig;$('current').replaceChildren();$('history').textContent=list.length?'':'Bu oturumda henüz aktarım yok.'
 for(const f of list){row(f,$('history'));if(!f.Ready||list.indexOf(f)===0||(!pc&&f.From==='PC'))row(f,$('current'))}
 for(const [id,url] of thumbs)if(!list.some(f=>f.ID===id)){URL.revokeObjectURL(url);thumbs.delete(id)}
 }
}
async function poll(){
 if(busy||expired||!pc&&(!backend||!key))return;busy=true
 try{
 state=await api('state')
 if(state.Waiting){$('pairText').textContent='Onay kodu '+state.Code+' · PC’den onayla.';$('name').textContent='Onay kodu · '+state.Code;$('status').textContent='PC’den onayla';return}
 onlineRemote=true;render();checkGallery(state);window.onRemote?.(state)
 }catch(e){onlineRemote=false;if(!pc)window.lostRemote?.(e)}
 finally{busy=false}
}
async function upload(file){
 const id=await api('start',{name:file.name,size:file.size})
 if(file.type.startsWith('image/')&&file.size<12000000)try{thumbs.set(id,URL.createObjectURL(file))}catch{}
 await poll()
 try{
 let offset=0,retries=0
 do{
 try{
 const part=file.slice(offset,offset+2097152)
 const data=await part.arrayBuffer().catch(()=>{throw Object.assign(new Error('Dosya okunamadı'),{status:400})})
 if(data.byteLength!==part.size)throw new Error('Dosya okunamadı')
 const f=await api('chunk',{id,offset},data)
 retries=0;if(f.Ready){await poll();return}
 offset=f.Done
 if(f.Paused){
  let paused=true
  while(paused&&!expired){
   await delay(600)
   const item=((await api('state')).Files||[]).find(v=>v.ID===id)
   if(!item)return
   paused=item.Paused
  }
 }
 }catch(e){if(e.status||++retries>4)throw e;await delay(1100)}
 }while(!expired)
 }catch(e){
 const item=await api('state').then(s=>(s.Files||[]).find(x=>x.ID===id)).catch(()=>null)
 if(item?.Ready)return
 if(item&&!pc&&(!e.status||e.status===400||e.status===413)){
  toast('Tek parça gönderim deneniyor')
  try{
   const result=await api('stream',{id,offset:0},file)
   if(result.Ready){await poll();return}
  }catch(other){
   const latest=await api('state').then(s=>s.Files?.find(x=>x.ID===id)).catch(()=>null)
   if(latest?.Ready)return
   e=other
  }
 }
 if(item)await api('remove',{id}).catch(()=>{})
 throw e
 }
}
function add(files){
 if(!state.Connected){show(1);return toast(state.Waiting?'PC’de bağlantıyı onayla':'Önce PC ile eşleş')}
 $('notice').hidden=true
 for(let file of files)queue=queue.then(()=>upload(file)).catch(e=>{
 $('notice').textContent=file.name+' • '+(e.status?e.message:'Dosya okunamadı veya ağ bağlantısı kesildi. Dosyayı cihazına kaydedip tekrar seç.')
 $('notice').hidden=false
 })
}
$('pick').onclick=()=>{if(!state.Connected){show(1);return toast(state.Waiting?'PC’de bağlantıyı onayla':'Önce PC ile eşleş')};$('picker').click()}
$('picker').onchange=e=>{const picker=e.target;const next=picker.cloneNode();next.onchange=picker.onchange;picker.replaceWith(next);add(Array.from(picker.files))}
$('drop').ondragover=e=>{e.preventDefault();$('drop').classList.add('over')}
$('drop').ondragleave=()=>$('drop').classList.remove('over')
$('drop').ondrop=e=>{e.preventDefault();$('drop').classList.remove('over');add(e.dataTransfer.files)}
document.body.classList.toggle('pc',pc)
if(pc){history.replaceState(null,'',location.pathname);sessionStorage.pc='1';sessionStorage.key=key}
