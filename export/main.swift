// Builds the town with the game's own code and writes every mesh, picture and
// map that the browser version needs to one folder of plain files.
//     thame-export <game resources> <output folder>
import Foundation
import AppleShim
import simd

setvbuf(stdout,nil,_IOLBF,0)
let started=Date()
func say(_ s:String) {print(String(format:"%6.1f s  ",Date().timeIntervalSince(started))+s)}
let folder=URL(fileURLWithPath:CommandLine.arguments[2])
try FileManager.default.createDirectory(at:folder,withIntermediateDirectories:true)
FileManager.default.changeCurrentDirectoryPath(folder.path)
let world=try World(url:URL(fileURLWithPath:CommandLine.arguments[1]).appendingPathComponent("town.json"))
say("Built \(world.triangles) triangles")

final class Output {
    private let file:UnsafeMutablePointer<FILE>
    private(set) var count=0
    init(_ name:String) {file=fopen(name,"wb")}
    func write<T>(_ a:[T]) {a.withUnsafeBytes{fwrite($0.baseAddress,1,$0.count,file)};count+=a.count*MemoryLayout<T>.stride}
    func close() {fclose(file)}
}
struct Mesh:Encodable {let vertices,indices,vertexAt,indexAt:Int}
struct Look:Encodable {let kind:String, colour:[Double]?, picture:String?, tile:Int?, both:Bool}
struct Item:Encodable {let mesh,look:Int, matrix:[Float], from,to:Double, name:String?}
struct Label:Encodable {let text:String, matrix:[Float], loops:[[[Double]]], colour:[Double], until:Double, lamp:String?}

let out=Output("meshes.bin")
var meshes=[Mesh](), looks=[Look](), items=[Item](), labels=[Label](), shared=[ObjectIdentifier:Int](), pictures=[ObjectIdentifier:String]()
var lookIndex=[String:Int]()

