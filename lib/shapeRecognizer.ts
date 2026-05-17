export interface Point {
  x: number;
  y: number;
  t?: number; // timestamp if needed
}

export interface RecognitionResult {
  name: string;
  score: number; // 0.0 to 1.0
  telemetry: {
    area: number;
    perimeter: number;
    aspectRatio: number;
    centroid: Point;
    pointsCount: number;
    bounds: {
      x: number;
      y: number;
      width: number;
      height: number;
    };
  };
  perfectPoints: Point[]; // Generates perfect coordinates for redraw morphing
}

interface Template {
  name: string;
  points: Point[];
}

// Resample a path of points into N evenly spaced points
export function resample(points: Point[], n: number): Point[] {
  if (points.length === 0) return [];
  if (points.length === 1) {
    const res: Point[] = [];
    for (let i = 0; i < n; i++) res.push({ ...points[0] });
    return res;
  }

  const interval = pathLength(points) / (n - 1);
  let D = 0;
  const newPoints: Point[] = [points[0]];

  for (let i = 1; i < points.length; i++) {
    const p1 = points[i - 1];
    const p2 = points[i];
    const d = distance(p1, p2);

    if (D + d >= interval) {
      const qx = p1.x + ((interval - D) / d) * (p2.x - p1.x);
      const qy = p1.y + ((interval - D) / d) * (p2.y - p1.y);
      const q = { x: qx, y: qy };
      newPoints.push(q);
      points.splice(i, 0, q); // insert q as the next point
      D = 0;
    } else {
      D += d;
    }
  }

  // Rounding errors might result in slightly fewer points, fill up
  while (newPoints.length < n) {
    newPoints.push({ ...points[points.length - 1] });
  }
  // If we have more, slice them
  if (newPoints.length > n) {
    return newPoints.slice(0, n);
  }

  return newPoints;
}

// Calculate total length of a path
export function pathLength(points: Point[]): number {
  let d = 0;
  for (let i = 1; i < points.length; i++) {
    d += distance(points[i - 1], points[i]);
  }
  return d;
}

// Distance between two points
export function distance(p1: Point, p2: Point): number {
  const dx = p2.x - p1.x;
  const dy = p2.y - p1.y;
  return Math.sqrt(dx * dx + dy * dy);
}

// Centroid of a path
export function getCentroid(points: Point[]): Point {
  let x = 0;
  let y = 0;
  for (const p of points) {
    x += p.x;
    y += p.y;
  }
  return { x: x / points.length, y: y / points.length };
}

// Translate points to origin (0,0) or a specific center
export function translateTo(points: Point[], center: Point): Point[] {
  const c = getCentroid(points);
  return points.map((p) => ({
    x: p.x - c.x + center.x,
    y: p.y - c.y + center.y,
  }));
}

// Bounding box of a path
export function getBoundingBox(points: Point[]) {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  for (const p of points) {
    minX = Math.min(minX, p.x);
    maxX = Math.max(maxX, p.x);
    minY = Math.min(minY, p.y);
    maxY = Math.max(maxY, p.y);
  }

  return {
    x: minX,
    y: minY,
    width: maxX - minX,
    height: maxY - minY,
  };
}

// Scale path points to standard square size (bounding box = size x size)
export function scaleTo(points: Point[], size: number): Point[] {
  const box = getBoundingBox(points);
  return points.map((p) => ({
    x: p.x * (size / (box.width || 1)),
    y: p.y * (size / (box.height || 1)),
  }));
}

// Rotate a path by an angle around its centroid
export function rotateBy(points: Point[], radians: number): Point[] {
  const c = getCentroid(points);
  const cos = Math.cos(radians);
  const sin = Math.sin(radians);
  return points.map((p) => ({
    x: (p.x - c.x) * cos - (p.y - c.y) * sin + c.x,
    y: (p.x - c.x) * sin + (p.y - c.y) * cos + c.x,
  }));
}

