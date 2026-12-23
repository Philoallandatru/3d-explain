# /// script
# requires-python = ">=3.11,<3.13"
# dependencies = ["cadquery==2.6.1"]
# ///
"""PC411 specimen. Local u,v = from fixing edge, down the front photograph, in mm."""
from pathlib import Path
import json
import sys
from functools import lru_cache
import cadquery as cq

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / 'ssd-model'))
from geometry import Part, post, ring, rounded, tile, compound
from assembly_export import write_step, write_inventory
from glb_export import write_glb
from m2_card import build_card, pin_name, pin_function

materials = {
    'laminate': ('664826',0,.54), 'mask_front':('1c2521',0,.385), 'mask_back':('1a221e',0,.34),
    'gold':('ffc355',1,.222), 'bore':('bf7944',.97,.34), 'mold':('323134',0,.68),
    'logic':('252428',0,.64), 'carrier':('222324',0,.50), 'solder':('c5c3bc',.96,.26),
    'tin':('c7c6c3',.97,.286), 'lead':('969692',.96,.27), 'land':('c99b65',.94,.37),
    'ceramic':('ba9a6a',0,.42), 'clay':('987352',0,.45), 'sand':('ceb791',0,.47),
    'oxide':('392f30',0,.58), 'slate':('74757b',.17,.47), 'qfn':('28272f',0,.58),
    'alloy':('cdc2aa',.88,.39), 'resin':('161917',0,.24), 'orange':('d98c2c',.37,.32),
    'paper':('ffffff',0,.72), 'paper_back':('ffffff',0,.72), 'ink':('57545e',0,.66)
}
parts=[]
layout=[]
footprints=[]
def add(id, name, group, mat, shape, desc, basis='photo'):
    parts.append(Part(id,name,group,mat,shape,desc=desc,zone=basis))

def xy(u,v):
    return 80-u,v

@lru_cache(None)
def bevel(w,d,h,r):
    solid=cq.Workplane('XY').box(w,d,h,centered=(True,True,False))
    return solid.edges().fillet(r).val() if r else solid.val()

def at(shape,x,y,z,angle=0):
    return shape.located(cq.Location((x,y,z),(0,0,1),angle))

def piece(u,v,z,w,d,h,r=0):
    return at(bevel(w,d,h,r),*xy(u,v),z)

def rounded_rect(u,v,z,w,d,h,r):
    x,y=xy(u,v)
    return rounded(x-w/2,y-d/2,z,w,d,h,r)

def record(id,u,v,w,d,margin=0):
    for key,a,b,c,e,f in footprints:
        dx,dy=(abs(u-a)-(w+c)/2,abs(v-b)-(d+e)/2)
        if max(dx,dy)<margin+f-1e-5:
            print('near',id,key,round(dx,3),round(dy,3))
    assert 0<u-w/2<u+w/2<78 and 0<v-d/2<v+d/2<22
    footprints.append([id,u,v,w,d,margin])

holes=[(1.3+1.27*i,.91+1.27*j) for i in range(2) for j in range(6)] + [(1.9,20.66),(3.17,20.66)]
for id,name,group,mat,shape in build_card(dict(holes=[dict(x=80-u,y=v,diameter=.70) for u,v in holes])):
    if mat=='mask': mat='mask_front' if id.endswith('top') else 'mask_back'
    note='按 M.2 2280 Key M 接口图确定外形，板厚与表面分层采用建模值。'
    if id.startswith('m2_pin'):
        n=int(id[-2:])
        note=pin_function(n)
        name+=(' · '+pin_name(n)) if pin_name(n) else ''
    if mat=='laminate': name='板芯 · 端部双斜面'
    if mat.startswith('mask'):
        note='微小起伏改变反光，斜光下可见线路。背面来自照片轮廓，正面按可辨走向补绘。均未推断内部连网。'
    add(id,name,group,mat,shape,note,'standard' if not mat.startswith('mask') else 'photo')

