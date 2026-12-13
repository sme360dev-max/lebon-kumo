# Le Bon Coffee House & Bar — "Kumo"

Website cho Le Bon (Dernancourt, SA), tổ chức theo cùng kiến trúc với `lumi-lane-version2`:

```text
lebon-kumo/
├── website/  Next.js static export (code trong website/src/) → Cloudflare Pages
├── backend/  Django API + admin → Render (free), database Supabase Postgres
└── scripts/  lệnh phát triển và vận hành (make help), keepalive/ (Cloudflare Worker ping backend)
```

Code gốc do khách gửi nằm ở `D:\Data\projects\le-bon-kumo` và được giữ nguyên; repo này là bản đã sắp xếp lại.

## Chạy local

Yêu cầu: Node.js 22+ và Python 3.12.

```powershell
# Backend (terminal 1)
cd backend
py -3.12 -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
python manage.py migrate          # tạo db.sqlite3 và nạp menu từ menu.json
python manage.py bootstrap        # vai trò "Café staff"
python manage.py createsuperuser  # tạo tài khoản admin (nhập tay)
python manage.py runserver        # http://127.0.0.1:8000/admin/

# Website (terminal 2)
cd website
npm ci
Copy-Item .env.example .env.local  # NEXT_PUBLIC_API_BASE_URL=http://127.0.0.1:8000
npm run dev                        # http://localhost:3210
```

Với GNU Make, từ thư mục gốc: `make help`, `make install`, `make migrate`, `make run`, `make website`, `make gate`.

## Hai chế độ của website

- **Live** — có `NEXT_PUBLIC_API_BASE_URL` lúc build: tài khoản, đặt bàn, yêu cầu báo giá function/catering, đơn pickup và Passport đều lưu trên backend. Giá và tình trạng "sold out" lấy từ admin mỗi lần mở trang.
- **Demo** — không có biến đó (hoặc `npm run build:demo`): mọi thứ chỉ lưu trong trình duyệt như bản khách gửi. Test e2e chạy ở chế độ này, nên `npm run gate` luôn build demo.

Giỏ hàng luôn nằm trong trình duyệt; khi đặt đơn, server tự tính giá từ database (không tin giá từ trình duyệt).

## API (backend)

| Method | Đường dẫn | Việc |
| --- | --- | --- |
| GET | `/health/` | Kiểm tra server + database (Render health check) |
| GET | `/api/content/` | Chữ và ảnh quán đã sửa trong admin (lúc build website) |
| GET | `/api/menu/` | Giá và tình trạng còn/hết của từng món (id giống website) |
| POST | `/api/account/register/` | Tạo tài khoản → token + 1 stamp chào mừng |
| POST | `/api/account/login/`, `/api/account/logout/` | Đăng nhập / đăng xuất (Bearer token) |
| GET/PATCH | `/api/account/me/` | Xem / sửa hồ sơ (tên, email, điện thoại, sinh nhật) |
| GET | `/api/account/dashboard/` | Hồ sơ + Passport + booking + báo giá + đơn của member |
| POST | `/api/bookings/` | Đặt bàn 1–8 khách (khách vãng lai cũng được) |
| POST | `/api/enquiries/` | Yêu cầu báo giá function (9–40) / catering (10–200) |
| POST | `/api/orders/` | Đơn pickup (cần đăng nhập), trả tiền tại quầy, +1 stamp |
| GET | `/api/passport/` | Thẻ Passport hiện tại |
| POST | `/api/passport/redeem/` | Đổi 8 stamp lấy 1 ly cà phê miễn phí |

Quy tắc Passport giống website: 1 đơn = 1 stamp, thẻ đầy thì không cộng thêm, đổi thưởng xong về 0. Đơn bị nhân viên chuyển sang **Cancelled** thì stamp của đơn đó bị thu lại (nếu thẻ chưa đổi).

## Quản trị (Django Admin)

`/admin/` dùng giao diện `admin_ui` lấy từ lumi-lane-version2, đổi sang thương hiệu Le Bon (màu navy và xanh da trời, font Fraunces và Instrument Sans, logo và ảnh mặt tiền của quán, có chế độ tối). Trang Overview cho biết đơn đang mở, doanh thu đơn hôm nay, bàn hôm nay, yêu cầu báo giá, member mới và ai sắp đủ 8 stamp. Thanh bên có số đếm việc đang chờ. Các trang danh sách có nút đổi trạng thái hàng loạt. Gồm: Members, Menu (sửa giá, bỏ tick **Available** để báo hết món), Table bookings và Function/catering enquiries (đổi trạng thái New → Contacted → Confirmed), Pickup orders (Received → Preparing → Ready → Picked up), Stamps và Free coffees redeemed.

