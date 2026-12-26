import type { GuideBodyView } from './MeasurementGuideFigure';

export type Vec3 = readonly [number, number, number];
export type MannequinMaterial = 'skin' | 'wear' | 'legwear';
export type MeshFace = { vertices: readonly Vec3[]; normal: Vec3; material: MannequinMaterial };
type Ring = readonly [x: number, y: number, z: number, width: number, depth: number];

const add = (a: Vec3, b: Vec3): Vec3 => [a[0]+b[0],a[1]+b[1],a[2]+b[2]];
const sub = (a: Vec3, b: Vec3): Vec3 => [a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const times = (a: Vec3, n: number): Vec3 => [a[0]*n,a[1]*n,a[2]*n];
const dot = (a: Vec3,b: Vec3) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross = (a: Vec3,b: Vec3): Vec3 => [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const unit = (v: Vec3): Vec3 => times(v,1/(Math.hypot(...v)||1));
const centre = (ring: Ring): Vec3 => [ring[0],ring[1],ring[2]];

/**
 * An illustrative original mannequin, in the same drawing coordinate system
 * as the existing reference illustrations. Radii are artistic mesh units,
 * never a person's measurements. The section lofts are true XYZ polygons.
 */
function loft(rings: readonly Ring[], material: MannequinMaterial, sections=24): MeshFace[] {
  const vertices = rings.map((ring,i)=>{
    const c=centre(ring);
    const t=unit(sub(centre(rings[Math.min(i+1,rings.length-1)]),centre(rings[Math.max(0,i-1)])));
    const axis:Vec3=Math.abs(dot(t,[1,0,0]))>.92?[0,0,1]:[1,0,0];
    const u=unit(sub(axis,times(t,dot(axis,t))));
    const v=unit(cross(u,t));
    return Array.from({length:sections},(_,j)=>{
      const a=j*Math.PI*2/sections;
      return add(c,add(times(u,ring[3]*Math.cos(a)),times(v,ring[4]*Math.sin(a))));
    });
  });
  const faces: MeshFace[]=[];
  for(let i=0;i<rings.length-1;i++){
    for(let j=0;j<sections;j++){
      const next=(j+1)%sections;
      const polygon=[vertices[i][j],vertices[i+1][j],vertices[i+1][next],vertices[i][next]];
      const normal=unit(cross(sub(polygon[1],polygon[0]),sub(polygon[3],polygon[0])));
      faces.push({vertices:polygon,normal,material});
    }
  }
  return faces;
}

const mirror = (rings: readonly Ring[], side: number): Ring[] =>
  rings.map(([x,y,z,rx,rz])=>[x*side,y,z,rx,rz]);

// Subdivide the head and torso profile, retaining every original ring and
// bounded endpoints while softening abrupt shading transitions. Limbs remain
// lower complexity for responsive rotation on ordinary mobile devices.
function soften(rings:readonly Ring[]):Ring[]{
  return rings.flatMap((a,i)=>{
    const b=rings[i+1];
    if(!b)return [a];
    const previous=rings[Math.max(0,i-1)],next=rings[Math.min(rings.length-1,i+2)];
    const value=(j:0|1|2|3|4)=>Math.max(Math.min(a[j],b[j]),Math.min(Math.max(a[j],b[j]),(9*(a[j]+b[j])-previous[j]-next[j])/16));
    const midpoint:Ring=[value(0),value(1),value(2),value(3),value(4)];
    return [a,midpoint];
  });
}

export function buildMannequinMesh(bentElbow=false): MeshFace[] {
  const head:Ring[]=[
    [0,20,5,.4,.4],[0,23,5,11,13],[0,29,6,19,19],[0,39,7,24,23],
    [0,52,7,24,24],[0,64,8,22,22],[0,74,9,17,17],[0,82,8,11,11],[0,85,7,.5,.5],
  ];
  const nose:Ring[]=[[0,48,29,1,1],[0,54,31,4,3],[0,61,34,5,4],[0,66,29,1,1]];
  const neck:Ring[]=[[0,77,6,10,10],[0,87,7,11,11],[0,97,8,12,12],[0,104,9,20,16]];
  const body:Ring[]=[
    [0,98,8,19,15],[0,105,9,34,21],[0,112,9,59,26],[0,126,10,58,29],
    [0,145,11,53,33],[0,170,11,56,37],[0,193,11,50,33],[0,215,11,45,29],
    [0,245,11,42,30],[0,272,11,47,34],[0,295,11,56,38],[0,319,11,61,38],
    [0,339,13,57,29],[0,350,15,48,28],[0,353,15,2,2],
  ];
  const arm:Ring[]=[
    [53,115,10,10,11],[61,125,10,14,14],[69,145,10,14,14],[76,176,10,13,13],
    [85,208,10,11,11],[91,230,10,10,10],[95,251,10,10,10],[100,275,10,8,8],
    [102,299,10,7,7],[102,310,10,10,7],[102,327,11,9,6],[101,339,11,4,3],[101,343,11,.4,.4],
  ];
  const bentArm:Ring[]=[
    [53,115,10,10,11],[60,127,10,14,14],[64,151,10,13,13],[66,181,10,12,12],
    [66,208,11,11,11],[66,227,16,10,10],[66,241,29,9,9],[66,244,53,9,9],
    [66,244,76,7,7],[66,244,86,9,7],[66,246,101,4,3],[66,246,107,.4,.4],
  ];
  const leg:Ring[]=[
    [29,334,14,26,25],[31,348,16,29,22],[32,370,17,27,22],[31,398,18,25,21],
    [29,426,20,22,20],[28,452,21,20,19],[27,472,20,20,22],[26,494,19,19,21],
    [25,519,19,15,16],[24,545,20,12,13],[24,572,22,11,11],
  ];
  const foot:Ring[]=[
    [24,568,22,11,11],[24,580,24,12,14],[24,590,31,15,24],[24,597,33,17,24],[24,601,33,14,22],[24,602,33,.5,.5],
  ];
  return [
    ...loft(soften(head),'skin',28),...loft(nose,'skin',16),...loft(neck,'skin'),...loft(soften(body),'wear',28),
    ...loft(mirror(bentElbow?bentArm:arm,-1),'skin'),...loft(mirror(arm,1),'skin'),
    ...loft(mirror(leg,-1),'legwear'),...loft(mirror(leg,1),'legwear'),
    ...loft(mirror(foot,-1),'skin'),...loft(mirror(foot,1),'skin'),
  ];
}

export function rotateMannequinPoint([x,y,z]:Vec3, angle:number):Vec3 {
  const a=angle*Math.PI/180,c=Math.cos(a),s=Math.sin(a);
  return [x*c+z*s,y,-x*s+z*c];
}
export const measuringAngle = (view:GuideBodyView) => ({front:0,side:90,back:180})[view];
export const normalizedAngle = (angle:number) => ((Math.round(angle)%360)+360)%360;
export function canonicalView(angle:number):GuideBodyView | null {
  const a=normalizedAngle(angle);
  return a===0?'front':a===90?'side':a===180?'back':null;
}

export type ProjectedFace = { points: readonly Vec3[]; depth: number; light: number; material: MannequinMaterial };
const lightDirection=unit([-0.4,-0.45,0.8]);
export function projectMannequin(mesh:readonly MeshFace[], angle:number):ProjectedFace[] {
  return mesh.flatMap(face=>{
    const normal=rotateMannequinPoint(face.normal,angle);
    // Orthographic camera looks toward the positive depth axis.
    if(normal[2]<=0.00001)return [];
    const points=face.vertices.map(v=>rotateMannequinPoint(v,angle));
    return [{points,depth:points.reduce((sum,p)=>sum+p[2],0)/points.length,
      light:Math.max(.55, Math.min(1.1,.73+.37*dot(normal,lightDirection))),material:face.material}];
  }).sort((a,b)=>a.depth-b.depth);
}
