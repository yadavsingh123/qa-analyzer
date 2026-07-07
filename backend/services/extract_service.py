import io
import logging

logger = logging.getLogger(__name__)


def extract_text(content: bytes, filename: str, content_type: str) -> str:
    ext = filename.rsplit(".", 1)[-1].lower() if "." in filename else ""

    if ext == "pdf" or "pdf" in content_type:
        return _extract_pdf(content)
    elif ext == "docx" or "wordprocessingml" in content_type:
        return _extract_docx(content)
    elif ext in ("xlsx", "xls") or "spreadsheet" in content_type:
        return _extract_xlsx(content)
    elif ext == "csv" or "csv" in content_type:
        return _extract_csv(content)
    elif ext == "txt" or "text/plain" in content_type:
        return content.decode("utf-8", errors="replace")
    else:
        try:
            return content.decode("utf-8", errors="replace")
        except Exception:
            raise ValueError(f"Unsupported file type: {filename}")


def _extract_pdf(content: bytes) -> str:
    try:
        import fitz  # PyMuPDF
    except ImportError:
        raise ValueError("PDF support requires pymupdf: pip install pymupdf")
    doc = fitz.open(stream=content, filetype="pdf")
    return "\n".join(page.get_text() for page in doc).strip()


def _extract_docx(content: bytes) -> str:
    try:
        from docx import Document
    except ImportError:
        raise ValueError("DOCX support requires python-docx: pip install python-docx")
    doc = Document(io.BytesIO(content))
    parts = [p.text for p in doc.paragraphs if p.text.strip()]
    for table in doc.tables:
        for row in table.rows:
            row_text = " | ".join(c.text.strip() for c in row.cells if c.text.strip())
            if row_text:
                parts.append(row_text)
    return "\n".join(parts)


def _extract_xlsx(content: bytes) -> str:
    import pandas as pd
    xl = pd.ExcelFile(io.BytesIO(content))
    parts = []
    for sheet in xl.sheet_names:
        df = xl.parse(sheet).fillna("")
        parts.append(f"--- Sheet: {sheet} ---")
        parts.append(df.to_string(index=False))
    return "\n".join(parts)


def _extract_csv(content: bytes) -> str:
    import pandas as pd
    try:
        df = pd.read_csv(io.BytesIO(content)).fillna("")
        return df.to_string(index=False)
    except Exception:
        return content.decode("utf-8", errors="replace")
