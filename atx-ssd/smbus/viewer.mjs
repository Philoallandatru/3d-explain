import { HOST,TARGET,PEER,hex,bits,level,scenarios,makeTrace } from './protocol.mjs';
import { createScene } from './scene.mjs';

const $=id=>document.getElementById(id);
const choice=$('scenario'), pec=$('pec'), scrub=$('scrub'), waveform=$('wave');
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const spectrum={scl:['SCL','#82d8ff'],sda:['SDA','#ffcb73'],alert:['ALERT#','#f4a1b9']};
const actors=[[HOST,'主机 A'],[TARGET,'目标器件'],[PEER,'控制器 B']];
const actorName=actor=>actors.find(([id])=>id===actor)?.[1]??'—';
const driverName=mask=>actors.filter(([actor])=>actor&mask).map(([,name])=>name).join('、');
const el=(tag,text)=>Object.assign(document.createElement(tag),text===undefined?{}:{textContent:text});
const btn=(action,value,caption)=>{
  const button=el('button');button.type='button';button.append(el('strong',value),el('span',caption));
  button.addEventListener('click',action);return button;
};
const embedded=window.parent!==window&&new URLSearchParams(location.search).has('site');
const channel='nvmespec-workbench';
const origin=location.protocol==='file:'?'*':location.origin;
let trace,id,frameIndex,scene,frameId,deadline=0,playing=false,whole=false,waveLayout;
let fieldButtons=[],bitButtons=[],shownGroup=-1,shownBit=-1;

if(embedded)document.documentElement.dataset.siteView='smbus';
for(const groupName of new Set(Object.values(scenarios).map(item=>item.group))){
  const group=el('optgroup');group.label=groupName;
  for(const [key,item] of Object.entries(scenarios))if(item.group===groupName){
    const option=el('option',item.name);option.value=key;group.append(option);
  }
  choice.append(group);
}

function route() {
  const path=`${id}/${pec.checked?'pec':'plain'}/${frameIndex}`;
  if(location.hash!==`#${path}`)history.replaceState(null,'',`#${path}`);
  if(embedded)window.parent.postMessage({channel,type:'route',value:path},origin);
}

function openPath(path) {
  const [scenario,variant,position]=path.split('/');
  const name=Object.hasOwn(scenarios,scenario)?scenario:'read-word';
  pec.checked=variant!=='plain';
  const index=/^\d+$/.test(position??'')?Number(position):0;
  openScenario(name,index);
}

function openScenario(name,index=0) {
  pause(false);
  id=name;choice.value=name;
  trace=makeTrace(name,pec.checked);
  pec.disabled=Object.hasOwn(trace.scenario,'pec');
  pec.checked=trace.withPec;
  pec.title=trace.scenario.pec==='required'?'这个实验需要 PEC':pec.disabled?'此实验没有 PEC':'';
  shownGroup=-1;shownBit=-1;
  $('section-ref').textContent=trace.scenario.section;
  $('scenario-heading').textContent=trace.scenario.name;
  $('summary').textContent=trace.scenario.why;
  $('scope-caption').textContent=name==='timeout'?'低电平持续时间已压缩显示 · 标注为示例时刻':'电平示意 · 横轴为展开后的时钟阶段';
  const event={stretch:['定位时钟拉伸',frame=>frame.event==='stretch'],arbitration:['定位仲裁分歧',frame=>frame.sample&&frame.loss],
    timeout:['定位超时',frame=>frame.event==='timeout'],
    'pec-error':['定位 PEC 判定',frame=>frame.sample&&frame.bit===7&&Boolean(trace.groups[frame.group].pec)]}[name];
  const jump=$('jump-event');jump.hidden=!event;
  if(event){
    const index=trace.frames.findIndex(event[1]);
    jump.textContent=event[0];jump.onclick=()=>seek(index);
  }
  scrub.max=String(trace.frames.length-1);
  fieldButtons=trace.groups.map((group,i)=>{
    const button=btn(()=>seek(group.focus),group.kind==='byte'?'0x'+hex(group.value):group.label,
      group.kind==='byte'?`${group.label} · ${group.nack?'NACK':'ACK'}`:group.kind==='restart'?'Sr':group.kind==='idle'?'BUS FREE':`阶段 ${i+1}`);
    button.dataset.owner=group.owner===TARGET?'target':group.owner?'host':'';
    return button;
  });
  $('fields').replaceChildren(...fieldButtons);
  $('fields').scrollLeft=0;
  frameIndex=Math.max(0,Math.min(index,trace.frames.length-1));
  render();route();
}

