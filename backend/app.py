from fastapi import FastAPI, HTTPException, Depends, Request, Body
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import HTMLResponse, StreamingResponse
from pydantic import BaseModel
from typing import Optional, List, Dict, Any
import uuid
import json
import asyncio
import time
import io
from datetime import datetime
import os
from contextlib import asynccontextmanager
from sqlalchemy.orm import Session
from jose import JWTError, jwt
from dotenv import load_dotenv
load_dotenv()

SECRET_KEY = os.getenv("SECRET_KEY", "default-secret-key")
ALGORITHM = os.getenv("ALGORITHM", "HS256")
ACCESS_TOKEN_EXPIRE_MINUTES = int(os.getenv("ACCESS_TOKEN_EXPIRE_MINUTES", "10080"))  # 7 days default

# Import existing components from llm_scrapper
import sys
sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from core.llm_extractor import extract_intent_and_constraints
from tools.dispatcher import dispatch_tool

# Import database setup from auth
from auth import engine, SessionLocal
from models import Base, User, UITool, Annotation, Summary

# Create tables
Base.metadata.create_all(bind=engine)

# Pydantic models
class TaskRequest(BaseModel):
    action: str
    content: str
    url: str
    context: Optional[Dict[str, Any]] = None
    userToken: Optional[str] = None
    selectedText: Optional[str] = None
    selectedElement: Optional[Dict[str, Any]] = None

class UIToolRequest(BaseModel):
    page_url: str
    html_component: str
    css_styles: Optional[List[str]] = None

class TaskResponse(BaseModel):
    success: bool
    data: Optional[Dict[str, Any]] = None
    error: Optional[str] = None

class UserCreate(BaseModel):
    email: str
    password: str

class UserResponse(BaseModel):
    user_id: str
    email: str
    subscription_type: str

# Security
security = HTTPBearer()

# Task Engine
class TaskEngine:
    def __init__(self):
        self.task_handlers = {
            "summarize": self.handle_summarize,
            "explain": self.handle_explain,
            "translate": self.handle_translate,
            "highlight": self.handle_highlight,
            "colorize": self.handle_colorize,
            "remove_elements": self.handle_remove_elements,
            "extract_info": self.handle_extract_info,
            "annotate": self.handle_annotate,
            "custom_prompt": self.handle_custom_prompt
        }
    
    async def execute_task(self, request: TaskRequest) -> Dict[str, Any]:
        handler = self.task_handlers.get(request.action)
        if not handler:
            raise ValueError(f"Unknown task: {request.action}")
        
        return await handler(request)
    
    async def handle_summarize(self, request: TaskRequest) -> Dict[str, Any]:
        try:
            # Use existing LLM extractor for summarization
            prompt_data = {
                "intent": "summarize",
                "constraints": {"content": request.content, "url": request.url}
            }
            
            # Simulate HTML content for the existing tools
            html_content = f"<html><body>{request.content}</body></html>"
            
            # Use existing dispatcher
            results = dispatch_tool("summarize", html_content, {}, "Summarize the following content:")
            
            return {
                "content": results[0] if results else "No summary available",
                "task_type": "summary",
                "elements": []
            }
        except Exception as e:
            return {"content": f"Error generating summary: {str(e)}", "task_type": "summary"}
    
    async def handle_explain(self, request: TaskRequest) -> Dict[str, Any]:
        try:
            prompt_data = {
                "intent": "explain",
                "constraints": {"content": request.content}
            }
            
            html_content = f"<html><body>{request.content}</body></html>"
            results = dispatch_tool("explain", html_content, {}, "Explain the following content:")
            
            return {
                "content": results[0] if results else "No explanation available",
                "task_type": "explanation",
                "elements": []
            }
        except Exception as e:
            return {"content": f"Error generating explanation: {str(e)}", "task_type": "explanation"}
    
    async def handle_translate(self, request: TaskRequest) -> Dict[str, Any]:
        try:
            # Default to English translation
            target_language = request.context.get('target_language', 'English')
            
            prompt_data = {
                "intent": "translate",
                "constraints": {"content": request.content, "target_language": target_language}
            }
            
            html_content = f"<html><body>{request.content}</body></html>"
            results = dispatch_tool("translate", html_content, {"target_language": target_language}, f"Translate to {target_language}:")
            
            return {
                "content": results[0] if results else "Translation failed",
                "task_type": "translation",
                "language": target_language,
                "elements": []
            }
        except Exception as e:
            return {"content": f"Error translating: {str(e)}", "task_type": "translation"}
    
    async def handle_highlight(self, request: TaskRequest) -> Dict[str, Any]:
        # For highlighting, we need to identify key elements
        try:
            # Simple keyword extraction for now
            words = request.content.split()
            key_phrases = [word for word in words if len(word) > 6][:5]  # Get first 5 long words
            
            # Generate CSS selectors (simplified)
            selectors = []
            for phrase in key_phrases:
                # This is a simplified approach - in reality, you'd need more sophisticated DOM analysis
                selectors.append(f"*:contains('{phrase}')")
            
            return {
                "content": f"Highlighted {len(key_phrases)} key phrases",
                "task_type": "highlight",
                "elements": selectors,
                "highlights": key_phrases
            }
        except Exception as e:
            return {"content": f"Error highlighting: {str(e)}", "task_type": "highlight"}
    
    async def handle_remove_elements(self, request: TaskRequest) -> Dict[str, Any]:
        # Identify common elements to remove (ads, popups, etc.)
        common_selectors = [
            ".ad", ".advertisement", ".popup", ".modal", ".overlay",
            "[class*='ad-']", "[id*='ad-']", ".sidebar", ".banner"
        ]
        
        return {
            "content": "Removed common distracting elements",
            "task_type": "remove",
            "elements": common_selectors
        }
    
    async def handle_extract_info(self, request: TaskRequest) -> Dict[str, Any]:
        try:
            # Extract structured information
            prompt_data = {
                "intent": "extract",
                "constraints": {"content": request.content}
            }
            
            html_content = f"<html><body>{request.content}</body></html>"
            results = dispatch_tool("extract", html_content, {}, "Extract key information:")
            
            return {
                "content": results[0] if results else "No information extracted",
                "task_type": "extraction",
                "elements": []
            }
        except Exception as e:
            return {"content": f"Error extracting information: {str(e)}", "task_type": "extraction"}
    
    async def handle_annotate(self, request: TaskRequest) -> Dict[str, Any]:
        return {
            "content": "Annotation added",
            "task_type": "annotation",
            "elements": []
        }

    async def handle_colorize(self, request: TaskRequest) -> Dict[str, Any]:
        try:
            from tools.colorize import run as colorize_tool
            results = colorize_tool(request.content, request.prompt, request.constraints)
            
            return {
                "content": results[0] if results else "No colorization available",
                "task_type": "colorize",
                "elements": results[0].get("elements", []) if results else []
            }
        except Exception as e:
            return {"content": f"Error colorizing: {str(e)}", "task_type": "colorize"}
    
    async def handle_custom_prompt(self, request: TaskRequest) -> Dict[str, Any]:
        try:
            # Extract intent from custom prompt using existing LLM extractor
            intent_data = extract_intent_and_constraints(request.content)
            intent = intent_data.get("intent", "summarize")
            constraints = intent_data.get("constraints", {})
            
            # Use existing dispatcher
            html_content = f"<html><body>{request.context.get('page_content', '')}</body></html>"
            results = dispatch_tool(intent, html_content, constraints, request.content)
            
            result_item = results[0] if results else "Task completed"
            if isinstance(result_item, dict):
                output_content = result_item.get("content") or result_item.get("error") or str(result_item)
            else:
                output_content = str(result_item)
                
            return {
                "content": output_content,
                "task_type": intent,
                "elements": []
            }
        except Exception as e:
            return {"content": f"Error processing custom prompt: {str(e)}", "task_type": "custom"}

# FastAPI app with lifespan
@asynccontextmanager
async def lifespan(app: FastAPI):
    # Startup
    print("AI Assistant Backend starting up...")
    yield
    # Shutdown
    print("AI Assistant Backend shutting down...")

app = FastAPI(
    title="AI Assistant Backend",
    description="Backend for AI-powered browser extension",
    version="1.0.0",
    lifespan=lifespan
)

# CORS middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # In production, specify exact origins
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Task engine
task_engine = TaskEngine()

# Pydantic models for auth
class UserLogin(BaseModel):
    email: str
    password: str

class Token(BaseModel):
    access_token: str
    token_type: str
    user: dict

class UIResponse(BaseModel):
    success: bool
    tool_id: Optional[str] = None
    message: Optional[str] = None

class UserPreferencesUpdate(BaseModel):
    highlight_color: str = "#ff6b35"
    highlight_border_width: str = "3px"
    colorize_color: str = "#e91e63"
    colorize_font_size: str = "inherit"
    colorize_font_weight: str = "bold"

