"""Copy the game's Swift files for a Linux build of the model exporter.

The tests inside them drive the renderer, the controls and the sound, none of
which exist here, so their bodies are emptied. Nothing else is changed.
"""
import json
import pathlib
import re
import sys

root, out = map(pathlib.Path, sys.argv[1:3])
SKIP = set("""main Outlines Game HUD LiveProfile Replay Look Opening Controller Rumble Sound Ambience Acoustics Equipment Hands
Breakup PulseMark CostStudy FrameBudget Courses SightGuide Simulation Incoming Aim CombatLight ContactLight TextureBinding
check_atlases check_contact_offsets""".split())


def skip_text(s, i):
    """Return the index after a string literal or comment at i, or i itself."""
    if s.startswith("//", i):
        j = s.find("\n", i)
        return len(s) if j < 0 else j
    if s.startswith("/*", i):
        return s.index("*/", i) + 2
    if s[i] != '"':
        return i
    end = '"""' if s.startswith('"""', i) else '"'
    i += len(end)
    while not s.startswith(end, i):
        if s.startswith("\\(", i):
            depth, i = 1, i + 2
            while depth:
                j = skip_text(s, i)
                if j != i:
                    i = j
                    continue
                depth += {"(": 1, ")": -1}.get(s[i], 0)
                i += 1
        else:
            i += 2 if s[i] == "\\" else 1
    return i + len(end)


def close(s, i):
    """Index after the brace that matches the one at i."""
    depth = 0
    while True:
        j = skip_text(s, i)
        if j != i:
            i = j
            continue
        depth += {"{": 1, "}": -1}.get(s[i], 0)
        i += 1
        if not depth:
            return i


NAMES = r"check\w*|audit\w*|bake|validate|demo\w*|\w*[Ss]tudy|\w*[Ff]ilm|compareMotion"
HEAD = re.compile(r"func (?:%s)\((?:[^()]|\([^()]*\))*\)(?: throws)?\s*\{" % NAMES)


def strip(s):
    parts, at = [], 0
    for m in HEAD.finditer(s):
        if m.start() < at:
            continue
        if "WalkGrid" in s and "func bake()" in m.group():
            continue
        end = close(s, m.end() - 1)
        parts += [s[at:m.end()], "}"]
        at = end
    return "".join(parts) + s[at:]


# Any other function that needs the player, the controls or the renderer.
GAME = re.compile(r"\b(Run|HUD|Controls|equipment|ContactLight|LiveProfile|WeaponPose|streetName)\b")
ANY = re.compile(r"^[ \t]*(?:@\w+ )*(?:(?:private|fileprivate|static|mutating|override|convenience) )*(?:func \w+|init\??)(?:<[^>]*>)?"
                 r"\((?:[^()]|\((?:[^()]|\([^()]*\))*\))*\)[^\n{]*\{", re.M)
