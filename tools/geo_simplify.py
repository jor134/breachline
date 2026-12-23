#!/usr/bin/env python3
"""q311: simplify a model without opening holes. Used by tools/perf_pass.py. Needs scipy and the simplifier (gcc -O2 -o /tmp/qem tools/qem.c -lm).
simplify(): on the model's own vertices; texture seams, open edges and edges shared by three or more triangles are locked.
geosimp():  for models whose texture is split at nearly every edge (the villa's dining chairs, the officer's goggles). It
            simplifies the bare shape, each point once, so there is no seam to open, then gives every corner its texture point
            and normal back from the original triangle it lies on. fresh=True works the normals out from the shape again.
close():    joins points closer than tol first (hairline splits between neighbouring triangles).
openset():  the open edges, to compare before and after: a simplified model must have no new ones."""
import json,struct,numpy as np,io
from PIL import Image
CT={5126:np.float32,5125:np.uint32,5123:np.uint16,5121:np.uint8,5122:np.int16,5120:np.int8}
class G:
    def __init__(s,f):
        d=open(f,'rb').read(); n=struct.unpack('<I',d[12:16])[0]; s.j=json.loads(d[20:20+n]); s.B=d[20+n+8:]
    def acc(s,i,norm=True):
        a=s.j['accessors'][i]; bv=s.j['bufferViews'][a['bufferView']]; dt=CT[a['componentType']]; c={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4,'MAT4':16}[a['type']]
        isz=np.dtype(dt).itemsize*c; st=bv.get('byteStride',0) or isz; o=bv.get('byteOffset',0)+a.get('byteOffset',0)
        r=np.frombuffer(np.frombuffer(s.B,np.uint8,a['count']*st if st==isz else (a['count']-1)*st+isz,o).tobytes()+b'\0'*(st-isz if st!=isz else 0),np.uint8).reshape(a['count'],st)[:,:isz]
        r=np.frombuffer(r.tobytes(),dt).reshape(a['count'],c)
        if a.get('normalized') and norm: r=np.maximum(r.astype(np.float64)/np.iinfo(dt).max,-1)
        return r
import subprocess,tempfile
def weldix(P,uv,N=None,ncos=None):
    # one number per (position, texture point); normals split only when asked
    k=np.c_[np.round(P/ (np.ptp(P,axis=0).max()) *1e5),np.round(uv*8192)]
    if N is not None: k=np.c_[k,np.round(N*ncos)]
    _,f,inv=np.unique(k.astype(np.int64),axis=0,return_index=True,return_inverse=True); return f,inv.reshape(-1)
def edges(P,I):
    k=np.round(P/np.ptp(P,axis=0).max()*1e5).astype(np.int64); u,inv=np.unique(k,axis=0,return_inverse=True); W=inv.reshape(-1)[I]
    ok=(W[:,0]!=W[:,1])&(W[:,1]!=W[:,2])&(W[:,0]!=W[:,2]); W=W[ok]
    e=np.sort(np.concatenate([W[:,[0,1]],W[:,[1,2]],W[:,[2,0]]]),axis=1); ue,c=np.unique(e,axis=0,return_counts=True)
    op=ue[c==1]; edges.nm=ue[c>2]; return inv.reshape(-1),op,len(u),u
def simplify(P,I,target,lock_open=True,seam=True):
    inv,op,nu,_=edges(P,I); cnt=np.bincount(inv,minlength=nu); lock=np.zeros(len(P),np.uint8)
    if seam: lock|=(cnt[inv]>1).astype(np.uint8)
    if lock_open: b=np.zeros(nu,bool); b[op.ravel()]=True; b[edges.nm.ravel()]=True; lock|=b[inv].astype(np.uint8)
    with tempfile.TemporaryDirectory() as t:
        a,b_=t+'/i',t+'/o'; open(a,'wb').write(struct.pack('<ii',len(P),len(I))+P.astype(np.float64).tobytes()+I.astype(np.int32).tobytes()+lock.tobytes())
        subprocess.run(['/tmp/qem',a,b_,str(int(target)),'keep','lock'],check=True,capture_output=True); o=open(b_,'rb').read()
    nv,nt=struct.unpack('<ii',o[:8]); T=np.frombuffer(o,np.int32,nt*3,8+nv*24).reshape(-1,3); src=np.frombuffer(o,np.int32,nv,8+nv*24+nt*12); return src[T],lock