Cập nhật menu từ `website/src/data/menu.json`: `make sync_menu` (thêm `--keep-prices` để giữ giá, `--keep-text` để giữ tên và mô tả đã sửa trong admin).

## Sửa nội dung website (Website content)

**Admin → Website → Website content** (`/admin/content/contenttext/`). Mỗi tab là một trang của website: giờ mở cửa từng ngày, điện thoại, địa chỉ, link Uber Eats và Instagram, chữ và hình. Con số cạnh tên tab là số chỗ đã khác bản gốc. Tên, mô tả và ảnh từng món nằm ở **Menu → Items & prices → On the menu**.

1. Sửa rồi bấm **Save**: nội dung được giữ trong admin, website chưa đổi.
2. Bấm **Publish** (hoặc **Save and publish**): Cloudflare build lại website với nội dung mới, mất vài phút. Dòng trạng thái đầu trang cho biết website đã hiện đủ chưa.

- Để trống một ô là quay về câu gốc. Nút **Use the original** cũng điền lại câu gốc.
- Ảnh: JPG, PNG hoặc WebP, tối đa 15 MB (ảnh HEIC của iPhone phải lưu thành JPG trước). Server xoay đúng chiều, xoá thông tin GPS và thu nhỏ; lúc build website tự cắt và nén ra AVIF. Năm món bay theo chuột trên trang Home cần ảnh nền trong suốt.
- Nội dung đã Save cũng lên website khi có người push code lên `main`, vì lần build đó đọc cùng nội dung.
- Chỉ superuser vào được. Muốn cho nhân viên sửa: Team → Roles, thêm quyền **Can change website line**.
- Chưa sửa được ở đây: thêm hoặc bớt món trên website (vẫn ở `menu.json`), khung giờ đặt bàn 7:30am–3:00pm (ngày đóng cửa thì tự khoá), các ly nước trong animation đầu trang Home, chấm vị trí trên bản đồ vẽ, hình vẽ ở footer.

**Cài nút Publish (một lần):** Cloudflare → project Pages → **Settings → Builds → Deploy hooks** → tạo hook cho nhánh `main` → chép URL vào biến `WEBSITE_DEPLOY_HOOK_URL` của service trên Render. URL này là bí mật, đừng commit. Nếu website dùng domain khác, đặt thêm `WEBSITE_URL`. Build command của project Pages phải là `npm run build`: `npx next build` (mặc định của Cloudflare) bỏ qua bước lấy nội dung, nên Publish vẫn build mà website không đổi. Kiểm tra: `/content-version.json` trên website phải trả về `{"version": …}`.

**Trên máy:** khi backend và `npm run dev` đang chạy, bấm **Save** (ở Website content hoặc ở một món) là website trên máy tự đổi sau vài giây. Nếu đổi database bằng cách khác, chạy `npm run content:pull` trong `website/`. Mỗi lúc chỉ chạy một backend ở cổng 8000: website lấy nội dung từ `NEXT_PUBLIC_API_BASE_URL`.

**Bên trong:** app `backend/content` chỉ lưu những gì khác bản gốc (ảnh nằm trong database vì ổ đĩa Render free bị xoá mỗi lần deploy) và trả ra ở `/api/content/`. `website/scripts/pull-content.mjs` tải về trước mỗi lần build; `website/src/lib/cms.ts` đè lên các file JSON. Backend không trả lời thì build dừng, website đang chạy giữ nguyên. Danh sách ô được sửa nằm ở `website/cms/fields.json`; sửa file này (hoặc câu gốc của một ô) thì chạy `npm run content:schema`.

## In phiếu bếp (Kitchen screen)

**Admin → Orders → Kitchen screen** (`/admin/orders/order/kitchen/`) là trang toàn màn hình để mở trên máy tính đặt cạnh máy in bếp. Cứ 8 giây trang hỏi server một lần. Có đơn pickup mới thì trang kêu "ting" và, nếu bật **Print tickets on this device**, tự in phiếu bếp khổ 80 mm: mã đơn, ASAP, tên + số điện thoại khách, món và số lượng, ghi chú của khách, giờ đặt và số tiền trả tại quầy. Mỗi thẻ đơn có nút **Print / Print again** và nút chuyển bước (Start preparing → Ready for pickup → Picked up).

Mỗi phiếu chỉ **tự in một lần**, kể cả khi mở nhiều màn hình (trường `Order.kitchen_printed_at` ghi lại). Nút **Print kitchen ticket** trên trang chi tiết đơn, hoặc *Print again* trên thẻ, luôn in; từ lần thứ hai phiếu có chữ COPY. Code nằm ở `backend/orders/kitchen.py`, template ở `backend/orders/templates/orders/`.

