from pydantic import BaseModel, Field
from typing import Optional, List, Dict, Any
from enum import Enum

class ContentType(str, Enum):
    GENERAL = "general"
    CODE = "code"
    ERROR = "error"
    MATH = "math"
    MCQ = "mcq"
    FORM = "form"
    DOCUMENT = "document"
    WEBPAGE = "webpage"
    UNKNOWN = "unknown"

class AnalysisRequest(BaseModel):
    """Request schema for content analysis"""
    image: Optional[str] = Field(
        None,
        description="Base64 encoded image of the screen"
    )
    text: Optional[str] = Field(
        None,
        description="Direct text content (alternative to image)"
    )
    query: str = Field(
        ...,
        description="User's question about the screen content"
    )
    options: Optional[Dict[str, Any]] = Field(
        default_factory=dict,
        description="Additional options for analysis"
    )

class AnalysisResponse(BaseModel):
    """Response schema for content analysis"""
    answer: str = Field(..., description="AI's response to the query")
    references: List[str] = Field(
        default_factory=list,
        description="References to specific parts of the screen content"
    )
    content_type: ContentType = Field(
        ContentType.GENERAL,
        description="Detected type of content"
    )
    confidence: float = Field(
        0.0,
        ge=0.0,
        le=1.0,
        description="Confidence score for the analysis"
    )
    metadata: Optional[Dict[str, Any]] = Field(
        default_factory=dict,
        description="Additional metadata about the analysis"
    )

class SummaryRequest(BaseModel):
    """Request schema for content summarization"""
    image: Optional[str] = Field(
        None,
        description="Base64 encoded image"
    )
    text: Optional[str] = Field(
        None,
        description="Text content to summarize"
    )
    max_length: int = Field(
        300,
        ge=50,
        le=1000,
        description="Maximum length of summary in words"
    )

class SummaryResponse(BaseModel):
    """Response schema for summarization"""
    summary: str = Field(..., description="Generated summary")
    length: int = Field(..., description="Length of summary in characters")
    content_covered: float = Field(
        0.0,
        ge=0.0,
        le=100.0,
        description="Percentage of original content covered"
    )

class ExplanationRequest(BaseModel):
    """Request schema for content explanation"""
    image: Optional[str] = Field(None, description="Base64 encoded image")
    text: Optional[str] = Field(None, description="Text content to explain")
    target_element: Optional[str] = Field(
        None,
        description="Specific element to explain (e.g., 'line 15', 'the formula')"
    )

class ExplanationResponse(BaseModel):
    """Response schema for explanation"""
    explanation: str = Field(..., description="Detailed explanation")
    target: str = Field(..., description="What was explained")
    complexity_level: Optional[str] = Field(
        "intermediate",
        description="Complexity level of explanation"
    )

class OCRResult(BaseModel):
    """Schema for OCR results"""
    text: str = Field(..., description="Extracted text")
    confidence: float = Field(
        ...,
        ge=0.0,
        le=1.0,
        description="Confidence score for OCR"
    )
    content_type: ContentType = Field(..., description="Detected content type")
    boxes: List[List[int]] = Field(
        default_factory=list,
        description="Bounding boxes for text regions"
    )
    character_count: int = Field(..., description="Number of characters extracted")

class ContentAnalysis(BaseModel):
    """Schema for detailed content analysis"""
    primary_type: ContentType = Field(..., description="Primary content type")
    confidence: float = Field(..., description="Detection confidence")
    subtypes: List[str] = Field(
        default_factory=list,
        description="Subtypes or specific categories"
    )
    metadata: Dict[str, Any] = Field(
        default_factory=dict,
        description="Additional analysis metadata"
    )