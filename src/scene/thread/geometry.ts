import { BufferAttribute, BufferGeometry } from "three";
import { ConstructionResources } from "../construction";

function hashUnit(value: number, salt: number): number {
  const hashed = Math.sin((value + 1) * (salt + 17) * 12.9898) * 43758.5453;
  return hashed - Math.floor(hashed);
}
function setRibbonAttributes(geometry: BufferGeometry, strands: number, samples: number): void {
  const count = strands * samples * 2;
  const position = new Float32Array(count * 3);
  const sample = new Float32Array(count);
  const row = new Float32Array(count);
  const delay = new Float32Array(count);
  const rank = new Float32Array(count);

  let vertex = 0;
  for (let strand = 0; strand < strands; strand += 1) {
    const strandDelay = hashUnit(strand, 19);
    for (let sampleIndex = 0; sampleIndex < samples; sampleIndex += 1) {
      for (let edge = 0; edge < 2; edge += 1) {
        sample[vertex] = sampleIndex;
        row[vertex] = strand * 2 + edge;
        delay[vertex] = strandDelay * 0.7 + (sampleIndex / (samples - 1)) * 0.3;
        rank[vertex] = hashUnit(vertex, 47);
        vertex += 1;
      }
    }
  }

  geometry.setAttribute("position", new BufferAttribute(position, 3));
  geometry.setAttribute("aSample", new BufferAttribute(sample, 1));
  geometry.setAttribute("aRow", new BufferAttribute(row, 1));
  geometry.setAttribute("aDelay", new BufferAttribute(delay, 1));
  geometry.setAttribute("aRank", new BufferAttribute(rank, 1));
}

function buildSurfaceGeometry(strands: number, samples: number): BufferGeometry {
  const geometry = new BufferGeometry();
  try {
    setRibbonAttributes(geometry, strands, samples);
    const indices: number[] = [];
    for (let strand = 0; strand < strands; strand += 1) {
      const start = strand * samples * 2;
      for (let sample = 0; sample < samples - 1; sample += 1) {
        const left = start + sample * 2;
        const right = left + 1;
        const nextLeft = left + 2;
        const nextRight = right + 2;
        indices.push(left, nextLeft, right, right, nextLeft, nextRight);
      }
    }
    geometry.setIndex(indices);
    return geometry;
  } catch (error) {
    geometry.dispose();
    throw error;
  }
}