class PageEffectData(BaseModel):
    pageUrl: str
    pageContent: str
    createdIds: List[str] = []
    effects: List[List] = []
    timestamp: int

class UserDocumentData(BaseModel):
    title: str
    content: str
    document_type: str = "general"
    tags: List[str] = []

class FormFieldMappingData(BaseModel):
    field_name: str
    field_value: str
    field_type: str
    confidence_score: float = 1.0

class AutomationRequest(BaseModel):
    page_url: str
    action_type: str = "form_fill"  # "form_fill", "field_extraction", "rag_query"
    query: Optional[str] = None  # For RAG queries
    form_fields: Optional[Dict[str, str]] = None  # Extracted form fields

class ImageAnnotationData(BaseModel):
    page_url: str
    image_url: str
    image_alt: Optional[str] = None
    image_title: Optional[str] = None
    image_width: Optional[int] = None
    image_height: Optional[int] = None
    image_format: Optional[str] = None
    annotation_text: str
    tags: Optional[List[str]] = []
    context_text: Optional[str] = None
    xpath: Optional[str] = None
    css_selector: Optional[str] = None

# Import auth components
from auth import (
    get_db, authenticate_user, create_access_token, get_current_user,
    get_password_hash, verify_password, ACCESS_TOKEN_EXPIRE_MINUTES
)
from models import User, Summary, UITool, PageEffect, UserPreferences, UserDocument, FormFieldMapping, AutomationLog, ImageAnnotation

async def get_current_user_from_token(request: Request, db: Session = Depends(get_db)):
    try:
        # Get token from Authorization header
        auth_header = request.headers.get("Authorization")
        if not auth_header or not auth_header.startswith("Bearer "):
            raise HTTPException(status_code=401, detail="No authentication token provided")
        
        token = auth_header.split(" ")[1]
        print("DEBUG: Extracted token from header:", token[:20] + "...")
        
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        user_id: str = payload.get("sub")
        if user_id is None:
            print("DEBUG: No user_id in token payload")
            raise HTTPException(status_code=401, detail="Invalid token")
        
        print("DEBUG: Looking for user with ID:", user_id)
        user = db.query(User).filter(User.user_id == user_id).first()
        if user is None:
            print("DEBUG: User not found in database")
            raise HTTPException(status_code=401, detail="User not found")
        
        print("DEBUG: Authentication successful, user:", user.email)
        return {"user_id": user.user_id, "email": user.email}
    except JWTError as e:
        print("DEBUG: JWT error:", str(e))
        raise HTTPException(status_code=401, detail="Invalid token")
    except Exception as e:
        print("DEBUG: Authentication error:", str(e))
        raise HTTPException(status_code=401, detail="Authentication failed")

# ---- Static Files (landing page) ----
STATIC_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "static")
if os.path.isdir(STATIC_DIR):
    app.mount("/static", StaticFiles(directory=STATIC_DIR), name="static")

# Routes
@app.get("/", response_class=HTMLResponse)
async def root():
    index_path = os.path.join(STATIC_DIR, "index.html")
    if os.path.exists(index_path):
        with open(index_path, "r", encoding="utf-8") as f:
            return HTMLResponse(content=f.read())
    return HTMLResponse(content="<h1>NeuralBrowse API</h1><p>Visit <a href='/docs'>/docs</a></p>")

@app.get("/api/health")
async def health_check():
    return {"status": "ok", "timestamp": datetime.utcnow().isoformat()}

@app.post("/api/tasks", response_model=TaskResponse)
async def execute_task(request: TaskRequest, http_request: Request, db: Session = Depends(get_db)):
    try:
        # Resolve token: prefer Authorization header, fall back to body field
        auth_header = http_request.headers.get("Authorization", "")
        token = auth_header.removeprefix("Bearer ").strip() or request.userToken

        # Decode JWT and look up user (best-effort — task still runs without auth)
        current_user = None
        if token:
            try:
                payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
                user_id = payload.get("sub")
                if user_id:
                    current_user = db.query(User).filter(User.user_id == user_id).first()
            except Exception:
                pass  # Invalid token — proceed without user context

        result = await task_engine.execute_task(request)

        # Persist result for authenticated users
        if current_user and result.get("task_type") in ["summary", "translation", "explanation"]:
            content_str = result["content"]
            if not isinstance(content_str, str):
                content_str = str(content_str)

            summary = Summary(
                user_id=current_user.user_id,
                page_url=request.url,
                task_type=result["task_type"],
                content=content_str,
                language=result.get("language", "en")
            )
            db.add(summary)
            db.commit()

        return TaskResponse(success=True, data=result)

    except Exception as e:
        return TaskResponse(success=False, error=str(e))

@app.post("/api/users/register")
async def register_user(user: UserCreate, db: Session = Depends(get_db)):
    # Check if user exists
    existing_user = db.query(User).filter(User.email == user.email).first()
    if existing_user:
        raise HTTPException(status_code=400, detail="Email already registered")
    
    # Create new user with hashed password
    hashed_password = get_password_hash(user.password)
    new_user = User(
        email=user.email,
        password_hash=hashed_password,
        subscription_type="free"
    )
    
    db.add(new_user)
    db.commit()
    db.refresh(new_user)
    
    # Create access token
    access_token = create_access_token(data={"sub": new_user.user_id})
    
    return {
        "success": True,
        "token": access_token,
        "user": {
            "user_id": new_user.user_id,
            "email": new_user.email,
            "subscription_type": new_user.subscription_type
        }
    }

@app.post("/api/users/login")
async def login_user(user_credentials: UserLogin, db: Session = Depends(get_db)):
    user = authenticate_user(db, user_credentials.email, user_credentials.password)
    if not user:
        raise HTTPException(
            status_code=401, 
            detail="Incorrect email or password"
        )
    
    access_token = create_access_token(data={"sub": user.user_id})
    
    return {
        "success": True,
        "token": access_token,
        "user": {
            "user_id": user.user_id,
            "email": user.email,
            "subscription_type": user.subscription_type
        }
    }

@app.get("/api/users/verify")
async def verify_user(current_user: User = Depends(get_current_user)):
    return {
        "success": True,
        "user": {
            "user_id": current_user.user_id,
            "email": current_user.email,
            "subscription_type": current_user.subscription_type
        }
    }

@app.get("/api/users/{user_id}/data")
async def get_user_data(user_id: str, db: Session = Depends(get_db)):
    # Get all user data
    summaries = db.query(Summary).filter(Summary.user_id == user_id).all()
    annotations = db.query(Annotation).filter(Annotation.user_id == user_id).all()
    ui_tools = db.query(UITool).filter(UITool.user_id == user_id).all()
    
    return {
        "summaries": [
            {
                "id": s.summary_id,
                "page_url": s.page_url,
                "task_type": s.task_type,
                "content": s.content,
                "created_at": s.created_at.isoformat()
            }
            for s in summaries
        ],
        "annotations": [
            {
                "id": a.annotation_id,
                "page_url": a.page_url,
                "element_selector": a.element_selector,
                "annotation_text": a.annotation_text,
                "created_at": a.created_at.isoformat()
            }
            for a in annotations
        ],
        "ui_tools": [
            {
                "id": t.tool_id,
                "page_url": t.page_url,
                "html_component": t.html_component,
                "created_at": t.created_at.isoformat()
            }
            for t in ui_tools
        ]
    }

@app.post("/api/ui-tools", response_model=UIResponse)
async def create_ui_tool(tool_data: UIToolRequest, db: Session = Depends(get_db), current_user: dict = Depends(get_current_user_from_token)):
    try:
        # Create new UI tool
        new_tool = UITool(
            user_id=current_user["user_id"],
            page_url=tool_data.page_url,
            html_component=tool_data.html_component,
            css_styles=tool_data.css_styles
        )
        
        db.add(new_tool)
        db.commit()
        
        return {"success": True, "tool_id": new_tool.tool_id}
    
    except Exception as e:
        return {"success": False, "error": f"Failed to create UI tool: {str(e)}"}

