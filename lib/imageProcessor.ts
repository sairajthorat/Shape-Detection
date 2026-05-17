export interface DetectedShape {
  id: string;
  name: string;
  bounds: {
    x: number;
    y: number;
    width: number;
    height: number;
  };
  confidence: number;
  color: string;
  area: number;
  perimeter: number;
  circularity: number;
  aspectRatio: number;
}

export interface ImageProcessingResult {
  width: number;
  height: number;
  edgeImageData: ImageData;
  shapes: DetectedShape[];
}

// Convert RGB to grayscale and apply Sobel edge detection, then cluster shapes
export function processImage(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  edgeThreshold: number = 40,
  minClusterSize: number = 40
): ImageProcessingResult {
  const imgData = ctx.getImageData(0, 0, width, height);
  const data = imgData.data;

  // 1. Create a grayscale buffer
  const gray = new Uint8ClampedArray(width * height);
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    // Standard luminosity weights
    gray[i / 4] = 0.299 * r + 0.587 * g + 0.114 * b;
  }

  // 2. Apply Sobel operators for horizontal and vertical gradients
  // Gx = [-1 0 1; -2 0 2; -1 0 1]
  // Gy = [-1 -2 -1; 0 0 0; 1 2 1]
  const edges = new Uint8ClampedArray(width * height);
  const edgePoints: { x: number; y: number; index: number }[] = [];

  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const idx = y * width + x;

      // Sobel kernel windows
      const val00 = gray[(y - 1) * width + (x - 1)];
      const val01 = gray[(y - 1) * width + x];
      const val02 = gray[(y - 1) * width + (x + 1)];

      const val10 = gray[y * width + (x - 1)];
      const val12 = gray[y * width + (x + 1)];

      const val20 = gray[(y + 1) * width + (x - 1)];
      const val21 = gray[(y + 1) * width + x];
      const val22 = gray[(y + 1) * width + (x + 1)];

      const gx =
        -1 * val00 + 1 * val02 + -2 * val10 + 2 * val12 + -1 * val20 + 1 * val22;

      const gy =
        -1 * val00 + -2 * val01 + -1 * val02 + 1 * val20 + 2 * val21 + 1 * val22;

      const gMagnitude = Math.sqrt(gx * gx + gy * gy);

      // Binary thresholding
      if (gMagnitude > edgeThreshold) {
        edges[idx] = 255;
        // Keep a list of edge coordinates for fast clustering
        // Downsample slightly to speed up clustering
        if (x % 2 === 0 && y % 2 === 0) {
          edgePoints.push({ x, y, index: idx });
        }
      } else {
        edges[idx] = 0;
      }
    }
  }

  // 3. Cluster edge points using a grid/distance-based clustering (simplified DBSCAN)
  const visited = new Set<number>();
  const clusters: { x: number; y: number; index: number }[][] = [];
  const maxDistSq = 24 * 24; // Group points within 24 pixels

  for (const pt of edgePoints) {
    if (visited.has(pt.index)) continue;

    // Start a new cluster
    const cluster: { x: number; y: number; index: number }[] = [];
    const queue = [pt];
    visited.add(pt.index);

    let qIdx = 0;
    while (qIdx < queue.length) {
      const current = queue[qIdx++];
      cluster.push(current);

      // Check other unvisited points
      for (const other of edgePoints) {
        if (visited.has(other.index)) continue;

        const dx = other.x - current.x;
        const dy = other.y - current.y;
        const distSq = dx * dx + dy * dy;

        if (distSq <= maxDistSq) {
          visited.add(other.index);
          queue.push(other);
        }
      }
    }

    if (cluster.length >= minClusterSize) {
      clusters.push(cluster);
    }
  }

  // 4. Analyze each cluster to extract shapes
  const detectedShapes: DetectedShape[] = [];
  const palette = [
    "#3b82f6", // Blue
    "#10b981", // Emerald
    "#a855f7", // Purple
    "#f59e0b", // Amber
    "#ec4899", // Pink
    "#06b6d4", // Cyan
  ];

  clusters.forEach((cluster, cIdx) => {
    let minX = width;
    let maxX = 0;
    let minY = height;
    let maxY = 0;
    let sumX = 0;
    let sumY = 0;

    for (const pt of cluster) {
      if (pt.x < minX) minX = pt.x;
      if (pt.x > maxX) maxX = pt.x;
      if (pt.y < minY) minY = pt.y;
      if (pt.y > maxY) maxY = pt.y;
      sumX += pt.x;
      sumY += pt.y;
    }

    const bWidth = maxX - minX;
    const bHeight = maxY - minY;

    // Filter out extremely thin or micro clusters
    if (bWidth < 12 || bHeight < 12) return;

    const cx = sumX / cluster.length;
    const cy = sumY / cluster.length;

    // Calculate geometric parameters
    const perimeter = cluster.length * 2; // Rough estimate of outline
    const aspectRatio = bWidth / (bHeight || 1);

    // Calculate distance variance from centroid to measure circularity
    let totalDist = 0;
    let totalSqDist = 0;
    for (const pt of cluster) {
      const dx = pt.x - cx;
      const dy = pt.y - cy;
      const dist = Math.sqrt(dx * dx + dy * dy);
      totalDist += dist;
      totalSqDist += dist * dist;
    }
    const avgDist = totalDist / cluster.length;
    const avgSqDist = totalSqDist / cluster.length;
    // Standard deviation / average distance (coefficient of variation)
    const variance = avgSqDist - avgDist * avgDist;
    const circularity = avgDist > 0 ? Math.sqrt(variance) / avgDist : 1;

    // 5. Mathematical Classifier based on Circularity, Aspect Ratio and density
    let shapeName = "Unknown";
    let confidence = 0.5;

    // Density of bounds filling
    const bboxArea = bWidth * bHeight;
    const relativeArea = cluster.length / (bboxArea || 1);

    if (circularity < 0.12) {
      shapeName = "Circle";
      confidence = 0.95 - circularity * 2;
    } else if (aspectRatio > 0.88 && aspectRatio < 1.12 && circularity < 0.22) {
      shapeName = "Square";
      confidence = 0.88 - circularity * 1.5;
    } else if ((aspectRatio < 0.8 || aspectRatio > 1.25) && circularity < 0.22) {
      shapeName = "Rectangle";
      confidence = 0.85 - circularity * 1.5;
    } else if (circularity > 0.25 && relativeArea < 0.15) {
      shapeName = "Triangle";
      confidence = 0.78;
    } else {
      shapeName = aspectRatio > 4 || aspectRatio < 0.25 ? "Line" : "Polyline";
      confidence = 0.7;
    }

    detectedShapes.push({
      id: `shape_${cIdx}_${Date.now()}`,
      name: shapeName,
      bounds: {
        x: minX,
        y: minY,
        width: bWidth,
        height: bHeight,
      },
      confidence: parseFloat(confidence.toFixed(3)),
      color: palette[cIdx % palette.length],
      area: Math.round(bboxArea * 0.6), // Estimated closed area
      perimeter: Math.round(perimeter),
      circularity: parseFloat((1 - Math.min(1, circularity)).toFixed(3)), // 0 (distorted) to 1 (perfect circle)
      aspectRatio: parseFloat(aspectRatio.toFixed(3)),
    });
  });

  // 6. Generate the Edge Image data to render visually in the dashboard
  const edgeImgData = new ImageData(width, height);
  const edgeData = edgeImgData.data;
  for (let i = 0; i < edges.length; i++) {
    const val = edges[i];
    const idx = i * 4;
    // Glowing cyan edges: R=0, G=val, B=val, A=255
    edgeData[idx] = 20; // Slate-neon tint
    edgeData[idx + 1] = val; // Cyan green G
    edgeData[idx + 2] = val; // Cyan B
    edgeData[idx + 3] = val > 0 ? 255 : 0; // Transparent background where there is no edge!
  }

  return {
    width,
    height,
    edgeImageData: imgData, // Just return original raw data for overlay
    shapes: detectedShapes,
  };
}