// Non-indexed segment pairs: each wire vertex carries its own texel coords AND
// its partner's, so the vertex shader can measure the whole segment on screen
// and collapse overlong ones (scrambled/travelling particles) into degenerates.
// Same segment topology as the old indexed layout; ranks/delays keep the
// original shared-vertex values so the rank culling pattern is unchanged.
function buildWireGeometry(strands: number, samples: number): BufferGeometry {
  const segments: [number, number, number, number][] = [];
  for (let strand = 0; strand < strands; strand += 1) {
    const left = strand * 2;
    const right = left + 1;
    for (let sample = 0; sample < samples - 1; sample += 1) {
      segments.push([sample, left, sample + 1, left]);
      segments.push([sample, right, sample + 1, right]);
      if (sample % 8 === 0) segments.push([sample, left, sample, right]);
    }
  }
  const count = segments.length * 2;
  const position = new Float32Array(count * 3);
  const sample = new Float32Array(count);
  const row = new Float32Array(count);
  const delay = new Float32Array(count);
  const rank = new Float32Array(count);
  const partnerSample = new Float32Array(count);
  const partnerRow = new Float32Array(count);
  const partnerDelay = new Float32Array(count);
  const vertexDelay = (sampleIndex: number, rowIndex: number): number =>
    hashUnit(Math.floor(rowIndex / 2), 19) * 0.7 + (sampleIndex / (samples - 1)) * 0.3;
  const vertexRank = (sampleIndex: number, rowIndex: number): number => {
    const strand = Math.floor(rowIndex / 2);
    return hashUnit(strand * samples * 2 + sampleIndex * 2 + (rowIndex % 2), 47);
  };
  segments.forEach(([sampleA, rowA, sampleB, rowB], segmentIndex) => {
    const a = segmentIndex * 2;
    const b = a + 1;
    sample[a] = sampleA;
    row[a] = rowA;
    delay[a] = vertexDelay(sampleA, rowA);
    rank[a] = vertexRank(sampleA, rowA);
    partnerSample[a] = sampleB;
    partnerRow[a] = rowB;
    partnerDelay[a] = vertexDelay(sampleB, rowB);
    sample[b] = sampleB;
    row[b] = rowB;
    delay[b] = vertexDelay(sampleB, rowB);
    rank[b] = vertexRank(sampleB, rowB);
    partnerSample[b] = sampleA;
    partnerRow[b] = rowA;
    partnerDelay[b] = vertexDelay(sampleA, rowA);
  });
  const geometry = new BufferGeometry();
  try {
    geometry.setAttribute("position", new BufferAttribute(position, 3));
    geometry.setAttribute("aSample", new BufferAttribute(sample, 1));
    geometry.setAttribute("aRow", new BufferAttribute(row, 1));
    geometry.setAttribute("aDelay", new BufferAttribute(delay, 1));
    geometry.setAttribute("aRank", new BufferAttribute(rank, 1));
    geometry.setAttribute("aPartnerSample", new BufferAttribute(partnerSample, 1));
    geometry.setAttribute("aPartnerRow", new BufferAttribute(partnerRow, 1));
    geometry.setAttribute("aPartnerDelay", new BufferAttribute(partnerDelay, 1));
    return geometry;
  } catch (error) {
    geometry.dispose();
    throw error;
  }
}

function buildPointGeometry(strands: number, samples: number): BufferGeometry {
  const geometry = new BufferGeometry();
  const count = strands * samples;
  const position = new Float32Array(count * 3);
  const sample = new Float32Array(count);
  const strand = new Float32Array(count);
  const delay = new Float32Array(count);
  const rank = new Float32Array(count);
  const scale = new Float32Array(count);

  let vertex = 0;
  for (let strandIndex = 0; strandIndex < strands; strandIndex += 1) {
    const strandDelay = hashUnit(strandIndex, 19);
    for (let sampleIndex = 0; sampleIndex < samples; sampleIndex += 1) {
      sample[vertex] = sampleIndex;
      strand[vertex] = strandIndex;
      delay[vertex] = strandDelay * 0.7 + (sampleIndex / (samples - 1)) * 0.3;
      rank[vertex] = hashUnit(vertex, 47);
      scale[vertex] = 0.88 + hashUnit(vertex, 71) * 0.24;
      vertex += 1;
    }
  }

  try {
    geometry.setAttribute("position", new BufferAttribute(position, 3));
    geometry.setAttribute("aSample", new BufferAttribute(sample, 1));
    geometry.setAttribute("aStrand", new BufferAttribute(strand, 1));
    geometry.setAttribute("aDelay", new BufferAttribute(delay, 1));
    geometry.setAttribute("aRank", new BufferAttribute(rank, 1));
    geometry.setAttribute("aScale", new BufferAttribute(scale, 1));
    return geometry;
  } catch (error) {
    geometry.dispose();
    throw error;
  }
}


type ThreadGeometryResources = {
  readonly surfaceGeometry: BufferGeometry;
  readonly wireGeometry: BufferGeometry;
  readonly pointGeometry: BufferGeometry;
};
export function createThreadGeometry(strands: number, samples: number): ThreadGeometryResources {
  const resources = new ConstructionResources();
  try {
    const surfaceGeometry = resources.own(buildSurfaceGeometry(strands, samples));
    const wireGeometry = resources.own(buildWireGeometry(strands, samples));
    const pointGeometry = resources.own(buildPointGeometry(strands, samples));
    resources.release();
    return { surfaceGeometry, wireGeometry, pointGeometry };
  } catch (error) {
    resources.rollback();
    throw error;
  }
}
