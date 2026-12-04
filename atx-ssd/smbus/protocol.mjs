export const HOST=1, TARGET=2, PEER=4;
export const hex=value=>value.toString(16).padStart(2,'0').toUpperCase();
export const bits=value=>Array.from({length:8},(_,index)=>(value>>(7-index))&1);
export const level=mask=>mask?0:1;

export function crc8(bytes) {
  let crc=0;
  for(const byte of bytes){
    crc^=byte;
    for(let bit=0;bit<8;bit++)crc=((crc<<1)^(crc&0x80?0x07:0))&0xff;
  }
  return crc;
}

const command=0x12, address=0x48, payload=[0x34,0x12,0x56,0x78,0x9a,0xbc,0xde,0xf0];
const byte=(label,value,owner=HOST,extra={})=>({kind:'byte',label,value,owner,...extra});
const targetAddress=(id,read=false,owner=HOST)=>byte(read?'地址 + R':'地址 + W',(id<<1)|Number(read),owner,{address:id,read});
const ctl=(kind,label,why)=>({kind,label,why});
const start=()=>ctl('start','START','SCL 已为高时，发起方将 SDA 从高拉到低，所有监听者开始识别地址。');
const restart=()=>ctl('restart','重复 START','控制器先在 SCL 低时释放 SDA，再等 SCL 回高，最后拉低 SDA。总线没有经过 STOP，控制器继续占用总线。');
const stop=()=>ctl('stop','STOP','SCL 已为高时，控制器释放 SDA。SDA 随上拉从低变高，这才形成 STOP。');
const idle=()=>ctl('idle','总线空闲','两根线都被释放，通过各自的上拉电阻回到高电平。控制器可以开始事务。');
const data=(values,owner,labels)=>values.map((value,i)=>byte(labels?.[i]??`数据 ${i+1}`,value,owner));
const cmd=(value=command,label='命令码')=>byte(label,value);

const read=(size,block=false)=>[
  targetAddress(address),cmd(),restart(),targetAddress(address,true),
  ...(block?[byte('字节计数',size,TARGET)]:[]),
  ...data(payload.slice(0,size),TARGET,size===2&&!block?['低字节','高字节']:undefined),
];
const write=(size,block=false)=>[
  targetAddress(address),cmd(),...(block?[byte('字节计数',size)]:[]),
  ...data(payload.slice(0,size),HOST,size===2&&!block?['低字节','高字节']:undefined),
];

