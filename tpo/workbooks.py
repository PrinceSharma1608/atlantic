"""Excel templates and bounded workbook parsing for TPO imports."""

from collections import Counter
from io import BytesIO
from zipfile import ZipFile

from defusedxml.ElementTree import iterparse
from django.http import HttpResponse
from openpyxl import Workbook, load_workbook
from openpyxl.styles import Font, PatternFill
from openpyxl.worksheet.datavalidation import DataValidation
from rest_framework.exceptions import ValidationError

MAX_ROWS = 2000
MAX_BYTES = 5 * 1024 * 1024
MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
COLUMNS = {
    "applicants": ("reg_no", "status", "round_id"),
    "placements": ("reg_no", "ctc", "stipend", "location", "placement_details"),
}


def template(kind):
    book = Workbook()
    sheet = book.active
    sheet.title = kind.title()
    sheet.append(COLUMNS[kind])
    sheet.freeze_panes = "A2"
    sheet.row_dimensions[1].height = 23
    for cell in sheet[1]:
        cell.font = Font(bold=True, color="FFFFFF")
        cell.fill = PatternFill("solid", fgColor="16475F")
        sheet.column_dimensions[cell.column_letter].width = max(20, len(cell.value) + 6)
    sheet.column_dimensions["A"].number_format = "@"
    if kind == "applicants":
        choices = DataValidation(type="list", formula1='"SELECTED,SHORTLISTED,REJECTED"',
                                 showErrorMessage=True, allow_blank=True)
        sheet.add_data_validation(choices)
        choices.add(f"B2:B{MAX_ROWS + 1}")
    else:
        sheet.column_dimensions["E"].width = 48
    stream = BytesIO()
    book.save(stream)
    response = HttpResponse(stream.getvalue(), content_type=MIME)
    response["Content-Disposition"] = f'attachment; filename="{kind}-import.xlsx"'
    return response


def read_workbook(upload, kind):
    if not upload or not upload.name.lower().endswith(".xlsx") or not 0 < upload.size <= MAX_BYTES:
        raise ValidationError({"file": "Upload one non-empty .xlsx file up to 5 MiB"})
    content = upload.read(MAX_BYTES + 1)
    try:
        with ZipFile(BytesIO(content)) as archive:
            items = archive.infolist()
            if (len(items) > 200 or sum(i.file_size for i in items) > 20 * 1024 * 1024
                    or any(i.filename.lower().endswith("vbaproject.bin") for i in items)):
                raise ValidationError({"file": "Oversized workbook or macros detected"})
            # Streaming mode otherwise includes filtered-out rows with no visible warning.
            for item in items:
                if item.filename.startswith("xl/worksheets/") and item.filename.endswith(".xml"):
                    with archive.open(item) as sheet_xml:
                        for _, element in iterparse(sheet_xml):
                            if element.tag.endswith("}row") and element.get("hidden") in ("1", "true"):
                                raise ValidationError({"file": "Unhide rows and clear Excel filters first"})
                            element.clear()
        book = load_workbook(BytesIO(content), read_only=True, data_only=False, keep_links=False)
        try:
            if len(book.sheetnames) != 1 or book.active.sheet_state != "visible":
                raise ValidationError({"file": "Use a single visible worksheet"})
            sheet = book.active
            sheet.reset_dimensions()
            return content, _rows(sheet, kind)
        finally:
            book.close()
    except ValidationError:
        raise
    except Exception as exc:
        # Malformed ZIP/XML workbooks raise several different parser exceptions.
        raise ValidationError({"file": "Cannot read workbook. Use the .xlsx template."}) from exc


def _rows(sheet, kind):
    records = []
    errors = []
    headers = []
    for number, cells in enumerate(sheet.iter_rows(), start=1):
        if number > MAX_ROWS + 1:
            raise ValidationError({"file": f"Use at most {MAX_ROWS} data rows"})
        values = [c.value.strip() if isinstance(c.value, str) else c.value for c in cells]
        while values and values[-1] in ("", None):
            values.pop()
        if number == 1:
            headers = [str(v).lower() for v in values]
            if ("reg_no" not in headers or len(headers) != len(set(headers))
                    or set(headers) - set(COLUMNS[kind])):
                raise ValidationError({"file": "Expected unique headers from: " + ", ".join(COLUMNS[kind])})
            continue
        if not values:
            continue
        if len(values) > len(headers) or any(c.data_type in ("f", "e") for c in cells):
            errors.append({"row": number, "message": "Unexpected column, formula or Excel error"})
            continue
        data = {k: v for k, v in zip(headers, values) if v not in ("", None)}
        reg = data.get("reg_no")
        if type(reg) is float and reg.is_integer():
            reg = int(reg)
        reg = str(reg)
        if len(reg) != 10 or not reg.isascii() or not reg.isdigit():
            errors.append({"row": number, "message": "reg_no must contain 10 digits"})
            continue
        data["reg_no"] = reg
        records.append((number, data))
    if not records and not errors:
        raise ValidationError({"file": "Add at least one data row below the headers"})
    counts = Counter(data["reg_no"] for _, data in records)
    explicit_status = any("status" in data for _, data in records)
    for number, data in records:
        if counts[data["reg_no"]] > 1:
            errors.append({"row": number, "message": "Duplicate registration number"})
        if explicit_status and "status" not in data:
            errors.append({"row": number, "message": "Fill in status for every row or leave all blank"})
    if errors:
        raise ValidationError({"errors": errors})
    return records