// Average distance between two paths of equal length
function pathDistance(pts1: Point[], pts2: Point[]): number {
  let d = 0;
  for (let i = 0; i < pts1.length; i++) {
    d += distance(pts1[i], pts2[i]);
  }
  return d / pts1.length;
}

// Mathematical generation of perfect shape templates (64 points each)
function generateCircleTemplate(size: number): Point[] {
  const points: Point[] = [];
  const cx = size / 2;
  const cy = size / 2;
  const r = size / 2;
  for (let i = 0; i < 64; i++) {
    const angle = (i / 64) * Math.PI * 2;
    points.push({
      x: cx + r * Math.cos(angle),
      y: cy + r * Math.sin(angle),
    });
  }
  return points;
}

function generateSquareTemplate(size: number): Point[] {
  const points: Point[] = [];
  // 64 points total, 16 per side
  const segments = 16;
  // Top side (left to right)
  for (let i = 0; i < segments; i++) {
    points.push({ x: (i / segments) * size, y: 0 });
  }
  // Right side (top to bottom)
  for (let i = 0; i < segments; i++) {
    points.push({ x: size, y: (i / segments) * size });
  }
  // Bottom side (right to left)
  for (let i = 0; i < segments; i++) {
    points.push({ x: size - (i / segments) * size, y: size });
  }
  // Left side (bottom to top)
  for (let i = 0; i < segments; i++) {
    points.push({ x: 0, y: size - (i / segments) * size });
  }
  return points;
}

function generateTriangleTemplate(size: number): Point[] {
  const points: Point[] = [];
  // Vertices of equilateral triangle in standard orientation:
  // Top: (size/2, 0)
  // Bottom Right: (size, size * sqrt(3)/2)
  // Bottom Left: (0, size * sqrt(3)/2)
  const tx = size / 2;
  const ty = 0;
  const h = size * (Math.sqrt(3) / 2);
  const rx = size;
  const ry = h;
  const lx = 0;
  const ly = h;

  // Let's divide 64 points: 21, 21, 22 points for the 3 sides
  // Side 1: Top to Bottom Right
  for (let i = 0; i < 21; i++) {
    const t = i / 21;
    points.push({ x: tx + t * (rx - tx), y: ty + t * (ry - ty) });
  }
  // Side 2: Bottom Right to Bottom Left
  for (let i = 0; i < 21; i++) {
    const t = i / 21;
    points.push({ x: rx + t * (lx - rx), y: ry + t * (ly - ry) });
  }
  // Side 3: Bottom Left to Top
  for (let i = 0; i < 22; i++) {
    const t = i / 22;
    points.push({ x: lx + t * (tx - lx), y: ly + t * (ty - ly) });
  }
  return points;
}

function generateLineTemplate(size: number): Point[] {
  const points: Point[] = [];
  for (let i = 0; i < 64; i++) {
    points.push({ x: (i / 63) * size, y: (i / 63) * size });
  }
  return points;
}

function generateStarTemplate(size: number): Point[] {
  const points: Point[] = [];
  const cx = size / 2;
  const cy = size / 2;
  const rOuter = size / 2;
  const rInner = size / 4;
  const spikes = 5;
  const totalPoints = 64;

  // Generate a standard star outline and resample it to 64 points
  const rawPoints: Point[] = [];
  for (let i = 0; i <= spikes * 2; i++) {
    const angle = (i / (spikes * 2)) * Math.PI * 2 - Math.PI / 2;
    const r = i % 2 === 0 ? rOuter : rInner;
    rawPoints.push({
      x: cx + r * Math.cos(angle),
      y: cx + r * Math.sin(angle),
    });
  }
  return resample(rawPoints, totalPoints);
}

