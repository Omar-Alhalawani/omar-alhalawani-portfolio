"""Render the three conceptual signal-system models.

Run from the repository root with Blender 4.3+:
  blender -b -t 3 --factory-startup -P scripts/render-signals.py -- fifo daq emg
Add --draft after the delimiter for a half-resolution proof.
"""

from math import cos, exp, pi, sin, radians
from pathlib import Path
from random import Random
import sys

import bpy
from bpy_extras.object_utils import world_to_camera_view
from mathutils import Vector, Euler


args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
draft = "--draft" in args
folder = Path(__file__).resolve().parents[1] / "public" / "studio"
folder.mkdir(exist_ok=True, parents=True)
front = (pi / 2, 0, 0)
right = (0, pi / 2, 0)
sc = bpy.context.scene
sc.render.engine = "CYCLES"
sc.render.threads_mode = "FIXED"
sc.render.threads = 3
sc.cycles.device = "CPU"
sc.cycles.samples = 4 if draft else 44
sc.cycles.adaptive_threshold = .032
sc.cycles.max_bounces = 4
sc.cycles.use_denoising = False
sc.cycles.sample_clamp_indirect = 4
sc.render.film_transparent = True
sc.render.resolution_x = 1050
sc.render.resolution_y = 840
sc.render.resolution_percentage = 50 if draft else 100
sc.render.image_settings.file_format = "WEBP"
sc.render.image_settings.color_mode = "RGBA"
sc.view_settings.view_transform = 'AgX'
sc.view_settings.look = 'AgX - Medium High Contrast'
sc.world.use_nodes = True
sc.world.node_tree.nodes['Background'].inputs['Color'].default_value = (.36, .44, .52, 1)
sc.world.node_tree.nodes['Background'].inputs['Strength'].default_value = .45


