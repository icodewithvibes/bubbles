// Soft, springy things that hang off your face (Santa's beard and hat). Each is a grid of
// points. Stiff points stick to the face; the looser ones are pulled along by springs, so
// they lag, swing past, wobble and settle, and neighbours drag each other like real cloth.

export class SoftMesh {
  readonly cols: number
  readonly rows: number
  readonly x: Float32Array
  readonly y: Float32Array
  /** Texture position (0..1) of each point, and how loose it is (0 stuck .. 1 free). */
  readonly uv: Float32Array
  readonly flex: Float32Array
  readonly triangles: Uint16Array
  private vx: Float32Array
  private vy: Float32Array
  private tx: Float32Array
  private ty: Float32Array
  private placed = false

  constructor(cols: number, rows: number, flex: (u: number, v: number) => number) {
    this.cols = cols
    this.rows = rows
    const n = cols * rows
    this.x = new Float32Array(n)
    this.y = new Float32Array(n)
    this.vx = new Float32Array(n)
    this.vy = new Float32Array(n)
    this.tx = new Float32Array(n)
    this.ty = new Float32Array(n)
    this.flex = new Float32Array(n)
    this.uv = new Float32Array(n * 2)
    for (let i = 0; i < n; i++) {
      const u = (i % cols) / (cols - 1)
      const v = Math.floor(i / cols) / (rows - 1)
      this.uv[i * 2] = u
      this.uv[i * 2 + 1] = v
      this.flex[i] = flex(u, v)
    }
    const tri: number[] = []
    for (let r = 0; r < rows - 1; r++)
      for (let c = 0; c < cols - 1; c++) {
        const a = r * cols + c
        tri.push(a, a + 1, a + cols, a + 1, a + cols + 1, a + cols)
      }
    this.triangles = new Uint16Array(tri)
  }

  /**
   * Move `dt` seconds. `place` says where each point would sit if nothing moved, `size` is the
   * face width (nothing strays further than a fraction of it), `wind` a gentle sideways push.
   */
  step(dt: number, size: number, place: (i: number) => [number, number], wind = 0) {
    const { x, y, vx, vy, tx, ty, flex, cols, rows } = this
    const n = x.length
    for (let i = 0; i < n; i++) [tx[i], ty[i]] = place(i)
    if (!this.placed) {
      x.set(tx)
      y.set(ty)
      this.placed = true
      return
    }
    // Small fixed steps keep the springs steady however slow the screen is.
    const steps = Math.max(1, Math.min(10, Math.ceil(dt * 150)))
    const h = dt / steps
    for (let s = 0; s < steps; s++) {
      for (let i = 0; i < n; i++) {
        const f = flex[i]
        if (f < 0.02) {
          x[i] = tx[i]
          y[i] = ty[i]
          vx[i] = vy[i] = 0
          continue
        }
        const w = 36 - 27.5 * f
        const damp = 2 * (0.62 - 0.44 * f) * w
        const c = i % cols
        const r = (i / cols) | 0
        // How far the neighbours have been pulled out of place, compared with this point.
        let nx = 0
        let ny = 0
        let k = 0
        const pull = (j: number) => {
          nx += x[j] - tx[j]
          ny += y[j] - ty[j]
          k++
        }
        if (c) pull(i - 1)
        if (c < cols - 1) pull(i + 1)
        if (r) pull(i - cols)
        if (r < rows - 1) pull(i + cols)
        const dx = x[i] - tx[i]
        const dy = y[i] - ty[i]
        vx[i] += (-w * w * dx - damp * vx[i] + 420 * (nx / k - dx) + wind * f * f * size) * h
        vy[i] += (-w * w * dy - damp * vy[i] + 420 * (ny / k - dy)) * h
        x[i] += vx[i] * h
        y[i] += vy[i] * h
      }
    }
    for (let i = 0; i < n; i++) {
      const dx = x[i] - tx[i]
      const dy = y[i] - ty[i]
      const max = size * 0.5 * flex[i]
      const d = Math.hypot(dx, dy)
      if (d > max && d > 0) {
        x[i] = tx[i] + (dx / d) * max
        y[i] = ty[i] + (dy / d) * max
        vx[i] *= 0.5
        vy[i] *= 0.5
      }
    }
  }
}

type Art = CanvasImageSource & TexImageSource & { width: number; height: number }
type Ctx = CanvasRenderingContext2D

/** Draws bent pictures with the graphics card. One small hidden canvas shared by everything. */
class MeshPainter {
  private canvas = document.createElement('canvas')
  private gl: WebGLRenderingContext | null
  private at = { pos: 0, uv: 0 }
  private set: Record<string, WebGLUniformLocation | null> = {}
  private buf: Record<'pos' | 'uv' | 'tri', WebGLBuffer | null> = { pos: null, uv: null, tri: null }
  private textures = new Map<Art, WebGLTexture>()

