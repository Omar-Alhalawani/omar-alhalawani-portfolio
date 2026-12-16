"""Run blender -b --factory-startup -P scripts/render-exhibits.py -- [--draft] [name ...].
Dimensions are illustrative. Straight-on renders share coordinates with the HTML controls.
"""
import importlib
import sys
import subprocess
from math import atan2, cos, sin, pi
from pathlib import Path
from random import Random

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
b = importlib.import_module('render-benches')
s = b.studio
prism, cyl, mark, bolt, route, paint = s.prism, s.cyl, s.mark, s.bolt, s.route, s.paint
black, dark, steel, rim, gold = s.black, s.resin, s.satin, s.rim, s.gold
blue = paint('Micro servo', (.016, .066, .265), .23, .22)
uno = paint('Blue mask', (.012, .074, .18), .34)
pcb = paint('Blackboard', (.023, .017, .024), .32)
green = paint('LCD carrier', (.009, .124, .082), .31)
lcd = paint('Reflective LCD', (.43, .54, .15), .09, .36, .15)
led = paint('Ruby', (1,.018,.024), .1, .21, 6)
lens = paint('Smoked glass', (.021,.003,.006), .34,.21)
colors = [paint('Canary', (1,.62,.018)),paint('Leaf', (.007,.36,.145)),
          paint('Scarlet', (.82,.018,.009)),paint('Blue', (.009,.133,.62))]
wires = [colors[2], black, s.amber, s.cream, blue, colors[0], colors[1]]
wood = paint('Oiled pine', (.65,.37,.16), .01,.45)
nodes = wood.node_tree.nodes
def connect(src, dest):
    wood.node_tree.links.new(src, dest)
mapping = nodes.new('ShaderNodeMapping')
mapping.inputs['Scale'].default_value = (.55,8,4)
connect(nodes.new('ShaderNodeTexCoord').outputs['Object'],mapping.inputs[0])
noise = nodes.new('ShaderNodeTexNoise')
noise.inputs['Scale'].default_value = 2.8
noise.inputs['Detail'].default_value = 4
noise.inputs['Distortion'].default_value = .46
connect(mapping.outputs[0],noise.inputs[0])
ramp = nodes.new('ShaderNodeValToRGB')
for e, v, col in zip(ramp.color_ramp.elements, (.21,.75), ((.40,.164,.053,1),(.86,.602,.33,1))):
    e.position,e.color=v,col
connect(noise.outputs[0], ramp.inputs[0])
bsdf = nodes['Principled BSDF']
connect(ramp.outputs[0], bsdf.inputs['Base Color'])
bump = nodes.new('ShaderNodeBump')
bump.inputs['Strength'].default_value=.19
bump.inputs['Distance'].default_value=.02
connect(noise.outputs[0], bump.inputs['Height'])
connect(bump.outputs[0],bsdf.inputs['Normal'])

def wall():
    for side in [-1,1]:
        prism((0,side*3.75,-.98),(8,.5,1.96),wood,.045)
        prism((side*3.76,0,-.98),(.48,7,1.96),wood,.045)
        for y in [-2.9,2.9]:
            cyl((side*3.997,y,-.54),.10,.02,wood,s.side)
    for x,r in [(-1.97,.26),(-1.22,.212)]:
        cyl((x,-4,-1.11),r,.042,black,s.front)
        cyl((x,-4.022,-1.11),r*.65,.032,rim,s.front)
        cyl((x,-4.043,-1.11),r*.5,.024,black,s.front)

