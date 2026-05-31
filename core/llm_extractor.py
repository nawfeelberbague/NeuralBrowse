import os
import json
from groq import Groq
import re
from dotenv import load_dotenv

load_dotenv()
client = Groq(api_key=os.getenv("GROQ_API_KEY"))

def extract_intent_and_constraints(user_prompt: str) -> dict:
    messages = [
        {"role": "system", "content": "You are a multi-tool assistant. Extract 'intent' (fetch, filter, submit, summarize, identify, redirect, process) and constraints in JSON. Output ONLY valid JSON, no markdown formatting or backticks."},
        {"role": "user", "content": user_prompt}
    ]
    res = client.chat.completions.create(model="llama-3.3-70b-versatile", messages=messages, response_format={"type": "json_object"})
    content = res.choices[0].message.content
    
    # Try standard load first, it should work with response_format
    try:
        return json.loads(content)
    except json.JSONDecodeError as e:
        # Fallback to regex isolation if standard load fails
        match = re.search(r'\{[\s\S]*?\}', content)
        if not match:
            raise ValueError("No JSON found in the response content.")
        
        json_str = match.group()
        # Clean up common LLM JSON syntax errors (e.g., trailing commas)
        json_str = re.sub(r',\s*\}', '}', json_str)
        json_str = re.sub(r',\s*\]', ']', json_str)
        
        try:
            return json.loads(json_str)
        except Exception:
            raise ValueError(f"Failed to parse JSON: {content}")

# --- tools/fetch.py ---
from core.llm_extractor import client

def run(html: str, prompt: str, constraints: dict = None) -> list:
    messages = [
        {"role": "system", "content": prompt},
        {"role": "user", "content": html}
    ]
    res = client.chat.completions.create(model="llama-3.3-70b-versatile", messages=messages)
    return res.choices[0].message.content