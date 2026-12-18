# Toán qua video

Trang web hiển thị clip toán từ TikTok, YouTube, Facebook: lưới ảnh bìa + tên, bấm vào là mở clip gốc, có lọc theo tag và tìm kiếm. Thêm/sửa/xoá clip và tag ngay trên web.

## 1. Đưa lên GitHub Pages

1. Tạo repo mới trên GitHub (ví dụ `toan-video`), để **Public**.
2. Upload tất cả file trong thư mục này (`index.html`, `style.css`, `app.js`, `videos.json`, `README.md`) lên nhánh `main`.
3. Vào **Settings → Pages**, chọn **Deploy from a branch**, nhánh `main`, thư mục `/ (root)`, bấm Save.
4. Sau ~1 phút, trang chạy tại `https://<tên-bạn>.github.io/toan-video/`.

## 2. Bật chế độ quản trị (làm 1 lần trên mỗi thiết bị)

1. Vào https://github.com/settings/personal-access-tokens/new
2. Đặt tên token, chọn hạn dùng, **Repository access → Only select repositories** → chọn repo của bạn.
3. **Permissions → Repository permissions → Contents: Read and write**. Tạo token và copy.
4. Mở trang web của bạn, bấm nút **⚙**, điền owner (tài khoản), tên repo, dán token, bấm **Kiểm tra & lưu**.

Sau đó trên trang sẽ có nút **+ Thêm clip** và nút **✎ Sửa** trên mỗi clip.

## 3. Cách dùng

- **Thêm clip:** dán link → bấm *Tự lấy thông tin* (tự điền tên + ảnh bìa nếu được) → chọn tag (bấm gợi ý hoặc gõ tag mới rồi Enter) → Lưu.
- **Facebook:** không tự lấy được tên/ảnh. Nhập tên, rồi dán link ảnh hoặc chọn ảnh từ máy.
- **Ảnh bìa TikTok:** link ảnh của TikTok hết hạn sau một thời gian. Trang sẽ cố sao chép ảnh về `thumbs/` trong repo khi lưu. Nếu không được, hãy chọn ảnh từ máy (ví dụ ảnh chụp màn hình clip).
- **Sửa mô tả/tag, đổi tên, xoá:** bấm ✎ Sửa trên clip.
- Mỗi lần lưu là một commit vào repo; Pages cập nhật cho mọi người sau khoảng 1 phút. Khi đang đăng nhập quản trị, bạn thấy bản mới nhất ngay.

## 4. Lưu ý bảo mật

- Token chỉ nằm trong trình duyệt của bạn (localStorage), không nằm trong code. Người xem trang không có token nên không sửa được gì.
- Chỉ cấp token cho **một repo** và quyền **Contents** như hướng dẫn. Đừng dùng trên máy dùng chung; nếu lỡ, bấm ⚙ → Đăng xuất và thu hồi token trong GitHub.
- Có thể sửa trực tiếp `videos.json` trên GitHub nếu muốn.

## 5. Tuỳ chỉnh

- Tên site: sửa `<title>` và `<h1>` trong `index.html`.
- Tag gợi ý mặc định: sửa `DEFAULT_TAGS` ở đầu `app.js`.
- Màu: sửa biến `--accent` ở đầu `style.css`.