def simon(hero):
    wall()
    prism((0,0,.116),(8,8,.25),wood,.067,radius=.102)
    for w,h,z,t,m in [(3.04,1.13,.248,.065,wood),(2.83,.97,.267,.07,black),(2.68,.78,.29,.042,lcd)]:
        prism((0,2.56,z),(w,h,t),m,.032,radius=.06)
    if hero:
        mark((0,2.69,.314),'Sequence 04',.222,black)
        mark((0,2.415,.314),'Lives   3',.222,black)
    prism((-2.908,2.56,.365),(1.53,1.32,.253),wood,.071,radius=.06)
    prism((-2.908,2.56,.515),(.63,.386,.078),steel)
    prism((-2.908,2.56,.566),(.431,.28,.048),black)
    prism((-2.828,2.56,.638),(.214,.255,.12),rim)
    for i,col in enumerate(colors):
        x=(i-1.5)*1.92
        cyl((x,1.304,.251),.115,.081,rim)
        cyl((x,1.304,.321),.095,.127,col if not hero or i!=2 else led,b=.046)
        for r,z,h,m in [(.353,.249,.076,black),(.307,.294,.085,dark),(.284,.337,.065,black),
                        (.25,.404,.15,col),(.224,.48,.017,col)]:
            cyl((x,-2,.0+z),r,h,m,b=min(.032,h/3),n=72)
    return -27,48

def back():
    rng = Random(7633)
    wall()
    prism((0,0,-1.926),(7.4,7.4,.164),wood)
    for side in [-1,1]:
        prism((side*3.431,0,-.269),(.128,7,.203),wood)
    for i in range(4):
        x=(i-1.5)*1.92
        for r,z,h,m in [(.396,-1.796,.12,black),(.33,-1.49,.502,black),(.275,-1.204,.088,dark)]:
            cyl((x,-2,z),r,h,m,n=8 if r>.39 else 40)
        for j in [-1,1]:
            prism((x+j*.15,-2,-1.035),(.082,.046,.291),rim)
            route([(x+j*.15,-2,-.933),(x+j*.224,-1.58,-.58),(x*.54,-.62,-.321),(-1.69+.32*i,-.87+j*.163,-.344)],.034,wires[(i+1 if j>0 else 0)],True)
        cyl((x,1.304,-1.788),.112,.147,dark)
        for j in [-1,1]:
            route([(x+.064*j,1.304,-1.759),(x+.084*j,1.19,-1.19),(x*.77,.703,-.782),(-2.197+i*.33,.52+j*.079,-.394)],.03,wires[(i if j>0 else 1)],True)
    # Parallel LCD with its I2C backpack
    prism((0,2.57,-1.596),(4.19,1.565,.17),green)
    for y in [2.02,3.12]:
        for x in [-1.87,1.87]:
            bolt((x,y,-1.474))
    prism((.25,2.74,-1.28),(2.69,.68,.187),black)
    prism((.24,2.74,-1.157),(.942,.342,.103),dark)
    prism((1.104,2.74,-1.1),(.398,.391,.282),blue)
    bolt((1.1,2.74,-.932))
    for i in range(16):
        cyl((-1+i*.164,2.986,-1.17),.052,.098,rim)
    for i in range(4):
        route([(-1.07,2.48+i*.145,-1.128),(-2.4-i*.13,2.24,-1.033),(-2.984,1.03,-.72+i*.079),(-2.13+i*.193,.714,-.499)],.034,wires[i],True)
    # Uno and perforated prototyping shield
    prism((-1.48,-.066,-1.28),(3.36,2.54,.118),uno,radius=.17)
    prism((-3.138,.558,-1.056),(.711,.59,.49),rim)
    cyl((-3.09,-.833,-1.077),.246,.794,black,s.side)
    prism((-1.269,-.057,-.68),(2.63,2.31,.112),uno,radius=.13)
    for i in range(15):
        for j in range(13):
            s.pad(-2.393+i*.16,-1.023+j*.16,-.62,.044)
    for y in [-1.068,.94]:
        prism((-1.23,y,-.552),(2.42,.152,.182),black)
        for i in range(14):
            cyl((-2.265+i*.158,y,-.457),.043,.019,gold,n=10)
    cyl((2.669,-.779,-1.566),.444,.55,black)
    cyl((2.669,-.779,-1.281),.078,.04,dark)
    for i in range(9):
        x=-2.181+i*.245
        route([(x,.871,-.443),(x+rng.uniform(-.42,.42),.324,-.19),(.49+i*.14,rng.uniform(-.59,.8),-.47),
               (2.61,-.83+i*.028,-1.353) if i<2 else (.09,-1.012+i*.137,-.921)],.031,wires[i%7],True)
    for x,y,label,a in [(.76,.03,'GND',.31),(-.23,-1.31,'+5V',-.22),(-2.034,1.471,'SDA',.18)]:
        prism((x,y,-.083),(.617,.361,.024),s.cream,.01,(0,0,a))
        mark((x,y,-.065),label,.191,black,(0,0,a))

