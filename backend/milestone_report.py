"""Dataset-backed reproduction of the supplied Eruditio milestone report."""
from __future__ import annotations

from collections import Counter, defaultdict
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo
import math

ROOT = Path(__file__).resolve().parents[1]
TEMPLATE = ROOT / "frontend" / "Eruditio Milestone 1 Report 11062026.pdf"
COVER_LOGO = ROOT / "frontend" / "Eruditio Empowerment Logo.png"
GREEN = (0.14, 0.55, 0.43)
ORANGE = (0.933, 0.478, 0.106)
WHITE = (1, 1, 1)


def number(value):
    try:
        result = float(str(value).strip().replace("%", "").replace(",", ""))
        return result if math.isfinite(result) else None
    except (TypeError, ValueError):
        return None


def metrics(rows):
    def canonical(value):
        return str(value or "").strip().casefold()
    gender_alias = {"m": "Male", "male": "Male", "f": "Female", "female": "Female"}
    ethnic_alias = {"b": "Black", "black": "Black", "african": "Black", "black african": "Black",
                    "c": "Coloured", "coloured": "Coloured", "i": "Indian", "indian": "Indian",
                    "w": "White", "white": "White"}
    def gender(row):
        return gender_alias.get(canonical(row.get("gender")), "Not recorded")
    def ethnic(row):
        value = canonical(row.get("ethnic_group"))
        return ethnic_alias.get(value, value.title() if value else "Not recorded")
    def area(row):
        value = canonical(row.get("urban_rural"))
        return value.title() if value in {"urban", "rural"} else "Not recorded"
    def bank(row):
        return {"y": "Yes", "yes": "Yes", "n": "No", "no": "No"}.get(canonical(row.get("bank_account")), "Not recorded")
    def province(row):
        return str(row.get("province") or "").strip() or "Not recorded"
    ages = [number(row.get("age")) for row in rows]
    age_counts = Counter("Under 35" if age < 35 else "35 and older" for age in ages if age is not None and age >= 0)
    age_counts["Not recorded"] = sum(age is None or age < 0 for age in ages)
    def percent(row, key):
        raw = row.get(key)
        value = number(raw)
        if value is None or value < 0:
            return None
        # Excel imports store fractional percentages; literal percent strings are already percentages.
        if value <= 1 and "%" not in str(raw):
            value *= 100
        return value if value <= 100 else None
    pairs = [(percent(row, "pre_assessment_percent"), percent(row, "post_assessment_percent")) for row in rows]
    pairs = [(pre, post) for pre, post in pairs if pre is not None and post is not None]
    impressions = [percent(row, "overall_impression_percent") for row in rows]
    impressions = [value for value in impressions if value is not None]
    dates = []
    for row in rows:
        if row.get("session_date"):
            try:
                dates.append(datetime.fromisoformat(str(row["session_date"]).strip().replace("Z", "+00:00")).date().isoformat())
            except ValueError:
                pass
    dates.sort()
    provincial_ethnic = defaultdict(Counter)
    provincial_area = defaultdict(Counter)
    provincial_sector = defaultdict(Counter)
    for row in rows:
        provincial_ethnic[province(row)][ethnic(row)] += 1
        provincial_area[province(row)][area(row)] += 1
        provincial_sector[province(row)][str(row.get("sector") or "Not recorded").strip()] += 1
    return dict(
        records=len(rows), unique_ids=len({canonical(row.get("id_number")) for row in rows if canonical(row.get("id_number"))}),
        missing_ids=sum(not canonical(row.get("id_number")) for row in rows),
        sessions=len({canonical(row.get("session_number")) for row in rows if canonical(row.get("session_number"))}),
        provinces=Counter(province(row) for row in rows), gender=Counter(gender(row) for row in rows),
        ethnic=Counter(ethnic(row) for row in rows), age=age_counts, bank=Counter(bank(row) for row in rows),
        area=Counter(area(row) for row in rows), provincial_ethnic=provincial_ethnic,
        provincial_area=provincial_area, provincial_sector=provincial_sector,
        pairs=len(pairs), pre=sum(pre for pre, _ in pairs)/len(pairs) if pairs else None,
        post=sum(post for _, post in pairs)/len(pairs) if pairs else None,
        satisfaction=sum(impressions)/len(impressions) if impressions else None,
        satisfaction_n=len(impressions), first=dates[0] if dates else None, last=dates[-1] if dates else None,
    )


