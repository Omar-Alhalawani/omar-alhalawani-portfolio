"""Run blender -b -t 3 -P scripts/render-package.py from the project root.
The three physically modelled planes share an orthographic camera for assembly.
"""
import bpy, math, random, subprocess, os
from mathutils import Vector
from pathlib import Path
bpy.ops.wm.read_factory_settings(use_empty=True)
sc=bpy.context.scene
sc.render.engine='CYCLES'
sc.cycles.samples=int(os.environ.get('ART_SAMPLES',42))
sc.cycles.use_denoising=False
sc.cycles.max_bounces=3
sc.cycles.sample_clamp_indirect=2
sc.cycles.sample_clamp_direct=4
sc.cycles.transparent_max_bounces=2
sc.render.film_transparent=True
sc.render.resolution_x=1800
sc.render.resolution_y=1440
sc.render.resolution_percentage=int(os.environ.get('ART_SIZE',100))
sc.view_settings.view_transform='AgX'
sc.view_settings.look='AgX - Medium High Contrast'
sc.world=bpy.data.worlds.new('Studio')
sc.world.color=(.24,.26,.32)
studio=Path('public/studio')
studio.mkdir(parents=True,exist_ok=True)
random.seed(28)
def mat(name,c,metal=0,rough=.26,power=0):
    m=bpy.data.materials.new(name)
    m.use_nodes=True
    s=m.node_tree.nodes.get('Principled BSDF').inputs
    s['Base Color'].default_value=(*c,1)
    s['Metallic'].default_value=metal
    s['Roughness'].default_value=rough
    if power:
        s['Emission Color'].default_value=(*c,1)
        s['Emission Strength'].default_value=power
    return m
black=mat('Mask',(.009,.016,.023),.45,.38)
ceramic=mat('Ceramic',(.014,.017,.025),.12,.36)
steel=mat('Brushed',(.45,.49,.52),.95,.27)
gun=mat('Titanium',(.075,.098,.14),.88,.25)
gold=mat('Gold',(1,.525,.11),.95,.25)
copper=mat('Copper',(.55,.21,.054),.95,.25)
lit=mat('Bond', (1,.36,.024),.68,.29,2.2)
etch=mat('Etch',(.29,.36,.41),.7,.19)
glass=mat('Die',(.02,.055,.08),.84,.10)
silicon=[mat('Gate'+str(i),(.025*i,.047*i,.069*i),.92,.1+i*.023) for i in range(1,7)]
def orient(o,p):
    o.location=p
    o.rotation_euler=(-Vector(p)).to_track_quat('-Z','Y').to_euler()
def light(pos,color,energy,w,h):
    lamp=bpy.data.lights.new('Panel','AREA')
    lamp.energy=energy
    lamp.color=color
    lamp.shape='RECTANGLE'
    lamp.size=w
    lamp.size_y=h
    o=bpy.data.objects.new('Panel',lamp)
    sc.collection.objects.link(o)
    orient(o,pos)
light((-6,-4,7),(.77,.88,1),940,6,3)
light((3,6,4),(.60,.79,1),1180,5,1.6)
light((1,-6,.8),(1,.47,.13),300,6,.62)
light((-6.1,6.2,4.6),(.78,.91,1),165,1.6,5)
light((7,2,1.3),(1,.73,.35),425,3,1)
cam=bpy.data.cameras.new('Axonometric')
cam.type='ORTHO'
cam.ortho_scale=9.7
sc.camera=bpy.data.objects.new('Camera',cam)
sc.collection.objects.link(sc.camera)
orient(sc.camera,(6,-10,6.35))
cache={}
def box(x,y,z,w,d,h,m,b=0,a=0):
    k=(round(w,5),round(d,5),h,m.name,b)
    if k not in cache:
        data=bpy.data.meshes.new(m.name)
        data.from_pydata([(i*w/2,j*d/2,l*h/2) for l in (-1,1) for j in (-1,1) for i in (-1,1)],[],[(0,2,3,1),(4,5,7,6),(0,1,5,4),(1,3,7,5),(3,2,6,7),(2,0,4,6)])
        data.materials.append(m)
        cache[k]=data
    o=bpy.data.objects.new(m.name,cache[k])
    layer.objects.link(o)
    o.location=(x,y,z)
    o.rotation_euler.z=a
    if b:
        mod=o.modifiers.new('Milled','BEVEL')
        mod.width=b
        mod.segments=3
        mod.harden_normals=True
