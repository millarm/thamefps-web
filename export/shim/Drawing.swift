// Core Graphics and AppKit drawing on top of cairo, so the signs, maps and
// masks that the game paints at launch come out the same without a Mac.
import Foundation
import Ccairo

public typealias CFString=NSString
public typealias UniChar=UInt16
public typealias CGGlyph=UInt16
public func CGColorSpaceCreateDeviceGray()->CGColorSpace {CGColorSpace(gray:true)}
public func CGColorSpaceCreateDeviceRGB()->CGColorSpace {CGColorSpace(gray:false)}
public final class CGColorSpace {
    let gray:Bool
    init(gray:Bool) {self.gray=gray}
    public static let sRGB="sRGB", linearSRGB="linear"
    public init?(name:String) {gray=false}
}
public enum CGImageAlphaInfo:UInt32 {case none=0,premultipliedLast=1,premultipliedFirst=2,last=3,first=4,noneSkipLast=5,noneSkipFirst=6}
public enum CGLineCap {case butt,round,square}
public enum CGLineJoin {case miter,round,bevel}
public enum CGPathDrawingMode {case fill,stroke,fillStroke,eoFill}
public struct CGBitmapInfo {public var rawValue:UInt32;public static let byteOrder32Little=CGBitmapInfo(rawValue:8192);public init(rawValue:UInt32) {self.rawValue=rawValue}}
public enum CGPathFillRule {case winding,evenOdd}

/// Pixels in rows from the top. Gray images have one byte per pixel, the rest four in RGBA order.
public final class CGImage {
    public let width,height:Int
    public let gray:Bool
    public let pixels:[UInt8]
    public init(width:Int,height:Int,gray:Bool,pixels:[UInt8]) {self.width=width;self.height=height;self.gray=gray;self.pixels=pixels}
    /// Premultiplied BGRA for cairo.
    func surface()->OpaquePointer {
        let s=cairo_image_surface_create(CAIRO_FORMAT_ARGB32,Int32(width),Int32(height))!
        cairo_surface_flush(s)
        let d=cairo_image_surface_get_data(s)!, stride=Int(cairo_image_surface_get_stride(s))
        for y in 0..<height {for x in 0..<width {
            let o=y*stride+x*4, i=(y*width+x)*(gray ? 1:4)
            if gray {let g=pixels[i];d[o]=g;d[o+1]=g;d[o+2]=g;d[o+3]=255}
            else {
                let a=Int(pixels[i+3])
                for c in 0..<3 {d[o+2-c]=UInt8(Int(pixels[i+c])*a/255)}
                d[o+3]=UInt8(a)
            }
        }}
        cairo_surface_mark_dirty(s)
        return s
    }
}

public class CGPath {
    enum Step {case move(CGPoint),line(CGPoint),curve(CGPoint,CGPoint,CGPoint),close}
    var steps=[Step]()
    public init() {}
    public var boundingBoxOfPath:CGRect {
        var lo=CGPoint(x:Double.infinity,y:Double.infinity),hi=CGPoint(x:-Double.infinity,y:-Double.infinity)
        // Trace through cairo for exact curve extents.
        let s=cairo_recording_surface_create(CAIRO_CONTENT_ALPHA,nil), c=cairo_create(s)
        play(c!)
        var x0=0.0,y0=0.0,x1=0.0,y1=0.0
        cairo_path_extents(c,&x0,&y0,&x1,&y1)
        cairo_destroy(c);cairo_surface_destroy(s)
        lo=CGPoint(x:x0,y:y0);hi=CGPoint(x:x1,y:y1)
        return CGRect(x:lo.x,y:lo.y,width:hi.x-lo.x,height:hi.y-lo.y)
    }
    public var boundingBox:CGRect {boundingBoxOfPath}
    func play(_ c:OpaquePointer) {
        for s in steps {
            switch s {
            case .move(let p):cairo_move_to(c,Double(p.x),Double(p.y))
            case .line(let p):cairo_line_to(c,Double(p.x),Double(p.y))
            case .curve(let a,let b,let p):cairo_curve_to(c,Double(a.x),Double(a.y),Double(b.x),Double(b.y),Double(p.x),Double(p.y))
            case .close:cairo_close_path(c)
            }
        }
    }
}
public final class CGMutablePath:CGPath {
    public func move(to p:CGPoint) {steps.append(.move(p))}
    public func addLine(to p:CGPoint) {steps.append(.line(p))}
    public func addLines(between p:[CGPoint]) {
        guard let a=p.first else {return}
        move(to:a);for q in p.dropFirst() {addLine(to:q)}
    }
    public func closeSubpath() {steps.append(.close)}
}

