# TOEIC Master — Flashcards, Booster & Full Mock Test (PWA)

Ứng dụng web luyện thi **TOEIC 2 kỹ năng (Listening & Reading)** xây dựng bằng HTML5, CSS3, Vanilla JavaScript (ES6+), hỗ trợ cài đặt **PWA Offline** (PC · iPad · Điện thoại) và **Supabase Cloud Sync (Smart Merge)**.

---

## Tính năng nổi bật

- **Flashcards & Spaced Repetition (SM-2) — 538 từ vựng + thêm từ nhanh**:
  - Lọc theo chủ đề / đề ETS / trạng thái (*Cần ôn hôm nay, Chưa học, Đang học, Đã thuộc, Yêu thích*), lật thẻ bằng phím `Space` hoặc vuốt cảm ứng.
  - Chế độ **⚡ Trắc nghiệm từ vựng nhanh (Quiz)** (Anh → Việt, Việt → Anh, Nghe phát âm chọn từ) tự động cập nhật tiến độ SRS.
  - **4 giọng đọc chuẩn TOEIC (`US` / `UK` / `AU` / `CA` + `🎲 Ngẫu nhiên 4 giọng`)** qua Web Speech API, chuyển giọng 1 chạm ngay trên Flashcards, TOEIC Booster và Settings.
- **Grammar & TOEIC Rules — 17 chuyên đề trọng tâm**:
  - Tổng hợp các thì cốt lõi và quy tắc ăn điểm nhanh Part 5–6 kèm ví dụ phát âm và câu hỏi mini-quiz từng bài.
- **TOEIC Booster — 4 chế độ luyện chuyên sâu**:
  1. *Paraphrase* (ghép cặp từ đồng nghĩa thường gặp Part 3–4–7)
  2. *Bẫy phát âm Part 1–2* (Minimal Pairs + các mẫu câu trả lời gián tiếp kinh điển)
  3. *Dictation* (nghe chép chính tả điền khuyết / chép cả câu, chỉnh tốc độ & 4 giọng đọc)
  4. *Collocations* (cụm từ cố định ăn điểm Part 5–6)
- **Practice Test & Full TOEIC Test — Chuẩn 200 câu (ngân hàng 225 câu · 41 nhóm bài đọc/nghe)**:
  - **Practice Test**: luyện theo từng Part 1–7 (Part 1: 6 · Part 2: 35 · Part 3: 39 · Part 4: 30 · Part 5: 45 · Part 6: 16 · Part 7: 54).
  - **Full TOEIC Test**: tự động ghép đủ **200 câu chuẩn TOEIC** (`100 Listening · 45 phút` + `100 Reading · 75 phút`), chấm điểm ước lượng thang 10–990 theo bảng quy đổi phi tuyến kèm giải thích chi tiết từng đáp án.
- **ETS 2022 (10 Đề PDF + OMR 200 câu + Mistake Bank)** *(hiển thị khi tài khoản Cloud được Admin duyệt)*:
  - Đọc đề trực tiếp bằng **PDF.js** (hỗ trợ tải sẵn 10 đề PDF Offline trên PWA) song song tờ phiếu tô đáp án OMR 200 câu, chọn làm Full / Listening / Reading / từng Part, làm lại các câu sai (Mistake Bank) và màn hình Chữa bài + ghi chú từng câu.
  - **ETS Audio Player nâng cao** (dùng được cả khi Làm đề & Chữa bài): tua `-10s / -5s / +5s / +10s`, tốc độ `0.75x–1.5x`, **lặp đoạn A–B Loop**, **lưu mốc thời gian (Timestamp Bookmarks)** theo từng đề và phím tắt (`Alt+Space`, `Alt+←/→`, `Alt+[` / `]`, `Alt+L`, `Alt+B`, `Alt+F`).
- **Dashboard, Daily Plan & Goal Countdown**:
  - Theo dõi chuỗi ngày học (Streak), mục tiêu điểm & đếm ngược ngày thi, nhiệm vụ mỗi ngày, biểu đồ tiến bộ điểm số và độ chính xác tích lũy từng Part bằng Canvas nhẹ không phụ thuộc thư viện ngoài.
- **Supabase Cloud Sync (Smart Merge + Admin Approval)**:
  - Đồng bộ đa thiết bị (`PC · iPad · Điện thoại`) vào bảng `public.toeic_progress` (dùng chung tài khoản hệ thống `nihongo-hajime`, yêu cầu Admin duyệt tài khoản).
  - Cơ chế **Smart Merge** tự động trộn tiến độ từ vựng theo mốc ôn mới nhất, gộp lịch sử thi theo ID, gộp từ vựng tự thêm, mốc audio bookmark và nhật ký học hàng ngày mà không ghi đè mất dữ liệu giữa các thiết bị.

---

## Cấu trúc thư mục

```text
Toeic/
├── index.html                  # Giao diện SPA & Modals (PWA-ready)
├── style.css                   # Giao diện Responsive (PC / iPad / Phone) & Dark Mode
├── app.js                      # Toàn bộ logic học tập, 4-accent TTS, ETS PDF/OMR/Audio, Smart Merge Cloud Sync
├── sw.js                       # Service Worker (PWA Shell + Cache PDF Offline)
├── manifest.json               # Cấu hình cài đặt PWA
├── start.bat                   # Script mở nhanh server cục bộ trên Windows
├── data/
│   ├── vocabulary.json         # 538 từ vựng TOEIC theo chủ đề & đề ETS
│   ├── grammar.json            # 17 bài ngữ pháp & mẹo Part 5–6
│   ├── booster.json            # Dữ liệu 4 tab TOEIC Booster
│   ├── questions.json          # 225 câu hỏi mẫu đủ 7 Part (Full Test chuẩn 200 câu)
│   └── ets-answer-keys.json    # Bộ Answer Key cho 10 đề ETS 2022
└── ets2022/
    └── ETS-2022-Test-01..10.pdf # 10 file đề PDF đã tách riêng
```

---

## Cách chạy dự án

Khuyến nghị chạy qua máy chủ HTTP cục bộ (hoặc deploy tĩnh như GitHub Pages / Vercel / Cloudflare Pages) để trình duyệt cho phép `fetch()` đọc `data/*.json` và kích hoạt Service Worker PWA:

- **Cách 1 (Windows nhanh):** Nhấp đúp [start.bat](start.bat).
- **Cách 2 (Python):**
  ```powershell
  python -m http.server 8000
  ```
  Sau đó mở trình duyệt tại `http://localhost:8000`.
- **Cách 3 (VS Code Live Server):** Chuột phải vào `index.html` → **Open with Live Server**.
- **Cách 4 (Mở trực tiếp `file://`):** Ứng dụng có hộp thoại dự phòng cho phép chọn thủ công file JSON nếu trình duyệt chặn `fetch()`.

---

## Lưu ý dữ liệu & bản quyền

- Ngân hàng câu hỏi trong `data/questions.json` là **bộ đề luyện tập mẫu** (`isOfficial: false`) phục vụ mục đích tự học, không phải đề thi chính thức của ETS; điểm TOEIC (10–990) được ước lượng theo bảng quy đổi phi tuyến trong `scoreConversion`.
- Bạn có thể vào **Settings → Export / Import JSON** để sao lưu tiến độ hoặc nạp ngân hàng câu hỏi tùy chỉnh bất cứ lúc nào.
