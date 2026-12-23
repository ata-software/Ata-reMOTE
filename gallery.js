'use strict'
let selectedMedia=null,mediaRequest=null,mediaObjectURL='',currentFile=null
const gallery=document.getElementById('gallery')
const shareIcon='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 15V2m-5 5 5-5 5 5M6 10H4v11h16V10h-2"/></svg>'
const mediaPattern=/\.(jpe?g|png|gif|heif|heic|webp|avif|mp4|mov|m4v)$/i
// Keep only one complete File, so WebKit can share synchronously from a tap.
let prepared=null
function discardPrepared(){
 if(prepared){prepared.controller.abort();prepared.loading=false;displayReady(prepared)}
 prepared=null
}
function displayReady(p){
 for(const b of document.querySelectorAll('.galleryBtn')){
  if(b.dataset.file!==p.id)continue
  b.disabled=p.loading
  b.innerHTML=p.loading?'Hazırlanıyor…':shareIcon+'İndir'
  if(p.loading&&p.total)b.textContent='Hazırlanıyor · %'+Math.min(99,Math.floor(100*p.done/p.total))
 }
}
function prepare(f){
 if(prepared?.id===f.ID){displayReady(prepared);return}
 discardPrepared()
 const p=prepared={id:f.ID,controller:new AbortController(),file:null,loading:true,total:f.Size,done:0}
 displayReady(p)
 readMedia(f,p.controller,n=>{
  if(prepared!==p)return
  p.done=n
  if(!p.updated||performance.now()-p.updated>150){p.updated=performance.now();displayReady(p)}
 }).then(file=>{if(prepared===p)p.file=file}).catch(()=>{}).finally(()=>{
  p.loading=false
  if(prepared===p)displayReady(p)
 })
}
function galleryAction(f,el,download,latest){
 if(!mediaPattern.test(f.Name))return
 const button=document.createElement('button')
 button.className='save galleryBtn'
 button.dataset.file=f.ID
 button.innerHTML=shareIcon+'İndir'
 button.onclick=()=>saveToGallery(f,button)
 download.replaceWith(button)
 const video=/\.(mp4|mov|m4v)$/i.test(f.Name)
 if(!video&&latest&&f.Size<=8000000&&!shareAvailable()){
  const thumb=el.querySelector('.thumb'),image=new Image()
  image.alt=f.Name;image.decoding='async'
  image.onload=()=>thumb.replaceChildren(image)
  image.src=backend+'/media?id='+f.ID
  thumb.onclick=()=>button.click()
 }
 if(prepared?.id===f.ID&&prepared.loading){
  button.disabled=true;button.textContent='Hazırlanıyor…'
 }
}
function checkGallery(s){
 const available=(s.Files||[]).filter(f=>f.Ready&&f.From==='PC'&&mediaPattern.test(f.Name))
 if(selectedMedia&&!available.some(f=>f.ID===selectedMedia.ID)){
  if(gallery.open)gallery.close()
  releasePreview()
 }
 if(prepared&&!available.some(f=>f.ID===prepared.id))discardPrepared()
 if(pc||!shareAvailable()||!s.Connected||document.hidden||gallery.open||mediaRequest)return
 const f=available[0]
 if(!f)return
 // Large videos remain on demand to avoid silently filling the phone's memory.
 if(prepared&&prepared.id!==f.ID)discardPrepared()
 if(f.Size<=96*1024*1024&&prepared?.id!==f.ID)prepare(f)
}
function releasePreview(){
 mediaRequest?.abort();mediaRequest=null
 $('shareFile').onclick=null
 const video=$('preview').querySelector('video')
 if(video){video.pause();video.removeAttribute('src');video.load()}
 $('preview').replaceChildren()
 if(mediaObjectURL)URL.revokeObjectURL(mediaObjectURL)
 $('downloadMedia').removeAttribute('href')
 mediaObjectURL='';currentFile=null;selectedMedia=null
}
gallery.onclose=()=>{if(!gallery.open)releasePreview()}
gallery.onclick=e=>{
 if(e.target!==gallery)return
 const r=gallery.getBoundingClientRect()
 if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)gallery.close()
}
document.getElementById('dismiss').onclick=()=>{gallery.close();releasePreview()}
function shareAvailable(){return typeof navigator.share==='function'&&typeof navigator.canShare==='function'}
function supportsFile(file){
 try{return !!file&&shareAvailable()&&navigator.canShare({files:[file]})}catch{return false}
}
async function readMedia(f,controller,progress){
 const response=await fetch(backend+'/media?id='+f.ID,{signal:controller.signal})
 if(!response.ok)throw Error('Dosya alınamadı')
 let blob
 if(progress&&response.body&&typeof TransformStream==='function'){
  let done=0
  const body=response.body.pipeThrough(new TransformStream({transform(chunk,stream){
   stream.enqueue(chunk);done+=chunk.byteLength;progress(done)
  }}))
  blob=await new Response(body,{headers:{'Content-Type':response.headers.get('Content-Type')}}).blob()
 }else blob=await response.blob()
 if(blob.size!==f.Size||controller.signal.aborted)throw Error('Eksik dosya')
 return new File([blob],f.Name,{type:blob.type})
}
function nativeShare(file){
 return navigator.share({files:[file]})
}
async function saveToGallery(f,button){
 if(gallery.open||mediaRequest)return
 selectedMedia=f
 const ctrl=mediaRequest=new AbortController()
 const old=button.innerHTML
 button.disabled=true;button.textContent='Hazırlanıyor…'
 try{
  // Avoid loading a full video into memory when file sharing is unavailable.
  if(shareAvailable()){
   const cached=prepared?.id===f.ID?prepared.file:null
   if(cached)currentFile=cached
   else currentFile=await readMedia(f,ctrl)
   if(ctrl.signal.aborted)return
   if(supportsFile(currentFile)){
    await nativeShare(currentFile)
    if(!ctrl.signal.aborted)releasePreview()
    return
   }
  }
 }catch(e){
  // Cancellation, unsupported formats and expired user activation all use the same sheet.
 }finally{button.disabled=false;button.innerHTML=old}
 if(!ctrl.signal.aborted)openGallery(f)
}
function openGallery(f){
 const url=backend+'/media?id='+f.ID,video=/\.(mp4|mov|m4v)$/i.test(f.Name)
 const item=document.createElement(video?'video':'img')
 if(video){item.controls=true;item.playsInline=true;item.preload='metadata'}
 else item.alt=f.Name
 const hint=$('saveHint'),share=$('shareFile'),dl=$('downloadMedia')
 const manual=video?'Dosyalar’da videoyu açıp Paylaş → Videoyu Kaydet’i seç.':'Görsele basılı tutup “Fotoğraflar’a Kaydet” seçeneğini seç.'
 const reason=!window.isSecureContext?'Yerel HTTP bağlantısında Safari paylaşım menüsünü açamıyor. ':''
 const prompt=video?'Paylaş menüsünden “Videoyu Kaydet” seçeneğini seç.':'Paylaş menüsünden “Görüntüyü Kaydet” seçeneğini seç.'
 $('photoTitle').textContent=video?'Video Hazır':'Fotoğraf Hazır'
 $('mediaName').textContent=f.Name
 hint.textContent=supportsFile(currentFile)?prompt:reason+manual
 item.onerror=()=>{if(selectedMedia!==f)return;$('preview').textContent='Önizleme açılamadı.';hint.textContent='Dosyayı indirip Dosyalar uygulamasından açabilirsin.'}
 if(currentFile)mediaObjectURL=URL.createObjectURL(currentFile)
 $('preview').append(item);item.src=mediaObjectURL||url
 dl.href=mediaObjectURL||backend+'/get?id='+f.ID;dl.download=f.Name
 const ready=supportsFile(currentFile)
 dl.textContent='Dosya Olarak İndir'
 dl.classList.toggle('mainDownload',video&&!ready)
 share.hidden=!ready;share.disabled=false;share.innerHTML=shareIcon+(video?'Videoyu Kaydet':'Fotoğraflar’a Kaydet')
 share.onclick=async()=>{
  if(!supportsFile(currentFile))return
  share.disabled=true
  try{
   await nativeShare(currentFile)
   if(selectedMedia===f)gallery.close()
  }catch(e){if(selectedMedia===f)hint.textContent=manual}
  finally{share.disabled=false}
 }
 gallery.showModal();gallery.scrollTop=0
}