func save(_ i:CGImage,_ name:String) throws {
    // Raw pixels with a small header. The packer turns them into web pictures.
    var d=Data("\(i.width) \(i.height) \(i.gray ? 1:4)\n".utf8)
    d.append(contentsOf:i.pixels)
    try d.write(to:URL(fileURLWithPath:name))
}
/// Shapes are known by their address, so each stays in memory. Otherwise a new
/// one can land on an old address, and a distant car gets a detailed body.
var held=[AnyObject]()
func add(_ g:SCNGeometry)->Int? {
    let source=g.sources.isEmpty ? g:g.sources[0] as AnyObject, id=ObjectIdentifier(source)
    if let old=shared[id] {return old}
    var data=[Float](), order=[UInt32]()
    if let plane=g as? SCNPlane {
        let w=Float(plane.width/2),h=Float(plane.height/2)
        for (x,y) in [(-1,-1),(1,-1),(1,1),(-1,1)] as [(Float,Float)] {data+=[x*w,y*h,0,0,0,1,1,1,1,(x+1)/2,(1-y)/2]}
        order=[0,1,2,2,3,0]
    } else if let tube=g as? SCNCylinder {
        let r=Float(tube.radius),h=Float(tube.height/2),n=24
        for i in 0..<n {for (k,ny) in [(0,Float(0)),(1,1)] {
            let a=Float(i)/Float(n)*2 * .pi,b=Float(i+1)/Float(n)*2 * .pi
            func v(_ t:Float,_ y:Float,_ s:Float) {data+=[r*cos(t)*s,y,r*sin(t)*s,ny>0 ? 0:cos(t),ny,ny>0 ? 0:sin(t),1,1,1,0,0]}
            let base=UInt32(data.count/11)
            if k==0 {v(a,-h,1);v(b,-h,1);v(b,h,1);v(a,h,1);order+=[base,base+2,base+1,base,base+3,base+2]}
            else {v(0,h,0);v(b,h,1);v(a,h,1);order+=[base,base+1,base+2]}
        }}
    } else {
        guard let p=g.sources(for:.vertex).first,let e=g.elements.first,p.vectorCount>0 else {return nil}
        let n=g.sources(for:.normal).first,c=g.sources(for:.color).first,t=g.sources(for:.texcoord).first
        data.reserveCapacity(p.vectorCount*11)
        for i in 0..<p.vectorCount {
            for k in 0..<3 {data.append(p.value(i,k))}
            for k in 0..<3 {data.append(n?.value(i,k) ?? 0)}
            for k in 0..<3 {data.append(c?.value(i,k) ?? 1)}
            for k in 0..<2 {data.append(t?.value(i,k) ?? 0)}
        }
        order=(0..<e.primitiveCount*3).map{UInt32(e.index($0))}
    }
    let m=Mesh(vertices:data.count/11,indices:order.count,vertexAt:out.count,indexAt:out.count+data.count*4)
    out.write(data);out.write(order)
    meshes.append(m);shared[id]=meshes.count-1;held.append(source)
    return meshes.count-1
}
func look(_ m:SCNMaterial) throws->Int {
    let v=m.values, order=m.cullMode == .front
    var kind="plain", picture:String?, colour:[Double]?
    let tile=(v["kerbTile"] as? NSNumber).map{Int(truncating:$0)}
    if v["streetSky"] != nil {
        // The two ground light maps are told apart by their picture.
        let image=m.multiply.contents as! CGImage
        kind=image.width==2048 ? "centre":"town"
        if pictures[ObjectIdentifier(image)]==nil {pictures[ObjectIdentifier(image)]=kind;try save(image,"light-\(kind).raw")}
    } else if v["streetMap"] != nil {kind="shopglass"}
    else if v["neighbourhood"] != nil {kind="window"}
    else if v["banks"] != nil {kind="water"}
    else if v["lettering"] != nil {
        kind=m.writesToDepthBuffer ? "car":"carglass"
        let t=(v["lettering"] as! SCNMaterialProperty).contents as! MTLTexture
        if pictures[ObjectIdentifier(t)]==nil {
            pictures[ObjectIdentifier(t)]="plates"
            try save(CGImage(width:t.width,height:t.height,gray:true,pixels:[UInt8](t.bytes)),"plates.raw")
        }
    } else if order {kind="carinner"}
    else if v["clothLight"] != nil {kind="cloth"}
    else if v["turfHeights"] != nil {kind="skip"}
    else if v["sunNear"] != nil,m.diffuse.contents is CGImage {
        kind="leaves"
        let i=m.diffuse.contents as! CGImage
        if pictures[ObjectIdentifier(i)]==nil {pictures[ObjectIdentifier(i)]="spray";try save(i,"spray.raw")}
    } else if let i=m.diffuse.contents as? CGImage {
        kind="picture"
        if pictures[ObjectIdentifier(i)]==nil {let n="picture-\(pictures.count)";pictures[ObjectIdentifier(i)]=n;try save(i,n+".raw")}
        picture=pictures[ObjectIdentifier(i)]
    } else if m.shaderModifiers?[.surface] != nil {kind="stock"}
    else if m.shaderModifiers?[.geometry] != nil {kind="skip"}
    if let c=m.diffuse.contents as? NSColor {colour=[c.rgba.x,c.rgba.y,c.rgba.z,c.rgba.w]}
    let key="\(kind) \(picture ?? "") \(colour ?? []) \(tile ?? -99) \(m.isDoubleSided)"
    if let old=lookIndex[key] {return old}
    looks.append(Look(kind:kind,colour:colour,picture:picture,tile:tile,both:m.isDoubleSided))
    lookIndex[key]=looks.count-1
    return looks.count-1
}
func flat(_ m:simd_float4x4)->[Float] {[m.columns.0,m.columns.1,m.columns.2,m.columns.3].flatMap{[$0.x,$0.y,$0.z,$0.w]}}
func visit(_ n:SCNNode,_ lamp:String?,_ far:Bool) throws {
    if let text=n.geometry as? SCNText {
        let c=(text.firstMaterial?.diffuse.contents as? NSColor)?.rgba ?? SIMD4(1,1,1,1)
        labels.append(Label(text:text.string,matrix:flat(n.simdWorldTransform),loops:text.loops.map{$0.map{[$0.x,$0.y]}},colour:[c.x,c.y,c.z],
                            until:Double(text.levelsOfDetail?.last?.worldSpaceDistance ?? 65),lamp:lamp))
    } else if let g=n.geometry,let m=g.materials.first,n.name != "Birds",n.name != "Falling leaves",n.name != "Ground blades" {
        let l=try look(m), at=flat(n.simdWorldTransform)
        var start=0.0
        if looks[l].kind != "skip" {
            var now:SCNGeometry?=g
            for level in (g.levelsOfDetail ?? [])+[SCNLevelOfDetail(geometry:nil,worldSpaceDistance:1e6)] {
                let end=Double(level.worldSpaceDistance)
                if let now,let id=add(now) {items.append(Item(mesh:id,look:l,matrix:at,from:start,to:end,name:lamp ?? (far ? "far car":n.name)))}
                now=level.geometry;start=end
            }
        }
    }
    for c in n.childNodes {try visit(c,lamp,far || n.isHidden)}
}
let lights=CrossingLights(world)
let fixed=Set(world.scene.rootNode.childNodes.map(ObjectIdentifier.init))
for n in world.scene.rootNode.childNodes {
    let lamp=lights.nodes.first{$0.value===n}.map{"\($0.key)"}
    try visit(n,lamp,false)
}

