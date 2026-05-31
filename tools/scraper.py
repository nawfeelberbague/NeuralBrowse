import requests
import cloudscraper

scraper = cloudscraper.create_scraper()
html = scraper.get("https://pcpartpicker.com/products").text

def get_html(url):
    headers = {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
        "Accept-Language": "en-US,en;q=0.9",
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8",
        "Referer": "https://www.google.com"
    }
    session = requests.Session()
    session.headers.update(headers)

    response = session.get("https://pcpartpicker.com/products")
    # response.raise_for_status()

    scraper = cloudscraper.create_scraper()
    html = scraper.get("https://pcpartpicker.com/products").text

    return html #response.text