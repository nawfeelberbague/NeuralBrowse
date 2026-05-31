def run(html: str, prompt: str, constraints: dict) -> list:
    """
    Highlight selected element or specific elements on the page
    """
    try:
        # If we have selected element info, highlight that specific element
        if 'selectedElement' in constraints and constraints['selectedElement']:
            element_info = constraints['selectedElement']
            
            # Create CSS selector for specific element
            selector_parts = []
            if element_info.get('id'):
                # Use ID directly as selector - most specific
                selector = f"#{element_info['id']}"
            else:
                # Fallback to tag and class combination
                if element_info.get('className'):
                    selector_parts.append(f".{element_info['className'].split()[0]}")  # First class
                if element_info.get('tagName'):
                    selector_parts.append(element_info.get('tagName', 'div').lower())
                
                # Combine selectors for specificity
                if selector_parts:
                    selector = ' '.join(selector_parts)
                else:
                    selector = element_info.get('tagName', 'div').lower()
            
            return [{
                "task_type": "highlight",
                "content": "Element highlighted successfully",
                "elements": [selector],
                "target_element": element_info,
                "javascript": f"""
                // Highlight the specific element
                (function() {{
                    const element = document.querySelector('{selector}');
                    if (element) {{
                        element.style.backgroundColor = '#ffeb3b';
                        element.style.border = '2px solid #f9a825';
                        element.style.borderRadius = '4px';
                        element.style.padding = '2px 4px';
                        element.style.transition = 'all 0.3s ease';
                        
                        // Add hover effect
                        element.addEventListener('mouseenter', function() {{
                            this.style.transform = 'scale(1.02)';
                            this.style.boxShadow = '0 4px 8px rgba(0,0,0,0.2)';
                        }});
                        
                        element.addEventListener('mouseleave', function() {{
                            this.style.transform = 'scale(1)';
                            this.style.boxShadow = 'none';
                        }});
                        
                        // Scroll to element if needed
                        element.scrollIntoView({{ behavior: 'smooth', block: 'center' }});
                    }}
                }})();
                """
            }]
        
        # If no specific element, highlight common elements
        else:
            from bs4 import BeautifulSoup
            soup = BeautifulSoup(html, 'html.parser')
            
            # Find important elements to highlight
            elements_to_highlight = []
            
            try:
                # Headings
                for i, heading in enumerate(soup.find_all(['h1', 'h2', 'h3'])):
                    elements_to_highlight.append(f"{heading.name}:nth-of-type({i+1})")
                
                # Important paragraphs (first few)
                for i, p in enumerate(soup.find_all('p')[:5]):
                    elements_to_highlight.append(f"p:nth-of-type({i+1})")
                
                # Links
                for i, link in enumerate(soup.find_all('a')[:10]):
                    elements_to_highlight.append(f"a:nth-of-type({i+1})")
            except Exception as e:
                print(f"Error parsing HTML: {e}")
                # Fallback to common selectors
                elements_to_highlight = ['h1', 'h2', 'h3', 'p', 'a']
            
            return [{
                "task_type": "highlight",
                "content": "Elements highlighted successfully",
                "elements": elements_to_highlight,
                "total_elements": len(elements_to_highlight)
            }]
        
    except Exception as e:
        return [{"error": f"Highlighting failed: {str(e)}"}]
