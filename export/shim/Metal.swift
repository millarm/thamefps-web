// Metal types without a graphics processor. Buffers and textures keep what is
// copied into them, so the exporter can read it back. Everything that would
// draw does nothing.
import Foundation

public enum MTLPixelFormat {case rgba8Unorm,rgba8Unorm_srgb,bgra8Unorm,bgra8Unorm_srgb,r8Unorm,rg8Unorm,rg16Float,rgba16Float,rgba32Float,r32Float,depth32Float,rg11b10Float,astc_4x4_srgb,invalid}
public enum MTLStorageMode:UInt {case shared,managed,`private`,memoryless}
public struct MTLResourceOptions:OptionSet {public let rawValue:Int;public init(rawValue:Int) {self.rawValue=rawValue};public static let storageModeShared=MTLResourceOptions([]),storageModePrivate=MTLResourceOptions(rawValue:32)}
public struct MTLTextureUsage:OptionSet {public let rawValue:Int;public init(rawValue:Int) {self.rawValue=rawValue};public static let shaderRead=MTLTextureUsage(rawValue:1),shaderWrite=MTLTextureUsage(rawValue:2),renderTarget=MTLTextureUsage(rawValue:4)}
public enum MTLTextureType {case type2D,type2DMultisample,type2DArray}
public enum MTLIndexType {case uint16,uint32}
public enum MTLPrimitiveType {case triangle,line,point,triangleStrip}
public enum MTLLoadAction {case clear,load,dontCare}
public enum MTLStoreAction {case store,dontCare,multisampleResolve}
public enum MTLBlendOperation {case add,max,min}
public enum MTLBlendFactor {case zero,one,sourceColor,sourceAlpha,oneMinusSourceAlpha}
public enum MTLCompareFunction {case less,lessEqual,greater,always}
public struct MTLColorWriteMask:OptionSet {public let rawValue:Int;public init(rawValue:Int) {self.rawValue=rawValue};public static let blue=MTLColorWriteMask(rawValue:2),all=MTLColorWriteMask(rawValue:15)}
public enum MTLGPUFamily {case apple1,apple6,apple7}
public enum MTLCommandBufferStatus {case notEnqueued,completed,error}
public struct MTLOrigin {public init(x:Int,y:Int,z:Int) {}}
public struct MTLSize {public let width,height,depth:Int;public init(width:Int,height:Int,depth:Int) {self.width=width;self.height=height;self.depth=depth}}
public struct MTLRegion {public let x,y,w,h:Int}
public func MTLRegionMake2D(_ x:Int,_ y:Int,_ w:Int,_ h:Int)->MTLRegion {MTLRegion(x:x,y:y,w:w,h:h)}
public struct MTLClearColor {}
public func MTLClearColorMake(_ r:Double,_ g:Double,_ b:Double,_ a:Double)->MTLClearColor {MTLClearColor()}
public struct MTLViewport {public init(originX:Double,originY:Double,width:Double,height:Double,znear:Double,zfar:Double) {}}
public struct MTLScissorRect {public init(x:Int,y:Int,width:Int,height:Int) {}}