for i,(u,v) in enumerate(holes):
    x,y=xy(u,v)
    add(f'pth_{i:02}','尾部小孔 · 孔壁','board','bore',ring(x,y,0,.7,.61,.8),'两面都能对齐。孔径和镀层厚度为估计，信号定义未知。')
    for side,z in [('top',.8),('back',-.016)]:
        annulus=ring(x,y,z,.98,.61,.016)
        if side=='back' and i in (11,12):
            annulus=tile(x,y,z,1,1,.016).cut(post(x,y,z-.1,.305,.3))
        add(f'pth_{i:02}_{side}','小孔焊环','board','gold',annulus,'照片中固定端分两组排布，背面有两处方形焊环。')
for i,(u,v) in enumerate([(1.61,18.25),(57.08,4.64)]):
    add(f'test_{i}','圆形露金区','board','gold',post(*xy(u,v),.80,.62,.012),'可见的圆形开窗，实际电气用途未确认。')

# Inferred stand-off and truncated sphere joints. No claim about the manufacturer's ball map.
ball=cq.Solid.makeSphere(.177,(0,0,.125),angleDegrees1=-90).intersect(tile(0,0,0,.42,.42,.25))
for key,label,u,v,w,d,h,nx,ny,pitch in [
    ('flash_a','NAND A',14.03,11.05,12.12,18.12,.99,12,17,.90),
    ('flash_b','NAND B',31.34,11.05,12.12,18.12,.99,12,17,.90),
    ('controller','主控',67.54,7.72,10.96,7.32,.79,16,10,.635)
]:
    record(key,u,v,w,d)
    logic=key=='controller'
    note=('靠近接口处理 PCIe 与闪存之间的数据。' if logic else '存放非易失数据。可辨识两颗长封装，未据此分配单颗容量。')+'照片无法辨认顶印，未补刻芯片料号。'
    add(key,label+' · 塑封',key,'logic' if logic else 'mold',piece(u,v,1.19,w-.06,d-.06,h,.058),note)
    add(key+'_sub',label+' · 载板',key,'carrier',piece(u,v,1.05,w,d,.14,.025),'封装载板把芯片连接引出到焊球。材料和厚度为推定。','estimated')
    grid=[(u+(i-(nx-1)/2)*pitch,v+(j-(ny-1)/2)*pitch) for i in range(nx) for j in range(ny)
          if logic or min(i,j,nx-1-i,ny-1-j)<3]
    add(key+'_balls',label+' · 焊球示意','balls','solder',compound(at(ball,*xy(a,b),.8) for a,b in grid),
        '球栅阵列通过回流焊连接 PCB 与载板。照片无法确认球数、间距、阵列或引脚定义。','estimated')
    if not logic:
        for a in (-1,1):
            for b in (-1,1):
                cx,cy=xy(u+a*(w/2-.31),v+b*(d/2-1.46))
                bead=cq.Workplane('XY',origin=(cx,cy,.8)).ellipse(.98,1.35).workplane(offset=.11).ellipse(.74,1.21).workplane(offset=.14).ellipse(.48,.86).loft().val()
                # Keep the meniscus outside the joint grid.
                bead=bead.cut(tile(*xy(u,v),.79,w-1.54,d-.9,.30))
                add(f'{key}_corner_{a}_{b}','角部弧形残胶外观','board','resin',bead,'照片可见弧状边界，按树脂外观模拟，无法确认成分与工艺。','estimated')

# Moulded caps, deposited lands and concave solder fillets. Dimensions include both terminations.
@lru_cache(None)
def term_shapes(l,w,h):
    e=.205*l
    toe=min(.155,l*.147)
    ht=min(h*.66,.295)
    h2=min(.055,h*.145)
    pad=bevel(e+toe,w+.054,.022,.009)
    tip=bevel(e,w,h,h2)
    men=(cq.Workplane('XZ',origin=(0,w*.48,0)).moveTo(-e,0).lineTo(toe,0)
        .threePointArc((toe*.27,.032+ht*.21),(0,.032+ht)).lineTo(0,.032)
        .lineTo(-e,.032).close().extrude(w*.96).val())
    return [compound(at(obj,sgn*offset,0,z,180 if sgn==-1 else 0) for sgn in (-1,1))
            for obj,offset,z in [(tip,(l-e)/2,.054),(men,l/2,.022),(pad,(l+toe-e)/2,0)]]