def via(x,y,z,r,m):
    k=(r,m.name)
    if k not in cache:
        data=bpy.data.meshes.new(m.name)
        verts=[(r*math.cos(i*math.pi/8),r*math.sin(i*math.pi/8),v) for v in (-.006,.006) for i in range(16)]
        data.from_pydata(verts,[],[tuple(range(16,32))]+[(i,(i+1)%16,(i+1)%16+16,i+16) for i in range(16)])
        data.materials.append(m)
        cache[k]=data
    o=bpy.data.objects.new('Pad',cache[k])
    layer.objects.link(o)
    o.location=(x,y,z)
def across(side,x,y):
    return [(x,y),(-y,x),(-x,-y),(y,-x)][side]
def edge(i,x,y,z,w,d,h,m,b=0):
    box(*across(i,x,y),z,w,d,h,m,b,i*math.pi/2)
def trace(i,points,z,m,width=.012):
    for p,q in zip(points,points[1:]):
        dx,dy=q[0]-p[0],q[1]-p[1]
        edge_angle=i*math.pi/2+math.atan2(dy,dx)
        box(*across(i,p[0]+dx/2,p[1]+dy/2),z,math.hypot(dx,dy)+.004,width,.003,m,0,edge_angle)
def array(n,step,z,r,m):
    for x in range(n):
        for y in range(n):
            via((x-(n-1)/2)*step,(y-(n-1)/2)*step,z,r,m)
def capacitors(i,x,y,z,n,s):
    for j in range(n):
        u=x+s*(j-(n-1)/2)
        edge(i,u,y,z,s*.62,s*1.32,.062,ceramic,.008)
        for t in (-1,1):
            edge(i,u,y+t*s*.55,z,s*.68,s*.37,.071,steel,.008)
def make_plate(w,thickness):
    box(0,0,0,w,w,thickness,black,.036)
    for dz in [-.25,.15,.39]:
        box(0,0,dz*thickness,w+.002,w+.002,.007,copper if dz<.3 else gold)
    for i in range(4):
        edge(i,0,-w/2+.085,thickness/2+.002,w-.17,.012,.003,steel)
def board():
    make_plate(6.28,.2)
    array(24,.169,.11,.052,gold)
    for i in range(4):
        for j in range(-23,24):
            x=j*.08
            drift=.18 if j<0 else -.18
            trace(i,[(x,-2),(x,-2.22),(x-drift,-2.4),(x-drift,-2.82)],.105,random.choice([copper,gun,gold,gun]),.017)
            via(*across(i,x-drift,-2.86),.106,.022,gold)
        for x in [-2.88,2.88]:
            via(*across(i,x,-2.88),.11,.14,steel)
            via(*across(i,x,-2.88),.12,.086,black)
        for x in [-2.37,2.37]:
            capacitors(i,x,-2.63,.144,5,.104)
            capacitors(i,x,-2.31,.144,5,.104)
        for x in [-1.54,0,1.54]:
            edge(i,x,-2.62,.19,.95,.47,.145,ceramic,.036)
            edge(i,x,-2.62,.267,.8,.35,.012,gun,.005)
            for j in range(-6,7):
                for y in [-2.88,-2.36]:
                    edge(i,x+j*.065,y,.15,.032,.157,.052,steel,.008)
        for x in [-.77,.77]:
            capacitors(i,x,-2.64,.14,3,.115)
        for j in range(40):
            edge(i,(j-19.5)*.134,-3.144,-.03,.07,.02,.11,gold,.008)