def material(name, rgb, metal, rough, emission=0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    inputs = m.node_tree.nodes['Principled BSDF'].inputs
    inputs['Base Color'].default_value = (*rgb, 1)
    inputs['Metallic'].default_value = metal
    inputs['Roughness'].default_value = rough
    if emission:
        inputs['Emission Color'].default_value = (*rgb, 1)
        inputs['Emission Strength'].default_value = emission
    return m


alloy = material('Aluminum', (.51, .58, .65), .92, .26)
chrome = material('Polished steel', (.59, .63, .68), .98, .135)
gold = material('Au', (.95, .52, .128), .9, .245)
bronze = material('Copper', (.56, .22, .071), .89, .3)
grey = material('Graphite', (.094, .114, .139), .82, .34)
slate = material('Titanium', (.215, .255, .285), .8, .28)
glass = material('Display', (.012, .023, .036), .57, .18)
board = material('Mask', (.016, .037, .044), .47, .34)
black = material('Onyx', (.009, .014, .022), .52, .33)
rubber = material('Polymer', (.012, .016, .022), .04, .49)
white = material('Ceramic', (.66, .69, .7), .1, .46)
amber = material('Indicator', (1, .225, .009), .19, .23, 1.4)
hot = material('Emission', (1, .344, .017), .04, .21, 3.7)
ice = material('Oscillator', (.23, .7, .97), .04, .25, 1.25)
saffron = material('Vinyl', (.86, .295, .025), .14, .37)
silk = material('Silkscreen', (.43, .52, .5), 0, .52)


def place(data, location, rotation=(0, 0, 0)):
    ob = bpy.data.objects.new(data.name, data)
    sc.collection.objects.link(ob)
    ob.location = location
    ob.rotation_euler = rotation
    return ob


def solid(vertices, faces, mat, center, rot, edge, name, smooth=False):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(vertices, [], faces)
    mesh.materials.append(mat)
    mesh.update()
    ob = place(mesh, center, rot)
    if smooth:
        for f in mesh.polygons[2:]:
            f.use_smooth = True
    if edge:
        m = ob.modifiers.new("Machining", 'BEVEL')
        m.width, m.segments = edge, 3
        m.harden_normals = True
        ob.modifiers.new('Flat faces', 'WEIGHTED_NORMAL')
    return ob


def box(x, y, z, a, b, c, mat, edge=.014, rot=(0, 0, 0)):
    vertices = [(i*a/2, j*b/2, k*c/2) for k in (-1, 1)
                for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    faces = [(3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4),
             (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
    return solid(vertices, faces, mat, (x, y, z), rot, min(edge, min(a,b,c)*.48), 'CNC')


def cyl(x, y, z, r, depth, mat, edge=.005, n=48, rot=(0, 0, 0)):
    vertices = [(r*cos(2*pi*i/n), r*sin(2*pi*i/n), k*depth/2)
                for k in (-1, 1) for i in range(n)]
    faces = [tuple(reversed(range(n))), tuple(range(n, 2*n))]
    faces.extend((i, (i+1)%n, n+(i+1)%n, n+i) for i in range(n))
    return solid(vertices, faces, mat, (x, y, z), rot, min(edge, depth*.48), 'Turned', n>12)


def wire(points, radius, mat, curved=False):
    data = bpy.data.curves.new('Wire', 'CURVE')
    data.dimensions = '3D'
    data.resolution_u = 16
    data.bevel_depth, data.bevel_resolution = radius, 3
    data.use_fill_caps = True
    data.materials.append(mat)
    spline = data.splines.new('BEZIER' if curved else 'POLY')
    if curved:
        spline.bezier_points.add(len(points)-1)
        for node, xyz in zip(spline.bezier_points, points):
            node.co = xyz
            node.handle_left_type = node.handle_right_type = 'AUTO'
    else:
        spline.points.add(len(points)-1)
        for node, xyz in zip(spline.points, points):
            node.co = (*xyz, 1)
    return place(data, (0, 0, 0))


def mark(text, center, size, mat=silk, rot=(0, 0, 0)):
    data = bpy.data.curves.new('Marking', 'FONT')
    data.body = text
    data.align_x, data.align_y = 'CENTER', 'CENTER'
    data.size, data.space_character = size, 1.18
    data.materials.append(mat)
    return place(data, center, rot)


def screw(x, y, z, r=.1):
    cyl(x,y,z,r*1.25,.036,black)
    cyl(x,y,z+.025,r,.06,alloy,.012)
    cyl(x,y,z+.056,r*.48,.008,rubber,n=6)


def smd(x,y,z,body=black):
    box(x,y,z+.045,.16,.1,.09,body)
    for k in (-1,1):
        box(x+k*.083,y,z+.043,.052,.105,.086,alloy)


def qfn(x,y,z,n,r=.45):
    box(x,y,z+.077,2*r,2*r,.154,rubber,.035)
    cyl(x-r*.71,y-r*.71,z+.155,.038,.006,grey)
    for i in range(n):
        u = (i-(n-1)/2)*1.65*r/n
        for d in (-1,1):
            box(x+u,y+d*(r+.045),z+.029,r/n,.18,.058,alloy)
            box(x+d*(r+.045),y+u,z+.029,.18,r/n,.058,alloy)


def studio(view, fill=.921, back_height=4):
    # Frame the visible geometry from its actual projected bounds, including leads.
    bpy.context.view_layer.update()
    graph = bpy.context.evaluated_depsgraph_get()
    points = []
    for ob in sc.objects:
        ev = ob.evaluated_get(graph)
        if ob.type == 'MESH':
            points.extend(ev.matrix_world @ Vector(v) for v in ev.bound_box)
        elif ob.type == 'CURVE':
            mesh = ev.to_mesh()
            step = max(1,len(mesh.vertices)//600)
            points.extend(ev.matrix_world @ mesh.vertices[i].co
                          for i in range(0,len(mesh.vertices),step))
            ev.to_mesh_clear()
    cam_data = bpy.data.cameras.new('Macro')
    cam_data.lens = 80
    cam = sc.camera = place(cam_data, Vector(view).normalized()*25)
    cam.rotation_euler = (-cam.location).to_track_quat('-Z','Y').to_euler()
    bpy.context.view_layer.update()
    xy = [world_to_camera_view(sc,cam,p) for p in points]
    x0,x1 = min(p.x for p in xy),max(p.x for p in xy)
    y0,y1 = min(p.y for p in xy),max(p.y for p in xy)
    zoom = fill/max(x1-x0,y1-y0)
    cam_data.lens *= zoom
    cam_data.shift_x = (x0+x1-1)*.5*zoom
    cam_data.shift_y = (y0+y1-1)*.4*zoom
    for xyz, power, w, h, color in [
        ((-5,-4,8),1000,5.5,5,(1,.91,.79)),
        ((-2,6,back_height),940,8,1.4,(.63,.81,1)),
        ((5,1,6),760,1.3,5,(.87,.93,1)),
        ((-6,1,1),650,2,5,(1,.53,.21)),
        ((1,-7,2),290,5,3,(.73,.83,1)),
        ((6,-2,-1),370,4,1,(1,.69,.32)),
    ]:
        light = bpy.data.lights.new('Softbox','AREA')
        light.shape = 'RECTANGLE'
        light.energy, light.color = power, color
        light.size, light.size_y = w, h
        mount = place(light,xyz)
        mount.rotation_euler = (-mount.location).to_track_quat('-Z','Y').to_euler()


def fifo():
    # An illustrative 16 × 8 memory. Illuminated row ends distinguish occupied
    # words. RD points to the oldest word, WR to the first unoccupied slot.
    for z,w,d,h,m in [
        (-.49,5.58,5.48,.18,black), (-.38,5.56,5.46,.04,gold),
        (-.24,5.74,5.64,.23,grey), (-.101,5.68,5.58,.04,bronze),
        (-.03,5.64,5.54,.1,board), (.075,4.95,4.8,.09,alloy),
        (.129,4.89,4.74,.036,black),
    ]:
        box(0,0,z,w,d,h,m,.064)
    for d in (-1,1):
        for i in range(27):
            p = (i-13)*.18
            box(p,d*2.77,-.231,.083,.12,.18,gold)
            box(d*2.82,p,-.231,.12,.083,.18,gold)
            box(p,d*2.57,.033,.1,.24,.03,gold)
            if i % 3 == 1:
                smd(d*2.641, p, .019, grey)
            else:
                cyl(d*2.635,p,.026,.046,.017,gold,n=16)
                cyl(d*2.635,p,.036,.021,.012,rubber,n=16)
        for k in (-1,1):
            screw(d*2.585,k*2.548,.047,.136)
        box(d*2.252,0,.18,.22,4.58,.09,slate)
        for p in range(10):
            box(d*2.252,(p-4.5)*.45,.23,.12,.385,.043,black)
        for j in range(5):
            box((j-2)*.79,d*2.233,.191,.68,.084,.058,bronze)
    rng = Random(32)
    for row in range(16):
        y = (row-7.5)*.266
        live = 2 <= row < 11
        box(0,y,.212,4.2,.237,.104,grey if live else black)
        for col in range(8):
            x = (col-3.5)*.451
            bit = live and rng.random()>.36
            box(x,y,.307,.416,.207,.135,gold if bit else slate,.028)
            box(x,y,.379,.36,.163,.036,amber if bit else glass,.016)
            if bit:
                box(x,y,.398,.278,.054,.01,hot)
        for d in (-1,1):
            box(d*1.953,y,.306,.13,.184,.12,amber if live else grey)
    for d,row,label in [(-1,2,'RD'),(1,11,'WR')]:
        y = (row-7.5)*.266
        box(d*2.292,y,.288,.56,.407,.159,gold,.045)
        box(d*2.292,y,.373,.48,.327,.025,black)
        mark(label,(d*2.292,y,.389),.203,hot)
        cyl(d*1.962,y,.39,.126,.066,hot,n=3,rot=(0,0,pi if d==1 else 0))
    studio((4.3,-7,7.9))


def daq():
    # Four banks of spring terminals and an illustrative displacement transducer.
    x,y = -1.31,.29
    box(x,y,-.31,3.45,4.48,1.21,grey,.161)
    box(x,y,.055,3.43,4.51,.094,gold,.038)
    box(x,y,.355,3.61,4.57,.41,black,.12)
    box(x,y,.556,3.55,4.54,.075,slate,.034)
    box(x,y,.614,3.4,4.38,.093,rubber,.048)
    for d in (-1,1):
        for i in range(10):
            yv = (i-4.5)*.33+y
            box(x+d*1.723,yv,-.369,.059,.2,.654,black)
            box(x+d*1.755,yv,-.369,.03,.144,.569,rubber)
        for corner in (-1,1):
            screw(x+d*1.5,y+corner*1.98,.665)
    box(x,y+1.645,.668,2.72,.844,.095,grey,.048)
    for d in (-1,1):
        box(x+d*1.491,y+1.579,.68,.13,.53,.061,saffron)
    mark("9219",(x-.795,y+1.666,.717),.355,white)
    for i in range(5):
        box(x+.256+i*.205,y+1.633,.717,.113,.113,.023,amber if i==0 else glass)
    # The two banks are mirrored so their plugs are accessible.
    for a in range(4):
        col = a % 2
        tx = x + (col-.5)*1.47
        ty = y + .32 - (a//2)*1.6
        sign = -1 if col==0 else 1
        box(tx,ty,.784,1.35,1.497,.318,grey,.042)
        box(tx-sign*.467,ty,.922,.276,1.42,.072,rubber)
        mark('CH '+str(a),(tx-sign*.46,ty,.96),.16,white,(0,0,pi*.5))
        for term in range(6):
            yy = ty + (term-2.5)*.234
            box(tx+sign*.12,yy,.895,.781,.219,.148,slate)
            xx = tx+sign*.213
            cyl(xx,yy,.962,.1,.036,alloy)
            cyl(xx,yy,.985,.077,.02,black)
            box(tx-sign*.105,yy,.992,.19,.145,.108,saffron,.021)
            box(tx-sign*.105,yy,1.046,.105,.016,.009,bronze)
            box(tx+sign*.592,yy,.959,.072,.024,.013,silk)
    # Recessed interface connector on the front end cap.
    box(x,y-2.25,-.361,2.875,.141,.606,black,.06)
    box(x,y-2.33,-.361,1.945,.136,.414,slate,.053)
    box(x,y-2.406,-.361,1.792,.041,.297,rubber,.02)
    for i in range(15):
        for row in (-1,1):
            box(x+(i-7)*.109,y-2.432,-.369+row*.064,.047,.063,.052,gold)
    for d in (-1,1):
        cyl(x+d*1.21,y-2.348,-.355,.151,.105,alloy,n=6,rot=front)
        cyl(x+d*1.21,y-2.405,-.355,.084,.025,black,rot=front)
    # Turned steel load cell, piston and threaded rod.
    sx,sy = 2.106,.188
    for z,r,h,m in [
        (-.828,.994,.199,slate),(-.681,1.139,.139,alloy),(-.579,1.038,.083,black),
        (-.461,.928,.214,chrome),(-.312,.85,.141,bronze),(.082,.89,.738,slate),
        (.428,.903,.087,alloy),(.494,.916,.048,black),(.555,.882,.084,gold),
        (.661,.778,.166,alloy),(.79,.665,.134,chrome),(.841,.53,.113,black),
        (1.038,.424,.43,slate),(1.242,.44,.076,chrome),(1.298,.379,.058,rubber),
        (1.694,.274,.818,chrome),(2.136,.442,.162,slate),(2.242,.403,.081,alloy),
        (2.274,.329,.045,grey)
    ]:
        cyl(sx,sy,z,r,h,m,.024,96)
    for i in range(12):
        t = i*pi/6
        screw(sx+cos(t)*1.021,sy+sin(t)*1.021,-.596,.073)
    for i in range(4):
        t = i*pi/2
        cyl(sx+cos(t)*.648,sy+sin(t)*.648,.744,.062,.009,black,n=6)
        cyl(sx,sy,.901+i*.081,.434,.036,black)
    # A small strain-relief gland with split leads on the DAQ end.
    for dy,r,h,m in [(-.83,.3,.362,black),(-1.04,.276,.143,alloy),
                   (-1.18,.224,.184,grey),(-1.31,.188,.135,black)]:
        cyl(sx,sy+dy,.103,r,h,m,.014,8 if m==alloy else 40,front)
    for i in range(4):
        cyl(sx,sy-1.42-i*.07,.103,.168-i*.008,.059,rubber,rot=front)
    for j,m in enumerate((saffron,black)):
        x0 = x+.735+.213
        y0 = y+.32-1.6-(j+.5)*.234
        cyl(x0,y0,1.071,.07,.18,alloy)
        cyl(x0,y0,1.229,.088,.207,m)
        wire([(x0,y0,1.311), (x0+.142,y0-.2,1.661),
              (.647,-2.262+j*.29,1.206), (1.179,-2.721+j*.22,.419),
              (2.005-j*.155,-2.398+j*.12,.13),(sx+.063-j*.126,sy-1.616,.104)],
             .068,m,True)
    studio((3.9,-8.8,7.3),.937,2.1)


def emg():
    # An abstracted instrument readout. These traces are entirely synthetic.
    glassy = material('Phosphor', (.003,.008,.013), .09, .22)
    glassy.node_tree.nodes['Principled BSDF'].inputs['Specular IOR Level'].default_value = .09
    grid = material('Graticule', (.074,.129,.181), .25, .43)
    box(0,0,-.664,6.36,3.308,1.54,black,.18)
    box(0,0,.043,6.218,3.168,.218,slate,.092)
    box(0,0,.146,6.054,3.034,.137,rubber,.067)
    box(-.557,0,.21,4.771,2.798,.133,grey,.066)
    box(-.557,0,.265,4.628,2.639,.067,glassy,.032)
    for d in (-1,1):
        for i in range(8):
            box(d*3.182,0,-.291-i*.128,.024,1.685,.061,grey)
        for j in range(3):
            box(d*2.887,1.633,-.347-j*.213,.284,.066,.077,slate)
        for j in range(8):
            box((j-3.5)*.612,1.653,-.741,.471,.036,.383,rubber)
    for i in range(-6,7):
        box(-.557+i*.358,0,.302,.012,2.502,.005,grid)
    for i in range(-4,5):
        box(-.557,i*.308,.303,4.299,.011,.006,grid)
    rng = Random(77)
    raw,env = [],[]
    for i in range(201):
        t = i/200
        x = -.557 + (t-.5)*4.276
        shape = sum(a*exp(-((t-t0)/s)**2)
                    for a,t0,s in ((.61,.19,.056),(.98,.48,.071),(.482,.78,.052)))
        v = .052+.563*shape
        raw.append((x,.617+v*(.3*sin(380*t)+.7*rng.uniform(-1,1)),.334))
        env.append((x,-.911+v*1.15+.012*sin(50*t),.334))
    wire(raw,.019,hot)
    wire(env,.019,ice)
    for k in range(2):
        x,y = 2.378,.844-k*1.043
        m = amber if k==0 else ice
        for j in range(13):
            a = (j-6)*.341
            box(x+.474*sin(a),y+.474*cos(a),.221,.017,.076,.015,
                silk,rot=(0,0,-a))
        cyl(x,y,.258,.399,.097,grey)
        cyl(x,y,.335,.336,.095,alloy)
        cyl(x,y,.454,.339,.201,black)
        for j in range(32):
            a = j*pi/16
            cyl(x+.337*sin(a),y+.337*cos(a),.457,.017,.188,grey,n=10)
        cyl(x,y,.554,.314,.051,slate)
        cyl(x,y,.583,.258,.021,grey)
        box(x,y+.221,.597,.039,.167,.021,m)
    for j in range(3):
        x = 2.014+j*.366
        box(x,-1.018,.26,.245,.283,.14,grey,.039)
        box(x,-1.018,.342,.139,.048,.025,amber if j==1 else silk)
    # Tilt the display toward the viewer. Its body and dials remain a rigid system.
    tilt = radians(54)
    pivot = Vector((-.645,.676,1.329))
    for obj in list(sc.objects):
        obj.rotation_euler.x += tilt
        v = obj.location.copy()
        v.rotate(Euler((tilt,0,0)))
        obj.location = pivot + v

    # Sensor and snap electrodes sit in front of the display.
    sx,sy = -.693,-1.973
    for d in (-1,1):
        x = sx+d*1.639
        for z,r,h,m in [(-.997,.869,.087,grey),(-.936,.882,.075,white),
                        (-.889,.784,.068,white),(-.821,.48,.125,slate),
                        (-.717,.372,.11,alloy),(-.593,.288,.188,black)]:
            cyl(x,sy,z,r,h,m,.032,80)
    box(sx,sy,-.423,4.317,1.362,.141,board,.066)
    for d in (-1,1):
        x = sx+d*1.639
        box(sx,sy+d*.661,-.417,3.977,.021,.047,bronze)
        cyl(x,sy,-.319,.346,.096,gold)
        cyl(x,sy,-.237,.304,.105,chrome,.028)
        cyl(x,sy,-.188,.238,.062,slate)
        cyl(x,sy,-.148,.139,.025,black)
        for j in range(14):
            a = j*pi/7
            u,v = x+.47*cos(a),sy+.47*sin(a)
            cyl(u,v,-.348,.049,.018,gold,n=14)
            cyl(u,v,-.337,.024,.015,black,n=14)
        for j in range(3):
            smd(sx+d*.718,sy+(j-1)*.245,-.348,grey)
            smd(sx+d*1.022,sy+(j-1)*.245,-.348,bronze)
        for j in range(6):
            smd(sx+(j-2.5)*.316,sy+d*.527,-.348,grey)
        for j in range(5):
            p = sx+d*.101*j
            wire([(p,sy,-.347),(p+d*.312,sy+d*.33,-.347),
                  (x-d*.411,sy+d*.33,-.347),(x,sy,-.347)],.013,bronze)
    qfn(sx,sy,-.349,6,.318)
    mark('EMG',(sx,sy,-.193),.151)
    box(sx-.718,sy-.244,-.244,.123,.056,.045,amber)
    # Output jack and shielded lead, routed clear of the display.
    for dx,r,h,m in [(2.228,.24,.347,alloy),(2.446,.214,.163,black),
                     (2.583,.195,.135,gold),(2.703,.184,.127,grey),
                     (2.892,.157,.294,black)]:
        cyl(sx+dx,sy,-.282,r,h,m,rot=right)
    for j in range(5):
        cyl(sx+2.796+j*.061,sy,-.282,.163,.023,grey,rot=right)
    for x,r,h,m in [(2.563,.268,.159,alloy),(2.72,.257,.2,black),
                    (2.856,.193,.132,gold),(3.043,.174,.28,rubber)]:
        cyl(x,.961,.968,r,h,m,rot=right)
    wire([(sx+2.989,sy,-.282),(3.352,sy,-.282),(4.046,-.833,.299),
          (3.897,.719,.882),(3.131,.961,.968)],.098,black,True)
    studio((3.463,-9.244,6.116),.937,2.1)


for build in (fifo,daq,emg):
    if set(args)-{'--draft'} and build.__name__ not in args:
        continue
    for obj in list(sc.objects):
        bpy.data.objects.remove(obj, do_unlink=True)
    build()
    sc.render.image_settings.quality = 71 if build is fifo else 78
    sc.render.filepath = str(folder / f'{build.__name__}.webp')
    bpy.ops.render.render(write_still=True)
