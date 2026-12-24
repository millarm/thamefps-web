// A SceneKit scene graph that only holds data. The exporter walks it.
import Foundation

public struct SCNVector3:Equatable {
    public var x,y,z:CGFloat
    public init() {x=0;y=0;z=0}
    public init(_ x:Double,_ y:Double,_ z:Double) {self.x=CGFloat(x);self.y=CGFloat(y);self.z=CGFloat(z)}
    public init(_ x:CGFloat,_ y:CGFloat,_ z:CGFloat) {self.x=x;self.y=y;self.z=z}
    public init(_ x:Int,_ y:Int,_ z:Int) {self.init(Double(x),Double(y),Double(z))}
    public init(x:CGFloat,y:CGFloat,z:CGFloat) {self.x=x;self.y=y;self.z=z}
    public init(_ v:SIMD3<Float>) {self.init(Double(v.x),Double(v.y),Double(v.z))}
    public init(_ v:SIMD3<Double>) {self.init(v.x,v.y,v.z)}
    public var simd:SIMD3<Float> {SIMD3(Float(x),Float(y),Float(z))}
}
extension SIMD3 where Scalar==Double {public init(_ v:SCNVector3) {self.init(Double(v.x),Double(v.y),Double(v.z))}}
extension SIMD3 where Scalar==Float {public init(_ v:SCNVector3) {self=v.simd}}
public typealias SCNVector4=SIMD4<Float>
public let SCNVector4Zero=SIMD4<Float>.zero
public typealias SCNMatrix4=simd_float4x4
public func SCNMatrix4MakeTranslation(_ x:CGFloat,_ y:CGFloat,_ z:CGFloat)->SCNMatrix4 {
    var m=simd_float4x4.identity;m.columns.3=[Float(x),Float(y),Float(z),1];return m
}
public let SCNMatrix4Identity=simd_float4x4.identity
public enum SCNWrapMode {case clamp,`repeat`,mirror}
public enum SCNFilterMode {case none,nearest,linear}
public final class SCNMaterialProperty {
    public var contents:Any?, wrapS=SCNWrapMode.clamp, wrapT=SCNWrapMode.clamp, mipFilter=SCNFilterMode.none, minificationFilter=SCNFilterMode.linear, magnificationFilter=SCNFilterMode.linear
    public var maxAnisotropy:CGFloat=1, intensity:CGFloat=1, contentsTransform=SCNMatrix4Identity
    public init() {}
    public init(contents:Any) {self.contents=contents}
}
public final class SCNMaterial {
    public enum LightingModel {case constant,lambert,blinn,phong,physicallyBased}
    public enum CullMode {case back,front}
    public var cullMode=CullMode.back
    public enum BlendMode {case alpha,add,replace,multiply}
    public enum TransparencyMode {case aOne,rgbZero,dualLayer,`default`}
    public enum ShaderEntry {case geometry,surface,lightingModel,fragment}
    public var name:String?, isDoubleSided=false, lightingModel=LightingModel.blinn, blendMode=BlendMode.alpha, transparencyMode=TransparencyMode.aOne
    public var writesToDepthBuffer=true, readsFromDepthBuffer=true, shaderModifiers:[ShaderEntry:String]?, transparency:CGFloat=1, shininess:CGFloat=1
    public var colorBufferWriteMask:Int=15
    public var diffuse=SCNMaterialProperty(),multiply=SCNMaterialProperty(),emission=SCNMaterialProperty(),specular=SCNMaterialProperty(),transparent=SCNMaterialProperty()
    public var normal=SCNMaterialProperty(),roughness=SCNMaterialProperty(),metalness=SCNMaterialProperty(),ambient=SCNMaterialProperty(),reflective=SCNMaterialProperty()
    public private(set) var values=[String:Any]()
    public init() {}
    public func setValue(_ v:Any?,forKey k:String) {values[k]=v}
    public func value(forKey k:String)->Any? {values[k]}
    public func copy()->Any {
        let m=SCNMaterial();m.name=name;m.isDoubleSided=isDoubleSided;m.lightingModel=lightingModel;m.blendMode=blendMode;m.shaderModifiers=shaderModifiers
        m.diffuse=diffuse;m.multiply=multiply;m.emission=emission;m.transparent=transparent;m.values=values;m.writesToDepthBuffer=writesToDepthBuffer
        m.transparencyMode=transparencyMode;m.transparency=transparency
        return m
    }
}
public final class SCNGeometrySource {
    public enum Semantic {case vertex,normal,color,texcoord}
    public let semantic:Semantic, vectorCount,components,offset,stride:Int
    public let read:(Int)->Float
    /// Reads the float at a byte position.
    public init(buffer:MTLBuffer,vertexFormat:SCNVertexFormat,semantic:Semantic,vertexCount:Int,dataOffset:Int,dataStride:Int) {
        self.semantic=semantic;vectorCount=vertexCount;components=vertexFormat == .float2 ? 2:3;offset=dataOffset;stride=dataStride
        read={buffer.contents().loadUnaligned(fromByteOffset:$0,as:Float.self)}
    }
    public init(data:Data,semantic:Semantic,vectorCount:Int,usesFloatComponents:Bool,componentsPerVector:Int,bytesPerComponent:Int,dataOffset:Int,dataStride:Int) {
        self.semantic=semantic;self.vectorCount=vectorCount;components=componentsPerVector;offset=dataOffset;stride=dataStride
        let a=[UInt8](data)
        read={o in a.withUnsafeBytes{$0.loadUnaligned(fromByteOffset:o,as:Float.self)}}
    }
    private init(_ kind:Semantic,_ n:Int,_ k:Int,_ flat:[Float]) {
        semantic=kind;vectorCount=n;components=k;offset=0;stride=k*4;read={flat[$0/4]}
    }
    public convenience init(vertices v:[SCNVector3]) {self.init(.vertex,v.count,3,v.flatMap{[Float($0.x),Float($0.y),Float($0.z)]})}
    public convenience init(normals v:[SCNVector3]) {self.init(.normal,v.count,3,v.flatMap{[Float($0.x),Float($0.y),Float($0.z)]})}
    public convenience init(textureCoordinates v:[CGPoint]) {self.init(.texcoord,v.count,2,v.flatMap{[Float($0.x),Float($0.y)]})}
    public var dataOffset:Int {offset}
    public var dataStride:Int {stride}
    public var data:Data {Data()}
    public var usesFloatComponents:Bool {true}
    public var bytesPerComponent:Int {4}
    public var componentsPerVector:Int {components}
    public func value(_ i:Int,_ k:Int)->Float {k<components ? read(offset+i*stride+k*4):0}
}
public enum SCNVertexFormat {case float2,float3}
public enum SCNGeometryPrimitiveType {case triangles,triangleStrip,line,point}
public final class SCNGeometryElement {
    public let primitiveType=SCNGeometryPrimitiveType.triangles, bytesPerIndex=4, data=Data()
    public let primitiveCount:Int, index:(Int)->Int
    public init(buffer:MTLBuffer,primitiveType:SCNGeometryPrimitiveType,primitiveCount:Int,bytesPerIndex:Int) {
        self.primitiveCount=primitiveCount
        index=bytesPerIndex==2 ? {Int(buffer.contents().load(fromByteOffset:$0*2,as:UInt16.self))}:{Int(buffer.contents().load(fromByteOffset:$0*4,as:UInt32.self))}
    }
    public init(data:Data?,primitiveType:SCNGeometryPrimitiveType,primitiveCount:Int,bytesPerIndex:Int) {
        precondition(data==nil);self.primitiveCount=primitiveCount;index={$0}
    }
    public init<I:FixedWidthInteger>(indices:[I],primitiveType:SCNGeometryPrimitiveType) {primitiveCount=indices.count/3;index={Int(indices[$0])}}
}
public final class SCNLevelOfDetail {
    public let geometry:SCNGeometry?, worldSpaceDistance:CGFloat
    public init(geometry:SCNGeometry?,worldSpaceDistance:CGFloat) {self.geometry=geometry;self.worldSpaceDistance=worldSpaceDistance}
}
public class SCNGeometry {
    public var name:String?, sources=[SCNGeometrySource](), elements=[SCNGeometryElement](), materials=[SCNMaterial](), levelsOfDetail:[SCNLevelOfDetail]?
    public var boundingBox=(min:SCNVector3(),max:SCNVector3()), subdivisionLevel=0
    public init() {}
    public init(sources:[SCNGeometrySource],elements:[SCNGeometryElement]) {self.sources=sources;self.elements=elements}
    public var firstMaterial:SCNMaterial? {get {if materials.isEmpty {materials=[SCNMaterial()]};return materials.first} set {materials=newValue.map{[$0]} ?? []}}
    public func sources(for s:SCNGeometrySource.Semantic)->[SCNGeometrySource] {sources.filter{$0.semantic==s}}
    public func copy()->Any {
        let g=SCNGeometry(sources:sources,elements:elements)
        g.name=name;g.materials=materials;g.levelsOfDetail=levelsOfDetail;g.boundingBox=boundingBox
        return g
    }
    public func setValue(_ v:Any?,forKey k:String) {}
}
public final class SCNText:SCNGeometry {
    public let string:String, extrusionDepth:CGFloat
    public var font:NSFont!=NSFont.systemFont(ofSize:36) {didSet {measure()}}
    public var flatness:CGFloat=0.6, chamferRadius:CGFloat=0
    public private(set) var loops=[[SIMD2<Double>]]()
    public init(string:Any?,extrusionDepth:CGFloat) {self.string=string as! String;self.extrusionDepth=extrusionDepth;super.init();measure()}
    private func measure() {
        loops=font.outline(string,tolerance:0.25).loops
        let all=loops.joined()
        guard let a=all.first else {return}
        let lo=all.reduce(a){pointwiseMin($0,$1)}, hi=all.reduce(a){pointwiseMax($0,$1)}
        boundingBox=(SCNVector3(lo.x,lo.y,0),SCNVector3(hi.x,hi.y,Double(extrusionDepth)))
    }
}
/// Basic shapes keep their sizes. Only planes and cylinders appear in the scenery.
public final class SCNPlane:SCNGeometry {public var width,height:CGFloat;public init(width:CGFloat,height:CGFloat) {self.width=width;self.height=height;super.init()}}
public final class SCNCylinder:SCNGeometry {public let radius,height:CGFloat;public var radialSegmentCount=48;public init(radius:CGFloat,height:CGFloat) {self.radius=radius;self.height=height;super.init()}}
public final class SCNSphere:SCNGeometry {public let radius:CGFloat;public var segmentCount=48;public init(radius:CGFloat) {self.radius=radius;super.init()}}
public final class SCNBox:SCNGeometry {public let width,height,length:CGFloat;public init(width:CGFloat,height:CGFloat,length:CGFloat,chamferRadius:CGFloat) {self.width=width;self.height=height;self.length=length;super.init()}}
public final class SCNTorus:SCNGeometry {public var ringSegmentCount=48,pipeSegmentCount=24;public init(ringRadius:CGFloat,pipeRadius:CGFloat) {super.init()}}

