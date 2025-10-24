import React, { useRef, useEffect, useState, useImperativeHandle, forwardRef, useCallback } from 'react';
import Panel from './Panel';
import CircleBrushIcon from './icons/CircleBrushIcon';
import EraserIcon from './icons/EraserIcon';
import HandIcon from './icons/HandIcon';
import UndoIcon from './icons/UndoIcon';
import RedoIcon from './icons/RedoIcon';
import FullScreenIcon from './icons/FullScreenIcon';

type Tool = 'brush' | 'eraser' | 'pan';

interface DrawWorkspaceProps {
    imageSrc: string | null;
}

interface DrawWorkspaceHandle {
    exportData: () => Promise<{ mask: string | null; description: string }>;
}

const DrawWorkspace = forwardRef<DrawWorkspaceHandle, DrawWorkspaceProps>(({ imageSrc }, ref) => {
    const containerRef = useRef<HTMLDivElement>(null);
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const contextRef = useRef<CanvasRenderingContext2D | null>(null);
    const maskCanvasRef = useRef<HTMLCanvasElement | null>(null);
    const maskContextRef = useRef<CanvasRenderingContext2D | null>(null);
    const imageRef = useRef<HTMLImageElement | null>(null);
    const lastPointRef = useRef<{ x: number; y: number } | null>(null);
    
    const [isDrawing, setIsDrawing] = useState(false);
    const [activeTool, setActiveTool] = useState<Tool>('brush');
    const [brushSize, setBrushSize] = useState(30);
    const [zoom, setZoom] = useState(1);
    const [panOffset, setPanOffset] = useState({ x: 0, y: 0 });
    const [isPanning, setIsPanning] = useState(false);
    const [panStart, setPanStart] = useState({ x: 0, y: 0 });
    const [history, setHistory] = useState<ImageData[]>([]);
    const [historyIndex, setHistoryIndex] = useState(-1);
    const [isFullScreen, setIsFullScreen] = useState(false);
    const [paintDescription, setPaintDescription] = useState('');
    const [displayConfig, setDisplayConfig] = useState({ width: 0, height: 0, top: 0, left: 0 });


    useImperativeHandle(ref, () => ({
        exportData: async () => {
            if (!canvasRef.current || historyIndex < 0 || !imageSrc) {
                return { mask: null, description: paintDescription };
            }
            const maskCanvas = document.createElement('canvas');
            const img = new Image();
            
            return new Promise((resolve) => {
                img.onload = () => {
                    maskCanvas.width = img.naturalWidth;
                    maskCanvas.height = img.naturalHeight;
                    const maskCtx = maskCanvas.getContext('2d');
                    if (maskCtx && canvasRef.current && history[historyIndex]) {
                        const tempCanvas = document.createElement('canvas');
                        tempCanvas.width = canvasRef.current.width;
                        tempCanvas.height = canvasRef.current.height;
                        const tempCtx = tempCanvas.getContext('2d');
                        if (tempCtx) {
                           tempCtx.putImageData(history[historyIndex], 0, 0);
                           maskCtx.drawImage(tempCanvas, 0, 0, maskCanvas.width, maskCanvas.height);
                           resolve({
                               mask: maskCanvas.toDataURL('image/png'),
                               description: paintDescription
                           });
                        } else {
                           resolve({ mask: null, description: paintDescription });
                        }
                    } else {
                        resolve({ mask: null, description: paintDescription });
                    }
                };
                img.onerror = () => resolve({ mask: null, description: paintDescription });
                img.src = imageSrc;
            });
        }
    }));

    const calculateDisplayConfig = useCallback(() => {
        const container = containerRef.current;
        const image = imageRef.current;
        if (!container || !image) {
            setDisplayConfig({ width: 0, height: 0, top: 0, left: 0 });
            return;
        }

        const containerW = container.clientWidth;
        const containerH = container.clientHeight;
        const imageW = image.naturalWidth;
        const imageH = image.naturalHeight;

        if (containerW === 0 || containerH === 0 || imageW === 0 || imageH === 0) return;

        const imageRatio = imageW / imageH;
        const containerRatio = containerW / containerH;

        let dWidth, dHeight, dTop, dLeft;

        if (imageRatio > containerRatio) {
            dWidth = containerW;
            dHeight = containerW / imageRatio;
            dTop = (containerH - dHeight) / 2;
            dLeft = 0;
        } else {
            dHeight = containerH;
            dWidth = containerH * imageRatio;
            dLeft = (containerW - dWidth) / 2;
            dTop = 0;
        }
        setDisplayConfig({ width: dWidth, height: dHeight, top: dTop, left: dLeft });
    }, []);

    const renderVisibleMask = useCallback(() => {
        const maskCanvas = maskCanvasRef.current;
        const visibleCanvas = canvasRef.current;
        const visibleCtx = contextRef.current;

        if (maskCanvas && visibleCanvas && visibleCtx) {
            visibleCtx.clearRect(0, 0, visibleCanvas.width, visibleCanvas.height);
            
            // Set the fill style for the mask view
            visibleCtx.fillStyle = 'rgba(255, 0, 0, 0.7)';
            
            // Draw the mask canvas content onto the visible canvas
            visibleCtx.drawImage(maskCanvas, 0, 0);
            
            // Use 'source-in' to color only the drawn parts of the mask
            visibleCtx.globalCompositeOperation = 'source-in';
            visibleCtx.fillRect(0, 0, visibleCanvas.width, visibleCanvas.height);
            
            // Reset composite operation
            visibleCtx.globalCompositeOperation = 'source-over';
        }
    }, []);

    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        contextRef.current = canvas.getContext('2d', { willReadFrequently: true });
        
        if (imageSrc) {
            const image = new Image();
            image.crossOrigin = "anonymous";
            image.onload = () => {
                imageRef.current = image;
                canvas.width = image.naturalWidth;
                canvas.height = image.naturalHeight;
                
                const maskCanvas = document.createElement('canvas');
                maskCanvas.width = image.naturalWidth;
                maskCanvas.height = image.naturalHeight;
                maskCanvasRef.current = maskCanvas;
                const maskCtx = maskCanvas.getContext('2d', { willReadFrequently: true });
                maskContextRef.current = maskCtx;

                calculateDisplayConfig();

                if (contextRef.current && maskCtx) {
                    contextRef.current.clearRect(0, 0, canvas.width, canvas.height);
                    maskCtx.clearRect(0, 0, maskCanvas.width, maskCanvas.height);
                    const blankImageData = maskCtx.getImageData(0, 0, maskCanvas.width, maskCanvas.height);
                    setHistory([blankImageData]);
                    setHistoryIndex(0);
                }
                setZoom(1);
                setPanOffset({x: 0, y: 0});
            };
            image.src = imageSrc;
        } else {
             imageRef.current = null;
             if (contextRef.current) {
                const w = canvas.clientWidth || 300;
                const h = canvas.clientHeight || 150;
                canvas.width = w;
                canvas.height = h;
                contextRef.current.clearRect(0, 0, w, h);
             }
             setHistory([]);
             setHistoryIndex(-1);
             calculateDisplayConfig();
        }
    }, [imageSrc, calculateDisplayConfig]);

    useEffect(() => {
        calculateDisplayConfig();
        const handleResize = () => calculateDisplayConfig();
        window.addEventListener('resize', handleResize);
        return () => {
            window.removeEventListener('resize', handleResize);
        };
    }, [isFullScreen, calculateDisplayConfig]);

    const saveState = () => {
        const maskCanvas = maskCanvasRef.current;
        const maskCtx = maskContextRef.current;
        if (!maskCanvas || !maskCtx) return;
        const imageData = maskCtx.getImageData(0, 0, maskCanvas.width, maskCanvas.height);
        
        const newHistory = history.slice(0, historyIndex + 1);
        newHistory.push(imageData);
        
        setHistory(newHistory);
        setHistoryIndex(newHistory.length - 1);
    };

    const undo = () => {
        if (historyIndex > 0) {
            setHistoryIndex(prev => prev - 1);
        }
    };
    
    const redo = () => {
        if (historyIndex < history.length - 1) {
            setHistoryIndex(prev => prev + 1);
        }
    };

    const resetView = () => {
        setZoom(1);
        setPanOffset({ x: 0, y: 0 });
    };

    useEffect(() => {
        if (history.length > 0 && historyIndex >= 0 && history[historyIndex]) {
            const maskCtx = maskContextRef.current;
            if (maskCtx) {
                 maskCtx.putImageData(history[historyIndex], 0, 0);
                 renderVisibleMask();
            }
        }
    }, [historyIndex, history, renderVisibleMask]);

    const getMousePos = (e: React.MouseEvent): { x: number; y: number } | null => {
        const canvas = canvasRef.current;
        const container = containerRef.current;
        if (!canvas || !container || !imageRef.current || displayConfig.width === 0) {
            return null;
        }
    
        const containerRect = container.getBoundingClientRect();
        
        const mouseX = e.clientX - containerRect.left;
        const mouseY = e.clientY - containerRect.top;
    
        const unpannedX = mouseX - panOffset.x;
        const unpannedY = mouseY - panOffset.y;

        const unpositionedX = unpannedX - displayConfig.left;
        const unpositionedY = unpannedY - displayConfig.top;
    
        const unzoomedX = unpositionedX / zoom;
        const unzoomedY = unpositionedY / zoom;

        if (unzoomedX < 0 || unzoomedX > displayConfig.width || unzoomedY < 0 || unzoomedY > displayConfig.height) {
            return null;
        }
    
        const scaleX = canvas.width / displayConfig.width;
        const scaleY = canvas.height / displayConfig.height;
    
        const bitmapX = unzoomedX * scaleX;
        const bitmapY = unzoomedY * scaleY;
    
        return { x: bitmapX, y: bitmapY };
    };

    const drawDot = (x: number, y: number) => {
        const maskCtx = maskContextRef.current;
        if (!maskCtx) return;

        maskCtx.beginPath();
        maskCtx.arc(x, y, brushSize / 2, 0, Math.PI * 2, false);

        if (activeTool === 'eraser') {
            maskCtx.globalCompositeOperation = 'destination-out';
            maskCtx.fill();
        } else { // Brush
            maskCtx.globalCompositeOperation = 'source-over';
            maskCtx.fillStyle = '#D6B773'; // Solid color for the data layer
            maskCtx.fill();
        }
    };

    const startDrawing = (e: React.MouseEvent) => {
        if (activeTool === 'pan') {
            setIsPanning(true);
            setPanStart({ x: e.clientX - panOffset.x, y: e.clientY - panOffset.y });
            return;
        }

        const pos = getMousePos(e);
        if (!pos) return;

        setIsDrawing(true);
        lastPointRef.current = pos;
        drawDot(pos.x, pos.y);
        renderVisibleMask();
    };

    const draw = (e: React.MouseEvent) => {
        if (isPanning) {
            setPanOffset({ x: e.clientX - panStart.x, y: e.clientY - panStart.y });
            return;
        }

        if (!isDrawing) return;
        
        const currentPos = getMousePos(e);
        const lastPos = lastPointRef.current;

        if (!currentPos || !lastPos) {
            if (isDrawing) stopDrawing();
            return;
        }

        const dist = Math.hypot(currentPos.x - lastPos.x, currentPos.y - lastPos.y);
        const angle = Math.atan2(currentPos.y - lastPos.y, currentPos.x - lastPos.x);

        const step = brushSize / 4 < 1 ? 1 : brushSize / 4;
        
        for (let i = 0; i < dist; i += step) {
            const x = lastPos.x + (Math.cos(angle) * i);
            const y = lastPos.y + (Math.sin(angle) * i);
            drawDot(x, y);
        }
        drawDot(currentPos.x, currentPos.y);
        
        lastPointRef.current = currentPos;
        renderVisibleMask();
    };

    const stopDrawing = () => {
        if (isDrawing) {
            saveState();
        }
        setIsDrawing(false);
        setIsPanning(false);
        lastPointRef.current = null;
    };

    const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
        e.preventDefault();
        const container = containerRef.current;
        if (!container) return;
        const rect = container.getBoundingClientRect();
        
        const mouseX = e.clientX - rect.left;
        const mouseY = e.clientY - rect.top;

        const delta = e.deltaY * -0.001;
        const newZoom = Math.min(Math.max(0.1, zoom + delta), 10);
        
        const zoomFactor = newZoom / zoom;
        const newPanX = mouseX - (mouseX - panOffset.x) * zoomFactor;
        const newPanY = mouseY - (mouseY - panOffset.y) * zoomFactor;

        setZoom(newZoom);
        setPanOffset({ x: newPanX, y: newPanY });
    };
    
    const getCursor = () => {
        switch(activeTool) {
            case 'brush': return 'crosshair';
            case 'eraser': return 'crosshair';
            case 'pan': return isPanning ? 'grabbing' : 'grab';
            default: return 'default';
        }
    };

    const ToolButton: React.FC<{
        label: string;
        tool?: Tool;
        onClick?: () => void;
        isActive?: boolean;
        disabled?: boolean;
        children: React.ReactNode;
    }> = ({ label, tool, onClick, isActive, disabled = false, children }) => (
        <button
            aria-label={label}
            onClick={() => {
                if (tool) setActiveTool(tool);
                if (onClick) onClick();
            }}
            disabled={disabled}
            className={`p-2 rounded-lg transition-colors ${
                isActive
                    ? 'bg-[#d6b773] text-[#10252e] shadow-lg'
                    : 'bg-black/40 text-[#f2d58c] hover:bg-black/60'
            } disabled:opacity-50 disabled:cursor-not-allowed`}
        >
            {children}
        </button>
    );

    return (
        <div className={`flex flex-col h-full gap-4 ${isFullScreen ? 'fixed inset-0 bg-[#10252e] z-50 p-4' : ''}`}>
             <Panel className="flex-grow flex flex-col p-2 relative overflow-hidden">
                {!imageSrc ? (
                     <div className="w-full h-full flex items-center justify-center text-center text-gray-600 dark:text-gray-400">
                        الرجاء رفع صورة أصلية أولاً لبدء الرسم.
                    </div>
                ) : (
                    <div 
                        ref={containerRef} 
                        onWheel={handleWheel} 
                        onMouseDown={startDrawing}
                        onMouseMove={draw}
                        onMouseUp={stopDrawing}
                        onMouseLeave={stopDrawing}
                        style={{ cursor: getCursor() }}
                        className="w-full h-full relative overflow-hidden bg-white/10 dark:bg-black/20 rounded-2xl touch-none"
                    >
                         <div
                            className="absolute pointer-events-none"
                            style={{
                                width: `${displayConfig.width}px`,
                                height: `${displayConfig.height}px`,
                                top: `${displayConfig.top}px`,
                                left: `${displayConfig.left}px`,
                                transform: `translate(${panOffset.x}px, ${panOffset.y}px) scale(${zoom})`,
                                transformOrigin: 'top left',
                                willChange: 'transform',
                            }}
                        >
                            <img 
                                src={imageSrc} 
                                alt="Drawing background"
                                className="absolute top-0 left-0 w-full h-full object-contain"
                            />
                            <canvas
                                ref={canvasRef}
                                width={imageRef.current?.naturalWidth}
                                height={imageRef.current?.naturalHeight}
                                className="absolute top-0 left-0 w-full h-full"
                            />
                        </div>

                         <div className="absolute top-2 right-2 flex flex-col gap-2 bg-black/20 backdrop-blur-sm p-2 rounded-xl border border-d6b773/20 z-10">
                            <ToolButton label="Brush" tool="brush" isActive={activeTool === 'brush'}>
                                <CircleBrushIcon />
                            </ToolButton>
                            <ToolButton label="Eraser" tool="eraser" isActive={activeTool === 'eraser'}>
                                <EraserIcon />
                            </ToolButton>
                            <hr className="border-d6b773/20"/>
                            <ToolButton label="Pan" tool="pan" isActive={activeTool === 'pan'}>
                                <HandIcon />
                            </ToolButton>
                         </div>

                        <div className="absolute bottom-2 right-2 flex items-center gap-2 bg-black/20 backdrop-blur-sm p-2 rounded-xl border border-d6b773/20 z-10">
                            <button
                                aria-label="تراجع"
                                onClick={undo}
                                disabled={historyIndex <= 0}
                                className="py-1 px-4 text-sm rounded-lg font-medium transition-colors bg-black/40 text-[#f2d58c] hover:bg-black/60 disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                                تراجع
                            </button>
                            <button
                                aria-label="تقدم"
                                onClick={redo}
                                disabled={historyIndex >= history.length - 1}
                                className="py-1 px-4 text-sm rounded-lg font-medium transition-colors bg-black/40 text-[#f2d58c] hover:bg-black/60 disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                                تقدم
                            </button>
                            <button
                                aria-label="توسيط"
                                onClick={resetView}
                                className="py-1 px-4 text-sm rounded-lg font-medium transition-colors bg-black/40 text-[#f2d58c] hover:bg-black/60"
                            >
                                توسيط
                            </button>
                            <button
                                aria-label={isFullScreen ? "إغلاق ملء الشاشة" : "توسيع"}
                                onClick={() => setIsFullScreen(!isFullScreen)}
                                className="py-1 px-4 text-sm rounded-lg font-medium transition-colors bg-black/40 text-[#f2d58c] hover:bg-black/60 disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                                توسيع
                            </button>
                        </div>

                         {activeTool !== 'pan' && (
                            <div className="absolute bottom-2 left-2 bg-black/20 backdrop-blur-sm p-2 rounded-xl border border-d6b773/20 text-white w-40 z-10">
                                <label className="text-xs text-[#f2d58c]">حجم الفرشاة: {brushSize}</label>
                                <input
                                    type="range"
                                    min="1"
                                    max="200"
                                    value={brushSize}
                                    onChange={e => setBrushSize(Number(e.target.value))}
                                    className="w-full h-1 bg-white/30 rounded-lg appearance-none cursor-pointer accent-[#d6b773]"
                                />
                            </div>
                        )}
                    </div>
                )}
            </Panel>
            <Panel>
                <h2 className="text-xl font-semibold text-[#d6b773] text-shadow-gold mb-2">وصف الجزء المرسوم</h2>
                <textarea
                    value={paintDescription}
                    onChange={(e) => setPaintDescription(e.target.value)}
                    placeholder="مثال: غير لون هذا الجزء إلى الأحمر"
                    rows={3}
                    className="w-full bg-white/30 dark:bg-black/30 p-3 rounded-xl border border-d6b773/50 focus:ring-[#f2d58c] focus:border-[#f2d58c] text-gray-800 dark:text-gray-200"
                    disabled={!imageSrc}
                />
            </Panel>
        </div>
    );
});

export default DrawWorkspace;