from fastapi import APIRouter, HTTPException, UploadFile, File, Form
from fastapi.responses import JSONResponse
import base64
import json
import logging
from typing import Optional

from api.schemas import (
    AnalysisRequest, 
    AnalysisResponse,
    SummaryRequest,
    SummaryResponse,
    ExplanationRequest,
    ExplanationResponse
)
from ocr_engine import OCREngine
from content_detector import ContentDetector
from llm_client import LLMClient

router = APIRouter()
logger = logging.getLogger(__name__)

# Initialize components
ocr_engine = OCREngine()
content_detector = ContentDetector()
llm_client = LLMClient()

@router.post("/analyze", response_model=AnalysisResponse)
async def analyze_screen_content(request: AnalysisRequest):
    """Analyze screen content and answer user query"""
    try:
        logger.info("Received analysis request")
        
        # Decode base64 image
        if request.image:
            image_bytes = base64.b64decode(request.image)
            
            # Perform OCR
            ocr_result = ocr_engine.process_image(image_bytes)
            
            if not ocr_result["text"] or ocr_result["confidence"] < 0.1:
                return AnalysisResponse(
                    answer="I couldn't detect any readable text on the screen.",
                    references=[],
                    content_type="unknown",
                    confidence=ocr_result.get("confidence", 0.0)
                )
            
            # Detect content type
            content_type = content_detector.detect_content_type(ocr_result["text"])
            
            # Get LLM response
            llm_response = llm_client.analyze_content(
                screen_content=ocr_result["text"],
                user_query=request.query,
                content_type=content_type,
                context=request.options
            )
            
            return AnalysisResponse(**llm_response)
            
        elif request.text:
            # Direct text analysis (no OCR needed)
            content_type = content_detector.detect_content_type(request.text)
            
            llm_response = llm_client.analyze_content(
                screen_content=request.text,
                user_query=request.query,
                content_type=content_type,
                context=request.options
            )
            
            return AnalysisResponse(**llm_response)
            
        else:
            raise HTTPException(
                status_code=400, 
                detail="Either image or text must be provided"
            )
            
    except Exception as e:
        logger.error(f"Analysis error: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@router.post("/ocr")
async def perform_ocr(
    image: Optional[UploadFile] = File(None),
    image_base64: Optional[str] = Form(None)
):
    """Perform OCR on an image"""
    try:
        if image:
            image_bytes = await image.read()
        elif image_base64:
            image_bytes = base64.b64decode(image_base64)
        else:
            raise HTTPException(status_code=400, detail="No image provided")
        
        result = ocr_engine.process_image(image_bytes)
        
        # Get content type
        content_type = content_detector.detect_content_type(result["text"])
        
        return {
            "text": result["text"],
            "confidence": result["confidence"],
            "content_type": content_type,
            "boxes": result.get("boxes", []),
            "character_count": len(result["text"])
        }
        
    except Exception as e:
        logger.error(f"OCR error: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@router.post("/detect-content")
async def detect_content_type(
    text: str = Form(...)
):
    """Detect content type from text"""
    try:
        content_type = content_detector.detect_content_type(text)
        detailed = content_detector.get_detailed_analysis(text)
        
        return {
            "content_type": content_type,
            "detailed_analysis": detailed,
            "text_sample": text[:500]
        }
        
    except Exception as e:
        logger.error(f"Content detection error: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@router.post("/summarize", response_model=SummaryResponse)
async def summarize_content(request: SummaryRequest):
    """Summarize screen content"""
    try:
        # If image provided, do OCR first
        if request.image:
            image_bytes = base64.b64decode(request.image)
            ocr_result = ocr_engine.process_image(image_bytes)
            text = ocr_result["text"]
        else:
            text = request.text
        
        summary = llm_client.summarize_content(
            text, 
            max_length=request.max_length
        )
        
        return SummaryResponse(**summary)
        
    except Exception as e:
        logger.error(f"Summarization error: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@router.post("/explain", response_model=ExplanationResponse)
async def explain_content(request: ExplanationRequest):
    """Explain screen content"""
    try:
        # If image provided, do OCR first
        if request.image:
            image_bytes = base64.b64decode(request.image)
            ocr_result = ocr_engine.process_image(image_bytes)
            text = ocr_result["text"]
        else:
            text = request.text
        
        explanation = llm_client.explain_content(
            text, 
            target_element=request.target_element
        )
        
        return ExplanationResponse(**explanation)
        
    except Exception as e:
        logger.error(f"Explanation error: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@router.post("/fix-errors")
async def fix_errors(
    text: str = Form(...)
):
    """Fix errors in content (e.g., code errors)"""
    try:
        fixes = llm_client.fix_errors(text)
        return fixes
        
    except Exception as e:
        logger.error(f"Error fixing error: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@router.get("/health")
async def health():
    """Health check endpoint"""
    return {
        "status": "healthy",
        "service": "sightos-api",
        "version": "1.0.0"
    }

@router.get("/models")
async def list_models():
    """List available LLM models"""
    try:
        # This would need to be implemented based on your LLM provider
        return {
            "available_models": ["gpt-4", "gpt-3.5-turbo", "llama2"],
            "current_model": llm_client.config.model
        }
    except Exception as e:
        logger.error(f"Model listing error: {e}")
        raise HTTPException(status_code=500, detail=str(e))