import { describe, expect, it } from 'vitest';
import { MEASUREMENT_GUIDES } from '@/lib/measurementGuideData';
import { GUIDE_MEASUREMENT_MARKS } from './MeasurementGuideFigure';
import { buildMannequinMesh, canonicalView, measuringAngle, normalizedAngle, projectMannequin, rotateMannequinPoint } from './measurementMannequinMesh';

describe('rotatable illustrative 3D measurement mesh',()=>{
  it('has real finite XYZ geometry and a stable vertical body axis across four views',()=>{
    const mesh=buildMannequinMesh();
    expect(mesh.length).toBeGreaterThan(1000);
    expect(new Set(mesh.map(face=>face.material))).toEqual(new Set(['skin','wear','legwear']));
    const vertices=mesh.flatMap(face=>face.vertices);
    expect(vertices.every(v=>v.every(Number.isFinite))).toBe(true);
    const depth=vertices.map(v=>v[2]);
    expect(Math.max(...depth)-Math.min(...depth)).toBeGreaterThan(60);
    expect(rotateMannequinPoint([10,200,30],90)[0]).toBeCloseTo(30);
    expect(rotateMannequinPoint([10,200,30],180)[0]).toBeCloseTo(-10);
    expect(rotateMannequinPoint([10,200,30],45)[1]).toBe(200);
    const projections=[0,45,90,180].map(a=>projectMannequin(mesh,a));
    expect(projections.every(p=>p.length>300)).toBe(true);
    expect(JSON.stringify(projections[0])).not.toBe(JSON.stringify(projections[1]));
    expect(JSON.stringify(projections[1])).not.toBe(JSON.stringify(projections[2]));
    expect(JSON.stringify(projections[2])).not.toBe(JSON.stringify(projections[3]));
    for(const projection of projections){
      const y=projection.flatMap(face=>face.points.map(v=>v[1]));
      expect(Math.min(...y)).toBeCloseTo(20,0);
      expect(Math.max(...y)).toBeCloseTo(602,0);
      expect(projection.every((face,index)=>index===0||projection[index-1].depth<=face.depth)).toBe(true);
    }
  });
  it('supports the bent elbow teaching pose without changing head and foot levels',()=>{
    const straight=buildMannequinMesh(),bent=buildMannequinMesh(true);
    const maxZ=(mesh:typeof straight)=>Math.max(...mesh.flatMap(face=>face.vertices.map(v=>v[2])));
    expect(maxZ(bent)).toBeGreaterThan(maxZ(straight)+30);
    for(const mesh of [straight,bent]){
      const ys=mesh.flatMap(face=>face.vertices.map(v=>v[1]));
      expect(Math.min(...ys)).toBeCloseTo(20,0);
      expect(Math.max(...ys)).toBeCloseTo(602,0);
    }
  });
  it('maps all 38 registered tape paths to their exact verified canonical angle only',()=>{
    expect(MEASUREMENT_GUIDES).toHaveLength(38);
    for(const {key} of MEASUREMENT_GUIDES){
      const mark=GUIDE_MEASUREMENT_MARKS[key];
      expect(mark).toBeDefined();
      expect(canonicalView(measuringAngle(mark.v))).toBe(mark.v);
    }
    expect(canonicalView(45)).toBeNull();
    expect(canonicalView(270)).toBeNull();
    expect(canonicalView(360)).toBe('front');
    expect(normalizedAngle(-1)).toBe(359);
  });
});