function generateDiamondTemplate(size: number): Point[] {
  const points: Point[] = [];
  const cx = size / 2;
  const cy = size / 2;
  // Vertices: Top (cx, 0), Right (size, cy), Bottom (cx, size), Left (0, cy)
  const t = { x: cx, y: 0 };
  const r = { x: size, y: cy };
  const b = { x: cx, y: size };
  const l = { x: 0, y: cy };

  // 16 points per side
  for (let i = 0; i < 16; i++) {
    points.push({ x: t.x + (i / 16) * (r.x - t.x), y: t.y + (i / 16) * (r.y - t.y) });
  }
  for (let i = 0; i < 16; i++) {
    points.push({ x: r.x + (i / 16) * (b.x - r.x), y: r.y + (i / 16) * (b.y - r.y) });
  }
  for (let i = 0; i < 16; i++) {
    points.push({ x: b.x + (i / 16) * (l.x - b.x), y: b.y + (i / 16) * (l.y - b.y) });
  }
  for (let i = 0; i < 16; i++) {
    points.push({ x: l.x + (i / 16) * (t.x - l.x), y: l.y + (i / 16) * (t.y - l.y) });
  }
  return points;
}

function generateArrowTemplate(size: number): Point[] {
  const points: Point[] = [];
  // Single-stroke Arrow shape: from shaft bottom to tip, then to left wing, back to tip, to right wing, back to tip
  const rawPoints: Point[] = [
    { x: size / 2, y: size },       // Bottom of shaft
    { x: size / 2, y: 0 },          // Arrow Tip
    { x: size / 4, y: size / 3 },   // Left wing
    { x: size / 2, y: 0 },          // Arrow Tip
    { x: (size * 3) / 4, y: size / 3 }, // Right wing
  ];
  return resample(rawPoints, 64);
}

// Setup static templates
const TEMPLATE_SIZE = 250;
const templates: Template[] = [
  { name: "Circle", points: scaleTo(translateTo(generateCircleTemplate(TEMPLATE_SIZE), { x: 0, y: 0 }), TEMPLATE_SIZE) },
  { name: "Square", points: scaleTo(translateTo(generateSquareTemplate(TEMPLATE_SIZE), { x: 0, y: 0 }), TEMPLATE_SIZE) },
  { name: "Triangle", points: scaleTo(translateTo(generateTriangleTemplate(TEMPLATE_SIZE), { x: 0, y: 0 }), TEMPLATE_SIZE) },
  { name: "Line", points: scaleTo(translateTo(generateLineTemplate(TEMPLATE_SIZE), { x: 0, y: 0 }), TEMPLATE_SIZE) },
  { name: "Star", points: scaleTo(translateTo(generateStarTemplate(TEMPLATE_SIZE), { x: 0, y: 0 }), TEMPLATE_SIZE) },
  { name: "Diamond", points: scaleTo(translateTo(generateDiamondTemplate(TEMPLATE_SIZE), { x: 0, y: 0 }), TEMPLATE_SIZE) },
  { name: "Arrow", points: scaleTo(translateTo(generateArrowTemplate(TEMPLATE_SIZE), { x: 0, y: 0 }), TEMPLATE_SIZE) },
];

