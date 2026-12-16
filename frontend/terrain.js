import {surfaceSize} from './render-surface.js'

// Natural Earth 1:50m shaded relief. Sample in the same orthographic frame as D3.
// The vector map stays usable if WebGL or the texture is unavailable.
export async function terrain() {
  const layer = document.createElement('canvas')
  const gl = layer.getContext('webgl2', {antialias:false,premultipliedAlpha:false})
  if (!gl) return
  const image = new Image()
  image.src = '/relief.jpg'
  await image.decode()
  const program = gl.createProgram()
  function shader(type, source) {
    const part = gl.createShader(type)
    gl.shaderSource(part, source)
    gl.compileShader(part)
    if (!gl.getShaderParameter(part, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(part))
    gl.attachShader(program, part)
  }
  shader(gl.VERTEX_SHADER, `#version 300 es
    void main(){
      vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);
      gl_Position=vec4(p,0.,1.);
    }`)
  shader(gl.FRAGMENT_SHADER, `#version 300 es
    precision highp float;
    uniform vec3 globe;
    uniform mat3 axes;
    uniform sampler2D relief;
    uniform float detail;
    out vec4 color;
    void main(){
      vec2 p=(gl_FragCoord.xy-globe.xy)/globe.z;
      float z=1.-dot(p,p);
      if(z<=0.) discard;
      vec3 v=axes*vec3(p,sqrt(z));
      vec2 uv=vec2(.5+atan(v.y,v.x)/6.2831853,.5-asin(clamp(v.z,-1.,1.))/3.14159265);
      float shade=texture(relief,uv).r;
      if(detail>0.){
        vec2 texel=1./vec2(textureSize(relief,0));
        float nearby=.25*(
          texture(relief,uv+vec2(texel.x,0.)).r+
          texture(relief,uv-vec2(texel.x,0.)).r+
          texture(relief,uv+vec2(0.,texel.y)).r+
          texture(relief,uv-vec2(0.,texel.y)).r
        );
        shade+=detail*clamp(shade-nearby,-.04,.04);
      }
      float h=shade-.808;
      color=vec4(h>0.?vec3(.68,.83,.88):vec3(.0,.03,.07),min(.62,abs(h)*1.45));
    }`)
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program))
  gl.useProgram(program)
  gl.bindTexture(gl.TEXTURE_2D,gl.createTexture())
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE)
  gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL,gl.NONE)
  const width=Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE),image.width)
  const bitmap=await createImageBitmap(image,{resizeWidth:width,resizeHeight:width/2})
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,bitmap)
  bitmap.close()
  gl.generateMipmap(gl.TEXTURE_2D)
  const axes=gl.getUniformLocation(program,'axes'),globe=gl.getUniformLocation(program,'globe')
  const detail=gl.getUniformLocation(program,'detail')
  return (ctx,projection,cartesian,regional=false,maxDpr=Infinity)=>{
    const [x,y]=projection.translate(),r=projection.scale()
    const requested=Math.min(devicePixelRatio,regional ? 2 : 1.5,maxDpr)
    const {width:w,height:h,ratio:d}=surfaceSize(innerWidth,innerHeight,requested)
    if(layer.width!==w||layer.height!==h){
      if(layer.width!==w)layer.width=w
      if(layer.height!==h)layer.height=h
      gl.viewport(0,0,w,h)
    }
    const unit=(dx,dy)=>cartesian(projection.invert([x+dx*r,y+dy*r]))
    gl.uniformMatrix3fv(axes,false,[...unit(1,0),...unit(0,-1),...unit(0,0)])
    gl.uniform3f(globe,x*d,h-y*d,r*d)
    // Fade the extra local contrast out as the camera returns to the whole globe.
    const strength=regional ? .45*Math.min(1,Math.max(0,r/innerWidth-1)) : 0
    gl.uniform1f(detail,strength)
    gl.clear(gl.COLOR_BUFFER_BIT)
    gl.drawArrays(gl.TRIANGLES,0,3)
    ctx.drawImage(layer,0,0,innerWidth,innerHeight)
  }
}
