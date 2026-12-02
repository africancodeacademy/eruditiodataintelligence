"""Editable native HTML version of the Eruditio milestone report."""
from __future__ import annotations

import base64
import hashlib
import html
import json
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

from backend.milestone_report import COVER_LOGO, ROOT, TEMPLATE, metrics, milestone_narrative


def build_milestone_html(rows, dataset_name, dataset_id="default"):
    import pymupdf
    data = metrics(rows)
    narrative = milestone_narrative(data, dataset_name)
    escape = lambda value: html.escape(str(value), quote=True)
    css = (ROOT / "frontend/milestone-editor.css").read_text(encoding="utf-8")
    script = (ROOT / "frontend/milestone-editor.js").read_text(encoding="utf-8")
    with pymupdf.open(TEMPLATE) as source:
        # Extract the cover photograph only. All report text, tables, charts and page furniture are HTML/SVG.
        cover_image = source.extract_image(source[0].get_images(full=True)[0][0])
    photo = "data:image/" + cover_image["ext"] + ";base64," + base64.b64encode(cover_image["image"]).decode()
    logo = "data:image/png;base64," + base64.b64encode(COVER_LOGO.read_bytes()).decode()
    generated = datetime.fromisoformat(data['last']).strftime('%d/%m/%Y') if data['last'] else 'No reporting date recorded'
    snapshot = hashlib.sha256(json.dumps(rows, sort_keys=True, default=str).encode()).hexdigest()[:20]
    serial = 0
    pages = [[] for _ in range(11)]

    def place(page, x, y, w, h, value, size=11.04, kind="", editable=True):
        nonlocal serial
        serial += 1
        attributes = f' contenteditable="true" spellcheck="false" role="textbox" aria-multiline="true" aria-label="Report text {serial}"' if editable else ""
        pages[page-1].append(f'<div class="report-text {kind}" data-edit-id="text-{serial}" data-font-size="{size}" style="left:{x}px;top:{y}px;width:{w}px;height:{h}px;font-size:{size}px"{attributes}>{escape(value)}</div>')

    def paragraph(page, y, value, height=40, x=57.6, w=503.4):
        place(page,x,y,w,height,value)

    def heading(page, y, number, value, x=111.6):
        place(page,75.624,y,36,16,number)
        place(page,x,y,561-x,18,value,kind="section-heading")

    def insight(page, y, value, height=35):
        place(page,57.6,y,503.4,15,"Key Insight",kind="insight-heading")
        place(page,57.6,y+15,503.4,height,value)

    def chart(page, rect, title, categories, series, percent=False, grouped=False):
        x,y,w,h=rect
        payload=json.dumps(dict(title=title,categories=categories,series=series,percent=percent,grouped=grouped),ensure_ascii=False)
        nonlocal serial
        serial+=1
        pages[page-1].append(f'<figure class="report-chart" data-edit-id="chart-{serial}" data-chart="{escape(payload)}" style="left:{x}px;top:{y}px;width:{w}px;height:{h}px"><button class="chart-edit" type="button">Edit chart</button><div class="chart-svg"></div></figure>')

    def gallery(page, x,y,w,h):
        nonlocal serial
        serial+=1
        handles=''.join(f'<button class="image-handle {pos}" data-resize="{pos}" aria-label="Resize {pos}"></button>' for pos in ['nw','n','ne','e','se','s','sw','w'])
        pages[page-1].append(f'<div class="gallery-slot" data-edit-id="photo-{serial}" style="left:{x}px;top:{y}px;width:{w}px;height:{h}px"><img alt="Training session photograph" hidden><label class="gallery-upload">Choose session photograph<input type="file" accept="image/png,image/jpeg,image/webp" hidden></label><button class="gallery-remove" type="button" hidden>Remove photo</button><div class="image-handles">{handles}</div></div>')

    def table(page,x,y,w,h,headers,values,widths=None,kind=""):
        nonlocal serial
        serial+=1
        cols='<colgroup>'+''.join(f'<col style="width:{v}%">' for v in widths)+'</colgroup>' if widths else ""
        parts=[f'<table class="report-table {kind}" data-edit-id="table-{serial}" style="left:{x}px;top:{y}px;width:{w}px;height:{h}px">{cols}<thead><tr>']
        for item in headers:
            parts.append(f'<th contenteditable="true" spellcheck="false">{escape(item)}</th>')
        parts.append('</tr></thead><tbody>')
        for row in values:
            parts.append('<tr>'+''.join(f'<td contenteditable="true" spellcheck="false">{escape(value)}</td>' for value in row)+'</tr>')
        parts.append('</tbody></table>')
        pages[page-1].append(''.join(parts))

    n=data["records"]
    gain=data["post"]-data["pre"] if data["pairs"] else None
    # Cover: the PDF uses US Letter (612 x 792 points), not A4.
    pages[0].append(f'<img class="cover-photo" src="{photo}" alt=""><div class="cover-panel"></div><div class="cover-rule"></div><img class="cover-logo" src="{logo}" alt="Eruditio" data-transparent-logo="true">')
    place(1,57.6,235.85,449,103,"Absa Consumer\nFinancial Education",48,"cover-title")
    place(1,57.6,361.64,450,42,"Supplier Milestone 1 Report",27.96,"cover-subtitle")
    place(1,57.6,514.48,450,27,"Eruditio Skills Development Consultants",20.04,"cover-supplier")
    place(1,57.6,546.73,450,24,generated,18,"cover-date")
    # Contents and section positions are measured from the supplied reference.
    place(2,235.85,119.39,200,45,"Contents",33.96,"contents-heading")
    contents=[("1. Executive Summary",3),("2. Programme Overview",3),("3. Project Measurement",4),("3.1 Overall Reach",5),
      ("3.1.1 Gender Representation",5),("3.1.2 Age",6),("3.1.3 Demographic Reach",6),
      ("3.1.4 Demographics per Province",7),("3.1.5 Urban / Rural Reach",7),
      ("3.1.6 Financial Inclusion Indicators",8),("3.2 Reaction",8),("3.3 Cognitive Gain",9),
      ("3.4 Return on Expectations",9),("4. Conclusion",10),("5. Training Session Gallery",11)]
    for i,(name,target) in enumerate(contents):
        y=196+i*21
        level=name.split()[0].rstrip('.').count('.')
        indent=18*level
        place(2,75.624+indent,y,440-indent,18,name,kind="contents-entry")
        leader_left=max(100,75.624+indent)
        pages[1].append(f'<span class="contents-dots" style="left:{leader_left}px;width:{527-leader_left}px;top:{y+12}px"></span>')
        place(2,530,y,25,18,str(target),kind="contents-page")
    heading(3,66.4,"1.","Executive Summary",93.624)
    paragraph(3,97.2,narrative["executive_intro"],51)
    paragraph(3,156.9,narrative["executive_aim"],65)
    paragraph(3,232.8,narrative["executive_reach"],46)
    paragraph(3,283.4,"Key results for the reporting period:",20)
    bullet_values=narrative["key_results"]
    for i,value in enumerate(bullet_values):
        place(3,75.624,309.9+i*17.7,14,14,"➢",12)
        place(3,93.624,309.9+i*17.7,464,16,value)
    paragraph(3,447.4,narrative["executive_close"],38)
    heading(3,495.8,"2.","Programme Overview",93.624)
    paragraph(3,524.8,narrative["overview"],56)
    paragraph(3,588.1,narrative["purpose"],37)
    paragraph(3,638.7,"Absa Consumer Education Project Implementation",20)
    paragraph(3,664.1,narrative["implementation"],42)
    paragraph(3,714.7,narrative["delivery"],32)
    paragraph(4,79,narrative["additional_intro"],16)
    place(4,75.624,100,480,29,narrative["additional_details"])
    paragraph(4,140.3,narrative["province_intro"],30)
    sectors=sorted({s for counts in data["provincial_sector"].values() for s in counts})
    table_rows=[[province]+[str(data["provincial_sector"][province].get(sector,0)) for sector in sectors]+[f"{count:,}"] for province,count in sorted(data["provinces"].items())]
    table_rows.append(["Total"]+[str(sum(counts.get(sector,0) for counts in data["provincial_sector"].values())) for sector in sectors]+[f"{n:,}"])
    table(4,57.6,183.4,503.4,151.8,["Province"]+sectors+["Total recorded"],table_rows,kind="province-table")
    heading(4,359.1,"3.","Project Measurement",93.624)
    paragraph(4,388.1,narrative["measurement_intro"],30)
    paragraph(4,426.1,narrative["framework_intro"],22)
    table(4,57.6,452,503.4,101,["Measure","Description"],narrative["framework"],[25,75],"framework-table")
    heading(5,66.4,"3.1","Overall reach",93.624)
    paragraph(5,91.8,narrative["reach_intro"],24,x=64.7,w=496.3)
    chart(5,(76,125,460,197),"CE Actual vs Target",["ACTUAL","TARGET"],[{"name":"Recorded rows","values":[n,None]}])
    paragraph(5,327.6,narrative["target_note"],17)
    insight(5,349.1,narrative["reach_insight"],39)
    paragraph(5,408.6,narrative["reach_dimensions"],30)
    heading(5,446.6,"3.1.1.","Gender Representation")
    paragraph(5,468.3,narrative["gender_intro"],17)
    gender_categories=["MALES","FEMALES","TOTAL"]
    gender_values=[data["gender"].get("Male",0),data["gender"].get("Female",0),n]
    if data["gender"].get("Not recorded"):
        gender_categories.insert(2,"NOT RECORDED");gender_values.insert(2,data["gender"]["Not recorded"])
    chart(5,(74,489,464,198),"Gender",gender_categories,[{"name":"Records","values":gender_values}])
    paragraph(5,693.1,narrative["gender_result"],16)
    insight(5,709,narrative["gender_insight"],29)
    heading(6,66.2,"3.1.2.","Age")
    paragraph(6,87.6,narrative["age_intro"],17)
    age_categories=["<35 years","35+ years","Total"];age_values=[data["age"].get("Under 35",0),data["age"].get("35 and older",0),n]
    if data["age"].get("Not recorded"):
        age_categories.insert(2,"Not recorded");age_values.insert(2,data["age"]["Not recorded"])
    chart(6,(71,112,470,198),"Age",age_categories,[{"name":"Records","values":age_values}])
    paragraph(6,322.1,narrative["age_result"],17)
    insight(6,341.2,narrative["age_insight"],38)
    heading(6,396.9,"3.1.3.","Demographic Reach")
    paragraph(6,419.5,narrative["demographic_intro"],17)
    ethnic_order=[name for name in ["Black","Coloured","White","Indian"] if data["ethnic"].get(name)]
    ethnic_order += sorted(name for name in data["ethnic"] if name not in ethnic_order)
    chart(6,(75,435,470,199),"Demographic Group",ethnic_order,[{"name":"Records","values":[data["ethnic"][name] for name in ethnic_order]}])
    paragraph(6,641.7,narrative["demographic_result"],17)
    insight(6,659.5,narrative["demographic_insight"],48)
    heading(7,66.2,"3.1.4.","Demographics per Province")
    paragraph(7,88.1,narrative["province_demographics"],31)
    provs=sorted(data["provincial_ethnic"])
    chart(7,(78,125,466,188),"Ethnic Group per Province",provs,[{"name":group,"values":[data["provincial_ethnic"][province].get(group,0) for province in provs]} for group in ethnic_order],grouped=True)
    heading(7,333.2,"3.1.5.","Rural / Urban Reach")
    paragraph(7,354.9,narrative["rural_intro"],38)
    paragraph(7,401.8,"Highlights include:",17)
    area_highlights=[f"{province}: {counts.get('Rural',0):,} rural; {counts.get('Urban',0):,} urban; {counts.get('Not recorded',0):,} not recorded." for province,counts in sorted(data["provincial_area"].items())]
    for i,value in enumerate(area_highlights[:4]): place(7,75.624,424.9+i*17.7,485,17,"➢ "+value)
    if len(area_highlights)>4:
        place(7,75.624,495.7,480,13,"Additional provinces are included in the chart.",9)
    area_provs=sorted(data["provincial_area"])
    chart(7,(57,510,476,194),"Rural/Urban per Province",area_provs,[{"name":group,"values":[data["provincial_area"][province].get(group,0) for province in area_provs]} for group in ["Rural","Urban","Not recorded"] if data["area"].get(group)],grouped=True)
    insight(7,707.5,narrative["rural_insight"],26)
    heading(8,66.2,"3.1.6.","Financial Inclusion Indicators")
    paragraph(8,88.1,narrative["bank_intro"],29)
    bank_categories=["YES","NO","TOTAL"];bank_values=[data["bank"].get("Yes",0),data["bank"].get("No",0),n]
    if data["bank"].get("Not recorded"):
        bank_categories.insert(2,"NOT RECORDED");bank_values.insert(2,data["bank"]["Not recorded"])
    chart(8,(67,122,478,184),"Bank Accounts",bank_categories,[{"name":"Records","values":bank_values}])
    paragraph(8,311.5,narrative["bank_result"],17)
    insight(8,333,narrative["bank_insight"],46)
    heading(8,399.4,"3.2.","Reaction")
    paragraph(8,421,narrative["reaction"],39)
    paragraph(8,468,narrative["feedback_intro"],19)
    for i,value in enumerate(narrative["feedback_topics"]):
        place(8,75.624,494.5+i*17.7,480,17,"➢ "+value)
    paragraph(8,581.5,narrative["comments"],129)
    heading(9,66.2,"3.3.","Cognitive Gain")
    paragraph(9,88,narrative["cognitive_intro"],31)
    chart(9,(60,125,492,200),"Cognitive Gain",["Pre Assessment","Post Assessment","Cognitive Gain"],[{"name":"Percentage","values":[data["pre"],data["post"],gain]}],percent=True)
    insight(9,333.5,narrative["cognitive_insight"],61)
    heading(9,414.5,"3.4.","Return on Expectations")
    paragraph(9,436.1,narrative["expectations_intro"],18)
    paragraph(9,457.9,"Recorded evidence includes:",20)
    evidence=narrative["expectations_evidence"]
    for i,value in enumerate(evidence):place(9,75.624,484.3+i*17.7,485,17,"✓ "+value)
    paragraph(9,619.7,narrative["expectations_close"],50)
    heading(10,66.2,"4.","Conclusion",93.624)
    paragraph(10,88,narrative["conclusion_intro"],19)
    paragraph(10,109.6,narrative["conclusion_reach"],30)
    paragraph(10,147.5,narrative["conclusion_results"],31)
    paragraph(10,185.4,narrative["conclusion_commitment"],43)
    paragraph(10,236.1,narrative["conclusion_close"],42)
    heading(10,299.3,"5.","Training Session Gallery",96.5)
    paragraph(10,324.6,narrative["gallery"],43)
    gallery(10,57.6,405,237,252);gallery(10,317.5,405,237,252)
    for rect in [(57.6,90,237,180),(317.5,90,237,180),(57.6,300,237,180),(317.5,300,237,180),(57.6,510,237,180),(317.5,510,237,180)]:
        gallery(11,*rect)

    shells=[]
    for index,body in enumerate(pages):
        furniture="" if index==0 else f'<div class="page-number">{index+1}</div><footer class="page-footer">www.eruditio.co.za</footer>'
        shells.append(f'<div class="page-shell"><section class="milestone-page {"milestone-cover" if index==0 else ""}" aria-label="Report page {index+1}">{furniture}{"".join(body)}</section></div>')
    return f"""<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Eruditio Milestone Report — {escape(dataset_name)}</title><style>{css}</style></head>
<body data-dataset-id="{escape(dataset_id)}" data-snapshot="{snapshot}">
<header class="editor-toolbar"><div class="editor-title"><strong>Eruditio Milestone Report</strong><small>{escape(dataset_name)} · 11 editable pages</small></div><div class="editor-actions"><label>Zoom <select id="reportZoom" aria-label="Report zoom"><option value="fit">Fit width</option><option value=".75">75%</option><option value="1" selected>100%</option><option value="1.25">125%</option></select></label><button type="button" id="saveReportDraft">Save draft</button><button type="button" id="restoreReportDraft">Restore draft</button><button type="button" id="addPhotoPlaceholder">Add photo placeholder</button><button type="button" id="deletePhotoPlaceholder">Delete selected placeholder</button><button type="button" id="undoEditor" class="undo-editor" aria-label="Undo" title="Undo" hidden>↶</button><button type="button" id="downloadReportHtml">Download HTML</button><button type="button" id="printReportHtml">Print / Save PDF</button></div></header>
<div class="editor-notice"><span>Click text or table cells to edit. Use Edit chart to change chart values. Edits are saved on this device.</span><span id="editorStatus" role="status" aria-live="polite"></span></div>
<main class="report-pages">{"".join(shells)}</main>
<dialog id="chartEditor"><form id="chartEditorForm"><h2>Edit chart</h2><label>Chart title<input name="chartTitle" required></label><div id="chartEditorFields"></div><p id="chartError" role="alert"></p><div class="chart-editor-actions"><button type="button" id="cancelChartEdit">Cancel</button><button type="submit">Apply changes</button></div></form></dialog>
<script>{script}</script></body></html>"""
