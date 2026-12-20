# Hướng Dẫn 02: Tạo & Cấu Hình Supabase Miễn Phí (Từng Click Chuột)

**Supabase** là nơi lưu danh sách phòng chơi và giúp các máy tính/điện thoại của nhóm bạn nhìn thấy nước đi của nhau theo thời gian thực (Realtime). Ở gói **Free Tier**, bạn dùng hoàn toàn miễn phí và **không cần nhập thẻ tín dụng**.

Bạn chỉ cần làm đúng **4 bước** dưới đây (mất khoảng 5–10 phút).

---

## Bước 1: Tạo tài khoản và tạo Project Supabase

1. Mở trình duyệt và vào trang: **https://supabase.com**
2. Bấm nút **Start your project** (màu xanh lá) ở góc trên bên phải.
3. Đăng nhập nhanh bằng tài khoản **GitHub** (khuyên dùng, vì bước đưa web lên mạng ở Hướng Dẫn 04 cũng sẽ dùng GitHub). Nếu chưa có tài khoản GitHub, tạo miễn phí tại **https://github.com/signup** chỉ với 1 email.
4. Sau khi đăng nhập Supabase, bấm nút **New Project** (nếu được hỏi tạo Organization, đặt tên tùy ý ví dụ `My Boardgames` và chọn gói **Free - $0/month**).
5. Điền thông tin tạo Project:
   - **Name:** đặt tên dễ nhớ, ví dụ `boardgame-hub`.
   - **Database Password:** bấm nút **Generate a password** để tạo mật khẩu mạnh, rồi copy lưu lại vào Notepad (đề phòng sau này cần, bình thường trang web không dùng mật khẩu này trực tiếp).
   - **Region (Vùng máy chủ):** chọn **Southeast Asia (Singapore)** — đây là máy chủ gần Việt Nam nhất, giúp chơi game mượt và ít trễ nhất.
   - **Pricing Plan:** đảm bảo đang chọn **Free**.
6. Bấm **Create new project** và chờ khoảng **1–2 phút** cho Supabase khởi tạo xong.

---

## Bước 2: Chạy file tạo bảng dữ liệu (`001_initial_schema.sql`)

> **Lưu ý:** Bạn thực hiện bước này **sau khi AI Agent đã code xong Gói 1** (lúc đó trong thư mục dự án đã có file `supabase/migrations/001_initial_schema.sql`).

1. Mở file `supabase/migrations/001_initial_schema.sql` trong VS Code.
2. Bấm **`Ctrl + A`** (chọn tất cả) rồi **`Ctrl + C`** (sao chép toàn bộ nội dung file).
3. Quay lại trang quản trị Supabase trên trình duyệt.
4. Ở cột menu bên trái, bấm vào biểu tượng **SQL Editor** (hình tờ giấy có chữ `SQL` hoặc dấu `>_`).
5. Bấm nút **+ New query** (hoặc dùng ngay khung trắng đang mở).
6. Bấm chuột vào khung trắng lớn, nhấn **`Ctrl + V`** để dán toàn bộ nội dung vừa sao chép.
7. Bấm nút **Run** màu xanh lá ở góc dưới bên phải (hoặc bấm `Ctrl + Enter`).
8. **Thành công khi thấy dòng chữ:** `Success. No rows returned` ở khung kết quả phía dưới.

*(Để yên tâm kiểm tra thêm: bấm vào mục **Table Editor** ở cột trái — bạn sẽ thấy xuất hiện 2 bảng là `rooms` và `room_seats`.)*

---

## Bước 3: Lấy 2 chiếc "chìa khóa" kết nối từ Supabase

Trang web của bạn cần đúng **2 thông tin** để kết nối với Supabase: `URL` và `anon key`.

