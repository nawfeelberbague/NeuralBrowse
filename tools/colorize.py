import re
from bs4 import BeautifulSoup

def run(html: str, prompt: str, constraints: dict) -> list:
    """
    Colorize elements in HTML based on their type and importance
    """
    try:
        soup = BeautifulSoup(html, 'html.parser')
        colorized_elements = []
        
        # Define color schemes for different element types
        color_schemes = {
            'headings': ['#ffeb3b', '#ffc107', '#ff9800'],  # Yellow to orange
            'paragraphs': ['#4caf50', '#8bc34a', '#cddc39'],  # Green shades
            'links': ['#2196f3', '#03a9f4', '#00bcd4'],  # Blue shades
            'lists': ['#9c27b0', '#ab47bc', '#ba68c8'],  # Purple shades
            'emphasis': ['#f44336', '#e91e63', '#ff5722'],  # Red to pink
            'code': ['#607d8b', '#455a64', '#37474f']  # Blue-gray
        }
        
        # Colorize headings
        for i, heading in enumerate(soup.find_all(['h1', 'h2', 'h3', 'h4', 'h5', 'h6'])):
            color = color_schemes['headings'][i % len(color_schemes['headings'])]
            selector = f"{heading.name}:nth-of-type({i+1})"
            colorized_elements.append({
                'selector': selector,
                'color': color,
                'type': 'heading'
            })
        
        # Colorize paragraphs
        for i, p in enumerate(soup.find_all('p')):
            if i < 10:  # Limit to first 10 paragraphs
                color = color_schemes['paragraphs'][i % len(color_schemes['paragraphs'])]
                selector = f"p:nth-of-type({i+1})"
                colorized_elements.append({
                    'selector': selector,
                    'color': color,
                    'type': 'paragraph'
                })
        
        # Colorize links
        for i, link in enumerate(soup.find_all('a')):
            if i < 15:  # Limit to first 15 links
                color = color_schemes['links'][i % len(color_schemes['links'])]
                selector = f"a:nth-of-type({i+1})"
                colorized_elements.append({
                    'selector': selector,
                    'color': color,
                    'type': 'link'
                })
        
        # Colorize list items
        for i, li in enumerate(soup.find_all(['li', 'dt', 'dd'])):
            if i < 12:  # Limit to first 12 list items
                color = color_schemes['lists'][i % len(color_schemes['lists'])]
                tag = li.name
                selector = f"{tag}:nth-of-type({i+1})"
                colorized_elements.append({
                    'selector': selector,
                    'color': color,
                    'type': 'list'
                })
        
        # Colorize emphasized text
        for i, elem in enumerate(soup.find_all(['strong', 'b', 'em', 'i'])):
            if i < 8:  # Limit to first 8 emphasized elements
                color = color_schemes['emphasis'][i % len(color_schemes['emphasis'])]
                tag = elem.name
                selector = f"{tag}:nth-of-type({i+1})"
                colorized_elements.append({
                    'selector': selector,
                    'color': color,
                    'type': 'emphasis'
                })
        
        # Colorize code elements
        for i, code in enumerate(soup.find_all(['code', 'pre'])):
            if i < 5:  # Limit to first 5 code elements
                color = color_schemes['code'][i % len(color_schemes['code'])]
                tag = code.name
                selector = f"{tag}:nth-of-type({i+1})"
                colorized_elements.append({
                    'selector': selector,
                    'color': color,
                    'type': 'code'
                })
        
        return [{
            "task_type": "colorize",
            "content": "Elements colorized successfully",
            "elements": colorized_elements,
            "total_elements": len(colorized_elements)
        }]
        
    except Exception as e:
        return [{"error": f"Colorization failed: {str(e)}"}]
