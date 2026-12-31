# Sổ Boxing

Ứng dụng điện thoại quản lý lớp boxing: gói tập, điểm danh, giáo án, bài tập, lịch ca, doanh thu và hoa hồng. Thay cho hai file Excel "Quản lý khách hàng boxing" và "Boxing", và đọc được chính hai file đó.

- **Miễn phí hoàn toàn**: mã nguồn, nơi chạy (GitHub Pages) và đồng bộ (Firebase gói Spark) đều không mất phí và không cần thẻ.
- **Chạy trên iPhone và Android**, cài thẳng từ trình duyệt, không qua App Store hay CH Play.
- **Mất mạng vẫn dùng được**: dữ liệu nằm trong máy.
- **Luôn cập nhật**: bật đồng bộ thì mọi máy thấy thay đổi của nhau gần như tức thì; ứng dụng tự báo khi có phiên bản mới.

Đây là tài liệu duy nhất của dự án, gồm bốn phần:

1. [Cài và dùng](#1-cài-và-dùng)
2. [Các nơi cài đặt và cấu hình](#2-các-nơi-cài-đặt-và-cấu-hình)
3. [Tài liệu phát triển](#3-tài-liệu-phát-triển)
4. [Cách build và xuất bản](#4-cách-build-và-xuất-bản)

---

## 1. Cài và dùng

Địa chỉ ứng dụng: **https://phongtran1403.github.io/quan-ly-boxing/**

### Cài vào máy

| Máy     | Cách cài                                                                                                                                          |
| ------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| iPhone  | Mở địa chỉ trên bằng **Safari** → nút **Chia sẻ** → **Thêm vào MH chính** → **Thêm**. Sau đó mở Sổ Boxing từ màn hình chính rồi mới nhập dữ liệu. |
| Android | Mở địa chỉ trên bằng **Chrome** → **Cài đặt → Cài Sổ Boxing** trong ứng dụng, hoặc nút **⋮** → **Cài đặt ứng dụng**.                              |

**Cài đặt** mở bằng nút bánh răng ở góc trên màn hình **Hôm nay**.

> Trên iPhone, trang mở trong Safari và ứng dụng ngoài màn hình chính cất dữ liệu ở hai nơi riêng. Hãy luôn dùng ứng dụng ngoài màn hình chính.

### Đưa dữ liệu Excel vào

1. Lưu file `.xlsx` vào điện thoại (từ Google Trang tính: **Tệp → Tải xuống → Microsoft Excel**).
2. Trong ứng dụng: **Cài đặt → Nhập từ Excel → Chọn file Excel**.
3. Đối chiếu các con số và đọc mục **Chỗ cần xem lại**, rồi bấm **Nhập vào sổ**.

Sổ khách hàng và file giáo án nhập ở cùng một chỗ, ứng dụng tự nhận ra loại file. File Excel chỉ được đọc trên máy. Nếu đã bật đồng bộ, dữ liệu nhập vào sẽ lên Firebase của bạn như mọi dữ liệu khác. Nhập lại lần nữa chỉ thêm dòng mới, không đè lên những gì đã sửa trong ứng dụng.

### Năm màn hình

| Màn hình      | Dùng để                                                                                                            |
| ------------- | ------------------------------------------------------------------------------------------------------------------ |
| **Hôm nay**   | Giáo án của ngày, điểm danh theo ca bằng một chạm, xem ai cần đóng tiền, nhắc qua Zalo, sinh nhật trong 7 ngày tới |
| **Học viên**  | Tìm theo tên không dấu hoặc số điện thoại, xem hồ sơ, gia hạn, chuyển sang Đã nghỉ                                 |
| **Giáo án**   | Giáo án từng tuần và thư viện bài tập (xem mục dưới)                                                               |
| **Lịch tuần** | Bảng từng ca, tổng số người theo thứ                                                                               |
| **Hoa hồng**  | Doanh thu và hoa hồng từng tháng, ngày công, khoản cộng/trừ, đánh dấu đã nhận                                      |

**Cài đặt** (nút bánh răng ở **Hôm nay**): đồng bộ, nhập/xuất Excel, sao lưu, tỉ lệ hoa hồng, ngưỡng báo hết hạn, giờ các ca, nội dung tập theo từng thứ.

### Giáo án và bài tập

- **Giáo án tuần**: mỗi tuần có một bản cho từng nội dung (Sức mạnh, Tốc độ, Kỹ thuật). Màn hình **Hôm nay** mở sẵn bản của ngày đang xem; chưa soạn thì bấm vào để soạn.
- **Soạn giáo án**: gõ chữ tự do. Đầu dòng gõ `*` để mở phần mới, `-` hoặc `1.` cho từng bài, `+` cho ý con. Nút **Chèn bài từ thư viện** thêm bài có sẵn vào cuối.
- **Dùng lại cho tuần khác**: chép một giáo án cũ sang tuần trống gần nhất rồi sửa tiếp.
- **Thư viện bài tập**: Technique, Combo, Tập cặp 2, Tập cặp 3, Sức mạnh, Giãn cặp và Ghi chú (khung buổi tập, lưu ý đấu tập, lớp trẻ con). Tìm không cần gõ dấu, lọc theo độ khó hoặc dụng cụ.

### Giữ an toàn dữ liệu

Khi **chưa** bật đồng bộ, dữ liệu chỉ có trên một máy: mất máy hoặc gỡ ứng dụng là mất dữ liệu. Hãy bật đồng bộ (mục 2.2), hoặc định kỳ bấm **Cài đặt → Tạo bản sao lưu** và gửi file đó cho chính mình.

---

## 2. Các nơi cài đặt và cấu hình

### 2.1. Tổng quan

| Nơi                                | Vai trò                                         | Bắt buộc | Cấu hình ở đâu                                                    |
| ---------------------------------- | ----------------------------------------------- | -------- | ----------------------------------------------------------------- |
| Điện thoại                         | Chạy ứng dụng, giữ dữ liệu (IndexedDB)          | Có       | Màn hình **Cài đặt** trong ứng dụng                               |
| GitHub repo                        | Giữ mã nguồn (**không** giữ dữ liệu khách)      | Có       | Repo `quan-ly-boxing`                                             |
| GitHub Actions                     | Tự kiểm tra và build mỗi lần đẩy mã             | Có       | `.github/workflows/ci.yml`                                        |
| GitHub Pages                       | Địa chỉ để cài và cập nhật ứng dụng             | Có       | Repo → **Settings → Pages → Source: GitHub Actions**              |
| Firebase Authentication            | Tài khoản đăng nhập để đồng bộ                  | Không    | Firebase console, mục 2.2                                         |
| Firebase Firestore                 | Bản dữ liệu chung giữa các máy                  | Không    | Firebase console + `firestore.rules`                              |
| Biến `FIREBASE_CONFIG` trên GitHub | Gắn sẵn mã kết nối để máy mới chỉ cần đăng nhập | Không    | Repo → **Settings → Secrets and variables → Actions → Variables** |

### 2.2. Đồng bộ nhiều máy

**Đã làm ngày 31/12/2026** cho dự án Firebase `so-boxing` (gói Spark, Firestore bản Standard đặt tại Singapore, đăng nhập bằng email và mật khẩu). Trang quản lý: [console.firebase.google.com/project/so-boxing](https://console.firebase.google.com/project/so-boxing).

Các bước dưới đây để dựng lại từ đầu khi cần. Làm một lần trên máy tính, dùng gói **Spark** miễn phí.

1. Vào [console.firebase.google.com](https://console.firebase.google.com), bấm **Add project** và tạo dự án. Không cần bật Google Analytics.
2. **Security → Authentication → Sign-in method**: bật **Email/password**, bấm **Save**.
3. **Databases & Storage → Firestore → Create database**: chọn bản Standard, vị trí `asia-southeast1` (Singapore), chọn **Production mode**, bấm **Create**.
4. Trong Firestore mở tab **Rules**, thay toàn bộ nội dung bằng file [`firestore.rules`](firestore.rules) của dự án, bấm **Publish**. Thiếu bước này đồng bộ sẽ báo "Firebase từ chối truy cập". GitHub không tự đưa quy tắc lên Firebase: **mỗi lần `firestore.rules` đổi phải làm lại bước này** (bản 1.1.0 thêm hai bảng `lessons` và `exercises`).
5. **Project settings → Your apps → Web (`</>`)**: đăng ký một ứng dụng, chép đoạn `const firebaseConfig = {…}`.

Trên điện thoại thứ nhất: **Cài đặt → Đồng bộ nhiều máy**, dán đoạn vừa chép, bấm **Kết nối**, nhập email và mật khẩu rồi bấm **Tạo tài khoản mới**.

Trên các máy khác: dán cùng mã kết nối (nút **Sao chép mã kết nối cho máy khác** ở máy thứ nhất), rồi **Đăng nhập** bằng cùng tài khoản.

**Không muốn dán mã trên từng máy?** Tạo biến `FIREBASE_CONFIG` trên GitHub, dán nguyên đoạn mã của bước 5 hoặc dạng JSON dưới đây, rồi chạy lại workflow. Khi đó mỗi máy chỉ cần đăng nhập:

```json
{ "apiKey": "…", "authDomain": "…", "projectId": "…", "appId": "…" }
```

Mã kết nối Firebase không phải mật khẩu và được phép công khai. Thứ bảo vệ dữ liệu là tài khoản đăng nhập và `firestore.rules`. Vì vậy đừng bỏ qua bước 4 và hãy đặt mật khẩu mạnh. Sau khi tạo xong tài khoản, hãy tắt việc tự đăng ký: **Authentication → Settings → User actions**, bỏ chọn **Enable create (sign-up)**, bấm **Save**. Dự án `so-boxing` đã tắt; muốn thêm tài khoản thì dùng **Authentication → Users → Add user**. Quên mật khẩu thì vào cùng trang đó, bấm **⋮** cạnh tài khoản → **Reset password**.

Hạn mức miễn phí của Firestore là 50.000 lượt đọc và 20.000 lượt ghi mỗi ngày, 1 GiB lưu trữ ([nguồn](https://firebase.google.com/docs/firestore/quotas)). Một lớp vài trăm học viên dùng rất ít so với mức này. Vượt hạn mức thì đồng bộ tạm dừng tới hôm sau, không phát sinh tiền.

### 2.3. Dữ liệu cất ở đâu trên máy

| Khoá                     | Nơi            | Nội dung                               |
| ------------------------ | -------------- | -------------------------------------- |
| `so-boxing`              | IndexedDB      | Toàn bộ dữ liệu và vị trí đồng bộ      |
| `so-boxing.firebase`     | localStorage   | Mã kết nối Firebase đã dán             |
| `so-boxing.income-month` | sessionStorage | Tháng đang xem ở màn hình Hoa hồng     |
| `firebaseLocalStorageDb` | IndexedDB      | Phiên đăng nhập, do Firebase quản lý   |
| `workbox-precache-…`     | Cache Storage  | File của ứng dụng để chạy khi mất mạng |

---

## 3. Tài liệu phát triển

### 3.1. Công nghệ

| Phần          | Dùng                                     | Lý do                                                                            |
| ------------- | ---------------------------------------- | -------------------------------------------------------------------------------- |
| Dạng ứng dụng | PWA                                      | Cách duy nhất cài lên cả iPhone lẫn Android mà không qua cửa hàng, không mất phí |
| Giao diện     | React 19, TypeScript (strict), CSS thuần | Phổ biến, dễ tìm người bảo trì                                                   |
| Build         | Vite, vite-plugin-pwa                    | Tạo service worker để chạy khi mất mạng                                          |
| Kho trong máy | Dexie (IndexedDB)                        | Có giao dịch, giao diện tự cập nhật khi dữ liệu đổi                              |
| Lược đồ       | Zod                                      | Một nơi khai báo cho cả kiểu dữ liệu lẫn kiểm tra dữ liệu ngoài                  |
| Đồng bộ       | Firebase Auth + Firestore                | Thời gian thực, miễn phí, không cần tự nuôi máy chủ                              |
| Kiểm thử      | Vitest, Playwright, Firebase Emulator    |                                                                                  |

### 3.2. Kiến trúc

```
            ┌────────────── điện thoại ──────────────┐
 người dùng │ features ─► data/repository ─► IndexedDB│
            │    ▲                              │     │
            │    └── AppData (tự cập nhật) ◄────┤     │
            │             domain (tính toán)    │     │
            │                          sync/engine ◄──┼──► Firestore ◄──► máy khác
            └─────────────────────────────────────────┘
```

Ba quy tắc giữ cho mã dễ bảo trì:

1. **Giao diện chỉ đọc từ IndexedDB**, không bao giờ chờ mạng. Đồng bộ chạy nền.
2. **`src/domain` là hàm thuần**: không React, không lưu trữ, không mạng. ESLint chặn việc import sai chiều.
3. **Mọi thao tác ghi đi qua `Repository`**, nơi gắn mốc thời gian và cờ chờ đồng bộ.

### 3.3. Cấu trúc thư mục

```
src/
  domain/       Nghiệp vụ: ngày tháng, lịch tập, hạn gói, hoa hồng, giáo án, lược đồ (schema.ts)
  data/         IndexedDB (db.ts), thao tác ghi (repository.ts), sao lưu (backup.ts)
  excel/        Đọc .xlsx (readXlsx), hiểu sổ khách hàng (parseWorkbook) và file giáo án
                (parseTraining), xuất file (exportWorkbook)
  sync/         Bộ máy đồng bộ (engine), nối Firestore (firestoreRemote), đăng nhập (session)
  features/     Màn hình: today, members, training, schedule, income, settings;
                AppData.tsx cấp dữ liệu
  ui/           Thành phần dùng chung: khung trang, ô nhập, hộp chọn, thông báo
  platform/     Việc riêng của điện thoại: cài đặt, chia sẻ file, gọi/Zalo/SMS
  styles/       app.css, gồm bảng màu sáng/tối ở đầu file
tests/
  unit/         Nghiệp vụ, giáo án, kho dữ liệu, Excel, đồng bộ với máy chủ giả
  e2e/          Luồng thật trên Chrome, gồm mất mạng và cập nhật phiên bản
  emulator/     Đồng bộ và quy tắc bảo mật với Firebase giả lập
firestore.rules Quy tắc bảo mật của máy chủ đồng bộ
```

### 3.4. Mô hình dữ liệu

Khai báo tại `src/domain/schema.ts`.

| Bảng         | Một bản ghi là                          | Trường chính                                                                        |
| ------------ | --------------------------------------- | ----------------------------------------------------------------------------------- |
| `members`    | Một học viên                            | `name`, `phone`, `birthday`, `schedule` (thứ → giờ), `starred`, `archived`          |
| `packages`   | Một lần đóng tiền                       | `memberId`, `paidOn`, `endOn`, `totalSessions`, `usedBefore`, `amount`, `discount`  |
| `revenues`   | Một dòng doanh thu                      | `month`, `payer`, `amount`, `rate`, `memberId?`, `packageId?`                       |
| `payrolls`   | Chốt hoa hồng một tháng                 | `id` = tháng, `workedDays/totalDays`, `adjustments[]`, `paid`                       |
| `attendance` | Một lượt có mặt                         | `id` = `<ngày>_<mã học viên>`, `date`, `memberId`                                   |
| `settings`   | Quy định của lớp (một dòng)             | `defaultRate`, `warnDays`, `warnSessions`, `shifts[]`, `weekFocus` (thứ → nội dung) |
| `lessons`    | Giáo án của một nội dung trong một tuần | `id` = `<tháng>_<tuần>_<nội dung>`, `month`, `week`, `focus`, `content`             |
| `exercises`  | Một mục trong thư viện                  | `kind`, `title`, `group`, `equipment`, `level`, `description`                       |

Mọi bản ghi có thêm `updatedAt` (lần sửa cuối), `deleted` (xoá mềm) và `dirty` (chưa đẩy lên máy chủ).

Ngày lưu dạng chuỗi `YYYY-MM-DD` theo giờ địa phương để không lệch múi giờ. Thứ đánh số kiểu Việt Nam: 2 là thứ hai, 8 là chủ nhật.

### 3.5. Quy tắc nghiệp vụ

- **Gói hiện tại** là lần đóng tiền mới nhất. Ngày hết hạn vẫn được tập.
- **Buổi còn lại** = tổng số buổi − buổi đã tập từ trước − số lần điểm danh kể từ ngày đóng tiền.
- **Sắp hết hạn**: còn ≤ 2 ngày hoặc ≤ 2 buổi, giống định dạng có điều kiện trong file Excel. Đổi được trong Cài đặt.
- **Gia hạn** khi còn hạn thì cộng nối tiếp hạn cũ; đã hết thì tính từ ngày đóng tiền.
- **Đóng tiền** tự tạo một dòng doanh thu cho tháng của ngày đóng. Sửa hoặc xoá lần đóng tiền thì dòng này đổi theo.
- **Thực nhận** = tổng (doanh thu × tỉ lệ) × (ngày làm ÷ ngày của tháng) + các khoản cộng/trừ. Hoàn tiền là doanh thu âm.
- **Xoá học viên** không xoá doanh thu, để hoa hồng các tháng cũ không đổi.
- **Xếp ca** theo giờ bắt đầu gần nhất, lệch tối đa 60 phút.
- **Tuần của giáo án** chạy từ thứ hai đến chủ nhật và thuộc về tháng chứa ngày **thứ tư** của tuần đó. Tuần 28/12–03/01 là tuần 5 tháng 12.
- **Giáo án của ngày** = nội dung ghi cho thứ đó trong Cài đặt + tuần chứa ngày đó.

### 3.6. Cách đọc file Excel

**Sổ khách hàng**: nhận diện sheet theo tiêu đề cột, không theo tên sheet.

| Trong file                                        | Ứng dụng hiểu là                                                  |
| ------------------------------------------------- | ----------------------------------------------------------------- |
| Dòng 1 có "Tên khách hàng"                        | Danh sách học viên                                                |
| Dòng 2 có "Tỉ lệ HH", dòng 1 là "T12"             | Khối hoa hồng của một tháng; năm suy ra từ lần đóng tiền gần nhất |
| Dòng 2 là "Học viên, T2, T3…"                     | Bảng ca; giờ lấy từ tên sheet, ví dụ "Ca tối 19h- 20h15"          |
| Tên tô xám / tô vàng                              | Đã nghỉ / đánh dấu sao                                            |
| "T2 4 6 17h30", "Full tuần 17h30", "T2 7h CN 19h" | Lịch theo thứ và giờ; không hiểu được thì giữ làm ghi chú         |
| Công thức `(31-16)/31` dưới dòng tổng             | Ngày công 15/31                                                   |
| Số gõ tay dưới dòng tổng, chữ "Đã tt"             | Khoản cộng/trừ, đã nhận tiền                                      |

**File giáo án**: tên sheet chỉ dùng để phân biệt tập cặp 2 với 3, bảng sức mạnh và bảng giãn.

| Trong file                                                                                                             | Ứng dụng hiểu là                                                                                                  |
| ---------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Khối ba cột "Tuần-Tháng, Nội dung, Mô tả"                                                                              | Giáo án một tuần; "T4- tháng 12" là tuần 4 tháng 12. Khối bên trái mới hơn khối bên phải; năm suy ra từ ngày nhập |
| Hai khối ghi cùng một tuần                                                                                             | Khối bên trái được tính là tuần kế tiếp nếu tuần đó còn trống, và báo ở **Chỗ cần xem lại**                       |
| Ô "Nội dung" để trống                                                                                                  | Lấy theo dòng tương ứng của các tuần khác                                                                         |
| Cột "Technical" / "Mô phỏng"                                                                                           | Technique / Combo                                                                                                 |
| Cột "Bài tập, Phương pháp tập, Độ khó"                                                                                 | Tập cặp 2 hoặc 3                                                                                                  |
| Sheet có tên "…sức mạnh…"                                                                                              | Bảng nhóm cơ × dụng cụ, mỗi ô một bài                                                                             |
| Sheet có tên "Giãn…"                                                                                                   | Động tác giãn; chữ trong ngoặc là vùng được giãn                                                                  |
| "Học viên", "HLV", "Ngày thường", "Kỹ thuật", "Chú ý khi cho học viên đấu tập", bảng "Tuần / Nội dung" của lớp trẻ con | Ghi chú                                                                                                           |

Mã bản ghi được tính từ nội dung, nên nhập cùng một file trên hai máy không sinh bản trùng.

### 3.7. Đồng bộ và xử lý xung đột

- Máy chủ giữ `users/{uid}/records/{bảng}__{mã}`. Mỗi tài khoản chỉ thấy nhánh của mình.
- Mỗi máy nhận thay đổi từ mốc `syncedAt` cuối cùng đã thấy, sau đó mới đẩy các bản ghi `dirty`.
- Hai máy sửa cùng một bản ghi: **lần sửa sau thắng**. Quy tắc này được kiểm tra cả ở ứng dụng lẫn `firestore.rules`.
- Dữ liệu nhập từ Excel mang mốc thời gian nhỏ nhất, nên không bao giờ đè lên chỉnh sửa thật.
- Mất mạng thì thay đổi nằm chờ trong máy, có mạng lại tự gửi.

### 3.8. Khi cần sửa

| Muốn                         | Sửa ở                                                                                                                                                                                                                                    |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Thêm một trường cho học viên | `schema.ts` (đặt `.default()`), thêm bước `version().upgrade()` trong `db.ts` cho dữ liệu cũ → `MemberFormPage.tsx` → xuất/nhập Excel                                                                                                    |
| Thêm một bảng                | `schema.ts` → tăng `version()` trong `db.ts` và xoá `SYNC_CURSOR_KEY` để đọc lại máy chủ từ đầu → `backup.ts` (để `.optional()`) → danh sách bảng trong `firestore.rules`, rồi **đăng lại quy tắc** (mục 2.2, bước 4) trước khi xuất bản |
| Đổi màu, cỡ chữ              | Đầu file `src/styles/app.css`                                                                                                                                                                                                            |
| Đổi biểu tượng               | `public/favicon.svg` rồi `npm run icons`                                                                                                                                                                                                 |
| Đổi tên ứng dụng             | `manifest` trong `vite.config.ts` và `index.html`                                                                                                                                                                                        |

Đừng đưa dữ liệu khách thật vào repo. `.gitignore` đã chặn `.xlsx`, `.csv` và file sao lưu; kiểm thử chỉ dùng tên và số điện thoại giả.

---

## 4. Cách build và xuất bản

### Chạy trên máy tính

Cần [Node.js](https://nodejs.org) 22.12 trở lên. Chạy kiểm thử trình duyệt cần có Google Chrome.

```bash
git clone https://github.com/phongtran1403/quan-ly-boxing.git
cd quan-ly-boxing
npm install
npm run dev
```

| Lệnh                | Việc                                                |
| ------------------- | --------------------------------------------------- |
| `npm run dev`       | Chạy bản phát triển, sửa mã là thấy ngay            |
| `npm run build`     | Kiểm tra kiểu và build ra thư mục `dist/`           |
| `npm run preview`   | Chạy thử bản build tại `http://localhost:4173`      |
| `npm run check`     | Kiểu, ESLint, định dạng và kiểm thử nghiệp vụ       |
| `npm run test:e2e`  | Kiểm thử trên Chrome                                |
| `npm run test:sync` | Kiểm thử đồng bộ với Firebase giả lập (cần Java 25) |
| `npm run format`    | Tự định dạng mã                                     |

Trên Windows, nếu thư mục dự án có đường dẫn quá dài (khoảng 170 ký tự trở lên), kiểm thử tải file có thể báo `download.path: canceled`. Khi đó chạy `npm run test:e2e -- --output C:/tam`.

Biến môi trường khi build, đều tuỳ chọn: `BASE_PATH` là đường dẫn con (GitHub Pages dùng `/quan-ly-boxing/`), `VITE_FIREBASE_CONFIG` là mã kết nối gắn sẵn.

### Xuất bản

Đẩy mã lên nhánh `main` là xong. GitHub Actions chạy đủ ba nhóm kiểm thử; đạt hết mới xuất bản lên GitHub Pages. Điện thoại đã cài sẽ hiện thông báo **Có phiên bản mới**, bấm **Cập nhật** là đổi bản, dữ liệu giữ nguyên.

Thiết lập một lần cho repo mới: **Settings → Pages → Build and deployment → Source: GitHub Actions**. Với tài khoản GitHub miễn phí, Pages cần repo ở chế độ công khai.

Khi phát hành, tăng `version` trong `package.json`; số này hiện ở cuối màn hình Cài đặt.

### Chuyển sang nơi chạy khác

`dist/` là trang tĩnh, đặt được ở bất kỳ nơi nào có HTTPS (Cloudflare Pages, Netlify, Firebase Hosting…). Nếu đặt ở gốc tên miền thì không cần `BASE_PATH`. Đổi địa chỉ nghĩa là điện thoại coi như ứng dụng mới: hãy tạo bản sao lưu ở địa chỉ cũ rồi khôi phục ở địa chỉ mới, hoặc bật đồng bộ trước khi chuyển.