function describe(frame,field) {
  if(field.kind!=='byte')return field.why;
  if(frame.event==='stretch')return '主机已释放 SCL，目标仍把它拉到低。主机观察实际线电平，等待低电平结束才继续采样。';
  if(frame.sample&&frame.loss)return '控制器 A 发送 1 时只能释放 SDA。控制器 B 在同一位拉低 SDA，A 读到 0 后退出数据驱动，B 继续。';
  if(frame.bit===8){
    if(!frame.sample)return `发送方 ${actorName(field.owner)} 交出 SDA。第九拍由接收方决定是否下拉。`;
    if(field.noResponse)return id==='arp'?'已分配的目标忽略本轮 Get UDID。第九拍无人下拉，主机结束枚举。':'主机释放 SDA 后，没有目标拉低这根线。第九拍读到 1，表示没有应答。';
    if(field.nack)return `接收方 ${actorName(field.receiver)} 释放 SDA，第九拍读到 1。这是读取结束时的 NACK。`;
    return `接收方 ${actorName(field.receiver)} 拉低 SDA，第九拍读到 0，表示 ACK。地址、命令和读回数据的 ACK 方向会随接收方变化。`;
  }
  if(field.corrupt&&frame.bit===7)return '本例把目标返回的低字节 b0 从 0 改为 1。随后收到的 PEC 仍来自目标原始数据，主机重算后会发现不匹配。';
  if(field.pec)return 'PEC 是发送方按报文中的字节顺序算出的 CRC-8。包含线上地址字节和 R/W 位，排除 START、重复 START、STOP 和 ACK/NACK。';
  if(field.address!==undefined){
    const action=frame.bit===7?(field.read?'R=1，接下来由目标发送数据。':'W=0，控制器写命令或数据。'):'地址从最高位开始发送，目标据此判断是否应答。';
    return `7 位地址 0x${hex(field.address)} 加上 R/W，组成线上字节 0x${hex(field.value)}。${action}`;
  }
  if(frame.phase==='时钟拉低')return '控制器先拉低 SCL。发送方保留上一位的 SDA，等低相位再设置新数据。';
  if(!frame.sample)return `${actorName(field.owner)} 在 SCL 低时设置 SDA。${frame.value?'这一位是 1，因此释放 SDA，由电阻拉高。':'这一位是 0，因此接通 SDA 到地的下拉开关。'}`;
  return `${actorName(field.owner)} 保持 SDA，接收方 ${actorName(field.receiver)} 在 SCL 高相位采样 ${level(frame.sda)}。下一位要等 SCL 降低后才能改变。`;
}

function renderBits(group,frame) {
  const row=$('bit-row');row.hidden=!group.bits.length;
  if(frame.group!==shownGroup){
    bitButtons=group.bits.map((index,i)=>{
      const value=i===8?(group.nack?'NACK':'ACK'):String(bits(group.value)[i]);
      return btn(()=>seek(index),value,i===8?'第 9 拍':`b${7-i}`);
    });
    row.replaceChildren(...bitButtons);row.scrollLeft=0;
    const current=fieldButtons[frame.group], container=$('fields');
    const left=current.offsetLeft-container.firstElementChild.offsetLeft;
    if(left<container.scrollLeft||left+current.offsetWidth>container.scrollLeft+container.clientWidth)
      container.scrollLeft=Math.max(0,left-container.clientWidth*.35);
    fieldButtons[shownGroup]?.removeAttribute('aria-current');current.setAttribute('aria-current','step');
    shownBit=-1;shownGroup=frame.group;
  }
  if(frame.bit!==shownBit){
    bitButtons[shownBit]?.removeAttribute('aria-current');
    bitButtons[frame.bit]?.setAttribute('aria-current','step');
    shownBit=frame.bit;
  }
}

