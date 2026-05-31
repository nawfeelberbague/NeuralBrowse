import groq
import os
from dotenv import load_dotenv

load_dotenv()

client = groq.Groq(api_key=os.getenv("GROQ_API_KEY"))

def run(html: str, prompt: str, constraints: dict) -> list:
    """
    Handle custom prompts using Groq LLM
    """
    try:
        # Extract text content from HTML
        import re
        text_content = re.sub('<[^<]+?>', '', html)
        
        # If there's specific selected text, include it
        if 'selected_text' in constraints and constraints['selected_text']:
            selected_text = constraints['selected_text']
            context = f"Selected text: {selected_text}\n\nPage content: {text_content[:1000]}"
        else:
            context = text_content[:2000]
        
        # Create custom prompt
        custom_prompt = f"""
        You are an AI assistant helping with web page tasks. Based on the following context and user request, provide a helpful response:
        
        User Request: {prompt}
        
        Context: {context}
        
        Provide a clear, actionable response:
        """
        
        # Get response from Groq
        chat_completion = client.chat.completions.create(
            messages=[
                {
                    "role": "user",
                    "content": custom_prompt
                }
            ],
            model="llama-3.3-70b-versatile",
            temperature=0.3,
            max_tokens=1000
        )
        
        response = chat_completion.choices[0].message.content.strip()
        
        return [{
            "task_type": "custom_prompt",
            "content": response,
            "original_prompt": prompt,
            "context_used": context[:200] + "..." if len(context) > 200 else context
        }]
        
    except Exception as e:
        return [{"error": f"Custom prompt failed: {str(e)}"}]
