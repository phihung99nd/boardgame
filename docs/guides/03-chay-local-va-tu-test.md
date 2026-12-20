# Hướng Dẫn 03: Chạy Thử Trên Máy Cá Nhân (Local) & Tự Test 4 Người Chơi

Sau khi AI Agent đã hoàn thành bộ khung dự án và bạn đã làm xong Hướng Dẫn 01 & 02 (có file `.env.local`), hãy làm theo các bước dưới đây để chạy trang web ngay trên máy tính của bạn.

---

## Bước 1: Mở thư mục dự án và mở Terminal

1. Mở phần mềm **VS Code**.
2. Chọn **File → Open Folder...** → chọn thư mục `d:\Code\boardgame`.
3. Nhấn tổ hợp phím **`Ctrl + ~`** để mở khung dòng lệnh (Terminal) ở phía dưới.

---

## Bước 2: Tải các thư viện dự án cần dùng (`npm install`)

Bạn chỉ cần chạy lệnh này **lần đầu tiên** (hoặc khi AI Agent vừa thêm thư viện mới):

```powershell
npm install
```

- Chờ khoảng 30 giây – 2 phút để máy tự tải toàn bộ thư viện về thư mục `node_modules`.
- Khi thấy dòng chữ kiểu `added ... packages` và con trỏ gõ lệnh hiện lại là xong (có thể có vài dòng cảnh báo màu vàng `npm warn` — bạn cứ bỏ qua, miễn không có chữ đỏ `npm ERR!` là ổn).

---

## Bước 3: Bật trang web chạy thử (`npm run dev`)

Gõ lệnh sau rồi bấm **Enter**:

```powershell
npm run dev
```

Bạn sẽ thấy màn hình hiện ra dòng tương tự như sau:
```text
  VITE v6.x.x  ready in 450 ms

  ➜  Local:   http://localhost:5173/
```

- **Giữ nguyên cửa sổ Terminal này đang chạy** (đừng tắt VS Code khi đang chơi thử).
- Mở trình duyệt Chrome/Edge và gõ địa chỉ **`http://localhost:5173/`** vào thanh địa chỉ (hoặc giữ phím `Ctrl` rồi bấm thẳng vào đường link trong Terminal).
- Khi muốn dừng trang web: bấm vào khung Terminal rồi nhấn **`Ctrl + C`** (nếu máy hỏi `Terminate batch job (Y/N)?` thì gõ `Y` rồi Enter).

---

## Bước 4: Kịch bản tự kiểm thử 4 người chơi ngay trên 1 máy tính

Trang web được thiết kế đặc biệt để **mỗi Tab trình duyệt là một người chơi độc lập** — bạn không cần mượn điện thoại người khác hay mở chế độ ẩn danh vẫn có thể tự test đầy đủ!

Hãy thử lần lượt 6 bài kiểm tra nhanh sau (dùng tựa game mẫu `_sandbox` có sẵn trong bộ khung):

### Bài test 1: Tạo phòng & Vào phòng bằng 2 Tab
1. **Tab 1:** Vào `http://localhost:5173/`, đặt tên là `An`, chọn 1 avatar bất kỳ → bấm **Tạo phòng** (chế độ *Công khai*).
2. Trong Phòng chờ, nhìn **Mã phòng 6 ký tự** (ví dụ `A7K9M2`) hoặc bấm nút **Sao chép Link mời**.
3. **Tab 2:** Mở tab mới, dán Link mời (hoặc vào `http://localhost:5173/` → bấm **Tìm phòng** → chọn phòng của `An`), đặt tên là `Bình` và chọn avatar khác.
4. **Kỳ vọng:** Cả 2 tab đều thấy ngay 2 ghế có `An (Chủ phòng)` và `Bình` kèm chấm xanh online.

### Bài test 2: Thêm Bot AI & Bắt đầu ván chơi
1. Ở **Tab 1 (An — Chủ phòng)**, chọn trò chơi mẫu **Đua Chạm Mốc 10 Điểm (Demo)** trong danh mục.
2. Bấm nút **+ Thêm Bot** (thử thêm 1 Bot *Dễ* và 1 Bot *Thường* cho đủ 4 ghế).
3. Ở **Tab 2 (Bình)**, bấm nút **Sẵn sàng**.
4. Ở **Tab 1 (An)**, bấm **Bắt đầu ván**.
5. **Kỳ vọng:** Cả 2 tab tự động chuyển vào bàn chơi. Khi tới lượt Bot, chờ khoảng ~1 giây Bot sẽ tự động đi nước mà không bị đứng.