def passive(u,v,L=1.,axis='v',mat='ceramic',w=None):
    key=f'smd_{len(layout):03}'
    W,H={.48:(.25,.21),.6:(.30,.27),.8:(.41,.37),1.:(.51,.46),1.2:(.72,.60),1.6:(.82,.73),1.8:(.92,.81)}[L]
    if w: W=w
    if mat=='oxide': H=.23
    vert=axis=='v'
    record(key,u,v,*((W,L) if vert else (L,W)),.026)
    layout.append([key,u,v,L,W,H,axis,mat])
    def place(s): return at(s,*xy(u,v),.8,90 if vert else 0)
    body=at(bevel(.59*L,W-.026,H-.022,min(.045,H*.11)),0,0,.065)
    add(key,'两端贴片 · 本体','smd',mat,place(body),'按照片中的外形、方向和色差复原。可能用于供电滤波或偏置，无法从颜色确定电气参数。')
    for obj,suffix,material,title in zip(term_shapes(L,W,H),('end','fillet','land'),('tin','solder','land'),('金属端帽','弧面焊锡','焊盘')):
        add(key+'_'+suffix,title,'smd' if suffix=='end' else 'joints',material,place(obj),
            '焊锡润湿端帽和焊盘后形成弯月面。凹面反射与端帽不同，形状为近似。','estimated')

for i,(v,l) in enumerate([(3.32,1.2),(5.36,1.),(7.35,1.2),(8.94,.6),(10.52,1.),(11.98,.6),(13.2,.48),(14.84,1.2),(16.31,.6),(18.44,1.2),(19.87,.48)]):
    passive(5.78,v,l,mat=['sand','clay','ceramic'][i%3])
for v,l in [(3.34,1.2),(5.66,1.2),(7.03,.6),(8.51,1.2),(12.57,1.2),(14.32,.6),(15.78,1.2),(17.56,1.2),(19.15,.6)]:
    passive(23.10,v,l)
for spec in [
 (62.23,2.23,.6,'h','oxide'),(62.43,2.98,.6,'h'),(63.5,2.28,.6,'h','oxide'),
 (65.12,2.34,1.2),(66.04,2.45,.8),(67.05,3,.8,'h'),(69,3,1,'h','clay'),(74.8,1.58,1,'h','oxide'),
 (61.33,7.04,.8,'h','oxide'),(61.36,8.68,.6,'h','oxide'),(61.4,9.75,.6,'h','oxide'),
 (61.84,12.44,1.),(65.6,12.85,1.8,'v','clay'),(67,12.46,.6,'h'),(67,13.24,.6,'h'),
 (68.4,12.56,.6,'h'),(68.4,13.28,.6,'h'),(68.4,14.12,.6,'h'),(70.47,13.48,.6),
 (64.67,14.57,1.2),(66.78,14.31,.6,'h','oxide'),(68.35,15.08,1,'h'),(68.35,16.07,1.2,'h'),
 (68.14,17.38,1.),(68.15,18.84,1.2),(67.89,20.34,1.,'h'),(66.44,20.83,1.2,'h'),
 (66.33,19.20,1.6,'h','clay'),(64.03,20.4,1.2,'h'),(60.69,15.86,1.2),(62.11,14.26,.48),
 (62.61,14.85,.6),(63.21,14.85,.6),(63.83,14.85,.6),(65.97,15.79,1.,'h'),
 (61.26,14.37,1.),(60.26,14.37,1.),(60.08,12.09,.48),(60.65,12.09,.48),
 (59.85,17.51,1.8,'h','clay'),(59.43,19.18,1.),(60.41,18.66,.48,'h','oxide'),
 (60.49,19.48,.48,'h','oxide'),(61.17,19.13,.6),(61.88,20.67,.8,'h'),
 (70.72,15.01,.6,'h'),(70.72,15.79,.6,'h'),(70.72,16.57,.6,'h'),
 (74.19,15.32,.6),(74.94,15.3,.6),(73.13,17.14,.6,'h','oxide'),
 (73.94,18.16,.6),(74.99,18.01,.48),(75.09,20.04,.48),(72.51,20.55,.6,'h'),
 (69.14,18.16,.6),(69.14,19.47,.6),(74.02,12.13,.48),(74.52,13.05,.48),
 (61.24,18.34,.48),(61.62,18.36,.48),(60.84,20.35,.48),(63.74,16.01,.48,"h","oxide"),
 (73.97,19.49,.48),(74.80,19.04,.48),(72.03,16.85,.48,"h","oxide"),(70.1,19.7,.48),
 (69.35,12.64,.48,"h"),(69.37,13.26,.48,"h","oxide"),(69.37,13.89,.48,"h","oxide")
]: passive(*spec)


