"""Blender 4.3 / Cycles. From the root, blender -b --factory-startup -P scripts/render-benches.py
Optional: -- --draft memory board handset link guide carriage. Drafts go to qa-artifacts.
Dimensions in arbitrary units. Orthographic centers also define the UI's hit targets.
"""
import sys
import subprocess
import importlib
from math import pi, sin, cos, radians
from pathlib import Path
from random import Random
import bpy
from mathutils import Vector

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
studio = importlib.import_module('render-instruments')
scene, paint = studio.scene, studio.paint
prism, cyl, route, mark = studio.prism, studio.cyl, studio.route, studio.mark
pad, bolt, smd, qfn = studio.pad, studio.bolt, studio.smd, studio.qfn
black, ink, resin = studio.black, studio.ink, studio.resin
rim, satin, bead = studio.rim, studio.satin, studio.bead
gold, copper, trace = studio.gold, studio.copper, studio.trace
ceramic = paint('Graphite ceramic', (.011, .017, .024), .12, .5)
ceramic.node_tree.nodes['Principled BSDF'].inputs['Specular IOR Level'].default_value=.16
socket = paint('Smoked socket', (.055, .074, .098), .74, .26)
foil = paint('Etched bus', (.29, .134, .042), .90, .28)
draft = studio.draft
folder = studio.output if not draft else studio.output.parents[1] / 'qa-artifacts'
folder.mkdir(parents=True, exist_ok=True)


def reset():
    for obj in list(scene.objects):
        bpy.data.objects.remove(obj, do_unlink=True)
    studio.transform = studio.frame()


def camera(span, az, el):
    view = bpy.data.cameras.new('Registration')
    camera = bpy.data.objects.new('Registration', view)
    scene.collection.objects.link(camera)
    scene.camera = camera
    view.sensor_fit = 'HORIZONTAL'
    view.type, view.ortho_scale = 'ORTHO', span
    a, e = radians(az), radians(el)
    camera.location = Vector((sin(a)*cos(e), -cos(a)*cos(e), sin(e)))*25
    camera.rotation_euler = (-camera.location).to_track_quat('-Z', 'Y').to_euler()


def laminate(w,h):
    for z,t,m in [(-.23,.095,black),(-.167,.032,copper),(-.106,.09,ink),
                  (-.056,.018,gold),(-.024,.048,ink)]:
        prism((0,0,z),(w,h,t),m,.009,radius=.168)
    for i in range(int((w-1)/.155)):
        x=(i-(int((w-1)/.155)-1)*.5)*.155
        prism((x,-h/2,-.118),(.08,.022,.134),gold,.007)
        prism((x,.13-h/2,.006),(.076,.244,.012),copper,.003)
    for s in (-1,1):
        for j in (-1,1):
            x,y=s*(w/2-.284),j*(h/2-.284)
            cyl((x,y,.019),.201,.038,gold)
            cyl((x,y,.042),.181,.024,black)
            bolt((x,y,.091),.145)


