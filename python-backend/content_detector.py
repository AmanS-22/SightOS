import re
import logging
from typing import Dict, List, Tuple, Optional
from dataclasses import dataclass

logger = logging.getLogger(__name__)

@dataclass
class DetectionResult:
    content_type: str
    confidence: float
    details: Dict

class ContentDetector:
    def __init__(self):
        """Initialize content detection patterns"""
        # Code patterns
        self.code_patterns = {
            'python': r'\b(def|class|import|from|\.py\b|__init__|self\.)\b',
            'javascript': r'\b(function|const|let|var|=>|\.js\b|document\.)\b',
            'java': r'\b(public|class|static|void|main|System\.out\.)\b',
            'html': r'<[^>]+>|<\/[^>]+>|\b(html|body|div|span)\b',
            'css': r'\{[^}]+\}|\.\w+\s*\{|\b(margin|padding|color|font)\b',
            'sql': r'\b(SELECT|FROM|WHERE|INSERT|UPDATE|DELETE|JOIN)\b',
            'cpp': r'\b(#include|std::|cout<<|cin>>|namespace)\b',
            'bash': r'\b(#!\/bin\/|echo|grep|awk|sed|chmod)\b'
        }
        
        # Error patterns
        self.error_patterns = {
            'python_error': r'(Traceback|File ".*", line \d+|Error:|Exception:)',
            'javascript_error': r'(Uncaught|Error:|SyntaxError|TypeError|at .*:\d+)',
            'java_error': r'(Exception in thread|at .*\(.*\.java:\d+\))',
            'http_error': r'(4\d\d|5\d\d)\s+[A-Z\s]+',
            'generic_error': r'(error|failed|undefined|not found|cannot|invalid)',
        }
        
        # Math patterns
        self.math_patterns = {
            'equations': r'([\d\w]+\s*[=≠<>≤≥]\s*[\d\w]+)',
            'operators': r'([\+\-\*/×÷^=]|sqrt|log|sin|cos|tan)',
            'calculus': r'(∫|∑|∂|dx|dy|dz|lim|→|∞)',
            'algebra': r'([xyz]\s*=\s*|[xyz]\^[0-9]|matrix|vector)',
            'probability': r'(P\(|E\(|σ|μ|∑|∏|∈)',
        }
        
        # MCQ patterns
        self.mcq_patterns = {
            'question_numbers': r'(Q\d+\.|Question \d+:|\(\d+\))',
            'options': r'([A-D]\)|\([A-D]\)|①|②|③|④)',
            'true_false': r'(True/False|T/F|\(T\)|\(F\))',
            'multiple_select': r'(Select all|Choose all|Which of the following)',
        }
        
        # Form patterns
        self.form_patterns = {
            'input_fields': r'(Name:|Email:|Phone:|Address:|Date:|Signature:)',
            'checkboxes': r'(□|☐|☑|✓|\[\s+\]|\[\s*[xX]\s*\])',
            'radio_buttons': r'(○|◎|⦿|\( \)|\(•\))',
            'dropdowns': r'(Select:|Choose:|Please select)',
        }
        
        # Content type thresholds
        self.thresholds = {
            'code': 0.3,
            'error': 0.4,
            'math': 0.25,
            'mcq': 0.5,
            'form': 0.4,
            'document': 0.3,
            'webpage': 0.3,
        }
    
    def detect_content_type(self, text: str) -> str:
        """Detect the primary content type from text"""
        if not text or len(text.strip()) < 10:
            return "unknown"
        
        scores = {}
        
        # Calculate scores for each content type
        scores['code'] = self._calculate_code_score(text)
        scores['error'] = self._calculate_error_score(text)
        scores['math'] = self._calculate_math_score(text)
        scores['mcq'] = self._calculate_mcq_score(text)
        scores['form'] = self._calculate_form_score(text)
        scores['document'] = self._calculate_document_score(text)
        scores['webpage'] = self._calculate_webpage_score(text)
        
        # Find the highest scoring type above threshold
        best_type = "general"
        best_score = 0.0
        
        for content_type, score in scores.items():
            if score > self.thresholds.get(content_type, 0.5) and score > best_score:
                best_type = content_type
                best_score = score
        
        logger.info(f"Content detection - Type: {best_type}, Score: {best_score:.2f}")
        
        return best_type
    
    def _calculate_code_score(self, text: str) -> float:
        """Calculate likelihood that content is code"""
        lines = text.split('\n')
        if len(lines) < 3:
            return 0.0
        
        score = 0.0
        total_lines = min(len(lines), 50)
        code_lines = 0
        
        for line in lines[:50]:
            line = line.strip()
            if not line:
                continue
            
            # Check for code indicators
            is_code = False
            
            # Check programming language patterns
            for lang, pattern in self.code_patterns.items():
                if re.search(pattern, line, re.IGNORECASE):
                    is_code = True
                    score += 0.3
                    break
            
            # Check for indentation patterns (common in code)
            if line.startswith(('    ', '\t')):
                is_code = True
                score += 0.2
            
            # Check for common code structures
            if re.search(r'[{}();=]', line) and len(line) < 100:
                is_code = True
                score += 0.1
            
            if is_code:
                code_lines += 1
        
        # Calculate line-based score
        line_score = code_lines / total_lines if total_lines > 0 else 0
        
        # Combine scores
        final_score = min(1.0, (score + line_score) / 2)
        
        return final_score
    
    def _calculate_error_score(self, text: str) -> float:
        """Calculate likelihood that content contains errors"""
        score = 0.0
        
        for error_type, pattern in self.error_patterns.items():
            matches = re.findall(pattern, text, re.IGNORECASE)
            if matches:
                score += min(0.5, len(matches) * 0.1)
        
        # Check for stack traces
        if 'Traceback' in text or 'Exception' in text:
            score += 0.3
        
        return min(1.0, score)
    
    def _calculate_math_score(self, text: str) -> float:
        """Calculate likelihood that content is mathematical"""
        score = 0.0
        
        for math_type, pattern in self.math_patterns.items():
            matches = re.findall(pattern, text)
            if matches:
                score += min(0.4, len(matches) * 0.05)
        
        # Check for numbered equations
        equation_matches = re.findall(r'\([\d\.]+\)', text)
        if equation_matches:
            score += min(0.3, len(equation_matches) * 0.02)
        
        return min(1.0, score)
    
    def _calculate_mcq_score(self, text: str) -> float:
        """Calculate likelihood that content is MCQ"""
        score = 0.0
        
        for mcq_type, pattern in self.mcq_patterns.items():
            matches = re.findall(pattern, text, re.IGNORECASE)
            if matches:
                score += min(0.6, len(matches) * 0.1)
        
        # Check for question-answer pattern
        lines = text.split('\n')
        q_count = 0
        a_count = 0
        
        for line in lines[:20]:
            if re.search(r'\?$', line.strip()):
                q_count += 1
            if re.search(r'^[A-D][\.\)]', line.strip()):
                a_count += 1
        
        if q_count > 0 and a_count > 0:
            score += min(0.4, (q_count + a_count) * 0.1)
        
        return min(1.0, score)
    
    def _calculate_form_score(self, text: str) -> float:
        """Calculate likelihood that content is a form"""
        score = 0.0
        
        for form_type, pattern in self.form_patterns.items():
            matches = re.findall(pattern, text, re.IGNORECASE)
            if matches:
                score += min(0.5, len(matches) * 0.1)
        
        # Check for form-like structure
        lines = text.split('\n')
        field_count = 0
        
        for line in lines[:30]:
            if re.search(r':\s*$', line.strip()) or re.search(r'\[\s*\]', line):
                field_count += 1
        
        if field_count > 2:
            score += min(0.5, field_count * 0.1)
        
        return min(1.0, score)
    
    def _calculate_document_score(self, text: str) -> float:
        """Calculate likelihood that content is a document"""
        lines = text.split('\n')
        
        if len(lines) < 5:
            return 0.0
        
        # Check for document structure
        has_title = any(len(line.strip()) > 30 and line.strip().isupper() for line in lines[:3])
        has_paragraphs = sum(1 for line in lines if len(line.strip()) > 50) > 2
        has_page_numbers = any(re.search(r'Page \d+|\d+ of \d+', line) for line in lines[-3:])
        
        score = 0.0
        if has_title:
            score += 0.3
        if has_paragraphs:
            score += 0.3
        if has_page_numbers:
            score += 0.2
        
        return min(1.0, score)
    
    def _calculate_webpage_score(self, text: str) -> float:
        """Calculate likelihood that content is from a webpage"""
        score = 0.0
        
        # Check for URL patterns
        url_pattern = r'(https?://|www\.)[^\s]+'
        urls = re.findall(url_pattern, text)
        if urls:
            score += min(0.4, len(urls) * 0.2)
        
        # Check for HTML tags
        html_tags = re.findall(r'</?\w+[^>]*>', text)
        if html_tags:
            score += min(0.6, len(html_tags) * 0.1)
        
        # Check for navigation elements
        nav_patterns = [r'Home|About|Contact|Login|Sign up', r'©|Copyright|Terms|Privacy']
        for pattern in nav_patterns:
            if re.search(pattern, text, re.IGNORECASE):
                score += 0.2
        
        return min(1.0, score)
    
    def get_detailed_analysis(self, text: str) -> Dict:
        """Get detailed content analysis"""
        content_type = self.detect_content_type(text)
        
        analysis = {
            "primary_type": content_type,
            "confidence": 0.0,
            "subtypes": [],
            "metadata": {}
        }
        
        # Add language detection for code
        if content_type == "code":
            languages = self._detect_programming_language(text)
            analysis["subtypes"] = languages
            analysis["metadata"]["line_count"] = len(text.split('\n'))
        
        # Add error details
        elif content_type == "error":
            error_details = self._extract_error_details(text)
            analysis["subtypes"] = list(error_details.keys())
            analysis["metadata"]["error_count"] = sum(len(errors) for errors in error_details.values())
        
        # Add math details
        elif content_type == "math":
            math_elements = self._extract_math_elements(text)
            analysis["subtypes"] = list(math_elements.keys())
            analysis["metadata"]["equation_count"] = len(math_elements.get("equations", []))
        
        return analysis
    
    def _detect_programming_language(self, text: str) -> List[str]:
        """Detect specific programming languages in code"""
        languages = []
        
        for lang, pattern in self.code_patterns.items():
            if re.search(pattern, text, re.IGNORECASE):
                languages.append(lang)
        
        return languages[:3]  # Return top 3 detected languages
    
    def _extract_error_details(self, text: str) -> Dict[str, List[str]]:
        """Extract detailed error information"""
        details = {}
        
        for error_type, pattern in self.error_patterns.items():
            matches = re.findall(pattern, text, re.IGNORECASE)
            if matches:
                details[error_type] = matches[:5]  # Limit to 5 matches
        
        return details
    
    def _extract_math_elements(self, text: str) -> Dict[str, List[str]]:
        """Extract mathematical elements"""
        elements = {}
        
        for math_type, pattern in self.math_patterns.items():
            matches = re.findall(pattern, text)
            if matches:
                elements[math_type] = list(set(matches))[:10]  # Limit to 10 unique
        
        return elements