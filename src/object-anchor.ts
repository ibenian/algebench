/** Presentation anchors resolved through the scene registry, without control coupling. */
import { state } from '/state.js';
import { dataToWorld, worldToData } from '/coords.js';
import type { Vec3 } from '/coords.js';
import type { Object3D,Vector3,Mesh,BufferGeometry } from 'three';
import type { ArrayCellTarget } from '/objects/array.js';
import type { TensorRegion } from '/objects/tensor.js';
import type { ChartMark } from '/objects/chart.js';
interface AnchorNode {anchorDataPos?:number[];anchorDataPosFn?:()=>number[];pivotPoints?:number[][]}
interface AnchorTracker {
    planeMeshes?:Object3D[];
    arrowMeshes?:{mesh?:Object3D;tipWorld?:Vector3}[];
    labels?:{dataPos:number[]}[];
    lineNodes?:AnchorNode[];pointNodes?:AnchorNode[];axisLineNodes?:AnchorNode[];vectorLineNodes?:AnchorNode[];
}
const boundsVersions=new WeakMap<BufferGeometry,number>();
function worldBounds(tracker:AnchorTracker) {
    const bounds=new THREE.Box3();
    for(const mesh of [...tracker.planeMeshes??[],...(tracker.arrowMeshes??[]).flatMap(arrow=>arrow.mesh?[arrow.mesh]:[])]) {
        if(!mesh.visible||mesh.userData?.annotationTextPlane)continue;
        const geometry=(mesh as Mesh).geometry;
        const position=geometry?.getAttribute('position');
        const version=position?('version' in position?position.version:position.data.version):undefined;
        if(geometry&&version!==undefined&&boundsVersions.get(geometry)!==version){geometry.computeBoundingBox();boundsVersions.set(geometry,version);}
        if(mesh.userData?.arrayCellTarget && geometry?.boundingBox){
            // Array-owned glyph children must not enlarge the array's wire target.
            mesh.updateWorldMatrix(true,false);
            bounds.union(geometry.boundingBox.clone().applyMatrix4(mesh.matrixWorld));
        }else bounds.expandByObject(mesh);
    }
    return bounds;
}
function namedObject(name:string) {
    const entries=Object.entries(state.elementRegistry);
    const named=entries.filter(([,reg])=>reg.label===name);
    const match=entries.find(([id])=>id===name)??(named.length===1?named[0]:undefined);
    if(!match||match[1].hidden||state.legendToggledOff.has(match[0]))return null;
    const meshes=(match[1].tracker as AnchorTracker).planeMeshes??[];
    // An empty array still has a title, but has no object to connect to.
    const array=meshes.find(mesh=>mesh.userData?.arrayCellTarget);
    if(array&&(!array.visible||!(array.userData.arrayCellTarget as ArrayCellTarget).at(0)))return null;
    return match;
}
/** The graph node with this id (its idExpr), in any shown object: its object and index, or null. */
export function objectNodeById(nodeId:string):{object:string;index:number}|null {
    for(const [object,reg] of Object.entries(state.elementRegistry)){
        if(reg.hidden||state.legendToggledOff.has(object))continue;
        for(const mesh of (reg.tracker as AnchorTracker).planeMeshes??[]){
            const index=(mesh.userData?.arrayCellTarget as ArrayCellTarget|undefined)?.ids?.indexOf(nodeId)??-1;
            if(mesh.visible&&index>=0)return {object,index};
        }
    }
    return null;
}
export function objectTargetExists(name:string,index?:number):boolean {
    return index===undefined?!!namedObject(name):!!objectCellAnchor(name,index);
}
export function objectCellAnchor(name:string,index:number):{position:Vec3;corners:number[][];vertical:boolean;graph?:boolean;round?:boolean;ports?:number[][]}|null {
    const match=namedObject(name);
    if(!match)return null;
    const tracker=match[1].tracker as AnchorTracker;
    for(const mesh of tracker.planeMeshes??[]) {
        const cells=mesh.userData.arrayCellTarget as ArrayCellTarget|undefined;
        if(mesh.visible&&cells){
            // Cells know their place in their own frame; inside a system block that frame is the block's.
            const offset=mesh.userData.dataOffset as Vec3|undefined,placed=(p:number[])=>offset?p.map((v,i)=>v+(offset[i]??0)):p;
            const at=cells.at(index);
            return at&&{position:placed(at.position) as Vec3,corners:at.corners.map(placed),vertical:cells.vertical,graph:cells.graph,round:cells.round,ports:cells.ports?.(index).map(placed)};
        }
        // A tensor's cells, row by row: index row * cols + col, so a label's wire can point at one cell.
        const region=mesh.userData.tensorRegion as TensorRegion|undefined;
        if(mesh.visible&&region){
            if(!Number.isInteger(index)||index<0||index>=region.rows*region.cols)return null;
            const r=Math.floor(index/region.cols),c=index%region.cols;
            const corners=region.corners(r,r,c,c).map(p=>worldToData(p) as number[]);
            const position=[0,1,2].map(k=>corners.reduce((s,p)=>s+p[k]!,0)/corners.length) as Vec3;
            return {position,corners,vertical:false};
        }
    }
    return null;
}
/** A tensor's lattice: its size and where a block of its cells sits; null for anything else. */
export function objectTensorRegion(name:string):TensorRegion|null {
    const match=namedObject(name);
    if(!match)return null;
    for(const mesh of (match[1].tracker as AnchorTracker).planeMeshes??[])
        if(mesh.visible&&mesh.userData.tensorRegion)return mesh.userData.tensorRegion as TensorRegion;
    return null;
}
/** A chart's bars and points, in the order the presenter names them; null for anything else. */
export function objectChartMarks(name:string):ChartMark[]|null {
    const match=namedObject(name);
    if(!match)return null;
    for(const mesh of (match[1].tracker as AnchorTracker).planeMeshes??[])
        if(mesh.visible&&mesh.userData.chartMarks)return (mesh.userData.chartMarks as ()=>ChartMark[])();
    return null;
}
/** World-space bounds for boundary attachment; never place a wire on centre text. */
export function objectWorldCorners(name:string):Vector3[] {
    const match=namedObject(name);
    if(!match)return [];
    const tracker=match[1].tracker as AnchorTracker;
    const bounds=worldBounds(tracker);
    if(bounds.isEmpty())return [];
    return [bounds.min.x,bounds.max.x].flatMap(x=>[bounds.min.y,bounds.max.y].flatMap(y=>
        [bounds.min.z,bounds.max.z].map(z=>new THREE.Vector3(x,y,z))));
}

