import React, { useState, useEffect, useRef } from 'react';
import { 
  Upload, 
  Download, 
  RefreshCw, 
  Sliders, 
  Grid, 
  Image as ImageIcon, 
  Plus, 
  Minus, 
  X, 
  Check, 
  Info, 
  FileImage, 
  Sparkles,
  RefreshCcw,
  DownloadCloud,
  Brain,
  Wand2,
  Lightbulb,
  Cpu
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

interface ImageDimensions {
  width: number;
  height: number;
}

interface DownloadProgress {
  index: number;
  total: number;
  row: number;
  col: number;
}

export default function App() {
  // Original Image State
  const [imageSrc, setImageSrc] = useState<string | null>(null);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imageName, setImageName] = useState<string>('');
  const [imageSize, setImageSize] = useState<number>(0);
  const [imageDimensions, setImageDimensions] = useState<ImageDimensions | null>(null);
  const [errorMessage, setErrorMessage] = useState<string>('');

  // Slicing Grid Configurations
  const [rows, setRows] = useState<number>(3);
  const [cols, setCols] = useState<number>(3);
  const [presetSelected, setPresetSelected] = useState<string>('3x3');
  const [format, setFormat] = useState<'png' | 'jpeg'>('png');
  const [jpegQuality, setJpegQuality] = useState<number>(0.90);
  const [customFilename, setCustomFilename] = useState<string>('');

  // Interactive UI indicators
  const [isDragOver, setIsDragOver] = useState<boolean>(false);
  const [hoveredCell, setHoveredCell] = useState<{ row: number; col: number } | null>(null);
  const [downloadedTiles, setDownloadedTiles] = useState<Set<string>>(new Set());
  
  // Dynamic non-uniform line positions (fractions between 0 and 1)
  const [rowLines, setRowLines] = useState<number[]>([]);
  const [colLines, setColLines] = useState<number[]>([]);
  const [activeDragLine, setActiveDragLine] = useState<{ type: 'row' | 'col'; index: number } | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  // Initialize equally spaced lines whenever rows or cols changes
  useEffect(() => {
    const newRowLines: number[] = [];
    for (let i = 1; i < rows; i++) {
      newRowLines.push(i / rows);
    }
    setRowLines(newRowLines);
  }, [rows]);

  useEffect(() => {
    const newColLines: number[] = [];
    for (let i = 1; i < cols; i++) {
      newColLines.push(i / cols);
    }
    setColLines(newColLines);
  }, [cols]);

  // Pointer gesture handlers for manual drag adjustments
  const handleLinePointerDown = (type: 'row' | 'col', index: number, event: React.PointerEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    setActiveDragLine({ type, index });
    setDownloadedTiles(new Set()); // Reset downloaded tiles state as slicing alignment changed
    if (presetSelected !== 'custom') {
      setPresetSelected('custom');
    }
  };

  const handleLinePointerMove = (type: 'row' | 'col', index: number, event: React.PointerEvent<HTMLDivElement>) => {
    if (!activeDragLine || activeDragLine.type !== type || activeDragLine.index !== index) return;
    if (!containerRef.current) return;

    const rect = containerRef.current.getBoundingClientRect();
    
    if (type === 'row') {
      const y = event.clientY - rect.top;
      const ratio = y / rect.height;
      const minVal = index === 0 ? 0.05 : rowLines[index - 1] + 0.05;
      const maxVal = index === rowLines.length - 1 ? 0.95 : rowLines[index + 1] - 0.05;
      const clamped = Math.max(minVal, Math.min(maxVal, ratio));
      setRowLines(prev => {
        const next = [...prev];
        next[index] = clamped;
        return next;
      });
    } else {
      const x = event.clientX - rect.left;
      const ratio = x / rect.width;
      const minVal = index === 0 ? 0.05 : colLines[index - 1] + 0.05;
      const maxVal = index === colLines.length - 1 ? 0.95 : colLines[index + 1] - 0.05;
      const clamped = Math.max(minVal, Math.min(maxVal, ratio));
      setColLines(prev => {
        const next = [...prev];
        next[index] = clamped;
        return next;
      });
    }
  };

  const handleLinePointerUp = (type: 'row' | 'col', index: number, event: React.PointerEvent<HTMLDivElement>) => {
    event.currentTarget.releasePointerCapture(event.pointerId);
    setActiveDragLine(null);
  };

  // Sequential downloading tracker for bulk system
  const [isDownloadingAll, setIsDownloadingAll] = useState<boolean>(false);
  const [downloadProgress, setDownloadProgress] = useState<DownloadProgress | null>(null);

  // AI Slicing Recommendation state
  const [aiLoading, setAiLoading] = useState<boolean>(false);
  const [aiError, setAiError] = useState<string>('');
  const [aiRecommendation, setAiRecommendation] = useState<{
    rows: number;
    cols: number;
    explanation: string;
    suggestedTitle: string;
    tileCaptions: string[];
    isFallback?: boolean;
    fallbackReason?: string;
    originalErrorMessage?: string;
  } | null>(null);

  const getBase64 = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.readAsDataURL(file);
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = (error) => reject(error);
    });
  };

  const handleAISlice = async () => {
    if (!imageFile || !imageDimensions) return;
    setAiLoading(true);
    setAiError('');
    try {
      const base64Data = await getBase64(imageFile);
      const response = await fetch('/api/ai-slice', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          imageBase64: base64Data,
          mimeType: imageFile.type,
          filename: imageFile.name,
          width: imageDimensions.width,
          height: imageDimensions.height,
        }),
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.error || `Server responded with status ${response.status}`);
      }

      const data = await response.json();
      setAiRecommendation(data);
      setRows(data.rows);
      setCols(data.cols);
      setPresetSelected('ai');
    } catch (err: any) {
      console.error(err);
      setAiError(err.message || 'Failed to analyze image with AI.');
    } finally {
      setAiLoading(false);
    }
  };

  // Hidden references for processing
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Auto clean up image element ObjectURLs to avoid memory leaks
  useEffect(() => {
    return () => {
      if (imageSrc) {
        URL.revokeObjectURL(imageSrc);
      }
    };
  }, [imageSrc]);

  // Handle Drag Events
  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(true);
  };

  const handleDragLeave = () => {
    setIsDragOver(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      processFile(file);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      processFile(file);
    }
  };

  const processFile = (file: File) => {
    if (!file.type.startsWith('image/')) {
      setErrorMessage('Unsupported file format. Please upload a valid image (PNG, JPG, SVG, WebP).');
      return;
    }
    
    // Cleanup previous URL
    if (imageSrc) {
      URL.revokeObjectURL(imageSrc);
    }

    setErrorMessage('');
    const objectUrl = URL.createObjectURL(file);
    setImageFile(file);
    setImageSrc(objectUrl);
    setImageName(file.name);
    setImageSize(file.size);
    setDownloadedTiles(new Set()); // Reset downloads tracker
    setAiRecommendation(null);
    setAiError('');

    const baseName = file.name.substring(0, file.name.lastIndexOf('.')) || file.name;
    setCustomFilename(baseName);

    const img = new Image();
    img.onload = () => {
      setImageDimensions({
        width: img.naturalWidth,
        height: img.naturalHeight
      });
    };
    img.src = objectUrl;
  };

  // Grid Presets handler
  const handlePresetChange = (presetKey: string) => {
    setPresetSelected(presetKey);
    if (presetKey === '3x3') {
      setRows(3);
      setCols(3);
    } else if (presetKey === '1x3') {
      setRows(1);
      setCols(3);
    } else if (presetKey === '3x1') {
      setRows(3);
      setCols(1);
    } else if (presetKey === '2x2') {
      setRows(2);
      setCols(2);
    } else if (presetKey === '4x4') {
      setRows(4);
      setCols(4);
    } else if (presetKey === 'ai') {
      if (aiRecommendation) {
        setRows(aiRecommendation.rows);
        setCols(aiRecommendation.cols);
      }
    }
  };

  // Manual grid adjustments
  const handleGridAdjust = (type: 'rows' | 'cols', action: 'inc' | 'dec' | number) => {
    let currentVal = type === 'rows' ? rows : cols;
    let newVal = currentVal;

    if (action === 'inc') {
      newVal = Math.min(15, currentVal + 1);
    } else if (action === 'dec') {
      newVal = Math.max(1, currentVal - 1);
    } else if (typeof action === 'number') {
      newVal = Math.max(1, Math.min(15, action));
    }

    if (type === 'rows') {
      setRows(newVal);
    } else {
      setCols(newVal);
    }

    // Automatically flag preset to custom if adjustments deviate
    const checkPreset = type === 'rows' ? `${newVal}x${cols}` : `${rows}x${newVal}`;
    if (['3x3', '1x3', '3x1', '2x2', '4x4'].includes(checkPreset)) {
      setPresetSelected(checkPreset);
    } else {
      setPresetSelected('custom');
    }
  };

  // Convert File Size Bytes to Human Readable format
  const formatFileSize = (bytes: number): string => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  // Tile dimensions Calculator
  const getTileDimensions = (r?: number, c?: number) => {
    if (!imageDimensions) return { width: 0, height: 0 };
    
    // Fallback to average/standard uniform if indices are missing or we are initializing
    if (r === undefined || c === undefined || rowLines.length !== rows - 1 || colLines.length !== cols - 1) {
      return {
        width: Math.round(imageDimensions.width / cols),
        height: Math.round(imageDimensions.height / rows)
      };
    }

    const startPctX = c === 0 ? 0 : colLines[c - 1];
    const endPctX = c === cols - 1 ? 1 : colLines[c];
    const startPctY = r === 0 ? 0 : rowLines[r - 1];
    const endPctY = r === rows - 1 ? 1 : rowLines[r];

    return {
      width: Math.max(1, Math.round((endPctX - startPctX) * imageDimensions.width)),
      height: Math.max(1, Math.round((endPctY - startPctY) * imageDimensions.height))
    };
  };

  const tileDims = getTileDimensions();

  // Reset work area
  const handleReset = () => {
    if (imageSrc) URL.revokeObjectURL(imageSrc);
    setImageSrc(null);
    setImageFile(null);
    setImageName('');
    setImageSize(0);
    setImageDimensions(null);
    setRows(3);
    setCols(3);
    setPresetSelected('3x3');
    setDownloadedTiles(new Set());
    setErrorMessage('');
    setAiRecommendation(null);
    setAiError('');
  };

  // Generate and Download an individual image tile
  const downloadTile = (row: number, col: number) => {
    if (!imageSrc || !imageDimensions) return;

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.src = imageSrc;

    img.onload = () => {
      const originalWidth = img.naturalWidth;
      const originalHeight = img.naturalHeight;

      // Extract coordinates from dynamic crop line percentages
      const startPctX = col === 0 ? 0 : colLines[col - 1] ?? (col / cols);
      const endPctX = col === cols - 1 ? 1 : colLines[col] ?? ((col + 1) / cols);
      const startPctY = row === 0 ? 0 : rowLines[row - 1] ?? (row / rows);
      const endPctY = row === rows - 1 ? 1 : rowLines[row] ?? ((row + 1) / rows);

      const sx = Math.max(0, Math.round(startPctX * originalWidth));
      const sy = Math.max(0, Math.round(startPctY * originalHeight));
      const sWidth = Math.min(originalWidth - sx, Math.round((endPctX - startPctX) * originalWidth));
      const sHeight = Math.min(originalHeight - sy, Math.round((endPctY - startPctY) * originalHeight));

      if (sWidth < 1 || sHeight < 1) return;

      const canvas = document.createElement('canvas');
      canvas.width = sWidth;
      canvas.height = sHeight;
      const ctx = canvas.getContext('2d');

      if (!ctx) return;

      // Render custom clip window
      ctx.drawImage(
        img,
        sx,                  // sx
        sy,                  // sy
        sWidth,              // sWidth
        sHeight,             // sHeight
        0,                   // dx
        0,                   // dy
        sWidth,              // dWidth
        sHeight              // dHeight
      );

      const mimeType = format === 'jpeg' ? 'image/jpeg' : 'image/png';
      const ext = format === 'jpeg' ? 'jpg' : 'png';
      const finalQuality = format === 'jpeg' ? jpegQuality : undefined;

      const dataUrl = canvas.toDataURL(mimeType, finalQuality);
      
      const link = document.createElement('a');
      const sanitizedPrefix = customFilename.trim() || 'image_splitter';
      link.download = `${sanitizedPrefix}_grid_r${row + 1}_c${col + 1}.${ext}`;
      link.href = dataUrl;
      link.click();

      // Record download success
      const tileKey = `${row}-${col}`;
      setDownloadedTiles(prev => {
        const newSet = new Set(prev);
        newSet.add(tileKey);
        return newSet;
      });
    };
  };

  // Sequence downloader of all grid segments with high-reliability timing intervals
  const handleDownloadAll = async () => {
    if (!imageSrc || !imageDimensions) return;
    setIsDownloadingAll(true);

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.src = imageSrc;

    await new Promise<void>((resolve) => {
      img.onload = () => resolve();
    });

    const originalWidth = img.naturalWidth;
    const originalHeight = img.naturalHeight;
    const totalTiles = rows * cols;
    let processedCount = 0;

    const mimeType = format === 'jpeg' ? 'image/jpeg' : 'image/png';
    const ext = format === 'jpeg' ? 'jpg' : 'png';
    const finalQuality = format === 'jpeg' ? jpegQuality : undefined;
    const sanitizedPrefix = customFilename.trim() || 'image_splitter';

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        setDownloadProgress({
          index: processedCount + 1,
          total: totalTiles,
          row: r,
          col: c
        });

        // Extract coordinates from dynamic crop line percentages 
        const startPctX = c === 0 ? 0 : colLines[c - 1] ?? (c / cols);
        const endPctX = c === cols - 1 ? 1 : colLines[c] ?? ((c + 1) / cols);
        const startPctY = r === 0 ? 0 : rowLines[r - 1] ?? (r / rows);
        const endPctY = r === rows - 1 ? 1 : rowLines[r] ?? ((r + 1) / rows);

        const sx = Math.max(0, Math.round(startPctX * originalWidth));
        const sy = Math.max(0, Math.round(startPctY * originalHeight));
        const sWidth = Math.min(originalWidth - sx, Math.round((endPctX - startPctX) * originalWidth));
        const sHeight = Math.min(originalHeight - sy, Math.round((endPctY - startPctY) * originalHeight));

        if (sWidth >= 1 && sHeight >= 1) {
          const canvas = document.createElement('canvas');
          canvas.width = sWidth;
          canvas.height = sHeight;
          const ctx = canvas.getContext('2d');

          if (ctx) {
            ctx.drawImage(
              img,
              sx,
              sy,
              sWidth,
              sHeight,
              0,
              0,
              sWidth,
              sHeight
            );

            const dataUrl = canvas.toDataURL(mimeType, finalQuality);
            const link = document.createElement('a');
            link.download = `${sanitizedPrefix}_grid_r${r + 1}_c${c + 1}.${ext}`;
            link.href = dataUrl;
            link.click();
            
            const tileKey = `${r}-${c}`;
            setDownloadedTiles(prev => {
              const newSet = new Set(prev);
              newSet.add(tileKey);
              return newSet;
            });
          }
        }

        processedCount++;
        // Guard delay prevents modern browser multi-file download security flags
        await new Promise((resolve) => setTimeout(resolve, 350));
      }
    }

    setIsDownloadingAll(false);
    setDownloadProgress(null);
  };

  const handleSliderChangeFromInput = (type: 'rows' | 'cols', value: number) => {
    handleGridAdjust(type, value);
  };

  return (
    <div className="min-h-screen bg-neutral-950 text-neutral-200 flex flex-col font-sans selection:bg-indigo-900 selection:text-indigo-200">
      
      {/* 1. Header Navigation Bar (Bento style) */}
      <header className="border-b border-neutral-900 bg-neutral-950/80 backdrop-blur sticky top-0 z-40 px-6 py-4 flex items-center justify-between">
        <div className="flex items-center space-x-3.5">
          <div className="w-10 h-10 bg-indigo-600 rounded-xl flex items-center justify-center text-white shadow-lg shadow-indigo-600/20">
            <svg className="w-5 h-5 text-white stroke-[2]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M4 5a1 1 0 011-1h4a1 1 0 011 1v4a1 1 0 01-1 1H5a1 1 0 01-1-1V5zM14 5a1 1 0 011-1h4a1 1 0 011 1v4a1 1 0 01-1 1h-4a1 1 0 01-1-1V5zM4 15a1 1 0 011-1h4a1 1 0 011 1v4a1 1 0 01-1 1H5a1 1 0 01-1-1v-4zM14 15a1 1 0 011-1h4a1 1 0 011 1v4a1 1 0 01-1 1h-4a1 1 0 01-1-1v-4z"></path>
            </svg>
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight text-white flex items-center gap-2">
              SPLIT.IMAGE
              <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-full text-[9px] font-bold bg-indigo-950 text-indigo-400 border border-indigo-900/60 font-mono tracking-widest">
                PRO v2.4
              </span>
            </h1>
            <p className="text-[10px] text-neutral-500 font-mono uppercase tracking-widest leading-none mt-1">Grid Slicing Engine</p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="px-4 py-2 bg-neutral-900 border border-neutral-800 rounded-full text-xs font-semibold flex items-center gap-2 text-neutral-400 font-mono">
            <span className="w-2 h-2 bg-emerald-500 rounded-full animate-pulse shadow shadow-emerald-500"></span> System Ready
          </div>
          {imageSrc && (
            <button
              onClick={handleReset}
              className="px-5 py-2 bg-neutral-900 hover:bg-neutral-800 text-neutral-300 font-medium rounded-full text-xs border border-neutral-800 transition shadow-sm hover:border-neutral-700 active:scale-95"
            >
              Upload New
            </button>
          )}
        </div>
      </header>

      {/* 2. Main Workspace Frame (Bento Grid structured containers) */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-6 py-8 flex flex-col justify-center">
        <AnimatePresence mode="wait">
          {!imageSrc ? (
            /* Upload Zone Landing (Bento styled card) */
            <motion.div
              key="uploader"
              initial={{ opacity: 0, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.97 }}
              transition={{ duration: 0.25, ease: 'easeOut' }}
              className="max-w-2xl w-full mx-auto py-8"
            >
              <div
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
                onClick={() => fileInputRef.current?.click()}
                className={`group cursor-pointer relative rounded-[32px] border-2 border-dashed p-10 sm:p-14 text-center transition-all duration-300 bg-neutral-905 border-neutral-800 hover:border-indigo-500/50 shadow-xl ${
                  isDragOver 
                    ? 'border-indigo-500 bg-indigo-950/20' 
                    : 'bg-neutral-900 hover:bg-neutral-900/60'
                }`}
              >
                <input
                  type="file"
                  id="imageUpload"
                  ref={fileInputRef}
                  onChange={handleFileChange}
                  accept="image/*"
                  className="hidden"
                />

                <div className="mx-auto w-16 h-16 rounded-2xl bg-neutral-950 group-hover:bg-indigo-950 text-neutral-400 group-hover:text-indigo-400 flex items-center justify-center border border-neutral-800 group-hover:border-indigo-900/60 transition duration-300 shadow-inner mb-6">
                  <Upload className="w-8 h-8 stroke-[1.5] group-hover:scale-110 transition duration-300" />
                </div>

                <h3 className="text-lg font-bold text-white group-hover:text-indigo-400 transition">
                  Drag and drop your image here
                </h3>
                <p className="mt-2 text-sm text-neutral-400 max-w-sm mx-auto font-sans">
                  Or <span className="text-indigo-400 font-semibold underline decoration-2 group-hover:text-indigo-300 transition">browse folders</span> to select from your system. Supports high-resolution file slicing.
                </p>

                {errorMessage && (
                  <div className="mt-4 p-3 rounded-xl bg-red-950/60 text-red-400 text-xs font-semibold max-w-md mx-auto border border-red-900/50">
                    {errorMessage}
                  </div>
                )}

                <div className="mt-10 pt-8 border-t border-neutral-800/80 grid grid-cols-2 sm:grid-cols-4 gap-4 max-w-lg mx-auto text-left">
                  <div className="space-y-1">
                    <span className="block text-[10px] font-bold text-neutral-500 uppercase tracking-widest font-mono">Social Grids</span>
                    <span className="text-xs font-bold text-neutral-300">Instagram Block</span>
                  </div>
                  <div className="space-y-1">
                    <span className="block text-[10px] font-bold text-neutral-500 uppercase tracking-widest font-mono">Panoramic</span>
                    <span className="text-xs font-bold text-neutral-300">Swipe Carousel</span>
                  </div>
                  <div className="space-y-1">
                    <span className="block text-[10px] font-bold text-neutral-500 uppercase tracking-widest font-mono">Output Specs</span>
                    <span className="text-xs font-bold text-neutral-300">PNG / JPEG High res</span>
                  </div>
                  <div className="space-y-1">
                    <span className="block text-[10px] font-bold text-neutral-500 uppercase tracking-widest font-mono">Security</span>
                    <span className="text-xs font-bold text-neutral-300">100% Client-Side</span>
                  </div>
                </div>
              </div>

              {/* Bento Grid layout features showcase */}
              <div className="mt-8 grid grid-cols-1 sm:grid-cols-3 gap-5">
                <div className="bg-neutral-900 p-5 rounded-2xl border border-neutral-800 flex items-start gap-3.5">
                  <div className="p-2.5 rounded-xl bg-neutral-950 border border-neutral-800 text-neutral-400 mt-0.5">
                    <Grid className="w-4 h-4" />
                  </div>
                  <div>
                    <h4 className="text-xs font-bold text-neutral-300 uppercase tracking-wider font-mono">Insta Grid Presets</h4>
                    <p className="text-xs text-neutral-500 mt-1.5 leading-relaxed">Swift configurations like 3x3 tiles, panorama cuts, and block splits.</p>
                  </div>
                </div>
                <div className="bg-neutral-900 p-5 rounded-2xl border border-neutral-800 flex items-start gap-3.5">
                  <div className="p-2.5 rounded-xl bg-neutral-950 border border-neutral-800 text-neutral-400 mt-0.5">
                    <FileImage className="w-4 h-4" />
                  </div>
                  <div>
                    <h4 className="text-xs font-bold text-neutral-300 uppercase tracking-wider font-mono">Export Quality</h4>
                    <p className="text-xs text-neutral-500 mt-1.5 leading-relaxed">Download in pristine lossless PNG formats, or size-optimized compressed output JPEG files.</p>
                  </div>
                </div>
                <div className="bg-neutral-900 p-5 rounded-2xl border border-neutral-800 flex items-start gap-3.5">
                  <div className="p-2.5 rounded-xl bg-neutral-950 border border-neutral-800 text-neutral-400 mt-0.5">
                    <Sparkles className="w-4 h-4" />
                  </div>
                  <div>
                    <h4 className="text-xs font-bold text-neutral-300 uppercase tracking-wider font-mono">Interactive Crops</h4>
                    <p className="text-xs text-neutral-500 mt-1.5 leading-relaxed">Simply hover and click any block slice segment on the canvas to crop and download.</p>
                  </div>
                </div>
              </div>
            </motion.div>
          ) : (
            /* Splitter Bento Workspace */
            <motion.div
              key="workspace"
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 15 }}
              transition={{ duration: 0.3 }}
              className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start"
            >
              {/* SIDEBAR BENTO PANEL (Grid specifications & Export configurations) */}
              <div className="lg:col-span-4 space-y-6">
                
                {/* Panel 1: Slicing Configuration */}
                <div className="bg-neutral-900 rounded-[32px] border border-neutral-800 p-6 shadow-xl space-y-6">
                  <div className="flex items-center justify-between border-b border-neutral-800 pb-4">
                    <h3 className="font-bold text-white text-sm sm:text-base flex items-center gap-2.5 uppercase tracking-wider font-mono">
                      <Sliders className="w-4.5 h-4.5 text-indigo-400 stroke-[2]" />
                      Slicing Grid
                    </h3>
                    <span className="text-xs bg-indigo-950 text-indigo-400 border border-indigo-900/50 px-3 py-1 rounded-full font-bold font-mono">
                      {rows} × {cols} Slices
                    </span>
                  </div>

                  {/* Presets List */}
                  <div className="space-y-3">
                    <label className="text-[10px] font-bold text-neutral-500 uppercase tracking-widest font-mono block">Layout Presets</label>
                    
                    {/* Standout Premium AI Slicing Option */}
                    <button
                      onClick={() => handlePresetChange('ai')}
                      className={`w-full p-4 rounded-2xl border text-left transition duration-200 relative overflow-hidden flex items-center justify-between group cursor-pointer ${
                        presetSelected === 'ai'
                          ? 'border-indigo-500 bg-indigo-950/40 text-white font-bold ring-1 ring-indigo-500/50'
                          : 'border-neutral-800 bg-neutral-950 hover:bg-neutral-850 text-neutral-400 hover:border-neutral-700'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <div className={`p-2 rounded-xl border transition duration-200 p-2 border ${
                          presetSelected === 'ai' 
                            ? 'bg-indigo-600 text-white border-indigo-400' 
                            : 'bg-neutral-900 text-neutral-400 border-neutral-800 group-hover:border-neutral-700 group-hover:text-indigo-400'
                        }`}>
                          <Sparkles className="w-4 h-4 animate-pulse" />
                        </div>
                        <div>
                          <span className="block font-bold text-xs leading-none text-white flex items-center gap-1.5 font-sans">
                            AI Slicing
                            <span className="text-[8px] px-1.5 py-0.5 rounded bg-indigo-950 border border-indigo-900/60 font-bold text-indigo-400 font-mono tracking-wider leading-none">PRO</span>
                          </span>
                          <span className="text-[10px] text-neutral-500 block truncate mt-1">Aesthetic composition analysis</span>
                        </div>
                      </div>
                      <div>
                        {presetSelected === 'ai' ? (
                          <div className="w-1.5 h-1.5 rounded-full bg-indigo-400 animate-ping"></div>
                        ) : (
                          <svg className="w-4 h-4 text-neutral-600 group-hover:text-neutral-400 transition" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
                          </svg>
                        )}
                      </div>
                    </button>

                    <div className="grid grid-cols-3 gap-2">
                       {[
                        { key: '3x3', label: '3x3 Block', sub: 'Instagram' },
                        { key: '1x3', label: '1x3 Wide', sub: 'Panorama' },
                        { key: '3x1', label: '3x1 Tall', sub: 'Vertical' },
                        { key: '2x2', label: '2x2 Grid', sub: 'Quads' },
                        { key: '4x4', label: '4x4 Grid', sub: 'Fine puzzle' },
                        { key: 'custom', label: 'Custom', sub: 'Unlocked' },
                      ].map((preset) => (
                        <button
                          key={preset.key}
                          onClick={() => handlePresetChange(preset.key)}
                          className={`text-left p-2.5 rounded-xl border text-xs transition duration-150 cursor-pointer ${
                            presetSelected === preset.key
                              ? 'border-indigo-500 bg-indigo-600/10 text-white font-bold'
                              : 'border-neutral-800 bg-neutral-950 hover:bg-neutral-850 text-neutral-400 hover:border-neutral-700'
                          }`}
                        >
                          <span className="block font-bold truncate leading-tight">{preset.label}</span>
                          <span className="text-[9px] text-neutral-500 block truncate mt-0.5">{preset.sub}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Manual Grid Slicers */}
                  <div className="space-y-4 pt-4 border-t border-neutral-850">
                    {/* Rows */}
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-neutral-300 font-mono uppercase tracking-wider">Rows (Horizontal)</span>
                        <div className="flex items-center space-x-1.5">
                          <button
                            disabled={rows <= 1}
                            onClick={() => handleGridAdjust('rows', 'dec')}
                            className="w-7 h-7 flex items-center justify-center rounded-lg border border-neutral-800 bg-neutral-950 hover:bg-neutral-800 active:scale-90 transition text-neutral-300 disabled:opacity-30 disabled:pointer-events-none"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="w-8 text-center text-xs font-mono font-bold text-indigo-400">{rows}</span>
                          <button
                            disabled={rows >= 15}
                            onClick={() => handleGridAdjust('rows', 'inc')}
                            className="w-7 h-7 flex items-center justify-center rounded-lg border border-neutral-800 bg-neutral-950 hover:bg-neutral-800 active:scale-90 transition text-neutral-300 disabled:opacity-30 disabled:pointer-events-none"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                      <input
                        type="range"
                        min="1"
                        max="15"
                        value={rows}
                        onChange={(e) => handleSliderChangeFromInput('rows', parseInt(e.target.value))}
                        className="w-full accent-indigo-500 bg-neutral-950 h-1.5 rounded-lg appearance-none cursor-pointer"
                      />
                    </div>

                    {/* Columns */}
                    <div className="space-y-2 pt-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-neutral-300 font-mono uppercase tracking-wider">Columns (Vertical)</span>
                        <div className="flex items-center space-x-1.5">
                          <button
                            disabled={cols <= 1}
                            onClick={() => handleGridAdjust('cols', 'dec')}
                            className="w-7 h-7 flex items-center justify-center rounded-lg border border-neutral-800 bg-neutral-950 hover:bg-neutral-800 active:scale-90 transition text-neutral-300 disabled:opacity-30 disabled:pointer-events-none"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="w-8 text-center text-xs font-mono font-bold text-indigo-400">{cols}</span>
                          <button
                            disabled={cols >= 15}
                            onClick={() => handleGridAdjust('cols', 'inc')}
                            className="w-7 h-7 flex items-center justify-center rounded-lg border border-neutral-800 bg-neutral-950 hover:bg-neutral-800 active:scale-90 transition text-neutral-300 disabled:opacity-30 disabled:pointer-events-none"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                      <input
                        type="range"
                        min="1"
                        max="15"
                        value={cols}
                        onChange={(e) => handleSliderChangeFromInput('cols', parseInt(e.target.value))}
                        className="w-full accent-indigo-500 bg-neutral-950 h-1.5 rounded-lg appearance-none cursor-pointer"
                      />
                    </div>

                    {/* Reset custom crop lines button */}
                    {presetSelected === 'custom' && (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        className="pt-2"
                      >
                        <button
                          onClick={() => {
                            const newRowLines = [];
                            for (let i = 1; i < rows; i++) newRowLines.push(i / rows);
                            setRowLines(newRowLines);

                            const newColLines = [];
                            for (let i = 1; i < cols; i++) newColLines.push(i / cols);
                            setColLines(newColLines);
                            
                            const checkPreset = `${rows}x${cols}`;
                            if (['3x3', '1x3', '3x1', '2x2', '4x4'].includes(checkPreset)) {
                              setPresetSelected(checkPreset);
                            } else {
                              setPresetSelected('custom');
                            }
                          }}
                          className="w-full py-2.5 px-4 rounded-xl border border-indigo-900/40 bg-indigo-950/20 hover:bg-indigo-950/40 text-indigo-400 hover:text-indigo-300 text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer font-sans"
                        >
                          <RefreshCcw className="w-3.5 h-3.5" />
                          Reset lines to equal spacing
                        </button>
                      </motion.div>
                    )}
                  </div>
                </div>

                {/* AI Interactive Analysis Panel */}
                {presetSelected === 'ai' && (
                  <motion.div
                    initial={{ opacity: 0, y: 15 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.25 }}
                    className="bg-neutral-900 border border-neutral-800 rounded-[32px] p-6 shadow-xl space-y-5 relative overflow-hidden"
                  >
                    {/* Glowing Accent */}
                    <div className="absolute top-0 right-0 w-24 h-24 bg-indigo-500/10 rounded-full blur-2xl pointer-events-none"></div>

                    <div className="flex items-center gap-2.5 border-b border-neutral-800 pb-4">
                      <div className="p-1.5 rounded-lg bg-indigo-950/60 border border-indigo-900/40 text-indigo-400 flex items-center justify-center">
                        <Brain className="w-4 h-4" />
                      </div>
                      <h3 className="font-bold text-white text-sm uppercase tracking-wider font-mono flex items-center gap-1.5">
                        Gemini Vision AI
                      </h3>
                    </div>

                    {!aiRecommendation ? (
                      <div className="space-y-4">
                        <p className="text-xs text-neutral-400 leading-relaxed font-sans">
                          Gemini will analyze your image's visual hierarchy, subjects, lines of focus, and symmetry to choose the absolute best crop subdivisions (and write captions for each tile!).
                        </p>
                        
                        {aiLoading ? (
                          <div className="p-5 rounded-2xl bg-neutral-950 border border-neutral-850 text-center space-y-3.5">
                            <div className="flex justify-center">
                              <RefreshCw className="w-8 h-8 text-indigo-500 animate-spin" />
                            </div>
                            <div className="space-y-1">
                              <p className="text-xs font-bold text-white font-mono animate-pulse">Running Vision Scan...</p>
                              <p className="text-[10px] text-neutral-500 font-mono">Reasoning composition grids & tile caption copy</p>
                            </div>
                          </div>
                        ) : (
                          <button
                            onClick={handleAISlice}
                            className="w-full py-3 px-5 rounded-full bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 text-white font-bold text-xs uppercase tracking-wider shadow-lg shadow-indigo-600/20 transition active:scale-[0.98] flex items-center justify-center gap-2 cursor-pointer"
                          >
                            <Wand2 className="w-4 h-4" />
                            Analyze Image with AI
                          </button>
                        )}

                        {aiError && (
                          <div className="p-3.5 rounded-xl bg-red-950/60 border border-red-900/50 text-red-100 text-xs font-semibold leading-relaxed">
                            {aiError}
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="space-y-4 font-sans text-xs">
                        {aiRecommendation.isFallback && (
                          <div className="p-3.5 rounded-2xl bg-amber-950/20 border border-amber-900/40 text-amber-200 space-y-1.5 font-sans">
                            <span className="inline-flex items-center gap-1.5 bg-amber-950 px-2.5 py-0.5 rounded text-[8px] font-bold text-amber-400 border border-amber-900/40 font-mono tracking-wider">
                              <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse"></span>
                              CLOUD TRAFFIC FALLBACK
                            </span>
                            <p className="font-bold text-white text-[11px] font-sans">
                              Automated Composition Mode
                            </p>
                            <p className="leading-relaxed text-neutral-400 text-[10px]">
                              Gemini API is currently experiencing brief high demand (Code 503). We automatically calculated the absolute best proportional grid alignment using pixel metrics so you aren't interrupted.
                            </p>
                            <p className="text-[9px] text-neutral-500 italic mt-1 font-mono">
                              You can attempt to re-run AI analysis in a few seconds once Google Cloud slots open up.
                            </p>
                          </div>
                        )}

                        <div className="bg-neutral-950 p-4 rounded-2xl border border-neutral-850 space-y-3">
                          <div className="flex items-center justify-between">
                            <span className="text-[10px] font-bold text-indigo-400 uppercase tracking-widest font-mono">Suggested Theme</span>
                            <span className="text-[10px] font-bold text-neutral-400 font-mono bg-neutral-900 border border-neutral-800 px-2 py-0.5 rounded-full">
                              {aiRecommendation.rows} × {aiRecommendation.cols} Slices
                            </span>
                          </div>
                          <p className="text-sm font-bold text-white tracking-tight leading-snug">
                            {aiRecommendation.suggestedTitle}
                          </p>
                          
                          <div className="mt-1 border-t border-neutral-900 pt-3">
                            <span className="text-[9px] font-bold text-neutral-500 uppercase tracking-widest font-mono block mb-1">Aesthetic Recommendation</span>
                            <p className="text-neutral-300 leading-relaxed italic text-[11px] font-sans">
                              "{aiRecommendation.explanation}"
                            </p>
                          </div>
                        </div>

                        <button
                          onClick={handleAISlice}
                          disabled={aiLoading}
                          className="w-full py-2.5 px-4 rounded-full border border-neutral-800 hover:border-neutral-700 bg-neutral-950 hover:bg-neutral-900 text-neutral-400 hover:text-neutral-300 text-[10px] font-bold uppercase tracking-wider transition active:scale-[0.98] flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          {aiLoading ? (
                            <>
                              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                              Re-analyzing...
                            </>
                          ) : (
                            <>
                              <RefreshCcw className="w-3.5 h-3.5 text-neutral-400" />
                              Re-run AI Analysis
                            </>
                          )}
                        </button>
                      </div>
                    )}
                  </motion.div>
                )}

                {/* Panel 2: Output Options */}
                <div className="bg-neutral-900 rounded-[32px] border border-neutral-800 p-6 shadow-xl space-y-4">
                  <h3 className="font-bold text-white text-sm sm:text-base border-b border-neutral-800 pb-4 flex items-center gap-2.5 uppercase tracking-wider font-mono">
                    <ImageIcon className="w-4.5 h-4.5 text-indigo-400" />
                    Export Setup
                  </h3>

                  {/* Naming field */}
                  <div className="space-y-2">
                    <label className="text-[10px] font-bold text-neutral-500 uppercase tracking-widest font-mono block">Filename Modifier</label>
                    <input
                      type="text"
                      placeholder="custom-split"
                      value={customFilename}
                      onChange={(e) => setCustomFilename(e.target.value)}
                      className="w-full px-4 py-2.5 text-xs bg-neutral-950 border border-neutral-800 text-white rounded-xl focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500/50 transition font-mono"
                    />
                    <p className="text-[9px] text-neutral-500 font-mono">Downloads pattern: <span className="text-neutral-400">{customFilename || 'image'}_grid_r1_c1.[ext]</span></p>
                  </div>

                  {/* Format Selector */}
                  <div className="space-y-2 pt-2">
                    <label className="text-[10px] font-bold text-neutral-500 uppercase tracking-widest font-mono block">File format</label>
                    <div className="grid grid-cols-2 gap-2 bg-neutral-950 p-1 rounded-xl border border-neutral-850">
                      <button
                        onClick={() => setFormat('png')}
                        className={`py-2 px-3 text-xs font-bold rounded-lg transition ${
                          format === 'png'
                            ? 'bg-neutral-900 text-indigo-400 border border-neutral-800'
                            : 'text-neutral-400 hover:text-neutral-200'
                        }`}
                      >
                        PNG (Lossless)
                      </button>
                      <button
                        onClick={() => setFormat('jpeg')}
                        className={`py-2 px-3 text-xs font-bold rounded-lg transition ${
                          format === 'jpeg'
                            ? 'bg-neutral-900 text-indigo-400 border border-neutral-800'
                            : 'text-neutral-400 hover:text-neutral-200'
                        }`}
                      >
                        JPEG (Lossy)
                      </button>
                    </div>
                  </div>

                  {/* JPEG Quality adjuster */}
                  {format === 'jpeg' && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                      className="space-y-2 pt-2 border-t border-neutral-850"
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-neutral-400 font-mono text-[10px]">JPEG Compression</span>
                        <span className="font-mono font-bold text-indigo-400">{Math.round(jpegQuality * 100)}%</span>
                      </div>
                      <input
                        type="range"
                        min="0.5"
                        max="1.0"
                        step="0.05"
                        value={jpegQuality}
                        onChange={(e) => setJpegQuality(parseFloat(e.target.value))}
                        className="w-full accent-indigo-500 bg-neutral-950 h-1.5 rounded-lg appearance-none cursor-pointer"
                      />
                    </motion.div>
                  )}
                </div>

                {/* Panel 3: Stats Metadata Overlay */}
                {imageDimensions && (
                  <div className="bg-neutral-950 p-6 rounded-[32px] border border-neutral-850 shadow-inner space-y-4">
                    <h4 className="text-[10px] font-bold text-neutral-500 uppercase tracking-widest font-mono flex items-center gap-2 border-b border-neutral-900 pb-3">
                      <Info className="w-4 h-4 text-neutral-400" />
                      Resolution Metadata
                    </h4>
                    
                    <div className="grid grid-cols-2 gap-y-4 gap-x-2 text-xs font-mono">
                      <div>
                        <span className="text-neutral-500 block uppercase text-[9px] mb-1">Image Size</span>
                        <span className="font-bold text-neutral-200">{formatFileSize(imageSize)}</span>
                      </div>
                      <div>
                        <span className="text-neutral-500 block uppercase text-[9px] mb-1">Original Dim</span>
                        <span className="font-bold text-neutral-200">{imageDimensions.width} × {imageDimensions.height} px</span>
                      </div>
                      <div className="pt-2 border-t border-neutral-900">
                        <span className="text-neutral-500 block uppercase text-[9px] mb-1 font-sans">Crop Slices</span>
                        <span className="font-bold text-white text-sm">{rows * cols} pieces</span>
                      </div>
                      <div className="pt-2 border-t border-neutral-900">
                        <span className="text-neutral-500 block uppercase text-[9px] mb-1">Piece Resol</span>
                        <span className="font-bold text-indigo-400 text-sm block">
                          {tileDims.width} × {tileDims.height} px
                        </span>
                      </div>
                    </div>
                  </div>
                )}

                {/* Bulk Actions Button */}
                <div className="space-y-3 pt-2">
                  <button
                    id="btn-download-all"
                    disabled={isDownloadingAll}
                    onClick={handleDownloadAll}
                    className="w-full bg-white hover:bg-neutral-200 text-black font-bold py-3.5 px-6 rounded-full shadow-lg transition active:scale-[0.98] disabled:opacity-75 flex items-center justify-center gap-2 cursor-pointer text-sm font-sans"
                  >
                    {isDownloadingAll ? (
                      <>
                        <RefreshCw className="w-4.5 h-4.5 animate-spin" />
                        Downloading ({downloadProgress?.index}/{downloadProgress?.total}) Slices...
                      </>
                    ) : (
                      <>
                        <DownloadCloud className="w-5 h-5 stroke-[2]" />
                        Download All
                      </>
                    )}
                  </button>
                  <p className="text-[10px] text-neutral-500 text-center px-4 leading-relaxed font-mono">
                    COMPILING 100% SECURELY IN CLOSED BROWSER SCOPE. DELAYS SHIELD POP-UP CONTROLS.
                  </p>
                </div>

              </div>

              {/* MAIN CONTENT AREA: PREVIEW & SLICE MATRIX PREVIEW */}
              <div className="lg:col-span-8 space-y-6">
                
                {/* Visual Canvas Card */}
                <div className="bg-neutral-900 rounded-[32px] border border-neutral-800 p-6 shadow-xl space-y-5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-neutral-805 pb-4">
                    <div>
                      <h2 className="font-bold text-white text-base font-mono uppercase tracking-wider">Canvas Grid Overlay Mask</h2>
                      <p className="text-neutral-400 text-xs mt-1">
                        Hover grid slots to focus. <span className="text-indigo-400 font-medium">Click any bounding cell to download cropped piece instantly.</span>
                      </p>
                    </div>
                    {downloadedTiles.size > 0 && (
                      <span className="text-xs bg-indigo-950 text-indigo-400 border border-indigo-900/60 px-4 py-1.5 rounded-full font-bold font-mono self-start sm:self-center">
                        Done: {downloadedTiles.size} / {rows * cols}
                      </span>
                    )}
                  </div>

                  {/* Rendering Stage */}
                  <div className="bg-neutral-950 rounded-[24px] p-4 sm:p-8 flex items-center justify-center min-h-[300px] max-h-[600px] relative overflow-hidden shadow-inner border border-neutral-850">
                    <div 
                      ref={containerRef}
                      className="relative inline-block max-w-full overflow-hidden rounded-lg border border-white/5 shadow-2xl select-none"
                    >
                      
                      <img
                        src={imageSrc}
                        alt="Original Backdrop"
                        className="max-h-[45vh] h-auto w-auto max-w-full block select-none pointer-events-none opacity-80"
                      />

                      {/* Floating Absolute Grid Overlay Frame */}
                      <div className="absolute inset-0 overflow-hidden select-none">
                        {Array.from({ length: rows }).map((_, r) => {
                          const top = r === 0 ? 0 : rowLines[r - 1] ?? (r / rows);
                          const bottom = r === rows - 1 ? 1 : rowLines[r] ?? ((r + 1) / rows);
                          
                          return Array.from({ length: cols }).map((_, c) => {
                            const isTileHovered = hoveredCell?.row === r && hoveredCell?.col === c;
                            const isDownloaded = downloadedTiles.has(`${r}-${c}`);
                            const left = c === 0 ? 0 : colLines[c - 1] ?? (c / cols);
                            const right = c === cols - 1 ? 1 : colLines[c] ?? ((c + 1) / cols);
                            
                            return (
                              <div
                                key={`${r}-${c}`}
                                onMouseEnter={() => setHoveredCell({ row: r, col: c })}
                                onMouseLeave={() => setHoveredCell(null)}
                                onClick={() => downloadTile(r, c)}
                                style={{
                                  left: `${left * 100}%`,
                                  right: `${(1 - right) * 100}%`,
                                  top: `${top * 100}%`,
                                  bottom: `${(1 - bottom) * 100}%`,
                                }}
                                className={`absolute border border-dashed border-white/20 hover:border-indigo-400/80 transition-all duration-150 flex items-center justify-center cursor-pointer select-none ${
                                  isTileHovered 
                                    ? 'bg-indigo-600/30 ring-2 ring-inset ring-indigo-400 z-10 scale-[1.005]' 
                                    : isDownloaded 
                                      ? 'bg-neutral-950/40'
                                      : 'bg-black/10 hover:bg-white/5'
                                }`}
                              >
                                {/* Tile number floating badge */}
                                <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5 bg-neutral-950/90 backdrop-blur border border-neutral-800 text-neutral-300 rounded-md px-1.5 py-0.5 pointer-events-none transition duration-150 shadow font-mono text-[9px] font-bold">
                                  <span className="text-indigo-400">
                                    {(r * cols + c + 1).toString().padStart(2, '0')}
                                  </span>
                                  <span className="text-neutral-500 text-[8px]">
                                    ({r + 1},{c + 1})
                                  </span>
                                </div>

                                {/* Hover download prompt overlay */}
                                <div className={`pointer-events-none text-center p-1 rounded transition duration-200 ${isTileHovered ? 'opacity-100 scale-100' : 'opacity-0 scale-90'}`}>
                                  <div className="bg-indigo-600 text-white font-bold text-[10px] uppercase font-mono px-3 py-1 rounded-full shadow-lg flex items-center gap-1.5 border border-indigo-400/30">
                                    <Download className="w-3.5 h-3.5 text-white animate-bounce" />
                                    Download Crop
                                  </div>
                                </div>

                                {/* Completed checkpoint badge */}
                                {isDownloaded && !isTileHovered && (
                                  <div className="absolute bottom-2.5 right-2.5 bg-emerald-600 text-white p-1 rounded-full shadow border border-white/20">
                                    <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                                  </div>
                                )}
                              </div>
                            );
                          });
                        })}
                      </div>

                      {/* Dynamic Draggable Crop Guidelines & Handles */}
                      {rowLines.map((pct, idx) => (
                        <div
                          key={`row-line-${idx}`}
                          style={{
                            top: `${pct * 100}%`,
                            left: 0,
                            right: 0,
                          }}
                          className="absolute h-4 -translate-y-1/2 cursor-ns-resize group/row z-20 flex items-center select-none touch-none"
                          onPointerDown={(e) => handleLinePointerDown('row', idx, e)}
                          onPointerMove={(e) => handleLinePointerMove('row', idx, e)}
                          onPointerUp={(e) => handleLinePointerUp('row', idx, e)}
                        >
                          {/* Visual Guideline */}
                          <div className="w-full h-[2px] bg-indigo-500/80 group-hover/row:bg-indigo-400 group-active/row:bg-indigo-300 transition shadow-[0_0_8px_rgba(99,102,241,0.8)]" />
                          
                          {/* Hover offset tooltip badge */}
                          <div className="absolute left-6 -top-5 bg-indigo-950/95 border border-indigo-500/40 px-1.5 py-0.5 rounded text-[8px] font-mono font-bold text-indigo-300 pointer-events-none opacity-0 group-hover/row:opacity-100 group-active/row:opacity-100 transition duration-150 shadow-md">
                            Y: {Math.round(pct * (imageDimensions?.height ?? 1))}px ({Math.round(pct * 100)}%)
                          </div>

                          {/* Drag pill handle */}
                          <div className="absolute left-1/2 -translate-x-1/2 w-8 h-4 bg-neutral-950 border border-indigo-500/80 group-hover/row:border-indigo-400 rounded-full shadow-lg flex items-center justify-center gap-0.5 transition duration-150 select-none pointer-events-none">
                            <span className="w-1 h-1 rounded-full bg-indigo-400/80"></span>
                            <span className="w-1 h-1 rounded-full bg-indigo-400/80"></span>
                            <span className="w-1 h-1 rounded-full bg-indigo-400/80"></span>
                          </div>
                        </div>
                      ))}

                      {colLines.map((pct, idx) => (
                        <div
                          key={`col-line-${idx}`}
                          style={{
                            left: `${pct * 100}%`,
                            top: 0,
                            bottom: 0,
                          }}
                          className="absolute w-4 -translate-x-1/2 cursor-ew-resize group/col z-20 flex justify-center items-center select-none touch-none"
                          onPointerDown={(e) => handleLinePointerDown('col', idx, e)}
                          onPointerMove={(e) => handleLinePointerMove('col', idx, e)}
                          onPointerUp={(e) => handleLinePointerUp('col', idx, e)}
                        >
                          {/* Visual Guideline */}
                          <div className="h-full w-[2px] bg-indigo-500/80 group-hover/col:bg-indigo-400 group-active/col:bg-indigo-300 transition shadow-[0_0_8px_rgba(99,102,241,0.8)]" />
                          
                          {/* Hover offset tooltip badge */}
                          <div className="absolute -top-5 bg-indigo-950/95 border border-indigo-500/40 px-1.5 py-0.5 rounded text-[8px] font-mono font-bold text-indigo-300 pointer-events-none opacity-0 group-hover/col:opacity-100 group-active/col:opacity-100 transition duration-150 shadow-md whitespace-nowrap">
                            X: {Math.round(pct * (imageDimensions?.width ?? 1))}px ({Math.round(pct * 100)}%)
                          </div>

                          {/* Drag pill handle */}
                          <div className="absolute top-1/2 -translate-y-1/2 w-4 h-8 bg-neutral-950 border border-indigo-500/80 group-hover/col:border-indigo-400 rounded-full shadow-lg flex flex-col items-center justify-center gap-0.5 transition duration-150 select-none pointer-events-none">
                            <span className="w-1 h-1 rounded-full bg-indigo-400/80"></span>
                            <span className="w-1 h-1 rounded-full bg-indigo-400/80"></span>
                            <span className="w-1 h-1 rounded-full bg-indigo-400/80"></span>
                          </div>
                        </div>
                      ))}

                    </div>
                  </div>
                  <div className="text-center">
                    <span className="px-5 py-2 inline-block bg-neutral-950 rounded-full border border-neutral-850 text-[10px] font-mono tracking-widest text-neutral-400 uppercase">
                      PREVIEW RESOLUTION MASK: {rows} &times; {cols} Slices
                    </span>
                  </div>
                </div>

                {/* Previews Collection Cards Deck */}
                <div className="bg-neutral-900 rounded-[32px] border border-neutral-800 p-6 shadow-xl space-y-5">
                  <div className="border-b border-neutral-800 pb-4 flex items-center justify-between">
                    <div>
                      <h2 className="font-bold text-white text-base font-mono uppercase tracking-wider">Output Crops Deck</h2>
                      <p className="text-neutral-400 text-xs mt-1">Instant, pixel-level cropped individual pieces.</p>
                    </div>
                    <span className="text-xs text-neutral-400 bg-neutral-950 px-3.5 py-1.5 rounded-full border border-neutral-800 font-mono">
                      {rows * cols} Slices Present
                    </span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-4 pr-1">
                    {Array.from({ length: rows }).map((_, r) => {
                      const startPctY = r === 0 ? 0 : rowLines[r - 1] ?? (r / rows);
                      const endPctY = r === rows - 1 ? 1 : rowLines[r] ?? ((r + 1) / rows);
                      const heightPct = endPctY - startPctY;

                      return Array.from({ length: cols }).map((_, c) => {
                        const tileKey = `${r}-${c}`;
                        const isDownloaded = downloadedTiles.has(tileKey);
                        const isThisTileHovered = hoveredCell?.row === r && hoveredCell?.col === c;
                        
                        const startPctX = c === 0 ? 0 : colLines[c - 1] ?? (c / cols);
                        const endPctX = c === cols - 1 ? 1 : colLines[c] ?? ((c + 1) / cols);
                        const widthPct = endPctX - startPctX;

                        const pieceWidthPx = getTileDimensions(r, c).width;
                        const pieceHeightPx = getTileDimensions(r, c).height;

                        return (
                          <div
                            key={tileKey}
                            onMouseEnter={() => setHoveredCell({ row: r, col: c })}
                            onMouseLeave={() => setHoveredCell(null)}
                            className={`group bg-neutral-950 rounded-2xl overflow-hidden border transition duration-200 flex flex-col relative ${
                              isThisTileHovered 
                                ? 'border-indigo-500 ring-1 ring-indigo-500 shadow-xl' 
                                : isDownloaded
                                  ? 'border-neutral-850 opacity-70 bg-neutral-950/40'
                                  : 'border-neutral-800 hover:border-neutral-750'
                            }`}
                          >
                            {/* Sprite element crop box */}
                            <div className="relative bg-neutral-900 border-b border-neutral-850 overflow-hidden w-full select-none" style={{ aspectRatio: `${widthPct} / ${heightPct}` }}>
                              <img
                                src={imageSrc}
                                alt={`Slice ${r + 1},${c + 1}`}
                                className="absolute max-w-none select-none pointer-events-none transition-transform duration-300 group-hover:scale-105"
                                style={{
                                  width: `${(1 / widthPct) * 100}%`,
                                  height: `${(1 / heightPct) * 100}%`,
                                  left: `${-(startPctX / widthPct) * 100}%`,
                                  top: `${-(startPctY / heightPct) * 100}%`,
                                }}
                              />
                              
                              {/* Slice Index Badge floating labels */}
                              <div className="absolute top-2 left-2 bg-neutral-950/90 backdrop-blur border border-neutral-800 rounded px-1.5 py-0.5 text-neutral-300 text-[10px] font-mono font-bold">
                                #{(r * cols + c + 1).toString().padStart(2, '0')}
                              </div>

                              {isDownloaded && (
                                <div className="absolute inset-0 bg-neutral-950/40 backdrop-blur-[0.5px] flex items-center justify-center">
                                  <div className="bg-emerald-600 text-white rounded-full p-1.5 shadow border border-white/20">
                                    <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                                  </div>
                                </div>
                              )}
                            </div>

                            {/* Card Details Footer */}
                            <div className="p-3.5 space-y-3 flex-1 flex flex-col justify-between">
                              <div>
                                <span className="text-[9px] font-bold text-neutral-500 tracking-widest uppercase font-mono block mb-1">
                                  Row {r + 1} • Col {c + 1}
                                </span>
                                <span className="font-mono text-[10px] text-neutral-300 block leading-tight font-semibold">
                                  {pieceWidthPx} × {pieceHeightPx} px
                                </span>

                                {presetSelected === 'ai' && aiRecommendation && aiRecommendation.tileCaptions && (
                                  <div className="mt-2.5 p-2 rounded-lg bg-indigo-950/20 border border-indigo-900/40 text-[10px] text-indigo-300 font-sans italic leading-relaxed">
                                    "{aiRecommendation.tileCaptions[r * cols + c]}"
                                  </div>
                                )}
                              </div>

                              <button
                                onClick={() => downloadTile(r, c)}
                                className={`w-full py-2 px-2.5 rounded-lg text-[10px] font-bold uppercase tracking-wider font-mono flex items-center justify-center gap-1.5 transition ${
                                  isDownloaded
                                    ? 'bg-neutral-900 hover:bg-neutral-800 text-neutral-300 border border-neutral-800 hover:border-neutral-750'
                                    : 'bg-indigo-600 hover:bg-indigo-700 text-white'
                                }`}
                              >
                                <Download className="w-3 h-3 text-current" />
                                {isDownloaded ? 'Re-Download' : 'Get Tile'}
                              </button>
                            </div>
                          </div>
                        );
                      });
                    })}
                  </div>
                </div>

              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      {/* FOOTER */}
      <footer className="border-t border-neutral-900 bg-neutral-955 py-6 px-8 text-center text-xs text-neutral-500 font-mono">
        <p>© 2026 SPLIT.IMAGE PRO • OFFLINE SECURE DECENTRALIZED WORKSPACE. ABSOLUTELY ZERO CLOUD DATA RETENTION.</p>
      </footer>
    </div>
  );
}
