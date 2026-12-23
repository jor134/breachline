#!/usr/bin/env python3
"""q311 frame rate pass (Meta: VRC.Quest.Performance.1, the villa under 60 fps), every step checked for new open edges:
  python3 tools/perf_pass.py chairs IN.glb OUT.glb    the villa's six dining chairs 114k -> 48k triangles (assets-src/villa-kit.glb,
                                                      after tools/villa_kit.py; then tools/obf_glb.py to models/villa/house.blx)
  python3 tools/perf_pass.py officer IN.glb OUT.glb   the SWAT officer's headgear 20k -> 13k, goggles 9.6k -> 6k, and OUT.lod"""
import sys,os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from geo_simplify import *
def report(n,P0,I0,P1,I1):
    e0,e1=openset(P0,I0),openset(P1,I1); print(n,len(I0),'->',len(I1),'triangles; open edges',len(e0),'->',len(e1),'new',len(e1-e0))
what,src,dst=sys.argv[1:4]; g=G(src); j=g.j; f32=np.float32
if what=='chairs':
    PP,UU,NN,II,at=[],[],[],[],[]; o=0
    for ni,nd in enumerate(j['nodes']):
        if 'mesh' not in nd or j['materials'][j['meshes'][nd['mesh']]['primitives'][0]['material']]['name']!='DiningChair': continue
        p=j['meshes'][nd['mesh']]['primitives'][0]; P=g.acc(p['attributes']['POSITION']).astype(float)*np.array(nd['scale'])+np.array(nd['translation'])
        PP.append(P); UU.append(g.acc(p['attributes']['TEXCOORD_0']).astype(float)); NN.append(g.acc(p['attributes']['NORMAL'])[:,:3].astype(float)); II.append(g.acc(p['indices']).reshape(-1,3).astype(int)+o); o+=len(P); at.append(ni)
    P,U,N,I=map(np.concatenate,(PP,UU,NN,II)); P=close(P,6e-4)
    Pc,J,_,UV,Nn,(P0,I0)=geosimp(P,U,N,I,48000,fresh=True); report('chairs',P0,I0,Pc,J)
    # one piece per chair pair so that a merged piece stays small: cut by the chairs' z, whole chairs only
    new={}; cz=Pc[J].mean(1)[:,2]; cx=Pc[J].mean(1)[:,0]
    from scipy.cluster.vq import kmeans2
    C=np.c_[cx,cz]; cent,lab=kmeans2(C,6,seed=1,minit='++'); print('per chair',np.bincount(lab),cent.round(2).tolist())
    for k,ni in enumerate(at):
        m=lab==k; T=Pc[J[m]].reshape(-1,3); u=UV[m].reshape(-1,2); n=Nn[m].reshape(-1,3); f,ix=pack(T*10,u,n/50)
        nd=j['nodes'][ni]; nd['translation']=[0,0,0]; nd['scale']=[1,1,1]; nq=np.zeros((len(f),4),np.int8); nq[:,:3]=np.round(n[f]*127)
        new[(nd['mesh'],0)]={'POSITION':(T[f].astype(f32),'VEC3',False,True),'NORMAL':(nq,'VEC3',True),'TEXCOORD_0':(u[f].astype(f32),'VEC2'),'I':ix}
    write(dst,g,new)
