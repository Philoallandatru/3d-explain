import { createInternals,insideModes } from './inside.js'
import * as T from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

const $=id=>document.getElementById(id)
const canvas=document.querySelector('canvas'),stage=canvas.parentElement
const {PI,cos,sin}=Math, rad=PI/180
const V=(...args)=>new T.Vector3(...args)
const views={
 front:['整板','正面 · 单面贴装',0,0,94,-29,10],
 back:['背面','背面 · 阻焊与走线起伏',0,0,94,147,7],
 chip:['主控','主控 · 金手指与扇出',28.6,0,27,-31,-8],
 joint:['焊点','贴片 · 端帽与焊锡弧面',25.4,-5.2,14,-46,12],
 flash:['NAND','NAND · 双封装',-18,0,40,-27,8],
 tail:['固定端','尾端 · 通孔与固定半孔',-35.4,0,24,-18,0]
}
let mode='front',renderer,camera,scene,controls,model,shadow,key,rig,platform,env
let pausedTarget=null, lowRes=false,interacting=false,restTimer
let tween=null,sweeping=false,frame=0,spread=0,deploy=null,sticker=false,palette=false,parts=[],previous=0
const shades={photo:0x168c80,standard:0x4d70c5,estimated:0xb36b20}
const kinds={photo:'照片可见',standard:'标称接口',estimated:'结构推演'}
const ink=Object.fromEntries(Object.entries(shades).map(([k,c])=>[k,new T.MeshStandardMaterial({color:c,roughness:.65})]))
const ease=t=>t*t*(3-2*t)
const state=(id,val)=>$(id).setAttribute('aria-pressed',String(val))
function schedule(){if(!frame)frame=requestAnimationFrame(draw)}
function draw(now){
 frame=0
 const dt=Math.min(.16,(now-previous)/1000)
 previous=now
 if(playing)tickLesson(dt)
 if(sweeping){
   const a=(Number($('light').value)+180+dt*29)%360-180
   $('light').value=a
   lightAt(a)
   schedule()
 }
 if(deploy){
   deploy.elapsed+=Math.min(.09,dt)
   const t=Math.min(1,deploy.elapsed/deploy.duration)
   setSpread(deploy.from+(deploy.to-deploy.from)*ease(t))
   if(t===1){deploy=null;setSpread(spread)}
   else schedule()
 }
 if(tween){
   const t=Math.min(1,(now-tween.start)/690),p=ease(t)
   rig.quaternion.slerpQuaternions(tween.q,tween.goal,p)
   camera.position.lerpVectors(tween.eye,tween.dest,p)
   controls.target.lerpVectors(tween.at,tween.center,p)
   controls.update()
   if(t===1)tween=null
   else schedule()
 }
 const viewWidth=2*camera.position.distanceTo(controls.target)*Math.tan(.5*camera.fov*rad)*camera.aspect
 const pixels=stage.clientWidth/viewWidth
 const size=[20,10,5,2,1,.5,.2,.1].find(n=>n*pixels<=Math.min(110,stage.clientWidth*.24))||.1
 $('bar').style.width=size*pixels+'px'
 $('length').textContent=size+' mm'
 const facing=V(0,0,1).applyQuaternion(rig.quaternion).dot(camera.position.clone().sub(controls.target).normalize())
 shadow.visible=!section&&Math.abs(facing)>.42&&spread===0&&(mode==='front'||mode==='back')
 shadow.position.copy(V(0,0,facing>0?-1.2:1.2).applyQuaternion(rig.quaternion)).add(V(.3,-1,-.4))
 shadow.quaternion.copy(rig.quaternion)
 shadow.material.opacity=.72*Math.max(0,Math.abs(facing)-.42)
 placePin()
 const moving=Boolean(interacting||deploy||tween||sweeping||(playing&&clock<.8))
 if(moving!==lowRes){
   lowRes=moving
   const ratio=Math.min(2,devicePixelRatio*1.35)
   renderer.setPixelRatio(moving?Math.min(devicePixelRatio,1.12):ratio)
   renderer.shadowMap.enabled=!moving
 }
 renderer.render(scene,camera)
}
// HDR photographic cards in a dark studio. Convolution provides different highlights on each finish.
function studio(){
 const box=new T.Scene()
 box.background=new T.Color(.066,.072,.079)
 const panel=(x,y,z,w,h,energy,color=0xffffff)=>{
   const card=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({color:new T.Color(color).multiplyScalar(energy),side:T.DoubleSide}))
   card.position.set(x,y,z)
   card.lookAt(0,0,0)
   box.add(card)
 }
 panel(-4,4,5,5,4,3.2,0xfff6ee)
 panel(2,6,2,9,.85,4.8,0xf4f9ff)
 panel(6,1,4,1,6,4.6,0xffe5c6)
 panel(0,-5,3,10,1.4,2.4)
 panel(-1.85,5.1,3.9,1.15,5.4,2.25)
 panel(.4,-5.1,4,1.55,6,1.82)
 panel(0,2,-5,7,3,1.7)
 panel(-4,-2,-5,1.2,7,5.5)
 const pm=new T.PMREMGenerator(renderer)
 const tex=pm.fromScene(box,.018,.1,30)
 box.children.forEach(c=>{c.geometry.dispose();c.material.dispose()})
 pm.dispose()
 return tex
}
function lightAt(angle){
 const a=angle*rad
 key.position.set(-46*cos(a)+18*sin(a),47*sin(a)+22*cos(a),53)
 scene.environmentRotation.set(0,0,a)
 schedule()
}
function setSpread(n){
 spread=n
 $('spread').value=n*100
 $('percent').textContent=Math.round(n*100)+'%'
 $('explode').textContent=deploy?'暂停':pausedTarget!==null?'继续':n>.5?'合拢':'展开'
 for(const p of parts){
    const {group,id}=p.userData
    const height={smd:3.5,controller:7,flash_a:7,flash_b:7,label:13,back_label:-2.6,balls:1.7}[group]||0
    p.position.y=(height-(id.endsWith('_sub')?2.3:0))*n*.001
 }
 schedule()
}
function choose(id,animate=true){
 mode=Object.hasOwn(views,id)?id:'front'
 history.replaceState(null,'','#'+mode)
 $('info').hidden=true
 if(mode==='flash'&&sticker){sticker=false;appearance()}
 for(const el of $('views').children)el.setAttribute('aria-pressed',String(el.dataset.id===mode))
 const [title,desc,x,y,w,tilt,angle]=views[mode]
 $('meta').textContent=desc
 const mobile=camera.aspect<.92&&(mode==='front'||mode==='back'||mode==='flash')
 const roll=(angle+(mobile?72:0))*rad
 const goal=new T.Quaternion().setFromEuler(new T.Euler(tilt*rad,0,roll,'ZXY'))
 const center=V(x,y,0).applyQuaternion(goal)
 const width=mobile?Math.max(37,w*camera.aspect*1.09):Math.max(w,(mode==='front'||mode==='back'?43:mode==='joint'?10:mode==='chip'?25:22)*camera.aspect)
 cameraTo(goal,center,width,animate)
}
let internals,section=null,depth=1,isolate=false,playing=false,clock=0,lastStep='',prior=null
const reasons={
 asic:'公开规格为四通道、无板载 DRAM。倒装、凸点和逻辑分区示意功能，不代表芯片版图。',
 nandA:'四片堆叠和金线为示例。请对比裸片之间的固晶胶膜与单片内部的 Xtacking 3.0 键合界面。',
 cell:'局部放大模型仅画 8 层和 20 根串。用不同颜色区分字线与介质，间距与尺寸不按比例。',
 pcb:'六个导电层为假设。展示用铜面、过孔和走向未依据原厂制板文件核验，不能用于布线或制板。'
}
const isInside=id=>insideModes.includes(id)
function pauseLesson(){
 playing=false;interval=null;clock=0;$('autoplay').textContent=depth===1?'重播':'播放'
}
function setDepth(t){
 if(t!==depth)$('info').hidden=true
 depth=Math.max(0,Math.min(1,t))
 if(!section)return
 if(depth===0)isolate=false
 internals.adjust(section,depth,palette,isolate)
 const i=internals.step,n=internals.stops(section).length
 $('cut').value=depth*100
 $('depth').textContent=Math.round(depth*100)+'%'
 $('prev').disabled=depth<=0
 $('next').disabled=depth>=1
 $('only').disabled=depth<=0
 state('only',isolate);$('only').textContent=isolate?'显示全部':'单看本层'
 $('autoplay').textContent=playing?'暂停':depth===1?'重播':'播放'
 const key=section+'/'+(depth===0?-1:i)
 if(lastStep!==key){
   lastStep=key
   const [title,how,why]=depth===0?['闭合状态','当前显示原位封装和板面。拖动滑块或按下一步开始拆解。','从原位展开能保留器件与焊盘的对应关系。']:internals.topic()
   $('what').textContent=title;$('how').textContent=how;$('why').textContent=why
   $('counter').textContent=(depth===0?0:i+1)+' / '+n
   $('pin').textContent='↕  '+(depth===0?'上拖展开':title)
   $('basis').textContent=reasons[section]||reasons.nandA
 }
 schedule()
}
function commitDepth(){
 if(section)history.replaceState(null,'','#'+section+'/'+Math.round(depth*100))
}
function goStep(direction){
 pauseLesson()
 const stops=internals.stops(section)
 const list=direction===1?stops:[...stops].reverse()
 setDepth(list.find(p=>(p-depth)*direction>1e-6)??(direction===1?1:0))
 commitDepth()
}
let interval=null
function tickLesson(dt){
 if(!interval){
   const to=internals.stops(section).find(p=>p>depth+.00001)
   if(to===undefined){pauseLesson();commitDepth();return}
   interval={from:depth,to}
 }
 clock+=Math.min(.16,dt)
 if(clock<.78){
   const {from,to}=interval
   setDepth(from+(to-from)*ease(clock/.78))
 }else if(depth!==interval.to){
   setDepth(interval.to);commitDepth()
 }
 if(clock>=4.45){interval=null;clock=0}
 schedule()
}
function cameraTo(goal,center,width,animate){
 const dest=center.clone().add(V(0,0,width/(2*camera.aspect*Math.tan(camera.fov*rad/2))))
 if(animate)tween={start:performance.now(),q:rig.quaternion.clone(),goal,eye:camera.position.clone(),dest,at:controls.target.clone(),center}
 else{
   tween=null;rig.quaternion.copy(goal);controls.target.copy(center);camera.position.copy(dest);controls.update()
 }
 schedule()
}
function sectionView(animate){
 const {center,width,tilt,roll}=internals.camera(section,camera.aspect)
 const goal=new T.Quaternion().setFromEuler(new T.Euler(tilt*rad,0,roll*rad,'ZXY'))
 cameraTo(goal,center.applyQuaternion(goal),width,animate)
}
let renderedWidth,renderedHeight
function fit(){
 renderedWidth=stage.clientWidth;renderedHeight=stage.clientHeight
 renderer.setSize(renderedWidth,renderedHeight,false)
 camera.aspect=stage.clientWidth/Math.max(1,stage.clientHeight)
 camera.updateProjectionMatrix()
}
function enter(id,t=1,animate=true){
 if(!section){
   prior={mode,spread,sticker}
   deploy=null;pausedTarget=null
 }
 section=id
 pauseLesson()
 isolate=false
 $('info').hidden=true
 document.body.classList.add('inner')
 stage.parentElement.classList.add('inspecting')
 $('reader').hidden=false;$('help-inner').hidden=false;$('scale').hidden=true
 $('inside').textContent='退出剖视';state('inside',true)
 $('meta').textContent=internals.header(id)+' · '+(id==='cell'?'局部放大':'内部推演')
 for(const b of $('sections').children)b.setAttribute('aria-pressed',String(b.dataset.section===id))
 for(const b of $('views').children)b.setAttribute('aria-pressed','false')
 fit()
 setDepth(t);commitDepth()
 sectionView(animate)
}
function leave(id,animate=true){
 pauseLesson();internals.clear();section=null;isolate=false
 document.body.classList.remove('inner')
 stage.parentElement.classList.remove('inspecting')
 $('reader').hidden=true;$('help-inner').hidden=true;$('scale').hidden=false;$('pin').hidden=true
 $('inside').textContent='内部剖视';state('inside',false)
 sticker=prior?.sticker||false;setSpread(prior?.spread||0)
 fit();appearance();choose(id||prior?.mode||'front',animate)
}
function route(fragment,animate){
 const [id,num]=fragment.split('/')
 if(isInside(id))enter(id,num==null||!Number.isFinite(+num)?1:+num/100,animate)
 else if(section)leave(id,animate)
 else choose(id,animate)
}
let dragging=null
function bindInternals(){
 const tag=$('pin')
 tag.onpointerdown=e=>{
   if(e.button!==0||dragging)return
   pauseLesson()
   dragging={start:depth,y:e.clientY,id:e.pointerId,transform:tag.style.transform}
   tag.setPointerCapture(e.pointerId)
 }
 tag.onpointermove=e=>{
   if(dragging?.id!==e.pointerId)return
   const dy=e.clientY-dragging.y
   const travel=Math.max(110,Math.min(270,stage.clientHeight*.4))
   setDepth(dragging.start-dy/travel)
   tag.style.transform=dragging.transform+' translateY('+dy+'px)'
 }
 tag.onlostpointercapture=()=>{
   dragging=null;commitDepth();schedule()
 }
 for(const id of insideModes){
   const b=document.createElement('button')
   b.dataset.section=id;b.textContent=internals.header(id)
   b.onclick=()=>enter(id)
   $('sections').append(b)
 }
 $('inside').onclick=()=>section?leave():enter(mode==='flash'?'nandA':mode==='back'?'pcb':'asic')
 $('whole').onclick=()=>leave('front')
 $('only').onclick=()=>{pauseLesson();$('info').hidden=true;isolate=!isolate;setDepth(depth)}
 $('cut').oninput=e=>{pauseLesson();setDepth(Number(e.target.value)/100);commitDepth()}
 $('next').onclick=()=>goStep(1)
 $('prev').onclick=()=>goStep(-1)
 $('autoplay').onclick=()=>{
   if(playing){pauseLesson();commitDepth();return}
   if(depth>=1)setDepth(0)
   playing=true;clock=0
   $('autoplay').textContent='暂停';schedule()
 }
}
function placePin(){
 const pin=$('pin')
 if(dragging)return
 if(!section||!$('info').hidden||tween){pin.hidden=true;return}
 rig.updateMatrixWorld()
 camera.updateMatrixWorld()
 const point=depth?internals.focus():controls.target.clone()
 if(!point){pin.hidden=true;return}
 point.project(camera)
 const x=(point.x+1)*stage.clientWidth/2,y=(1-point.y)*stage.clientHeight/2
 pin.hidden=point.z>1||point.z< -1||y<54||y>stage.clientHeight||x<44||x>stage.clientWidth-44
 if(!pin.hidden)pin.style.transform='translate('+Math.round(x)+'px,'+Math.round(y-24)+'px) translate(-50%,-100%)'
}
function appearance(){
 for(const p of parts){
    p.visible=p.userData.group!=='label'||sticker
    p.material=palette?ink[p.userData.zone]:p.original
 }
 if(section)setDepth(depth)
 $('legend').hidden=!palette
 state('label',sticker);state('evidence',palette);schedule()
}
function resize(){
 if(renderedWidth===stage.clientWidth&&renderedHeight===stage.clientHeight)return
 fit()
 if(section)sectionView(false)
 else choose(mode,false)
}
const ray=new T.Raycaster()
function hit(e){
 const rect=canvas.getBoundingClientRect()
 ray.setFromCamera(new T.Vector2(2*(e.clientX-rect.left)/rect.width-1,1-2*(e.clientY-rect.top)/rect.height),camera)
 return ray.intersectObjects([...parts,...internals.pick].filter(p=>p.visible),false)[0]
}
function bind(){
 for(const [id,v] of Object.entries(views)){
   const b=document.createElement('button')
   b.textContent=v[0];b.dataset.id=id;b.onclick=()=>section?leave(id):choose(id)
   $('views').append(b)
 }
 $('reset').onclick=()=>{
   if(section)leave('front',false)
   pausedTarget=null;deploy=null;setSpread(0);sticker=false;palette=false;appearance()
   sweeping=false;state('sweep',false);$('light').value=0;lightAt(0);choose('front')
 }
 $('label').onclick=()=>{sticker=!sticker;appearance();if(sticker&&mode!=='front'&&mode!=='flash')choose('front')}
 $('evidence').onclick=()=>{palette=!palette;appearance()}
 $('light').oninput=e=>{sweeping=false;state('sweep',false);lightAt(+e.target.value)}
 $('spread').oninput=e=>{pausedTarget=null;deploy=null;setSpread(+e.target.value/100)}
 $('explode').onclick=()=>{
   if(deploy){pausedTarget=deploy.to;deploy=null;setSpread(spread);return}
   const to=pausedTarget??(spread>.5?0:1)
   pausedTarget=null
   deploy={elapsed:0,duration:Math.max(.45,1.5*Math.abs(to-spread)),from:spread,to}
   $('explode').textContent='暂停'
   schedule()
 }
 $('sweep').onclick=()=>{sweeping=!sweeping;state('sweep',sweeping);schedule()}
 $('close').onclick=()=>{$('info').hidden=true;schedule()}
 let down
 canvas.onpointerdown=e=>{down=[e.clientX,e.clientY];tween=null}
 canvas.onpointerup=e=>{
    if(e.button!==0||!down||Math.hypot(e.clientX-down[0],e.clientY-down[1])>4)return
    const h=hit(e),info=$('info')
    info.hidden=!h;schedule()
    if(section&&h){pauseLesson();commitDepth()}
    if(!h)return
    const {id,label,zone,desc}=h.object.userData
    info.querySelector('small').textContent=kinds[zone]+'  /  '+id
    info.querySelector('h2').textContent=label
    info.querySelector('p').textContent=desc
 }
 canvas.ondblclick=e=>{
    const h=hit(e);if(!h)return
    const dir=camera.position.clone().sub(controls.target)
    tween={start:performance.now(),q:rig.quaternion.clone(),goal:rig.quaternion.clone(),eye:camera.position.clone(),
        dest:h.point.clone().add(dir.setLength(Math.max(6,dir.length()*.33))),at:controls.target.clone(),center:h.point}
    $('info').hidden=true;schedule()
 }
 window.addEventListener('hashchange',()=>route(location.hash.slice(1),true))
}
async function start(){
 $('about').onclick=()=>$('notes').showModal()
 renderer=new T.WebGLRenderer({canvas,antialias:true,logarithmicDepthBuffer:true,alpha:true,powerPreference:'high-performance'})
 renderer.setPixelRatio(Math.min(devicePixelRatio*1.35,2))
 renderer.toneMapping=T.NeutralToneMapping
 renderer.toneMappingExposure=1.04
 renderer.shadowMap.enabled=true
 renderer.shadowMap.type=T.PCFSoftShadowMap
 scene=new T.Scene()
 env=studio()
 scene.environment=env.texture
 camera=new T.PerspectiveCamera(20,1,.12,1400)
 camera.position.set(0,0,140)
 controls=new OrbitControls(camera,canvas)
 controls.minDistance=4
 controls.maxDistance=780
 controls.zoomToCursor=true
 controls.addEventListener('change',schedule)
 controls.addEventListener('start',()=>{tween=null;interacting=true;clearTimeout(restTimer)})
 controls.addEventListener('end',()=>{restTimer=setTimeout(()=>{interacting=false;schedule()},130)})
 key=new T.DirectionalLight(0xfff7eb,2.45)
 key.castShadow=true
 key.shadow.mapSize.set(2048,2048)
 Object.assign(key.shadow.camera,{left:-47,right:47,top:47,bottom:-47,near:10,far:155})
 key.shadow.normalBias=.017
 key.shadow.bias=-.00005
 scene.add(key)
 const fill=new T.DirectionalLight(0xe3ecff,.48)
 fill.position.set(1,-1,2);scene.add(fill)
 rig=new T.Group()
 platform=new T.Group()
 platform.rotation.set(Math.PI/2,0,Math.PI,'ZXY')
 rig.add(platform);scene.add(rig)
 const soft=document.createElement('canvas')
 soft.width=1000;soft.height=420
 const ctx=soft.getContext('2d')
 ctx.filter='blur(24px)';ctx.fillRect(100,100,800,220)
 shadow=new T.Mesh(new T.PlaneGeometry(100,42),new T.MeshBasicMaterial({map:new T.CanvasTexture(soft),transparent:true,depthWrite:false,side:T.DoubleSide}))
 scene.add(shadow)
 const src=$('model')
 const buffer=Uint8Array.from(atob(src.textContent.trim()),c=>c.charCodeAt(0)).buffer
 src.remove()
 const gltf=await new GLTFLoader().parseAsync(buffer,'')
 model=gltf.scene
 model.scale.setScalar(1000)
 model.position.set(-40,-.4,11)
 platform.add(model)
 model.traverse(o=>{
   if(!o.isMesh)return
   o.castShadow=['controller','flash_a','flash_b','label','smd','back_label','board'].includes(o.userData.group)
   o.receiveShadow=true;o.original=o.material
   if(o.material.normalMap)o.material.normalMap.anisotropy=4
   parts.push(o)
 })
 internals=createInternals(rig,parts,ink)
 bind()
 bindInternals()
 appearance()
 lightAt(0);setSpread(0)
 fit()
 route(location.hash.slice(1)||'front',false)
 new ResizeObserver(resize).observe(stage)
 $('message').hidden=true
 window.addEventListener('pagehide',e=>{
   if(e.persisted)return
   cancelAnimationFrame(frame)
   internals.dispose()
   for(const obj of parts){
     obj.geometry.dispose()
     for(const tex of Object.values(obj.original))if(tex?.isTexture)tex.dispose()
     obj.original.dispose()
   }
   Object.values(ink).forEach(m=>m.dispose())
   shadow.geometry.dispose();shadow.material.dispose();env.dispose();key.shadow.dispose()
   controls.dispose();renderer.dispose()
 })
}
start().catch(error=>{
 console.error(error)
 $('message').innerHTML='无法载入 WebGL 模型。<a href="front.png">查看光追正面</a> · <a href="macro.png">查看微距</a>'
})
