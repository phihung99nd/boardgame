# Hướng Dẫn 01: Cài Đặt Công Cụ Từ Con Số 0 (Dành Cho Người Chưa Biết Tech)

Tài liệu này giúp bạn chuẩn bị máy tính để có thể chạy trang web boardgame ngay trên máy mình, kiểm thử trước khi đưa lên mạng, và làm việc cùng các AI Agent. **Bạn chỉ cần làm đúng 1 lần duy nhất trên máy tính.**

---

## Bạn cần cài đúng 3 công cụ miễn phí (và chúng dùng để làm gì?)

Hãy hình dung đơn giản như sau:

| Công cụ | Hiểu nôm na để làm gì? | Chi phí |
|---|---|---|
| **1. Node.js (bản LTS)** | "Động cơ" giúp máy tính hiểu và chạy được mã nguồn trang web ngay tại máy bạn (local). Nó đi kèm luôn công cụ `npm` để tự tải các thư viện cần thiết. | Miễn phí |
| **2. Git** | "Sổ lưu lịch sử" giúp sao lưu từng phiên bản code và đẩy mã nguồn lên GitHub để đưa web lên mạng (deploy). | Miễn phí |
| **3. Visual Studio Code (VS Code)** | Phần mềm mở thư mục dự án, đọc các file Markdown, tạo file cấu hình `.env.local` và chạy các câu lệnh trong khung dòng lệnh (Terminal). | Miễn phí |

---

## Bước 1: Cài đặt Node.js (Bản LTS — Ổn định nhất)

1. Mở trình duyệt web (Chrome hoặc Edge) và truy cập: **https://nodejs.org**
2. Bấm nút tải màu xanh có chữ **LTS** (ví dụ: *22.x LTS* — **đừng** chọn bản *Current* vì đó là bản thử nghiệm).
3. Mở file `.msi` (trên Windows) hoặc `.pkg` (trên macOS) vừa tải về.
4. Bấm **Next → I accept → Next → Next → Next → Install → Finish**.
   - *Lưu ý:* Để nguyên toàn bộ dấu tích mặc định, không cần bấm tích thêm ô "Automatically install the necessary tools..." ở cuối (nếu thấy, cứ bỏ trống rồi bấm Next).

---

## Bước 2: Cài đặt Git

1. Truy cập: **https://git-scm.com/downloads**
2. Chọn **Windows** (hoặc **macOS**) để tải bộ cài mới nhất.
3. Mở file vừa tải và bấm **Next** liên tục (giữ nguyên toàn bộ lựa chọn mặc định — có khoảng 8–10 màn hình Next, bạn cứ giữ nguyên mặc định là chuẩn nhất) rồi bấm **Install → Finish**.

---

## Bước 3: Cài đặt Visual Studio Code (VS Code)

1. Truy cập: **https://code.visualstudio.com**
2. Bấm nút **Download for Windows** (hoặc **macOS**).
3. Mở file cài đặt → **I accept** → **Next**.
4. Ở bước **Select Additional Tasks**, nên tích vào 2 ô:
   - `Add "Open with Code" action to Windows Explorer file context menu`
   - `Add "Open with Code" action to Windows Explorer directory context menu`
   - *(Giúp sau này bạn chuột phải vào thư mục dự án là mở được ngay bằng VS Code).*
5. Bấm **Next → Install → Finish**.

---

## Bước 4: Kiểm tra xem 3 công cụ đã cài thành công chưa

> **Quan trọng:** Sau khi cài xong Node.js và Git, nếu VS Code đang mở sẵn thì hãy **tắt VS Code đi rồi mở lại** để máy tính nhận các công cụ mới cài.

1. Mở **VS Code**.
2. Trên thanh menu trên cùng, bấm **File → Open Folder...** rồi chọn thư mục dự án `d:\Code\boardgame`.
3. Mở khung dòng lệnh (Terminal) ngay trong VS Code bằng cách bấm tổ hợp phím **`Ctrl + ~`** (phím `~` nằm ngay dưới phím `Esc`), hoặc bấm menu **Terminal → New Terminal**.
4. Một khung gõ lệnh sẽ hiện ra ở phía dưới màn hình. Gõ lần lượt từng lệnh sau rồi bấm **Enter**:

```powershell
node -v
```
- **Thành công nếu hiện:** một dãy số phiên bản như `v22.14.0` (chỉ cần số đầu từ `v20` trở lên là tốt).

```powershell
npm -v
```
- **Thành công nếu hiện:** một dãy số như `10.9.2`.

```powershell
git -v
```
- **Thành công nếu hiện:** dòng chữ như `git version 2.47.1.windows.1`.

---

## Xử lý nhanh các lỗi hay gặp nhất trên Windows

### Lỗi 1: Máy báo đỏ `"npm : File ... cannot be loaded because running scripts is disabled on this system"`
Đây là khóa bảo vệ mặc định của Windows PowerShell, rất hay gặp trên máy mới. Cách mở khóa an toàn chỉ cho tài khoản hiện tại của bạn:
1. Gõ lệnh sau vào Terminal rồi bấm **Enter**:
   ```powershell
   Set-ExecutionPolicy -Scope CurrentUser -ExecutionPolicy RemoteSigned
   ```
2. Nếu máy hỏi xác nhận `[Y] Yes / [N] No`, gõ chữ **`Y`** rồi bấm **Enter**.
3. Thử gõ lại `npm -v` — nếu hiện số phiên bản là đã xử lý xong!

### Lỗi 2: Máy báo `"node is not recognized as the name of a cmdlet..."`
- Nguyên nhân phổ biến nhất: Bạn chưa khởi động lại VS Code (hoặc máy tính) sau khi cài Node.js.
- Cách xử lý: Tắt hẳn VS Code, mở lại. Nếu vẫn báo, khởi động lại máy tính 1 lần rồi kiểm tra lại ở Bước 4.

---

## Bước tiếp theo

Khi cả 3 lệnh `node -v`, `npm -v`, `git -v` đều hiện ra số phiên bản rõ ràng, bạn đã sẵn sàng sang [Hướng Dẫn 02: Tạo & Cấu Hình Supabase Miễn Phí](./02-cau-hinh-supabase.md).