def decoder(hero):
    rng=Random(85)
    # Right corner of the Blackboard. 8 x 5.6 viewing window, 4 switch pitch.
    prism((0,0,-.114),(7.823,5.46,.211),pcb,.035,radius=.087)
    for i in range(4):
        x=(i-1.5)*1.52
        for k in range(6):
            j=(k-2.5)*.066
            route([(x+j,-1.38,.003),(x+j,-.189+j,.003),(x*.722+j,.172+j,.003),(x*.722+j,1,.003)],.008,s.trace)
        prism((x,-1.47,.098),(.966,1.55,.212),black,.046)
        prism((x,-1.47,.245),(.877,1.486,.205),steel,.043)
        prism((x,-1.47,.369),(.713,1.274,.06),black,.022)
        for u in [-1,1]:
            for v in [-1,1]:
                prism((x+u*.377,-1.47+v*.72,.057),(.189,.326,.09),rim)
        mark((x,-2.472,.011),'SW'+str(3-i),.189)
        mark((x,-.433,.014),'wxyz'[i],.264)
        if hero:
            y=-1.47+(.267 if i==0 else -.267)
            prism((x,y,.585),(.611,.563,.43),dark,.043)
            for k in range(5):
                prism((x,y+(k-2)*.092,.808),(.57,.038,.052),black,.009)
            prism((x,y,.842),(.366,.033,.013),s.cream,.003)
        for j in range(4):
            s.smd(x+.517, .065+j*.163,0,s.copper if j%2 else black,.84)
    prism((0,1.397,.169),(4.826,1.941,.354),black,.041)
    prism((0,1.397,.361),(4.74,1.848,.051),lens,.023)
    for i in range(4):
        x=(i-1.5)*1.11
        m=led if hero and i==3 else paint('Off cathode '+str(i),(.066,.025,.023),.21)
        for y in [-.692,0,.692]:
            prism((x,1.397+y,.397),(.575,.113,.018),m,.008)
        for y in [-.343,.343]:
            for d in [-.344,.344]:
                prism((x+d,1.397+y,.397),(.12,.533,.018),m,.008)
        cyl((x+.481,.71,.397),.05,.023,lens)
    mark((-2.566,1.417,.01),'SSEG',.175,s.silk,(0,0,pi/2))
    mark((-.11,2.535,.008),'BLACKBOARD',.214)
    s.qfn(-3.184,1.524,.773,10)
    for i in range(8):
        s.smd(-3.341, .564+i*.16,0,rng.choice([black,s.copper]))
        s.pad(-3.596,-2.186+i*.268)
        s.pad(3.587,-2.186+i*.268)
    for i in range(7):
        s.smd(-1.419+i*.462,.162,0,dark,1.13)
    for x in [-3.14,3.14]:
        for y in [-2.364,2.37]:
            bolt((x,y,.042),.128)
    cyl((3.14,1.448,.096),.48,.189,black)
    cyl((3.14,1.448,.242),.421,.17,rim)
    cyl((3.14,1.448,.326),.298,.04,dark)
    prism((3.14,1.448,.349),(.475,.079,.011),steel,.008,(0,0,.58))
    mark((3.14,.777,.004),'XADC POT',.145)
    return 26,51

