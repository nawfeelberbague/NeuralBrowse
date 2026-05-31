from core.llm_extractor import client

def run(html: str, prompt: str, constraints: dict = None) -> list:
    try:
        messages = [
            {"role": "system", "content": prompt},
            {"role": "user", "content": html}
        ]
        res = client.chat.completions.create(model="llama-3.3-70b-versatile", messages=messages)
        content = res.choices[0].message.content.strip()
        
        return [{
            "task_type": "identify",
            "content": content,
            "elements_identified": len(content.split('\n')) if content else 0
        }]
    except Exception as e:
        return [{"error": f"Identification failed: {str(e)}"}]