public class MTLResource {
    public var label:String?
    public var allocatedSize:Int {0}
}
public final class MTLBuffer:MTLResource {
    let raw:UnsafeMutableRawPointer
    public let length:Int
    init(_ n:Int) {length=n;raw=UnsafeMutableRawPointer.allocate(byteCount:max(1,n),alignment:16)}
    deinit {raw.deallocate()}
    public func contents()->UnsafeMutableRawPointer {raw}
    public var device:MTLDevice {MTLDevice.shared}
}
public final class MTLTextureDescriptor {
    public var pixelFormat=MTLPixelFormat.invalid, width=1, height=1, mipmapLevelCount=1, sampleCount=1, arrayLength=1
    public var usage:MTLTextureUsage=[], storageMode=MTLStorageMode.shared, textureType=MTLTextureType.type2D
    public init() {}
    public static func texture2DDescriptor(pixelFormat:MTLPixelFormat,width:Int,height:Int,mipmapped:Bool)->MTLTextureDescriptor {
        let d=MTLTextureDescriptor();d.pixelFormat=pixelFormat;d.width=width;d.height=height
        d.mipmapLevelCount=mipmapped ? Int(log2(Double(max(width,height))))+1:1
        return d
    }
}
public final class MTLTexture:MTLResource {
    public let width,height,mipmapLevelCount:Int, pixelFormat:MTLPixelFormat, storageMode:MTLStorageMode, usage:MTLTextureUsage, sampleCount:Int
    /// Base level as written by replace.
    public private(set) var bytes=Data(), rowBytes=0
    public var image:CGImage?, source:URL?
    init(_ d:MTLTextureDescriptor) {width=d.width;height=d.height;mipmapLevelCount=d.mipmapLevelCount;pixelFormat=d.pixelFormat;storageMode=d.storageMode;usage=d.usage;sampleCount=d.sampleCount}
    public var device:MTLDevice {MTLDevice.shared}
    public func replace(region r:MTLRegion,mipmapLevel l:Int,withBytes p:UnsafeRawPointer,bytesPerRow n:Int) {
        guard l==0,r.x==0,r.y==0,r.w==width else {return}
        bytes=Data(bytes:p,count:n*r.h);rowBytes=n
    }
    public func getBytes(_ p:UnsafeMutableRawPointer,bytesPerRow:Int,from:MTLRegion,mipmapLevel:Int) {}
}
public final class MTLRenderPipelineState {}
public final class MTLComputePipelineState {
    public let threadExecutionWidth=32, maxTotalThreadsPerThreadgroup=1024
}
public final class MTLDepthStencilState {}
public final class MTLDepthStencilDescriptor {public var depthCompareFunction=MTLCompareFunction.less, isDepthWriteEnabled=true;public init() {}}
public final class MTLFunction {}
public enum MTLDataType {case bool}
public final class MTLFunctionConstantValues {public init() {};public func setConstantValue(_ p:UnsafeRawPointer,type:MTLDataType,index:Int) {}}
public final class MTLLibrary {
    public func makeFunction(name:String)->MTLFunction? {MTLFunction()}
    public func makeFunction(name:String,constantValues:MTLFunctionConstantValues) throws->MTLFunction {MTLFunction()}
}
public final class MTLColorAttachment {
    public var pixelFormat=MTLPixelFormat.invalid, isBlendingEnabled=false, rgbBlendOperation=MTLBlendOperation.add, alphaBlendOperation=MTLBlendOperation.add
    public var sourceRGBBlendFactor=MTLBlendFactor.one, destinationRGBBlendFactor=MTLBlendFactor.zero, sourceAlphaBlendFactor=MTLBlendFactor.one, destinationAlphaBlendFactor=MTLBlendFactor.zero
    public var writeMask=MTLColorWriteMask.all
    public var texture,resolveTexture:MTLTexture?, loadAction=MTLLoadAction.dontCare, storeAction=MTLStoreAction.dontCare, clearColor=MTLClearColor(), clearDepth=1.0
}
public final class MTLColorAttachments {
    private var all=[Int:MTLColorAttachment]()
    public subscript(_ i:Int)->MTLColorAttachment! {get {if all[i]==nil {all[i]=MTLColorAttachment()};return all[i]} set {all[i]=newValue}}
}
public final class MTLRenderPipelineDescriptor {
    public var label:String?, vertexFunction,fragmentFunction:MTLFunction?, depthAttachmentPixelFormat=MTLPixelFormat.invalid, sampleCount=1, rasterSampleCount=1
    public let colorAttachments=MTLColorAttachments()
    public init() {}
}
public final class MTLRenderPassDescriptor {public let colorAttachments=MTLColorAttachments();public var depthAttachment:MTLColorAttachment!=MTLColorAttachment();public init() {}}
public class MTLCommandEncoder {public var label:String?;public func endEncoding() {}}
public final class MTLRenderCommandEncoder:MTLCommandEncoder {
    public func setRenderPipelineState(_ s:MTLRenderPipelineState) {}
    public func setDepthStencilState(_ s:MTLDepthStencilState?) {}
    public func setVertexBytes(_ p:UnsafeRawPointer,length:Int,index:Int) {}
    public func setFragmentBytes(_ p:UnsafeRawPointer,length:Int,index:Int) {}
    public func setVertexBuffer(_ b:MTLBuffer?,offset:Int,index:Int) {}
    public func setFragmentBuffer(_ b:MTLBuffer?,offset:Int,index:Int) {}
    public func setVertexTexture(_ t:MTLTexture?,index:Int) {}
    public func setFragmentTexture(_ t:MTLTexture?,index:Int) {}
    public func setViewport(_ v:MTLViewport) {}
    public func setScissorRect(_ v:MTLScissorRect) {}
    public func drawPrimitives(type:MTLPrimitiveType,vertexStart:Int,vertexCount:Int,instanceCount:Int=1) {}
    public func drawIndexedPrimitives(type:MTLPrimitiveType,indexCount:Int,indexType:MTLIndexType,indexBuffer:MTLBuffer,indexBufferOffset:Int,instanceCount:Int=1,baseVertex:Int=0,baseInstance:Int=0) {}
}
public final class MTLComputeCommandEncoder:MTLCommandEncoder {
    public func setComputePipelineState(_ s:MTLComputePipelineState) {}
    public func setTexture(_ t:MTLTexture?,index:Int) {}
    public func setBuffer(_ b:MTLBuffer?,offset:Int,index:Int) {}
    public func setBytes(_ p:UnsafeRawPointer,length:Int,index:Int) {}
    public func dispatchThreads(_ s:MTLSize,threadsPerThreadgroup:MTLSize) {}
    public func dispatchThreadgroups(_ s:MTLSize,threadsPerThreadgroup:MTLSize) {}
}
public final class MTLBlitCommandEncoder:MTLCommandEncoder {
    public func copy(from:MTLTexture,sourceSlice:Int,sourceLevel:Int,sourceOrigin:MTLOrigin,sourceSize:MTLSize,to:MTLTexture,destinationSlice:Int,destinationLevel:Int,destinationOrigin:MTLOrigin) {}
    public func copy(from:MTLTexture,sourceSlice:Int,sourceLevel:Int,sourceOrigin:MTLOrigin,sourceSize:MTLSize,to:MTLBuffer,destinationOffset:Int,destinationBytesPerRow:Int,destinationBytesPerImage:Int) {}
    public func copy(from:MTLBuffer,sourceOffset:Int,to:MTLBuffer,destinationOffset:Int,size:Int) {}
    public func generateMipmaps(for t:MTLTexture) {}
}
public final class MTLCommandBuffer {
    public var label:String?, status=MTLCommandBufferStatus.completed, error:Error?
    public var device:MTLDevice {MTLDevice.shared}
    public let gpuStartTime=0.0, gpuEndTime=0.0
    public func makeRenderCommandEncoder(descriptor:MTLRenderPassDescriptor)->MTLRenderCommandEncoder? {MTLRenderCommandEncoder()}
    public func makeComputeCommandEncoder()->MTLComputeCommandEncoder? {MTLComputeCommandEncoder()}
    public func makeBlitCommandEncoder()->MTLBlitCommandEncoder? {MTLBlitCommandEncoder()}
    public func commit() {}
    public func waitUntilCompleted() {}
    public func addCompletedHandler(_ f:@escaping (MTLCommandBuffer)->Void) {}
}
public final class MTLResidencySetDescriptor {public var label:String?, initialCapacity=0;public init() {}}
public final class MTLResidencySet {public var allocationCount=0, allocatedSize=0;public func addAllocation(_ r:MTLResource) {};public func commit() {};public func requestResidency() {}}
public final class MTLCommandQueue {
    public var device:MTLDevice {MTLDevice.shared}
    public func makeCommandBuffer()->MTLCommandBuffer? {MTLCommandBuffer()}
    public func addResidencySet(_ s:MTLResidencySet) {}
}
public final class MTLDevice {
    nonisolated(unsafe) static let shared=MTLDevice()
    public let hasUnifiedMemory=false, recommendedMaxWorkingSetSize=0, currentAllocatedSize=0
    public func supportsFamily(_ f:MTLGPUFamily)->Bool {false}
    public func makeCommandQueue()->MTLCommandQueue? {MTLCommandQueue()}
    public func makeLibrary(source:String,options:Int?) throws->MTLLibrary {MTLLibrary()}
    public func makeRenderPipelineState(descriptor:MTLRenderPipelineDescriptor) throws->MTLRenderPipelineState {MTLRenderPipelineState()}
    public func makeComputePipelineState(function:MTLFunction) throws->MTLComputePipelineState {MTLComputePipelineState()}
    public func makeDepthStencilState(descriptor:MTLDepthStencilDescriptor)->MTLDepthStencilState? {MTLDepthStencilState()}
    public func makeTexture(descriptor:MTLTextureDescriptor)->MTLTexture? {MTLTexture(descriptor)}
    public func makeBuffer(length:Int,options:MTLResourceOptions=[])->MTLBuffer? {MTLBuffer(length)}
    public func makeBuffer(bytes:UnsafeRawPointer,length:Int,options:MTLResourceOptions=[])->MTLBuffer? {
        let b=MTLBuffer(length);b.raw.copyMemory(from:bytes,byteCount:length);return b
    }
    public func makeResidencySet(descriptor:MTLResidencySetDescriptor) throws->MTLResidencySet {MTLResidencySet()}
}
public func MTLCreateSystemDefaultDevice()->MTLDevice? {MTLDevice.shared}

