def run(html: str, prompt: str, constraints: dict = None) -> list:
    query = "&".join([f"{k}={v}" for k, v in constraints.items()])
    return [{"url": f"https://pcpartpicker.com/search/?{query}"}]