public final class CGContext {
    let c:OpaquePointer, surface:OpaquePointer
    public let width,height:Int
    public let gray:Bool, flipped:Bool
    public let bitsPerPixel:Int, alphaInfo:CGImageAlphaInfo
    public var bytesPerRow:Int {width*(gray ? 1:4)}
    private struct Ink {var fill=SIMD4<Double>(0,0,0,1),stroke=SIMD4<Double>(0,0,0,1)}
    private var ink=Ink(), saved=[Ink]()
    private var store:UnsafeMutableRawPointer?
    public init?(data:UnsafeMutableRawPointer?,width:Int,height:Int,bitsPerComponent:Int,bytesPerRow:Int,space:CGColorSpace,bitmapInfo:UInt32) {
        self.width=width;self.height=height;gray=space.gray;flipped=true
        alphaInfo=CGImageAlphaInfo(rawValue:bitmapInfo & 31) ?? .none
        bitsPerPixel=gray ? 8:32
        // Gray is held in the alpha channel of an A8 surface.
        surface=cairo_image_surface_create(space.gray ? CAIRO_FORMAT_A8:CAIRO_FORMAT_ARGB32,Int32(width),Int32(height))
        c=cairo_create(surface)
        cairo_translate(c,0,Double(height));cairo_scale(c,1,-1)
        cairo_set_line_width(c,1);cairo_set_miter_limit(c,10)
    }
    deinit {cairo_destroy(c);cairo_surface_destroy(surface);store?.deallocate()}
    private func apply(_ v:SIMD4<Double>) {
        // Painting gray over gray: lerp towards the value by its alpha. An A8
        // surface cannot lower its value with OVER, so remove and then add.
        if gray {
            cairo_set_source_rgba(c,0,0,0,v.w)
        } else {cairo_set_source_rgba(c,v.x,v.y,v.z,v.w)}
    }
    private func paint(_ v:SIMD4<Double>,_ draw:(Bool)->Void) {
        if gray {
            cairo_set_operator(c,CAIRO_OPERATOR_DEST_OUT);cairo_set_source_rgba(c,0,0,0,v.w);draw(true)
            if v.x*v.w>0 {cairo_set_operator(c,CAIRO_OPERATOR_ADD);cairo_set_source_rgba(c,0,0,0,v.x*v.w);draw(true)}
            cairo_set_operator(c,CAIRO_OPERATOR_OVER)
            cairo_new_path(c)
        } else {apply(v);draw(false)}
    }
    public func setShouldAntialias(_ on:Bool) {cairo_set_antialias(c,on ? CAIRO_ANTIALIAS_DEFAULT:CAIRO_ANTIALIAS_NONE)}
    public func setFillColor(gray g:CGFloat,alpha:CGFloat) {ink.fill=SIMD4(Double(g),Double(g),Double(g),Double(alpha))}
    public func setStrokeColor(gray g:CGFloat,alpha:CGFloat) {ink.stroke=SIMD4(Double(g),Double(g),Double(g),Double(alpha))}
    public func setFillColor(red r:CGFloat,green g:CGFloat,blue b:CGFloat,alpha a:CGFloat) {ink.fill=SIMD4(Double(r),Double(g),Double(b),Double(a))}
    public func setStrokeColor(red r:CGFloat,green g:CGFloat,blue b:CGFloat,alpha a:CGFloat) {ink.stroke=SIMD4(Double(r),Double(g),Double(b),Double(a))}
    public func setFillColor(_ n:NSColor) {ink.fill=n.rgba}
    public func setStrokeColor(_ n:NSColor) {ink.stroke=n.rgba}
    public func setLineWidth(_ w:CGFloat) {cairo_set_line_width(c,Double(w))}
    public func setLineCap(_ v:CGLineCap) {cairo_set_line_cap(c,v == .round ? CAIRO_LINE_CAP_ROUND:v == .square ? CAIRO_LINE_CAP_SQUARE:CAIRO_LINE_CAP_BUTT)}
    public func setLineJoin(_ v:CGLineJoin) {cairo_set_line_join(c,v == .round ? CAIRO_LINE_JOIN_ROUND:v == .bevel ? CAIRO_LINE_JOIN_BEVEL:CAIRO_LINE_JOIN_MITER)}
    public func translateBy(x:CGFloat,y:CGFloat) {cairo_translate(c,Double(x),Double(y))}
    public func scaleBy(x:CGFloat,y:CGFloat) {cairo_scale(c,Double(x),Double(y))}
    public func rotate(by a:CGFloat) {cairo_rotate(c,Double(a))}
    public func saveGState() {cairo_save(c);saved.append(ink)}
    public func restoreGState() {cairo_restore(c);ink=saved.removeLast()}
    public func beginPath() {cairo_new_path(c)}
    public func closePath() {cairo_close_path(c)}
    public func move(to p:CGPoint) {cairo_move_to(c,Double(p.x),Double(p.y))}
    public func addLine(to p:CGPoint) {cairo_line_to(c,Double(p.x),Double(p.y))}
    public func addLines(between p:[CGPoint]) {
        guard let a=p.first else {return}
        move(to:a);for q in p.dropFirst() {addLine(to:q)}
    }
    public func addCurve(to p:CGPoint,control1 a:CGPoint,control2 b:CGPoint) {
        cairo_curve_to(c,Double(a.x),Double(a.y),Double(b.x),Double(b.y),Double(p.x),Double(p.y))
    }
    public func addQuadCurve(to p:CGPoint,control q:CGPoint) {
        var x=0.0,y=0.0
        cairo_get_current_point(c,&x,&y)
        let k=2.0/3
        cairo_curve_to(c,x+k*(Double(q.x)-x),y+k*(Double(q.y)-y),Double(p.x)+k*Double(q.x-p.x),Double(p.y)+k*Double(q.y-p.y),Double(p.x),Double(p.y))
    }
    public func addPath(_ p:CGPath) {p.play(c)}
    public func addRect(_ r:CGRect) {cairo_rectangle(c,Double(r.minX),Double(r.minY),Double(r.width),Double(r.height))}
    public func clip() {cairo_clip(c)}
    public func clip(to r:CGRect) {addRect(r);cairo_clip(c)}
    public func fillPath(using rule:CGPathFillRule = .winding) {
        cairo_set_fill_rule(c,rule == .evenOdd ? CAIRO_FILL_RULE_EVEN_ODD:CAIRO_FILL_RULE_WINDING)
        paint(ink.fill) {keep in if keep {cairo_fill_preserve(c)} else {cairo_fill(c)}}
    }
    public func strokePath() {paint(ink.stroke) {keep in if keep {cairo_stroke_preserve(c)} else {cairo_stroke(c)}}}
    public func drawPath(using mode:CGPathDrawingMode) {
        let path=cairo_copy_path(c)
        if mode != .stroke {fillPath()}
        if mode == .stroke || mode == .fillStroke {cairo_new_path(c);cairo_append_path(c,path);strokePath()}
        cairo_path_destroy(path)
    }
    public func fill(_ r:CGRect) {cairo_new_path(c);addRect(r);fillPath()}
    public func fillEllipse(in r:CGRect) {cairo_new_path(c);ellipse(r);fillPath()}
    func ellipse(_ r:CGRect) {
        cairo_save(c)
        cairo_translate(c,Double(r.midX),Double(r.midY));cairo_scale(c,Double(r.width)/2,Double(r.height)/2)
        cairo_new_sub_path(c);cairo_arc(c,0,0,1,0,2*Double.pi);cairo_close_path(c)
        cairo_restore(c)
    }
    public var boundingBoxOfClipPath:CGRect {
        var a=0.0,b=0.0,d=0.0,e=0.0
        cairo_clip_extents(c,&a,&b,&d,&e)
        return CGRect(x:a,y:b,width:d-a,height:e-b)
    }
    public func draw(_ image:CGImage,in r:CGRect) {
        let s=image.surface()
        cairo_save(c)
        cairo_translate(c,Double(r.minX),Double(r.maxY))
        cairo_scale(c,Double(r.width)/Double(image.width),-Double(r.height)/Double(image.height))
        cairo_set_source_surface(c,s,0,0);cairo_paint(c);cairo_restore(c)
        cairo_surface_destroy(s)
    }
    private func rows()->[UInt8] {
        cairo_surface_flush(surface)
        let d=cairo_image_surface_get_data(surface)!, stride=Int(cairo_image_surface_get_stride(surface))
        var out=[UInt8](repeating:0,count:width*height*(gray ? 1:4))
        out.withUnsafeMutableBufferPointer {o in
            for y in 0..<height {
                let row=d+y*stride
                if gray {for x in 0..<width {o[y*width+x]=row[x]}}
                else {
                    for x in 0..<width {
                        let i=(y*width+x)*4, a=Int(row[x*4+3])
                        if a==0 {continue}
                        for k in 0..<3 {o[i+k]=UInt8(Swift.min(255,(Int(row[x*4+2-k])*255+a/2)/a))}
                        o[i+3]=UInt8(a)
                    }
                }
            }
        }
        return out
    }
    /// A snapshot. The model only reads it once painting has finished.
    public var data:UnsafeMutableRawPointer? {
        let bytes=rows()
        if store==nil {store=UnsafeMutableRawPointer.allocate(byteCount:bytes.count,alignment:16)}
        bytes.withUnsafeBytes {store!.copyMemory(from:$0.baseAddress!,byteCount:$0.count)}
        return store
    }
    public func makeImage()->CGImage? {CGImage(width:width,height:height,gray:gray,pixels:rows())}
}