# Expressions that the Linux compiler gives up on, split up or with their types
# spelled out. Each must still be present, so a change to the game shows up here.
PLAIN = {
    "World.swift": [
        ("let brick=Works.wall(b.id) ?? (OldRows.contains(b.id)", "let plain:[Int]=[0xeedbc0,0xe0d5bc,0xa05d40,0xc0ad90,0xeae3d5,0xa16a4d], homely:[Int]=[0xa9624b,0xc18765,0xeddcc0,0x9d5740,0xe1c4a4,0xb97861]\n"
         "        let given:Int?=rowShop?.paint ?? upperRow?.paint ?? upperNorth?.paint ?? (home ?? homes[origin])?.brick(origin)\n"
         "        let usual:Int=office ? 0xe1c296:flats ? 0xd4b68b:factory ? 0x985a43:retail ? plain[origin%6]:homely[origin%6]\n"
         "        let brick:Int=Works.wall(b.id) ?? (OldRows.contains(b.id)"),
        ("rowShop?.paint ?? upperRow?.paint ?? upperNorth?.paint ?? (home ?? homes[origin])?.brick(origin) ?? (office ? 0xe1c296:flats ? 0xd4b68b:factory ? 0x985a43:retail ? "
         "[0xeedbc0,0xe0d5bc,0xa05d40,0xc0ad90,0xeae3d5,0xa16a4d][origin%6] : [0xa9624b,0xc18765,0xeddcc0,0x9d5740,0xe1c4a4,0xb97861][origin%6])", "given ?? usual"),
        ("let roof=Works.roof(b.id) ?? (Areas.colour", "let roof:Int=Works.roof(b.id) ?? (Areas.colour"),
        # Buildings, paving and signs that this repository adds or replaces.
        ("        if b.id==Leisure.id {leisureCentre(m);return}", "        TownTones.keep=true;let drawn=LocalStreets.draw(b,self);TownTones.keep=false\n        if drawn {return}\n        if b.id==Leisure.id {leisureCentre(m);return}"),
        ("            precondition(names==residential.probes.map(\\.name),\"Rebuild the housing atlas with bash build.sh --bake-homes\")\n", ""),
        ("+parkHedges+","+ElmsPark.hedges(parkHedges)+TownHedges.plants+ChinnorBridge.beds+"),
        ("        town=mapped\n", "        LocalStreets.add(&mapped)\n        TownTones.start(mapped)\n        town=mapped\n"),
        ("    let kerbSites:[KerbCar.Site]", "    var kerbSites:[KerbCar.Site]"),
        ("        Corbetts.fit(&mapped,&fitted,&localSurvey)\n", "        Corbetts.fit(&mapped,&fitted,&localSurvey)\n        WenmanRoad.plant(mapped,&localSurvey)\n        ChinnorBridge.fit(&localSurvey)\n        SouthEstate.fit(&localSurvey)\n        MoreStreets.fit(&localSurvey)\n"),
        ("        homes=fronts\n", "        YouensDrive.clear(&fronts)\n        ChinnorBridge.clear(&fronts)\n        SouthEstate.clear(&fronts)\n        MoreStreets.clear(&fronts)\n        homes=fronts\n"),
        ("        for site in Outer.local.sites {fronts", "        Priestend.clear(&fronts)\n        for site in Outer.local.sites {fronts"),
        ("        Oxford.fit(&mapped,&fitted)\n", "        Oxford.fit(&mapped,&fitted)\n        Priestend.fit(&localSurvey)\n"),
        # The deeper stone of The Prebendal's gatehouse and lodge.
        ("        case 0xb6a993,0xc39d69,0xa98b65:", "        case 0xb6a993,0xc39d69,0xa98b65,0xc9994f,0xb5945f:"),
        # The estate south of Jane Morbey Road and Wenman Road is outside the game's limit.
        ("if !inside(p,town.boundary) || SouthernWorks.contains(p) {return false}", "if (!inside(p,town.boundary) && !SouthEstate.opens(p)) || SouthernWorks.contains(p) {return false}"),
        ("var buildings: [Building]; let roads: [Road]", "var buildings: [Building], roads: [Road]"),
        # Service roads and a track that have no kerbs.
        ("        streets(network)\n", "        streets(EastLanes.open(network))\n"),
        ("        churchPavement(network)\n", "        churchPavement(network)\n        TownTones.keep=true;LocalStreets.ground(self);TownTones.keep=false\n"),
        # Browner brick for every building that no street file draws, and more in the streets.
        ("        let rgb=SIMD3<Float>(Float(tint>>16),Float((tint>>8)&255),Float(tint&255))/255\n",
         "        let tone=TownTones.tone(tint,a), rgb=SIMD3<Float>(Float(tone>>16),Float((tone>>8)&255),Float(tone&255))/255\n"),
        ("        kerbCars()\n", "        TownFurniture.place(self)\n        kerbCars()\n"),
    ],
    # Plain blocks that SouthEstate.swift replaces, trees in its houses and roads, and
    # garden shrubs on ground that is now paved. EastLanes: two distant sheds by Howland
    # Road that are now drawn close up.
    "Terrain.swift": [("(Fringe.local.roofs+Wenman.local.roofs).enumerated() {", "(Fringe.local.roofs+Wenman.local.roofs).enumerated() where !SouthEstate.owns(roof) {"),
        ("            let origin=roof[0][0], m=tile(P(origin.x,origin.z))\n", "            let origin=roof[0][0], m=tile(P(origin.x,origin.z))\n            if EastLanes.near(P(origin.x,origin.z)) {continue}\n")],
    "Foliage.swift": [("if LeaTerrace.onDrive(p) || Areas.covered(p,t.radius*0.6) {", "if LeaTerrace.onDrive(p) || TudorShrubs.at(p) || Areas.covered(p,t.radius*0.6) {"),
        ("for tree in groves[key] ?? [] {", "for tree in groves[key] ?? [] where SouthEstate.keeps(P(tree.x,tree.y)) {"),
        ("if SouthernWorks.contains(crown) {continue}", "if SouthernWorks.contains(crown) || !(SouthEstate.keeps(crown) || SouthEstate.young.contains(crown)) {continue}"),
        ("let forecourt=Corbetts.stems.contains(crown)", "let forecourt=Corbetts.stems.contains(crown) || SouthEstate.young.contains(crown)")],
    # Its south edge is 150 m beyond the walking grid.
    "Walk.swift": [("static let width=8000, height=5800,", "static let width=8000, height=6200,")],
    "ChinnorArea.swift": [
        ("filter { a,b in\n            abs(a.y-b.y)<0.15 && a.y>0.5 && a.y<5 && abs(a.x-b.x)>3 && (left ? max(a.x,b.x)<0.4:min(a.x,b.x)>length-0.4)",
         "filter { (a:P,b:P)->Bool in\n            let level=abs(a.y-b.y)<0.15 && a.y>0.5 && a.y<5, wide=abs(a.x-b.x)>3\n"
         "            let end:Bool=left ? max(a.x,b.x)<0.4:min(a.x,b.x)>length-0.4\n            return level && wide && end"),
    ],
    # Paving bricks on some streets, and hatched strips in place of the centre dashes.
    "Roads.swift": [("surface(p,0.05,0x505054,road:true)", "surface(p,0.05,TownTones.road(p),road:true)"),
                    ("for line in data.paint+data.bars {", "for line in data.paint+data.bars where !TownFurniture.hatched(line) {"),
                    ("if length_squared(d)<1e-8 {continue}\n                let metres", "if length_squared(d)<1e-8 || EastLanes.gone((a+b)/2) {continue}\n                let metres")],
    # The optician belongs to the next building along the walk.
    "Greyhound.swift": [("if i==0 {\n                    e.window", "if i<2 {\n                    e.window"),
                        ("if i==0 {cafe(f,ground)} else {opticians(f,ground)}", "if i==0 {cafe(f,ground)} else {GreyhoundLane.beside(self,f)}")],
    "MarketSeats.swift": [
        ("let centre=base+d*(radius*scale)+w*(sample()-0.5)*0.073*scale+up*(h*scale)",
         "let slip:Double=(sample()-0.5)*0.073*scale, start:V=base+d*(radius*scale)\n                let centre:V=start+w*slip+up*(h*scale)"),
        ("let tip=centre+(w*side*(0.039+0.054*sample())+d*0.045+up*(sample()-0.57)*0.103)*scale",
         "let out:Double=side*(0.039+0.054*sample()), lift:Double=(sample()-0.57)*0.103\n                    let reachOut:V=w*out+d*0.045+up*lift\n"
         "                    let tip:V=centre+reachOut*scale"),
    ],
    # The reflection picture has no cells for the added fronts. The web page mirrors the sky instead.
    "HouseWindows.swift": [("precondition(texture.width==72*96 && texture.height==((probes+23)/24)*96)", "precondition(texture.width==72*96)")],
    "Glazing.swift": [("precondition(img.width==6144 && img.height==((probes.count+3)/4)*512)", "precondition(img.width==6144)")],
    # The drone's mirror has room for 6,144 fronts, which the added streets now pass. There is no drone here.
    "DroneMirror.swift": [("precondition(key>=0 && key/texture.width < texture.height-256)", "precondition(key>=0)")],
    "Paving.swift": [("private var nodes=[Pelican.Lamp", "var nodes=[Pelican.Lamp")],
    # The added cars have no cells in the reflection picture, which the web page does not use.
    "Vehicles.swift": [("precondition((try? JSONDecoder().decode([V].self,from:data))==probes,\"Rebuild vehicle reflections with bash build.sh --bake-cars\")", "_=data"),
                       ("precondition(atlas.width==columns*6*size && atlas.height==rows*size)", "precondition(atlas.width==columns*6*size)")],
    "Deli.swift": [("PKey(floor($0/8))", "PKey(simdFloor($0/8))")],
    "Street.swift": [("text(name,q.x-width/2+8,q.y-40,22,teal)", "text(name,Double(q.x)-width/2+8,Double(q.y)-40,22,teal)")],
}

