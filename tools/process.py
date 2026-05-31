import json
from core.llm_extractor import client

def run(html: str, prompt: str, constraints: dict = None) -> list:
    try:
        messages = [
            {"role": "system", "content": prompt},
            {"role": "user", "content": html + "\n" + json.dumps(constraints)}
        ]
        res = client.chat.completions.create(model="llama-3.3-70b-versatile", messages=messages)
        content = res.choices[0].message.content.strip()
        
        return [{
            "task_type": "process",
            "content": content,
            "constraints": constraints
        }]
    except Exception as e:
        return [{"error": f"Processing failed: {str(e)}"}]