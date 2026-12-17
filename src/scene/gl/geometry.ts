import type { Model, Stage } from "../geometry/world";
import type { Resources } from "./resources";

type Volume = {
  mesh: WebGLVertexArrayObject;
  vertices: number;
  marks: WebGLBuffer;
  count: number;
  pin: Model["pin"];
};

// Static surfaces and marks are uploaded on first use. All worlds have the
// same number of marks, each a pair of vec4 attributes, in matching order.
export function geometry(resources: Resources) {
  const { gl } = resources;
  const volumes = new Map<number, Volume>();
  const pairs = new Map<number, WebGLVertexArrayObject>();
  const plates: WebGLBuffer[] = [];

  function upload(data: Float32Array) {
    const buffer = resources.buffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    return buffer;
  }

  function fill(worlds: Stage, id: number) {
    const known = volumes.get(id);
    if (known) return known;
    const data = worlds.get(id);
    if (!data) throw new Error(`Missing geometry for scene ${id}`);
    const mesh = resources.vertexArray();
    gl.bindVertexArray(mesh);
    upload(data.surfaces);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0);
    const model = {
      mesh,
      vertices: data.surfaces.length / 4,
      marks: upload(data.marks),
      count: data.marks.length / 8,
      pin: data.pin,
    };
    volumes.set(id, model);
    return model;
  }

  function plate(index: number, count: number) {
    if (!plates[index]) {
      plates[index] = resources.buffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, plates[index]);
      gl.bufferData(gl.ARRAY_BUFFER, count * 32, gl.DYNAMIC_COPY);
      gl.bindBuffer(gl.ARRAY_BUFFER, null);
    }
    return plates[index];
  }

  function seats(pair: number, a: WebGLBuffer, b: WebGLBuffer, current: number) {
    // Each ordered scene pair can use neither feedback buffer, or either one.
    const key = pair * 3 + current + 1;
    const known = pairs.get(key);
    if (known) return known;
    const vao = resources.vertexArray();
    gl.bindVertexArray(vao);
    let location = 0;
    for (const buffer of [a, b, current < 0 ? a : plates[current]]) {
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      for (let offset = 0; offset < 32; offset += 16) {
        gl.enableVertexAttribArray(location);
        gl.vertexAttribPointer(location, 4, gl.FLOAT, false, 32, offset);
        location++;
      }
    }
    pairs.set(key, vao);
    return vao;
  }

  return { fill, plate, seats };
}
