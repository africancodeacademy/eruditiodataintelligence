"""Validate a South African ID and derive its encoded learner fields."""
import re
from datetime import date, datetime, timedelta, timezone


def custom_identifier(name, surname, birth_date, training_date):
    parts = str(name or '').strip().split()
    family = str(surname or '').strip() or (parts[-1] if len(parts) > 1 else '')
    first = re.sub(r'[^a-z]', '', parts[0].lower()) if parts else ''
    family = re.sub(r'[^a-z]', '', family.lower())
    if len(first) < 2 or not family:
        raise ValueError('Enter a first name with at least two letters and a surname before generating an ID.')
    try:
        birth = date.fromisoformat(str(birth_date or ''))
        training = date.fromisoformat(str(training_date or ''))
    except ValueError as error:
        raise ValueError('Enter a valid date of birth and training date before generating an ID.') from error
    if birth > training:
        raise ValueError('Date of birth must be on or before the training date.')
    return birth.strftime('%y%m%d') + training.strftime('%d%m') + first[:2] + family[0]


def derive_identity(value, today=None):
    digits=str(value or '').strip()
    if not re.fullmatch(r'[0-9]{13}',digits):
        raise ValueError('Enter a valid 13-digit South African ID number.')
    today=today or datetime.now(timezone(timedelta(hours=2))).date()
    year=2000+int(digits[:2])
    month,day=int(digits[2:4]),int(digits[4:6])
    if (year,month,day)>(today.year,today.month,today.day):
        year-=100
    try:
        birth=date(year,month,day)
    except ValueError as error:
        raise ValueError('ID number contains an invalid date of birth.') from error
    if digits[10] not in '01':
        raise ValueError('ID number contains an invalid citizenship digit.')
    total=0
    for index,char in enumerate(digits):
        number=int(char)
        if index%2:
            number*=2
            if number>9:
                number-=9
        total+=number
    if total%10:
        raise ValueError('ID number checksum is invalid.')
    age=today.year-birth.year-((today.month,today.day)<(birth.month,birth.day))
    return dict(id_number=digits,date_of_birth=birth.isoformat(),age=age,gender='Male' if int(digits[6:10])>=5000 else 'Female')
