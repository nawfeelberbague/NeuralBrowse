import groq
import os
from dotenv import load_dotenv

load_dotenv()

client = groq.Groq(api_key=os.getenv("GROQ_API_KEY"))

def run(html: str, prompt: str, constraints: dict) -> list:
    """
    Explain text or concepts using Groq LLM
    """
    try:
        # Extract text content from HTML
        import re
        text_content = re.sub('<[^<]+?>', '', html)
        
        # If there's specific text to explain, use it
        if 'selected_text' in constraints:
            text_to_explain = constraints['selected_text']
        else:
            text_to_explain = text_content
        
        # Limit text to avoid token limits
        if len(text_to_explain) > 1500:
            text_to_explain = text_to_explain[:1500] + "..."
        
        # Create explanation prompt
        explanation_prompt = f"""
        Explain the following text in a clear and concise way. Focus on the main concepts and provide context:
        
        Text to explain:
        {text_to_explain}
        
        Explanation:
        """
        
        # Get explanation from Groq
        chat_completion = client.chat.completions.create(
            messages=[
                {
                    "role": "user",
                    "content": explanation_prompt
                }
            ],
            model="llama-3.3-70b-versatile",
            temperature=0.3,
            max_tokens=800
        )
        
        explanation = chat_completion.choices[0].message.content.strip()
        
        return [{
            "task_type": "explanation",
            "content": explanation,
            "original_text": text_to_explain
        }]
        
    except Exception as e:
        return [{"error": f"Explanation failed: {str(e)}"}]
