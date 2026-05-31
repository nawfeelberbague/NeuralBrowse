import json
from core.llm_extractor import client

def run(html: str, prompt: str, constraints: dict = None) -> list:
    messages = [
        {"role": "system", "content": prompt},
        {"role": "user", "content": f"HTML:\n{html}\n\nConstraints:\n{json.dumps(constraints)}"}
    ]
    res = client.chat.completions.create(model="llama-3.3-70b-versatile", messages=messages)
    return res.choices[0].message.content
