# HR Email Translator — Outlook Add-in (v2.0)

Công cụ dịch email tự động tích hợp thẳng vào Outlook cho bộ phận HCNS tại Takagi Việt Nam.
Dịch email Nhật/Anh sang Việt và soạn phản hồi ngược lại, có AI hiểu ngữ cảnh HR.

---

## 🎯 Tính năng chính

### 4 tab làm việc

**📥 Tab "Nhận"** — Dịch email đang đọc
- Đọc trực tiếp email đang mở trong Outlook, không cần copy-paste
- Tự phát hiện ngôn ngữ (JP / EN / VI) qua ký tự Unicode
- Dịch chủ đề + nội dung sang tiếng Việt
- Tự làm sạch chữ ký, phần quote email cũ trước khi dịch

**✉️ Tab "Soạn"** — Soạn phản hồi
- Gõ tiếng Việt → dịch sang JP hoặc EN
- Nút "Chèn" đưa thẳng kết quả vào email đang soạn
- Copy 1 click

**📋 Tab "Mẫu"** — Template phản hồi HR
- 6 mẫu thường dùng sẵn: xác nhận hồ sơ, mời phỏng vấn, từ chối ứng viên, thư mời làm việc, thông báo nghỉ, chào mừng nhân viên mới
- Click 1 cái là nạp thẳng vào ô soạn, chỉ việc chỉnh rồi dịch

**🕐 Tab "Lịch sử"** — 50 bản dịch gần nhất
- Lưu cục bộ trên máy (localStorage) — không lên cloud
- Copy nhanh kết quả hoặc "Dùng lại" để dịch biến thể

### 🧠 AI với Google Gemini (mới v2.0)