  constructor() {
    const gl = (this.gl = this.canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false }))
    if (!gl) return
    const prog = gl.createProgram()!
    const add = (type: number, src: string) => {
      const s = gl.createShader(type)!
      gl.shaderSource(s, src)
      gl.compileShader(s)
      gl.attachShader(prog, s)
    }
    add(gl.VERTEX_SHADER, 'attribute vec2 p;attribute vec2 t;uniform vec4 view;varying vec2 v;void main(){v=t;gl_Position=vec4((p.x-view.x)*view.z-1.,1.-(p.y-view.y)*view.w,0.,1.);}')
    add(gl.FRAGMENT_SHADER, 'precision mediump float;varying vec2 v;uniform sampler2D art;uniform vec3 light;void main(){vec4 c=texture2D(art,v);gl_FragColor=vec4(min(c.rgb*light,vec3(c.a)),c.a);}')
    gl.linkProgram(prog)
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      this.gl = null
      return
    }
    gl.useProgram(prog)
    this.at = { pos: gl.getAttribLocation(prog, 'p'), uv: gl.getAttribLocation(prog, 't') }
    for (const u of ['view', 'light', 'art']) this.set[u] = gl.getUniformLocation(prog, u)
    this.buf = { pos: gl.createBuffer(), uv: gl.createBuffer(), tri: gl.createBuffer() }
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true)
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
  }

  /** `scale` turns mesh units into ctx pixels; `light` tints the art to match the room. */
  draw(ctx: Ctx, art: Art, m: SoftMesh, scale: number, light: [number, number, number]): boolean {
    const gl = this.gl
    if (!gl || gl.isContextLost()) return false
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
    for (let i = 0; i < m.x.length; i++) {
      x0 = Math.min(x0, m.x[i])
      x1 = Math.max(x1, m.x[i])
      y0 = Math.min(y0, m.y[i])
      y1 = Math.max(y1, m.y[i])
    }
    // Drawn at the size it's shown (up to the art's own detail), rounded so it rarely resizes.
    const w = (x1 - x0) * scale
    const h = (y1 - y0) * scale
    if (!(w > 2 && h > 2)) return true
    const k = Math.min(1, 1024 / Math.max(w, h))
    const cw = Math.ceil((w * k) / 64) * 64
    const ch = Math.ceil((h * k) / 64) * 64
    if (this.canvas.width < cw || this.canvas.height < ch || this.canvas.width > cw * 2.5) {
      this.canvas.width = cw
      this.canvas.height = ch
    }
    const W = this.canvas.width
    const H = this.canvas.height
    gl.viewport(0, 0, W, H)
    gl.clearColor(0, 0, 0, 0)
    gl.clear(gl.COLOR_BUFFER_BIT)
    let tex = this.textures.get(art)
    if (!tex) {
      tex = gl.createTexture()!
      this.textures.set(art, tex)
      gl.bindTexture(gl.TEXTURE_2D, tex)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, art)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    } else gl.bindTexture(gl.TEXTURE_2D, tex)
    const pos = new Float32Array(m.x.length * 2)
    for (let i = 0; i < m.x.length; i++) {
      pos[i * 2] = m.x[i]
      pos[i * 2 + 1] = m.y[i]
    }
    const px = scale * k
    gl.uniform4f(this.set.view, x0, y0, (2 * px) / W, (2 * px) / H)
    gl.uniform3f(this.set.light, ...light)
    gl.uniform1i(this.set.art, 0)
    const feed = (b: WebGLBuffer | null, at: number, data: Float32Array) => {
      gl.bindBuffer(gl.ARRAY_BUFFER, b)
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW)
      gl.enableVertexAttribArray(at)
      gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0)
    }
    feed(this.buf.pos, this.at.pos, pos)
    feed(this.buf.uv, this.at.uv, m.uv)
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.buf.tri)
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, m.triangles, gl.DYNAMIC_DRAW)
    gl.drawElements(gl.TRIANGLES, m.triangles.length, gl.UNSIGNED_SHORT, 0)
    ctx.drawImage(this.canvas, 0, 0, w * k, h * k, x0 * scale, y0 * scale, w, h)
    return true
  }
}

let painter: MeshPainter | null = null
/** Draws `art` bent to the mesh; if this device can't, draws it straight. */
export function drawMesh(ctx: Ctx, art: Art, m: SoftMesh, scale: number, light: [number, number, number]) {
  painter ??= new MeshPainter()
  if (painter.draw(ctx, art, m, scale, light)) return
  const tr = m.cols - 1
  const bl = m.cols * (m.rows - 1)
  const s = scale
  ctx.save()
  ctx.transform(((m.x[tr] - m.x[0]) * s) / art.width, ((m.y[tr] - m.y[0]) * s) / art.width, ((m.x[bl] - m.x[0]) * s) / art.height, ((m.y[bl] - m.y[0]) * s) / art.height, m.x[0] * s, m.y[0] * s)
  ctx.drawImage(art, 0, 0)
  ctx.restore()
}
