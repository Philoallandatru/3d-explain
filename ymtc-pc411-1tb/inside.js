import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

// Rig axes before the viewing rotation: right = insertion end, up = far edge, z = component side.
// Distances here are for the separated display only. Package anchors come from the actual GLB.
const clamp=T.MathUtils.clamp
const ramp=(t,lo,hi)=>{const u=clamp((t-lo)/(hi-lo),0,1);return u*u*(3-2*u)}
const v=(...xyz)=>new T.Vector3(...xyz)
const L={
 bga:['BGA 焊球','焊球把封装接到 PCB 的焊盘，形成电气和机械连接。','把连接点铺在整个底面，可以在有限的封装面积里容纳更多连接。'],
 carrier:['封装载板','金属走线和过孔把密集的芯片连接分散到较疏的 BGA 球位。','硅片与主板能加工的线宽、间距不同，载板在两种尺度之间转接。'],
 bump:['倒装凸点示例','这里假设逻辑裸片有源面朝下，铜柱和焊料连接到载板。上方透视显示功能分区。','短而密的互连有助于减小寄生电感。实际封装互连方式待核。'],
 phy:['PCIe PHY','物理层恢复时钟，接收串行比特并转换成片内并行数据，发送方向反过来。','先可靠地收发高速电信号，上层才能处理事务和命令。'],
 dma:['NVMe 与 DMA','主控按主机提供的数据指针搬运数据，管理提交和完成队列。','让主机 CPU 不必逐字节复制读写负载。'],
 core:['控制核心与 FTL','固件把主机的逻辑地址映射到闪存里的物理位置，并调度空闲页。','NAND 通常按页编程、按块擦除，更新需要重新安排写入位置。'],
 ram:['片内 SRAM','片内存储暂存队列状态、热映射和数据。PC411 还支持借用主机内存的 HMB。','频繁访问的状态靠近处理逻辑，可以减少等待。HMB 位于主机内存。'],
 ecc:['ECC 引擎','写入时生成冗余校验信息，读取时用这些信息检测并纠正一定范围的位错误。','存储单元的阈值分布会受磨损和时间影响，读取结果可能出错。'],
 channel:['四通道闪存接口','四组接口示意主控向闪存发送指令、地址，传输数据和状态。','多个通道可以并行服务不同目标。通道数不等于封装数量。'],
 stack:['裸片堆叠示例','同一个塑封里可以叠放多枚 NAND 裸片。此处画四片作解释，实际数量未知。','垂直叠放能在相同 PCB 面积上装入更多存储单元。'],
 wire:['键合线示例','弧形金属线把错层裸片边缘的焊盘接到封装载板。展开时曲线随间距变化。','错开边缘可给焊线工具留出空间。线弧、线材与数量没有实测。'],
 adhesive:['固晶胶膜','薄膜将相邻裸片固定。展示中的层间空气间隙用于观察。','让薄硅片在封装过程中保持相对位置。'],
 array:['NAND 存储阵列','字线控制竖直存储串的各层单元，信息以不同阈值电压范围表示。','堆叠更多单元能提高单位平面面积上的容量。'],
 bond:['晶圆键合界面','阵列与外围逻辑分别加工后对准，通过密集垂直互连结合成一枚裸片。','两侧可以选择各自适合的工艺，也能减少外围电路占用的平面面积。'],
 cmos:['CMOS 外围电路','外围逻辑负责行列选择、感测、页缓冲和数据接口。图中将上方的逻辑层与下方的阵列分开展示。','微弱的存储串电流需要先判读并锁存，才能通过接口稳定传输。'],
 source:['公共源线','多根 NAND 串在源端汇合，选通后形成从位线穿过存储串的电流路径。','感测电路要靠完整的导电路径区分单元是否导通。'],
 gate:['堆叠字线','一层导体连接同一高度的一组单元，阶梯引出不同高度的字线接点。','逐层引出使行译码器能单独控制目标层。图中仅抽取八层。'],
 trap:['电荷俘获层','从沟道向外依次为隧穿介质、俘获层和阻挡介质。俘获的电荷改变单元的开启电压。前排切开一部分方便观察。','断电后仍能保留阈值状态，构成非易失存储。'],
 string:['垂直沟道','同一根竖直沟道贯穿多层字线，构成串联的存储单元。','读取时给未选层通过电压，让目标层决定这条串是否导通。'],
 select:['选中字线','选中层施加读参考电压，比较不同参考下的导通状态。图中用金色标示选中层。','多个阈值区间可编码多个比特。单条字线与主机的 4 KiB 请求没有固定一一关系。'],
 bit:['位线与感测','位线连接选通的存储串，感测结果被锁存到页缓冲，再分批送往主控。','并行判读许多列比逐个单元外传更有效。这里省略选择栅和偏置网络。'],
 top:['外层与阻焊','顶层器件随板面抬升，露出下面的叠层。以六个导电层为例。','阻焊层隔离不需要焊接的区域，焊盘、触点等位置留出开窗。'],
 ground:['接地参考面','连续铜面靠近信号层，为高频返回电流提供路径。','缩小回路面积有助于减少串扰和辐射。开孔处需考虑回流连续性。'],
 pairs:['成对走线','两根导线配合传输差分信号。这里用四对线抽样展示卡边到主控方向的布线。','控制线宽、间距及到参考面的距离，有助于控制阻抗。示例不含完整收发网络。'],
 power:['电源分配面','大面积铜区将电源分配到负载附近，再由局部去耦器件提供瞬态电流。','相较细长走线，宽铜区有助于降低供电路径的压降。'],
 bus:['闪存总线示意','主控后端与两颗 NAND 之间需要独立的命令、地址和数据连接。','主控终结主机侧协议，再调度闪存接口。这里的铜线不代表原厂连网。'],
 via:['镀铜过孔','孔壁铜连接选定层，其他铜面在孔边留出绝缘间隙。此处用局部孔列示意换层。','在不连接的平面留出避空，避免误接。信号过孔和返回过孔的作用不同。']
}
const courses={
 asic:['主控',['bga','carrier','bump','phy','dma','core','ram','ecc','channel']],
 nandA:['NAND A',['bga','carrier','stack','adhesive','wire','array','bond','cmos']],
 nandB:['NAND B',['bga','carrier','stack','adhesive','wire','array','bond','cmos']],
 cell:['存储串',['source','gate','trap','string','select','bit']],
 pcb:['PCB 剥层',['top','ground','pairs','power','bus','via']]
}
export const insideModes=Object.keys(courses)
const opts={
 // x, y offset, target height, minimum width, minimum height, tilt, roll
 asic:[0,0,3.9,17,14,-51,8],
 nandA:[0,0,8.1,24,27,-61,-12],
 cell:[0,0,5.45,17,16,-56,12],
 pcb:[0,0,0,94,53,-72,8]
}
opts.nandB=opts.nandA
const stageKeys={asic:[.1,.25,.39,.55,.64,.73,.82,.91,1],nandA:[.09,.2,.37,.48,.6,.73,.86,1],
 cell:[.06,.28,.46,.62,.8,1],pcb:[.09,.24,.43,.62,.81,1]}
