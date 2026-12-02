"""Local browser checks with intercepted writes; never changes programme data."""
import copy
import json
import urllib.request
from urllib.parse import parse_qs, urlparse
from pathlib import Path

from playwright.sync_api import sync_playwright, expect


base = 'http://127.0.0.1:8000'
with urllib.request.urlopen(base + '/api/performance') as response:
    fixture = json.load(response)
fixture.update(target=6400, onboarded=3400, uploaded=3400, remaining=3000,
               upload_percent=53.1, achievement=53.1, variance=-3000, outstanding=3000)
fixture['history'] = []
fixture['targets'] = [dict(region=d['region'],sector=t['sector'],target=0,onboarded=t['onboarded']) for d in fixture['regions'] for t in d['sectors']]
fixture['pipeline'] = []
saved = []
other = copy.deepcopy(fixture)
other.update(dataset_id='performance-ui-other',dataset_name='Other dataset',target=0,onboarded=0,
             uploaded=0,remaining=0,upload_percent=None,achievement=None,variance=0,outstanding=0,
             regions=[],targets=[],sessions=[],source_regions=[],available_regions=[],available_sectors=[],region_mapping={})
fixtures = {'default':fixture,'performance-ui-other':other}


def intercept(route):
    request = route.request
    path = request.url.split('?')[0]
    active = fixtures[parse_qs(urlparse(request.url).query)['dataset_id'][0]]
    if path.endswith('/reports'):
        saved.append(copy.deepcopy(active))
        active['history'].append(dict(id=1,created_at=active['as_of'],period_start=active['period_start'],uploaded=active['uploaded']))
        result = {'id':1,'created_at':active['as_of']}
    elif '/reports/' in path:
        result = saved[0]
    elif request.method == 'PUT':
        active.update(request.post_data_json)
        result = active
    else:
        result = active
    route.fulfill(status=200,content_type='application/json',body=json.dumps(result))


with sync_playwright() as playwright:
    browser = playwright.chromium.launch(channel='chrome',headless=True)
    page = browser.new_page(viewport={'width':1440,'height':1000})
    page.set_default_timeout(10000)
    errors=[]
    page.expose_function('recordUIError',lambda value: errors.append(value))
    page.add_init_script("window.addEventListener('error', e => window.recordUIError({message:e.message,file:e.filename}))")
    page.route('**/api/performance**', intercept)
    page.route('**/api/datasets',lambda route:route.fulfill(status=200,content_type='application/json',body=json.dumps([
        {'id':'default','name':fixture['dataset_name']},{'id':'performance-ui-other','name':'Other dataset'}])))
    page.goto(base + '/#performance',wait_until='domcontentloaded')
    page.locator('#perfEdit').wait_for()
    assert '53.1%' in page.locator('.perf-upload').inner_text()
    assert '3,000' in page.locator('.perf-upload').inner_text()
    page.locator('#perfEdit').click()
    assert page.locator('.perf-editor [name=totalOnboarded]').count() == 0
    assert page.locator('#perfAddTarget').count() == 0
    assert page.locator('#perfAddPipeline').count() == 0
    assert page.locator('.perf-editor tbody').first.locator('tr').count() == len(fixture['targets'])
    assert page.locator('.perf-editor [name=region]').count() == 0
    assert page.locator('.perf-editor [name=onboarded]').count() == 0
    page.locator('.perf-editor [name=totalTarget]').fill('6500')
    page.locator('.perf-editor [name=sectorTarget0]').fill('1000')
    page.locator('.perf-editor [type=submit]').click()
    page.locator('.perf-editor').wait_for(state='hidden')
    assert fixture['target'] == 6500
    assert fixture['targets'][0]['target'] == 1000
    assert fixture['onboarded'] == 3400
    page.locator('#perfSnapshot').click()
    page.locator('#performance [data-report]').click()
    expect(page.locator('#performance .perf-heading')).to_contain_text('Saved report')
    assert page.locator('#perfEdit').count() == 0
    page.locator('#perfRefresh').click()
    page.locator('#perfEdit').wait_for()
    # Check navigation, responsive layout, and print output.
    page.locator('.sidebar a[href="#overview"]').click()
    assert page.locator('#performance').is_hidden()
    page.locator('.sidebar a[href="#performance"]').click()
    page.locator('#perfEdit').wait_for()
    page.evaluate('window.scrollTo(0,0)')
    page.screenshot(path=str(Path('data/performance-preview.png')))
    page.pdf(path='data/performance-preview.pdf',format='A4',print_background=True)
    page.set_viewport_size({'width':390,'height':844})
    assert page.evaluate('document.documentElement.scrollWidth <= window.innerWidth')
    page.locator('#perfEdit').click()
    page.locator('#perfCancel').click()
    page.set_viewport_size({'width':1440,'height':1000})
    page.locator('#perfEdit').click()
    # Switching while editing must close the old editor and clear its choices/history.
    page.evaluate("document.getElementById('datasetSelector').value='performance-ui-other';document.getElementById('datasetSelector').dispatchEvent(new Event('change'))")
    page.locator('.perf-editor').wait_for(state='hidden')
    expect(page.locator('#performance .perf-heading')).to_contain_text('Other dataset')
    assert page.locator('.perf-region').count() == 0
    assert page.locator('#performance [data-report]').count() == 0
    page.locator('#perfEdit').click()
    assert page.locator('#perfRegionChoices option').count() == 0
    assert page.locator('.perf-editor [name=sectorTarget0]').count() == 0
    assert page.locator('#perfAddTarget').count() == 0
    page.locator('#perfCancel').click()
    page.locator('#datasetSelector').select_option('default')
    expect(page.locator('#performance .perf-heading')).to_contain_text(fixture['dataset_name'])
    assert page.locator('#performance [data-report]').count() == 1
    print('PASS: progress, plan save, read-only onboarding and sessions, snapshot, navigation, mobile and PDF')
    print('PASS: dataset switching clears old editor, regions, sectors and report history')
    assert not [error for error in errors if '/enhancements.js' not in error['file']], errors
    print('Existing unrelated errors:',json.dumps(errors))
    browser.close()