function render() {
  const frame=trace.frames[frameIndex],group=trace.groups[frame.group];
  const lines=Object.entries(spectrum).filter(([key])=>key!=='alert'||id==='alert');
  $('signals').replaceChildren(...lines.map(([key,[label,color]])=>{
    const tag=el('span');tag.className='signal';tag.style.setProperty('--signal',color);
    tag.dataset.level=String(level(frame[key]));tag.append(el('span',label),el('strong',tag.dataset.level));return tag;
  }));
  $('drive').textContent=frame.sda?`SDA 下拉 · ${driverName(frame.sda)}`:'SDA 由上拉保持高';
  if(frame.event==='stretch'||id==='timeout'&&frame.scl===TARGET)$('drive').textContent='SCL 仍低 · 目标器件下拉';
  $('field-heading').textContent=group.kind==='byte'?`${group.label} · 0x${hex(group.value)}`:group.label;
  $('phase').textContent=frame.phase;
  $('reason').textContent=describe(frame,group);
  const rows=[['SCL 下拉',driverName(frame.scl)||'全部释放'],['SDA 下拉',driverName(frame.sda)||'全部释放']];
  if(group.kind==='byte')rows.push(['本拍角色',actorName(frame.actor)],['观测',frame.sample?`采样 ${level(frame.sda)}`:`总线 ${level(frame.sda)}`]);
  if(id==='alert')rows.push(['SMBALERT#',frame.alert?'低 · 告警':'高 · 释放']);
  $('state').replaceChildren(...rows.map(([term,value])=>{
    const cell=el('div');cell.append(el('dt',term),el('dd',value));return cell;
  }));
  const crc=$('crc');crc.hidden=!group.pec;
  if(group.pec){
    const {expected,value,input}=group.pec;
    const received=frame.bit===8||frame.bit===7&&frame.sample;
    crc.dataset.match=received?String(expected===value):'';
    const compared=received?` · 收到 ${hex(value)}`:'';
    crc.replaceChildren(el('strong',!received?'等待收齐 PEC':expected===value?'PEC 校验通过':'PEC 不匹配 · 丢弃数据'),
      el('code',`CRC-8 [${input.map(hex).join(' ')}] = ${hex(expected)}${compared}`));
  }
  renderBits(group,frame);
  scrub.value=String(frameIndex);
  scrub.setAttribute('aria-valuetext',`${group.label}，${frame.phase}，SCL ${level(frame.scl)}，SDA ${level(frame.sda)}`);
  $('progress').textContent=`字段 ${frame.group+1} / ${trace.groups.length}`;
  document.body.dataset.scenario=id;
  document.body.dataset.field=String(frame.group);
  document.body.dataset.phase=String(frameIndex);
  document.body.dataset.scl=String(level(frame.scl));
  document.body.dataset.sda=String(level(frame.sda));
  document.body.dataset.sample=String(Boolean(frame.sample));
  updateControls();drawWave();invalidate();
}

function drawWave() {
  const width=waveform.clientWidth, height=waveform.clientHeight;
  if(!trace||!width||!height)return;
  const dpr=Math.min(devicePixelRatio,2);
  if(waveform.width!==Math.round(width*dpr)||waveform.height!==Math.round(height*dpr)){
    waveform.width=Math.round(width*dpr);waveform.height=Math.round(height*dpr);
  }
  const ctx=waveform.getContext('2d');ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,width,height);
  const current=trace.frames[frameIndex],group=trace.groups[current.group];
  const start=whole?0:Math.max(0,group.start-2), end=whole?trace.frames.length-1:Math.min(trace.frames.length-1,group.end+2);
  const positions=[0];
  for(let i=start;i<=end;i++)positions.push(positions.at(-1)+Math.min(6,trace.frames[i].hold??1));
  const left=id==='alert'?74:57, plotWidth=width-left-10;
  const px=i=>left+positions[i-start]/positions.at(-1)*plotWidth;
  waveLayout={start,end,positions,left,plotWidth};
  const rows=Object.entries(spectrum).filter(([key])=>key!=='alert'||id==='alert'), rowHeight=height/rows.length;
  ctx.fillStyle='#f5d77d16';ctx.fillRect(px(frameIndex),0,Math.max(2,px(frameIndex+1)-px(frameIndex)),height);
  for(let index=start;index<=end;index++){
    const frame=trace.frames[index];
    if(index!==trace.groups[frame.group].start&&!(frame.sample&&!whole))continue;
    const x=px(index);ctx.strokeStyle=index===trace.groups[frame.group].start?'#5c6965':'#343f3d';
    ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,height);ctx.stroke();
  }
  for(const [row,[key,[label,color]]] of rows.entries()){
    const top=rowHeight*row, high=top+rowHeight*.27, low=top+rowHeight*.72;
    ctx.strokeStyle='#485350';ctx.lineWidth=1;
    ctx.beginPath();ctx.moveTo(0,top);ctx.lineTo(width,top);ctx.stroke();
    ctx.fillStyle=color;ctx.font='bold 13px Consolas, monospace';ctx.fillText(label,8,top+rowHeight*.60);
    ctx.fillStyle='#9aaca4';ctx.font='11px Consolas, monospace';
    ctx.fillText('1',left-12,high+4);ctx.fillText('0',left-12,low+4);
    ctx.strokeStyle=color;ctx.lineWidth=2;ctx.beginPath();
    let previous=trace.frames[start][key]?low:high;
    ctx.moveTo(px(start),previous);
    for(let index=start;index<=end;index++){
      const y=trace.frames[index][key]?low:high;
      if(previous!==y)ctx.lineTo(px(index),y);
      ctx.lineTo(px(index+1),y);previous=y;
    }
    ctx.stroke();
    const y=current[key]?low:high;
    ctx.fillStyle=color;ctx.beginPath();ctx.arc((px(frameIndex)+px(frameIndex+1))/2,y,3.2,0,Math.PI*2);ctx.fill();
  }
  const cursor=(px(frameIndex)+px(frameIndex+1))/2;
  ctx.strokeStyle='#f0ecd3b8';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(cursor,0);ctx.lineTo(cursor,height);ctx.stroke();
}

