// The parts of Apple's simd module that the model code uses, for Linux.
import Foundation

public typealias simd_float2=SIMD2<Float>
public typealias simd_float3=SIMD3<Float>
public typealias simd_float4=SIMD4<Float>
public typealias simd_double2=SIMD2<Double>
public typealias simd_double3=SIMD3<Double>
public typealias simd_double4=SIMD4<Double>

// Written out for each type. Generic versions make the compiler try far more
// combinations on the long arithmetic expressions in the model code.
@inlinable public func dot(_ a:SIMD2<Double>,_ b:SIMD2<Double>)->Double {let c=a*b;return c.x+c.y}
@inlinable public func simd_dot(_ a:SIMD2<Double>,_ b:SIMD2<Double>)->Double {dot(a,b)}
@inlinable public func length_squared(_ a:SIMD2<Double>)->Double {dot(a,a)}
@inlinable public func length(_ a:SIMD2<Double>)->Double {dot(a,a).squareRoot()}
@inlinable public func distance(_ a:SIMD2<Double>,_ b:SIMD2<Double>)->Double {length(a-b)}
@inlinable public func distance_squared(_ a:SIMD2<Double>,_ b:SIMD2<Double>)->Double {length_squared(a-b)}
@inlinable public func normalize(_ a:SIMD2<Double>)->SIMD2<Double> {a/length(a)}
@inlinable public func simd_min(_ a:SIMD2<Double>,_ b:SIMD2<Double>)->SIMD2<Double> {pointwiseMin(a,b)}
@inlinable public func simd_max(_ a:SIMD2<Double>,_ b:SIMD2<Double>)->SIMD2<Double> {pointwiseMax(a,b)}
@inlinable public func min(_ a:SIMD2<Double>,_ b:SIMD2<Double>)->SIMD2<Double> {pointwiseMin(a,b)}
@inlinable public func max(_ a:SIMD2<Double>,_ b:SIMD2<Double>)->SIMD2<Double> {pointwiseMax(a,b)}
@inlinable public func simd_clamp(_ a:SIMD2<Double>,_ lo:SIMD2<Double>,_ hi:SIMD2<Double>)->SIMD2<Double> {pointwiseMin(pointwiseMax(a,lo),hi)}
@inlinable public func abs(_ a:SIMD2<Double>)->SIMD2<Double> {pointwiseMax(a,-a)}
@inlinable public func simd_abs(_ a:SIMD2<Double>)->SIMD2<Double> {pointwiseMax(a,-a)}
@inlinable public func floor(_ a:SIMD2<Double>)->SIMD2<Double> {a.rounded(.down)}
@inlinable public func ceil(_ a:SIMD2<Double>)->SIMD2<Double> {a.rounded(.up)}
@inlinable public func mix(_ a:SIMD2<Double>,_ b:SIMD2<Double>,t:Double)->SIMD2<Double> {a+(b-a)*t}
@inlinable public func dot(_ a:SIMD3<Double>,_ b:SIMD3<Double>)->Double {let c=a*b;return c.x+c.y+c.z}
@inlinable public func simd_dot(_ a:SIMD3<Double>,_ b:SIMD3<Double>)->Double {dot(a,b)}
@inlinable public func length_squared(_ a:SIMD3<Double>)->Double {dot(a,a)}
@inlinable public func length(_ a:SIMD3<Double>)->Double {dot(a,a).squareRoot()}
@inlinable public func distance(_ a:SIMD3<Double>,_ b:SIMD3<Double>)->Double {length(a-b)}
@inlinable public func distance_squared(_ a:SIMD3<Double>,_ b:SIMD3<Double>)->Double {length_squared(a-b)}
@inlinable public func normalize(_ a:SIMD3<Double>)->SIMD3<Double> {a/length(a)}
@inlinable public func simd_min(_ a:SIMD3<Double>,_ b:SIMD3<Double>)->SIMD3<Double> {pointwiseMin(a,b)}
@inlinable public func simd_max(_ a:SIMD3<Double>,_ b:SIMD3<Double>)->SIMD3<Double> {pointwiseMax(a,b)}
@inlinable public func min(_ a:SIMD3<Double>,_ b:SIMD3<Double>)->SIMD3<Double> {pointwiseMin(a,b)}
@inlinable public func max(_ a:SIMD3<Double>,_ b:SIMD3<Double>)->SIMD3<Double> {pointwiseMax(a,b)}
@inlinable public func simd_clamp(_ a:SIMD3<Double>,_ lo:SIMD3<Double>,_ hi:SIMD3<Double>)->SIMD3<Double> {pointwiseMin(pointwiseMax(a,lo),hi)}
@inlinable public func abs(_ a:SIMD3<Double>)->SIMD3<Double> {pointwiseMax(a,-a)}
@inlinable public func simd_abs(_ a:SIMD3<Double>)->SIMD3<Double> {pointwiseMax(a,-a)}
@inlinable public func floor(_ a:SIMD3<Double>)->SIMD3<Double> {a.rounded(.down)}
@inlinable public func ceil(_ a:SIMD3<Double>)->SIMD3<Double> {a.rounded(.up)}
@inlinable public func mix(_ a:SIMD3<Double>,_ b:SIMD3<Double>,t:Double)->SIMD3<Double> {a+(b-a)*t}
@inlinable public func dot(_ a:SIMD4<Double>,_ b:SIMD4<Double>)->Double {let c=a*b;return c.x+c.y+c.z+c.w}
@inlinable public func simd_dot(_ a:SIMD4<Double>,_ b:SIMD4<Double>)->Double {dot(a,b)}
@inlinable public func length_squared(_ a:SIMD4<Double>)->Double {dot(a,a)}
@inlinable public func length(_ a:SIMD4<Double>)->Double {dot(a,a).squareRoot()}
@inlinable public func distance(_ a:SIMD4<Double>,_ b:SIMD4<Double>)->Double {length(a-b)}
@inlinable public func distance_squared(_ a:SIMD4<Double>,_ b:SIMD4<Double>)->Double {length_squared(a-b)}
@inlinable public func normalize(_ a:SIMD4<Double>)->SIMD4<Double> {a/length(a)}
@inlinable public func simd_min(_ a:SIMD4<Double>,_ b:SIMD4<Double>)->SIMD4<Double> {pointwiseMin(a,b)}
@inlinable public func simd_max(_ a:SIMD4<Double>,_ b:SIMD4<Double>)->SIMD4<Double> {pointwiseMax(a,b)}
@inlinable public func min(_ a:SIMD4<Double>,_ b:SIMD4<Double>)->SIMD4<Double> {pointwiseMin(a,b)}
@inlinable public func max(_ a:SIMD4<Double>,_ b:SIMD4<Double>)->SIMD4<Double> {pointwiseMax(a,b)}
@inlinable public func simd_clamp(_ a:SIMD4<Double>,_ lo:SIMD4<Double>,_ hi:SIMD4<Double>)->SIMD4<Double> {pointwiseMin(pointwiseMax(a,lo),hi)}
@inlinable public func abs(_ a:SIMD4<Double>)->SIMD4<Double> {pointwiseMax(a,-a)}
@inlinable public func simd_abs(_ a:SIMD4<Double>)->SIMD4<Double> {pointwiseMax(a,-a)}
@inlinable public func floor(_ a:SIMD4<Double>)->SIMD4<Double> {a.rounded(.down)}
@inlinable public func ceil(_ a:SIMD4<Double>)->SIMD4<Double> {a.rounded(.up)}
@inlinable public func mix(_ a:SIMD4<Double>,_ b:SIMD4<Double>,t:Double)->SIMD4<Double> {a+(b-a)*t}
@inlinable public func cross(_ a:SIMD3<Double>,_ b:SIMD3<Double>)->SIMD3<Double> {
    let x=a.y*b.z-a.z*b.y, y=a.z*b.x-a.x*b.z, z=a.x*b.y-a.y*b.x
    return SIMD3<Double>(x,y,z)
}
@inlinable public func simd_clamp(_ a:Double,_ lo:Double,_ hi:Double)->Double {Swift.min(Swift.max(a,lo),hi)}
@inlinable public func sign(_ a:Double)->Double {a>0 ? 1:(a<0 ? -1:0)}
@inlinable public func dot(_ a:SIMD2<Float>,_ b:SIMD2<Float>)->Float {let c=a*b;return c.x+c.y}
@inlinable public func simd_dot(_ a:SIMD2<Float>,_ b:SIMD2<Float>)->Float {dot(a,b)}
@inlinable public func length_squared(_ a:SIMD2<Float>)->Float {dot(a,a)}
@inlinable public func length(_ a:SIMD2<Float>)->Float {dot(a,a).squareRoot()}
@inlinable public func distance(_ a:SIMD2<Float>,_ b:SIMD2<Float>)->Float {length(a-b)}
@inlinable public func distance_squared(_ a:SIMD2<Float>,_ b:SIMD2<Float>)->Float {length_squared(a-b)}
@inlinable public func normalize(_ a:SIMD2<Float>)->SIMD2<Float> {a/length(a)}
@inlinable public func simd_min(_ a:SIMD2<Float>,_ b:SIMD2<Float>)->SIMD2<Float> {pointwiseMin(a,b)}
@inlinable public func simd_max(_ a:SIMD2<Float>,_ b:SIMD2<Float>)->SIMD2<Float> {pointwiseMax(a,b)}
@inlinable public func min(_ a:SIMD2<Float>,_ b:SIMD2<Float>)->SIMD2<Float> {pointwiseMin(a,b)}
@inlinable public func max(_ a:SIMD2<Float>,_ b:SIMD2<Float>)->SIMD2<Float> {pointwiseMax(a,b)}
@inlinable public func simd_clamp(_ a:SIMD2<Float>,_ lo:SIMD2<Float>,_ hi:SIMD2<Float>)->SIMD2<Float> {pointwiseMin(pointwiseMax(a,lo),hi)}
@inlinable public func abs(_ a:SIMD2<Float>)->SIMD2<Float> {pointwiseMax(a,-a)}
@inlinable public func simd_abs(_ a:SIMD2<Float>)->SIMD2<Float> {pointwiseMax(a,-a)}
@inlinable public func floor(_ a:SIMD2<Float>)->SIMD2<Float> {a.rounded(.down)}
@inlinable public func ceil(_ a:SIMD2<Float>)->SIMD2<Float> {a.rounded(.up)}
@inlinable public func mix(_ a:SIMD2<Float>,_ b:SIMD2<Float>,t:Float)->SIMD2<Float> {a+(b-a)*t}
@inlinable public func dot(_ a:SIMD3<Float>,_ b:SIMD3<Float>)->Float {let c=a*b;return c.x+c.y+c.z}
@inlinable public func simd_dot(_ a:SIMD3<Float>,_ b:SIMD3<Float>)->Float {dot(a,b)}
@inlinable public func length_squared(_ a:SIMD3<Float>)->Float {dot(a,a)}
@inlinable public func length(_ a:SIMD3<Float>)->Float {dot(a,a).squareRoot()}
@inlinable public func distance(_ a:SIMD3<Float>,_ b:SIMD3<Float>)->Float {length(a-b)}
@inlinable public func distance_squared(_ a:SIMD3<Float>,_ b:SIMD3<Float>)->Float {length_squared(a-b)}
@inlinable public func normalize(_ a:SIMD3<Float>)->SIMD3<Float> {a/length(a)}
@inlinable public func simd_min(_ a:SIMD3<Float>,_ b:SIMD3<Float>)->SIMD3<Float> {pointwiseMin(a,b)}
@inlinable public func simd_max(_ a:SIMD3<Float>,_ b:SIMD3<Float>)->SIMD3<Float> {pointwiseMax(a,b)}
@inlinable public func min(_ a:SIMD3<Float>,_ b:SIMD3<Float>)->SIMD3<Float> {pointwiseMin(a,b)}
@inlinable public func max(_ a:SIMD3<Float>,_ b:SIMD3<Float>)->SIMD3<Float> {pointwiseMax(a,b)}
@inlinable public func simd_clamp(_ a:SIMD3<Float>,_ lo:SIMD3<Float>,_ hi:SIMD3<Float>)->SIMD3<Float> {pointwiseMin(pointwiseMax(a,lo),hi)}
@inlinable public func abs(_ a:SIMD3<Float>)->SIMD3<Float> {pointwiseMax(a,-a)}
@inlinable public func simd_abs(_ a:SIMD3<Float>)->SIMD3<Float> {pointwiseMax(a,-a)}
@inlinable public func floor(_ a:SIMD3<Float>)->SIMD3<Float> {a.rounded(.down)}
@inlinable public func ceil(_ a:SIMD3<Float>)->SIMD3<Float> {a.rounded(.up)}
@inlinable public func mix(_ a:SIMD3<Float>,_ b:SIMD3<Float>,t:Float)->SIMD3<Float> {a+(b-a)*t}
@inlinable public func dot(_ a:SIMD4<Float>,_ b:SIMD4<Float>)->Float {let c=a*b;return c.x+c.y+c.z+c.w}
@inlinable public func simd_dot(_ a:SIMD4<Float>,_ b:SIMD4<Float>)->Float {dot(a,b)}
@inlinable public func length_squared(_ a:SIMD4<Float>)->Float {dot(a,a)}
@inlinable public func length(_ a:SIMD4<Float>)->Float {dot(a,a).squareRoot()}
@inlinable public func distance(_ a:SIMD4<Float>,_ b:SIMD4<Float>)->Float {length(a-b)}
@inlinable public func distance_squared(_ a:SIMD4<Float>,_ b:SIMD4<Float>)->Float {length_squared(a-b)}
@inlinable public func normalize(_ a:SIMD4<Float>)->SIMD4<Float> {a/length(a)}
@inlinable public func simd_min(_ a:SIMD4<Float>,_ b:SIMD4<Float>)->SIMD4<Float> {pointwiseMin(a,b)}
@inlinable public func simd_max(_ a:SIMD4<Float>,_ b:SIMD4<Float>)->SIMD4<Float> {pointwiseMax(a,b)}
@inlinable public func min(_ a:SIMD4<Float>,_ b:SIMD4<Float>)->SIMD4<Float> {pointwiseMin(a,b)}
@inlinable public func max(_ a:SIMD4<Float>,_ b:SIMD4<Float>)->SIMD4<Float> {pointwiseMax(a,b)}
@inlinable public func simd_clamp(_ a:SIMD4<Float>,_ lo:SIMD4<Float>,_ hi:SIMD4<Float>)->SIMD4<Float> {pointwiseMin(pointwiseMax(a,lo),hi)}
@inlinable public func abs(_ a:SIMD4<Float>)->SIMD4<Float> {pointwiseMax(a,-a)}
@inlinable public func simd_abs(_ a:SIMD4<Float>)->SIMD4<Float> {pointwiseMax(a,-a)}
@inlinable public func floor(_ a:SIMD4<Float>)->SIMD4<Float> {a.rounded(.down)}
@inlinable public func ceil(_ a:SIMD4<Float>)->SIMD4<Float> {a.rounded(.up)}
@inlinable public func mix(_ a:SIMD4<Float>,_ b:SIMD4<Float>,t:Float)->SIMD4<Float> {a+(b-a)*t}
@inlinable public func cross(_ a:SIMD3<Float>,_ b:SIMD3<Float>)->SIMD3<Float> {
    let x=a.y*b.z-a.z*b.y, y=a.z*b.x-a.x*b.z, z=a.x*b.y-a.y*b.x
    return SIMD3<Float>(x,y,z)
}
@inlinable public func simd_clamp(_ a:Float,_ lo:Float,_ hi:Float)->Float {Swift.min(Swift.max(a,lo),hi)}
@inlinable public func sign(_ a:Float)->Float {a>0 ? 1:(a<0 ? -1:0)}
@inlinable public func simd_min(_ a:SIMD2<Int>,_ b:SIMD2<Int>)->SIMD2<Int> {pointwiseMin(a,b)}
@inlinable public func simd_max(_ a:SIMD2<Int>,_ b:SIMD2<Int>)->SIMD2<Int> {pointwiseMax(a,b)}
@inlinable public func simd_min(_ a:SIMD3<Int>,_ b:SIMD3<Int>)->SIMD3<Int> {pointwiseMin(a,b)}
@inlinable public func simd_max(_ a:SIMD3<Int>,_ b:SIMD3<Int>)->SIMD3<Int> {pointwiseMax(a,b)}
public struct simd_float4x4:Equatable {
    public var columns:(SIMD4<Float>,SIMD4<Float>,SIMD4<Float>,SIMD4<Float>)
    public init(_ a:SIMD4<Float>,_ b:SIMD4<Float>,_ c:SIMD4<Float>,_ d:SIMD4<Float>) {columns=(a,b,c,d)}
    public init(columns c:(SIMD4<Float>,SIMD4<Float>,SIMD4<Float>,SIMD4<Float>)) {columns=c}
    public init() {self.init(.zero,.zero,.zero,.zero)}
    public init(_ m:simd_float4x4) {self=m}
    public init(diagonal d:SIMD4<Float>) {self.init([d.x,0,0,0],[0,d.y,0,0],[0,0,d.z,0],[0,0,0,d.w])}
    public init(_ q:simd_quatf) {
        func c(_ v:SIMD3<Float>)->SIMD4<Float> {SIMD4(q.act(v),0)}
        self.init(c([1,0,0]),c([0,1,0]),c([0,0,1]),[0,0,0,1])
    }
    public static let identity=simd_float4x4(diagonal:[1,1,1,1])
    public static func ==(a:Self,b:Self)->Bool {a.columns.0==b.columns.0 && a.columns.1==b.columns.1 && a.columns.2==b.columns.2 && a.columns.3==b.columns.3}
    public static func *(m:Self,v:SIMD4<Float>)->SIMD4<Float> {
        let a=m.columns.0*v.x, b=m.columns.1*v.y, c=m.columns.2*v.z, d=m.columns.3*v.w
        return a+b+c+d
    }
    public static func *(a:Self,b:Self)->Self {Self(a*b.columns.0,a*b.columns.1,a*b.columns.2,a*b.columns.3)}
    public var inverse:Self {
        // Gauss-Jordan. Only small numbers of transforms pass through here.
        var a=[columns.0,columns.1,columns.2,columns.3].map{SIMD4<Double>($0)}
        var b:[SIMD4<Double>]=[[1,0,0,0],[0,1,0,0],[0,0,1,0],[0,0,0,1]]
        for i in 0..<4 {
            let k=(i..<4).max{Swift.abs(a[$0][i])<Swift.abs(a[$1][i])}!
            a.swapAt(i,k);b.swapAt(i,k)
            let s=a[i][i];a[i]/=s;b[i]/=s
            for j in 0..<4 where j != i {let f=a[j][i];a[j]-=a[i]*f;b[j]-=b[i]*f}
        }
        let r=b.map{SIMD4<Float>($0)}
        return Self(r[0],r[1],r[2],r[3])
    }
}
public typealias float4x4=simd_float4x4
public struct simd_double3x3 {
    public var columns:(SIMD3<Double>,SIMD3<Double>,SIMD3<Double>)
    public init(_ a:SIMD3<Double>,_ b:SIMD3<Double>,_ c:SIMD3<Double>) {columns=(a,b,c)}
    public init(columns c:(SIMD3<Double>,SIMD3<Double>,SIMD3<Double>)) {columns=c}
    public static func *(m:Self,v:SIMD3<Double>)->SIMD3<Double> {
        let a=m.columns.0*v.x, b=m.columns.1*v.y, c=m.columns.2*v.z
        return a+b+c
    }
}
public struct simd_quatf {
    public var vector:SIMD4<Float>
    public init(vector:SIMD4<Float>) {self.vector=vector}
    public init(ix:Float,iy:Float,iz:Float,r:Float) {vector=SIMD4(ix,iy,iz,r)}
    public init(angle:Float,axis:SIMD3<Float>) {
        let s=Float(sin(Double(angle)/2)), c=Float(cos(Double(angle)/2))
        vector=SIMD4(axis.x*s,axis.y*s,axis.z*s,c)
    }
    public init(from a:SIMD3<Float>,to b:SIMD3<Float>) {
        let d=dot(a,b)
        if d < -0.99999 {
            let axis:SIMD3<Float>=normalize(cross(a,a.x*a.x<0.5 ? SIMD3(1,0,0):SIMD3(0,1,0)))
            vector=SIMD4(axis.x,axis.y,axis.z,0)
        } else {
            let c=cross(a,b), q=SIMD4<Float>(c.x,c.y,c.z,1+d)
            vector=normalize(q)
        }
    }
    public var imag:SIMD3<Float> {SIMD3(vector.x,vector.y,vector.z)}
    public var real:Float {vector.w}
    public var normalized:Self {Self(vector:normalize(vector))}
    public var inverse:Self {Self(vector:SIMD4(-vector.x,-vector.y,-vector.z,vector.w))}
    public func act(_ v:SIMD3<Float>)->SIMD3<Float> {
        let u=imag, t=cross(u,v), t2=t+t
        return v+t2*vector.w+cross(u,t2)
    }
    public static func *(a:Self,b:Self)->Self {
        let u=a.imag, v=b.imag
        let i=v*a.real+u*b.real+cross(u,v)
        return Self(vector:SIMD4(i.x,i.y,i.z,a.real*b.real-dot(u,v)))
    }
}
public struct simd_quatd {
    public var vector:SIMD4<Double>
    public init(vector:SIMD4<Double>) {self.vector=vector}
    public init(ix:Double,iy:Double,iz:Double,r:Double) {vector=SIMD4(ix,iy,iz,r)}
    public init(angle:Double,axis:SIMD3<Double>) {
        let s=Double(sin(Double(angle)/2)), c=Double(cos(Double(angle)/2))
        vector=SIMD4(axis.x*s,axis.y*s,axis.z*s,c)
    }
    public init(from a:SIMD3<Double>,to b:SIMD3<Double>) {
        let d=dot(a,b)
        if d < -0.99999 {
            let axis:SIMD3<Double>=normalize(cross(a,a.x*a.x<0.5 ? SIMD3(1,0,0):SIMD3(0,1,0)))
            vector=SIMD4(axis.x,axis.y,axis.z,0)
        } else {
            let c=cross(a,b), q=SIMD4<Double>(c.x,c.y,c.z,1+d)
            vector=normalize(q)
        }
    }
    public var imag:SIMD3<Double> {SIMD3(vector.x,vector.y,vector.z)}
    public var real:Double {vector.w}
    public var normalized:Self {Self(vector:normalize(vector))}
    public var inverse:Self {Self(vector:SIMD4(-vector.x,-vector.y,-vector.z,vector.w))}
    public func act(_ v:SIMD3<Double>)->SIMD3<Double> {
        let u=imag, t=cross(u,v), t2=t+t
        return v+t2*vector.w+cross(u,t2)
    }
    public static func *(a:Self,b:Self)->Self {
        let u=a.imag, v=b.imag
        let i=v*a.real+u*b.real+cross(u,v)
        return Self(vector:SIMD4(i.x,i.y,i.z,a.real*b.real-dot(u,v)))
    }
}
public let matrix_identity_float4x4=simd_float4x4.identity
/// For places where a local value hides the function's name.
public func simdFloor(_ a:SIMD2<Double>)->SIMD2<Double> {a.rounded(.down)}
