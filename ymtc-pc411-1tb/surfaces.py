"""Compile glTF materials from dimensions, measured contours and seeded microgeometry."""
import numpy as np
import json, io, struct, os
from pathlib import Path
import cv2
from PIL import Image, ImageFont, ImageDraw

HERE=Path(__file__).resolve().parent
survey=json.loads((HERE/'survey.json').read_text())
layout=json.loads((HERE/'placement.json').read_text())
rng=np.random.default_rng(411)

def label(back=False):
    # Vector typesetting. Small codes are illustrative, never copied from the device.
    im=Image.new('RGB',(768,768) if back else (2364,1482),(244,243,238))
    draw=ImageDraw.Draw(im)
    ink=(46,35,46)
    fonts=Path(os.environ.get('WINDIR','C:/Windows'))/'Fonts'
    def write(x,y,s,h,font='arialbd.ttf'):
        draw.text((x,y),s,fill=ink,font=ImageFont.truetype(str(fonts/font),h),anchor='lt')
    def matrix(x,y,n,r):
        data=rng.integers(0,2,(n,n))
        data[:,0]=data[-1,:]=1
        data[0,::2]=data[::2,-1]=1
        for j,i in zip(*np.nonzero(data)):
            draw.rectangle((x+i*r,y+j*r,x+(i+1)*r,y+(j+1)*r),fill=ink)
    if back:
        matrix(196,112,25,15)
        write(155,526,'A51 • DEMO',78,'arial.ttf')
        write(155,623,'PC411 1TB',78,'arial.ttf')
    else:
        for j,s in enumerate(['Model:PC411-1TB-B         1024GB','PN:YMSS2CB08D25MC','Rated:DC  +3.3V  =  1.5A','SN:YMXXXXXXXXXXXXXX','EUI64:XXXXXXXXXXXXXXXX','LEN PN:SSS0Y86538','FRU:5SS0Y87009','FW:LG3603D5']):
            write(76,92+j*100,s,69)
        for k in range(3):
            x=1510+56*k
            draw.polygon([(x,216),(x+193,55),(x+233,55),(x+40,216)],fill=ink)
        draw.polygon([(1510,55),(1556,55),(1618,106),(1595,127)],fill=ink)
        write(1876,75,'长江存储',99,'msyhbd.ttc')
        write(1880,190,'YANGTZE MEMORY',42)
        write(1510,258,'Powered by Xtacking technology',47)
        matrix(1140,352,27,13)
        matrix(2000,763,26,11)
        matrix(85,935,22,11)
        for i,s in enumerate(['OPAL     HW:01        SSD','12NOV2024   NVMe M.2','            PCIe Gen4 x4','                     PC411']):
            write(1520,362+i*91,s,62)
        write(834,790,'8SSSS0Y86538 • SAMPLE • 1TB',60)
        write(875,912,'PSID: XXXX XXXX XXXX XXXX',62)
        write(1100,991,'XXXX XXXX XXXX XXXX',61)
        for j,s in enumerate(['Halogen Free','R-R-YMZ-PC411M2','Made In China']):write(392,995+j*76,s,56)
        for j,s in enumerate(['CAN ICES-3(B) / NMB-3(B)','Yangtze Memory Technologies Co., Ltd','WARRANTY VOID IF LABEL REMOVED']):write(79,1224+j*76,s,53)
        write(930,1100,'KC   RoHS    UL    (20)   UKCA',92)
        write(1440,1252,'CE  FCC  VCCI',108)
    return np.array(im)

def blur(a,s):
    return cv2.GaussianBlur(a,(0,0),s)
def unit(a):
    return (a-a.mean())/(a.std()+1e-7)
def normal(h):
    y,x=np.gradient(h)
    vec=np.stack([-x,y,np.ones_like(x)],axis=-1)
    return np.uint8(127.5+127.49*vec/np.linalg.norm(vec,axis=-1,keepdims=True)+.5)
def grain(n,d):
    a=rng.standard_normal((n,n),dtype=np.float32)
    return unit(blur(a,d))