- Thêm **Google Gemini API** làm provider chất lượng cao (khuyến nghị)
- Prompt được nhúng sẵn context HR + glossary thuật ngữ HCNS
- Giữ giọng văn trang trọng, xưng hô "anh/chị", đúng thể lịch sự (敬語) khi dịch sang Nhật
- Không cần chunk đoạn dài — Gemini xử lý toàn bộ email trong 1 request
- Lấy API key miễn phí tại [aistudio.google.com/apikey](https://aistudio.google.com/apikey)

Vẫn giữ các provider cũ làm fallback:
- **MyMemory** (miễn phí, mặc định, 50k ký tự/ngày) — KHÔNG cần API key
- **LibreTranslate** — optional
- **Google Cloud Translation v2** — optional

### 📚 Glossary HCNS (mới v2.0)

- **80+ thuật ngữ** HR/nhân sự Nhật-Anh-Việt có sẵn
- Ví dụ: 人事評価 → "Đánh giá nhân sự", 有給休暇 → "Nghỉ phép có lương", "onboarding" → "Hội nhập nhân viên mới"
- Với Gemini: inject trực tiếp vào prompt, ưu tiên cao
- Với MyMemory/Google/Libre: post-process replace
- Người dùng có thể tự thêm thuật ngữ riêng qua cài đặt

### 🛡️ Cảnh báo PII tự động

- Tự quét nội dung **trước khi gửi ra API bên ngoài**
- Phát hiện: CCCD (12 số), số tài khoản ngân hàng (có prefix "STK" / 口座番号), thông tin lương/thu nhập kèm con số, số tiền lớn, thuật ngữ y tế, đánh giá/kỷ luật cá nhân, email cá nhân Gmail/Yahoo
- Hỗ trợ cả tiếng Việt, Nhật, Anh (vd: "給与", "年収", "salary", "lương")
- Modal cảnh báo liệt kê cụ thể những gì phát hiện — user tự quyết định có tiếp tục hay không
- Validator phụ tránh false positive (vd: mã hợp đồng 9 số không bị nhầm thành CCCD)
- 3 mức độ: `high` (cảnh báo ngay), `medium` (2+), `low` (3+)
- 2 chế độ: `balanced` (mặc định) hoặc `strict`

---

## 📁 Cấu trúc file

```
outlook-hr-translator/
├── manifest.xml              # Khai báo Add-in với Outlook
├── README.md
├── src/
│   └── taskpane/
│       ├── taskpane.html     # Giao diện 4 tab + 2 modal (PII, Settings)
│       ├── taskpane.css      # Styling, palette crimson Nhật Bản
│       └── taskpane.js       # Logic: translate + glossary + templates + history + PII
└── assets/
    ├── icon-16.png
    ├── icon-32.png
    ├── icon-64.png
    ├── icon-80.png
    └── icon-128.png          # Bộ icon theo chuẩn Office Add-in
```

---

## 🚀 Triển khai

### Bước 1 — Host các file static trên HTTPS (GitHub Pages, tự động)

Office Add-in **bắt buộc HTTPS**. Repo này đã có sẵn workflow
`.github/workflows/deploy-pages.yml` tự build và deploy lên GitHub Pages
mỗi khi push vào `main`.

Chỉ cần bật Pages 1 lần: **Settings → Pages → Build and deployment →
Source = GitHub Actions**. Sau khi workflow chạy xong, add-in được host tại:

```
https://huubang1984.github.io/hr-email-translator/taskpane.html
```

(Workflow gom `src/taskpane/*` và `assets/` ra thư mục gốc của site nên
`taskpane.html` và `assets/...` nằm đúng đường dẫn mà manifest tham chiếu.)

> Muốn host nơi khác (Vercel / Netlify / Azure)? Cứ trỏ tới thư mục
> `src/taskpane` + `assets` rồi thay domain trong `manifest.xml`.

### Bước 2 — manifest.xml (đã cấu hình sẵn)

`manifest.xml` đã được điền sẵn:
- Domain: `https://huubang1984.github.io/hr-email-translator`
- `<Id>`: GUID thật, duy nhất cho add-in này

Nếu deploy sang domain khác, thay lại domain bằng:

```bash
sed -i 's|https://huubang1984.github.io/hr-email-translator|https://YOUR-DOMAIN|g' manifest.xml
```

Và đổi `<Id>` bằng GUID mới (sinh tại [guidgen.com](https://www.guidgen.com)).

### Bước 3 — Sideload vào Outlook

- **Outlook trên web**: Settings → View all Outlook settings → Customize actions → Get add-ins → My add-ins → Add a custom add-in → From file → chọn `manifest.xml`
- **Outlook desktop (Windows)**: File → Manage Add-ins (mở Outlook Web) → làm như trên
- **Triển khai toàn công ty**: Microsoft 365 Admin Center → Settings → Integrated apps → Upload custom app

### Bước 4 — Cấu hình Gemini (khuyến nghị)

1. Mở add-in trong Outlook, click icon ⚙️ (góc phải header)
2. Provider → chọn "Google Gemini"
3. Dán API key (lấy tại [aistudio.google.com/apikey](https://aistudio.google.com/apikey))
4. Lưu → bắt đầu dịch

---

## 🧪 Kiểm thử nhanh

Xem file `demo-preview.html` (nếu có) hoặc mở `src/taskpane/taskpane.html` trong trình duyệt — tất cả logic đều chạy client-side. Office.js sẽ không hoạt động ngoài Outlook, nhưng phần dịch / PII / glossary / template vẫn test được.

---

## 🔐 Bảo mật

- Toàn bộ code chạy **client-side**, không có backend
- API key của Gemini/Google lưu trong `localStorage` của Outlook — **không gửi đến server nào khác ngoài chính nhà cung cấp**
- PII detection chạy hoàn toàn trên máy, trước khi gọi API
- Lịch sử dịch lưu local (max 50 bản), user có nút xoá toàn bộ

---

## 📝 Changelog

### v2.0 (hiện tại)
- ✨ Thêm Google Gemini API provider (chất lượng cao, hiểu HR)
- ✨ Glossary HCNS 80+ thuật ngữ JP-EN-VI, user có thể mở rộng
- ✨ 6 template phản hồi HR có sẵn
- ✨ Lưu lịch sử 50 bản dịch gần nhất
- ✨ Panel cài đặt trung tâm (provider, API keys, PII mode, glossary)
- ✨ Bộ icon 16/32/64/80/128 px
- 🔧 Bổ sung AppDomains cho Gemini + Google + Libre trong manifest

### v1.0
- Dịch email đang đọc (JP/EN → VI)
- Soạn phản hồi (VI → JP/EN)
- PII detection với 8 pattern
- Đa provider (MyMemory / Libre / Google)
- Chunking cho text dài