def openset(P,I):
    inv,op,_,u=edges(P,I); return {tuple(sorted((tuple(u[a]),tuple(u[b])))) for a,b in op}
from scipy.spatial import cKDTree
def close(P,tol):
    from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components
    pr=cKDTree(P).query_pairs(tol,output_type='ndarray'); n=len(P); c=connected_components(coo_matrix((np.ones(len(pr)),(pr[:,0],pr[:,1])),shape=(n,n)),directed=False)[1]
    m=np.stack([np.bincount(c,P[:,k])/np.bincount(c) for k in range(3)],1); Q=m[c]; print('  joined: points moved at most',np.abs(Q-P).max().round(5),'m, points',len(m)); return Q
# simplify on positions alone (each point once, so there is no seam to open), then give every corner its texture point and normal
# back from the original triangle it lies on
def geosimp(P,U,N,I,target,lock_open=True,fresh=False):
    d=np.ptp(P,axis=0).max(); k=np.round(P/d*1e5).astype(np.int64); _,f,inv=np.unique(k,axis=0,return_index=True,return_inverse=True); inv=inv.reshape(-1)
    W=inv[I]; ok=(W[:,0]!=W[:,1])&(W[:,1]!=W[:,2])&(W[:,0]!=W[:,2]); I0=I[ok]; W=W[ok]
    # the same triangle twice (both sides modelled) counts once: everything here is drawn from both sides
    _,uf=np.unique(np.sort(W,axis=1),axis=0,return_index=True); I0=I0[uf]; W=W[uf]; Pw=P[f]
    us,Wc=np.unique(W,return_inverse=True); Wc=Wc.reshape(-1,3); Pc=Pw[us]
    J,_=simplify(Pc,Wc,target,lock_open=lock_open,seam=False); T=Pc[J]
    A=P[I0]; ca=A.mean(1); na=np.cross(A[:,1]-A[:,0],A[:,2]-A[:,0]); na/=np.linalg.norm(na,axis=1,keepdims=True)+1e-30
    ct=T.mean(1); nt=np.cross(T[:,1]-T[:,0],T[:,2]-T[:,0]); nt/=np.linalg.norm(nt,axis=1,keepdims=True)+1e-30
    # (only from its own piece of surface: a lining 2 mm behind has other colours)
    from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components
    e=np.concatenate([Wc[:,[0,1]],Wc[:,[1,2]]]); comp=connected_components(coo_matrix((np.ones(len(e)),(e[:,0],e[:,1])),shape=(len(us),)*2),directed=False)[1]
    cs,cd=comp[Wc[:,0]],comp[J[:,0]]; best=np.zeros(len(J),int)
    os_,od=np.argsort(cs,kind='stable'),np.argsort(cd,kind='stable'); 
    for c in np.unique(cd):
        s_=os_[np.searchsorted(cs[os_],c):np.searchsorted(cs[os_],c,'right')]; q_=od[np.searchsorted(cd[od],c):np.searchsorted(cd[od],c,'right')]
        k_=min(24,len(s_)); dist,ix=cKDTree(ca[s_]).query(ct[q_],k_); dist=dist.reshape(len(q_),k_); ix=ix.reshape(len(q_),k_)
        al=np.abs((na[s_[ix]]*nt[q_][:,None]).sum(2)); best[q_]=s_[ix[np.arange(len(q_)),np.argmin(dist/d+0.03*(1-al),axis=1)]]
    a,b,c=A[best,0],A[best,1],A[best,2]; v0,v1=b-a,c-a; d00=(v0*v0).sum(1); d01=(v0*v1).sum(1); d11=(v1*v1).sum(1); den=d00*d11-d01*d01; den=np.where(np.abs(den)<1e-30,1e-30,den)
    UV=np.zeros((len(T),3,2)); Nn=np.zeros((len(T),3,3)); u=U[I0[best]]; nn=N[I0]; lo,hi=u.min(1),u.max(1); ext=(hi-lo)*2+1e-3
    # normals: the original corner normals at that very point, the ones that agree with the new triangle's facing
    lst={}
    from collections import defaultdict
    byp=defaultdict(list)
    for t in range(len(W)):
        for q in range(3): byp[W[t,q]].append((t,q))
    sgn=np.ones(len(T)); gn=np.cross(A[:,1]-A[:,0],A[:,2]-A[:,0]) if fresh else None; back=us[J]
    for q in range(3):
        v2=T[:,q]-a; d20=(v2*v0).sum(1); d21=(v2*v1).sum(1); s=(d11*d20-d01*d21)/den; t_=(d00*d21-d01*d20)/den
        UV[:,q]=np.clip(u[:,0]+s[:,None]*(u[:,1]-u[:,0])+t_[:,None]*(u[:,2]-u[:,0]),lo-ext,hi+ext)
        for t in range(len(T)):
            w=nt[t]*sgn[t]; cand=np.array([gn[x] if fresh else nn[x,y] for x,y in byp[back[t,q]]]); ln=np.linalg.norm(cand,axis=1)+1e-30; c_=cand@w; g=(cand*np.sign(c_)[:,None])[np.abs(c_)/ln>0.6]; v=g.sum(0) if len(g) else w; Nn[t,q]=v/(np.linalg.norm(v)+1e-9) if np.linalg.norm(v)>1e-6 else w
    return Pc,J,f[us],UV,Nn,(Pc,Wc)