def memory():
    camera(11.4,11,56)
    laminate(10,5.96)
    for side in (-1,1):
        for i in range(32):
            x=(i-15.5)*.27
            y=side*2.68
            if i%8 in (0,7):
                pad(x,y,r=.048)
            else:
                smd(x,y,mat=copper if i%4==0 else resin,scale=.95)
            route([(x,y,.005),(x,y-side*.22,.005),(x+.1,y-side*.32,.005)],.009,trace)
        for i in range(17):
            y=(i-8)*.28
            for k in (0,1):
                x=side*(4.472+.27*k)
                if k:
                    pad(x,y,r=.063)
                else:
                    prism((x,y,.074),(.213,.236,.14),satin,.023)
                    prism((x,y,.148),(.176,.165,.056),resin,.016)
        for k in range(3):
            y=side*(.032+k*.037)
            route([(-4.37,y,.008),(4.37,y,.008)],.011,foil)
    for i in range(8):
        x,y=(i%4-1.5)*2.16,1.24 if i<4 else -1.24
        for k in range(8):
            u=x+(k-3.5)*.22
            for d in (-1,1):
                prism((u,y+d*1.031,.059),(.13,.26,.095),gold,.013)
                prism((u,y+d*1.055,.113),(.115,.14,.075),satin,.015)
        for z,w,h,t,m,b,r in [(.057,2.06,2.115,.1,black,.038,.105),
                              (.129,2.02,2.054,.102,bead,.032,.105),
                              (.18,1.98,2.02,.051,rim,.018,.105),
                              (.217,1.91,1.95,.052,black,.009,.092),
                              (.307,1.822,1.864,.165,socket,.036,.105),
                              (.397,1.752,1.785,.041,ceramic,.016,.096)]:
            prism((x,y,z),(w,h,t),m,b,radius=r)
        for k in range(8):
            u=x+(k-3.5)*.186
            prism((u,y-.24,.423),(.145,.183,.013),black,.006)
            prism((u,y-.24,.43),(.112,.139,.014),bead,.006)
        cyl((x+.681,y+.69,.422),.037,.008,gold,b=0)
        for j in (-1,1):
            for k in range(6):
                prism((x+j*.963,y+(k-2.5)*.268,.21),(.047,.133,.081),copper,.008)
    return 1710,1050


def panel(tall):
    w,h=(6.5,9) if tall else (10,5.6)
    camera(w,0,72)
    laminate(w-.36,h-.39)
    rng=Random(482)
    # Panel coordinates measured from top left. Keep in sync with board.css.
    def pos(u,v,z=0):
        return (u-w/2,h/2-v,z)
    def line(u,v,U,V):
        route([pos(u,v,.008),pos(u,v+(V-v)*.33,.008),
               pos(U,v+(V-v)*.71,.008),pos(U,V,.008)],.008,trace)
    for n in range(8):
        u=1.05+n*.65
        for k in range(4):
            line(u+(k-1.5)*.072,2.62,2.951+(n*4+k)*.034,1.54)
        for v in [2.62,3.9]:
            if v<3:
                prism(pos(u,v,.077),(.407,.328,.134),rim,.029)
                prism(pos(u,v,.144),(.311,.32,.065),black,.017)
                prism(pos(u,v,.2),(.262,.258,.11),studio.off,.032)
            else:
                for d in (-1,1):
                    for a in (-1,1):
                        prism(pos(u+d*.157,v+a*.497,.035),(.084,.194,.06),rim,.007)
                prism(pos(u,v,.091),(.558,1.03,.18),black,.032)
                prism(pos(u,v,.212),(.524,.985,.16),satin,.038)
                prism(pos(u,v,.299),(.425,.865,.05),socket,.023)
                prism(pos(u,v,.326),(.354,.782,.028),black,.014)
        pad(*pos(u,5.018),r=.039)
        for d in (-1,1):
            smd(*pos(u,.55+d*.079),mat=rng.choice([resin,copper]),scale=.8)
    cx,cy=(3.25,6.85) if tall else (7.75,3.07)
    for dx,dy in [(0,-1),(-1,0),(0,0),(1,0),(0,1)]:
        u,v=cx+dx*1.17,cy+dy*1.17
        for k in range(3):
            line(u+(k-1)*.172,v,4.13+k*.09+dx*.24,1.52)
        prism(pos(u,v,.088),(1.01,1.03,.163),black,.061)
        prism(pos(u,v,.19),(.965,.984,.091),satin,.037)
        for i in (-1,1):
            for j in (-1,1):
                cyl(pos(u+i*.369,v+j*.371,.245),.05,.033,black,n=18)
        cyl(pos(u,v,.266),.416,.08,black)
        cyl(pos(u,v,.369),.382,.198,studio.amber if dx==dy else socket,b=.048,n=64)
        cyl(pos(u,v,.466),.332,.018,studio.amber if dx==dy else ceramic,b=.008,n=64)
    for u,d in [(1.59,.642),(3.4,1.23),(5,.625)]:
        qfn(*pos(u,1.312)[:2],d,9 if d<1 else 17)
        if d>1:
            mark(pos(u,1.219,.118),'ZYNQ',.233)
            mark(pos(u,1.49,.118),'XC7Z020',.105)
    for u in [.68,2.275,4.415,5.76]:
        for j in range(6):
            smd(*pos(u,.903+j*.155),mat=rng.choice([black,bead,copper]))
    for u in [1.01,5.425]:
        for j in range(4):
            pad(*pos(u,.81+j*.25),r=.04)
    if not tall:
        studio.header(2.74,2.087,12,.232)
        for i in range(11):
            for j in range(2):
                if j and 3 <= i <= 7:
                    continue
                smd(*pos(6.56+i*.24,1.107+j*.146),mat=rng.choice([black,bead,copper]))
    else:
        for x in [-2.48,2.48]:
            for n in range(12):
                pad(x,-1.079-.25*n,r=.056)
            qfn(x*.62,-1.153,.574,7)
    for u,v in [(cx-1.546,cy+1.296),(cx+1.546,cy+1.296)]:
        cyl(pos(u,v,.171),.229,.342,black)
        cyl(pos(u,v,.348),.218,.055,satin)
        prism(pos(u,v,.384),(.263,.041,.014),bead,0)
    return (1040,1440) if tall else (1600,896)


