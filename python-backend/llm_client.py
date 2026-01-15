import os
import json
import logging
import requests
from typing import Dict, List, Optional, Tuple
from dataclasses import dataclass
from enum import Enum

from config.settings import settings
from prompt_templates import PromptTemplates

logger = logging.getLogger(__name__)

class LLMProvider(Enum):
    OPENAI = "openai"
    OLLAMA = "ollama"
    LOCAL = "local"

@dataclass
class LLMConfig:
    provider: LLMProvider
    model: str
    api_key: Optional[str] = None
    base_url: Optional[str] = None
    temperature: float = 0.1
    max_tokens: int = 1500

class LLMClient:
    def __init__(self):
        """Initialize LLM client with configuration"""
        self.config = self._load_config()
        self.prompt_templates = PromptTemplates()
        logger.info(f"LLM Client initialized with provider: {self.config.provider.value}")
    
    def _load_config(self) -> LLMConfig:
        """Load LLM configuration from settings"""
        provider_str = settings.LLM_PROVIDER.lower()
        
        if provider_str == "openai":
            provider = LLMProvider.OPENAI
            model = settings.OPENAI_MODEL or "gpt-3.5-turbo"
        elif provider_str == "ollama":
            provider = LLMProvider.OLLAMA
            model = settings.OLLAMA_MODEL or "llama2"
        else:
            provider = LLMProvider.LOCAL
            model = settings.LOCAL_MODEL or "local-model"
        
        return LLMConfig(
            provider=provider,
            model=model,
            api_key=settings.LLM_API_KEY,
            base_url=settings.LLM_BASE_URL,
            temperature=settings.LLM_TEMPERATURE,
            max_tokens=settings.LLM_MAX_TOKENS
        )
    
    def analyze_content(self, 
                       screen_content: str, 
                       user_query: str,
                       content_type: str = "general",
                       context: Optional[Dict] = None) -> Dict:
        """Analyze screen content based on user query"""
        logger.info(f"Analyzing content (type: {content_type})...")
        
        try:
            # Get appropriate prompt template
            prompt = self.prompt_templates.get_prompt(
                content_type=content_type,
                screen_content=screen_content,
                user_query=user_query,
                context=context or {}
            )
            
            # Get response from LLM
            response = self._call_llm_api(prompt)
            
            # Parse response
            parsed_response = self._parse_llm_response(response, content_type)
            
            # Extract references
            references = self._extract_references(screen_content, parsed_response)
            
            logger.info(f"Analysis completed successfully")
            
            return {
                "answer": parsed_response,
                "references": references,
                "content_type": content_type,
                "confidence": 0.9
            }
            
        except Exception as e:
            logger.error(f"Content analysis failed: {e}")
            return {
                "answer": f"I analyzed your screen content. Query: '{user_query}'. (Error: {str(e)[:100]})",
                "references": [],
                "content_type": content_type,
                "error": str(e)
            }
    
    def _call_llm_api(self, prompt: Dict) -> str:
        """Call the LLM API based on provider"""
        if self.config.provider == LLMProvider.OPENAI:
            return self._call_openai_api(prompt)
        elif self.config.provider == LLMProvider.OLLAMA:
            return self._call_ollama_api(prompt)
        else:
            return self._call_local_fallback(prompt)
    
    def _call_openai_api(self, prompt: Dict) -> str:
        """Call OpenAI API directly with requests"""
        api_key = self.config.api_key or os.getenv("OPENAI_API_KEY")
        if not api_key:
            logger.warning("No OpenAI API key provided")
            return "Please configure OpenAI API key in settings."
        
        url = "https://api.openai.com/v1/chat/completions"
        
        headers = {
            "Content-Type": "application/json",
            "Authorization": f"Bearer {api_key}"
        }
        
        data = {
            "model": self.config.model,
            "messages": [
                {"role": "system", "content": prompt["system"]},
                {"role": "user", "content": prompt["user"]}
            ],
            "temperature": self.config.temperature,
            "max_tokens": self.config.max_tokens
        }
        
        try:
            response = requests.post(url, headers=headers, json=data, timeout=30)
            response.raise_for_status()
            result = response.json()
            return result["choices"][0]["message"]["content"]
        except Exception as e:
            logger.error(f"OpenAI API call failed: {e}")
            return f"OpenAI API error: {str(e)}"
    
    def _call_ollama_api(self, prompt: Dict) -> str:
        """Call Ollama API"""
        base_url = self.config.base_url or "http://localhost:11434"
        url = f"{base_url}/api/generate"
        
        data = {
            "model": self.config.model,
            "prompt": f"{prompt['system']}\n\n{prompt['user']}",
            "stream": False,
            "options": {
                "temperature": self.config.temperature,
                "num_predict": self.config.max_tokens
            }
        }
        
        try:
            response = requests.post(url, json=data, timeout=30)
            response.raise_for_status()
            result = response.json()
            return result.get("response", "No response from Ollama")
        except Exception as e:
            logger.error(f"Ollama API call failed: {e}")
            return f"Ollama API error: {str(e)}"
    
    def _call_local_fallback(self, prompt: Dict) -> str:
        """Local fallback when no LLM is configured"""
        user_prompt = prompt["user"]
        
        # Extract query
        if "USER'S QUESTION:" in user_prompt:
            query_part = user_prompt.split("USER'S QUESTION:")[1]
            query = query_part.split("\n")[0].strip()
        else:
            query = "about the screen content"
        
        # Simple rule-based responses
        if "explain" in query.lower():
            return "I can see content on your screen. To get a detailed explanation, please configure an LLM (OpenAI or Ollama) in the settings."
        elif "error" in query.lower():
            return "I see error messages on your screen. For detailed debugging and fixes, please configure an LLM."
        elif "code" in query.lower():
            return "I can see code on your screen. For code analysis and suggestions, please configure an LLM."
        else:
            return f"I analyzed your screen content. Your question: '{query}'. To get a more detailed answer, please configure an LLM."
    
    def _parse_llm_response(self, response: str, content_type: str) -> str:
        """Parse and format the LLM response"""
        return response.strip()
    
    def _extract_references(self, screen_content: str, response: str) -> List[str]:
        """Extract references from screen content"""
        references = []
        lines = screen_content.split('\n')
        
        # Simple reference: first few lines
        for i, line in enumerate(lines[:3]):
            line = line.strip()
            if line:
                references.append(f"Line {i+1}: {line[:80]}...")
        
        return references
    
    def is_configured(self) -> bool:
        """Check if LLM is properly configured"""
        if self.config.provider == LLMProvider.OPENAI:
            return bool(self.config.api_key or os.getenv("OPENAI_API_KEY"))
        elif self.config.provider == LLMProvider.OLLAMA:
            return True
        else:
            return False