// MARK: Fonts

public final class NSFont {
    public struct Weight:Sendable {let bold:Bool;public static let regular=Weight(bold:false),medium=Weight(bold:false),semibold=Weight(bold:true),bold=Weight(bold:true),heavy=Weight(bold:true),light=Weight(bold:false),black=Weight(bold:true)}
    let family:String, size:Double, bold,italic:Bool
    init(_ family:String,_ size:Double,_ bold:Bool,_ italic:Bool) {self.family=family;self.size=size;self.bold=bold;self.italic=italic}
    public static func systemFont(ofSize s:CGFloat,weight:Weight = .regular)->NSFont {NSFont("Inter",Double(s),weight.bold,false)}
    public static func boldSystemFont(ofSize s:CGFloat)->NSFont {NSFont("Inter",Double(s),true,false)}
    public static func monospacedSystemFont(ofSize s:CGFloat,weight:Weight)->NSFont {NSFont("DejaVu Sans Mono",Double(s),weight.bold,false)}
    public init?(name:String,size:CGFloat) {
        // Free faces that stand in for the Mac fonts. They are only used to
        // draw pictures and outlines, which is what gets published.
        let table=["Georgia":"Liberation Serif","Times":"Liberation Serif","SnellRoundhand":"Liberation Serif","ChalkboardSE":"Comic Neue","AvenirNext":"Inter","HelveticaNeue":"Liberation Sans"]
        family=table[String(name.split(separator:"-")[0])] ?? "Inter"
        self.size=Double(size)
        bold=name.contains("Bold") || name.contains("Heavy")
        italic=name.contains("Italic") || name.contains("Roundhand")
    }
    func select(_ c:OpaquePointer) {
        cairo_select_font_face(c,family,italic ? CAIRO_FONT_SLANT_ITALIC:CAIRO_FONT_SLANT_NORMAL,bold ? CAIRO_FONT_WEIGHT_BOLD:CAIRO_FONT_WEIGHT_NORMAL)
        cairo_set_font_size(c,size)
        let o=cairo_font_options_create()
        cairo_font_options_set_hint_metrics(o,CAIRO_HINT_METRICS_OFF);cairo_font_options_set_hint_style(o,CAIRO_HINT_STYLE_NONE)
        cairo_set_font_options(c,o);cairo_font_options_destroy(o)
    }
    /// Flattened outlines with y up, and the advance.
    public func outline(_ text:String,tolerance:Double=0.1)->(loops:[[SIMD2<Double>]],advance:Double) {
        let s=cairo_recording_surface_create(CAIRO_CONTENT_ALPHA,nil), c=cairo_create(s)!
        select(c);cairo_set_tolerance(c,tolerance)
        var e=cairo_text_extents_t();cairo_text_extents(c,text,&e)
        cairo_move_to(c,0,0);cairo_text_path(c,text)
        let path=cairo_copy_path_flat(c)!
        var loops=[[SIMD2<Double>]](), now=[SIMD2<Double>](), i=0
        while i<Int(path.pointee.num_data) {
            let h=path.pointee.data[i].header
            if h.type==CAIRO_PATH_MOVE_TO || h.type==CAIRO_PATH_LINE_TO {
                let p=path.pointee.data[i+1].point, q=SIMD2(p.x,-p.y)
                if h.type==CAIRO_PATH_MOVE_TO {if now.count>2 {loops.append(now)};now=[q]}
                else if now.last != q {now.append(q)}
            }
            i+=Int(h.length)
        }
        if now.count>2 {loops.append(now)}
        cairo_path_destroy(path);cairo_destroy(c);cairo_surface_destroy(s)
        return (loops.map{$0.first==$0.last ? Array($0.dropLast()):$0}.filter{$0.count>2},e.x_advance)
    }
}
public typealias CTFont=NSFont
public func CTFontCreateWithName(_ name:NSString,_ size:CGFloat,_ m:Int?)->CTFont {NSFont(name:name.description,size:size)!}
public func CTFontGetGlyphsForCharacters(_ f:CTFont,_ c:UnsafePointer<UniChar>,_ g:UnsafeMutablePointer<CGGlyph>,_ n:Int)->Bool {
    for i in 0..<n {g[i]=c[i]}
    return true
}
public func CTFontCreatePathForGlyph(_ f:CTFont,_ g:CGGlyph,_ m:Int?)->CGPath? {
    let p=CGMutablePath()
    for loop in f.outline(String(UnicodeScalar(g)!),tolerance:0.2).loops {
        p.addLines(between:loop.map{CGPoint(x:$0.x,y:$0.y)});p.closeSubpath()
    }
    return p
}