def milestone_narrative(data, dataset_name):
    n = data["records"]
    share = lambda count: f"{count / n * 100:.1f}%" if n else "Not available"
    provinces = sorted(name for name in data["provinces"] if name != "Not recorded")
    locations = ", ".join(provinces) or "No province recorded"
    period = f'{data["first"]} to {data["last"]}' if data["first"] else "No session dates recorded"
    gain = data["post"] - data["pre"] if data["pairs"] else None
    gain_text = f"{gain:+.2f} percentage points" if gain is not None else "Not available"
    rating = f'{data["satisfaction"]:.2f}%' if data["satisfaction"] is not None else "Not available"
    female, male = data["gender"].get("Female", 0), data["gender"].get("Male", 0)
    youth = data["age"].get("Under 35", 0)
    rural, urban = data["area"].get("Rural", 0), data["area"].get("Urban", 0)
    banked, unbanked = data["bank"].get("Yes", 0), data["bank"].get("No", 0)
    if female > male:
        gender_insight = "Female participation exceeded male participation in the recorded profile."
    elif male > female:
        gender_insight = "Male participation exceeded female participation in the recorded profile."
    elif female:
        gender_insight = "Male and female participation were equally represented in the recorded profile."
    else:
        gender_insight = "Male and female participation cannot be compared without recorded classifications."
    if gain is None:
        cognitive_insight = "Knowledge change cannot be calculated without valid paired pre- and post-assessment percentages."
    else:
        direction = "increased" if gain > 0 else "decreased" if gain < 0 else "remained unchanged"
        cognitive_insight = (
            f"Average assessment scores {direction}: {data['pre']:.2f}% before training and "
            f"{data['post']:.2f}% afterwards, a change of {gain_text} across {data['pairs']:,} paired records."
        )
    return {
        "executive_intro": "Eruditio Skills Development Consultants (Pty) Ltd, as service provider to Absa, "
            "submits this Milestone 1 Report for the Absa Consumer Education Programme. "
            "Prepared for Absa as the commissioning client, it documents financial education delivery and recorded results.",
        "executive_aim": "The programme aims to improve financial literacy, increase awareness of responsible financial "
            "practices and empower South Africans to make informed financial decisions. Structured financial education "
            "supports the broader objectives of financial inclusion and economic empowerment.",
        "executive_reach": f"During Milestone 1, {dataset_name} records {n:,} learner entries across "
            f"{data['sessions']:,} session identifiers. The reporting period is {period}. "
            "These figures describe recorded reach, not independently verified attendance.",
        "key_results": [
            f"{n:,} learner records across {data['sessions']:,} session identifiers",
            "Achievement against milestone target: target not supplied",
            f"{share(youth)} youth participation (under 35 years)",
            f"{share(female)} female participation",
            f"Change in paired assessment scores: {gain_text}",
            f"Average overall impression rating: {rating}",
            f"{share(rural)} rural participation",
        ],
        "executive_close": "These results provide a basis for reviewing the programme's contribution to financial "
            "capability and Absa's financial inclusion objectives. Target achievement and wider impact require supporting evidence.",
        "overview": "Absa commissions the Consumer Education Programme, with Eruditio Skills Development Consultants "
            "(Pty) Ltd as service provider. The project focuses on financial literacy and practical money management skills. "
            "Contract dates and beneficiary targets were not supplied.",
        "purpose": "The purpose of this report is to document periodic training information and present delivery "
            "statistics and assessment results. Audit confirmation remains subject to approved supporting documentation.",
        "implementation": f"Recorded programme coverage includes {locations}. For {period}, the dataset contains "
            f"{n:,} learner records across {data['sessions']:,} session identifiers.",
        "delivery": "Training format and delivery arrangements should be confirmed from session records; "
            "face-to-face workshops are not assumed from the dataset.",
        "additional_intro": "Additional programme objectives are considered where supporting information is available:",
        "additional_details": f"Income and target-market eligibility require supporting evidence.\n"
            f"Rural participation represents {share(rural)} of recorded learner entries.",
        "province_intro": "The table below illustrates recorded learner reach per province and sector for Milestone 1. "
            "Audit compliance has not been independently confirmed.",
        "measurement_intro": f"The following pages detail quantitative results for {locations}, highlighting "
            "recorded reach, participant response and assessment outcomes. Targets are assessed only where supplied.",
        "framework_intro": "The measurement of programme implementation is detailed under the following headings:",
        "framework": [
            ["Reach", "Recorded learner reach per area and demographic category."],
            ["Reaction", "Participant response to training, using recorded feedback."],
            ["Cognitive Gain", "Change in knowledge scores from paired pre- and post-assessments."],
            ["Return on Expectations", "Evidence relevant to Absa's programme objectives and expectations."],
        ],
        "reach_intro": f"During Milestone 1, the dataset records {data['sessions']:,} session identifiers across "
            f"{len(provinces)} provinces, with a total of {n:,} learner records.",
        "target_note": "The milestone target was not supplied; achievement against target cannot be confirmed.",
        "reach_insight": f"Recorded reach comprises {n:,} learner entries and {data['unique_ids']:,} distinct ID numbers. "
            "These measures support review of programme coverage; they do not establish training demand or verified attendance.",
        "reach_dimensions": "The sections below highlight reach in terms of gender, age, ethnic group, geographic area and active banking.",
        "gender_intro": "The graph below illustrates gender representation among recorded participants.",
        "gender_result": f"From the graph above, {share(male)} of learner records are male and {share(female)} female.",
        "gender_insight": gender_insight + " Percentages use all learner records, including unclassified entries.",
        "age_intro": "Youth development remains a strategic focus of the programme.",
        "age_result": f"The graph above illustrates that {share(youth)} of learner records are youth below 35 years.",
        "age_insight": f"Youth account for {share(youth)} of recorded reach, highlighting participation at an important "
            f"stage of financial development. Missing or invalid ages: {data['age'].get('Not recorded', 0):,}.",
        "demographic_intro": "The graph below illustrates the programme's recorded reach across demographic groups.",
        "demographic_result": f"{share(data['ethnic'].get('Black', 0))} of learner records are Black and "
            f"{share(data['ethnic'].get('Coloured', 0))} Coloured.",
        "demographic_insight": "The demographic profile supports review of reach across communities. "
            "Ethnic-group classifications are taken from the dataset, not inferred from identity numbers.",
        "province_demographics": "The Absa Consumer Education Programme aims to address financial literacy needs "
            "in South Africa. The graph below highlights recorded reach by ethnic group per province.",
        "rural_intro": "Extending financial education beyond metropolitan areas is an important programme objective. "
            "The graph below illustrates recorded rural and urban participation per province.",
        "rural_insight": f"Rural participation accounts for {share(rural)} of records and urban participation "
            f"{share(urban)}. Missing classifications: {data['area'].get('Not recorded', 0):,}.",
        "bank_intro": "The data below illustrates the proportion of recorded participants indicating access to formal banking services.",
        "bank_result": f"{share(banked)} of learner records indicate that participants have bank accounts.",
        "bank_insight": f"The dataset includes {banked:,} records indicating a bank account and {unbanked:,} indicating "
            f"no bank account. Missing responses: {data['bank'].get('Not recorded', 0):,}.",
        "reaction": f"Participant feedback is an important measure of programme response. The average recorded overall "
            f"impression rating is {rating}, based on {data['satisfaction_n']:,} valid responses. "
            "This is not a facilitator-specific rating unless confirmed by the source question.",
        "feedback_intro": "Supporting feedback should be reviewed in relation to:",
        "feedback_topics": ["Understanding of personal finance", "Budgeting awareness and responsible spending",
            "Practical tools for financial planning", "Content relevance and training delivery"],
        "comments": "Participant comments:\n\nVerified comments were not supplied with the selected dataset. "
            "Approved participant feedback may be added before publication; testimonials from the sample report are not reused.",
        "cognitive_intro": "A key measure of programme success is the change in participant knowledge and understanding. "
            "The graph compares valid paired pre- and post-assessment scores.",
        "cognitive_insight": cognitive_insight + " Score changes are descriptive, not proof of causal impact.",
        "expectations_intro": "The recorded results provide a basis for reviewing delivery against the expectations "
            "established for Milestone 1.",
        "expectations_evidence": [
            f"Recorded reach: {n:,} learner entries",
            f"Coverage across {len(provinces)} recorded provinces",
            f"Youth participation: {share(youth)}",
            f"Female participation: {share(female)}",
            f"Average overall impression: {rating}",
            f"Paired assessment score change: {gain_text}",
            f"Rural participation: {share(rural)}",
        ],
        "expectations_close": "These measures inform Absa's review of programme delivery. Target achievement, "
            "sustained behavioural change and long-term financial impact require evidence beyond these records.",
        "conclusion_intro": "Milestone 1 brings together the programme's recorded delivery and key performance measures.",
        "conclusion_reach": f"For {period}, {dataset_name} contains {n:,} learner records across "
            f"{data['sessions']:,} session identifiers.",
        "conclusion_results": f"Paired assessment scores show a change of {gain_text}, while the average recorded "
            f"overall impression is {rating}. Target achievement requires an approved milestone target.",
        "conclusion_commitment": "As implementation progresses, Eruditio remains committed to supporting Absa's vision "
            "of empowering consumers through financial education, improving financial resilience and promoting financial inclusion.",
        "conclusion_close": "The programme seeks to build financially informed communities capable of making sustainable "
            "financial decisions. The recorded results and supporting evidence should be reviewed together before final sign-off.",
        "gallery": "This section is reserved for selected photographs from financial literacy training sessions during "
            "the reporting period, illustrating participant involvement and the learning environment. Add approved session photographs before publication.",
    }


