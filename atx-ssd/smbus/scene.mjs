import * as T from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { HOST, TARGET, PEER } from './protocol.mjs';

const colors={scl:'#82d8ff',sda:'#ffcb73',alert:'#f4a1b9'};
const zones=[['scl',-.95],['sda',1.05],['alert',2.75]];
const V=(x,y,z)=>new T.Vector3(x,y,z);
const metal=new T.MeshStandardMaterial({color:'#ac9672',roughness:.4,metalness:.66});
const terminal=new T.MeshStandardMaterial({color:'#333b3c',roughness:.65});
const metalDark=new T.MeshStandardMaterial({color:'#545b5b',roughness:.42,metalness:.62});
const uppercase={scl:'SCL',sda:'SDA',alert:'SMBALERT#'};
const ink=color=>new T.MeshBasicMaterial({color,toneMapped:false});

function box(parent,width,height,depth,material,x,y,z){
  const mesh=new T.Mesh(new T.BoxGeometry(width,height,depth),material);
  mesh.position.set(x,y,z);parent.add(mesh);return mesh;
}

const cylinder=new T.CylinderGeometry(1,1,1,10);
function pipe(root,a,b,radius,material){
  const part=new T.Mesh(cylinder,material), delta=b.clone().sub(a);
  part.position.copy(a).lerp(b,.5);
  part.quaternion.setFromUnitVectors(V(0,1,0),delta.clone().normalize());
  part.scale.set(radius,delta.length(),radius);
  root.add(part);return part;
}

function label(parent,text,x,y,z,{color='#edece1',size=1.3,fill='#172023',outline='#5b6b6b'}={}){
  const canvas=document.createElement('canvas'),context=canvas.getContext('2d');
  context.font='bold 38px Segoe UI, Microsoft YaHei, sans-serif';
  canvas.width=Math.ceil(context.measureText(text).width)+30;canvas.height=62;
  context.fillStyle=fill;context.fillRect(0,0,canvas.width,62);
  context.strokeStyle=outline;context.lineWidth=3;context.strokeRect(1.5,1.5,canvas.width-3,59);
  context.font='bold 38px Segoe UI, Microsoft YaHei, sans-serif';context.fillStyle=color;
  context.textAlign='center';context.textBaseline='middle';context.fillText(text,canvas.width/2,31);
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;
  const sprite=new T.Sprite(new T.SpriteMaterial({map,depthTest:false,toneMapped:false}));
  sprite.scale.set(size*canvas.width/165,size*62/165,1);sprite.position.set(x,y,z);
  sprite.renderOrder=6;parent.add(sprite);return sprite;
}

function chip(parent,x,z,title,tone,depth=2.05){
  const shell=new T.MeshStandardMaterial({color:'#242a2e',roughness:.68,emissive:tone,emissiveIntensity:.07});
  box(parent,2.4,.26,depth,metalDark,x,.33,z);
  box(parent,2.22,.37,depth-.15,shell,x,.55,z);
  for(const side of [-1,1])for(let pin=0;pin<9;pin++){
    const pz=z+(pin-4)*(depth-.36)/9;
    box(parent,.23,.085,.075,metal,x+side*1.2,.30,pz);
  }
  box(parent,.18,.018,.18,metal,x-.83,.745,z-.6);
  label(parent,title,x,1.28,z,{color:tone,size:1.33});
  return {shell};
}

function drain(root,x,z,busWire){
  const material=ink('#596666');
  pipe(root,V(x,.88,z),V(x,.60,z),.046,busWire);
  pipe(root,V(x,.13,z),V(x,.33,z),.042,material);
  for(const [y,w] of [[.13,.29],[.071,.19],[.012,.10]])
    pipe(root,V(x-w/2,y,z),V(x+w/2,y,z),.022,material);
  box(root,.26,.16,.30,terminal,x,.46,z+.23);
  const pivot=new T.Group();pivot.position.set(x,.33,z);root.add(pivot);
  pipe(pivot,V(0,0,0),V(0,.27,0),.043,material);
  const contact=new T.Mesh(new T.SphereGeometry(.081,12,8),material);
  contact.position.set(x,.60,z);root.add(contact);
  return {material,pivot,tip:V(x,.33,z)};
}

