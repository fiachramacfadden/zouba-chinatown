"""Solve a photograph's camera (focal length, rotation, position; principal point at the centre) from points on
the two visible rim flanges and the number plate.   python3 solve.py <spec.json> <cam.json>
spec: size, rims [[centre xyz, radius, [[u,v]...]]...], plate {w,h,sx,img corners TL TR BR BL}, platePrior, eyes, f0."""
import numpy as np, json, sys
def rod(r):
    th=np.linalg.norm(r)
    if th<1e-12: return np.eye(3)
    k=r/th; K=np.array([[0,-k[2],k[1]],[k[2],0,-k[0]],[-k[1],k[0],0]])
    return np.eye(3)+np.sin(th)*K+(1-np.cos(th))*K@K
def lookat(eye,tgt):
    # OpenCV axes: x right, y down, z forward. world y up.
    f=(tgt-eye); f/=np.linalg.norm(f); r=np.cross(f,[0,1,0]); r/=np.linalg.norm(r); d=np.cross(f,r)
    R=np.stack([r,d,f]); return R,-R@eye
def proj(P,f,R,t,cx,cy):
    q=P@R.T+t; return np.stack([f*q[:,0]/q[:,2]+cx,f*q[:,1]/q[:,2]+cy],1)
def circle(c,r,n=180):
    a=np.linspace(0,2*np.pi,n,endpoint=False); return np.stack([np.full(n,c[0]),c[1]+r*np.sin(a),c[2]+r*np.cos(a)],1)
def solve(spec):
    W,H=spec['size']; cx,cy=W/2,H/2
    rims=[(np.array(c),r,np.array(p,float)) for c,r,p in spec['rims']]
    pts=[(np.array(P,float),np.array(p,float),w) for P,p,w in spec.get('points',[])]
    plate=spec.get('plate')  # corners TL TR BR BL image; width,height ; x sign: TL is at +x or -x
    def unpack(v):
        return v[0],v[1:4],v[4:7],v[7:9]
    def res(v,R0):
        f,r,t,py=unpack(v); R=rod(r)@R0; out=[]
        for c,rad,p in rims:
            q=proj(circle(c,rad),f,R,t,cx,cy)
            d=np.sqrt(((p[:,None,:]-q[None,:,:])**2).sum(2)).min(1); out+=list(d)
        for P,p,w in pts:
            out+=list(w*(proj(P[None],f,R,t,cx,cy)[0]-p))
        if plate:
            w,h=plate['w'],plate['h']; s=plate['sx']; y,z=py
            C=np.array([[s*w/2,y+h/2,z],[-s*w/2,y+h/2,z],[-s*w/2,y-h/2,z],[s*w/2,y-h/2,z]])
            out+=list((plate.get('wt',1.0)*(proj(C,f,R,t,cx,cy)-np.array(plate['img'],float))).ravel())
        pp=spec.get('platePrior')
        if pp: out+=[pp[2]*(py[0]-pp[0]),pp[3]*(py[1]-pp[1])]
        return np.array(out)
    best=None
    for eye in spec['eyes']:
        for f0 in spec['f0']:
            R0,t0=lookat(np.array(eye,float),np.array(spec.get('target',[0,0.6,0]),float))
            v=np.array([f0,0,0,0,*t0,*spec.get('plate0',[0.5,2.25])],float); lam=1e-2
            r=res(v,R0); e=r@r
            for it in range(300):
                J=np.zeros((len(r),len(v)))
                for k in range(len(v)):
                    dv=np.zeros(len(v)); dv[k]=1e-5*max(1,abs(v[k])); J[:,k]=(res(v+dv,R0)-r)/dv[k]
                A=J.T@J; g=J.T@r
                try: step=np.linalg.solve(A+lam*np.diag(np.diag(A)+1e-9),-g)
                except Exception: break
                r2=res(v+step,R0); e2=r2@r2
                if e2<e: v=v+step; r=r2; lam=max(lam/3,1e-9); 
                else: lam*=4
                if abs(e-e2)<1e-10 and e2<=e: break
                e=min(e,e2)
            if best is None or e<best[0]: best=(e,v.copy(),R0.copy(),r.copy())
    e,v,R0,r=best; f,rv,t,py=unpack(v); R=rod(rv)@R0
    eye=-R.T@t
    print('rms px',np.sqrt(e/len(r)),'f',f,'eye',eye,'plate y,z',py, 'fov_v',2*np.degrees(np.arctan(H/2/f)))
    print('max res',np.abs(r).max())
    return dict(f=float(f),H=H,W=W,R=R.ravel().tolist(),t=t.tolist(),eye=eye.tolist(),plate=py.tolist())
if __name__=='__main__':
    spec=json.load(open(sys.argv[1])); out=solve(spec); json.dump(out,open(sys.argv[2],'w'))
    print('photo:%s'%','.join('%.6g'%x for x in [out['f'],out['H'],*out['R'],*out['t']]))
