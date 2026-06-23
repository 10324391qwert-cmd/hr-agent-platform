"""
PDF buffer 转图片 base64 工具脚本
从 stdin 读取 PDF 二进制数据，输出每页的 base64 编码
用法: python pdf_buffer_to_images.py [max_pages] < pdf_data.bin
输出: 每行一个 JSON: {"page": 1, "base64": "...", "width": 1080, "height": 1528}
"""
import sys
import json
import base64

def pdf_buffer_to_images(pdf_bytes, max_pages=5):
    import fitz
    import io
    doc = fitz.open(stream=pdf_bytes, filetype="pdf")
    pages_to_convert = min(len(doc), max_pages)
    results = []
    for i in range(pages_to_convert):
        page = doc[i]
        mat = fitz.Matrix(2, 2)
        pix = page.get_pixmap(matrix=mat)
        img_bytes = pix.tobytes("jpeg")
        b64 = base64.b64encode(img_bytes).decode("ascii")
        results.append({
            "page": i + 1,
            "base64": b64,
            "width": pix.width,
            "height": pix.height
        })
    doc.close()
    return results

if __name__ == "__main__":
    max_pages = int(sys.argv[1]) if len(sys.argv) > 1 else 5
    
    try:
        pdf_bytes = sys.stdin.buffer.read()
        if not pdf_bytes:
            print(json.dumps({"error": "No data received from stdin"}))
            sys.exit(1)
        results = pdf_buffer_to_images(pdf_bytes, max_pages)
        for r in results:
            print(json.dumps(r))
    except Exception as e:
        print(json.dumps({"error": str(e)}))
        sys.exit(1)