stageKeys.nandB=stageKeys.nandA
const mats={
 substrate:[0x163e32,.13,.42],copper:[0xdc9158,.89,.29],gold:[0xfacb72,.91,.24],silver:[0xb7bdc3,.96,.27],
 silicon:[0x242a43,.69,.21],oxide:[0x45526a,.49,.28],glue:[0x61534c,.10,.48],cream:[0xbda885,.13,.55],
 nitride:[0xe08744,.09,.34],glass:[0x259a9a,.15,.24],gate:[0x949ca8,.82,.37],word:[0xf5a640,.69,.23],core:[0x295e62,.45,.32],
 violet:[0x544278,.45,.32],bus:[0x854f32,.39,.38],via:[0xdab277,.93,.3],resist:[0x253832,.08,.4]
}
function makeSurface(key){
 const [color,metalness,roughness]=mats[key]
 return new T.MeshStandardMaterial({color,metalness,roughness,side:T.DoubleSide})
}
// Submicron structures are not resolved here. Procedural reticle patterns distinguish functional areas.
function etch(key,seed){
 const c=document.createElement('canvas')
 c.width=768;c.height=512
 const g=c.getContext('2d')
 let n=seed+133
 const rand=()=>((n=Math.imul(n,1664525)+1013904223>>>0)/4294967296)
 g.fillStyle='#41434a';g.fillRect(0,0,c.width,c.height)
 for(let i=0;i<12;i++)for(let j=0;j<8;j++){
   const x=i*64+2,y=j*64+2,l=118+Math.floor(rand()*88)
   g.fillStyle='rgb('+l+','+(l+4)+','+(l+10)+')';g.fillRect(x,y,60,60)
   g.fillStyle='#1b1b2480'
   for(let a=0;a<12;a++)g.fillRect(x+2,y+3+4.7*a,55,1.5)
   for(let a=0;a<4;a++)g.fillRect(x+rand()*45,y+rand()*42,rand()*12,rand()*18)
   g.fillStyle='#ffeedacd';g.fillRect(x,y,58,1.5);g.fillRect(x,y,1.5,58)
 }
 for(let i=0;i<80;i++){
   g.fillStyle=i%5===0?'#ffe6b5b0':'#fff5db42'
   g.fillRect(rand()*765,0,rand()*2+.2,512)
 }
 const tex=new T.CanvasTexture(c)
 tex.anisotropy=4
 const m=makeSurface(key)
 m.map=tex
 m.metalness=.52
 return m
}
const VERTICAL=new T.Quaternion().setFromAxisAngle(v(1,0,0),Math.PI/2)
export function createInternals(rig,parts,colors){
 const root=new T.Group()
 rig.add(root)
 const lookup=Object.fromEntries(parts.map(p=>[p.userData.id,p]))
 const anchors={}
 for(const key of ['controller','flash_a','flash_b']){
   const b=lookup[key].geometry
   b.computeBoundingBox()
   const c=b.boundingBox.getCenter(v())
   anchors[key]=[40-1000*c.x,11+1000*c.z]
 }
 const surfaces=Object.fromEntries(Object.keys(mats).map(k=>[k,makeSurface(k)]))
 const special=[etch('core',1),etch('violet',7),etch('bus',13),etch('oxide',21)]
 const film=surfaces.cream.clone()
 Object.assign(film,{transparent:true,opacity:.27,depthWrite:false,side:T.FrontSide})
 const cache={},items=[],updates=[],geometry=new Set()
 let active=null,target=null,group=null
 const rounded=(w,d,h,r)=>r?new RoundedBoxGeometry(w,d,h,2,Math.min(r,h*.47)):new T.BoxGeometry(w,d,h)
 function layer(id,at,travel=0){
   const g=new T.Group()
   group.add(g)
   updates.push(p=>g.position.z=at+travel*p)
   g.userData.section=id
   return g
 }
 function attach(parent,id,material,mesh){
   mesh.material=typeof material==='string'?surfaces[material]:material
   mesh.original=mesh.material
   mesh.userData={id:'in_'+active+'_'+id+'_'+items.length,zone:'estimated',label:L[id][0],desc:L[id][1]+' '+L[id][2],lesson:id}
   mesh.name=mesh.userData.id
   mesh.castShadow=mesh.receiveShadow=true
   parent.add(mesh)
   geometry.add(mesh.geometry);items.push(mesh)
   return mesh
 }
 function box(parent,id,m,x,y,z,w,d,h,r=0){
   const b=attach(parent,id,m,new T.Mesh(rounded(w,d,h,r),surfaces.silicon))
   b.position.set(x,y,z+h/2)
   return b
 }
 function repeat(parent,id,m,geo,positions,rotate=false){
   const mesh=attach(parent,id,m,new T.InstancedMesh(geo,surfaces.silicon,positions.length))
   const mat=new T.Matrix4()
   if(rotate)mat.makeRotationFromQuaternion(VERTICAL)
   positions.forEach(([x,y,z],i)=>mesh.setMatrixAt(i,mat.setPosition(x,y,z)))
   return mesh
 }
 function posts(parent,id,m,list,r,h){
   return repeat(parent,id,m,new T.CylinderGeometry(r,r,h,12),list,true)
 }
 function lines(parent,id,m,paths,r,steps=1){
   const tubes=paths.map(points=>new T.TubeGeometry(steps===1?new T.CatmullRomCurve3(points):new T.CubicBezierCurve3(...points),
     steps===1?points.length*3:steps,r,6,false))
   const combined=mergeGeometries(tubes)
   tubes.forEach(t=>t.dispose())
   return attach(parent,id,m,new T.Mesh(combined,surfaces.silicon))
 }
 function grid(nx,ny,dx,dy,z,ox=0,oy=0){
   return Array.from({length:nx*ny},(_,i)=>[(i%nx-(nx-1)/2)*dx+ox,(Math.floor(i/nx)-(ny-1)/2)*dy+oy,z])
 }
 function lands(nand){
   const pads=grid(nand?12:16,nand?17:10,nand?.9:.635,nand?.9:.635,.407).filter(([x,y])=>!nand||Math.abs(x)>2.71||Math.abs(y)>4.51)
   posts(group,'bga','gold',pads,.151,.013)
   const carrier=layer('carrier',.79,nand?2:1.32)
   box(carrier,'carrier','substrate',0,0,0,nand?12:10.8,nand?18:7.16,.027,.01)
   let paths=[],land=[]
   for(let side of [-1,1])for(let j=0;j<(nand?32:24);j++){
     const x=(j-(nand?15.5:11.5))*(nand?.306:.37)
     const y=(nand?8.38:3.23)*side
     land.push([x,y,.051])
     paths.push([v(x,y,.045),v(x,y-.32*side,.045),v(.72*x,y-side*(nand?1.83:1.13),.045),v(.72*x,y-side*(nand?3:1.34),.045)])
   }
   lines(carrier,'carrier','copper',paths,.021)
   repeat(carrier,'carrier','gold',rounded(.17,.31,.046,.013),land)
   return carrier
 }
 function logic(){
   lands(false)
   const stud=layer('bump',.86,2.84)
   const list=grid(26,16,.29,.29,.074).filter(([x,y])=>Math.abs(x)>2.45||Math.abs(y)>1.46||Math.abs(x)<.92)
   posts(stud,'bump','copper',list,.079,.148)
   repeat(stud,'bump','silver',new T.SphereGeometry(.073,10,8),list.map(([x,y])=>[x,y,.15]))
   const die=layer('core',1.09,4.64)
   box(die,'core','silicon',0,0,0,8.5,5.68,.243,.045)
   box(die,'core','copper',0,0,.243,8.29,5.53,.024)
   box(die,'core','oxide',0,0,.267,8.24,5.48,.065)
   const blocks=[['phy',3.39,0,1.22,5.11,2],['dma',1.83,1.28,1.62,2.47,1],
     ['core',-.25,1.28,2.29,2.47,0],['ram',1.16,-1.31,2.97,2.31,3],['ecc',-1.39,-1.31,1.87,2.31,1],
     ['ram',-1.93,1.28,.81,2.47,3]]
   for(let j=0;j<4;j++)blocks.push(['channel',-3.26,(j-1.5)*1.31,1.57,1.19,0])
   for(const [key,x,y,w,d,mat] of blocks){
     box(die,key,special[mat],x,y,.332,w,d,.05,.014)
     const div=key==='ram'?8:4
     repeat(die,key,'gold',new T.BoxGeometry(.009,d-.04,.009),grid(div-1,1,w/div,0,.386,x,y))
   }
   const rails=[]
   for(let i=0;i<4;i++){
     for(const x of [-2.416,2.694])rails.push([v(x+i*.019,-2.59,.371),v(x+i*.019,2.59,.371)])
     rails.push([v(-2.32,-.109+i*.024,.375),v(2.6,-.109+i*.024,.375)])
   }
   lines(die,'core','gold',rails,.006)
   for(const s of [-1,1])repeat(die,'core','gold',new T.BoxGeometry(.081,.057,.022),grid(57,1,.139,0,.351,0,s*2.657))
 }
 function flash(){
   const base=lands(true)
   for(let i=0;i<4;i++){
     const off=-.61+i*.4
     const d=layer('stack',.91+i*.177,3.49+2.17*i)
     d.position.y=off
     box(d,'adhesive','glue',0,0,0,9.26,12.4,.029,.009)
     box(d,i===3?'array':'stack','silicon',0,0,.029,9.6,13.26,.078,.012)
     const bars=grid(2,4,4.64,3.09,.114,0,.055)
     repeat(d,i===3?'array':'stack',special[3],new T.BoxGeometry(4.52,2.98,.014),bars)
     repeat(d,'array','copper',new T.BoxGeometry(9.21,.028,.022),grid(1,3,0,3.09,.122,0,.055))
     repeat(d,'wire','gold',new T.BoxGeometry(.19,.14,.029),grid(24,1,.368,0,.123,0,-6.47))
     if(i===3){
       const bonds=layer('bond',1.565,12.06)
       bonds.position.y=off
       posts(bonds,'bond','copper',grid(20,27,.445,.443,.011,0,-.08),.065,.022)
       const periphery=layer('cmos',1.589,14.42)
       periphery.position.y=off
       box(periphery,'cmos','silicon',0,0,0,9.52,12.58,.059,.013)
       repeat(periphery,'cmos',special[0],new T.BoxGeometry(3.99,2.41,.023),grid(2,4,4.72,2.99,.07))
       repeat(periphery,'cmos',special[2],new T.BoxGeometry(.43,11.9,.021),[[0,0,.069]])
       repeat(periphery,'cmos','gold',new T.BoxGeometry(9.1,.026,.017),grid(1,3,0,2.99,.073))
       repeat(periphery,'cmos',special[1],new T.BoxGeometry(4,.38,.024),grid(2,4,4.72,2.99,.071,0,-1.439))
     }else{
       box(d,'stack',special[0],0,0,.122,9.46,12.51,.04)
     }
     // A short wire loop joins adjacent exposed ledges, with the lowest tier bonded to the carrier.
     const loops=[],rel=off-6.47,prev=i===0?-8.38:rel-.4
     for(let j=0;j<24;j++){
       const x=(j-11.5)*.368,x2=i===0?(j-11.5)*.306:x
       loops.push([v(x,rel,1),v(x,rel-.17,1.22),v(x2,prev-.11,.52),v(x2,prev,0)])
     }
     const wires=lines(group,'wire','gold',loops,.022,15)
     updates.push(p=>{
       const bottom=i===0?base.position.z+.072:.91+(i-1)*.177+.138+(3.49+2.17*(i-1))*p
       wires.position.z=bottom
       wires.scale.z=d.position.z+.138-bottom
     })
   }
 }


 function strings(){
   // A magnified local sample. Each word-line plate has real through openings for the channel strings.
   const base=layer('source',.79,1.58)
   box(base,'source','silicon',0,0,0,11.24,8,.24,.05)
   box(base,'source','copper',0,0,.24,11.06,7.94,.085)
   const holes=grid(5,4,1.3,1.49,0,-.99,0)
   const gates=[]
   for(let i=0;i<8;i++){
     const right=5.42-i*.438
     const id=i===4?'select':'gate'
     const deck=layer(id,1.21+i*.29,1.57+i*.483)
     const outline=new T.Shape()
     // A longitudinal cut through the front row exposes the dielectric stack.
     const face=-1.49*1.5
     outline.moveTo(-5.09,face)
     for(const [x] of holes.slice(0,5)){
       outline.lineTo(x-.386,face)
       outline.absarc(x,face,.386,Math.PI,0,true)
     }
     outline.lineTo(2.035,face);outline.lineTo(2.035,-3.42)
     outline.lineTo(right,-3.42);outline.lineTo(right,3.42);outline.lineTo(-5.09,3.42);outline.closePath()
     for(const [x,y] of holes.slice(5)){
       const hole=new T.Path()
       hole.absarc(x,y,.386,0,Math.PI*2,true)
       outline.holes.push(hole)
     }
     const foil=new T.ExtrudeGeometry(outline,{depth:.148,curveSegments:10,bevelEnabled:false})
     attach(deck,id,i===4?'word':'gate',new T.Mesh(foil,surfaces.gate))
     const spacer=attach(deck,id,'cream',new T.Mesh(foil,surfaces.cream))
     spacer.scale.z=.45;spacer.position.z=-.0666
     const via=posts(group,id,'copper',[[right-.22,-2.83,.5]],.103,1)
     updates.push(p=>{
       via.position.z=deck.position.z+.148
       via.scale.z=3.6+5.44*p-via.position.z
     })
     gates.push(deck)
   }
   const ch=layer('string',1.115,1.58)
   const sleeve=(id,material,inner,outer)=>{
     return [false,true].map(slice=>{
       const a=new T.Shape()
       if(slice){
         a.absarc(0,0,outer,0,Math.PI)
         a.lineTo(-inner,0);a.absarc(0,0,inner,Math.PI,0,true);a.closePath()
       }else{
         a.absarc(0,0,outer,0,Math.PI*2)
         const h=new T.Path();h.absarc(0,0,inner,0,Math.PI*2,true);a.holes.push(h)
       }
       return repeat(ch,id,material,new T.ExtrudeGeometry(a,{depth:1,bevelEnabled:false,curveSegments:12}),slice?holes.slice(0,5):holes.slice(5))
     })
   }
   const trap=sleeve('trap','nitride',.246,.31)
   const ins=sleeve('trap','glass',.312,.36)
   const tunnel=sleeve('trap','cream',.206,.244)
   const silicon=posts(ch,'string','silicon',holes.map(([x,y])=>[x,y,.5]),.204,1)
   const bit=layer('bit',3.84,5.91)
   for(let k=0;k<5;k++){
     const x=-.99+(k-2)*1.3
     box(bit,'bit',k===2?'gold':'copper',x,0,0,.23,7.64,.118,.04)
   }
   const contacts=posts(ch,'bit','silver',holes.map(([x,y])=>[x,y,.5]),.143,1)
   updates.push(()=>{
     const z=gates[7].position.z+.29-ch.position.z
     silicon.scale.z=z
     for(const wall of tunnel)wall.scale.z=z-.085
     for(const wall of trap)wall.scale.z=z-.19
     for(const wall of ins)wall.scale.z=z-.245
     contacts.position.z=z
     contacts.scale.z=bit.position.z-ch.position.z-z
   })
 }
 function board(){
   // Copy the measured outline including key, half hole and plated drill locations.
   // Internal copper is illustrative. The keepouts are actual openings in the meshes.
   const core=lookup.m2_core
   const matsZ=[['top',.38],['ground',.23],['pairs',.076],['power',-.076],['bus',-.23],['via',-.38]]
   const layers=matsZ.map(([id,z],i)=>layer(id,z,(2.5-i)*4.45))
   const viaLocations=[...grid(2,6,.62,1.85,0,20.52,2.46),...grid(2,6,.62,1.85,0,-4.52,2.46)]
   for(let i=0;i<5;i++){
     const dielectric=attach(layers[i],matsZ[i][0],film,new T.Mesh(core.geometry,film))
     dielectric.rotation.set(Math.PI/2,0,Math.PI,'ZXY')
     dielectric.scale.set(1000,151,1000)
     dielectric.position.set(40,11,-.15)
     dielectric.castShadow=false
   }
   for(const [i,key] of [[1,'ground'],[3,'power']]){
     const a=new T.Shape()
     a.moveTo(-35.5,-10.54);a.lineTo(35.52,-10.54);a.lineTo(35.52,10.54);a.lineTo(-35.5,10.54);a.closePath()
     for(const [x,y] of viaLocations){
       const hole=new T.Path();hole.absarc(x,y,.268,0,Math.PI*2,true);a.holes.push(hole)
     }
     const plane=attach(layers[i],key,i===1?'copper':'via',new T.Mesh(new T.ExtrudeGeometry(a,{depth:.022,bevelEnabled:false,curveSegments:8}),surfaces.copper))
     plane.position.z=-.032
   }
   const traces=[]
   for(let i=0;i<4;i++)for(const s of [-1,1]){
     const y=8-i*3
     traces.push([v(37.8,y+s*.25,0),v(36.7,y+s*.25,0),v(35.85,y-.55+s*.13,0),v(34.7,y-.55+s*.13,0),
       v(32.6,y-.91+i*.4+s*.13,0),v(30.1,y-.91+i*.4+s*.13,0)])
   }
   lines(layers[2],'pairs','gold',traces,.06)
   const family=[]
   for(let j=0;j<6;j++)for(let k=0;k<2;k++){
     const y=2.46+(j-2.5)*1.85,x1=20.52+(k-.5)*.62,x2=-4.52+(k-.5)*.62
     family.push([v(x1,y,0),v(x1-.53,y+(k-.5)*.84,0),v(x1-4,y+(k-.5)*.84,0),v(10,y-2+(k-.5)*.84,0),
        v(1,y-2+(k-.5)*.84,0),v(x2+.86,y+(k-.5)*.84,0),v(x2,y,0)])
   }
   lines(layers[4],'bus','copper',family,.069)
   for(let k=0;k<10;k++){
     const y=-7.75+k*.61
     lines(layers[4],'bus','gold',[[v(-7,y,0),v(-12,y,0),v(-16,y+1.9,0),v(-24,y+1.9,0)]],.067)
   }
   const barrel=new T.Shape()
   barrel.absarc(0,0,.17,0,Math.PI*2)
   const bore=new T.Path();bore.absarc(0,0,.116,0,Math.PI*2,true);barrel.holes.push(bore)
   const tube=repeat(group,'via','copper',new T.ExtrudeGeometry(barrel,{depth:1,bevelEnabled:false}),viaLocations)
   updates.push(()=>{
     tube.position.z=layers[5].position.z
     tube.scale.z=layers[0].position.z-layers[5].position.z
   })
   posts(layers[0],'via','gold',viaLocations,.23,.037)
 }
 const fade=new Map(),highlight=new Map()
 function lit(m){
   if(!highlight.has(m)){
     const copy=m.clone()
     copy.emissive.set(0xffb34b);copy.emissiveIntensity=.105
     highlight.set(m,copy)
   }
   return highlight.get(m)
 }
 let only=false,step=0,currentId
 function prepare(mode){
   if(active===mode)return
   if(active)clear()
   active=mode
   target=mode==='asic'?'controller':mode==='nandA'?'flash_a':'flash_b'
   only=false
   if(!cache[mode]){
     group=new T.Group()
     const [x,y]=mode==='pcb'?[0,0]:anchors[target]
     group.position.set(x,y,0)
     root.add(group)
     const i=items.length,j=updates.length
     if(mode==='asic')logic()
     else if(mode==='cell')strings()
     else if(mode==='pcb')board()
     else flash()
     cache[mode]={group,meshes:items.slice(i),moves:updates.slice(j)}
   }
   for(const [k,section] of Object.entries(cache))section.group.visible=k===active
   root.visible=true
 }
 function adjust(mode,t,palette,isolate=false){
   if(!mode){
     root.visible=false;active=null
     return
   }
   prepare(mode)
   only=isolate
   const stops=stageKeys[mode]
   step=stops.reduce((a,b,i)=>Math.abs(t-b)<Math.abs(t-stops[a])?i:a,0)
   currentId=courses[mode][1][step]
   // Keep the original surface scale and exact assembled pose at zero.
   const p=ramp(t,0,1),op=1-ramp(t,0,.1)
   for(const f of cache[mode].moves)f(p)
   // Remove the layers that would block the part being explained, retaining its context.
   const peelPCB=mode==='pcb'&&step>0&&step<5
   const visiblePackage={bga:['bga'],carrier:['bga','carrier'],bump:['bga','carrier','bump'],source:['source']}[currentId]
   for(const mesh of cache[mode].meshes){
     mesh.visible=t>0&&(!only||mesh.userData.lesson===currentId)
     const id=mesh.userData.lesson
     if(visiblePackage&&!visiblePackage.includes(id))mesh.visible=false
     if(peelPCB&&courses.pcb[1].indexOf(id)<step)mesh.visible=false
     if(currentId==='array'&&['bond','cmos'].includes(id))mesh.visible=false
     if(currentId==='bond'&&id==='cmos')mesh.visible=false
     if(currentId==='adhesive'&&['stack','array','wire','bond','cmos'].includes(id))mesh.visible=false
     mesh.material=mesh.original===film?(only?surfaces.cream:film):palette?colors.estimated:mesh.userData.lesson===currentId&&!only?lit(mesh.original):mesh.original
     if(only&&mesh.original===film&&currentId!=='top')mesh.visible=false
   }
   for(const part of parts){
     const {id,group:g,zone}=part.userData
     const shell=id===target,sub=id===target+'_sub',balls=id===target+'_balls'
     const showBase=only&&((currentId==='bga'&&balls)||(currentId==='carrier'&&sub)||(mode==='pcb'&&currentId==='top'&&id==='m2_mask_top'))
     part.visible=(!only||showBase)&&g!=='label'
     part.material=palette?colors[zone]:part.original
     part.position.y=0
     if(mode==='pcb'){
       const bottom=id.endsWith('_bottom')||id.endsWith('_back')||g==='back_label'||(id.startsWith('m2_pin_')&&Number(id.slice(-2))%2===0)
       if(peelPCB&&!bottom&&!/^pth_\d+$/.test(id))part.visible=false
       if(id==='m2_core')part.visible=t===0
       else if(/^pth_\d+$/.test(id)){
         part.scale.y=1+22.25*p/.8
         part.position.y=-11.125*p*.001
       }else part.position.y=(bottom?-1:1)*11.125*p*.001
       continue
     }
     if(currentId==='bga'&&sub&&t>0)part.visible=false
     if(balls)part.position.y=(mode==='asic'?.55:mode==='cell'?0:.91)*p*.001
     if(sub)part.position.y=(mode==='asic'?1.32:mode==='cell'?0:2)*p*.001
     if(shell&&t>0){
       if(op<=0||only)part.visible=false
       else{
         if(!fade.has(part)){
           const m=part.original.clone();m.transparent=true;m.depthWrite=false;fade.set(part,m)
         }
         part.material=fade.get(part)
         part.material.opacity=op
         part.material.color.copy((palette?colors.photo:part.original).color)
         part.position.y=.005*ramp(t,0,.19)
       }
     }
   }
 }
 function clear(){
   if(active==='pcb')for(const p of parts)if(/^pth_\d+$/.test(p.userData.id))p.scale.y=1
   root.visible=false
   active=null
 }
 function camera(mode,aspect){
   const [dx,dy,z,w,h,tilt,roll]=opts[mode]
   const pos=cache[mode].group.position
   const narrow=mode==='pcb'&&aspect<1
   return {center:v(pos.x+dx,pos.y+dy,z),width:narrow?Math.max(h,aspect*100):Math.max(w,h*aspect),tilt,roll:narrow?83:roll}
 }
 function dispose(){
   for(const obj of items)if(obj.isInstancedMesh)obj.dispose()
   for(const geo of geometry)if(geo!==lookup.m2_core.geometry)geo.dispose()
   for(const m of special){m.map.dispose();m.dispose()}
   film.dispose()
   for(const m of highlight.values())m.dispose()
   for(const m of [...Object.values(surfaces),...fade.values()])m.dispose()
 }
 return {
   clear,adjust,camera,dispose,
   get pick(){return active?cache[active].meshes:[]},
   get step(){return step},
   topic:()=>L[currentId],stops:mode=>stageKeys[mode],titles:mode=>courses[mode][1].map(k=>L[k][0]),
   header:mode=>courses[mode][0],
   focus(){
     if(!active)return
     const choices=cache[active].meshes.filter(o=>o.userData.lesson===currentId&&o.visible)
     const obj=choices.find(o=>o.original!==film&&(currentId!=='core'||o.original===special[0]))||choices[0]
     if(!obj)return
     if(active==='cell'&&['trap','string'].includes(currentId))return obj.localToWorld(v(-.99,-2.235,.5))
     if(currentId==='wire')return obj.localToWorld(v(0,-6.47,.123))
     if(currentId==='bga'){
       const balls=lookup[target+'_balls']
       balls.geometry.computeBoundingBox()
       const bounds=balls.geometry.boundingBox
       return balls.localToWorld(bounds.getCenter(v()).add(v(active==='asic'?.0003175:.00045,0,0)).setZ(bounds.min.z+.000177))
     }
     const bounds=new T.Box3().setFromObject(obj)
     const center=bounds.getCenter(v())
     if(active==='pcb'&&currentId==='via')return obj.localToWorld(v(20.21,-2.165,.5))
     return center
   }
 }
}