@app.post("/api/save-effects", response_model=dict)
async def save_effects(request: Request, db: Session = Depends(get_db), current_user: dict = Depends(get_current_user_from_token)):
    try:
        print("DEBUG: Authentication successful, user:", current_user)
        
        # Get raw JSON data first
        raw_data = await request.json()
        print("DEBUG: Raw JSON data keys:", list(raw_data.keys()))
        print("DEBUG: pageUrl length:", len(str(raw_data.get('pageUrl', ''))))
        print("DEBUG: pageContent length:", len(str(raw_data.get('pageContent', ''))))
        print("DEBUG: createdIds count:", len(raw_data.get('createdIds', [])))
        print("DEBUG: effects count:", len(raw_data.get('effects', [])))
        
        # Try to validate with Pydantic model
        try:
            effects_data = PageEffectData(**raw_data)
            print("DEBUG: Pydantic validation successful")
        except Exception as validation_error:
            print("DEBUG: Pydantic validation error:", validation_error)
            print("DEBUG: Validation error type:", type(validation_error))
            import traceback
            print("DEBUG: Validation traceback:", traceback.format_exc())
            return {"success": False, "error": f"Validation error: {str(validation_error)}"}
        
        print("DEBUG: User:", current_user)
        
        # Validate required fields
        if not effects_data.pageUrl:
            print("DEBUG: Missing pageUrl")
            return {"success": False, "error": "Missing pageUrl"}
        if not effects_data.pageContent:
            print("DEBUG: Missing pageContent")
            return {"success": False, "error": "Missing pageContent"}
            
        print(f"DEBUG: Creating PageEffect with user_id: {current_user['user_id']}")
        print(f"DEBUG: pageUrl: {effects_data.pageUrl}")
        print(f"DEBUG: effects count: {len(effects_data.effects)}")
        
        # Create new page effect record
        new_effect = PageEffect(
            user_id=current_user["user_id"],
            page_url=effects_data.pageUrl,
            page_content=effects_data.pageContent,
            created_ids=effects_data.createdIds,
            effects=effects_data.effects
        )
        
        print("DEBUG: Adding to database")
        db.add(new_effect)
        print("DEBUG: Committing to database")
        db.commit()
        
        return {"success": True, "message": f"Saved {len(effects_data.effects)} effects"}
    
    except Exception as e:
        print(f"DEBUG: Exception in save_effects: {str(e)}")
        print(f"DEBUG: Exception type: {type(e)}")
        import traceback
        print(f"DEBUG: Traceback: {traceback.format_exc()}")
        return {"success": False, "error": f"Failed to save effects: {str(e)}"}

@app.get("/api/user/statistics", response_model=dict)
async def get_user_statistics(db: Session = Depends(get_db), current_user: dict = Depends(get_current_user_from_token)):
    try:
        user_id = current_user["user_id"]
        
        # Count different types of activities
        summary_count = db.query(Summary).filter(Summary.user_id == user_id, Summary.task_type == "summary").count()
        translation_count = db.query(Summary).filter(Summary.user_id == user_id, Summary.task_type == "translation").count()
        explanation_count = db.query(Summary).filter(Summary.user_id == user_id, Summary.task_type == "explanation").count()
        annotation_count = db.query(ImageAnnotation).filter(ImageAnnotation.user_id == user_id).count()
        effect_count = db.query(PageEffect).filter(PageEffect.user_id == user_id).count()
        
        # For 'highlights', we can count those in effects or summaries marked as such
        highlight_count = db.query(Summary).filter(Summary.user_id == user_id, Summary.task_type == "highlight").count()

        return {
            "success": True,
            "data": {
                "summaries": summary_count + explanation_count,
                "highlights": highlight_count,
                "annotations": annotation_count,
                "translations": translation_count,
                "effects": effect_count
            }
        }
    except Exception as e:
        print("DEBUG: Error in get_user_statistics:", str(e))
        return {"success": False, "error": f"Failed to get statistics: {str(e)}"}

@app.get("/api/user/preferences", response_model=dict)
async def get_user_preferences(request: Request, db: Session = Depends(get_db), current_user: dict = Depends(get_current_user_from_token)):
    try:
        print("DEBUG: GET /api/user/preferences - Authentication successful, user:", current_user)
        
        preferences = db.query(UserPreferences).filter(UserPreferences.user_id == current_user["user_id"]).first()
        
        if not preferences:
            print("DEBUG: Creating default preferences for user:", current_user["user_id"])
            # Create default preferences
            preferences = UserPreferences(user_id=current_user["user_id"])
            db.add(preferences)
            db.commit()
        
        result_data = {
            "highlight_color": preferences.highlight_color,
            "highlight_border_width": preferences.highlight_border_width,
            "colorize_color": preferences.colorize_color,
            "colorize_font_size": preferences.colorize_font_size,
            "colorize_font_weight": preferences.colorize_font_weight
        }
        
        print("DEBUG: Returning preferences data:", result_data)
        return {"success": True, "data": result_data}
    
    except Exception as e:
        print("DEBUG: Exception in get_user_preferences:", str(e))
        print("DEBUG: Exception type:", type(e))
        import traceback
        print("DEBUG: Traceback:", traceback.format_exc())
        return {"success": False, "error": f"Failed to get preferences: {str(e)}"}

@app.put("/api/user/preferences", response_model=dict)
async def update_user_preferences(preferences_data: UserPreferencesUpdate, db: Session = Depends(get_db), current_user: dict = Depends(get_current_user_from_token)):
    try:
        preferences = db.query(UserPreferences).filter(UserPreferences.user_id == current_user["user_id"]).first()
        
        if not preferences:
            # Create new preferences
            preferences = UserPreferences(user_id=current_user["user_id"])
            db.add(preferences)
        
        # Update preferences
        preferences.highlight_color = preferences_data.highlight_color
        preferences.highlight_border_width = preferences_data.highlight_border_width
        preferences.colorize_color = preferences_data.colorize_color
        preferences.colorize_font_size = preferences_data.colorize_font_size
        preferences.colorize_font_weight = preferences_data.colorize_font_weight
        preferences.updated_at = datetime.utcnow()
        
        db.commit()
        
        return {"success": True, "message": "Preferences updated successfully"}
    
    except Exception as e:
        return {"success": False, "error": f"Failed to update preferences: {str(e)}"}

@app.get("/api/user/effects", response_model=dict)
async def get_user_effects(request: Request, db: Session = Depends(get_db), current_user: dict = Depends(get_current_user_from_token)):
    try:
        effects = db.query(PageEffect).filter(PageEffect.user_id == current_user["user_id"]).all()
        
        return {
            "success": True,
            "data": [
                {
                    "effect_id": effect.effect_id,
                    "page_url": effect.page_url,
                    "created_ids": effect.created_ids,
                    "effects": effect.effects,
                    "created_at": effect.created_at.isoformat()
                }
                for effect in effects
            ]
        }
    
    except Exception as e:
        return {"success": False, "error": f"Failed to get effects: {str(e)}"}

@app.get("/api/effects", response_model=dict)
async def get_effects_alias(request: Request, db: Session = Depends(get_db), current_user: dict = Depends(get_current_user_from_token)):
    """Alias for /api/user/effects — fixes frontend backward-compat."""
    return await get_user_effects(request, db, current_user)

@app.get("/api/summaries", response_model=dict)
async def get_summaries_alias(db: Session = Depends(get_db), current_user: dict = Depends(get_current_user_from_token)):
    """Return user summaries as a flat list."""
    try:
        summaries = db.query(Summary).filter(Summary.user_id == current_user["user_id"]).order_by(Summary.created_at.desc()).all()
        return {
            "success": True,
            "data": [
                {
                    "summary_id": s.summary_id,
                    "page_url": s.page_url,
                    "task_type": s.task_type,
                    "content": s.content,
                    "language": s.language,
                    "created_at": s.created_at.isoformat()
                }
                for s in summaries
            ]
        }
    except Exception as e:
        return {"success": False, "error": f"Failed to get summaries: {str(e)}"}

@app.get("/api/history", response_model=dict)
async def get_user_history(db: Session = Depends(get_db), current_user: dict = Depends(get_current_user_from_token)):
    """Merged & date-sorted activity timeline for the History tab."""
    try:
        user_id = current_user["user_id"]
        effects = db.query(PageEffect).filter(PageEffect.user_id == user_id).order_by(PageEffect.created_at.desc()).limit(100).all()
        summaries_q = db.query(Summary).filter(Summary.user_id == user_id).order_by(Summary.created_at.desc()).limit(100).all()
        annotations_q = db.query(ImageAnnotation).filter(ImageAnnotation.user_id == user_id).order_by(ImageAnnotation.created_at.desc()).limit(100).all()

        timeline = []
        for e in effects:
            timeline.append({
                "id": e.effect_id,
                "type": "effect",
                "icon": "⚡",
                "title": e.page_url,
                "subtitle": f"{len(e.effects or [])} effects applied",
                "page_url": e.page_url,
                "created_at": e.created_at.isoformat()
            })
        for s in summaries_q:
            timeline.append({
                "id": s.summary_id,
                "type": "summary",
                "icon": "📝",
                "title": s.page_url,
                "subtitle": (s.content or "")[:120] + ("…" if len(s.content or "") > 120 else ""),
                "page_url": s.page_url,
                "created_at": s.created_at.isoformat()
            })
        for a in annotations_q:
            timeline.append({
                "id": a.annotation_id,
                "type": "image",
                "icon": "🖼️",
                "title": a.page_url,
                "subtitle": a.annotation_text or a.image_alt or a.image_url or "",
                "page_url": a.page_url,
                "image_url": a.image_url,
                "created_at": a.created_at.isoformat()
            })

        timeline.sort(key=lambda x: x["created_at"], reverse=True)
        return {"success": True, "data": timeline[:200]}
    except Exception as e:
        return {"success": False, "error": f"Failed to get history: {str(e)}"}

