import test from 'node:test'
import assert from 'node:assert/strict'
import {constrain,makeDraggable} from '../frontend/panel-drag.js'

test('dragging respects the viewport, resize, title buttons and reset',()=>{
  let resize
  globalThis.window={innerWidth:1000,innerHeight:800,addEventListener(key,fn){if(key==='resize')resize=fn}}
  try {
    const style={removeProperty(key){delete this[key]}}
    const panel={style,getBoundingClientRect:()=>({width:354,height:490,top:100,left:620})}
    const handle={classList:{add(){},remove(){}},setPointerCapture(){}}
    makeDraggable(panel,handle)
    const event={button:0,isPrimary:true,pointerId:1,clientX:630,clientY:110,target:{closest:()=>null}}
    handle.onpointerdown({...event,target:{closest:()=>true}})
    handle.onpointermove(event)
    assert.equal(style.left,undefined)
    handle.onpointerdown(event)
    handle.onpointermove({...event,clientX:1100,clientY:900})
    assert.deepEqual([style.left,style.top],['636px','300px'])
    handle.onpointerup(event)
    handle.onpointermove(event)
    assert.equal(style.top,'300px')
    window.innerWidth=400
    window.innerHeight=600
    resize()
    assert.deepEqual([style.left,style.top],['36px','100px'])
    handle.ondblclick(event)
    assert.equal(style.left,undefined)
    assert.equal(style.top,undefined)
    assert.deepEqual(constrain(-50,-10,354,490,360,500),[3,5])
  } finally {
    delete globalThis.window
  }
})
