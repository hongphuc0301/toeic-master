# TOEIC Master — Flashcards & Mock Test

Website học từ vựng TOEIC bằng **Flashcards (Spaced Repetition SM-2)** và luyện thi / thi thử **7 Part TOEIC** chạy hoàn toàn bằng HTML5, CSS3, Vanilla JavaScript ES6+ và `LocalStorage` (không cần backend).

## Cấu trúc thư mục

```text
Toiec/
├── index.html             # Giao diện SPA gồm 7 mục điều hướng
├── style.css              # Thiết kế xanh dương – trắng, responsive & Dark Mode
├── app.js                 # Logic Flashcards, SM-2, Timer, chấm điểm, biểu đồ Canvas
├── data/
│   ├── vocabulary.json    # 120 từ vựng mẫu (12 chủ đề × 10 từ)
│   └── questions.json     # 67 câu hỏi mẫu đủ 7 Part, groups, answerKeys, explanations, scoreConversion
└── README.md              # Hướng dẫn chạy & định dạng JSON
```

## Cách chạy website

Khuyến nghị chạy qua máy chủ cục bộ để trình duyệt cho phép `fetch()` đọc file trong `data/`:

- **Cách 1 (Python):**
  ```powershell
  python -m http.server 8000
  ```
  Sau đó mở trình duyệt tại `http://localhost:8000`.
- **Cách 2 (VS Code Live Server):** Chuột phải vào `index.html` → **Open with Live Server**.
- **Cách 3 (Mở trực tiếp `file://`):** Nếu trình duyệt chặn `fetch()`, ứng dụng sẽ tự hiện hộp thoại cho bạn chọn thủ công `data/vocabulary.json` và `data/questions.json`.

## Lưu ý về dữ liệu mẫu

- Bộ câu hỏi đi kèm là **ngân hàng luyện tập mẫu** (`isOfficial: false`), **không phải đề thi TOEIC chính thức của ETS**.
- Điểm TOEIC (5–495 mỗi kỹ năng, 10–990 tổng) được **ước lượng** theo bảng quy đổi phi tuyến riêng trong `data/questions.json` → `scoreConversion`.
- Bạn có thể vào **Settings → Import ngân hàng câu hỏi (JSON)** để nạp bộ đề mở rộng lên đến 200 câu hỏi và gắn `audioUrl` / `imageUrl` thực tế.