def coating(back):
    # Heights in texels. A 0.55 px high crown is around 11 microns at 51.2 texels per millimetre.
    s=51.2
    h=np.zeros((1126,4096),np.float32)
    def pix(x,y):return round(x*s),round(y*s)
    def line(p,w=.118,z=.61):
        cv2.polylines(h,[np.int32(np.array(p)*s+.5)],False,z,round(s*w))
    def dimple(x,y):
        cv2.circle(h,pix(x,y),round(s*.218),.38,-1)
        cv2.circle(h,pix(x,y),round(s*.163),.01,-1)
        cv2.circle(h,pix(x,y),round(s*.094),-.74,-1)
    if back:
        cv2.fillPoly(h,[np.int32(np.array(p)*s+.5) for p in survey['ridges']],.92)
        for x,y in survey['vias']:dimple(x,y)
        for i in range(7):
            y=7.7+i*1.68
            for d in [0,.255]:
                line([(77.5,y+d),(76.3,y+d),(75,y+1.33+d),(73.8,y+1.33+d),(73.46,y+1.67+d),(72.86,y+1.67+d)])
    else:
        # Paired relief follows visible fan-out only. Lines stop before their unknown endpoints.
        for k in range(9):
            y=2.22+k*1.5
            yt=2.0+k*1.25
            end=70.08+min(k,4)*.66 if k<4 else 72.79
            for a in [-1,1]:
                line([(78,y+a*.25),(77.05,y+a*.25),(76.23,y+.37+a*.142),
                    (75.6,y+.37+a*.142),(74.5,yt+.5+a*.142),(73.74,yt+.5+a*.142),
                    (end,yt+.5+max(0,73.74-end)*.94+a*.142)],.125,.93)
            dimple(77.12,y+.75)
        for k in range(4):
            y=18.34+k*.54
            line([(78,y),(76.68,y),(75.55,y-1.05),(74.95,y-1.05)],.125)
        for k in range(5):
            line([(56.2+k*.17,21.72-k*.18),(50.4+k*.15,21.72-k*.18),(49.16+k*.15,20.49-k*.18),(39.7,20.49-k*.18)],.115,.3)
        for key,x,y,w,d,m in layout['bounds']:
            if key.startswith('flash') or key=='controller':continue
            if x<28:
                for v in [y-.28*d,y+.28*d]:
                    line([(x,v),(x+1.02,v),(x+1.67,v-.48)],.18)
                    dimple(x+.78,v)
                continue
            if x<61 or y>12 or y<3.3:
                sign=rng.choice([-1,1])
                line([(x,y),(x+.45*sign,y),(x+.88*sign,y+.43),(x+1.36*sign,y+.43)],.15,.52)
                dimple(x+.76*sign,y+.31)
    h=blur(h,1.32)
    base=rng.standard_normal(h.shape,dtype=np.float32)
    fine=unit(blur(base,.8))
    rolled=unit(blur(base,3.4))
    bloom=unit(cv2.resize(grain(72,1.4),h.shape[::-1],interpolation=cv2.INTER_CUBIC))
    bumps=h+.030*fine+.029*rolled+.054*bloom
    # Slightly different flow of the coating over raised tracks. MD packed as glTF G,B.
    ao=np.ones_like(h)
    if not back:
        for _,x,y,w,d,m in layout['bounds']:
            cv2.rectangle(ao,pix(x-w/2,y-d/2),pix(x+w/2,y+d/2),0.,-1)
        ao=.37+.31*blur(ao,4)+.32*blur(ao,13)
    else:
        cv2.rectangle(ao,pix(10.29,12.53),pix(17.10,19.33),.62,-1)
        ao=blur(ao,4)
    rough=.35-.042*h+.012*fine+.012*rolled+.013*bloom
    orm=np.uint8(np.clip(np.stack([ao,rough,np.zeros_like(h)],axis=-1),0,1)*255)
    return normal(bumps),orm

