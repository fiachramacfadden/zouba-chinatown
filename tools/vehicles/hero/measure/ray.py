"""Pixel rays met with a plane of the car.   python3 ray.py front|rear x|y|z <value> u,v [u,v ...]"""
import json, sys, numpy as np
# ray.py front|rear axis value  u,v [u,v ...]   -> 3D points where the pixel rays meet the plane axis=value (axis x|y|z)
import os
S=os.path.dirname(os.path.abspath(__file__))+'/'
def cam(which):
    c=json.load(open(S+which+'_cam.json')); R=np.array(c['R']).reshape(3,3); t=np.array(c['t']); return c['f'],R,t,c['W'],c['H']
def ray(which,u,v,axis,val):
    f,R,t,W,H=cam(which); eye=-R.T@t; d=R.T@np.array([(u-W/2)/f,(v-H/2)/f,1.0]); k='xyz'.index(axis); s=(val-eye[k])/d[k]; return eye+s*d
if __name__=='__main__':
    which,axis,val=sys.argv[1],sys.argv[2],float(sys.argv[3])
    for a in sys.argv[4:]:
        u,v=map(float,a.split(',')); p=ray(which,u,v,axis,val); print(a,'->','x %.3f y %.3f z %.3f'%tuple(p))