# ---- Dashboard RAG Endpoints ----
@app.post("/api/rag/query", response_model=dict)
async def rag_query(request: Request, db: Session = Depends(get_db), current_user: dict = Depends(get_current_user_from_token)):
    """Natural language query against user's uploaded documents."""
    try:
        data = await request.json()
        query = data.get("query", "").strip()
        if not query:
            return {"success": False, "error": "Empty query"}

        user_id = current_user["user_id"]
        documents = db.query(UserDocument).filter(UserDocument.user_id == user_id).all()

        if not documents:
            return {"success": True, "answer": "No documents uploaded yet. Upload a PDF or text document to start using RAG.", "sources": [], "fields": {}}

        # Score and rank documents by relevance to the query
        scored = []
        for doc in documents:
            score = calculate_relevance(query, doc)
            if score > 0:
                scored.append((doc, score))
        scored.sort(key=lambda x: x[1], reverse=True)
        top_docs = scored[:3]

        if not top_docs:
            return {"success": True, "answer": "No relevant information found in your documents for this query.", "sources": [], "fields": {}}

        # Generate answer from best matching document
        best_doc, best_score = top_docs[0]
        answer = generate_answer_from_document(query, best_doc, best_score)

        # Also extract key fields from all docs
        all_fields = extract_key_fields_from_docs(documents)

        sources = [{"title": doc.title, "type": doc.document_type, "relevance": round(score, 2)} for doc, score in top_docs]

        return {
            "success": True,
            "answer": answer,
            "sources": sources,
            "confidence": round(best_score, 2),
            "fields": all_fields
        }
    except Exception as e:
        return {"success": False, "error": f"RAG query failed: {str(e)}"}

@app.post("/api/rag/upload", response_model=dict)
async def rag_upload_file(request: Request, db: Session = Depends(get_db), current_user: dict = Depends(get_current_user_from_token)):
    """Upload a text/PDF document for RAG. Accepts base64-encoded content."""
    try:
        data = await request.json()
        title = data.get("title", "Untitled Document")
        content = data.get("content", "")
        doc_type = data.get("document_type", "general")
        tags = data.get("tags", [])

        if not content.strip():
            return {"success": False, "error": "Empty document content"}

        # Extract key fields automatically
        extracted = extract_key_fields_from_text(content)

        new_doc = UserDocument(
            user_id=current_user["user_id"],
            title=title,
            content=content,
            document_type=doc_type,
            tags=tags
        )
        db.add(new_doc)

        # Auto-create field mappings from extracted fields
        for field_name, field_value in extracted.items():
            if not field_value:
                continue
            existing = db.query(FormFieldMapping).filter(
                FormFieldMapping.user_id == current_user["user_id"],
                FormFieldMapping.field_name == field_name
            ).first()
            if existing:
                existing.field_value = field_value
                existing.updated_at = datetime.utcnow()
            else:
                db.add(FormFieldMapping(
                    user_id=current_user["user_id"],
                    field_name=field_name,
                    field_value=field_value,
                    field_type="text",
                    confidence_score=0.8
                ))

        db.commit()
        return {"success": True, "message": f"Document '{title}' uploaded", "extracted_fields": extracted, "document_id": new_doc.document_id}
    except Exception as e:
        return {"success": False, "error": f"Upload failed: {str(e)}"}

@app.get("/api/rag/fields", response_model=dict)
async def get_rag_fields(db: Session = Depends(get_db), current_user: dict = Depends(get_current_user_from_token)):
    """Get all extracted field mappings for the current user."""
    try:
        mappings = db.query(FormFieldMapping).filter(FormFieldMapping.user_id == current_user["user_id"]).all()
        documents = db.query(UserDocument).filter(UserDocument.user_id == current_user["user_id"]).all()
        return {
            "success": True,
            "fields": {m.field_name: {"value": m.field_value, "type": m.field_type, "confidence": m.confidence_score} for m in mappings},
            "documents": [{"id": d.document_id, "title": d.title, "type": d.document_type, "created_at": d.created_at.isoformat()} for d in documents]
        }
    except Exception as e:
        return {"success": False, "error": str(e)}

# RAG and Automation Endpoints
@app.post("/api/user/documents", response_model=dict)
async def upload_document(document_data: UserDocumentData, db: Session = Depends(get_db), current_user: dict = Depends(get_current_user_from_token)):
    try:

        new_document = UserDocument(
            user_id=current_user["user_id"],
            title=document_data.title,
            content=document_data.content,
            document_type=document_data.document_type,
            tags=document_data.tags
        )
        
        db.add(new_document)
        db.commit()
        
        return {"success": True, "message": f"Document '{document_data.title}' uploaded successfully"}
    
    except Exception as e:
        return {"success": False, "error": f"Failed to upload document: {str(e)}"}

@app.get("/api/user/documents", response_model=dict)
async def get_user_documents(db: Session = Depends(get_db), current_user: dict = Depends(get_current_user_from_token)):
    try:
        documents = db.query(UserDocument).filter(UserDocument.user_id == current_user["user_id"]).all()
        
        return {
            "success": True,
            "data": [
                {
                    "document_id": doc.document_id,
                    "title": doc.title,
                    "content": doc.content,
                    "document_type": doc.document_type,
                    "tags": doc.tags,
                    "created_at": doc.created_at.isoformat()
                }
                for doc in documents
            ]
        }
    
    except Exception as e:
        return {"success": False, "error": f"Failed to get documents: {str(e)}"}

@app.post("/api/automation/extract-fields", response_model=dict)
async def extract_form_fields(request: Request, db: Session = Depends(get_db), current_user: dict = Depends(get_current_user_from_token)):
    try:
        print("DEBUG: POST /api/automation/extract-fields - Authentication successful, user:", current_user)
        
        raw_data = await request.json()
        print("DEBUG: Extract fields raw data:", raw_data)
        
        try:
            automation_request = AutomationRequest(**raw_data)
            print("DEBUG: AutomationRequest validation successful")
        except Exception as validation_error:
            print("DEBUG: AutomationRequest validation error:", validation_error)
            return {"success": False, "error": f"Validation error: {str(validation_error)}"}
        
        start_time = time.time()
        
        # Simulate form field extraction (in real implementation, use Selenium)
        extracted_fields = {
            "first_name": "input[name='firstName']",
            "last_name": "input[name='lastName']", 
            "email": "input[type='email']",
            "phone": "input[name='phone']",
            "address": "textarea[name='address']",
            "city": "input[name='city']",
            "state": "select[name='state']",
            "zip_code": "input[name='zip']",
            "country": "select[name='country']"
        }
        
        execution_time = time.time() - start_time
        
        print("DEBUG: Extracted fields:", extracted_fields)
        print("DEBUG: Execution time:", execution_time)
        
        # Log the extraction
        log_entry = AutomationLog(
            user_id=current_user["user_id"],
            page_url=automation_request.page_url,
            action_type="field_extraction",
            fields_processed=list(extracted_fields.keys()),
            success=True,
            confidence_score=0.85,
            execution_time=execution_time
        )
        db.add(log_entry)
        db.commit()
        
        result = {
            "success": True,
            "data": {
                "extracted_fields": extracted_fields,
                "confidence_score": 0.85,
                "execution_time": execution_time
            }
        }
        
        print("DEBUG: Extract fields result:", result)
        return result
    
    except Exception as e:
        print("DEBUG: Exception in extract_form_fields:", str(e))
        print("DEBUG: Exception type:", type(e))
        import traceback
        print("DEBUG: Traceback:", traceback.format_exc())
        return {"success": False, "error": f"Failed to extract fields: {str(e)}"}