// Recognize drawn path
export function recognize(rawPoints: Point[]): RecognitionResult {
  if (rawPoints.length < 5) {
    throw new Error("Stroke too short to analyze. Please draw a larger shape.");
  }

  // 1. Gather raw telemetry
  const bounds = getBoundingBox(rawPoints);
  const centroid = getCentroid(rawPoints);
  const perimeter = pathLength(rawPoints);
  
  // Calculate Shoelace formula Area (approximate for closed polygon)
  let area = 0;
  for (let i = 0; i < rawPoints.length; i++) {
    const p1 = rawPoints[i];
    const p2 = rawPoints[(i + 1) % rawPoints.length];
    area += p1.x * p2.y - p2.x * p1.y;
  }
  area = Math.abs(area) / 2;

  // If area is near 0 (e.g. drawn back-and-forth line), we adjust it using bounds or box
  const aspectRatio = bounds.width / (bounds.height || 1);

  // 2. Preprocess points for matching: Resample, Translate to origin, Scale to TEMPLATE_SIZE
  const resampled = resample(rawPoints, 64);
  const translated = translateTo(resampled, { x: 0, y: 0 });
  const scaled = scaleTo(translated, TEMPLATE_SIZE);

  // 3. Find best matching template
  let bestScore = -Infinity;
  let bestTemplateName = "Unknown";
  
  // Try matching directly and with reflections / slight rotation
  for (const template of templates) {
    let minDistance = pathDistance(scaled, template.points);
    
    // Check if the shape is highly linear. If start-to-end distance is near perimeter, it's a Line.
    const startPt = rawPoints[0];
    const endPt = rawPoints[rawPoints.length - 1];
    const startEndDist = distance(startPt, endPt);
    
    if (template.name === "Line") {
      // Line formula fits better if startEndDist / perimeter > 0.85
      const linearity = startEndDist / (perimeter || 1);
      if (linearity > 0.82) {
        // Boost line score
        minDistance *= 0.5;
      } else {
        // Penalize line score
        minDistance *= 2.0;
      }
    }

    if (template.name === "Arrow") {
      // Arrow is an open shape usually
      const linearity = startEndDist / (perimeter || 1);
      if (linearity < 0.7) {
        minDistance *= 0.8; // Boost
      }
    }

    // Convert distance to a 0.0 - 1.0 confidence score
    // 1.0 means perfect match (distance = 0), 0.0 means poor match (distance >= TEMPLATE_SIZE)
    const score = Math.max(0, 1 - minDistance / (TEMPLATE_SIZE * 0.5));
    if (score > bestScore) {
      bestScore = score;
      bestTemplateName = template.name;
    }
  }

  // 4. Handle Rectangle vs Square classification based on original aspect ratio
  if (bestTemplateName === "Square") {
    // If aspect ratio is skewed, classify as Rectangle
    if (aspectRatio < 0.78 || aspectRatio > 1.28) {
      bestTemplateName = "Rectangle";
      // Boost score if it was a strong Square but has clear Rect aspect ratio
      bestScore = Math.min(0.98, bestScore + 0.02);
    } else {
      bestTemplateName = "Square";
    }
  }

  // 5. Generate perfect coordinates for morph-redraw
  const perfectPoints = generatePerfectPoints(bestTemplateName, bounds, centroid);

  // Final telemetry object
  const telemetry = {
    area: Math.round(area > 10 ? area : bounds.width * bounds.height),
    perimeter: Math.round(perimeter),
    aspectRatio: parseFloat(aspectRatio.toFixed(3)),
    centroid,
    pointsCount: rawPoints.length,
    bounds: {
      x: Math.round(bounds.x),
      y: Math.round(bounds.y),
      width: Math.round(bounds.width),
      height: Math.round(bounds.height),
    },
  };

  return {
    name: bestTemplateName,
    score: parseFloat(bestScore.toFixed(3)),
    telemetry,
    perfectPoints,
  };
}

