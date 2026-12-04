import { useEffect, useRef, useState } from "react"
import {Pen, Circle, Square, Triangle, Save, type LucideIcon, Diamond, PenLine, TriangleRightIcon, Move, EraserIcon, SplinePointerIcon} from 'lucide-react'
import {Button} from '../components/ui/button'
import {drawShape, hitTest, invalidatePath, isBoxTool, moveShape, type Shape} from "./shapesDrawer"
type tool = {
  label: string,
  icon: LucideIcon
}

const TOOLS:tool[] = [
  {
    label: "pen",
    icon: Pen
  },
  {
    label: "line",
    icon: PenLine
  },
  {
    label: "pointer",
    icon: SplinePointerIcon
  },
  {
    label: "circle",
    icon: Circle
  },
  {
    label: "square",
    icon: Square
  },
  {
    label: "triangle",
    icon: Triangle
  },
  {
    label: "rightangletriangle",
    icon: TriangleRightIcon
  },
  {
    label: "diamond",
    icon: Diamond
  },
  {
    label: "move",
    icon: Move
  },  
]

export interface DrawingState {
  draft: Shape | null,
  grabbed: Shape | null,
  isDrawing:boolean,
  lastX:number,
  lastY:number,
  shapes: Shape[],
}

  const resizeCanvas=(mainCanvas:HTMLCanvasElement, previewCanvas:HTMLCanvasElement, redraw:()=>void)=>{
      const rect = mainCanvas.getBoundingClientRect();
      const previewCanvasReact = previewCanvas.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;

      const resize = (element:HTMLCanvasElement, rect:DOMRect) => {
        element.width = rect.width * dpr;
        element.height = rect.height * dpr;
        
        const ctx = element.getContext('2d')
        ctx?.setTransform(dpr, 0, 0, dpr, 0, 0); // Need to learn about setTransform
  
        // pen styling
        if(!ctx) return;
        ctx.lineWidth = 2;
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.strokeStyle = "black"
      }

      resize(mainCanvas, rect)
      resize(previewCanvas, previewCanvasReact)
      redraw() // Without calling render each time resize event will fire untill i redraw something on the canvas which eventually call the render funciton again will so nothing on the canvas
      
  }

  export const clear = (c:CanvasRenderingContext2D, el:HTMLCanvasElement)=> c.clearRect(0, 0, el.clientWidth, el.clientHeight)
    
  const render = (context:CanvasRenderingContext2D, canvas:HTMLCanvasElement, shapes:Shape[]):void => {
    clear(context, canvas)
    shapes.forEach(s => drawShape(context, s))
  }

  export const handleGetPosition=(event:MouseEvent, canvas:HTMLCanvasElement) => {
    const rect = canvas.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;

    return {x, y}
  }