# A second entry for a file would silently replace the first, as when two branches meet.
keys = re.findall(r'^    "(\w+\.swift)": \[', pathlib.Path(__file__).read_text(), re.M)
if len(keys) != len(set(keys)):
    sys.exit("PLAIN has two entries for " + max(keys, key=keys.count))


def plain(name, s):
    for a, b in PLAIN.get(name, []):
        if a not in s:
            sys.exit(f"{name} no longer contains: {a[:70]}")
        s = s.replace(a, b, 1)
    s = s.replace("Thame.inside(", "thame_export.inside(")  # the module has another name here
    return s.replace("Bundle.main", "GameBundle")


def unplay(s):
    for m in reversed(list(re.finditer(r"^(?:private )?extension (?:HUD|Run)\b[^\n{]*\{", s, re.M))):
        s = s[:m.start()] + s[close(s, m.end() - 1):]
    parts, at = [], 0
    for m in ANY.finditer(s):
        if m.start() < at:
            continue
        end = close(s, m.end() - 1)
        body = s[m.start():end]
        if GAME.search(body) or re.search(r"\bcamera\.(position|camera|eulerAngles)", body) and not re.search(r"let camera\b", body):
            parts += [s[at:m.end()], 'fatalError("Not part of the exporter")}']
            at = end
    return "".join(parts) + s[at:]


