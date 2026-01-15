import asyncio
import base64
import json
import logging
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from contextlib import asynccontextmanager
import websockets
import uvicorn

from api.routes import router as api_router
from ocr_engine import OCREngine
from content_detector import ContentDetector
from llm_client import LLMClient
from config.settings import settings

# Configure logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

# Global instances
ocr_engine = None
content_detector = None
llm_client = None
connected_clients = set()

@asynccontextmanager
async def lifespan(app: FastAPI):
    """Initialize and cleanup resources"""
    global ocr_engine, content_detector, llm_client
    
    # Startup
    logger.info("Initializing SightOS backend...")
    
    try:
        ocr_engine = OCREngine()
        content_detector = ContentDetector()
        llm_client = LLMClient()
        
        # Start WebSocket server
        asyncio.create_task(websocket_server())
        
        logger.info("Backend initialized successfully")
    except Exception as e:
        logger.error(f"Failed to initialize: {e}")
        raise
    
    yield
    
    # Cleanup
    logger.info("Shutting down backend...")

app = FastAPI(
    title="SightOS Backend API",
    description="AI Assistant for Screen Content Analysis",
    version="1.0.0",
    lifespan=lifespan
)

# CORS middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Include API routes
app.include_router(api_router, prefix="/api")

async def websocket_server():
    """WebSocket server for real-time updates"""
    async with websockets.serve(handle_websocket, "localhost", 8001):
        await asyncio.Future()  # Run forever

async def handle_websocket(websocket):
    """Handle WebSocket connections"""
    connected_clients.add(websocket)
    try:
        async for message in websocket:
            try:
                data = json.loads(message)
                await process_websocket_message(data, websocket)
            except json.JSONDecodeError:
                logger.error("Invalid JSON received")
    except websockets.exceptions.ConnectionClosed:
        pass
    finally:
        connected_clients.remove(websocket)

async def process_websocket_message(data: dict, websocket):
    """Process incoming WebSocket messages"""
    message_type = data.get("type")
    
    if message_type == "analyze_request":
        # Process analysis request
        image_data = data.get("image")
        query = data.get("query", "")
        
        if image_data:
            try:
                # Decode base64 image
                image_bytes = base64.b64decode(image_data)
                
                # Perform OCR
                ocr_results = ocr_engine.process_image(image_bytes)
                
                # Detect content type
                content_type = content_detector.detect_content_type(
                    ocr_results["text"]
                )
                
                # Send content type update
                await websocket.send(json.dumps({
                    "type": "content_type",
                    "content_type": content_type,
                    "confidence": 0.95
                }))
                
                # Send OCR results
                await websocket.send(json.dumps({
                    "type": "ocr_result",
                    "text": ocr_results["text"],
                    "content_type": content_type,
                    "confidence": ocr_results["confidence"]
                }))
                
                # Get LLM response
                response = llm_client.analyze_content(
                    screen_content=ocr_results["text"],
                    user_query=query,
                    content_type=content_type
                )
                
                # Send AI response
                await websocket.send(json.dumps({
                    "type": "llm_response",
                    "response": response["answer"],
                    "references": response["references"],
                    "content_type": content_type
                }))
                
            except Exception as e:
                logger.error(f"Analysis error: {e}")
                await websocket.send(json.dumps({
                    "type": "error",
                    "message": str(e)
                }))

@app.get("/health")
async def health_check():
    """Health check endpoint"""
    return {
        "status": "healthy",
        "service": "sightos-backend",
        "version": "1.0.0"
    }

if __name__ == "__main__":
    uvicorn.run(
        "main:app",
        host="0.0.0.0",
        port=8000,
        reload=True,
        log_level="info"
    )