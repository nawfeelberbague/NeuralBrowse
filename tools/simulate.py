import json
from playwright.sync_api import sync_playwright

def execute_plan(plan):
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=False)  # Use headless=True to hide the browser
        page = browser.new_page()

        for step in plan:
            action = step.get("action")

            if action == "go_to":
                page.goto(step["url"])

            elif action == "search":
                # Simulate search by going to category and searching
                category_url = f"https://pcpartpicker.com/products/{step['category']}/"
                page.goto(category_url)
                page.fill("input[type='search']", step["query"])
                page.press("input[type='search']", "Enter")

            elif action == "select":
                # Click the first product that matches the part name
                page.wait_for_timeout(2000)  # wait for page to load
                page.locator(f"text={step['part']}").first.click()

            elif action == "click":
                page.wait_for_timeout(1000)
                page.locator(f"text={step['button']}").click()

        page.wait_for_timeout(10000)  # keep the browser open for 10s to inspect result
        browser.close()

# Load your LLM-generated JSON from file or directly use:
action_plan = [
  {"action": "go_to", "url": "https://pcpartpicker.com/list"},
  {"action": "search", "category": "cpu", "query": "AMD Ryzen 5 5600"},
  {"action": "select", "part": "AMD Ryzen 5 5600"},
  {"action": "click", "button": "Add to List"},
  {"action": "click", "button": "View List"}
]

execute_plan(action_plan)
