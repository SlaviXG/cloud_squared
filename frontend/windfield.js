import {surfaceSize} from './render-surface.js'

// ERA5 wind speed under the trails. Sampled per pixel in the same orthographic frame
// as D3 and blended between hourly snapshots. Display only: the solver reads the NetCDF.

// Speed colour stops in m/s, chosen away from the 850 hPa orange and 700 hPa cyan trails.
export const SPEED_STOPS = [
  [0, [10, 20, 70], .05],
  [4, [25, 70, 190], .38],
  [10, [95, 70, 235], .6],
  [17, [180, 70, 225], .72],
  [25, [240, 100, 190], .8],
  [34, [255, 215, 240], .88],]

export async function windField(header, buffer) {
  const layer = document.createElement('canvas')
  const gl = layer.getContext('webgl2', {antialias:false, premultipliedAlpha:false})
  if (!gl) return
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
  const stops = SPEED_STOPS.map(([s, [r, g, b], a]) =>
    `vec4(${(r / 255).toFixed(3)},${(g / 255).toFixed(3)},${(b / 255).toFixed(3)},${a.toFixed(3)})`)
  const speeds = SPEED_STOPS.map(([s]) => s.toFixed(1))
  shader(gl.FRAGMENT_SHADER, `#version 300 es
    precision highp float;
    precision highp sampler2DArray;
    uniform vec3 globe;
    uniform mat3 axes;
    uniform sampler2DArray wind;
    uniform vec4 bounds;
    uniform vec3 frame;
    uniform float scale;
    uniform float opacity;
    out vec4 color;
    const vec4 stops[${stops.length}]=vec4[](${stops.join(',')});
    const float speeds[${speeds.length}]=float[](${speeds.join(',')});
    vec4 palette(float s){
      for(int i=1;i<${stops.length};i++){
        if(s<speeds[i]) return mix(stops[i-1],stops[i],(s-speeds[i-1])/(speeds[i]-speeds[i-1]));
      }
      return stops[${stops.length - 1}];
    }
    void main(){
      vec2 p=(gl_FragCoord.xy-globe.xy)/globe.z;
      float z=1.-dot(p,p);
      if(z<=0.) discard;
      vec3 v=axes*vec3(p,sqrt(z));
      float lon=degrees(atan(v.y,v.x)), lat=degrees(asin(clamp(v.z,-1.,1.)));
      vec2 uv=vec2((lon-bounds.x)/(bounds.z-bounds.x),(bounds.w-lat)/(bounds.w-bounds.y));
      if(any(lessThan(uv,vec2(0.)))||any(greaterThan(uv,vec2(1.)))) discard;
      vec2 a=texture(wind,vec3(uv,frame.x)).rg, b=texture(wind,vec3(uv,frame.y)).rg;
      float s=length(mix(a,b,frame.z))*scale;
      vec4 c=palette(s);
      // Fade the last degree inside the crop so the data edge does not read as a front.
      vec2 edge=min(uv,1.-uv)*vec2(bounds.z-bounds.x,bounds.w-bounds.y);
      c.a*=opacity*smoothstep(0.,1.5,min(edge.x,edge.y));
      color=c;
    }`)
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program))
  gl.useProgram(program)
  const {nx, ny, levels_hpa, times_utc} = header
  const depth = levels_hpa.length * times_utc.length
  if (buffer.byteLength !== nx * ny * depth * 2) throw Error('Wind grid size does not match its header.')
  gl.bindTexture(gl.TEXTURE_2D_ARRAY, gl.createTexture())
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1)
  gl.texImage3D(gl.TEXTURE_2D_ARRAY, 0, gl.RG8_SNORM, nx, ny, depth, 0, gl.RG, gl.BYTE, new Int8Array(buffer))
  for (const [key, value] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
    [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]])
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, key, value)
  const at = name => gl.getUniformLocation(program, name)
  const axes = at('axes'), globe = at('globe'), frame = at('frame'), alpha = at('opacity')
  gl.uniform4f(at('bounds'), header.west, header.south, header.east, header.north)
  // RG8_SNORM returns value/127, so scale back to m/s.
  gl.uniform1f(at('scale'), 127 * header.scale_ms)
  gl.enable(gl.BLEND)
  gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA)
  const start = Date.parse(header.times_utc[0])
  const last = times_utc.length - 1

  return {
    header,
    // Fractional hours since the first snapshot, clamped to the stored window.
    hourAt(date) {
      return Math.max(0, Math.min(last, (date - start) / 3600000))
    },
    draw(ctx, projection, cartesian, {level = 850, date, opacity = 1, maxDpr = Infinity}) {
      const index = levels_hpa.indexOf(level)
      if (index < 0 || !date) return
      const hour = this.hourAt(date)
      const lo = Math.floor(hour), hi = Math.min(last, lo + 1)
      const [x, y] = projection.translate(), r = projection.scale()
      const requested = Math.min(devicePixelRatio, 1.5, maxDpr)
      const {width: w, height: h, ratio: d} = surfaceSize(innerWidth, innerHeight, requested)
      if (layer.width !== w || layer.height !== h) {
        if (layer.width !== w) layer.width = w
        if (layer.height !== h) layer.height = h
        gl.viewport(0, 0, w, h)
      }
      const unit = (dx, dy) => cartesian(projection.invert([x + dx * r, y + dy * r]))
      gl.uniformMatrix3fv(axes, false, [...unit(1, 0), ...unit(0, -1), ...unit(0, 0)])
      gl.uniform3f(globe, x * d, h - y * d, r * d)
      const layerBase = index * times_utc.length
      gl.uniform3f(frame, layerBase + lo, layerBase + hi, hour - lo)
      gl.uniform1f(alpha, opacity)
      gl.clearColor(0, 0, 0, 0)
      gl.clear(gl.COLOR_BUFFER_BIT)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
      ctx.drawImage(layer, 0, 0, innerWidth, innerHeight)
    },
  }
}
