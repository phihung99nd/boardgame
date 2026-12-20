# Hướng Dẫn 04: Đưa Trang Web Lên Mạng Miễn Phí (Deploy Lên Vercel)

Để gửi một đường link thật (dạng `https://ten-web-cua-ban.vercel.app`) cho nhóm bạn vào chơi trên điện thoại hoặc máy tính từ bất cứ đâu, bạn cần làm 2 việc miễn phí:
1. Đưa mã nguồn lên **GitHub** (nơi lưu giữ mã nguồn online).
2. Nối GitHub vào **Vercel** (máy chủ chạy trang web miễn phí — mỗi lần bạn cập nhật game mới lên GitHub, Vercel tự động cập nhật trang web trong ~1 phút!).

---

## Bước 1: Tạo kho chứa (Repository) trên GitHub

1. Truy cập **https://github.com** và đăng nhập tài khoản của bạn.
2. Ở góc trên bên phải, bấm dấu **`+`** → chọn **New repository**.
3. Điền thông tin:
   - **Repository name:** đặt tên ví dụ `boardgame-hub`.
   - **Public** hoặc **Private:** chọn **Private** nếu bạn chỉ muốn giữ riêng mã nguồn (Vercel vẫn deploy miễn phí hoàn toàn cho kho Private!).
   - **KHÔNG** bấm tích thêm *Add a README file* hay *.gitignore* (để kho trống hoàn toàn).
4. Bấm nút xanh **Create repository**.
5. Màn hình mới sẽ hiện ra một đường link dạng `https://github.com/ten-tai-khoan/boardgame-hub.git` — hãy để nguyên tab đó để chép ở Bước 2.

---

## Bước 2: Đẩy mã nguồn từ máy tính lên GitHub

1. Mở dự án `d:\Code\boardgame` trong **VS Code**, nhấn **`Ctrl + ~`** mở Terminal.
2. Chạy lần lượt các lệnh sau (chỉ cần chạy đủ bộ này **lần đầu tiên**):

```powershell
git init
git branch -M main
git add .
git commit -m "chore: initial boardgame platform"
git remote add origin https://github.com/TEN-TAI-KHOAN-CUA-BAN/boardgame-hub.git
git push -u origin main
```
*(Thay `https://github.com/TEN-TAI-KHOAN-CUA-BAN/boardgame-hub.git` bằng đường link bạn thấy ở cuối Bước 1).*

- Nếu lần đầu đẩy code, Windows sẽ hiện một cửa sổ nhỏ mời bạn bấm **Sign in with your browser** để đăng nhập GitHub — cứ bấm đăng nhập xác nhận là xong.
- **Yên tâm bảo mật:** File `.env.local` chứa khóa bí mật đã được chặn sẵn trong `.gitignore`, nên Git sẽ **không** đẩy file đó lên GitHub.

### Các lần cập nhật sau (ví dụ sau khi AI Agent thêm một boardgame mới)
Mỗi khi có thay đổi mới và bạn đã chạy thử ổn trên máy, chỉ cần gõ đúng **3 lệnh ngắn** này:
```powershell
git add .
git commit -m "feat: them boardgame moi"
git push
```
Sau khi `git push` xong, Vercel sẽ **tự động build và cập nhật trang web online** sau khoảng 1 phút mà bạn không cần bấm gì thêm!

---

## Bước 3: Kết nối và Deploy miễn phí lên Vercel

1. Truy cập **https://vercel.com** và bấm **Sign Up** → chọn **Continue with GitHub** (đăng nhập bằng đúng tài khoản GitHub vừa dùng). Chọn gói **Hobby (Free)**.
2. Tại trang chính của Vercel, bấm nút **Add New... → Project**.
3. Trong danh sách **Import Git Repository**, tìm kho `boardgame-hub` vừa tạo rồi bấm **Import**.
4. Ở màn hình cấu hình **Configure Project**:
   - **Framework Preset:** Vercel tự nhận diện là **Vite** (nếu không, chọn `Vite`).
   - **Build Command:** giữ nguyên `npm run build`.
   - **Output Directory:** giữ nguyên `dist`.
5. **QUAN TRỌNG — Nhập 2 biến môi trường (Environment Variables):**
   Bấm mở mục **Environment Variables**, thêm từng dòng đúng như trong file `.env.local` của bạn:
   - Dòng 1:
     - **Key:** `VITE_SUPABASE_URL`
     - **Value:** dán đường link `https://...supabase.co` của bạn → bấm **Add**.
   - Dòng 2:
     - **Key:** `VITE_SUPABASE_ANON_KEY`
     - **Value:** dán chuỗi khóa `anon public` dài của bạn → bấm **Add**.
6. Bấm nút **Deploy** và chờ khoảng **1–2 phút**.
7. Khi thấy pháo giấy chúc mừng và nút **Continue to Dashboard**, bấm vào đường link **Visit** (dạng `https://boardgame-hub-xxx.vercel.app`) — **Trang web của bạn đã chính thức hoạt động trên Internet!**

---

## Bước 4: Kiểm tra sau khi Deploy

1. Mở link trang web bằng **máy tính** → tạo 1 phòng mới → bấm **Sao chép Link mời**.
2. Gửi đường link mời đó (ví dụ `https://.../room/A7K9M2`) sang **điện thoại** (Zalo/Messenger) rồi bấm mở thử trên điện thoại.
3. Thử bấm tải lại trang (Refresh) ngay trong phòng chơi trên điện thoại:
   - Nhờ file `vercel.json` đã cấu hình sẵn trong bộ khung, đường link `/room/A7K9M2` sẽ vào thẳng phòng chơi mà không bao giờ bị lỗi `404 Not Found`.

---

## Lưu ý vận hành Free Tier lâu dài

1. **Supabase tạm ngủ sau 7 ngày không ai vào chơi:**
   - Nếu cả tuần không có ai mở web, trang web sẽ không tạo được phòng mới cho tới khi bạn vào **https://supabase.com** → chọn project → bấm **Restore project** (đợi ~1 phút là chạy lại bình thường).
2. **Đổi biến môi trường trên Vercel sau này (nếu bạn đổi project Supabase mới):**
   - Vào Vercel → chọn project → **Settings → Environment Variables** → sửa giá trị mới → sang tab **Deployments** bấm dấu `...` ở bản mới nhất → chọn **Redeploy**.
3. **Lựa chọn thay thế Vercel (tùy chọn): Cloudflare Pages**
   - Nếu sau này muốn dùng Cloudflare Pages thay cho Vercel (cũng miễn phí 100%), quy trình tương tự: vào **https://dash.cloudflare.com** → **Workers & Pages → Create → Pages → Connect to Git** → chọn kho `boardgame-hub`, đặt Build command là `npm run build`, Build output directory là `dist`, và nhập đúng 2 biến `VITE_SUPABASE_URL` & `VITE_SUPABASE_ANON_KEY`.

---

## Bước tiếp theo

Khi bộ khung đã chạy mượt từ local đến online, hãy mở [Hướng Dẫn 05: Cách Giao Việc Cho AI Agent (Dựng Bộ Khung & Thêm Boardgame Mới)](./05-them-boardgame-moi-bang-ai.md) để bắt đầu đưa từng tựa boardgame vào danh mục!