// Every car is one of twelve bodies, moved into place and painted.
struct Motor:Encodable {let x,y,z,ux,uy,gx,gy:Double, id,paint:Int}
var motors=world.vehicles.cars.map{Motor(x:$0.p.x,y:$0.base,z:$0.p.y,ux:$0.u.x,uy:$0.u.y,gx:$0.grade.x,gy:$0.grade.y,id:$0.id,paint:$0.paint)}
for (i,k) in world.vehicles.kerb.enumerated() {
    // Kerbside cars give their axes. Turn those back into slopes.
    motors.append(Motor(x:k.p.x,y:k.base,z:k.p.y,ux:k.u.x,uy:k.u.y,gx:k.x.y/max(0.5,hypot(k.x.x,k.x.z)),gy:k.z.y/max(0.5,hypot(k.z.x,k.z.z)),
                        id:(world.vehicles.cars.count+i)/3*3+k.shape,paint:KerbCar.paints[k.paint]))
}
let bodyPaint=0x010203
struct Body:Encodable {let near,far:Int}
let bodies=(0..<12).map {i->Body in
    let car=MotorCar(shape:i,paint:bodyPaint,distant:false)
    let shell=car.vertices
    car.vertices.removeAll()
    let near=add(StaticMesh.geometry(shell,preserveFaces:true))!
    return Body(near:near,far:add(StaticMesh.geometry(MotorCar(shape:i%3,paint:bodyPaint,distant:true).vertices,preserveFaces:true))!)
}
out.close()
say("\(meshes.count) meshes, \(items.count) placements, \(labels.count) labels, \(out.count/1_000_000) MB")

// Grass mask, two samples per metre.
let cover=world.turf.cover!
try save(CGImage(width:cover.width,height:cover.height,gray:true,pixels:[UInt8](cover.bytes)),"turf.raw")

// Where a person can go, and how high the ground is under them.
try WalkGrid.bake()
say("Walking grid")
struct HeightGrid:Encodable {let x,y,step:Double, width,height:Int}
let grid=HeightGrid(x:-1550,y:-1100,step:1,width:3100,height:2400)
var heights=[Int16](repeating:0,count:grid.width*grid.height)
heights.withUnsafeMutableBufferPointer {h in
    let raw=UncheckedBox(h)
    DispatchQueue.concurrentPerform(iterations:grid.height) {j in
        for i in 0..<grid.width {
            let p=P(grid.x+Double(i)*grid.step,grid.y+Double(j)*grid.step)
            raw.value[j*grid.width+i]=Int16(max(-32000,min(32000,((world.walkingHeight(p)+world.streetRise(p))*100).rounded())))
        }
    }
}
struct UncheckedBox<T>:@unchecked Sendable {let value:T;init(_ v:T) {value=v}}
let ground=Output("heights.bin");ground.write(heights);ground.close()
say("Ground heights")

struct RoadLine:Encodable {let name:String, points:[P], width:Double}
struct Stop:Encodable {let name:String, x,y,yaw:Double}
/// A road over another way. Heights are above the town's datum.
struct Bridge:Encodable {
    let x,z:Double, road,trail:[Double], north,south,half,path,middle,radius,deck,surface,kerb,spring,crown:Double
    init(_ b:RoadBridge) {
        let datum=world.survey.datum
        x=b.origin.x;z=b.origin.y;road=[b.road.x,b.road.y];trail=[b.trail.x,b.trail.y]
        north=b.north;south=b.south;half=b.half;path=b.half-b.kerb;middle=b.middle;radius=b.radius
        deck=b.deck-datum;surface=0.05;kerb=Streets.raised;spring=b.spring-datum;crown=b.crown-datum
    }
}
struct Scene:Encodable {
    let meshes:[Mesh], looks:[Look], items:[Item], labels:[Label], heights:HeightGrid
    let bridges:[Bridge], roads:[RoadLine], stops:[Stop], boundary:[P], greens:[[P]], buildings:[[P]], streams:[[P]]
    let glass,windows:[[Double]], motors:[Motor], bodies:[Body]
}
let scene=Scene(meshes:meshes,looks:looks,items:items,labels:labels,heights:grid,
    bridges:[RoadBridge.chinnor,.parkRoad].map(Bridge.init),roads:world.town.roads.map{RoadLine(name:$0.name,points:$0.points,width:$0.width)},
    stops:viewpoints.map{Stop(name:$0.name,x:$0.p.x,y:$0.p.y,yaw:$0.yaw)},
    boundary:world.town.boundary,greens:world.town.greens,buildings:(world.town.buildings+world.survey.buildings).map(\.points),streams:world.town.streams,
    glass:world.glazing.probes.map{[$0.centre.x,$0.centre.y,$0.centre.z]},windows:world.residential.probes.map{[$0.centre.x,$0.centre.y,$0.centre.z]},motors:motors,bodies:bodies)
try JSONEncoder().encode(scene).write(to:URL(fileURLWithPath:"scene.json"))
say("Done")