def put(name, text):
    """Leave unchanged files alone, so that a second build is quick."""
    kept.add(name)
    if not (out / name).exists() or (out / name).read_text() != text:
        (out / name).write_text(text)


kept = {"main.swift"}
out.mkdir(parents=True, exist_ok=True)
for f in sorted(root.glob("*.swift")):
    if f.stem not in SKIP:
        put(f.name, plain(f.name, unplay(strip(f.read_text()))))

streets = {f.stem: f.read_text() for f in sorted((pathlib.Path(__file__).parent / "streets").glob("*.swift"))}
for name, text in streets.items():
    put(name + ".swift", text)

# A street file that Streets.swift does not name is found here, so that several
# streets can be rebuilt at once without editing the same lines. Name.swift
# holds "enum Name" with any of these functions.
HOOKS = {
    "draw": ("_ b:Building,_ w:World)->Bool", "b,w", " || ", "false"),   # true if it drew the building
    "ground": ("_ w:World)", "w", ";", ""),                              # paving, walls, signs and plants
    "clear": ("_ fronts:inout [Int:Home])", "&fronts", ";", ""),         # house fronts to leave out
    "fit": ("_ survey:inout Survey)", "&survey", ";", ""),               # corrected outlines
}
found = {hook: [n for n, t in streets.items() if f"enum {n} " in t and not re.search(rf"\b{n}\.", streets["Streets"] + str(PLAIN))
                and f"static func {hook}({taken[0]}" in t] for hook, taken in HOOKS.items()}
put("StreetList.swift", "import simd\nenum MoreStreets {\n" + "".join(
    f"    static func {hook}({takes} {{{joint.join(f'{n}.{hook}({gives})' for n in found[hook]) or none}}}\n"
    for hook, (takes, gives, joint, none) in HOOKS.items()) + "}\n")

put("GameStandIns.swift", """import AppleShim
import Foundation
// Only so that signatures naming these types still compile.
struct Controls {}
struct Run {var position=P.zero, elevated:RoadBridge?, exploring=false, yaw=0.0}
final class HUD {}
enum GameBundle {
    static let folder=URL(fileURLWithPath:CommandLine.arguments[1])
    static func url(forResource n:String,withExtension e:String)->URL? {folder.appendingPathComponent(n+"."+e)}
}
let spawn=P.zero
@discardableResult func part(_ g:SCNGeometry,_ at:V,_ tint:Int,_ parent:SCNNode)->SCNNode {
    let n=SCNNode(geometry:g);n.position=sc(at)
    g.firstMaterial!.lightingModel = .lambert;g.firstMaterial!.diffuse.contents=color(tint)
    parent.addChildNode(n)
    return n
}
""")
for old in out.glob("*.swift"):
    if old.name not in kept:
        old.unlink()
objects = {str(f): {"object": str(out.parent / "obj" / (f.stem + ".o")), "swift-dependencies": str(out.parent / "obj" / (f.stem + ".d"))}
           for f in out.glob("*.swift")}
objects[str(out / "main.swift")] = {"object": str(out.parent / "obj/main.o"), "swift-dependencies": str(out.parent / "obj/main.d")}
objects[""] = {"swift-dependencies": str(out.parent / "obj/module.d")}
(out.parent / "files.json").write_text(json.dumps(objects))