export const scenarios={
  electrical:{name:'开漏与上拉',group:'电气与异常',section:'§4 · §5.1',pec:false,why:'同一根 SDA 接到多个开漏输出。任意开关接通到地，整根线就为低。直到最后一个器件释放，上拉电阻才把线抬高。'},
  'read-word':{name:'Read Word · 读 16 位',group:'基本事务',section:'§6.5.5',why:'先写命令以选中寄存器，再用重复 START 切换读方向。目标先发低字节 0x34，再发高字节 0x12，组合成 0x1234。',fields:()=>read(2)},
  'write-word':{name:'Write Word · 写 16 位',group:'基本事务',section:'§6.5.4',why:'控制器一路发送地址、命令和数据。先发低字节，再发高字节。每个字节后由目标在第九拍应答。',fields:()=>write(2)},
  'read-byte':{name:'Read Byte · 带命令读',group:'基本事务',section:'§6.5.5',why:'先写命令、再重复 START 并读回一个字节。它适合明确选择寄存器。',fields:()=>read(1)},
  'write-byte':{name:'Write Byte · 带命令写',group:'基本事务',section:'§6.5.4',why:'命令选择需要写入的位置，随后发一个字节。命令和数据各有一个 ACK 位。',fields:()=>write(1)},
  'send-byte':{name:'Send Byte · 直接发 1 字节',group:'基本事务',section:'§6.5.2',why:'地址和写方向之后只有一个字节，其含义由目标定义。',fields:()=>[targetAddress(address),byte('发送字节',command)]},
  'receive-byte':{name:'Receive Byte · 直接读 1 字节',group:'基本事务',section:'§6.5.3',why:'地址阶段直接置 R=1，目标从约定的位置返回一个字节。',fields:()=>[targetAddress(address,true),byte('返回字节',payload[0],TARGET)]},
  quick:{name:'Quick Command · 只发地址',group:'基本事务',section:'§6.5.1',why:'R/W 位本身承载一位设备定义的命令。地址应答后立即 STOP。',pec:false,fields:()=>[targetAddress(address)]},
  'block-read':{name:'Block Read · 读数据块',group:'块与组合事务',section:'§6.5.7',why:'目标先给出字节计数 N，再发 N 个数据字节。3.3.1 单次 Block Read 上限 255 字节，计数不含 PEC。',fields:()=>read(3,true)},
  'block-write':{name:'Block Write · 写数据块',group:'块与组合事务',section:'§6.5.7',why:'控制器先给出 N，再发 N 个数据字节。3.3.1 单次 Block Write 上限 255 字节，允许零字节。',fields:()=>write(3,true)},
  process:{name:'Process Call · 写入后读取',group:'块与组合事务',section:'§6.5.6',why:'先给目标一个 16 位参数，再在同一事务中读取 16 位响应。PEC 如果启用，会覆盖两个方向的字节。',fields:()=>[...write(2),restart(),targetAddress(address,true),...data(payload.slice(2,4),TARGET,['返回低字节','返回高字节'])]},
  'block-process':{name:'Block Write / Read Process Call',group:'块与组合事务',section:'§6.5.8',why:'两个方向各有一个字节计数。M、N 可为零，两段数据字节的总量不得超过 255。',fields:()=>[...write(2,true),restart(),targetAddress(address,true),byte('读计数',3,TARGET),...data(payload.slice(2,5),TARGET)]},
  ...Object.fromEntries([32,64].flatMap(size=>['read','write'].map(op=>[`${op}-${size}`,{
    name:`${op==='read'?'Read':'Write'} ${size} · 固定 ${size/8} 字节`,group:'块与组合事务',section:op==='read'?(size===32?'§6.5.11':'§6.5.13'):(size===32?'§6.5.10':'§6.5.12'),
    why:`固定传 ${size/8} 字节，从最低有效字节开始。高位未使用的位补零。`,fields:()=>op==='read'?read(size/8):write(size/8),
  }]))),
  stretch:{name:'时钟拉伸 · 目标稍等',group:'电气与异常',section:'§5.3.3',why:'目标在 SCL 低期间接管下拉。控制器释放自身时钟输出后仍读到低，暂停采样，直到目标放开。',fields:()=>read(2)},
  timeout:{name:'时钟低超时 · 中止事务',group:'电气与异常',section:'§4.2.2 · 表 2',pec:false,why:'规范的单次 SCL 低超时检测窗口为 25–35 ms。示例在 30 ms 检测，目标直到 35 ms 才松手，控制器得以生成 STOP。'},
  arbitration:{name:'多控制器仲裁 · 0 胜出',group:'电气与异常',section:'§5.3.1–5.3.2',pec:false,why:'A 要发 1 而实际读到 0，立即退出 SDA 驱动。B 保留继续传送的权利。示例两个控制器的名义位时钟相同。'},
  nack:{name:'地址无应答 · SDA 保持高',group:'电气与异常',section:'§5.2 · §6.2',pec:false,why:'控制器在第九拍释放 SDA。没有目标应答，线上仍为高，控制器结束此次尝试。'},
  'pec-error':{name:'PEC 错误 · 翻转数据位',group:'电气与异常',section:'§6.4',why:'把返回低字节的 b0 从 0 改成 1。目标随包发出的 PEC 保持原值，主机用收到的字节重新算 CRC-8，发现不符并丢弃。',pec:'required',fields:()=>read(2)},
  alert:{name:'SMBALERT# / ARA · 目标告警',group:'管理扩展',section:'附录 A.2',why:'目标先拉低独立的 SMBALERT#，主机再读保留地址 0x0C（ARA）。响应字节的高七位给出告警设备地址。本例一个目标告警。'},
  notify:{name:'Host Notify · 设备主动通知',group:'管理扩展',section:'§6.5.9',why:'设备临时担任控制器，向主机的 7 位地址 0x08 写入源设备地址字段、状态低字节和高字节。此协议没有 PEC。',pec:false,controller:TARGET,fields:()=>[targetAddress(0x08,false,TARGET),byte('源设备地址',address<<1,TARGET),...data([1,0],TARGET,['状态低字节','状态高字节'])]},
  arp:{name:'ARP · 识别并分配地址',group:'管理扩展',section:'§6.6.3',why:'用默认地址 0x61 执行 Prepare to ARP、Get UDID 和 Assign Address。示例只有一台可分配设备，所有 ARP 报文都带 PEC。',pec:'required'},
};