/** Text-only objects use their visible label boundary when they have no mesh. */
export function objectLabelElement(name:string):HTMLElement|null {
    const match=namedObject(name);
    if(!match)return null;
    const tracker=match[1].tracker as {labels?:{el:HTMLElement;forceHidden?:boolean;annotationHidden?:boolean}[]};
    return tracker.labels?.find(label=>!label.forceHidden&&!label.annotationHidden&&label.el.isConnected)?.el??null;
}
/** Stable id first; display names must be unambiguous. Hidden targets have no anchor. */
export function objectWorldAnchor(name:string):Vector3|null {
    const match=namedObject(name);
    if(!match)return null;
    const animated=state.animatedElementPos[match[0]];
    if(animated)return new THREE.Vector3(...dataToWorld(animated.pos as Vec3));
    const tracker=match[1].tracker as AnchorTracker;
    const bounds=worldBounds(tracker);
    if(!bounds.isEmpty())return bounds.getCenter(new THREE.Vector3());
    for(const node of [...tracker.lineNodes??[],...tracker.pointNodes??[],...tracker.axisLineNodes??[],...tracker.vectorLineNodes??[]]) {
        const data=node.anchorDataPosFn?.()??node.anchorDataPos??node.pivotPoints?.[0];
        if(data)return new THREE.Vector3(...dataToWorld(data as Vec3));
    }
    const label=tracker.labels?.[0];
    return label?new THREE.Vector3(...dataToWorld(label.dataPos as Vec3)):null;
}

/**
 * The visible box row of an expression label named by id, wherever it is drawn:
 * in its own box or merged into another label's box. Null for other objects.
 */
export function objectLabelRow(name:string):HTMLElement|null {
    const match=namedObject(name);
    if(!match)return null;
    const tracker=match[1].tracker as {labels?:{seq:number;annotation?:{kind:string}}[]};
    const label=tracker.labels?.find(l=>l.annotation?.kind==='label');
    if(!label)return null;
    return shownLabelRow(label.seq);
}
/**
 * The row on screen for a label's seq. A label merged into another's box keeps the rows of its own, now hidden, box,
 * with the same seq: the first in the document may be one of those, so the shown one is looked for.
 */
export function shownLabelRow(seq:number):HTMLElement|null {
    return [...document.querySelectorAll<HTMLElement>(`.annotation-row[data-label-seq="${seq}"]`)].find(row=>row.getClientRects().length)??null;
}
