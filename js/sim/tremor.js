// A distant salvo can light the sky without throwing the camera. The
// strongest nearby impulse wins, independent of the number of fragments.
export function tremor(eye,point,peak=.19,range=420) {
  const d=Math.hypot(eye[0]-point[0],eye[1]-point[1],eye[2]-point[2]);
  return peak * Math.max(0,1-d/range)**2;
}