@app.post("/api/automation/fill-form", response_model=dict)
async def fill_form_automatically(request: Request, db: Session = Depends(get_db), current_user: dict = Depends(get_current_user_from_token)):
    try:
        print("DEBUG: POST /api/automation/fill-form - Authentication successful, user:", current_user)
        
        raw_data = await request.json()
        print("DEBUG: Fill form raw data:", raw_data)
        
        try:
            automation_request = AutomationRequest(**raw_data)
            print("DEBUG: AutomationRequest validation successful")
        except Exception as validation_error:
            print("DEBUG: AutomationRequest validation error:", validation_error)
            return {"success": False, "error": f"Validation error: {str(validation_error)}"}
        
        start_time = time.time()
        
        # Get user's field mappings
        user_mappings = db.query(FormFieldMapping).filter(FormFieldMapping.user_id == current_user["user_id"]).all()
        mapping_dict = {mapping.field_name: mapping.field_value for mapping in user_mappings}
        print("DEBUG: User field mappings:", mapping_dict)
        
        # Use RAG to find relevant documents for this form
        relevant_docs = await query_relevant_documents(
            automation_request.page_url, 
            current_user["user_id"], 
            db
        )
        print("DEBUG: Relevant documents found:", len(relevant_docs))
        
        # Use LLM reasoning to map fields to values
        field_mappings = {}
        confidence_scores = {}
        
        for field_name, field_selector in automation_request.form_fields.items():
            # Check if user has explicit mapping
            if field_name in mapping_dict:
                field_mappings[field_name] = mapping_dict[field_name]
                confidence_scores[field_name] = 1.0
            else:
                # Use RAG to infer value from documents
                inferred_value = await infer_field_value(
                    field_name, 
                    relevant_docs, 
                    automation_request.page_url
                )
                field_mappings[field_name] = inferred_value["value"]
                confidence_scores[field_name] = inferred_value["confidence"]
        
        execution_time = time.time() - start_time
        # Filter out empty mappings to avoid confusing the UI
        successful_mappings = {k: v for k, v in field_mappings.items() if v}
        success_confidence = {k: v for k, v in confidence_scores.items() if k in successful_mappings}
        
        avg_confidence = sum(success_confidence.values()) / len(success_confidence) if success_confidence else 0.0
        
        # Log the automation
        log_entry = AutomationLog(
            user_id=current_user["user_id"],
            page_url=automation_request.page_url,
            action_type="form_fill",
            fields_processed=list(successful_mappings.keys()),
            success=len(successful_mappings) > 0,
            confidence_score=avg_confidence,
            execution_time=execution_time
        )
        db.add(log_entry)
        db.commit()
        
        result = {
            "success": True,
            "data": {
                "field_mappings": successful_mappings,
                "confidence_scores": success_confidence,
                "average_confidence": avg_confidence,
                "relevant_documents": len(relevant_docs),
                "execution_time": execution_time
            }
        }
        
        print("DEBUG: Fill form result:", result)
        return result
    
    except Exception as e:
        print("DEBUG: Exception in fill_form_automatically:", str(e))
        print("DEBUG: Exception type:", type(e))
        import traceback
        print("DEBUG: Traceback:", traceback.format_exc())
        return {"success": False, "error": f"Failed to fill form: {str(e)}"}

@app.post("/api/field-mappings", response_model=dict)
async def save_field_mapping(mapping_data: FormFieldMappingData, db: Session = Depends(get_db), current_user: dict = Depends(get_current_user_from_token)):
    try:
        # Check if mapping already exists
        existing_mapping = db.query(FormFieldMapping).filter(
            FormFieldMapping.user_id == current_user["user_id"],
            FormFieldMapping.field_name == mapping_data.field_name
        ).first()
        
        if existing_mapping:
            # Update existing mapping
            existing_mapping.field_value = mapping_data.field_value
            existing_mapping.field_type = mapping_data.field_type
            existing_mapping.confidence_score = mapping_data.confidence_score
            existing_mapping.updated_at = datetime.utcnow()
        else:
            # Create new mapping
            new_mapping = FormFieldMapping(
                user_id=current_user["user_id"],
                field_name=mapping_data.field_name,
                field_value=mapping_data.field_value,
                field_type=mapping_data.field_type,
                confidence_score=mapping_data.confidence_score
            )
            db.add(new_mapping)
        
        db.commit()
        
        return {"success": True, "message": f"Field mapping '{mapping_data.field_name}' saved successfully"}
    
    except Exception as e:
        return {"success": False, "error": f"Failed to save field mapping: {str(e)}"}

@app.get("/api/field-mappings", response_model=dict)
async def get_field_mappings(db: Session = Depends(get_db), current_user: dict = Depends(get_current_user_from_token)):
    try:
        mappings = db.query(FormFieldMapping).filter(FormFieldMapping.user_id == current_user["user_id"]).all()
        
        return {
            "success": True,
            "data": [
                {
                    "mapping_id": mapping.mapping_id,
                    "field_name": mapping.field_name,
                    "field_value": mapping.field_value,
                    "field_type": mapping.field_type,
                    "confidence_score": mapping.confidence_score,
                    "created_at": mapping.created_at.isoformat()
                }
                for mapping in mappings
            ]
        }
    
    except Exception as e:
        return {"success": False, "error": f"Failed to get field mappings: {str(e)}"}

@app.get("/api/automation/logs", response_model=dict)
async def get_automation_logs(db: Session = Depends(get_db), current_user: dict = Depends(get_current_user_from_token)):
    try:
        logs = db.query(AutomationLog).filter(AutomationLog.user_id == current_user["user_id"]).order_by(AutomationLog.created_at.desc()).limit(50).all()
        
        return {
            "success": True,
            "data": [
                {
                    "log_id": log.log_id,
                    "page_url": log.page_url,
                    "action_type": log.action_type,
                    "fields_processed": log.fields_processed,
                    "success": log.success,
                    "confidence_score": log.confidence_score,
                    "execution_time": log.execution_time,
                    "error_message": log.error_message,
                    "created_at": log.created_at.isoformat()
                }
                for log in logs
            ]
        }
    
    except Exception as e:
        return {"success": False, "error": f"Failed to get automation logs: {str(e)}"}

@app.delete("/api/user/documents/{document_id}", response_model=dict)
async def delete_user_document(document_id: str, db: Session = Depends(get_db), current_user: dict = Depends(get_current_user_from_token)):
    try:
        doc = db.query(UserDocument).filter(
            UserDocument.document_id == document_id,
            UserDocument.user_id == current_user["user_id"]
        ).first()
        if not doc:
            return {"success": False, "error": "Document not found"}
        db.delete(doc)
        db.commit()
        return {"success": True, "message": "Document deleted successfully"}
    except Exception as e:
        return {"success": False, "error": f"Failed to delete document: {str(e)}"}

@app.delete("/api/field-mappings/{mapping_id}", response_model=dict)
async def delete_field_mapping_by_id(mapping_id: str, db: Session = Depends(get_db), current_user: dict = Depends(get_current_user_from_token)):
    try:
        mapping = db.query(FormFieldMapping).filter(
            FormFieldMapping.mapping_id == mapping_id,
            FormFieldMapping.user_id == current_user["user_id"]
        ).first()
        if not mapping:
            return {"success": False, "error": "Field mapping not found"}
        db.delete(mapping)
        db.commit()
        return {"success": True, "message": "Field mapping deleted successfully"}
    except Exception as e:
        return {"success": False, "error": f"Failed to delete field mapping: {str(e)}"}

# Image Annotation Endpoints
@app.post("/api/image-annotations", response_model=dict)
async def save_image_annotation(annotation_data: ImageAnnotationData, db: Session = Depends(get_db), current_user: dict = Depends(get_current_user_from_token)):
    try:
        print("DEBUG: Saving image annotation for user:", current_user["user_id"])
        print("DEBUG: Image URL:", annotation_data.image_url)
        
        # Check if annotation already exists for this image
        existing_annotation = db.query(ImageAnnotation).filter(
            ImageAnnotation.user_id == current_user["user_id"],
            ImageAnnotation.image_url == annotation_data.image_url
        ).first()
        
        if existing_annotation:
            # Update existing annotation
            existing_annotation.annotation_text = annotation_data.annotation_text
            existing_annotation.tags = annotation_data.tags
            existing_annotation.context_text = annotation_data.context_text
            existing_annotation.updated_at = datetime.utcnow()
            db.commit()
            print("DEBUG: Updated existing annotation")
        else:
            # Create new annotation
            new_annotation = ImageAnnotation(
                user_id=current_user["user_id"],
                page_url=annotation_data.page_url,
                image_url=annotation_data.image_url,
                image_alt=annotation_data.image_alt,
                image_title=annotation_data.image_title,
                image_width=annotation_data.image_width,
                image_height=annotation_data.image_height,
                image_format=annotation_data.image_format,
                annotation_text=annotation_data.annotation_text,
                tags=annotation_data.tags,
                context_text=annotation_data.context_text,
                xpath=annotation_data.xpath,
                css_selector=annotation_data.css_selector
            )
            db.add(new_annotation)
            db.commit()
            print("DEBUG: Created new annotation")
        
        return {"success": True, "message": "Image annotation saved successfully"}
    
    except Exception as e:
        print("DEBUG: Error saving image annotation:", str(e))
        return {"success": False, "error": f"Failed to save image annotation: {str(e)}"}

@app.get("/api/image-annotations", response_model=dict)
async def get_image_annotations(db: Session = Depends(get_db), current_user: dict = Depends(get_current_user_from_token)):
    try:
        annotations = db.query(ImageAnnotation).filter(ImageAnnotation.user_id == current_user["user_id"]).order_by(ImageAnnotation.created_at.desc()).all()
        
        return {
            "success": True,
            "data": [
                {
                    "annotation_id": annotation.annotation_id,
                    "page_url": annotation.page_url,
                    "image_url": annotation.image_url,
                    "image_alt": annotation.image_alt,
                    "image_title": annotation.image_title,
                    "image_width": annotation.image_width,
                    "image_height": annotation.image_height,
                    "image_format": annotation.image_format,
                    "annotation_text": annotation.annotation_text,
                    "tags": annotation.tags,
                    "context_text": annotation.context_text,
                    "xpath": annotation.xpath,
                    "css_selector": annotation.css_selector,
                    "created_at": annotation.created_at.isoformat(),
                    "updated_at": annotation.updated_at.isoformat()
                }
                for annotation in annotations
            ]
        }
    
    except Exception as e:
        return {"success": False, "error": f"Failed to get image annotations: {str(e)}"}

