"""Exercise record deletion using browser-intercepted records only."""
import json
import copy
from urllib.parse import parse_qs, urlparse

from playwright.sync_api import expect, sync_playwright

records = [dict(id=i,learner_name=f'QA Learner {i}',session_number='S1',province='Free State') for i in range(1,52)]
deletions=[]
bin_records={}
original={r['id']:copy.deepcopy(r) for r in records}
fail=False


def intercept(route):
    request=route.request
    parsed=urlparse(request.url)
    query=parse_qs(parsed.query)
    assert query['dataset_id']==['default']
    if request.method=='DELETE':
        if fail:
            route.fulfill(status=500,content_type='application/json',body='{"detail":"Test failure"}')
            return
        record_id=int(parsed.path.rsplit('/',1)[1])
        deletions.append(record_id)
        bin_records[record_id]=dict(id=record_id,record_id=record_id,deleted_at='2026-11-17T10:00:00+00:00',expires_at='2026-12-17T10:00:00+00:00',**{k:v for k,v in original[record_id].items() if k!='id'})
        records[:]=[r for r in records if r['id']!=record_id]
        result={'status':'deleted','id':record_id}
    else:
        start=int(query.get('offset',['0'])[0]);limit=int(query.get('limit',['100'])[0])
        result=records[start:start+limit]
    route.fulfill(status=200,content_type='application/json',body=json.dumps(result))


def intercept_bin(route):
    parsed=urlparse(route.request.url)
    assert parse_qs(parsed.query)['dataset_id']==['default']
    if route.request.method=='POST':
        recycle_id=int(parsed.path.split('/')[-2])
        records.append(copy.deepcopy(original[recycle_id]))
        records.sort(key=lambda r:r['id'])
        del bin_records[recycle_id]
        result={'status':'restored','id':recycle_id}
    else:
        result=list(bin_records.values())
    route.fulfill(status=200,content_type='application/json',body=json.dumps(result))


with sync_playwright() as p:
    browser=p.chromium.launch(channel='chrome',headless=True)
    page=browser.new_page(viewport={'width':1440,'height':1000})
    page.route('**/api/**',lambda route: route.continue_() if route.request.method=='GET' else route.abort())
    page.route('**/api/records**',intercept)
    page.route('**/api/recycle-bin**',intercept_bin)
    page.goto('http://127.0.0.1:8000',wait_until='domcontentloaded')
    page.locator('#viewAllBtn').click()
    page.locator('[data-delete-record]').first.wait_for()
    page.locator('[data-delete-record]').first.click()
    page.locator('#cancelAction').click()
    assert not deletions
    expect(page.locator('#utilityTitle')).to_have_text('All learner records')
    page.locator('#lastPage').click()
    page.locator('[data-delete-record="51"]').click()
    page.locator('#confirmAction').click()
    expect(page.locator('#recordDeleteStatus')).to_have_text('Record moved to Recycle bin. Restore it within 30 days.')
    assert deletions==[51]
    expect(page.locator('#pageSummary')).to_contain_text('Page 1 of 1')
    expect(page.locator('#recordCount')).to_contain_text('50 total records')
    page.locator('#recordSearch').fill('QA Learner 2')
    page.locator('[data-browser-id="2"] .text-link').click()
    page.locator('#deleteViewedRecord').click()
    page.locator('#confirmAction').click()
    expect(page.locator('#recordDeleteStatus')).to_have_text('Record moved to Recycle bin. Restore it within 30 days.')
    expect(page.locator('#recordSearch')).to_have_value('QA Learner 2')
    assert deletions==[51,2]
    fail=True
    page.locator('[data-delete-record]').first.click()
    page.locator('#confirmAction').click()
    expect(page.locator('#recordDeleteStatus')).to_contain_text('Could not delete this record: Test failure')
    assert deletions==[51,2]
    fail=False
    page.locator('#openRecycleBin').click()
    expect(page.locator('[data-restore-record]')).to_have_count(2)
    page.locator('[data-restore-record="2"]').click()
    expect(page.locator('#recycleBinStatus')).to_have_text('Record restored.')
    expect(page.locator('[data-restore-record]')).to_have_count(1)
    page.locator('#binBackToRecords').click()
    expect(page.locator('[data-browser-id="2"]')).to_be_visible()
    expect(page.locator('#recordCount')).to_contain_text('50 total records')
    page.locator('#recycleBinNav').click()
    expect(page.locator('[data-restore-record]')).to_have_count(1)
    print('PASS: deleted records move to Recycle bin, restore returns them to records, and sidebar access works.')
    print('PASS: cancellation, scoped deletion, last-page adjustment, detail deletion, preserved search and failure handling.')
    browser.close()