public final class SCNLight {public enum LightType {case directional,ambient,omni};public var type=LightType.omni, intensity:CGFloat=1000, color:Any=NSColor.white, castsShadow=false;public init() {}}
public final class SCNCamera {public var fieldOfView:CGFloat=60, zNear=1.0, zFar=100.0;public init() {}}
public final class SCNBillboardConstraint {public init() {}}
public final class SCNNode {
    public var name:String?, geometry:SCNGeometry?, light:SCNLight?, camera:SCNCamera?, isHidden=false, castsShadow=true, renderingOrder=0, opacity:CGFloat=1, constraints:[SCNBillboardConstraint]?
    public private(set) var childNodes=[SCNNode]()
    public private(set) weak var parent:SCNNode?
    public var position=SCNVector3(), scale=SCNVector3(1,1,1), pivot=SCNMatrix4Identity
    public var eulerAngles=SCNVector3() {didSet {
        // SceneKit applies roll, then pitch, then yaw for camera-style angles.
        let x=simd_quatf(angle:Float(eulerAngles.x),axis:[1,0,0]),y=simd_quatf(angle:Float(eulerAngles.y),axis:[0,1,0]),z=simd_quatf(angle:Float(eulerAngles.z),axis:[0,0,1])
        simdOrientation=y*x*z
    }}
    public var simdOrientation=simd_quatf(ix:0,iy:0,iz:0,r:1)
    public init() {}
    public init(geometry:SCNGeometry?) {self.geometry=geometry}
    public var boundingBox:(min:SCNVector3,max:SCNVector3) {geometry?.boundingBox ?? (SCNVector3(),SCNVector3())}
    public var simdPosition:SIMD3<Float> {get {position.simd} set {position=SCNVector3(newValue)}}
    /// Set for vehicles, which are placed by a matrix.
    private var placed:simd_float4x4?
    public var simdTransform:simd_float4x4 {
        get {if let placed {return placed};return composed}
        set {placed=newValue}
    }
    private var composed:simd_float4x4 {
        var m=simd_float4x4(simdOrientation)
        m.columns.0*=Float(scale.x);m.columns.1*=Float(scale.y);m.columns.2*=Float(scale.z);m.columns.3=SIMD4(position.simd,1)
        return pivot==SCNMatrix4Identity ? m:m*pivot.inverse
    }
    public var simdWorldTransform:simd_float4x4 {parent.map{$0.simdWorldTransform*simdTransform} ?? simdTransform}
    public var simdWorldPosition:SIMD3<Float> {let c=simdWorldTransform.columns.3;return SIMD3(c.x,c.y,c.z)}
    public func addChildNode(_ n:SCNNode) {n.parent=self;childNodes.append(n)}
    public func removeFromParentNode() {parent?.childNodes.removeAll{$0===self};parent=nil}
    public func childNode(withName s:String,recursively:Bool)->SCNNode? {
        for c in childNodes {if c.name==s {return c};if recursively,let f=c.childNode(withName:s,recursively:true) {return f}}
        return nil
    }
    public func enumerateHierarchy(_ f:(SCNNode,UnsafeMutablePointer<Bool>)->Void) {
        var stop=false;f(self,&stop);for c in childNodes {c.enumerateHierarchy(f)}
    }
    public func enumerateChildNodes(_ f:(SCNNode,UnsafeMutablePointer<Bool>)->Void) {var stop=false;for c in childNodes {f(c,&stop);c.enumerateChildNodes(f)}}
}
public final class SCNScene {
    public let rootNode=SCNNode(), background=SCNMaterialProperty()
    public var fogColor:Any=NSColor.white, fogStartDistance:CGFloat=0, fogEndDistance:CGFloat=0, fogDensityExponent:CGFloat=1
    public init() {}
}
public enum SCNTransaction {
    nonisolated(unsafe) public static var animationDuration=0.0, disableActions=false
    public static func begin() {} 
    public static func commit() {}
    public static func flush() {}
}
public enum SCNAntialiasingMode {case none,multisampling2X,multisampling4X}
public final class SCNRenderer {
    public var scene:SCNScene?, pointOfView:SCNNode?, usesReverseZ=true, autoenablesDefaultLighting=false
    public init(device:MTLDevice?,options:[String:Any]?) {}
    public func snapshot(atTime:Double,with:CGSize,antialiasingMode:SCNAntialiasingMode)->ShotImage {ShotImage()}
    public func render(atTime:Double,viewport:CGRect,commandBuffer:MTLCommandBuffer,passDescriptor:MTLRenderPassDescriptor) {}
    public func prepare(_ a:[Any]) {}
}
public final class ShotImage {
    public var tiffRepresentation:Data? {nil}
    public func cgImage(forProposedRect:Int?,context:Int?,hints:Int?)->CGImage? {nil}
}
public func CACurrentMediaTime()->Double {ProcessInfo.processInfo.systemUptime}
public func autoreleasepool<T>(_ f:() throws->T) rethrows->T {try f()}
public func CFAbsoluteTimeGetCurrent()->Double {Date().timeIntervalSinceReferenceDate}