public final class MTKTextureLoader {
    public struct Option:Hashable {let n:Int;public static let SRGB=Option(n:0),generateMipmaps=Option(n:1),origin=Option(n:2),textureStorageMode=Option(n:3)}
    public enum Origin:String {case topLeft,bottomLeft}
    public init(device:MTLDevice) {}
    /// Pictures are published separately, so only their size is read here.
    public func newTexture(URL u:URL,options:[Option:Any]) throws->MTLTexture {
        let (w,h)=try Self.size(u)
        let t=MTLTexture(.texture2DDescriptor(pixelFormat:.rgba8Unorm,width:w,height:h,mipmapped:true))
        t.source=u
        return t
    }
    public func newTexture(cgImage i:CGImage,options:[Option:Any]) throws->MTLTexture {
        let t=MTLTexture(.texture2DDescriptor(pixelFormat:.rgba8Unorm,width:i.width,height:i.height,mipmapped:true))
        t.image=i
        return t
    }
    static func size(_ u:URL) throws->(Int,Int) {
        let d=[UInt8](try Data(contentsOf:u))
        if d[0]==0x89 {return (Int(d[18])<<8|Int(d[19]),Int(d[22])<<8|Int(d[23]))}
        guard d[0]==0xff,d[1]==0xd8 else {throw CocoaError(.fileReadUnknown)}
        var i=2
        while i+9<d.count {
            let k=d[i+1]
            if (0xc0...0xcf).contains(k) && ![0xc4,0xc8,0xcc].contains(k) {return (Int(d[i+7])<<8|Int(d[i+8]),Int(d[i+5])<<8|Int(d[i+6]))}
            i+=2+(Int(d[i+2])<<8|Int(d[i+3]))
        }
        throw CocoaError(.fileReadUnknown)
    }
}
