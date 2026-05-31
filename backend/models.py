from sqlalchemy import Column, String, Integer, Text, DateTime, Boolean, JSON, Float
from sqlalchemy.ext.declarative import declarative_base
from datetime import datetime
import uuid

Base = declarative_base()

class User(Base):
    __tablename__ = "users"
    
    user_id = Column(String, primary_key=True, default=lambda: str(uuid.uuid4()))
    email = Column(String, unique=True, index=True)
    password_hash = Column(String)
    subscription_type = Column(String, default="free")
    created_at = Column(DateTime, default=datetime.utcnow)
    last_login = Column(DateTime)

class UITool(Base):
    __tablename__ = "ui_tools"
    
    tool_id = Column(String, primary_key=True, default=lambda: str(uuid.uuid4()))
    user_id = Column(String, index=True)
    page_url = Column(String)
    html_component = Column(Text)
    css_styles = Column(Text)
    created_at = Column(DateTime, default=datetime.utcnow)

class Annotation(Base):
    __tablename__ = "annotations"
    
    annotation_id = Column(String, primary_key=True, default=lambda: str(uuid.uuid4()))
    user_id = Column(String, index=True)
    page_url = Column(String)
    element_selector = Column(Text)
    annotation_text = Column(Text)
    highlight_color = Column(String)
    created_at = Column(DateTime, default=datetime.utcnow)

class Summary(Base):
    __tablename__ = "summaries"
    
    summary_id = Column(String, primary_key=True, default=lambda: str(uuid.uuid4()))
    user_id = Column(String, index=True)
    page_url = Column(String)
    task_type = Column(String)
    content = Column(Text)
    language = Column(String)
    created_at = Column(DateTime, default=datetime.utcnow)

class PageEffect(Base):
    __tablename__ = "page_effects"
    
    effect_id = Column(String, primary_key=True, default=lambda: str(uuid.uuid4()))
    user_id = Column(String, index=True)
    page_url = Column(String)
    page_content = Column(Text)  # Full HTML with injected IDs
    created_ids = Column(JSON)  # Array of created element IDs
    effects = Column(JSON)  # Array of [element_id, effect_type, content]
    created_at = Column(DateTime, default=datetime.utcnow)

class UserPreferences(Base):
    __tablename__ = "user_preferences"
    
    preference_id = Column(String, primary_key=True, default=lambda: str(uuid.uuid4()))
    user_id = Column(String, index=True, unique=True)
    highlight_color = Column(String, default="#ff6b35")  # Default orange
    highlight_border_width = Column(String, default="3px")
    colorize_color = Column(String, default="#e91e63")  # Default pink
    colorize_font_size = Column(String, default="inherit")
    colorize_font_weight = Column(String, default="bold")
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

class UserDocument(Base):
    __tablename__ = "user_documents"
    
    document_id = Column(String, primary_key=True, default=lambda: str(uuid.uuid4()))
    user_id = Column(String, index=True)
    title = Column(String)
    content = Column(Text)
    document_type = Column(String, default="general")  # personal, financial, medical, etc.
    tags = Column(JSON)  # Array of tags for better retrieval
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

class FormFieldMapping(Base):
    __tablename__ = "form_field_mappings"
    
    mapping_id = Column(String, primary_key=True, default=lambda: str(uuid.uuid4()))
    user_id = Column(String, index=True)
    field_name = Column(String)  # "first_name", "email", "address", etc.
    field_value = Column(Text)  # The actual value to fill
    field_type = Column(String)  # "text", "email", "phone", "address", etc.
    confidence_score = Column(Float, default=1.0)  # How confident we are in this mapping
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

class AutomationLog(Base):
    __tablename__ = "automation_logs"
    
    log_id = Column(String, primary_key=True, default=lambda: str(uuid.uuid4()))
    user_id = Column(String, index=True)
    page_url = Column(String)
    action_type = Column(String)  # field_extraction, form_fill
    fields_processed = Column(JSON)  # List of field names
    success = Column(Boolean, default=True)
    confidence_score = Column(Float)
    execution_time = Column(Float)
    error_message = Column(Text, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)

class ImageAnnotation(Base):
    __tablename__ = "image_annotations"
    
    annotation_id = Column(String, primary_key=True, default=lambda: str(uuid.uuid4()))
    user_id = Column(String, index=True)
    page_url = Column(String)
    image_url = Column(String)  # Absolute URL of the image
    image_alt = Column(String)  # Alt text if available
    image_title = Column(String)  # Title attribute if available
    image_width = Column(Integer)  # Image width in pixels
    image_height = Column(Integer)  # Image height in pixels
    image_format = Column(String)  # jpg, png, gif, etc.
    annotation_text = Column(Text)  # User's annotation/note
    tags = Column(JSON)  # List of tags for categorization
    context_text = Column(Text)  # Surrounding text context
    xpath = Column(String)  # XPath to the image element
    css_selector = Column(String)  # CSS selector to the image element
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow)
