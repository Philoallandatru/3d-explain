"""Measure exposed board features from the two full-board views. No photographs in exports."""
import json
import sys
from pathlib import Path

import cv2
import numpy as np

HERE = Path(__file__).parent
# Landmarks in 3669-wide reference view. u from mount to edge, v down from the top of photo 1.
anchors = [
    [[596, 1854], [772, 2568], [3054, 1272], [3225, 1875]],
    [[599, 1507], [633, 2269], [3287, 1391], [3333, 2048]],
]
board = [[0, 0], [0, 22], [80, 1.075], [80, 20.925]]
checks = [
    [[646, 1876], [687, 1864], [696, 2079], [817, 2508], [860, 2497], [2927, 1268], [3117, 1942]],
    [[677, 2245], [722, 2241], [669, 2021], [673, 1548], [717, 1546], [3204, 2092], [3148, 1362]]
]
report = {}
for side, points, probes in zip(('front', 'back'), anchors, checks):
    H = cv2.getPerspectiveTransform(np.float32(points), np.float32(board))
    mm = cv2.perspectiveTransform(np.float32([probes]), H)[0]
    if side == 'back':
        mm[:, 1] = 22 - mm[:, 1]
    report[side] = dict(anchors=points, check_px=probes, check_uv=np.round(mm.astype(float), 3).tolist())

# Trace ridges and covered via impressions. Fit locations only, never use brightness as albedo.
image = cv2.imdecode(np.fromfile(sys.argv[1], np.uint8), 0)
r = image.shape[1] / 3669
assert image.shape == (3072,4096)
x0, y0 = round(760*r), round(1380*r)
gray = image[y0:round(2220*r),x0:round(3190*r)]
def xy(a):
    px = ((a + [x0,y0])/r).astype(np.float32)
    return cv2.perspectiveTransform(px.reshape(1,-1,2), H)[0].astype(float).round(3)
def inside(x, y):
    return .47 < y < 21.47 and 4.5 < x < 76.8 and not (9.7<x<17.9 and 11.9<y<20.95)
# Detect small round impressions separately in two regions with different incidence angles.
scores = []
for px,py in [(1190,1656),(2881,1466)]:
    x,y=round(px*r),round(py*r)
    scores.append(cv2.matchTemplate(gray,image[y-9:y+10,x-9:x+10],cv2.TM_CCOEFF_NORMED))
score=np.maximum(*scores)
v,u = np.where((score==cv2.dilate(score,np.ones((17,17),np.uint8))) & (score>.739))
vias = [p.tolist() for p in xy(np.stack([u+9,v+9],1)) if inside(*p)]
# Slender reflected edges are encoded as contour measurements in mm. Avoid the rear label.
high=gray.astype(float)-cv2.GaussianBlur(gray,(0,0),4)
binary=((high>31)&(gray>85)).astype('uint8')
binary=cv2.morphologyEx(binary,cv2.MORPH_CLOSE,cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(5,5)))
contours,_=cv2.findContours(binary,cv2.RETR_LIST,cv2.CHAIN_APPROX_SIMPLE)
ridges=[]
for c in contours:
    if cv2.arcLength(c,True)<58: continue
    pts=xy(cv2.approxPolyDP(c,1.2,True).reshape(-1,2))
    if all(inside(*p) for p in pts) and len(pts)>=2:
        ridges.append(pts.tolist())
print(report, len(vias),len(ridges),sum(map(len,ridges)))
(HERE/'survey.json').write_text(json.dumps(dict(report=report,vias=vias,ridges=ridges),separators=(',',':')))
