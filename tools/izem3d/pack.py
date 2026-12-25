# Assemble les rendus en planches WebP et exporte la géométrie (positions en % du cadre d'Izem).
import json, os, sys
import numpy as np
from PIL import Image
S='/home/claude/izem3d/'; OUT='/home/claude/scanalis/public/izem/'; os.makedirs(OUT, exist_ok=True)
op=lambda p: Image.open(S+p).convert('RGBA')
def bbox(ims):
    b=[i.getchannel('A').point(lambda v:255 if v>6 else 0).getbbox() for i in ims]
    return min(x[0] for x in b)-1,min(x[1] for x in b)-1,max(x[2] for x in b)+1,max(x[3] for x in b)+1
heads={k:[op(f'{d}/head_{r}_{c}.png') for r in range(3) for c in range(9)] for k,d in (('noel','out_xmas'),('std','out_std'))}
body=op('out_std/body.png'); arms=[op(f'out_std/arm{i}.png') for i in range(6)]
hb=bbox(heads['noel']+heads['std']); bb=bbox([body]); ab=bbox(arms)
x0,y0,x1,y1=min(hb[0],bb[0]),min(hb[1],bb[1]),max(hb[2],bb[2],ab[2]),max(hb[3],bb[3],ab[3])
BW,BH=x1-x0,y1-y0
def sheet(ims,box,cols,name,q):
    w,h=box[2]-box[0],box[3]-box[1]; rows=-(-len(ims)//cols)
    o=Image.new('RGBA',(w*cols,h*rows))
    for i,m in enumerate(ims): o.paste(m.crop(box),(i%cols*w,i//cols*h))
    o.save(OUT+name,'WEBP',quality=q,method=6,alpha_quality=85); print(name,o.size,os.path.getsize(OUT+name)//1024,'Ko')
sheet(heads['noel'],hb,9,'tete-noel-1.webp',76); sheet(heads['std'],hb,9,'tete-1.webp',78)
sheet([body],bb,1,'corps-2.webp',84); sheet(arms,ab,6,'bras-2.webp',80)
pct=lambda b:[round(100*(b[0]-x0)/BW,2),round(100*(b[1]-y0)/BH,2),round(100*(b[2]-b[0])/BW,2),round(100*(b[3]-b[1])/BH,2)]
E=json.load(open(S+'out_std/eyes.json'))
eyes=[[round(v,1) for (x,y,sx,sy) in E[f'{r},{c}'] for v in (x-x0,y-y0,sx,sy)] for r in range(3) for c in range(9)]
json.dump(dict(w=BW,h=BH,head=pct(hb),body=pct(bb),arm=pct(ab),eyes=eyes),open(S+'geo.json','w'))
print(BW,BH,pct(hb),pct(bb),pct(ab),eyes[13])
