import json
from tools.scraper import get_html
from tools.dispatcher import dispatch_tool
from core.llm_extractor import extract_intent_and_constraints

SITE = "sites/pcpartpicker.json"

with open(SITE, "r") as f:
    site_config = json.load(f)

base_url = site_config["base_url"]
entry_url = base_url + site_config["entrypoints"]["default"]
prompts = site_config["prompts"]

user_prompt = input("Enter your hardware request: ")
intent_data = extract_intent_and_constraints(user_prompt)
intent = intent_data.get("intent", "fetch")
constraints = intent_data.get("constraints", {})

html = get_html(entry_url)
prompt = prompts.get(intent, "")
results = dispatch_tool(intent, html, constraints, prompt)

print("\nResults:")
for r in results:
    print(r)