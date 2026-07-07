import io
import re
import pandas as pd
from typing import List, Dict, Any


def issues_to_excel(issues: List[Dict]) -> bytes:
    rows = [{
        "Key":         i.get("key", ""),
        "Type":        i.get("issue_type", ""),
        "Summary":     i.get("summary", ""),
        "Status":      i.get("status", ""),
        "Priority":    i.get("priority", ""),
        "Assignee":    i.get("assignee", ""),
        "Sprint":      i.get("sprint", ""),
        "Story Points": i.get("story_points", ""),
        "Labels":      ", ".join(i.get("labels", [])),
        "Components":  ", ".join(i.get("components", [])),
        "Updated":     i.get("updated_at", ""),
    } for i in issues]
    df  = pd.DataFrame(rows)
    buf = io.BytesIO()
    with pd.ExcelWriter(buf, engine="openpyxl") as writer:
        df.to_excel(writer, index=False, sheet_name="Issues")
        ws = writer.sheets["Issues"]
        for col in ws.columns:
            ws.column_dimensions[col[0].column_letter].width = max(len(str(col[0].value)) + 4, 14)
    return buf.getvalue()


def _parse_tc(tc: str):
    m = re.match(r'^(TC-\d+)[:\s]+(.+)$', tc, re.IGNORECASE)
    if m:
        return m.group(1), m.group(2).strip()
    return '', tc


