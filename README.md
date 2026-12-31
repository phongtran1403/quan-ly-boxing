# Sổ Boxing

Ứng dụng điện thoại quản lý lớp boxing: gói tập, vé tích, điểm danh, giáo án, bài tập, lịch ca, hoa hồng của từng huấn luyện viên (HLV). Thay cho hai file Excel "Quản lý khách hàng boxing" và "Boxing", và đọc được chính hai file đó.

- **Miễn phí hoàn toàn**: mã nguồn, nơi chạy (GitHub Pages), đồng bộ (Firebase gói Spark) và bản ghi Google Sheets đều không mất phí và không cần thẻ.
- **Chạy trên iPhone và Android**, cài thẳng từ trình duyệt, không qua App Store hay CH Play.
- **Nhiều người cùng dùng**: quản trị và từng HLV có tài khoản riêng, mỗi người chỉ làm được những việc được cho phép.
- **Mất mạng vẫn dùng được**: dữ liệu nằm trong máy.
- **Luôn cập nhật**: mọi máy thấy thay đổi của nhau gần như tức thì; 02:00 mỗi đêm số liệu được ghi thêm vào Google Sheets; ứng dụng tự báo khi có phiên bản mới.

Đây là tài liệu duy nhất của dự án, gồm bốn phần:

