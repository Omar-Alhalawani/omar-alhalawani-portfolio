"""Build conceptual product illustrations. Run from the repo root with Blender 4.3:

blender -b -t 3 --factory-startup -P scripts/render-instruments.py
Pass one or more of fpga, lumalink, cubex after -- to rebuild selected models.
The optional --draft writes lower-resolution images in place for a quick preview.
"""

from math import cos, sin, pi, radians
from pathlib import Path
from random import Random
import sys

import bpy
from mathutils import Vector, Euler, Matrix


args = sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
draft = '--draft' in args
output = Path(__file__).resolve().parents[1] / 'public' / 'studio'
output.mkdir(parents=True, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.render.threads_mode = 'FIXED'
scene.render.threads = 3
scene.cycles.samples = 5 if draft else 48
scene.cycles.sample_clamp_indirect = 2
scene.cycles.max_bounces = 4
scene.cycles.use_denoising = False
scene.cycles.use_adaptive_sampling = True
scene.cycles.adaptive_threshold = .045
scene.render.film_transparent = True
scene.render.image_settings.file_format = 'WEBP'
scene.render.image_settings.color_mode = 'RGBA'
scene.render.resolution_x, scene.render.resolution_y = 1050, 840
scene.render.resolution_percentage = 50 if draft else 100
scene.view_settings.look = 'AgX - Medium High Contrast'
scene.world = bpy.data.worlds.new('Softbox')
scene.world.color = (.22, .28, .36)
zero = (0, 0, 0)
front = (pi/2, 0, 0)
side = (0, pi/2, 0)
shapes = {}
transform = Matrix.Identity(4)


def paint(name, rgb, metal=0, rough=.34, emit=0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    inputs = mat.node_tree.nodes['Principled BSDF'].inputs
    inputs['Base Color'].default_value = (*rgb, 1)
    inputs['Metallic'].default_value = metal
    inputs['Roughness'].default_value = rough
    if emit:
        mat.cycles.emission_sampling = 'NONE'
        inputs['Emission Color'].default_value = (*rgb, 1)
        inputs['Emission Strength'].default_value = emit
    return mat


ink = paint('PCB', (.019, .03, .044), .52, .28)
black = paint('Black polymer', (.008, .011, .015), .06)
resin = paint('Epoxy', (.027, .03, .036), .14, .52)
bead = paint('Glass bead aluminum', (.13, .155, .185), .83)
rim = paint('Machined aluminum', (.6, .67, .74), .94, .21)
satin = paint('Satin', (.41, .48, .54), .81, .29)
gold = paint('Gold', (.94, .49, .10), .86, .23)
copper = paint('Exposed copper', (.71, .30, .064), .90, .31)
amber = paint('Anodized orange', (.89, .29, .022), .55, .27)
trace = paint('Solder mask', (.065, .082, .088), .68, .26)
silk = paint('Silkscreen', (.54, .62, .64), .14)
cream = paint('Ceramic', (.78, .73, .62))
lamp = paint('On', (1, .32, .014), .12, .22, 5)
off = paint('Off', (.16, .054, .005), .52, .22)
glass = paint('Lens coating', (.008, .022, .038), .55, .08)


def frame(pos=zero, rot=zero):
    return Matrix.Translation(Vector(pos)) @ Euler(rot).to_matrix().to_4x4()


def mesh(name, verts, faces, mat):
    data = bpy.data.meshes.new(name)
    data.from_pydata(verts, [], faces)
    data.materials.append(mat)
    data.update()
    return data


def put(data, pos, rot=zero, bevel=0):
    obj = bpy.data.objects.new(data.name, data)
    scene.collection.objects.link(obj)
    obj.matrix_world = transform @ frame(pos, rot)
    if bevel:
        mod = obj.modifiers.new('Edge break', 'BEVEL')
        mod.width, mod.segments, mod.harden_normals = bevel, 3, True
        obj.modifiers.new('Flat faces', 'WEIGHTED_NORMAL')
    return obj


def prism(p, dims, mat, b=.018, a=zero, n=4, radius=0):
    key = dims, mat.name, n, radius
    if key not in shapes:
        x, y, z = (v/2 for v in dims)
        if radius:
            poly = [(i*(x-radius)+radius*cos(k*pi/16), j*(y-radius)+radius*sin(k*pi/16))
                    for i, j, off in [(1, 1, 0), (-1, 1, 8), (-1, -1, 16), (1, -1, 24)]
                    for k in range(off, off+9)]
        elif n == 4:
            poly = [(-x,-y), (x,-y), (x,y), (-x,y)]
        else:
            poly = [(x*cos(i*2*pi/n), y*sin(i*2*pi/n)) for i in range(n)]
        n = len(poly)
        vertices = [(x, y, h) for h in (-z, z) for x,y in poly]
        faces = [tuple(reversed(range(n))), tuple(range(n, n*2))]
        faces.extend((i, (i+1)%n, n+(i+1)%n, n+i) for i in range(n))
        shapes[key] = mesh(mat.name, vertices, faces, mat)
    return put(shapes[key], p, a, b)


def cyl(p, r, h, mat, a=zero, b=.007, n=40):
    return prism(p, (r*2, r*2, h), mat, b, a, n)


def route(points, r, mat, smooth=False):
    path = bpy.data.curves.new('Cable', 'CURVE')
    path.dimensions = '3D'
    path.bevel_depth, path.bevel_resolution = r, 2 if smooth else 1
    path.use_fill_caps = True
    line = path.splines.new('BEZIER' if smooth else 'POLY')
    if smooth:
        line.bezier_points.add(len(points)-1)
        for point, p in zip(line.bezier_points, points):
            point.co = p
            point.handle_left_type = point.handle_right_type = 'AUTO'
    else:
        line.points.add(len(points)-1)
        for point, p in zip(line.points, points):
            point.co = (*p, 1)
    path.materials.append(mat)
    return put(path, zero)


def mark(pos, text, size=.11, mat=silk, a=zero):
    data = bpy.data.curves.new('Legend', 'FONT')
    data.body, data.size = text, size
    data.align_x = data.align_y = 'CENTER'
    data.space_character = 1.065
    data.materials.append(mat)
    return put(data, pos, a)


def pad(x, y, z=0, r=.062):
    cyl((x,y,z+.007), r, .015, gold, b=0, n=16)
    cyl((x,y,z+.016), r*.58, .003, black, b=0, n=16)


def bolt(p, r=.092, a=zero):
    cyl(p, r, r*.55, rim, a, b=.009, n=24)
    top = Vector(p) + Euler(a).to_matrix() @ Vector((0,0,r*.28))
    cyl(top, r*.51, .004, black, a, b=0, n=6)


def smd(x, y, z=0, mat=resin, scale=1):
    prism((x,y,z+.038*scale),(.19*scale,.092*scale,.074*scale),rim,.009)
    prism((x,y,z+.044*scale),(.12*scale,.094*scale,.09*scale),mat,.008)


def qfn(x, y, w, n):
    prism((x,y,.057), (w,w,.114), resin, .032)
    for side in range(4):
        for j in range(n):
            delta = (j-(n-1)/2) * w*.8/n
            u, v = (side%2-.5)*2*(w/2+.043), delta
            if side >= 2:
                u, v = v, u
            prism((x+u,y+v,.046), (.12,.035,.052), satin, .008, (0,0,pi/2 if side>1 else 0))
    cyl((x-w*.35,y-w*.35,.115), .03, .006, silk, b=0)


def header(x, y, n, pitch=.21):
    prism((x,y,.111), (n*pitch,.41,.212), black, .029)
    for i in range(n):
        for s in (-1,1):
            prism((x+(i-(n-1)*.5)*pitch,y+.095*s,.284),(.057,.057,.5),gold,.01)


def fpga():
    rng = Random(63)
    prism((0,0,-.1), (9,6.7,.2), ink,.028, radius=.18)
    prism((0,0,-.125), (9.003,6.703,.023), copper,.004, radius=.18)
    for x in (-4.16,4.16):
        for y in (-3,3):
            cyl((x,y,-.29),.153,.2,bead,n=6)
            pad(x,y,r=.186)
            bolt((x,y,.05), .138)
    # Routing fans and exposed vias, organic variation on the masked board.
    for i in range(4):
        for j in range(29):
            t = (j-14)*.078
            a = i*pi/2
            end = rng.uniform(2.4,4.19) if i%2==0 else rng.uniform(1.83,2.56)
            split = 1.18+abs(t)*.39
            offset = t*.38
            points = [(x*cos(a)-y*sin(a)-.12,x*sin(a)+y*cos(a)+.25,.004)
                      for x,y in [(1,t),(split,t),(split+abs(offset),t+offset),(end,t+offset)]]
            route(points,.011,trace if j%7!=1 else copper)
            pad(*points[-1],.031)
    for i in range(145):
        x, y = rng.uniform(-4.14,4.14), rng.uniform(-2.2,2.7)
        if abs(x)>1.52 and (y>-.87 or x<2.35):
            pad(x,y,r=.032)
    prism((-.12,.25,.096),(2.52,2.52,.164),bead,.031)
    prism((-.12,.25,.2),(2.38,2.38,.154),resin,.052)
    mark((-.12,.42,.278),'ZYNQ',.435)
    mark((-.12,.052,.278),'XC7Z020',.17,satin)
    cyl((-1.07,-.66,.28),.053,.005,silk,b=0)
    for i in range(10):
        for j in range(10):
            if rng.random()<.45:
                prism((.54+.032*i,-.685+.032*j,.2776),(.03,.03,.003),satin,0)
    for s in [-1,1]:
        for i in range(10):
            smd(-.12+.239*(i-4.5),.25+1.39*s,mat=gold if i%4==0 else black,scale=.91)
        for y in (-.35,.84):
            prism((-.12+1.95*s,y,.104),(.825,1.04,.194),resin,.04)
            mark((-.12+1.95*s,y,.202),'DDR3',.133,satin)
        for i in range(12):
            smd(-.12+s*1.483,-.827+i*.196,mat=black if i%2==0 else copper,scale=.79)
    # Eight two-position switches, numbered on the silkscreen and paired with LEDs.
    for i in range(8):
        x = (i-3.5)*.512-.7
        y = -2.73
        on = (0b01010110 >> (7-i)) & 1
        prism((x,y,.171),(.445,.70,.32),satin,.036)
        prism((x,y,.325),(.321,.51,.054),black,.023)
        switch = y+.109*(2*on-1)
        prism((x,switch,.46),(.278,.238,.29),cream,.028)
        for k in range(3):
            prism((x,switch+.056*(k-1),.607),(.24,.02,.015),satin,.003)
        mark((x,-3.20,.009),'SW'+str(7-i),.135)
        prism((x,-1.946,.047),(.28,.184,.078),bead,.019)
        prism((x,-1.946,.105),(.161,.17,.08),lamp if on else off,.023)
    # Cardinal pushbuttons for A, B, add, subtract and clear.
    for u,v in [(0,-1),(0,1),(-1,0),(1,0),(0,0)]:
        x,y=2.94+u*.69,-1.952+v*.697
        prism((x,y,.109),(.56,.56,.21),black,.029)
        prism((x,y,.224),(.532,.532,.058),satin,.027)
        cyl((x,y,.308),.176,.173,amber if u==v else resin)
        for i in [-1,1]:
            for j in [-1,1]:
                cyl((x+.199*i,y+.199*j,.256),.036,.019,black,b=0,n=12)
    qfn(-3.27,.5,.92,10)
    qfn(2.95,.53,.69,7)
    for i in range(6):
        smd(-3.21,.5-1.07+.14*i,mat=copper)
        smd(2.92,.5-1.07+.14*i,mat=black)
    for y in (-2.2,-1.57,-.93):
        cyl((-3.57,y,.22),.253,.45,black)
        cyl((-3.57,y,.445),.237,.05,satin)
        prism((-3.57,y,.471),(.27,.046,.017),black,0)
    for s in (-1,1):
        for y in (0,1.51):
            prism((s*4.16,y,.23),(.648,1.32,.46),resin,.03)
            for j in range(6):
                for k in range(2):
                    prism((s*4.49,y+.21*(j-2.5),.119+k*.21),(.025,.152,.148),black,0)
                    prism((s*4.49,y+.21*(j-2.5),.119+k*.21),(.036,.082,.077),gold,0)
    header(-.55,2.11,17)
    header(-.72,2.67,13)
    for x,w,h in [(-3.21,1.12,.91),(-2.15,.76,.39),(1.05,1.27,.58),(2.48,1.21,1.23),(3.53,.611,.45)]:
        y = 3.59-w*.48
        prism((x,y,h*.5),(w,w*.96,h),satin,.044)
        prism((x,3.59,h*.5),(w-.1,.03,h-.1),black,.018)
        for j in [-1,1]:
            prism((x+w*.235*j,y,h),(.125,.238,.012),bead,.005)
        if h>.8:
            for j in range(3):
                prism((x,y-w*.49,.32+j*.19),(.62,.03,.077),bead,.008)
        for k in range(6):
            prism((x+(k-2.5)*.08,y-w*.5,.053),(.048,.146,.042),rim,.007)
    for i in range(2):
        for j in range(9):
            smd(1.46+.251*j,1.435+i*.2,mat=rng.choice([black,copper,bead]))
    mark((2.05,-3.113,.015),'ZedBoard',.237)
    return 31, 40


def lumalink(live=False):
    global transform
    # A dot on the live transmitter, a reference trace on the static hero.
    tx = set(bpy.data.objects)
    transform = frame((-2.66,.64,0), (0,0,.47))
    prism((0,.04,.08),(2.48,1.43,.16),bead,.061,radius=.16)
    prism((0,.23,1.13),(.68,.26,2.16),satin,.058)
    prism((0,.02,2.65),(5.69,3.57,.244),satin,.031,front,radius=.129)
    prism((0,-.107,2.65),(5.65,3.53,.055),black,.017,front,radius=.116)
    display=paint('Display', (.003,.007,.012),.35,.34)
    display.node_tree.nodes['Principled BSDF'].inputs['Specular IOR Level'].default_value=.068
    prism((0,-.136,2.71),(5.43,3.233,.011),display,.004,front,radius=.029)
    for i in range(15):
        prism(((i-7)*.336,-.146,2.697),(.006,.004,2.35),trace,0)
    for i in range(8):
        prism((0,-.146,1.522+i*.336),(4.716,.004,.006),trace,0)
    if live:
        cyl((0,-.158,2.71),.328,.018,bead,front)
        cyl((0,-.176,2.71),.306,.018,black,front)
    else:
        unit = .155
        x = -13.5*unit
        pts = [(-2.30,-.166,2.275)]
        for i in range(9):
            length = (3 if 3<=i<6 else 1)*unit
            pts.extend([(x,-.166,2.275),(x,-.166,3.087),
                        (x+length,-.166,3.087),(x+length,-.166,2.275)])
            prism((x+.5*length,-.164,1.891),(length,.016,.103),lamp,.007)
            x += length + (3 if i%3==2 else 1)*unit
        pts.append((2.30,-.166,2.275))
        route(pts,.027,lamp)
    for i in range(33):
        prism((-2.345+i*.1465,-.146,3.806),(.012,.007,.12 if i%4==0 else .059),satin,0)
    cyl((2.56,-.139,.99),.031,.01,lamp,front)
    tx = set(bpy.data.objects) - tx
    # Single board computer with USB, Ethernet, dual micro HDMI, GPIO and CSI.
    transform = frame((2.27,1.22,.15),(0,0,-.41))
    prism((0,0,-.06),(4.48,2.91,.12),ink,.016,radius=.17)
    for x in (-2,1.18):
        for y in (-1.215,1.215):
            pad(x,y,r=.136)
            bolt((x,y,.04),.092)
    header(-.42,1.19,20,.141)
    for i in range(9):
        y=-1.01+i*.215
        route([(-1.01,y,.008),(-.19,y,.008),(-.062,y+.128,.008),(.88,y+.128,.008)],.009,trace if i%3 else copper)
        pad(.88,y+.128,r=.035)
    for i in range(14):
        smd(-1.49+i*.154,.718,mat=copper if i%4 else black,scale=.67)
    qfn(.4,-.24,.549,6)
    prism((-.817,.01,.08),(.948,.96,.16),resin,.017)
    prism((-.817,.01,.181),(.805,.808,.072),satin,.023)
    for i in range(3):
        y = (i-1)*.973
        prism((1.907,y,.394),(.921,.881,.776),satin,.024)
        for j in (-1,1):
            prism((1.83+j*.194,y,.786),(.161,.273,.01),bead,.003)
            prism((2.372,y,.385+j*.16),(.028,.708,.251),black,.011)
            prism((2.392,y,.382+j*.16),(.025,.643,.065),bead,.006)
    for i in range(3):
        x = -1.55+i*.731
        prism((x,-1.293,.13),(.555,.439,.249),satin,.045)
        prism((x,-1.515,.13),(.457,.031,.159),black,.014)
    for i in range(5):
        smd(-1.699,-.545+i*.227,mat=black)
    prism((.598,-1.16,.096),(.597,.22,.18),cream,.015)
    origin=transform@Vector((.598,-1.16,.171))
    transform = frame((1.38,-1.74,1.20),(pi/2-.14,0,-.87))
    # Wide receiver camera with stepped lens barrel and indexing grooves.
    prism((0,0,-.071),(2.37,2.33,.136),ink,.021,radius=.124)
    for x in (-.945,.945):
        for y in (-.926,.926):
            pad(x,y,r=.135)
            bolt((x,y,.044),.09)
    for s in (-1,1):
        for i in range(7):
            smd(s*.986,(i-3)*.191,mat=black if i%3 else copper)
            smd((i-3)*.215,s*.957,mat=satin if i%4 else black,scale=.826)
    prism((0,0,.204),(1.639,1.644,.398),resin,.059)
    for z,r,h,m in [(.415,.811,.089,bead),(.493,.752,.076,black),
                    (.537,.752,.033,gold),(.62,.719,.155,black),
                    (.719,.654,.046,satin),(.764,.647,.052,black),(.798,.603,.038,bead),
                    (.827,.578,.033,black),(.847,.498,.021,gold),(.867,.482,.031,black)]:
        cyl((0,0,z),r,h,m,n=96)
    for i in range(68):
        a=i*pi/34
        prism((.72*cos(a),.72*sin(a),.62),(.026,.027,.132),bead,.004,(0,0,a))
    lens = paint('Optic',(.028,.094,.146),.61,.111)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=96, ring_count=48)
    optic = bpy.context.object
    optic.matrix_world = transform @ frame((0,0,.818)) @ Matrix.Diagonal((.44,.44,.172,1))
    optic.data.materials.append(lens)
    for face in optic.data.polygons:
        face.use_smooth = True
    cyl((0,0,.983),.159,.014,glass,b=.005,n=64)
    prism((0,.145,-.193),(.874,.252,.158),cream,.019)
    end=transform@Vector((0,.145,-.201))
    transform = frame()
    # Warm flat-flex cable arcing away from the camera and into its CSI socket.
    for i in range(-12,13):
        u = i*.0213
        route([(origin.x+u,origin.y,.32),(origin.x+u,origin.y-.25,.91),
               (3.61+u,-1.04,1.997),(2.77+u*.64,-1.185-u*.763,1.94),
               (end.x+.36+u*.64,end.y+.284-u*.763,1.51),
               (end.x+u*.64,end.y-u*.763,end.z)],
              .014,amber if i%3 else copper,True)
    if live:
        from bpy_extras.object_utils import world_to_camera_view
        for obj in scene.objects:
            obj.location.x += -1.94 if obj in tx else 1.41
        fit(-5, 21, 2.2)
        bpy.context.view_layer.update()
        for point in [frame((-4.60,.64,0), (0,0,.47))@Vector((0,-.187,2.71)),
                      frame((2.79,-1.74,1.2),(pi/2-.14,0,-.87))@Vector((0,0,1))]:
            x,y,_ = world_to_camera_view(scene,scene.camera,point)
            print('Anchor', round(x*100,2),round((1-y)*100,2))
    return -8, 28


def cross_rail():
    for z in (4.11,4.76):
        cyl((0,-.266,z),.095,6.206,rim,side)
    prism((0,-.534,4.433),(6.094,.094,.213),resin,.008)
    for i in range(74):
        prism((-2.92+i*.08,-.593,4.433),(.035,.027,.207),bead,.002)


def carriage():
    prism((0,-.21,4.337),(1.45,1.179,1.25),resin,.083)
    for z in (4.11,4.76):
        cyl((0,-.266,z),.161,1.69,satin,side)
    prism((0,-.872,4.326),(1.322,.233,1.306),bead,.081)
    cyl((0,-1.014,4.326),.576,.162,black,front)
    cyl((0,-1.101,4.326),.454,.042,bead,front)
    for i in range(8):
        a=i*pi/4
        prism((.306*sin(a),-1.145,4.326+.306*cos(a)),(.129,.052,.369),black,.024,(0,a+.398,0))
    cyl((0,-1.186,4.326),.193,.083,satin,front)
    for s in (-1,1):
        for t in (-1,1):
            bolt((s*.514,-1.004,4.326+t*.505),.073,front)
    for i in range(7):
        cyl((0,-.459,3.223+i*.07),.34,.042,satin)
    cyl((0,-.459,3.21),.144,.61,gold)
    prism((0,-.459,2.849),(.743,.641,.359),amber,.036)
    cyl((0,-.459,2.58),.177,.222,gold,n=6)
    cyl((0,-.459,2.424),.084,.162,gold)
    cyl((0,-.076,5.026),.158,.249,gold)


def cubex():
    global transform
    # Open cutaway of the proposed single-tool conversion, with the build plate empty.
    w,d=3.66,2.42
    prism((0,0,-.151),(7.92,5.44,.79),bead,.064,radius=.34)
    prism((0,0,-.42),(7.94,5.46,.132),black,.029,radius=.34)
    prism((0,0,.219),(7.87,5.39,.16),satin,.038,radius=.3)
    prism((0,0,.307),(7.55,5.086,.062),resin,.021,radius=.26)
    mark((-2.13,-2.725,-.076),'CubeX',.302,silk,front)
    for i in range(29):
        prism((.409+i*.1,-2.724,-.106),(.043,.013,.271),black,.006)
    for x in (-w,w):
        for y in (-d,d):
            cyl((x,y,-.623),.188,.178,black)
            prism((x,y,2.74),(.437,.437,5.06),satin,.035,radius=.082)
            prism((x,y-.218,2.74),(.164,.019,4.45),resin,.007)
            prism((x+.218,y,2.74),(.019,.164,4.45),resin,.007)
            for z in (.59,5.073):
                prism((x,y,z),(.58,.58,.646),bead,.038,radius=.115)
                for off in (-.151,.151):
                    bolt((x,y-.301,z+off),.079,front)
                    bolt((x+.301,y,z+off),.079,side)
            bolt((x,y,5.395),.107)
    for s in (-1,1):
        prism((0,d*s,5.18),(6.873,.342,.346),satin,.041)
        prism((w*s,0,5.18),(.342,4.48,.346),satin,.041)
        prism((0,d*s,5.351),(6.796,.121,.019),bead,.006)
        prism((w*s,0,5.351),(.121,4.21,.019),bead,.006)
        # Rear vertical rails and lead screws.
        x=s*2.83
        cyl((x,2.29,2.739),.111,4.794,rim)
        cyl((x-s*.496,2.29,2.739),.09,4.794,satin)
        for i in range(48):
            cyl((x-s*.496,2.29,.821+.078*i),.102,.025,rim,b=.003,n=24)
        for z in (.589,4.921):
            prism((x-s*.21,2.29,z),(.94,.449,.463),bead,.033)
        prism((x-s*.14,2.184,1.369),(.95,.678,.692),bead,.04)
        for v in (-1,1):
            cyl((x-s*.496,2.29,1.369+v*.351),.171,.14,gold)
        # Motors, belt loops and motion guide rods.
        for y in (-1.965,1.965):
            cyl((s*3.251,y,4.55),.176,.429,bead)
            for z in (4.371,4.726):
                cyl((s*3.251,y,z),.189,.049,rim)
        prism((s*3.251,1.967,3.895),(.692,.692,.754),resin,.046)
        for z in (3.509,4.237):
            prism((s*3.251,1.967,z),(.702,.702,.141),satin,.039)
        for off in (-.168,.168):
            prism((s*3.251+off,0,4.55),(.029,3.94,.263),black,.011)
        for z in (4.13,4.858):
            cyl((s*3.196,0,z),.089,4.79,rim,front)
        prism((s*3.196,-.281,4.46),(.619,.882,1.03),bead,.034)
        for z in (4.13,4.858):
            cyl((s*3.196,-.732,z),.159,.138,gold,front)
            cyl((s*3.196,-.824,z),.099,.074,rim,front)
        # Leveling mounts and plate retaining clips.
        for y in (-1.699,1.699):
            for i in range(5):
                cyl((s*2.53,y,1.039+i*.059),.135,.048,gold,b=.014)
            cyl((s*2.53,y,.935),.171,.142,black)
            bolt((s*2.53,y,1.512),.099)
    prism((0,0,1.014),(5.829,4.207,.168),bead,.043)
    prism((0,0,1.355),(5.679,4.059,.175),satin,.039)
    prism((0,0,1.448),(5.597,3.954,.079),ink,.024)
    for i in range(-6,7):
        prism((i*.383,0,1.488),(.015,3.074,.007),trace,0)
    for i in range(-4,5):
        prism((0,i*.383,1.488),(4.611,.015,.007),trace,0)
    for s in (-1,1):
        prism((0,s*1.568,1.49),(4.702,.032,.007),amber,0)
        prism((s*2.34,0,1.49),(.032,3.154,.007),amber,0)
    # Gantry and Bowden tool. No print is represented.
    cross_rail()
    carriage()
    route([(0,-.076,5.12),(-.24,-.12,5.877),(-1.113,.41,6.145),
           (-2.544,1.37,5.844),(-3.01,1.96,4.746)],.086,amber,True)
    route([(.447,0,4.836),(.537,.187,5.339),(1.628,1.23,5.557),
           (2.885,1.87,5.484),(3.307,1.76,4.861)],.111,black,True)
    # Controller, five stepper drivers and harness on the open right side.
    transform = frame((3.84,.099,1.368),(pi/2,0,pi/2))
    prism((0,0,-.051),(3.359,1.875,.113),ink,.014,radius=.049)
    for x in (-1.491,1.491):
        for y in (-.761,.761):
            bolt((x,y,.042),.089)
    for i in range(5):
        x=(i-2)*.539
        prism((x,.507,.066),(.458,.575,.139),black,.013)
        for j in range(5):
            prism((x+(j-2)*.069,.507,.211),(.046,.456,.161),amber,.008)
        smd(x,.071,mat=satin,scale=.571)
    qfn(-.563,-.433,.494,6)
    for i in range(4):
        prism((.159+i*.308,-.534,.137),(.256,.436,.331),cream,.021)
    header(-1.184,-.271,3,.141)
    transform = frame()
    for i in range(4):
        y=.254+i*.308
        route([(4.109,y,.821),(4.363,y+.196,1.074),(4.247,1.588+i*.137,1.81),
               (3.496,1.741+i*.069,2.784),(3.286,1.767+i*.062,3.674)],
              .048,amber if i==0 else black,True)
    return 28, 19


def lighting():
    for loc, power, size, height, color in [
        ((-4,-5,8), 1025, 6, 4, (1, .90, .77)),
        ((3,6,4), 1460, 6, 1.3, (.63,.80,1)),
        ((6,-2,1.5), 410, 2, 5, (1,.62,.32)),
        ((-6,2,2), 460, 3, 5, (.88, .98, 1)),
    ]:
        data = bpy.data.lights.new('Strip', 'AREA')
        data.shape = 'RECTANGLE'
        data.size, data.size_y = size, height
        data.energy, data.color = power,color
        obj = bpy.data.objects.new('Strip', data)
        scene.collection.objects.link(obj)
        obj.location = loc
        obj.rotation_euler = (-Vector(loc)).to_track_quat('-Z','Y').to_euler()


def fit(azimuth, elevation, aspect=1.25):
    view = bpy.data.cameras.new('Product')
    camera = bpy.data.objects.new('Product', view)
    scene.collection.objects.link(camera)
    scene.camera = camera
    view.lens = 73
    az, el = radians(azimuth), radians(elevation)
    direction = Vector((sin(az)*cos(el),-cos(az)*cos(el),sin(el)))
    camera.location = direction*25
    camera.rotation_euler = (-direction).to_track_quat('-Z','Y').to_euler()
    bpy.context.view_layer.update()
    inv = camera.matrix_world.inverted()
    points = []
    for obj in scene.objects:
        if obj.type not in {'MESH','FONT','CURVE'}:
            continue
        world = inv @ obj.matrix_world
        for vert in obj.bound_box:
            x,y,z = world @ Vector(vert)
            points.append((x/-z,y/-z))
    (xl,xh),(yl,yh) = [(min(vals),max(vals)) for vals in zip(*points)]
    span = max(xh-xl,(yh-yl)*aspect)/.922
    view.lens = view.sensor_width/span
    view.shift_x = .5*(xh+xl)/span
    view.shift_y = .5*(yh+yl)/span


def render(builder):
    for obj in list(bpy.data.objects):
        bpy.data.objects.remove(obj, do_unlink=True)
    fit(*builder())
    lighting()
    scene.render.image_settings.quality = 77 if builder is cubex else 84
    scene.render.filepath = str(output / f'{builder.__name__}.webp')
    bpy.ops.render.render(write_still=True)


if __name__ == '__main__':
    selected = set(args) - {'--draft'}
    for model in [fpga, lumalink, cubex]:
        if not selected or model.__name__ in selected:
            render(model)