// MARK: AppKit

public final class NSColor {
    public let rgba:SIMD4<Double>
    public init(srgbRed r:CGFloat,green g:CGFloat,blue b:CGFloat,alpha a:CGFloat) {rgba=SIMD4(Double(r),Double(g),Double(b),Double(a))}
    public convenience init(white w:CGFloat,alpha a:CGFloat) {self.init(srgbRed:w,green:w,blue:w,alpha:a)}
    public static let black=NSColor(white:0,alpha:1),white=NSColor(white:1,alpha:1),clear=NSColor(white:0,alpha:0)
    public func withAlphaComponent(_ a:CGFloat)->NSColor {NSColor(srgbRed:CGFloat(rgba.x),green:CGFloat(rgba.y),blue:CGFloat(rgba.z),alpha:a)}
    public func setFill() {NSGraphicsContext.current?.cgContext.setFillColor(self)}
    public func setStroke() {NSGraphicsContext.current?.cgContext.setStrokeColor(self)}
    public func set() {setFill();setStroke()}
    public func usingColorSpace(_ s:NSColorSpace)->NSColor? {self}
    public var redComponent:CGFloat {CGFloat(rgba.x)}
    public var greenComponent:CGFloat {CGFloat(rgba.y)}
    public var brightnessComponent:CGFloat {CGFloat(max(rgba.x,rgba.y,rgba.z))}
    public var blueComponent:CGFloat {CGFloat(rgba.z)}
    public var alphaComponent:CGFloat {CGFloat(rgba.w)}
    public var cgColor:NSColor {self}
}
public final class NSColorSpace {public static let sRGB=NSColorSpace(),deviceRGB=NSColorSpace()}
public struct NSColorSpaceName {public static let deviceRGB=NSColorSpaceName()}
public final class NSBitmapImageRep {
    public let context:CGContext
    public init?(bitmapDataPlanes:UnsafeMutablePointer<UnsafeMutablePointer<UInt8>?>?,pixelsWide w:Int,pixelsHigh h:Int,bitsPerSample:Int,samplesPerPixel:Int,
                 hasAlpha:Bool,isPlanar:Bool,colorSpaceName:NSColorSpaceName,bytesPerRow:Int,bitsPerPixel:Int) {
        context=CGContext(data:nil,width:w,height:h,bitsPerComponent:8,bytesPerRow:0,space:CGColorSpaceCreateDeviceRGB(),bitmapInfo:1)!
    }
    public init(cgImage:CGImage) {
        context=CGContext(data:nil,width:cgImage.width,height:cgImage.height,bitsPerComponent:8,bytesPerRow:0,space:CGColorSpaceCreateDeviceRGB(),bitmapInfo:1)!
    }
    public var cgImage:CGImage? {context.makeImage()}
    public enum FileType {case png,jpeg}
    public enum PropertyKey {case compressionFactor}
    public func representation(using:FileType,properties:[PropertyKey:Any])->Data? {nil}
    public init?(data:Data) {return nil}
}
public final class NSGraphicsContext {
    public let cgContext:CGContext
    nonisolated(unsafe) public static var current:NSGraphicsContext?
    nonisolated(unsafe) private static var stack=[NSGraphicsContext?]()
    public init?(bitmapImageRep r:NSBitmapImageRep) {cgContext=r.context}
    public init(cgContext:CGContext,flipped:Bool) {self.cgContext=cgContext}
    public static func saveGraphicsState() {stack.append(current);current?.cgContext.saveGState()}
    public static func restoreGraphicsState() {
        let before=stack.removeLast()
        before?.cgContext.restoreGState()
        current=before
    }
}
extension CGRect {
    public func fill() {NSGraphicsContext.current?.cgContext.fill(self)}
    public func clip() {NSGraphicsContext.current?.cgContext.clip(to:self)}
}
public final class NSBezierPath {
    public enum LineJoinStyle {case miter,round,bevel}
    public enum LineCapStyle {case butt,round,square}
    public var lineWidth:CGFloat=1, lineJoinStyle=LineJoinStyle.miter, lineCapStyle=LineCapStyle.butt
    private let path=CGMutablePath()
    private var ovals=[CGRect]()
    public init() {}
    public convenience init(rect r:CGRect) {
        self.init()
        path.addLines(between:[CGPoint(x:r.minX,y:r.minY),CGPoint(x:r.maxX,y:r.minY),CGPoint(x:r.maxX,y:r.maxY),CGPoint(x:r.minX,y:r.maxY)]);path.closeSubpath()
    }
    public convenience init(ovalIn r:CGRect) {self.init();ovals=[r]}
    public convenience init(roundedRect r:CGRect,xRadius:CGFloat,yRadius:CGFloat) {self.init(rect:r)}
    public func move(to p:CGPoint) {path.move(to:p)}
    public func line(to p:CGPoint) {path.addLine(to:p)}
    public func curve(to p:CGPoint,controlPoint1 a:CGPoint,controlPoint2 b:CGPoint) {path.steps.append(.curve(a,b,p))}
    public func close() {path.closeSubpath()}
    private func load()->CGContext? {
        guard let c=NSGraphicsContext.current?.cgContext else {return nil}
        c.beginPath();c.addPath(path);for r in ovals {c.ellipse(r)}
        c.setLineWidth(lineWidth)
        c.setLineJoin(lineJoinStyle == .round ? .round:lineJoinStyle == .bevel ? .bevel:.miter)
        c.setLineCap(lineCapStyle == .round ? .round:lineCapStyle == .square ? .square:.butt)
        return c
    }
    public func fill() {load()?.fillPath()}
    public func stroke() {load()?.strokePath()}
    public func addClip() {load()?.clip()}
}
extension NSAttributedString.Key {
    public static let font=NSAttributedString.Key(rawValue:"font"), foregroundColor=NSAttributedString.Key(rawValue:"ink")
}
extension NSString {
    public func size(withAttributes a:[NSAttributedString.Key:Any])->CGSize {
        let f=a[.font] as! NSFont
        return CGSize(width:f.outline(description).advance,height:f.size*1.2)
    }
    public func draw(at p:CGPoint,withAttributes a:[NSAttributedString.Key:Any]) {
        guard let c=NSGraphicsContext.current?.cgContext else {return}
        let f=a[.font] as! NSFont, ink=(a[.foregroundColor] as? NSColor) ?? .black
        c.saveGState();c.setFillColor(ink);c.beginPath()
        // AppKit places the bottom of the line box. The descent is about a quarter of the size.
        for loop in f.outline(description).loops {
            c.addLines(between:loop.map{CGPoint(x:Double(p.x)+$0.x,y:Double(p.y)+f.size*0.24+$0.y)});c.closePath()
        }
        c.fillPath();c.restoreGState()
    }
}
public final class NSImage {
    public let url:URL?
    public var tiffRepresentation:Data? {nil}
    public init?(contentsOf u:URL) {url=u}
}