@app.delete("/api/image-annotations/{annotation_id}", response_model=dict)
async def delete_image_annotation(annotation_id: str, db: Session = Depends(get_db), current_user: dict = Depends(get_current_user_from_token)):
    try:
        annotation = db.query(ImageAnnotation).filter(
            ImageAnnotation.annotation_id == annotation_id,
            ImageAnnotation.user_id == current_user["user_id"]
        ).first()
        
        if not annotation:
            return {"success": False, "error": "Annotation not found"}
        
        db.delete(annotation)
        db.commit()
        
        return {"success": True, "message": "Image annotation deleted successfully"}
    
    except Exception as e:
        return {"success": False, "error": f"Failed to delete image annotation: {str(e)}"}

# RAG Query Endpoint
@app.post("/api/rag/query", response_model=dict)
async def rag_query(request: Request, db: Session = Depends(get_db), current_user: dict = Depends(get_current_user_from_token)):
    try:
        data = await request.json()
        query = data.get("query", "").strip()
        
        if not query:
            return {"success": False, "error": "Query is required"}
        
        print(f"DEBUG: RAG query from user {current_user['user_id']}: {query}")
        
        # Get all user documents
        documents = db.query(UserDocument).filter(UserDocument.user_id == current_user["user_id"]).all()
        
        if not documents:
            return {"success": True, "data": []}
        
        # Simple keyword-based RAG (in production, use vector embeddings)
        results = []
        query_lower = query.lower()
        
        for doc in documents:
            relevance_score = calculate_relevance(query_lower, doc)
            if relevance_score > 0.1:  # Threshold for relevance
                # Generate answer based on document content
                answer = generate_answer_from_document(query, doc, relevance_score)
                
                results.append({
                    "query": query,
                    "answer": answer,
                    "confidence": relevance_score,
                    "sources": [{
                        "title": doc.title,
                        "document_type": doc.document_type,
                        "relevance_score": relevance_score
                    }]
                })
        
        # Sort by confidence
        results.sort(key=lambda x: x["confidence"], reverse=True)
        
        print(f"DEBUG: RAG found {len(results)} relevant results")
        return {"success": True, "data": results[:3]}  # Return top 3 results
    except Exception as e:
        print(f"Error in RAG query: {e}")
        return {"success": False, "error": f"RAG query failed: {str(e)}"}

# ============================================================
# PAGE SNAPSHOT ENDPOINTS
# ============================================================

async def get_snapshot_user(request: Request, db: Session = Depends(get_db)) -> dict:
    """Extract user from Authorization header OR ?token= query param (needed for browser navigation)."""
    token = None
    auth_header = request.headers.get("Authorization", "")
    if auth_header.startswith("Bearer "):
        token = auth_header.split(" ", 1)[1]
    else:
        token = request.query_params.get("token")
    if not token:
        raise HTTPException(status_code=401, detail="No authentication token provided")
    try:
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        user_id = payload.get("sub")
        if not user_id:
            raise HTTPException(status_code=401, detail="Invalid token")
        user = db.query(User).filter(User.user_id == user_id).first()
        if not user:
            raise HTTPException(status_code=401, detail="User not found")
        return {"user_id": user.user_id, "email": user.email}
    except JWTError:
        raise HTTPException(status_code=401, detail="Invalid token")


@app.get("/api/page-snapshot/check", response_model=dict)
async def check_page_snapshot(
    page_url: str,
    request: Request,
    db: Session = Depends(get_db)
):
    """Check if a saved snapshot exists for a given page URL."""
    try:
        current_user = await get_snapshot_user(request, db)
        effect = db.query(PageEffect).filter(
            PageEffect.user_id == current_user["user_id"],
            PageEffect.page_url == page_url
        ).order_by(PageEffect.created_at.desc()).first()

        if effect and effect.page_content:
            return {
                "success": True,
                "has_snapshot": True,
                "snapshot_date": effect.created_at.isoformat(),
                "effects_count": len(effect.effects) if effect.effects else 0
            }
        return {"success": True, "has_snapshot": False}
    except HTTPException:
        return {"success": False, "has_snapshot": False}
    except Exception as e:
        return {"success": False, "error": str(e)}


@app.get("/api/page-snapshot", response_class=HTMLResponse)
async def get_page_snapshot(
    page_url: str,
    request: Request,
    db: Session = Depends(get_db)
):
    """Serve the stored HTML snapshot for a page, with effects metadata injected."""
    try:
        current_user = await get_snapshot_user(request, db)
        effect = db.query(PageEffect).filter(
            PageEffect.user_id == current_user["user_id"],
            PageEffect.page_url == page_url
        ).order_by(PageEffect.created_at.desc()).first()

        if not effect or not effect.page_content:
            return HTMLResponse(
                content="<h1>No snapshot found</h1><p>No saved snapshot for this URL.</p>",
                status_code=404
            )

        html = effect.page_content

        # Fix relative URLs by injecting a <base> tag pointing to the original URL
        base_tag = f'<base href="{page_url}">'

        # Inject snapshot metadata so the content script can re-apply effects
        effects_json = json.dumps(effect.effects or [])
        snapshot_date = effect.created_at.isoformat()
        snapshot_script = f"""<script>
  window.__AI_SNAPSHOT_MODE__ = true;
  window.__AI_SNAPSHOT_EFFECTS__ = {effects_json};
  window.__AI_SNAPSHOT_DATE__ = "{snapshot_date}";
  window.__AI_ORIGINAL_URL__ = "{page_url}";
</script>"""

        # Insert right after <head> (case-insensitive)
        import re as _re
        head_match = _re.search(r'<head[^>]*>', html, _re.IGNORECASE)
        if head_match:
            insert_pos = head_match.end()
            html = html[:insert_pos] + base_tag + snapshot_script + html[insert_pos:]
        else:
            html = f"<head>{base_tag}{snapshot_script}</head>" + html

        return HTMLResponse(content=html)

    except HTTPException as he:
        return HTMLResponse(
            content=f"<h1>Authentication required ({he.detail})</h1>",
            status_code=he.status_code
        )
    except Exception as e:
        print(f"Error serving snapshot: {e}")
        return HTMLResponse(content=f"<h1>Error: {str(e)}</h1>", status_code=500)


def extract_key_fields_from_text(text: str) -> dict:
    """Extract key personal/professional fields from document text."""
    import re
    fields = {}
    text_lower = text.lower()
    lines = text.split('\n')

    # Email
    emails = re.findall(r'\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}\b', text)
    if emails:
        fields["email"] = emails[0]

    # Phone
    phones = re.findall(r'(?:\+?\d{1,3}[-.\s]?)?\(?\d{2,4}\)?[-.\s]?\d{3,4}[-.\s]?\d{3,4}', text)
    if phones:
        fields["phone"] = phones[0].strip()

    # Name - look for patterns like "Name: X" or first non-empty line
    for line in lines:
        l = line.strip()
        if re.match(r'^(name|nom|full\s*name)\s*[:]\s*(.+)', l, re.I):
            fields["name"] = re.match(r'^(name|nom|full\s*name)\s*[:]\s*(.+)', l, re.I).group(2).strip()
            break
    if "name" not in fields:
        for line in lines[:5]:
            l = line.strip()
            if 2 < len(l) < 60 and not re.search(r'[@\d]', l) and not l.lower().startswith(('http', 'www', 'resume', 'cv', 'curriculum')):
                fields["name"] = l
                break

    # Address
    for line in lines:
        if re.match(r'^(address|adresse|location)\s*[:]\s*(.+)', line.strip(), re.I):
            fields["address"] = re.match(r'^(address|adresse|location)\s*[:]\s*(.+)', line.strip(), re.I).group(2).strip()
            break

    # Summary / Introduction
    summary_patterns = [r'(summary|profile|introduction|objective|about\s*me)\s*[:\-]?\s*(.+)', r'(résumé|profil)\s*[:\-]?\s*(.+)']
    for pat in summary_patterns:
        m = re.search(pat, text, re.I)
        if m:
            fields["summary"] = m.group(2).strip()[:500]
            break

    # Experience keywords
    exp_section = ""
    capture = False
    for line in lines:
        if re.match(r'^(experience|expérience|work\s*history|employment)', line.strip(), re.I):
            capture = True
            continue
        if capture:
            if re.match(r'^(education|formation|skills|compétences|projects)', line.strip(), re.I):
                break
            exp_section += line + "\n"
    if exp_section.strip():
        fields["experience"] = exp_section.strip()[:800]

    # Skills
    for line in lines:
        if re.match(r'^(skills|compétences|technologies)\s*[:\-]?\s*(.+)', line.strip(), re.I):
            fields["skills"] = re.match(r'^(skills|compétences|technologies)\s*[:\-]?\s*(.+)', line.strip(), re.I).group(2).strip()
            break

    return fields