1. Ở cột menu bên trái của Supabase, bấm vào biểu tượng bánh răng **Project Settings** (nằm gần dưới cùng).
2. Trong menu phụ bên trái, bấm vào mục **Data API** (hoặc **API** / **API Keys**, tùy giao diện Supabase mới hay cũ).
3. Tìm và sao chép 2 giá trị sau:
   - **Project URL:** có dạng `https://abcdefghijklm.supabase.co`
   - **Project API Key (`anon` / `public` / `publishable`):** một chuỗi ký tự rất dài bắt đầu bằng `eyJ...` hoặc `sb_publishable_...`.
   - ⚠️ **TUYỆT ĐỐI KHÔNG** lấy nhầm khóa `service_role` hoặc `secret`! Chỉ lấy khóa **`anon` / `public`**.

---

## Bước 4: Điền 2 khóa vào file `.env.local` trong dự án

File `.env.local` là file bí mật nằm trên máy bạn để chứa 2 khóa kết nối trên (file này đã được cài sẵn chế độ không tự đẩy lên GitHub để bảo vệ dự án của bạn).

1. Mở dự án `d:\Code\boardgame` trong **VS Code**.
2. Ở cột danh sách file bên trái (Explorer), bấm vào khoảng trống ở thư mục gốc rồi bấm biểu tượng **New File** (hình tờ giấy có dấu `+`).
3. Đặt tên file chính xác từng ký tự là:
   ```text
   .env.local
   ```
   - ⚠️ **Lỗi hay gặp trên Windows:** Không tạo file bằng Notepad ngoài Desktop vì Notepad hay tự thêm đuôi `.txt` thành `.env.local.txt`. Tạo trực tiếp bằng VS Code sẽ chuẩn 100%!
4. Dán 2 dòng sau vào file `.env.local`, thay phần `...` bằng 2 giá trị bạn vừa chép ở Bước 3 (không thêm dấu ngoặc kép, không dư khoảng trắng):

```env
VITE_SUPABASE_URL=https://ten-project-cua-ban.supabase.co
VITE_SUPABASE_ANON_KEY=chuoi-khoa-anon-public-rat-dai-cua-ban
```

5. Nhấn **`Ctrl + S`** để lưu file.

---

## Xử lý các lỗi thường gặp ở Supabase

### Lỗi: Bấm Run ở SQL Editor báo lỗi đỏ `"already exists"`
- Nghĩa là bạn đã chạy file SQL này trước đó rồi và các bảng đã tồn tại. Nếu muốn kiểm tra, vào **Table Editor** xem đã có `rooms` và `room_seats` chưa — nếu có rồi thì không cần chạy lại.

### Lỗi: Trang web báo `"Chưa cấu hình Supabase"` dù đã tạo `.env.local`
- Kiểm tra lại 3 điểm:
  1. Tên file có đúng là `.env.local` (có dấu chấm ở đầu, không có `.txt` ở cuối) và nằm ở **thư mục gốc** ngang hàng với `package.json` không?
  2. Tên biến có đúng từng chữ in hoa là `VITE_SUPABASE_URL` và `VITE_SUPABASE_ANON_KEY` không?
  3. Sau khi sửa `.env.local`, bạn đã tắt lệnh `npm run dev` (nhấn `Ctrl + C`) rồi chạy lại `npm run dev` chưa? (Vite chỉ đọc lại `.env.local` khi khởi động lại).

### Lưu ý quan trọng về gói Free Tier (Tự tạm dừng sau 7 ngày)
- Nếu **7 ngày liên tiếp** không có ai mở trang web chơi, Supabase Free Tier sẽ tự chuyển project sang trạng thái **Paused (Tạm dừng)** để tiết kiệm tài nguyên (dữ liệu không bị mất).
- Khi cần chơi lại: chỉ cần đăng nhập **https://supabase.com**, chọn project `boardgame-hub` và bấm nút **Restore project** — đợi khoảng 1 phút là trang web chạy lại bình thường!

---

## Bước tiếp theo

Sau khi đã lưu xong file `.env.local`, mời bạn chuyển sang [Hướng Dẫn 03: Chạy Thử Trên Máy Cá Nhân & Tự Test 4 Người Chơi](./03-chay-local-va-tu-test.md).