// MARK: Core Image, only as far as the contact map needs it

public let kCIInputBackgroundImageKey="inputBackgroundImage"
public final class CIImage {
    let w,h:Int, v:[Float]
    init(_ w:Int,_ h:Int,_ v:[Float]) {self.w=w;self.h=h;self.v=v}
    public init(cgImage i:CGImage) {
        w=i.width;h=i.height
        v=i.gray ? i.pixels.map{Float($0)/255}:stride(from:0,to:i.pixels.count,by:4).map{Float(i.pixels[$0])/255}
    }
    public var extent:CGRect {CGRect(x:0,y:0,width:w,height:h)}
    public func clampedToExtent()->CIImage {self}
    public func cropped(to r:CGRect)->CIImage {self}
    public func applyingGaussianBlur(sigma:Double)->CIImage {
        let r=Int(ceil(sigma*3)), k=(-r...r).map{exp(-Double($0*$0)/(2*sigma*sigma))}, s=k.reduce(0,+), g=k.map{Float($0/s)}
        var a=v, b=v
        for y in 0..<h {for x in 0..<w {
            var t:Float=0
            for i in -r...r {t+=g[i+r]*a[y*w+Swift.min(w-1,Swift.max(0,x+i))]}
            b[y*w+x]=t
        }}
        for y in 0..<h {for x in 0..<w {
            var t:Float=0
            for i in -r...r {t+=g[i+r]*b[Swift.min(h-1,Swift.max(0,y+i))*w+x]}
            a[y*w+x]=t
        }}
        return CIImage(w,h,a)
    }
    public func applyingFilter(_ name:String,parameters:[String:Any])->CIImage {
        precondition(name=="CIMultiplyCompositing")
        let o=parameters[kCIInputBackgroundImageKey] as! CIImage
        return CIImage(w,h,zip(v,o.v).map(*))
    }
}
public final class CIContext {
    public init() {}
    public func createCGImage(_ i:CIImage,from:CGRect)->CGImage? {
        CGImage(width:i.w,height:i.h,gray:true,pixels:i.v.map{UInt8(Swift.max(0,Swift.min(255,$0*255+0.5)))})
    }
}

extension NSData {
    public enum CompressionAlgorithm {case lzfse}
    /// The packed walking grid is rebuilt instead of read.
    public func decompressed(using:CompressionAlgorithm) throws->NSData {throw CocoaError(.fileReadUnknown)}
    public func compressed(using:CompressionAlgorithm) throws->NSData {self}
}
