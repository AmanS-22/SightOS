import os
import json
from typing import Optional, Dict, Any

class Settings:
    """Simplified settings class without pydantic-settings dependency"""
    
    def __init__(self):
        # Load environment from .env file
        self._load_env()
        
        # Application settings
        self.APP_NAME = "SightOS Backend"
        self.APP_VERSION = "1.0.0"
        self.DEBUG = self._get_bool("DEBUG", False)
        
        # Server settings
        self.HOST = self._get_str("HOST", "0.0.0.0")
        self.PORT = self._get_int("PORT", 8000)
        self.WS_PORT = self._get_int("WS_PORT", 8001)
        
        # LLM Settings
        self.LLM_PROVIDER = self._get_str("LLM_PROVIDER", "openai").lower()
        self.LLM_API_KEY = self._get_str("LLM_API_KEY")
        self.LLM_BASE_URL = self._get_str("LLM_BASE_URL")
        self.LLM_MODEL = self._get_str("LLM_MODEL", "gpt-4-turbo-preview")
        self.LLM_TEMPERATURE = self._get_float("LLM_TEMPERATURE", 0.1)
        self.LLM_MAX_TOKENS = self._get_int("LLM_MAX_TOKENS", 1500)
        
        # Provider-specific model names
        self.OPENAI_MODEL = self._get_str("OPENAI_MODEL", "gpt-4-turbo-preview")
        self.OLLAMA_MODEL = self._get_str("OLLAMA_MODEL", "llama2")
        self.LOCAL_MODEL = self._get_str("LOCAL_MODEL", "local-model")
        
        # OCR Settings
        self.OCR_ENGINE = self._get_str("OCR_ENGINE", "easyocr")
        self.OCR_LANGUAGES = self._get_list("OCR_LANGUAGES", ["en"])
        self.OCR_GPU = self._get_bool("OCR_GPU", False)
        
        # Content Detection
        self.CONTENT_DETECTION_ENABLED = self._get_bool("CONTENT_DETECTION_ENABLED", True)
        self.CONFIDENCE_THRESHOLD = self._get_float("CONFIDENCE_THRESHOLD", 0.3)
        
        # Cache Settings
        self.USE_CACHE = self._get_bool("USE_CACHE", True)
        self.CACHE_TTL = self._get_int("CACHE_TTL", 300)
        
        # Security
        self.API_KEY = self._get_str("API_KEY")
        self.CORS_ORIGINS = self._get_list("CORS_ORIGINS", ["*"])
        
        # Paths
        self.MODELS_DIR = self._get_str("MODELS_DIR", "./models")
        self.CACHE_DIR = self._get_str("CACHE_DIR", "./cache")
        self.LOGS_DIR = self._get_str("LOGS_DIR", "./logs")
        
        # Ensure required directories exist
        self._ensure_directories()
    
    def _load_env(self):
        """Load environment variables from .env file"""
        env_file = ".env"
        if os.path.exists(env_file):
            with open(env_file, 'r') as f:
                for line in f:
                    line = line.strip()
                    if line and not line.startswith('#'):
                        if '=' in line:
                            key, value = line.split('=', 1)
                            os.environ[key] = value
    
    def _get_str(self, key: str, default: Optional[str] = None) -> Optional[str]:
        """Get string from environment"""
        return os.environ.get(key, default)
    
    def _get_int(self, key: str, default: int = 0) -> int:
        """Get integer from environment"""
        try:
            return int(os.environ.get(key, default))
        except (ValueError, TypeError):
            return default
    
    def _get_float(self, key: str, default: float = 0.0) -> float:
        """Get float from environment"""
        try:
            return float(os.environ.get(key, default))
        except (ValueError, TypeError):
            return default
    
    def _get_bool(self, key: str, default: bool = False) -> bool:
        """Get boolean from environment"""
        val = os.environ.get(key, str(default)).lower()
        return val in ('true', '1', 'yes', 'on', 't')
    
    def _get_list(self, key: str, default: list = None) -> list:
        """Get list from environment"""
        if default is None:
            default = []
        
        val = os.environ.get(key, '')
        if not val:
            return default
        
        # Try to parse as JSON list first
        try:
            return json.loads(val)
        except json.JSONDecodeError:
            # Fallback to comma-separated
            return [item.strip() for item in val.split(',') if item.strip()]
    
    def _ensure_directories(self):
        """Ensure required directories exist"""
        for directory in [self.MODELS_DIR, self.CACHE_DIR, self.LOGS_DIR]:
            os.makedirs(directory, exist_ok=True)
    
    def to_dict(self) -> Dict[str, Any]:
        """Convert settings to dictionary"""
        return {k: v for k, v in self.__dict__.items() if not k.startswith('_')}
    
    def __str__(self) -> str:
        """String representation of settings"""
        safe_dict = self.to_dict()
        # Hide API keys
        for key in safe_dict:
            if 'key' in key.lower() or 'secret' in key.lower() or 'password' in key.lower():
                if safe_dict[key]:
                    safe_dict[key] = '***HIDDEN***'
        return json.dumps(safe_dict, indent=2)

# Create global settings instance
settings = Settings()