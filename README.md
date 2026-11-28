# Le Bon Coffee House & Bar — "Kumo"

Website cho Le Bon (Dernancourt, SA), tổ chức theo cùng kiến trúc với `lumi-lane-version2`:

```text
lebon-kumo/
├── website/  Next.js static export (code trong website/src/)
├── backend/  Django API + admin (sẽ thêm)
└── scripts/  lệnh phát triển và vận hành (make help)
```

Code gốc do khách gửi nằm ở `D:\Data\projects\le-bon-kumo` và được giữ nguyên; repo này là bản đã sắp xếp lại.

## Chạy local

Yêu cầu: Node.js 22+. Dùng Git Bash/Make hoặc chạy trực tiếp trong `website/`.

```powershell
cd website
npm ci
npm run dev        # http://localhost:3210
```

Với GNU Make, từ thư mục gốc: `make help`, `make install`, `make website`, `make gate`.

## Cấu trúc website

```text
website/
├── src/
│   ├── app/         các trang (App Router) và CSS
│   ├── components/  component React
│   ├── lib/         logic (cart, passport, booking, auth, store…)
│   └── data/        nội dung: business.json, menu.json, site.json, images.json (sinh tự động)…
├── public/          ảnh đã tối ưu và file tĩnh — được commit (~15 MB)
├── scripts/         script dựng ảnh, QA, postbuild
├── tests/           unit (Vitest) và e2e (Playwright)
├── _reference/      ảnh gốc của khách — chỉ ở máy, không commit
└── scripts/ai-src/  ảnh AI gốc — chỉ ở máy, không commit
```

Ảnh: mỗi ảnh có bản AVIF ở mọi kích thước (trình duyệt chọn theo màn hình) và một bản WebP lớn nhất làm dự phòng cho trình duyệt không đọc được AVIF. `npm run images` tự dọn các WebP nhỏ (`scripts/prune-webp.mjs`).

`npm run build` chỉ cần `public/` và `src/`, nên clone từ git là build được ngay. `npm run images` (dựng lại `public/img` từ ảnh gốc) mới cần `_reference/` và `scripts/ai-src/`; hai thư mục này khoảng 150 MB nên để ngoài git.

## Dữ liệu và chức năng

- Thông tin quán và thực đơn chỉ lấy từ `website/src/data/business.json` và `website/src/data/menu.json`.
- Chưa có backend: giỏ hàng, đặt bàn, tài khoản và Passport hiện chỉ lưu trong trình duyệt (localStorage). Backend Django sẽ được thêm vào `backend/`; website sẽ gọi qua `NEXT_PUBLIC_API_BASE_URL`, không nối thẳng database.
- Không commit `.env`, `.env.local`, `node_modules`, `.next`, `out`, `qa/`, `_reference/`, `scripts/ai-src/`.

Chi tiết về hero, xử lý ảnh và những điểm cần xác nhận với khách: [website/README.md](website/README.md).