def extract_key_fields_from_docs(documents) -> dict:
    """Extract and merge key fields from all user documents."""
    merged = {}
    for doc in documents:
        fields = extract_key_fields_from_text(doc.content or "")
        for k, v in fields.items():
            if k not in merged or len(v) > len(merged[k]):
                merged[k] = v
    return merged


def calculate_relevance(query: str, document: UserDocument) -> float:
    """Calculate relevance score between query and document"""
    score = 0.0
    content_lower = document.content.lower()
    tags = [tag.lower() for tag in document.tags] if document.tags else []
    
    # Query words
    query_words = query.split()
    
    # Check for exact phrase matches
    if query in content_lower:
        score += 0.8
    
    # Check for individual word matches
    word_matches = sum(1 for word in query_words if word in content_lower)
    if word_matches > 0:
        score += (word_matches / len(query_words)) * 0.5
    
    # Check tag matches
    tag_matches = sum(1 for word in query_words if any(word in tag for tag in tags))
    if tag_matches > 0:
        score += (tag_matches / len(query_words)) * 0.3
    
    # Bonus for document type matches
    if "email" in query and "contact" in tags:
        score += 0.2
    if "phone" in query and "contact" in tags:
        score += 0.2
    if "address" in query and ("contact" in tags or "personal" in tags):
        score += 0.2
    if "work" in query and document.document_type in ["work", "professional"]:
        score += 0.2
    if "medical" in query and document.document_type == "medical":
        score += 0.2
    if "financial" in query and document.document_type == "financial":
        score += 0.2
    
    return min(score, 1.0)  # Cap at 1.0

def generate_answer_from_document(query: str, document: UserDocument, relevance_score: float) -> str:
    """Generate an answer based on document content"""
    content = document.content
    query_lower = query.lower()
    
    # Extract relevant sentences
    sentences = content.split('.')
    relevant_sentences = []
    
    for sentence in sentences:
        sentence_lower = sentence.lower().strip()
        if any(word in sentence_lower for word in query_lower.split()):
            relevant_sentences.append(sentence.strip())
    
    if relevant_sentences:
        # Return the most relevant sentence(s)
        answer = ". ".join(relevant_sentences[:2])  # Limit to 2 sentences
        if len(answer) > 200:
            answer = answer[:200] + "..."
        return answer
    else:
        # Fallback: return a snippet around the most relevant area
        if query_lower in content.lower():
            start_idx = content.lower().find(query_lower)
            snippet_start = max(0, start_idx - 50)
            snippet_end = min(len(content), start_idx + len(query) + 100)
            snippet = content[snippet_start:snippet_end]
            if snippet_start > 0:
                snippet = "..." + snippet
            if snippet_end < len(content):
                snippet = snippet + "..."
            return snippet
        else:
            # Generic response
            return f"Found information in '{document.title}' but couldn't extract specific details. Please check the document directly."

# Helper functions for RAG
async def query_relevant_documents(page_url: str, user_id: str, db: Session) -> List[UserDocument]:
    """Query relevant documents for a given page URL"""
    try:
        # Extract domain from URL for context
        from urllib.parse import urlparse
        domain = urlparse(page_url).netloc
        
        # Simple keyword matching (in production, use actual embeddings)
        keywords = []
        if 'linkedin' in domain.lower():
            keywords = ["resume", "work", "professional", "experience", "skills"]
        elif 'facebook' in domain.lower() or 'instagram' in domain.lower():
            keywords = ["personal", "contact", "social", "profile"]
        elif 'bank' in domain.lower() or 'financial' in domain.lower():
            keywords = ["financial", "bank", "account", "payment"]
        else:
            keywords = ["personal", "contact", "information"]
        
        # Query documents with matching tags or content
        relevant_docs = []
        for keyword in keywords:
            docs = db.query(UserDocument).filter(
                UserDocument.user_id == user_id,
                (UserDocument.tags.contains([keyword]) | 
                 UserDocument.content.ilike(f"%{keyword}%"))
            ).all()
            relevant_docs.extend(docs)
        
        # Remove duplicates and limit results
        unique_docs = {}
        for doc in relevant_docs:
            if doc.document_id not in unique_docs:
                unique_docs[doc.document_id] = doc
        
        return list(unique_docs.values())[:5]  # Return top 5 most relevant
    
    except Exception as e:
        print(f"Error querying relevant documents: {e}")
        return []

async def infer_field_value(field_name: str, relevant_docs: List[UserDocument], page_url: str) -> dict:
    """Use LLM reasoning to infer field value from relevant documents"""
    try:
        # Simple keyword-based inference (in production, use actual LLM)
        field_lower = field_name.lower()
        
        for doc in relevant_docs:
            content_lower = doc.content.lower()
            
            if "email" in field_lower and "@" in content_lower:
                # Extract email from document
                import re
                emails = re.findall(r'\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}\b', content_lower)
                if emails:
                    return {"value": emails[0], "confidence": 0.9}
            
            elif "phone" in field_lower:
                # Extract phone number from document
                import re
                phones = re.findall(r'\b\d{3}[-.]?\d{3}[-.]?\d{4}\b', content_lower)
                if phones:
                    return {"value": phones[0], "confidence": 0.8}
            
            elif "name" in field_lower:
                # Use regex for more flexible name matching (handles "Name: Value", "Name Value", "My name is Value")
                import re
                patterns = [
                    r"(?:name|contact|profile)\s*:\s*([^.\n\r]+)",
                    r"(?:name|contact|profile)\s+([^.\n\r]{2,30})",
                    r"my name is\s+([^.\n\r]+)"
                ]
                for pattern in patterns:
                    match = re.search(pattern, content_lower, re.IGNORECASE)
                    if match:
                        name_val = match.group(1).strip()
                        if len(name_val) > 2:
                            return {"value": name_val.title(), "confidence": 0.8}
                
                # Fallback: if it's the very first line and looks like a name
                first_line = doc.content.split('\n')[0].strip()
                if 2 < len(first_line) < 30 and " " in first_line:
                    return {"value": first_line.title(), "confidence": 0.4}
            
            elif "address" in field_lower:
                lines = content_lower.split('\n')
                for line in lines:
                    if any(word in line for word in ["street:", "address:", "location:"]):
                        address_part = line.split(":")[-1].strip()
                        if len(address_part) > 5:
                            return {"value": address_part.title(), "confidence": 0.6}
            
            elif "city" in field_lower:
                if "city:" in content_lower:
                    city = content_lower.split("city:")[-1].split("\n")[0].strip()
                    if city: return {"value": city.title(), "confidence": 0.7}

            elif "bio" in field_lower or "motivation" in field_lower or "about" in field_lower:
                # Return a snippet of the document as bio
                return {"value": doc.content[:300] + "...", "confidence": 0.5}

            elif "job" in field_lower or "title" in field_lower or "position" in field_lower:
                 if "title:" in content_lower or "position:" in content_lower:
                    pos = content_lower.split("title:")[-1].split("position:")[-1].split("\n")[0].strip()
                    if pos: return {"value": pos.title(), "confidence": 0.7}
        
        return {"value": "", "confidence": 0.0}
    
    except Exception as e:
        print(f"Error inferring field value: {e}")
        return {"value": "", "confidence": 0.0}