### Bài test 3: Chat & Biểu cảm nhanh
1. Ở **Tab 2**, gõ tin nhắn vào khung Chat và bấm 1 biểu cảm nhanh (ví dụ 😂).
2. **Kỳ vọng:** **Tab 1** nhận được tin nhắn và thấy biểu cảm hiện lên ngay lập tức.

### Bài test 4: Giả lập rớt mạng / Tải lại trang (`F5`)
1. Đang giữa ván chơi, bấm **`F5`** (tải lại trang) ở **Tab 2 (Bình)**.
2. **Kỳ vọng:** Tab 2 tự động quay lại đúng ghế `Bình` với đúng điểm số & trạng thái ván chơi hiện tại, không bị đá ra ngoài.

### Bài test 5: Giả lập Chủ phòng thoát giữa ván (Chuyển Chủ phòng + Bot thay thế)
1. Đang giữa ván, đóng hẳn **Tab 1 (An — Chủ phòng)** (hoặc bấm nút **Rời phòng**).
2. **Kỳ vọng:**
   - Nếu bấm **Rời phòng**: `Bình` (Tab 2) lập tức lên làm Chủ phòng, ghế `An` tự đổi thành `An (Bot)` chơi tiếp cho đến hết ván.
   - Nếu đóng hẳn tab đột ngột: sau khoảng **4 giây**, `Bình` tự nhận quyền Chủ phòng; sau tổng cộng **30 giây** không thấy `An` quay lại, ghế `An` tự đổi thành `An (Bot)`.
   - Khi chơi xong và `Bình` bấm **Về phòng chờ**, ghế `An (Bot)` tự động được dọn sạch.

### Bài test 6: Đổi Theme Neo-Brutalism & Kiểm tra font tiếng Việt
1. Bấm nút **Đổi Theme** trên thanh đầu trang để chuyển qua lại 4 chủ đề (*Nắng Boardgame*, *Bạc Hà Pop*, *Kẹo Dâu Cá Tính*, *Đêm Arcade*) cả ở Phòng chờ lẫn giữa ván chơi.
2. Bấm **`F5`** tải lại trang.
3. **Kỳ vọng:** Toàn bộ giao diện và bàn chơi đổi màu đồng bộ ngay lập tức mà không mất kết nối phòng; sau khi `F5` vẫn giữ đúng Theme bạn vừa chọn (không bị nháy sang màu mặc định); các chữ tiếng Việt có dấu ghép (`ệ`, `ở`, `ữ`, `ẫ`) hiển thị sắc nét, dễ đọc.

### Bài test 7: Chạy bộ kiểm tra tự động (Kiểm tra sau mỗi lần AI Agent sửa code)
Mở một tab Terminal mới (hoặc sau khi tắt `npm run dev`) và chạy 3 lệnh kiểm định sau — bất kỳ AI Agent nào làm xong việc đều phải qua cả 3 lệnh này:

```powershell
npm run typecheck
npm test
npm run build
```
- **Thành công khi:** Cả 3 lệnh chạy xong không có dòng báo lỗi màu đỏ nào (`PASS` toàn bộ test và build xong thư mục `dist/`).

---

## Xử lý nhanh các lỗi thường gặp khi chạy Local

| Hiện tượng | Nguyên nhân & Cách xử lý |
|---|---|
| Báo đỏ `Port 5173 is in use` | Bạn đang có 1 cửa sổ `npm run dev` khác chạy ngầm. Vite sẽ tự nhảy sang `http://localhost:5174/` — hãy mở đúng địa chỉ mới mà Terminal in ra. |
| Hiện thông báo vàng *"Chưa cấu hình Supabase"* | Bạn chưa tạo file `.env.local` hoặc đặt nhầm tên file. Xem lại **Bước 4** của [Hướng Dẫn 02](./02-cau-hinh-supabase.md), sau đó tắt `npm run dev` (`Ctrl + C`) và bật lại. |
| Tạo phòng báo lỗi kết nối / `Failed to fetch` | Kiểm tra lại `VITE_SUPABASE_URL` trong `.env.local` xem có dán thiếu `https://` hoặc dư khoảng trắng không, và đảm bảo máy có Internet (hoặc project Supabase chưa bị *Paused*). |
| Báo lỗi `function public.create_room does not exist` | Bạn chưa chạy file `supabase/migrations/001_initial_schema.sql` trên Supabase SQL Editor. Xem lại **Bước 2** của [Hướng Dẫn 02](./02-cau-hinh-supabase.md). |

---

## Bước tiếp theo

Khi chạy thử trên máy cá nhân đã mượt mà, bạn chuyển sang [Hướng Dẫn 04: Đưa Trang Web Lên Mạng Miễn Phí (Deploy)](./04-deploy-len-mang.md) để có đường link gửi cho nhóm bạn cùng chơi!