Cài máy tính in phiếu (Windows):

1. Cắm máy in nhiệt 80 mm (USB hoặc LAN, cài driver Windows), đặt làm **máy in mặc định**, in thử một trang test của Windows.
2. Tạo shortcut Chrome in thẳng không hiện hộp thoại, dùng profile riêng để cờ luôn có tác dụng:
   `"C:\Program Files\Google\Chrome\Application\chrome.exe" --kiosk-printing --user-data-dir="C:\KitchenChrome" https://<backend>/admin/orders/order/kitchen/`
3. Mở shortcut, đăng nhập bằng tài khoản nhân viên có quyền xem đơn, bấm **Start** (để trang được phát tiếng) rồi bật **Print tickets on this device**. Chỉ bật trên đúng máy này; các màn hình khác chỉ để xem.
4. Nếu phiếu đầu tiên có header/footer hoặc lề sai: mở profile đó một lần **không** có `--kiosk-printing`, mở một phiếu bất kỳ, Ctrl+P, chọn máy in, Margins *None*, bỏ tick *Headers and footers*, in. Chrome sẽ nhớ cài đặt.
5. Trong Power settings của Windows, tắt chế độ ngủ trong giờ mở cửa.

Nếu màn hình báo "signed out" hoặc "cannot reach the server" thì đơn mới không hiện và không in cho tới khi kết nối lại; đơn bị lỡ sẽ tự in khi có lại. Đơn chưa in được có nhãn đỏ **Ticket not printed** trên thẻ.

## Deploy

### 1. Database — Supabase

Dùng lại project Supabase của `lumi-lane-version2` (dự án đã dừng). Ngày 28/11/2026 các bảng cũ của lumi-lane đã được xoá (bản sao lưu: `D:\Data\projects\backups\lumi-lane-v2-supabase-public-2026-11-28.json`); Le Bon dùng schema `public`. Bảng, 91 món, vai trò Café staff và tài khoản admin (tạo bằng tay) đã có sẵn.

### 2. Backend — Render (free)

Tất cả biến môi trường nằm trong `backend/.env.prod` (không lên git): Supabase, Brevo, secret key, tài khoản admin.

1. Render → New → **Blueprint** → chọn repo này (Render đọc `backend/render.yaml`, `rootDir: backend`).
2. Vào service `lebon-kumo` → **Environment** → **Add from .env** → dán toàn bộ nội dung `backend/.env.prod` → **Save**.
3. Nếu Render đặt tên khác `lebon-kumo.onrender.com`, sửa `PUBLIC_BACKEND_URL`, `DJANGO_ALLOWED_HOSTS`, `CSRF_TRUSTED_ORIGINS` cho đúng.

Build command tự chạy `collectstatic`, `migrate` (tạo bảng + nạp 91 món) và `bootstrap` (vai trò **Café staff**). Không có tài khoản nào được tạo từ biến môi trường: admin được tạo bằng tay, một lần, và deploy không bao giờ đụng tới.

Admin: `https://lebon-kumo.onrender.com/admin/`. Tài khoản admin trên Supabase đã được tạo sẵn. Thêm admin hoặc đổi mật khẩu từ máy mình (chạy trên database thật):

```powershell
make superuser env=prod
make changepassword user=admin env=prod
```

Hoặc đổi trong admin: góc phải trên → Change password. Nhân viên: Staff accounts → Add, tick "Staff status", chọn vai trò **Café staff** (xem và cập nhật booking, báo giá, đơn, giá món, cho stamp; không sửa được tài khoản nhân viên).
Chạy lệnh Django trên database thật từ máy mình: `make migrate env=prod`, `make sync_menu env=prod`…

**Email (Brevo):** mỗi booking, yêu cầu báo giá và đơn pickup mới gửi một email HTML (cùng bố cục với lumi-lane, màu Le Bon; template ở `backend/config/templates/emails/`) tới `BOOKING_NOTIFICATION_EMAIL`. Tài khoản Brevo đang bật **Authorised IPs**, nên phải tắt nó ở https://app.brevo.com/security/authorised_ips (Render không có IP cố định ở gói free), nếu không email sẽ không gửi được. Email lỗi không làm mất booking hay đơn, chỉ ghi log.

**Lỗi:** `/api/...` luôn trả JSON `{"error": "..."}` (kể cả 404, 405, 500) để website hiện được câu báo lỗi; các trang khác (admin) có trang 400/403/404/500 riêng theo giao diện admin (`backend/config/templates/error.html`).