function updateControls() {
  $('prev').disabled=frameIndex<=0;$('next').disabled=frameIndex>=trace.frames.length-1;
  $('play').textContent=playing?'暂停':frameIndex===trace.frames.length-1?'重播':'播放';
  $('play').setAttribute('aria-pressed',String(playing));
}
function pause(report=true){
  playing=false;deadline=0;
  if(!trace)return;
  updateControls();invalidate();if(report)route();
}
function seek(index,report=true){
  pause(false);frameIndex=Math.min(trace.frames.length-1,Math.max(0,index));render();
  if(report)route();
}
function move(direction){
  const unit=$('unit').value, current=trace.frames[frameIndex],group=trace.groups[current.group];
  if(unit==='phase'){seek(frameIndex+direction);return;}
  if(unit==='bit'){
    const within=direction===1?group.bits.find(i=>i>frameIndex):group.bits.findLast(i=>i<frameIndex);
    if(within!==undefined){seek(within);return;}
  }
  const target=trace.groups[current.group+direction];
  seek(target?(unit==='bit'&&direction===-1?target.bits.at(-1)??target.focus:target.focus):direction===-1?0:trace.frames.length-1);
}
function invalidate(){
  if(!trace||frameId)return;
  frameId=requestAnimationFrame(time=>{
    frameId=0;
    if(playing&&time>=deadline){
      if(deadline&&frameIndex<trace.frames.length-1){frameIndex++;render();}
      if(frameIndex===trace.frames.length-1&&deadline){pause();}
      else{
        const frame=trace.frames[frameIndex], scale=Number($('speed').value);
        deadline=time+(frame.hold?frame.hold*145:frame.sample?115:66)/scale;
      }
    }
    scene?.render(trace.frames[frameIndex],{arbitration:id==='arbitration',alertLine:id==='alert',
      playing:playing&&!reduced.matches,time,instant:!playing||reduced.matches});
    if(playing)invalidate();
  });
}

let drag;
function waveSeek(event){
  if(!drag)return;
  const {start,end,positions,left,plotWidth}=drag, rect=waveform.getBoundingClientRect();
  const offset=(event.clientX-rect.left-left)/plotWidth*positions.at(-1);
  const step=positions.findIndex(position=>position>offset)-1;
  seek(offset>=positions.at(-1)?end:start+Math.max(0,step),false);
}
waveform.addEventListener('pointerdown',event=>{
  if(event.button!==0||!event.isPrimary||!waveLayout)return;
  drag=waveLayout;waveform.setPointerCapture(event.pointerId);waveSeek(event);
});
waveform.addEventListener('pointermove',waveSeek);
waveform.addEventListener('pointerup',waveSeek);
waveform.addEventListener('lostpointercapture',()=>{drag=undefined;route();});
new ResizeObserver(drawWave).observe(waveform);
scrub.addEventListener('input',()=>seek(Number(scrub.value),false));
scrub.addEventListener('change',route);
choice.addEventListener('change',()=>{
  if(pec.disabled)pec.checked=true;
  openScenario(choice.value);
});
pec.addEventListener('change',()=>openScenario(id));
$('prev').addEventListener('click',()=>move(-1));
$('next').addEventListener('click',()=>move(1));
$('play').addEventListener('click',()=>{
  if(playing){pause();return;}
  if(frameIndex===trace.frames.length-1)seek(0);
  playing=true;deadline=0;updateControls();invalidate();
});
for(const [key,enabled] of [['zoom-field',false],['zoom-all',true]])$(key).addEventListener('click',()=>{
  whole=enabled;$('zoom-field').setAttribute('aria-pressed',String(!whole));
  $('zoom-all').setAttribute('aria-pressed',String(whole));drawWave();
});
$('top').addEventListener('click',()=>scene?.reset(true));
$('reset').addEventListener('click',()=>scene?.reset());
addEventListener('hashchange',()=>openPath(location.hash.slice(1)));
if(embedded)addEventListener('message',event=>{
  if(event.source!==window.parent||(origin!=='*'&&event.origin!==origin)||event.data?.channel!==channel)return;
  if(event.data.type==='navigate'&&typeof event.data.value==='string')openPath(event.data.value);
  else if(event.data.type==='visibility'&&!event.data.value&&playing)pause();
});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&playing)pause();});
try{scene=createScene($('model'),invalidate);}
catch(error){$('render-message').hidden=false;for(const key of ['top','reset'])$(key).disabled=true;console.warn(error);}
if(embedded)window.parent.postMessage({channel,type:'ready'},origin);
openPath(location.hash.slice(1));
