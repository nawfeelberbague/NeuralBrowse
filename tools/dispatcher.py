import importlib

def dispatch_tool(intent: str, html: str, constraints: dict, prompt: str) -> list:
    try:
        module = importlib.import_module(f"tools.{intent}")
        return module.run(html, prompt, constraints)
    except ModuleNotFoundError:
        return [{"error": f"Tool for intent '{intent}' not found"}]