function packet(fields,controller,withPec,corrupt=false) {
  const original=fields.filter(field=>field.kind==='byte').map(field=>field.value);
  const bytes=fields.map(field=>corrupt&&field.label==='低字节'?{...field,value:field.value^1,corrupt:true}:field);
  let last=bytes.findLast(field=>field.kind==='byte');
  if(withPec){
    const value=crc8(original), input=bytes.filter(field=>field.kind==='byte').map(field=>field.value);
    last=byte('PEC',value,last.owner,{pec:{input,expected:crc8(input),value}});
    bytes.push(last);
  }
  return bytes.map(field=>{
    if(field.kind!=='byte')return field;
    const receiver=field.owner===TARGET?HOST:TARGET;
    const nack=Boolean(field.noResponse||(field===last&&field.owner!==controller));
    return {...field,receiver,nack};
  });
}

export function makeTrace(id,pecEnabled=true) {
  const scenario=scenarios[id], controller=scenario.controller??HOST;
  const withPec=scenario.pec==='required'||(scenario.pec!==false&&pecEnabled);
  const groups=[],frames=[];
  let scl=0,sda=0,alert=0;
  function push(phase,delta={},extra={}){
    scl=delta.scl??scl;sda=delta.sda??sda;alert=delta.alert??alert;
    frames.push({group:groups.length-1,scl,sda,alert,phase,...extra});
  }
  function add(field,clock=controller){
    const group={...field,clock,start:frames.length,bits:[]};groups.push(group);
    const frame=push;
    switch(field.kind){
      case 'byte': {
        const values=bits(field.value);
        values.push(Number(field.nack));
        for(const [i,value] of values.entries()){
          const actor=i===8?field.receiver:field.owner;
          const digital=(!value?actor:0)|(field.peerValue!==undefined&&i<8&&i<=field.lossBit&&!bits(field.peerValue)[i]?HOST:0);
          const extra={bit:i,actor,value,loss:i===field.lossBit};
          const clockDrivers=field.lossBit!==undefined&&i<=field.lossBit?clock|HOST:clock;
          frame('时钟拉低',{scl:clockDrivers},extra);
          frame('发送方设置 SDA',{sda:digital},extra);
          if(i===0&&field.stretch){
            frame('目标接手下拉',{scl:clock|TARGET},extra);
            frame('目标延长 SCL 低电平',{scl:TARGET},{...extra,event:'stretch',hold:7});
          }
          group.bits.push(frames.length);
          frame(i===8?'第九拍 · 接收方应答':'SCL 高 · 采样',{scl:0},{...extra,sample:true});
        }
        break;
      }
      case 'start':
        frame('SCL 高 · SDA 下降',{scl:0,sda:clock},{event:'start'});break;
      case 'restart':
        frame('SCL 降低',{scl:clock});frame('SDA 释放',{sda:0});frame('等 SCL 回高',{scl:0});
        frame('SCL 高 · SDA 下降',{sda:clock},{event:'restart'});break;
      case 'stop':
        if(!field.prepared){
          frame('SCL 降低',{scl:clock});frame('SDA 先为低',{sda:clock});frame('等 SCL 回高',{scl:0});
        }
        frame('SCL 高 · SDA 上升',{sda:0},{event:'stop'});break;
      default:
        frame(field.label,field.lines??{scl:0,sda:0},{event:field.kind,hold:field.hold});
    }
    group.end=frames.length-1;
    group.focus=group.bits[0]??group.end;
  }
  const exchange=(fields,options={})=>{
    if(groups.at(-1)?.kind==='stop')add(idle());
    add(start(),options.clock);
    for(const field of packet(fields,options.clock??controller,options.pec??withPec,options.corrupt))add(field,options.clock);
    if(options.beforeStop)add(options.beforeStop);
    add(stop(),options.clock);
  };

  add(id==='electrical'?{...idle(),label:'两端释放'}:idle());
  switch(id){
    case 'electrical':
      for(const [label,sda,why] of [
        ['主机拉低',HOST,'主机的开漏开关接通。电流由上拉电源经过电阻流到地，SDA 被拉到低。'],
        ['两端拉低',HOST|TARGET,'两个下拉开关可以同时导通。它们都只接地，线上仍是同一个低电平。'],
        ['主机先释放',TARGET,'主机已放开 SDA，但目标仍接地，所以上拉电阻拉不高这根线。'],
        ['最后一端释放',0,'所有下拉都关断，上拉电阻给总线电容充电，SDA 回到高。实际边沿取决于上拉电阻和总线电容。'],
      ])add({kind:'circuit',label,why,lines:{scl:0,sda},hold:5});
      break;
    case 'arbitration':
      add(start(),HOST|PEER);
      for(const field of packet([
        {...targetAddress(address,false,PEER),peerValue:0x98,lossBit:4},byte('胜方命令',command,PEER),
      ],PEER,false))add(field,PEER);
      add(stop(),PEER);break;
    case 'nack':
      exchange([{...targetAddress(0x49),noResponse:true}],{pec:false});break;
    case 'timeout':
      add(start());
      add({kind:'clock-low',label:'开始时钟低区间',why:'主机先拉低时钟，目标在低电平期间接管下拉。',lines:{scl:HOST|TARGET,sda:HOST}});
      add({kind:'timeout',label:'SCL 持续低 · 30 ms',why:'目标异常持续拉低 SCL，主机释放但读到低。示例主机在 30 ms 检测超时并放弃未完成的字节。',lines:{scl:TARGET,sda:HOST},hold:8});
      add({kind:'recover',label:'35 ms · 目标释放 SCL',why:'本例故障消失，主机仍让 SDA 保持低。SCL 已回高，下一步释放 SDA 才能形成 STOP。',lines:{scl:0,sda:HOST},hold:4});
      add({...stop(),prepared:true});break;
    case 'alert':
      add({kind:'alert',label:'SMBALERT# 拉低',why:'目标通过独立的开漏告警线把主机叫醒，此时还没有发 SMBus 数据。',lines:{scl:0,sda:0,alert:TARGET},hold:5});
      exchange([targetAddress(0x0c,true),byte('告警设备地址',address<<1,TARGET)],{
        beforeStop:{kind:'alert',label:'目标撤销告警',why:'已被识别的设备收到结束读取的 NACK 后释放告警线。如果其他设备仍拉低，主机继续读 ARA。',lines:{alert:0,scl:0,sda:0}},
      });break;
    case 'arp': {
      const udid=[0x81,0x10,0x12,0x34,0x56,0x78,0,1,0,2,0,3,0xde,0xad,0xbe,0xef];
      const udidFields=owner=>data(udid,owner,udid.map((_,i)=>'UDID '+(15-i)));
      exchange([targetAddress(0x61),cmd(1,'Prepare to ARP')]);
      exchange([targetAddress(0x61),cmd(3,'Get UDID'),restart(),targetAddress(0x61,true),byte('计数 · 17',17,TARGET),...udidFields(TARGET),byte('当前地址无效',0xff,TARGET)]);
      exchange([targetAddress(0x61),cmd(4,'Assign Address'),byte('计数 · 17',17),...udidFields(HOST),byte('分配地址 0x48',address<<1)]);
      add({kind:'result',label:'地址 0x48 生效',why:'UDID 完整匹配的目标接受新地址并设置 AR、AV 两个标志，主机现在可以用 0x48 寻址。'});
      exchange([targetAddress(0x61),{...cmd(3,'再次 Get UDID'),noResponse:true}],{pec:false});break;
    }
    default: {
      const fields=scenario.fields();
      if(id==='stretch')fields.find(f=>f.owner===TARGET).stretch=true;
      exchange(fields,{corrupt:id==='pec-error'});
    }
  }
  return {scenario,controller,withPec,groups,frames};
}
