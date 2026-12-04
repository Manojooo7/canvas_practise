import { drawShape, hitTest, invalidatePath, isBoxTool, moveShape, type Shape } from "../shapesDrawer";
import {create} from 'zustand'
import {
    Pen, 
    Circle, 
    Square, 
    Triangle, 
    type LucideIcon, 
    Diamond, 
    PenLine, 
    TriangleRightIcon, 
    Move, 
    SplinePointerIcon
} from 'lucide-react'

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
] satisfies {label: string, icon:LucideIcon}[];

type ToolName = typeof TOOLS[number]["label"]

type BaseShape = {
  id: string,
  isFilled: boolean,
  isStrok: boolean,
  fillColor: string,
  strokeColor: string,
}

type PenShape = BaseShape & {
  selectedTool: 'pen',
  closed: boolean,
  points: {x:number, y:number}[]
}

type BoxShape = BaseShape & {
  selectedTool: 'circle' | 'square' | 'triangle' | 'rightangletriangle' | 'diamond' | 'line';
  start: {x:number, y:number},
  end:{ x:number, y:number},
}



interface DrawingState {
  draft: Shape | null,
  grabbed: Shape | null,
  isDrawing:boolean,
  lastX:number,
  lastY:number,
  shapes: Shape[],
}

const HISTORY_LIMIT = 50;

const handleClear = (c:CanvasRenderingContext2D, el:HTMLCanvasElement)=> c.clearRect(0, 0, el.clientWidth, el.clientHeight);

const resize = (element:HTMLCanvasElement, rect:DOMRect, dpr:number) => {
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

const handleGetPosition =(event:MouseEvent, canvas:HTMLCanvasElement) => {
    const rect = canvas.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;

    return {x, y}
}

const handleRender =(context:CanvasRenderingContext2D, canvas:HTMLCanvasElement, shapes:Shape[]):void => {
  handleClear(context, canvas)
  shapes.forEach(s => drawShape(context, s))
};

// const handleRedraw = () => render(context, canvas, state.shapes);

export type DrawingStore =  {
    mainCanvas: HTMLCanvasElement | null,
    previewCanvas: HTMLCanvasElement | null,

    draft: Shape | null,
    grabbed: Shape | null,
    isDrawing:boolean,
    lastX:number,
    lastY:number,
    shapes: Shape[],
    
    past: Shape[][],
    future: Shape[][],
    isInTransaction: boolean,
    transactionSnapShot: Shape[] | null,

    clipboard: Shape[],
  
    isDirty: boolean,
    selectedTool: ToolName | null,
  
    initCanvas:(
      mainCanvas:HTMLCanvasElement, 
      previewCanvas:HTMLCanvasElement,
      selectedTool:ToolName
    ) => void,
    handleResizeCanvas: () => void,
    handleStartDrawing: (
      event:PointerEvent,
    ) => void,
    handleDrawing: (
      event:MouseEvent, 
      canvas:HTMLCanvasElement, 
      state:DrawingStore, 
      ctx:CanvasRenderingContext2D, 
      redraw:()=> void
    ) => void,
    handleStopDrawing: (
      canvas:HTMLCanvasElement, 
      state:DrawingStore, 
      ctx:CanvasRenderingContext2D, 
      redraw:()=> void
    ) => void,
    handleSaveCanvas: (
      canvas:HTMLCanvasElement
    ) => void,
}



const DrawingStore = create<DrawingStore>()((set, get) => ({
    
    mainCanvas: null,
    previewCanvas: null,

    draft: null,
    grabbed: null,
    isDrawing: false,

    lastX: 0,
    lastY: 0,

    shapes: [],
    past: [],
    future: [],
    clipboard: [],

    isInTransaction: false,
    transactionSnapShot: null,

    isDirty: false,
    selectedTool: null,

    initCanvas:(mainCanvas:HTMLCanvasElement, previewCanvas:HTMLCanvasElement, selectedTool:ToolName) =>{
      set(() =>({
        mainCanvas,
        previewCanvas,
        selectedTool
      }))
    },



    handleResizeCanvas: ()=>{
      const {mainCanvas, previewCanvas, shapes} = get()
      if(!mainCanvas || !previewCanvas) return;
      const context = mainCanvas.getContext('2d')
      if(!context) return;
      const rect = mainCanvas.getBoundingClientRect();
      const previewCanvasReact = previewCanvas.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      resize(mainCanvas, rect, dpr)
      resize(previewCanvas, previewCanvasReact, dpr)
      handleRender(context, mainCanvas, shapes)
    },

    

    // handleStartDrawing:() => {},
    // handleDrawing:() => {},
    // handleStopDrawing:() => {},
    handleSaveCanvas: () => {},

    handleStartDrawing: (event:PointerEvent) => {
      let {isDrawing,previewCanvas,selectedTool, grabbed, shapes,lastX, lastY, draft} = get()
      if(!previewCanvas) return;
      isDrawing= true;
      previewCanvas.setPointerCapture(event.pointerId);
      
      const {x, y} = handleGetPosition(event, previewCanvas);
      // const tool = selectedToolRef.current;
      
      if(selectedTool === 'move'){
        grabbed = [...shapes].reverse().find(s => hitTest(s, x, y)) ?? null;
        lastX = x;
        lastY = y;
        return;
      }

      const base = {
        id: crypto.randomUUID(),
        filled: false,
        strok: true,
        fillColor: '#000',
        strokColor: '#000'
      }

      if(selectedTool === 'pen') draft = {...base, selectedTool, closed: false, points:[{x,y}]};
      else if(isBoxTool(selectedTool)) draft = {...base, selectedTool, start:{x,y}, end:{x,y}};
    },

    handleDrawing:(event:MouseEvent, canvas:HTMLCanvasElement, state:DrawingState, ctx:CanvasRenderingContext2D, redraw:()=> void) => {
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
      
      handleClear(ctx, canvas);
      drawShape(ctx, state.draft);
    },


    handleStopDrawing:(canvas:HTMLCanvasElement, state:DrawingState, ctx:CanvasRenderingContext2D, redraw:()=> void)=>{
      if(!state.isDrawing) return;
      state.isDrawing = false;
      state.grabbed = null;
      if(state.draft){
        state.shapes.push(state.draft);
        state.draft = null;
        handleClear(ctx, canvas);
        redraw();
      }
    }
    
}))
