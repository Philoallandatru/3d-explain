# /// script
# requires-python = ">=3.11,<3.13"
# dependencies = ["cadquery==2.6.1"]
# ///
import csv,json,struct
from pathlib import Path
import cadquery as cq
from itertools import combinations
here=Path(__file__).parent
src=(here/'pc411.glb').read_bytes()
j=json.loads(src[20:20+struct.unpack_from('<I',src,12)[0]])
rows=list(csv.DictReader((here/'parts.csv').open(encoding='utf-8-sig')))
keys=[x['name'] for x in j['nodes']]
assert keys==[r['id'] for r in rows] and len(set(keys))==len(rows)
assert sum(k.startswith('m2_pin_') for k in keys)==67
assert len([k for k in keys if k.startswith('pth_') and k.count('_')==1])==14
print('glTF',len(keys),len(j['textures']),flush=True)
model=cq.importers.importStep(str(here/'pc411.step')).val()
bb=model.BoundingBox()
print('STEP',bb.xlen,bb.ylen,bb.zlen,len(model.Solids()),flush=True)
assert abs(bb.xlen-80)<.001 and abs(bb.ylen-22)<.001 and bb.zlen<2.301
solids=model.Solids()
items=[(s,s.BoundingBox(),i) for i,s in enumerate(solids)]
bad=0
for (a,m,i),(b,n,k) in combinations(items,2):
    if m.xmin>=n.xmax-1e-5 or n.xmin>=m.xmax-1e-5 or m.ymin>=n.ymax-1e-5 or n.ymin>=m.ymax-1e-5 or m.zmin>=n.zmax-1e-5 or n.zmin>=m.zmax-1e-5:continue
    if (vol:=a.intersect(b).Volume())>1e-7:
        print('Overlap',i,k,round(vol,7),[(round(80-(t.xmin+t.xmax)/2,2),round((t.ymin+t.ymax)/2,2),round(t.zmin,3)) for t in [m,n]],flush=True)
        bad+=1
print('interferences',bad)
assert bad==0