def compile_glb():
    raw=(HERE/'geometry.tmp').read_bytes()
    size=struct.unpack_from('<I',raw,12)[0]
    gltf=json.loads(raw[20:20+size])
    data=bytearray(raw[28+size:])
    views=gltf['bufferViews']
    acc=gltf['accessors']
    gltf.update(textures=[],images=[])
    def append(binary):
        data.extend(bytes(-len(data)%4))
        views.append(dict(buffer=0,byteLength=len(binary),byteOffset=len(data)))
        data.extend(binary)
        return len(views)-1
    def texture(img,name,quality=None):
        buf=io.BytesIO()
        fmt='JPEG' if quality else 'PNG'
        Image.fromarray(img).save(buf,fmt,quality=quality or 92,subsampling=0)
        i=len(gltf['images'])
        gltf['images'].append(dict(name=name,mimeType='image/'+fmt.lower(),bufferView=append(buf.getvalue())))
        gltf['textures'].append(dict(source=i))
        return dict(index=i)
    for m in gltf['materials']:
        key=m['name']
        pbr=m['pbrMetallicRoughness']
        if key.startswith('mask'):
            norm,orm=coating(key=='mask_back')
            m['normalTexture']=texture(norm,key+'_normal',94)
            pbr['roughnessFactor']=1
            m['occlusionTexture']=pbr['metallicRoughnessTexture']=texture(orm,key+'_orm',93)
        elif key in ('paper','paper_back'):
            pbr['baseColorTexture']=texture(label(key=='paper_back'),key+'_print')
            m['normalTexture']=texture(normal(.037*grain(256,.6)),key+'_grain',92)
        elif key in ('mold','logic','qfn','resin','gold','alloy','ceramic','tin','solder','clay','sand','slate','laminate'):
            mold=key in ['mold','logic','qfn']
            n=768 if mold else 256
            a,b=grain(n,.77),grain(n,2.5)
            if key=='gold':
                a=unit(cv2.GaussianBlur(a,(0,0),sigmaX=7,sigmaY=.84))
            h=(.177*a+.125*b+.076*grain(n,.32)) if mold else ((.011*a+.005*b) if key=="gold" else (.021*a+.012*b))
            m['normalTexture']=texture(normal(h),key+'_normal',95)
            if mold or key in ('gold','tin','alloy','solder'):
                rough=pbr['roughnessFactor']+.014*a+.013*b
                pbr['roughnessFactor']=1.
                orm=np.uint8(255*np.stack([np.ones_like(a),np.clip(rough,.09,1),np.ones_like(a)],axis=-1))
                pbr['metallicRoughnessTexture']=texture(orm,key+'_rough',91)
            if mold:
                albedo=np.uint8(np.clip(218+21*a+16*b+7*grain(n,14),0,255))
                pbr['baseColorTexture']=texture(albedo,key+'_speckle',94)
    def read(i):
        a=acc[i]
        return np.frombuffer(data,dtype='<f4',count=3*a['count'],offset=views[a['bufferView']]['byteOffset']).reshape(-1,3).copy()
    for mesh in gltf['meshes']:
        prim=mesh['primitives'][0]
        attrs=prim['attributes']
        mat=gltf['materials'][prim['material']]
        if 'normalTexture' not in mat:continue
        key=mat['name']
        pos=read(attrs['POSITION'])*1000
        n=read(attrs['NORMAL'])
        u,v,z=80-pos[:,0],-pos[:,2],pos[:,1]
        if key in ['mask_back','paper_back']:v=22-v
        if key.startswith('mask'):
            uv=np.stack([u/80,v/22],axis=1)
        elif key.startswith('paper'):
            uv=np.stack([(u-u.min())/np.ptp(u),(v-v.min())/np.ptp(v)],axis=1)
        else:
            # Planar projection per dominant face, density set in mm. Edges use their own projection.
            axis=np.abs(n).argmax(1)
            d={'mold':12.8,'logic':11.6,'qfn':6.4,'gold':3.25}.get(key,4.)
            uv=np.stack([np.where(axis==0,-v,u),np.where(axis==1,v,-z)],axis=1)/d
        view=append(uv.astype('<f4').tobytes())
        views[view]['target']=34962
        attrs['TEXCOORD_0']=len(acc)
        acc.append(dict(bufferView=view,componentType=5126,count=len(u),type='VEC2'))
    data.extend(bytes(-len(data)%4))
    gltf['buffers'][0]['byteLength']=len(data)
    hdr=json.dumps(gltf,separators=(',',':'),ensure_ascii=False).encode()
    hdr+=b' '*(-len(hdr)%4)
    (HERE/'pc411.glb').write_bytes(struct.pack('<4sII',b'glTF',2,28+len(hdr)+len(data))+struct.pack('<I4s',len(hdr),b'JSON')+hdr+struct.pack('<I4s',len(data),b'BIN\0')+data)
    print(len(gltf['nodes']),'nodes,',len(gltf['textures']),'textures,',len(data),'bytes')

if __name__=='__main__':compile_glb()