1. [Cài và dùng](#1-cài-và-dùng)
2. [Các nơi cài đặt và cấu hình](#2-các-nơi-cài-đặt-và-cấu-hình)
3. [Tài liệu phát triển](#3-tài-liệu-phát-triển)
4. [Cách build và xuất bản](#4-cách-build-và-xuất-bản)

---

## 1. Cài và dùng

Địa chỉ ứng dụng: **https://phongtran1403.github.io/quan-ly-boxing/**

### Cài vào máy

| Máy     | Cách cài                                                                                                                                                                                                                                                                                                                |
| ------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| iPhone  | Mở địa chỉ trên bằng **Safari** → nút **Chia sẻ** → **Thêm vào Màn hình chính** → **Thêm**. Từ iOS 26, nút **Chia sẻ** nằm trong **⋯**; còn **Thêm vào Màn hình chính** thì bấm nút cuối cùng ở góc dưới bên phải (**Xem thêm** hoặc **Thêm**) mới hiện ra. Sau đó mở Sổ Boxing từ màn hình chính rồi mới nhập dữ liệu. |
| Android | Mở địa chỉ trên bằng **Chrome** → **Cài đặt → Cài Sổ Boxing** trong ứng dụng, hoặc nút **⋮** → **Thêm vào Màn hình chính** → **Cài đặt**.                                                                                                                                                                               |

**Cài đặt** mở bằng nút bánh răng ở góc trên màn hình **Hôm nay**.

> Trên iPhone, trang mở trong Safari và ứng dụng ngoài màn hình chính cất dữ liệu ở hai nơi riêng. Hãy luôn dùng ứng dụng ngoài màn hình chính.

### Đăng nhập

- **Chủ phòng tập**, lần đầu tiên: điền email và mật khẩu mới, mở **Chưa có tài khoản?**, bấm **Tạo tài khoản chủ phòng tập**. Tài khoản đăng nhập đầu tiên trở thành chủ, sau đó không ai nhận lại được.
- **HLV**: đăng nhập bằng email và mật khẩu mà quản trị gửi cho. Quên thì bấm **Quên mật khẩu**. Bàn phím tiếng Việt hay tự thêm dấu vào email (gõ `example` ra `ẽample`); ứng dụng sẽ nhắc để sửa.
- **Dùng một mình**: bấm **Dùng riêng trên máy này**, không cần tài khoản. Khi đó dữ liệu chỉ có trên máy đó.

### Đưa dữ liệu Excel vào

1. Lưu file `.xlsx` vào điện thoại (từ Google Trang tính: **Tệp → Tải xuống → Microsoft Excel**).
2. Trong ứng dụng: **Cài đặt → Dữ liệu và sao lưu → Nhập từ Excel → Chọn file Excel**.
3. Đối chiếu các con số và đọc mục **Chỗ cần xem lại**, rồi bấm **Nhập vào sổ**.

Sổ khách hàng và file giáo án nhập ở cùng một chỗ, ứng dụng tự nhận ra loại file. File Excel chỉ được đọc trên máy. Nếu đã bật đồng bộ, dữ liệu nhập vào sẽ lên Firebase của bạn như mọi dữ liệu khác. Nhập lại lần nữa chỉ thêm dòng mới, không đè lên những gì đã sửa trong ứng dụng.

### Năm màn hình

| Màn hình      | Dùng để                                                                                                                                 |
| ------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| **Hôm nay**   | Khoản chờ bạn duyệt, giáo án của ngày, điểm danh theo ca bằng một chạm, xem ai cần đóng tiền, nhắc qua Zalo, sinh nhật trong 7 ngày tới |
| **Học viên**  | Tìm theo tên không dấu hoặc số điện thoại, xem hồ sơ và vé tích, gia hạn, cộng ngày hàng loạt                                           |
| **Giáo án**   | Giáo án từng tuần và thư viện bài tập                                                                                                   |
| **Lịch tuần** | Bảng từng ca, tổng số người theo thứ                                                                                                    |
| **Hoa hồng**  | Sổ từng tháng của từng HLV: doanh thu, ngày công, khoản chi, khoản trừ, xác nhận đã nhận tiền                                           |

**Cài đặt** mở bằng nút bánh răng ở **Hôm nay**, gồm: Tài khoản, HLV và phân quyền, Ca tập và quy định, Google Sheets, Dữ liệu và sao lưu. HLV chỉ thấy phần Tài khoản.

### Vé tích

Dành cho khách mua theo buổi, đi ngày nào tính ngày đó. Khi ghi đóng tiền, chọn **Vé tích** và số buổi. Mỗi lần khách đến, bấm **Tích hôm nay** trong hồ sơ hoặc chạm vào tên ở màn hình **Hôm nay** (người còn vé luôn có mặt trong nhóm **Vé tích**, dù ngày đó không có lịch). Quên tích thì mở lịch **Ngày đã tập** trong hồ sơ, chạm vào đúng ngày.

### Cộng ngày hàng loạt

Nghỉ lễ 4 ngày thì vào **Học viên → Cộng ngày hàng loạt**, ghi số ngày và lý do, bỏ chọn những người không được cộng rồi bấm **Cộng**. Ngày kết thúc của từng người dời đúng số ngày đó. Bấm nhầm thì bấm **Bỏ** ở **Các lần đã cộng**, cả lượt trở lại như cũ.

### HLV và phân quyền

Quản trị vào **Cài đặt → HLV và phân quyền → Thêm HLV**, đặt tên, rồi tạo tài khoản: nhập email của HLV, tự đặt mật khẩu không dấu, bật những việc HLV được làm. Bấm **Chép lời mời** để gửi địa chỉ ứng dụng qua Zalo.

| Quyền                   | Mặc định | HLV làm được gì                                                                                          |
| ----------------------- | -------- | -------------------------------------------------------------------------------------------------------- |
| _(luôn có)_             | Có       | Xem học viên, lịch, giáo án, sổ hoa hồng của mình; ghi khoản chi, duyệt khoản trừ, xác nhận đã nhận tiền |
| Điểm danh, tích vé      | Bật      | Đánh dấu ai có mặt                                                                                       |
| Cộng ngày hàng loạt     | Bật      | Dời ngày kết thúc khi nghỉ lễ                                                                            |
| Soạn giáo án, bài tập   | Bật      | Thêm, sửa, xoá                                                                                           |
| Thêm, sửa học viên      | Tắt      | Hồ sơ, số điện thoại, lịch tập                                                                           |
| Ghi đóng tiền, gia hạn  | Tắt      | Hoa hồng tính cho chính HLV đó, theo tỉ lệ quản trị đặt                                                  |
| Toàn quyền như quản trị | Tắt      | Mọi thứ, kể cả hoa hồng của HLV khác và phân quyền                                                       |

Đổi quyền có hiệu lực ngay trên máy của HLV. **Cho nghỉ dạy và khoá tài khoản** thì máy của HLV mất dữ liệu phòng tập ở lần mở có mạng kế tiếp; sổ hoa hồng cũ vẫn còn.

### Hoa hồng, khoản chi, khoản trừ

1. **Mỗi khoản thu thuộc một HLV.** Lúc ghi đóng tiền, quản trị chọn **Hoa hồng của** ai và tỉ lệ bao nhiêu.
2. **Khoản chi**: HLV bỏ tiền mua đồ cho phòng tập thì tự ghi và **Gửi duyệt**. Quản trị duyệt mới được cộng vào tiền cuối tháng.
3. **Khoản trừ** (ví dụ đi Sapa 1 triệu): quản trị ghi, HLV duyệt mới bị trừ. HLV chưa có tài khoản thì quản trị ghi là tính luôn.
4. **Đã nhận tiền hoa hồng**: HLV tích khi đã cầm tiền, có hỏi lại cho chắc. Tích rồi thì mọi số liệu của tháng bị khoá với tất cả mọi người, kể cả quản trị. Muốn sửa thì quản trị tắt đi, sửa xong HLV xác nhận lại.
5. Khoản được duyệt sau khi tháng đã khoá tự tính vào tháng gần nhất còn mở.

### Giáo án và bài tập

- **Giáo án tuần**: mỗi tuần có một bản cho từng nội dung (Sức mạnh, Tốc độ, Kỹ thuật). Màn hình **Hôm nay** mở sẵn bản của ngày đang xem; chưa soạn thì bấm vào để soạn.
- **Soạn giáo án**: gõ chữ tự do. Đầu dòng gõ `*` để mở phần mới, `-` hoặc `1.` cho từng bài, `+` cho ý con. Nút **Chèn bài từ thư viện** thêm bài có sẵn vào cuối.
- **Dùng lại cho tuần khác**: chép một giáo án cũ sang tuần trống gần nhất rồi sửa tiếp.
- **Thư viện bài tập**: Technique, Combo, Tập cặp 2, Tập cặp 3, Sức mạnh, Giãn cặp và Ghi chú (khung buổi tập, lưu ý đấu tập, lớp trẻ con). Tìm không cần gõ dấu, lọc theo độ khó hoặc dụng cụ.

### Bản ghi Google Sheets lúc 02:00

Mỗi đêm số liệu mới nhất được ghi vào hai file Google Sheets đã chọn, ở các tab riêng tên bắt đầu bằng **App -**. Những tab có sẵn trong file không bao giờ bị sửa.

| File       | Các tab                                                                                                                |
| ---------- | ---------------------------------------------------------------------------------------------------------------------- |
| Khách hàng | App - Danh sách học viên, App - Doanh thu từng tháng, App - Tổng kết hoa hồng, App - Chi và khoản trừ, App - Điểm danh |
| Bài tập    | App - Giáo án, App - Thư viện bài tập                                                                                  |

- Đây là bản ghi **một chiều**, từ ứng dụng sang Google Sheets. Sửa trong các tab **App -** sẽ mất ở lần ghi sau; muốn sửa thì sửa trong ứng dụng.
- Google chạy lịch trong khoảng 01:45–02:15, không đúng từng phút.
- Tab điểm danh giữ 12 tháng gần nhất.
- Xem lần ghi gần nhất ở **Cài đặt → Google Sheets**. Cách cài ở mục 2.3.

### Giữ an toàn dữ liệu

Khi **chưa** đăng nhập, dữ liệu chỉ có trên một máy: mất máy hoặc gỡ ứng dụng là mất dữ liệu. Hãy dùng tài khoản (mục 2.2), hoặc định kỳ bấm **Cài đặt → Dữ liệu và sao lưu → Tạo bản sao lưu** và gửi file đó cho chính mình.

---

## 2. Các nơi cài đặt và cấu hình

### 2.1. Tổng quan

| Nơi                                | Vai trò                                         | Bắt buộc | Cấu hình ở đâu                                                    |
| ---------------------------------- | ----------------------------------------------- | -------- | ----------------------------------------------------------------- |
| Điện thoại                         | Chạy ứng dụng, giữ dữ liệu (IndexedDB)          | Có       | Màn hình **Cài đặt** trong ứng dụng                               |
| GitHub repo                        | Giữ mã nguồn (**không** giữ dữ liệu khách)      | Có       | Repo `quan-ly-boxing`                                             |
| GitHub Actions                     | Tự kiểm tra và build mỗi lần đẩy mã             | Có       | `.github/workflows/ci.yml`                                        |
| GitHub Pages                       | Địa chỉ để cài và cập nhật ứng dụng             | Có       | Repo → **Settings → Pages → Source: GitHub Actions**              |
| Firebase Authentication            | Tài khoản của quản trị và HLV                   | Không    | Firebase console, mục 2.2                                         |
| Firebase Firestore                 | Bản dữ liệu chung giữa các máy                  | Không    | Firebase console + `firestore.rules`                              |
| Google Apps Script                 | Ghi số liệu vào Google Sheets lúc 02:00         | Không    | [script.google.com](https://script.google.com), mục 2.3           |
| Biến `FIREBASE_CONFIG` trên GitHub | Gắn sẵn mã kết nối để máy mới chỉ cần đăng nhập | Không    | Repo → **Settings → Secrets and variables → Actions → Variables** |

### 2.2. Tài khoản và đồng bộ (Firebase)

Dự án Firebase đang dùng là `so-boxing`, lập ngày 31/12/2026: gói Spark, Firestore bản Standard đặt tại Singapore, đăng nhập bằng email và mật khẩu. Trang quản lý: [console.firebase.google.com/project/so-boxing](https://console.firebase.google.com/project/so-boxing).

Các bước dưới đây để dựng lại từ đầu khi cần. Làm một lần trên máy tính, dùng gói **Spark** miễn phí.

1. Vào [console.firebase.google.com](https://console.firebase.google.com), bấm **Add project** và tạo dự án. Không cần bật Google Analytics.
2. **Security → Authentication → Sign-in method**: bật **Email/password**, bấm **Save**.
3. **Databases & Storage → Firestore → Create database**: chọn bản Standard, vị trí `asia-southeast1` (Singapore), chọn **Production mode**, bấm **Create**.
4. Trong Firestore mở tab **Rules**, thay toàn bộ nội dung bằng file [`firestore.rules`](firestore.rules) của dự án, bấm **Publish**. Thiếu bước này đồng bộ sẽ báo "Firebase từ chối truy cập".
5. **Project settings → Your apps → Web (`</>`)**: đăng ký một ứng dụng, chép đoạn `const firebaseConfig = {…}`.
6. Trên GitHub tạo biến `FIREBASE_CONFIG` (mục 2.1), dán nguyên đoạn mã vừa chép hoặc dạng JSON dưới đây, rồi chạy lại workflow. Từ đó mọi máy chỉ cần đăng nhập.
7. Mở ứng dụng và **tạo tài khoản chủ phòng tập ngay**, vì tài khoản đăng nhập đầu tiên sẽ là chủ.

```json
{ "apiKey": "…", "authDomain": "…", "projectId": "…", "appId": "…" }
```

Không tạo biến ở bước 6 thì dán đoạn mã đó vào **Cài đặt → Tài khoản** trên từng máy.

**Quy tắc bảo mật phải đăng bằng tay.** GitHub không tự đưa `firestore.rules` lên Firebase: mỗi lần file này đổi phải làm lại bước 4 **trước khi** xuất bản ứng dụng. Bản 2.0 đổi toàn bộ quy tắc; bản 1.x không ghi được nữa sau khi đăng, thay đổi chưa gửi nằm chờ trong máy và tự lên khi ứng dụng được cập nhật.

**Vì sao mã kết nối được để công khai?** Nó không phải mật khẩu. Thứ bảo vệ dữ liệu là tài khoản đăng nhập và `firestore.rules`: người lạ tự đăng ký được tài khoản nhưng không đọc, không ghi được gì cho tới khi quản trị cấp quyền.

**Tự đăng ký** (**Authentication → Settings → User actions → Enable create (sign-up)**) cần bật để quản trị tạo được tài khoản HLV ngay trong ứng dụng. Nếu muốn tắt hẳn thì tạo đăng nhập ở **Authentication → Users → Add user**, rồi vào ứng dụng tạo tài khoản HLV với đúng email và mật khẩu đó để gắn quyền.

Hạn mức miễn phí của Firestore là 50.000 lượt đọc và 20.000 lượt ghi mỗi ngày, 1 GiB lưu trữ ([nguồn](https://firebase.google.com/docs/firestore/quotas)). Một lớp vài trăm học viên dùng rất ít so với mức này. Vượt hạn mức thì đồng bộ tạm dừng tới hôm sau, không phát sinh tiền.

### 2.3. Ghi vào Google Sheets lúc 02:00

Firebase gói miễn phí không chạy được việc theo giờ, nên việc này do một đoạn Google Apps Script trong chính tài khoản Google của bạn làm. Cài một lần trên máy tính, bằng tài khoản Google vừa là chủ dự án Firebase vừa sửa được hai file Google Sheets.

1. Trong ứng dụng mở **Cài đặt → Google Sheets**, dán liên kết hai file, bấm **Lưu**.
2. Mở [script.new](https://script.new), xoá hết chữ có sẵn. Trong ứng dụng bấm **Chép mã**, rồi dán vào.
3. Vào **Cài đặt dự án** (bánh răng), bật **Hiển thị tệp kê khai "appsscript.json"**. Quay lại trang mã, mở `appsscript.json`, trong ứng dụng bấm **Chép quyền**, rồi dán đè lên.
4. Bấm **Lưu**, chọn hàm `caiDat`, bấm **Chạy**. Google hỏi quyền thì bấm **Xem lại quyền**, chọn đúng tài khoản nếu được hỏi.
5. Trang "Google chưa xác minh ứng dụng này" hiện ra vì đoạn mã là của riêng bạn. Bấm dòng chữ đỏ **Truy cập … (không an toàn)**; nút xanh **Quay lại trang an toàn** là nút thoát ra. Trang sau bấm **Chọn tất cả**, kéo xuống bấm **Tiếp tục**. Nếu nhật ký báo chưa có quyền thì bấm **Chạy** lại lần nữa.

Hàm `caiDat` đặt lịch 02:00 (giờ Việt Nam) và ghi thử ngay một lần. Chạy lại bao nhiêu lần cũng chỉ có một lịch.

| Quyền đoạn mã xin         | Để làm gì                                |
| ------------------------- | ---------------------------------------- |
| `datastore`               | Đọc dữ liệu của phòng tập trên Firestore |
| `spreadsheets`            | Ghi vào hai file Google Sheets           |
| `script.external_request` | Gọi tới máy chủ Firestore                |
| `script.scriptapp`        | Đặt lịch chạy hằng đêm                   |

Đoạn mã không tự đổi theo ứng dụng. Khi bản mới có thêm cột hoặc đổi cách đếm buổi, hãy chép mã, dán lại (bước 2), lưu rồi chạy `caiDat`. Mã nguồn của phần này ở thư mục `apps-script/`, dùng chung `domain/membership.ts` và `reports/tables.ts` với ứng dụng.

### 2.4. Dữ liệu cất ở đâu trên máy

| Khoá                     | Nơi            | Nội dung                                          |
| ------------------------ | -------------- | ------------------------------------------------- |
| `so-boxing`              | IndexedDB      | Toàn bộ dữ liệu, quyền của tài khoản, mốc đồng bộ |
| `so-boxing.firebase`     | localStorage   | Mã kết nối Firebase đã dán                        |
| `so-boxing.local-only`   | localStorage   | Đã chọn dùng riêng, không cần tài khoản           |
| `so-boxing.income-month` | sessionStorage | Tháng đang xem ở màn hình Hoa hồng                |
| `so-boxing.income-coach` | sessionStorage | HLV đang xem ở màn hình Hoa hồng                  |
| `firebaseLocalStorageDb` | IndexedDB      | Phiên đăng nhập, do Firebase quản lý              |
| `workbox-precache-…`     | Cache Storage  | File của ứng dụng để chạy khi mất mạng            |

---

## 3. Tài liệu phát triển

### 3.1. Công nghệ

| Phần          | Dùng                                          | Lý do                                                                            |
| ------------- | --------------------------------------------- | -------------------------------------------------------------------------------- |
| Dạng ứng dụng | PWA                                           | Cách duy nhất cài lên cả iPhone lẫn Android mà không qua cửa hàng, không mất phí |
| Giao diện     | React 19, TypeScript (strict), CSS thuần      | Phổ biến, dễ tìm người bảo trì                                                   |
| Build         | Vite, vite-plugin-pwa                         | Tạo service worker để chạy khi mất mạng                                          |
| Kho trong máy | Dexie (IndexedDB)                             | Có giao dịch, giao diện tự cập nhật khi dữ liệu đổi                              |
| Lược đồ       | Zod                                           | Một nơi khai báo cho cả kiểu dữ liệu lẫn kiểm tra dữ liệu ngoài                  |
| Đồng bộ       | Firebase Auth + Firestore                     | Thời gian thực, miễn phí, không cần tự nuôi máy chủ                              |
| Việc theo giờ | Google Apps Script                            | Chạy được theo lịch mà không mất phí, có sẵn quyền ghi Google Sheets             |
| Kiểm thử      | Vitest, Playwright, Firebase Emulator, Appium | Chạy được cả trên iOS và Android ảo, máy của GitHub cho dùng miễn phí            |

### 3.2. Kiến trúc

```
            ┌────────────── điện thoại ──────────────┐
 người dùng │ features ─► data/repository ─► IndexedDB│
            │    ▲                              │     │
            │    └── AppData (tự cập nhật) ◄────┤     │
            │             domain (tính toán)    │     │
            │                          sync/engine ◄──┼──► Firestore ◄──► máy khác
            └─────────────────────────────────────────┘        │
                                    02:00: Apps Script ◄───────┘
                                    (domain + reports) ──► Google Sheets
```

Bốn quy tắc giữ cho mã dễ bảo trì:

1. **Giao diện chỉ đọc từ IndexedDB**, không bao giờ chờ mạng. Đồng bộ chạy nền.
2. **`src/domain` là hàm thuần**: không React, không lưu trữ, không mạng. ESLint chặn việc import sai chiều.
3. **Mọi thao tác ghi đi qua `Repository`**, nơi gắn mốc thời gian, cờ chờ đồng bộ và chặn sửa tháng đã khoá.
4. **Quyền được kiểm tra hai lần**: `domain/access.ts` để ẩn nút không dùng được, `firestore.rules` để máy chủ từ chối thật. Đổi một bên phải đổi bên kia.

### 3.3. Cấu trúc thư mục

```
src/
  domain/       Nghiệp vụ: ngày tháng, lịch tập, vé tích, cộng ngày, hoa hồng, giáo án,
                quyền (access.ts), lược đồ (schema.ts), giá trị mặc định (defaults.ts)
  data/         IndexedDB (db.ts), thao tác ghi (repository.ts), sao lưu (backup.ts),
                đổi tài khoản trên máy (account.ts), chuyển dữ liệu bản 1.x (legacy.ts)
  reports/      Các bảng số liệu dùng chung cho file Excel xuất ra và Google Sheets
  excel/        Đọc .xlsx (readXlsx), hiểu sổ khách hàng (parseWorkbook) và file giáo án
                (parseTraining), xuất file (exportWorkbook)
  sync/         Bộ máy đồng bộ (engine), nối Firestore (firestoreRemote), tài khoản và quyền
                (backend, firebaseBackend), vòng đời đăng nhập (session)
  features/     Màn hình: account, today, members, training, schedule, income, settings;
                AppData.tsx cấp dữ liệu và quyền
  ui/           Thành phần dùng chung: khung trang, ô nhập, hộp chọn, thông báo
  platform/     Việc riêng của điện thoại: cài đặt, chia sẻ file, gọi/Zalo/SMS
  styles/       app.css, gồm bảng màu sáng/tối ở đầu file
apps-script/    Mã ghi Google Sheets lúc 02:00; plugin.ts đóng gói để ứng dụng đưa ra cho chép
tests/          Bộ test case, xem mục 3.8
  unit/         Nghiệp vụ, giáo án, kho dữ liệu, Excel, Apps Script, đồng bộ với máy chủ giả
  e2e/          Từng màn hình trên một máy, gồm mất mạng và cập nhật phiên bản
  emulator/     Với Firebase giả lập: quy tắc bảo mật, quản trị và HLV trên hai máy
  phones/       Cài và dùng trên iPhone ảo, Android ảo
  manual.ts     Những case phải cầm điện thoại thật
  report.ts     Dựng bảng test case và kết quả thành file Excel
firestore.rules Quy tắc bảo mật của máy chủ đồng bộ
```

### 3.4. Mô hình dữ liệu

Khai báo tại `src/domain/schema.ts`.

| Bảng          | Một bản ghi là                           | Trường chính                                                                                       |
| ------------- | ---------------------------------------- | -------------------------------------------------------------------------------------------------- |
| `coaches`     | Một HLV                                  | `name`, `archived`; người đầu tiên có mã `hlv-1`                                                   |
| `members`     | Một học viên                             | `name`, `phone`, `birthday`, `schedule` (thứ → giờ), `starred`, `archived`                         |
| `packages`    | Một lần đóng tiền, theo hạn hoặc vé tích | `memberId`, `paidOn`, `endOn`, `totalSessions`, `usedBefore`, `amount`, `discount`, `extensions[]` |
| `revenues`    | Một dòng doanh thu của một HLV           | `coachId`, `month`, `payer`, `amount`, `rate`, `memberId?`, `packageId?`                           |
| `payrolls`    | Chốt hoa hồng một tháng của một HLV      | `id` = `<tháng>_<HLV>`, `workedDays/totalDays`, `paid`, `paidOn`, `paidAmount`                     |
| `adjustments` | Một khoản chi, khoản trừ, cộng thêm      | `coachId`, `month`, `kind`, `label`, `amount`, `status` (chờ duyệt, đã duyệt, từ chối)             |
| `attendance`  | Một lượt có mặt, cũng là một dấu trên vé | `id` = `<ngày>_<mã học viên>`, `date`, `memberId`                                                  |
| `settings`    | Quy định của lớp (một dòng)              | `defaultRate`, `warnDays`, `warnSessions`, `shifts[]`, `weekFocus` (thứ → nội dung), `sheets`      |
| `lessons`     | Giáo án của một nội dung trong một tuần  | `id` = `<tháng>_<tuần>_<nội dung>`, `month`, `week`, `focus`, `content`                            |
| `exercises`   | Một mục trong thư viện                   | `kind`, `title`, `group`, `equipment`, `level`, `description`                                      |

Mọi bản ghi có thêm `updatedAt` (lần sửa cuối), `deleted` (xoá mềm) và `dirty` (chưa đẩy lên máy chủ).

Ngày lưu dạng chuỗi `YYYY-MM-DD` theo giờ địa phương để không lệch múi giờ. Thứ đánh số kiểu Việt Nam: 2 là thứ hai, 8 là chủ nhật.

### 3.5. Quy tắc nghiệp vụ

- **Gói hiện tại** là lần đóng tiền mới nhất. Ngày hết hạn vẫn được tập.
- **Buổi còn lại** của vé = tổng số buổi − buổi đã tập từ trước − số ngày đã tích kể từ ngày đóng tiền. Tập buổi cuối của vé cũ rồi mua vé mới ngay hôm đó thì vé mới đếm từ hôm sau (`countFrom`), để một buổi không bị trừ hai lần.
- **Sắp hết hạn**: còn ≤ 2 ngày hoặc ≤ 2 buổi, giống định dạng có điều kiện trong file Excel. Đổi được trong Cài đặt.
- **Gia hạn** khi còn hạn thì cộng nối tiếp hạn cũ; đã hết thì tính từ ngày đóng tiền.
- **Cộng ngày hàng loạt** dời `endOn` và ghi lại lượt cộng trong `extensions`; bỏ lượt thì trừ lại đúng số ngày đó. Người không có ngày kết thúc thì không cần cộng.
- **Đóng tiền** tự tạo một dòng doanh thu cho HLV được chọn, vào tháng của ngày đóng. Sửa hoặc xoá lần đóng tiền thì dòng này đổi theo, trừ khi tháng đã khoá.
- **Tiền HLV nhận** = tổng (doanh thu × tỉ lệ) × (ngày làm ÷ ngày của tháng) + khoản chi đã duyệt + cộng thêm − khoản trừ đã duyệt. Hoàn tiền là doanh thu âm.
- **Ai duyệt**: khoản chi do quản trị, khoản trừ do chính HLV. HLV chưa có tài khoản thì quản trị trả lời và xác nhận nhận tiền thay.
- **Tháng đã nhận tiền** bị khoá: không thêm, sửa, xoá khoản thu, ngày công hay khoản đã duyệt. Khoản mới của tháng khoá dồn sang tháng gần nhất còn mở.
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

### 3.7. Đồng bộ, quyền và xử lý xung đột

Dữ liệu trên Firestore:

| Đường dẫn                            | Nội dung                                              | Ai đọc                | Ai ghi                                    |
| ------------------------------------ | ----------------------------------------------------- | --------------------- | ----------------------------------------- |
| `gym/main`                           | Chủ phòng tập là tài khoản nào                        | Người đã đăng nhập    | Tài khoản đầu tiên, một lần               |
| `accounts/{uid}`                     | HLV, quyền và tỉ lệ của từng tài khoản                | Chính chủ, quản trị   | Quản trị                                  |
| `records/{bảng}__{mã}`               | Học viên, gói tập, điểm danh, giáo án, cài đặt, HLV   | Mọi tài khoản đang mở | Theo từng quyền                           |
| `ledgers/{HLV}/records/{bảng}__{mã}` | Doanh thu, chốt tháng, khoản chi và khoản trừ của HLV | HLV đó, quản trị      | Quản trị; HLV trong phạm vi nêu ở mục 3.5 |
| `gym/sheets`                         | Kết quả lần ghi Google Sheets gần nhất                | Quản trị              | Apps Script, bằng quyền chủ dự án         |
| `users/{uid}/records`                | Dữ liệu của bản 1.x, giữ lại để nâng cấp              | Chính chủ             | Không ai                                  |

- Mỗi máy nhận thay đổi từ mốc `syncedAt` cuối cùng đã thấy của từng nhánh, sau đó mới đẩy các bản ghi `dirty`.
- Hai máy sửa cùng một bản ghi: **lần sửa sau thắng**. Quy tắc này được kiểm tra cả ở ứng dụng lẫn `firestore.rules`.
- Thay đổi bị máy chủ từ chối (thiếu quyền, tháng đã khoá) không chặn phần còn lại. Nút bánh răng có chấm đỏ; vào **Cài đặt → Tài khoản** để bỏ các thay đổi đó.
- Lệnh mở khoá tháng được gửi trước, lệnh khoá được gửi sau mọi thay đổi khác.
- Dữ liệu nhập từ Excel mang mốc thời gian nhỏ nhất, nên không bao giờ đè lên chỉnh sửa thật.
- Mất mạng thì thay đổi nằm chờ trong máy, có mạng lại tự gửi.
- Nâng cấp từ bản 1.x: máy của chủ phòng tập tự chuyển dữ liệu sang chỗ mới ở lần mở đầu tiên; hoa hồng cũ thuộc về HLV mã `hlv-1` (tên **HLV chính**, đổi được).

**Giới hạn đã biết:** số tiền khách đóng nằm chung bản ghi với hạn gói. HLV không có quyền **Ghi đóng tiền** thì ứng dụng không hiện số tiền đó, nhưng người rành kỹ thuật vẫn đọc được bằng tài khoản HLV. Sổ hoa hồng của HLV khác thì máy chủ chặn hẳn.

### 3.8. Test case

Test case nằm ngay trong mã kiểm thử: tên bài là mã và tên case, `given` là điều kiện có trước, mỗi `step` là một bước "làm gì → thấy gì". Bảng Excel dựng từ kết quả chạy, nên luôn khớp với những gì đã thật sự được thử.

| Mã  | Tính năng                      | Nằm ở                                                 |
| --- | ------------------------------ | ----------------------------------------------------- |
| VT  | Vé tích                        | `e2e/tickets`, `emulator/devices`                     |
| CN  | Cộng ngày hàng loạt            | `e2e/extensions`, `emulator/devices`                  |
| GS  | Đồng bộ Google Sheets          | `emulator/sheets`, `unit/appsScript`                  |
| HL  | Hoa hồng và tài khoản của HLV  | `e2e/income`, `emulator/accounts`                     |
| KC  | Khoản chi của HLV              | `emulator/approvals`                                  |
| KT  | Khoản trừ của phòng tập        | `e2e/income`, `emulator/approvals`                    |
| NT  | Xác nhận đã nhận tiền          | `e2e/income`, `emulator/approvals`, `unit/appsScript` |
| PQ  | Phân quyền                     | `emulator/permissions`                                |
| GD  | Giao diện                      | `e2e/phone`                                           |
| DL  | Nhập, xuất, sao lưu dữ liệu    | `e2e/data`                                            |
| GA  | Giáo án và bài tập             | `e2e/training`                                        |
| CD  | Cài đặt, mất mạng, lên bản mới | `e2e/phone`, `emulator/devices`                       |
| MT  | Cài và dùng trên máy           | `phones/phones`                                       |
| TT  | Phải cầm điện thoại thật       | `manual.ts`                                           |

Mỗi case chạy hai lượt, một cho iPhone và một cho Android:

| Nhóm       | iPhone                                          | Android                   |
| ---------- | ----------------------------------------------- | ------------------------- |
| `e2e`      | WebKit (bộ máy của Safari) trên khung iPhone 17 | Chrome trên khung Pixel 7 |
| `emulator` | Như trên, hai máy cùng nối tới Firebase giả lập | Như bên                   |
| `phones`   | iPhone 17 ảo, iOS 26.5 và 26.2                  | Pixel 7 ảo, Android 16    |

**Xem kết quả**: GitHub → **Actions** → **Thử trên điện thoại ảo** → lượt mới nhất → **Artifacts** → **Bảng test case**. Trong đó có cả ảnh chụp sau từng bước. Muốn chạy lại thì bấm **Run workflow**.

Việc này báo đỏ khi có case không đạt. GitHub có lúc hết máy Mac để cấp cho iPhone ảo; khi đó các case ấy ghi **Chưa chạy**, hãy chạy lại sau.

**Thêm case**: viết bài mới với mã kế tiếp theo mẫu có sẵn trong file cùng tính năng, bảng tự có thêm dòng.

### 3.9. Khi cần sửa

| Muốn                              | Sửa ở                                                                                                                                                          |
| --------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Thêm một trường cho học viên      | `schema.ts` (đặt `.default()`), thêm bước `version().upgrade()` trong `db.ts` cho dữ liệu cũ → `MemberFormPage.tsx` → `reports/tables.ts` → `parseWorkbook.ts` |
| Thêm một bảng                     | `schema.ts` → tăng `version()` trong `db.ts` → danh sách bảng và quyền trong `firestore.rules`, rồi **đăng lại quy tắc** (mục 2.2, bước 4) trước khi xuất bản  |
| Thêm một quyền                    | `PERMISSIONS` trong `domain/access.ts` → `firestore.rules` → `tests/emulator/firestore.test.ts`                                                                |
| Thêm cột cho Excel, Google Sheets | `reports/tables.ts`; sau khi xuất bản thì chép lại mã Apps Script (mục 2.3)                                                                                    |
| Đổi cách đếm buổi, ngày hết hạn   | `domain/membership.ts`; sau khi xuất bản thì chép lại mã Apps Script (mục 2.3)                                                                                 |
| Đổi giờ ghi Google Sheets         | `HOUR` trong `apps-script/main.ts`, rồi chép lại mã và chạy `caiDat`                                                                                           |
| Đổi màu, cỡ chữ                   | Đầu file `src/styles/app.css`                                                                                                                                  |
| Đổi biểu tượng                    | `public/favicon.svg` rồi `npm run icons`                                                                                                                       |
| Đổi tên ứng dụng                  | `manifest` trong `vite.config.ts` và `index.html`                                                                                                              |

Đừng đưa dữ liệu khách thật vào repo. `.gitignore` đã chặn `.xlsx`, `.csv` và file sao lưu; kiểm thử chỉ dùng tên và số điện thoại giả.

---

## 4. Cách build và xuất bản

### Chạy trên máy tính

Cần [Node.js](https://nodejs.org) 22.18 trở lên. Chạy kiểm thử trình duyệt cần có Google Chrome, phần iPhone cần thêm `npx playwright install webkit`.

```bash
git clone https://github.com/phongtran1403/quan-ly-boxing.git
cd quan-ly-boxing
npm install
npm run dev
```

| Lệnh                  | Việc                                                                                                              |
| --------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `npm run dev`         | Chạy bản phát triển, sửa mã là thấy ngay                                                                          |
| `npm run build`       | Kiểm tra kiểu và build ra thư mục `dist/`                                                                         |
| `npm run preview`     | Chạy thử bản build tại `http://localhost:4173`                                                                    |
| `npm run check`       | Kiểu, ESLint, định dạng và kiểm thử nghiệp vụ                                                                     |
| `npm run test:e2e`    | Từng màn hình, trên cả hai loại điện thoại. Chỉ một loại: đặt biến môi trường `PHONE=Android` hoặc `PHONE=iPhone` |
| `npm run test:sync`   | Tài khoản, quyền, đồng bộ giữa hai máy, với Firebase giả lập (cần Java 25)                                        |
| `npm run test:phones` | Trên điện thoại ảo (cần Appium; Android Studio cho `PHONE=Android`, máy Mac có Xcode cho `PHONE=iPhone`)          |
| `npm run test:report` | Dựng `ket-qua/test-case.xlsx` từ những lượt vừa chạy                                                              |
| `npm run format`      | Tự định dạng mã                                                                                                   |

Trên Windows, nếu thư mục dự án có đường dẫn quá dài (khoảng 170 ký tự trở lên), kiểm thử tải file có thể báo `download.path: canceled`. Khi đó chạy `npm run test:e2e -- --output C:/tam`.

Biến môi trường khi build, đều tuỳ chọn: `BASE_PATH` là đường dẫn con (GitHub Pages dùng `/quan-ly-boxing/`), `VITE_FIREBASE_CONFIG` là mã kết nối gắn sẵn, `VITE_FIREBASE_EMULATOR` để nối tới Firebase giả lập khi kiểm thử.

### Xuất bản

Nếu `firestore.rules` có đổi thì đăng lên Firebase trước (mục 2.2, bước 4). Sau đó đẩy mã lên nhánh `main` là xong. GitHub Actions chạy `check`, `test:e2e` và `test:sync` trên mọi nhánh, đủ cả iPhone lẫn Android; riêng `main` đạt hết thì xuất bản lên GitHub Pages. Bản nào đổi số `version` thì chạy thêm trên điện thoại ảo (nửa tiếng tới một tiếng, không giữ chân việc xuất bản). Điện thoại đã cài sẽ hiện thông báo **Có phiên bản mới**, bấm **Cập nhật** là đổi bản, dữ liệu giữ nguyên.

Thiết lập một lần cho repo mới: **Settings → Pages → Build and deployment → Source: GitHub Actions**. Với tài khoản GitHub miễn phí, Pages cần repo ở chế độ công khai.

Khi phát hành, tăng `version` trong `package.json`; số này hiện ở cuối màn hình Cài đặt.

### Chuyển sang nơi chạy khác

`dist/` là trang tĩnh, đặt được ở bất kỳ nơi nào có HTTPS (Cloudflare Pages, Netlify, Firebase Hosting…). Nếu đặt ở gốc tên miền thì không cần `BASE_PATH`. Đổi địa chỉ nghĩa là điện thoại coi như ứng dụng mới: hãy tạo bản sao lưu ở địa chỉ cũ rồi khôi phục ở địa chỉ mới, hoặc bật đồng bộ trước khi chuyển.
