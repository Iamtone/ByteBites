'use client';
import React,{useEffect,useRef,useState} from 'react';
import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {RotateCcw,RotateCw,Plus,Minus,Move,Box} from 'lucide-react';
export type SurfacePlacement={point:[number,number,number];normal:[number,number,number];region:string};
export const bodyRegions=['Left forearm','Right forearm','Chest','Upper back','Lower back','Left thigh','Right thigh','Shoulder','Left upper arm','Right upper arm','Left calf','Right calf'];
const presets:Record<string,{point:number[];normal:number[]}>= {
 'Left forearm':{point:[.86,.26,.135],normal:[.2,0,1]},'Right forearm':{point:[-.86,.26,.135],normal:[-.2,0,1]},
 Chest:{point:[.18,.91,.235],normal:[.1,.12,1]},'Upper back':{point:[0,.87,-.265],normal:[0,.1,-1]},'Lower back':{point:[0,.25,-.205],normal:[0,0,-1]},
 'Left thigh':{point:[.235,-.6,.19],normal:[0,0,1]},'Right thigh':{point:[-.235,-.6,.19],normal:[0,0,1]},Shoulder:{point:[.51,1.02,.12],normal:[.6,.3,1]},
 'Left upper arm':{point:[.66,.68,.165],normal:[.2,0,1]},'Right upper arm':{point:[-.66,.68,.165],normal:[-.2,0,1]},
 'Left calf':{point:[.25,-1.25,.13],normal:[0,0,1]},'Right calf':{point:[-.25,-1.25,.13],normal:[0,0,1]}
};
export function defaultPlacement(region:string):SurfacePlacement{const p=presets[region]||presets.Chest;return{point:p.point as [number,number,number],normal:p.normal as [number,number,number],region}}
type Props={region:string;size:number;placement:SurfacePlacement|null;onSelect:(p:SurfacePlacement)=>void};
export default function BodyCanvas3D({region,size,placement,onSelect}:Props){
 const host=useRef<HTMLDivElement>(null),runtime=useRef<any>(null),latest=useRef({region,size,placement,onSelect});latest.current={region,size,placement,onSelect};
 const[error,setError]=useState(false),[loaded,setLoaded]=useState(false),[view,setView]=useState('Front');
 useEffect(()=>{
  const el=host.current;if(!el)return;let renderer:THREE.WebGLRenderer;
  try{renderer=new THREE.WebGLRenderer({antialias:true,alpha:true,powerPreference:'low-power'});}catch{setError(true);return}
  const scene=new THREE.Scene();scene.background=new THREE.Color('#f6f0e9');
  const camera=new THREE.PerspectiveCamera(34,1,.1,100);camera.position.set(0,.2,6.5);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio,2));renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.setClearColor('#f6f0e9');el.appendChild(renderer.domElement);
  renderer.domElement.setAttribute('aria-label','Interactive 3D mannequin: drag to rotate, pinch or scroll to zoom, tap the body to place a tattoo marker.');
  const controls=new OrbitControls(camera,renderer.domElement);controls.target.set(0,.05,0);controls.enableDamping=true;controls.enablePan=false;controls.minDistance=3.2;controls.maxDistance=9;controls.minPolarAngle=.65;controls.maxPolarAngle=2.25;
  scene.add(new THREE.HemisphereLight(0xffffff,0x9a8077,2.6));const light=new THREE.DirectionalLight(0xfff8ef,3.6);light.position.set(-3,5,4);scene.add(light);const fill=new THREE.DirectionalLight(0xd6bdc7,1.5);fill.position.set(4,2,-4);scene.add(fill);
  const bodyMat=new THREE.MeshStandardMaterial({color:0xd8c2b4,roughness:.72,metalness:.03});const pickables:THREE.Mesh[]=[];
  function mesh(geo:THREE.BufferGeometry,pos:number[],scale:number[],part?:string){const m=new THREE.Mesh(geo,bodyMat);m.position.set(...pos as [number,number,number]);m.scale.set(...scale as [number,number,number]);if(part){m.userData.region=part;pickables.push(m)}scene.add(m);return m}
  const sphere=new THREE.SphereGeometry(1,40,28);
  // Authored neutral mannequin; no external models or personal body scans.
  const outline=[[-.19,.25],[-.10,.34],[.05,.35],[.25,.29],[.46,.31],[.72,.40],[.94,.46],[1.07,.43],[1.17,.19],[1.20,.15]];
  mesh(new THREE.LatheGeometry(outline.map(([y,r])=>new THREE.Vector2(r,y)),64),[0,0,0],[1,1,.60],'torso');
  mesh(sphere,[0,-.13,0],[.355,.22,.23],'torso');mesh(new THREE.CylinderGeometry(.135,.16,.23,32),[0,1.28,0],[1,1,1]);
  mesh(sphere,[0,1.62,0],[.225,.295,.225]);mesh(sphere,[0,1.51,.07],[.175,.15,.17]);
  function limb(a:number[],b:number[],r:number,part:string){const av=new THREE.Vector3(...a as [number,number,number]),bv=new THREE.Vector3(...b as [number,number,number]);const m=mesh(new THREE.CapsuleGeometry(r,Math.max(.01,av.distanceTo(bv)-r*2),12,28),av.clone().add(bv).multiplyScalar(.5).toArray(),[1,1,1],part);m.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),av.clone().sub(bv).normalize());return m}
  for(const side of [-1,1]){const word=side===1?'Left':'Right';mesh(sphere,[side*.46,1.02,0],[.19,.205,.18],'Shoulder');limb([side*.48,1.04,0],[side*.76,.43,0],.155,word+' upper arm');mesh(sphere,[side*.75,.43,0],[.135,.135,.135],word+' upper arm');limb([side*.76,.43,0],[side*.96,-.08,.015],.112,word+' forearm');mesh(sphere,[side*.99,-.22,.03],[.09,.17,.06]);limb([side*.205,-.14,0],[side*.25,-.93,.015],.195,word+' thigh');mesh(sphere,[side*.25,-.91,.025],[.143,.15,.15],word+' thigh');limb([side*.25,-.95,0],[side*.25,-1.65,0],.135,word+' calf');mesh(sphere,[side*.25,-1.76,.095],[.12,.10,.23]);}
  const stage=new THREE.Mesh(new THREE.CylinderGeometry(1.25,1.3,.06,80),new THREE.MeshStandardMaterial({color:0xe7dbd0,roughness:1}));stage.position.y=-1.9;scene.add(stage);
  const stageRing=new THREE.Mesh(new THREE.TorusGeometry(1.1,.005,8,100),new THREE.MeshBasicMaterial({color:0xc5b2a8}));stageRing.rotation.x=Math.PI/2;stageRing.position.y=-1.863;scene.add(stageRing);
  const marker=new THREE.Group();const disc=new THREE.Mesh(new THREE.CircleGeometry(1,48),new THREE.MeshBasicMaterial({color:0xb75072,transparent:true,opacity:.45,side:THREE.DoubleSide,depthWrite:false}));marker.add(disc);
  const rim=new THREE.Mesh(new THREE.RingGeometry(.9,1,48),new THREE.MeshBasicMaterial({color:0x983356,side:THREE.DoubleSide}));rim.position.z=.003;marker.add(rim);
  const dot=new THREE.Mesh(new THREE.CircleGeometry(.12,24),new THREE.MeshBasicMaterial({color:0xffffff,side:THREE.DoubleSide}));dot.position.z=.005;marker.add(dot);scene.add(marker);
  const axis=new THREE.Vector3(0,0,1);
  function updateMarker(){const a=latest.current,p=a.placement||defaultPlacement(a.region);const normal=new THREE.Vector3(...p.normal).normalize();marker.position.copy(new THREE.Vector3(...p.point).addScaledVector(normal,.022));marker.quaternion.setFromUnitVectors(axis,normal);const r=a.size*.025;marker.scale.set(r,r,r)}
  const raycaster=new THREE.Raycaster();let down={x:0,y:0};
  function pointerDown(e:PointerEvent){down={x:e.clientX,y:e.clientY}}
  function pointerUp(e:PointerEvent){if(Math.hypot(e.clientX-down.x,e.clientY-down.y)>6){setView('Free');return;}const rect=renderer.domElement.getBoundingClientRect();raycaster.setFromCamera(new THREE.Vector2((e.clientX-rect.left)/rect.width*2-1,-(e.clientY-rect.top)/rect.height*2+1),camera);const hit=raycaster.intersectObjects(pickables,false)[0];if(!hit||!hit.face)return;let r=hit.object.userData.region;if(r==='torso')r=hit.point.z<0?(hit.point.y>.5?'Upper back':'Lower back'):'Chest';const normal=hit.face.normal.clone().applyNormalMatrix(new THREE.Matrix3().getNormalMatrix(hit.object.matrixWorld)).normalize();latest.current.onSelect({region:r,point:hit.point.toArray() as [number,number,number],normal:normal.toArray() as [number,number,number]})}
  renderer.domElement.addEventListener('pointerdown',pointerDown);renderer.domElement.addEventListener('pointerup',pointerUp);
  function resize(){const w=el!.clientWidth,h=el!.clientHeight;renderer.setSize(w,h);camera.aspect=w/h;camera.updateProjectionMatrix()};const observer=new ResizeObserver(resize);observer.observe(el);resize();
  function setCamera(name:string){const distance=camera.position.distanceTo(controls.target);const angles:Record<string,number>={Front:0,Back:Math.PI,Left:Math.PI/2,Right:-Math.PI/2};const a=angles[name]||0;camera.position.set(Math.sin(a)*distance,.2,Math.cos(a)*distance);controls.target.set(0,.05,0);controls.update()}
  function zoom(f:number){const diff=camera.position.clone().sub(controls.target);diff.setLength(THREE.MathUtils.clamp(diff.length()*f,3.2,9));camera.position.copy(controls.target).add(diff);controls.update()}
  function rotate(direction:number){const v=camera.position.clone().sub(controls.target);v.applyAxisAngle(new THREE.Vector3(0,1,0),direction*Math.PI/8);camera.position.copy(controls.target).add(v);controls.update()}
  runtime.current={setCamera,zoom,rotate,updateMarker,reset:()=>{camera.position.set(0,.2,6.5);controls.target.set(0,.05,0);controls.update()}};let frame=0;let disposed=false;function animate(){if(disposed)return;controls.update();updateMarker();renderer.render(scene,camera);frame=requestAnimationFrame(animate)}animate();setLoaded(true);
  return()=>{disposed=true;cancelAnimationFrame(frame);observer.disconnect();controls.dispose();renderer.domElement.removeEventListener('pointerdown',pointerDown);renderer.domElement.removeEventListener('pointerup',pointerUp);const geometries=new Set<THREE.BufferGeometry>();const materials=new Set<THREE.Material>();scene.traverse(o=>{if(o instanceof THREE.Mesh){geometries.add(o.geometry);(Array.isArray(o.material)?o.material:[o.material]).forEach(m=>materials.add(m))}});geometries.forEach(g=>g.dispose());materials.forEach(m=>m.dispose());renderer.dispose();renderer.domElement.remove();runtime.current=null}
 },[]);
 useEffect(()=>{if(!placement&&runtime.current){const v=region.includes('back')?'Back':'Front';runtime.current.setCamera(v);setView(v)}},[region,placement]);
 function changeView(v:string){setView(v);runtime.current?.setCamera(v)}
 return <div className="canvas3d-shell"><div className="body-heading"><span className="pill"><Box size={12}/> 3D PLACEMENT STUDY</span><span>Generic mannequin</span></div><div className="view-presets" role="group" aria-label="Model view">{['Front','Back','Left','Right'].map(v=><button key={v} aria-pressed={view===v} className={view===v?'selected':''} onClick={()=>changeView(v)}>{v}</button>)}</div><div className="canvas3d-stage" ref={host}>{!loaded&&!error&&<div className="canvas-loading">Preparing your canvas…</div>}{error&&<div className="canvas-loading"><Box size={35}/><strong>3D is unavailable in this browser.</strong><p>You can still select a placement and size using the controls alongside.</p></div>}</div><div className="canvas3d-toolbar" role="group" aria-label="3D camera controls"><button aria-label="Rotate model left" onClick={()=>{runtime.current?.rotate(-1);setView('Free')}}><RotateCcw size={17}/></button><button aria-label="Rotate model right" onClick={()=>{runtime.current?.rotate(1);setView('Free')}}><RotateCw size={17}/></button><span/><button aria-label="Zoom in" onClick={()=>runtime.current?.zoom(.85)}><Plus size={18}/></button><button aria-label="Zoom out" onClick={()=>runtime.current?.zoom(1.15)}><Minus size={18}/></button><span/><button className="reset-view" onClick={()=>{runtime.current?.reset();setView('Front')}}>Reset</button></div><p className="canvas3d-hint"><Move size={13}/> Drag to rotate · Scroll or pinch to zoom · Tap body to place</p><small className="canvas3d-side-note">Left / right refer to the mannequin’s own sides.</small></div>
}
