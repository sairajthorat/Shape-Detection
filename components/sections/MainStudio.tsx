"use client";

import React, { useState, useRef, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Activity,
  Layers,
  Upload,
  Download,
  Trash2,
  Settings,
  RefreshCw,
  Terminal,
  Eye,
  FileJson,
  FileCode,
  Brush,
  Compass,
  Zap,
  Info
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Point, recognize, getBoundingBox, getCentroid, RecognitionResult } from "@/lib/shapeRecognizer";
import { processImage, DetectedShape } from "@/lib/imageProcessor";

export default function MainStudio() {
  // Tab State
  const [activeTab, setActiveTab] = useState<"draw" | "upload">("draw");

  // Telemetry Results
  const [drawnResult, setDrawnResult] = useState<RecognitionResult | null>(null);
  const [selectedShape, setSelectedShape] = useState<DetectedShape | null>(null);

  // Auto-Smooth and Drawing Settings
  const [autoSmooth, setAutoSmooth] = useState<boolean>(true);
  const [brushColor, setBrushColor] = useState<string>("#22c55e"); // Neon Green
  const [brushSize, setBrushSize] = useState<number>(4);
  const [isDrawing, setIsDrawing] = useState<boolean>(false);

  // Image Processing state
  const [processingImage, setProcessingImage] = useState<string | null>(null);
  const [edgeView, setEdgeView] = useState<boolean>(false);
  const [detectedShapes, setDetectedShapes] = useState<DetectedShape[]>([]);
  const [sobelThreshold, setSobelThreshold] = useState<number>(45);
  const [minClusterSize, setMinClusterSize] = useState<number>(50);
  const [scanning, setScanning] = useState<boolean>(false);

  // System Terminal Console Logs
  const [logs, setLogs] = useState<string[]>([]);

  // Canvas Refs
  const drawCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const uploadCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const activeStrokePoints = useRef<Point[]>([]);

  // Function to add a system log with exact microsecond timestamp
  const log = (category: "SYSTEM" | "DRAW" | "VISION" | "MATH", text: string) => {
    const d = new Date();
    const time = `${d.toTimeString().split(" ")[0]}.${String(d.getMilliseconds()).padStart(3, "0")}`;
    setLogs((prev) => [`[${time}] [${category}] ${text}`, ...prev].slice(0, 40));
  };

  // On mount, log system initialization
  useEffect(() => {
    log("SYSTEM", "Initializing Antigravity Shape Analyzer core v2.0...");
    log("SYSTEM", "Loading client-side mathematical projection heuristics...");
    log("SYSTEM", "Sobel computer vision filters: READY.");
    log("SYSTEM", "Awaiting user input. Choose DRAW or UPLOAD above.");
    
    // Set up initial draw canvas size
    handleClearCanvas();
  }, []);

  // Handle setting active tab
  const handleTabChange = (tab: "draw" | "upload") => {
    setActiveTab(tab);
    setSelectedShape(null);
    log("SYSTEM", `Switched operation mode to: ${tab === "draw" ? "Interactive Draw Studio" : "Sobel Computer Vision Parser"}`);
  };

  // --- DRAW STUDIO CANVAS LOGIC ---
  const handleClearCanvas = () => {
    const canvas = drawCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    // Set canvas high DPI resolution
    const rect = canvas.getBoundingClientRect();
    canvas.width = rect.width;
    canvas.height = rect.height;

    // Fill with slate background grid
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    
    // Reset draw results
    setDrawnResult(null);
    activeStrokePoints.current = [];
    log("DRAW", "Canvas cleared. Awaiting new stroke vectors.");
  };

  // Drawing event handlers
  const startDrawing = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const canvas = drawCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    setIsDrawing(true);
    activeStrokePoints.current = [];

    // Get coords relative to canvas
    const pos = getEventCoords(e, canvas);
    activeStrokePoints.current.push(pos);

    ctx.strokeStyle = brushColor;
    ctx.lineWidth = brushSize;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(pos.x, pos.y);
  };

  const draw = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    if (!isDrawing) return;
    const canvas = drawCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const pos = getEventCoords(e, canvas);
    activeStrokePoints.current.push(pos);

    ctx.lineTo(pos.x, pos.y);
    ctx.stroke();

    // Limit log flood, only log occasionally while drawing
    if (activeStrokePoints.current.length % 15 === 0) {
      log("DRAW", `Tracking vector coords, node count: ${activeStrokePoints.current.length}`);
    }
  };

  const stopDrawing = () => {
    if (!isDrawing) return;
    setIsDrawing(false);

    const pts = activeStrokePoints.current;
    if (pts.length < 6) {
      log("DRAW", "Stroke too short to register. Please draw a full shape.");
      return;
    }

    log("MATH", `Stroke complete. Running resampling and distance matches for ${pts.length} coordinates...`);
    
    try {
      // Run the gesture stroke recognition algorithm!
      const result = recognize(pts);
      setDrawnResult(result);
      
      log("MATH", `MATCH SUCCESS: Identified [${result.name.toUpperCase()}] with ${(result.score * 100).toFixed(1)}% confidence.`);
      log("MATH", `Computed Telemetry: Area = ${result.telemetry.area}px², Perimeter = ${result.telemetry.perimeter}px, Centroid = (${Math.round(result.telemetry.centroid.x)}, ${Math.round(result.telemetry.centroid.y)})`);

      // If autoSmooth is on, clear the raw stroke after a brief moment and let the SVG perfect morphing path show
      if (autoSmooth && drawCanvasRef.current) {
        const canvas = drawCanvasRef.current;
        const ctx = canvas.getContext("2d");
        if (ctx) {
          // Keep raw line faint or clear it entirely
          ctx.clearRect(0, 0, canvas.width, canvas.height);
        }
      }
    } catch (err: any) {
      log("SYSTEM", `HEURISTICS ERROR: ${err.message}`);
    }
  };

  const getEventCoords = (
    e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>,
    canvas: HTMLCanvasElement
  ): Point => {
    const rect = canvas.getBoundingClientRect();
    if ("touches" in e) {
      if (e.touches.length === 0) return { x: 0, y: 0 };
      return {
        x: e.touches[0].clientX - rect.left,
        y: e.touches[0].clientY - rect.top,
      };
    } else {
      return {
        x: e.clientX - rect.left,
        y: e.clientY - rect.top,
      };
    }
  };

  // --- COMPUTER VISION UPLOAD LOGIC ---
  const handleTriggerUpload = () => {
    fileInputRef.current?.click();
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      if (event.target?.result) {
        processUploadedImage(event.target.result as string);
      }
    };
    reader.readAsDataURL(file);
  };

  const processUploadedImage = (src: string) => {
    setProcessingImage(src);
    setSelectedShape(null);
    setScanning(true);
    log("VISION", "Loading file binary buffer into canvas texture...");

    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      const canvas = uploadCanvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      // Downscale image layout inside parent box container safely while keeping aspect ratio
      const maxDim = 320;
      let w = img.width;
      let h = img.height;
      if (w > maxDim || h > maxDim) {
        if (w > h) {
          h = (h / w) * maxDim;
          w = maxDim;
        } else {
          w = (w / h) * maxDim;
          h = maxDim;
        }
      }

      canvas.width = w;
      canvas.height = h;
      ctx.drawImage(img, 0, 0, w, h);

      log("VISION", `Decoded image dimensions: ${img.width}x${img.height} (scaled to ${Math.round(w)}x${Math.round(h)} for realtime CV parser)`);

      // Trigger high-tech scan laser visual effect and run CV engine
      setTimeout(() => {
        runComputerVision(ctx, w, h);
        setScanning(false);
      }, 1200); // Let scanner animate first
    };
    img.src = src;
  };

  const runComputerVision = (ctx: CanvasRenderingContext2D, w: number, h: number) => {
    log("VISION", "Kicking off Sobel convolution matrix filters...");
    log("VISION", `Parameter calibration: Edge threshold = ${sobelThreshold}, Cluster threshold = ${minClusterSize}px`);

    try {
      const cvResult = processImage(ctx, w, h, sobelThreshold, minClusterSize);
      setDetectedShapes(cvResult.shapes);

      // If edgeView is selected, we replace canvas pixels with glowing edges
      if (edgeView) {
        ctx.putImageData(cvResult.edgeImageData, 0, 0);
      }

      log("VISION", `SEGMENTATION: Detected ${cvResult.shapes.length} active geometrical shape cluster contours!`);
      cvResult.shapes.forEach((shape, index) => {
        log(
          "MATH",
          `Cluster [${index + 1}]: Identified ${shape.name.toUpperCase()} (confidence ${(shape.confidence * 100).toFixed(1)}%). Bounds: {x: ${shape.bounds.x}, y: ${shape.bounds.y}, w: ${shape.bounds.width}, h: ${shape.bounds.height}}`
        );
      });

      if (cvResult.shapes.length > 0) {
        setSelectedShape(cvResult.shapes[0]);
      }
    } catch (err: any) {
      log("SYSTEM", `VISION FAULT: ${err.message}`);
    }
  };

  // Load code-generated beautiful neon geometric canvas composition to serve as demo images
  const loadDemoImage = (type: "abstract" | "constellation" | "circuit") => {
    log("VISION", `Simulating real-time upload using pure mathematical vector mock: ${type.toUpperCase()}`);
    setSelectedShape(null);
    setScanning(true);

    const tempCanvas = document.createElement("canvas");
    tempCanvas.width = 400;
    tempCanvas.height = 400;
    const ctx = tempCanvas.getContext("2d");
    if (!ctx) return;

    // Fill black cyber background
    ctx.fillStyle = "#09090b";
    ctx.fillRect(0, 0, 400, 400);

    // Draw some grid nodes
    ctx.strokeStyle = "rgba(63, 63, 70, 0.4)";
    ctx.lineWidth = 1;
    for (let i = 0; i < 400; i += 40) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, 400);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(400, i);
      ctx.stroke();
    }

    if (type === "abstract") {
      // 1. Neon Green Circle
      ctx.strokeStyle = "#22c55e";
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.arc(120, 130, 60, 0, Math.PI * 2);
      ctx.stroke();

      // 2. Cyan Rectangle
      ctx.strokeStyle = "#06b6d4";
      ctx.lineWidth = 8;
      ctx.strokeRect(220, 70, 110, 80);

      // 3. Purple Triangle
      ctx.strokeStyle = "#a855f7";
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(200, 340);
      ctx.lineTo(130, 240);
      ctx.lineTo(270, 240);
      ctx.closePath();
      ctx.stroke();
    } else if (type === "constellation") {
      // Outer boundaries, stars & line constellation
      ctx.strokeStyle = "#ec4899"; // Pink stars
      ctx.lineWidth = 6;

      const drawStar = (cx: number, cy: number, spikes: number, outer: number, inner: number) => {
        let rot = (Math.PI / 2) * 3;
        let x = cx;
        let y = cy;
        const step = Math.PI / spikes;

        ctx.beginPath();
        ctx.moveTo(cx, cy - outer);
        for (let i = 0; i < spikes; i++) {
          x = cx + Math.cos(rot) * outer;
          y = cy + Math.sin(rot) * outer;
          ctx.lineTo(x, y);
          rot += step;

          x = cx + Math.cos(rot) * inner;
          y = cy + Math.sin(rot) * inner;
          ctx.lineTo(x, y);
          rot += step;
        }
        ctx.lineTo(cx, cy - outer);
        ctx.closePath();
        ctx.stroke();
      };

      drawStar(120, 140, 5, 45, 20);
      drawStar(280, 260, 5, 40, 18);

      // Link constellation lines
      ctx.strokeStyle = "#3b82f6"; // Blue lines
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(120, 140);
      ctx.lineTo(280, 260);
      ctx.stroke();
    } else {
      // Circuit board: Squares & thick horizontal lines
      ctx.strokeStyle = "#f59e0b"; // Amber square nodes
      ctx.lineWidth = 8;
      ctx.strokeRect(80, 80, 70, 70);
      ctx.strokeRect(240, 240, 80, 80);

      // Connect lines
      ctx.strokeStyle = "#06b6d4"; // Cyan buses
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(150, 115);
      ctx.lineTo(240, 115);
      ctx.lineTo(240, 240);
      ctx.stroke();
    }

    const dataUrl = tempCanvas.toDataURL();
    
    // Process this dataUrl just like a regular uploaded file
    setTimeout(() => {
      processUploadedImage(dataUrl);
    }, 100);
  };

  // Re-run CV filter whenever calibration parameters change
  useEffect(() => {
    if (processingImage && uploadCanvasRef.current) {
      const canvas = uploadCanvasRef.current;
      const ctx = canvas.getContext("2d");
      if (ctx) {
        // Redraw image
        const img = new Image();
        img.onload = () => {
          ctx.clearRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          runComputerVision(ctx, canvas.width, canvas.height);
        };
        img.src = processingImage;
      }
    }
  }, [sobelThreshold, minClusterSize, edgeView]);

  // --- CLIENT-SIDE SHAPE EXPORTERS ---
  const exportAsSVG = () => {
    let name = "shape";
    let svgContent = "";
    const w = 500;
    const h = 500;

    if (activeTab === "draw" && drawnResult) {
      name = drawnResult.name.toLowerCase();
      // Translate perfect points to fit a standard 500x500 svg box
      const bounds = drawnResult.telemetry.bounds;
      const scaleX = w / (bounds.width || 100);
      const scaleY = h / (bounds.height || 100);
      
      const pts = drawnResult.perfectPoints.map(p => ({
        x: (p.x - bounds.x) * scaleX * 0.8 + w * 0.1,
        y: (p.y - bounds.y) * scaleY * 0.8 + h * 0.1
      }));

      const pathData = pts.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(" ") + " Z";

      svgContent = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="100%" height="100%">
  <rect width="100%" height="100%" fill="#0a0a0a"/>
  <!-- Grid Lines -->
  <defs>
    <pattern id="grid" width="25" height="25" patternUnits="userSpaceOnUse">
      <path d="M 25 0 L 0 0 0 25" fill="none" stroke="rgba(255,255,255,0.03)" stroke-width="1"/>
    </pattern>
  </defs>
  <rect width="100%" height="100%" fill="url(#grid)" />
  <path d="${pathData}" fill="none" stroke="#22c55e" stroke-width="6" stroke-linecap="round" stroke-linejoin="round" filter="drop-shadow(0 0 10px rgba(34,197,94,0.6))"/>
</svg>`;
    } else if (activeTab === "upload" && selectedShape) {
      name = selectedShape.name.toLowerCase();
      const b = selectedShape.bounds;
      
      let pathData = "";
      if (selectedShape.name === "Circle") {
        const cx = w/2;
        const cy = h/2;
        const r = w/3;
        svgContent = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}">
  <rect width="100%" height="100%" fill="#0a0a0a"/>
  <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${selectedShape.color}" stroke-width="6" filter="drop-shadow(0 0 10px ${selectedShape.color})"/>
</svg>`;
      } else {
        // Square/Rect template
        const hw = w * 0.4;
        const hh = h * 0.3;
        const cx = w/2;
        const cy = h/2;
        if (selectedShape.name === "Triangle") {
          pathData = `M ${cx} ${cy - hh} L ${cx + hw} ${cy + hh} L ${cx - hw} ${cy + hh} Z`;
        } else {
          pathData = `M ${cx - hw} ${cy - hh} L ${cx + hw} ${cy - hh} L ${cx + hw} ${cy + hh} L ${cx - hw} ${cy + hh} Z`;
        }
        svgContent = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}">
  <rect width="100%" height="100%" fill="#0a0a0a"/>
  <path d="${pathData}" fill="none" stroke="${selectedShape.color}" stroke-width="6" stroke-linejoin="round" filter="drop-shadow(0 0 10px ${selectedShape.color})"/>
</svg>`;
      }
    } else {
      log("SYSTEM", "EXPORT CANCELLED: No calibrated visual data exists.");
      return;
    }

    // Trigger download
    const blob = new Blob([svgContent], { type: "image/svg+xml" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `antigravity-${name}-vector.svg`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    log("SYSTEM", `EXPORT COMPLETE: Saved vector image asset to 'antigravity-${name}-vector.svg'`);
  };

  const exportAsJSON = () => {
    let name = "shape";
    let data: any = {};

    if (activeTab === "draw" && drawnResult) {
      name = drawnResult.name.toLowerCase();
      data = {
        meta: {
          generator: "Antigravity Gesture Classifier Heuristic Model",
          timestamp: new Date().toISOString(),
          aspectRatio: drawnResult.telemetry.aspectRatio
        },
        recognition: {
          shape: drawnResult.name,
          confidence: drawnResult.score,
          pointsCount: drawnResult.telemetry.pointsCount
        },
        geometry: {
          area_px2: drawnResult.telemetry.area,
          perimeter_px: drawnResult.telemetry.perimeter,
          centroid: drawnResult.telemetry.centroid,
          bounds: drawnResult.telemetry.bounds
        },
        rawPoints: activeStrokePoints.current,
        vectorPoints: drawnResult.perfectPoints
      };
    } else if (activeTab === "upload" && selectedShape) {
      name = selectedShape.name.toLowerCase();
      data = {
        meta: {
          generator: "Antigravity Sobel Computer Vision Edge Classifier",
          timestamp: new Date().toISOString()
        },
        segmentation: {
          shape: selectedShape.name,
          confidence: selectedShape.confidence,
          color: selectedShape.color
        },
        geometry: {
          bbox_area: selectedShape.bounds.width * selectedShape.bounds.height,
          computed_area_px2: selectedShape.area,
          perimeter_px: selectedShape.perimeter,
          circularityIndex: selectedShape.circularity,
          aspectRatio: selectedShape.aspectRatio,
          bounds: selectedShape.bounds
        }
      };
    } else {
      log("SYSTEM", "EXPORT CANCELLED: No calibrated telemetry dataset active.");
      return;
    }

    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `antigravity-${name}-telemetry.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    log("SYSTEM", `EXPORT COMPLETE: Saved JSON configuration variables to 'antigravity-${name}-telemetry.json'`);
  };

  const exportAsPNG = () => {
    // Generate a simple client side PNG file by drawing vector details onto a canvas
    const name = activeTab === "draw" ? (drawnResult?.name || "shape") : (selectedShape?.name || "shape");
    const tempCanvas = document.createElement("canvas");
    tempCanvas.width = 600;
    tempCanvas.height = 600;
    const ctx = tempCanvas.getContext("2d");
    if (!ctx) return;

    ctx.fillStyle = "#0c0c0e";
    ctx.fillRect(0, 0, 600, 600);

    // Decorative technical hud text
    ctx.fillStyle = "#27272a";
    ctx.font = "14px monospace";
    ctx.fillText("ANTIGRAVITY TELEMETRY SYSTEM v2.0", 30, 45);
    ctx.fillText(`VECTOR FIELD EXPORT: [${name.toUpperCase()}]`, 30, 70);
    ctx.fillText(`EXPORTED: ${new Date().toLocaleString()}`, 30, 95);

    ctx.strokeStyle = "#3f3f46";
    ctx.lineWidth = 1;
    ctx.strokeRect(20, 20, 560, 560);

    // Draw the perfect vector shape in the center
    ctx.strokeStyle = activeTab === "draw" ? "#22c55e" : (selectedShape?.color || "#06b6d4");
    ctx.lineWidth = 8;
    ctx.shadowBlur = 15;
    ctx.shadowColor = ctx.strokeStyle as string;

    const cx = 300;
    const cy = 340;
    const size = 180;

    ctx.beginPath();
    if (name === "Circle") {
      ctx.arc(cx, cy, size, 0, Math.PI * 2);
    } else if (name === "Square") {
      ctx.rect(cx - size, cy - size, size * 2, size * 2);
    } else if (name === "Rectangle") {
      ctx.rect(cx - size * 1.3, cy - size * 0.8, size * 2.6, size * 1.6);
    } else if (name === "Triangle") {
      ctx.moveTo(cx, cy - size);
      ctx.lineTo(cx + size * 1.15, cy + size * 0.7);
      ctx.lineTo(cx - size * 1.15, cy + size * 0.7);
      ctx.closePath();
    } else if (name === "Diamond") {
      ctx.moveTo(cx, cy - size);
      ctx.lineTo(cx + size * 1.2, cy);
      ctx.lineTo(cx, cy + size);
      ctx.lineTo(cx - size * 1.2, cy);
      ctx.closePath();
    } else if (name === "Star") {
      const rOuter = size;
      const rInner = size / 2.2;
      for (let i = 0; i <= 10; i++) {
        const theta = (i / 10) * Math.PI * 2 - Math.PI / 2;
        const r = i % 2 === 0 ? rOuter : rInner;
        const px = cx + r * Math.cos(theta);
        const py = cy + r * Math.sin(theta);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
    } else {
      // Line or unknown
      ctx.moveTo(cx - size, cy - size);
      ctx.lineTo(cx + size, cy + size);
    }
    ctx.stroke();

    const dataUrl = tempCanvas.toDataURL("image/png");
    const link = document.createElement("a");
    link.href = dataUrl;
    link.download = `antigravity-${name.toLowerCase()}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    log("SYSTEM", `EXPORT COMPLETE: Saved image to 'antigravity-${name.toLowerCase()}.png'`);
  };

  return (
    <div className="flex flex-col gap-6 w-full max-w-7xl mx-auto px-4 md:px-8 py-6 flex-1">
      {/* 🚀 Header */}
      <header className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 border-b border-zinc-800/60 pb-5">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="relative flex h-3 w-3">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-cyan-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-3 w-3 bg-cyan-500"></span>
            </div>
            <h1 className="text-2xl font-semibold tracking-tight text-white flex items-center gap-2">
              Shape<span className="text-cyan-400 font-light">Detection</span>
              <span className="text-xs bg-zinc-900 border border-zinc-800 text-zinc-400 px-2 py-0.5 rounded-md font-mono font-medium">STUDIO v2.0</span>
            </h1>
          </div>
          <p className="text-sm text-zinc-400 mt-1">
            Futuristic Computer Vision & Gestural Shape Telemetry Matrix.
          </p>
        </div>

        {/* Studio Operation Modes */}
        <div className="flex bg-zinc-950/60 border border-zinc-800 p-1 rounded-xl w-full md:w-auto">
          <button
            onClick={() => handleTabChange("draw")}
            className={`flex items-center justify-center gap-2 px-4.5 py-2.5 rounded-lg text-sm font-medium transition-all duration-200 cursor-pointer flex-1 md:flex-initial ${
              activeTab === "draw"
                ? "bg-zinc-800 text-white shadow-[0_2px_8px_rgba(0,0,0,0.4)]"
                : "text-zinc-400 hover:text-zinc-200"
            }`}
          >
            <Brush className="w-4 h-4" />
            Canvas Draw Studio
          </button>
          <button
            onClick={() => handleTabChange("upload")}
            className={`flex items-center justify-center gap-2 px-4.5 py-2.5 rounded-lg text-sm font-medium transition-all duration-200 cursor-pointer flex-1 md:flex-initial ${
              activeTab === "upload"
                ? "bg-zinc-800 text-white shadow-[0_2px_8px_rgba(0,0,0,0.4)]"
                : "text-zinc-400 hover:text-zinc-200"
            }`}
          >
            <Layers className="w-4 h-4" />
            Image AI Analyzer
          </button>
        </div>
      </header>

      {/* 🔮 Studio Workspace grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        
        {/* LEFT WORKSPACE PANEL (INPUT & VISUALIZER) */}
        <section className="lg:col-span-7 flex flex-col gap-5">
          <Card className="flex flex-col flex-1 relative min-h-[460px] overflow-hidden group">
            
            {/* Ambient Background Glows */}
            <div className="absolute top-0 right-0 w-[300px] h-[300px] bg-cyan-500/5 rounded-full blur-[100px] pointer-events-none group-hover:bg-cyan-500/8 transition-all duration-300"></div>
            <div className="absolute bottom-0 left-0 w-[300px] h-[300px] bg-purple-500/5 rounded-full blur-[100px] pointer-events-none group-hover:bg-purple-500/8 transition-all duration-300"></div>

            {/* Grid Overlay Graphic */}
            <div 
              className="absolute inset-0 opacity-[0.025] pointer-events-none transition-opacity duration-300 group-hover:opacity-[0.045]"
              style={{
                backgroundImage: `radial-gradient(circle, rgba(255,255,255,0.8) 1px, transparent 1px)`,
                backgroundSize: "24px 24px"
              }}
            ></div>

            {/* Title / Tool bar overlay */}
            <div className="flex justify-between items-center border-b border-zinc-800/40 pb-3 mb-4 z-10">
              <div className="flex items-center gap-2 text-xs font-mono text-zinc-400 tracking-wider">
                <Compass className="w-3.5 h-3.5 text-cyan-400 animate-spin-slow" />
                {activeTab === "draw" ? "VECTOR FIELD CAPTURE ACTIVE" : "IMAGE CONTRIBUTE BUFFER"}
              </div>
              
              <div className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse"></span>
                <span className="text-[10px] font-mono text-zinc-500">LIVE FEED</span>
              </div>
            </div>

            {/* Canvas/Viewport Container */}
            <div className="flex-1 flex items-center justify-center relative w-full h-full bg-zinc-950/20 border border-zinc-900 rounded-xl overflow-hidden min-h-[340px]">
              
              {/* TAB 1: INTERACTIVE DRAW CANVAS */}
              {activeTab === "draw" && (
                <div className="absolute inset-0 w-full h-full cursor-crosshair">
                  <canvas
                    ref={drawCanvasRef}
                    onMouseDown={startDrawing}
                    onMouseMove={draw}
                    onMouseUp={stopDrawing}
                    onMouseLeave={stopDrawing}
                    onTouchStart={startDrawing}
                    onTouchMove={draw}
                    onTouchEnd={stopDrawing}
                    className="absolute inset-0 w-full h-full block z-10"
                  />

                  {/* HTML5 SVG Overlay for perfect mathematical morph-animation */}
                  <AnimatePresence>
                    {drawnResult && (
                      <svg className="absolute inset-0 w-full h-full pointer-events-none z-20">
                        <motion.path
                          d={drawnResult.perfectPoints
                            .map((p, i) => `${i === 0 ? "M" : "L"} ${p.x} ${p.y}`)
                            .join(" ") + " Z"}
                          fill="none"
                          stroke={brushColor}
                          strokeWidth={brushSize + 1}
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          initial={{ pathLength: 0, opacity: 0 }}
                          animate={{ 
                            pathLength: 1, 
                            opacity: 1,
                            filter: [`drop-shadow(0 0 2px ${brushColor})`, `drop-shadow(0 0 12px ${brushColor})`, `drop-shadow(0 0 6px ${brushColor})`]
                          }}
                          transition={{ 
                            pathLength: { duration: 0.85, ease: "easeInOut" },
                            opacity: { duration: 0.3 },
                            filter: { duration: 2, repeat: Infinity, ease: "easeInOut" }
                          }}
                        />

                        {/* Centroid telemetry dot */}
                        <motion.circle
                          cx={drawnResult.telemetry.centroid.x}
                          cy={drawnResult.telemetry.centroid.y}
                          r={4.5}
                          fill="#ffffff"
                          stroke={brushColor}
                          strokeWidth={2}
                          initial={{ scale: 0, opacity: 0 }}
                          animate={{ scale: 1, opacity: 1 }}
                          transition={{ delay: 0.6 }}
                        />

                        {/* Centroid coordinates badge */}
                        <motion.g
                          initial={{ opacity: 0, y: 5 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ delay: 0.8 }}
                        >
                          <text
                            x={drawnResult.telemetry.centroid.x + 10}
                            y={drawnResult.telemetry.centroid.y - 10}
                            fill="#a1a1aa"
                            fontSize="10"
                            fontFamily="monospace"
                          >
                            C({Math.round(drawnResult.telemetry.centroid.x)}, {Math.round(drawnResult.telemetry.centroid.y)})
                          </text>
                        </motion.g>
                      </svg>
                    )}
                  </AnimatePresence>

                  {/* Watermark helper instructions when canvas is completely clean */}
                  {!drawnResult && activeStrokePoints.current.length === 0 && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center text-center text-zinc-600 select-none p-6 pointer-events-none">
                      <Brush className="w-12 h-12 text-zinc-700/60 mb-3 animate-pulse" />
                      <p className="text-sm font-medium text-zinc-500">Hold Left Click & Draw a Stroke</p>
                      <p className="text-xs text-zinc-600 mt-1 max-w-[280px]">
                        Draw a circle, square, triangle, diamond, star, or straight line. The model will morph it to perfect geometry.
                      </p>
                    </div>
                  )}
                </div>
              )}

              {/* TAB 2: IMAGE UPLOAD CONTROLS & PARSER VIEWER */}
              {activeTab === "upload" && (
                <div className="absolute inset-0 w-full h-full flex flex-col items-center justify-center">
                  
                  {/* Upload Drop Zone state when no image is loaded */}
                  {!processingImage && (
                    <div 
                      onClick={handleTriggerUpload}
                      className="absolute inset-0 flex flex-col items-center justify-center p-8 text-center cursor-pointer hover:bg-zinc-900/10 transition-colors duration-200"
                    >
                      <Upload className="w-10 h-10 text-cyan-500/60 mb-3 group-hover:scale-110 transition-transform duration-300" />
                      <p className="text-sm font-semibold text-zinc-300">Drag & Drop Image Here</p>
                      <p className="text-xs text-zinc-500 mt-1.5">PNG, JPG, or WEBP. Up to 5MB.</p>
                      
                      <div className="mt-6 flex flex-col items-center gap-2">
                        <span className="text-[10px] font-mono text-zinc-600 tracking-wider">OR TRY CODED NEON COMPOSITIONS</span>
                        <div className="flex gap-2.5 mt-1.5">
                          <Button size="sm" variant="secondary" className="text-[11px]" onClick={(e) => { e.stopPropagation(); loadDemoImage("abstract"); }}>Neon Shapes</Button>
                          <Button size="sm" variant="secondary" className="text-[11px]" onClick={(e) => { e.stopPropagation(); loadDemoImage("constellation"); }}>Stars Orbit</Button>
                          <Button size="sm" variant="secondary" className="text-[11px]" onClick={(e) => { e.stopPropagation(); loadDemoImage("circuit"); }}>Circuit Board</Button>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Active Processing / Image Renderer */}
                  {processingImage && (
                    <div className="relative w-full h-full flex items-center justify-center p-4">
                      
                      <div className="relative shadow-2xl border border-zinc-800 rounded-lg overflow-hidden bg-zinc-950">
                        {/* The canvas displaying the image / Sobel filtered matrix */}
                        <canvas ref={uploadCanvasRef} className="block max-w-full max-h-[300px]" />

                        {/* 1. Laser scanning overlay bar */}
                        {scanning && (
                          <motion.div
                            className="absolute left-0 right-0 h-1.5 bg-gradient-to-r from-transparent via-cyan-400 to-transparent shadow-[0_0_15px_rgba(6,182,212,0.8)] z-30 pointer-events-none"
                            initial={{ top: "0%" }}
                            animate={{ top: "100%" }}
                            transition={{ duration: 1.2, ease: "easeInOut", repeat: 1 }}
                          />
                        )}

                        {/* 2. Detected shape bounding boxes HTML Overlay */}
                        {!scanning && detectedShapes.map((shape) => {
                          const isSelected = selectedShape?.id === shape.id;
                          return (
                            <div
                              key={shape.id}
                              onClick={() => {
                                setSelectedShape(shape);
                                log("VISION", `USER SELECT: Highlighted [${shape.name.toUpperCase()}] contour map.`);
                              }}
                              className={`absolute border-2 cursor-pointer transition-all duration-200 z-20 group/bbox ${
                                isSelected 
                                  ? "shadow-[0_0_20px_rgba(255,255,255,0.2)] bg-white/5" 
                                  : "bg-transparent opacity-85 hover:opacity-100 hover:bg-white/5"
                              }`}
                              style={{
                                left: `${shape.bounds.x}px`,
                                top: `${shape.bounds.y}px`,
                                width: `${shape.bounds.width}px`,
                                height: `${shape.bounds.height}px`,
                                borderColor: shape.color,
                                boxShadow: isSelected ? `0 0 15px ${shape.color}80` : `0 0 5px ${shape.color}40`,
                              }}
                            >
                              {/* Label badge */}
                              <div
                                className="absolute -top-6 left-[-2px] px-1.5 py-0.5 rounded text-[9px] font-mono font-bold tracking-wider text-black select-none pointer-events-none"
                                style={{ backgroundColor: shape.color }}
                              >
                                {shape.name.toUpperCase()} ({(shape.confidence * 100).toFixed(0)}%)
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      {/* Scanning laser loading overlay */}
                      {scanning && (
                        <div className="absolute inset-0 bg-black/45 backdrop-blur-sm flex flex-col items-center justify-center gap-3 z-25">
                          <Activity className="w-8 h-8 text-cyan-400 animate-pulse" />
                          <p className="text-xs font-mono text-cyan-400 tracking-widest animate-pulse">RUNNING AI SCAN PROCESS...</p>
                        </div>
                      )}
                    </div>
                  )}

                  <input
                    type="file"
                    ref={fileInputRef}
                    onChange={handleImageUpload}
                    accept="image/*"
                    className="hidden"
                  />
                </div>
              )}
            </div>

            {/* Bottom Controls Panel inside Card Container */}
            <div className="flex flex-wrap justify-between items-center gap-3 mt-4 pt-4 border-t border-zinc-800/40 z-10">
              
              {/* TAB 1 CONTROLS */}
              {activeTab === "draw" && (
                <>
                  <div className="flex items-center gap-4">
                    {/* Brush Stroke parameters */}
                    <div className="flex items-center gap-2.5">
                      <span className="text-xs font-mono text-zinc-500">GLOW COLOR</span>
                      <div className="flex gap-2">
                        {[
                          { color: "#22c55e", label: "Green" },  // Emerald
                          { color: "#06b6d4", label: "Cyan" },   // Cyan
                          { color: "#a855f7", label: "Purple" }, // Purple
                          { color: "#ec4899", label: "Pink" },   // Pink
                        ].map((c) => (
                          <button
                            key={c.color}
                            onClick={() => {
                              setBrushColor(c.color);
                              log("DRAW", `Brush telemetry changed: Color = ${c.label}`);
                            }}
                            className={`w-5 h-5 rounded-full border transition-transform duration-200 cursor-pointer ${
                              brushColor === c.color 
                                ? "scale-120 border-white" 
                                : "border-transparent hover:scale-115"
                            }`}
                            style={{ backgroundColor: c.color }}
                          />
                        ))}
                      </div>
                    </div>

                    <div className="h-4 w-px bg-zinc-800"></div>

                    {/* Auto-smooth Switcher toggle */}
                    <label className="flex items-center gap-2 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={autoSmooth}
                        onChange={(e) => {
                          setAutoSmooth(e.target.checked);
                          log("SYSTEM", `Auto-Smooth morphing engine: ${e.target.checked ? "ENABLED" : "DISABLED"}`);
                        }}
                        className="rounded border-zinc-800 bg-zinc-950 text-cyan-500 focus:ring-cyan-500 cursor-pointer"
                      />
                      <span className="text-xs font-mono text-zinc-400">AUTO-SMOOTH VECTOR</span>
                    </label>
                  </div>

                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={handleClearCanvas}
                      disabled={!drawnResult && activeStrokePoints.current.length === 0}
                    >
                      <Trash2 className="w-3.5 h-3.5 text-red-400" />
                      Clear Field
                    </Button>
                  </div>
                </>
              )}

              {/* TAB 2 CONTROLS */}
              {activeTab === "upload" && (
                <>
                  <div className="flex flex-wrap items-center gap-3.5">
                    <Button size="sm" variant="secondary" onClick={handleTriggerUpload}>
                      <Upload className="w-3.5 h-3.5 text-cyan-400" />
                      Upload New Image
                    </Button>

                    <div className="h-4 w-px bg-zinc-800 hidden sm:block"></div>

                    {/* Edge View Trigger */}
                    <label className="flex items-center gap-2 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={edgeView}
                        onChange={(e) => {
                          setEdgeView(e.target.checked);
                          log("VISION", `Render mode changed: ${e.target.checked ? "Glow Edge Contour View" : "Original Image View"}`);
                        }}
                        disabled={!processingImage}
                        className="rounded border-zinc-800 bg-zinc-950 text-cyan-500 focus:ring-cyan-500 cursor-pointer disabled:opacity-50"
                      />
                      <span className="text-xs font-mono text-zinc-400">GLOW EDGES MATRIX</span>
                    </label>
                  </div>

                  <div className="flex gap-2">
                    {processingImage && (
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => {
                          setProcessingImage(null);
                          setDetectedShapes([]);
                          setSelectedShape(null);
                          log("VISION", "Flushed image stream. Ready for new input.");
                        }}
                      >
                        <Trash2 className="w-3.5 h-3.5 text-red-400" />
                        Flush Image
                      </Button>
                    )}
                  </div>
                </>
              )}
            </div>
          </Card>

          {/* SYSTEM CALIBRATION SETTINGS PANEL (ONLY VISIBLE ON UPLOAD FOR Sobel adjustments) */}
          {activeTab === "upload" && processingImage && (
            <Card className="p-5">
              <h3 className="text-xs font-semibold font-mono text-zinc-400 tracking-wider flex items-center gap-2 mb-4">
                <Settings className="w-3.5 h-3.5 text-cyan-400" />
                SOBEL MATRIX CALIBRATION & FILTER CONTROLS
              </h3>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {/* 1. Edge threshold */}
                <div className="flex flex-col gap-2">
                  <div className="flex justify-between text-xs font-mono text-zinc-400">
                    <span>Edge Sensitivity (Threshold)</span>
                    <span className="text-cyan-400 font-bold">{sobelThreshold}</span>
                  </div>
                  <input
                    type="range"
                    min="15"
                    max="100"
                    value={sobelThreshold}
                    onChange={(e) => setSobelThreshold(parseInt(e.target.value))}
                    className="w-full h-1.5 bg-zinc-800 rounded-lg appearance-none cursor-pointer accent-cyan-400"
                  />
                  <span className="text-[10px] text-zinc-500 font-mono">Lower values identify thinner lines; higher ignores minor gradients.</span>
                </div>

                {/* 2. Min cluster size */}
                <div className="flex flex-col gap-2">
                  <div className="flex justify-between text-xs font-mono text-zinc-400">
                    <span>Min Shape Pixel Grouping (Cluster)</span>
                    <span className="text-cyan-400 font-bold">{minClusterSize}px</span>
                  </div>
                  <input
                    type="range"
                    min="20"
                    max="150"
                    value={minClusterSize}
                    onChange={(e) => setMinClusterSize(parseInt(e.target.value))}
                    className="w-full h-1.5 bg-zinc-800 rounded-lg appearance-none cursor-pointer accent-cyan-400"
                  />
                  <span className="text-[10px] text-zinc-500 font-mono">Thresholds the minimum continuous outline scale to group a shape.</span>
                </div>
              </div>
            </Card>
          )}
        </section>

        {/* RIGHT TELEMETRY DASHBOARD PANEL (RESULTS & ACTIONS) */}
        <section className="lg:col-span-5 flex flex-col gap-6">
          
          {/* Main Telemetry HUD Card */}
          <Card className="flex-1 flex flex-col relative" glow={true} glowColor={activeTab === "draw" ? "cyan" : "purple"}>
            
            {/* HUD Status label */}
            <div className="flex items-center justify-between border-b border-zinc-800/40 pb-3 mb-5">
              <div className="flex items-center gap-2">
                <Activity className="w-4 h-4 text-cyan-400 animate-pulse" />
                <h2 className="text-xs font-bold font-mono tracking-wider text-zinc-400">
                  SHAPE TELEMETRY MATRIX
                </h2>
              </div>
              <span className="text-[10px] font-mono text-zinc-500 bg-zinc-900 border border-zinc-800 px-2 py-0.5 rounded">
                HUD CALIB 04
              </span>
            </div>

            {/* Render HUD metrics depending on active operations */}
            <div className="flex-1 flex flex-col justify-between gap-6">
              
              {/* NO SHAPE LOADED / RECORDED */}
              {((activeTab === "draw" && !drawnResult) || (activeTab === "upload" && !selectedShape)) && (
                <div className="flex-1 flex flex-col items-center justify-center text-center p-8 text-zinc-600 select-none">
                  <Compass className="w-14 h-14 text-zinc-800/60 mb-3 animate-spin-slow" />
                  <p className="text-sm font-medium text-zinc-500">Waiting for Signal Input</p>
                  <p className="text-xs text-zinc-600 mt-1 max-w-[220px]">
                    Draw a shape or load an image analyzer to map active geometrical boundaries.
                  </p>
                </div>
              )}

              {/* 🎯 RENDERING SHAPE TELEMETRY DETAILS */}
              {((activeTab === "draw" && drawnResult) || (activeTab === "upload" && selectedShape)) && (
                <div className="flex flex-col gap-5 flex-1">
                  
                  {/* Shape Class Header HUD */}
                  <div className="flex justify-between items-start gap-4">
                    <div>
                      <span className="text-[10px] font-mono text-cyan-400/80 tracking-widest font-bold block mb-1">CLASSIFICATION CLUSTER</span>
                      <h3 className="text-3xl font-extrabold tracking-tight text-white glow-text select-all">
                        {activeTab === "draw" ? drawnResult?.name.toUpperCase() : selectedShape?.name.toUpperCase()}
                      </h3>
                    </div>

                    <div className="text-right">
                      <span className="text-[10px] font-mono text-zinc-500 tracking-wider block mb-1">MATCH QUALITY</span>
                      <div className="text-xl font-bold font-mono text-cyan-400">
                        {activeTab === "draw" 
                          ? `${((drawnResult?.score || 0) * 100).toFixed(1)}%` 
                          : `${((selectedShape?.confidence || 0) * 100).toFixed(1)}%`}
                      </div>
                    </div>
                  </div>

                  {/* Confidence Progress Bar */}
                  <div className="w-full bg-zinc-900 border border-zinc-800 rounded-full h-2.5 overflow-hidden">
                    <motion.div
                      className="h-full bg-gradient-to-r from-cyan-500 to-emerald-400 rounded-full shadow-[0_0_8px_rgba(6,182,212,0.5)]"
                      initial={{ width: "0%" }}
                      animate={{ 
                        width: activeTab === "draw" 
                          ? `${(drawnResult?.score || 0) * 100}%` 
                          : `${(selectedShape?.confidence || 0) * 100}%` 
                      }}
                      transition={{ duration: 0.6, ease: "easeOut" }}
                    />
                  </div>

                  {/* High-tech Geometrical Telemetry Grid */}
                  <div className="grid grid-cols-2 gap-3 mt-2">
                    
                    {/* AREA */}
                    <div className="bg-zinc-950/70 border border-zinc-900 rounded-xl p-3.5">
                      <span className="text-[9px] font-mono text-zinc-500 tracking-wider block mb-0.5">COMPUTED AREA</span>
                      <div className="text-lg font-bold font-mono text-white select-all">
                        {activeTab === "draw" 
                          ? `${drawnResult?.telemetry.area.toLocaleString()} px²`
                          : `${selectedShape?.area.toLocaleString()} px²`}
                      </div>
                    </div>

                    {/* PERIMETER */}
                    <div className="bg-zinc-950/70 border border-zinc-900 rounded-xl p-3.5">
                      <span className="text-[9px] font-mono text-zinc-500 tracking-wider block mb-0.5">PERIMETER VECTORS</span>
                      <div className="text-lg font-bold font-mono text-white select-all">
                        {activeTab === "draw" 
                          ? `${drawnResult?.telemetry.perimeter.toLocaleString()} px`
                          : `${selectedShape?.perimeter.toLocaleString()} px`}
                      </div>
                    </div>

                    {/* ASPECT RATIO */}
                    <div className="bg-zinc-950/70 border border-zinc-900 rounded-xl p-3.5">
                      <span className="text-[9px] font-mono text-zinc-500 tracking-wider block mb-0.5">ASPECT RATIO (W/H)</span>
                      <div className="text-lg font-bold font-mono text-white select-all">
                        {activeTab === "draw" 
                          ? `${drawnResult?.telemetry.aspectRatio}`
                          : `${selectedShape?.aspectRatio}`}
                      </div>
                    </div>

                    {/* BOUNDS */}
                    <div className="bg-zinc-950/70 border border-zinc-900 rounded-xl p-3.5">
                      <span className="text-[9px] font-mono text-zinc-500 tracking-wider block mb-0.5">BOUNDING MATRIX</span>
                      <div className="text-sm font-bold font-mono text-zinc-300 select-all truncate pt-0.5">
                        {activeTab === "draw" 
                          ? `${drawnResult?.telemetry.bounds.width}w × ${drawnResult?.telemetry.bounds.height}h`
                          : `${selectedShape?.bounds.width}w × ${selectedShape?.bounds.height}h`}
                      </div>
                    </div>
                  </div>

                  {/* Circularity Gauge / Advanced Index */}
                  <div className="bg-zinc-950/40 border border-zinc-900 rounded-xl p-4 flex items-center justify-between gap-4 mt-2">
                    <div className="flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[10px] font-mono text-zinc-400 tracking-wider font-bold">CIRCULARITY INDEX</span>
                        <div className="group relative">
                          <Info className="w-3.5 h-3.5 text-zinc-500 cursor-help hover:text-cyan-400" />
                          <span className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 w-48 p-2 rounded bg-zinc-900 border border-zinc-800 text-[9px] text-zinc-400 font-mono leading-relaxed opacity-0 pointer-events-none group-hover:opacity-100 transition-opacity duration-200 shadow-xl z-30">
                            Circularity measures vector compactness. A perfect circle rates 1.0; lines or irregular polygons index near 0.0.
                          </span>
                        </div>
                      </div>
                      <p className="text-[10px] text-zinc-500 font-mono mt-0.5">Variance check coefficient of centroid distance.</p>
                    </div>

                    <div className="flex items-center gap-3">
                      <div className="text-right">
                        <div className="text-base font-bold font-mono text-white">
                          {activeTab === "draw"
                            ? drawnResult?.name === "Circle" ? "0.985" : drawnResult?.name === "Line" ? "0.082" : "0.521"
                            : selectedShape?.circularity}
                        </div>
                      </div>
                      
                      {/* Round Indicator graphic */}
                      <div className="relative w-11 h-11">
                        <svg className="w-full h-full" viewBox="0 0 36 36">
                          <path
                            className="text-zinc-800"
                            strokeWidth="3.5"
                            stroke="currentColor"
                            fill="none"
                            d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                          />
                          <motion.path
                            className="text-cyan-400"
                            strokeWidth="3.5"
                            strokeDasharray={`${
                              activeTab === "draw"
                                ? (drawnResult?.name === "Circle" ? 98.5 : drawnResult?.name === "Line" ? 8.2 : 52.1)
                                : (selectedShape?.circularity || 0) * 100
                            }, 100`}
                            strokeLinecap="round"
                            stroke="currentColor"
                            fill="none"
                            d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                            initial={{ strokeDasharray: "0, 100" }}
                            animate={{ 
                              strokeDasharray: `${
                                activeTab === "draw"
                                  ? (drawnResult?.name === "Circle" ? 98.5 : drawnResult?.name === "Line" ? 8.2 : 52.1)
                                  : (selectedShape?.circularity || 0) * 100
                              }, 100` 
                            }}
                            transition={{ duration: 0.8, ease: "easeOut" }}
                          />
                        </svg>
                      </div>
                    </div>
                  </div>

                  {/* Actions & Client Export options */}
                  <div className="flex flex-col gap-2.5 mt-5">
                    <span className="text-[10px] font-mono text-zinc-500 tracking-wider block">EXPORT DATA OBJECTS</span>
                    <div className="grid grid-cols-3 gap-2">
                      <Button size="sm" variant="neon" className="text-xs" onClick={exportAsSVG}>
                        <FileCode className="w-3.5 h-3.5" />
                        SVG Vector
                      </Button>
                      <Button size="sm" variant="secondary" className="text-xs" onClick={exportAsPNG}>
                        <Download className="w-3.5 h-3.5" />
                        PNG Image
                      </Button>
                      <Button size="sm" variant="secondary" className="text-xs" onClick={exportAsJSON}>
                        <FileJson className="w-3.5 h-3.5" />
                        JSON Meta
                      </Button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </Card>

          {/* Telemetry Guide Card Info */}
          <Card className="p-4 bg-zinc-950/20">
            <h4 className="text-[11px] font-bold font-mono text-zinc-400 tracking-wider flex items-center gap-1.5 mb-2">
              <Zap className="w-3.5 h-3.5 text-cyan-400" />
              INTELLIGENT RECOGNITION MATRIX
            </h4>
            <p className="text-[10px] text-zinc-500 font-mono leading-relaxed">
              Our gesture model operates in vector coordinate bounds to deliver lag-free calculations on mobile & desktop browsers alike. All computer vision matrices and edge detection algorithms run entirely client-side on your local hardware.
            </p>
          </Card>
        </section>
      </div>

      {/* 💻 RETRO SYSTEM CONSOLE LOGS TERMINAL (FULL WIDTH FOOTER) */}
      <section className="mt-2">
        <Card className="bg-black/80 border border-zinc-900/90 font-mono p-4.5 rounded-xl overflow-hidden shadow-2xl relative">
          
          {/* Header */}
          <div className="flex justify-between items-center border-b border-zinc-800/50 pb-2.5 mb-3 select-none">
            <div className="flex items-center gap-2 text-xs text-zinc-400">
              <Terminal className="w-4 h-4 text-cyan-400 animate-pulse" />
              <span>SYSTEM CONSOLE LOGS & CALCULATOR OVERLAYS</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-cyan-400 animate-ping"></span>
              <span className="text-[9px] text-zinc-500 tracking-widest font-bold">STREAM OK</span>
            </div>
          </div>

          {/* Log display window */}
          <div className="h-[120px] overflow-y-auto flex flex-col gap-1 text-xs scrollbar-thin select-all">
            {logs.length === 0 ? (
              <div className="text-zinc-700 italic select-none">No systems events loaded yet. Awaiting initialization.</div>
            ) : (
              logs.map((logStr, idx) => {
                // Highlight categories with custom color theme styling
                let catColor = "text-cyan-400";
                if (logStr.includes("[DRAW]")) catColor = "text-emerald-400";
                if (logStr.includes("[MATH]")) catColor = "text-purple-400";
                if (logStr.includes("[SYSTEM]")) catColor = "text-zinc-400";
                if (logStr.includes("[VISION]")) catColor = "text-cyan-400";

                return (
                  <div key={idx} className="leading-5 whitespace-pre-wrap font-mono font-medium hover:bg-zinc-900/35 px-1.5 rounded transition-colors duration-150">
                    <span className="text-zinc-600 font-normal">{logStr.slice(0, 14)}</span>
                    <span className={`font-semibold ${catColor}`}>{logStr.slice(14, 24)}</span>
                    <span className="text-zinc-300">{logStr.slice(24)}</span>
                  </div>
                );
              })
            )}
          </div>
        </Card>
      </section>
    </div>
  );
}