else:
    new={}
    for mi,me in enumerate(j['meshes']):
        for pi,p in enumerate(me['primitives']):
            n=j['materials'][p['material']]['name']; A={k:g.acc(v,False) for k,v in p['attributes'].items()}; P=A['POSITION'].astype(float); U=A['TEXCOORD_0'].astype(float); I=g.acc(p['indices']).reshape(-1,3).astype(int)
            meta=lambda k:g.j['accessors'][p['attributes'][k]]
            if n=='headgear':
                f,inv=weldix(P,U); I2=f[inv[I]]; ok=(I2[:,0]!=I2[:,1])&(I2[:,1]!=I2[:,2])&(I2[:,0]!=I2[:,2]); I2=I2[ok]; us,Ic=np.unique(I2,return_inverse=True); Ic=Ic.reshape(-1,3)
                J,_=simplify(P[us],Ic,13000); report(n,P[us],Ic,P[us],J); J=us[J]; u2,ix=np.unique(J,return_inverse=True)
                new[(mi,pi)]={**{k:(v[u2],meta(k)['type'],bool(meta(k).get('normalized')),k=='POSITION') for k,v in A.items()},'I':ix.reshape(-1,3)}
            elif n=='night_vis_goggles':
                Pc,J,sv,UV,Nn,(P0,I0)=geosimp(P,U,A['NORMAL'].astype(float),I,6000); report(n,P0,I0,Pc,J); s=sv[J].reshape(-1); f,ix=pack(P[s]*10,UV.reshape(-1,2),Nn.reshape(-1,3)/50); s=s[f]
                q={k:(v[s],meta(k)['type'],bool(meta(k).get('normalized')),k=='POSITION') for k,v in A.items()}; q['TEXCOORD_0']=(UV.reshape(-1,2)[f].astype(f32),'VEC2'); q['NORMAL']=(Nn.reshape(-1,3)[f].astype(f32),'VEC3'); q['I']=ix; new[(mi,pi)]=q
    write(dst,g,new)
    # distance versions: triangle lists over the vertices just written (format: tools/lod_glb.py). The bare shape is simplified, so it
    # stays closed; each corner takes the copy of its point whose texture place fits best. The body keeps its seams
    g=G(dst); j=g.j; head=[]; blobs=[]; tot=[0,0,0]; LV={'headgear':(8000,6000),'night_vis_goggles':(3500,2500),'body':(5700,4700)}
    from collections import defaultdict
    for mi,me in enumerate(j['meshes']):
        for pi,p in enumerate(me['primitives']):
            n=j['materials'][p['material']]['name']; P=g.acc(p['attributes']['POSITION']).astype(float); U=g.acc(p['attributes']['TEXCOORD_0']).astype(float); N=g.acc(p['attributes']['NORMAL']).astype(float); I=g.acc(p['indices']).reshape(-1,3).astype(int); tot[0]+=len(I)
            if n not in LV: tot[1]+=len(I); tot[2]+=len(I); continue
            r=[]
            for t in LV[n]:
                if n=='body':
                    f,inv=weldix(P,U); I2=f[inv[I]]; us,Ic=np.unique(I2,return_inverse=True); Ic=Ic.reshape(-1,3); J,_=simplify(P[us],Ic,t); report(n+' lod',P[us],Ic,P[us],J); r.append(us[J])
                else:
                    Pc,J,sv,UV,Nn,(P0,I0)=geosimp(P,U,N,I,t); report(n+' lod',P0,I0,Pc,J); k=np.round(P/np.ptp(P,axis=0).max()*1e5).astype(np.int64); by=defaultdict(list)
                    for v,q in enumerate(map(tuple,k)): by[q].append(v)
                    L=np.zeros_like(J)
                    for a in range(len(J)):
                        for q in range(3): c=by[tuple(k[sv[J[a,q]]])]; L[a,q]=c[int(np.argmin(np.abs(U[c]-UV[a,q]).sum(1)+0.05*(1-N[c]@Nn[a,q])))]
                    r.append(L)
            w=2 if len(P)<65536 else 4; dt=np.uint16 if w==2 else np.uint32; head.append([mi,pi,int(r[0].size),int(r[1].size),w]); blobs+=[r[0].astype(dt).tobytes(),r[1].astype(dt).tobytes()]; tot[1]+=len(r[0]); tot[2]+=len(r[1])
    hj=json.dumps({'prims':head},separators=(',',':')).encode(); hj+=b' '*((4-(len(hj)+4)%4)%4); body=b''.join(b+b'\0'*((4-len(b)%4)%4) for b in blobs); open(dst[:-4]+'.lod','wb').write(struct.pack('<I',len(hj))+hj+body); print('officer',tot)