// Generate perfect vector points based on the shape and original bounding dimensions
function generatePerfectPoints(name: string, bounds: any, centroid: Point): Point[] {
  const points: Point[] = [];
  const cx = centroid.x;
  const cy = centroid.y;
  const w = bounds.width;
  const h = bounds.height;
  const count = 120; // High resolution for beautiful smooth morph redraws

  switch (name) {
    case "Circle": {
      const r = (w + h) / 4;
      for (let i = 0; i <= count; i++) {
        const theta = (i / count) * Math.PI * 2;
        points.push({ x: cx + r * Math.cos(theta), y: cy + r * Math.sin(theta) });
      }
      break;
    }
    case "Square": {
      const size = (w + h) / 2;
      const hw = size / 2;
      const pts = [
        { x: cx - hw, y: cy - hw }, // Top Left
        { x: cx + hw, y: cy - hw }, // Top Right
        { x: cx + hw, y: cy + hw }, // Bottom Right
        { x: cx - hw, y: cy + hw }, // Bottom Left
        { x: cx - hw, y: cy - hw }, // Loop back
      ];
      // Interpolate for nice morphing animation
      return interpolatePoints(pts, count);
    }
    case "Rectangle": {
      const hw = w / 2;
      const hh = h / 2;
      const pts = [
        { x: cx - hw, y: cy - hh }, // Top Left
        { x: cx + hw, y: cy - hh }, // Top Right
        { x: cx + hw, y: cy + hh }, // Bottom Right
        { x: cx - hw, y: cy + hh }, // Bottom Left
        { x: cx - hw, y: cy - hh }, // Loop back
      ];
      return interpolatePoints(pts, count);
    }
    case "Triangle": {
      // Draw standard isosceles/equilateral triangle in bounding box
      const pts = [
        { x: cx, y: cy - h / 2 },          // Top vertex
        { x: cx + w / 2, y: cy + h / 2 },  // Bottom Right
        { x: cx - w / 2, y: cy + h / 2 },  // Bottom Left
        { x: cx, y: cy - h / 2 },          // Loop back
      ];
      return interpolatePoints(pts, count);
    }
    case "Diamond": {
      const pts = [
        { x: cx, y: cy - h / 2 }, // Top
        { x: cx + w / 2, y: cy }, // Right
        { x: cx, y: cy + h / 2 }, // Bottom
        { x: cx - w / 2, y: cy }, // Left
        { x: cx, y: cy - h / 2 }, // Loop back
      ];
      return interpolatePoints(pts, count);
    }
    case "Line": {
      // Perfect straight line from bounding start to end
      const pts = [
        { x: bounds.x, y: bounds.y },
        { x: bounds.x + w, y: bounds.y + h },
      ];
      return interpolatePoints(pts, count);
    }
    case "Star": {
      const rOuter = (w + h) / 4;
      const rInner = rOuter / 2.2;
      const spikes = 5;
      for (let i = 0; i <= spikes * 2; i++) {
        const theta = (i / (spikes * 2)) * Math.PI * 2 - Math.PI / 2;
        const r = i % 2 === 0 ? rOuter : rInner;
        points.push({ x: cx + r * Math.cos(theta), y: cy + r * Math.sin(theta) });
      }
      return interpolatePoints(points, count);
    }
    case "Arrow": {
      const pts = [
        { x: cx, y: cy + h / 2 },           // Bottom shaft
        { x: cx, y: cy - h / 2 },           // Tip
        { x: cx - w / 4, y: cy - h / 6 },   // Left wing
        { x: cx, y: cy - h / 2 },           // Tip
        { x: cx + w / 4, y: cy - h / 6 },   // Right wing
      ];
      return interpolatePoints(pts, count);
    }
    default: {
      // Unknown fallback: just return original bounding box bounds
      const pts = [
        { x: bounds.x, y: bounds.y },
        { x: bounds.x + w, y: bounds.y },
        { x: bounds.x + w, y: bounds.y + h },
        { x: bounds.x, y: bounds.y + h },
        { x: bounds.x, y: bounds.y },
      ];
      return interpolatePoints(pts, count);
    }
  }

  return points;
}

// Linear interpolation to make nice fluid lines for vector redraw animations
function interpolatePoints(pts: Point[], targetCount: number): Point[] {
  const result: Point[] = [];
  if (pts.length < 2) return pts;
  
  const totalSegments = pts.length - 1;
  const ptsPerSegment = Math.floor(targetCount / totalSegments);
  
  for (let i = 0; i < totalSegments; i++) {
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const currentSegmentPoints = (i === totalSegments - 1) 
      ? targetCount - result.length // fill all remaining slots in the last segment
      : ptsPerSegment;
      
    for (let j = 0; j < currentSegmentPoints; j++) {
      const t = j / currentSegmentPoints;
      result.push({
        x: p1.x + t * (p2.x - p1.x),
        y: p1.y + t * (p2.y - p1.y),
      });
    }
  }
  
  // Ensure the very last point matches the end point
  result.push(pts[pts.length - 1]);
  return result;
}
