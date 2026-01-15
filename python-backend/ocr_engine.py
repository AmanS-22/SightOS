import cv2
import numpy as np
from PIL import Image
import io
import logging
import easyocr
import pytesseract
from typing import Dict, List, Tuple, Optional
import concurrent.futures

logger = logging.getLogger(__name__)

class OCREngine:
    def __init__(self):
        """Initialize OCR engines"""
        logger.info("Initializing OCR engine...")
        
        # Initialize EasyOCR for general text
        try:
            self.easyocr_reader = easyocr.Reader(
                ['en'],
                gpu=False,  # Set to True if you have CUDA
                model_storage_directory='./models',
                download_enabled=True
            )
            logger.info("EasyOCR initialized successfully")
        except Exception as e:
            logger.warning(f"EasyOCR initialization failed: {e}")
            self.easyocr_reader = None
        
        # Configure Tesseract path (update for Windows)
        try:
            pytesseract.pytesseract.tesseract_cmd = r'C:\Program Files\Tesseract-OCR\tesseract.exe'
            logger.info("Tesseract configured")
        except:
            logger.warning("Tesseract not found, using fallback")
        
        self.executor = concurrent.futures.ThreadPoolExecutor(max_workers=2)
    
    def preprocess_image(self, image_bytes: bytes) -> np.ndarray:
        """Preprocess image for better OCR results"""
        try:
            # Convert bytes to numpy array
            nparr = np.frombuffer(image_bytes, np.uint8)
            img = cv2.imdecode(nparr, cv2.IMREAD_COLOR)
            
            if img is None:
                raise ValueError("Failed to decode image")
            
            # Convert to grayscale
            gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
            
            # Apply adaptive thresholding
            processed = cv2.adaptiveThreshold(
                gray, 255, cv2.ADAPTIVE_THRESH_GAUSSIAN_C,
                cv2.THRESH_BINARY, 11, 2
            )
            
            # Denoise
            processed = cv2.medianBlur(processed, 3)
            
            # Enhance contrast
            processed = cv2.convertScaleAbs(processed, alpha=1.5, beta=10)
            
            return processed
            
        except Exception as e:
            logger.error(f"Image preprocessing failed: {e}")
            # Return original image if preprocessing fails
            nparr = np.frombuffer(image_bytes, np.uint8)
            return cv2.imdecode(nparr, cv2.IMREAD_GRAYSCALE)
    
    def extract_with_easyocr(self, image: np.ndarray) -> Dict:
        """Extract text using EasyOCR"""
        if self.easyocr_reader is None:
            return {"text": "", "confidence": 0.0, "boxes": []}
        
        try:
            results = self.easyocr_reader.readtext(
                image,
                paragraph=True,
                detail=1,
                width_ths=0.7,
                height_ths=0.7
            )
            
            if not results:
                return {"text": "", "confidence": 0.0, "boxes": []}
            
            # Combine all detected text
            text_parts = []
            boxes = []
            total_confidence = 0
            
            for bbox, text, confidence in results:
                text_parts.append(text)
                boxes.append(bbox.tolist() if hasattr(bbox, 'tolist') else bbox)
                total_confidence += confidence
            
            full_text = '\n'.join(text_parts)
            avg_confidence = total_confidence / len(results) if results else 0
            
            return {
                "text": full_text,
                "confidence": avg_confidence,
                "boxes": boxes
            }
            
        except Exception as e:
            logger.error(f"EasyOCR extraction failed: {e}")
            return {"text": "", "confidence": 0.0, "boxes": []}
    
    def extract_with_tesseract(self, image: np.ndarray) -> Dict:
        """Extract text using Tesseract (better for documents)"""
        try:
            # Convert numpy array to PIL Image
            pil_image = Image.fromarray(image)
            
            # Configure Tesseract
            custom_config = r'--oem 3 --psm 6 -c preserve_interword_spaces=1'
            
            # Extract text with confidence
            data = pytesseract.image_to_data(
                pil_image, 
                config=custom_config,
                output_type=pytesseract.Output.DICT
            )
            
            # Combine text with reasonable confidence
            text_parts = []
            boxes = []
            total_confidence = 0
            count = 0
            
            for i in range(len(data['text'])):
                text = data['text'][i].strip()
                conf = float(data['conf'][i])
                
                if text and conf > 30:  # Confidence threshold
                    text_parts.append(text)
                    boxes.append([
                        data['left'][i],
                        data['top'][i],
                        data['width'][i],
                        data['height'][i]
                    ])
                    total_confidence += conf
                    count += 1
            
            full_text = ' '.join(text_parts)
            avg_confidence = total_confidence / count if count > 0 else 0
            
            return {
                "text": full_text,
                "confidence": avg_confidence / 100,  # Convert to 0-1 scale
                "boxes": boxes
            }
            
        except Exception as e:
            logger.error(f"Tesseract extraction failed: {e}")
            return {"text": "", "confidence": 0.0, "boxes": []}
    
    def merge_ocr_results(self, results1: Dict, results2: Dict) -> Dict:
        """Merge results from multiple OCR engines"""
        # Prefer the result with higher confidence
        if results1["confidence"] >= results2["confidence"]:
            return results1
        else:
            return results2
    
    def process_image(self, image_bytes: bytes) -> Dict:
        """Main OCR processing pipeline"""
        logger.info("Processing image with OCR...")
        
        try:
            # Preprocess image
            processed_image = self.preprocess_image(image_bytes)
            
            # Run OCR engines in parallel
            with concurrent.futures.ThreadPoolExecutor() as executor:
                easyocr_future = executor.submit(
                    self.extract_with_easyocr, 
                    processed_image
                )
                tesseract_future = executor.submit(
                    self.extract_with_tesseract, 
                    processed_image
                )
                
                easyocr_result = easyocr_future.result(timeout=10)
                tesseract_result = tesseract_future.result(timeout=10)
            
            # Merge results
            final_result = self.merge_ocr_results(
                easyocr_result, 
                tesseract_result
            )
            
            logger.info(f"OCR completed. Confidence: {final_result['confidence']:.2f}")
            logger.debug(f"Extracted text length: {len(final_result['text'])}")
            
            return final_result
            
        except concurrent.futures.TimeoutError:
            logger.error("OCR processing timeout")
            return {
                "text": "",
                "confidence": 0.0,
                "boxes": [],
                "error": "OCR processing timeout"
            }
        except Exception as e:
            logger.error(f"OCR processing failed: {e}")
            return {
                "text": "",
                "confidence": 0.0,
                "boxes": [],
                "error": str(e)
            }
    
    def extract_text_regions(self, image_bytes: bytes) -> List[Dict]:
        """Extract text with bounding box information"""
        result = self.process_image(image_bytes)
        
        regions = []
        for i, (text, bbox) in enumerate(zip(
            result["text"].split('\n'), 
            result.get("boxes", [])
        )):
            if text.strip():
                regions.append({
                    "id": i,
                    "text": text.strip(),
                    "bbox": bbox,
                    "confidence": result["confidence"]
                })
        
        return regions