def write(path,g,newprims):
    """write g back with some primitives replaced: newprims {(mesh, primitive): {attribute: array, 'I': triangles}}"""
    j=json.loads(json.dumps(g.j)); out=bytearray(); views=[]; accs=[]; memo={}
    def put(raw,**k):
        while len(out)%4: out.append(0)
        views.append({'buffer':0,'byteOffset':len(out),'byteLength':len(raw),**k}); out.extend(raw); return len(views)-1
    def old(i):
        if i in memo: return memo[i]
        a=dict(g.j['accessors'][i]); r=g.acc(i,False); al=r.shape[1]*r.itemsize
        if al%4 and r.shape[1]>1: r=np.concatenate([r,np.zeros((len(r),(4-al%4)//r.itemsize),r.dtype)],1); kw={'byteStride':r.shape[1]*r.itemsize}
        else: kw={}
        a.pop('byteOffset',None); a['bufferView']=put(r.tobytes(),**kw); accs.append(a); memo[i]=len(accs)-1; return memo[i]
    def new(r,ty,norm=False,mm=False):
        ct={v:k for k,v in CT.items()}[r.dtype.type]; a={'componentType':ct,'count':len(r),'type':ty}
        if norm: a['normalized']=True
        if mm: a['min']=[x.item() for x in r[:,:3].min(0)]; a['max']=[x.item() for x in r[:,:3].max(0)]
        st=r.shape[1]*r.itemsize if r.ndim>1 else 0; n={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4}[ty]
        a['bufferView']=put(r.tobytes(),**({'byteStride':st} if r.ndim>1 and r.shape[1]>n else {})); accs.append(a); return len(accs)-1
    for mi,me in enumerate(j['meshes']):
        for pi,p in enumerate(me['primitives']):
            q=newprims.get((mi,pi))
            if q is None: p['attributes']={k:old(v) for k,v in p['attributes'].items()}; p['indices']=old(p['indices'])
            else:
                p['attributes']={k:new(*v) for k,v in q.items() if k!='I'}; n=len(next(iter(q.values()))[0]); p['indices']=new(q['I'].reshape(-1).astype(np.uint16 if n<65536 else np.uint32),'SCALAR')
    for s in j.get('skins',[]):
        if 'inverseBindMatrices' in s: s['inverseBindMatrices']=old(s['inverseBindMatrices'])
    for an in j.get('animations',[]):
        for s in an['samplers']: s['input']=old(s['input']); s['output']=old(s['output'])
    for im in j.get('images',[]):
        bv=g.j['bufferViews'][im['bufferView']]; o=bv.get('byteOffset',0); im['bufferView']=put(g.B[o:o+bv['byteLength']])
    while len(out)%4: out.append(0)
    j['accessors']=accs; j['bufferViews']=views; j['buffers']=[{'byteLength':len(out)}]; js=json.dumps(j,separators=(',',':')).encode(); js+=b' '*((4-len(js)%4)%4)
    open(path,'wb').write(struct.pack('<III',0x46546C67,2,28+len(js)+len(out))+struct.pack('<II',len(js),0x4E4F534A)+js+struct.pack('<II',len(out),0x004E4942)+bytes(out))
def pack(*cols):
    """share equal corners: columns of (n*3, k) arrays -> (vertex rows of each, triangles)"""
    M=np.concatenate([np.round(c.astype(np.float64)*1e5) for c in cols],1); _,f,inv=np.unique(M,axis=0,return_index=True,return_inverse=True); return f,inv.reshape(-1,3)
