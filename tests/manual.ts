/** Những gì máy ảo không thử thay được: cầm điện thoại thật và bấm theo. */
export interface ManualCase {
  title: string;
  phones: string;
  given: string;
  steps: string[];
}

export const MANUAL_CASES: ManualCase[] = [
  {
    title: 'TT-01 Lên bản mới trên điện thoại đang dùng',
    phones: 'iPhone và Android',
    given: 'Máy đã cài Sổ Boxing từ trước',
    steps: [
      'Mở ứng dụng lúc có mạng → hiện "Có phiên bản mới của Sổ Boxing."',
      'Bấm Cập nhật, vào Cài đặt kéo xuống cuối → số bản mới, dữ liệu còn nguyên',
    ],
  },
  {
    title: 'TT-02 Gọi điện, nhắn tin cho khách trên iPhone',
    phones: 'iPhone',
    given: 'Khách sắp hết hạn, có số điện thoại',
    steps: [
      'Mở hồ sơ khách, bấm Gọi → iPhone hỏi gọi đúng số của khách',
      'Quay lại, bấm Nhắn tin → Tin nhắn mở ra, đúng số của khách, có sẵn câu nhắc đóng tiền',
    ],
  },
  {
    title: 'TT-03 Nhắc đóng tiền qua Zalo',
    phones: 'iPhone và Android',
    given: 'Máy có Zalo; khách sắp hết hạn, số điện thoại có Zalo',
    steps: [
      'Ở Hôm nay, mục Cần đóng tiền, bấm Nhắc cạnh tên khách → Zalo mở đúng người',
      'Giữ ô soạn tin, chọn Dán → ra câu nhắc có đúng tên và ngày hết hạn',
    ],
  },
  {
    title: 'TT-04 Phòng tập không có sóng',
    phones: 'iPhone và Android',
    given: 'Hai máy cùng đăng nhập; máy đang thử đã cài ra màn hình chính',
    steps: [
      'Bật chế độ máy bay, tắt hẳn ứng dụng rồi mở lại → sổ vẫn mở ra đủ',
      'Tích một khách → số buổi còn lại giảm một',
      'Tắt chế độ máy bay, đợi một phút → máy kia cũng thấy lượt tích',
    ],
  },
  {
    title: 'TT-05 HLV thật đăng nhập trên máy của mình',
    phones: 'iPhone và Android',
    given: 'Quản trị đã tạo tài khoản cho HLV',
    steps: [
      'HLV đăng nhập → chỉ thấy hoa hồng của mình',
      'HLV gửi một khoản chi 1.000 đ → máy quản trị hiện khoản chờ duyệt',
      'Quản trị bấm Từ chối → tiền của HLV không đổi',
    ],
  },
  {
    title: 'TT-06 Tự ghi sang Google Sheets lúc 02:00',
    phones: 'Máy nào cũng được',
    given: 'Đã chọn hai file trong Cài đặt',
    steps: [
      'Sáng hôm sau vào Cài đặt, Google Sheets → dòng Ghi gần nhất ghi khoảng 02:00 sáng nay',
      'Mở file khách hàng → các tab "App - …" có số liệu của hôm qua',
    ],
  },
];