for key,u,v,w,d,h,mat,n in [
 ('ic01',63.24,17.91,2.52,2.92,.84,'qfn',7), ('ic02',66.43,17.51,2.17,1.47,.63,'slate',4),
 ('ic03',63.68,13.02,1.36,1.38,.53,'qfn',3),('ic04',72.55,15.46,1.38,1.53,.45,'qfn',4),
 ('ic05',72.17,13.26,1.60,1.20,.54,'alloy',2),('ic06',71.46,18.85,.89,2.36,.22,'orange',5),
]:
    record(key,u,v,w,d,.12)
    add(key,'接口旁器件 · '+key.upper(),'smd',mat,piece(u,v,.882,w,d,h,.144 if n==7 else .057),
        '微距可见封装与焊端。没有清晰的器件丝印和原理图，保留外观，不指定料号。')
    leads=[piece(u+sign*w*.49,v+(i-(n-1)/2)*d/(n+.24),.8,.29,d/(n+.24)*.60,.082,.032)
           for i in range(n) for sign in [-1,1]]
    add(key+'_pins','焊端','joints','solder',compound(leads),'焊端间距按外形估计。','estimated')
    if mat=='orange':
        for sign in (-1,1):
            add(key+str(sign),'上表面焊点','smd','tin',piece(u,v+.53*sign,1.102,.6,.76,.12,.052),'照片 2 中可见的两枚金属突起。')
    elif mat=='alloy':
        add(key+'_lid','金属盖沿','smd','tin',piece(u,v,1.422,w-.14,d-.14,.07,.031),'盒形金属盖，具体用途未知。')
    else:
        add(key+'_dot','定位点','smd','ink',post(*xy(u+.36*w,v-.34*d),.882+h,.082,.003),'角标位置近似。','estimated')

for i,(u,v,count) in enumerate([(69.11,2.04,3),(71.55,1.67,3),(59.11,12.31,4),(23.10,9.92,3),(74.02,9.55,3)]):
    for j in range(count):
        x=u+j*.68 if i<2 else u
        y=v if i<2 else v+j*.76
        if i==2: site=piece(x,y,.80,.47,.55,.20,.092)
        else: site=compound(piece(x+t*.16,y,.80,.22,.33,.12,.055) for t in (-1,1))
        add(f'site_{i}_{j}','小型焊点','joints','solder',site,'按两个角度可见的高反射点近似，装配状态待核。')
add('sticker','正面铭牌 · 复绘','label','paper',rounded_rect(22.5,11.05,2.18,29.55,18.52,.061,1.08),
    '依照照片 4 重排，覆盖两颗 NAND。盘体唯一标识和机器码已替换为示意。')
add('back_id','背面小标 · 复绘','back_label','paper_back',rounded_rect(13.70,6.03,-.055,7.06,7.04,.055,1.04),
    '背面白色小标签按位置和尺寸复绘，内容脱敏。')
for i,(k,a,b,w,d,m) in enumerate(footprints):
    for j,c,e,f,g,n in footprints[i+1:]:
        assert max(abs(a-c)-(w+f)/2,abs(b-e)-(d+g)/2)>=-1e-6,(k,j)
(HERE/'placement.json').write_text(json.dumps(dict(bounds=footprints,smd=layout,holes=holes,materials=materials),indent=1))
print(len(parts),'groups',len(footprints),'placements',flush=True)
write_inventory(HERE/'parts.csv',parts)
if '--no-step' not in sys.argv:
    write_step(HERE/'pc411.step',parts,materials)
    print('STEP saved',flush=True)
write_glb(HERE/'geometry.tmp',parts,materials,scenes=[('physical','YMTC PC411-1TB-B')],tolerance=.012,angle=.48,generator='PC411 specimen / OCCT')
print('geometry ready')