def rover():
    tire=paint('Rubber',(.013,.016,.019),.03,.62)
    steelarm=paint('Burnished linkage',(.27,.143,.062),.8,.32)
    foam=paint('Foam',(.014,.244,.141),0,.84)
    tub=paint('Translucent polypropylene',(.58,.69,.74),0,.26)
    tub.node_tree.nodes['Principled BSDF'].inputs['Transmission Weight'].default_value=.69
    prism((0,0,.98),(6.36,2.56,.72),black,.13,radius=.31)
    prism((0,0,1.33),(5.92,2.76,.164),s.bead,.048)
    for x in [-2.086,2.086]:
        cyl((x,0,.97),.161,3.63,rim,s.front)
        for d in [-1,1]:
            y=d*1.78
            for off,r,width,m in [(0,.933,.96,tire),(.447,.87,.144,black),(.512,.692,.058,steel),
                                  (.549,.589,.045,dark),(.584,.276,.137,s.bead),(.658,.139,.054,rim)]:
                cyl((x,y+d*off,.97),r,width,m,s.front,b=.05 if width>.09 else .01,n=72)
            for k in range(26):
                a=k*pi/13
                for j in [-1,1]:
                    prism((x+.935*sin(a),y+j*.226,.97+.935*cos(a)),(.166,.524,.115),tire,.026,(0,a,0)).matrix_world @= s.frame(rot=(0,0,j*.48))
            for k in range(6):
                a=k*pi/3
                prism((x+.42*sin(a),y+d*.556,.97+.42*cos(a)),(.133,.085,.44),steel,.029,(0,a,0))
                bolt((x+.212*sin(a),y+d*.662,.97+.212*cos(a)),.045,(-d*pi/2,0,0))
    for i in range(2):
        prism((2.12,(-1)**i*.68,1.741),(1.614,.348,.713),wood,.049)
    prism((1.63,0,2.159),(3.038,2.58,.173),wood,.051,radius=.081)
    for x in [.404,2.83]:
        for y in [-1.117,1.117]:
            bolt((x,y,2.285))
    prism((2.818,0,1.726),(.754,1.06,.554),dark,.025)
    route([(3.04,-1.358,1.165),(3.252,-.434,1.628),(3.237,.513,1.628),(3.04,1.358,1.165)],.05,rim)
    # radio, motor driver and tether
    prism((0,-1.448,1.22),(1.95,.126,.729),s.cream,.029)
    prism((0,-1.543,1.22),(1.59,.083,.664),pcb,.021)
    prism((-.329,-1.623,1.22),(.569,.14,.536),steel)
    mark((-.329,-1.699,1.22),'ESP8266',.114,black,s.front)
    for i in range(13):
        for z in [.942,1.498]:
            cyl((-.7+i*.113,-1.627,z),.036,.099,gold,s.front)
    prism((-.649,0,1.839),(.985,1.041,.562),colors[2])
    for i in range(8):
        prism((-.944+.103*i,-.389,1.987),(.055,.429,.649),dark)
        route([(-.72+i*.157,-1.484,1.541),(-1+i*.188,-1.262,1.991+.11*cos(i)),(-.774+i*.107,-.561,1.781)],.026,wires[i%7],True)
    # clear rear tub with green test pieces
    prism((-1.724,0,2.197),(3.033,3.346,.086),tub,.032,radius=.23)
    for d in [-1,1]:
        for z,t,h,m in [(2.692,.063,.944,tub),(3.177,.138,.081,s.cream)]:
            prism((-1.724+d*1.47,0,z),(t,3.26,h),m,.026)
            prism((-1.724,d*1.618,z),(2.97,t,h),m,.026)
    for i in range(8):
        prism((-2.62+i%3*.888,-.901+i//3*.91,2.432),(.592,.704,.338),foam,.028,(.109*cos(i*2),.149*sin(i*3),i*2))
    # Laser-cut arm with parallel links
    for z,r,h,m in [(2.26,.824,.091,steelarm),(2.418,.553,.236,black),(2.556,.715,.105,steelarm)]:
        cyl((1.61,0,z),r,h,m)
    def bar(a,c,y,w=.158,t=.089,m=steelarm):
        x,z=a
        X,Z=c
        length=((x-X)**2+(z-Z)**2)**.5
        prism(((x+X)/2,y,(z+Z)/2),(length+.142,t,w),m,.023,(0,atan2(z-Z,X-x),0))
    for d in [-1,1]:
        y=d*.363
        prism((1.625,y,3.024),(1.281,.139,.939),steelarm,.054)
        for i,(x,z) in enumerate([(1.338,3.16),(1.918,3.16),(4.639,4.244)]):
            prism((x,d*.239,z),(.478,.47,.613),blue,.047)
            cyl((x,d*.465,z),.131,.291,s.cream,s.front)
        for a,c in [((1.338,3.16),(.958,5.364)),((1.918,3.16),(1.534,5.364)),
                    ((.958,5.364),(1.534,5.364)),((1.534,5.364),(4.639,4.244)),
                    ((1.453,5.0),(4.554,3.871)),((4.639,4.244),(4.554,3.871)),
                    ((1.338,3.16),(1.534,5.364))]:
            bar(a,c,y*1.53)
            for x,z in (a,c):
                bolt((x,d*.626,z),.112,(-d*pi/2,0,0))
        for i in range(3):
            route([(1.678,-.601+i*.072,2.142),(1.285,-.484+i*.066,3.326),
                   (1.038,-.239+i*.053,5.114),(2.506,-.141+i*.057,4.577),(4.414,.038*i,4.231)],.023,wires[i],True)
        cyl((4.584+d*.214,0,3.863),.222,.139,steelarm,s.front,n=16)
        bolt((4.584+d*.214,-.104,3.863),.075,s.front)
        bar((4.584+d*.211,3.863),(4.584+d*.521,3.482),0,.18,.179)
        bar((4.584+d*.521,3.482),(4.584+d*.386,3.016),0,.16,.179)
        bar((4.584+d*.386,3.016),(4.584+d*.225,2.901),0,.146,.179)
    prism((4.584,0,2.955),(.409,.693,.47),foam,.018)
    return 31,28



def launch():
    """Original small calibration launch. Lofted sides with curved sheer at bow."""
    hull=paint('Amber PLA',(.82,.195,.016),.072,.34)
    edge=paint('Sunlit filament',(1,.419,.057),.08,.29)
    shade=paint('Recess',(.087,.018,.004),.1,.59)
    # Print layers in object space, independent of the view.
    for mat in [hull,edge]:
        tree=mat.node_tree
        wave=tree.nodes.new('ShaderNodeTexWave')
        wave.bands_direction='Z'
        wave.inputs['Scale'].default_value=86
        tree.links.new(tree.nodes.new('ShaderNodeTexCoord').outputs['Generated'],wave.inputs[0])
        bump=tree.nodes.new('ShaderNodeBump')
        bump.inputs['Distance'].default_value=.0022
        bump.inputs['Strength'].default_value=.22
        tree.links.new(wave.outputs[0],bump.inputs['Height'])
        tree.links.new(bump.outputs[0],tree.nodes['Principled BSDF'].inputs['Normal'])
    def ring(z,w,stern,bow,curve):
        line=[]
        for i in range(52):
            t=i/51
            x=stern+(bow-stern)*t
            y=w*(.886+.212*sin(pi*t))*(1-t**4.3)**.57
            line.append((x,y,z+curve*t**4))
        return list(reversed(line))+[(x,-y,h) for x,y,h in line[:-1]]
    def boat(rings,m):
        n=len(rings[0])
        faces=[tuple(range(n-1,-1,-1)),tuple(range(n*(len(rings)-1),n*len(rings)))]
        for k in range(len(rings)-1):
            for i in range(n):
                a,b=k*n+i,k*n+(i+1)%n
                faces.append((a,b,b+n,a+n))
        model=s.put(s.mesh('Bilge',sum(rings,[]),faces,m),s.zero,bevel=.013)
        for f in model.data.polygons[2:]:f.use_smooth=True
    boat([ring(0,.66,-2.23,1.581,0),ring(.17,.76,-2.354,1.864,.006),
          ring(.77,.976,-2.468,2.384,.182),ring(1.16,1.054,-2.514,2.667,.376)],hull)
    boat([ring(1.14,1.095,-2.56,2.692,.376),ring(1.259,1.095,-2.56,2.692,.376),
          ring(1.259,.968,-2.409,2.511,.376),ring(1.127,.932,-2.373,2.501,.376)],edge)
    prism((-.237,0,1.422),(2.118,1.605,.521),hull,.066,radius=.143)
    for d in [-1,1]:
        for x in [-1.144,.673]:
            prism((x,d*.661,2.087),(.272,.277,1.192),hull,.038,radius=.042)
        prism((-.236,d*.644,2.592),(2.107,.304,.273),hull,.053)
        for x in [-1.144,.673]:
            prism((x,d*.502,2.46),(.264,.341,.383),hull,.042,(0,d*.589,0))
        for x in [-1.144,.673]:
            prism((x,d*.488,1.744),(.253,.335,.346),hull,.031,(0,-d*.628,0))
        # Raised rings around recessed ports
        for x in [-1.889,-1.373,1.242,1.655]:
            y=.954-.073*max(abs(x)-1,0)
            cyl((x,d*(y+.012),.887+.048*x),.153,.101,edge,s.front)
            cyl((x,d*(y+.073),.887+.048*x),.103,.032,shade,s.front)
    prism((-.233,0,2.704),(2.473,1.956,.161),edge,.051,radius=.189)
    for z,r,h,m in [(2.813,.328,.089,hull),(3.079,.244,.507,hull),(3.344,.292,.098,edge),(3.397,.187,.014,shade)]:
        cyl((-.468,0,z),r,h,m)
    for x in [-2.007,1.495]:
        cyl((x,0,1.351),.112,.36,hull)
        cyl((x,0,1.548),.179,.097,edge)
    return 24,11


def remote():
    # Arduino and miniature breadboard inspired by the wired hand control.
    prism((0,.58,-.185),(7.72,1.79,.183),uno,.06,radius=.138)
    prism((0,-.363,-.053),(7.67,1.77,.18),s.cream,.041,radius=.112)
    for i in range(50):
        for j in [0,1,2,3,4,5]:
            x=(i-24.5)*.149
            y=.325-j*.258
            prism((x,y,.042),(.064,.068,.013),dark,.005)
    for x in [-3.61,3.61]:
        bolt((x,1.18,.02),.129)
    prism((-2.878,1.012,.081),(.71,.64,.364),rim,.046)
    prism((.41,.877,.06),(2.493,.604,.308),dark,.027)
    for i in range(18):
        for d in [-1,1]:
            prism((-.712+i*.132,.875+d*.338,.05),(.062,.149,.159),steel,.009)
    for x in [-1.753,2.445]:
        for i in range(8):
            prism((x+(i-3.5)*.141,1.14,.068),(.14,.264,.267),black,.012)
            prism((x+(i-3.5)*.141,1.14,.203),(.074,.119,.019),gold,.006)
    for i in range(4):
        x=(i-1.5)*1.86
        for j in range(3):
            u=x+(j-1)*.19
            prism((u,.089,.181),(.089,.644,.068),rim)
            q=(-1.793 if i<2 else 2.44)+(j-2+i%2*3)*.146
            route([(u,.379,.075),(u,.64+.044*j,.523),(q,.829,.527),(q,1.14,.193)],.037,wires[[1,i+2,0][j]],True)
        for r,z,h,m,n in [(.668,.19,.222,steel,64),(.622,.351,.174,gold,64),(.471,.479,.122,rim,6),
                          (.359,.556,.094,dark,64),(.285,.696,.305,steel,64)]:
            cyl((x,-.416,z),r,h,m,n=n)

items = {'arm-remote':remote,'launch':launch,'rover':rover,'simon':lambda:simon(True),'simon-face':lambda:simon(False),'simon-open':back,
         'decoder':lambda:decoder(True),'decoder-panel':lambda:decoder(False)}
for name,model in items.items():
    selected=set(s.args)-{'--draft'}
    if selected and name not in selected:
        continue
    b.reset()
    angles=model()
    hero='-' not in name
    if hero:
        s.fit(*angles)
        dims=1050,840
    else:
        b.camera(8 if 'decoder' in name or name=='arm-remote' else 8.14,0,90)
        s.scene.camera.rotation_euler = (0,0,0)
        dims=(1280,500) if name=='arm-remote' else (1440,1008) if 'decoder' in name else (1190,1190)
    s.lighting()
    s.scene.render.resolution_x, s.scene.render.resolution_y=dims
    s.scene.cycles.samples = 4 if s.draft else 26
    s.scene.render.image_settings.quality=86
    path=b.folder / (name+'.webp')
    s.scene.render.filepath=str(path)
    b.bpy.ops.render.render(write_still=True)
    if not s.draft and hero and name!='launch':
        subprocess.run(['convert',str(path),'-resize','520x','-quality','85',str(b.folder/(name+'-card.webp'))],check=True)