def carrier():
    make_plate(5.08,.156)
    array(27,.112,.087,.033,copper)
    for i in range(4):
        for j in range(-23,24):
            x=j*.064
            end=x*1.5
            trace(i,[(x,-1.45),(x,-1.55),(end,-1.55-abs(x-end)),(end,-2.37)],.084,[gold,steel,copper,gun][abs(j)%4],.022)
            edge(i,end,-2.4,.092,.06,.145,.016,gold,.007)
            edge(i,end,-2.534,-.033,.056,.024,.075,gold)
            if j%3==0:
                via(*across(i,x,-1.56),.094,.028,lit)
        for x in [-1.54,-.55,.55,1.54]:
            capacitors(i,x,-2.105,.126,7,.116)
        for t in range(25):
            edge(i,(t-12)*.16,-1.905,-.145,.10,.095,.135,gold,.036)
        via(*across(i,2.28,-2.28),.094,.106,gold)
        via(*across(i,2.28,-2.28),.1,.053,ceramic)
        edge(i,0,-2.537,.049,4.96,.018,.015,lit)
def die():
    box(0,0,0,3.73,3.73,.22,steel,.064)
    box(0,0,-.09,3.72,3.72,.075,gold,.03)
    box(0,0,.081,3.61,3.61,.125,gun,.025)
    box(0,0,.155,3.4,3.4,.06,gold,.017)
    box(0,0,.195,3.34,3.34,.068,glass,.012)
    for i in range(4):
        edge(i,0,-1.744,.15,3.5,.03,.022,steel,.007)
        for j in range(48):
            edge(i,(j-23.5)*.066,-1.631,.233,.033,.06,.008,gold)
            edge(i,(j-23.5)*.068,-1.796,-.142,.038,.04,.058,gold)
        for j in range(2):
            edge(i,0,-1.58+.02*j,.232,3.17,.009,.003,lit if j==0 else steel)
        edge(i,0,-1.86,-.067,3.6,.015,.021,lit)
    for x in range(8):
        for y in range(8):
            xx=(x-3.5)*.376
            yy=(y-3.5)*.376
            m=silicon[random.choice([0,1,3,4,5])]
            box(xx,yy,.231,.355,.351,.003,m)
            for j in range(9):
                edge((x//2)%2,xx if (x//2)%2==0 else yy,(yy if (x//2)%2==0 else -xx)+.034*(j-4),.235,.309,.012,.002,random.choice([gun,gun,etch,copper]))
            box(xx+.115,yy+.08,.24,.056,.145,.003,random.choice([etch,gun,gold]))
    for i in range(4):
        for j in range(3):
            edge(i,0,-.755+(j-1)*.012,.248,3.06,.006,.002,[gun,gold,gun][j])
        edge(i,0,-.018,.25,3.06,.01,.002,gold)
        edge(i,0,-1.519,.25,3.06,.008,.002,gold)
for name,model in [('board',board),('carrier',carrier),('die',die)]:
    layer=bpy.data.collections.new(name)
    sc.collection.children.link(layer)
    model()
    if name!='die':
        width=3.74 if name=='carrier' else 5.05
        box(0,0,.52,width,width,.04,black)
        layer.objects[-1].visible_camera=False
    sc.render.filepath=str(studio.resolve()/('raw-'+name+'.png'))
    bpy.ops.render.render(write_still=True)
    for w,suffix in [(1220,''),(680,'-sm')]:
        subprocess.run(['convert',sc.render.filepath,'-resize',str(w)+'x','-quality','81','-define','webp:method=6',str(studio/(name+suffix+'.webp'))],check=True)
    Path(sc.render.filepath).unlink()
    layer.hide_render=True