# ============================================================
# PDF EXPORT ENDPOINT
# ============================================================
@app.get("/api/export/pdf")
async def export_effects_pdf(
    request: Request,
    db: Session = Depends(get_db),
    current_user: dict = Depends(get_current_user_from_token)
):
    """Export all user effects, summaries and annotations as a PDF report."""
    try:
        from reportlab.lib.pagesizes import A4
        from reportlab.lib import colors
        from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
        from reportlab.lib.units import cm
        from reportlab.platypus import (
            SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle,
            HRFlowable, KeepTogether
        )
        from reportlab.lib.enums import TA_LEFT, TA_CENTER
    except ImportError:
        raise HTTPException(
            status_code=500,
            detail="reportlab is not installed. Run: pip install reportlab"
        )

    user_id = current_user["user_id"]
    user_email = current_user["email"]

    # --- Fetch data ---
    effects = db.query(PageEffect).filter(PageEffect.user_id == user_id).order_by(PageEffect.created_at.desc()).all()
    summaries = db.query(Summary).filter(Summary.user_id == user_id).order_by(Summary.created_at.desc()).all()
    annotations = db.query(ImageAnnotation).filter(ImageAnnotation.user_id == user_id).order_by(ImageAnnotation.created_at.desc()).all()

    # --- Build PDF in memory ---
    buf = io.BytesIO()
    doc = SimpleDocTemplate(
        buf, pagesize=A4,
        leftMargin=2*cm, rightMargin=2*cm,
        topMargin=2.5*cm, bottomMargin=2.5*cm
    )

    styles = getSampleStyleSheet()
    accent = colors.HexColor('#6366f1')
    dark = colors.HexColor('#0a0a1e')
    muted = colors.HexColor('#7878a0')
    light_bg = colors.HexColor('#f0f0ff')

    h1 = ParagraphStyle('H1', parent=styles['Heading1'], fontSize=26, textColor=accent,
                         fontName='Helvetica-Bold', spaceAfter=4, leading=32)
    h2 = ParagraphStyle('H2', parent=styles['Heading2'], fontSize=15, textColor=dark,
                         fontName='Helvetica-Bold', spaceBefore=18, spaceAfter=6, leading=20)
    h3 = ParagraphStyle('H3', parent=styles['Heading3'], fontSize=12, textColor=accent,
                         fontName='Helvetica-Bold', spaceBefore=10, spaceAfter=4)
    body = ParagraphStyle('Body', parent=styles['Normal'], fontSize=9.5, textColor=colors.HexColor('#333'),
                           leading=14, spaceAfter=4)
    meta = ParagraphStyle('Meta', parent=styles['Normal'], fontSize=8, textColor=muted,
                           leading=12, spaceAfter=2)
    url_style = ParagraphStyle('URL', parent=styles['Normal'], fontSize=8.5, textColor=accent,
                                leading=12, spaceAfter=4)
    center = ParagraphStyle('Center', parent=styles['Normal'], alignment=TA_CENTER,
                             fontSize=9, textColor=muted)

    story = []

    # Cover block
    story.append(Spacer(1, 1.5*cm))
    story.append(Paragraph("NeuralBrowse", h1))
    story.append(Paragraph("AI Effects Export Report", ParagraphStyle(
        'sub', parent=styles['Normal'], fontSize=14, textColor=muted, spaceAfter=4
    )))
    story.append(Paragraph(f"User: {user_email}", meta))
    story.append(Paragraph(f"Generated: {datetime.utcnow().strftime('%Y-%m-%d %H:%M UTC')}", meta))
    story.append(Spacer(1, 0.5*cm))
    story.append(HRFlowable(width='100%', thickness=1, color=accent))
    story.append(Spacer(1, 0.4*cm))

    # Summary counts table
    summary_data = [
        ['Category', 'Count'],
        ['Page Effects', str(len(effects))],
        ['AI Summaries', str(len(summaries))],
        ['Image Annotations', str(len(annotations))],
    ]
    tbl = Table(summary_data, colWidths=[10*cm, 4*cm])
    tbl.setStyle(TableStyle([
        ('BACKGROUND', (0,0), (-1,0), accent),
        ('TEXTCOLOR', (0,0), (-1,0), colors.white),
        ('FONTNAME', (0,0), (-1,0), 'Helvetica-Bold'),
        ('FONTSIZE', (0,0), (-1,-1), 9.5),
        ('ROWBACKGROUNDS', (0,1), (-1,-1), [colors.white, light_bg]),
        ('GRID', (0,0), (-1,-1), 0.5, colors.HexColor('#ddd')),
        ('LEFTPADDING', (0,0), (-1,-1), 10),
        ('RIGHTPADDING', (0,0), (-1,-1), 10),
        ('TOPPADDING', (0,0), (-1,-1), 6),
        ('BOTTOMPADDING', (0,0), (-1,-1), 6),
        ('ROUNDEDCORNERS', [4]),
    ]))
    story.append(tbl)
    story.append(Spacer(1, 0.8*cm))

    # ---- PAGE EFFECTS ----
    if effects:
        story.append(Paragraph("Page Effects", h2))
        story.append(HRFlowable(width='100%', thickness=0.5, color=colors.HexColor('#ccc')))
        story.append(Spacer(1, 0.3*cm))

        for i, effect in enumerate(effects, 1):
            block = []
            block.append(Paragraph(f"{i}. {effect.page_url or 'Unknown URL'}", url_style))
            block.append(Paragraph(
                f"Saved: {effect.created_at.strftime('%d %b %Y, %H:%M')}  |  "
                f"Elements: {len(effect.created_ids or [])}  |  Effects: {len(effect.effects or [])}",
                meta
            ))

            if effect.effects:
                rows = [['#', 'Effect Type', 'Content Preview']]
                for j, eff in enumerate(effect.effects[:15], 1):
                    if isinstance(eff, dict):
                        eff_type = html.escape(str(eff.get('type', '')))
                        eff_content = html.escape(str(eff.get('content', ''))[:120])
                    elif isinstance(eff, (list, tuple)):
                        eff_type = html.escape(str(eff[1]) if len(eff) > 1 else '')
                        eff_content = html.escape(str(eff[2])[:120] if len(eff) > 2 else '')
                    else:
                        eff_type = 'Unknown'
                        eff_content = html.escape(str(eff)[:120])
                    rows.append([str(j), eff_type, eff_content])
                t = Table(rows, colWidths=[0.8*cm, 3*cm, 11*cm])
                t.setStyle(TableStyle([
                    ('BACKGROUND', (0,0), (-1,0), colors.HexColor('#6366f1')),
                    ('TEXTCOLOR', (0,0), (-1,0), colors.white),
                    ('FONTNAME', (0,0), (-1,0), 'Helvetica-Bold'),
                    ('FONTSIZE', (0,0), (-1,-1), 7.5),
                    ('ROWBACKGROUNDS', (0,1), (-1,-1), [colors.white, colors.HexColor('#f8f8ff')]),
                    ('GRID', (0,0), (-1,-1), 0.3, colors.HexColor('#ddd')),
                    ('VALIGN', (0,0), (-1,-1), 'TOP'),
                    ('LEFTPADDING', (0,0), (-1,-1), 5),
                    ('TOPPADDING', (0,0), (-1,-1), 4),
                    ('BOTTOMPADDING', (0,0), (-1,-1), 4),
                    ('WORDWRAP', (2,1), (2,-1), True),
                ]))
                block.append(Spacer(1, 0.2*cm))
                block.append(t)
                if len(effect.effects) > 15:
                    block.append(Paragraph(f"… and {len(effect.effects)-15} more effects.", meta))

            block.append(Spacer(1, 0.4*cm))
            story.append(KeepTogether(block))

    import html

    # ---- SUMMARIES ----
    if summaries:
        story.append(Paragraph("AI Summaries", h2))
        story.append(HRFlowable(width='100%', thickness=0.5, color=colors.HexColor('#ccc')))
        story.append(Spacer(1, 0.3*cm))

        for i, s in enumerate(summaries, 1):
            block = []
            safe_url = html.escape(s.page_url or 'Unknown URL')
            block.append(Paragraph(f"{i}. {safe_url}", url_style))
            block.append(Paragraph(
                f"Type: {s.task_type}  |  Language: {s.language or 'en'}  |  {s.created_at.strftime('%d %b %Y')}",
                meta
            ))
            safe_content = html.escape(s.content or '')
            # Convert newlines to breaks for reportlab
            safe_content = safe_content.replace('\n', '<br/>')
            block.append(Paragraph(safe_content, body))
            block.append(Spacer(1, 0.35*cm))
            story.append(KeepTogether(block))

    # ---- IMAGE ANNOTATIONS ----
    if annotations:
        story.append(Paragraph("Image Annotations", h2))
        story.append(HRFlowable(width='100%', thickness=0.5, color=colors.HexColor('#ccc')))
        story.append(Spacer(1, 0.3*cm))

        for i, ann in enumerate(annotations, 1):
            block = []
            safe_alt = html.escape(ann.image_alt or ann.image_url or 'Image')
            block.append(Paragraph(f"{i}. {safe_alt}", url_style))
            block.append(Paragraph(
                f"Page: {html.escape(ann.page_url)}  |  Format: {ann.image_format or 'N/A'}  |  {ann.created_at.strftime('%d %b %Y')}",
                meta
            ))
            safe_text = html.escape(ann.annotation_text or '')
            safe_text = safe_text.replace('\n', '<br/>')
            block.append(Paragraph(safe_text, body))
            if ann.tags:
                safe_tags = html.escape(', '.join(ann.tags))
                block.append(Paragraph(f"Tags: {safe_tags}", meta))
            block.append(Spacer(1, 0.35*cm))
            story.append(KeepTogether(block))

    # Footer note
    story.append(Spacer(1, 1*cm))
    story.append(HRFlowable(width='100%', thickness=0.5, color=colors.HexColor('#ccc')))
    story.append(Spacer(1, 0.2*cm))
    story.append(Paragraph("Generated by NeuralBrowse AI Browser Assistant — localhost:8001", center))

    # Build
    doc.build(story)
    buf.seek(0)

    filename = f"neuralbrowse-{datetime.utcnow().strftime('%Y%m%d-%H%M%S')}.pdf"
    return StreamingResponse(
        buf,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'}
    )


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8001)
