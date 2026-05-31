import groq
import os
from dotenv import load_dotenv

load_dotenv()

client = groq.Groq(api_key=os.getenv("GROQ_API_KEY"))

def run(html: str, prompt: str, constraints: dict) -> list:
    """
    Translate text using Groq LLM
    """
    try:
        # Extract text content from HTML
        import re
        text_content = re.sub('<[^<]+?>', '', html)
        
        # Limit text to avoid token limits
        if len(text_content) > 2000:
            text_content = text_content[:2000] + "..."
        
        # Determine target language from constraints or prompt
        target_language = constraints.get('language', 'English')
        if 'language' in prompt.lower():
            # Try to extract language from prompt
            if 'french' in prompt.lower() or 'français' in prompt.lower():
                target_language = 'French'
            elif 'spanish' in prompt.lower() or 'español' in prompt.lower():
                target_language = 'Spanish'
            elif 'german' in prompt.lower() or 'deutsch' in prompt.lower():
                target_language = 'German'
            elif 'italian' in prompt.lower() or 'italiano' in prompt.lower():
                target_language = 'Italian'
            elif 'portuguese' in prompt.lower() or 'português' in prompt.lower():
                target_language = 'Portuguese'
            elif 'chinese' in prompt.lower() or '中文' in prompt:
                target_language = 'Chinese'
            elif 'japanese' in prompt.lower() or '日本語' in prompt:
                target_language = 'Japanese'
        
        # Create translation prompt
        translation_prompt = f"""
        Translate the following text to {target_language}. Only provide the translation, no explanations:
        
        Text to translate:
        {text_content}
        
        Translation:
        """
        
        # Get translation from Groq
        chat_completion = client.chat.completions.create(
            messages=[
                {
                    "role": "user",
                    "content": translation_prompt
                }
            ],
            model="llama-3.3-70b-versatile",
            temperature=0.3,
            max_tokens=1000
        )
        
        translation = chat_completion.choices[0].message.content.strip()
        
        return [{
            "task_type": "translation",
            "content": translation,
            "language": target_language,
            "original_text": text_content[:500] + "..." if len(text_content) > 500 else text_content
        }]
        
    except Exception as e:
        return [{"error": f"Translation failed: {str(e)}"}]