### 3. Giữ backend luôn thức — Cloudflare Worker (ping 5 phút một lần)

Render free ngủ sau ~15 phút không có request. `scripts/keepalive/` là một Cloudflare Worker gọi `https://lebon-kumo.onrender.com/health/` mỗi 5 phút (cron `*/5 * * * *`); `/health/` có truy vấn database nên Supabase cũng không bị tạm dừng.

```powershell
cd scripts/keepalive
npx wrangler login     # đăng nhập Cloudflare (một lần)
npx wrangler deploy    # hoặc từ thư mục gốc: make keepalive
```

Nếu tên service Render khác, sửa `BACKEND_URL` trong `scripts/keepalive/wrangler.toml`. Mở URL của Worker để xem lần ping gần nhất; log ở Cloudflare → Workers → `lebon-keepalive` → Logs. Một service chạy suốt tháng dùng khoảng 744 giờ, vừa trong 750 giờ miễn phí mỗi tháng của Render.

### 4. Website — Cloudflare Pages

Cloudflare → Workers & Pages → Create → Pages → kết nối repo GitHub:

| Thiết lập | Giá trị |
| --- | --- |
| Project name | `lebon-kumo` → https://lebon-kumo.pages.dev |
| Production branch | `main` |
| Framework preset | Next.js (Static HTML Export) |
| Root directory | `website` |
| Build command | `npm run build` |
| Build output directory | `out` |

Biến môi trường (Production):

| Biến | Giá trị |
| --- | --- |
| `NODE_VERSION` | `22` |
| `NEXT_PUBLIC_API_BASE_URL` | `https://lebon-kumo.onrender.com` |
| `NEXT_PUBLIC_SITE_URL` | `https://lebon-kumo.pages.dev` (hoặc tên miền riêng khi có; để trống thì site ẩn khỏi Google) |

Không nối GitHub được (tài khoản công ty)? Build trên máy rồi upload thẳng:

```powershell
cd website
$env:NEXT_PUBLIC_API_BASE_URL="https://lebon-kumo.onrender.com"; $env:NEXT_PUBLIC_SITE_URL="https://lebon-kumo.pages.dev"; npm run build
npx wrangler pages deploy out --project-name lebon-kumo
```

`website/public/_headers` đặt cache dài hạn cho ảnh và file `_next`. Trang 404 là `out/404.html` (Cloudflare tự dùng); lỗi khi chạy trong trình duyệt hiện trang "That didn't work" (`src/app/error.tsx`, `src/app/global-error.tsx`). `CORS_ALLOWED_ORIGINS=*` trong `.env.prod` nên domain nào của Pages cũng gọi được API.

## Cấu trúc website

```text
website/
├── src/
│   ├── app/         các trang (App Router) và CSS
│   ├── components/  component React (LiveSync nạp menu + dữ liệu member khi live)
│   ├── lib/         logic: api.ts (gọi backend), store.ts (demo/live), cart, passport, booking…
│   └── data/        nội dung: business.json, menu.json, site.json, images.json (sinh tự động)…
├── public/          ảnh đã tối ưu và file tĩnh — được commit (~15 MB)
├── scripts/         script dựng ảnh, QA, postbuild, build-demo
├── tests/           unit (Vitest) và e2e (Playwright, chạy trên bản demo)
├── _reference/      ảnh gốc của khách — chỉ ở máy, không commit
└── scripts/ai-src/  ảnh AI gốc — chỉ ở máy, không commit
```

Ảnh: mỗi ảnh có bản AVIF ở mọi kích thước (trình duyệt chọn theo màn hình) và một bản WebP lớn nhất làm dự phòng cho trình duyệt không đọc được AVIF. `npm run images` tự dọn các WebP nhỏ (`scripts/prune-webp.mjs`).

`npm run build` chỉ cần `public/` và `src/`, nên clone từ git là build được ngay. `npm run images` (dựng lại `public/img` từ ảnh gốc) mới cần `_reference/` và `scripts/ai-src/`; hai thư mục này khoảng 150 MB nên để ngoài git.

## Kiểm tra

- `make test-backend` (hoặc `python manage.py test config admin_ui` trong `backend/`): test API và trang admin.
- `npm run gate` trong `website/`: typecheck, lint, unit, build demo, e2e. `make gate` chạy cả hai.

Không commit `.env`, `.env.local`, `.env.prod`, `db.sqlite3`, `.venv`, `node_modules`, `.next`, `out`, `qa/`, `_reference/`, `scripts/ai-src/`.

Chi tiết về hero, xử lý ảnh và những điểm cần xác nhận với khách: [website/README.md](website/README.md).
