/** One state-bound stack owner; its cells reuse the array renderer. */
import { state } from '/state.js';
import { dataToWorld } from '/coords.js';
import { addLabel3D } from '/labels.js';
import { setSymbolHover, hoveredSymbols } from '/code-symbols.js';
import { renderArray } from '/objects/array.js';
import { easedLength, stackBounds } from '/objects/stack-layout.js';
import type { Element } from '/types/lesson.js';
import type { Mesh } from 'three';

const STACK_RESIZE_MS=260;

export function renderStack(el:Element,view:MathBoxNode) {
    if(el.shape && el.shape.length!==1)throw new Error('A stack needs a one-dimensional shape.');
    const lengthExpr=el.lengthExpr??String(el.shape?.[0]??el.values?.length??0);
    // arrayLayout 'horizontal': the stack lies on its side, closed on the left, pushing to the right.
    const horizontal=el.arrayLayout==='horizontal';
    // On its side the stack is a row like any array, so the array draws its title (labelSide 'left'): the same
    // text, right-aligned at the same x as the titles of the rows around it.
    const cells:Element={...el,arrayLayout:horizontal?'horizontal':'vertical',lengthExpr,showIndices:el.showIndices??false,
        label:horizontal?el.label??'stack':undefined,labelSide:horizontal?'left':el.labelSide,
        markers:[...(el.markers??[]),...(el.showTop!==true?[]:[{
            type:'step_marker' as const,indexName:'top slot',indexExpr:`(${lengthExpr}) - 1`,color:'#f1c65b',
        }])]};
    return renderArray(cells,view,(initial,origin,pitch,owner)=>{
        // Meshes and labels are created within this element's registry scope,
        // so hide/remove/dispose applies to the complete stack as one object.
        const color=el.containerColor??'#77bfae';
        const makeMesh=(opacity:number)=>{
            const material=new THREE.MeshBasicMaterial({color,transparent:true,opacity,side:THREE.DoubleSide,depthWrite:false});
            const mesh=new THREE.Mesh(new THREE.BufferGeometry(),material);
            mesh.userData.ignorePlaneOpacity=true;mesh.userData.targetOpacity=opacity;
            state.three!.scene.add(mesh);state.planeMeshes.push(mesh);
            return mesh;
        };
        const back=makeMesh(.12),base=makeMesh(.4),outline=makeMesh(.7),rails=makeMesh(.2);
        // Vertical: the title under the base (a horizontal stack's title is the array's, above).
        const title=horizontal?null:addLabel3D(el.label??'stack',[origin[0]!,origin[1]!-1.5,origin[2]!],'#b5c1cf');
        if(title){title.ownerMesh=owner;title.snapToProjection=true;}
        // The title names the stack's variable: pointing at it lights that variable in the Code panel.
        if(title&&el.id){
            const symbol=el.id;
            title.el.style.pointerEvents='auto';
            title.el.addEventListener('pointerenter',()=>setSymbolHover([symbol]));
            title.el.addEventListener('pointerleave',()=>{if(hoveredSymbols().length===1&&hoveredSymbols()[0]===symbol)setSymbolHover([]);});
            // Pointing at the variable (in the code, or at the stack) lights the title.
            // The listener lives as long as the title: it removes itself once the stack's labels are gone.
            const light=()=>{
                if(!title.el.isConnected){window.removeEventListener('algebench:symbolhover',light);return;}
                title.el.classList.toggle('array-title-symbol-hover',hoveredSymbols().includes(symbol));
            };
            window.addEventListener('algebench:symbolhover',light);
        }
        const empty=addLabel3D(el.emptyText??'empty',origin,'#8ca9a0',{cssClass:'label-3d array-cell-label'});
        empty.ownerMesh=owner;empty.snapToProjection=true;empty.el.setAttribute('aria-label','Empty stack');
        const replace=(mesh:Mesh,quads:number[][][])=>{
            const positions:number[]=[];
            for(const q of quads)for(const i of [0,1,2,0,2,3])positions.push(...dataToWorld(q[i]! as [number,number,number]));
            const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
            mesh.geometry.dispose();mesh.geometry=geometry;
        };
        const draw=(length:number)=>{
            const b=stackBounds(length,origin,pitch,horizontal),t=.035,z=b.back;
            replace(back,[[[b.left,b.bottom,z],[b.right,b.bottom,z],[b.right,b.top,z],[b.left,b.top,z]]]);
            // The base is the closed end: the floor of an upright stack, the left wall of one on its side.
            replace(base,horizontal
                ?[[[b.left,b.bottom,z],[b.left,b.top,z],[b.left,b.top,b.front],[b.left,b.bottom,b.front]]]
                :[[[b.left,b.bottom,z],[b.right,b.bottom,z],[b.right,b.bottom,b.front],[b.left,b.bottom,b.front]]]);
            // Thin planar strips make a U; the open side (top, or right on its side) is where items push and pop.
            const rect=(left:number,bottom:number,right:number,top:number)=>[[left,bottom,z+.005],[right,bottom,z+.005],[right,top,z+.005],[left,top,z+.005]];
            replace(outline,horizontal
                ?[rect(b.left,b.bottom,b.left+t,b.top),rect(b.left,b.bottom,b.right,b.bottom+t),rect(b.left,b.top-t,b.right,b.top)]
                :[rect(b.left,b.bottom,b.left+t,b.top),rect(b.right-t,b.bottom,b.right,b.top),rect(b.left,b.bottom,b.right,b.bottom+t)]);
            // The guard rails: a clear slab along each long side, so the cells sit in a channel as the view turns.
            const slab=(x0:number,y0:number,x1:number,y1:number):number[][][]=>[
                [[x0,y0,z],[x0,y1,z],[x0,y1,b.front],[x0,y0,b.front]],[[x1,y0,z],[x1,y1,z],[x1,y1,b.front],[x1,y0,b.front]],
                [[x0,y0,z],[x1,y0,z],[x1,y0,b.front],[x0,y0,b.front]],[[x0,y1,z],[x1,y1,z],[x1,y1,b.front],[x0,y1,b.front]],
                [[x0,y0,b.front],[x1,y0,b.front],[x1,y1,b.front],[x0,y1,b.front]]];
            const w=.05;
            replace(rails,horizontal
                ?[...slab(b.left,b.bottom-w,b.right,b.bottom),...slab(b.left,b.top,b.right,b.top+w)]
                :[...slab(b.left-w,b.bottom,b.left,b.top),...slab(b.right,b.bottom,b.right+w,b.top)]);
        };
        // A push or pop grows or shrinks the container smoothly, from wherever it is now.
        let target=-1,shown=-1,frame=0;
        const resize=(length:number)=>{
            if(length===target)return;
            const from=shown,start=performance.now();target=length;
            empty.forceHidden=length!==0;
            // Scene fades also write opacity; remove the empty caption from
            // layout until the next empty state so a fade cannot reveal it.
            empty.collapsed=length!==0;
            empty.el.style.display=length===0?'':'none';
            cancelAnimationFrame(frame);
            if(from<0){shown=length;draw(length);return;}
            const tick=(now:number)=>{
                if(!empty.el.isConnected)return;
                const t=Math.min(1,Math.max(0,(now-start)/STACK_RESIZE_MS));
                shown=easedLength(from,length,t);draw(shown);
                if(t<1)frame=requestAnimationFrame(tick);
            };
            frame=requestAnimationFrame(tick);
        };
        // A pop: a speech bubble above the cell it left from says what left, until the run moves on.
        const bubble=addLabel3D('',origin,undefined,{cssClass:'label-3d stack-pop'});
        bubble.ownerMesh=owner;bubble.snapToProjection=true;bubble.forceHidden=true;
        const removed=(popped:{at:number[];text:string}|null)=>{
            bubble.forceHidden=!popped;bubble.el.style.display=popped?'':'none';
            if(!popped){bubble.el.replaceChildren();return;}
            const say=document.createElement('span');say.className='stack-pop-bubble';say.textContent=`pop ${popped.text}`;
            // A new element, so the entrance plays again for each pop.
            bubble.el.replaceChildren(say);bubble.boxW=null;bubble.boxH=null;
            // On the cell's top edge, so the tail touches the cell at any zoom.
            const [x,y,z]=popped.at as [number,number,number];
            bubble.dataPos=[x,y+pitch*.5,z];
        };
        removed(null);
        resize(initial);return {resize,removed};
    });
}
