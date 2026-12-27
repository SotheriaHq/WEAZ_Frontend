import { useLayoutEffect, useMemo, useRef, type PointerEvent } from 'react';
import { buildMannequinMesh, normalizedAngle, projectMannequin, type MannequinMaterial } from './measurementMannequinMesh';

function colourChannels(source:string):number[]|null {
  const hex=/^#[0-9a-f]{6}$/i.test(source);
  if(hex)return [1,3,5].map(i=>parseInt(source.slice(i,i+2),16));
  const rgb=/^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/i.exec(source);
  return rgb?rgb.slice(1,4).map(Number):null;
}
function shadedColor(source:string,light:number,fallback:string) {
  // The rendered materials use the chart's theme tokens. If a material
  // token is absent, inherit the guide's computed text colour instead of
  // introducing a second hard-coded palette in the canvas renderer.
  const channels=colourChannels(source)??colourChannels(fallback);
  if(!channels)return fallback;
  const parts=channels.map(value=>Math.max(0,Math.min(255,Math.round(value*light))));
  return `rgb(${parts.join(',')})`;
}

export default function MeasurementMannequin({label,angle,bentElbow,onRotate,onUnavailable}:{
  label:string;angle:number;bentElbow:boolean;onRotate:(angle:number)=>void;onUnavailable:()=>void;
}) {
  const canvasRef=useRef<HTMLCanvasElement>(null);
  const drag=useRef<{id:number;x:number;y:number;angle:number;moving:boolean}|null>(null);
  const mesh=useMemo(()=>buildMannequinMesh(bentElbow),[bentElbow]);
  const faces=useMemo(()=>projectMannequin(mesh,angle),[mesh,angle]);

  useLayoutEffect(()=>{
    const canvas=canvasRef.current;
    if(!canvas)return;
    let context:CanvasRenderingContext2D|null=null;
    try { if(typeof CanvasRenderingContext2D!=='undefined')context=canvas.getContext('2d'); } catch { /* static reference below */ }
    if(!context){onUnavailable();return;}
    const ctx=context;
    const draw=()=>{
      const width=canvas.clientWidth,height=canvas.clientHeight;
      if(width<=0||height<=0)return;
      const dpr=Math.min(window.devicePixelRatio||1,2);
      const pixelW=Math.max(1,Math.round(width*dpr)),pixelH=Math.max(1,Math.round(height*dpr));
      if(canvas.width!==pixelW)canvas.width=pixelW;
      if(canvas.height!==pixelH)canvas.height=pixelH;
      ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,canvas.width,canvas.height);
      const scale=Math.min(width/270,height/590);
      // Same centered coordinate box as the 2D teaching reference. Rotation
      // cannot resize the camera or shift its anatomical vertical axis.
      ctx.setTransform(dpr*scale,0,0,dpr*scale,dpr*((width-270*scale)/2-65*scale),dpr*((height-590*scale)/2-16*scale));
      const styles=getComputedStyle(canvas);
      const colours:Record<MannequinMaterial,string>={
        skin:styles.getPropertyValue('--guide-skin-mid').trim(),
        wear:styles.getPropertyValue('--guide-wear-mid').trim(),
        legwear:styles.getPropertyValue('--guide-legwear-mid').trim(),
      };
      ctx.lineJoin='round'; ctx.lineWidth=.65;
      for(const face of faces){
        ctx.beginPath();
        face.points.forEach(([x,y],i)=>i?ctx.lineTo(200+x,y):ctx.moveTo(200+x,y));
        ctx.closePath();
        const colour=shadedColor(colours[face.material],face.light,styles.color);
        ctx.fillStyle=colour;ctx.strokeStyle=colour;ctx.fill();ctx.stroke();
      }
    };
    draw();
    const resize=typeof ResizeObserver==='undefined'?null:new ResizeObserver(draw);
    resize?.observe(canvas);
    const theme=typeof MutationObserver==='undefined'?null:new MutationObserver(draw);
    theme?.observe(document.documentElement,{attributes:true,attributeFilter:['class','data-theme']});
    const lost=(event:Event)=>{event.preventDefault();onUnavailable();};
    canvas.addEventListener('contextlost',lost);
    return()=>{resize?.disconnect();theme?.disconnect();canvas.removeEventListener('contextlost',lost);};
  },[faces,onUnavailable]);

  const start=(e:PointerEvent<HTMLCanvasElement>)=>{
    if(!e.isPrimary||e.button!==0)return;
    drag.current={id:e.pointerId,x:e.clientX,y:e.clientY,angle,moving:false};
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };
  const move=(e:PointerEvent<HTMLCanvasElement>)=>{
    const start=drag.current;if(!start||start.id!==e.pointerId)return;
    const dx=e.clientX-start.x,dy=e.clientY-start.y;
    if(!start.moving){if(Math.abs(dx)<8||Math.abs(dx)<Math.abs(dy))return;start.moving=true;}
    onRotate(normalizedAngle(start.angle+dx*1.1));
  };
  const finish=(e:PointerEvent<HTMLCanvasElement>)=>{
    if(drag.current?.id===e.pointerId)drag.current=null;
    if(e.currentTarget.hasPointerCapture?.(e.pointerId))e.currentTarget.releasePointerCapture(e.pointerId);
  };

  return <canvas ref={canvasRef} className="aru-guide-mannequin" role="img" aria-label={label}
    onPointerDown={start} onPointerMove={move} onPointerUp={finish} onPointerCancel={finish} onLostPointerCapture={finish}/>;
}
