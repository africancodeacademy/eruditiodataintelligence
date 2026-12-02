"""Check actual PDF text and isolate attendance-register printing."""
import fitz
from playwright.sync_api import sync_playwright


def pdf_text(pdf):
    with fitz.open(stream=pdf, filetype='pdf') as document:
        return '\n'.join(page.get_text() for page in document), document[0].rect


with sync_playwright() as playwright:
    browser = playwright.chromium.launch(channel='chrome', headless=True)
    page = browser.new_page(viewport={'width':1440,'height':1000})
    page.goto('http://127.0.0.1:8000/#performance',wait_until='domcontentloaded')
    page.locator('#perfPrint').wait_for()
    page.locator('.register-dialog').wait_for(state='attached')
    text, bounds = pdf_text(page.pdf(format='A4',print_background=True))
    assert 'Performance' in text and 'Region and sector performance' in text, text[:100]
    assert 'Individuals Reached vs Target' in text
    assert bounds.height > bounds.width
    print('PASS: Performance PDF contains heading, chart, and regional data in portrait.')

    page.locator('#registerNav').click()
    page.locator('.register-dialog').wait_for(state='visible')
    text, bounds = pdf_text(page.pdf(prefer_css_page_size=True,print_background=True))
    assert 'Consumer Education Attendance Register' in text
    assert bounds.width > bounds.height
    assert 'PROGRAMME DELIVERY' not in text
    print('PASS: Register PDF contains the register only, in landscape.')

    page.locator('.register-close').click()
    text, bounds = pdf_text(page.pdf(format='A4',print_background=True))
    assert 'Region and sector performance' in text
    assert bounds.height > bounds.width
    print('PASS: Performance still prints after closing the register.')
    browser.close()