function pullUp(root,z,wire,color,id){
  const x=0;
  pipe(root,V(x,.88,z),V(x,1.27,z),.041,wire);
  pipe(root,V(x,1.84,z),V(x,2.15,z),.041,metal);
  const casing=new T.MeshStandardMaterial({color:id==='alert'?'#75634c':'#b58b56',roughness:.46});
  pipe(root,V(x,1.23,z),V(x,1.88,z),.102,casing);
  for(const [y,tone] of [[1.37,'#4c3228'],[1.48,'#56353a'],[1.59,'#322f34'],[1.76,'#c5aa64']])
    pipe(root,V(x,y,z),V(x,y+.04,z),.105,new T.MeshStandardMaterial({color:tone,roughness:.5}));
  const rail=new T.Mesh(new T.SphereGeometry(.08,12,8),ink('#f3db9c'));
  rail.position.set(x,2.15,z);root.add(rail);
  label(root,`RPU · ${uppercase[id]}`,-.68,2.36,z,{color,size:.91});
  return V(x,2.13,z);
}

export function createScene(canvas,invalidate){
  const renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true,powerPreference:'low-power'});
  renderer.setPixelRatio(Math.min(window.devicePixelRatio,1.6));
  renderer.outputColorSpace=T.SRGBColorSpace;
  const scene=new T.Scene();
  scene.add(new T.HemisphereLight('#e8f4fd','#6b786b',2.3));
  const light=new T.DirectionalLight('#fff0d3',2.35);light.position.set(-5,12,2);scene.add(light);
  const edge=new T.DirectionalLight('#8cd6ff',1.2);edge.position.set(4,3,-8);scene.add(edge);
  const camera=new T.OrthographicCamera(-8,8,5,-5,.1,100);
  const controls=new OrbitControls(camera,canvas);
  controls.enablePan=false;controls.minZoom=.75;controls.maxZoom=2.5;
  controls.maxPolarAngle=Math.PI/2-.055;controls.minPolarAngle=.07;
  controls.addEventListener('change',invalidate);
  const base=new T.Group();scene.add(base);
  const pcb=new T.MeshStandardMaterial({color:'#154a44',roughness:.75,metalness:.06});
  box(base,15.7,.22,8.4,pcb,0,-.14,0);
  box(base,15.7,.065,8.4,metalDark,0,-.28,0);
  for(const x of [-7.43,7.43])for(const z of [-3.72,3.72]){
    const ring=new T.Mesh(new T.TorusGeometry(.18,.04,8,20),metal);ring.rotation.x=-Math.PI/2;
    ring.position.set(x,-.018,z);base.add(ring);
  }
  const print=new T.MeshStandardMaterial({color:'#6a9686',roughness:.86});
  for(const z of [-3.46,3.46])box(base,13.7,.009,.018,print,0,-.02,z);
  for(const x of [-6.9,6.9])box(base,.018,.009,6.9,print,x,-.02,0);
  const host=chip(base,-5.24,-.18,'主机 A','#a8ddf3');
  const target=chip(base,5.24,-.18,'目标器件','#ecd29c');
  const peerRoot=new T.Group();base.add(peerRoot);
  const peer=chip(peerRoot,-4.40,3.12,'控制器 B','#b9dfa9',.92);
  pipe(base,V(0,2.15,-1.86),V(0,2.15,1.05),.038,metal);
  label(base,'3.3 V 上拉',.72,2.55,-1.58,{color:'#f8df9c',size:1.02});
  const paths=new Map();
  for(const [id,z] of zones){
    const root=new T.Group();base.add(root);
    const color=colors[id], wire=ink(color);
    pipe(root,V(-4.01,.88,z),V(4.01,.88,z),.065,wire);
    for(const x of [-4.03,4.03])pipe(root,V(x,.88,z),V(x*1.012,.58,z),.047,wire);
    const source=pullUp(root,z,wire,color,id);
    if(id==='alert')pipe(root,V(0,2.15,1.05),V(0,2.15,z),.038,metal);
    const railHeight=1.98;
    box(root,.21,.15,.38,metalDark,1.30,.15,z);
    pipe(root,V(1.30,.88,z),V(1.30,.229,z),.028,wire);
    if(id==='sda')label(root,'C₍BUS₎',1.35,.25,z+.28,{color:'#c3d0c7',size:.67});
    const sinks={
      [HOST]:drain(root,-3.47,z,wire),[TARGET]:drain(root,3.47,z,wire),
    };
    if(id!=='alert'){
      const branch=new T.Group();peerRoot.add(branch);
      const joinX=id==='scl'?-2.05:-2.56, endZ=id==='scl'?3.0:3.57;
      const pivot=V(joinX,.88,z),corner=V(joinX,.88,endZ),end=V(-3.42,.88,endZ);
      pipe(branch,pivot,corner,.043,wire);pipe(branch,corner,end,.043,wire);
      sinks[PEER]=drain(branch,-3.42,endZ,wire);
      sinks[PEER].route=[V(0,.88,z),pivot,corner,end,sinks[PEER].tip];
    }
    const pulseMaterial=ink(color);
    for(const [actor,sink] of Object.entries(sinks)){
      const pulse=new T.Mesh(new T.SphereGeometry(.095,10,8),pulseMaterial);root.add(pulse);
      sink.pulse=pulse;sink.actor=Number(actor);
      const points=[source,V(0,railHeight,z),...(sink.route??[V(0,.88,z),V(sink.tip.x,.88,z),sink.tip]),
        V(sink.tip.x,.13,sink.tip.z)];
      sink.path=new T.CurvePath();
      for(let i=1;i<points.length;i++)sink.path.add(new T.LineCurve3(points[i-1],points[i]));
    }
    paths.set(id,{root,wire,sinks,color});
  }

  function render(frame,{arbitration,alertLine,playing,time,instant}={}){
    peerRoot.visible=arbitration;
    for(const [id,path] of paths){
      const visible=id!=='alert'||alertLine;
      path.root.visible=visible;
      if(!visible)continue;
      const mask=frame[id];
      path.wire.color.set(path.color).multiplyScalar(mask ? .58 : 1);
      for(const {actor,material,pivot,pulse,path:current} of Object.values(path.sinks)){
        const closed=Boolean(mask&actor);
        const angle=closed?0:-.68;
        pivot.rotation.z=instant?angle:T.MathUtils.lerp(pivot.rotation.z,angle,.38);
        material.color.set(closed?path.color:'#75817e');
        pulse.visible=Boolean(playing&&closed&&(actor!==PEER||arbitration));
        if(pulse.visible)pulse.position.copy(current.getPoint((time*.00088+actor*.18)%1));
      }
    }
    for(const [actor,part] of [[HOST,host],[TARGET,target],[PEER,peer]]){
      const driving=(frame.scl|frame.sda|frame.alert)&actor;
      part.shell.emissiveIntensity=frame.actor===actor ? .34 : driving ? .14 : .04;
    }
    renderer.render(scene,camera);
  }
  function reset(top=false){
    camera.position.copy(top?V(0,16,.01):V(4.0,11,15));
    controls.target.set(0,.61,0);camera.zoom=1;camera.updateProjectionMatrix();controls.update();
  }
  function resize(){
    const {clientWidth:width,clientHeight:height}=canvas;
    if(!width||!height)return;
    const aspect=width/height, halfHeight=Math.max(4.45,9.15/aspect);
    Object.assign(camera,{left:-halfHeight*aspect,right:halfHeight*aspect,top:halfHeight,bottom:-halfHeight});
    camera.updateProjectionMatrix();renderer.setSize(width,height,false);invalidate();
  }
  canvas.addEventListener('keydown',event=>{
    if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','+','=','-'].includes(event.key))return;
    event.preventDefault();
    if(['+','=','-'].includes(event.key)){
      camera.zoom=T.MathUtils.clamp(camera.zoom*(event.key==='-'?.91:1.1),.75,2.5);
      camera.updateProjectionMatrix();
    }else{
      const orbit=new T.Spherical().setFromVector3(camera.position.clone().sub(controls.target));
      const offset=event.shiftKey?.28:.11;
      if(['ArrowLeft','ArrowRight'].includes(event.key))orbit.theta+=event.key==='ArrowLeft'?-offset:offset;
      else orbit.phi=T.MathUtils.clamp(orbit.phi+(event.key==='ArrowUp'?-offset:offset),.07,controls.maxPolarAngle);
      camera.position.copy(controls.target).add(new T.Vector3().setFromSpherical(orbit));
    }
    controls.update();invalidate();
  });
  new ResizeObserver(resize).observe(canvas);
  reset();resize();
  return {render,reset};
}