function App() {

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const preveiewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [selectedTool, setSelectedTool] = useState<string | null>(null)
  const selectedToolRef = useRef<string | null>(selectedTool);
  const drawingStateRef = useRef<DrawingState>({
      draft: null,
      grabbed: null,
      isDrawing: false,
      lastX: 0,
      lastY: 0,
      shapes: [],
    });

  useEffect(() => {
    selectedToolRef.current = selectedTool
  },[selectedTool])

  
    let raf = 0;

    const onResize=(canvas: HTMLCanvasElement, previewCanvas:HTMLCanvasElement, redraw:()=>void)=>{
      cancelAnimationFrame(raf)
      raf = requestAnimationFrame(() => resizeCanvas(canvas, previewCanvas, redraw))
    }

    const handleStartDrawing = (event:PointerEvent, canvas:HTMLCanvasElement, tool:string | null, state:DrawingState) => {
      state.isDrawing = true;
      // previewCanvas.setPointerCapture(event.pointerId);
      canvas.setPointerCapture(event.pointerId);
      
      const {x, y} = handleGetPosition(event, canvas);
      // const tool = selectedToolRef.current;
      
      if(tool === 'move'){
        state.grabbed = [...state.shapes].reverse().find(s => hitTest(s, x, y)) ?? null;
        state.lastX = x;
        state.lastY = y;
        return;
      }

      const base = {
        id: crypto.randomUUID(),
        filled: false,
        strok: true,
        fillColor: '#000',
        strokColor: '#000'
      }

      if(tool === 'pen') state.draft = {...base, tool, closed: false, points:[{x,y}]};
      else if(isBoxTool(tool)) state.draft = {...base, tool, start:{x,y}, end:{x,y}};
    }

    const handleDrawing = (event:MouseEvent, canvas:HTMLCanvasElement, state:DrawingState, ctx:CanvasRenderingContext2D, redraw:()=> void) => {
      if(!state.isDrawing) return;
      const p = handleGetPosition(event, canvas);
      
      if(state.grabbed){
        moveShape(state.grabbed, p.x - state.lastX, p.y - state.lastY);
        state.lastX = p.x;
        state.lastY = p.y;
        redraw();
        return;
      }

      if(!state.draft) return;
      if(state.draft.tool === 'pen') state.draft.points.push(p);
      else state.draft.end = p;
      invalidatePath(state.draft);
      
      clear(ctx, canvas);
      drawShape(ctx, state.draft);
    }

    const handleStopDrawing=(canvas:HTMLCanvasElement, state:DrawingState, ctx:CanvasRenderingContext2D, redraw:()=> void)=>{
      if(!state.isDrawing) return;
      state.isDrawing = false;
      state.grabbed = null;
      if(state.draft){
        state.shapes.push(state.draft);
        state.draft = null;
        clear(ctx, canvas);
        redraw();
      }
    }

  useEffect(()=>{
    const canvas = canvasRef.current;
    const previewCanvas = preveiewCanvasRef.current;
    if(!canvas || !previewCanvas) return;

    const context = canvas.getContext('2d');
    const previewCanvasContext = previewCanvas.getContext('2d');
    if (!context || !previewCanvasContext) return;

    const state:DrawingState = drawingStateRef.current;
  
    const redraw = () => render(context, canvas, state.shapes);
    const resize= () => onResize(canvas, previewCanvas, redraw);
    
    resize();

    const startDrawing = (event:PointerEvent) => handleStartDrawing(event, previewCanvas, selectedToolRef.current, state);

    const draw = (event:MouseEvent) => handleDrawing(event, previewCanvas, state, previewCanvasContext, redraw);

    const stopDrawing = () => handleStopDrawing(previewCanvas, state, previewCanvasContext, redraw);
    
    window.addEventListener('resize', resize);
    previewCanvas.addEventListener('pointerdown', startDrawing);
    previewCanvas.addEventListener('pointermove', draw);
    previewCanvas.addEventListener('pointerup', stopDrawing);
    previewCanvas.addEventListener('pointercancel', stopDrawing)

    return () => {    
      window.removeEventListener('resize', resize);
      cancelAnimationFrame(raf);
      previewCanvas.removeEventListener('pointerdown', startDrawing);
      previewCanvas.removeEventListener('pointermove', draw);
      previewCanvas.removeEventListener('pointerup', stopDrawing);
      previewCanvas.removeEventListener('pointercancel', stopDrawing)
    }
  },[]);

  

  const handleToolSelection=(tool:string)=> setSelectedTool(tool)



  // console.log(selectedTool)
  const saveCanvasImage = () =>{
    const canvas = canvasRef.current
    if(!canvas) return
    const dataUrl = canvas.toDataURL('image/png');
    const link = document.createElement('a')
    link.href = dataUrl;
    link.download = 'canvas.png';
    link.click()
  }

  const clearCanvas = () =>{
    const drawingState = drawingStateRef.current
    const mainCanvas = canvasRef.current;
    const mainCanvasContext = mainCanvas?.getContext('2d')
    const previewCanvas = preveiewCanvasRef.current;
    const previewCanvasContext = previewCanvas?.getContext('2d')
    if(!mainCanvas || !mainCanvasContext || !previewCanvas || !previewCanvasContext) return;
    clear(mainCanvasContext, mainCanvas)
    clear(previewCanvasContext, previewCanvas)
    drawingState.shapes.length = 0;
    drawingState.draft = null;
    drawingState.grabbed = null;
    drawingState.isDrawing  = false
  }

  

type ACTION = {
  label: string,
  icon: LucideIcon,
  action: () => void,
}

const ACTIONS:ACTION[] = [
  {
    label: "save",
    icon: Save,
    action: saveCanvasImage
  },
  {
    label: "clear",
    icon: EraserIcon,
    action: clearCanvas
  }
]
  return (
    <>
      <div className="w-screen h-screen bg-slate-100 overflow-hidden relative">
        <canvas ref={canvasRef}
        className="inset-0 absolute w-full h-full bg-white"/>
       <canvas ref={preveiewCanvasRef}
        className="inset-0 absolute w-full h-full"/>
        <div className="absolute bottom-3 left-1/2 -translate-x-1/2 bg-slate-300 shadow-2xl p-4 flex justify-center align-middle rounded-sm">
          <div className="flex justify-between align-middle items-center gap-x-7">
            {TOOLS.map((tool) =>{ 
              const Icon = tool.icon
              return(
              <Button key={tool.label} variant={'outline'} size={'icon'} onClick={()=> handleToolSelection(tool.label)} 
              className={`px-5 py-2 rounded-sm 
                ${selectedTool === tool.label
                  ? "bg-slate-900 text-white hover:bg-slate-800 hover:text-white"
                  : "bg-white text-black hover:bg-slate-100 hover:text-black"
                }
              `}>
                <Icon size={24}/>
              </Button>
              )
            })}

            {ACTIONS.map((action) =>{ 
              const Icon = action.icon
              return(
              <Button 
                variant={'outline'} 
                size={'icon'} 
                onClick={action.action} 
                className={`px-5 py-2 rounded-sm 
                  ${selectedTool === action.label
                    ? "bg-slate-900 text-white hover:bg-slate-800 hover:text-white"
                    : "bg-white text-black hover:bg-slate-100 hover:text-black"
                  }
                `}
                key={action.label}
              >
                <Icon size={24}/>
              </Button>
              )
            })}
          </div>
        </div>
      </div>
    </>
  )
}

export default App