def link():
    scene.render.resolution_x, scene.render.resolution_y = 1584,720
    studio.lumalink(live=True)
    return 1584,720


def gantry(part):
    camera(8.4,0,16)
    studio.transform=studio.frame((0,.49,-3.9))
    if part=='carriage':
        studio.carriage()
    else:
        studio.cross_rail()
        for s in (-1,1):
            x=s*3.388
            prism((x,-.19,4.35),(.83,1.31,1.34),bead,.081)
            prism((x,-.857,4.35),(.71,.087,1.211),satin,.037)
            prism((x,-.911,4.35),(.58,.036,1.069),socket,.017)
            for z in (4.11,4.76):
                cyl((x,-.269,z),.19,1.584,gold,studio.front)
                cyl((x,-.269,z),.145,1.634,rim,studio.front)
                bolt((x,-1.106,z),.109,studio.front)
                cyl((s*3.028,-.266,z),.151,.359,satin,studio.side)
            cyl((x,-.269,5.06),.185,.155,satin)
            bolt((x,-.269,5.183),.121)
            for off in (-.216,.216):
                bolt((x+off,-.935,4.435),.052,studio.front)
            for i in range(9):
                prism((x,-.42,3.648+i*.036),(.669,.695,.019),black,.005)
    return 1512,756


for name in (['memory','board','handset','link','guide','carriage'] if __name__ == '__main__' else []):
    selected=set(studio.args)-{'--draft'}
    if selected and name not in selected:
        continue
    reset()
    if name in ('guide','carriage'):
        dims=gantry(name)
    elif name in ('board','handset'):
        dims=panel(name=='handset')
    else:
        dims=link() if name=='link' else memory()
    studio.lighting()
    for light in scene.objects:
        if light.type == 'LIGHT' and light.location.y > 4:
            light.data.energy *= .54
    scene.render.resolution_x, scene.render.resolution_y = dims
    scene.cycles.samples = 4 if draft else 32
    scene.render.image_settings.quality = 84
    scene.render.filepath=str(folder / (name+'-bench.webp'))
    bpy.ops.render.render(write_still=True)
    if not draft and name in ('board', 'memory'):
        small_width = '900x' if name == 'board' else '912x'
        subprocess.run(['convert', scene.render.filepath, '-resize', small_width, '-quality', '86',
                        str(folder / (name+'-bench-sm.webp'))], check=True)