def build_milestone_report(rows, dataset_name):
    import pymupdf as fitz
    if not TEMPLATE.is_file():
        raise FileNotFoundError("The Eruditio milestone reference PDF is missing.")
    reference = fitz.open(TEMPLATE)
    output = fitz.open()
    data = metrics(rows)
    narrative = milestone_narrative(data, dataset_name)
    generated = datetime.fromisoformat(data['last']).strftime('%d/%m/%Y') if data['last'] else 'No reporting date recorded'
    fonts = Path("C:/Windows/Fonts")
    regular = fonts / "calibri.ttf"
    bold = fonts / "calibrib.ttf"
    pages = []

    def page(index):
        result = output.new_page(width=612, height=792)
        # Reuse only the reference's page furniture, not its historical facts or charts.
        if index > 0:
            result.show_pdf_page(fitz.Rect(0, 0, 612, 55), reference, index, clip=fitz.Rect(0, 0, 612, 55))
            result.show_pdf_page(fitz.Rect(0, 755, 612, 792), reference, index, clip=fitz.Rect(0, 755, 612, 792))
        result.insert_font(fontname="report", fontfile=str(regular)) if regular.is_file() else result.insert_font(fontname="report", fontbuffer=fitz.Font("helv").buffer)
        result.insert_font(fontname="reportbold", fontfile=str(bold)) if bold.is_file() else result.insert_font(fontname="reportbold", fontbuffer=fitz.Font("hebo").buffer)
        pages.append(result)
        return result

    def text(p, rect, content, size=11.04, weight=False, color=(0, 0, 0), align=0):
        box = fitz.Rect(rect)
        for font_size in (size, size * .96, size * .92, size * .88, size * .8):
            shape = p.new_shape()
            available = shape.insert_textbox(box, str(content), fontsize=font_size,
                fontname="reportbold" if weight else "report", color=color, align=align, lineheight=1.14)
            if available >= 0:
                shape.commit()
                return
        raise ValueError("Report text exceeds its template region.")

    def paragraph(p, y, content, height=70):
        text(p, (57.6, y, 561, y+height), content)

    def heading(p, y, content):
        text(p, (75.6, y, 561, y+26), content, weight=True)

    def insight(p, y, content, height=55):
        text(p, (57.6, y, 561, y+16), "Key Insight", weight=True, color=GREEN)
        text(p, (57.6, y+17, 561, y+17+height), content)

    def chart(p, rect, title, values, percent=False):
        box = fitz.Rect(rect)
        # Dark Excel-style chart panel and brand-colour columns follow the original layout.
        p.draw_rect(box,color=(.24,.25,.26),fill=(.24,.25,.26),width=0)
        text(p, (box.x0+10, box.y0+8, box.x1-10, box.y0+28), title, size=16, color=(.9,.9,.9), align=1)
        entries = list(values.items())
        if not entries:
            text(p, (box.x0+15, box.y0+65, box.x1-15, box.y1-10), "Not available in the selected dataset.", color=WHITE, align=1)
            return
        if len(entries) > 8:
            entries = entries[:7] + [("Other", sum(v for _,v in entries[7:]))]
        left, right, top, bottom = box.x0+42, box.x1-10, box.y0+36, box.y1-34
        maximum = max(1, max(value for _, value in entries))
        step = max(1, math.ceil(maximum/5))
        maximum = step*5
        for tick in range(6):
            y = bottom-(bottom-top)*tick/5
            p.draw_line((left,y),(right,y),color=(.5,.5,.5),width=.3)
            text(p,(box.x0+2,y-5,left-6,y+8),str(round(maximum*tick/5)) + ("%" if percent else ""),size=8,color=(.85,.85,.85),align=2)
        width = (right-left)/len(entries)
        for i,(label,value) in enumerate(entries):
            height = (bottom-top)*value/maximum
            x = left+width*i+width*.21
            color = ORANGE if len(entries)>1 and i == len(entries)-1 else GREEN
            if height > 0:
                p.draw_rect((x,bottom-height,x+width*.58,bottom),color=tuple(c*.75 for c in color),fill=color,width=.8)
                p.draw_line((x+1,bottom-height+1),(x+width*.58-1,bottom-height+1),color=tuple(min(1,c+.25) for c in color),width=1)
            text(p,(x-12,bottom-height-16,x+width*.58+12,bottom-height-2),
                 f"{value:,.1f}%" if percent else f"{value:,}",size=8,color=WHITE,align=1)
            text(p,(left+width*i,bottom+7,left+width*(i+1),box.y1-1),label,size=8,color=WHITE,align=1)

    def grouped_chart(p, rect, title, groups, categories):
        box = fitz.Rect(rect)
        p.draw_rect(box,color=None,fill=(.24,.25,.26),width=0)
        text(p,(box.x0+8,box.y0+8,box.x1-8,box.y0+30),title,size=16,color=WHITE,align=1)
        categories = list(categories)
        groups = list(sorted(groups.items()))
        if not groups:
            text(p,(box.x0+12,box.y0+70,box.x1-12,box.y1-20),'Not available in the selected dataset.',color=WHITE,align=1)
            return
        left,right,top,bottom = box.x0+35,box.x1-8,box.y0+37,box.y1-49
        maximum = max(1,max(max(counts.values(),default=0) for _,counts in groups))
        step = max(1,math.ceil(maximum/5)); maximum=step*5
        colors=[GREEN,ORANGE,(.68,.68,.68),(.85,.67,.2),(.4,.6,.7),(.65,.4,.65)]
        for tick in range(6):
            y=bottom-(bottom-top)*tick/5
            p.draw_line((left,y),(right,y),color=(.45,.45,.45),width=.3)
            text(p,(box.x0+1,y-5,left-5,y+8),str(round(maximum*tick/5)),size=7,color=WHITE,align=2)
        slot=(right-left)/len(groups)
        bar_width=slot*.7/max(1,len(categories))
        for i,(name,counts) in enumerate(groups):
            for j,category in enumerate(categories):
                value=counts.get(category,0); height=(bottom-top)*value/maximum
                x=left+i*slot+slot*.15+j*bar_width
                if height>0:
                    p.draw_rect((x,bottom-height,x+bar_width-1,bottom),color=None,fill=colors[j%len(colors)],width=0)
                    text(p,(x-5,bottom-height-13,x+bar_width+5,bottom-height-1),str(value),size=7,color=WHITE,align=1)
            text(p,(left+i*slot,bottom+5,left+(i+1)*slot,bottom+29),name,size=7,color=WHITE,align=1)
        legend_width=(right-left)/max(1,len(categories))
        for j,category in enumerate(categories):
            x=left+j*legend_width
            p.draw_rect((x,box.y1-13,x+6,box.y1-7),color=None,fill=colors[j%len(colors)],width=0)
            text(p,(x+9,box.y1-16,x+legend_width,box.y1-1),category,size=7,color=WHITE)

    def table(p, y, headers, records, width=503):
        x = 57.6
        row_height = min(24, 220/max(1,len(records)+1))
        column_width = width/len(headers)
        for row_index,row in enumerate([headers]+records):
            for col,value in enumerate(row):
                box = fitz.Rect(x+col*column_width,y+row_index*row_height,x+(col+1)*column_width,y+(row_index+1)*row_height)
                p.draw_rect(box,color=(.6,.6,.6),fill=(.94,.96,.94) if row_index==0 else WHITE,width=.5)
                text(p,(box.x0+3,box.y0+4,box.x1-3,box.y1-2),value,size=9,weight=row_index==0,align=0 if col==0 else 1)

    n = data["records"]
    # Cover: original photographic artwork and exact orange panel coordinates.
    p = page(0)
    image = reference.extract_image(9)
    p.insert_image(p.rect, stream=image["image"], keep_proportion=False)
    p.draw_rect((-6,142.8,525.35,614.4),color=None,fill=ORANGE)
    text(p,(57.6,235.85,510,343),'Absa Consumer\nFinancial Education',size=48,weight=True,color=WHITE)
    p.draw_line((57.6,355.32),(119.45,355.32),color=WHITE,width=5)
    text(p,(57.6,361.64,510,405),"Supplier Milestone 1 Report",size=27.96,weight=True,color=WHITE)
    text(p,(57.6,514.48,510,542),"Eruditio Skills Development Consultants",size=20.04,weight=True,color=WHITE)
    text(p,(57.6,546.73,300,574),generated,size=18,weight=True,color=WHITE)
    p.insert_image((43.2,669,195,739.8),filename=str(COVER_LOGO),keep_proportion=True)
    p = page(1)
    heading(p,119.39,"Contents")
    sections = [("1. Executive Summary",3),("2. Programme Overview",3),("3. Project Measurement",4),
        ("3.1 Overall Reach",5),("3.1.1 Gender Representation",5),("3.1.2 Age",6),
        ("3.1.3 Demographic Reach",6),("3.1.4 Demographics per Province",7),("3.1.5 Urban / Rural Reach",7),
        ("3.1.6 Financial Inclusion Indicators",8),("3.2 Reaction",8),("3.3 Cognitive Gain",9),
        ("3.4 Return on Expectations",9),("4. Conclusion",10),("5. Training Session Gallery",11)]
    for i,(name,num) in enumerate(sections):
        text(p,(75.6,196+i*24,520,216+i*24),name)
        text(p,(525,196+i*24,561,216+i*24),str(num),align=2)
    p = page(2)
    heading(p,65.88,"1. Executive Summary")
    paragraph(p,94,narrative["executive_intro"],75)
    paragraph(p,176,narrative["executive_aim"],65)
    paragraph(p,252,narrative["executive_reach"],45)
    paragraph(p,305,"Key recorded measures:",20)
    achievements = narrative["key_results"]
    for i,item in enumerate(achievements):
        paragraph(p,335+i*23,"- "+item,22)
    paragraph(p,500,narrative["executive_close"],36)
    heading(p,540,"2. Programme Overview")
    paragraph(p,570,narrative["overview"],60)
    paragraph(p,642,narrative["purpose"],65)
    p = page(3)
    paragraph(p,78,narrative["province_intro"],42)
    sectors=sorted({sector for counts in data['provincial_sector'].values() for sector in counts})
    table(p,150,['Province']+sectors+['Total recorded'],[[province]+[str(data['provincial_sector'][province].get(sector,0)) for sector in sectors]+[str(count)] for province,count in sorted(data['provinces'].items())]+[['Total']+[str(sum(counts.get(sector,0) for counts in data['provincial_sector'].values())) for sector in sectors]+[f'{n:,}']])
    heading(p,390,"3. Project Measurement")
    paragraph(p,425,narrative["measurement_intro"],65)
    table(p,515,["Measure","Description"],narrative["framework"])
    p = page(4)
    heading(p,66.4,"3.1 Overall reach")
    paragraph(p,91.8,narrative["reach_intro"],30)
    chart(p,(76,125,536,323),"CE Actual vs Target",{"Actual":n})
    paragraph(p,327.6,narrative["target_note"],20)
    insight(p,349.1,narrative["reach_insight"],42)
    paragraph(p,407,narrative["reach_dimensions"],27)
    heading(p,448,"3.1.1 Gender Representation")
    gender_chart = {'Males':data['gender'].get('Male',0),'Females':data['gender'].get('Female',0),'Total':n}
    if data['gender'].get('Not recorded'): gender_chart['Not recorded']=data['gender']['Not recorded']
    chart(p,(74,489,538,687),"Gender",gender_chart)
    paragraph(p,691,narrative["gender_result"],22)
    insight(p,713,narrative["gender_insight"],28)
    p = page(5)
    heading(p,66,"3.1.2 Age")
    paragraph(p,95,narrative["age_intro"],17)
    age_chart = dict(data['age']);age_chart['Total']=n
    chart(p,(71,112,541,310),"Age",age_chart)
    paragraph(p,317,narrative["age_result"],22)
    insight(p,345,narrative["age_insight"],40)
    heading(p,399,"3.1.3 Demographic Reach")
    paragraph(p,425,narrative["demographic_intro"],22)
    chart(p,(75,448,545,647),"Demographic Group",dict(data["ethnic"]))
    paragraph(p,650,narrative["demographic_result"],22)
    insight(p,675,narrative["demographic_insight"],40)
    p = page(6)
    heading(p,66,"3.1.4 Demographics per Province")
    paragraph(p,90,narrative["province_demographics"],33)
    ethnic_groups = sorted(data["ethnic"])
    grouped_chart(p,(78,125,544,313),'Ethnic Group per Province',data['provincial_ethnic'],ethnic_groups)
    heading(p,385,"3.1.5 Rural / Urban Reach")
    paragraph(p,417,narrative["rural_intro"],45)
    grouped_chart(p,(57,510,533,704),'Rural/Urban per Province',data['provincial_area'],['Rural','Urban','Not recorded'])
    insight(p,707,narrative["rural_insight"],30)
    p = page(7)
    heading(p,66,"3.1.6 Financial Inclusion Indicators")
    paragraph(p,90,narrative["bank_intro"],30)
    bank_chart = dict(data['bank']);bank_chart['Total']=n
    chart(p,(67,122,545,306),"Bank Accounts",bank_chart)
    paragraph(p,315,narrative["bank_result"],24)
    insight(p,355,narrative["bank_insight"],40)
    heading(p,445,"3.2 Reaction")
    paragraph(p,480,narrative["reaction"],65)
    paragraph(p,555,narrative["feedback_intro"],22)
    for i, topic in enumerate(narrative["feedback_topics"]):
        paragraph(p,580+i*17,"- "+topic,17)
    paragraph(p,660,narrative["comments"],80)
    p = page(8)
    heading(p,66,"3.3 Cognitive Gain")
    paragraph(p,99,narrative["cognitive_intro"],40)
    chart(p,(75,165,536,377),"Cognitive Gain",{"Pre assessment":round(data["pre"],2),"Post assessment":round(data["post"],2)} if data["pairs"] else {},True)
    insight(p,398,narrative["cognitive_insight"],65)
    heading(p,486,"3.4 Return on Expectations")
    paragraph(p,522,narrative["expectations_intro"],40)
    for i, evidence in enumerate(narrative["expectations_evidence"]):
        paragraph(p,570+i*18,"- "+evidence,18)
    paragraph(p,705,narrative["expectations_close"],45)
    p = page(9)
    heading(p,66,"4. Conclusion")
    paragraph(p,100,narrative["conclusion_intro"],40)
    paragraph(p,150,narrative["conclusion_reach"],50)
    paragraph(p,215,narrative["conclusion_results"],60)
    paragraph(p,290,narrative["conclusion_commitment"],60)
    paragraph(p,365,narrative["conclusion_close"],60)
    heading(p,466,"5. Training Session Gallery")
    paragraph(p,505,narrative["gallery"],75)
    p = page(10)
    heading(p,66,"5. Training Session Gallery")
    for rect in [(57.6,120,298,340),(318,120,558,340),(57.6,375,298,595),(318,375,558,595)]:
        p.draw_rect(rect,color=(.8,.8,.8),width=.6)
        text(p,(rect[0]+15,rect[1]+85,rect[2]-15,rect[1]+130),"No verified photograph supplied",color=(.45,.45,.45),align=1)
    paragraph(p,645,"Gallery placeholders deliberately contain no photographs from the historical reference report.",50)
    output.set_metadata({"title":"Eruditio Milestone Report - "+dataset_name,"author":"Eruditio Skills Development Consultants","subject":"Selected dataset milestone report"})
    result = output.tobytes(garbage=4,deflate=True)
    output.close()
    reference.close()
    return result
