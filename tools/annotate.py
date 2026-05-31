import groq
import os
from dotenv import load_dotenv

load_dotenv()

client = groq.Groq(api_key=os.getenv("GROQ_API_KEY"))

def run(html: str, prompt: str, constraints: dict) -> list:
    """
    Create annotations for text using Groq LLM
    """
    try:
        # Extract text content from HTML
        import re
        text_content = re.sub('<[^<]+?>', '', html)
        
        # If there's specific text to annotate, use it
        if 'selected_text' in constraints:
            text_to_annotate = constraints['selected_text']
        else:
            text_to_annotate = text_content
        
        # Limit text to avoid token limits
        if len(text_to_annotate) > 1000:
            text_to_annotate = text_to_annotate[:1000] + "..."
        
        # Create annotation prompt
        annotation_prompt = f"""
        Create a helpful annotation for the following text. The annotation should:
        1. Be concise (2-3 sentences)
        2. Provide context or clarification
        3. Be educational and informative
        
        Text to annotate:
        {text_to_annotate}
        
        Annotation:
        """
        
        # Get annotation from Groq
        chat_completion = client.chat.completions.create(
            messages=[
                {
                    "role": "user",
                    "content": annotation_prompt
                }
            ],
            model="llama-3.3-70b-versatile",
            temperature=0.3,
            max_tokens=300
        )
        
        annotation = chat_completion.choices[0].message.content.strip()
        
        return [{
            "task_type": "annotation",
            "content": annotation,
            "original_text": text_to_annotate
        }]
        
    except Exception as e:
        return [{"error": f"Annotation failed: {str(e)}"}]
