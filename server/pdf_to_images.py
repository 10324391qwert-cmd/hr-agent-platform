"""
PDF 页面转图片 base64 工具脚本
用法: python pdf_to_images.py <pdf_path> [max_pages]
输出: 每行一个 JSON: {"page": 1, "base64": "...", "width": 1080, "height": 1528}
"""
import sys
import json
import base64

def pdf_to_images(pdf_path, max_pages=5):
    import fitz
    doc = fitz.open(pdf_path)
    pages_to_convert = min(len(doc), max_pages)
    results = []
    for i in range(pages_to_convert):
        page = doc[i]
        # 渲染分辨率：2x 提高清晰度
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
    if len(sys.argv) < 2:
        print(json.dumps({"error": "Usage: python pdf_to_images.py <pdf_path> [max_pages]"}))
        sys.exit(1)
    
    pdf_path = sys.argv[1]
    max_pages = int(sys.argv[2]) if len(sys.argv) > 2 else 5
    
    try:
        results = pdf_to_images(pdf_path, max_pages)
        # 输出到 stdout，每行一个 JSON
        for r in results:
            print(json.dumps(r))
    except Exception as e:
        print(json.dumps({"error": str(e)}))
        sys.exit(1)