def traceability_to_excel(rows: List[Dict]) -> bytes:
    from openpyxl import Workbook
    from openpyxl.styles import Font, PatternFill, Alignment, Border, Side

    wb = Workbook()

    hdr_fill   = PatternFill("solid", fgColor="1E3A5F")
    title_fill = PatternFill("solid", fgColor="0F2847")
    hdr_font   = Font(bold=True, color="FFFFFF", size=11, name="Arial")
    req_fill   = PatternFill("solid", fgColor="EBF2FB")
    alt_fill   = PatternFill("solid", fgColor="F8FAFB")
    white_fill = PatternFill("solid", fgColor="FFFFFF")
    risk_hex   = {"Critical": "C0392B", "High": "E67E22", "Medium": "2563EB", "Low": "059669"}
    thin       = Side(border_style="thin",   color="D0D5DD")
    med        = Side(border_style="medium", color="94A3B8")
    border     = Border(left=thin, right=thin, top=thin, bottom=thin)
    ctr        = Alignment(horizontal="center", vertical="center", wrap_text=True)
    left_wrap  = Alignment(horizontal="left",   vertical="center", wrap_text=True)

    # ── Sheet 1: RTM — one row per test case ─────────────────────────────────────
    ws = wb.active
    ws.title = "RTM"

    ws.merge_cells("A1:J1")
    ws["A1"] = "REQUIREMENT TRACEABILITY MATRIX"
    ws["A1"].font      = Font(bold=True, size=14, color="FFFFFF", name="Arial")
    ws["A1"].fill      = title_fill
    ws["A1"].alignment = Alignment(horizontal="center", vertical="center")
    ws.row_dimensions[1].height = 34

    hdrs = ["Req ID", "Requirement Description", "Type", "Module / Design Ref",
            "TC ID", "Test Case Description", "Test Execution Status",
            "Risk Level", "Priority", "Coverage %"]
    ws.append(hdrs)
    for cell in ws[2]:
        cell.font = hdr_font; cell.fill = hdr_fill
        cell.alignment = ctr; cell.border = border
    ws.row_dimensions[2].height = 26

    r_idx = 3
    for req in rows:
        tc_list  = req.get("test_cases") or []
        risk_val = req.get("risk_level", "")
        risk_col = risk_hex.get(risk_val, "555555")
        cov      = req.get("coverage_pct", 0)
        cov_col  = "059669" if cov >= 80 else ("D97706" if cov >= 50 else "B91C1C")

        for j, tc in enumerate(tc_list or [""]):
            is_first = j == 0
            tc_id, tc_desc = _parse_tc(tc) if tc else ("", "")
            row_bg = req_fill if is_first else (alt_fill if j % 2 == 0 else white_fill)

            ws.append([
                req.get("issue_key", "")  if is_first else "",
                req.get("summary", "")    if is_first else "",
                req.get("issue_type", "") if is_first else "",
                req.get("module", "")     if is_first else "",
                tc_id,
                tc_desc,
                "Not Run",
                risk_val                  if is_first else "",
                req.get("priority", "")   if is_first else "",
                f"{cov}%"                 if is_first else "",
            ])

            for ci, cell in enumerate(ws[r_idx], 1):
                cell.border    = border
                cell.alignment = ctr if ci in (1, 3, 5, 7, 8, 9, 10) else left_wrap
                cell.font      = Font(name="Arial", size=10)
                cell.fill      = row_bg

            if is_first and risk_val:
                ws.cell(r_idx, 8).font = Font(bold=True, color=risk_col, name="Arial", size=10)
            if is_first:
                ws.cell(r_idx, 10).font = Font(bold=True, color=cov_col, name="Arial", size=10)

            ws.cell(r_idx, 7).fill = PatternFill("solid", fgColor="F1F5F9")
            ws.cell(r_idx, 7).font = Font(color="64748B", name="Arial", size=10, italic=True)
            ws.row_dimensions[r_idx].height = 20
            r_idx += 1

        # Thicker bottom border after each requirement group
        for ci in range(1, 11):
            ws.cell(r_idx - 1, ci).border = Border(left=thin, right=thin, top=thin, bottom=med)

    col_w = {"A": 13, "B": 46, "C": 14, "D": 22, "E": 8, "F": 65, "G": 16, "H": 12, "I": 11, "J": 12}
    for col, w in col_w.items():
        ws.column_dimensions[col].width = w
    ws.freeze_panes = "A3"

    # ── Sheet 2: Summary — one row per requirement ───────────────────────────────
    ws2 = wb.create_sheet("Summary")

    ws2.merge_cells("A1:H1")
    ws2["A1"] = "RTM SUMMARY"
    ws2["A1"].font      = Font(bold=True, size=13, color="FFFFFF", name="Arial")
    ws2["A1"].fill      = title_fill
    ws2["A1"].alignment = Alignment(horizontal="center", vertical="center")
    ws2.row_dimensions[1].height = 28

    sum_hdrs = ["Req ID", "Requirement", "Type", "Module", "Test Cases", "Coverage %", "Risk", "Priority"]
    ws2.append(sum_hdrs)
    for cell in ws2[2]:
        cell.font = hdr_font; cell.fill = hdr_fill
        cell.alignment = ctr; cell.border = border
    ws2.row_dimensions[2].height = 24

    for i, req in enumerate(rows):
        tc_list  = req.get("test_cases") or []
        risk_val = req.get("risk_level", "")
        risk_col = risk_hex.get(risk_val, "555555")
        cov      = req.get("coverage_pct", 0)
        cov_col  = "059669" if cov >= 80 else ("D97706" if cov >= 50 else "B91C1C")
        row_bg   = alt_fill if i % 2 == 0 else white_fill

        ws2.append([
            req.get("issue_key", ""),
            req.get("summary", ""),
            req.get("issue_type", ""),
            req.get("module", ""),
            len(tc_list),
            f"{cov}%",
            risk_val,
            req.get("priority", ""),
        ])
        er = i + 3
        for ci, cell in enumerate(ws2[er], 1):
            cell.fill = row_bg; cell.border = border
            cell.alignment = left_wrap if ci == 2 else ctr
            cell.font = Font(name="Arial", size=10)
        ws2.cell(er, 7).font = Font(bold=True, color=risk_col, name="Arial", size=10)
        ws2.cell(er, 6).font = Font(bold=True, color=cov_col,  name="Arial", size=10)
        ws2.row_dimensions[er].height = 18

    for col, w in {"A": 13, "B": 48, "C": 14, "D": 22, "E": 12, "F": 12, "G": 12, "H": 11}.items():
        ws2.column_dimensions[col].width = w
    ws2.freeze_panes = "A3"

    buf = io.BytesIO()
    wb.save(buf)
    return buf.getvalue()


def risk_to_excel(items: List[Dict]) -> bytes:
    data = [{
        "Key":          r.get("issue_key", ""),
        "Summary":      r.get("summary", ""),
        "Type":         r.get("issue_type", ""),
        "Risk Level":   r.get("risk_level", ""),
        "Impact":       r.get("impact", ""),
        "Probability":  r.get("probability", ""),
        "Description":  r.get("risk_description", ""),
        "Mitigation":   r.get("mitigation", ""),
    } for r in items]
    df  = pd.DataFrame(data)
    buf = io.BytesIO()
    with pd.ExcelWriter(buf, engine="openpyxl") as writer:
        df.to_excel(writer, index=False, sheet_name="Risk Matrix")
        ws = writer.sheets["Risk Matrix"]
        for col in ws.columns:
            ws.column_dimensions[col[0].column_letter].width = max(len(str(col[0].value)) + 4, 16)
    return buf.getvalue()


def issues_to_csv(issues: List[Dict]) -> str:
    rows = [{
        "Key":      i.get("key", ""),
        "Type":     i.get("issue_type", ""),
        "Summary":  i.get("summary", ""),
        "Status":   i.get("status", ""),
        "Priority": i.get("priority", ""),
        "Assignee": i.get("assignee", ""),
    } for i in issues]
    return pd.DataFrame(rows).to_csv(index=False)
